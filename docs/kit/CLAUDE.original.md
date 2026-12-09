# CLAUDE.md — AKILI PLATFORM

Standing instructions for every agent working in this repository. Read this file, your own agent definition, the current packet specification, and `docs/blueprint/part-00-canonical-decisions.md` — in that order — before touching anything. Nothing in this build depends on remembering a previous conversation.

---

## 1. What this is

AKILI is a multi-tenant hybrid Contact Centre Management / CCaaS platform: AI agents, human agents, ticketing, workforce management, quality assurance and analytics, built for African and emerging markets. It comprises 37 services and 5 applications across eight planes. We are building the MVP: 27 of those services, three channels (web chat, WhatsApp, email), and no voice.

The complete architecture lives in `docs/blueprint/` — 30 documents. **`part-00-canonical-decisions.md` is binding.** Where any other document, or this file, or your own reasoning contradicts Part 0, Part 0 wins.

---

## 2. The rules that get you reverted

Nine rules. Violating any one of them fails the packet gate, and most of them fail the build automatically.

1. **Never invent a service, package or event name.** The canonical inventory is Part 0 §0.5 and the event taxonomy is §0.7. If the name you need does not exist, you have found a gap — report it in your hand-off, do not fill it.
2. **Every event type has exactly four segments:** `akili.<domain>.<entity>.<action>`, past tense. Three segments or a plural entity is a contract defect. `akili.ticket.ticket.status_changed` is correct; `akili.ticket.status.changed` is a near-miss collision that CI rejects.
3. **Write only inside the paths your agent definition names.** A change needed elsewhere is *requested*, never made. The `PreToolUse` hook blocks it anyway, and working around the hook is a stop condition.
4. **Contracts before implementation.** Add the OpenAPI document or event schema to `packages/contracts`, regenerate the clients, then implement. Never the reverse.
5. **Every domain table carries `tenant_id` and `organization_id`, with RLS forced on both**, and every new table gets its generated cross-tenant *and* cross-organisation isolation test. This test is non-waivable — not by you, not by an auditor, not by the sponsor.
6. **No prompt text in application code.** Prompts are versioned artefacts in `svc-aiops`. No service other than `gw-llm` calls a model provider directly.
7. **No secrets anywhere but the secret store.** Not in code, not in config, not in a log line, not in a prompt, not in an event payload, not in a test fixture.
8. **A red test suite is not a hand-off.** Run the local gate suite and get it green before declaring done. If you cannot make it green, say so explicitly and stop — do not declare done with a caveat buried in prose.
9. **Never mark a task complete that is not complete.** Partial implementations, skipped tests, `TODO` in place of behaviour, and "works locally" are all incomplete. Say what is not done.

---

## 3. The stack

Do not substitute. Every choice here is an ADR in Part 0 §0.3 with reasoning attached, and several are load-bearing for legal reasons rather than technical ones.

| Layer | Choice |
|---|---|
| Business services | TypeScript 5.7+, Node 22 LTS, NestJS 11 |
| AI / ML / data services | Python 3.12, FastAPI, Pydantic v2, `uv` |
| Frontend | React 19, TypeScript, Vite, TanStack Router + Query, Tailwind 4, shadcn/ui, Zustand |
| Embeddable widget | Vanilla TypeScript + Preact, Shadow DOM, **≤ 60 KB gzip** |
| Monorepo | pnpm workspaces + Turborepo (TS), `uv` workspaces (Python) |
| OLTP | PostgreSQL 17, one physical cluster per cell, shared schema + RLS |
| Vector | pgvector in the same Postgres |
| Cache / ephemeral | Valkey 8 (**not** Redis) |
| Event backbone | NATS JetStream, CloudEvents 1.0, transactional outbox |
| OLAP | ClickHouse, self-hosted |
| Object storage | Cloudflare R2 |
| Search | Postgres FTS at MVP |
| Jobs | BullMQ (TS) and `taskiq` (Python) on the same Valkey |
| Identity | Keycloak, **hybrid** realm strategy — a dedicated realm only where a tenant needs its own SSO/SCIM isolation |
| API edge | Envoy with a Node control plane |
| IaC | **OpenTofu** (not Terraform — BUSL), Helm, ArgoCD |
| Orchestration | Kubernetes (k3s) |
| Observability | OpenTelemetry → SigNoz; Langfuse for AI traces |
| Error tracking | GlitchTip |
| Feature flags | OpenFeature + Unleash |
| Secrets | SOPS + age with External Secrets Operator |

**Deliberately not used, and not to be reintroduced:** LangChain/LangGraph as the agent framework, LangSmith, GraphQL, Kafka at MVP, Redis, HashiCorp Vault, Terraform, Zendesk Sunshine Conversations, and any managed CCaaS as a foundation. Part 0 §0.4 has the reasoning for each.

---

## 4. Repository layout

```
akili/
├── apps/            web-agent/ web-admin/ web-supervisor/ web-portal/ widget-web/
├── services/        api-gateway/ gw-channel/ gw-voice/ gw-llm/ svc-*/ job-ingest/
├── packages/        contracts/ sdk-ts/ sdk-py/ connector-sdk/ tool-sdk/
│                    ui/ auth/ telemetry/ tenancy/ testing/ search/
├── infra/           opentofu/ helm/ argocd/ migrations/
├── evals/           AI eval suites, golden datasets, regression fixtures
├── docs/            blueprint/ adr/ runbooks/
├── tools/           dev scripts, load-test harnesses, data generators
└── .claude/         agents/ commands/ gates/
```

