import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { config } from '../../lib/config';
import { hashPassword, newToken, newTotpSecret, sha256, verifyPassword, verifyTotp } from '../../lib/crypto';
import { systemQuery, withTenant } from '../../lib/db';
import { ApiError, badRequest, conflict, notFound, unauthorized } from '../../lib/errors';
import { ctxOf, orgFor, parse, rateLimit, requireUser, SESSION_COOKIE } from '../../lib/http';
import { audit } from '../svc-audit';

const Login = z.object({ email: z.string().email(), password: z.string().min(1).max(200), totp: z.string().regex(/^\d{6}$/).optional() });
const InviteUser = z.object({
  email: z.string().email(), name: z.string().min(1).max(120), role: z.enum(['agent', 'supervisor', 'admin']),
  organizationIds: z.array(z.string().uuid()).min(1), password: z.string().min(12).max(200).optional(),
  languages: z.array(z.string()).default([]), capacity: z.number().min(0.5).max(5).default(1),
});
const UpdateUser = z.object({
  name: z.string().min(1).max(120).optional(), role: z.enum(['agent', 'supervisor', 'admin']).optional(),
  status: z.enum(['active', 'suspended']).optional(), languages: z.array(z.string()).optional(),
  capacity: z.number().min(0.5).max(5).optional(), organizationIds: z.array(z.string().uuid()).min(1).optional(),
});

/** A dummy hash so a login for an unknown email costs the same as a wrong password. */
let dummyHash: Promise<string> | undefined;

