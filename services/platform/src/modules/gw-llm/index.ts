import Anthropic from '@anthropic-ai/sdk';
import type { FastifyBaseLogger } from 'fastify';
import { tenantContext, withTenant, type TenantContext } from '../../lib/db';
import { enqueue, handleJob } from '../../lib/jobs';
import { sendSystemEmail } from '../gw-channel/email';
import { tenantContacts } from '../svc-identity';

/**
 * gw-llm: the only module that calls a model provider (CLAUDE.md rule 7). Every call is attributed to a
 * tenant, organisation, conversation, purpose and prompt version, costed, and checked against the
 * organisation's monthly AI budget. Prompt text never appears in logs.
 */

export type Block = Anthropic.Beta.BetaContentBlock;
export type MessageParam = Anthropic.Beta.BetaMessageParam;
export interface ToolSpec { name: string; description: string; input_schema: Record<string, unknown>; strict?: boolean }

export interface LlmRequest {
  ctx: TenantContext;
  organizationId: string;
  conversationId?: string | null;
  purpose: 'turn' | 'summary' | 'classify' | 'smoke';
  route: string; // ai_agent.model_route: 'economy' | 'balanced' | 'premium'
  system: string;
  tools: ToolSpec[];
  messages: MessageParam[];
  promptName: string;
  promptVersion: string;
  maxTokens?: number;
}

export interface LlmResponse {
  content: Block[];
  stopReason: string | null;
  /** On a refusal: the policy category the provider gave, or null when it named none. */
  refusalCategory?: string | null;
  model: string;
  usage: { input: number; output: number; cacheRead: number; cacheWrite: number };
}

export interface Provider {
  name: string;
  complete(model: string, req: LlmRequest): Promise<LlmResponse>;
}

export class BudgetExhausted extends Error {
  constructor(public scope: 'organization' | 'tenant' = 'organization') { super('AI budget for this month is used up'); }
}

/** USD per million tokens: input, output, cache read, cache write (5-minute TTL). */
const PRICES: Record<string, [number, number, number, number]> = {
  'claude-opus-5-5': [4, 20, 0.2, 5],
  'claude-sonnet-5-5': [2, 10, 0.1, 2.5],
  'claude-haiku-5-5': [0.1, 0.5, 0.01, 0.125],
};
export function costUsd(model: string, u: LlmResponse['usage']) {
  const p = PRICES[model] ?? PRICES['claude-opus-5-5']!;
  return (u.input * p[0] + u.output * p[1] + u.cacheRead * p[2] + u.cacheWrite * p[3]) / 1_000_000;
}

/** Maps a model route (MODEL_ROUTES in @akili/contracts) to a model. */
export function modelFor(route: string) {
  if (route === 'economy') return process.env.AKILI_LLM_MODEL_ECONOMY || 'claude-haiku-5-5';
  if (route === 'premium') return process.env.AKILI_LLM_MODEL_PREMIUM || 'claude-opus-5-5';
  return process.env.AKILI_LLM_MODEL_BALANCED || 'claude-sonnet-5-5'; // balanced, and anything unrecognised
}

// ── Provider account limits ───────────────────────────────────────────────────────────────────────
/**
 * The provider account (not one tenant) cannot take calls: a spend limit is reached or billing failed. Every call
 * fails until someone raises the limit, fixes billing or the month turns, so it is never retried and the
 * conversation goes to people.
 * - 'spend_limit': a spend limit set in the Claude Console on the organisation or workspace (HTTP 400
 *   invalid_request_error, message "You have reached your specified [workspace ]API usage limits ..."), or the
 *   usage tier's or contract's monthly cap (HTTP 429 with error code enforced_spend_limit_reached or
 *   contract_spend_limit_reached).
 * - 'billing': HTTP 402 billing_error (payment details, or no credit left).
 */
export class ProviderLimitReached extends Error {
  constructor(public kind: 'spend_limit' | 'billing') {
    super(kind === 'spend_limit' ? 'AI provider spend limit reached' : 'AI provider billing problem');
  }
}

/** Error codes of a 429 that is a monthly spend cap, not a rate limit. */
const SPEND_CAP_CODES = new Set(['enforced_spend_limit_reached', 'contract_spend_limit_reached']);

