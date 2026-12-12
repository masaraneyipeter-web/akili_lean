import type { FastifyBaseLogger, FastifyInstance } from 'fastify';
import { z } from 'zod';
import { withTenant, type TenantContext, type Tx } from '../../lib/db';
import { conflict, notFound, unprocessable } from '../../lib/errors';
import { emit, on, type DispatchedEvent } from '../../lib/events';
import { ctxOf, idempotent, orgFor, parse, requireUser, type Principal } from '../../lib/http';
import { enqueue, handleJob } from '../../lib/jobs';
import { audit } from '../svc-audit';
import { addMessage, getConversation, publicMessages } from '../svc-conversation';
import { customerSummary } from '../svc-customer';
import { realtime } from '../svc-realtime';
import {
  hasTimer, pauseTimers, policyForQueue, policyTargets, resumeTimers, retargetTimers, startTimer, stopTimers, timersFor, type SlaKind,
} from '../svc-sla';

/**
 * svc-ticket: cases that outlive a conversation (Annex A). Lean slice:
 *   - lifecycle A.5 with its invariants: engine-set timestamps, pending needs a reason, every change emits
 *     status_changed with the clock effect, reopen only inside the window;
 *   - clocks A.11: first response, next response, resolution and customer waiting time, paused and stopped
 *     by status; priority changes retarget from the original start;
 *   - conversion A.6: an email conversation is always a ticket; agents create tickets from any conversation;
 *   - the conversation is the ticket's public channel: replies go out through it, customer messages come in.
 */

export const STATUSES = ['new', 'open', 'assigned', 'in_progress', 'pending_customer', 'pending_internal', 'pending_third_party',
  'escalated', 'resolved', 'closed', 'reopened', 'cancelled'] as const;
type Status = (typeof STATUSES)[number];
const PENDING: Status[] = ['pending_customer', 'pending_internal', 'pending_third_party'];
const OPEN: Status[] = ['new', 'open', 'assigned', 'in_progress', 'pending_customer', 'pending_internal', 'pending_third_party', 'escalated', 'reopened'];

const NEXT: Record<Status, Status[]> = {
  new: ['open', 'assigned', 'in_progress', 'cancelled'],
  open: ['assigned', 'in_progress', 'cancelled'],
  assigned: ['open', 'in_progress', 'cancelled'],
  in_progress: ['pending_customer', 'pending_internal', 'pending_third_party', 'escalated', 'resolved', 'cancelled'],
  pending_customer: ['in_progress', 'resolved'],
  pending_internal: ['in_progress', 'resolved'],
  pending_third_party: ['in_progress', 'resolved'],
  escalated: ['in_progress', 'resolved'],
  resolved: ['closed', 'reopened'],
  closed: ['reopened'],
  reopened: ['in_progress', 'pending_customer', 'pending_internal', 'pending_third_party', 'escalated', 'resolved'],
  cancelled: [],
};

const days = (env: string, d: number) => Number(process.env[env] ?? d) * 86400_000;
const AUTOCLOSE_MS = () => days('TICKET_AUTOCLOSE_DAYS', 3);
const REOPEN_WINDOW_MS = () => days('TICKET_REOPEN_WINDOW_DAYS', 14);
const MAX_PENDING_MS = () => days('TICKET_MAX_PENDING_DAYS', 7);
const RFI_WINDOW_MS = 24 * 3600_000; // pending_customer needs a public reply in the last 24 h (anti-gaming rule 1)

type Actor = { kind: 'user' | 'system' | 'ai'; userId?: string | null; name: string };

// ── Creation ────────────────────────────────────────────────────────────────────────────────────────

export interface NewTicket {
  organizationId: string; subject: string; customerId: string; conversationId?: string | null; queueId?: string | null;
  priority?: 'low' | 'normal' | 'high' | 'urgent'; category?: string | null; channel?: string | null; tags?: string[];
  assigneeUserId?: string | null; description?: string | null;
}

