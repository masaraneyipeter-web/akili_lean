import type { FastifyBaseLogger } from 'fastify';
import { withTenant, type TenantContext, type Tx } from '../../lib/db';
import { emit, on, type DispatchedEvent } from '../../lib/events';
import { BudgetExhausted, ProviderLimitReached, complete, llmAvailable, type Block, type MessageParam, type ToolSpec } from '../gw-llm';
import { livePrompt, render, type Prompt } from '../svc-aiops';
import { ensureDisclosure } from '../svc-compliance';
import { addMessage, closeConversation } from '../svc-conversation';
import { checkInbound, checkOutbound, PRE_EMPTIVE, type Signal } from '../svc-guardrail';
import { searchKnowledge, type Hit } from '../svc-knowledge';
import { enqueueWork } from '../svc-routing';

/**
 * svc-ai-orchestrator: one AI turn per customer message on an AI-led conversation (Part 0 §0.10).
 *   1. Guardrails first: redaction, and signals that must reach a person hand over before any model call.
 *   2. Disclosure before the AI's first word.
 *   3. A bounded tool loop: search_knowledge (tier 0, read-only), send_reply, hand_over_to_human, and
 *      close_resolved, which closes only on the customer's own confirming words (checked, not trusted).
 *   4. Grounded or silent: an answer must cite articles retrieved in this turn, and clear the agent's
 *      confidence threshold, or it becomes a handover. Escalation always wins.
 * No database transaction is held open across a model call.
 */

const MAX_STEPS = 5;

/** Tool input schemas (structure only; descriptions are prompt text and come from the prompt row). */
const SCHEMAS: Record<string, Record<string, unknown>> = {
  search_knowledge: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'], additionalProperties: false },
  send_reply: {
    type: 'object', additionalProperties: false, required: ['text', 'kind', 'cited_article_ids', 'confidence'],
    properties: {
      text: { type: 'string' },
      kind: { type: 'string', enum: ['answer', 'clarifying_question', 'acknowledgement'] },
      cited_article_ids: { type: 'array', items: { type: 'string' } },
      confidence: { type: 'number' },
    },
  },
  close_resolved: { type: 'object', properties: { confirmation_quote: { type: 'string' } }, required: ['confirmation_quote'], additionalProperties: false },
  hand_over_to_human: {
    type: 'object', additionalProperties: false,
    required: ['reason_code', 'reason_text', 'wants', 'established', 'attempted', 'failed', 'outstanding', 'next_action', 'intent', 'customer_sentiment'],
    properties: {
      reason_code: { type: 'string', enum: ['customer_requested', 'needs_account_action', 'needs_decision_or_exception', 'no_answer_in_knowledge', 'customer_distressed', 'complaint', 'fraud_or_safety', 'repeated_failure', 'other'] },
      reason_text: { type: 'string' },
      wants: { type: 'string' },
      established: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['fact', 'provenance'], properties: { fact: { type: 'string' }, provenance: { type: 'string' } } } },
      attempted: { type: 'array', items: { type: 'string' } },
      failed: { type: 'array', items: { type: 'string' } },
      outstanding: { type: 'array', items: { type: 'string' } },
      next_action: { type: 'string' },
      intent: { type: 'string' },
      customer_sentiment: { type: 'number' },
    },
  },
};

const toolsFor = (prompt: Prompt): ToolSpec[] =>
  Object.keys(SCHEMAS).map((name) => ({ name, description: prompt.tools[name] ?? name, input_schema: SCHEMAS[name]!, strict: true }));

interface HandoverInput {
  reason_code: string; reason_text: string; wants: string; established: { fact: string; provenance: string }[];
  attempted: string[]; failed: string[]; outstanding: string[]; next_action: string; intent: string; customer_sentiment: number;
}
interface ToolTrace { id: string; tool: string; tier: 0; params: Record<string, string>; result: string; latencyMs: number; success: boolean; sideEffect: false; at: number }

// One turn per conversation at a time (single process, ADR-017); a newer message waits and then runs.
const running = new Map<string, Promise<void>>();

export function registerAiOrchestrator(log: FastifyBaseLogger) {
  on('akili.conversation.message.received', 'svc-ai-orchestrator.turn', (e: DispatchedEvent) => {
    const id = e.data.conversationId as string;
    const prev = running.get(id) ?? Promise.resolve();
    const next = prev.catch(() => {}).then(() => runTurn(e, log));
    running.set(id, next);
    void next.finally(() => { if (running.get(id) === next) running.delete(id); });
    return next;
  });
}

