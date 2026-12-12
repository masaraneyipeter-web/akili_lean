import type { FastifyInstance, FastifyBaseLogger } from 'fastify';
import { z } from 'zod';
import { appPool, tenantContext, withTenant, type TenantContext, type Tx } from '../../lib/db';
import { conflict, notFound, unprocessable } from '../../lib/errors';
import { emit, on } from '../../lib/events';
import { ctxOf, parse, requireUser } from '../../lib/http';
import { audit } from '../svc-audit';
import { addMessage, conversationDtos, releaseAssignment } from '../svc-conversation';
import { eligibleUser } from '../svc-identity';
import { setState } from '../svc-presence';
import { realtime } from '../svc-realtime';
import { startTimer } from '../svc-sla';

export interface EnqueueInput {
  organizationId: string;
  conversationId: string;
  customerId: string;
  queueId?: string | null;
  type?: 'chat' | 'email' | 'social_message';
  priority?: number;
  language?: string | null;
  context?: Record<string, unknown>;
}

const COST: Record<string, number> = { chat: 0.5, social_message: 0.34, email: 0.25 }; // §0.8 concurrency costs

export { tenantContext };

/**
 * Puts a conversation in front of humans: one live work item per conversation (idempotent), the
 * first-response clock from the queue's SLA policy, and routing.work_item.enqueued.
 */
export async function enqueueWork(tx: Tx, ctx: TenantContext, w: EnqueueInput) {
  const live = await tx.query(`select id from app.work_item where conversation_id = $1 and state not in ('done', 'abandoned')`, [w.conversationId]);
  if (live.rows[0]) return live.rows[0].id as string;
  const queueId = w.queueId ?? (await defaultQueue(tx, w.organizationId));
  const q = queueId ? (await tx.query(`select q.*, s.first_response_s, s.name as policy_name from app.queue q
                                       left join app.sla_policy s on s.id = q.sla_policy_id where q.id = $1`, [queueId])).rows[0] : null;
  const type = w.type ?? 'chat';
  const { rows } = await tx.query(
    `insert into app.work_item (tenant_id, organization_id, type, conversation_id, customer_id, queue_id, priority, required_skills,
       required_language, concurrency_cost, routing_context, enqueued_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
       $11::jsonb || jsonb_build_object('channel', (select channel from app.conversation where id = $4)), now()) returning id`,
    [ctx.tenantId, w.organizationId, type, w.conversationId, w.customerId, queueId, Math.max(0, Math.min(100, w.priority ?? 50)),
      q?.required_skills ?? [], w.language ?? q?.language ?? null, COST[type] ?? 0.5, w.context ?? {}]);
  await tx.query(`update app.conversation set queue_id = $2, ai_led = false, assigned_user_id = null where id = $1`, [w.conversationId, queueId]);
  await startTimer(tx, ctx, { organizationId: w.organizationId, subjectType: 'conversation', subjectId: w.conversationId, kind: 'first_response',
    targetMs: (q?.first_response_s ?? 120) * 1000, policyId: q?.sla_policy_id ?? null, policyName: q?.policy_name ?? 'Default' });
  await emit(tx, ctx, { type: 'akili.routing.work_item.enqueued', source: 'svc-routing', subject: rows[0].id, organizationId: w.organizationId,
    data: { workItemId: rows[0].id, conversationId: w.conversationId, queueId, priority: w.priority ?? 50 } });
  return rows[0].id as string;
}

async function defaultQueue(tx: Tx, organizationId: string): Promise<string | null> {
  const r = await tx.query(`select id from app.queue where organization_id = $1 order by created_at limit 1`, [organizationId]);
  return r.rows[0]?.id ?? null;
}

interface Offer { userId: string; workItemId: string; conversationId: string }

/**
 * One routing pass for a tenant: expire stale offers, return parked work, then offer each pending item
 * (highest priority, then oldest) to the best eligible agent. Returns the offers made, pushed after commit.
 */
