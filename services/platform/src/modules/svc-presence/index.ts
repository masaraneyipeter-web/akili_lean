import type { FastifyBaseLogger, FastifyInstance } from 'fastify';
import { z } from 'zod';
import { tenantContext, withTenant, type TenantContext, type Tx } from '../../lib/db';
import { conflict, notFound } from '../../lib/errors';
import { emit, on } from '../../lib/events';
import { ctxOf, parse, requireUser, type Principal } from '../../lib/http';
import { audit } from '../svc-audit';
import { realtime } from '../svc-realtime';

export const AGENT_STATES = ['available', 'on_interaction', 'wrap_up', 'break', 'lunch', 'training', 'meeting', 'coaching', 'offline'] as const;
export type AgentState = (typeof AGENT_STATES)[number];
/** States an agent chooses; on_interaction and wrap_up follow from work. */
const CHOSEN = ['available', 'break', 'lunch', 'training', 'meeting', 'coaching', 'offline'] as const;

const DISCONNECT_GRACE_MS = 90_000;

function presenceDto(r: any) {
  return { userId: r.user_id, state: r.state, reason: r.reason, pendingState: r.pending_state, since: r.state_since, lastAssignedAt: r.last_assigned_at };
}

async function activeLoad(tx: Tx, userId: string) {
  const r = await tx.query(`select count(*)::int as n from app.work_item where assigned_user_id = $1 and state in ('active', 'parked', 'wrapping')`, [userId]);
  return r.rows[0].n as number;
}

/**
 * Sets an agent's state. A chosen non-working state while work is still open is held as pending_state and
 * applied when the last item finishes (the agent is never yanked out of a live conversation).
 */
export async function setState(tx: Tx, ctx: TenantContext, userId: string, state: AgentState, o: { reason?: string | null; by?: string | null; force?: boolean } = {}) {
  const cur = (await tx.query(`select * from app.agent_presence where user_id = $1 for update`, [userId])).rows[0];
  if (!cur) throw notFound('Agent presence');
  const busy = await activeLoad(tx, userId);
  if (!o.force && busy > 0 && state !== 'available' && state !== 'on_interaction' && state !== 'wrap_up') {
    await tx.query(`update app.agent_presence set pending_state = $2, reason = coalesce($3, reason) where user_id = $1`, [userId, state, o.reason ?? null]);
    return { ...presenceDto({ ...cur, pending_state: state }), deferred: true };
  }
  const next = state === 'available' && busy > 0 ? 'on_interaction' : state;
  if (cur.state === next && !cur.pending_state) return presenceDto(cur);
  const r = (await tx.query(
    `update app.agent_presence set state = $2, reason = $3, pending_state = null, state_since = now(), last_seen_at = now()
     where user_id = $1 returning *`, [userId, next, o.reason ?? null])).rows[0];
  await emit(tx, ctx, { type: 'akili.agent.state.changed', source: 'svc-presence', subject: userId, organizationId: cur.organization_id,
    data: { userId, from: cur.state, state: next, reason: o.reason ?? null, by: o.by ?? userId } });
  return presenceDto(r);
}

/** After an item finishes: wrap_up if the agent has nothing else, then any pending state. */
export async function afterWorkFinished(tx: Tx, ctx: TenantContext, userId: string) {
  const busy = await activeLoad(tx, userId);
  if (busy > 0) return;
  const cur = (await tx.query(`select * from app.agent_presence where user_id = $1`, [userId])).rows[0];
  if (!cur) return;
  if (cur.pending_state) return setState(tx, ctx, userId, cur.pending_state, { reason: cur.reason });
  if (cur.state === 'on_interaction') return setState(tx, ctx, userId, 'available');
}

const SetState = z.object({ state: z.enum(CHOSEN), reason: z.string().max(80).optional() });

