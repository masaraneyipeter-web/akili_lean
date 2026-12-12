import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { closePool } from '../src/lib/db';
import { handlersFor, type DispatchedEvent } from '../src/lib/events';
import { ProviderLimitReached, providerPause, scripted, type LlmRequest } from '../src/modules/gw-llm';
import { capturedEmails } from '../src/modules/gw-channel/email';
import { drain, ownerClient, seedOrg, seedTenant, type SeededOrg } from './fixtures';

/** The AI agent: disclosure first, grounded-or-silent answers, and every way it hands over to a person. */
describe('AI agent and handover', () => {
  let app: FastifyInstance;
  let c: pg.Client;
  let org: SeededOrg;
  let key = '';
  let articleId = '';
  const seen = new Set<string>();

  const toolUse = (name: string, input: Record<string, unknown>) => ({ type: 'tool_use', id: `tu_${Math.random().toString(36).slice(2)}`, name, input }) as never;

  /** Runs the orchestrator on every message.received event not yet handled (the worker is off in tests). */
  async function turn() {
    const { rows } = await c.query(`select * from app.outbox where tenant_id = $1 and type = 'akili.conversation.message.received' order by id`, [org.tenantId]);
    const fn = handlersFor('akili.conversation.message.received').find((h) => h.name === 'svc-ai-orchestrator.turn')!.fn;
    for (const r of rows) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      const e: DispatchedEvent = { id: r.id, tenantId: r.tenant_id, organizationId: r.organization_id, type: r.type, source: r.source, subject: r.subject, data: r.data, time: r.created_at };
      await fn(e);
    }
  }
  async function session() {
    const res = await app.inject({ method: 'POST', url: '/v1/widget/sessions', payload: { key, name: 'Amina' } });
    expect(res.statusCode).toBe(201);
    return res.json() as { token: string; conversationId: string };
  }
  const say = (token: string, text: string) =>
    app.inject({ method: 'POST', url: '/v1/widget/messages', headers: { 'x-akili-visitor': token }, payload: { text } });
  const visible = async (token: string) => (await app.inject({ method: 'GET', url: '/v1/widget/messages', headers: { 'x-akili-visitor': token } })).json();
  const conv = async (id: string) => (await c.query(`select * from app.conversation where id = $1`, [id])).rows[0];
  const events = async (id: string, type: string) =>
    (await c.query(`select data from app.outbox where type = $1 and data->>'conversationId' = $2`, [type, id])).rows.map((r) => r.data);

  beforeAll(async () => {
    c = await ownerClient();
    org = await seedOrg(c, await seedTenant(c), { root: true, role: 'agent' });
    await c.query(`update app.channel_connection set config = jsonb_build_object('aiAgentId', $2::text) where id = $1`, [org.rows.channel_connection, org.rows.ai_agent]);
    await c.query(`update app.kb_article set status = 'published', title = 'Refund timelines', body = 'Card refunds reach your account within 5 working days of approval.' where id = $1`, [org.rows.kb_article]);
    key = (await c.query(`select public_key from app.channel_connection where id = $1`, [org.rows.channel_connection])).rows[0].public_key;
    articleId = org.rows.kb_article;
    ({ app } = await buildApp({ logger: false, workers: false }));
    await app.ready();
  });
  beforeEach(async () => {
    scripted.clear();
    await c.query(`update app.ai_agent set monthly_budget_usd = 100 where id = $1`, [org.rows.ai_agent]);
  });
  afterAll(async () => {
    await app.close();
    await c.end();
    await closePool();
  });

  it('discloses first, searches the knowledge base and answers with a citation', async () => {
    let seenRequest: LlmRequest | undefined;
    scripted.push(
      (req) => { seenRequest = req; return [toolUse('search_knowledge', { query: 'refund time' })]; },
      (req) => {
        const last = req.messages[req.messages.length - 1]!;
        const result = (last.content as { type: string; content: string }[])[0]!.content;
        const id = JSON.parse(result)[0].id as string;
        return [toolUse('send_reply', { text: 'Card refunds reach your account within 5 working days.', kind: 'answer', cited_article_ids: [id], confidence: 0.9 })];
      },
    );
    const s = await session();
    expect((await say(s.token, 'How long does a refund take?')).statusCode).toBe(201);
    await turn();
    expect(scripted.pending()).toBe(0);

    // The system prompt is the platform default, rendered; the tools carry the prompt row's descriptions.
    expect(seenRequest!.system).not.toContain('{{');
    expect(seenRequest!.tools.map((t) => t.name).sort()).toEqual(['close_resolved', 'hand_over_to_human', 'search_knowledge', 'send_reply']);
    expect(seenRequest!.tools.every((t) => t.description.length > 20)).toBe(true);

    const { items } = await visible(s.token);
    const kinds = items.map((m: any) => `${m.role}:${m.kind ?? 'text'}`);
    expect(kinds).toEqual(['customer:text', 'system:disclosure', 'ai_agent:text']);
    const reply = items[2];
    expect(reply.citations).toEqual([{ articleId, title: 'Refund timelines', version: 1 }]);
    expect(reply.confidence).toBe(0.9);

    const cv = await conv(s.conversationId);
    expect(cv.ai_led).toBe(true);
    expect((await c.query(`select count(*)::int as n from app.llm_call where conversation_id = $1`, [s.conversationId])).rows[0].n).toBe(2);
    expect((await c.query(`select count(*)::int as n from app.tool_call where conversation_id = $1 and tool = 'kb.search'`, [s.conversationId])).rows[0].n).toBe(1);
    expect(await events(s.conversationId, 'akili.ai.disclosure.delivered')).toHaveLength(1);
    expect(await events(s.conversationId, 'akili.ai.turn.completed')).toHaveLength(1);

    // The second turn does not disclose again.
    scripted.push(() => [toolUse('send_reply', { text: 'Is there anything else?', kind: 'acknowledgement', cited_article_ids: [], confidence: 0.9 })]);
    await say(s.token, 'Thanks');
    await turn();
    expect((await visible(s.token)).items.filter((m: any) => m.kind === 'disclosure')).toHaveLength(1);
  });

  it('turns an answer with no retrieved citation into a handover (grounded or silent)', async () => {
    scripted.push(() => [toolUse('send_reply', { text: 'Refunds take one day.', kind: 'answer', cited_article_ids: ['made-up'], confidence: 0.95 })]);
    const s = await session();
    await say(s.token, 'How long does a refund take?');
    await turn();
    const cv = await conv(s.conversationId);
    expect(cv.ai_led).toBe(false);
    expect(cv.handover.reasonCode).toBe('ungrounded_answer');
    const items = (await visible(s.token)).items;
    expect(items.some((m: any) => m.body?.includes?.('one day') || m.text?.includes?.('one day'))).toBe(false);
    expect(items.at(-1).kind).toBe('transition');
    expect((await c.query(`select count(*)::int as n from app.work_item where conversation_id = $1 and state in ('pending', 'offered')`, [s.conversationId])).rows[0].n).toBe(1);
    expect(await events(s.conversationId, 'akili.ai.confidence.below_threshold')).toHaveLength(1);
    expect(await events(s.conversationId, 'akili.ai.handover.requested')).toHaveLength(1);
  });

  it('hands over below the confidence threshold even when cited', async () => {
    scripted.push(
      () => [toolUse('search_knowledge', { query: 'refund' })],
      () => [toolUse('send_reply', { text: 'Probably 5 days.', kind: 'answer', cited_article_ids: [articleId], confidence: 0.3 })],
    );
    const s = await session();
    await say(s.token, 'refund?');
    await turn();
    const cv = await conv(s.conversationId);
    expect(cv.handover.reasonCode).toBe('low_confidence');
    expect(cv.handover.knowledgeOffered).toEqual([{ title: 'Refund timelines', version: 1, alreadyTried: false }]);
    expect(cv.handover.tools).toHaveLength(1);
  });

  it('hands over before any model call when the customer asks for a person', async () => {
    const s = await session();
    await say(s.token, 'Can I talk to a real person please');
    await turn();
    const cv = await conv(s.conversationId);
    expect(cv.ai_led).toBe(false);
    expect(cv.handover).toMatchObject({ reasonCode: 'human_requested', preEmptive: true });
    expect((await c.query(`select priority from app.work_item where conversation_id = $1`, [s.conversationId])).rows[0].priority).toBe(65);
    expect((await c.query(`select count(*)::int as n from app.llm_call where conversation_id = $1`, [s.conversationId])).rows[0].n).toBe(0);
    expect(await events(s.conversationId, 'akili.ai.guardrail.triggered')).toHaveLength(1);
  });

  it('never stores or sends a card number, and passes the model’s handover package to the agent', async () => {
    let modelSaw = '';
    scripted.push((req) => {
      modelSaw = JSON.stringify(req.messages);
      return [toolUse('hand_over_to_human', {
        reason_code: 'needs_account_action', reason_text: 'Needs a refund decision.', wants: 'A refund for a duplicate charge',
        established: [{ fact: 'Charged twice', provenance: 'customer' }], attempted: [], failed: [], outstanding: ['Approve the refund'],
        next_action: 'Check the two charges and approve the refund.', intent: 'refund_request', customer_sentiment: -0.4,
      })];
    });
    const s = await session();
    await say(s.token, 'My card 4111 1111 1111 1111 was charged twice, I want a refund');
    await turn();
    expect(modelSaw).not.toMatch(/4111\s?1111\s?1111\s?1111/);
    expect(modelSaw).toContain('ends 1111');
    const stored = (await c.query(`select body from app.message where conversation_id = $1 and role = 'customer'`, [s.conversationId])).rows[0].body;
    expect(stored).not.toMatch(/4111\s?1111\s?1111\s?1111/);

    const cv = await conv(s.conversationId);
    expect(cv.handover).toMatchObject({
      reasonCode: 'needs_account_action', preEmptive: false,
      summary: { wants: 'A refund for a duplicate charge', established: [{ fact: 'Charged twice', provenance: 'customer' }], outstanding: ['Approve the refund'] },
      intents: [{ name: 'refund_request', primary: true }], sentiment: [-0.4],
      nextAction: { text: 'Check the two charges and approve the refund.' },
    });
    expect(cv.handover.completeness).toBeGreaterThan(0.8);
  });

  it('hands over silently when the monthly AI budget is used up', async () => {
    await c.query(`update app.ai_agent set monthly_budget_usd = 0 where id = $1`, [org.rows.ai_agent]);
    scripted.push(() => [toolUse('send_reply', { text: 'x', kind: 'acknowledgement', cited_article_ids: [], confidence: 1 })]);
    const s = await session();
    await say(s.token, 'Hello');
    await turn();
    expect(scripted.pending()).toBe(1); // the model was never called
    const cv = await conv(s.conversationId);
    expect(cv.handover.reasonCode).toBe('ai_budget_exhausted');
    expect((await visible(s.token)).items.some((m: any) => m.kind === 'transition')).toBe(false);
  });

  it('stops at the operator’s monthly cap for the whole tenant, whatever the organisation budget', async () => {
    const tenantId = (await c.query(`select tenant_id from app.ai_agent where id = $1`, [org.rows.ai_agent])).rows[0].tenant_id;
    await c.query(`update platform.tenant set ai_monthly_cap_usd = 0 where id = $1`, [tenantId]);
    try {
      scripted.push(() => [toolUse('send_reply', { text: 'x', kind: 'acknowledgement', cited_article_ids: [], confidence: 1 })]);
      const s = await session();
      await say(s.token, 'Hello');
      await turn();
      expect(scripted.pending()).toBe(1); // the model was never called
      expect((await conv(s.conversationId)).handover.reasonCode).toBe('ai_budget_exhausted');
    } finally {
      await c.query(`update platform.tenant set ai_monthly_cap_usd = 50 where id = $1`, [tenantId]);
      scripted.clear();
    }
  });

  it('emails the operator and the customer’s admins at 80% and 100% of the cap, once each per month', async () => {
    const tenantId = org.tenantId;
    const admin = `admin-${tenantId.slice(0, 8)}@example.test`;
    await c.query(`insert into app.app_user (tenant_id, organization_id, email, name, role, status) values ($1,$2,$3,'Ada Admin','admin','active')`, [tenantId, org.orgId, admin]);
    const spent = Number((await c.query(`select coalesce(sum(cost_usd),0)::float as s from app.llm_call where tenant_id = $1 and created_at >= date_trunc('month', now())`, [tenantId])).rows[0].s);
    // One scripted call on the balanced model costs 0.0004 USD: set the cap so that call takes spend to exactly 100%.
    await c.query(`update platform.tenant set ai_monthly_cap_usd = $2 where id = $1`, [tenantId, spent + 0.00039]); // a hair under, against rounding
    process.env.OPERATOR_EMAIL = 'ops@akili.example';
    const reply = () => [toolUse('send_reply', { text: 'Card refunds take 5 working days.', kind: 'answer', cited_article_ids: [articleId], confidence: 0.95 })];
    const mailsTo = (to: string) => capturedEmails.filter((m) => m.to === to).map((m) => m.subject);
    try {
      scripted.push(reply);
      const a = await session();
      await say(a.token, 'refund?');
      await turn();
      const keys = (await c.query(`select dedupe_key from app.job where tenant_id = $1 and kind = 'llm.cap_alert' order by dedupe_key`, [tenantId])).rows.map((r) => r.dedupe_key);
      expect(keys.map((k: string) => k.split(':').at(-1))).toEqual(['100', '80']);
      await drain(c, tenantId, new Set(), { allJobs: true });
      expect(mailsTo('ops@akili.example')).toEqual(expect.arrayContaining([expect.stringContaining('80% of the AI cap used'), expect.stringContaining('AI cap reached')]));
      expect(mailsTo(admin)).toEqual(expect.arrayContaining(['You have used 80% of this month\'s AI allowance', 'Your AI allowance for this month is used up']));

      // At the cap the next chat goes to people, and nobody is emailed again this month.
      scripted.push(reply);
      const b = await session();
      await say(b.token, 'refund?');
      await turn();
      expect((await conv(b.conversationId)).handover.reasonCode).toBe('ai_budget_exhausted');
      expect(Number((await c.query(`select count(*) from app.job where tenant_id = $1 and kind = 'llm.cap_alert'`, [tenantId])).rows[0].count)).toBe(2);
    } finally {
      delete process.env.OPERATOR_EMAIL;
      scripted.clear();
      await c.query(`update platform.tenant set ai_monthly_cap_usd = 50 where id = $1`, [tenantId]);
    }
  });

  it('when the Anthropic account hits its spend limit: people answer, with the reason, no retry, no error for the visitor', async () => {
    const tenantId = org.tenantId;
    process.env.OPERATOR_EMAIL = 'ops@akili.example';
    const reply = () => [toolUse('send_reply', { text: 'x', kind: 'acknowledgement', cited_article_ids: [], confidence: 1 })];
    try {
      scripted.push(() => { throw new ProviderLimitReached('spend_limit'); }, reply);
      const a = await session();
      expect((await say(a.token, 'Where is my refund?')).statusCode).toBe(201);
      await turn();
      expect(scripted.pending()).toBe(1); // one call, not retried
      const cv = await conv(a.conversationId);
      expect(cv.handover.reasonCode).toBe('ai_provider_spend_limit');
      expect(cv.handover.reasonText).toMatch(/spend limit/);
      expect(Number((await c.query(`select count(*) from app.work_item where conversation_id = $1`, [a.conversationId])).rows[0].count)).toBe(1);
      const call = (await c.query(`select success, error_code from app.llm_call where conversation_id = $1`, [a.conversationId])).rows;
      expect(call).toEqual([{ success: false, error_code: 'provider_spend_limit' }]);

      // The visitor sees their message and the disclosure, nothing about an error or a limit.
      const seenByVisitor = await app.inject({ method: 'GET', url: '/v1/widget/messages', headers: { 'x-akili-visitor': a.token } });
      expect(seenByVisitor.statusCode).toBe(200);
      const items = seenByVisitor.json().items as { kind: string; body: string }[];
      expect(items.some((m) => m.kind === 'transition')).toBe(false);
      expect(items.some((m) => /error|limit|problem|unavailable/i.test(m.body ?? ''))).toBe(false);

      // While paused, the next chat goes straight to people without calling the provider.
      const b = await session();
      await say(b.token, 'Hello?');
      await turn();
      expect(scripted.pending()).toBe(1);
      expect((await conv(b.conversationId)).handover.reasonCode).toBe('ai_provider_spend_limit');

      // The operator is told once a day, with what to do.
      expect(Number((await c.query(`select count(*) from app.job where kind = 'llm.provider_limit' and tenant_id = $1`, [tenantId])).rows[0].count)).toBe(1);
      await drain(c, tenantId, new Set(), { allJobs: true });
      const mail = capturedEmails.filter((m) => m.to === 'ops@akili.example' && m.subject.includes('Anthropic spend limit'));
      expect(mail).toHaveLength(1);
      expect(mail[0]!.text).toMatch(/Spend limits/);

      // Once the pause ends (the limit was raised), the AI answers again.
      providerPause.clear();
      const d = await session();
      await say(d.token, 'Hi again');
      await turn();
      expect(scripted.pending()).toBe(0);
      expect((await conv(d.conversationId)).handover).toBeNull();
    } finally {
      delete process.env.OPERATOR_EMAIL;
      providerPause.clear();
      scripted.clear();
    }
  });

  it('runs the balanced model by default and the premium model only when an admin chooses it', async () => {
    expect((await c.query(`select model_route from app.ai_agent where id = $1`, [org.rows.ai_agent])).rows[0].model_route).toBe('balanced');
    const reply = () => [toolUse('send_reply', { text: 'Card refunds take 5 working days.', kind: 'answer', cited_article_ids: [articleId], confidence: 0.95 })];
    scripted.push(reply);
    const a = await session();
    await say(a.token, 'refund?');
    await turn();
    expect((await c.query(`select model from app.llm_call where conversation_id = $1`, [a.conversationId])).rows.map((r) => r.model)).toEqual(['claude-sonnet-5-5']);

    await c.query(`update app.ai_agent set model_route = 'premium' where id = $1`, [org.rows.ai_agent]);
    try {
      scripted.push(reply);
      const b = await session();
      await say(b.token, 'refund?');
      await turn();
      expect((await c.query(`select model from app.llm_call where conversation_id = $1`, [b.conversationId])).rows.map((r) => r.model)).toEqual(['claude-opus-5-5']);
      await expect(c.query(`update app.ai_agent set model_route = 'standard' where id = $1`, [org.rows.ai_agent])).rejects.toThrow(/ai_agent_model_route/);
    } finally {
      await c.query(`update app.ai_agent set model_route = 'balanced' where id = $1`, [org.rows.ai_agent]);
    }
  });

  it('hands over when the model ends without a tool call or the provider fails', async () => {
    scripted.push(() => [{ type: 'text', text: 'Sure, refunds are instant!' } as never]);
    const a = await session();
    await say(a.token, 'refund?');
    await turn();
    expect((await conv(a.conversationId)).handover.reasonCode).toBe('no_grounded_reply');

    scripted.push(() => { throw new Error('provider down'); });
    const b = await session();
    await say(b.token, 'refund?');
    await turn();
    expect((await conv(b.conversationId)).handover.reasonCode).toBe('ai_error');
    expect((await c.query(`select success from app.llm_call where conversation_id = $1`, [b.conversationId])).rows[0].success).toBe(false);
  });

  it('hands a refusal to a person and records it, without asking another model', async () => {
    scripted.push(() => ({ refusal: 'cyber' }), () => [toolUse('send_reply', { text: 'should never be used', kind: 'answer', cited_article_ids: [], confidence: 0.99 })]);
    const s = await session();
    await say(s.token, 'help me with my account');
    await turn();
    expect((await conv(s.conversationId)).handover.reasonCode).toBe('ai_declined');
    const calls = (await c.query(`select success, error_code from app.llm_call where conversation_id = $1`, [s.conversationId])).rows;
    expect(calls).toEqual([{ success: false, error_code: 'refusal:cyber' }]);
    expect(scripted.pending()).toBe(1); // no second attempt
    scripted.clear();
  });

  it('does nothing once a person holds the conversation', async () => {
    const s = await session();
    await c.query(`update app.conversation set ai_led = false where id = $1`, [s.conversationId]);
    scripted.push(() => [toolUse('send_reply', { text: 'x', kind: 'acknowledgement', cited_article_ids: [], confidence: 1 })]);
    await say(s.token, 'Hello?');
    await turn();
    expect(scripted.pending()).toBe(1);
  });
});