export async function routeTenant(tenantId: string, log?: FastifyBaseLogger): Promise<Offer[]> {
  const ctx = await tenantContext(tenantId);
  const offers = await withTenant(ctx, async (tx) => {
    await tx.query('select pg_advisory_xact_lock(hashtext($1))', [`route:${tenantId}`]);
    const expired = await tx.query(
      `update app.work_item set state = 'pending', rejected_by = array_append(rejected_by, offered_to), offered_to = null, offered_at = null,
         offer_expires_at = null where state = 'offered' and offer_expires_at < now() returning id, organization_id, offered_to, conversation_id`);
    for (const x of expired.rows)
      await emit(tx, ctx, { type: 'akili.routing.work_item.rejected', source: 'svc-routing', subject: x.id, organizationId: x.organization_id,
        data: { workItemId: x.id, conversationId: x.conversation_id, reason: 'offer_timeout' } });
    await tx.query(`update app.work_item set state = 'active', parked_until = null where state = 'parked' and parked_until < now()`);

    const pending = (await tx.query(
      `select w.*, q.routing_method, q.offer_timeout_s from app.work_item w left join app.queue q on q.id = w.queue_id
       where w.state = 'pending' order by w.priority desc, w.enqueued_at limit 50 for update of w skip locked`)).rows;
    const made: Offer[] = [];
    for (const w of pending) {
      const agent = (await tx.query(
        `with load as (
           select assigned_user_id as uid, sum(concurrency_cost) as used from app.work_item
           where state in ('active', 'wrapping') and assigned_user_id is not null group by assigned_user_id
           union all
           select offered_to, sum(concurrency_cost) from app.work_item where state = 'offered' group by offered_to)
         select u.id, coalesce((select sum(used) from load where uid = u.id), 0) as used, u.capacity, pr.last_assigned_at
         from app.app_user u
         join app.agent_presence pr on pr.user_id = u.id
         join app.user_org_access a on a.user_id = u.id and a.organization_id = $1
         where u.status = 'active' and pr.state in ('available', 'on_interaction')
           and not (u.id = any($2::uuid[]))
           and ($3::uuid is null or not exists (select 1 from app.queue_member m where m.queue_id = $3)
                or exists (select 1 from app.queue_member m where m.queue_id = $3 and m.user_id = u.id))
           and ($4::text is null or cardinality(u.languages) = 0 or split_part($4, '-', 1) = any(select split_part(l, '-', 1) from unnest(u.languages) l))
           and not exists (select 1 from unnest($5::uuid[]) rs where not exists
                (select 1 from app.agent_skill s where s.user_id = u.id and s.skill_id = rs))
           and coalesce((select sum(used) from load where uid = u.id), 0) + $6 <= u.capacity
         order by case when $7 = 'least_occupied' then coalesce((select sum(used) from load where uid = u.id), 0) / u.capacity else 0 end,
                  pr.last_assigned_at nulls first
         limit 1`,
        [w.organization_id, w.rejected_by, w.queue_id, w.required_language, w.required_skills, w.concurrency_cost, w.routing_method ?? 'longest_idle'])).rows[0];
      if (!agent) continue;
      await tx.query(`update app.work_item set state = 'offered', offered_to = $2, offered_at = now(),
                        offer_expires_at = now() + make_interval(secs => $3) where id = $1`, [w.id, agent.id, w.offer_timeout_s ?? 30]);
      await tx.query(`update app.agent_presence set last_assigned_at = now() where user_id = $1`, [agent.id]);
      made.push({ userId: agent.id, workItemId: w.id, conversationId: w.conversation_id });
    }
    return made;
  });
  if (offers.length) await pushOffers(ctx, offers);
  if (offers.length) log?.info({ tenant_id: tenantId, offers: offers.length }, 'routing offers made');
  return offers;
}

/**
 * Offers go out after commit with the conversation snapshot: the customer's first messages were fanned out
 * before anyone was offered the work, so the offer itself must carry them.
 */
