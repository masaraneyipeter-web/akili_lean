import type { FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';
import { sha256 } from './crypto';
import { systemQuery, withTenant, type TenantContext } from './db';
import { badRequest, forbidden, unauthorized } from './errors';

export type Role = 'agent' | 'supervisor' | 'admin';

export interface Principal {
  sessionId: string;
  userId: string;
  tenantId: string;
  homeOrg: string;
  orgIds: string[];
  role: Role;
  name: string;
  email: string;
  tenantSlug: string;
  tenantName: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    principal?: Principal;
  }
}

export const SESSION_COOKIE = 'akili_session';

/** Resolves the caller from the session cookie or a bearer token. Never throws; routes decide. */
export async function authenticate(req: FastifyRequest): Promise<Principal | undefined> {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : req.cookies?.[SESSION_COOKIE];
  if (!token) return undefined;
  const { rows } = await systemQuery(`select * from platform.auth_session($1)`, [sha256(token)]);
  const r = rows[0];
  if (!r) return undefined;
  return {
    sessionId: r.session_id, userId: r.user_id, tenantId: r.tenant_id, homeOrg: r.home_org, orgIds: r.org_ids,
    role: r.role, name: r.name, email: r.email, tenantSlug: r.tenant_slug, tenantName: r.tenant_name,
  };
}

const RANK: Record<Role, number> = { agent: 1, supervisor: 2, admin: 3 };

/** Requires a signed-in user with at least the given role. Cookie-authenticated mutations must carry X-Akili-Client (CSRF). */
export function requireUser(req: FastifyRequest, min: Role = 'agent'): Principal {
  const p = req.principal;
  if (!p) throw unauthorized();
  const mutating = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  if (mutating && !req.headers.authorization && req.headers['x-akili-client'] !== '1') throw forbidden('Missing X-Akili-Client header');
  if (RANK[p.role] < RANK[min]) throw forbidden(`Requires the ${min} role`);
  return p;
}

/**
 * The tenant context for a request. X-Akili-Org narrows the organisation set (a BPO supervisor filtering
 * to one end-client); it can only narrow, never widen.
 */
export function ctxOf(req: FastifyRequest, p: Principal = requireUser(req)): TenantContext {
  const want = req.headers['x-akili-org'];
  let orgIds = p.orgIds;
  if (typeof want === 'string' && want && want !== 'all') {
    const ask = want.split(',');
    if (!ask.every((o) => p.orgIds.includes(o))) throw forbidden('Organisation not in your scope');
    orgIds = ask;
  }
  return { tenantId: p.tenantId, orgIds, userId: p.userId, traceId: req.id };
}

/** Picks the organisation a new record belongs to: explicit (must be in scope), else the only one, else home. */
export function orgFor(ctx: TenantContext, p: Principal, requested?: string | null): string {
  if (requested) {
    if (!ctx.orgIds.includes(requested)) throw forbidden('Organisation not in your scope');
    return requested;
  }
  return ctx.orgIds.length === 1 ? ctx.orgIds[0] : p.homeOrg;
}

export function parse<T extends z.ZodTypeAny>(schema: T, value: unknown): z.infer<T> {
  const r = schema.safeParse(value);
  if (!r.success) throw badRequest('Invalid request', r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
  return r.data;
}

/**
 * Idempotent mutation: with an Idempotency-Key header, the first response is stored and replayed for
 * repeats of the same key on the same route (CLAUDE.md API conventions).
 */
export async function idempotent<T>(req: FastifyRequest, reply: FastifyReply, ctx: TenantContext, orgId: string,
  fn: () => Promise<{ status?: number; body: T }>): Promise<T> {
  const key = req.headers['idempotency-key'];
  if (typeof key !== 'string' || !key) {
    const r = await fn();
    reply.code(r.status ?? 200);
    return r.body;
  }
  const route = `${req.method} ${req.routeOptions.url}`;
  const prior = await withTenant(ctx, (tx) =>
    tx.query(`select status_code, response from app.idempotency_key where tenant_id = $1 and key = $2 and route = $3`, [ctx.tenantId, key, route]));
  if (prior.rows[0]) {
    reply.code(prior.rows[0].status_code).header('idempotent-replayed', 'true');
    return prior.rows[0].response;
  }
  const r = await fn();
  await withTenant(ctx, (tx) =>
    tx.query(`insert into app.idempotency_key (tenant_id, organization_id, key, user_id, route, status_code, response)
              values ($1, $2, $3, $4, $5, $6, $7) on conflict do nothing`,
      [ctx.tenantId, orgId, key, ctx.userId ?? null, route, r.status ?? 200, JSON.stringify(r.body ?? null)]));
  reply.code(r.status ?? 200);
  return r.body;
}

/** Small in-memory token bucket per key: enough for one process (ADR-017). */
const buckets = new Map<string, { tokens: number; at: number }>();
export function rateLimit(key: string, perMinute: number): boolean {
  const now = Date.now();
  const b = buckets.get(key) ?? { tokens: perMinute, at: now };
  b.tokens = Math.min(perMinute, b.tokens + ((now - b.at) / 60_000) * perMinute);
  b.at = now;
  if (b.tokens < 1) { buckets.set(key, b); return false; }
  b.tokens -= 1;
  buckets.set(key, b);
  if (buckets.size > 50_000) buckets.clear();
  return true;
}

export type PageQuery = { cursor?: string; limit?: number };
export const pageLimit = (q: PageQuery, max = 100, def = 50) => Math.min(max, Math.max(1, Number(q.limit ?? def)));
