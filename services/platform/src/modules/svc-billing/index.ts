import { randomUUID } from 'node:crypto';
import { LedgerChallengeRequest } from '@akili/contracts';
import type { FastifyBaseLogger, FastifyInstance } from 'fastify';
import { tenantContext, withTenant, type TenantContext, type Tx } from '../../lib/db';
import { conflict, notFound, unprocessable } from '../../lib/errors';
import { emit, on, type DispatchedEvent } from '../../lib/events';
import { ctxOf, idempotent, pageLimit, parse, requireUser } from '../../lib/http';
import { enqueue, handleJob } from '../../lib/jobs';
import { audit } from '../svc-audit';

/**
 * svc-billing: the Resolution Ledger (Part 0 D6, Part 21 §21.5). The ledger is the invoice.
 *
 * Every conversation the AI took part in gets one ledger chain when it closes:
 *   - assisted  (a person took part)                                   free, final at once
 *   - contained (AI handled it, not verified: silence, guardrail …)    free, final at once
 *   - verified  (customer confirmed, or ended the chat after a grounded answer)  priced, provisional
 * A verified claim finalises 7 days after closure (the reopen window) unless the customer came back, in
 * which case it is voided. Rows are never edited: each state change is a new row superseding the last.
 * The rate is stamped from the price book when the claim is made and never re-rated (§21.5.5).
 */

export const PRICE_BOOK = {
  version: 'pb-2026-01',
  currency: 'USD',
  /** Verified digital resolutions per tenant per month that cost nothing (§21.4.2). */
  freeAllowance: 500,
  /** Marginal bands: the n-th verified resolution of the month is priced by the band n falls in. */
  digitalBands: [
    { upTo: 5_000, rate: 0.15, label: '0–5,000' },
    { upTo: 25_000, rate: 0.12, label: '5,001–25,000' },
    { upTo: 100_000, rate: 0.09, label: '25,001–100,000' },
    { upTo: Infinity, rate: 0.06, label: '100,001+' },
  ],
} as const;

export const FINALISE_AFTER_MS = 7 * 86400_000;
/** A new conversation from the same customer this soon after closure counts as coming back. */
export const RETURN_WINDOW_MS = 24 * 3600_000;
/** The bounded no-questions veto: this share of the month's billed verified resolutions (at least one). */
export const VETO_SHARE = 0.03;
const VERIFIER_VERSION = 'rules-2026-01';

const SOURCE = 'svc-billing';
type Kind = 'contained' | 'assisted' | 'verified';

export function priceFor(nth: number) {
  if (nth <= PRICE_BOOK.freeAllowance) return { rate: 0, band: 'Free allowance' };
  const b = PRICE_BOOK.digitalBands.find((x) => nth <= x.upTo)!;
  return { rate: b.rate, band: b.label };
}

const monthStart = (d = new Date()) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));

async function latest(tx: Tx, chainId: string) {
  return (await tx.query(`select * from app.resolution_ledger where coalesce(chain_id, id) = $1 order by created_at desc, id desc limit 1`, [chainId])).rows[0];
}

/** Appends the next row of a chain. Everything not overridden carries over from the previous row. */
async function append(tx: Tx, ctx: TenantContext, prev: any, o: { status: string; kind?: Kind; price?: number; dispute?: string; reason?: string }) {
  const row = (await tx.query(
    `insert into app.resolution_ledger (tenant_id, organization_id, conversation_id, ticket_id, kind, status, supersedes, price_usd, our_cost_usd,
       evidence, chain_id, channel, language, basis, dispute_state, rate_usd, tier_band, price_book, ai_agent_id, finalise_at, reason)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21) returning *`,
    [prev.tenant_id, prev.organization_id, prev.conversation_id, prev.ticket_id, o.kind ?? prev.kind, o.status, prev.id, o.price ?? prev.price_usd,
      prev.our_cost_usd, prev.evidence, prev.chain_id ?? prev.id, prev.channel, prev.language, prev.basis, o.dispute ?? prev.dispute_state, prev.rate_usd,
      prev.tier_band, prev.price_book, prev.ai_agent_id, prev.finalise_at, o.reason ?? null])).rows[0];
  const type = o.status === 'finalised' ? 'akili.billing.resolution.finalised' : o.status === 'disputed' ? 'akili.billing.resolution.disputed' : 'akili.billing.resolution.adjusted';
  await emit(tx, ctx, { type, source: SOURCE, subject: row.chain_id, organizationId: row.organization_id,
    data: { resolutionId: row.chain_id, conversationId: row.conversation_id, kind: row.kind, status: row.status, priceUsd: Number(row.price_usd), disputeState: row.dispute_state } });
  return row;
}

