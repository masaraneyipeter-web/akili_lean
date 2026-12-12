import type pg from 'pg';
import type { FastifyBaseLogger } from 'fastify';
import { appPool, withTenant } from './db';
import { handlersFor, type DispatchedEvent } from './events';
import { enqueue, jobHandler, type ClaimedJob } from './jobs';

/**
 * In-process outbox dispatcher and job runner (ADR-017: replaces NATS JetStream and BullMQ).
 * Delivery is at-least-once: a consumer that throws is retried through a `event.redeliver` job.
 */
export class Worker {
  private timer?: NodeJS.Timeout;
  private listener?: pg.PoolClient;
  private running = false;
  private stopped = false;

  constructor(private log: FastifyBaseLogger) {}

  async start() {
    this.listener = await appPool().connect();
    this.listener.on('notification', () => void this.tick());
    await this.listener.query('listen akili_outbox');
    this.timer = setInterval(() => void this.tick(), 1000);
    void this.tick();
  }

  async stop() {
    this.stopped = true;
    clearInterval(this.timer);
    if (this.listener) {
      await this.listener.query('unlisten *').catch(() => {});
      this.listener.release();
    }
    while (this.running) await new Promise((r) => setTimeout(r, 20));
  }

  /** Drains the outbox and due jobs once. Exposed for tests. */
  async tick() {
    if (this.running || this.stopped) return;
    this.running = true;
    try {
      for (let n = 0; n < 20; n++) {
        const events = await this.claimEvents();
        const jobs = await this.claimJobs();
        if (!events && !jobs) break;
      }
    } catch (e) {
      this.log.error({ err: e }, 'worker tick failed');
    } finally {
      this.running = false;
    }
  }

  private async claimEvents(): Promise<number> {
    const { rows } = await appPool().query(`select * from platform.claim_outbox(50)`);
    for (const r of rows) {
      const e: DispatchedEvent = {
        id: r.id, tenantId: r.tenant_id, organizationId: r.organization_id, type: r.type, source: r.source,
        subject: r.subject, data: r.data, traceId: r.trace_id ?? undefined, time: new Date(r.created_at).toISOString(),
      };
      for (const h of handlersFor(e.type)) {
        try {
          await h.fn(e);
        } catch (err) {
          this.log.warn({ err, event: e.type, handler: h.name, tenant_id: e.tenantId }, 'event handler failed; scheduling redelivery');
          await withTenant({ tenantId: e.tenantId, orgIds: [e.organizationId] }, (tx) =>
            enqueue(tx, { tenantId: e.tenantId, orgIds: [e.organizationId] }, {
              kind: 'event.redeliver', organizationId: e.organizationId,
              payload: { event: e, handler: h.name }, dedupeKey: `redeliver:${e.id}:${h.name}`,
            }),
          );
        }
      }
    }
    return rows.length;
  }

  private async claimJobs(): Promise<number> {
    const { rows } = await appPool().query(`select * from platform.claim_jobs(20, 60)`);
    for (const r of rows) {
      const job: ClaimedJob = { id: r.id, tenantId: r.tenant_id, organizationId: r.organization_id, kind: r.kind, payload: r.payload, attempts: r.attempts };
      const ctx = { tenantId: job.tenantId, orgIds: [job.organizationId] };
      const fn = job.kind === 'event.redeliver' ? redeliver : jobHandler(job.kind);
      try {
        if (!fn) throw new Error(`no handler for job kind ${job.kind}`);
        await fn(job);
        await withTenant(ctx, (tx) => tx.query(`update app.job set done_at = now(), locked_until = null where id = $1`, [job.id]));
      } catch (err) {
        this.log.warn({ err, job: job.kind, attempts: job.attempts, tenant_id: job.tenantId }, 'job failed');
        const backoff = Math.min(3600, 5 * 2 ** job.attempts);
        await withTenant(ctx, (tx) =>
          tx.query(`update app.job set last_error = $2, locked_until = null, run_at = now() + make_interval(secs => $3) where id = $1`,
            [job.id, String((err as Error).message).slice(0, 500), backoff]),
        );
      }
    }
    return rows.length;
  }
}

async function redeliver(job: ClaimedJob) {
  const { event, handler } = job.payload as { event: DispatchedEvent; handler: string };
  const h = handlersFor(event.type).find((x) => x.name === handler);
  if (h) await h.fn(event);
}
