import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { withTenant, type TenantContext, type Tx } from '../../lib/db';
import { emit } from '../../lib/events';
import { ApiError, notFound, unprocessable } from '../../lib/errors';
import { verifyPassword } from '../../lib/crypto';
import { ctxOf, parse, rateLimit, requireUser } from '../../lib/http';
import { audit } from '../svc-audit';

export type IdentityKind = 'email' | 'phone' | 'whatsapp' | 'web_visitor';

/**
 * Finds the customer behind a channel identity inside one organisation (Ruling R1: identity is
 * organisation-scoped in a BPO tenant), creating the customer if this identity is new.
 */
export async function resolveCustomer(tx: Tx, ctx: TenantContext, organizationId: string,
  id: { kind: IdentityKind; value: string; name?: string | null; language?: string | null }): Promise<{ id: string; created: boolean }> {
  const value = normalise(id.kind, id.value);
  const found = await tx.query(`select customer_id from app.customer_identity where organization_id = $1 and kind = $2 and value = $3`,
    [organizationId, id.kind, value]);
  if (found.rows[0]) {
    if (id.name) await tx.query(`update app.customer set name = coalesce(name, $2) where id = $1`, [found.rows[0].customer_id, id.name]);
    return { id: found.rows[0].customer_id, created: false };
  }
  const c = await tx.query(`insert into app.customer (tenant_id, organization_id, name, language) values ($1, $2, $3, $4) returning id`,
    [ctx.tenantId, organizationId, id.name ?? null, id.language ?? null]);
  await tx.query(`insert into app.customer_identity (tenant_id, organization_id, customer_id, kind, value) values ($1,$2,$3,$4,$5)`,
    [ctx.tenantId, organizationId, c.rows[0].id, id.kind, value]);
  return { id: c.rows[0].id, created: true };
}

/** Adds another identity (e.g. the email a web visitor typed) to an existing customer, if unclaimed. */
export async function attachIdentity(tx: Tx, ctx: TenantContext, organizationId: string, customerId: string, kind: IdentityKind, value: string) {
  await tx.query(`insert into app.customer_identity (tenant_id, organization_id, customer_id, kind, value) values ($1,$2,$3,$4,$5)
                  on conflict (organization_id, kind, value) do nothing`, [ctx.tenantId, organizationId, customerId, kind, normalise(kind, value)]);
}

export async function markVerified(tx: Tx, customerId: string, kind: IdentityKind) {
  await tx.query(`update app.customer_identity set verified_at = now() where customer_id = $1 and kind = $2`, [customerId, kind]);
}

function normalise(kind: IdentityKind, v: string) {
  const s = v.trim();
  if (kind === 'email') return s.toLowerCase();
  if (kind === 'phone' || kind === 'whatsapp') return s.replace(/[^\d+]/g, '');
  return s;
}

/** Server-side masking (the desktop never receives a full value it was not explicitly granted). */
/** Is this address (or number) one of the customer's known identities? */
export async function hasIdentity(tx: Tx, customerId: string, kind: IdentityKind, value: string) {
  return !!(await tx.query(`select 1 from app.customer_identity where customer_id = $1 and kind = $2 and lower(value) = lower($3) limit 1`,
    [customerId, kind, value])).rows[0];
}

export function mask(kind: string, v: string): string {
  if (kind === 'email') {
    const [user, domain = ''] = v.split('@');
    const [host, ...tld] = domain.split('.');
    return `${user[0] ?? ''}••••@${host?.[0] ?? ''}••${host?.slice(-1) ?? ''}.${tld.join('.')}`;
  }
  if (kind === 'phone' || kind === 'whatsapp') {
    const d = v.replace(/\D/g, '');
    return `+${d.slice(0, 3)} ••• ••• ${d.slice(-4)}`;
  }
  return '••••';
}

/** Display names for a set of customers (for read models in other modules). */
export async function customerNames(tx: Tx, ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const rows = (await tx.query(`select id, name from app.customer where id = any($1)`, [ids])).rows;
  return new Map<string, string>(rows.map((r) => [r.id, r.name ?? 'Visitor']));
}

export async function customerSummary(tx: Tx, customerId: string) {
  const c = (await tx.query(`select * from app.customer where id = $1`, [customerId])).rows[0];
  if (!c) return null;
  const ids = (await tx.query(`select kind, value, verified_at from app.customer_identity where customer_id = $1 order by kind`, [customerId])).rows;
  return {
    id: c.id, organizationId: c.organization_id, name: c.name ?? 'Visitor', language: c.language, segment: c.segment, vip: c.vip,
    attributes: c.attributes, createdAt: c.created_at,
    identities: ids.filter((i) => i.kind !== 'web_visitor').map((i) => ({ kind: i.kind, masked: mask(i.kind, i.value), verified: !!i.verified_at })),
    verified: ids.some((i) => i.verified_at),
  };
}

