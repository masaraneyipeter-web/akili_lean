import type { TenantContext, Tx } from './db';

export interface JobInput {
  kind: string;
  organizationId: string;
  payload?: Record<string, unknown>;
  runAt?: Date;
  dedupeKey?: string;
  maxAttempts?: number;
}

/** Enqueues a Postgres-backed job in the caller's transaction (ADR-017: replaces BullMQ/taskiq). */
export async function enqueue(tx: Tx, ctx: TenantContext, j: JobInput) {
  await tx.query(
    `insert into app.job (tenant_id, organization_id, kind, payload, run_at, dedupe_key, max_attempts)
     values ($1, $2, $3, $4, $5, $6, $7) on conflict (dedupe_key) do nothing`,
    [ctx.tenantId, j.organizationId, j.kind, j.payload ?? {}, j.runAt ?? new Date(), j.dedupeKey ?? null, j.maxAttempts ?? 5],
  );
}

export interface ClaimedJob {
  id: string;
  tenantId: string;
  organizationId: string;
  kind: string;
  payload: Record<string, any>;
  attempts: number;
}

type JobHandler = (job: ClaimedJob) => Promise<void>;
const jobHandlers = new Map<string, JobHandler>();

export function handleJob(kind: string, fn: JobHandler) {
  jobHandlers.set(kind, fn);
}

export const jobHandler = (kind: string) => jobHandlers.get(kind);