async function pushOffers(ctx: TenantContext, offers: Offer[]) {
  const convs = await withTenant(ctx, async (tx) => {
    const { rows } = await tx.query(`select * from app.conversation where id = any($1::uuid[])`, [offers.map((o) => o.conversationId)]);
    return conversationDtos(tx, rows);
  });
  for (const o of offers) {
    const w = await withTenant(ctx, (tx) => tx.query(`select offer_expires_at from app.work_item where id = $1`, [o.workItemId]));
    realtime.toUser(o.userId, { type: 'offer', workItemId: o.workItemId, conversationId: o.conversationId,
      expiresAt: w.rows[0]?.offer_expires_at ?? null, conversation: convs.find((c: { id: string }) => c.id === o.conversationId) ?? null });
  }
}

/** Periodic sweep across tenants with routable work (in-process; ADR-017). */
/**
 * An agent went offline (a supervisor forced it, or they signed off): their offers and their open
 * conversations go back to the queue so no customer waits on someone who is not there. Work in
 * wrap-up stays: the conversation is already over and only the agent can finish its notes.
 */
export async function releaseAgentWork(tenantId: string, userId: string) {
  const ctx = await tenantContext(tenantId);
  return withTenant(ctx, async (tx) => {
    const { rows } = await tx.query(
      `select id, conversation_id, organization_id, state from app.work_item
       where (assigned_user_id = $1 and state in ('assigned', 'active', 'parked')) or (offered_to = $1 and state = 'offered')
       for update`, [userId]);
    for (const w of rows) {
      await tx.query(`update app.work_item set state = 'pending', assigned_user_id = null, offered_to = null, offered_at = null,
                        offer_expires_at = null, parked_until = null where id = $1`, [w.id]);
      if (w.state === 'offered') continue;
      await releaseAssignment(tx, w.conversation_id, userId);
      await addMessage(tx, { ...ctx, orgIds: [w.organization_id] }, { conversationId: w.conversation_id, role: 'system', kind: 'transition',
        body: 'Transferring you to another member of the team.' });
      await emit(tx, ctx, { type: 'akili.routing.work_item.enqueued', source: 'svc-routing', subject: w.id, organizationId: w.organization_id,
        data: { workItemId: w.id, conversationId: w.conversation_id, reason: 'agent_offline' } });
    }
    return rows.length;
  });
}

export function startRouter(log: FastifyBaseLogger) {
  let busy = false;
  const sweep = async () => {
    if (busy) return;
    busy = true;
    try {
      const { rows } = await appPool().query(`select distinct tenant_id from platform.routable_scopes()`);
      for (const r of rows) await routeTenant(r.tenant_id, log);
    } catch (e) {
      log.error({ err: e }, 'routing sweep failed');
    } finally {
      busy = false;
    }
  };
  const t = setInterval(() => void sweep(), 3000);
  on('akili.routing.work_item.enqueued', 'svc-routing.route', (e) => routeTenant(e.tenantId, log).then(() => {}));
  on('akili.agent.state.changed', 'svc-routing.route-on-presence', (e) => (e.data.state === 'available' ? routeTenant(e.tenantId, log).then(() => {}) : undefined));
  on('akili.conversation.conversation.closed', 'svc-routing.route-on-capacity', (e) => routeTenant(e.tenantId, log).then(() => {}));
  return () => clearInterval(t);
}

const Reject = z.object({ reason: z.string().min(2).max(200) });
const Park = z.object({ minutes: z.number().int().min(1).max(7 * 24 * 60), reason: z.string().min(2).max(200) });
const Transfer = z.object({ queueId: z.string().uuid().optional(), userId: z.string().uuid().optional(), note: z.string().max(2000).default('') })
  .refine((v) => !!v.queueId !== !!v.userId, 'Give exactly one of queueId or userId');