async function runTurn(e: DispatchedEvent, log: FastifyBaseLogger) {
  const ctx: TenantContext = { tenantId: e.tenantId, orgIds: [e.organizationId] };
  const conversationId = e.data.conversationId as string;

  // ── 1. Load, check it is still ours to answer, guardrails ────────────────────────────────────────
  const pre = await withTenant(ctx, async (tx) => {
    const conv = (await tx.query(`select * from app.conversation where id = $1`, [conversationId])).rows[0];
    if (!conv || conv.state !== 'open' || !conv.ai_led || conv.assigned_user_id) return null;
    const latest = (await tx.query(`select id, body from app.message where conversation_id = $1 and role = 'customer' order by created_at desc, id desc limit 1`, [conversationId])).rows[0];
    if (latest?.id !== e.data.messageId) return null; // a newer message has its own turn
    const agent = (await tx.query(`select * from app.ai_agent where organization_id = $1 and status = 'live' and $2 = any(channels) order by version desc limit 1`,
      [conv.organization_id, conv.channel])).rows[0];
    const org = (await tx.query(`select name from app.organization where id = $1`, [conv.organization_id])).rows[0];
    return { conv, agent, orgName: org?.name ?? '', check: checkInbound(latest.body) };
  });
  if (!pre) return;
  const { conv, agent, orgName, check } = pre;

  const preempt = check.signals.find((s) => PRE_EMPTIVE.includes(s));
  if (preempt) {
    await withTenant(ctx, async (tx) => {
      await emit(tx, ctx, { type: 'akili.ai.guardrail.triggered', source: 'svc-guardrail', subject: conversationId, organizationId: conv.organization_id,
        data: { conversationId, signal: preempt, preEmptive: true } });
      await handOver(tx, ctx, conv, simplePackage(preempt, reasonText(preempt), conv), agent ? 'transition' : 'silent');
    });
    return;
  }
  if (!agent || !llmAvailable()) {
    await withTenant(ctx, (tx) => handOver(tx, ctx, conv, simplePackage('ai_unavailable', 'The AI assistant is not available for this conversation.', conv), 'silent'));
    return;
  }

  // ── 2. Disclosure, prompt and history ───────────────────────────────────────────────────────────
  const setup = await withTenant(ctx, async (tx) => {
    await ensureDisclosure(tx, ctx, conv, agent.disclosure_text);
    const prompt = await livePrompt(tx, ctx, conv.organization_id, agent.prompt_name);
    const rows = (await tx.query(`select role, kind, body from app.message where conversation_id = $1 order by created_at, id`, [conversationId])).rows;
    return { prompt, history: toMessages(rows) };
  });
  const system = render(setup.prompt.template, { persona_name: agent.persona_name, organization_name: orgName, channel: conv.channel.replace('_', ' '), language: conv.language ?? 'English' });
  const tools = toolsFor(setup.prompt);
  const messages: MessageParam[] = setup.history;
  if (!messages.length) return;

  // ── 3. Tool loop ────────────────────────────────────────────────────────────────────────────────
  const retrieved = new Map<string, Hit>();
  const trace: ToolTrace[] = [];
  let closeQuote: string | null = null;
  let outcome: { kind: 'reply'; text: string; replyKind: string; cited: string[]; confidence: number; model: string } | { kind: 'handover'; input: HandoverInput } | { kind: 'fail'; reason: string } = { kind: 'fail', reason: 'no_reply' };

  try {
    for (let step = 0; step < MAX_STEPS; step++) {
      const res = await complete({ ctx, organizationId: conv.organization_id, conversationId, purpose: 'turn', route: agent.model_route, system, tools, messages,
        promptName: setup.prompt.name, promptVersion: setup.prompt.version }, Number(agent.monthly_budget_usd), log);
      if (res.stopReason === 'refusal') { outcome = { kind: 'fail', reason: 'ai_declined' }; break; }
      // Cut off at the token limit: a tool call in it may be incomplete, so nothing from it is used.
      if (res.stopReason === 'max_tokens') { outcome = { kind: 'fail', reason: 'no_grounded_reply' }; break; }
      const uses = res.content.filter((b): b is Extract<Block, { type: 'tool_use' }> => b.type === 'tool_use');
      if (!uses.length) { outcome = { kind: 'fail', reason: 'no_grounded_reply' }; break; }
      messages.push({ role: 'assistant', content: res.content as never });
      const results: { type: 'tool_result'; tool_use_id: string; content: string; is_error?: boolean }[] = [];
      let done = false;
      for (const u of uses) {
        const input = u.input as Record<string, any>;
        if (u.name === 'search_knowledge') {
          const t0 = Date.now();
          const hits = await withTenant(ctx, (tx) => searchKnowledge(tx, conv.organization_id, String(input.query ?? '')));
          hits.forEach((h) => retrieved.set(h.id, h));
          const result = hits.length ? JSON.stringify(hits.map((h) => ({ id: h.id, title: h.title, version: h.version, text: h.body.slice(0, 3000) }))) : 'No articles matched. Try other words, or hand over if the answer is not in the knowledge base.';
          trace.push({ id: u.id, tool: 'search_knowledge', tier: 0, params: { query: String(input.query ?? '') }, result: `${hits.length} article(s): ${hits.map((h) => h.title).join('; ')}`, latencyMs: Date.now() - t0, success: true, sideEffect: false, at: Date.now() });
          await withTenant(ctx, (tx) => tx.query(`insert into app.tool_call (tenant_id, organization_id, conversation_id, tool, tier, params, result, success, latency_ms)
                                                  values ($1,$2,$3,'kb.search',0,$4,$5,true,$6)`, [ctx.tenantId, conv.organization_id, conversationId, { query: input.query }, { ids: hits.map((h) => h.id) }, Date.now() - t0]));
          results.push({ type: 'tool_result', tool_use_id: u.id, content: result });
        } else if (u.name === 'send_reply') {
          outcome = { kind: 'reply', text: String(input.text ?? '').trim(), replyKind: String(input.kind), cited: (input.cited_article_ids ?? []).map(String), confidence: Number(input.confidence ?? 0), model: res.model };
          results.push({ type: 'tool_result', tool_use_id: u.id, content: 'Delivered.' });
          done = true;
        } else if (u.name === 'close_resolved') {
          closeQuote = String(input.confirmation_quote ?? '');
          results.push({ type: 'tool_result', tool_use_id: u.id, content: 'Closed.' });
          done = true;
        } else if (u.name === 'hand_over_to_human') {
          outcome = { kind: 'handover', input: input as HandoverInput };
          results.push({ type: 'tool_result', tool_use_id: u.id, content: 'Handed over.' });
          done = true;
        } else {
          results.push({ type: 'tool_result', tool_use_id: u.id, content: `Unknown tool ${u.name}`, is_error: true });
        }
      }
      if (done) break;
      messages.push({ role: 'user', content: results });
      if (step === MAX_STEPS - 1) outcome = { kind: 'fail', reason: 'too_many_steps' };
    }
  } catch (err) {
    outcome = { kind: 'fail', reason: err instanceof BudgetExhausted ? 'ai_budget_exhausted'
      : err instanceof ProviderLimitReached ? (err.kind === 'spend_limit' ? 'ai_provider_spend_limit' : 'ai_provider_billing') : 'ai_error' };
    // Budget and provider limits are expected states, logged where they are detected (gw-llm), not failures.
    if (!(err instanceof BudgetExhausted) && !(err instanceof ProviderLimitReached)) log.error({ err, tenant_id: ctx.tenantId, organization_id: conv.organization_id }, 'ai turn failed');
  }

  // ── 4. Apply, re-checking the conversation has not moved on meanwhile ────────────────────────────
  await withTenant(ctx, async (tx) => {
    const now = (await tx.query(`select * from app.conversation where id = $1 for update`, [conversationId])).rows[0];
    if (!now || now.state !== 'open' || !now.ai_led || now.assigned_user_id) return;
    const newer = (await tx.query(`select 1 from app.message where conversation_id = $1 and role = 'customer' and id <> $2 and created_at > (select created_at from app.message where id = $2)`,
      [conversationId, e.data.messageId])).rows[0];
    if (newer && outcome.kind === 'reply') return; // the customer has moved on; the newer turn answers

    if (outcome.kind === 'reply') {
      const o = outcome;
      const cited = o.cited.filter((id) => retrieved.has(id));
      const out = checkOutbound(o.text);
      const ungrounded = o.replyKind === 'answer' && cited.length === 0;
      if (!o.text || !out.ok || ungrounded || o.confidence < Number(agent.handover_threshold)) {
        const reason = !out.ok ? out.reason : ungrounded ? 'ungrounded_answer' : !o.text ? 'empty_reply' : 'low_confidence';
        if (reason === 'low_confidence' || reason === 'ungrounded_answer')
          await emit(tx, ctx, { type: 'akili.ai.confidence.below_threshold', source: 'svc-ai-orchestrator', subject: conversationId, organizationId: conv.organization_id,
            data: { conversationId, confidence: o.confidence, threshold: Number(agent.handover_threshold), reason } });
        if (!out.ok) await emit(tx, ctx, { type: 'akili.ai.guardrail.triggered', source: 'svc-guardrail', subject: conversationId, organizationId: conv.organization_id,
          data: { conversationId, signal: out.reason, preEmptive: false } });
        await handOver(tx, ctx, now, { ...simplePackage(reason, reasonText(reason), now), tools: trace, knowledgeOffered: [...retrieved.values()].map((h) => ({ title: h.title, version: h.version, alreadyTried: false })) }, 'transition');
        return;
      }
      await addMessage(tx, ctx, {
        conversationId, role: 'ai_agent', kind: 'text', body: o.text, authorName: agent.persona_name, confidence: o.confidence,
        citations: cited.map((id) => ({ articleId: id, title: retrieved.get(id)!.title, version: retrieved.get(id)!.version })),
        model: o.model, promptVersion: `${setup.prompt.name}@${setup.prompt.version}`,
      });
      await emit(tx, ctx, { type: 'akili.ai.turn.completed', source: 'svc-ai-orchestrator', subject: conversationId, organizationId: conv.organization_id,
        data: { conversationId, kind: o.replyKind, confidence: o.confidence, citations: cited.length, tools: trace.length } });
      if (closeQuote !== null) await closeIfConfirmed(tx, ctx, now, closeQuote, check.redacted);
      return;
    }
    if (outcome.kind === 'fail' && outcome.reason === 'no_reply' && closeQuote !== null) {
      // A close with no closing words: allowed only on the customer's confirmation, else a person looks at it.
      if (await closeIfConfirmed(tx, ctx, now, closeQuote, check.redacted)) return;
    }
    if (outcome.kind === 'handover') {
      const h = outcome.input;
      await handOver(tx, ctx, now, {
        ...simplePackage(h.reason_code, h.reason_text, now),
        preEmptive: false,
        summary: { wants: h.wants, established: h.established ?? [], attempted: h.attempted ?? [], failed: h.failed ?? [], outstanding: h.outstanding ?? [] },
        intents: h.intent ? [{ name: h.intent, confidence: 0.8, primary: true }] : [],
        sentiment: Number.isFinite(h.customer_sentiment) ? [Math.max(-1, Math.min(1, h.customer_sentiment))] : [],
        tools: trace,
        knowledgeOffered: [...retrieved.values()].map((k) => ({ title: k.title, version: k.version, alreadyTried: false })),
        nextAction: { text: h.next_action, basis: 'AI assistant recommendation', confidence: 0.7 },
        promptVersion: `${setup.prompt.name}@${setup.prompt.version}`,
      }, 'transition');
      return;
    }
    await handOver(tx, ctx, now, { ...simplePackage(outcome.reason, reasonText(outcome.reason), now), tools: trace }, SILENT.has(outcome.reason) ? 'silent' : 'transition');
  });
}

