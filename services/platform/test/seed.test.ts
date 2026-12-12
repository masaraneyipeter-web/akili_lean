import type { FastifyInstance } from 'fastify';
import { inject } from 'vitest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { closePool } from '../src/lib/db';
import { routeTenant } from '../src/modules/svc-routing';
import { seed } from '../src/seed';

describe('demo seed', () => {
  let app: FastifyInstance;
  beforeAll(async () => {
    ({ app } = await buildApp({ logger: false, workers: false }));
    await app.ready();
  });
  afterAll(async () => {
    await app.close();
    await closePool();
  });

  it('seeds once, signs in, and routes a Nyota chat to the demo agent', async () => {
    const r = await seed(inject('ownerUrl'), { password: 'demo-password-123' });
    expect(r.created).toBe(true);
    expect((await seed(inject('ownerUrl'))).created).toBe(false);

    const login = await app.inject({ method: 'POST', url: '/v1/auth/login', payload: { email: 'thandi@savanna-cx.example', password: 'demo-password-123' } });
    expect(login.statusCode).toBe(200);
    const auth = { authorization: `Bearer ${login.json().token}` };
    const me = (await app.inject({ method: 'GET', url: '/v1/me', headers: auth })).json();
    expect(me.organizations.map((o: { name: string }) => o.name).sort()).toEqual(['Baobab Home Store', 'Mlima Insurance', 'Nyota Pay']);
    await app.inject({ method: 'PUT', url: '/v1/me/state', headers: auth, payload: { state: 'available' } });

    const s = (await app.inject({ method: 'POST', url: '/v1/widget/sessions', payload: { key: 'wk_demo_nyota', name: 'Amina' } })).json();
    expect(s.aiLed).toBe(true); // demo widgets start with the AI assistant
    await app.inject({ method: 'POST', url: '/v1/widget/messages', headers: { 'x-akili-visitor': s.token }, payload: { text: 'Hello' } });
    expect((await app.inject({ method: 'POST', url: '/v1/widget/handover', headers: { 'x-akili-visitor': s.token } })).statusCode).toBeLessThan(300);
    const offers = await routeTenant(r.tenantId);
    expect(offers.find((o) => o.conversationId === s.conversationId)).toBeTruthy();

    // The supervisor sees the queue live; the agent cannot.
    const sup = (await app.inject({ method: 'POST', url: '/v1/auth/login', payload: { email: 'grace@savanna-cx.example', password: 'demo-password-123' } })).json();
    const live = await app.inject({ method: 'GET', url: '/v1/queues/live', headers: { authorization: `Bearer ${sup.token}` } });
    expect(live.statusCode).toBe(200);
    expect(live.json().items.some((q: { name: string; waiting: number }) => q.name === 'Nyota · Disputes' && q.waiting === 1)).toBe(true);
    expect((await app.inject({ method: 'GET', url: '/v1/queues/live', headers: auth })).statusCode).toBe(403);
  });
});