export function registerRouting(app: FastifyInstance) {
  // A consumer, not part of the router loop, so the release also happens where routing runs elsewhere.
  on('akili.agent.state.changed', 'svc-routing.release-on-offline', async (e) => {
    if (e.data.state !== 'offline') return;
    if (await releaseAgentWork(e.tenantId, e.data.userId)) await routeTenant(e.tenantId, app.log);
  });
  app.post('/v1/work-items/:id/accept', async (req) => {
    const p = requireUser(req);
    const { id } = req.params as { id: string };
    const ctx = ctxOf(req, p);
    const out = await withTenant(ctx, async (tx) => {
      const w = (await tx.query(`select * from app.work_item where id = $1 for update`, [id])).rows[0];
      if (!w) throw notFound('Work item');
      if (w.state !== 'offered' || w.offered_to !== p.userId) throw conflict('This offer is no longer yours to accept');
      await tx.query(`update app.work_item set state = 'active', assigned_user_id = $2, first_assigned_at = coalesce(first_assigned_at, now()),
                        offered_to = null, offer_expires_at = null where id = $1`, [id, p.userId]);
      await tx.query(`update app.conversation set assigned_user_id = $2, ai_led = false where id = $1`, [w.conversation_id, p.userId]);
      await addMessage(tx, ctx, { conversationId: w.conversation_id, role: 'system', kind: 'transition', body: `${p.name.split(' ')[0]} joined the conversation` });
      await emit(tx, ctx, { type: 'akili.routing.work_item.assigned', source: 'svc-routing', subject: id, organizationId: w.organization_id,
        data: { workItemId: id, conversationId: w.conversation_id, userId: p.userId, agentName: p.name } });
      return { ok: true, conversationId: w.conversation_id };
    });
    // After commit. The presence row lives in the agent's home organisation, which may be outside the request's narrowed set.
    const wide = await tenantContext(p.tenantId);
    await withTenant(wide, (tx) => setState(tx, wide, p.userId, 'on_interaction'));
    return out;
  });

  app.post('/v1/work-items/:id/reject', async (req) => {
    const p = requireUser(req);
    const { id } = req.params as { id: string };
    const body = parse(Reject, req.body);
    const ctx = ctxOf(req, p);
    await withTenant(ctx, async (tx) => {
      const w = (await tx.query(`select * from app.work_item where id = $1 for update`, [id])).rows[0];
      if (!w) throw notFound('Work item');
      if (w.state !== 'offered' || w.offered_to !== p.userId) throw conflict('This offer is no longer yours');
      await tx.query(`update app.work_item set state = 'pending', offered_to = null, offered_at = null, offer_expires_at = null,
                        rejected_by = array_append(rejected_by, $2) where id = $1`, [id, p.userId]);
      await emit(tx, ctx, { type: 'akili.routing.work_item.rejected', source: 'svc-routing', subject: id, organizationId: w.organization_id,
        data: { workItemId: id, conversationId: w.conversation_id, userId: p.userId, reason: body.reason } });
    });
    void routeTenant(p.tenantId, req.log);
    return { ok: true };
  });

  app.post('/v1/work-items/:id/park', async (req) => {
    const p = requireUser(req);
    const { id } = req.params as { id: string };
    const body = parse(Park, req.body);
    return withTenant(ctxOf(req, p), async (tx) => {
      const r = await tx.query(`update app.work_item set state = 'parked', parked_until = now() + make_interval(mins => $3),
        routing_context = routing_context || jsonb_build_object('parkReason', $4::text)
        where id = $1 and assigned_user_id = $2 and state = 'active' returning id`, [id, p.userId, body.minutes, body.reason]);
      if (!r.rows[0]) throw conflict('Only your active work can be parked');
      return { ok: true };
    });
  });

  app.post('/v1/work-items/:id/unpark', async (req) => {
    const p = requireUser(req);
    const { id } = req.params as { id: string };
    return withTenant(ctxOf(req, p), async (tx) => {
      const r = await tx.query(`update app.work_item set state = 'active', parked_until = null where id = $1 and assigned_user_id = $2 and state = 'parked' returning id`, [id, p.userId]);
      if (!r.rows[0]) throw conflict('Nothing parked to resume');
      return { ok: true };
    });
  });

  app.post('/v1/work-items/:id/transfer', async (req) => {
    const p = requireUser(req);
    const { id } = req.params as { id: string };
    const body = parse(Transfer, req.body);
    const ctx = ctxOf(req, p);
    await withTenant(ctx, async (tx) => {
      const w = (await tx.query(`select * from app.work_item where id = $1 for update`, [id])).rows[0];
      if (!w) throw notFound('Work item');
      if (w.assigned_user_id !== p.userId && p.role === 'agent') throw conflict('Only the assigned agent can transfer this');
      // The target must be able to see this work: an active colleague with access to the organisation, or a queue in scope.
      if (body.userId && !(await eligibleUser(tx, body.userId, w.organization_id)))
        throw unprocessable('not_eligible', 'That person cannot take work for this organisation');
      if (body.queueId && !(await tx.query(`select 1 from app.queue where id = $1 and organization_id = $2`, [body.queueId, w.organization_id])).rows[0])
        throw unprocessable('not_eligible', 'That queue does not belong to this organisation');
      if (body.note) await addMessage(tx, ctx, { conversationId: w.conversation_id, role: 'human_agent', kind: 'note', body: body.note, authorUserId: p.userId, authorName: p.name });
      if (body.queueId) {
        await tx.query(`update app.work_item set state = 'pending', queue_id = $2, assigned_user_id = null, rejected_by = '{}' where id = $1`, [id, body.queueId]);
        await tx.query(`update app.conversation set queue_id = $2, assigned_user_id = null where id = $1`, [w.conversation_id, body.queueId]);
      } else {
        await tx.query(`update app.work_item set state = 'offered', offered_to = $2, offered_at = now(), offer_expires_at = now() + interval '60 seconds',
                          assigned_user_id = null where id = $1`, [id, body.userId]);
        await tx.query(`update app.conversation set assigned_user_id = null where id = $1`, [w.conversation_id]);
      }
      await addMessage(tx, ctx, { conversationId: w.conversation_id, role: 'system', kind: 'transition', body: 'Transferring you to a colleague who can help with this.' });
      await audit(tx, ctx, { organizationId: w.organization_id, action: 'work_item.transferred', objectType: 'work_item', objectId: id, after: body });
    });
    if (body.userId) realtime.toUser(body.userId, { type: 'offer', workItemId: id });
    void routeTenant(p.tenantId, req.log);
    return { ok: true };
  });

  /** Queue runtime state for supervisors (svc-routing owns runtime state; definitions are svc-config's). */
  app.get('/v1/queues/live', async (req) => {
    const p = requireUser(req, 'supervisor');
    return withTenant(ctxOf(req, p), async (tx) => ({ items: await queueFloor(tx) }));
  });
}