/** Records the ledger chain for a closed conversation. Idempotent: one chain per conversation. */
export async function recordClosure(tx: Tx, ctx: TenantContext, e: Pick<DispatchedEvent, 'data'>) {
  const conv = (await tx.query(`select * from app.conversation where id = $1`, [e.data.conversationId])).rows[0];
  if (!conv) return null;
  const m = (await tx.query(
    `select count(*) filter (where role = 'ai_agent' and kind = 'text')::int as ai,
            count(*) filter (where role = 'human_agent' and kind in ('text', 'template'))::int as human, -- what the customer saw; internal notes are not participation
            bool_or(role = 'ai_agent' and jsonb_array_length(coalesce(citations, '[]')) > 0) as grounded,
            max(prompt_version) filter (where role = 'ai_agent') as prompt_version
     from app.message where conversation_id = $1`, [conv.id])).rows[0];
  if (!m.ai) return null; // the AI never spoke: not a resolution of any kind
  if ((await tx.query(`select 1 from app.resolution_ledger where conversation_id = $1 and supersedes is null`, [conv.id])).rows[0]) return null;

  const calls = (await tx.query(
    `select model, sum(input_tokens)::int as tin, sum(output_tokens)::int as tout, sum(cached_tokens)::int as tcached, sum(cost_usd) as cost
     from app.llm_call where conversation_id = $1 group by model order by sum(cost_usd) desc`, [conv.id])).rows;
  const cost = calls.reduce((a, c) => a + Number(c.cost), 0);
  const agent = (await tx.query(`select id, name, version from app.ai_agent where organization_id = $1 and $2 = any(channels) order by status = 'live' desc, version desc limit 1`,
    [conv.organization_id, conv.channel])).rows[0];

  let kind: Kind = 'contained';
  let basis: string | null = null;
  let why = 'The AI handled it, but the outcome could not be verified';
  if (conv.handover || conv.assigned_user_id || e.data.assignedUserId || m.human) { kind = 'assisted'; why = 'A person took part'; }
  else if (conv.compliance_flags?.length) why = 'A compliance signal fired';
  else if (e.data.reason === 'inactivity' || e.data.by === 'system') why = 'Closed after the customer went quiet';
  else if (e.data.resolution?.basis === 'customer_confirmed') { kind = 'verified'; basis = 'customer_confirmed'; why = 'The customer confirmed it was resolved'; }
  else if (e.data.by === 'customer' && m.grounded) { kind = 'verified'; basis = 'no_reopen_window_elapsed_plus_entailment'; why = 'The customer ended the chat after a grounded answer'; }
  // Staff closing a chat only the AI took part in adds nothing to its outcome, so it is judged as if the customer had ended it.
  else if (e.data.by === 'agent' && m.grounded) { kind = 'verified'; basis = 'no_reopen_window_elapsed_plus_entailment'; why = 'Staff closed the chat after a grounded AI answer; no person took part'; }

  let rate = 0;
  let band: string | null = null;
  if (kind === 'verified') {
    await tx.query('select pg_advisory_xact_lock(hashtext($1))', [`ledger:${ctx.tenantId}`]);
    const n = (await tx.query(`select count(*)::int as n from app.resolution_ledger where tenant_id = $1 and supersedes is null and kind = 'verified' and created_at >= $2`,
      [ctx.tenantId, monthStart()])).rows[0].n;
    ({ rate, band } = priceFor(n + 1));
  }
  const evidence = {
    by: e.data.by, quote: e.data.resolution?.quote ?? null, why, grounded: !!m.grounded, verifierVersion: VERIFIER_VERSION,
    promptVersion: m.prompt_version ?? null, aiAgentName: agent?.name ?? null, aiAgentVersion: agent?.version ?? null,
    intent: conv.handover?.intents?.[0]?.name ?? null,
    models: calls.map((c) => ({ model: c.model, tokensIn: c.tin, tokensOut: c.tout, tokensCached: c.tcached, costUsd: Number(c.cost) })),
  };
  const verified = kind === 'verified';
  const row = (await tx.query(
    `insert into app.resolution_ledger (id, chain_id, tenant_id, organization_id, conversation_id, kind, status, price_usd, our_cost_usd, evidence, channel,
       language, basis, rate_usd, tier_band, price_book, ai_agent_id, finalise_at)
     values ($1,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) returning *`,
    [randomUUID(), ctx.tenantId, conv.organization_id, conv.id, kind, verified ? 'provisional' : 'finalised', rate, cost.toFixed(6), evidence, conv.channel,
      conv.language ?? 'en', basis, rate, band, PRICE_BOOK.version, agent?.id ?? null, verified ? new Date(Date.now() + FINALISE_AFTER_MS) : null])).rows[0];
  await emit(tx, ctx, { type: verified ? 'akili.billing.resolution.provisional' : 'akili.billing.resolution.finalised', source: SOURCE, subject: row.id,
    organizationId: row.organization_id, data: { resolutionId: row.id, conversationId: conv.id, kind, status: row.status, priceUsd: rate } });
  if (verified)
    await enqueue(tx, ctx, { kind: 'billing.finalise', organizationId: row.organization_id, runAt: row.finalise_at, dedupeKey: `finalise:${row.id}`, payload: { resolutionId: row.id } });
  return row;
}

