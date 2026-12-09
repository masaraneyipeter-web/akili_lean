import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { withTenant, type TenantContext, type Tx } from '../../lib/db';
import { badRequest, conflict, notFound, unprocessable } from '../../lib/errors';
import { emit, on } from '../../lib/events';
import { enqueue, handleJob } from '../../lib/jobs';
import { ctxOf, idempotent, parse, requireUser } from '../../lib/http';
import { audit } from '../svc-audit';
import { customerSummary } from '../svc-customer';
import { stopTimers, timersFor, startTimer } from '../svc-sla';

export type Channel = 'web_chat' | 'whatsapp' | 'email';
export type MessageRole = 'customer' | 'ai_agent' | 'human_agent' | 'system';
export type MessageKind = 'text' | 'note' | 'template' | 'disclosure' | 'transition' | 'handover_marker' | 'tool';

export interface NewConversation {
  organizationId: string;
  customerId: string;
  channel: Channel;
  connectionId?: string | null;
  externalThreadId?: string | null;
  subject?: string | null;
  queueId?: string | null;
  aiLed: boolean;
  language?: string | null;
}

export async function createConversation(tx: Tx, ctx: TenantContext, c: NewConversation) {
  const { rows } = await tx.query(
    `insert into app.conversation (tenant_id, organization_id, customer_id, channel, channel_connection_id, external_thread_id, subject, queue_id, ai_led, language)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning *`,
    [ctx.tenantId, c.organizationId, c.customerId, c.channel, c.connectionId ?? null, c.externalThreadId ?? null, c.subject ?? null,
      c.queueId ?? null, c.aiLed, c.language ?? null]);
  await emit(tx, ctx, { type: 'akili.conversation.conversation.created', source: 'svc-conversation', subject: rows[0].id,
    organizationId: c.organizationId, data: { conversationId: rows[0].id, channel: c.channel, customerId: c.customerId, aiLed: c.aiLed } });
  return rows[0];
}

export interface NewMessage {
  conversationId: string;
  role: MessageRole;
  kind?: MessageKind;
  body: string;
  authorUserId?: string | null;
  authorName?: string | null;
  confidence?: number | null;
  citations?: unknown[] | null;
  attachments?: unknown[] | null;
  model?: string | null;
  promptVersion?: string | null;
  externalId?: string | null;
  status?: 'queued' | 'sent' | 'delivered' | 'read' | 'failed';
  template?: { name: string; language: string; params: string[] } | null;
}

/**
 * Appends a message. Customer messages emit message.received; everything else emits message.sent, with
 * `internal: true` for notes so gw-channel never delivers them. Returns null for a duplicate external id.
 */
export async function addMessage(tx: Tx, ctx: TenantContext, m: NewMessage) {
  const conv = (await tx.query(`select id, organization_id, channel, state from app.conversation where id = $1`, [m.conversationId])).rows[0];
  if (!conv) throw notFound('Conversation');
  const { rows } = await tx.query(
    `insert into app.message (tenant_id, organization_id, conversation_id, role, kind, body, author_user_id, author_name, confidence,
       citations, attachments, model, prompt_version, external_id, status, template)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
     on conflict (conversation_id, external_id) where external_id is not null do nothing returning *`,
    [ctx.tenantId, conv.organization_id, m.conversationId, m.role, m.kind ?? 'text', m.body, m.authorUserId ?? null, m.authorName ?? null,
      m.confidence ?? null, m.citations ? JSON.stringify(m.citations) : null, m.attachments ? JSON.stringify(m.attachments) : null,
      m.model ?? null, m.promptVersion ?? null, m.externalId ?? null,
      m.status ?? (m.role !== 'customer' && conv.channel !== 'web_chat' && !['note', 'tool', 'handover_marker'].includes(m.kind ?? 'text') ? 'queued' : 'sent'), m.template ? JSON.stringify(m.template) : null]);
  if (!rows[0]) return null;
  const msg = rows[0];
  if (m.role === 'customer') {
    await tx.query(`update app.conversation set last_customer_message_at = now(),
                      whatsapp_window_expires_at = case when channel = 'whatsapp' then now() + interval '24 hours' else whatsapp_window_expires_at end,
                      state = 'open', closed_at = null where id = $1`, [m.conversationId]);
  } else {
    await tx.query(`update app.conversation set updated_at = now() where id = $1`, [m.conversationId]);
  }
  await emit(tx, ctx, {
    type: m.role === 'customer' ? 'akili.conversation.message.received' : 'akili.conversation.message.sent',
    source: 'svc-conversation', subject: msg.id, organizationId: conv.organization_id,
    data: { conversationId: m.conversationId, messageId: msg.id, channel: conv.channel, role: m.role, kind: msg.kind, internal: msg.kind === 'note' },
  });
  return msg;
}