const norm = (t: string) => t.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * Closes as resolved only if the quoted confirmation really is in the customer's latest message and the
 * conversation never went to a person. The quote becomes the ledger's customer_confirmed evidence.
 */
async function closeIfConfirmed(tx: Tx, ctx: TenantContext, conv: any, quote: string, latestCustomerText: string) {
  const q = norm(quote);
  if (q.length < 2 || !norm(latestCustomerText).includes(q) || conv.handover || conv.assigned_user_id) return false;
  await closeConversation(tx, ctx, conv, { by: 'ai', resolution: { basis: 'customer_confirmed', quote: quote.slice(0, 280) } });
  return true;
}

/** Conversation history as model messages: customer → user, AI → assistant. Customer text is always redacted. */
function toMessages(rows: { role: string; kind: string; body: string }[]): MessageParam[] {
  const out: { role: 'user' | 'assistant'; text: string }[] = [];
  for (const r of rows) {
    if (r.kind !== 'text' && r.kind !== 'template') continue;
    const role = r.role === 'customer' ? 'user' : r.role === 'ai_agent' ? 'assistant' : null;
    if (!role) continue;
    const text = role === 'user' ? checkInbound(r.body).redacted : r.body;
    const last = out[out.length - 1];
    if (last && last.role === role) last.text += `\n\n${text}`;
    else out.push({ role, text });
  }
  while (out[0]?.role === 'assistant') out.shift();
  return out.map((m) => ({ role: m.role, content: m.text }));
}