/** Per UTC day (of the claim), organisation and channel: how many of each classification, at their latest state. */
export async function dailyLedgerFacts(tx: Tx, from: Date) {
  return (await tx.query(
    `with latest as (${LATEST.replace('$2', 'now() + interval \'1 day\'')})
     select date_trunc('day', claimed_at at time zone 'UTC') as day, organization_id, channel,
       count(*) filter (where kind = 'verified')::int as verified, count(*) filter (where kind = 'contained')::int as contained,
       count(*) filter (where kind = 'assisted')::int as assisted
     from latest group by 1, 2, 3`, [from])).rows;
}

/** Billing counts the whole tenant (free allowance, price bands, vetoes), never one organisation of it. */
const billingCtx = (tenantId: string) => tenantContext(tenantId);

/** Did the customer come back inside the window? Then the claim is void (Annex A §A.12.6 rule 5). */
async function customerReturned(tx: Tx, conv: any) {
  const closedAt = new Date(conv.closed_at ?? conv.updated_at);
  const again = await tx.query(`select 1 from app.message where conversation_id = $1 and role = 'customer' and created_at > $2 limit 1`, [conv.id, closedAt]);
  if (again.rows[0]) return 'The customer wrote again after closure';
  const next = await tx.query(`select 1 from app.conversation where customer_id = $1 and organization_id = $2 and id <> $3 and created_at > $4 and created_at <= $5 limit 1`,
    [conv.customer_id, conv.organization_id, conv.id, closedAt, new Date(closedAt.getTime() + RETURN_WINDOW_MS)]);
  if (next.rows[0]) return 'The customer started a new conversation within a day of closure';
  return null;
}

/** Finalises (or voids) a provisional claim whose reopen window has passed. */
export async function finaliseClaim(tx: Tx, ctx: TenantContext, chainId: string) {
  const prev = await latest(tx, chainId);
  if (!prev || prev.status !== 'provisional') return prev; // a challenged line stays suspended
  const conv = (await tx.query(`select * from app.conversation where id = $1`, [prev.conversation_id])).rows[0];
  const back = conv ? await customerReturned(tx, conv) : null;
  if (back) return append(tx, ctx, prev, { status: 'adjusted', kind: 'contained', price: 0, reason: `Voided: ${back}` });
  return append(tx, ctx, prev, { status: 'finalised', reason: 'Reopen window passed with no return' });
}

