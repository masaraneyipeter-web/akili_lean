import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { buildApp } from '../src/app';
import { closePool } from '../src/lib/db';
import { ownerClient, seedOrg, seedTenant, type SeededOrg } from './fixtures';

/** The live path the apps use: outbox → worker → router → WebSocket offer; reply → widget socket. */
describe('realtime with the worker running', () => {
  let app: FastifyInstance;
  let base: string;
  let org: SeededOrg;
  let key: string;

  beforeAll(async () => {
    const c = await ownerClient();
    org = await seedOrg(c, await seedTenant(c), { root: true, role: 'agent' });
    key = (await c.query(`select public_key from app.channel_connection where id = $1`, [org.rows.channel_connection])).rows[0].public_key;
    // The fixture's own pending item would take the offer slot ordering; finish it so this test sees only its own.
    await c.query(`update app.work_item set state = 'done' where id = $1`, [org.rows.work_item]);
    await c.end();
    ({ app } = await buildApp({ logger: false, workers: true }));
    await app.listen({ port: 0, host: '127.0.0.1' });
    const addr = app.server.address() as { port: number };
    base = `127.0.0.1:${addr.port}`;
  });
  afterAll(async () => {
    await app.close();
    await closePool();
  });

  function socket(url: string, headers: Record<string, string> = {}) {
    const ws = new WebSocket(url, { headers });
    const frames: any[] = [];
    ws.on('message', (raw) => frames.push(JSON.parse(String(raw))));
    const waitFor = async (pred: (f: any) => boolean, ms = 8000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        const f = frames.find(pred);
        if (f) return f;
        await new Promise((r) => setTimeout(r, 50));
      }
      throw new Error(`timed out; frames: ${JSON.stringify(frames.map((x) => x.type))}`);
    };
    return { ws, frames, waitFor, open: new Promise((r) => ws.once('open', r)) };
  }

  it('offers the chat over the socket and delivers the reply to the widget', async () => {
    const auth = { authorization: `Bearer ${org.token}` };
    await app.inject({ method: 'PUT', url: '/v1/me/state', headers: auth, payload: { state: 'available' } });
    const desk = socket(`ws://${base}/v1/stream`, auth);
    await desk.open;
    await desk.waitFor((f) => f.type === 'hello');

    const s = (await app.inject({ method: 'POST', url: '/v1/widget/sessions', payload: { key, name: 'Kofi' } })).json();
    const widget = socket(`ws://${base}/v1/widget/stream?token=${encodeURIComponent(s.token)}`);
    await widget.open;
    await widget.waitFor((f) => f.type === 'hello');

    await app.inject({ method: 'POST', url: '/v1/widget/messages', headers: { 'x-akili-visitor': s.token }, payload: { text: 'Hello?' } });
    const offer = await desk.waitFor((f) => f.type === 'offer' && f.conversationId === s.conversationId);
    // The offer carries the conversation so far, including the message sent before anyone was offered it.
    expect(offer.conversation.messages.some((m: { text: string }) => m.text === 'Hello?')).toBe(true);
    // Later customer messages reach the offered agent live.
    await app.inject({ method: 'POST', url: '/v1/widget/messages', headers: { 'x-akili-visitor': s.token }, payload: { text: 'Anyone there?' } });
    await desk.waitFor((f) => f.type === 'message' && f.conversationId === s.conversationId && f.message.text === 'Anyone there?');

    expect((await app.inject({ method: 'POST', url: `/v1/work-items/${offer.workItemId}/accept`, headers: auth })).statusCode).toBe(200);
    await widget.waitFor((f) => f.type === 'message' && f.message.kind === 'transition');

    await app.inject({ method: 'POST', url: `/v1/conversations/${s.conversationId}/messages`, headers: auth, payload: { text: 'Hi Kofi' } });
    await app.inject({ method: 'POST', url: `/v1/conversations/${s.conversationId}/messages`, headers: auth, payload: { text: 'private note', internal: true } });
    const got = await widget.waitFor((f) => f.type === 'message' && f.message.text === 'Hi Kofi');
    expect(got.message.role).toBe('human_agent');
    await new Promise((r) => setTimeout(r, 300));
    expect(widget.frames.some((f) => f.message?.text === 'private note')).toBe(false);

    // Presence follows the work: on_interaction while holding it, available after close.
    expect((await app.inject({ method: 'GET', url: '/v1/me/state', headers: auth })).json().state).toBe('on_interaction');
    await app.inject({ method: 'POST', url: `/v1/conversations/${s.conversationId}/close`, headers: auth, payload: { dispositionCode: 'resolved' } });
    await widget.waitFor((f) => f.type === 'conversation.closed');
    const end = Date.now() + 5000;
    let state = '';
    while (Date.now() < end && state !== 'available') {
      state = (await app.inject({ method: 'GET', url: '/v1/me/state', headers: auth })).json().state;
      await new Promise((r) => setTimeout(r, 100));
    }
    expect(state).toBe('available');
    desk.ws.close();
    widget.ws.close();
  });

  it('refuses a staff socket without a session', async () => {
    const anon = socket(`ws://${base}/v1/stream`);
    const code = await new Promise<number>((r) => anon.ws.on('close', (c) => r(c)));
    expect(code).toBe(4401);
  });
  // Last: it ends the fixture session.
  it('closes a staff socket when its session signs out', async () => {
    const auth = { authorization: `Bearer ${org.token}` };
    const desk = socket(`ws://${base}/v1/stream`, auth);
    await desk.open;
    await desk.waitFor((f) => f.type === 'hello');
    const closed = new Promise<number>((r) => desk.ws.once('close', (code) => r(code)));
    await app.inject({ method: 'POST', url: '/v1/auth/logout', headers: auth });
    expect(await closed).toBe(4401);
  });
});