const REASONS: Record<string, string> = {
  human_requested: 'The customer asked for a person.',
  vulnerability: 'The customer may be vulnerable or in distress.',
  complaint: 'The customer is making a complaint.',
  legal_or_regulatory: 'The customer mentioned legal action, a regulator or the media.',
  low_confidence: 'The AI was not confident enough to answer.',
  ungrounded_answer: 'The AI could not ground its answer in a published article.',
  no_grounded_reply: 'The AI did not produce a grounded reply.',
  ai_declined: 'The AI model declined to answer.',
  ai_error: 'The AI assistant had a technical problem.',
  ai_budget_exhausted: 'This month’s AI budget is used up.',
  ai_provider_spend_limit: 'The AI is paused because the AI provider account reached its monthly spend limit. Please answer this customer.',
  ai_provider_billing: 'The AI is paused because of a billing problem on the AI provider account. Please answer this customer.',
  ai_unavailable: 'The AI assistant is not available.',
  too_many_steps: 'The AI took too many steps without answering.',
  card_number_in_reply: 'The AI reply was blocked by a guardrail.',
};
/** Failures on our side: the customer is not told the AI stepped away, they are simply answered by a person. */
const SILENT = new Set(['ai_error', 'ai_budget_exhausted', 'ai_provider_spend_limit', 'ai_provider_billing']);
const reasonText = (code: string) => REASONS[code] ?? 'The AI handed over.';

