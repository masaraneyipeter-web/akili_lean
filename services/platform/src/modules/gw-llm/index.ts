import Anthropic from '@anthropic-ai/sdk';
import type { FastifyBaseLogger } from 'fastify';
import { tenantContext, withTenant, type TenantContext } from '../../lib/db';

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
  purpose: 'turn' | 'summary' | 'classify';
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

// ── Providers ──────────────────────────────────────────────────────────────────────────────────────
class AnthropicProvider implements Provider {
  name = 'anthropic';
  /**
   * Retries are for failures only: connection errors, timeouts, 408/409/429 and 5xx, with backoff (the SDK's own
   * policy). A refusal is a successful answer (HTTP 200, stop_reason "refusal"), so it is never retried, and no
   * other model is asked: the conversation goes to a person (svc-ai-orchestrator) and the refusal is recorded.
   * Credentials come from ANTHROPIC_API_KEY (the host's secret file).
   */
  private client = new Anthropic({
    maxRetries: Number(process.env.AKILI_LLM_MAX_RETRIES || 2),
    timeout: Number(process.env.AKILI_LLM_TIMEOUT_MS || 60_000), // a customer is waiting: never the SDK's 10 minutes
  });
  async complete(model: string, req: LlmRequest): Promise<LlmResponse> {
    const res = await this.client.beta.messages.create({
      model,
      max_tokens: req.maxTokens ?? 4000,
      output_config: { effort: (process.env.AKILI_LLM_EFFORT as 'low' | 'medium' | 'high' | undefined) ?? 'low' },
      // The system prompt and tools are identical across a conversation's turns: cache that prefix.
      system: [{ type: 'text', text: req.system, cache_control: { type: 'ephemeral' } }],
      tools: req.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.input_schema as Anthropic.Beta.BetaTool.InputSchema, ...(t.strict ? { strict: true } : {}) })),
      messages: req.messages,
    });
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
    throw new BudgetExhausted('tenant');
  }
  if ((await monthSpend(req.ctx, req.organizationId)) >= budgetUsd) throw new BudgetExhausted('organization');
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
      log?.warn({ tenant_id: req.ctx.tenantId, organization_id: req.organizationId, trace_id: req.ctx.traceId, conversation_id: req.conversationId ?? null,
        model: res.model, refusal_category: category, purpose: req.purpose }, 'llm refused');
      return res;
    }
    await record({ model: res.model, usage: res.usage, ok: true });
    return res;
  } catch (e) {
    const code = e instanceof Anthropic.APIError ? `http_${e.status}` : 'error';
    log?.warn({ tenant_id: req.ctx.tenantId, organization_id: req.organizationId, error_code: code }, 'llm call failed');
    await record({ model, ok: false, error: code }).catch(() => {});
    throw e;
  }
}