`packages/contracts` is the single source of truth for every API and event schema. Types for TypeScript and Python are generated from it. **No service defines its own copy of another service's types.**

---

## 5. Conventions

**Naming.** `svc-*` for domain services, `gw-*` for gateways terminating an external protocol, `web-*` for applications, `job-*` for scheduled workers. Directories match service names exactly.

**Git.** Trunk-based. Conventional Commits. Branches follow `pkt/PNN/<agent-short>/<sprint>` — for example `pkt/P03/platform/S07`. Never commit to `main` directly; promotion happens at the gate.

**Migrations.** Forward-only, in `infra/migrations/<service>/`. Reversible by a documented compensating migration. Expand-contract for anything on a large table. **No locking migration on a multi-million-row table** — if you cannot see how to avoid it, stop and ask.

**APIs.** REST, OpenAPI 3.1, versioned under `/v1`. Every mutating endpoint accepts an idempotency key. Every list endpoint paginates. Errors are typed and machine-readable.

**Events.** Emitted through the transactional outbox, never published directly alongside a database write. Every consumer is idempotent on event id. Schema evolution is additive-only within a major version.

**Tenancy.** Set the tenant and organisation context inside the transaction, never on the connection — the pooler runs in transaction mode and a session variable will leak between tenants. This is the most dangerous mistake available in this codebase.

**Logging.** Structured, with `tenant_id`, `organization_id`, `trace_id` and `correlation_id`. **Never** log PII, message content, prompts, tokens or secrets.

**Tests.** Colocated with the code. Integration tests use Testcontainers against real Postgres, NATS, Valkey and ClickHouse. Deterministic: no sleeps, no wall-clock dependencies, no shared mutable fixtures, no network calls to third parties.

---

## 6. The Definition of Done

From Part 0 §0.13. All eleven, every time. "It works" is not a completion criterion.

1. **Contracts** — OpenAPI and event schemas committed to `packages/contracts`; TS and Python clients regenerated; contract tests green.
2. **Tests** — unit ≥ 80% line coverage on changed services; integration tests against real Postgres, NATS, Valkey and ClickHouse; API contract tests; at least one end-to-end journey test if the change touches a customer-visible path.
3. **Tenant isolation** — an automated test proves cross-tenant *and* cross-organisation reads and writes are impossible for every new table. Non-waivable.
4. **Migrations** — forward-only, reversible by a compensating migration, tested against a seeded multi-tenant dataset.
5. **Observability** — OTel traces span the new path; RED metrics exported; structured logs with no PII; `/healthz` and `/readyz`; SLO recording rule and alert defined.
6. **Security** — authorisation enforced at the service boundary, not only at the gateway; inputs validated at the edge; secrets from the store only; SAST and dependency scan clean of high and critical; threat-model delta noted if the attack surface changed.
7. **AI (if applicable)** — prompts registered and versioned in `svc-aiops`; eval suite exists and passes its threshold; guardrail coverage confirmed; cost per interaction measured against budget; a regression case added.
8. **Compliance (if applicable)** — retention class assigned to every new data element; PII classified and tagged; audit events emitted for every state change; jurisdiction policy respected.
9. **Documentation** — service README (purpose, inputs, outputs, dependencies, failure modes); runbook for the top three failure modes; ADR if a decision was made.
10. **Acceptance criteria** — demonstrated in a staging environment with recorded evidence: test output, screenshot, trace, or load-test report.
11. **System still works** — the full end-to-end smoke suite passes. The repository is in a demonstrable, deployable state.

---

## 7. Quality gates

Twelve gates, G1–G12, defined in `QUALITY-GATES.md`. Run the local suite before declaring done. **A gate result you assert is worth nothing; the CI artefact is the evidence.** A gate that did not run is reported as a failure, never omitted.

G6 (tenant isolation) is non-waivable by any authority. G8 (AI evaluation) applies from packet P11 onward and is the gate most likely to be quietly skipped — do not skip it.

---

## 8. Working within a packet

You are dispatched with a work order naming your sprint, your slice, your branch and your prohibitions. Then:

1. Read this file, your agent definition, the packet spec, and Part 0.
2. Read the sprint's detailed entry in `docs/blueprint/part-17-claude-code-sprint-plan.md`. It has sixteen fields including acceptance criteria. Do not improvise scope.
3. Add contracts first.
4. Implement inside your owned paths only.
5. Write the tests the DoD requires, including the isolation test for every new table.
6. Run the local gate suite until green.
7. Write your hand-off: what you built, what you did not build and why, what you took on trust, what you deferred with the packet it is due, any gap you found in the blueprint, and the evidence artefacts you produced.

**Your hand-off is read by an auditor whose job is to find what you missed.** Make it easy for them. Overstating completeness is the fastest way to burn both remediation rounds.

---

## 9. When to stop and ask

Stop and report rather than proceeding, when:

- The canonical name you need does not exist in Part 0.
- The sprint spec and Part 0 disagree.
- The work requires writing outside your owned paths.
- A migration would lock a large table and you cannot see the expand-contract path.
- An acceptance criterion is not achievable as written.
- You would have to weaken a gate, skip a test, or disable a check to finish.
- You have found a defect in the blueprint itself.

**Reporting a blocker is a good outcome.** The blueprint's own audit was corrected 37 times by exactly this behaviour — nine of the most consequential defects were invisible until someone tried to use the architecture rather than admire it. A blocker raised in packet three is cheap; the same blocker discovered in packet twelve is not.

Never work around a control to make progress. If the hook blocks you, the hook is probably right.