export function messageDto(m: any) {
  return {
    id: m.id, role: m.role, author: m.author_name ?? undefined, text: m.body, at: new Date(m.created_at).getTime(),
    kind: m.kind === 'text' ? undefined : m.kind, internal: m.kind === 'note' || undefined,
    confidence: m.confidence == null ? undefined : Number(m.confidence), citations: m.citations ?? undefined,
    attachments: m.attachments ?? undefined, model: m.model ?? undefined, promptVersion: m.prompt_version ?? undefined, status: m.status,
    deliveryError: m.delivery_error ?? undefined,
  };
}

/** Conversation in the shape web-agent renders (Conversation in @akili/testing/domain). */
export async function conversationDtos(tx: Tx, rows: any[], withMessages = true) {
  const ids = rows.map((r) => r.id);
  const items = ids.length ? (await tx.query(
    `select distinct on (conversation_id) * from app.work_item where conversation_id = any($1) order by conversation_id, created_at desc`, [ids])).rows : [];
  const wi = new Map(items.map((w) => [w.conversation_id, w]));
  const msgs = new Map<string, any[]>();
  if (withMessages && ids.length) {
    for (const m of (await tx.query(`select * from app.message where conversation_id = any($1) order by created_at`, [ids])).rows)
      msgs.set(m.conversation_id, [...(msgs.get(m.conversation_id) ?? []), m]);
  }
  const unread = ids.length ? new Map((await tx.query(
    `select c.id, count(m.*)::int as n from app.conversation c join app.message m on m.conversation_id = c.id and m.role = 'customer'
     where c.id = any($1) and m.created_at > coalesce((select max(created_at) from app.message x where x.conversation_id = c.id and x.role = 'human_agent'), c.created_at)
     group by c.id`, [ids])).rows.map((r) => [r.id, r.n])) : new Map();
  const queues = new Map((await tx.query(`select id, name from app.queue`)).rows.map((q) => [q.id, q.name]));
  const timers = await timersFor(tx, 'conversation', ids);
  const customers = new Map<string, Awaited<ReturnType<typeof customerSummary>>>();
  for (const cid of new Set(rows.map((r) => r.customer_id as string))) customers.set(cid, await customerSummary(tx, cid));
  return rows.map((c) => {
    const w = wi.get(c.id);
    const running = (timers.get(c.id) ?? []).filter((t) => !t.stoppedAt);
    return {
      id: c.id, workItemId: w?.id ?? null, channel: c.channel, customerId: c.customer_id, organizationId: c.organization_id,
      queue: queues.get(c.queue_id) ?? '—', queueId: c.queue_id, subject: c.subject ?? undefined,
      state: w ? w.state : c.state === 'closed' ? 'done' : 'pending', convState: c.state,
      priority: w?.priority ?? 50, language: c.language ?? 'en', messages: (msgs.get(c.id) ?? []).map(messageDto),
      handover: c.handover ?? undefined, sla: running[0], sentiment: (c.sentiment ?? []).map(Number), compliance: c.compliance_flags ?? [],
      unread: unread.get(c.id) ?? 0, waitingSince: c.last_customer_message_at && (unread.get(c.id) ?? 0) > 0 ? new Date(c.last_customer_message_at).getTime() : undefined,
      offeredAt: w?.offered_at ? new Date(w.offered_at).getTime() : undefined,
      offerTimeoutMs: w?.offer_expires_at && w?.offered_at ? new Date(w.offer_expires_at).getTime() - new Date(w.offered_at).getTime() : undefined,
      parkedUntil: w?.parked_until ? new Date(w.parked_until).getTime() : undefined,
      whatsappWindowClosesAt: c.whatsapp_window_expires_at ? new Date(c.whatsapp_window_expires_at).getTime() : undefined,
      channelConnectionId: c.channel_connection_id ?? undefined, subjectLine: c.subject ?? undefined,
      tags: c.tags ?? [], concurrencyCost: Number(w?.concurrency_cost ?? 0.5), aiHandled: c.ai_led, assignedUserId: c.assigned_user_id,
      customer: customers.get(c.customer_id) ?? null,
      createdAt: new Date(c.created_at).getTime(), closedAt: c.closed_at ? new Date(c.closed_at).getTime() : undefined,
    };
  });
}