/** Classifies a provider error as an account limit, or null when it is anything else. */
export function providerLimitOf(e: unknown): ProviderLimitReached['kind'] | null {
  if (!(e instanceof Anthropic.APIError)) return null;
  if (e.errorCode && SPEND_CAP_CODES.has(e.errorCode)) return 'spend_limit';
  if (e.status === 402) return 'billing';
  // A spend limit you set has no error code; the API documents this message start for it.
  if (e.status === 400 && e.type === 'invalid_request_error' && /^You have reached your specified (workspace )?API usage limits/.test(e.apiMessage ?? '')) return 'spend_limit';
  return null;
}

/**
 * fetch for the SDK: marks a spend-cap 429 as not retryable. The SDK retries every 429 unless the response says
 * x-should-retry: false, and a spend-cap 429 keeps failing until the month turns.
 */
export const noRetryOnSpendCap: typeof fetch = async (input, init) => {
  const res = await fetch(input, init);
  if (res.status !== 429 || res.headers.get('x-should-retry') === 'false') return res;
  const body = await res.text();
  let code: unknown;
  try { code = JSON.parse(body)?.error?.details?.error_code; } catch { /* not JSON: an ordinary 429 */ }
  if (typeof code !== 'string' || !SPEND_CAP_CODES.has(code)) return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
  const headers = new Headers(res.headers);
  headers.set('x-should-retry', 'false');
  return new Response(body, { status: res.status, statusText: res.statusText, headers });
};

/**
 * After a provider limit, calls stop for AKILI_LLM_LIMIT_PAUSE_MS (default 10 minutes) and conversations go
 * straight to people, so a busy hour does not send a failing call per message. The next call after the pause
 * tries again, which is how the AI comes back once the limit is raised.
 */
let paused: { kind: ProviderLimitReached['kind']; until: number } | null = null;
export const providerPause = {
  get: () => (paused && paused.until > Date.now() ? paused : null),
  clear: () => { paused = null; },
};

// ── Providers ──────────────────────────────────────────────────────────────────────────────────────
/** A model call that stopped producing output, or ran past its ceiling: never retried (the caller hands over). */
export class LlmStalled extends Error {
  constructor(public reason: 'idle' | 'too_long') { super(reason === 'idle' ? 'model stream went quiet' : 'model call ran too long'); }
}

export class AnthropicProvider implements Provider {
  name = 'anthropic';
  /**
   * Streams every call, so a long answer is never cut off while it is still arriving.
   * - AKILI_LLM_TIMEOUT_MS (default 60 s): time to the start of the answer. Before that point the SDK retries
   *   connection errors, timeouts, 408/409/429 and 5xx (AKILI_LLM_MAX_RETRIES, default 2) on the same model.
   * - AKILI_LLM_IDLE_TIMEOUT_MS (default 30 s): once streaming, the call is stopped if nothing arrives for this long
   *   (the API sends keep-alive pings while the model thinks). AKILI_LLM_MAX_DURATION_MS (default 180 s) is the
   *   ceiling for a whole call. A stream stopped this way is not retried: the conversation goes to a person.
   * A provider account limit (ProviderLimitReached: spend limit or billing) is never retried, a spend-cap 429
   * included (noRetryOnSpendCap); the conversation goes to a person.
   * A refusal is a successful answer (stop_reason "refusal"): never retried, no other model asked; the
   * conversation goes to a person (svc-ai-orchestrator) and the refusal is recorded.
   * Credentials come from ANTHROPIC_API_KEY (the host's secret file).
   */
  private client = new Anthropic({
    maxRetries: Number(process.env.AKILI_LLM_MAX_RETRIES || 2),
    timeout: Number(process.env.AKILI_LLM_TIMEOUT_MS || 60_000),
    fetch: noRetryOnSpendCap,
  });
  async complete(model: string, req: LlmRequest): Promise<LlmResponse> {
    // Tool inputs are short (a reply, a query), so they are not streamed eagerly: the API checks each one whole
    // against its strict schema before it reaches us.
    const stream = this.client.beta.messages.stream({
      model,
      max_tokens: req.maxTokens ?? 4000,
      output_config: { effort: (process.env.AKILI_LLM_EFFORT as 'low' | 'medium' | 'high' | undefined) ?? 'low' },
      // The system prompt and tools are identical across a conversation's turns: cache that prefix.
      system: [{ type: 'text', text: req.system, cache_control: { type: 'ephemeral' } }],
      ...(req.tools.length ? { tools: req.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.input_schema as Anthropic.Beta.BetaTool.InputSchema, ...(t.strict ? { strict: true } : {}) })) } : {}),
      messages: req.messages,
    });
    const idleMs = Number(process.env.AKILI_LLM_IDLE_TIMEOUT_MS || 30_000);
    const maxMs = Number(process.env.AKILI_LLM_MAX_DURATION_MS || 180_000);
    let stalled: LlmStalled | null = null;
    const stop = (why: 'idle' | 'too_long') => { stalled ??= new LlmStalled(why); stream.abort(); };
    let idle = setTimeout(() => stop('idle'), idleMs);
    const ceiling = setTimeout(() => stop('too_long'), maxMs);
    stream.on('streamEvent', () => { clearTimeout(idle); idle = setTimeout(() => stop('idle'), idleMs); });
    let res: Anthropic.Beta.BetaMessage;
    try {
      res = await stream.finalMessage();
    } catch (e) {
      if (stalled) throw stalled;
      const limit = providerLimitOf(e);
      throw limit ? new ProviderLimitReached(limit) : e;
    } finally {
      clearTimeout(idle);
      clearTimeout(ceiling);
    }
    return {
      content: res.content, stopReason: res.stop_reason, model: res.model,
      refusalCategory: res.stop_reason === 'refusal' ? (res.stop_details?.category ?? null) : undefined,
      usage: { input: res.usage.input_tokens, output: res.usage.output_tokens, cacheRead: res.usage.cache_read_input_tokens ?? 0, cacheWrite: res.usage.cache_creation_input_tokens ?? 0 },
    };
  }
}

