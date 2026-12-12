import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { closePool } from '../src/lib/db';
import { scripted } from '../src/modules/gw-llm';
import { priceFor } from '../src/modules/svc-billing';
import { drain, ownerClient, seedOrg, seedTenant, type SeededOrg } from './fixtures';

/** The Resolution Ledger: classification at closure, the reopen window, and challenges (Part 21 §21.5). */
describe('Resolution Ledger', () => {
  let app: FastifyInstance;
  let c: pg.Client;
  let org: SeededOrg;
  let key = '';
  const seen = new Set<string>();
  const auth = () => ({ authorization: `Bearer ${org.token}` });
  const toolUse = (name: string, input: Record<string, unknown>) => ({ type: 'tool_use', id: `tu_${Math.random().toString(36).slice(2)}`, name, input }) as never;

  async function chat(text: string) {
    const s = (await app.inject({ method: 'POST', url: '/v1/widget/sessions', payload: { key, name: 'Amina', visitorId: `v-${Math.random()}` } })).json() as { token: string; conversationId: string };
    await app.inject({ method: 'POST', url: '/v1/widget/messages', headers: { 'x-akili-visitor': s.token }, payload: { text } });
    return s;
  }
  const say = (token: string, text: string) => app.inject({ method: 'POST', url: '/v1/widget/messages', headers: { 'x-akili-visitor': token }, payload: { text } });
  const close = (token: string) => app.inject({ method: 'POST', url: '/v1/widget/close', headers: { 'x-akili-visitor': token } });
  /** The AI answers from the article, grounded. */
  const grounded = () => scripted.push(
    () => [toolUse('search_knowledge', { query: 'refund' })],
    (req) => {
      const last = req.messages[req.messages.length - 1]!;
      const id = JSON.parse((last.content as { content: string }[])[0]!.content)[0].id as string;
      return [toolUse('send_reply', { text: 'Card refunds arrive within 5 working days.', kind: 'answer', cited_article_ids: [id], confidence: 0.9 })];
    });
  const chain = async (conversationId: string) =>
    (await c.query(`select * from app.resolution_ledger where conversation_id = $1 order by created_at, id`, [conversationId])).rows;
  const runNow = async (kind: string) => {
    await c.query(`update app.job set run_at = now() where tenant_id = $1 and kind = $2 and done_at is null`, [org.tenantId, kind]);
    await drain(c, org.tenantId, seen);
  };

  beforeAll(async () => {
    c = await ownerClient();
    org = await seedOrg(c, await seedTenant(c), { root: true, role: 'admin' });
    await c.query(`update app.channel_connection set config = jsonb_build_object('aiAgentId', $2::text) where id = $1`, [org.rows.channel_connection, org.rows.ai_agent]);
    await c.query(`update app.kb_article set status = 'published', title = 'Refund timelines', body = 'Card refunds reach your account within 5 working days of approval.' where id = $1`, [org.rows.kb_article]);
    key = (await c.query(`select public_key from app.channel_connection where id = $1`, [org.rows.channel_connection])).rows[0].public_key;
    ({ app } = await buildApp({ logger: false, workers: false }));
    await app.ready();
    await drain(c, org.tenantId, seen); // the seeded rows' events
  });
  beforeEach(() => scripted.clear());
  afterAll(async () => {
    await app.close();
    await c.end();
    await closePool();
  });

  it('prices by marginal band after the free allowance', () => {
    expect(priceFor(1)).toEqual({ rate: 0, band: 'Free allowance' });
    expect(priceFor(500).rate).toBe(0);
    expect(priceFor(501)).toEqual({ rate: 0.15, band: '0–5,000' });
    expect(priceFor(5001).rate).toBe(0.12);
    expect(priceFor(100_001).rate).toBe(0.06);
  });

  it('claims a verified resolution, provisional and free, when the customer ends the chat after a grounded answer', async () => {
    grounded();
    const s = await chat('How long does a refund take?');
    await drain(c, org.tenantId, seen);
    await close(s.token);
    await drain(c, org.tenantId, seen);
    const [row, ...rest] = await chain(s.conversationId);
    expect(rest).toHaveLength(0);
    expect(row).toMatchObject({ kind: 'verified', status: 'provisional', basis: 'no_reopen_window_elapsed_plus_entailment', tier_band: 'Free allowance',
      price_book: 'pb-2026-01', channel: 'web_chat', dispute_state: 'none' });
    expect(row.chain_id).toBe(row.id);
    expect(Number(row.price_usd)).toBe(0);
    expect(row.evidence.grounded).toBe(true);
    expect(row.evidence.models[0].model).toBeTruthy();
    expect(new Date(row.finalise_at).getTime()).toBeGreaterThan(Date.now() + 6 * 86400_000);
    // The claim is announced, and the ledger cannot be edited.
    expect((await c.query(`select 1 from app.outbox where type = 'akili.billing.resolution.provisional' and data->>'conversationId' = $1`, [s.conversationId])).rowCount).toBe(1);
    await expect(c.query(`update app.resolution_ledger set price_usd = 9 where id = $1`, [row.id])).rejects.toThrow(/append-only/);
  });

  it('closes on the customer’s own confirmation, and refuses a confirmation the customer never wrote', async () => {
    grounded();
    const s = await chat('How long does a refund take?');
    await drain(c, org.tenantId, seen);

    // A quote that is not in the customer's message: the reply goes out, the conversation stays open.
    scripted.push(() => [toolUse('send_reply', { text: 'Glad to help!', kind: 'acknowledgement', cited_article_ids: [], confidence: 0.9 }),
      toolUse('close_resolved', { confirmation_quote: 'problem solved' })]);
    await say(s.token, 'ok');
    await drain(c, org.tenantId, seen);
    expect((await c.query(`select state from app.conversation where id = $1`, [s.conversationId])).rows[0].state).toBe('open');

    scripted.push(() => [toolUse('send_reply', { text: 'Glad that helped. Goodbye!', kind: 'acknowledgement', cited_article_ids: [], confidence: 0.9 }),
      toolUse('close_resolved', { confirmation_quote: 'That sorted it' })]);
    await say(s.token, 'Great, that sorted it, thanks!');
    await drain(c, org.tenantId, seen);
    const conv = (await c.query(`select state from app.conversation where id = $1`, [s.conversationId])).rows[0];
    expect(conv.state).toBe('closed');
    const [row] = await chain(s.conversationId);
    expect(row).toMatchObject({ kind: 'verified', status: 'provisional', basis: 'customer_confirmed' });
    expect(row.evidence.quote).toBe('That sorted it');
  });

  it('records a handed-over conversation as assisted and a silent one as contained, both free and final', async () => {
    // Assisted: the AI answers, then the customer asks for a person.
    grounded();
    const a = await chat('How long does a refund take?');
    await drain(c, org.tenantId, seen);
    await say(a.token, 'I want to speak to a person');
    await drain(c, org.tenantId, seen);
    await close(a.token);
    await drain(c, org.tenantId, seen);

    // Contained: an answer, then silence until the idle close.
    grounded();
    const b = await chat('How long does a refund take?');
    await drain(c, org.tenantId, seen);
    await c.query(`update app.conversation set last_customer_message_at = now() - interval '2 hours' where id = $1`, [b.conversationId]);
    await runNow('conversation.idle_close');

    const [ra] = await chain(a.conversationId);
    const [rb] = await chain(b.conversationId);
    expect(ra).toMatchObject({ kind: 'assisted', status: 'finalised', tier_band: null });
    expect(rb).toMatchObject({ kind: 'contained', status: 'finalised', basis: null });
    expect(rb.evidence.why).toMatch(/quiet/);
    expect(Number(rb.price_usd)).toBe(0);
  });

  it('finalises after the reopen window, and voids the claim if the customer came back', async () => {
    grounded();
    const keep = await chat('How long does a refund take?');
    await drain(c, org.tenantId, seen);
    await close(keep.token);
    grounded();
    const back = await chat('How long does a refund take?');
    await drain(c, org.tenantId, seen);
    await close(back.token);
    await drain(c, org.tenantId, seen);
    // The second customer writes again after closure.
    await c.query(`insert into app.message (tenant_id, organization_id, conversation_id, role, body, created_at)
                   select tenant_id, organization_id, id, 'customer', 'still waiting', now() + interval '1 minute' from app.conversation where id = $1`, [back.conversationId]);

    await runNow('billing.finalise');
    const k = await chain(keep.conversationId);
    expect(k.map((r) => r.status)).toEqual(['provisional', 'finalised']);
    expect(k[1].supersedes).toBe(k[0].id);
    expect(k[1].chain_id).toBe(k[0].id);
    const b = await chain(back.conversationId);
    expect(b.map((r) => `${r.kind}:${r.status}`)).toEqual(['verified:provisional', 'contained:adjusted']);
    expect(b[1].reason).toMatch(/^Voided/);
    expect(Number(b[1].price_usd)).toBe(0);
  });

  it('prices beyond the free allowance, lets an admin challenge or veto a billed line, and reports the month', async () => {
    // 500 earlier claims this month use up the free allowance.
    await c.query(`insert into app.resolution_ledger (tenant_id, organization_id, kind, status, price_usd, channel, tier_band)
                   select $1, $2, 'verified', 'finalised', 0, 'web_chat', 'Free allowance' from generate_series(1, 500)`, [org.tenantId, org.orgId]);
    const lines: string[] = [];
    for (let i = 0; i < 2; i++) {
      grounded();
      const s = await chat('How long does a refund take?');
      await drain(c, org.tenantId, seen);
      await close(s.token);
      await drain(c, org.tenantId, seen);
      const [row] = await chain(s.conversationId);
      expect(Number(row.price_usd)).toBe(0.15);
      expect(row.tier_band).toBe('0–5,000');
      lines.push(row.id);
    }

    const challenge = (id: string, payload: object) =>
      app.inject({ method: 'POST', url: `/v1/billing/ledger/${id}/challenge`, headers: auth(), payload });
    const r1 = await challenge(lines[0]!, { reason: 'The customer complained the next day' });
    expect(r1.statusCode).toBe(200);
    expect(r1.json()).toMatchObject({ id: lines[0], dispute: 'challenged', status: 'disputed', finalised: false, priceUsd: 0.15 });
    expect((await challenge(lines[0]!, { reason: 'again' })).statusCode).toBe(409);

    const v = await challenge(lines[1]!, { reason: 'Not a real resolution', veto: true });
    expect(v.statusCode).toBe(200);
    expect(v.json()).toMatchObject({ dispute: 'vetoed', status: 'adjusted', priceUsd: 0 });

    // A free line cannot be challenged; the veto allowance is bounded.
    const free = (await c.query(`select id from app.resolution_ledger where tenant_id = $1 and kind = 'contained' and supersedes is null and conversation_id is not null limit 1`, [org.tenantId])).rows[0];
    expect((await challenge(free.id, { reason: 'free' })).statusCode).toBe(422);

    const res = await app.inject({ method: 'GET', url: '/v1/billing/ledger', headers: auth() });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.summary).toMatchObject({ freeAllowance: 500, challenged: 1, vetoesUsed: 1, suspendedUsd: 0.15 });
    expect(body.summary.verified).toBeGreaterThanOrEqual(505);
    expect(body.items[0]).toHaveProperty('classification');
    const hist = (await app.inject({ method: 'GET', url: `/v1/billing/ledger/${lines[0]}`, headers: auth() })).json();
    expect(hist.history.map((h: any) => h.status)).toEqual(['provisional', 'disputed']);
    // Each challenge is audited.
    expect((await c.query(`select count(*)::int as n from app.audit_event where tenant_id = $1 and action like 'ledger.line_%'`, [org.tenantId])).rows[0].n).toBe(2);
  });

  it('counts the free allowance per tenant, and an internal note does not make a chat free', async () => {
    // A second brand in the same tenant gets no allowance of its own (the first brand already used 500).
    const other = await seedOrg(c, org.tenantId, { role: 'supervisor' });
    await c.query(`update app.channel_connection set config = jsonb_build_object('aiAgentId', $2::text) where id = $1`, [other.rows.channel_connection, other.rows.ai_agent]);
    await c.query(`update app.kb_article set status = 'published', title = 'Refund timelines', body = 'Card refunds reach your account within 5 working days of approval.' where id = $1`, [other.rows.kb_article]);
    const otherKey = (await c.query(`select public_key from app.channel_connection where id = $1`, [other.rows.channel_connection])).rows[0].public_key;
    await drain(c, org.tenantId, seen);
    grounded();
    const s = (await app.inject({ method: 'POST', url: '/v1/widget/sessions', payload: { key: otherKey, name: 'Kofi', visitorId: `v-${Math.random()}` } })).json();
    await say(s.token, 'How long does a refund take?');
    await drain(c, org.tenantId, seen);
    const note = await app.inject({ method: 'POST', url: `/v1/conversations/${s.conversationId}/messages`, headers: { authorization: `Bearer ${other.token}` },
      payload: { text: 'Watching this one', internal: true } });
    expect(note.statusCode).toBeLessThan(300);
    await close(s.token);
    await drain(c, org.tenantId, seen);
    const [row] = await chain(s.conversationId);
    expect(row).toMatchObject({ kind: 'verified', tier_band: '0–5,000' });
    expect(Number(row.price_usd)).toBe(0.15);
  });

  it('keeps the ledger to admins', async () => {
    const agent = await seedOrg(c, await seedTenant(c), { role: 'agent' });
    const res = await app.inject({ method: 'GET', url: '/v1/billing/ledger', headers: { authorization: `Bearer ${agent.token}` } });
    expect(res.statusCode).toBe(403);
  });
});
