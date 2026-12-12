import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { closePool } from '../src/lib/db';
import { setHumanCheckVerifier, type HumanCheckInput } from '../src/modules/gw-channel/turnstile';
import { routeTenant } from '../src/modules/svc-routing';
import { setHumanCheckWidget } from '../src/set-human-check-widget';
import { ownerClient, seedOrg, seedTenant, type SeededOrg } from './fixtures';

/** The first live loop: a website visitor chats, routing offers it, an agent accepts and replies, the visitor sees it. */
describe('web chat → agent desktop', () => {
  let app: FastifyInstance;
  let org: SeededOrg;
  let other: SeededOrg;
  let key: string;
  const staff = (o: SeededOrg) => ({ authorization: `Bearer ${o.token}` });

  beforeAll(async () => {
    const c = await ownerClient();
    const tenant = await seedTenant(c);
    org = await seedOrg(c, tenant, { root: true, role: 'agent' });
    other = await seedOrg(c, await seedTenant(c), { root: true, role: 'agent' });
    key = (await c.query(`select public_key from app.channel_connection where id = $1`, [org.rows.channel_connection])).rows[0].public_key;
    await c.end();
    ({ app } = await buildApp({ logger: false, workers: false }));
    await app.ready();
  });
  afterAll(async () => {
    await app.close();
    await closePool();
  });

  let token = '';
  let conversationId = '';

  it('serves widget config and starts a session', async () => {
    const cfg = await app.inject({ method: 'GET', url: `/v1/widget/config?key=${key}` });
    expect(cfg.statusCode).toBe(200);
    expect(cfg.json().aiEnabled).toBe(false);
    const res = await app.inject({ method: 'POST', url: '/v1/widget/sessions', payload: { key, name: 'Amina' } });
    expect(res.statusCode).toBe(201);
    ({ token, conversationId } = res.json());
    expect(token.startsWith('v1.')).toBe(true);
  });

  it('rejects a forged or foreign visitor token', async () => {
    const forged = token.replace(/.$/, (ch) => (ch === 'a' ? 'b' : 'a'));
    expect((await app.inject({ method: 'GET', url: '/v1/widget/messages', headers: { 'x-akili-visitor': forged } })).statusCode).toBe(401);
    expect((await app.inject({ method: 'GET', url: '/v1/widget/messages' })).statusCode).toBe(401);
  });

  it('queues the first customer message and offers it to an available agent', async () => {
    const st = await app.inject({ method: 'PUT', url: '/v1/me/state', headers: staff(org), payload: { state: 'available' } });
    expect(st.statusCode).toBe(200);
    expect(st.json().state).toBe('available');

    const m = await app.inject({ method: 'POST', url: '/v1/widget/messages', headers: { 'x-akili-visitor': token }, payload: { text: 'I need help with a refund', clientId: 'c1' } });
    expect(m.statusCode).toBe(201);
    // Retried send with the same client id is not duplicated.
    await app.inject({ method: 'POST', url: '/v1/widget/messages', headers: { 'x-akili-visitor': token }, payload: { text: 'I need help with a refund', clientId: 'c1' } });

    const offers = await routeTenant(org.tenantId);
    const mine = offers.find((o) => o.conversationId === conversationId);
    expect(mine?.userId).toBe(org.userId);

    const list = await app.inject({ method: 'GET', url: '/v1/conversations?scope=mine', headers: staff(org) });
    expect(list.json().items.map((c: { id: string }) => c.id)).toContain(conversationId);

    // Another tenant's agent cannot see or accept it.
    expect((await app.inject({ method: 'GET', url: `/v1/conversations/${conversationId}`, headers: staff(other) })).statusCode).toBe(404);
    expect((await app.inject({ method: 'POST', url: `/v1/work-items/${mine!.workItemId}/accept`, headers: staff(other) })).statusCode).toBe(404);

    const acc = await app.inject({ method: 'POST', url: `/v1/work-items/${mine!.workItemId}/accept`, headers: staff(org) });
    expect(acc.statusCode).toBe(200);
    const again = await app.inject({ method: 'POST', url: `/v1/work-items/${mine!.workItemId}/accept`, headers: staff(org) });
    expect(again.statusCode).toBe(409);
  });

  it('delivers the agent reply to the visitor but never an internal note', async () => {
    const reply = await app.inject({ method: 'POST', url: `/v1/conversations/${conversationId}/messages`, headers: { ...staff(org), 'idempotency-key': 'r1' },
      payload: { text: 'Hi Amina, I can help with that.' } });
    expect(reply.statusCode).toBe(201);
    const dup = await app.inject({ method: 'POST', url: `/v1/conversations/${conversationId}/messages`, headers: { ...staff(org), 'idempotency-key': 'r1' },
      payload: { text: 'Hi Amina, I can help with that.' } });
    expect(dup.json().id).toBe(reply.json().id);
    // The same key with a different body is a mistake, not a retry.
    const reused = await app.inject({ method: 'POST', url: `/v1/conversations/${conversationId}/messages`, headers: { ...staff(org), 'idempotency-key': 'r1' },
      payload: { text: 'Something else entirely' } });
    expect(reused.json().error.code).toBe('idempotency_key_reused');
    await app.inject({ method: 'POST', url: `/v1/conversations/${conversationId}/messages`, headers: staff(org), payload: { text: 'Customer seems upset', internal: true } });

    const seen = await app.inject({ method: 'GET', url: '/v1/widget/messages', headers: { 'x-akili-visitor': token } });
    const items = seen.json().items as { role: string; text: string; kind?: string }[];
    expect(seen.json().withHuman).toBe(true);
    expect(items.filter((i) => i.role === 'customer')).toHaveLength(1);
    expect(items.some((i) => i.text === 'Hi Amina, I can help with that.')).toBe(true);
    expect(items.some((i) => i.text === 'Customer seems upset')).toBe(false);
  });

  it('closes with a disposition and the visitor sees the chat has ended', async () => {
    const res = await app.inject({ method: 'POST', url: `/v1/conversations/${conversationId}/close`, headers: staff(org), payload: { dispositionCode: 'resolved' } });
    expect(res.statusCode).toBe(200);
    const seen = await app.inject({ method: 'GET', url: '/v1/widget/messages', headers: { 'x-akili-visitor': token } });
    expect(seen.json().state).toBe('closed');
    const send = await app.inject({ method: 'POST', url: '/v1/widget/messages', headers: { 'x-akili-visitor': token }, payload: { text: 'one more thing' } });
    expect(send.statusCode).toBe(409);
  });

  it('requires the CSRF header on cookie-authenticated mutations', async () => {
    const res = await app.inject({ method: 'PUT', url: '/v1/me/state', cookies: { akili_session: org.token }, payload: { state: 'break' } });
    expect(res.statusCode).toBe(403);
    const ok = await app.inject({ method: 'PUT', url: '/v1/me/state', cookies: { akili_session: org.token }, headers: { 'x-akili-client': '1' }, payload: { state: 'break' } });
    expect(ok.statusCode).toBe(200);
  });

  it('requires a Turnstile pass to start a chat when the keys are set, and opens without AI if Cloudflare is down', async () => {
    const c = await ownerClient();
    await c.query(`update app.channel_connection set config = config || jsonb_build_object('aiAgentId', $2::text, 'allowedOrigins', jsonb_build_array('https://shop.example'))
                   where id = $1`, [org.rows.channel_connection, org.rows.ai_agent]);
    process.env.TURNSTILE_SITE_KEY = '1x00000000000000000000AA';
    process.env.TURNSTILE_SECRET_KEY = 'test-secret';
    const seen: HumanCheckInput[] = [];
    let answer: 'ok' | 'invalid' | 'unavailable' = 'ok';
    setHumanCheckVerifier(async (i) => { seen.push(i); return answer; });
    const origin = { origin: 'https://shop.example' };
    const start = (humanToken?: string) => app.inject({ method: 'POST', url: '/v1/widget/sessions', headers: origin,
      payload: { key, name: 'Kofi', visitorId: `v-${Math.random()}`, humanToken } });
    try {
      expect((await app.inject({ method: 'GET', url: `/v1/widget/config?key=${key}`, headers: origin })).json().humanCheckSiteKey).toBe('1x00000000000000000000AA');

      const none = await start();
      expect(none.statusCode).toBe(403);
      expect(none.json().error.code).toBe('human_check_required');

      answer = 'invalid';
      const bad = await start('tok-bad');
      expect(bad.statusCode).toBe(403);
      expect(bad.json().error.code).toBe('human_check_failed');

      answer = 'ok';
      const good = await start('tok-good');
      expect(good.statusCode).toBe(201);
      expect(good.json().aiLed).toBe(true);
      expect(seen.at(-1)).toMatchObject({ token: 'tok-good', allowedHosts: ['shop.example'], secret: 'test-secret' });

      answer = 'unavailable';
      const down = await start('tok-any');
      expect(down.statusCode).toBe(201);
      expect(down.json().aiLed).toBe(false); // people only: no AI spend while the check cannot run
    } finally {
      delete process.env.TURNSTILE_SITE_KEY;
      delete process.env.TURNSTILE_SECRET_KEY;
      setHumanCheckVerifier(null);
      await c.query(`update app.channel_connection set config = config - 'aiAgentId' - 'allowedOrigins' where id = $1`, [org.rows.channel_connection]);
      await c.end();
    }
    expect((await app.inject({ method: 'GET', url: `/v1/widget/config?key=${key}` })).json().humanCheckSiteKey).toBeNull();
  });

  it('uses the Turnstile widget the operator assigned the customer, with that widget\'s secret', async () => {
    const c = await ownerClient();
    const slug = (await c.query(`select slug from platform.tenant where id = $1`, [org.tenantId])).rows[0].slug as string;
    process.env.TURNSTILE_SITE_KEY = 'site-default';
    process.env.TURNSTILE_SECRET_KEY = 'secret-default';
    process.env.TURNSTILE_WIDGETS = 'w2=site-w2:secret-w2, w3=site-w3:secret-w3';
    const seen: HumanCheckInput[] = [];
    setHumanCheckVerifier(async (i) => { seen.push(i); return 'ok'; });
    const siteKey = async (k: string) => (await app.inject({ method: 'GET', url: `/v1/widget/config?key=${k}` })).json().humanCheckSiteKey;
    const start = () => app.inject({ method: 'POST', url: '/v1/widget/sessions', payload: { key, visitorId: `v-${Math.random()}`, humanToken: 't' } });
    const otherKey = (await c.query(`select public_key from app.channel_connection where id = $1`, [other.rows.channel_connection])).rows[0].public_key;
    try {
      expect(await siteKey(key)).toBe('site-default');

      await expect(setHumanCheckWidget(process.env.OWNER_DATABASE_URL!, slug, 'nope')).rejects.toThrow(/no Turnstile widget named "nope"/);
      await setHumanCheckWidget(process.env.OWNER_DATABASE_URL!, slug, 'w3');
      expect(await siteKey(key)).toBe('site-w3');
      expect(await siteKey(otherKey)).toBe('site-default'); // another customer keeps its own widget
      expect((await start()).statusCode).toBe(201);
      expect(seen.at(-1)?.secret).toBe('secret-w3');

      // The assigned widget removed from the environment: the default widget, not no check at all.
      process.env.TURNSTILE_WIDGETS = 'w2=site-w2:secret-w2';
      expect(await siteKey(key)).toBe('site-default');
      expect((await start()).statusCode).toBe(201);
      expect(seen.at(-1)?.secret).toBe('secret-default');

      // Without the legacy pair, the first listed widget is the default.
      delete process.env.TURNSTILE_SITE_KEY;
      delete process.env.TURNSTILE_SECRET_KEY;
      expect(await siteKey(otherKey)).toBe('site-w2');

      await setHumanCheckWidget(process.env.OWNER_DATABASE_URL!, slug, 'default');
      expect((await c.query(`select human_check_widget from platform.tenant where id = $1`, [org.tenantId])).rows[0].human_check_widget).toBeNull();
    } finally {
      delete process.env.TURNSTILE_SITE_KEY;
      delete process.env.TURNSTILE_SECRET_KEY;
      delete process.env.TURNSTILE_WIDGETS;
      setHumanCheckVerifier(null);
      await c.query(`update platform.tenant set human_check_widget = null where id = $1`, [org.tenantId]);
      await c.end();
    }
  });
});