/** Deterministic provider for tests and offline demos: each call takes the next scripted step. */
type Step = (req: LlmRequest) => Block[] | { refusal: string | null } | Promise<Block[] | { refusal: string | null }>;
const script: Step[] = [];
export const scripted = {
  push: (...steps: Step[]) => script.push(...steps),
  clear: () => { script.length = 0; },
  pending: () => script.length,
};
class ScriptedProvider implements Provider {
  name = 'scripted';
  async complete(model: string, req: LlmRequest): Promise<LlmResponse> {
    const step = script.shift();
    if (!step) throw new Error('scripted provider: no step queued');
    const out = await step(req);
    if (!Array.isArray(out)) return { content: [], stopReason: 'refusal', refusalCategory: out.refusal, model, usage: { input: 100, output: 0, cacheRead: 0, cacheWrite: 0 } };
    const content = out;
    return { content, stopReason: content.some((b) => b.type === 'tool_use') ? 'tool_use' : 'end_turn', model, usage: { input: 100, output: 20, cacheRead: 0, cacheWrite: 0 } };
  }
}

let provider: Provider | null | undefined;
/** AKILI_LLM_PROVIDER: anthropic | scripted | off. Default: anthropic when a key is configured, otherwise off. */
export function llmProvider(): Provider | null {
  if (provider !== undefined) return provider;
  const want = process.env.AKILI_LLM_PROVIDER || (process.env.ANTHROPIC_API_KEY ? 'anthropic' : 'off');
  provider = want === 'anthropic' ? new AnthropicProvider() : want === 'scripted' ? new ScriptedProvider() : null;
  return provider;
}
export const llmAvailable = () => llmProvider() !== null;

async function monthSpend(ctx: TenantContext, organizationId: string): Promise<number> {
  return withTenant(ctx, async (tx) => Number((await tx.query(
    `select coalesce(sum(cost_usd), 0) as s from app.llm_call where organization_id = $1 and created_at >= date_trunc('month', now())`, [organizationId])).rows[0].s));
}

/** This month's AI spend across every organisation of the tenant, and the operator's cap for it. */
export async function tenantAiUsage(tenantId: string): Promise<{ spentUsd: number; capUsd: number }> {
  const all = await tenantContext(tenantId);
  return withTenant(all, async (tx) => {
    const r = (await tx.query(
      `select coalesce(sum(cost_usd), 0)::float as spent, platform.tenant_ai_cap($1)::float as cap
         from app.llm_call where created_at >= date_trunc('month', now())`, [tenantId])).rows[0];
    return { spentUsd: Number(r.spent), capUsd: Number(r.cap ?? 0) };
  });
}

