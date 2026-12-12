import type { FastifyInstance } from 'fastify';
import { sha256 } from '../../lib/crypto';
import { withTenant, type TenantContext, type Tx } from '../../lib/db';
import { ctxOf, pageLimit, requireUser } from '../../lib/http';

export interface AuditInput {
  organizationId: string;
  action: string;
  objectType: string;
  objectId?: string | null;
  before?: unknown;
  after?: unknown;
  reason?: string | null;
  actorKind?: 'user' | 'ai' | 'system';
}

/**
 * Appends to the tenant's hash chain inside the caller's transaction. svc-audit fails closed (Part 0 §0.11):
 * if this throws, the caller's whole transaction — the audited state change — rolls back.
 */
export async function audit(tx: Tx, ctx: TenantContext, a: AuditInput) {
  await tx.query('select pg_advisory_xact_lock(hashtext($1))', [`audit:${ctx.tenantId}`]);
  const prev = await tx.query<{ hash: Buffer }>(
    `select hash from app.audit_event where tenant_id = $1 order by seq desc limit 1`, [ctx.tenantId]);
  const prevHash = prev.rows[0]?.hash ?? null;
  const at = new Date().toISOString();
  const body = JSON.stringify([ctx.tenantId, a.organizationId, ctx.userId ?? null, a.actorKind ?? 'user', a.action, a.objectType,
    a.objectId ?? null, a.before ?? null, a.after ?? null, a.reason ?? null, at]);
  const hash = sha256(Buffer.concat([prevHash ?? Buffer.alloc(0), Buffer.from(body)]));
  await tx.query(
    `insert into app.audit_event (tenant_id, organization_id, actor_user_id, actor_kind, action, object_type, object_id,
       before, after, reason, trace_id, prev_hash, hash, created_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
    [ctx.tenantId, a.organizationId, ctx.userId ?? null, a.actorKind ?? 'user', a.action, a.objectType, a.objectId ?? null,
      a.before === undefined ? null : JSON.stringify(a.before), a.after === undefined ? null : JSON.stringify(a.after),
      a.reason ?? null, ctx.traceId ?? null, prevHash, hash, at],
  );
}

export function registerAudit(app: FastifyInstance) {
  app.get('/v1/audit-events', async (req) => {
    const p = requireUser(req, 'admin');
    const q = req.query as { cursor?: string; limit?: number; objectType?: string };
    const limit = pageLimit(q);
    return withTenant(ctxOf(req, p), async (tx) => {
      const { rows } = await tx.query(
        `select e.seq, e.id, e.organization_id, e.actor_kind, u.name as actor_name, e.action, e.object_type, e.object_id,
                e.before, e.after, e.reason, e.trace_id, encode(e.hash, 'hex') as hash, e.created_at
         from app.audit_event e left join app.app_user u on u.id = e.actor_user_id
         where ($1::bigint is null or e.seq < $1) and ($2::text is null or e.object_type = $2)
         order by e.seq desc limit $3`,
        [q.cursor ? Number(q.cursor) : null, q.objectType ?? null, limit]);
      return { items: rows, nextCursor: rows.length === limit ? String(rows[rows.length - 1].seq) : null };
    });
  });
}
