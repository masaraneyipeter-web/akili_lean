import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { config } from '../../lib/config';
import { hashPassword, newToken, newTotpSecret, sha256, totpStep, verifyPassword } from '../../lib/crypto';
import { systemQuery, withTenant, type Tx } from '../../lib/db';
import { ApiError, badRequest, conflict, notFound, unauthorized } from '../../lib/errors';
import { ctxOf, orgFor, parse, rateLimit, requireUser, SESSION_COOKIE } from '../../lib/http';
import { AcceptInviteRequest, MfaConfirmRequest } from '@akili/contracts';
import type { FastifyReply } from 'fastify';
import { audit } from '../svc-audit';
import { realtime } from '../svc-realtime';
import { sendSystemEmail } from '../gw-channel/email';

const INVITE_DAYS = 7;
/** Where each role signs in (the deployment serves each app under its own path; see infra/). */
export const APP_PATH: Record<'agent' | 'supervisor' | 'admin', string> = { agent: '/agent/', supervisor: '/supervisor/', admin: '/admin/' };
const inviteUrl = (role: 'agent' | 'supervisor' | 'admin', token: string) => `${config.publicUrl.replace(/\/$/, '')}${APP_PATH[role]}?invite=${token}`;

/** Creates a session for a signed-in user and sets the cookie. */
async function startSession(reply: FastifyReply, u: any, userAgent: string, traceId: string, action: string) {
  const { token, hash } = newToken();
  const ctx = { tenantId: u.tenant_id, orgIds: [u.organization_id], userId: u.user_id, traceId };
  await withTenant(ctx, async (tx) => {
    await tx.query(
      `insert into app.session (tenant_id, organization_id, user_id, token_hash, expires_at, user_agent)
       values ($1, $2, $3, $4, now() + make_interval(days => $5), $6)`,
      [u.tenant_id, u.organization_id, u.user_id, hash, config.sessionDays, userAgent.slice(0, 200)]);
    await tx.query(`update app.app_user set last_active_at = now() where id = $1`, [u.user_id]);
    await audit(tx, ctx, { organizationId: u.organization_id, action, objectType: 'user', objectId: u.user_id });
  });
  reply.setCookie(SESSION_COOKIE, token, {
    httpOnly: true, secure: config.cookieSecure, sameSite: 'strict', path: '/', maxAge: config.sessionDays * 86400,
  });
  return { token, expiresInDays: config.sessionDays };
}

/** Sends the invitation; the link is also returned to the admin, who can pass it on if mail is not set up. */
async function sendInvite(u: { email: string; name: string; role: 'agent' | 'supervisor' | 'admin' }, tenantName: string, token: string) {
  const url = inviteUrl(u.role, token);
  const emailed = await sendSystemEmail({ to: u.email, subject: `You're invited to ${tenantName} on AKILI`,
    text: `Hello ${u.name},\n\nYou have been invited to ${tenantName} on AKILI. Choose a password to finish setting up your account:\n\n${url}\n\nThe link works once and expires in ${INVITE_DAYS} days.` })
    .catch(() => false);
  return { inviteUrl: url, emailed };
}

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

/** Can this person take work in this organisation? (Active, and given access to it.) Other modules ask here. */
export async function eligibleUser(tx: Tx, userId: string, organizationId: string): Promise<{ id: string; name: string } | null> {
  return (await tx.query(`select u.id, u.name from app.app_user u join app.user_org_access a on a.user_id = u.id and a.organization_id = $2
                          where u.id = $1 and u.status = 'active'`, [userId, organizationId])).rows[0] ?? null;
}

/** The tenant's name (its root organisation) and its active admins' addresses, for operator notices. Needs a tenant-wide context. */
export async function tenantContacts(tx: Tx): Promise<{ name: string; adminEmails: string[] }> {
  const name = (await tx.query(`select name from app.organization where is_root limit 1`)).rows[0]?.name ?? 'Your workspace';
  const admins = (await tx.query(`select email from app.app_user where role = 'admin' and status = 'active' order by email`)).rows.map((r) => r.email as string);
  return { name, adminEmails: admins };
}

