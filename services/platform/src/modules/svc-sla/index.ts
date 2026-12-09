import { emit } from '../../lib/events';
import type { TenantContext, Tx } from '../../lib/db';
import { enqueue, handleJob } from '../../lib/jobs';
import { withTenant } from '../../lib/db';

export type SlaKind = 'first_response' | 'next_response' | 'resolution';
export type SubjectType = 'ticket' | 'conversation';

export interface TimerRow {
  id: string; organization_id: string; subject_type: SubjectType; subject_id: string; kind: SlaKind; policy_name: string | null;
  started_at: Date; target_ms: string; paused_at: Date | null; pause_reason: string | null; paused_ms: string;
  stopped_at: Date | null; breached_at: Date | null;
}

/** Starts a clock (idempotent per subject + kind while one is running) and schedules its warning and breach checks. */
export async function startTimer(tx: Tx, ctx: TenantContext, t: { organizationId: string; subjectType: SubjectType; subjectId: string;
  kind: SlaKind; targetMs: number; policyId?: string | null; policyName?: string | null }) {
  const running = await tx.query(`select id from app.sla_timer where subject_type = $1 and subject_id = $2 and kind = $3 and stopped_at is null`,
    [t.subjectType, t.subjectId, t.kind]);
  if (running.rows[0]) return running.rows[0].id as string;
  const { rows } = await tx.query(
    `insert into app.sla_timer (tenant_id, organization_id, subject_type, subject_id, kind, policy_id, policy_name, target_ms)
     values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
    [ctx.tenantId, t.organizationId, t.subjectType, t.subjectId, t.kind, t.policyId ?? null, t.policyName ?? null, t.targetMs]);
  await emit(tx, ctx, { type: 'akili.sla.timer.started', source: 'svc-sla', subject: rows[0].id, organizationId: t.organizationId,
    data: { timerId: rows[0].id, subjectType: t.subjectType, subjectId: t.subjectId, kind: t.kind, targetMs: t.targetMs } });
  await scheduleChecks(tx, ctx, t.organizationId, rows[0].id, t.targetMs, 0);
  return rows[0].id as string;
}

async function scheduleChecks(tx: Tx, ctx: TenantContext, organizationId: string, timerId: string, targetMs: number, elapsedMs: number) {
  const now = Date.now();
  const warnAt = new Date(now + Math.max(0, targetMs * 0.75 - elapsedMs)); // amber at 25% remaining
  const breachAt = new Date(now + Math.max(0, targetMs - elapsedMs));
  await enqueue(tx, ctx, { kind: 'sla.check', organizationId, payload: { timerId }, runAt: warnAt });
  await enqueue(tx, ctx, { kind: 'sla.check', organizationId, payload: { timerId }, runAt: breachAt });
}

export async function stopTimers(tx: Tx, subjectType: SubjectType, subjectId: string, kinds: SlaKind[]) {
  await tx.query(`update app.sla_timer set stopped_at = now(),
                    paused_ms = paused_ms + coalesce((extract(epoch from now() - paused_at) * 1000)::bigint, 0), paused_at = null
                  where subject_type = $1 and subject_id = $2 and kind = any($3) and stopped_at is null`, [subjectType, subjectId, kinds]);
}

export async function pauseTimers(tx: Tx, ctx: TenantContext, subjectType: SubjectType, subjectId: string, reason: string) {
  const { rows } = await tx.query(`update app.sla_timer set paused_at = now(), pause_reason = $3
    where subject_type = $1 and subject_id = $2 and stopped_at is null and paused_at is null returning id, organization_id`,
    [subjectType, subjectId, reason]);
  for (const r of rows)
    await emit(tx, ctx, { type: 'akili.sla.timer.paused', source: 'svc-sla', subject: r.id, organizationId: r.organization_id,
      data: { timerId: r.id, subjectType, subjectId, reason } });
}

export async function resumeTimers(tx: Tx, ctx: TenantContext, subjectType: SubjectType, subjectId: string) {
  const { rows } = await tx.query(`update app.sla_timer set paused_ms = paused_ms + (extract(epoch from now() - paused_at) * 1000)::bigint,
      paused_at = null, pause_reason = null
    where subject_type = $1 and subject_id = $2 and stopped_at is null and paused_at is not null
    returning id, organization_id, target_ms, (extract(epoch from now() - started_at) * 1000)::bigint - paused_ms as elapsed`, [subjectType, subjectId]);
  for (const r of rows) await scheduleChecks(tx, ctx, r.organization_id, r.id, Number(r.target_ms), Number(r.elapsed));
}

export function elapsedMs(t: TimerRow, now = Date.now()) {
  const end = t.stopped_at ? t.stopped_at.getTime() : t.paused_at ? t.paused_at.getTime() : now;
  return end - t.started_at.getTime() - Number(t.paused_ms);
}

/** The shape the front ends already render (SlaClock in @akili/testing). */
export function timerDto(t: TimerRow) {
  return {
    id: t.id, kind: t.kind, policy: t.policy_name ?? 'Default', startedAt: t.started_at.getTime(), targetMs: Number(t.target_ms),
    pausedMs: Number(t.paused_ms), pausedAt: t.paused_at?.getTime(), pauseReason: t.pause_reason ?? undefined,
    stoppedAt: t.stopped_at?.getTime(), breachedAt: t.breached_at?.getTime(),
  };
}

export async function timersFor(tx: Tx, subjectType: SubjectType, subjectIds: string[]) {
  if (!subjectIds.length) return new Map<string, ReturnType<typeof timerDto>[]>();
  const { rows } = await tx.query<TimerRow>(`select * from app.sla_timer where subject_type = $1 and subject_id = any($2) order by started_at`, [subjectType, subjectIds]);
  const m = new Map<string, ReturnType<typeof timerDto>[]>();
  for (const r of rows) m.set(r.subject_id, [...(m.get(r.subject_id) ?? []), timerDto(r)]);
  return m;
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