function simplePackage(reasonCode: Signal | string, reasonTextValue: string, conv: any) {
  return {
    version: '1', generatedAt: Date.now(), promptVersion: '', hash: '', completeness: 0.4,
    reasonCode, reasonText: reasonTextValue, preEmptive: PRE_EMPTIVE.includes(reasonCode as Signal),
    summary: { wants: '', established: [] as { fact: string; provenance: string }[], attempted: [] as string[], failed: [] as string[], outstanding: [] as string[] },
    intents: [] as { name: string; confidence: number; primary?: boolean }[], sentiment: [] as number[],
    auth: { level: 'unverified', method: 'None in this conversation' },
    tools: [] as ToolTrace[], knowledgeOffered: [] as { title: string; version: number; alreadyTried: boolean }[],
    nextAction: { text: 'Read the conversation and greet the customer.', basis: 'Default', confidence: 0.5 },
    compliance: [] as string[],
    language: { detected: conv.language ?? 'en', tier: 'T1', modality: 'text', translation: false },
    priorEscalations: [] as unknown[], slice: [] as unknown[],
  };
}

const PRIORITY: Record<string, number> = { vulnerability: 90, legal_or_regulatory: 85, complaint: 80, fraud_or_safety: 85, customer_distressed: 85, human_requested: 65 };

/** Hand the conversation to people: package, customer-facing transition, event, routing. */
async function handOver(tx: Tx, ctx: TenantContext, conv: any, pkg: ReturnType<typeof simplePackage>, mode: 'transition' | 'silent') {
  const filled = [pkg.summary.wants, pkg.summary.established.length, pkg.summary.attempted.length, pkg.nextAction.text, pkg.intents.length].filter(Boolean).length;
  const full = { ...pkg, completeness: Math.min(1, 0.3 + filled * 0.14) };
  await tx.query(`update app.conversation set handover = $2 where id = $1`, [conv.id, full]);
  if (mode === 'transition')
    await addMessage(tx, ctx, { conversationId: conv.id, role: 'system', kind: 'transition',
      body: 'I’m bringing in a colleague who can help with this. They can see everything we’ve discussed, so you won’t need to repeat anything.' });
  await emit(tx, ctx, { type: 'akili.ai.handover.requested', source: 'svc-ai-orchestrator', subject: conv.id, organizationId: conv.organization_id,
    data: { conversationId: conv.id, reasonCode: pkg.reasonCode, preEmptive: pkg.preEmptive } });
  await enqueueWork(tx, ctx, { organizationId: conv.organization_id, conversationId: conv.id, customerId: conv.customer_id, queueId: conv.queue_id,
    priority: PRIORITY[pkg.reasonCode] ?? 60, language: conv.language, context: { handoverReason: pkg.reasonCode } });
}


