import { emit } from '../../lib/events';
import type { TenantContext, Tx } from '../../lib/db';
import { enqueue, handleJob } from '../../lib/jobs';
import { withTenant } from '../../lib/db';
import { addBusinessMs, businessMs, closesAt, isOpen, toCalendar, type Calendar } from './calendar';

export type SlaKind = 'first_response' | 'next_response' | 'resolution' | 'customer_waiting';
export type SubjectType = 'ticket' | 'conversation';

export interface TimerRow {
  id: string; organization_id: string; subject_type: SubjectType; subject_id: string; kind: SlaKind; policy_name: string | null;
  started_at: Date; target_ms: string; paused_at: Date | null; pause_reason: string | null; paused_ms: string;
  stopped_at: Date | null; breached_at: Date | null; calendar: Calendar | null;
}

/** The business-hours calendar of an SLA policy (null: always open). */
async function calendarFor(tx: Tx, policyId: string | null | undefined): Promise<Calendar | null> {
  if (!policyId) return null;
  const r = (await tx.query(`select b.timezone, b.weekly, b.holidays from app.sla_policy s join app.business_hours b on b.id = s.business_hours_id
                             where s.id = $1`, [policyId])).rows[0];
  return toCalendar(r);
}

/** Starts a clock (idempotent per subject + kind while one is running) and schedules its warning and breach checks. */
export async function startTimer(tx: Tx, ctx: TenantContext, t: { organizationId: string; subjectType: SubjectType; subjectId: string;
  kind: SlaKind; targetMs: number; policyId?: string | null; policyName?: string | null }) {
  const running = await tx.query(`select id from app.sla_timer where subject_type = $1 and subject_id = $2 and kind = $3 and stopped_at is null`,
    [t.subjectType, t.subjectId, t.kind]);
  if (running.rows[0]) return running.rows[0].id as string;
  // Customer waiting is the time the customer actually waited: wall clock, never business hours.
  const calendar = t.kind === 'customer_waiting' ? null : await calendarFor(tx, t.policyId);
  const { rows } = await tx.query(
    `insert into app.sla_timer (tenant_id, organization_id, subject_type, subject_id, kind, policy_id, policy_name, target_ms, calendar)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
    [ctx.tenantId, t.organizationId, t.subjectType, t.subjectId, t.kind, t.policyId ?? null, t.policyName ?? null, t.targetMs, calendar ? JSON.stringify(calendar) : null]);
  await emit(tx, ctx, { type: 'akili.sla.timer.started', source: 'svc-sla', subject: rows[0].id, organizationId: t.organizationId,
    data: { timerId: rows[0].id, subjectType: t.subjectType, subjectId: t.subjectId, kind: t.kind, targetMs: t.targetMs } });
  await scheduleChecks(tx, ctx, t.organizationId, rows[0].id, t.targetMs, 0, calendar);
  return rows[0].id as string;
}

/** Checks at 75% and 100% of the target, in business time from now. A calendar that never opens schedules none. */
async function scheduleChecks(tx: Tx, ctx: TenantContext, organizationId: string, timerId: string, targetMs: number, elapsedMs: number, cal: Calendar | null) {
  const now = Date.now();
  const warnAt = addBusinessMs(cal, now, Math.max(0, targetMs * 0.75 - elapsedMs)); // amber at 25% remaining
  const breachAt = addBusinessMs(cal, now, Math.max(0, targetMs - elapsedMs));
  if (warnAt !== null) await enqueue(tx, ctx, { kind: 'sla.check', organizationId, payload: { timerId }, runAt: new Date(warnAt) });
  if (breachAt !== null) await enqueue(tx, ctx, { kind: 'sla.check', organizationId, payload: { timerId }, runAt: new Date(breachAt) });
}

/** Database time, so pause arithmetic agrees with the timestamps it is compared against. */
async function dbNow(tx: Tx): Promise<Date> {
  return (await tx.query(`select now() as t`)).rows[0].t as Date;
}

export async function stopTimers(tx: Tx, subjectType: SubjectType, subjectId: string, kinds: SlaKind[]) {
  const now = await dbNow(tx);
  const { rows } = await tx.query<TimerRow>(`select * from app.sla_timer where subject_type = $1 and subject_id = $2 and kind = any($3) and stopped_at is null for update`,
    [subjectType, subjectId, kinds]);
  for (const t of rows) {
    const pausedMore = t.paused_at ? businessMs(t.calendar, t.paused_at.getTime(), now.getTime()) : 0;
    await tx.query(`update app.sla_timer set stopped_at = $2, paused_ms = paused_ms + $3, paused_at = null where id = $1`, [t.id, now, pausedMore]);
  }
}

export async function pauseTimers(tx: Tx, ctx: TenantContext, subjectType: SubjectType, subjectId: string, reason: string,
  kinds: SlaKind[] = ['first_response', 'next_response', 'resolution']) {
  // Customer waiting time never pauses (Annex A §A.11.4).
  const { rows } = await tx.query(`update app.sla_timer set paused_at = now(), pause_reason = $3
    where subject_type = $1 and subject_id = $2 and stopped_at is null and paused_at is null and kind = any($4) and kind <> 'customer_waiting'
    returning id, organization_id`,
    [subjectType, subjectId, reason, kinds]);
  for (const r of rows)
    await emit(tx, ctx, { type: 'akili.sla.timer.paused', source: 'svc-sla', subject: r.id, organizationId: r.organization_id,
      data: { timerId: r.id, subjectType, subjectId, reason } });
}

export async function resumeTimers(tx: Tx, ctx: TenantContext, subjectType: SubjectType, subjectId: string) {
  const now = await dbNow(tx);
  const { rows } = await tx.query<TimerRow>(`select * from app.sla_timer where subject_type = $1 and subject_id = $2 and stopped_at is null and paused_at is not null for update`,
    [subjectType, subjectId]);
  for (const t of rows) {
    const pausedMs = Number(t.paused_ms) + businessMs(t.calendar, t.paused_at!.getTime(), now.getTime());
    await tx.query(`update app.sla_timer set paused_ms = $2, paused_at = null, pause_reason = null where id = $1`, [t.id, pausedMs]);
    const resumed = { ...t, paused_ms: String(pausedMs), paused_at: null };
    await scheduleChecks(tx, ctx, t.organization_id, t.id, Number(t.target_ms), elapsedMs(resumed, now.getTime()), t.calendar);
  }
}

/** Business time the clock has run: open time since it started, less open time spent paused. */
export function elapsedMs(t: TimerRow, now = Date.now()) {
  const end = t.stopped_at ? t.stopped_at.getTime() : t.paused_at ? t.paused_at.getTime() : now;
  return Math.max(0, businessMs(t.calendar, t.started_at.getTime(), end) - Number(t.paused_ms));
}

export const OUTSIDE_HOURS = 'Outside business hours';

/**
 * The shape the front ends render (SlaClock in @akili/testing). They count down as `targetMs - (now - startedAt)`,
 * so startedAt is the instant that makes that equal to the business time used. A running clock outside business
 * hours shows as paused; closesAt says when a running clock will next stop for the day.
 */
export function timerDto(t: TimerRow, now = Date.now()) {
  const el = elapsedMs(t, now);
  const closed = !t.stopped_at && !t.paused_at && !isOpen(t.calendar, now);
  const anchor = t.stopped_at?.getTime() ?? t.paused_at?.getTime() ?? now;
  const close = !t.stopped_at && !t.paused_at && !closed ? closesAt(t.calendar, now) : null;
  return {
    id: t.id, kind: t.kind, policy: t.policy_name ?? 'Default', startedAt: anchor - el, targetMs: Number(t.target_ms),
    pausedMs: Number(t.paused_ms), pausedAt: closed ? now : t.paused_at?.getTime(), pauseReason: closed ? OUTSIDE_HOURS : t.pause_reason ?? undefined,
    stoppedAt: t.stopped_at?.getTime(), breachedAt: t.breached_at?.getTime(), businessHours: !!t.calendar, closesAt: close ?? undefined,
  };
}

export async function timersFor(tx: Tx, subjectType: SubjectType, subjectIds: string[]) {
  if (!subjectIds.length) return new Map<string, ReturnType<typeof timerDto>[]>();
  const { rows } = await tx.query<TimerRow>(`select * from app.sla_timer where subject_type = $1 and subject_id = any($2) order by started_at`, [subjectType, subjectIds]);
  const m = new Map<string, ReturnType<typeof timerDto>[]>();
  for (const r of rows) m.set(r.subject_id, [...(m.get(r.subject_id) ?? []), timerDto(r)]);
  return m;
}

/** Policy arithmetic: per-priority targets from the policy, else the base target scaled by priority. */
export interface PolicyRow { id: string; name: string; first_response_s: number | null; next_response_s: number | null; resolution_s: number | null; targets: any }
const SCALE: Record<string, number> = { urgent: 0.25, high: 0.5, normal: 1, low: 2 };
export function policyTargets(p: PolicyRow | null, priority: string) {
  const t = p?.targets?.[priority] ?? {};
  const k = SCALE[priority] ?? 1;
  return {
    first_response: (t.first_response_s ?? Math.round((p?.first_response_s ?? 3600) * k)) * 1000,
    next_response: (t.next_response_s ?? Math.round((p?.next_response_s ?? 4 * 3600) * k)) * 1000,
    resolution: (t.resolution_s ?? Math.round((p?.resolution_s ?? 86400) * k)) * 1000,
  };
}

/** The SLA policy bound to a queue (the queue's own, else none: defaults apply). */
export async function policyForQueue(tx: Tx, queueId: string | null): Promise<PolicyRow | null> {
  if (!queueId) return null;
  return (await tx.query(`select s.* from app.queue q join app.sla_policy s on s.id = q.sla_policy_id where q.id = $1`, [queueId])).rows[0] ?? null;
}

/**
 * Recalculation on a priority or policy change (A.11.5): the new target is measured from the original
 * start; a target already exceeded breaches at once; a stopped or breached timer never changes.
 */
export async function retargetTimers(tx: Tx, ctx: TenantContext, subjectType: SubjectType, subjectId: string, targets: Partial<Record<SlaKind, number>>) {
  const { rows } = await tx.query<TimerRow>(`select * from app.sla_timer where subject_type = $1 and subject_id = $2 and stopped_at is null and breached_at is null for update`,
    [subjectType, subjectId]);
  const changed: { kind: SlaKind; before: number; after: number }[] = [];
  for (const t of rows) {
    const want = targets[t.kind];
    if (want === undefined || want === Number(t.target_ms)) continue;
    const el = elapsedMs(t);
    // A decrease never causes a retrospective breach with no chance to act: floor at now + 5 minutes.
    const target = want < Number(t.target_ms) ? Math.max(want, el + 5 * 60_000) : want;
    await tx.query(`update app.sla_timer set target_ms = $2, warned_at = null where id = $1`, [t.id, target]);
    changed.push({ kind: t.kind, before: Number(t.target_ms), after: target });
    if (!t.paused_at) await scheduleChecks(tx, ctx, t.organization_id, t.id, target, el, t.calendar);
  }
  return changed;
}

/** Whether a clock of this kind exists for the subject (running only, by default). */
export async function hasTimer(tx: Tx, subjectType: SubjectType, subjectId: string, kind: SlaKind, running = true) {
  return !!(await tx.query(`select 1 from app.sla_timer where subject_type = $1 and subject_id = $2 and kind = $3 ${running ? 'and stopped_at is null' : ''} limit 1`,
    [subjectType, subjectId, kind])).rows[0];
}

export function registerSla() {
  handleJob('sla.check', async (job) => {
    const ctx = { tenantId: job.tenantId, orgIds: [job.organizationId] };
    await withTenant(ctx, async (tx) => {
      const t = (await tx.query<TimerRow & { warned_at: Date | null }>(`select * from app.sla_timer where id = $1 for update`, [job.payload.timerId])).rows[0];
      if (!t || t.stopped_at || t.paused_at) return;
      const el = elapsedMs(t);
      const target = Number(t.target_ms);
      const base = { timerId: t.id, subjectType: t.subject_type, subjectId: t.subject_id, kind: t.kind };
      if (el >= target && !t.breached_at) {
        await tx.query(`update app.sla_timer set breached_at = now() where id = $1`, [t.id]);
        await emit(tx, ctx, { type: 'akili.sla.breach.occurred', source: 'svc-sla', subject: t.id, organizationId: t.organization_id, data: base });
      } else if (el >= target * 0.75 && !t.warned_at && el < target) {
        await tx.query(`update app.sla_timer set warned_at = now() where id = $1`, [t.id]);
        await emit(tx, ctx, { type: 'akili.sla.breach.imminent', source: 'svc-sla', subject: t.id, organizationId: t.organization_id,
          data: { ...base, remainingMs: target - el } });
      }
    });
  });
}