const Reveal = z.object({ kind: z.enum(['email', 'phone', 'whatsapp']), reason: z.string().min(5).max(300), password: z.string().min(1).max(200) });
const Consent = z.object({ purpose: z.string().min(2).max(60), granted: z.boolean(), mechanism: z.string().min(2).max(60), evidence: z.record(z.unknown()).default({}) });
const Patch = z.object({ name: z.string().max(120).optional(), segment: z.string().max(60).optional(), vip: z.boolean().optional(), language: z.string().max(20).optional() });

export function registerCustomer(app: FastifyInstance) {
  app.get('/v1/customers/:id', async (req) => {
    const p = requireUser(req);
    const { id } = req.params as { id: string };
    return withTenant(ctxOf(req, p), async (tx) => {
      const s = await customerSummary(tx, id);
      if (!s) throw notFound('Customer');
      const consent = (await tx.query(
        `select distinct on (purpose) purpose, granted, mechanism, recorded_at from app.consent_record where customer_id = $1 order by purpose, recorded_at desc`, [id])).rows;
      const conversations = (await tx.query(
        `select id, channel, state, subject, created_at, closed_at from app.conversation where customer_id = $1 order by created_at desc limit 20`, [id])).rows;
      return { ...s, consent, conversations };
    });
  });

  app.patch('/v1/customers/:id', async (req) => {
    const p = requireUser(req);
    const { id } = req.params as { id: string };
    const body = parse(Patch, req.body);
    const ctx = ctxOf(req, p);
    return withTenant(ctx, async (tx) => {
      const { rows } = await tx.query(
        `update app.customer set name = coalesce($2, name), segment = coalesce($3, segment), vip = coalesce($4, vip), language = coalesce($5, language)
         where id = $1 returning organization_id`, [id, body.name ?? null, body.segment ?? null, body.vip ?? null, body.language ?? null]);
      if (!rows[0]) throw notFound('Customer');
      await audit(tx, ctx, { organizationId: rows[0].organization_id, action: 'customer.updated', objectType: 'customer', objectId: id, after: body });
      return customerSummary(tx, id);
    });
  });

  /** Reveal a masked field: reason required, audited, the client hides it again after 60 s. Card numbers are never stored. */
  app.post('/v1/customers/:id/reveal', async (req) => {
    const p = requireUser(req);
    const { id } = req.params as { id: string };
    const body = parse(Reveal, req.body);
    const ctx = ctxOf(req, p);
    if (!rateLimit(`reveal:${p.userId}`, 10)) throw new ApiError(429, 'rate_limited', 'Too many reveals. Wait a minute.');
    // Step-up: the agent re-enters their password for every reveal.
    const own = await withTenant({ tenantId: p.tenantId, orgIds: [p.homeOrg] }, (tx) => tx.query(`select password_hash from app.app_user where id = $1`, [p.userId]));
    if (!(await verifyPassword(body.password, own.rows[0]?.password_hash ?? null))) throw new ApiError(403, 'step_up_failed', 'That password is not right.');
    return withTenant(ctx, async (tx) => {
      const r = await tx.query(`select i.value, c.organization_id from app.customer_identity i join app.customer c on c.id = i.customer_id
                                where i.customer_id = $1 and i.kind = $2 limit 1`, [id, body.kind]);
      if (!r.rows[0]) throw notFound('Field');
      await audit(tx, ctx, { organizationId: r.rows[0].organization_id, action: 'customer.field_revealed', objectType: 'customer', objectId: id,
        after: { kind: body.kind }, reason: body.reason });
      return { kind: body.kind, value: r.rows[0].value, expiresInSeconds: 60 };
    });
  });

  app.post('/v1/customers/:id/consent', async (req, reply) => {
    const p = requireUser(req);
    const { id } = req.params as { id: string };
    const body = parse(Consent, req.body);
    const ctx = ctxOf(req, p);
    const out = await withTenant(ctx, async (tx) => {
      const c = (await tx.query(`select organization_id from app.customer where id = $1`, [id])).rows[0];
      if (!c) throw notFound('Customer');
      await tx.query(`insert into app.consent_record (tenant_id, organization_id, customer_id, purpose, granted, mechanism, evidence)
                      values ($1,$2,$3,$4,$5,$6,$7)`, [ctx.tenantId, c.organization_id, id, body.purpose, body.granted, body.mechanism, body.evidence]);
      await emit(tx, ctx, { type: 'akili.customer.consent.changed', source: 'svc-customer', subject: id, organizationId: c.organization_id,
        data: { customerId: id, purpose: body.purpose, granted: body.granted, mechanism: body.mechanism } });
      await audit(tx, ctx, { organizationId: c.organization_id, action: 'customer.consent_recorded', objectType: 'customer', objectId: id, after: body });
      return { ok: true };
    });
    reply.code(201);
    return out;
  });

  // Card numbers are never stored, so there is no route that could reveal one (Part VIII masking rule).
  app.post('/v1/customers/:id/reveal-card', async () => {
    throw unprocessable('never_revealable', 'Full card numbers are never available to the desktop, for any role.');
  });
}