function lineDto(r: any) {
  const ev = r.evidence ?? {};
  const models: { model: string; tokensIn: number; tokensOut: number; tokensCached: number }[] = ev.models ?? [];
  return {
    id: r.chain_id, at: new Date(r.claimed_at ?? r.created_at).getTime(), updatedAt: new Date(r.created_at).getTime(),
    organizationId: r.organization_id, conversationId: r.conversation_id, ticketId: r.ticket_id ?? undefined,
    channel: r.channel, language: r.language ?? 'en', tier: 'T1', classification: r.kind, basis: r.basis ?? undefined, status: r.status,
    intent: ev.intent ?? '—', why: ev.why ?? '', quote: ev.quote ?? undefined,
    aiAgent: ev.aiAgentName ?? 'AI assistant', aiAgentVersion: ev.aiAgentVersion ?? 1, promptVersion: ev.promptVersion ?? '—', verifierVersion: ev.verifierVersion ?? VERIFIER_VERSION,
    model: models[0]?.model ?? '—', tokensIn: models.reduce((a, m) => a + m.tokensIn, 0), tokensOut: models.reduce((a, m) => a + m.tokensOut, 0),
    tokensCached: models.reduce((a, m) => a + m.tokensCached, 0),
    ourCostUsd: Number(r.our_cost_usd), rateUsd: Number(r.rate_usd), priceUsd: Number(r.price_usd), tierBand: r.tier_band ?? (r.kind === 'verified' ? '—' : 'Free (never billed)'),
    priceBook: r.price_book ?? PRICE_BOOK.version, dispute: r.dispute_state, finalised: r.status !== 'provisional' && r.status !== 'disputed',
    finaliseAt: r.finalise_at ? new Date(r.finalise_at).getTime() : undefined, reason: r.reason ?? undefined,
  };
}

/** The latest row of every chain claimed in [from, to). */
const LATEST = `
  with claims as (select id as chain_id, created_at as claimed_at from app.resolution_ledger where supersedes is null and created_at >= $1 and created_at < $2)
  select distinct on (c.chain_id) l.*, c.chain_id, c.claimed_at from app.resolution_ledger l join claims c on c.chain_id = coalesce(l.chain_id, l.id)
  order by c.chain_id, l.created_at desc, l.id desc`;

async function vetoAllowance(tx: Tx, from: Date, to: Date) {
  const rows = (await tx.query(LATEST, [from, to])).rows;
  const billed = rows.filter((r) => r.kind === 'verified' && Number(r.price_usd) > 0 && r.status !== 'adjusted').length;
  const used = rows.filter((r) => r.dispute_state === 'vetoed').length;
  return { allowed: Math.max(1, Math.floor((billed + used) * VETO_SHARE)), used };
}

