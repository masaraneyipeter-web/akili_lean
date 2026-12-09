import type { FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';
import { sha256 } from './crypto';
import { systemQuery, withTenant, type TenantContext } from './db';
import { badRequest, conflict, forbidden, unauthorized, unprocessable } from './errors';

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
  const hash = sessionTokenHash(req);
  return hash ? principalForSession(hash) : undefined;
}

/** The hash of the request's session token (bearer or cookie), the key sessions are stored under. */
export function sessionTokenHash(req: FastifyRequest): Buffer | undefined {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : req.cookies?.[SESSION_COOKIE];
  return token ? sha256(token) : undefined;
}

/** The session's current principal, or undefined once it is revoked, expired or its user suspended. */
export async function principalForSession(tokenHash: Buffer): Promise<Principal | undefined> {
  const { rows } = await systemQuery(`select * from platform.auth_session($1)`, [tokenHash]);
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
  if (key.length > 200) throw badRequest('Idempotency-Key is too long');
  // Scoped to the caller and the concrete resource; the body must match too.
  const route = `${req.method} ${req.url.split('?')[0]}`;
  const userId = ctx.userId ?? null;
  const requestHash = sha256(JSON.stringify(req.body ?? null));
  const scope = `tenant_id = $1 and coalesce(user_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce($2::uuid, '00000000-0000-0000-0000-000000000000'::uuid) and key = $3 and route = $4`;
  const reserved = await withTenant(ctx, async (tx) => {
    // A reservation left by a crash stops blocking after two minutes.
    await tx.query(`delete from app.idempotency_key where ${scope} and status_code is null and created_at < now() - interval '2 minutes'`, [ctx.tenantId, userId, key, route]);
    const ins = await tx.query(
      `insert into app.idempotency_key (tenant_id, organization_id, key, user_id, route, request_hash) values ($1, $5, $3, $2, $4, $6)
       on conflict do nothing returning id`, [ctx.tenantId, userId, key, route, orgId, requestHash]);
    if (ins.rows[0]) return ins.rows[0].id as string;
    const prior = (await tx.query(`select status_code, response, request_hash from app.idempotency_key where ${scope}`, [ctx.tenantId, userId, key, route])).rows[0];
    if (prior?.request_hash && !requestHash.equals(prior.request_hash))
      throw unprocessable('idempotency_key_reused', 'This Idempotency-Key was already used for a different request');
    if (!prior || prior.status_code == null) throw conflict('The same request is still being processed');
    reply.code(prior.status_code).header('idempotent-replayed', 'true');
    return { replay: prior.response as T };
  });
  if (typeof reserved !== 'string') return reserved.replay;
  let r: { status?: number; body: T };
  try {
    r = await fn();
  } catch (e) {
    await withTenant(ctx, (tx) => tx.query(`delete from app.idempotency_key where id = $1`, [reserved])).catch(() => {});
    throw e;
  }
  await withTenant(ctx, (tx) => tx.query(`update app.idempotency_key set status_code = $2, response = $3 where id = $1`,
    [reserved, r.status ?? 200, JSON.stringify(r.body ?? null)]));
  reply.code(r.status ?? 200);
  return r.body;
}

/** Small in-memory token bucket per key: enough for one process (ADR-017). */
const buckets = new Map<string, { tokens: number; at: number }>();
export function rateLimit(key: string, limit: number, windowMs = 60_000): boolean {
  const now = Date.now();
  const b = buckets.get(key) ?? { tokens: limit, at: now };
  b.tokens = Math.min(limit, b.tokens + ((now - b.at) / windowMs) * limit);
  b.at = now;
  buckets.delete(key); // re-insert so the Map's order is least recently used first
  if (b.tokens < 1) { buckets.set(key, b); return false; }
  b.tokens -= 1;
  buckets.set(key, b);
  // Bounded memory: drop the least recently used keys, never everyone's (a flood must not reset other buckets).
  if (buckets.size > 50_000) for (const k of buckets.keys()) { buckets.delete(k); if (buckets.size <= 45_000) break; }
  return true;
}

export type PageQuery = { cursor?: string; limit?: number };
export const pageLimit = (q: PageQuery, max = 100, def = 50) => Math.min(max, Math.max(1, Number(q.limit ?? def)));
