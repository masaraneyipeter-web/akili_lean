import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { closePool } from '../src/lib/db';
import { capturedEmails } from '../src/modules/gw-channel/email';
import { drain, ownerClient, seedOrg, seedTenant, type SeededOrg } from './fixtures';

/** Versioned admin configuration, its projection onto the running platform, invitations, and the supervisor floor. */
describe('admin console and supervisor floor', () => {
  let app: FastifyInstance;
  let c: pg.Client;
  let org: SeededOrg;
  const seen = new Set<string>();
  const h = () => ({ authorization: `Bearer ${org.token}` });
  const draft = (kind: string, id: string, payload: object) =>
    app.inject({ method: 'PUT', url: `/v1/admin/config/${kind}/${id}/draft`, headers: h(), payload });
  const publish = (kind: string, id: string, payload: object = {}) =>
    app.inject({ method: 'POST', url: `/v1/admin/config/${kind}/${id}/publish`, headers: h(), payload });

  beforeAll(async () => {
    c = await ownerClient();
    org = await seedOrg(c, await seedTenant(c), { root: true, role: 'admin' });
    ({ app } = await buildApp({ logger: false, workers: false }));
    await app.ready();
  });
  afterAll(async () => {
    await app.close();
    await c.end();
    await closePool();
  });

  it('returns the running configuration and version histories to admins only', async () => {
    const res = await app.inject({ method: 'GET', url: '/v1/admin/config', headers: h() });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.projectedKinds).toContain('queues');
    expect(body.operational.queues.map((q: any) => q.id)).toContain(org.rows.queue);
    expect(body.operational.channels[0]).not.toHaveProperty('secret_ciphertext');
    const agent = await seedOrg(c, await seedTenant(c), { role: 'agent' });
    expect((await app.inject({ method: 'GET', url: '/v1/admin/config', headers: { authorization: `Bearer ${agent.token}` } })).statusCode).toBe(403);
  });

  it('drafts without touching the running queue, publishes onto it, and discards a later draft', async () => {
    const id = org.rows.queue;
    const baseline = { id, name: 'General', organizationId: org.orgId, channels: ['web_chat', 'whatsapp', 'email'], strategy: 'longest_idle', offerTimeoutSec: 30 };
    const edited = { ...baseline, name: 'General support', channels: ['web_chat'], strategy: 'least_occupied', offerTimeoutSec: 45 };
    const d = await draft('queues', id, { payload: edited, baseline, changes: [{ field: 'Name', before: 'General', after: 'General support' }] });
    expect(d.statusCode).toBe(200);
    expect(d.json().meta).toMatchObject({ version: 2, liveVersion: 1, status: 'draft' });
    expect((await c.query(`select name from app.queue where id = $1`, [id])).rows[0].name).toBe('General');

    const p = await publish('queues', id, { note: 'Renamed' });
    expect(p.statusCode).toBe(200);
    expect(p.json().meta).toMatchObject({ version: 2, liveVersion: 2, status: 'published' });
    expect(p.json().meta.history.map((x: any) => `${x.version}:${x.state}`)).toEqual(['2:live', '1:superseded']);
    const q = (await c.query(`select * from app.queue where id = $1`, [id])).rows[0];
    expect(q).toMatchObject({ name: 'General support', channels: ['web_chat'], routing_method: 'least_occupied', offer_timeout_s: 45 });

    await draft('queues', id, { payload: { ...edited, name: 'Scratch' } });
    const del = await app.inject({ method: 'DELETE', url: `/v1/admin/config/queues/${id}/draft`, headers: h() });
    expect(del.json().meta).toMatchObject({ version: 2, status: 'published' });
    expect((await app.inject({ method: 'POST', url: `/v1/admin/config/queues/${id}/publish`, headers: h(), payload: {} })).statusCode).toBe(422);

    const actions = (await c.query(`select action from app.audit_event where tenant_id = $1 and object_type = 'Queue' order by seq`, [org.tenantId])).rows.map((r) => r.action);
    expect(actions).toEqual(['config.draft_saved', 'config.published', 'config.draft_saved', 'config.draft_discarded']);
  });

  it('creates an SLA policy and an AI agent, and points the queue and the web chat at them', async () => {
    const sla = randomUUID();
    const targets = [{ priority: 'normal', firstResponseMin: 30, nextResponseMin: 60, resolutionMin: 480 }, { priority: 'urgent', firstResponseMin: 5, nextResponseMin: 15, resolutionMin: 120 }];
    expect((await publish('slaPolicies', sla, { payload: { id: sla, name: 'Digital', organizationId: org.orgId, targets, pauseOn: ['pending_customer'] } })).statusCode).toBe(200);
    const s = (await c.query(`select * from app.sla_policy where id = $1`, [sla])).rows[0];
    expect(s.targets.urgent).toEqual({ first_response_s: 300, next_response_s: 900, resolution_s: 7200 });
    expect(s.first_response_s).toBe(1800);
    await publish('queues', org.rows.queue, { payload: { id: org.rows.queue, name: 'General support', organizationId: org.orgId, channels: ['web_chat'], slaPolicyId: sla } });
    expect((await c.query(`select sla_policy_id from app.queue where id = $1`, [org.rows.queue])).rows[0].sla_policy_id).toBe(sla);

    const ai = randomUUID();
    const agent = { id: ai, name: 'Nia', organizationId: org.orgId, disclosure: 'I am Nia, an AI assistant.', modelRoute: 'economy',
      thresholds: { resolution: 0.7, tool: 0.8 }, monthlyBudgetUsd: 40, channels: ['web_chat', 'whatsapp'], status: 'live' };
    expect((await publish('aiAgents', ai, { payload: agent })).statusCode).toBe(200);
    expect((await c.query(`select * from app.ai_agent where id = $1`, [ai])).rows[0]).toMatchObject({ persona_name: 'Nia', model_route: 'economy', status: 'live' });
    expect(Number((await c.query(`select handover_threshold from app.ai_agent where id = $1`, [ai])).rows[0].handover_threshold)).toBe(0.7);

    const wc = { id: org.rows.channel_connection, name: 'Website chat', organizationId: org.orgId, brandColor: '#6a4ce2', greeting: 'Habari!',
      allowedDomains: ['shop.example.com'], position: 'right', launcherLabel: 'Chat', preChat: { name: true, email: false, phone: false }, status: 'live' };
    await publish('webChat', wc.id, { payload: wc });
    const conn = (await c.query(`select config from app.channel_connection where id = $1`, [wc.id])).rows[0].config;
    expect(conn).toMatchObject({ accent: '#6a4ce2', greeting: 'Habari!', allowedOrigins: ['https://shop.example.com'], aiAgentId: ai });
    const key = (await c.query(`select public_key from app.channel_connection where id = $1`, [wc.id])).rows[0].public_key;
    expect((await app.inject({ method: 'GET', url: `/v1/widget/config?key=${key}`, headers: { origin: 'https://shop.example.com' } })).json())
      .toMatchObject({ greeting: 'Habari!', accent: '#6a4ce2', aiEnabled: true });
    // With allowed sites set, a call with no Origin (a script, not a browser) is refused like a wrong one.
    const start = (headers: Record<string, string>) => app.inject({ method: 'POST', url: '/v1/widget/sessions', headers, payload: { key, name: 'Bot' } });
    expect((await start({})).statusCode).toBe(403);
    expect((await start({ origin: 'https://evil.example' })).statusCode).toBe(403);
    expect((await start({ origin: 'https://shop.example.com' })).statusCode).toBe(201);
  });

  it('publishes an article the AI can find, creates an organisation, and only stores kinds it does not act on', async () => {
    const art = randomUUID();
    await publish('articles', art, { payload: { id: art, name: 'Changing your PIN', organizationId: org.orgId, status: 'published', language: 'en',
      body: [{ heading: 'In the app', text: 'Open Settings, then Security, then Change PIN.' }] } });
    const a = (await c.query(`select * from app.kb_article where id = $1`, [art])).rows[0];
    expect(a.body).toBe('## In the app\nOpen Settings, then Security, then Change PIN.');
    expect((await app.inject({ method: 'GET', url: '/v1/kb/search?q=PIN', headers: h() })).json().items.map((x: any) => x.id)).toContain(art);

    const newOrg = randomUUID();
    const r = await publish('orgs', newOrg, { payload: { id: newOrg, name: 'Mlima Insurance', short: 'Mlima', color: '#00866b', jurisdiction: 'ZA — POPIA' } });
    expect(r.statusCode).toBe(200);
    expect((await c.query(`select slug from app.organization where id = $1`, [newOrg])).rows[0].slug).toBe('mlima');
    expect((await c.query(`select 1 from app.user_org_access where organization_id = $1 and user_id = $2`, [newOrg, org.userId])).rowCount).toBe(1);

    const hp = await publish('handover', 'hp_tenant', { payload: { id: 'hp_tenant', name: 'Tenant handover policy', triggers: [] } });
    expect(hp.statusCode).toBe(200);
    const all = (await app.inject({ method: 'GET', url: '/v1/admin/config', headers: h() })).json();
    expect(all.objects.find((o: any) => o.kind === 'handover')).toMatchObject({ id: 'hp_tenant', meta: { version: 1, status: 'published' } });

    expect((await publish('queues', 'q_not_a_uuid', { payload: { name: 'x' } })).statusCode).toBe(422);
    expect((await publish('nonsense', 'x', { payload: { name: 'x' } })).statusCode).toBe(404);
  });

  it('stores business hours on the right weekday (the console counts from Monday)', async () => {
    const id = randomUUID();
    const r = await publish('calendars', id, { payload: { id, name: 'Weekdays', organizationId: org.orgId, timezone: 'Africa/Lagos',
      hours: [{ day: 0, open: '08:00', close: '17:00' }, { day: 6, open: null, close: null }], holidays: [] } });
    expect(r.statusCode).toBe(200);
    const { weekly } = (await c.query(`select weekly from app.business_hours where id = $1`, [id])).rows[0];
    expect(weekly).toEqual({ mon: [['08:00', '17:00']], sun: [] });
  });

  it('does not let an admin of one organisation edit another', async () => {
    const scoped = await seedOrg(c, org.tenantId, { role: 'admin' });
    const r = await app.inject({ method: 'POST', url: `/v1/admin/config/orgs/${org.orgId}/publish`, headers: { authorization: `Bearer ${scoped.token}` },
      payload: { payload: { name: 'Taken over', slug: 'taken' }, changes: [] } });
    expect(r.statusCode).toBe(403);
    expect((await c.query(`select name from app.organization where id = $1`, [org.orgId])).rows[0].name).not.toBe('Taken over');
  });

  it('invites a person who sets their own password once', async () => {
    const email = `new-${randomUUID().slice(0, 6)}@example.test`;
    const res = await app.inject({ method: 'POST', url: '/v1/users', headers: h(),
      payload: { email, name: 'Wanjiru Kamau', role: 'agent', organizationIds: [org.orgId] } });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body).toMatchObject({ status: 'invited', emailed: true });
    expect(body.inviteUrl).toMatch(/\/agent\/\?invite=[\w-]{40,}$/);
    expect(capturedEmails.find((m) => m.to === email)?.text).toContain(body.inviteUrl);
    const token = new URL(body.inviteUrl).searchParams.get('invite')!;

    const login = (password: string) => app.inject({ method: 'POST', url: '/v1/auth/login', payload: { email, password } });
    expect((await login('a long new password')).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/v1/auth/accept-invite', payload: { token, password: 'short' } })).statusCode).toBe(400);
    const ok = await app.inject({ method: 'POST', url: '/v1/auth/accept-invite', payload: { token, password: 'a long new password' } });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().token).toBeTruthy();
    expect((await login('a long new password')).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: '/v1/auth/accept-invite', payload: { token, password: 'a long new password' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: `/v1/users/${body.id}/invite`, headers: h() })).statusCode).toBe(409);
  });

  it('shows the supervisor the floor and the daily facts', async () => {
    await drain(c, org.tenantId, seen);
    const floor = await app.inject({ method: 'GET', url: '/v1/supervisor/floor', headers: h() });
    expect(floor.statusCode).toBe(200);
    const f = floor.json();
    expect(f.queues.find((q: any) => q.id === org.rows.queue)).toMatchObject({ ai: expect.any(Object) });
    expect(f.agents.map((a: any) => a.id)).toContain(org.userId);
    expect(f.conversations.find((x: any) => x.id === org.rows.conversation)).toMatchObject({ customerName: 'Customer', messages: expect.any(Array) });

    const facts = await app.inject({ method: 'GET', url: '/v1/reports/facts?days=7', headers: h() });
    expect(facts.statusCode).toBe(200);
    const row = facts.json().rows.find((r: any) => r.orgId === org.orgId);
    expect(row).toMatchObject({ dayIndex: 0, channel: 'web_chat' });
    expect(row.offered).toBeGreaterThanOrEqual(1); // the seeded chat, plus the widget test's
  });
});