export function registerBilling(app: FastifyInstance, log: FastifyBaseLogger) {
  on('akili.conversation.conversation.closed', 'svc-billing.claim', async (e) => {
    const ctx = await billingCtx(e.tenantId);
    await withTenant(ctx, (tx) => recordClosure(tx, ctx, e));
  });

  handleJob('billing.finalise', async (job) => {
    const ctx = await billingCtx(job.tenantId);
    await withTenant(ctx, (tx) => finaliseClaim(tx, ctx, String(job.payload.resolutionId)));
  });

  /** The ledger for one month (UTC), every chain at its latest state, with the month's reconciliation. */
  app.get('/v1/billing/ledger', async (req) => {
    const p = requireUser(req, 'admin');
    const q = req.query as { month?: string; limit?: number; cursor?: string };
    const m = /^(\d{4})-(\d{2})$/.exec(q.month ?? '');
    const from = m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1)) : monthStart();
    const to = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1));
    const limit = pageLimit(q, 1000, 500);
    return withTenant(ctxOf(req, p), async (tx) => {
      const rows = (await tx.query(LATEST, [from, to])).rows.sort((a, b) => +new Date(b.claimed_at) - +new Date(a.claimed_at));
      const start = q.cursor ? rows.findIndex((r) => r.chain_id === q.cursor) + 1 : 0;
      const page = rows.slice(start, start + limit);
      const sum = (f: (r: any) => boolean) => rows.filter(f).reduce((a, r) => a + Number(r.price_usd), 0);
      const veto = await withTenant(await billingCtx(p.tenantId), (wtx) => vetoAllowance(wtx, from, to));
      return {
        month: from.toISOString().slice(0, 7), priceBook: PRICE_BOOK.version, currency: PRICE_BOOK.currency,
        summary: {
          verified: rows.filter((r) => r.kind === 'verified').length,
          contained: rows.filter((r) => r.kind === 'contained').length,
          assisted: rows.filter((r) => r.kind === 'assisted').length,
          finalisedUsd: Number(sum((r) => r.status === 'finalised').toFixed(4)),
          provisionalUsd: Number(sum((r) => r.status === 'provisional').toFixed(4)),
          suspendedUsd: Number(sum((r) => r.status === 'disputed').toFixed(4)),
          freeAllowance: PRICE_BOOK.freeAllowance,
          freeAllowanceUsed: rows.filter((r) => r.tier_band === 'Free allowance').length,
          ourCostUsd: Number(rows.reduce((a, r) => a + Number(r.our_cost_usd), 0).toFixed(4)),
          challenged: rows.filter((r) => r.dispute_state === 'challenged').length,
          vetoesUsed: veto.used, vetoesAllowed: veto.allowed,
        },
        items: page.map(lineDto),
        nextCursor: start + limit < rows.length ? page[page.length - 1]?.chain_id ?? null : null,
      };
    });
  });

  /** Every row of one chain, oldest first: the line's full history, nothing hidden. */
  app.get('/v1/billing/ledger/:id', async (req) => {
    const p = requireUser(req, 'admin');
    const { id } = req.params as { id: string };
    return withTenant(ctxOf(req, p), async (tx) => {
      const rows = (await tx.query(`select l.*, f.created_at as claimed_at from app.resolution_ledger l join app.resolution_ledger f on f.id = coalesce(l.chain_id, l.id)
                                    where coalesce(l.chain_id, l.id)::text = $1 order by l.created_at, l.id`, [id])).rows;
      if (!rows.length) throw notFound('Ledger line');
      return { line: lineDto(rows[rows.length - 1]), history: rows.map(lineDto) };
    });
  });

  /** Challenge a verified line (suspends it from collection), or veto it within the monthly allowance. */
  app.post('/v1/billing/ledger/:id/challenge', async (req, reply) => {
    const p = requireUser(req, 'admin');
    const { id } = req.params as { id: string };
    const body = parse(LedgerChallengeRequest, req.body);
    const ctx = ctxOf(req, p);
    const head = await withTenant(ctx, (tx) => tx.query(`select organization_id from app.resolution_ledger where id::text = $1 and supersedes is null`, [id]));
    if (!head.rows[0]) throw notFound('Ledger line');
    return idempotent(req, reply, ctx, head.rows[0].organization_id, () => withTenant(ctx, async (tx) => {
      await tx.query('select pg_advisory_xact_lock(hashtext($1))', [`ledger:${ctx.tenantId}`]);
      const prev = await latest(tx, id);
      if (prev.kind !== 'verified' || Number(prev.price_usd) === 0) throw unprocessable('not_billable', 'Only a billed verified resolution can be challenged; contained and assisted lines are free');
      if (prev.dispute_state !== 'none' || !['provisional', 'finalised'].includes(prev.status)) throw conflict('This line has already been challenged');
      let row;
      if (body.veto) {
        const claimed = (await tx.query(`select created_at from app.resolution_ledger where id = $1`, [id])).rows[0].created_at;
        const from = monthStart(new Date(claimed));
        // The allowance is the tenant's, whatever organisations this request is narrowed to. The lock above
        // serialises vetoes, so this separate read sees every earlier one.
        const wide = await billingCtx(ctx.tenantId);
        const allowance = await withTenant(wide, (wtx) => vetoAllowance(wtx, from, new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1))));
        if (allowance.used >= allowance.allowed)
          throw unprocessable('veto_allowance_used', `This month's veto allowance (${allowance.allowed}) is used. Challenge with a reason instead; it is reviewed against the evidence.`);
        row = await append(tx, ctx, prev, { status: 'adjusted', price: 0, dispute: 'vetoed', reason: body.reason });
      } else {
        row = await append(tx, ctx, prev, { status: 'disputed', dispute: 'challenged', reason: body.reason });
      }
      await audit(tx, ctx, { organizationId: prev.organization_id, action: body.veto ? 'ledger.line_vetoed' : 'ledger.line_challenged', objectType: 'resolution_ledger',
        objectId: id, before: { status: prev.status, dispute: prev.dispute_state }, after: { status: row.status, dispute: row.dispute_state }, reason: body.reason });
      log.info({ tenant_id: ctx.tenantId, organization_id: prev.organization_id, trace_id: ctx.traceId, veto: body.veto }, 'ledger line challenged');
      return { body: lineDto({ ...row, claimed_at: (await tx.query(`select created_at from app.resolution_ledger where id = $1`, [id])).rows[0].created_at }) };
    }));
  });
}
