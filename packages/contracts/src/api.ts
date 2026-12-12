/**
 * API request schemas shared by the platform and the apps (CLAUDE.md rule 4: contracts first).
 * Older routes still declare their schemas next to the route; new routes declare them here.
 */
import { z } from 'zod';

// ── svc-config: versioned admin configuration ───────────────────────────────────────────────────────

/** Every kind of object the admin console versions. */
export const CONFIG_KINDS = [
  'orgs', 'roles', 'skills', 'calendars', 'slaPolicies', 'queues', 'lifecycles', 'dispositionSets', 'customFields',
  'webChat', 'whatsapp', 'email', 'aiAgents', 'tools', 'handover', 'guardrails', 'languages', 'articles', 'workflows',
] as const;
export type ConfigKind = (typeof CONFIG_KINDS)[number];

/** Kinds whose published version the platform acts on (projected onto its operational tables). */
export const PROJECTED_KINDS = ['orgs', 'skills', 'calendars', 'slaPolicies', 'queues', 'dispositionSets', 'webChat', 'aiAgents', 'articles'] as const satisfies readonly ConfigKind[];

/**
 * AI model routes (ai_agent.model_route). Balanced is the default; premium, the most capable and most expensive,
 * runs only where an admin chooses it. gw-llm maps each route to a model.
 */
export const MODEL_ROUTES = ['economy', 'balanced', 'premium'] as const;
export type ModelRoute = (typeof MODEL_ROUTES)[number];
export const DEFAULT_MODEL_ROUTE: ModelRoute = 'balanced';

export const FieldChangeSchema = z.object({ field: z.string().max(200), before: z.string().max(4000), after: z.string().max(4000) });

const Payload = z.record(z.unknown()).refine((p) => JSON.stringify(p).length <= 256_000, 'Configuration object is too large');

/** Save a draft, or publish (with the edited object, or the current draft when payload is omitted). */
export const ConfigWriteRequest = z.object({
  payload: Payload.optional(),
  changes: z.array(FieldChangeSchema).max(500).default([]),
  note: z.string().max(500).optional(),
  /** Audit action for a publish, e.g. config.published or knowledge.published. */
  action: z.string().regex(/^[a-z_]+\.[a-z_]+$/).max(60).optional(),
  /**
   * The object as the console showed it before this edit, sent only for objects that have no version
   * history yet (imported from the running configuration). It is stored as version 1.
   */
  baseline: Payload.optional(),
});
export type ConfigWriteRequest = z.infer<typeof ConfigWriteRequest>;


// ── svc-identity: invitations ───────────────────────────────────────────────────────────────────────

/** POST /v1/me/mfa/confirm: the first code from the authenticator app switches two-factor sign-in on. */
export const MfaConfirmRequest = z.object({ code: z.string().regex(/^\d{6}$/) });
export type MfaConfirmRequest = z.infer<typeof MfaConfirmRequest>;
/** POST /v1/me/mfa/setup: refused with 409 once two-factor is on. */
export const MfaSetupResponse = z.object({ secret: z.string(), otpauthUrl: z.string() });
export type MfaSetupResponse = z.infer<typeof MfaSetupResponse>;

export const AcceptInviteRequest = z.object({
  token: z.string().min(20).max(200),
  password: z.string().min(12, 'Use at least 12 characters').max(200),
});

// ── svc-billing: Resolution Ledger ──────────────────────────────────────────────────────────────────

export const LedgerChallengeRequest = z.object({
  reason: z.string().min(3).max(1000),
  /** Use the bounded no-questions veto (Part 21 §21.5.3) instead of an evidence-based challenge. */
  veto: z.boolean().default(false),
});