const Send = z.object({ text: z.string().min(1).max(8000), internal: z.boolean().default(false),
  template: z.object({ name: z.string().min(1).max(512), language: z.string().min(2).max(15), params: z.array(z.string().max(1000)).max(10).default([]) }).optional() });
const Close = z.object({ dispositionCode: z.string().min(1).max(60), note: z.string().max(4000).default('') });
const Tags = z.object({ tags: z.array(z.string().min(1).max(40)).max(20) });

/**
 * How long an AI-led conversation may sit without a customer message before it closes on its own. A close
 * for inactivity is never a resolution (Part 21 §21.4.2): the ledger records it as contained, free.
 */
export const IDLE_CLOSE_MS: Record<Channel, number> = { web_chat: 30 * 60_000, whatsapp: 24 * 3600_000, email: 72 * 3600_000 };

export function registerConversation(app: FastifyInstance) {
  on('akili.conversation.message.received', 'svc-conversation.idle-close-schedule', async (e) => {
    const ctx = { tenantId: e.tenantId, orgIds: [e.organizationId] };
    await withTenant(ctx, async (tx) => {
      const c = (await tx.query(`select id, channel, ai_led, state from app.conversation where id = $1`, [e.data.conversationId])).rows[0];
      if (!c || c.state !== 'open' || !c.ai_led) return;
      await enqueue(tx, ctx, { kind: 'conversation.idle_close', organizationId: e.organizationId, dedupeKey: `idle:${e.data.messageId}`,
        payload: { conversationId: c.id }, runAt: new Date(Date.now() + IDLE_CLOSE_MS[c.channel as Channel]) });
    });
  });

  handleJob('conversation.idle_close', async (job) => {
    const ctx = { tenantId: job.tenantId, orgIds: [job.organizationId] };
    await withTenant(ctx, async (tx) => {
      const c = (await tx.query(`select * from app.conversation where id = $1 for update`, [job.payload.conversationId])).rows[0];
      if (!c || c.state !== 'open' || !c.ai_led || c.assigned_user_id || c.handover) return;
      const idleFor = Date.now() - new Date(c.last_customer_message_at ?? c.created_at).getTime();
      if (idleFor < IDLE_CLOSE_MS[c.channel as Channel] - 1000) return; // a later message scheduled its own check
      await closeConversation(tx, ctx, c, { by: 'system', reason: 'inactivity' });
    });
  });

  /** scope=mine: offered to or assigned to me. scope=open (supervisor): every open conversation in scope. */
  app.get('/v1/conversations', async (req) => {
    const p = requireUser(req);
    const q = req.query as { scope?: 'mine' | 'open' | 'ai'; limit?: string };
    const scope = q.scope ?? 'mine';
    if (scope !== 'mine') requireUser(req, 'supervisor');
    return withTenant(ctxOf(req, p), async (tx) => {
      const { rows } = await tx.query(
        scope === 'mine'
          ? `select c.* from app.conversation c where c.state = 'open' and (c.assigned_user_id = $1 or exists
               (select 1 from app.work_item w where w.conversation_id = c.id and w.state = 'offered' and w.offered_to = $1))
             order by c.updated_at desc limit 100`
          : scope === 'ai'
            ? `select c.* from app.conversation c where c.state = 'open' and c.ai_led and $1::uuid is not null order by c.updated_at desc limit 200`
            : `select c.* from app.conversation c where c.state = 'open' and $1::uuid is not null order by c.updated_at desc limit 200`,
        [p.userId]);
      return { items: await conversationDtos(tx, rows, scope === 'mine') };
    });
  });

  app.get('/v1/conversations/:id', async (req) => {
    const p = requireUser(req);
    const { id } = req.params as { id: string };
    return withTenant(ctxOf(req, p), async (tx) => {
      const c = (await tx.query(`select * from app.conversation where id = $1`, [id])).rows[0];
      if (!c) throw notFound('Conversation');
      const [dto] = await conversationDtos(tx, [c]);
      return { ...dto, customer: await customerSummary(tx, c.customer_id) };
    });
  });

  app.post('/v1/conversations/:id/messages', async (req, reply) => {
    const p = requireUser(req);
    const { id } = req.params as { id: string };
    const body = parse(Send, req.body);
    const ctx = ctxOf(req, p);
    const c = await withTenant(ctx, (tx) => tx.query(`select organization_id from app.conversation where id = $1`, [id]));
    if (!c.rows[0]) throw notFound('Conversation');
    return idempotent(req, reply, ctx, c.rows[0].organization_id, () => withTenant(ctx, async (tx) => {
      const conv = (await tx.query(`select * from app.conversation where id = $1 for update`, [id])).rows[0];
      if (conv.state !== 'open' && !body.internal) throw conflict('This conversation is closed');
      if (p.role === 'agent' && conv.assigned_user_id !== p.userId) throw conflict('This conversation is not assigned to you');
      if (!body.internal && conv.channel === 'whatsapp' && !body.template &&
          (!conv.whatsapp_window_expires_at || new Date(conv.whatsapp_window_expires_at) < new Date()))
        throw unprocessable('whatsapp_window_closed', 'The 24-hour WhatsApp window has closed. Send an approved template instead.');
      if (/\{\{[^}]+\}\}/.test(body.text)) throw badRequest('Fill in every {{placeholder}} before sending');
      const first = p.name.split(' ')[0];
      const msg = await addMessage(tx, ctx, {
        conversationId: id, role: 'human_agent', kind: body.internal ? 'note' : body.template ? 'template' : 'text', body: body.text, template: body.template ?? null,
        authorUserId: p.userId, authorName: `${first} ${p.name.split(' ')[1]?.[0] ?? ''}.`.replace(' .', ''),
        status: body.internal ? 'sent' : conv.channel === 'web_chat' ? 'delivered' : 'queued',
      });
      if (!body.internal) {
        await stopTimers(tx, 'conversation', id, ['first_response', 'next_response']);
        await tx.query(`update app.conversation set ai_led = false where id = $1`, [id]);
      }
      return { status: 201, body: messageDto(msg) };
    }));
  });

  app.post('/v1/conversations/:id/tags', async (req) => {
    const p = requireUser(req);
    const { id } = req.params as { id: string };
    const body = parse(Tags, req.body);
    return withTenant(ctxOf(req, p), async (tx) => {
      const conv = (await tx.query(`select assigned_user_id from app.conversation where id = $1 for update`, [id])).rows[0];
      if (!conv) throw notFound('Conversation');
      if (p.role === 'agent' && conv.assigned_user_id !== p.userId) throw conflict('This conversation is not assigned to you');
      await tx.query(`update app.conversation set tags = $2 where id = $1`, [id, body.tags]);
      return { tags: body.tags };
    });
  });

  /** Wrap-up: disposition and note, then the conversation and its work item close. */
  app.post('/v1/conversations/:id/close', async (req) => {
    const p = requireUser(req);
    const { id } = req.params as { id: string };
    const body = parse(Close, req.body);
    const ctx = ctxOf(req, p);
    return withTenant(ctx, async (tx) => {
      const conv = (await tx.query(`select * from app.conversation where id = $1 for update`, [id])).rows[0];
      if (!conv) throw notFound('Conversation');
      if (conv.state === 'closed') return { ok: true, alreadyClosed: true };
      // Agents close their own work; supervisors may close anything in their scope.
      if (p.role === 'agent' && conv.assigned_user_id !== p.userId) throw conflict('This conversation is not assigned to you');
      await closeConversation(tx, ctx, conv, { by: 'agent', dispositionCode: body.dispositionCode, note: body.note });
      await audit(tx, ctx, { organizationId: conv.organization_id, action: 'conversation.closed', objectType: 'conversation', objectId: id,
        after: { dispositionCode: body.dispositionCode } });
      return { ok: true };
    });
  });
}

