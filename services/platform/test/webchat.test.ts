import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { closePool } from '../src/lib/db';
import { routeTenant } from '../src/modules/svc-routing';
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
});
