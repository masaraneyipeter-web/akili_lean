# ADR-017 — Lean single deployable for the first paying customers

**Status:** Accepted · **Date:** 2026-12-09 · **Decided by:** Peter

## Context

The blueprint's recommended architecture (Part XXIII) is 37 services on self-managed k3s, with NATS, Valkey, ClickHouse, Keycloak, SigNoz and Langfuse self-hosted. Part XX §20.12.2 prices the honest floor for the first paying customer at **$1,139/month fixed** before any usage, and the build at 54 engineer-months.

The immediate goal is narrower: serve **at least five paying, digital-first customers** (web chat, WhatsApp, email — no voice) at the lowest responsible cost. Part XX §20.12.3 itself says the first ten customers should be digital-first SMEs needing no `za-1` cell, no satellite and no GPU.

Part XXIII §23.4.5 rejects a monolith for four reasons. At five digital-only customers, three of them do not yet bite:

1. *SLO spread* — the 99.99% services (`gw-voice`, voice-path routing) are voice-driven; voice is not in scope.
2. *Fail-closed asymmetry in one process* — handled in-process instead: guardrail and audit are synchronous calls whose failure aborts the action (fail closed), while channel delivery and AI degrade to human routing (degrade open). The asymmetry is per call path, not per process.
3. *Language split* — no LiveKit/speech in scope; the AI loop runs on provider HTTP APIs, which TypeScript calls as well as Python.
4. *Promotion path* — preserved by keeping module boundaries equal to the canonical service boundaries (below).

## Decision

Build **one deployable**, `services/platform`, in TypeScript on Node 22, against **one Postgres 17 (+pgvector)**, deployed with Docker Compose on a single small VPS with off-box backups to Cloudflare R2.

**Kept exactly as the blueprint binds them (non-negotiable, unchanged):**

- `tenant_id` + `organization_id` on every domain row, RLS **forced** on both, context set **inside the transaction** (`set_config(..., true)`), a generated cross-tenant and cross-organisation isolation test for every table (G6).
- Canonical names (Part 0 §0.5) for every module: code lives in `services/platform/src/modules/<canonical-service-name>/`. No module reads another module's tables directly; cross-module calls go through that module's exported functions.
- Event taxonomy (Part 0 §0.7): four-segment past-tense types, CloudEvents attributes, **transactional outbox**; consumers idempotent on event id. CI rejects near-miss collisions.
- AI behaviour contract (Part 0 §0.10) in full: disclosure ledger, tiered typed tools, grounded-or-silent, explicit escalation, compliance pre-emption, prompts as versioned artefacts in the `svc-aiops` module, model calls only through the `gw-llm` module with per-call attribution and per-tenant budgets.
- `svc-audit` append-only with a hash chain; the Resolution Ledger append-only.
- Server-side masking; REST under `/v1`, idempotency keys on mutations, paginated lists, typed errors.

**Substituted for now, each with its promotion trigger:**

| Blueprint | Lean substitute | Promote when |
|---|---|---|
| 37 deployables on k3s, Helm, ArgoCD | 1 deployable, Docker Compose, Caddy for TLS | > ~25 customers, a voice SKU, or a 99.9% contractual SLA |
| NestJS 11 per service | Fastify 5 with plain modules (NestJS's value is consistency across many services; with one service it is overhead) | Splitting the first service out |
| NATS JetStream | Postgres outbox + in-process dispatcher (`LISTEN/NOTIFY`) | A second deployable needs the events |
| Valkey + BullMQ/taskiq | Postgres-backed jobs (`FOR UPDATE SKIP LOCKED`) | Job throughput > ~50/s |
| ClickHouse + `job-ingest` | Postgres aggregate queries and materialised views | Fact tables > ~50M rows |
| Keycloak | In-app identity (`svc-identity`): scrypt passwords, TOTP MFA, short-lived signed tokens | First tenant needing SSO/SCIM |
| Envoy `api-gateway` | Fastify edge hooks (auth, tenant resolution, rate limit) behind Caddy | Splitting services |
| Python AI services | TypeScript modules calling provider HTTP APIs | Self-hosted models or speech |
| SigNoz, Langfuse, GlitchTip | Structured JSON logs, `/healthz` `/readyz`, an `llm_call` table for AI traces, free-tier error tracking | > 5 customers or the first SLO dispute |
| Multiple cells | One `eu-1`-equivalent host | First customer with a residency requirement (contract-triggered, per Part 0) |

**Uptime commitment while on this footprint: 99.5% monthly**, stated in contracts. Part 0 §0.11's 99.9% platform commitment applies only after promotion to the multi-node footprint.

## Consequences

- Fixed infrastructure is roughly **$25–50/month** instead of $1,139/month. Usage (LLM tokens, Meta template messages, email sends) is passed through.
- One process means one deploy risk surface. Mitigated by a staging environment on the same host, forward-only migrations and daily restore tests.
- The voice plane, WFM, QA, gamification and campaigns remain out of scope exactly as Part XV defers them.
- The kit's agent roster, packet plan and hooks (`docs/kit/claude-config/`) assume 37 services and are **archived, not active**. `CLAUDE.md` at the repository root is rewritten for this footprint and points back here.
- Revisit this ADR at the first trigger in the table above, or at ten customers, whichever comes first.