/** Closes a conversation, its work item and its clocks, and emits conversation.closed. */
export async function closeConversation(tx: Tx, ctx: TenantContext, conv: any, o: { by: 'agent' | 'customer' | 'ai' | 'system'; dispositionCode?: string; note?: string;
  reason?: 'inactivity'; resolution?: { basis: 'customer_confirmed'; quote: string } }) {
  await tx.query(`update app.conversation set state = 'closed', closed_at = now(), disposition_code = coalesce($2, disposition_code),
                    wrap_note = coalesce($3, wrap_note) where id = $1`, [conv.id, o.dispositionCode ?? null, o.note ?? null]);
  await tx.query(`update app.work_item set state = 'done', closed_at = now() where conversation_id = $1 and state not in ('done', 'abandoned')`, [conv.id]);
  await stopTimers(tx, 'conversation', conv.id, ['first_response', 'next_response', 'resolution']);
  await emit(tx, ctx, { type: 'akili.conversation.conversation.closed', source: 'svc-conversation', subject: conv.id, organizationId: conv.organization_id,
    data: { conversationId: conv.id, by: o.by, dispositionCode: o.dispositionCode ?? null, aiLed: conv.ai_led, assignedUserId: conv.assigned_user_id,
      reason: o.reason ?? null, resolution: o.resolution ?? null } });
}