export function registerIdentity(app: FastifyInstance) {
  app.post('/v1/auth/login', async (req, reply) => {
    if (!rateLimit(`login:${req.ip}`, 10)) throw new ApiError(429, 'rate_limited', 'Too many sign-in attempts. Wait a minute.');
    const body = parse(Login, req.body);
    const { rows } = await systemQuery(`select * from platform.auth_find_user($1)`, [body.email]);
    const u = rows[0];
    dummyHash ??= hashPassword('not-a-real-password');
    const ok = await verifyPassword(body.password, u?.password_hash ?? (await dummyHash));
    if (!u || !ok || u.status !== 'active' || u.tenant_status !== 'active') throw unauthorized('Email or password is incorrect');
    if (u.mfa_enabled) {
      if (!body.totp) throw new ApiError(401, 'mfa_required', 'Enter the 6-digit code from your authenticator app');
      if (!verifyTotp(u.mfa_secret, body.totp)) throw unauthorized('That code is not valid');
    }
    const { token, hash } = newToken();
    const ctx = { tenantId: u.tenant_id, orgIds: [u.organization_id], userId: u.user_id, traceId: req.id };
    await withTenant(ctx, async (tx) => {
      await tx.query(
        `insert into app.session (tenant_id, organization_id, user_id, token_hash, expires_at, user_agent)
         values ($1, $2, $3, $4, now() + make_interval(days => $5), $6)`,
        [u.tenant_id, u.organization_id, u.user_id, hash, config.sessionDays, String(req.headers['user-agent'] ?? '').slice(0, 200)]);
      await audit(tx, ctx, { organizationId: u.organization_id, action: 'session.created', objectType: 'user', objectId: u.user_id });
    });
    reply.setCookie(SESSION_COOKIE, token, {
      httpOnly: true, secure: config.cookieSecure, sameSite: 'strict', path: '/', maxAge: config.sessionDays * 86400,
    });
    return { token, expiresInDays: config.sessionDays };
  });

  app.post('/v1/auth/logout', async (req, reply) => {
    const p = req.principal;
    if (p) {
      await withTenant({ tenantId: p.tenantId, orgIds: [p.homeOrg], userId: p.userId }, (tx) =>
        tx.query(`update app.session set revoked_at = now() where id = $1`, [p.sessionId]));
    }
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });

  app.get('/v1/me', async (req) => {
    const p = requireUser(req);
    const orgs = await withTenant(ctxOf(req, p), (tx) =>
      tx.query(`select id, name, slug, is_root, brand_color from app.organization order by is_root desc, name`));
    return {
      user: { id: p.userId, name: p.name, email: p.email, role: p.role },
      tenant: { id: p.tenantId, slug: p.tenantSlug, name: p.tenantName },
      organizations: orgs.rows.map((o) => ({ id: o.id, name: o.name, slug: o.slug, isRoot: o.is_root, brandColor: o.brand_color })),
    };
  });

  // ── MFA enrolment (TOTP) ─────────────────────────────────────────────────────────────────────────
  app.post('/v1/me/mfa/setup', async (req) => {
    const p = requireUser(req);
    const secret = newTotpSecret();
    await withTenant({ tenantId: p.tenantId, orgIds: [p.homeOrg], userId: p.userId }, (tx) =>
      tx.query(`update app.app_user set mfa_secret = $2, mfa_enabled = false where id = $1`, [p.userId, secret]));
    const label = encodeURIComponent(`AKILI:${p.email}`);
    return { secret, otpauthUrl: `otpauth://totp/${label}?secret=${secret}&issuer=AKILI` };
  });

  app.post('/v1/me/mfa/confirm', async (req) => {
    const p = requireUser(req);
    const { code } = parse(z.object({ code: z.string().regex(/^\d{6}$/) }), req.body);
    const ctx = { tenantId: p.tenantId, orgIds: [p.homeOrg], userId: p.userId, traceId: req.id };
    return withTenant(ctx, async (tx) => {
      const { rows } = await tx.query(`select mfa_secret from app.app_user where id = $1`, [p.userId]);
      if (!rows[0]?.mfa_secret || !verifyTotp(rows[0].mfa_secret, code)) throw badRequest('That code is not valid');
      await tx.query(`update app.app_user set mfa_enabled = true where id = $1`, [p.userId]);
      await audit(tx, ctx, { organizationId: p.homeOrg, action: 'user.mfa_enabled', objectType: 'user', objectId: p.userId });
      return { mfaEnabled: true };
    });
  });

  // ── user administration ──────────────────────────────────────────────────────────────────────────
  app.get('/v1/users', async (req) => {
    const p = requireUser(req, 'supervisor');
    return withTenant(ctxOf(req, p), async (tx) => {
      const { rows } = await tx.query(
        `select u.id, u.email, u.name, u.role, u.status, u.mfa_enabled, u.languages, u.capacity, u.organization_id,
                array(select a.organization_id from app.user_org_access a where a.user_id = u.id) as organization_ids,
                pr.state, pr.state_since
         from app.app_user u left join app.agent_presence pr on pr.user_id = u.id order by u.name`);
      return { items: rows.map(userDto) };
    });
  });

  app.post('/v1/users', async (req, reply) => {
    const p = requireUser(req, 'admin');
    const body = parse(InviteUser, req.body);
    const ctx = ctxOf(req, p);
    const home = orgFor(ctx, p, body.organizationIds[0]);
    for (const o of body.organizationIds) orgFor(ctx, p, o);
    const passwordHash = body.password ? await hashPassword(body.password) : null;
    const user = await withTenant(ctx, async (tx) => {
      const exists = await systemQuery(`select 1 from platform.auth_find_user($1)`, [body.email]);
      if (exists.rowCount) throw conflict('A user with that email already exists');
      const { rows } = await tx.query(
        `insert into app.app_user (tenant_id, organization_id, email, name, role, password_hash, status, languages, capacity)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *`,
        [p.tenantId, home, body.email, body.name, body.role, passwordHash, passwordHash ? 'active' : 'invited', body.languages, body.capacity]);
      for (const o of body.organizationIds)
        await tx.query(`insert into app.user_org_access (tenant_id, organization_id, user_id) values ($1,$2,$3)`, [p.tenantId, o, rows[0].id]);
      await tx.query(`insert into app.agent_presence (tenant_id, organization_id, user_id) values ($1,$2,$3)`, [p.tenantId, home, rows[0].id]);
      await audit(tx, ctx, { organizationId: home, action: 'user.created', objectType: 'user', objectId: rows[0].id,
        after: { email: body.email, role: body.role, organizationIds: body.organizationIds } });
      return { ...rows[0], organization_ids: body.organizationIds };
    });
    reply.code(201);
    return userDto(user);
  });

  app.patch('/v1/users/:id', async (req) => {
    const p = requireUser(req, 'admin');
    const { id } = req.params as { id: string };
    const body = parse(UpdateUser, req.body);
    const ctx = ctxOf(req, p);
    return withTenant(ctx, async (tx) => {
      const before = (await tx.query(`select * from app.app_user where id = $1`, [id])).rows[0];
      if (!before) throw notFound('User');
      const { rows } = await tx.query(
        `update app.app_user set name = coalesce($2, name), role = coalesce($3, role), status = coalesce($4, status),
           languages = coalesce($5, languages), capacity = coalesce($6, capacity) where id = $1 returning *`,
        [id, body.name ?? null, body.role ?? null, body.status ?? null, body.languages ?? null, body.capacity ?? null]);
      if (body.organizationIds) {
        for (const o of body.organizationIds) orgFor(ctx, p, o);
        await tx.query(`delete from app.user_org_access where user_id = $1`, [id]);
        for (const o of body.organizationIds)
          await tx.query(`insert into app.user_org_access (tenant_id, organization_id, user_id) values ($1,$2,$3)`, [p.tenantId, o, id]);
      }
      if (body.status === 'suspended') await tx.query(`update app.session set revoked_at = now() where user_id = $1 and revoked_at is null`, [id]);
      await audit(tx, ctx, { organizationId: before.organization_id, action: 'user.updated', objectType: 'user', objectId: id,
        before: { role: before.role, status: before.status }, after: body });
      const orgs = await tx.query(`select organization_id from app.user_org_access where user_id = $1`, [id]);
      return userDto({ ...rows[0], organization_ids: orgs.rows.map((r) => r.organization_id) });
    });
  });
}

function userDto(u: any) {
  return {
    id: u.id, email: u.email, name: u.name, role: u.role, status: u.status, mfaEnabled: u.mfa_enabled,
    languages: u.languages, capacity: Number(u.capacity), homeOrganizationId: u.organization_id,
    organizationIds: u.organization_ids ?? [], state: u.state ?? 'offline', stateSince: u.state_since ?? null,
  };
}

/** For the seed script and tests. */
export { sha256 };