/** Service level threshold for "answered in time" when a queue has no explicit one (80/60 convention). */
export const SL_THRESHOLD_S = 60;

/** Each queue right now and so far today (UTC): waiting, staffing, offered, answered in time, abandoned. */
/** Abandons this quick are misdials or reloads: counted apart and left out of service level, on the floor and in reports alike. */
const SHORT_ABANDON_S = 5;

/**
 * One definition of abandonment and service level for every read model over work items (alias `a`):
 * abandoned, short_abandons, sl_eligible (answered, or abandoned after the short-abandon window), sl_met.
 */
function slFacts(a: string) {
  const unanswered = `${a}.state in ('done', 'abandoned') and ${a}.first_assigned_at is null`;
  const short = `coalesce(${a}.closed_at, now()) - ${a}.enqueued_at <= make_interval(secs => ${SHORT_ABANDON_S})`;
  return `count(*) filter (where ${unanswered} and not (${short}))::int as abandoned,
       count(*) filter (where ${unanswered} and ${short})::int as short_abandons,
       count(*) filter (where ${a}.first_assigned_at is not null or (${unanswered} and not (${short})))::int as sl_eligible,
       count(*) filter (where ${a}.first_assigned_at - ${a}.enqueued_at <= make_interval(secs => ${SL_THRESHOLD_S}))::int as sl_met`;
}

