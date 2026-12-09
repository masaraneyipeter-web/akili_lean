import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app';
import { closePool } from '../src/lib/db';
import { provision } from '../src/provision';
import { ownerClient } from './fixtures';

/** Onboarding a paying customer: a working tenant and a first admin who can sign in from the invitation. */
describe('provision', () => {
  let app: FastifyInstance;
  let c: pg.Client;
  beforeAll(async () => {
    c = await ownerClient();
    ({ app } = await buildApp({ logger: false, workers: false }));
    await app.ready();
  });
  afterAll(async () => {
    await app.close();
    await c.end();
    await closePool();
  });

  it('creates a tenant whose admin accepts the invitation and finds working defaults', async () => {
    const slug = `acme-${randomUUID().slice(0, 6)}`;
    const email = `ops-${slug}@example.test`;
    const r = await provision(inject('ownerUrl'), { slug, name: 'Acme Ltd', adminEmail: email, adminName: 'Jane Doe', brand: 'Acme', timezone: 'Africa/Lagos' });
    expect(r.embed).toContain(r.widgetKey);
    await expect(provision(inject('ownerUrl'), { slug, name: 'Again', adminEmail: `x-${email}`, adminName: 'X' })).rejects.toThrow(/already exists/);

    const token = new URL(r.inviteUrl).searchParams.get('invite')!;
    const accepted = await app.inject({ method: 'POST', url: '/v1/auth/accept-invite', payload: { token, password: 'a long admin password' } });
    expect(accepted.statusCode).toBe(200);
    const h = { authorization: `Bearer ${accepted.json().token}` };
    const cfg = (await app.inject({ method: 'GET', url: '/v1/admin/config', headers: h })).json();
    expect(cfg.operational.queues.map((q: any) => q.name)).toEqual(['General']);
    expect(cfg.operational.aiAgents[0]).toMatchObject({ status: 'draft', organization_id: r.organizationId });
    expect(cfg.operational.orgs).toHaveLength(2);

    // The widget works at once; the AI stays out until an admin publishes the agent.
    const w = (await app.inject({ method: 'GET', url: `/v1/widget/config?key=${r.widgetKey}` })).json();
    expect(w).toMatchObject({ brandName: 'Acme', aiEnabled: true });
    const s = await app.inject({ method: 'POST', url: '/v1/widget/sessions', payload: { key: r.widgetKey } });
    expect(s.statusCode).toBe(201);
    // Nothing from another tenant is visible to the new admin.
    const users = (await app.inject({ method: 'GET', url: '/v1/users', headers: h })).json().items;
    expect(users.map((u: any) => u.email)).toEqual([email]);
  });
});
