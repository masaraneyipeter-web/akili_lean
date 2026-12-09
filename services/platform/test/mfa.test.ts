import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { closePool } from '../src/lib/db';
import { base32Decode, totpAt } from '../src/lib/crypto';
import { ownerClient, seedOrg, seedTenant, type SeededOrg } from './fixtures';

const codeFor = (secret: string, ahead = 0) => totpAt(base32Decode(secret), Math.floor(Date.now() / 30_000) + ahead);

/** Two-factor sign-in: enrol, sign in with a code, cannot be silently re-enrolled, admin reset. */
describe('two-factor sign-in', () => {
  let app: FastifyInstance;
  let c: pg.Client;
  let admin: SeededOrg;
  let agent: SeededOrg;
  const as = (o: SeededOrg) => ({ authorization: `Bearer ${o.token}` });

  beforeAll(async () => {
    c = await ownerClient();
    const t = await seedTenant(c);
    admin = await seedOrg(c, t, { root: true, role: 'admin' });
    agent = await seedOrg(c, t, { role: 'agent' });
    await c.query(`insert into app.user_org_access (tenant_id, organization_id, user_id) values ($1, $2, $3)`, [t, agent.orgId, admin.userId]);
    ({ app } = await buildApp({ logger: false, workers: false }));
    await app.ready();
  });
  afterAll(async () => {
    await app.close();
    await c.end();
    await closePool();
  });

  it('enrols, then requires a code at sign-in', async () => {
    const me = () => app.inject({ method: 'GET', url: '/v1/me', headers: as(agent) });
    expect((await me()).json().user.mfaEnabled).toBe(false);
    const setup = await app.inject({ method: 'POST', url: '/v1/me/mfa/setup', headers: as(agent) });
    expect(setup.statusCode).toBe(200);
    const { secret, otpauthUrl } = setup.json();
    expect(otpauthUrl).toContain(`secret=${secret}`);

    expect((await app.inject({ method: 'POST', url: '/v1/me/mfa/confirm', headers: as(agent), payload: { code: '000000' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: '/v1/me/mfa/confirm', headers: as(agent), payload: { code: codeFor(secret) } })).statusCode).toBe(200);
    expect((await me()).json().user.mfaEnabled).toBe(true);

    // A session cannot start enrolment again: that would switch two-factor off.
    expect((await app.inject({ method: 'POST', url: '/v1/me/mfa/setup', headers: as(agent) })).statusCode).toBe(409);

    const login = (totp?: string) => app.inject({ method: 'POST', url: '/v1/auth/login',
      payload: { email: agent.email, password: agent.password, ...(totp ? { totp } : {}) } });
    const none = await login();
    expect(none.statusCode).toBe(401);
    expect(none.json().error.code).toBe('mfa_required');
    // The code used to enrol cannot sign in again; the next one can, once.
    expect((await login(codeFor(secret))).statusCode).toBe(401);
    expect((await login(codeFor(secret, 1))).statusCode).toBe(200);
    expect((await login(codeFor(secret, 1))).statusCode).toBe(401);
  });

  it('lets an admin reset it, which ends the person’s sessions', async () => {
    expect((await app.inject({ method: 'POST', url: `/v1/users/${agent.userId}/mfa/reset`, headers: as(agent) })).statusCode).toBe(403);
    const r = await app.inject({ method: 'POST', url: `/v1/users/${agent.userId}/mfa/reset`, headers: as(admin) });
    expect(r.statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/v1/me', headers: as(agent) })).statusCode).toBe(401);
    const login = await app.inject({ method: 'POST', url: '/v1/auth/login', payload: { email: agent.email, password: agent.password } });
    expect(login.statusCode).toBe(200);
    const { rows } = await c.query(`select action from app.audit_event where object_id = $1 order by seq`, [agent.userId]);
    expect(rows.map((x) => x.action)).toEqual(expect.arrayContaining(['user.mfa_enabled', 'user.mfa_reset']));
  });
});