export async function queueFloor(tx: Tx) {
  return (await tx.query(
    `select q.id, q.name, q.organization_id, q.channels, q.language,
       count(w.*) filter (where w.state in ('pending', 'offered'))::int as waiting,
       extract(epoch from now() - min(w.enqueued_at) filter (where w.state in ('pending', 'offered')))::int as longest_wait_s,
       min(w.enqueued_at) filter (where w.state in ('pending', 'offered')) as oldest_at,
       count(w.*) filter (where w.state in ('assigned', 'active', 'parked', 'wrapping'))::int as active,
       array_remove(array_agg(extract(epoch from now() - w.enqueued_at)::int) filter (where w.state in ('pending', 'offered')), null) as waits,
       (select count(*)::int from app.queue_member m join app.agent_presence pr on pr.user_id = m.user_id
          where m.queue_id = q.id and pr.state in ('available', 'on_interaction')) as agents_available,
       (select count(*)::int from app.queue_member m join app.agent_presence pr on pr.user_id = m.user_id
          where m.queue_id = q.id and pr.state <> 'offline') as agents_staffed,
       (select count(*)::int from app.queue_member m where m.queue_id = q.id) as agents_total,
       t.offered, t.handled, t.abandoned, t.sl_eligible, t.sl_met, t.asa_s
     from app.queue q
     left join app.work_item w on w.queue_id = q.id and w.state in ('pending', 'offered', 'assigned', 'active', 'parked', 'wrapping')
     left join lateral (
       select count(*)::int as offered,
              count(*) filter (where x.first_assigned_at is not null)::int as handled,
              ${slFacts('x')},
              coalesce(avg(extract(epoch from x.first_assigned_at - x.enqueued_at)) filter (where x.first_assigned_at is not null), 0)::float as asa_s
       from app.work_item x where x.queue_id = q.id and x.enqueued_at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC') t on true
     group by q.id, t.offered, t.handled, t.abandoned, t.sl_eligible, t.sl_met, t.asa_s order by q.name`)).rows;
}

/** Per UTC day, organisation and channel: abandoned in queue and answered within the service-level threshold. */
export async function dailyRoutingFacts(tx: Tx, from: Date) {
  return (await tx.query(
    `select date_trunc('day', w.enqueued_at at time zone 'UTC') as day, w.organization_id,
       case w.type when 'email' then 'email' else coalesce(w.routing_context->>'channel', 'web_chat') end as channel,
       ${slFacts('w')}
     from app.work_item w where w.enqueued_at >= $1 group by 1, 2, 3`, [from])).rows;
}

/** Each person's routed work: what they hold now, how loaded they are, and today's handled count and handle time. */
export async function agentWorkload(tx: Tx) {
  return (await tx.query(
    `select w.assigned_user_id as user_id,
       coalesce(sum(w.concurrency_cost) filter (where w.state in ('active', 'wrapping')), 0)::float as load,
       coalesce(json_agg(json_build_object('conversationId', w.conversation_id, 'customerId', w.customer_id, 'type', w.type, 'channel', w.routing_context->>'channel'))
         filter (where w.state in ('active', 'parked', 'wrapping')), '[]') as active,
       count(*) filter (where w.state = 'done' and w.closed_at > date_trunc('day', now()))::int as handled_today,
       coalesce(avg(extract(epoch from w.closed_at - w.first_assigned_at)) filter (where w.state = 'done' and w.closed_at > date_trunc('day', now())), 0)::float as aht_s
     from app.work_item w where w.assigned_user_id is not null and (w.state in ('active', 'parked', 'wrapping') or w.closed_at > date_trunc('day', now()))
     group by w.assigned_user_id`)).rows;
}