/** Starts the customer-waiting clock used by the desktop (next response while a human holds the conversation). */
export async function startNextResponseClock(tx: Tx, ctx: TenantContext, conv: any, targetMs = 120_000) {
  await startTimer(tx, ctx, { organizationId: conv.organization_id, subjectType: 'conversation', subjectId: conv.id, kind: 'next_response',
    targetMs, policyName: 'Chat next response' });
}

// ── Delivery state, written by gw-channel connectors through these functions (module boundary) ──────

const STATUS_RANK: Record<string, number> = { queued: 0, sent: 1, delivered: 2, read: 3, failed: 4 };

/** Outbound messages a connector still has to deliver, oldest first. */
export async function pendingOutbound(tx: Tx, conversationId: string) {
  return (await tx.query(`select * from app.message where conversation_id = $1 and role <> 'customer' and kind in ('text', 'template', 'disclosure', 'transition')
                          and external_id is null and status <> 'failed' order by created_at, id`, [conversationId])).rows;
}

/** Records the provider's id for a message the connector has handed over. */
export async function markSent(tx: Tx, messageId: string, externalId: string) {
  await tx.query(`update app.message set external_id = $2, status = case when status in ('delivered', 'read') then status else 'sent' end, delivery_error = null
                  where id = $1`, [messageId, externalId]);
}

/** Moves a message's delivery status forward (never backwards; failed is final). Returns the row when it changed. */
export async function setDeliveryStatus(tx: Tx, where: { messageId?: string; externalId?: string }, status: keyof typeof STATUS_RANK, error?: string | null) {
  const row = (await tx.query(`select * from app.message where ${where.messageId ? 'id = $1' : 'external_id = $1'} for update`, [where.messageId ?? where.externalId])).rows[0];
  if (!row || row.status === 'failed' || (STATUS_RANK[status]! <= STATUS_RANK[row.status]! && status !== 'failed')) return null;
  const r = await tx.query(`update app.message set status = $2, delivery_error = $3 where id = $1 returning *`, [row.id, status, error ?? null]);
  return r.rows[0];
}

/** The message ids (external) a conversation has seen, for email threading. */
export async function conversationByExternalIds(tx: Tx, organizationId: string, externalIds: string[]) {
  if (!externalIds.length) return null;
  return (await tx.query(`select c.* from app.message m join app.conversation c on c.id = m.conversation_id
                          where m.organization_id = $1 and m.external_id = any($2) order by m.created_at desc limit 1`, [organizationId, externalIds])).rows[0] ?? null;
}