export function registerIdentity(app: FastifyInstance) {
  app.post('/v1/auth/login', async (req, reply) => {
    if (!rateLimit(`login:${req.ip}`, 10)) throw new ApiError(429, 'rate_limited', 'Too many sign-in attempts. Wait a minute.');
    const body = parse(Login, req.body);
    // Per account too, so guessing one person's password from many addresses is slow as well.
    if (!rateLimit(`login-account:${body.email.toLowerCase()}`, 20, 15 * 60_000))
      throw new ApiError(429, 'rate_limited', 'Too many sign-in attempts for this account. Wait 15 minutes or ask your admin.');
    const { rows } = await systemQuery(`select * from platform.auth_find_user($1)`, [body.email]);
    const u = rows[0];
    dummyHash ??= hashPassword('not-a-real-password');
    const ok = await verifyPassword(body.password, u?.password_hash ?? (await dummyHash));
    if (!u || !ok || u.status !== 'active' || u.tenant_status !== 'active') throw unauthorized('Email or password is incorrect');
    if (u.mfa_enabled) {
      if (!body.totp) throw new ApiError(401, 'mfa_required', 'Enter the 6-digit code from your authenticator app');
      const step = totpStep(u.mfa_secret, body.totp);
      // Each code signs in once: someone who watched it being typed cannot reuse it.
      if (step === null || !(await systemQuery(`select platform.auth_consume_totp_step($1, $2) as ok`, [u.user_id, step])).rows[0].ok)
        throw unauthorized('That code is not valid');
    }
    return startSession(reply, u, String(req.headers['user-agent'] ?? ''), req.id, 'session.created');
  });

  app.post('/v1/auth/accept-invite', async (req, reply) => {
    if (!rateLimit(`invite:${req.ip}`, 10)) throw new ApiError(429, 'rate_limited', 'Too many attempts. Wait a minute.');
    const body = parse(AcceptInviteRequest, req.body);
    const { rows } = await systemQuery(`select * from platform.auth_find_invite($1)`, [sha256(body.token)]);
    const u = rows[0];
    if (!u) throw new ApiError(400, 'invite_invalid', 'This invitation link is not valid or has expired. Ask your admin for a new one.');
    const hash = await hashPassword(body.password);
    await withTenant({ tenantId: u.tenant_id, orgIds: [u.organization_id], userId: u.user_id }, (tx) =>
      tx.query(`update app.app_user set password_hash = $2, status = 'active', invite_token_hash = null, invite_expires_at = null where id = $1 and status = 'invited'`,
        [u.user_id, hash]));
    return startSession(reply, u, String(req.headers['user-agent'] ?? ''), req.id, 'user.invite_accepted');
  });

  app.post('/v1/auth/logout', async (req, reply) => {
    const p = req.principal;
    if (p) {
      await withTenant({ tenantId: p.tenantId, orgIds: [p.homeOrg], userId: p.userId }, (tx) =>
        tx.query(`update app.session set revoked_at = now() where id = $1`, [p.sessionId]));
      realtime.disconnect(p.userId, p.sessionId);
    }
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });

  app.get('/v1/me', async (req) => {
    const p = requireUser(req);
    const [orgs, mfa] = await withTenant(ctxOf(req, p), (tx) => Promise.all([
      tx.query(`select id, name, slug, is_root, brand_color from app.organization order by is_root desc, name`),
      tx.query(`select mfa_enabled from app.app_user where id = $1`, [p.userId]),
    ]));
    return {
      user: { id: p.userId, name: p.name, email: p.email, role: p.role, mfaEnabled: !!mfa.rows[0]?.mfa_enabled },
      tenant: { id: p.tenantId, slug: p.tenantSlug, name: p.tenantName },
      organizations: orgs.rows.map((o) => ({ id: o.id, name: o.name, slug: o.slug, isRoot: o.is_root, brandColor: o.brand_color })),
    };
  });

  // ── MFA enrolment (TOTP) ─────────────────────────────────────────────────────────────────────────
  app.post('/v1/me/mfa/setup', async (req) => {
    const p = requireUser(req);
    const secret = newTotpSecret();
    // Starting again would switch two-factor off, so a stolen session cannot use this to strip it.
    const { rowCount } = await withTenant({ tenantId: p.tenantId, orgIds: [p.homeOrg], userId: p.userId }, (tx) =>
      tx.query(`update app.app_user set mfa_secret = $2 where id = $1 and not mfa_enabled`, [p.userId, secret]));
    if (!rowCount) throw conflict('Two-factor sign-in is already on for this account');
    const label = encodeURIComponent(`AKILI:${p.email}`);
    return { secret, otpauthUrl: `otpauth://totp/${label}?secret=${secret}&issuer=AKILI` };
  });

  app.post('/v1/me/mfa/confirm', async (req) => {
    const p = requireUser(req);
    const { code } = parse(MfaConfirmRequest, req.body);
    const ctx = { tenantId: p.tenantId, orgIds: [p.homeOrg], userId: p.userId, traceId: req.id };
    return withTenant(ctx, async (tx) => {
      const { rows } = await tx.query(`select mfa_secret from app.app_user where id = $1`, [p.userId]);
      const step = rows[0]?.mfa_secret ? totpStep(rows[0].mfa_secret, code) : null;
      if (step === null) throw badRequest('That code is not valid');
      await tx.query(`update app.app_user set mfa_enabled = true, mfa_last_step = $2 where id = $1`, [p.userId, step]);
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
         , u.last_active_at from app.app_user u left join app.agent_presence pr on pr.user_id = u.id order by u.name`);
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
    const invite = passwordHash ? null : newToken();
    const user = await withTenant(ctx, async (tx) => {
      const exists = await systemQuery(`select 1 from platform.auth_find_user($1)`, [body.email]);
      if (exists.rowCount) throw conflict('A user with that email already exists');
      const { rows } = await tx.query(
        `insert into app.app_user (tenant_id, organization_id, email, name, role, password_hash, status, languages, capacity, invite_token_hash, invite_expires_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, case when $10::bytea is null then null else now() + make_interval(days => $11) end) returning *`,
        [p.tenantId, home, body.email, body.name, body.role, passwordHash, passwordHash ? 'active' : 'invited', body.languages, body.capacity,
          invite?.hash ?? null, INVITE_DAYS]);
      for (const o of body.organizationIds)
        await tx.query(`insert into app.user_org_access (tenant_id, organization_id, user_id) values ($1,$2,$3)`, [p.tenantId, o, rows[0].id]);
      await tx.query(`insert into app.agent_presence (tenant_id, organization_id, user_id) values ($1,$2,$3)`, [p.tenantId, home, rows[0].id]);
      await audit(tx, ctx, { organizationId: home, action: 'user.created', objectType: 'user', objectId: rows[0].id,
        after: { email: body.email, role: body.role, organizationIds: body.organizationIds } });
      return { ...rows[0], organization_ids: body.organizationIds };
    });
    reply.code(201);
    const sent = invite ? await sendInvite(body, p.tenantName, invite.token) : null;
    return { ...userDto(user), ...(sent ?? {}) };
  });

  /** A fresh invitation link (the old one stops working). */
  app.post('/v1/users/:id/invite', async (req) => {
    const p = requireUser(req, 'admin');
    const { id } = req.params as { id: string };
    const ctx = ctxOf(req, p);
    const invite = newToken();
    const u = await withTenant(ctx, async (tx) => {
      const r = (await tx.query(`update app.app_user set invite_token_hash = $2, invite_expires_at = now() + make_interval(days => $3)
                                 where id = $1 and status = 'invited' returning *`, [id, invite.hash, INVITE_DAYS])).rows[0];
      if (!r) throw conflict('Only a person who has not accepted their invitation can be sent a new one');
      await audit(tx, ctx, { organizationId: r.organization_id, action: 'user.invite_resent', objectType: 'user', objectId: id });
      return r;
    });
    return sendInvite(u, p.tenantName, invite.token);
  });

  // A person who lost their authenticator: two-factor goes off, their sessions end, and they set it up again.
  app.post('/v1/users/:id/mfa/reset', async (req) => {
    const p = requireUser(req, 'admin');
    const { id } = req.params as { id: string };
    const ctx = ctxOf(req, p);
    await withTenant(ctx, async (tx) => {
      const r = (await tx.query(`update app.app_user set mfa_enabled = false, mfa_secret = null where id = $1 returning *`, [id])).rows[0];
      if (!r) throw notFound('User');
      await tx.query(`update app.session set revoked_at = now() where user_id = $1 and revoked_at is null`, [id]);
      await audit(tx, ctx, { organizationId: r.organization_id, action: 'user.mfa_reset', objectType: 'user', objectId: id });
    });
    realtime.disconnect(id);
    return { mfaEnabled: false };
  });

  app.patch('/v1/users/:id', async (req) => {
    const p = requireUser(req, 'admin');
    const { id } = req.params as { id: string };
    const body = parse(UpdateUser, req.body);
    const ctx = ctxOf(req, p);
    const out = await withTenant(ctx, async (tx) => {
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
    // Live sockets must not keep what the person just lost: end them on suspension, re-read them otherwise.
    if (body.status === 'suspended') realtime.disconnect(id);
    else if (body.role || body.organizationIds) await realtime.recheck();
    return out;
  });
}

function userDto(u: any) {
  return {
    id: u.id, email: u.email, name: u.name, role: u.role, status: u.status, mfaEnabled: u.mfa_enabled,
    languages: u.languages, capacity: Number(u.capacity), homeOrganizationId: u.organization_id,
    organizationIds: u.organization_ids ?? [], state: u.state ?? 'offline', stateSince: u.state_since ?? null,
    lastActiveAt: u.last_active_at ? new Date(u.last_active_at).getTime() : null,
  };
}

/** For the seed script and tests. */
export { sha256 };