export async function createTicket(tx: Tx, ctx: TenantContext, t: NewTicket, actor: Actor) {
  if (t.conversationId) {
    const existing = (await tx.query(`select * from app.ticket where conversation_id = $1 and status = any($2) limit 1`, [t.conversationId, OPEN])).rows[0];
    if (existing) return { ticket: existing, created: false };
  }
  const number = Number((await tx.query(`select platform.next_ticket_number() as n`)).rows[0].n);
  const status: Status = t.assigneeUserId ? 'assigned' : 'open';
  const policy = await policyForQueue(tx, t.queueId ?? null);
  const priority = t.priority ?? 'normal';
  const row = (await tx.query(
    `insert into app.ticket (tenant_id, organization_id, number, subject, status, priority, category, customer_id, conversation_id, queue_id,
       assignee_user_id, sla_policy_id, tags, created_by, channel)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning *`,
    [ctx.tenantId, t.organizationId, number, t.subject.slice(0, 300), status, priority, t.category ?? null, t.customerId, t.conversationId ?? null,
      t.queueId ?? null, t.assigneeUserId ?? null, policy?.id ?? null, t.tags ?? [], actor.kind === 'user' ? actor.userId : null, t.channel ?? null])).rows[0];
  await event(tx, ctx, row, 'created', actor, t.conversationId ? `Created from the ${String(t.channel ?? 'conversation').replace('_', ' ')} conversation` : 'Created', {});
  if (t.description) await event(tx, ctx, row, 'comment', actor, t.description, {}, true);

  const targets = policyTargets(policy, priority);
  const base = { organizationId: t.organizationId, subjectType: 'ticket' as const, subjectId: row.id, policyId: policy?.id ?? null, policyName: policy?.name ?? 'Default' };
  await startTimer(tx, ctx, { ...base, kind: 'first_response', targetMs: targets.first_response });
  await startTimer(tx, ctx, { ...base, kind: 'resolution', targetMs: targets.resolution });
  await startTimer(tx, ctx, { ...base, kind: 'customer_waiting', targetMs: targets.resolution });
  await emit(tx, ctx, { type: 'akili.ticket.ticket.created', source: 'svc-ticket', subject: row.id, organizationId: t.organizationId,
    data: { ticketId: row.id, number, conversationId: t.conversationId ?? null, priority, channel: t.channel ?? null, actorKind: actor.kind } });
  if (t.assigneeUserId) await emit(tx, ctx, { type: 'akili.ticket.ticket.assigned', source: 'svc-ticket', subject: row.id, organizationId: t.organizationId,
    data: { ticketId: row.id, userId: t.assigneeUserId } });
  return { ticket: row, created: true };
}