/** The latest inbound message carrying an external id (the one a reply should thread under). */
export async function lastInbound(tx: Tx, conversationId: string) {
  return (await tx.query(`select * from app.message where conversation_id = $1 and role = 'customer' and external_id is not null order by created_at desc limit 1`, [conversationId])).rows[0] ?? null;
}

/** One conversation row (for modules that link to conversations, such as svc-ticket). */
/** Takes a conversation off an agent (forced offline, reassignment): it waits for the next person routing picks. */
export async function releaseAssignment(tx: Tx, conversationId: string, userId: string) {
  await tx.query(`update app.conversation set assigned_user_id = null where id = $1 and assigned_user_id = $2`, [conversationId, userId]);
}

export async function getConversation(tx: Tx, conversationId: string) {
  return (await tx.query(`select * from app.conversation where id = $1`, [conversationId])).rows[0] ?? null;
}

/** A conversation's customer-visible messages, oldest first (a ticket's public timeline). */
export async function publicMessages(tx: Tx, conversationId: string) {
  return (await tx.query(`select * from app.message where conversation_id = $1 and kind in ('text', 'template') order by created_at, id`, [conversationId])).rows;
}

// ── Read models for svc-analytics (module boundary: analytics asks, conversation answers) ───────────

/** Per UTC day, organisation, channel and language since `from`: what came in and how it went. */
export async function dailyConversationFacts(tx: Tx, from: Date) {
  return (await tx.query(
    `select date_trunc('day', c.created_at at time zone 'UTC') as day, c.organization_id, c.channel, coalesce(c.language, 'en') as language,
       count(*)::int as offered,
       count(*) filter (where c.ai_led)::int as eligible,
       count(*) filter (where not c.ai_led)::int as human_only,
       count(*) filter (where c.state = 'closed')::int as handled,
       count(*) filter (where c.state = 'closed' and c.assigned_user_id is not null)::int as human_handled,
       coalesce(sum(extract(epoch from c.closed_at - c.created_at)) filter (where c.state = 'closed' and c.assigned_user_id is not null), 0)::float as handle_sec,
       coalesce(sum(extract(epoch from f.first_reply - c.created_at)) filter (where f.first_reply is not null), 0)::float as frt_sec,
       count(f.first_reply)::int as frt_count,
       array_remove(array_agg(c.handover->>'reasonCode'), null) as reasons
     from app.conversation c
     left join lateral (select min(m.created_at) as first_reply from app.message m
                        where m.conversation_id = c.id and m.role in ('human_agent', 'ai_agent') and m.kind in ('text', 'template')) f on true
     where c.created_at >= $1
     group by 1, 2, 3, 4`, [from])).rows;
}

/** Per queue, today (UTC): AI-led conversations, how many the AI kept, how many it handed over, how many it holds now. */
export async function queueAiToday(tx: Tx) {
  return (await tx.query(
    `select queue_id, count(*)::int as eligible,
       count(*) filter (where handover is null and state = 'closed')::int as contained,
       count(*) filter (where handover is not null)::int as handovers,
       count(*) filter (where handover is null and state = 'open')::int as active
     from app.conversation where ai_led and created_at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC' group by queue_id`)).rows;
}

/** Open conversations for the supervisor's live monitor, newest activity first, with their recent messages. */
export async function liveConversations(tx: Tx, limit = 60) {
  const convs = (await tx.query(
    `select c.* from app.conversation c where c.state = 'open' order by c.updated_at desc limit $1`, [limit])).rows;
  if (!convs.length) return [];
  const msgs = (await tx.query(
    `select * from (select m.*, row_number() over (partition by m.conversation_id order by m.created_at desc, m.id desc) as rn
                    from app.message m where m.conversation_id = any($1)) x where rn <= 30 order by created_at, id`, [convs.map((c) => c.id)])).rows;
  return convs.map((c) => ({ ...c, messages: msgs.filter((m) => m.conversation_id === c.id).map(messageDto) }));
}