/** One model call: budget check, provider call, attribution row (success or failure). */
export async function complete(req: LlmRequest, budgetUsd: number, log?: FastifyBaseLogger): Promise<LlmResponse> {
  const p = llmProvider();
  if (!p) throw new Error('No language model provider is configured');
  // Checked before the call, so concurrent conversations can overshoot by at most one call each.
  const usage = await tenantAiUsage(req.ctx.tenantId);
  if (usage.spentUsd >= usage.capUsd) {
    log?.warn({ tenant_id: req.ctx.tenantId, organization_id: req.organizationId, trace_id: req.ctx.traceId, cap_usd: usage.capUsd }, 'tenant ai cap reached');
    await capAlerts(req, usage.spentUsd, usage.capUsd);
    throw new BudgetExhausted('tenant');
  }
  if ((await monthSpend(req.ctx, req.organizationId)) >= budgetUsd) throw new BudgetExhausted('organization');
  const pause = providerPause.get();
  if (pause) throw new ProviderLimitReached(pause.kind); // not called, so not recorded as a call
  let spentAfter = usage.spentUsd;
  const model = modelFor(req.route);
  const started = Date.now();
  const record = (r: { model: string; usage?: LlmResponse['usage']; ok: boolean; error?: string }) => withTenant(req.ctx, (tx) => tx.query(
    `insert into app.llm_call (tenant_id, organization_id, conversation_id, purpose, provider, model, prompt_name, prompt_version,
       input_tokens, output_tokens, cached_tokens, latency_ms, cost_usd, success, error_code)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
    [req.ctx.tenantId, req.organizationId, req.conversationId ?? null, req.purpose, p.name, r.model, req.promptName, req.promptVersion,
      r.usage?.input ?? 0, r.usage?.output ?? 0, r.usage?.cacheRead ?? 0, Date.now() - started, r.usage ? costUsd(r.model, r.usage) : 0, r.ok, r.error ?? null]));
  try {
    const res = await p.complete(model, req);
    if (res.stopReason === 'refusal') {
      // Recorded and logged (category only, never content); the caller hands the conversation to a person.
      const category = res.refusalCategory ?? 'uncategorised';
      await record({ model: res.model, usage: res.usage, ok: false, error: `refusal:${category}` });
      spentAfter += costUsd(res.model, res.usage);
      await capAlerts(req, spentAfter, usage.capUsd);
      log?.warn({ tenant_id: req.ctx.tenantId, organization_id: req.organizationId, trace_id: req.ctx.traceId, conversation_id: req.conversationId ?? null,
        model: res.model, refusal_category: category, purpose: req.purpose }, 'llm refused');
      return res;
    }
    await record({ model: res.model, usage: res.usage, ok: true });
    spentAfter += costUsd(res.model, res.usage);
    await capAlerts(req, spentAfter, usage.capUsd);
    return res;
  } catch (e) {
    const code = e instanceof LlmStalled ? `stalled_${e.reason}` : e instanceof ProviderLimitReached ? `provider_${e.kind}`
      : e instanceof Anthropic.APIError ? `http_${e.status}` : 'error';
    log?.warn({ tenant_id: req.ctx.tenantId, organization_id: req.organizationId, trace_id: req.ctx.traceId, error_code: code }, 'llm call failed');
    await record({ model, ok: false, error: code }).catch(() => {});
    if (e instanceof ProviderLimitReached) {
      paused = { kind: e.kind, until: Date.now() + Number(process.env.AKILI_LLM_LIMIT_PAUSE_MS || 600_000) };
      log?.warn({ tenant_id: req.ctx.tenantId, organization_id: req.organizationId, trace_id: req.ctx.traceId, kind: e.kind }, 'llm provider limit reached; ai paused');
      await providerLimitAlert(req, e.kind).catch(() => {});
    }
    throw e;
  }
}

// ── AI cap warnings ─────────────────────────────────────────────────────────────────────────────────
/** Shares of the operator's monthly cap at which the operator and the customer's admins are emailed, once each per month. */
export const CAP_ALERT_LEVELS = [80, 100] as const;

/** Queues a warning for each level this spend has reached. The job's dedupe key makes it once per tenant, month and level. */
async function capAlerts(req: LlmRequest, spentUsd: number, capUsd: number) {
  if (!(capUsd > 0)) return; // a cap of 0 means the AI is switched off on purpose
  const month = new Date().toISOString().slice(0, 7);
  const reached = CAP_ALERT_LEVELS.filter((level) => spentUsd >= (capUsd * level) / 100);
  if (!reached.length) return;
  await withTenant(req.ctx, async (tx) => {
    for (const level of reached)
      await enqueue(tx, req.ctx, { kind: 'llm.cap_alert', organizationId: req.organizationId, dedupeKey: `ai-cap:${req.ctx.tenantId}:${month}:${level}`,
        payload: { level, month, spentUsd: Math.round(spentUsd * 100) / 100, capUsd } });
  });
}

/** Emails the operator once a day while the provider account is limited: only they can raise the limit. */
async function providerLimitAlert(req: LlmRequest, kind: ProviderLimitReached['kind']) {
  const day = new Date().toISOString().slice(0, 10);
  await withTenant(req.ctx, (tx) => enqueue(tx, req.ctx, { kind: 'llm.provider_limit', organizationId: req.organizationId,
    dedupeKey: `llm-provider-limit:${day}`, payload: { kind, day } }));
}

const usd = (n: number) => `US$${n.toFixed(2)}`;

export function registerLlm(log: FastifyBaseLogger) {
  handleJob('llm.cap_alert', async (job) => {
    const { level, month, spentUsd, capUsd } = job.payload as { level: number; month: string; spentUsd: number; capUsd: number };
    const contacts = await withTenant(await tenantContext(job.tenantId), (tx) => tenantContacts(tx));
    const operators = (process.env.OPERATOR_EMAIL ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    const full = level >= 100;
    const next = new Date(`${month}-01T00:00:00Z`);
    next.setUTCMonth(next.getUTCMonth() + 1);
    const resets = next.toISOString().slice(0, 10);
    const opSubject = `[AKILI] ${contacts.name}: ${full ? 'AI cap reached' : `${level}% of the AI cap used`}`;
    const opText = `${contacts.name} (tenant ${job.tenantId}) has used ${usd(spentUsd)} of its ${usd(capUsd)} monthly AI cap for ${month}.\n\n` +
      (full ? `New conversations now go straight to people, with no AI, until ${resets} (UTC).\n`
        : `At 100%, new conversations will go to people, with no AI, until ${resets} (UTC).\n`) +
      `\nTo raise the cap, on the server: node dist/set-ai-cap.js --slug <slug> --usd <amount> (in the migrate container; see docs/runbooks/deploy.md).\n`;
    const adminSubject = full ? 'Your AI allowance for this month is used up' : `You have used ${level}% of this month's AI allowance`;
    const adminText = `${contacts.name} has used ${usd(spentUsd)} of its ${usd(capUsd)} AI allowance for ${month}.\n\n` +
      (full ? `From now until ${resets}, new chats go straight to your team instead of the AI assistant. Customers are still answered, by people.\n`
        : `When it is used up, new chats will go straight to your team instead of the AI assistant until ${resets}.\n`) +
      `\nTo raise the allowance, contact your AKILI provider.\n`;
    let sent = 0;
    for (const to of operators) if (await sendSystemEmail({ to, subject: opSubject, text: opText })) sent++;
    for (const to of contacts.adminEmails) if (await sendSystemEmail({ to, subject: adminSubject, text: adminText })) sent++;
    // Counts only: addresses are personal data and stay out of logs.
    log.warn({ tenant_id: job.tenantId, organization_id: job.organizationId, level, operators: operators.length, admins: contacts.adminEmails.length, sent }, 'ai cap alert');
  });

  handleJob('llm.provider_limit', async (job) => {
    const { kind } = job.payload as { kind: ProviderLimitReached['kind'] };
    const operators = (process.env.OPERATOR_EMAIL ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    const subject = kind === 'spend_limit' ? '[AKILI] Anthropic spend limit reached: AI paused for every customer' : '[AKILI] Anthropic billing problem: AI paused for every customer';
    const text = (kind === 'spend_limit'
      ? 'The Anthropic API refused a call because a spend limit on the API account is reached (the workspace or organisation limit you set, or the usage tier\'s monthly cap).\n'
      : 'The Anthropic API refused a call because of a billing problem on the API account (payment details, or no credit left).\n') +
      '\nUntil it is fixed, new messages go straight to people with no AI answer, for every customer. Website visitors see no error.\n' +
      '\nTo fix it: in the Claude Console, open Spending > Spend limits and raise the workspace and organisation limits (or check Billing). ' +
      'The AI comes back on its own within 10 minutes of the fix. See docs/runbooks/deploy.md, "Anthropic spend limit".\n';
    let sent = 0;
    for (const to of operators) if (await sendSystemEmail({ to, subject, text })) sent++;
    log.warn({ tenant_id: job.tenantId, organization_id: job.organizationId, kind, operators: operators.length, sent }, 'ai provider limit alert');
  });
}