async function event(tx: Tx, ctx: TenantContext, t: any, kind: 'created' | 'status' | 'comment' | 'public_reply' | 'assignment' | 'priority' | 'link',
  actor: Actor, body: string | null, data: Record<string, unknown>, internal = false) {
  await tx.query(`insert into app.ticket_event (tenant_id, organization_id, ticket_id, kind, body, internal, data, author_user_id, author_name)
                  values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [ctx.tenantId, t.organization_id, t.id, kind, body, internal, data, actor.userId ?? null, actor.name]);
  await tx.query(`update app.ticket set updated_at = now() where id = $1`, [t.id]);
}

// ── Lifecycle ───────────────────────────────────────────────────────────────────────────────────────

/** The one way a ticket's status changes. Applies the clock effect and emits status_changed (A.5.4 #9). */
export async function changeStatus(tx: Tx, ctx: TenantContext, ticketId: string, to: Status, actor: Actor, opts: { reason?: string | null; pendingReason?: string | null } = {}) {
  const t = (await tx.query(`select * from app.ticket where id = $1 for update`, [ticketId])).rows[0];
  if (!t) throw notFound('Ticket');
  const from = t.status as Status;
  if (from === to) return t;
  if (!NEXT[from]?.includes(to)) throw unprocessable('invalid_transition', `A ticket cannot go from ${from.replace(/_/g, ' ')} to ${to.replace(/_/g, ' ')}`);
  if (PENDING.includes(to) && !opts.pendingReason?.trim()) throw unprocessable('pending_reason_required', 'Say what the ticket is waiting for');
  if (to === 'pending_customer' && (!t.last_public_reply_at || Date.now() - new Date(t.last_public_reply_at).getTime() > RFI_WINDOW_MS))
    throw unprocessable('no_request_sent', 'Send the customer your question before setting the ticket to wait for them');
  if (to === 'reopened' && from === 'closed' && t.closed_at && Date.now() - new Date(t.closed_at).getTime() > REOPEN_WINDOW_MS())
    throw unprocessable('reopen_window_passed', 'This ticket closed too long ago to reopen. Create a new ticket instead.');

  const effect: string[] = [];
  const subject = ['ticket', ticketId] as const;
  if (PENDING.includes(from) && !PENDING.includes(to)) { await resumeTimers(tx, ctx, ...subject); effect.push('resumed'); }
  if (PENDING.includes(to)) {
    // First response never pauses (it is stopped before pending_customer is allowed, and runs through internal waits).
    await pauseTimers(tx, ctx, ...subject, to.replace(/_/g, ' '), ['next_response', 'resolution']);
    effect.push('paused next response and resolution');
  }
  if (to === 'resolved') { await stopTimers(tx, ...subject, ['first_response', 'next_response', 'resolution']); effect.push('stopped all but customer waiting'); }
  if (to === 'closed' || to === 'cancelled') { await stopTimers(tx, ...subject, ['first_response', 'next_response', 'resolution', 'customer_waiting']); effect.push('stopped all'); }
  if (to === 'reopened') {
    // A new cycle; the old instances stay as the record, breach and all (A.11.4 #7).
    const targets = policyTargets(await policyForQueue(tx, t.queue_id), t.priority);
    const base = { organizationId: t.organization_id, subjectType: 'ticket' as const, subjectId: ticketId, policyId: t.sla_policy_id };
    await startTimer(tx, ctx, { ...base, kind: 'resolution', targetMs: targets.resolution, policyName: 'Reopened' });
    if (!(await hasTimer(tx, 'ticket', ticketId, 'customer_waiting'))) await startTimer(tx, ctx, { ...base, kind: 'customer_waiting', targetMs: targets.resolution, policyName: 'Reopened' });
    effect.push('new resolution cycle');
  }

  const u = (await tx.query(
    `update app.ticket set status = $2, status_changed_at = now(), updated_at = now(),
       pending_reason = case when $2 like 'pending%' then $3 else null end,
       resolved_at = case when $2 = 'resolved' then now() when $2 = 'reopened' then null else resolved_at end,
       closed_at = case when $2 in ('closed', 'cancelled') then now() when $2 = 'reopened' then null else closed_at end,
       reopen_count = reopen_count + case when $2 = 'reopened' then 1 else 0 end
     where id = $1 returning *`, [ticketId, to, opts.pendingReason?.trim() ?? null])).rows[0];
  const why = opts.pendingReason?.trim() || opts.reason?.trim() || null;
  await event(tx, ctx, u, 'status', actor, why, { from, to, timerEffect: effect });
  await emit(tx, ctx, { type: 'akili.ticket.ticket.status_changed', source: 'svc-ticket', subject: ticketId, organizationId: u.organization_id,
    data: { ticketId, from, to, actorKind: actor.kind, actorUserId: actor.userId ?? null, reason: why, timerEffect: effect } });
  if (to === 'resolved') await emit(tx, ctx, { type: 'akili.ticket.ticket.resolved', source: 'svc-ticket', subject: ticketId, organizationId: u.organization_id,
    data: { ticketId, reopenCount: u.reopen_count, firstResponseAt: u.first_response_at } });
  if (to === 'escalated') await emit(tx, ctx, { type: 'akili.ticket.ticket.escalated', source: 'svc-ticket', subject: ticketId, organizationId: u.organization_id,
    data: { ticketId, reason: why } });

  const stamp = new Date(u.status_changed_at).toISOString();
  if (to === 'resolved') await enqueue(tx, ctx, { kind: 'ticket.autoclose', organizationId: u.organization_id, runAt: new Date(Date.now() + AUTOCLOSE_MS()),
    payload: { ticketId, stamp }, dedupeKey: `ticket-autoclose:${ticketId}:${stamp}` });
  if (PENDING.includes(to)) await enqueue(tx, ctx, { kind: 'ticket.pending_expiry', organizationId: u.organization_id, runAt: new Date(Date.now() + MAX_PENDING_MS()),
    payload: { ticketId, stamp }, dedupeKey: `ticket-pending:${ticketId}:${stamp}` });
  return u;
}

async function assign(tx: Tx, ctx: TenantContext, ticketId: string, userId: string | null, actor: Actor) {
  const t = (await tx.query(`select * from app.ticket where id = $1 for update`, [ticketId])).rows[0];
  if (!t) throw notFound('Ticket');
  if (t.assignee_user_id === userId) return t;
  let name: string | null = null;
  if (userId) {
    const u = (await tx.query(`select u.name from app.app_user u join app.user_org_access a on a.user_id = u.id and a.organization_id = $2
                               where u.id = $1 and u.status = 'active'`, [userId, t.organization_id])).rows[0];
    if (!u) throw unprocessable('not_eligible', 'That person cannot work on this organisation’s tickets');
    name = u.name;
  }
  await tx.query(`update app.ticket set assignee_user_id = $2 where id = $1`, [ticketId, userId]);
  await event(tx, ctx, t, 'assignment', actor, userId ? `Assigned to ${name}` : 'Unassigned', { userId });
  if (userId && ['new', 'open'].includes(t.status)) await changeStatus(tx, ctx, ticketId, 'assigned', actor);
  if (!userId && t.status === 'assigned') await changeStatus(tx, ctx, ticketId, 'open', actor);
  await emit(tx, ctx, { type: 'akili.ticket.ticket.assigned', source: 'svc-ticket', subject: ticketId, organizationId: t.organization_id,
    data: { ticketId, userId, previousUserId: t.assignee_user_id } });
  return (await tx.query(`select * from app.ticket where id = $1`, [ticketId])).rows[0];
}

/** A first or next response to the customer: stops those clocks and moves untouched tickets into progress. */
async function publicResponse(tx: Tx, ctx: TenantContext, t: any, actor: Actor) {
  await stopTimers(tx, 'ticket', t.id, ['first_response', 'next_response']);
  await tx.query(`update app.ticket set first_response_at = coalesce(first_response_at, now()), last_public_reply_at = now(), updated_at = now() where id = $1`, [t.id]);
  if (actor.kind === 'user' && ['new', 'open', 'assigned', 'reopened'].includes(t.status)) await changeStatus(tx, ctx, t.id, 'in_progress', actor);
}

// ── Read model ──────────────────────────────────────────────────────────────────────────────────────

export async function ticketDtos(tx: Tx, rows: any[], withTimeline = false) {
  const ids = rows.map((r) => r.id);
  const clocks = await timersFor(tx, 'ticket', ids);
  const users = new Map((await tx.query(`select id, name from app.app_user where id = any($1)`, [[...new Set(rows.map((r) => r.assignee_user_id).filter(Boolean))]])).rows.map((u) => [u.id, u.name]));
  const queues = new Map((await tx.query(`select id, name from app.queue where id = any($1)`, [[...new Set(rows.map((r) => r.queue_id).filter(Boolean))]])).rows.map((q) => [q.id, q.name]));
  const out = [];
  for (const r of rows) {
    const customer = r.customer_id ? await customerSummary(tx, r.customer_id) : null;
    let events: { id: string; at: number; author: string; kind: 'public' | 'internal' | 'status' | 'system'; text: string }[] | undefined;
    if (withTimeline) {
      const own = (await tx.query(`select * from app.ticket_event where ticket_id = $1 order by created_at, id`, [r.id])).rows.map((e) => ({
        id: e.id, at: new Date(e.created_at).getTime(), author: e.author_name ?? 'System',
        kind: (e.kind === 'comment' ? 'internal' : e.kind === 'status' ? 'status' : e.kind === 'public_reply' ? 'public' : 'system') as 'public' | 'internal' | 'status' | 'system',
        text: e.kind === 'status' ? `Status → ${String(e.data?.to ?? '').replace(/_/g, ' ')}${e.body ? ` · ${e.body}` : ''}` : e.body ?? '',
      }));
      const msgs = r.conversation_id ? (await publicMessages(tx, r.conversation_id)).map((m) => ({
        id: m.id, at: new Date(m.created_at).getTime(), author: m.role === 'customer' ? (customer?.name ?? 'Customer') : (m.author_name ?? 'Team'),
        kind: 'public' as const, text: m.body,
      })) : [];
      events = [...own, ...msgs].sort((a, b) => a.at - b.at);
    }
    const timers = (clocks.get(r.id) ?? []);
    // The newest instance of each kind is the one shown; older cycles stay in the record.
    const latest = [...new Map(timers.map((c) => [c.kind, c])).values()];
    out.push({
      id: r.id, number: Number(r.number), subject: r.subject, status: r.status, priority: r.priority, customerId: r.customer_id, organizationId: r.organization_id,
      assignee: r.assignee_user_id ? users.get(r.assignee_user_id) : undefined, assigneeUserId: r.assignee_user_id ?? undefined,
      queue: queues.get(r.queue_id) ?? '—', queueId: r.queue_id ?? undefined, channel: r.channel ?? 'email',
      createdAt: new Date(r.created_at).getTime(), updatedAt: new Date(r.updated_at).getTime(), tags: r.tags ?? [], category: r.category ?? 'General',
      conversationId: r.conversation_id ?? undefined, externalRef: r.external_ref ?? undefined, pendingReason: r.pending_reason ?? undefined,
      reopenCount: r.reopen_count, firstResponseAt: r.first_response_at ? new Date(r.first_response_at).getTime() : undefined,
      clocks: latest, events: events ?? [], customer,
    });
  }
  return out;
}

async function pushTicket(e: DispatchedEvent) {
  const ctx = { tenantId: e.tenantId, orgIds: [e.organizationId] };
  const [dto] = await withTenant(ctx, async (tx) => {
    const r = (await tx.query(`select * from app.ticket where id = $1`, [e.data.ticketId])).rows[0];
    return r ? ticketDtos(tx, [r], true) : [];
  });
  if (!dto) return;
  const frame = { type: 'ticket', ticket: dto };
  realtime.toUser(dto.assigneeUserId, frame);
  if (e.data.previousUserId && e.data.previousUserId !== dto.assigneeUserId) realtime.toUser(e.data.previousUserId, { type: 'ticket.removed', ticketId: dto.id });
  realtime.toSupervisors(e.tenantId, e.organizationId, frame);
}

// ── HTTP ────────────────────────────────────────────────────────────────────────────────────────────

const Create = z.object({
  organizationId: z.string().uuid().optional(), subject: z.string().min(3).max(300), customerId: z.string().uuid().optional(),
  conversationId: z.string().uuid().optional(), queueId: z.string().uuid().optional(), priority: z.enum(['low', 'normal', 'high', 'urgent']).default('normal'),
  category: z.string().max(80).optional(), tags: z.array(z.string().max(40)).max(20).default([]), description: z.string().max(8000).optional(),
  assignToMe: z.boolean().default(false),
});
const StatusBody = z.object({ status: z.enum(STATUSES), reason: z.string().max(1000).optional(), pendingReason: z.string().max(500).optional() });
const Comment = z.object({ text: z.string().min(1).max(8000), internal: z.boolean().default(true) });
const Patch = z.object({ subject: z.string().min(3).max(300).optional(), category: z.string().max(80).nullable().optional(),
  tags: z.array(z.string().max(40)).max(20).optional(), externalRef: z.string().max(120).nullable().optional(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(), reason: z.string().max(500).optional() });

const actorOf = (p: Principal): Actor => ({ kind: 'user', userId: p.userId, name: p.name });

export function registerTickets(app: FastifyInstance, log: FastifyBaseLogger) {
  app.get('/v1/tickets', async (req) => {
    const p = requireUser(req);
    const q = req.query as { scope?: string; status?: string; q?: string; limit?: string };
    return withTenant(ctxOf(req, p), async (tx) => {
      const where: string[] = []; const args: unknown[] = [];
      if (!q.scope || q.scope === 'mine') { args.push(p.userId); where.push(`assignee_user_id = $${args.length}`); }
      else if (q.scope === 'unassigned') where.push('assignee_user_id is null');
      if (q.status === 'open' || !q.status) { args.push(OPEN); where.push(`status = any($${args.length})`); }
      else if (q.status !== 'any') { args.push(q.status.split(',')); where.push(`status = any($${args.length})`); }
      if (q.q) { args.push(`%${q.q.slice(0, 100)}%`); where.push(`(subject ilike $${args.length} or number::text = ltrim($${args.length}, '%#'))`); }
      args.push(Math.min(500, Math.max(1, Number(q.limit ?? 200))));
      const rows = (await tx.query(`select * from app.ticket ${where.length ? `where ${where.join(' and ')}` : ''} order by updated_at desc limit $${args.length}`, args)).rows;
      return { items: await ticketDtos(tx, rows) };
    });
  });

  app.get('/v1/tickets/:id', async (req) => {
    const p = requireUser(req);
    const { id } = req.params as { id: string };
    return withTenant(ctxOf(req, p), async (tx) => {
      const r = (await tx.query(`select * from app.ticket where id::text = $1 or number::text = $1`, [id])).rows[0];
      if (!r) throw notFound('Ticket');
      return (await ticketDtos(tx, [r], true))[0];
    });
  });

  app.post('/v1/tickets', async (req, reply) => {
    const p = requireUser(req);
    const body = parse(Create, req.body);
    const ctx = ctxOf(req, p);
    const orgId = orgFor(ctx, p, body.organizationId);
    return idempotent(req, reply, ctx, orgId, () => withTenant(ctx, async (tx) => {
      let customerId = body.customerId; let channel: string | null = null; let queueId = body.queueId ?? null; let organizationId = orgId;
      if (body.conversationId) {
        const c = await getConversation(tx, body.conversationId);
        if (!c) throw notFound('Conversation');
        customerId = c.customer_id; channel = c.channel; queueId = queueId ?? c.queue_id; organizationId = c.organization_id;
      }
      if (!customerId) throw unprocessable('customer_required', 'A ticket needs a customer or a conversation');
      const { ticket, created } = await createTicket(tx, ctx, { organizationId, subject: body.subject, customerId, conversationId: body.conversationId ?? null,
        queueId, priority: body.priority, category: body.category ?? null, channel, tags: body.tags, description: body.description ?? null,
        assigneeUserId: body.assignToMe ? p.userId : null }, actorOf(p));
      if (!created) throw conflict(`This conversation already has open ticket #${ticket.number}`);
      return { status: 201, body: (await ticketDtos(tx, [ticket], true))[0] };
    }));
  });

  app.post('/v1/tickets/:id/status', async (req) => {
    const p = requireUser(req);
    const { id } = req.params as { id: string };
    const body = parse(StatusBody, req.body);
    if (body.status === 'closed' && p.role === 'agent') throw unprocessable('supervisor_only', 'Tickets close on their own after the confirmation window, or by a supervisor');
    const ctx = ctxOf(req, p);
    return withTenant(ctx, async (tx) => {
      const t = await changeStatus(tx, ctx, id, body.status, actorOf(p), { reason: body.reason, pendingReason: body.pendingReason });
      return (await ticketDtos(tx, [t], true))[0];
    });
  });

  app.post('/v1/tickets/:id/assign', async (req) => {
    const p = requireUser(req);
    const { id } = req.params as { id: string };
    const { userId } = parse(z.object({ userId: z.string().uuid().nullable() }), req.body);
    if (p.role === 'agent' && userId !== p.userId) throw unprocessable('supervisor_only', 'Agents can only take tickets themselves');
    const ctx = ctxOf(req, p);
    return withTenant(ctx, async (tx) => {
      const t = await assign(tx, ctx, id, userId, actorOf(p));
      if (p.role !== 'agent') await audit(tx, ctx, { organizationId: t.organization_id, action: 'ticket.assigned', objectType: 'ticket', objectId: id, after: { userId } });
      return (await ticketDtos(tx, [t], true))[0];
    });
  });

  app.patch('/v1/tickets/:id', async (req) => {
    const p = requireUser(req);
    const { id } = req.params as { id: string };
    const body = parse(Patch, req.body);
    const ctx = ctxOf(req, p);
    return withTenant(ctx, async (tx) => {
      const t = (await tx.query(`select * from app.ticket where id = $1 for update`, [id])).rows[0];
      if (!t) throw notFound('Ticket');
      await tx.query(`update app.ticket set subject = coalesce($2, subject), category = case when $3 then $4 else category end, tags = coalesce($5, tags),
                        external_ref = case when $6 then $7 else external_ref end, priority = coalesce($8, priority), updated_at = now() where id = $1`,
        [id, body.subject ?? null, body.category !== undefined, body.category ?? null, body.tags ?? null, body.externalRef !== undefined, body.externalRef ?? null, body.priority ?? null]);
      if (body.priority && body.priority !== t.priority) {
        const changed = await retargetTimers(tx, ctx, 'ticket', id, policyTargets(await policyForQueue(tx, t.queue_id), body.priority) as Partial<Record<SlaKind, number>>);
        await event(tx, ctx, t, 'priority', actorOf(p), `Priority ${t.priority} → ${body.priority}${body.reason ? ` · ${body.reason}` : ''}`, { from: t.priority, to: body.priority, retargeted: changed });
      }
      const u = (await tx.query(`select * from app.ticket where id = $1`, [id])).rows[0];
      return (await ticketDtos(tx, [u], true))[0];
    });
  });

  /** Internal comment, or a public reply sent through the linked conversation's channel. */
  app.post('/v1/tickets/:id/comments', async (req, reply) => {
    const p = requireUser(req);
    const { id } = req.params as { id: string };
    const body = parse(Comment, req.body);
    const ctx = ctxOf(req, p);
    const org = await withTenant(ctx, (tx) => tx.query(`select organization_id from app.ticket where id = $1`, [id]));
    if (!org.rows[0]) throw notFound('Ticket');
    return idempotent(req, reply, ctx, org.rows[0].organization_id, () => withTenant(ctx, async (tx) => {
      const t = (await tx.query(`select * from app.ticket where id = $1 for update`, [id])).rows[0];
      if (body.internal) {
        await event(tx, ctx, t, 'comment', actorOf(p), body.text, {}, true);
      } else {
        const conv = t.conversation_id ? await getConversation(tx, t.conversation_id) : null;
        if (!conv) throw unprocessable('no_channel', 'This ticket has no conversation to reply through. Add an internal comment instead.');
        if (p.role === 'agent' && t.assignee_user_id !== p.userId && conv.assigned_user_id !== p.userId)
          throw conflict('Only the person this ticket is assigned to can reply to the customer. Add an internal comment instead.');
        if (conv.channel === 'web_chat' && conv.state !== 'open') throw unprocessable('chat_ended', 'The chat has ended, so the customer would not see a reply.');
        if (conv.channel === 'whatsapp' && (!conv.whatsapp_window_expires_at || new Date(conv.whatsapp_window_expires_at) < new Date()))
          throw unprocessable('whatsapp_window_closed', 'The 24-hour WhatsApp window has closed. Send an approved template from the conversation.');
        const first = p.name.split(' ')[0];
        // The ticket_event mirrors the message; the message.sent consumer stops the clocks.
        await addMessage(tx, ctx, { conversationId: conv.id, role: 'human_agent', kind: 'text', body: body.text, authorUserId: p.userId,
          authorName: `${first} ${p.name.split(' ')[1]?.[0] ?? ''}.`.replace(' .', '') });
        await publicResponse(tx, ctx, t, actorOf(p));
      }
      const u = (await tx.query(`select * from app.ticket where id = $1`, [id])).rows[0];
      return { status: 201, body: (await ticketDtos(tx, [u], true))[0] };
    }));
  });

  // ── Consumers: the conversation drives the ticket's public side ───────────────────────────────────
  const system: Actor = { kind: 'system', name: 'System' };
  const ctxFor = (e: DispatchedEvent): TenantContext => ({ tenantId: e.tenantId, orgIds: [e.organizationId] });
  const linked = (tx: Tx, conversationId: string) => tx.query(`select * from app.ticket where conversation_id = $1 order by created_at desc limit 1`, [conversationId]).then((r) => r.rows[0]);

  // Email is always a ticket (A.6.2).
  on('akili.conversation.conversation.created', 'svc-ticket.email-intake', async (e) => {
    if (e.data.channel !== 'email') return;
    const ctx = ctxFor(e);
    await withTenant(ctx, async (tx) => {
      const c = await getConversation(tx, e.data.conversationId);
      if (!c) return;
      await createTicket(tx, ctx, { organizationId: c.organization_id, subject: c.subject || 'Email without a subject', customerId: c.customer_id,
        conversationId: c.id, queueId: c.queue_id, channel: 'email' }, system);
    });
  });

  on('akili.conversation.message.received', 'svc-ticket.customer-message', async (e) => {
    const ctx = ctxFor(e);
    await withTenant(ctx, async (tx) => {
      const t = await linked(tx, e.data.conversationId);
      if (!t) return;
      const customer: Actor = { kind: 'system', name: 'Customer reply' };
      if (t.status === 'pending_customer') await changeStatus(tx, ctx, t.id, 'in_progress', customer, { reason: 'The customer replied' });
      else if (t.status === 'resolved') await changeStatus(tx, ctx, t.id, 'reopened', customer, { reason: 'The customer replied after resolution' });
      else if (t.status === 'cancelled') return;
      else if (t.status === 'closed') {
        // Inside the reopen window the case reopens; after it, the reply starts a new case (A.5.4 #8).
        if (t.closed_at && Date.now() - new Date(t.closed_at).getTime() <= REOPEN_WINDOW_MS()) {
          await changeStatus(tx, ctx, t.id, 'reopened', customer, { reason: 'The customer replied after closure' });
        } else {
          const { ticket } = await createTicket(tx, ctx, { organizationId: t.organization_id, subject: t.subject, customerId: t.customer_id,
            conversationId: t.conversation_id, queueId: t.queue_id, channel: t.channel, priority: t.priority, category: t.category }, system);
          await event(tx, ctx, ticket, 'link', system, `Follows closed ticket #${t.number}`, { relatesTo: t.id });
        }
        return;
      }
      // Next response: each customer message after the first response starts a cycle if none is running.
      if (t.first_response_at && !(await hasTimer(tx, 'ticket', t.id, 'next_response'))) {
        const targets = policyTargets(await policyForQueue(tx, t.queue_id), t.priority);
        await startTimer(tx, ctx, { organizationId: t.organization_id, subjectType: 'ticket', subjectId: t.id, kind: 'next_response',
          targetMs: targets.next_response, policyId: t.sla_policy_id, policyName: 'Next response' });
      }
      await tx.query(`update app.ticket set updated_at = now() where id = $1`, [t.id]);
    });
  });

  on('akili.conversation.message.sent', 'svc-ticket.public-response', async (e) => {
    if (e.data.internal || !['human_agent', 'ai_agent'].includes(e.data.role) || !['text', 'template'].includes(e.data.kind)) return;
    const ctx = ctxFor(e);
    await withTenant(ctx, async (tx) => {
      const t = await linked(tx, e.data.conversationId);
      if (!t || !OPEN.includes(t.status)) return;
      await publicResponse(tx, ctx, t, e.data.role === 'ai_agent' ? { kind: 'ai', name: 'AI assistant' } : { kind: 'user', name: 'Agent' });
    });
  });

  on('akili.routing.work_item.assigned', 'svc-ticket.assignee', async (e) => {
    const ctx = ctxFor(e);
    await withTenant(ctx, async (tx) => {
      const t = await linked(tx, e.data.conversationId);
      if (t && OPEN.includes(t.status) && !t.assignee_user_id) await assign(tx, ctx, t.id, e.data.userId, { kind: 'system', name: 'Routing' });
    });
  });

  // Wrapping up the conversation resolves the case it carried, unless the ticket is waiting on someone.
  on('akili.conversation.conversation.closed', 'svc-ticket.wrap-up', async (e) => {
    const ctx = ctxFor(e);
    await withTenant(ctx, async (tx) => {
      const t = await linked(tx, e.data.conversationId);
      if (!t || !['in_progress', 'reopened', 'escalated'].includes(t.status)) return;
      await changeStatus(tx, ctx, t.id, 'resolved', system, { reason: e.data.dispositionCode ? `Conversation wrapped up: ${e.data.dispositionCode}` : 'Conversation wrapped up' });
    });
  });

  for (const type of ['akili.ticket.ticket.created', 'akili.ticket.ticket.status_changed', 'akili.ticket.ticket.assigned'] as const)
    on(type, `svc-ticket.push:${type}`, (e) => pushTicket(e).catch((err) => log.warn({ err, tenant_id: e.tenantId }, 'ticket push failed')));

  handleJob('ticket.autoclose', async (job) => {
    const ctx = { tenantId: job.tenantId, orgIds: [job.organizationId] };
    await withTenant(ctx, async (tx) => {
      const t = (await tx.query(`select * from app.ticket where id = $1`, [job.payload.ticketId])).rows[0];
      if (!t || t.status !== 'resolved' || new Date(t.status_changed_at).toISOString() !== job.payload.stamp) return;
      await changeStatus(tx, ctx, t.id, 'closed', system, { reason: 'No reply within the confirmation window' });
    });
  });

  // A pause has a maximum length (A.11.4 #3): the ticket comes back into progress and the clocks resume.
  handleJob('ticket.pending_expiry', async (job) => {
    const ctx = { tenantId: job.tenantId, orgIds: [job.organizationId] };
    await withTenant(ctx, async (tx) => {
      const t = (await tx.query(`select * from app.ticket where id = $1`, [job.payload.ticketId])).rows[0];
      if (!t || !PENDING.includes(t.status) || new Date(t.status_changed_at).toISOString() !== job.payload.stamp) return;
      await changeStatus(tx, ctx, t.id, 'in_progress', system, { reason: 'Maximum waiting time reached; clocks resumed' });
    });
  });
}