export function registerPresence(app: FastifyInstance, log: FastifyBaseLogger) {
  app.get('/v1/me/state', async (req) => {
    const p = requireUser(req);
    return withTenant(ctxOf(req, p), async (tx) => {
      const r = (await tx.query(`select * from app.agent_presence where user_id = $1`, [p.userId])).rows[0];
      if (!r) throw notFound('Agent presence');
      return presenceDto(r);
    });
  });

  app.put('/v1/me/state', async (req) => {
    const p = requireUser(req);
    const body = parse(SetState, req.body);
    return withTenant(ctxOf(req, p), (tx) => setState(tx, ctxOf(req, p), p.userId, body.state, { reason: body.reason ?? null }));
  });

  /** Wrap-up is finished from the desktop: release any wrapping items and move on. */
  app.post('/v1/me/wrap-up/complete', async (req) => {
    const p = requireUser(req);
    const ctx = ctxOf(req, p);
    return withTenant(ctx, async (tx) => {
      await tx.query(`update app.work_item set state = 'done', closed_at = now() where assigned_user_id = $1 and state = 'wrapping'`, [p.userId]);
      return (await afterWorkFinished(tx, ctx, p.userId)) ?? { ok: true };
    });
  });

  /** Supervisor force-state (audited, with a reason). */
  app.put('/v1/agents/:id/state', async (req) => {
    const p = requireUser(req, 'supervisor');
    const { id } = req.params as { id: string };
    const body = parse(SetState.extend({ reason: z.string().min(3).max(200) }), req.body);
    const ctx = ctxOf(req, p);
    return withTenant(ctx, async (tx) => {
      const target = (await tx.query(`select id, organization_id from app.app_user where id = $1`, [id])).rows[0];
      if (!target) throw notFound('Agent');
      if (target.id === p.userId) throw conflict('Use your own state menu');
      const r = await setState(tx, ctx, id, body.state, { reason: body.reason, by: p.userId, force: true });
      await audit(tx, ctx, { organizationId: target.organization_id, action: 'agent.state.forced', objectType: 'app_user', objectId: id,
        after: { state: body.state }, reason: body.reason });
      realtime.toUser(id, { type: 'state.forced', state: body.state, reason: body.reason, by: p.name });
      return r;
    });
  });

  /** Agent roster with live state and load, for supervisors. */
  app.get('/v1/agents', async (req) => {
    const p = requireUser(req, 'supervisor');
    return withTenant(ctxOf(req, p), async (tx) => {
      const { rows } = await tx.query(
        `select u.id, u.name, u.email, u.role, u.languages, u.capacity, u.organization_id, pr.state, pr.reason, pr.pending_state, pr.state_since,
           coalesce((select sum(concurrency_cost) from app.work_item w where w.assigned_user_id = u.id and w.state in ('active', 'wrapping')), 0)::float as load,
           (select count(*)::int from app.work_item w where w.assigned_user_id = u.id and w.state in ('active', 'parked', 'wrapping')) as active_items,
           (select count(*)::int from app.conversation c where c.assigned_user_id = u.id and c.closed_at > date_trunc('day', now())) as handled_today
         from app.app_user u join app.agent_presence pr on pr.user_id = u.id where u.status = 'active' order by u.name`);
      return { items: rows.map((r) => ({ ...r, online: realtime.isOnline(r.id) })) };
    });
  });

  // A socket that drops and does not return within the grace period goes offline; work in flight stays assigned.
  const timers = new Map<string, NodeJS.Timeout>();
  realtime.onStaffDisconnect((p: Principal) => {
    clearTimeout(timers.get(p.userId));
    timers.set(p.userId, setTimeout(() => {
      timers.delete(p.userId);
      if (realtime.isOnline(p.userId)) return;
      const ctx = { tenantId: p.tenantId, orgIds: p.orgIds, userId: p.userId };
      withTenant(ctx, (tx) => setState(tx, ctx, p.userId, 'offline', { reason: 'Disconnected', force: true }))
        .catch((e) => log.error({ err: e, tenant_id: p.tenantId }, 'presence: offline on disconnect failed'));
    }, DISCONNECT_GRACE_MS));
  });
  realtime.onStaffMessage((p, msg) => {
    if (msg?.type !== 'heartbeat') return;
    const ctx = { tenantId: p.tenantId, orgIds: p.orgIds };
    void withTenant(ctx, (tx) => tx.query(`update app.agent_presence set last_seen_at = now() where user_id = $1`, [p.userId])).catch(() => {});
  });

  // A finished conversation frees capacity: back to available (or the state the agent asked for).
  on('akili.conversation.conversation.closed', 'svc-presence.after-close', async (e) => {
    if (!e.data.assignedUserId) return;
    // The agent's presence row lives in their home organisation, which may differ from the conversation's.
    const full = await tenantContext(e.tenantId);
    await withTenant(full, (tx) => afterWorkFinished(tx, full, e.data.assignedUserId));
  });

  // Live state to supervisors and to the agent's own other tabs.
  on('akili.agent.state.changed', 'svc-presence.push', (e) => {
    realtime.toUser(e.data.userId, { type: 'state', state: e.data.state, reason: e.data.reason });
  });
}

/** Every active person with their presence state (the supervisor floor adds routing's workload). */
export async function agentFloor(tx: Tx) {
  const { rows } = await tx.query(
    `select u.id, u.name, u.email, u.role, u.languages, u.capacity, u.organization_id, pr.state, pr.reason, pr.pending_state, pr.state_since,
       array(select a.organization_id from app.user_org_access a where a.user_id = u.id) as organization_ids
     from app.app_user u join app.agent_presence pr on pr.user_id = u.id where u.status = 'active' order by u.name`);
  return rows.map((r) => ({ ...r, online: realtime.isOnline(r.id) }));
}
