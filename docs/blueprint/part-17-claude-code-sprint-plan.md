# PART XVII — DETAILED CLAUDE CODE SPRINT PLAN

**Status:** Build instruction. Subordinate to **Part 0** (binding) and to **Part XVI** (phase structure, stages, gates, calendar). Where this file appears to contradict Part 0, Part 0 wins and this file is corrected (§0.15 R5). Where it appears to contradict Part XVI, the contradiction is named explicitly in §17.7 rather than left implicit.

**Scope:** 59 sprints covering the 5 apps and 37 services of §0.5, from an empty repository to Production Entry and the Stage 5 operations modules. Annex A's T1–T14 ticketing sprints are integrated at their dependency-correct positions and retain their original labels.

---

## 17.1 How to use this plan

### 17.1.1 What a sprint is

| Convention | Ruling |
|---|---|
| **Sprint length** | **Two weeks nominal.** Sprints whose scope is irreducible are declared as 4-week or 6-week (and one 8-week) sprints in the index. A two-week box that cannot contain `svc-routing` is not a plan, it is a wish. The nominal fortnight is the *review cadence*: every sprint, regardless of declared duration, is reviewed against §0.13 at each fortnight boundary and a sprint that misses is extended, never partially accepted. |
| **Pod** | A sprint is executed by a **pod** of 1–3 engineers plus Claude Code, with the CTO as contract reviewer. Pod size is stated per sprint. Multiple sprints run concurrently where the dependency graph permits — §17.4 states how many at 3, 5 and 8 engineers. |
| **Sprint numbering** | Global, sequential, `S01`–`S59`. Numbers are **stable identifiers** and are never reused or renumbered. A sprint that implements an Annex A ticketing sprint carries its original label in parentheses, e.g. `S21 (A-T1)`. |
| **Stage / phase** | Every sprint is mapped to a **Part XVI stage (0–5) and phase (P02–P20)**. Part XVI's stage numbering is authoritative. Where the source brief's thematic grouping and Part XVI's stage grouping differ — notably on whether ticketing precedes or follows the AI loop — Part XVI's ordering is used and the reason is recorded in §17.7.4. |
| **Definition of Done** | **A sprint is not complete until all eleven points of §0.13 are met.** This is not restated in each entry; it is assumed in every one. Each sprint additionally carries a *sprint-specific* Definition of Done, which is in addition to, never instead of, the eleven. A failing quality gate blocks the sprint. It is not deferred, not waived at pod level, and not carried as debt (see §17.6.9). |
| **Claude Code working session** | One sprint maps to **one long-running Claude Code working session per pod**, with a fixed reading list (§17.6.1), a fixed contract-first order of work (§17.6.4), and a single reviewable output: a trunk-merged, deployed, demonstrable increment. A sprint that spans more than one session resumes from the sprint entry in this file, not from conversation memory. |
| **Mandatory reading before any sprint** | **Part 0 in full**, plus the domain part(s) named in the sprint entry, plus Part XVIII §18.2 (test levels) and §18.13 (gates), plus Part XII's named section(s). Reading Part 0 is not optional and not summarisable: the service inventory, the event taxonomy, the tool tiers, the language tiers and the SLO table are the specification. |

### 17.1.2 Dependency notation

| Notation | Meaning |
|---|---|
| `S07 {token introspection}` | **Hard dependency.** Sprint S07 must have met §0.13 before this sprint starts, and the specific artefact needed is named in braces. Starting without it produces rework, not delay. |
| `[S20] {admin surface}` | **Soft dependency.** Preferred but substitutable — the sprint can proceed with a seeded fixture, a CLI or a stub, and the real dependency is wired later. Every soft dependency states its substitute. |
| `‖ S17, S18` | **May run concurrently** with these sprints; no ordering constraint in either direction. |
| `⊣ S13` | **Blocks** S13 — i.e. S13 cannot start until this sprint completes. Used only where the blocking relationship is non-obvious from the forward dependency. |
| **CP** | On the **critical path** to first revenue as defined in Part XVI §16.5. `CP=Y` sprints may not be reordered or parallelised away; `CP=N` sprints exist to absorb capacity and are the first candidates for deferral under pressure. |

### 17.1.3 Workstream tags

| Tag | Workstream | Owns |
|---|---|---|
| **FND** | Foundation & platform substrate | Contracts, tenancy, event backbone, identity, config, audit, gateway |
| **INF** | Infrastructure, deployment, observability | Cells, GitOps, secrets, OTel/SigNoz, DR |
| **CORE** | Core domain | `svc-customer`, `svc-conversation` |
| **WORK** | Work distribution | Work item, `svc-routing`, `svc-presence`, `svc-realtime`, handover |
| **CHAN** | Channels | `gw-channel`, Connector SDK, connectors, `svc-email`, `svc-campaign` |
| **DESK** | Front-end applications | `web-agent`, `web-admin`, `web-supervisor`, `web-portal`, `widget-web`, `packages/ui` |
| **TKT** | Ticketing & deferred work | `svc-ticket`, `svc-sla`, `svc-workflow` |
| **AI** | AI plane | `gw-llm`, `svc-ai-orchestrator`, `svc-rag`, `svc-speech`, `svc-language`, `svc-guardrail`, `svc-agent-assist`, `svc-aiops`, `svc-knowledge` |
| **VOICE** | Voice plane | `svc-telephony`, `gw-voice`, `svc-recording`, `svc-transcript` |
| **DATA** | Analytics & billing | `svc-analytics`, `job-ingest`, `svc-billing` |
| **OPS** | Operations services | `svc-wfm`, `svc-qa`, `svc-gamification`, `svc-notify`, `svc-integration` |
| **SEC** | Security & compliance | `svc-compliance`, hardening, pen test, evidence |
| **HRD** | Hardening, gates, launch | Load, soak, chaos, gate evidence, pilot, GA |

### 17.1.4 Rules that apply to every sprint without restatement

1. **Contracts first.** Nothing is implemented before its OpenAPI operation and event schema exist in `packages/contracts` and the clients are regenerated (§0.13.1, §16.2 S1).
2. **No new table without `tenant_id`, `organization_id`, an RLS policy on both keys and a generated isolation test** (§0.6, §0.13.3, §16.2 S2). Non-waivable.
3. **No event emitted outside the transactional outbox** (§0.3, §16.2 S3).
4. **No service declared done without traces, RED metrics, structured logs, `/healthz`, `/readyz`, an SLO recording rule and an alert** (§0.2.10, §0.13.5, §16.2 S4).
5. **No invented names.** Service, app, package, event-domain and event-type names come from Part 0 only (§17.6.3).
6. **Every partitionable table listed in §0.3 gets `pg_partman` time-partitioning in the sprint that creates it**, not later.
7. **Retention class and PII classification assigned to every new data element** in the sprint that creates it (§0.13.8).
8. **The full smoke suite passes at every sprint boundary.** The system is demonstrable and deployable at all times (§0.13.11).

---

## 17.2 Sprint index

Duration is **pod-weeks**: the elapsed time for the stated pod, not team elapsed time. `C` = service created, `M` = modified.

| # | Sprint | WS | Stage · Phase | Dur | Pod | Services | Hard deps | CP |
|---|---|---|---|---|---|---|---|---|
| **S01** | Repository, monorepo tooling and the CI skeleton | INF | 0 · P02 | 2w | 2 | — (repo, `tools/`) | — | Y |
| **S02** | `packages/contracts`, codegen and the contract-test harness | FND | 0 · P02 | 2w | 2 | C `packages/contracts`, `sdk-ts`, `sdk-py` | S01 | Y |
| **S03** | The observability spine | INF | 0 · P03 | 2w | 1 | C `packages/telemetry` | S01 | Y |
| **S04** | Cell bootstrap and the first deployable environment | INF | 0 · P04 | 4w | 1–2 | — (`infra/`) | S01, S03 | Y |
| **S05** | `packages/tenancy`, RLS and the isolation test harness | FND | 0 · P03 | 4w | 2 | C `packages/tenancy`, `packages/testing` | S02, S04 | Y |
| **S06** | The event backbone and the transactional outbox | FND | 0 · P03 | 2w | 2 | M `packages/contracts` (envelope), C outbox library | S02, S04, S05 | Y |
| **S07** | `svc-identity` and Keycloak | FND | 0 · P03 | 4w | 2 | C `svc-identity`, `packages/auth` | S05, S06 | Y |
| **S08** | `svc-config` and `svc-audit` | FND | 0 · P03 | 6w | 2 | C `svc-config`, `svc-audit` | S06, S07 | Y |
| **S09** | `api-gateway` | FND | 0 · P03 | 4w | 2 | C `api-gateway` | S07, S08 | Y |
| **S10** | The analytics spine: ClickHouse, `job-ingest`, reconciliation | DATA | 0 · P05 | 4w | 2 | C `job-ingest`, `svc-analytics` (registry only) | S04, S06 | Y |
| **S11** | `svc-customer` | CORE | 1 · P06 | 4w | 2 | C `svc-customer` | S08, S09 | Y |
| **S12** | `svc-conversation` | CORE | 1 · P06 | 4w | 2 | C `svc-conversation` | S08, S09 | Y |
| **S13** | The Universal Work Item and `svc-routing` | WORK | 1 · P08 | 6w | 2 | C `svc-routing` | S08, S12 | Y |
| **S14** | `svc-presence` and `svc-realtime` | WORK | 1 · P06/P08 | 6w | 2 | C `svc-presence`, `svc-realtime` | S09, S13 | Y |
| **S15** | The `web-agent` shell that can receive and handle a work item | DESK | 1 · P09 | 4w | 2 | C `web-agent`, `packages/ui` | S14 | Y |
| **S16** | `gw-channel`, the Connector SDK and the web chat connector | CHAN | 2 · P07 | 6w | 2 | C `gw-channel`, `packages/connector-sdk` | S12, S13 | Y |
| **S17** | `widget-web` | CHAN·DESK | 2 · P07 | 4w | 1–2 | C `widget-web` | S16 | N |
| **S18** | The WhatsApp connector | CHAN | 2 · P07 | 2w | 1 | M `gw-channel` | S16 | Y |
| **S19** | The `web-agent` omnichannel workspace | DESK | 2 · P09 | 6w | 2 | M `web-agent` | S15, S16 | Y |
| **S20** | `web-admin` and `web-supervisor` MVP consoles | DESK | 2 · P09 | 4w | 2 | C `web-admin`, `web-supervisor` | S08, S15 | N |
| **S21** | **(A-T1)** Ticket domain foundation | TKT | 2 · P10 | 4w | 2 | C `svc-ticket` | S06, S08 | Y |
| **S22** | **(A-T2, A-T3)** Ticket lifecycle and ticket routing | TKT | 2 · P10 | 4w | 2 | M `svc-ticket`, `svc-routing` | S13, S14, S21 | Y |
| **S23** | **(A-T4)** `svc-sla` and the durability proof | TKT | 2 · P10 | 4w | 2 | C `svc-sla` | S22 | Y |
| **S24** | **(A-T5)** Ticketing in the agent workspace | TKT·DESK | 2 · P10 | 4w | 2 | M `web-agent`, `svc-ticket` | S19, S23 | Y |
| **S25** | **(A-T6)** Omnichannel ticket creation — digital source paths | TKT | 2 · P10 | 2w | 2 | M `svc-ticket`, `svc-conversation`, `gw-channel` | S16, S24 | Y |
| **S26** | `svc-language`: tier registry, detection and phrase banks | AI | 2 · P11 | 4w | 1–2 | C `svc-language` | S08, S13 | Y |
| **S27** | Human handover proven on every enabled channel | WORK | 2 · P11 | 2w | 2 | M `svc-routing`, `svc-conversation`, `web-agent` | S19, S25, S26 | Y |
| **S28** | The AI platform layer: `gw-llm` and `svc-aiops` | AI | 3 · P12 | 6w | 2 | C `gw-llm`, `svc-aiops` | S08, S10, S26 | Y |
| **S29** | `svc-guardrail` | AI | 3 · P12 | 4w | 1–2 | C `svc-guardrail` | S28 | Y |
| **S30** | `svc-knowledge` and `svc-rag` | AI | 3 · P12 | 6w | 2 | C `svc-knowledge`, `svc-rag` | S28 | Y |
| **S31** | `svc-ai-orchestrator`, `packages/tool-sdk`, disclosure and AI-to-human handover | AI | 3 · P12 | 8w | 2 | C `svc-ai-orchestrator`, `packages/tool-sdk` | S27, S28, S29, S30 | Y |
| **S32** | The Resolution Ledger and `svc-billing` metering | DATA | 3 · P12 | 6w | 2 | C `svc-billing` | S10, S31 | Y |
| **S33** | **(A-T7)** Ticket AI intelligence | TKT·AI | 3 · P12 | 4w | 2 | M `svc-ticket`, `svc-ai-orchestrator` | S25, S31 | N |
| **S34** | **(A-T8)** `svc-workflow` | TKT | 3 · P12 | 4w | 2 | C `svc-workflow` | S23, S33 | N |
| **S35** | `svc-notify` | OPS | 3 · P12 | 2w | 1 | C `svc-notify` | S08, S16 | Y |
| **S36** | **(A-T9)** Escalations, merge, split and typed links | TKT | 3 · P12 | 4w | 2 | M `svc-ticket` | S34, S35 | N |
| **S37** | **(A-T10)** Ticket analytics | TKT·DATA | 3 · P12 | 2w | 1–2 | M `svc-analytics`, `job-ingest` | S10, S36 | N |
| **S38** | `svc-email` | CHAN | 3 · P13 | 4w | 1 | C `svc-email` | S12, S16 | N |
| **S39** | `svc-agent-assist` | AI | 3 · P12 | 4w | 1–2 | C `svc-agent-assist` | S30, S31 | N |
| **S40** | Security hardening, `svc-compliance` core and the external pen test | SEC | 3 · P14 | 4w | 2 | C `svc-compliance` | S09, S31, S32 | Y |
| **S41** | Gate-3 evidence assembly | HRD | 3 · P15 | 4w | 2–3 | all | S40 | Y |
| **S42** | Pilot enablement and hypercare | HRD | 3 · P16 | 4w | 2 | all | S41 | Y |
| **S43** | `svc-telephony` and the carrier abstraction layer | VOICE | 4 · P17 | 6w | 2 | C `svc-telephony` | S08, S10 | N |
| **S44** | `gw-voice` and the SIP edge | VOICE | 4 · P17 | 6w | 2 | C `gw-voice` | S13, S43 | N |
| **S45** | The softphone and WebRTC website calling | DESK·VOICE | 4 · P17 | 4w | 2 | M `web-agent`, `widget-web` | S17, S19, S44 | N |
| **S46** | `svc-recording` and `svc-transcript` | VOICE | 4 · P17 | 6w | 2 | C `svc-recording`, `svc-transcript` | S44 | N |
| **S47** | `svc-speech`: the multi-vendor router | AI | 4 · P17 | 4w | 2 | C `svc-speech` | S26, S28, S46 | N |
| **S48** | The AI voice agent, the TTFAB budget and the `ke-1`/`ng-1` satellites | AI·INF | 4 · P17 | 8w | 2–3 | M `svc-ai-orchestrator`, `svc-speech`, `gw-voice` | S31, S47 | N |
| **S49** | `svc-campaign` and outbound | CHAN | 4 · P17 | 4w | 2 | C `svc-campaign` | S35, S40, S44 | N |
| **S50** | `svc-analytics` build-out and the report engine | DATA | 5 · P05 | 6w | 2 | M `svc-analytics` | S10, S37 | N |
| **S51** | `svc-billing` build-out: rating, entitlements, invoicing, price books | DATA | 5 | 4w | 2 | M `svc-billing` | S32 | N |
| **S52** | `svc-compliance` build-out | SEC | 5 | 6w | 2 | M `svc-compliance` | S40 | N |
| **S53** | `svc-integration` | OPS | 5 | 4w | 2 | C `svc-integration` | S08, S11 | N |
| **S54** | `svc-wfm` **(incl. A-T12)** | OPS | 5 · P19 | 8w | 2 | C `svc-wfm` | S14, S37, S50 | N |
| **S55** | `svc-qa` **(incl. A-T11)** and `svc-gamification` | OPS | 5 · P20 | 8w | 2 | C `svc-qa`, `svc-gamification` | S46, S50, S54 | N |
| **S56** | `web-supervisor` and `web-admin` build-out | DESK | 5 | 6w | 2 | M `web-supervisor`, `web-admin` | S50, S54 | N |
| **S57** | `web-portal` **(incl. A-T13)** | DESK | 5 | 4w | 2 | C `web-portal` | S30, S35, S36 | N |
| **S58** | Production hardening campaign **(incl. A-T14)** | HRD | 6 · P18 | 6w | 3 | all | S49, S52, S55 | Y |
| **S59** | The `za-1` cell, the DR drill programme and Production Entry | INF·HRD | 6 · P18 | 6w | 2–3 | all | S58 | Y |

**Totals:** 59 sprints · 266 pod-weeks · 37 services and 5 apps created, all shared packages of §0.12 created. §17.7 reconciles this against Part XIV's 246 engineer-months and states where the two disagree.

**On the count.** The drafting target was 45–55 sprints and the honest number is 59. The overshoot is accounted for exactly: Annex A's T1–T14 are preserved as distinct sprints rather than merged (T2 and T3 are the only pair combined, and only because they are sequential work on the same entity by the same pod), and the 37-service inventory does not compress further without producing sprints whose scope is ambiguous — which would defeat this document's purpose. Merges that *were* made because the concerns are genuinely one concern: `svc-config` with `svc-audit`; `svc-presence` with `svc-realtime`; `gw-channel` with the Connector SDK and the web chat connector that proves it; `web-admin` with `web-supervisor` at MVP; `gw-llm` with `svc-aiops`; `svc-knowledge` with `svc-rag`; `svc-recording` with `svc-transcript`; `svc-qa` with `svc-gamification`; the softphone with WebRTC website calling; and the satellites with the TTFAB budget they exist to serve. No sprint was split to inflate the count and none was merged to reduce it.

---

## 17.3 The sprints in detail

### Stage 0 — Foundation

The sprints where getting it wrong is unrecoverable. Every one of S01–S10 produces an artefact that every later sprint depends on and that cannot be retrofitted without rewriting queries, projections, schemas and tests across the whole system. Part XVI §16.4 P03 names the specific risk: Foundation over-runs because it is invisible and unsellable. The counter is that G1's exit criteria are mechanical.

---

#### S01 — Repository, monorepo tooling and the CI skeleton

**Workstream** INF · **Stage** 0 · **Phase** P02 · **Duration** 2 weeks · **Pod** 2 · **Critical path** Yes
**Read first:** Part 0 §0.3 (stack), §0.12 (repository layout and conventions); Part XVIII §18.15 (pipeline stages).

- **Objective.** Establish the single repository, the two workspace toolchains and a green CI pipeline so that every subsequent sprint inherits a working build, a working test runner and a working local loop rather than negotiating them. At the end of this sprint an engineer clones the repo, runs one command, and has a working development environment with every quality gate wired but nothing to check yet.
- **Features delivered.** Not user-visible. Developer-visible: one-command bootstrap, one-command test, one-command lint, PR pipeline with required checks, a service generator that emits a conformant service skeleton.
- **Components to build.** The `akili/` repository exactly as §0.12 specifies, with empty-but-present `apps/`, `services/`, `packages/`, `infra/`, `evals/`, `docs/adr`, `docs/runbooks`, `tools/`. pnpm workspaces plus Turborepo for TypeScript; `uv` workspaces for Python. Shared TypeScript config, ESLint, Prettier; Ruff and mypy for Python. Conventional Commits enforcement. A `tools/new-service` generator producing a NestJS or FastAPI skeleton with `/healthz`, `/readyz`, OTel bootstrap, Dockerfile, Helm chart stub and README stub. Docker Compose / k3d local stack definition for Postgres 17, NATS JetStream, Valkey 8, ClickHouse and MinIO.
- **Dependencies.** None. This is sprint one.
- **Database work.** None. No schema exists yet, and creating one before `packages/tenancy` exists would violate §0.13.3.
- **API work.** None. `packages/contracts` is S02.
- **Frontend work.** Vite + React 19 + TypeScript + Tailwind 4 + shadcn/ui app template under `apps/`, building green but rendering only a health page. Browser baseline (§0.5) encoded in the build target and in a browserslist configuration so an unsupported target fails the build rather than a user's machine.
- **AI work.** None. `evals/` directory created with a README stating its contract (golden datasets are versioned artefacts, dataset changes are separate PRs per Part XVIII §18.2.3).
- **Infrastructure work.** GitHub Actions PR pipeline: install with cache, lint, typecheck, unit test, build all workspaces, container build for changed services, dependency scan, secret scan. Branch protection requiring the pipeline. Turborepo remote cache. A `docs/adr/0001` and `0002` skeleton for ADR-001 (self-hosting) and ADR-002 (dual-queue MVP) so the accepted decisions of Part 0 are recorded in the repository rather than only in the blueprint.
- **Testing requirements.** Part XVIII **unit** level only: the generator's output is asserted to build, lint and pass its own generated smoke test. A test-runner network guard is installed now, not later, so the §18.2.3 rule "unit tests may not open a socket" is enforced from the first test written. A literal-`sleep` lint rule is installed in the same sprint.
- **Security requirements.** Part XII §12.6: no secret in git, enforced by a pre-commit and CI secret scanner from commit one. Part XII §12.15: dependency and container scanning wired to fail on high/critical. Signed commits required. Least-privilege GitHub Actions tokens; no long-lived cloud credentials in the repository.
- **Documentation requirements.** Root README with the bootstrap sequence, the workspace layout and the branch/commit conventions. `docs/adr/README.md` defining the ADR and supersession process from §0.1. A `CONTRIBUTING` file that states the eight rules of §17.1.4 verbatim, because the implementing agent reads the repository more often than it reads this file.
- **Sprint-specific Definition of Done.** The bootstrap sequence executes from a clean machine, twice, the second time by the engineer who did not write it. The generator produces a service that passes the full PR pipeline with zero manual edits. Every required check is enforced by branch protection, not by convention.
- **Acceptance criteria.** (1) `git clone` → one documented command → all workspaces build and all checks pass, in under 10 minutes on a fresh machine. (2) `tools/new-service svc-example` produces a service whose PR passes CI unmodified and exposes `/healthz` and `/readyz`. (3) A deliberately committed fake AWS key is rejected by CI. (4) A commit message violating Conventional Commits is rejected. (5) A unit test that opens a TCP socket fails.
- **Must already exist.** A GitHub organisation, a container registry, and the OVH hardware order placed (Part XVI P04 — lead time is real and this is the sprint in which the order must already be in flight).
- **Next sprint depends upon.** S02 needs the workspace layout, the codegen host location (`packages/contracts`) and a CI pipeline into which the contract check can be inserted.

---

#### S02 — `packages/contracts`, codegen and the contract-test harness

**Workstream** FND · **Stage** 0 · **Phase** P02 · **Duration** 2 weeks · **Pod** 2 · **Critical path** Yes
**Read first:** Part 0 §0.2 principle 2, §0.7 (event taxonomy in full), §0.12; Part XVIII §18.3 (contract testing), §18.3.1 (breaking-change detection).

- **Objective.** Make the contract the specification, mechanically. After this sprint no service can be written before its contract exists, no event name can be coined that violates §0.7, and no consumer can be broken silently. This is the mechanism by which a three-person team parallelises at all (§16.2 S1) and it is the CTO's highest-leverage hour in the project.
- **Features delivered.** Developer-visible: a single source of truth for every API and event; generated TypeScript and Python clients; a CI check that fails on a breaking contract change or a near-miss event name.
- **Components to build.** `packages/contracts` holding OpenAPI 3.1 documents per service and JSON Schema per event type, organised by the §0.7 domain list. `packages/sdk-ts` and `packages/sdk-py` as generated output, committed and drift-checked. The **event-taxonomy linter**: enforces exactly four segments, `akili.<domain>.<entity>.<action>`, a domain drawn from the twenty-five canonical domains, a past-tense action, full entity naming, and — the important one — **normalised token-multiset collision detection**, so `akili.ticket.ticket.status_changed` and `akili.ticket.ticket.status_changed` cannot coexist. The **CloudEvents 1.0 envelope schema** with the required attributes and the eight extensions of §0.7 (`tenantid`, `organizationid`, `traceid`, `correlationid`, `causationid`, `schemaversion`, `jurisdiction`, plus `dataschema` versioning). A consumer-driven contract-test harness. An additive-only schema-evolution checker.
- **Dependencies.** `S01 {workspaces, CI pipeline, generator}`.
- **Database work.** None.
- **API work.** No endpoints implemented. The following **contracts are drafted and reviewed** in this sprint because Part XVI P02's exit requires them and because they are the contracts most expensive to change later: the Universal Work Item (§0.8, every field including `concurrency_cost` and the `ussd` type), conversation, message, ticket, customer, and the event envelope. Draft status is explicit: contracts may be revised until the sprint that implements them, and are frozen at that point.
- **Frontend work.** None.
- **AI work.** None.
- **Infrastructure work.** CI job: regenerate clients, fail on drift; run the taxonomy linter; run the breaking-change detector against the merge base; publish the generated schema registry as a build artefact addressable by the `dataschema` URI so an event's schema is resolvable at runtime.
- **Testing requirements.** Part XVIII **contract** level established as a first-class suite (target < 90 s, always run in full, never subsetted). Unit tests for the linter itself, including a fixture set of deliberately illegal names: three-segment, plural entity, present-tense action, unknown domain, and the near-miss collision pair. Additive-only checker tested against a curated set of legal and illegal schema diffs.
- **Security requirements.** Part XII §12.7: every request and response schema carries explicit validation constraints (types, formats, lengths, enums) so edge validation is generated rather than hand-written. Error envelope standardised so no internal detail leaks (§12.7). Contracts declare authorisation scope per operation, which S09 and every service boundary later enforce.
- **Documentation requirements.** `packages/contracts/README` stating the naming rules, the evolution policy (additive within a major version; a breaking change means a new `schemaversion` and a parallel run), and the review process. A worked example of adding one endpoint and one event end to end.
- **Sprint-specific Definition of Done.** The six draft contracts named above are reviewed and signed off by the CTO. The linter rejects all illegal fixtures and accepts all legal ones. Generated clients compile in both languages and are imported by a throwaway consumer to prove they are usable.
- **Acceptance criteria.** (1) Adding `akili.ticket.ticket.status_changed` alongside `akili.ticket.ticket.status_changed` fails CI with a collision message naming both. (2) Removing a required response field fails CI as a breaking change; adding an optional one passes. (3) Hand-editing a generated client fails CI on drift. (4) The envelope schema rejects an event missing `tenantid`, `organizationid` or `jurisdiction`. (5) A `dataschema` URI from a generated event resolves to the exact schema version used.
- **Must already exist.** S01. The CTO available for contract review — this is a serial bottleneck by design and cannot be delegated (§16.5.3).
- **Next sprint depends upon.** S05 needs the schema conventions to generate isolation tests from table definitions; S06 needs the envelope; every service sprint needs the codegen.

---

#### S03 — The observability spine

**Workstream** INF · **Stage** 0 · **Phase** P03 · **Duration** 2 weeks · **Pod** 1 · **Critical path** Yes
**Read first:** Part 0 §0.2 principle 10, §0.3 (observability, LLM observability, error tracking), §0.11 (the SLO table in full); Part XVI §16.2 S4.

- **Objective.** Make instrumentation a property of the shared library rather than a per-service task, and stand up the backends before there is anything to observe — because a service written before `packages/telemetry` exists will be instrumented inconsistently and re-instrumented later across 37 services. Observability is an exit criterion from the first sprint, never a follow-up (§16.2 S4).
- **Features delivered.** Developer- and operator-visible: distributed traces, RED metrics, structured logs, error tracking and LLM tracing available to any service by importing one package.
- **Components to build.** `packages/telemetry` for TypeScript and its Python twin: OTel SDK bootstrap, automatic HTTP/DB/NATS instrumentation, a structured logger that **always** emits `tenant_id`, `organization_id`, `trace_id` and `service` and **never** emits PII (a redaction filter with a deny-list of field names is part of the package, not the caller's responsibility), RED metric helpers, a `/healthz` and `/readyz` contract, and an SLO recording-rule template. Self-hosted SigNoz on ClickHouse, Langfuse, GlitchTip. An OTel Collector topology with tail sampling.
- **Dependencies.** `S01 {generator, local stack}`. Soft: `[S04] {cell}` — this sprint runs against the local k3d stack and is re-pointed at the real cell when S04 lands.
- **Database work.** None in Postgres. ClickHouse tables for SigNoz are operator-managed. Note and record now the §0.3 **mandatory separation trigger**: SigNoz shares the analytics ClickHouse only until 100 customers, after which it moves to its own cluster. Encode that as an alert on customer count, not a memory.
- **API work.** None beyond the `/healthz` and `/readyz` contract, which is added to `packages/contracts` as a shared path item every service inherits.
- **Frontend work.** None. The frontend RUM path is deferred to S15 where a real app exists.
- **AI work.** Langfuse deployed and its ingestion contract proven with a synthetic trace, so that `gw-llm` in S28 has somewhere to send traces on day one rather than adding it afterwards.
- **Infrastructure work.** SigNoz, Langfuse and GlitchTip Helm releases; OTel Collector as a DaemonSet plus a gateway deployment; retention policies sized against Part XX; dashboards for the RED triad per service; an SLO recording-rule generator that reads the §0.11 table and emits one recording rule and one burn-rate alert per service, so no service can be added without its SLO being declared.
- **Testing requirements.** Part XVIII **integration** level: a test service emits a trace, a metric and a log and the test asserts all three are queryable in SigNoz within a bounded deadline (polling, not sleeping). A negative test asserts a log line containing a seeded PII value is redacted before export.
- **Security requirements.** Part XII §12.9: telemetry is a PII exfiltration path and is treated as one — the redaction filter is tested, log sinks are access-controlled, and trace attributes are allow-listed rather than deny-listed for anything derived from request bodies. Part XII §12.15: SigNoz and Langfuse are behind authentication and not internet-exposed.
- **Documentation requirements.** `packages/telemetry/README` with the instrumentation contract and the exact fields required by §0.13.5. A runbook for "telemetry backend down" establishing that observability failure degrades open and never blocks request processing.
- **Sprint-specific Definition of Done.** The SLO recording-rule generator contains a row for every service in §0.11, generating alerts that currently fire "no data" — an honest and deliberate state that makes an uninstrumented service visible.
- **Acceptance criteria.** (1) A generated service, unmodified, produces an end-to-end trace visible in SigNoz. (2) A log line containing a seeded card number and a seeded email address arrives redacted. (3) Killing the collector does not fail a request. (4) The generator emits 37 service SLO rules plus 5 app rules from the §0.11 tables.
- **Must already exist.** S01.
- **Next sprint depends upon.** S04 needs the collector topology to deploy into the cell; every service sprint imports `packages/telemetry`.

---

#### S04 — Cell bootstrap and the first deployable environment

**Workstream** INF · **Stage** 0 · **Phase** P04 · **Duration** 4 weeks · **Pod** 1–2 · **Critical path** Yes
**Read first:** Part 0 §0.3 (platform and operations), §0.6 (the cell model); Part XIX in full for cell topology and the bootstrap sequence; Part XVIII §18.15.

- **Objective.** Make every environment reproducible from git, and make deployment boring. The output is the `eu-1` development and staging cell serving traffic, built twice from zero, the second time by someone who did not write it. This is the gate on every integration test that needs real Postgres, NATS, Valkey and ClickHouse — which §0.13.2 makes mandatory.
- **Features delivered.** Operator-visible: a cell provisioned from git; PR preview environments; a deploy that is a git commit.
- **Components to build.** OpenTofu modules per cell (network, hosts, k3s, storage, DNS, TLS). Helm chart per service plus an umbrella chart. ArgoCD app-of-apps per cell. CloudNativePG with a synchronous standby. NATS JetStream cluster. Valkey 8 with AOF persistence and replication — required from the start because §0.3 is explicit that at MVP Valkey holds durable obligation state. ClickHouse single node with the replica path documented and scheduled before Pilot Entry. MinIO for local S3 semantics; Cloudflare R2 for the real object store. SOPS + age + External Secrets Operator. cert-manager. Unleash for OpenFeature flags.
- **Dependencies.** `S01 {repo, CI}`, `S03 {collector topology}`.
- **Database work.** Cluster provisioning only — no schema. Establish now: **one physically separate Postgres cluster per jurisdiction cell** (§0.3), not a logical database in a shared cluster. Configure the connection pooler in transaction mode and record explicitly that the tenancy context must be set inside the transaction (§0.6) — the pooler configuration is part of the isolation test surface from S05 onwards, not an operational detail.
- **API work.** None.
- **Frontend work.** None.
- **AI work.** None. GPU node pools are explicitly **not** provisioned: Part XIX confirms no GPU at MVP, and a GPU-less satellite is a media relay, not a satellite (§0.6).
- **Infrastructure work.** The full Part XIX bootstrap sequence executed twice. Per-PR preview environments. The heavy PR pipeline that compensates for staging sharing hardware with development. Backup and restore configured for Postgres, ClickHouse and object storage, with a **restore actually executed**, not merely configured. Cost tagging per Part XX.
- **Testing requirements.** Part XVIII **integration** level unblocked: a Testcontainers harness proving real Postgres 17, NATS JetStream, Valkey 8, ClickHouse and MinIO are all reachable and behave as the harness expects. A **migration rehearsal** harness stub. Chaos smoke: kill a node and assert the cluster recovers.
- **Security requirements.** Part XII §12.5 (encryption at rest and in transit, per-cell key separation), §12.6 (SOPS + age with no plaintext secret in git; one key rotation executed in this sprint, not documented for later), §12.7 (nothing but the gateway's listener exposed to the internet), §12.15 (audit of cluster access; break-glass procedure written and tested).
- **Documentation requirements.** `infra/README` with the bootstrap sequence as an executable checklist. Runbooks for node loss, Postgres failover, certificate expiry and secret rotation. An ADR recording the OVH/AWS split and the reason (§0.3).
- **Sprint-specific Definition of Done.** The cell is built from zero to serving traffic **twice**, the second time by the engineer who did not write it, with the elapsed time recorded. A Postgres failover is demonstrated and its RTO measured. A restore from backup is demonstrated and its RPO measured.
- **Acceptance criteria.** (1) `tofu apply` plus ArgoCD sync produces a cell serving a health endpoint over TLS, from a clean account, with no manual step outside the documented checklist. (2) Postgres primary killed → standby promoted → application reconnects, with measured RTO. (3) A PR opens a preview environment and closing the PR destroys it. (4) A secret rotated in SOPS propagates to a running pod without a manual restart. (5) Integration tests run green against the real dependency set.
- **Must already exist.** OVH hardware delivered (ordered in Part XVI P01 week 1). The SRE-capable engineer in post — ADR-001 is conditional on this person existing (§0.3, §16.8.2).
- **Next sprint depends upon.** S05 needs a real Postgres with the pooler configured; S06 needs JetStream; S10 needs ClickHouse; every sprint thereafter needs somewhere to deploy.

---

#### S05 — `packages/tenancy`, RLS and the isolation test harness

**Workstream** FND · **Stage** 0 · **Phase** P03 · **Duration** 4 weeks · **Pod** 2 · **Critical path** Yes
**Read first:** Part 0 §0.6 in full, §0.13.3, §0.15 R1; Part XII §12.4 (tenant isolation), §12.3 (authorisation model); Part XVIII §18.4 in full, especially §18.4.1 (generation, not discipline) and §18.4.4 (the fixture).

- **Objective.** Build the load-bearing wall. Every domain row carries `tenant_id` **and** `organization_id`; RLS is forced on both keys; the organisation predicate accepts a **set**, because a BPO supervisor legitimately spans several end-clients while an end-client's own user must see exactly one; and a generated isolation test exists for every table, failing the build if a table is added without one. Nothing in this sprint is retrofittable — a schema shipped without the organisation key needs a rewrite of every query, projection, ClickHouse table and RLS policy in the system (§16.2 S2).
- **Features delivered.** Not user-visible. The guarantee that a cross-tenant or cross-organisation read is impossible at the data layer, mechanically proven on every commit.
- **Components to build.** `packages/tenancy`: the tenancy context type (`tenant_id`, organisation set, principal, jurisdiction), the transaction-scoped context setter, a repository base that refuses to issue a query outside a tenancy context, and a migration helper that emits the standard column pair, indexes and RLS policies for any new table. `packages/testing`: test factories that create a tenant and organisation per test (never a shared mutable fixture, per §18.2.3), the **isolation test generator** that reads the migration catalogue and emits the §18.4.2 behavioural matrix per table, and the seeded multi-tenant fixture including the **`t-bpo` multi-organisation tenant** of §18.4.4. The promotion-path indirection: `tenant.database_url` so a dedicated cluster requires zero application code change (§0.6).
- **Dependencies.** `S02 {schema conventions, codegen}`, `S04 {real Postgres, pooler in transaction mode}`.
- **Database work.** The tenancy and organisation registry entities themselves: `tenant` (with `residency_region`, `plan`, `entitlements`, `jurisdiction_policy_id`, `database_url`), `organization` (child of tenant), `business_unit` and `team` as operational groupings explicitly documented as **not** isolation boundaries. Forced RLS policies on both keys, `FORCE`d so the table owner is also constrained. One deliberately non-tenant-scoped table (the tenant registry itself) declared as an explicit, documented exception with its own access control, so the generator does not have to guess. Retention classes and PII classifications assigned. `pg_partman` conventions established for the sixteen tables §0.3 names, even though none exists yet.
- **API work.** None exposed. `packages/tenancy` is a library, not a service. Registry writes are performed by `svc-identity` in S07.
- **Frontend work.** None.
- **AI work.** None.
- **Infrastructure work.** A CI job that runs the generated isolation suite against a real Postgres for every table in the migration catalogue, and **fails the build when a migration adds a table with no corresponding generated test**. The pooler configuration is asserted by test, not assumed.
- **Testing requirements.** Part XVIII **integration** level is the primary level here, plus §18.4 in full. The behavioural matrix: same tenant same organisation (allow), same tenant other organisation (deny), other tenant (deny), organisation set spanning two organisations within one tenant (allow both, deny a third), **tenancy context deliberately unset (connection rejected)**, and context set outside the transaction under transaction-mode pooling (rejected). §18.4.3 "beyond the database": cache keys, object-storage prefixes, NATS subjects and search collections all carry the tenancy discriminator, tested. Property tests for the migration helper.
- **Security requirements.** Part XII §12.4 in full. §12.3: the authorisation model's scope levels (own, team, organisation, tenant) are defined here as data, so S07's roles bind to them rather than inventing a parallel model. Cross-organisation probes must return **404, not 403** (Annex A §A.25) — 403 confirms existence and is an information leak. Documented threat-model delta.
- **Documentation requirements.** `packages/tenancy/README` stating the invariants, the exception process for a non-tenant-scoped table (an ADR, never a code comment), and §0.15 R1's ruling that a customer is scoped to `(tenant_id, organization_id)`. A runbook for "RLS policy missing on a table in production".
- **Sprint-specific Definition of Done.** The generator produces a passing isolation suite for every table that exists. A deliberately added table without the column pair fails CI. A deliberately added table with the columns but no RLS policy fails CI. The `t-bpo` fixture exists with at least three organisations and users whose organisation sets are respectively one, two and all three.
- **Acceptance criteria.** (1) A hand-written query attempting a cross-tenant read returns zero rows with RLS active, and the attempt is recorded. (2) A cross-organisation read inside `t-bpo` returns zero rows for a single-organisation user and rows for a two-organisation supervisor, for exactly the two organisations. (3) A connection with no tenancy context set is rejected, not silently permitted. (4) `tofu`-provisioned pooler in transaction mode does not leak a tenancy context between two sequential requests on the same physical connection — asserted by test. (5) Adding a table in a PR without a generated test fails the build with a message naming the table.
- **Must already exist.** S02, S04.
- **Next sprint depends upon.** Everything. S06's outbox table, S07's identity tables and every domain table thereafter are created through the migration helper and covered by the generator.

---

#### S06 — The event backbone and the transactional outbox

**Workstream** FND · **Stage** 0 · **Phase** P03 · **Duration** 2 weeks · **Pod** 2 · **Critical path** Yes
**Read first:** Part 0 §0.2 principle 4, §0.3 (event backbone, CDC), §0.7 in full; Part XIII for the event-to-store mapping; Part XVIII §18.3.3 (contracts that are not HTTP).

- **Objective.** Make event emission a property of the write transaction, so that no event is ever lost on rollback and no service ever emits from application code as a side effect. Any domain service written before this exists will need every write path re-plumbed (§16.2 S3).
- **Features delivered.** Not user-visible. The guarantee that a state change and its event are atomic, and that every consumer is idempotent.
- **Components to build.** The outbox library for TypeScript and Python: an `outbox_event` write enlisted in the caller's transaction, a publisher worker with at-least-once delivery to JetStream, ordering per aggregate, poison-message handling and a dead-letter path. The CloudEvents envelope builder populating every required attribute and extension from the tenancy and telemetry contexts automatically — `tenantid`, `organizationid`, `traceid`, `correlationid`, `causationid`, `jurisdiction` are never passed by the caller. The idempotent-consumer library keyed on event `id` with a durable dedup store. JetStream subject hierarchy, streams, retention and consumer configuration mapped from the §0.7 domain list. The `EventBus` port abstraction that §0.3 requires as the Kafka/Redpanda escape hatch.
- **Dependencies.** `S02 {envelope schema, taxonomy linter}`, `S04 {JetStream cluster}`, `S05 {tenancy context, migration helper}`.
- **Database work.** `outbox_event` with `tenant_id`, `organization_id`, payload, envelope attributes, publish state and attempt count; `pg_partman` time-partitioned per §0.3. A consumer dedup table, also partitioned. Both covered by the isolation generator. Retention classes assigned: outbox rows are operational, not customer data, and their retention is short and independent of the domain data they describe.
- **API work.** No HTTP surface. The **event contract surface** is the deliverable: every event type registered in `packages/contracts` resolves its `dataschema`, and a stream/consumer topology document is generated from the registry rather than hand-maintained.
- **Frontend work.** None.
- **AI work.** None.
- **Infrastructure work.** JetStream streams per domain with declared retention and replica counts; per-tenant accounts evaluated and the decision recorded (native multi-tenancy via accounts is one of the reasons NATS was chosen); publisher worker deployment with its own SLO and lag alert; a replay tool that can re-deliver a bounded window to a single consumer without disturbing others.
- **Testing requirements.** Part XVIII **integration** level: outbox write and transaction rollback proves **no event published**; commit proves exactly-once-to-the-stream with at-least-once delivery downstream; JetStream redelivery semantics asserted; consumer dedup asserted under deliberate duplicate delivery; ordering per aggregate asserted under concurrent writers. **Contract** level: every registered event validates against its schema, and an event with a missing extension is rejected at publish time, not at consume time.
- **Security requirements.** Part XII §12.9: events carrying customer content are subject to the same redaction pipeline as their source artefact (§0.7) — the envelope builder therefore carries a redaction hook, exercised by test even though no redactor exists until S29. Part XII §12.4: subject names carry the tenancy discriminator and a consumer cannot subscribe across tenants. Part XII §12.10: the audit tap subscribes to the same backbone rather than being a parallel path.
- **Documentation requirements.** An `docs/adr` entry recording the outbox-over-Debezium decision with the reasoning from §0.3. A runbook for publisher lag, dead-letter drain and replay. A README stating the immutability rule: events are facts, never commands, and schema evolution is additive-only.
- **Sprint-specific Definition of Done.** A rolled-back transaction publishes nothing, proven by test. A consumer receiving the same event twice produces one effect, proven by test. Publisher lag has an SLO recording rule and an alert.
- **Acceptance criteria.** (1) Inject a failure after the domain write and before commit: no event on the stream. (2) Inject a publisher crash after send and before acknowledgement: the event is delivered again and the consumer's effect is idempotent. (3) Publish an event whose type violates §0.7: rejected at build time by the linter and at runtime by the envelope validator. (4) Replay a 1-hour window to one consumer without other consumers observing duplicates.
- **Must already exist.** S02, S04, S05.
- **Next sprint depends upon.** S07 onward: every service's state change emits through this path, and there is no permitted alternative.

---

#### S07 — `svc-identity` and Keycloak

**Workstream** FND · **Stage** 0 · **Phase** P03 · **Duration** 4 weeks · **Pod** 2 · **Critical path** Yes
**Read first:** Part 0 §0.3 (identity — note the **hybrid realm strategy**), §0.6, §0.11 (`svc-identity` 99.99%, introspection p95 < 50 ms); Part XII §12.2 and §12.3 in full; Part XIV §14.3.5.

- **Objective.** Give the RLS predicate an authenticated principal to be populated from, and give the platform a tenant, organisation, user, role and permission model that scales to a BPO with 5,000+ agent accounts without a per-MAU bill. There is no way to test isolation without an identity (§16.2 S2), so identity follows tenancy immediately.
- **Features delivered.** Tenant and organisation provisioning; user and team management; role assignment; API keys; login; token issue and introspection. SSO and SCIM contracts defined and implemented for the realm-per-tenant case.
- **Components to build.** `svc-identity` fronting self-hosted Keycloak. **Hybrid realm strategy, binding:** a dedicated realm is provisioned **only** where a tenant requires its own SSO/SCIM/IdP isolation; all other tenants share a realm with tenant scoping carried in the token claim and enforced by RLS. A hard architectural review is scheduled at **200 realms**. Token introspection with a warm cache to meet p95 < 50 ms. API-key issue, scope and rotation. Permission model bound to the scope levels defined in S05. Break-glass and impersonation, both audited as **blocking-class** audit operations (§0.11).
- **Dependencies.** `S05 {tenancy context, registry entities, isolation generator}`, `S06 {outbox}`.
- **Database work.** `user`, `team`, `team_membership`, `role`, `permission`, `role_permission`, `user_role`, `api_key`, `idp_connection`, `scim_sync_state`. Users carry `tenant_id` and an organisation **association set**, not a single organisation, because a BPO supervisor spans end-clients. `api_key` stores only a hash. Keycloak's own schema lives in its own database and is not read by any service — Keycloak is fronted, never queried directly. Retention: identity records are retained for the tenant's lifetime plus the contractual tail; API-key hashes are destroyed on revocation with the destruction audited.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/tenants` | Provision a tenant, its residency region and its jurisdiction policy reference |
| POST | `/v1/tenants/{id}/organizations` | Create an end-client organisation within a tenant |
| POST | `/v1/users` | Create a user with role and organisation-set assignment |
| PATCH | `/v1/users/{id}` | Update profile, roles, organisation set, status |
| POST | `/v1/users/{id}/deactivate` | Deactivate, revoking sessions and keys |
| GET | `/v1/me` | Resolve the calling principal, tenant, organisation set and effective permissions |
| POST | `/v1/api-keys` | Issue a scoped API key (returned once) |
| DELETE | `/v1/api-keys/{id}` | Revoke, with audited key destruction |
| POST | `/v1/introspect` | Introspect a token to principal, tenant, organisation set and scopes |
| GET | `/v1/roles`, POST `/v1/roles` | Read and define roles against the S05 scope levels |
| POST | `/v1/tenants/{id}/idp` | Configure SSO for a tenant, provisioning a dedicated realm where required |
| POST | `/scim/v2/Users`, `/scim/v2/Groups` | SCIM lifecycle for realm-per-tenant tenants |

- **Frontend work.** None in this sprint; `web-admin` consumes these in S20. A login redirect is exercised by an integration test, not a UI.
- **AI work.** None.
- **Infrastructure work.** Keycloak in HA against an HA Postgres, with warm introspection caches and a **rehearsed restore** — §0.11's 99.99% target and Part XIV §14.3.5's stated risk both require it. Realm provisioning automated through OpenTofu or the admin API, never by hand. A realm-count metric with an alert well below 200.
- **Testing requirements.** Part XVIII **API** level with real auth through Keycloak. **Integration**: RLS predicate populated from a real token, asserted against the S05 matrix. §18.4.5 **negative authorisation sweep** established as a generated suite over every endpoint that exists — currently few, growing automatically. Load test on introspection to prove p95 < 50 ms at the reference concurrency. Chaos: Keycloak restarted under load; cached introspection continues to serve and recovers.
- **Security requirements.** Part XII §12.2 in full (MFA policy, session lifetime, password and lockout policy, service accounts). §12.3 (deny by default; permissions evaluated at the service boundary, not only at the gateway). §12.10 (permission grants, role changes, impersonation and break-glass are **blocking-class** audit operations — but `svc-audit` does not exist until S08, so this sprint writes to the hash-chained local spool defined by the §0.11 split and S08 wires the real path; that sequencing is deliberate and recorded). Cross-tenant authorisation failures: **zero** is the SLO, so a dedicated test class exists for it.
- **Documentation requirements.** README covering the hybrid realm decision and the 200-realm review trigger; an ADR recording the rejection of Auth0/WorkOS/Clerk on BPO unit economics; runbooks for Keycloak down, realm limit approaching, and a compromised API key.
- **Sprint-specific Definition of Done.** A tenant can be provisioned, an organisation created, a user invited, a login completed and a token introspected, end to end, through published contracts. Introspection p95 measured under load. The 200-realm alert exists.
- **Acceptance criteria.** (1) Provision `t-bpo` with three organisations and three users of differing organisation sets; each `/v1/me` returns exactly the expected set. (2) A token from tenant A cannot introspect to tenant B's context; the attempt is recorded. (3) Introspection p95 < 50 ms at reference load, evidenced by a load report. (4) An SSO-requiring tenant receives a dedicated realm; a standard tenant does not, and both authenticate. (5) Revoking an API key invalidates it within one second and the key destruction is audited.
- **Must already exist.** S05, S06. Keycloak operational competence (the SRE hire).
- **Next sprint depends upon.** S08's config and audit writes need a principal; S09's gateway introspects here; every service boundary authorises against this model.

---

#### S08 — `svc-config` and `svc-audit`

**Workstream** FND · **Stage** 0 · **Phase** P03 · **Duration** 6 weeks · **Pod** 2 · **Critical path** Yes
**Read first:** Part 0 §0.2 principle 1, §0.5 (the **queue/skill ownership ruling**), §0.11 (`svc-config` read p95 < 30 ms; `svc-audit` 99.99% and the blocking/spooling split), §0.13.8; Part XII §12.10 in full; Part XIII for the configuration versioning model.

- **Objective.** Deliver the two platform registries that every later sprint writes to: the versioned configuration registry that makes "configuration over code" literally true, and the append-only tamper-evident audit log with the blocking/spooling split that reconciles fail-closed auditing with "a customer can always reach a human". These are combined in one sprint because they are the same pod's back-to-back work and because `svc-config`'s first write must already be audited — but they are two services, two contracts, two stores and two SLOs, and the sprint is sized accordingly.
- **Features delivered.** Administrators can define queues, skills, channels, business hours, SLA policies, statuses, dispositions, tags and custom fields as versioned tenant data. Every state change anywhere in the platform is auditable, exportable and tamper-evident.
- **Components to build.** `svc-config`: a versioned definition registry with draft/publish semantics, effective-dating, a change diff, a rollback, and a cached read path meeting p95 < 30 ms with cross-service version consistency inside 5 s. The **ownership ruling is enforced from the first commit**: `svc-config` owns queue and skill *definitions* — name, membership rules, SLA default, business hours, permissions, metric configuration; `svc-routing` owns *runtime state* only and reads definitions through a cached projection it never writes. Vertical packs as installable configuration bundles. `svc-audit`: append-only hash-chained store, the **blocking class** (permission grants, role changes, configuration changes, retention and jurisdiction policy changes, masked-field reveals, exports, impersonation, break-glass, any Tier 3 tool execution, key destruction, consent changes, every Resolution Ledger write) and the **spooling class** (contact establishment, message delivery, AI turn completion, routing decisions, agent state changes), durable local spool with hash chaining and replay, legal hold, retention and export.
- **Dependencies.** `S06 {outbox, envelope}`, `S07 {principal, permissions}`.
- **Database work.** `svc-config`: `config_namespace`, `config_definition`, `config_version`, `config_publication`, `business_hours_calendar`, `holiday`, `queue_definition`, `skill_definition`, `custom_field_definition`, `disposition`, `status_definition`, `vertical_pack`, `pack_installation`. Definitions are versioned rows, never mutated in place; consumers pin a version. `svc-audit`: `audit_event` (time-partitioned per §0.3), hash-chain columns, `audit_spool`, `legal_hold`, `audit_export`. Retention: audit retention is jurisdiction-driven and set by the retention matrix, so the column exists now and `svc-compliance` populates the policy in S40. Both services' tables covered by the isolation generator; `audit_event` additionally proven append-only by a test that attempts an update and a delete.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| GET | `/v1/config/{namespace}` | Read the effective published configuration for a tenant and organisation, cached |
| GET | `/v1/config/{namespace}/versions` | List versions with author, diff summary and publication state |
| POST | `/v1/config/{namespace}/drafts` | Create a draft change set |
| POST | `/v1/config/drafts/{id}/publish` | Validate and publish, emitting a config-domain event |
| POST | `/v1/config/{namespace}/rollback` | Roll back to a named prior version |
| GET | `/v1/queues`, POST `/v1/queues` | Queue **definitions** (membership rules, SLA default, business hours, permissions) |
| GET | `/v1/skills`, POST `/v1/skills` | Skill definitions and proficiency scales |
| GET | `/v1/business-hours/{id}` | Calendar resolution including holidays, split shifts and timezone |
| POST | `/v1/vertical-packs/{id}/install` | Install or upgrade a vertical pack for a tenant |
| POST | `/v1/audit/events` | Write an audit record, declaring its class |
| GET | `/v1/audit/events` | Query with tenant, organisation, actor, entity, time and class filters |
| POST | `/v1/audit/exports` | Request a signed, verifiable export |
| POST | `/v1/audit/legal-holds` | Place or release a legal hold |
| GET | `/v1/audit/verify` | Verify the hash chain over a range |

- **Frontend work.** None. `web-admin` in S20 is the write surface; until then configuration is written through the API and a seed CLI.
- **AI work.** None. Note for later: prompts are **not** configuration — they live in `svc-aiops` (§0.10.8), and `svc-config` must not acquire a prompt namespace.
- **Infrastructure work.** Config cache distribution (JetStream KV per §0.3) with a measured propagation time and an alert on version skew above 5 s. Audit write path sized for 99.99% with the spool on local durable storage. Audit export to object storage with signing.
- **Testing requirements.** **Integration**: config publish → cache propagation measured; version pinning honoured across a publish; rollback restores exactly. Audit append-only proven; hash chain verified; **spool-and-replay proven by killing the audit store mid-flight and asserting zero lost records**; blocking-class operation **refused** when audit is unavailable; spooling-class operation **proceeds**. **Contract**: config and audit events validate. **Load**: config read p95 < 30 ms at reference concurrency; audit write p95 < 100 ms.
- **Security requirements.** Part XII §12.10 in full — this is the sprint that implements it. Audit records are immutable and their integrity independently verifiable; the actor is always a resolved principal, never a service name alone; masked-field reveals and exports are themselves audited. Part XII §12.3: configuration write permissions are separated from read, and a supervisor cannot grant themselves a permission — the specific property the blocking class exists to protect.
- **Documentation requirements.** READMEs for both services. A runbook for audit store unavailable (with the blocking/spooling table reproduced), config cache skew, and a bad publication requiring rollback. An ADR recording the ownership ruling on queue definitions, because it will be re-litigated in S13.
- **Sprint-specific Definition of Done.** The blocking/spooling split is implemented and demonstrated in both directions. Configuration read latency and audit write latency are measured against their SLOs. The queue-definition ownership boundary is enforced by a CI check that fails if `svc-routing`'s future migration set contains a queue-definition table.
- **Acceptance criteria.** (1) Publish a queue definition; a consumer sees it within 5 s; the previous version remains resolvable and pinned consumers are unaffected. (2) Roll back and observe the prior definition exactly, with both operations audited. (3) With `svc-audit` unreachable, an attempt to change a role is **refused**, and a message-delivery record **spools** and later replays with an intact chain. (4) Attempting to update or delete an `audit_event` row fails at the database. (5) `GET /v1/audit/verify` detects a deliberately corrupted record. (6) Config read p95 < 30 ms and audit write p95 < 100 ms in a load report.
- **Must already exist.** S06, S07.
- **Next sprint depends upon.** S09's xDS policy is driven from `svc-config`; S13 reads queue and skill definitions; S21's ticket taxonomy and custom fields live here; every service writes audit records.

---

#### S09 — `api-gateway`

**Workstream** FND · **Stage** 0 · **Phase** P03 · **Duration** 4 weeks · **Pod** 2 · **Critical path** Yes
**Read first:** Part 0 §0.3 (API edge — Envoy, with Kong explicitly rejected not deferred), §0.11 (`api-gateway` 99.95% general, **99.99% for the WebSocket upgrade and offer-delivery path**); Part XII §12.7 in full; Part XIX for edge topology.

- **Objective.** Put a single, policy-driven edge in front of everything, with tenant resolution and authorisation introspection performed once, and with the WebSocket upgrade path isolated as a separately classed, separately alerted listener — because a 99.99% router delivering through a 99.9% transport is bounded at 99.9%.
- **Features delivered.** One TLS endpoint per cell; consistent authentication, tenant resolution, rate limiting, request routing and error envelopes; a dedicated real-time upgrade path.
- **Components to build.** Envoy data plane with a Node **xDS control plane** that renders routing, rate-limit and WAF policy from `svc-config` **without a gateway redeploy** — this is the specific reason Envoy was chosen over Kong. JWT introspection against `svc-identity` with caching. Tenant and organisation-set resolution injected as trusted internal headers, consumed by `packages/tenancy`. Per-tenant and per-route rate limits and quotas. The audit tap. Dedicated listeners with independent capacity headroom for the WebSocket upgrade and the offer-delivery path. Standard error envelope. Request-size and body-schema validation at the edge from the generated contracts.
- **Dependencies.** `S07 {introspection}`, `S08 {policy source, audit}`.
- **Database work.** None owned. The gateway is stateless; rate-limit counters live in Valkey with tenant-scoped keys.
- **API work.** The gateway exposes no domain API. It publishes an operational contract: route registration, policy schema, and the trusted-header contract that downstream services rely on. Endpoints for its own operation:

| Method | Path | Purpose |
|---|---|---|
| GET | `/healthz`, `/readyz` | Liveness and readiness of the edge and its control plane |
| GET | `/v1/gateway/routes` | The currently effective route table, for operator diagnosis |
| POST | `/v1/gateway/policy/reload` | Force a policy resync from `svc-config` (diagnostic; normal path is push) |

- **Frontend work.** None, but the CORS, CSP and WebSocket upgrade behaviour the apps require is defined and tested here so S15 does not discover it.
- **AI work.** None.
- **Infrastructure work.** Envoy deployment with separate listener pools; Cloudflare in front for DDoS, WAF and TLS; mTLS or equivalent for the internal hop; the control plane's own SLO; capacity headroom on the WebSocket listener reserved and alerted separately.
- **Testing requirements.** **API** level is the primary level: auth and tenant resolution at the edge, rate limits, pagination, error envelopes, negative authorisation, OpenAPI conformance of live responses. §18.4.5 negative-authz sweep runs through the gateway **and** with the gateway bypassed, because §0.13.6 requires authz at the service boundary and not only at the edge. Load: gateway overhead p95 < 120 ms asserted as a test, not observed. Chaos: control plane killed — the data plane continues serving the last good configuration.
- **Security requirements.** Part XII §12.7 in full (TLS policy, header hygiene, request limits, WAF rules, IP reputation, bot controls). The trusted-header contract is only trusted because the edge strips those headers from client input — a dedicated test asserts a client cannot spoof `tenant_id`. Part XII §12.2: token replay and clock-skew handling. Part XII §12.10: the audit tap records the resolved principal and route, not the body.
- **Documentation requirements.** README describing the policy pipeline and the trusted-header contract. Runbooks for edge saturation, certificate expiry, control-plane divergence and a bad policy publication. An ADR recording the Envoy-over-Kong decision.
- **Sprint-specific Definition of Done.** A policy change published in `svc-config` takes effect at the edge with no redeploy, measured. Header spoofing is proven impossible. The WebSocket listener is demonstrably isolated from general traffic saturation.
- **Acceptance criteria.** (1) A rate limit published in `svc-config` is enforced within the config propagation budget, with no gateway restart. (2) A client sending `x-tenant-id` has it stripped and the resolved value used. (3) Saturating the general listener to its limit does not increase WebSocket upgrade latency beyond its own SLO. (4) Gateway overhead p95 < 120 ms in a load report. (5) An unauthenticated call to a protected route returns the standard error envelope with no internal detail.
- **Must already exist.** S07, S08.
- **Next sprint depends upon.** Every app and every external caller enters here. S14's real-time transport depends on the isolated upgrade path.

---

#### S10 — The analytics spine: ClickHouse, `job-ingest` and the reconciliation harness

**Workstream** DATA · **Stage** 0 · **Phase** P05 · **Duration** 4 weeks · **Pod** 2 · **Critical path** Yes
**Read first:** Part 0 §0.3 (ClickHouse), §0.11 (`job-ingest` event→queryable p95 < 6 s, zero loss; `svc-analytics` zero reconciliation variance); Part XI in full; Part XVI §16.2 S9 (why this cannot be deferred); Part XIII for the warehouse model.

- **Objective.** Stand up the measurement spine before there is anything to measure, because history cannot be recreated, the event contract shape is decided by the analytics grain, the reconciliation requirement is absolute, and the pilot's certified pre-AI baseline has an eight-week lead time. Analytics is on the critical path to first revenue — not because of dashboards but because of the baseline freeze.
- **Features delivered.** Not yet user-visible. Operator-visible: events land in ClickHouse within seconds, a metric registry exists, and a nightly reconciliation job reports zero variance against OLTP.
- **Components to build.** `job-ingest`: JetStream consumer with idempotency on event `id`, schema-evolution handling, late-arrival re-aggregation to 24 h, an **explicit audited restatement path beyond 24 h**, and R2/S3 archival of raw events. `svc-analytics` in registry-only form: the metric definition registry (name, definition, grain, time basis, inclusion rules, owner) with its first ten metrics, and the query layer skeleton. The **OLTP↔ClickHouse reconciliation harness** running nightly and reporting variance per metric. The historical-import path for a customer's pre-AI baseline data, specified and smoke-tested with synthetic data.
- **Dependencies.** `S04 {ClickHouse, object storage}`, `S06 {event backbone, envelope}`.
- **Database work.** ClickHouse: raw event landing tables per domain, partitioned by date and ordered for the dominant query shapes; slowly-changing dimension tables for taxonomy, queue and organisation so that a later rename does not alter last quarter's figures; aggregate tables for the first ten metrics. **`tenant_id` and `organization_id` are part of every table's sort key and every query's predicate** — ClickHouse has no RLS, so tenancy is enforced by a mandatory query-builder in `packages/search`-style discipline and asserted by test (§18.4.3). Postgres side: `usage_record` conventions reserved for S32, time-partitioned. Retention: raw events archived to object storage and dropped from ClickHouse on a jurisdiction-driven schedule.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| GET | `/v1/metrics` | List metric definitions with grain, time basis and inclusion rules |
| POST | `/v1/metrics` | Register or version a metric definition |
| POST | `/v1/metrics/{id}/query` | Query a metric with dimensions, filters and a time range |
| GET | `/v1/ingest/health` | Consumer lag, late-arrival counts, dead-letter depth |
| POST | `/v1/ingest/restatements` | Request an audited restatement for a closed period |
| POST | `/v1/imports/baseline` | Ingest a customer's historical contact data for baseline certification |

- **Frontend work.** None. `web-supervisor` consumes this in S20.
- **AI work.** None.
- **Infrastructure work.** ClickHouse single node with the **replica scheduled before Pilot Entry** and the decision recorded as a dated obligation, not an aspiration — §0.3 is explicit that a single node cannot deliver the 99.95% real-time seed path and that the SLO must not be softened to keep it. SigNoz continues to share this engine, with the 100-customer separation trigger already alerted from S03. Archival lifecycle to R2.
- **Testing requirements.** **Integration** with a real ClickHouse via Testcontainers — §0.13.2 makes this non-optional. Assertions: event→queryable p95 < 6 s; duplicate delivery produces one row; a late arrival at 23 h re-aggregates correctly and at 25 h requires a restatement; a schema addition does not break ingestion. **Reconciliation test**: seed a known OLTP dataset, ingest, and assert zero variance per metric, including a deliberately introduced variance being detected. **Load**: ingest at the Part XVIII §18.9 reference event rate.
- **Security requirements.** Part XII §12.4 extended to the warehouse: a query without a tenancy predicate is rejected by the query builder, and a test proves cross-tenant aggregation is impossible. Part XII §12.9: PII in the warehouse is classified and masked at ingestion where the retention class requires it; raw event archival is encrypted with per-cell keys (§12.5).
- **Documentation requirements.** README covering the ingestion contract, the late-arrival and restatement policy, and the metric registry conventions. A runbook for consumer lag, dead-letter drain, a failed restatement and a reconciliation variance — the last of which is explicitly a **commercial** incident, not an engineering one, because a wrong number is worse than a missing number.
- **Sprint-specific Definition of Done.** Event→queryable p95 measured at < 6 s. Nightly reconciliation runs and reports zero variance on a seeded dataset. The baseline-import path is smoke-tested with synthetic data. The ClickHouse replica has a dated obligation recorded against Pilot Entry.
- **Acceptance criteria.** (1) Publish 100,000 synthetic events; all are queryable, p95 within 6 s, with zero loss and zero duplication. (2) A deliberately duplicated event yields one row. (3) A seeded 0.1% OLTP/ClickHouse divergence is detected and reported by the nightly job. (4) A cross-tenant query attempt is rejected at the query builder. (5) A synthetic 12-month historical import completes and produces a certifiable baseline summary.
- **Must already exist.** S04, S06.
- **Next sprint depends upon.** Every service's events flow here from creation. S32's Resolution Ledger reconciliation is built on this harness — §16.2 S8 makes that a serial dependency, and it is why this sprint is in Stage 0 rather than Stage 5.

---

### Stage 1 — Core platform

The domain core plus the work-distribution spine. The stage's exit condition is that a work item can be created, routed and handled by a human on a real desktop, with no channel and no AI yet — which is the escape hatch §0.2 principle 6 and §0.10.6 require to exist before any AI surface is built (§16.2 S5).

---

#### S11 — `svc-customer`

**Workstream** CORE · **Stage** 1 · **Phase** P06 · **Duration** 4 weeks · **Pod** 2 · **Critical path** Yes
**Read first:** Part 0 §0.5 (the **consent ownership ruling**), §0.11 (profile read p95 < 250 ms including an 800 ms federation timeout with cached fallback; merges fully reversible), §0.15 R1; Part VII for identity resolution; Part XII §12.9.

- **Objective.** Own the customer record, the identity-resolution rules and the consent record, with the organisation predicate present in every match rule — because omitting it is a data-isolation breach, not a matching improvement (§0.15 R1).
- **Features delivered.** Customer profile with contact points; deterministic and probabilistic identity resolution; a reversible merge; consent record with evidence; preferences; segments; risk indicators; external CRM federation with a cached fallback.
- **Components to build.** `svc-customer` with an identity-resolution engine (exact contact-point match, then scored candidate match with a human confirmation gate), a merge/unmerge engine that is non-destructive and fully reversible, a consent record store, a preference store, a segment evaluator, and a federation adapter port with a hard 800 ms timeout and a cached-fallback path.
- **Dependencies.** `S08 {config for custom fields and consent types, audit}`, `S09 {edge, principal}`. Soft: `[S53] {CRM connectors}` — federation ships with one stub adapter and a contract; real connectors arrive with `svc-integration`.
- **Database work.** `customer` scoped to `(tenant_id, organization_id)` — **one human contacting two end-clients of the same BPO is two customer records, deliberately**. `contact_point` (phone, email, external id, social handle) with verification state; `customer_identity_link` for the opt-in, consent-gated, separately-permissioned tenant-level link that is **off by default and never inferred**; `consent_record` (permission, granted/withdrawn, mechanism, evidence reference, timestamp, jurisdiction at time of capture); `customer_preference`; `customer_segment_membership`; `risk_indicator`; `merge_operation` with a complete pre-merge snapshot enabling unmerge; `federation_cache`. PII classification on every attribute; retention classes per field group, not per row. Partitioning not required at this volume; indexes on contact points scoped by tenant and organisation.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/customers` | Create a customer within a tenant and organisation |
| GET | `/v1/customers/{id}` | Profile read including contact points, consent summary and preferences |
| POST | `/v1/customers/resolve` | Resolve a contact point to an existing customer or return scored candidates |
| POST | `/v1/customers/{id}/contact-points` | Add or verify a contact point |
| POST | `/v1/customers/merge` | Merge two records, recording a reversible operation |
| POST | `/v1/customers/merges/{id}/reverse` | Reverse a merge exactly |
| GET | `/v1/customers/{id}/consent` | Consent record for all permissions |
| POST | `/v1/customers/{id}/consent` | Record a grant or withdrawal with mechanism and evidence |
| GET | `/v1/customers/{id}/federated` | Federated external profile with timeout and cache semantics declared |
| GET | `/v1/customers/{id}/timeline` | Cross-domain interaction summary assembled from projections |

- **Frontend work.** None; the customer context pane is S19.
- **AI work.** None. Probabilistic matching here is a scoring function with a human gate, not a model call, and it is deliberately deterministic and testable.
- **Infrastructure work.** Federation timeout and circuit breaker; cache with an explicit staleness indicator surfaced in the API response so callers can render "as of".
- **Testing requirements.** **Unit**: match scoring, merge survivor selection, consent expiry arithmetic. **Integration**: merge/unmerge restoring bit-for-bit pre-merge state; crash injection mid-merge leaving no hybrid state; RLS matrix including the cross-organisation case, which for customers is the primary risk. **API**: resolve endpoint under duplicate contact points. **E2E**: none yet. **Load**: profile read p95 < 250 ms with the federation adapter deliberately slow.
- **Security requirements.** Part XII §12.9 (PII inventory, masking of P3 fields by default with reveal as a blocking-class audited operation), §12.4 (the cross-organisation probe returns 404), §12.12 (consent as the lawful basis — the record here, the interpreting policy in `svc-compliance`; the split is the §0.5 ruling and must not be blurred).
- **Documentation requirements.** README stating the §0.15 R1 ruling prominently, the merge reversibility guarantee, and the consent ownership split. Runbooks for a bad merge, federation outage and a suspected duplicate storm.
- **Sprint-specific Definition of Done.** Merge is proven reversible under crash injection. The organisation predicate is present in every resolution query, asserted by a static check as well as a test. Consent records carry mechanism and evidence, and a consent read is answerable without calling `svc-compliance`.
- **Acceptance criteria.** (1) The same phone number in two organisations of `t-bpo` produces two customers and neither is visible from the other. (2) Merge two records, reverse, and diff to zero. (3) Kill the process mid-merge; the state is pre- or post-merge, never hybrid. (4) With federation stubbed to 5 s, profile read still returns inside 250 ms with a staleness marker. (5) A masked P3 field reveal is refused when `svc-audit` is unavailable.
- **Must already exist.** S08, S09.
- **Next sprint depends upon.** S12 links conversations to customers; S13's routing context carries segment and VIP flags from here; S21's ticket requester and affected-party references resolve here.

---

#### S12 — `svc-conversation`

**Workstream** CORE · **Stage** 1 · **Phase** P06 · **Duration** 4 weeks · **Pod** 2 · **Critical path** Yes
**Read first:** Part 0 §0.7 (there is **no `message` domain** — messages are an entity within `conversation`), §0.11 (write p95 < 150 ms, read p95 < 200 ms), §0.14 (conversation versus session versus interaction); Part VII in full.

- **Objective.** Establish the message system of record for every digital channel, with a threading model and a state machine that a connector, an agent, an AI agent and an analytics projection all read the same way.
- **Features delivered.** Conversations with participants, threaded messages, delivery and read receipts, state transitions, attachments by reference, and a session model that correctly distinguishes one continuous connected period from the conversation that contains it.
- **Components to build.** `svc-conversation` with the canonical conversation and message model, the state machine, a participant model covering human agent, AI agent, customer and system, a session model, read/delivery receipt handling, attachment references to object storage, and the Typesense-ready projection contract (Postgres FTS at MVP per §0.3, with `packages/search` conventions applied so the V1 swap is contained).
- **Dependencies.** `S08 {config for channel definitions, audit}`, `S09 {edge}`. Soft: `[S11] {customer link}` — a conversation may exist before a customer is resolved and links later.
- **Database work.** `conversation` (channel, state, participants summary, customer reference, organisation, language, opened/closed timestamps); `message` (**time-partitioned per §0.3**, direction, author participant, content, content type, provider message reference, delivery state, redaction state); `conversation_participant`; `conversation_session`; `message_receipt`; `attachment_ref`. Idempotency keys on inbound message writes so a connector retry cannot duplicate. Retention: message content is the highest-value PII in the platform and carries a field-group retention class distinct from conversation metadata.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/conversations` | Open a conversation on a channel for a customer or an unresolved contact point |
| GET | `/v1/conversations/{id}` | Conversation with participants, state and session history |
| POST | `/v1/conversations/{id}/messages` | Append an inbound or outbound message, idempotently |
| GET | `/v1/conversations/{id}/messages` | Paged message history with redaction state applied |
| POST | `/v1/conversations/{id}/participants` | Add or remove a participant (human agent, AI agent, system) |
| POST | `/v1/conversations/{id}/state` | Transition state through the guarded state machine |
| POST | `/v1/conversations/{id}/receipts` | Record delivery or read receipts |
| GET | `/v1/conversations` | Search and filter by customer, channel, state, queue and time |

- **Frontend work.** None; the workspace is S19.
- **AI work.** None. The conversation is the substrate the AI later reads; no AI writes exist yet.
- **Infrastructure work.** Object-storage prefixes for attachments carrying the tenancy discriminator. Postgres FTS indexes with the search conventions.
- **Testing requirements.** **Unit**: state-machine transition table with **100% branch coverage of transitions** (§18.2.1). **Integration**: partition routing under `pg_partman`; idempotent message append under concurrent duplicate delivery; RLS matrix. **Contract**: `akili.conversation.conversation.created`, `akili.conversation.message.received`, `akili.conversation.message.sent`, `akili.conversation.conversation.closed` validate and are emitted through the outbox. **Load**: write p95 < 150 ms, read p95 < 200 ms at the §18.9 profile.
- **Security requirements.** Part XII §12.9 (message content masking, redaction state propagation), §12.4 (RLS plus the attachment prefix test), §12.10 (state transitions audited as spooling class; content reveals as blocking class).
- **Documentation requirements.** README including the §0.14 glossary distinctions, because "conversation", "session" and "interaction" are conflated by every vendor and conflating them here would corrupt analytics. Runbook for a stuck conversation state and for duplicate inbound messages.
- **Sprint-specific Definition of Done.** The four canonical conversation events emit through the outbox and land in ClickHouse via S10. The transition matrix is exhaustively tested. Idempotency proven under a deliberate duplicate storm.
- **Acceptance criteria.** (1) Append the same message twice with the same idempotency key: one row, one event. (2) An illegal state transition is rejected with a contract-conformant error. (3) A 200-message conversation reads inside 200 ms p95. (4) Message rows land in the correct monthly partition and a partition drop does not affect other tenants. (5) The four events are queryable in ClickHouse within 6 s.
- **Must already exist.** S08, S09.
- **Next sprint depends upon.** S13's work item references a conversation; S16's connectors write here and nowhere else; S25's ticket creation reads the conversation.

---

#### S13 — The Universal Work Item and `svc-routing`

**Workstream** WORK · **Stage** 1 · **Phase** P08 · **Duration** 6 weeks · **Pod** 2 · **Critical path** Yes
**Read first:** Part 0 §0.8 in full (including why `ussd` is its own type at `concurrency_cost` 1.0), §0.5 (the queue-definition ownership ruling), §0.11 (`svc-routing` 99.99%, enqueue→offer p95 < 1 s, no work item unrouted > 60 s without an explicit overflow decision); Part VIII for the offer lifecycle.

- **Objective.** Build the abstraction that makes "add a channel without redesigning the core" true. `svc-routing` knows only work items. Adding a channel later means adding a connector and a `type` — never touching the router. This sprint must precede every AI sprint, because AI needs somewhere to hand over to (§16.2 S5).
- **Features delivered.** A work item for every routable thing; a configurable routing engine over queue, skill, language, priority and overflow; runtime queue state; offer, accept, reject, timeout, re-offer; callback creation; overflow and failover decisions that are explicit and recorded.
- **Components to build.** `svc-routing` with: the work-item entity exactly as §0.8 specifies, including every `type` value and `concurrency_cost`; a **deterministic priority computation with recorded inputs** — priority is computed, never raw user input, and every assignment must be explainable; the routing engine with the **MVP predicate set of queue, skill, language, priority and overflow and nothing else** (configuration over code means tenant-authored predicates, not a DSL — this is the sprint where a routing engine most easily becomes a rules language); runtime queue state (depth, wait times, assignment decisions) held in Valkey with Postgres as the durable record; the offer state machine; overflow and failover rules; callback; the cached projection of queue and skill **definitions** read from `svc-config` and never written.
- **Dependencies.** `S08 {queue and skill definitions, audit}`, `S12 {conversation reference for source_ref}`. Soft: `[S14] {presence}` — routing is developed against a fake presence port from `packages/testing` and wired to the real service in S14.
- **Database work.** `work_item` (**time-partitioned per §0.3**, with every §0.8 field: type, source_ref, customer, channel, queue, priority, required skills, required language, SLA policy reference, state, concurrency cost, routing context, and the five timestamps); `routing_decision` (**time-partitioned**, capturing the inputs, the rule matched, the candidate set and the outcome, because an unexplainable assignment is a support incident); `queue_runtime_state`; `offer`; `callback_request`; `overflow_event`. No queue-definition table — the CI check from S08 enforces this.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/work-items` | Create and enqueue a work item of any type |
| GET | `/v1/work-items/{id}` | Work item with state, queue, priority and the routing decision trail |
| POST | `/v1/work-items/{id}/cancel` | Cancel with a reason, releasing capacity |
| POST | `/v1/work-items/{id}/requeue` | Requeue with a recorded reason and a priority recomputation |
| POST | `/v1/offers/{id}/accept` | Accept an offer, transitioning to assigned |
| POST | `/v1/offers/{id}/reject` | Reject with a reason, triggering re-offer |
| GET | `/v1/queues/{id}/state` | Runtime depth, oldest waiting, service level, agents available |
| POST | `/v1/queues/{id}/pull` | Pull the next eligible item, with anti-cherry-picking enforcement |
| POST | `/v1/callbacks` | Create a callback work item |
| GET | `/v1/work-items/{id}/explain` | The full priority and routing explanation for one item |

- **Frontend work.** None; S15 consumes offers.
- **AI work.** None, but two contracts are established that the AI plane depends on: `required_language` on the work item, and `routing_context` carrying AI summary and compliance flags. Their shapes are fixed here so S31 does not renegotiate them.
- **Infrastructure work.** Valkey runtime state with AOF persistence (durable obligation state, per §0.3). Routing must meet 99.99%: two replicas minimum, no synchronous dependency on any service below 99.95%, and a documented degradation path when `svc-config` is unavailable (serve the last cached definition projection).
- **Testing requirements.** **Unit**: priority computation, eligibility predicates, overflow arithmetic, concurrency-cost accounting — all pure functions with an injected clock. **Component**: offer state machine with 100% transition coverage. **Integration**: partition routing; RLS; Valkey loss and recovery leaving no work item stranded. **API**: anti-cherry-picking; cross-organisation queue access returning 404. **Load**: enqueue→offer p95 < 1 s at the §18.9 profile; the "no item unrouted > 60 s without an explicit overflow decision" invariant asserted under starvation. **Chaos**: `svc-config` killed — routing continues on the cached projection.
- **Security requirements.** Part XII §12.3 (queue visibility is a permission, evaluated at the service boundary), §12.4 (a BPO agent cannot enumerate another organisation's queues), §12.10 (routing decisions audited as spooling class).
- **Documentation requirements.** README stating the ownership boundary with `svc-config` and the MVP predicate set, with an explicit statement that extending the predicate set requires an ADR. Runbooks for queue starvation, offer storm, Valkey loss and a stuck work item.
- **Sprint-specific Definition of Done.** Every §0.8 `type` value exists and `ussd` carries `concurrency_cost` 1.0. Every assignment is explainable through `/explain`. The 60-second invariant is asserted under load. The definition/runtime ownership split is enforced by CI.
- **Acceptance criteria.** (1) Create work items of all fourteen types; each routes or overflows with a recorded decision. (2) A USSD work item consumes a full unit of agent capacity, and an agent with one USSD session receives no second offer. (3) Under a starvation scenario no item exceeds 60 s without an overflow event. (4) `/explain` reconstructs the priority inputs for an item assigned 24 h earlier. (5) Killing Valkey and restarting leaves every pending item recoverable with no duplicate assignment.
- **Must already exist.** S08, S12.
- **Next sprint depends upon.** S14 provides real capacity; S15 receives real offers; S22 makes tickets work items; S31 hands over to a queue.

---

#### S14 — `svc-presence` and `svc-realtime`

**Workstream** WORK · **Stage** 1 · **Phase** P06/P08 · **Duration** 6 weeks · **Pod** 2 · **Critical path** Yes
**Read first:** Part 0 §0.11 (`svc-presence` **100% agent-state timeline contiguity — no gaps, no overlaps**; `svc-realtime` 99.9% general and **99.99% for the offer-delivery subscription class**, offer delivery p95 < 150 ms); Part VIII §8.2 and the degradation ladder; Part IX (why contiguity matters for adherence).

- **Objective.** Give the router real capacity and give the desktop a transport. These are two services and two contracts, combined in one sprint because a presence change is the primary real-time payload and building them apart guarantees two incompatible session models. The contiguity guarantee is the load-bearing requirement: WFM adherence in S54 is built on it and cannot be repaired later.
- **Features delivered.** Agent state with reason codes; per-channel concurrency limits; real-time occupancy; a single multiplexed WebSocket/SSE transport delivering offers, conversation updates, presence and supervisor tiles.
- **Components to build.** `svc-presence`: agent state machine, reason codes from `svc-config`, capacity model consuming `concurrency_cost`, per-channel concurrency limits, occupancy computation, and the **contiguous state timeline** — an append-only interval record with an invariant that intervals abut exactly and never overlap, enforced in the write path rather than repaired by a job. `svc-realtime`: subscription registry in Valkey, multiplexed channel protocol, backpressure, resume-after-reconnect with no lost events, and the **separately classed, separately alerted offer-delivery subscription** with its own capacity headroom on its own gateway listener from S09.
- **Dependencies.** `S09 {isolated WebSocket listener}`, `S13 {offers and capacity queries}`.
- **Database work.** `agent_state` and `adherence_record`-precursor interval rows (**both time-partitioned per §0.3**) with the contiguity invariant enforced by exclusion constraint plus application logic; `agent_capability` (skills and proficiency, projected from `svc-config` and `svc-identity`); `channel_concurrency_limit`; `presence_session`. `svc-realtime` owns only ephemeral subscription state in Valkey and no durable domain table — recorded explicitly so nobody adds one.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/presence/state` | Set the calling agent's state with a reason code |
| GET | `/v1/presence/agents/{id}` | Current state, capacity consumed, occupancy |
| GET | `/v1/presence/queues/{id}/available` | Eligible, available agents for a queue and skill set |
| GET | `/v1/presence/agents/{id}/timeline` | Contiguous state timeline for a period |
| POST | `/v1/presence/capacity/limits` | Set per-channel concurrency limits (from config, not ad hoc) |
| GET | `/v1/realtime/token` | Short-lived subscription token scoped to tenant, organisation and subscription classes |
| WS | `/v1/realtime/stream` | Multiplexed subscription: offers, conversations, presence, supervisor tiles |
| GET | `/v1/realtime/health` | Connected sessions, per-class delivery latency, backpressure state |

- **Frontend work.** A minimal harness page only, to prove the transport; the real client is S15.
- **AI work.** None.
- **Infrastructure work.** Offer-delivery traffic pinned to the dedicated gateway listener and its own `svc-realtime` deployment with reserved headroom, separately alerted — because a 99.99% router delivering through a 99.9% transport is bounded at 99.9%. Sticky-session-free design so a pod loss reconnects elsewhere without state loss.
- **Testing requirements.** **Unit**: capacity arithmetic; occupancy; interval-contiguity invariant as a property test over generated state sequences. **Integration**: contiguity preserved under concurrent state changes and clock skew; subscription resume after a forced disconnect delivering every missed event exactly once. **Load**: offer delivery p95 < 150 ms with the reference number of connected agents; event→client p95 < 300 ms for general classes; steady-state bandwidth per connected agent measured against the `web-agent` budget of < 12 kbps (§0.11). **Chaos**: kill a `svc-realtime` pod under load — reconnection is transparent and no offer is lost; saturate general traffic and prove offer latency unaffected.
- **Security requirements.** Part XII §12.2 (subscription tokens are short-lived, scoped and not reusable across tenants), §12.4 (a subscription cannot receive another tenant's or organisation's events — asserted by an active probe test), §12.7 (WebSocket origin checks, message size limits, per-connection rate limits).
- **Documentation requirements.** READMEs for both services, with the contiguity invariant stated as a contract other services depend on. Runbooks for transport saturation, offer-delivery latency breach, a contiguity violation (a P1, because adherence data becomes unusable) and mass reconnection after a deploy.
- **Sprint-specific Definition of Done.** Contiguity is proven by property test and by a 24-hour synthetic agent-day with zero gaps and zero overlaps. Offer-delivery latency is measured separately from general traffic and both meet their SLOs. Reconnection loses nothing.
- **Acceptance criteria.** (1) A synthetic agent performing 500 state changes over a simulated day produces a timeline with zero gaps and zero overlaps. (2) An agent at capacity receives no further offers, and capacity is released exactly on wrap completion. (3) Offer delivery p95 < 150 ms while general traffic is at its saturation limit. (4) Force-disconnect an agent mid-offer; on reconnect the offer is present and not double-delivered. (5) A cross-tenant subscription attempt is refused and recorded.
- **Must already exist.** S09, S13.
- **Next sprint depends upon.** S15 is a client of both; S20's wallboard subscribes; S54's adherence is computed from the timeline created here.

---

#### S15 — The `web-agent` shell that can receive and handle a work item

**Workstream** DESK · **Stage** 1 · **Phase** P09 · **Duration** 4 weeks · **Pod** 2 · **Critical path** Yes
**Read first:** Part 0 §0.3 (frontend stack), §0.5 (browser support baseline), §0.11 (`web-agent` app SLOs: initial payload ≤ 450 KB, screen-pop to interactive p95 < 1.0 s, heap < 350 MB at 20 open conversations); Part VIII in full, especially §8.2 and the degradation ladder.

- **Objective.** Produce the smallest desktop that genuinely closes the loop: an agent logs in, goes available, receives a real offer over the real transport, accepts it, works it and completes it. Everything after this is breadth on a proven spine, and Part XVI names the desktop as the place a small team's velocity assumption most often breaks.
- **Features delivered.** Login via Keycloak; presence control with reason codes; an offer toast with accept, reject and timeout; a work-item surface; wrap and disposition; a work list; the degradation ladder's first rungs.
- **Components to build.** `apps/web-agent` on React 19, TanStack Router and Query, Tailwind 4, shadcn/ui and Zustand. `packages/ui` as the owned component layer with the design tokens, data grid, toast, panel and form primitives every later app reuses. A BFF pattern for the desktop's read aggregation (thin, per §0.4's rejection of GraphQL). The real-time client with reconnection, resume and the degradation ladder. The **Environment Readiness Check** scaffold reporting browser, RAM, screen resolution, audio devices and network quality against Part VIII §8.2 — shipped as a route now because it is a pre-sales and onboarding tool, and discovering an unsupported fleet during onboarding is recoverable while discovering it after go-live is not.
- **Dependencies.** `S14 {offers over the real transport, presence API}`. Soft: `[S11] {customer context}`, `[S12] {conversation history}` — rendered from fixtures if not yet wired.
- **Database work.** None. The desktop owns no data. Local state is ephemeral, with drafts persisted to browser storage under a tenancy-scoped key.
- **API work.** No new server endpoints. The BFF read-aggregation contract is added to `packages/contracts`: one screen-pop payload assembling work item, customer header and conversation summary, so the desktop makes one call rather than four on the critical pop path.
- **Frontend work.** Screens: login, agent home with work list, presence control, offer toast, work-item detail, wrap and disposition, Environment Readiness Check. States for every screen: loading, empty, error, offline, degraded, permission-denied. Keyboard-complete navigation. An axe-class accessibility scan with **zero critical findings** as a build gate. Performance budget enforced in CI: initial payload ≤ 450 KB.
- **AI work.** None.
- **Infrastructure work.** Static hosting behind Cloudflare with immutable asset hashing; RUM wired to the observability spine so the app SLOs in §0.11 are measured rather than asserted; a feature-flag client (OpenFeature/Unleash) because vertical packs and per-tenant capability gating ship this way.
- **Testing requirements.** **Unit/component** for state logic and reducers. **E2E journey** (Part XVIII §18.2.2, work-distribution group): "skill+language routed offer → accept" and "offer timeout → re-offer" run in a real browser against a reduced cell. Accessibility scan as a gate. Performance assertions on payload size and screen-pop time as tests, not observations. Visual snapshots restricted to genuine contracts only, per §18.2.3.
- **Security requirements.** Part XII §12.2 (OIDC code flow with PKCE, no token in local storage where a cookie will do, session timeout and re-auth), §12.7 (CSP, no inline script, subresource integrity), §12.9 (no PII in browser storage beyond the working set; drafts encrypted or scoped and cleared on logout), §12.3 (the UI hides what the user cannot do **and** the API refuses it — the UI is never the control).
- **Documentation requirements.** App README with the component conventions and the state-management rules. A short design-system document in `packages/ui`. A runbook for "agents cannot receive offers" that distinguishes transport, routing and presence causes, because that triage will be needed weekly.
- **Sprint-specific Definition of Done.** An agent completes the full offer-to-disposition loop against real services with no fixtures. The performance budget and the accessibility gate are enforced in CI. RUM reports screen-pop time.
- **Acceptance criteria.** (1) Two agents in different organisations of `t-bpo` log in; each sees only their own queues and work items. (2) An offer arrives within the delivery SLO, is accepted, worked and dispositioned, and capacity is released. (3) Rejecting an offer re-offers it to the next eligible agent. (4) Initial payload ≤ 450 KB and screen-pop to interactive p95 < 1.0 s, evidenced by a CI report. (5) Killing the WebSocket mid-session degrades visibly and recovers with no lost offer. (6) The axe scan reports zero critical findings.
- **Must already exist.** S14.
- **Next sprint depends upon.** S19 extends this shell into the omnichannel workspace; S20 reuses `packages/ui`; S24 adds ticketing surfaces; S45 adds the softphone.

---

### Stage 2 — Digital channels, the desktop and the ticket core

Part XVI's Stage 2 objective, restated: **a complete digital contact centre with no AI in it.** A customer sends a WhatsApp message, it becomes a work item, it routes to a human on a real desktop, a ticket carries an SLA clock, and everything is audited, isolated, instrumented and reconciled. This is independently sellable and it is the escape hatch every later AI sprint inherits.

---

#### S16 — `gw-channel`, the Connector SDK and the web chat connector

**Workstream** CHAN · **Stage** 2 · **Phase** P07 · **Duration** 6 weeks · **Pod** 2 · **Critical path** Yes
**Read first:** Part 0 §D3 (own the channel layer — the single biggest divergence from the closest observable competitor), §0.4 (the WhatsApp iGaming prohibition), §0.11 (`gw-channel` ingest→ack p95 < 500 ms, **zero message loss**, delivery retried to 24 h); Part VII in full.

- **Objective.** Own the channel layer. Normalise every inbound and outbound digital channel to one canonical message envelope, and prove the Connector SDK with the connector that has no external dependency — web chat — so that a Meta delay cannot block the phase.
- **Features delivered.** A canonical message envelope; a documented Connector SDK with a conformance suite; inbound and outbound web chat; per-tenant channel configuration; policy guards enforced centrally.
- **Components to build.** `gw-channel`: envelope normalisation in both directions, inbound ingest with acknowledgement and durable buffering, outbound dispatch with retry to 24 h and dead-lettering, provider-reference correlation, rate-limit and window handling per provider, attachment handling with virus scanning hook, and the **policy guard layer — enforced in `gw-channel`, never in a connector** — including the hard iGaming guard of §0.4 and the quiet-hour and consent evaluation hooks that call `svc-compliance` and `svc-customer` (stubbed to permissive-with-audit until S40, with the stub declared and tracked). `packages/connector-sdk`: the connector contract (inbound normalise, outbound render, capability declaration, health, credential handling), a conformance suite any connector must pass, and a local harness. The **web chat connector** as the reference implementation.
- **Dependencies.** `S12 {conversation and message write path}`, `S13 {work-item creation on inbound}`. Soft: `[S11] {customer resolution on inbound}` — an unresolved contact point is a valid state.
- **Database work.** `channel_instance` (tenant, organisation, provider, credentials reference, capability set, status); `inbound_buffer` and `outbound_dispatch` (**both time-partitioned**, with attempt counts, provider references and terminal states); `policy_decision` recording every guard evaluation and its outcome, because a refused send must be explainable. Message bodies are **not** duplicated here — `svc-conversation` is the system of record and `gw-channel` holds only transport state, which is the "one domain, one owner, one store" rule applied at the point it is most often broken.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/channels` | Register a channel instance for a tenant and organisation |
| GET | `/v1/channels/{id}/capabilities` | Declared capabilities (attachments, templates, typing, receipts, windows) |
| POST | `/v1/messages/outbound` | Send an outbound message, subject to policy guards |
| GET | `/v1/messages/outbound/{id}` | Dispatch state and provider reference |
| POST | `/webhooks/{provider}/{channel_id}` | Provider inbound webhook (signature-verified, idempotent) |
| GET | `/v1/channels/{id}/health` | Connector health, provider window state, backlog depth |
| POST | `/v1/policy/preview` | Evaluate whether a send would be permitted, and why — used by the desktop |

- **Frontend work.** None here; the widget is S17 and the agent composer is S19. `/v1/policy/preview` exists so the composer can show an agent *why* a send is blocked rather than failing at submit.
- **AI work.** None.
- **Infrastructure work.** Durable inbound buffering so an ack is never given for a message that could be lost; outbound retry scheduling on the MVP queue (BullMQ on Valkey); provider credential storage through the secret store only; per-provider circuit breakers.
- **Testing requirements.** **Contract**: the connector conformance suite is itself the contract test for any connector. **Integration**: zero message loss under connector crash, provider 500s and Valkey restart; idempotent webhook handling under duplicate delivery; retry to 24 h with correct backoff and a terminal dead-letter. **API**: signature verification rejection cases. **E2E journey**: "widget chat → handover → ticket" is not yet complete, but "web chat inbound → work item → agent reply → customer receives" runs end to end. **Load**: ingest→ack p95 < 500 ms at the §18.9 profile.
- **Security requirements.** Part XII §12.7 (webhook signature verification, replay windows, payload size limits), §12.6 (provider credentials from the secret store, never in config rows), §12.9 (attachment scanning and content-type enforcement), §12.11 (inbound abuse and flood controls per channel instance), §12.12 (the iGaming policy guard is a compliance control with a test, not a documented intention).
- **Documentation requirements.** `packages/connector-sdk/README` as a genuine third-party-quality guide, because connector count is a roadmap lever. A runbook per failure mode: provider outage, credential expiry, backlog growth, dead-letter drain. An ADR recording D3 and the rejection of a rented omnichannel layer.
- **Sprint-specific Definition of Done.** The conformance suite exists and the web chat connector passes it unmodified. Zero message loss is proven under three distinct failure injections. The iGaming guard is enforced centrally and a connector cannot bypass it — proven by a test that attempts exactly that.
- **Acceptance criteria.** (1) 10,000 inbound messages during a rolling connector restart: all appear exactly once in `svc-conversation`. (2) An outbound send to a provider returning 500 for two hours is retried and either delivered or dead-lettered with an explanation, never silently dropped. (3) A gambling-vertical tenant's promotional WhatsApp template is refused by the guard with a policy reason, and the refusal is audited. (4) A connector that fails one conformance case cannot be registered. (5) Ingest→ack p95 < 500 ms in a load report.
- **Must already exist.** S12, S13.
- **Next sprint depends upon.** S17, S18 and S38 are connectors or clients of this envelope; S19's composer sends through it; S25 creates tickets from these conversations.

---

#### S17 — `widget-web`

**Workstream** CHAN·DESK · **Stage** 2 · **Phase** P07 · **Duration** 4 weeks · **Pod** 1–2 · **Critical path** No (parallel; ‖ S18, S19)
**Read first:** Part 0 §0.3 (Preact, Shadow DOM, **< 60 KB gzip**), §0.11 (widget SLOs: ≤ 60 KB gzip, TTI p95 < 1.5 s on 3G, zero host-page conflicts, **offline queueing with no message loss across a reconnect**); Part VII for the widget's channel contract.

- **Objective.** Ship the embeddable chat surface that must load on a 3 G Lagos connection, must not conflict with any host page's framework or CSS, and must not lose a message when the network drops mid-sentence.
- **Features delivered.** An embeddable chat widget: launcher, transcript, composer, attachments, typing indicators, read receipts, offline queueing, reconnection, localisation, branding, and the AI-disclosure surface reserved for S31.
- **Components to build.** `apps/widget-web` on vanilla TypeScript plus Preact inside a **Shadow DOM**, with its own reset so the host page cannot style it and it cannot style the host page. A loader snippet under 2 KB that lazily fetches the bundle. Local message queue with durable browser storage and exactly-once replay on reconnect. Locale bundles loaded on demand. A configuration endpoint contract so branding, language and enabled features come from `svc-config`.
- **Dependencies.** `S16 {web chat connector, envelope, outbound dispatch}`.
- **Database work.** None. Widget session identity is a signed, short-lived token issued by `gw-channel`; no durable widget-owned table exists.
- **API work.** Public widget endpoints, deliberately minimal and separately rate-limited at the edge:

| Method | Path | Purpose |
|---|---|---|
| POST | `/public/v1/widget/session` | Establish an anonymous or identified widget session, returning a scoped token |
| GET | `/public/v1/widget/config` | Branding, locale, enabled features, disclosure text reference |
| POST | `/public/v1/widget/messages` | Send a message, idempotently keyed by a client-generated id |
| GET | `/public/v1/widget/stream` | Server-sent event stream for inbound messages and state |
| POST | `/public/v1/widget/attachments` | Pre-signed attachment upload |

- **Frontend work.** All of it. Screens/states: closed launcher, opening, connecting, connected, queued-for-agent, agent-connected, offline-with-queued-messages, reconnecting, session-ended, error, unsupported-browser. Right-to-left support for Arabic. Reduced-motion and screen-reader support. Bundle-size budget enforced in CI as a hard failure at 60 KB gzip.
- **AI work.** None yet, but the disclosure slot is designed now: an unavoidable, non-dismissible disclosure line rendered before the first AI turn, with the text sourced from an approved set (§0.10.1). Building the slot later means retrofitting a legally mandatory element into a size-budgeted bundle.
- **Infrastructure work.** Cloudflare CDN delivery with immutable hashing and a documented cache-invalidation path; a 3 G throttled performance test in CI; cross-browser matrix from §0.5.
- **Testing requirements.** **Unit** for the queue and replay logic. **E2E journey** on the real browser matrix including iOS Safari, on a throttled 3 G profile: connect, send, lose network, send offline, reconnect, assert exact-once delivery and correct ordering. Host-page conflict tests against pages built with React, Angular, Vue, Bootstrap and a CSS reset, asserting zero style or global leakage. Bundle-size and TTI assertions as tests.
- **Security requirements.** Part XII §12.7 (public endpoint rate limiting, origin allow-list per channel instance, CSRF-immune design, no cookies where a token suffices), §12.9 (nothing internal ever rendered — no queue names, no agent identities beyond display name, no internal notes; the same prohibition `web-portal` carries later), §12.11 (abuse controls: per-origin and per-session flood limits, CAPTCHA hook).
- **Documentation requirements.** An installation guide for a customer's webmaster, including CSP requirements and the domains to allow-list. A runbook for "widget not loading on a customer site" that covers CSP, ad-blockers and cache.
- **Sprint-specific Definition of Done.** ≤ 60 KB gzip enforced in CI. Zero host-page conflicts across the five framework fixtures. Offline queueing proven lossless and order-preserving on a real mobile browser.
- **Acceptance criteria.** (1) Bundle ≤ 60 KB gzip, failing the build at 60.1 KB. (2) TTI p95 < 1.5 s on the throttled 3 G profile. (3) Type three messages with the network disabled, re-enable, and all three arrive once, in order. (4) Embedded in five differently-built host pages, no style or global-scope conflict is detectable. (5) An Arabic locale renders right-to-left correctly on iOS Safari.
- **Must already exist.** S16.
- **Next sprint depends upon.** S31's disclosure renders in the reserved slot; S45 adds the WebRTC call button to this same bundle and inherits its size budget.

---

#### S18 — The WhatsApp connector

**Workstream** CHAN · **Stage** 2 · **Phase** P07 · **Duration** 2 weeks · **Pod** 1 · **Critical path** Yes (commercially)
**Read first:** Part 0 §D3, §0.4 (WhatsApp is a **service** channel on an approved WABA only; no acquisition use in gambling verticals, with the guard in `gw-channel`); Part VII for template and window semantics; Part XXI §21.10.1 (WhatsApp is the commercial wedge).

- **Objective.** Deliver the channel the commercial wedge is priced on, as a connector that passes the conformance suite without a single special case in `gw-channel`. If this connector needs a core change, the SDK is wrong.
- **Features delivered.** Inbound WhatsApp messages including media; outbound free-form inside the customer-service window; outbound templates outside it; delivery and read receipts; template management; the 24-hour window state made visible to agents.
- **Components to build.** A connector on the chosen BSP or Cloud API direct, implementing the SDK contract: signature-verified webhook, media download and re-hosting to object storage, sticker/location/contact message-type normalisation, template rendering with parameter validation, window-state tracking, and capability declaration so `gw-channel` and the desktop know what is possible. Template registry surfaced through `svc-config`.
- **Dependencies.** `S16 {SDK, conformance suite, envelope, policy guards}`.
- **Database work.** `channel_template` (definition, approval state, language variants, parameter schema) and `channel_window_state` per customer contact point. No message duplication.
- **API work.** No new public surface beyond the provider webhook path from S16 and:

| Method | Path | Purpose |
|---|---|---|
| GET | `/v1/channels/{id}/templates` | List templates with approval state and language variants |
| POST | `/v1/channels/{id}/templates` | Submit a template for provider approval |
| GET | `/v1/channels/{id}/window/{contact_point}` | Current customer-service window state and expiry |

- **Frontend work.** None new; the composer in S19 reads window state and template availability through the capability contract.
- **AI work.** None.
- **Infrastructure work.** BSP credentials in the secret store; per-number rate limits; media re-hosting with retention classes; a provider-outage circuit breaker with an explicit degradation message.
- **Testing requirements.** **Contract**: the connector passes the full conformance suite. **Integration** against a provider sandbox or a recorded-fixture double: inbound media, template send, window expiry mid-conversation, receipt handling, duplicate webhook. **E2E journey**: "WhatsApp inbound → work item → human reply → resolved" runs green.
- **Security requirements.** Part XII §12.7 (webhook signature and replay protection), §12.9 (media scanned and access-controlled; a media URL is never a bearer token), §12.12 (the iGaming guard is asserted for this connector specifically, since it is the channel the prohibition concerns).
- **Documentation requirements.** An onboarding runbook covering WABA verification, display-name approval, template review and the number-migration path, because these are external clocks the team will hit repeatedly. A README stating the §0.4 policy position in plain terms.
- **Sprint-specific Definition of Done.** Conformance suite green with no core changes to `gw-channel`. Window semantics correct across expiry. The policy guard demonstrably applies.
- **Acceptance criteria.** (1) An inbound image message becomes a conversation message with a re-hosted, access-controlled attachment. (2) A free-form send outside the window is refused with a policy reason and the template path is offered. (3) A duplicate webhook produces one message. (4) A gambling-vertical promotional template is refused by the central guard. (5) The provider being unavailable for 30 minutes results in retry and no loss.
- **Must already exist.** S16. A verified WABA and a live BSP account — started in Part XVI P01 week 1 and **the item most likely to be late**. If it is late, this sprint slips and S16's web chat connector carries the phase; that substitution is the designed mitigation.
- **Next sprint depends upon.** S19's composer; S25's ticket creation from WhatsApp; the pilot's channel mix.

---

#### S19 — The `web-agent` omnichannel workspace

**Workstream** DESK · **Stage** 2 · **Phase** P09 · **Duration** 6 weeks · **Pod** 2 · **Critical path** Yes
**Read first:** Part 0 §0.11 (`web-agent` SLOs including heap < 350 MB at 20 open conversations and the degradation ladder); Part VIII in full — this sprint implements it; Part XII §12.3.

- **Objective.** Turn the shell into a workspace an agent can work in all day across chat and WhatsApp simultaneously, with the degradation ladder engaging before any interaction is lost.
- **Features delivered.** Multi-conversation workspace with tabs and concurrency awareness; composer with attachments, templates, macros and canned responses; conversation history; customer context pane; transfer and consult; wrap and disposition; search; saved views; notifications; the full degradation ladder.
- **Components to build.** Workspace shell with a conversation tab model bounded by the agent's concurrency limits; composer with the channel-capability contract driving what is possible (no WhatsApp free-form outside the window, no attachments where unsupported) and `/v1/policy/preview` explaining refusals; customer context pane from `svc-customer`; conversation history from `svc-conversation`; transfer and consult flows through `svc-routing`; disposition capture from `svc-config`; federated search fanned out by the BFF across `svc-conversation` and `svc-customer` — a **federated query, never a shared index** (§0.3, and note there is no `svc-search`); the degradation ladder of Part VIII with named rungs and visible state.
- **Dependencies.** `S15 {shell, packages/ui, real-time client}`, `S16 {envelope, outbound, capabilities}`. Soft: `[S18] {WhatsApp}` — the workspace ships with web chat if WhatsApp is late.
- **Database work.** None owned. Saved views and per-agent UI preferences are stored through `svc-config`'s user-scoped namespace rather than a new table, which keeps configuration in one place.
- **API work.** Additions to the BFF contract: a single workspace-bootstrap payload; a federated-search operation with per-domain result typing and per-domain latency budgets; a bulk-disposition operation with a cap and a mandatory reason.
- **Frontend work.** Screens: workspace with N conversation tabs, composer, customer context, conversation history, transfer dialog, consult dialog, wrap/disposition, search, saved views, notification centre, degraded-mode banner. Every screen carries loading, empty, error, offline, degraded and permission-denied states. Heap profiling at 20 open conversations as a CI-gated measurement. Keyboard-complete operation with a documented shortcut map. Axe scan gate maintained at zero critical findings.
- **AI work.** None. The assist panel's slot is reserved for S39 with a feature flag so the layout does not change when it lands.
- **Infrastructure work.** RUM assertions on screen-pop, tab switch and composer latency; a synthetic browser probe running the accept-and-reply journey continuously in staging.
- **Testing requirements.** **E2E journeys** (digital group): "widget chat → handover → ticket" once S25 lands, and now "web chat and WhatsApp handled concurrently by one agent". **Load**: a headless-Chrome fleet at the reference agent concurrency asserting heap, bandwidth and tab-switch latency. **Accessibility** gate. **Chaos**: transport loss, `svc-customer` slow, `svc-conversation` unavailable — each engages a named degradation rung and never loses a typed message.
- **Security requirements.** Part XII §12.3 (field-level read filtering asserted on the **API response body**, not the UI), §12.9 (masked fields masked by default; reveal is a blocking-class audited action with a reason), §12.4 (an agent switching organisations sees a hard boundary, and cross-organisation search returns nothing rather than an error that confirms existence).
- **Documentation requirements.** An agent-facing quick reference including the shortcut map — the first artefact the pilot's trainers will ask for. A runbook for "agent reports a lost message" that walks the degradation ladder.
- **Sprint-specific Definition of Done.** An agent handles a chat and a WhatsApp conversation side by side without navigation. The degradation ladder engages in all three failure injections without losing a draft. Heap and bandwidth budgets measured.
- **Acceptance criteria.** (1) One agent works four concurrent conversations across two channels; capacity is respected and no offer arrives beyond the limit. (2) With 20 conversations open, heap < 350 MB and steady-state bandwidth < 12 kbps. (3) A typed draft survives a 60-second transport outage and sends on recovery. (4) A masked field reveal is audited and refused when audit is unavailable. (5) Federated search returns results from both domains inside its budget, and cross-organisation results are absent.
- **Must already exist.** S15, S16.
- **Next sprint depends upon.** S24 adds ticketing surfaces here; S27 proves handover here; S39 adds the assist panel; S45 adds the softphone.

---

#### S20 — `web-admin` and `web-supervisor` MVP consoles

**Workstream** DESK · **Stage** 2 · **Phase** P09 · **Duration** 4 weeks · **Pod** 2 · **Critical path** No (‖ S21–S23)
**Read first:** Part 0 §0.2 principle 1, §0.11 (`web-admin` page interactive p95 < 2.5 s and **every config write audited and versioned**; `web-supervisor` wallboard first paint p95 < 2.0 s, live tile update p95 < 1.0 s); Part VIII and Part XI for the supervisor surfaces.

- **Objective.** Give administrators a write surface for the configuration that already exists and supervisors a live wallboard, so that a pilot can be operated by the customer rather than by us. This sprint deliberately covers only the surfaces whose backing configuration exists — it is not the full console, which is S56.
- **Features delivered.** Admin: users, roles, teams, organisations, queues, skills, business hours, channels, dispositions, custom fields, vertical-pack install, and a configuration change history with diff and rollback. Supervisor: live queue tiles, agent-state board, service-level indicators, and a work-item drill-through.
- **Components to build.** `apps/web-admin` and `apps/web-supervisor` on `packages/ui`. A generic **configuration editor** driven by the `svc-config` definition schemas, so adding a new configuration namespace later requires no new admin screen — this is the mechanism that makes "a new queue must never require a deployment" true for the admin surface as well as the backend. A real-time tile framework subscribing to `svc-realtime` and reading the `svc-analytics` real-time seed path.
- **Dependencies.** `S08 {config and audit}`, `S15 {packages/ui, auth}`. Soft: `[S10] {metric queries}`, `[S14] {presence tiles}` — tiles degrade to a polled read if the real-time path is not ready.
- **Database work.** None owned.
- **API work.** No new domain endpoints; both apps consume `svc-identity`, `svc-config`, `svc-routing`, `svc-presence` and `svc-analytics`. One BFF addition per app for read aggregation, with the supervisor's wallboard payload explicitly sized so that first paint can meet 2.0 s.
- **Frontend work.** Admin screens: user list and detail, role editor, organisation switcher, queue editor, skill editor, business-hours calendar editor with timezone and holiday handling, channel configuration, disposition and custom-field editors, vertical-pack installer, change history with diff and rollback. Supervisor screens: wallboard, queue detail, agent board, work-item drill-through. All with the six standard states. Accessibility gate maintained.
- **AI work.** None.
- **Infrastructure work.** Both apps behind the CDN with RUM; the wallboard's subscription class declared separately from the offer class so a wallboard flood cannot degrade offer delivery.
- **Testing requirements.** **E2E journeys** (platform group): "tenant provisioning → Keycloak realm → first agent login" completes entirely through `web-admin`; "publish a queue definition → routing behaviour changes" without a deployment. **API**: negative authorisation on every admin operation. **Load**: wallboard first paint and tile update latency at the reference tile count. Accessibility gate.
- **Security requirements.** Part XII §12.3 (administrative permissions are separate from operational ones; a supervisor cannot edit roles), §12.10 (every configuration write is audited and versioned, and a write is refused when audit is unavailable — the blocking class in action), §12.4 (an organisation-scoped administrator cannot see or edit tenant-level configuration).
- **Documentation requirements.** An administrator guide covering queues, skills, business hours and dispositions, written to be handed to a pilot customer. A runbook for "a bad configuration publication" pointing at rollback.
- **Sprint-specific Definition of Done.** A queue, a skill, a business-hours calendar and a disposition set can be created, published and rolled back entirely through the UI, with every write audited. The wallboard renders live within its SLO.
- **Acceptance criteria.** (1) An administrator creates a queue and a skill, and a work item routes by them within the config propagation budget, with no deployment. (2) A configuration change shows a diff, an author and a timestamp, and rolls back cleanly. (3) With `svc-audit` unavailable, a configuration write is refused with a clear message. (4) Wallboard first paint p95 < 2.0 s and tile update p95 < 1.0 s at reference load. (5) An organisation-scoped admin in `t-bpo` cannot see another organisation's queues.
- **Must already exist.** S08, S15.
- **Next sprint depends upon.** S21's ticket taxonomy and custom fields are administered here; S56 extends both apps.

---

#### S21 — (A-T1) Ticket domain foundation

**Workstream** TKT · **Stage** 2 · **Phase** P10 · **Duration** 4 weeks · **Pod** 2 · **Critical path** Yes
**Read first:** Annex A §A.3 (field sets), §A.4 (custom fields and schemas), §A.11.6 (retention as a matrix), §A.21 (architecture, entities, events, permissions), §A.26 T1; Part 0 §0.13.3 and §0.13.8.

- **Objective.** Make the ticket a first-class, tenant-isolated, auditable entity with a complete field set, a taxonomy and per-field-group retention — before any lifecycle, routing, SLA or AI behaviour is layered on it.
- **Features delivered.** Ticket create, read, update; human-readable references; base field set; core custom-field types; category/subcategory/issue-type taxonomy; internal and public notes; attachments; requester and affected party distinguished.
- **Components to build.** `svc-ticket` with the entity and its children, per-tenant reference sequences that are collision-free under concurrency, the base field set of Annex A §A.3.2–A.3.3, core custom-field types, the taxonomy resolved from `svc-config`, notes with visibility, attachments by reference, and **field-group retention classes assigned to every field** — Annex A specifies per-field-group retention as the only correct resolution of the colliding-floors problem, and assigning it later means revisiting every field.
- **Dependencies.** `S06 {outbox}`, `S08 {taxonomy, custom-field definitions, audit}`. Soft: `[S11] {requester resolution}`, `[S12] {source conversation}`.
- **Database work.** `ticket` (**time-partitioned per §0.3**), `ticket_field_value`, `ticket_note`, `ticket_attachment`, `ticket_reference_sequence`, `ticket_taxonomy_assignment`, `ticket_party` (requester versus affected party — an Annex A extension over Part 0's customer model, required for lawful disclosure, DSAR scope and RG marker attribution). Every field carries a PII class and a retention class. Isolation tests generated for every table **and every join table**.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/tickets` | Create a ticket with taxonomy, parties and field values |
| GET | `/v1/tickets/{id}` | Ticket with fields, parties, notes and attachment references |
| PATCH | `/v1/tickets/{id}` | Update fields with validation against the pinned schema version |
| GET | `/v1/tickets` | List and filter by organisation, taxonomy, party, state and time |
| POST | `/v1/tickets/{id}/notes` | Add an internal or public note |
| POST | `/v1/tickets/{id}/attachments` | Attach a scanned file by reference |
| GET | `/v1/ticket-schemas/{id}` | The custom-field schema and its version |

- **Frontend work.** None; S24 is the workspace surface. Taxonomy and custom-field administration is already possible through S20's generic configuration editor.
- **AI work.** None. AI classification is A-T7 in S33 and must not be pre-empted here.
- **Infrastructure work.** Attachment storage prefixes with tenancy discriminators; reference-sequence contention tested under load.
- **Testing requirements.** **Unit**: reference generation, field validation, schema-version pinning. **Integration**: partitioning; the non-waivable isolation test on every table and join table; concurrent reference generation producing no collision. **Contract**: `akili.ticket.ticket.created` and the ticket update event emitted through the outbox and validated. **API**: field-level permission filtering on the response body.
- **Security requirements.** Part XII §12.9 (PII class on every field; note visibility enforced server-side), §12.10 (audit on every state change), §12.4 (a BPO agent receives **404, not 403**, for another organisation's ticket).
- **Documentation requirements.** README with the entity model, the retention matrix and the reference format. A runbook for reference-sequence exhaustion and for a mis-assigned retention class.
- **Sprint-specific Definition of Done.** Every field in Annex A §A.3.2–A.3.3 exists with its PII and retention class. The isolation test passes on every new table. Reference generation is collision-free under concurrency.
- **Acceptance criteria.** (1) 1,000 concurrent creates produce 1,000 unique references with no gaps that matter and no duplicates. (2) A ticket can be created, read, updated and audited through published contracts only. (3) A field with no retention class fails a publish-time check. (4) A cross-organisation ticket read returns 404. (5) The ticket-created event is queryable in ClickHouse within 6 s.
- **Must already exist.** S06, S08. Annex A read in full.
- **Next sprint depends upon.** S22 needs the entity, the audit trail and the schema registry.

---

#### S22 — (A-T2, A-T3) Ticket lifecycle and ticket routing

**Workstream** TKT · **Stage** 2 · **Phase** P10 · **Duration** 4 weeks · **Pod** 2 · **Critical path** Yes
**Read first:** Annex A §A.5 (lifecycle and invariants), §A.7 (queues and assignment), §A.26 T2 and T3; Part 0 §0.8, §0.5 (queue ownership).

- **Objective.** Deliver a guarded, configurable, invariant-protected state machine and make tickets work items in the one routing engine — combined because a status has no meaning until something can be assigned by it, and because both are the same pod's sequential work on the same entity.
- **Features delivered.** Default lifecycle with guarded transitions; configurable statuses and transitions with no deployment; substatus, pending reason, resolution reason, disposition and root cause; status history; ticket work items with skill and language routing; queue views with pull and anti-cherry-picking; assignment, reassignment and transfer with counters.
- **Components to build.** The lifecycle engine with role and required-field guards, base-semantic mapping for tenant-defined statuses, `schema_version` and `lifecycle_version` pinning so in-flight tickets keep their versions, and the Annex A §A.5.4 invariants enforced in code. Work-item creation and cancellation driven by ticket state; deterministic priority computation with recorded inputs; skill and language mapping from the taxonomy; queue membership rules, permissions, visibility and SLA defaults read from `svc-config`; pull with anti-cherry-picking; the degradation path when `svc-routing` is unavailable (tickets are still created and worked, just not offered).
- **Dependencies.** `S13 {work item, routing engine, explain}`, `S14 {presence capacity}`, `S21 {ticket entity}`.
- **Database work.** `ticket_status_history`, `lifecycle_definition` (in `svc-config`), `ticket_assignment`, `ticket_transfer`, `ticket_queue_membership_snapshot`. Additions to `ticket` for status, substatus, pending reason, resolution reason, disposition, root cause, pinned versions.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/tickets/{id}/transitions` | Attempt a transition, guarded by role and required fields |
| GET | `/v1/tickets/{id}/transitions/available` | Transitions available to the calling principal now |
| GET | `/v1/tickets/{id}/history` | Status history with actor, reason and timestamps |
| POST | `/v1/tickets/{id}/assign` | Assign or reassign with a reason, updating counters |
| POST | `/v1/tickets/{id}/transfer` | Transfer between agents or queues |
| GET | `/v1/ticket-queues/{id}/view` | Queue view with filters, ordering and permission scoping |
| POST | `/v1/ticket-queues/{id}/pull` | Pull the next eligible ticket with anti-cherry-picking |

- **Frontend work.** None; S20's configuration editor already administers lifecycles, and S24 builds the agent surface.
- **AI work.** None.
- **Infrastructure work.** None new.
- **Testing requirements.** **Unit**: the **exhaustive transition-matrix test** — for every lifecycle version, every (status, role, field-state) triple asserted as permitted or rejected — plus model-based testing generating random valid sequences and asserting the §A.5.4 invariants after each, over 10⁵ sequences. **Integration**: membership-rule change re-routing existing tickets with the move audited; version pinning across a lifecycle publication. **API**: cross-organisation queue access returning 404. **Contract**: `akili.ticket.ticket.status_changed`, `akili.ticket.ticket.assigned`.
- **Security requirements.** Part XII §12.3 (transition permissions at the service boundary with the gateway bypassed), §12.10 (every transition audited with actor and reason), §12.4 (queue visibility per organisation).
- **Documentation requirements.** README documenting the base semantics a tenant status must map to, and why. Runbooks for a stuck ticket, an unreachable status and a bad lifecycle publication.
- **Sprint-specific Definition of Done.** The exhaustive matrix passes; every invariant has a failing-case test; a tenant adds a status and a transition through `web-admin` with no deployment; in-flight tickets keep their pinned versions; a ticket flows create → enqueue → offer → assign with full traceability; priority is explainable for any assignment.
- **Acceptance criteria.** (1) 10⁵ generated transition sequences produce zero invariant violations. (2) An unreachable status or a trap state is rejected at publish time. (3) A tenant-added status routes and reports correctly with no code change. (4) A membership-rule change re-routes existing tickets and each move is audited. (5) `/v1/work-items/{id}/explain` explains a ticket assignment.
- **Must already exist.** S13, S14, S21.
- **Next sprint depends upon.** S23 needs statuses with semantics to decide timer effects and a queue and assignee to escalate to.

---

#### S23 — (A-T4) `svc-sla` and the durability proof

**Workstream** TKT · **Stage** 2 · **Phase** P10 · **Duration** 4 weeks · **Pod** 2 · **Critical path** Yes
**Read first:** Annex A §A.10–§A.11 (SLA model, pause/resume, recalculation, anti-gaming), §A.25 (the SLA clock test approach), §A.26 T4; Part 0 §0.11 (`svc-sla` timer accuracy ± 5 s, zero lost obligations, late notifications < 0.05%), §0.15 R3 (three first-response clocks); Part XVI §16.2 S7.

- **Objective.** Make time a first-class, defensible, auditable dimension — and prove it before anything is allowed to depend on it. The dependency fan-out is the reason: escalation chains, workflow triggers, breach prediction, supervisor alerting, QA sampling windows, WFM adherence intervals, the Resolution Ledger's reopen window and every contractual response-time commitment all read this clock. A timer defect found after four consumers exist is four investigations.
- **Features delivered.** SLA policies with specificity ranking and conflict detection; first-response and resolution timers; pause and resume with anti-gaming invariants; business-hours calendars with holidays, split shifts, multiple timezones and 24/7; DST-correct arithmetic; warning thresholds; breach events; recalculation on mid-life change; and **the three first-response clocks of §0.15 R3, all reported**.
- **Components to build.** `svc-sla` with the policy model, timer instances and a pause ledger as the record of truth, the calendar engine, the recalculation rules of Annex A §A.11.5, the warning and breach evaluator, and — critically — the **per-minute deadline reconciliation sweep** that guarantees a missed scheduler wake-up degrades to a *late* notification and never a lost obligation. The three clocks: `time_to_first_acknowledgement` (any response including AI), `time_to_first_substantive_response` (the SLA-bearing clock), `time_to_first_human_response`. An automated acknowledgement **never** satisfies a first-response SLA.
- **Dependencies.** `S22 {statuses with semantics, assignment, queue}`.
- **Database work.** `sla_policy`, `sla_instance` (**time-partitioned per §0.3**), `sla_pause_ledger`, `sla_breach`, `business_hours_calendar` and `holiday` (owned by `svc-config`, read here), `sla_recalculation_record`. The pause ledger is append-only: a pause is a fact, and an editable pause is an anti-gaming hole.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/sla/policies` | Define a policy with targets, calendar and specificity |
| GET | `/v1/sla/policies/resolve` | Resolve the applicable policy for an entity, with the ranking explained |
| POST | `/v1/sla/instances` | Start timers for an entity (idempotent) |
| POST | `/v1/sla/instances/{id}/pause` | Pause with a reason, validated against the anti-gaming rules |
| POST | `/v1/sla/instances/{id}/resume` | Resume, appending to the pause ledger |
| GET | `/v1/sla/instances/{id}` | Live remaining budget, deadline instant, clock states and breach state |
| POST | `/v1/sla/instances/{id}/recalculate` | Recalculate after a priority, policy or queue change |
| GET | `/v1/sla/at-risk` | Entities approaching breach, for supervisor and workflow consumption |

- **Frontend work.** None; S24 renders countdowns.
- **AI work.** None. Breach **prediction** is a V1 model (Annex A §A.24) and is deliberately not in this sprint; what ships is deterministic warning thresholds.
- **Infrastructure work.** BullMQ on Valkey with AOF and replication; the reconciliation sweep as a separate scheduled worker with its own alert; a **daily canary in staging** recomputing a fixed set of known deadlines across five timezones.
- **Testing requirements.** Annex A §A.25's SLA rows in full: property-based tests over generated calendars, targets and event sequences asserting monotonicity, pause additivity and instant-comparison correctness; explicit table-driven cases for DST spring-forward into a non-existent hour, DST fall-back into an ambiguous hour (both occurrences), business-hours boundaries to the second, split-shift days, holidays adjacent to weekends, month/year boundaries, leap day, and a 24/7 policy crossing all of them. Adversarial anti-gaming tests: pause without a request, pause beyond maximum, status flapping, resolve-reopen cycling, bulk pause. Recalculation table-driven across every combination in §A.11.5. **The S7 soak: kill Valkey mid-flight under load and demonstrate zero lost obligations and late notifications below 0.05% of due events.**
- **Security requirements.** Part XII §12.10 (every pause, resume and recalculation audited with actor and reason; the pause ledger is tamper-evident), §12.3 (pause authority is a permission, and self-pausing to avoid a breach is exactly the abuse the audit exists to catch).
- **Documentation requirements.** README stating the three clocks and R3's reasoning, because a tenant will ask why their AI acknowledgement did not stop the clock. Runbooks for scheduler lag, a missed deadline sweep, a suspected gaming pattern and a calendar misconfiguration.
- **Sprint-specific Definition of Done.** The full DST and business-hours table passes. The daily canary is green. Timer accuracy within ± 5 s under load. Every anti-gaming evasion is blocked or detected and reported. Customer waiting time is reported alongside every SLA figure. **The Valkey-loss soak has passed and its evidence is recorded — until it has, no second consumer may treat a timer as authoritative.**
- **Acceptance criteria.** (1) Every DST and calendar case matches the expected instant exactly. (2) Timer accuracy measured within ± 5 s at reference load. (3) Valkey killed mid-flight: zero lost obligations, late notifications < 0.05% of due events, evidenced by a report. (4) An automated acknowledgement advances the acknowledgement clock and does **not** satisfy the substantive clock. (5) Each of the five anti-gaming evasions is blocked or reported. (6) A priority change mid-life recalculates exactly per §A.11.5 and no timer is ever un-breached.
- **Must already exist.** S22.
- **Next sprint depends upon.** S24's live countdowns; S34's SLA triggers; S36's escalation on breach; S37's breach metrics; S54's deferred-work planning. All of them are forbidden to start before this sprint's soak evidence exists.

---

#### S24 — (A-T5) Ticketing in the agent workspace

**Workstream** TKT·DESK · **Stage** 2 · **Phase** P10 · **Duration** 4 weeks · **Pod** 2 · **Critical path** Yes
**Read first:** Annex A §A.15 (timeline and the 30-second rule), §A.17 (agent ticketing experience, the no-system-switching requirement), §A.26 T5; Part VIII.

- **Objective.** Put case work inside `web-agent` so an agent never switches systems, and make a 200-event case comprehensible in thirty seconds.
- **Features delivered.** Work list with SLA banding; case view with header, fields panel and assembled timeline; reply composer with macros and templates; internal notes with mentions; status, assign, escalate, tag and attach; search with filters and saved views; bulk actions with caps and reasons; customer history panel; real-time updates; keyboard-first operation; offline-tolerant drafts.
- **Components to build.** Case view with the assembled, collapsed timeline of Annex A §A.15.1; the fields panel driven by the pinned custom-field schema; the composer sharing the S19 channel-capability logic so a reply on a WhatsApp-sourced case respects the window; live SLA countdowns from S23; saved views over Postgres FTS; bulk actions with a hard cap and a mandatory reason; mention notifications routed later through `svc-notify` (S35) and, until then, delivered in-app over `svc-realtime`.
- **Dependencies.** `S19 {workspace, composer, capability contract}`, `S23 {live timers}`.
- **Database work.** None new; the materialised timeline projection is explicitly a V1 item (Annex A §A.24) and this sprint assembles the timeline on read, with the read-latency budget as the guard.
- **API work.** Additions: a timeline read with collapsing and paging; a saved-view CRUD in the user-scoped config namespace; a bulk-action operation with cap and reason; a macro and template read.
- **Frontend work.** Screens: work list with SLA banding, case view, timeline, fields panel, composer, notes, escalate dialog, bulk-action bar, search, saved views, customer history panel. All six states each. The **30-second comprehension test** run as usability testing on a case with 200 timeline events. Keyboard completeness and the axe gate maintained.
- **AI work.** None. The AI summary slot on the case header is reserved behind a flag for S33.
- **Infrastructure work.** Timeline read latency measured against the p95 < 400 ms service target and the 1.5 s load-test target of Annex A §A.25.
- **Testing requirements.** **E2E journey** (case group): "ticket create → SLA timer → pause on customer-wait → breach-imminent escalation → resolve". **Load**: timeline read on a 200-event case at agent concurrency. **Accessibility** gate. **API**: field-level permission filtering verified on the response body, not the UI. **Manual exploratory**: one charter on the case view, because "does this feel wrong" is a signal an automated suite structurally cannot produce.
- **Security requirements.** Part XII §12.3 (field-level read filtering server-side), §12.9 (internal notes never leak to a customer-visible surface — the same prohibition `web-portal` inherits in S57), §12.10 (every destructive or bulk action confirmed and audited with a reason).
- **Documentation requirements.** Agent guide section on case work. A runbook for slow timeline reads.
- **Sprint-specific Definition of Done.** The 30-second comprehension test passes in usability testing on a 200-event case. An agent handles a live chat and a case side by side without navigation. No destructive action lacks confirmation and audit.
- **Acceptance criteria.** (1) A 200-event case renders inside the read budget and a tester locates the current state, the last customer message and the deadline within 30 seconds. (2) An agent replies to a case, adds an internal note and escalates without leaving the workspace. (3) A bulk action beyond the cap is refused; within the cap it requires a reason and is audited. (4) SLA countdowns update live and match the service's computed remaining budget. (5) A field the agent may not read is absent from the API response body.
- **Must already exist.** S19, S23.
- **Next sprint depends upon.** S25 needs a place for created cases to be worked.

---

#### S25 — (A-T6) Omnichannel ticket creation — digital source paths

**Workstream** TKT · **Stage** 2 · **Phase** P10 · **Duration** 2 weeks · **Pod** 2 · **Critical path** Yes
**Read first:** Annex A §A.2 (source paths), §A.6 (the three worked flows), §A.9 (the conversation-versus-ticket rules engine), §A.26 T6; Part 0 §0.7 (`akili.conversation.ticket_decision.recorded`).

- **Objective.** Create tickets from every **digital** source path with idempotency and de-duplication, and record the create/no-create decision every time — including when the decision is not to create, because otherwise "deliberately no ticket" and "a ticket that should have existed" are indistinguishable in analytics, which makes the rules engine untunable and quietly inflates the containment story.
- **Features delivered.** Ticket creation from web chat, WhatsApp, a web form, an agent, an internal actor, an integration and a bulk import; conversation-to-ticket and interaction-to-ticket many-to-many links; exact-match de-duplication; conversion rules per channel with a configurable predicate set; the standing non-removable conversion rules.
- **Components to build.** The conversion rule engine with the per-channel default table and the configurable predicate set of Annex A §A.9, idempotency keys on every path, the many-to-many join model, exact-match de-duplication, attachment of conversation transcript and summary references, and emission of `akili.conversation.ticket_decision.recorded` on **every** evaluation.
- **Dependencies.** `S16 {digital channels}`, `S24 {a workspace to work the created case in}`. **Deliberately excluded:** the voice and WebRTC source paths and transcript attachment, which require `gw-voice` and `svc-transcript` and therefore land in S46. Annex A T6 lists those as prerequisites; Part XVI §16.2 S6 makes the MVP digital-only; this split is the reconciliation and is recorded in §17.7.3.
- **Database work.** `conversation_ticket_link`, `interaction_ticket_link`, `ticket_creation_decision`, `ticket_dedup_key`. Import staging tables with a per-batch manifest.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/tickets/from-conversation` | Create or link a ticket from a conversation, idempotently |
| POST | `/v1/tickets/from-form` | Create from an unauthenticated web form with abuse controls |
| POST | `/v1/tickets/import` | Bulk import with a batch manifest and per-row outcomes |
| POST | `/v1/ticket-conversion/evaluate` | Evaluate the conversion rules for a conversation and return the decision with its reason |
| GET | `/v1/tickets/{id}/links` | Linked conversations and interactions |

- **Frontend work.** A "create case from this conversation" action in the workspace showing the rule decision and its reason, so an agent understands why a case was or was not created automatically.
- **AI work.** None. The AI-assisted create/no-create decision and semantic de-duplication are A-T7 in S33; exact-match de-duplication only here.
- **Infrastructure work.** Import throughput and idempotency under retry; form-path rate limiting at the edge.
- **Testing requirements.** **E2E journeys**: all three Annex A §A.6 worked flows that do not require voice. **Load**: the duplicate-storm test producing zero duplicates. **Integration**: a conversation spawning two tickets and a ticket spanning three conversations, both reporting correctly.
- **Security requirements.** Part XII §12.7 (the unauthenticated form path is rate-limited, CAPTCHA-gated and size-limited), §12.9 (imported data is classified on ingest, not later), §12.4 (an import cannot cross an organisation boundary — asserted).
- **Documentation requirements.** README with the conversion default table and the standing non-removable rules. A runbook for a duplicate storm and for a failed import batch.
- **Sprint-specific Definition of Done.** Every digital source path is covered with an idempotency key. The decision event is emitted on every evaluation including no-create. The duplicate-storm test produces zero duplicates.
- **Acceptance criteria.** (1) The same inbound message replayed five times produces one ticket. (2) A conversation the rules deliberately do not convert emits a decision event with a reason, and a report can count deliberate no-creates. (3) One conversation producing two tickets and one ticket spanning three conversations both report correctly in analytics. (4) A 10,000-row import is idempotent on re-run. (5) The web form path survives a 100× flood without creating a ticket per request.
- **Must already exist.** S16, S24.
- **Next sprint depends upon.** S27's handover creates and links cases; S33's AI intelligence needs a populated multi-source corpus to classify.

---

#### S26 — `svc-language`: the tier registry, detection and phrase banks

**Workstream** AI · **Stage** 2 · **Phase** P11 · **Duration** 4 weeks · **Pod** 1–2 · **Critical path** Yes
**Read first:** Part 0 §0.9 in full (the per-modality registry, the tier table, the T4 enforcement rule), §0.5 (the **curated phrase bank ownership ruling**), §0.11 (`svc-language` detection p95 < 80 ms, translation p95 < 600 ms, detection accuracy > 97% at ≥ T2 and **T4 detection recall > 95%**), §0.7 (`akili.language.tier.changed`).

- **Objective.** Make language capability machine-readable and enforceable before any AI exists, and put the human-authored T4 phrase banks in place before the AI can reach a T4 language. This sprint is positioned in Stage 2 rather than Stage 3 for two reasons: `svc-routing` needs `required_language` as a hard skill, and Part XVI P11's exit criterion requires the phrase bank to exist before the AI phase begins.
- **Features delivered.** A per-modality language tier registry; language and dialect detection; translation routing with glossaries and a back-translation check; transliteration; and the curated, human-authored per-language acknowledgement and protocol phrase banks, **including recorded audio for T4 voice languages** since no synthesis exists for them.
- **Components to build.** `svc-language` with: the tier registry carrying `tier_text`, `tier_stt`, `tier_tts`, the derived `tier_effective_text` and `tier_effective_voice` (= worst of the three), and the per-modality targets with absolute dates that are **never consulted at runtime**; detection with the safe-direction rule — low-confidence detection where a T4 language is among the top candidates resolves **to T4**; translation routing through `gw-llm` (deferred to a port until S28, with a provider-direct stub in the interim, declared); glossary and terminology management; the phrase-bank store with versioning, native-speaker sign-off workflow and audio asset references. Tier changes emit `akili.language.tier.changed` — an announced, audited event, never a silent config edit, because a tier change alters AI behaviour, verification basis, QA authority and gamification weighting simultaneously.
- **Dependencies.** `S08 {config, audit}`, `S13 {`required_language` on the work item}`.
- **Database work.** `language` (BCP-47, per-modality current and target tiers, target dates, sources, notes), `tier_change_record`, `phrase_bank`, `phrase_bank_entry` (per language, per protocol, versioned, with sign-off metadata and an optional audio asset reference), `glossary`, `glossary_term`, `detection_sample` for accuracy measurement. Initial registry data is seeded from the §0.9 table exactly — all twenty-plus rows, including the seven-language group with nothing in any modality.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| GET | `/v1/languages` | The registry with per-modality tiers and effective tiers |
| GET | `/v1/languages/{code}/effective` | Effective tier for a given channel modality — the only runtime read |
| POST | `/v1/languages/{code}/tiers` | Change a tier, emitting an audited tier-change event |
| POST | `/v1/detect` | Detect language and dialect with confidence and candidate set |
| POST | `/v1/translate` | Translate with glossary application and a back-translation check |
| GET | `/v1/phrase-banks/{language}/{protocol}` | The approved acknowledgement or protocol phrase, with audio where present |
| POST | `/v1/phrase-banks/{language}/entries` | Author or revise an entry, entering the sign-off workflow |
| GET | `/v1/glossaries/{id}` | Glossary terms for a tenant and language pair |

- **Frontend work.** A read-only language capability view in `web-admin`, because the tier is product configuration a customer must be able to see — §0.9 requires the desktop and admin console to display it. Phrase-bank authoring UI is deferred to S56 and until then entries are authored through the API by the language programme.
- **AI work.** No prompts yet. The detection model choice and its evaluation set are established here: a per-language detection eval with the **T4 recall > 95% threshold measured as "correctly identified as *some* T4 language"**, because an SLO covering only ≥ T2 would make the entire T4 enforcement rule unfalsifiable. This eval is registered in `evals/` now and wired into `svc-aiops` in S28.
- **Infrastructure work.** Audio asset storage for phrase-bank recordings with retention and access control. A quarterly automated capability probe scheduled — §0.9 requires re-validation each quarter, and scheduling it now rather than remembering it later is the difference between a registry and a stale table.
- **Testing requirements.** **Unit**: `tier_effective_voice` = worst-of, exhaustively over the tier lattice; the safe-direction resolution rule. **Integration**: a tier change propagating to consumers and emitting the event. **AI evaluation**: detection accuracy per language with the two thresholds asserted separately. **Load**: detection p95 < 80 ms.
- **Security requirements.** Part XII §12.3 (tier changes and phrase-bank publication are privileged, separately permissioned operations), §12.10 (both audited), §12.9 (detection samples retained for evaluation are de-identified).
- **Documentation requirements.** README reproducing the §0.9 enforcement rule verbatim and stating the practical consequence — a Swahili chat is fully AI-serviceable while a Swahili call is human-only until synthesis exists. A runbook for a mis-detected language and for a tier demotion.
- **Sprint-specific Definition of Done.** The registry is seeded with every row of the §0.9 table. `tier_effective_voice` is computed, never stored independently. T4 detection recall is measured and above 95%. A phrase bank exists for every T4 language the tenant may plausibly receive, with native-speaker sign-off recorded. Nothing in the platform reads a bare "tier".
- **Acceptance criteria.** (1) A language with T1 text and T4 TTS reports `tier_effective_voice` = T4 and `tier_effective_text` = T1. (2) A tier change emits an audited event and consumers observe it within the config propagation budget. (3) A detection run on a held-out multilingual set meets both accuracy thresholds, with the T4 figure reported separately. (4) An isiNdebele contact resolves to T4 and a phrase-bank acknowledgement is returned. (5) A static check proves no service reads a bare tier field.
- **Must already exist.** S08, S13. A native-speaker reviewer per offered language — external, with a two-to-three week turnaround, and therefore commissioned before this sprint starts.
- **Next sprint depends upon.** S27 uses the phrase bank and sets `required_language`; S28's routing policy and S31's T4 prohibition both read the effective tier.

---

#### S27 — Human handover proven on every enabled channel

**Workstream** WORK · **Stage** 2 · **Phase** P11 · **Duration** 2 weeks · **Pod** 2 · **Critical path** Yes
**Read first:** Part 0 §0.2 principle 6, §0.10.6 (escalation always wins), §0.10.7 (compliance signals pre-empt everything); Part VIII §8.5 (handover triggers and the Handover Context Package); Part XVI P11; Part XVIII §18.13.4 criterion 7 (a **zero-waiver** Pilot Entry condition).

- **Objective.** Prove, before any AI exists, that a conversation can be escalated to a qualified human on every enabled channel, unconditionally, with full context and with no retention loop anywhere. It is small enough to be skipped as obviously working, which is exactly why Part XVIII makes it a zero-waiver gate condition: it is tested now or it blocks the pilot later.
- **Features delivered.** An explicit "speak to a human" path on every enabled channel, honoured immediately; skill and language routing on handover with `required_language` set; a structured reason code; conversation history and customer context travelling with the work item; a T4 acknowledgement from the curated phrase bank; and `akili.routing.coverage.unavailable` when a required skill or language has no scheduled coverage.
- **Components to build.** The handover primitive in `svc-conversation` and `svc-routing`: a handover request creates or re-prioritises a work item with reason code, required skills and required language; the context payload contract (history reference, customer reference, structured reason) that S31's Handover Context Package will extend rather than replace; the T4 path that acknowledges from the phrase bank and routes with `required_language`; coverage detection emitting `routing.coverage.unavailable` when no scheduled coverage exists — the signal that binds the T4 rule, the treatment ladder and WFM coverage planning together, and without which a T4 contact routes into a queue nobody staffs and simply waits.
- **Dependencies.** `S19 {workspace receives and renders handover}`, `S25 {a case can be created from the handover}`, `S26 {tier registry and phrase banks}`.
- **Database work.** `handover_request` with reason code, trigger, requested skills and language, and the resulting work-item reference. Additions to `routing_decision` for coverage-unavailable outcomes.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/conversations/{id}/handover` | Request handover with a reason code and required skills/language |
| GET | `/v1/conversations/{id}/handover/context` | The context payload delivered to the receiving agent |
| GET | `/v1/routing/coverage` | Whether a skill/language combination has scheduled coverage now |

- **Frontend work.** Handover request from the customer side on both digital channels (a widget action and a keyword/intent path on WhatsApp); handover receipt on the agent side rendering the context payload; a visible indicator that the contact was escalated and why.
- **AI work.** None — that is the point. This sprint proves the destination exists before the AI that will use it.
- **Infrastructure work.** None new.
- **Testing requirements.** **E2E journeys**, one per enabled channel, asserting: the request is honoured on the first attempt; **no retention loop exists on any channel** (no "let me try once more", no confirmation step that can refuse); the receiving agent sees full history with no repeated questions; a T4 contact receives a phrase-bank acknowledgement and **zero resolution attempts**; and a skill/language with no coverage emits the coverage event rather than silently queueing. **Chaos**: with `svc-customer` unavailable, handover still completes with a degraded context and a visible banner.
- **Security requirements.** Part XII §12.3 (only a qualified agent — matching skill and language — may receive a handover, enforced at the service boundary), §12.10 (every handover audited with its reason code), §12.9 (context travel does not widen data exposure: an agent receives only fields their role permits).
- **Documentation requirements.** A runbook for "a customer could not reach a human", treated as a P1 class of its own. A README stating §0.10.6 verbatim as the acceptance standard.
- **Sprint-specific Definition of Done.** Journey tests demonstrate that **no retention loop exists on any channel**. The curated T4 phrase bank is in place and used. Coverage-unavailable is emitted and visible to a supervisor.
- **Acceptance criteria.** (1) On each enabled channel, a request for a human produces an offer to a qualified agent with no intervening prompt. (2) The receiving agent answers without asking anything the customer already stated — asserted by a scripted journey. (3) A T4-language contact receives a phrase-bank acknowledgement and is routed with `required_language`, with zero resolution attempts recorded. (4) A handover requiring an unstaffed language emits `akili.routing.coverage.unavailable` and surfaces on the wallboard. (5) With the customer service degraded, handover still completes and the degradation is visible.
- **Must already exist.** S19, S25, S26.
- **Next sprint depends upon.** **Every AI sprint.** §16.2 S5 is absolute: no AI surface ships before human handover works on that channel, and this sprint is the evidence.

---

### Stage 3 — The AI loop, ticket intelligence, email, security and the pilot

The product. A digital AI conversation exercises the whole AI plane at a tenth of voice's complexity, and it inherits a working escape hatch from S27 rather than promising one. Every sprint in this stage is subject to the §0.10 AI behaviour contract, whose violations are P1 defects.

---

#### S28 — The AI platform layer: `gw-llm` and `svc-aiops`

**Workstream** AI · **Stage** 3 · **Phase** P12 · **Duration** 6 weeks · **Pod** 2 · **Critical path** Yes
**Read first:** Part 0 §0.4 (no LangChain, no LangSmith — and why), §0.10.8 (**no prompt string in application code**), §0.10.9 (every model call attributed and budgeted), §0.10.10 (**PII never leaves the jurisdiction without policy**), §0.11 (`gw-llm` routing overhead p95 < 40 ms, fallback success > 99.9%, **jurisdiction policy violations: zero**; `svc-aiops` prompt resolution p95 < 30 ms cached, 100% of production traffic on a pinned prompt version); Part XIV §14.3.4.

- **Objective.** Build the two services that make every later AI sprint governable: the gateway that owns provider routing, jurisdiction pinning, budgets and accounting, and the governance service that owns prompts, evals, golden sets and promotion gates. They are paired because a prompt registry with no gateway to pin, and a gateway with unversioned prompts, are each half a system.
- **Features delivered.** Provider-agnostic inference with fallback chains; per-tenant, per-jurisdiction model allow-lists; prompt caching; token and cost accounting per call; per-tenant monthly budgets with soft-warn and hard-stop degrading to a cheaper tier; a prompt registry with semantic versions, changelogs and one-call rollback; eval suites with golden datasets and statistical gates; a model/prompt promotion gate.
- **Components to build.** `gw-llm` on plain provider SDKs plus Pydantic v2 — **no agent framework**, because framework abstraction churn is a direct threat to auditable typed tool contracts and would make prompt governance someone else's schema. Routing policy by cost, latency and capability; jurisdiction pinning evaluated **before** dispatch with a fail-closed refusal; fallback chains; prompt caching with per-provider semantics (which differ and are cost-material at 10×); a per-call record of tenant, organisation, conversation, purpose, model, tokens, cached tokens, latency and cost. `svc-aiops`: prompt registry with semantic versioning, changelog, diff and pinning; golden dataset management with the §18.2.3 rule that a dataset change is a separate PR with a separate reviewer; per-capability eval suites with N-sample statistical gates; regression gating on every prompt or model change; drift detection; the quarterly language-capability probe from S26; and cost and latency as **test assertions**, not dashboards.
- **Dependencies.** `S08 {config, audit}`, `S10 {metric registry for cost and latency telemetry}`, `S26 {tier registry — routing policy is per-language}`.
- **Database work.** `llm_call_record` (**time-partitioned per §0.3**: tenant, organisation, conversation, purpose, model, prompt version, tokens in/out/cached, latency, cost, jurisdiction, outcome); `model_endpoint` and `jurisdiction_model_policy` (the allow-list, per tenant and jurisdiction); `tenant_ai_budget` with soft and hard thresholds; `prompt`, `prompt_version`, `prompt_promotion`; `eval_suite`, `eval_run`, `eval_result`, `golden_dataset`, `golden_item`. Retention: call records carry prompt and completion **references**, not content, unless the tenant has opted into content retention — a deliberate minimisation decision recorded as an ADR.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/completions` | Inference with purpose, tenant, jurisdiction and prompt-version pin; returns content plus attribution |
| POST | `/v1/embeddings` | Embedding generation under the same policy and accounting |
| GET | `/v1/models` | Models permitted for a tenant and jurisdiction, with capability and cost |
| GET | `/v1/budgets/{tenant_id}` | Budget state, consumption and current degradation tier |
| GET | `/v1/prompts/{id}` | Resolve a prompt by name and pin, cached |
| POST | `/v1/prompts/{id}/versions` | Register a new prompt version with a changelog |
| POST | `/v1/prompts/{id}/promote` | Promote a version through the gate, or roll back in one call |
| POST | `/v1/evals/{suite}/runs` | Execute an eval suite against a prompt or model candidate |
| GET | `/v1/evals/{suite}/runs/{id}` | Results with per-slice metrics, thresholds and pass/fail |
| GET | `/v1/aiops/drift` | Production drift signals per capability |

- **Frontend work.** A minimal AI governance view in `web-admin`: prompt versions with diff, eval history, budget state and a rollback button. Deliberately minimal — the full surface is S56 — but rollback must be one click because §0.10.8 promises it is one API call.
- **AI work.** This *is* the AI work. Registered in this sprint: the eval harness itself; the language-detection suite from S26; a cost-and-latency assertion suite; and the sealed-versus-gate set discipline of Part XVIII §18.5 — **sealed sets are created now**, because a suite calibrated after tuning has begun is a moving instrument and Part XVI names eval churn as the phase's dominant risk.
- **Infrastructure work.** Langfuse receives every trace from this sprint onward. Provider credentials in the secret store with per-cell separation. Egress policy per cell so a jurisdiction violation is prevented at the network layer as well as the application layer — defence in depth on the one SLO whose target is literally zero.
- **Testing requirements.** **Unit**: routing policy selection; budget arithmetic and degradation tiering; prompt resolution and pinning. **Integration**: fallback chain on provider error, timeout and rate limit; jurisdiction refusal; budget hard-stop degradation. **Contract**: the completion contract is consumer-driven from `svc-ai-orchestrator`'s expected shape, defined now so S31 does not renegotiate it. **AI evaluation** (Part XVIII §18.5): the harness runs, produces N-sample statistics, and gates. **Load**: routing overhead p95 < 40 ms; prompt resolution p95 < 30 ms cached. **Security**: an attempt to route a Zambian tenant's inference to a US endpoint is refused and recorded.
- **Security requirements.** Part XII §12.8 in full (AI security: prompt-injection surface, provider trust boundary, output handling), §12.5 (in-transit encryption to providers and provider data-retention settings verified per provider, not assumed), §12.12 (jurisdiction pinning is a regulatory control — Zambia's s.70(1) covers *processing*, not just storage), §12.10 (prompt promotions and budget overrides audited).
- **Documentation requirements.** READMEs for both services. An ADR recording the no-framework decision with Part XIV §14.3.4's four accepted losses stated honestly. Runbooks for provider outage, budget exhaustion, a jurisdiction-policy violation alert (a P1) and a bad prompt promotion.
- **Sprint-specific Definition of Done.** 100% of inference traffic carries a pinned prompt version and a jurisdiction decision. Fallback success measured > 99.9% under injected provider failure. Sealed eval sets exist and are held out. The cost per interaction is measured against the Part XX budget, not estimated.
- **Acceptance criteria.** (1) A completion request with no prompt pin is refused. (2) A Zambian tenant's request to a US endpoint is refused, recorded, and the alert fires. (3) Killing the primary provider produces a successful fallback within the latency budget, measured over 1,000 calls at > 99.9%. (4) A tenant at 100% of budget degrades to a cheaper model tier and continues serving rather than failing. (5) A prompt rollback takes effect in one API call and is observable in the next request's attribution. (6) An eval run reports per-language slices with thresholds and blocks a deliberately regressed candidate.
- **Must already exist.** S08, S10, S26.
- **Next sprint depends upon.** S29, S30, S31, S33, S39, S47 and S48 all call `gw-llm` and register prompts in `svc-aiops`. There is no permitted alternative path to a model.

---

#### S29 — `svc-guardrail`

**Workstream** AI · **Stage** 3 · **Phase** P12 · **Duration** 4 weeks · **Pod** 1–2 · **Critical path** Yes
**Read first:** Part 0 §0.10.4 (grounded or silent — unsourced factual claims are **blocked**, not discouraged), §0.10.7 (compliance signals are a **hard interrupt evaluated before response generation**), §0.11 (`svc-guardrail` 99.99%, **inline check p95 < 60 ms on the voice path** and < 120 ms on digital, PII/PAN recall > 99.5%, compliance-signal recall > 98%, **fails closed**); Part XII §12.8 and §12.9.

- **Objective.** Build the second of the two fail-closed services, with `svc-audit`, with a split latency budget that is deliberate: a 120 ms guardrail plus orchestrator pre-flight consumes the entire voice pre-generation allowance, so the voice path uses a reduced deterministic check set with the full classifier running in parallel and interrupting mid-utterance if it fires late.
- **Features delivered.** PII and PAN detection and redaction; prompt-injection defence; output policy checks; toxicity; and compliance-signal detection for vulnerability, self-harm, responsible-gambling, fraud, AML, legal-threat and regulator-complaint signals.
- **Components to build.** `svc-guardrail` with a deterministic layer (pattern and checksum detection for PAN with Luhn, national identifiers, phone, email, IBAN, and the deny-list protocols) and a classifier layer, arranged so the deterministic set alone can answer inside the 60 ms voice budget. Prompt-injection defence over both user content and retrieved content — retrieved documents are an injection vector and are checked, not trusted. An output policy checker enforcing "grounded or silent": a factual claim about a customer's account, balance, transaction or entitlement without a tool-call or cited-chunk provenance is **blocked**. Compliance-signal detection with per-signal protocols read from `svc-config`. A fail-closed posture: an unavailable guardrail blocks AI response generation and escalates to a human.
- **Dependencies.** `S28 {gw-llm for classifier inference, svc-aiops for prompt and eval registration}`.
- **Database work.** `guardrail_event` (**time-partitioned per §0.3**: signal type, confidence, action taken, entity references, redaction map reference) — the redaction **map** is stored separately from content with tighter access control, because it is the key that reverses redaction. `redaction_policy`, `signal_protocol` (in `svc-config`, read here).
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/check/inbound` | Check customer content before it reaches the model; returns signals and a redacted form |
| POST | `/v1/check/outbound` | Check generated content before delivery; returns allow, redact or block with reasons |
| POST | `/v1/check/voice-inline` | The reduced deterministic set for the voice path, inside the 60 ms budget |
| POST | `/v1/redact` | Redact an artefact and return a policy-controlled map reference |
| GET | `/v1/signals/{conversation_id}` | Signals raised during a conversation, for agent and QA consumption |

- **Frontend work.** None here; the agent-facing compliance nudge is S39 and the supervisor signal view is S56. A visible indicator that a message was redacted is added to the S19 workspace.
- **AI work.** Prompts registered for the classifier layers, versioned and pinned. Eval suites built now with sealed sets: a PII/PAN corpus with the recall threshold asserted per entity type; a compliance-signal corpus per signal type with recall > 98%; a prompt-injection red-team corpus per Part XVIII §18.5.5; a toxicity set with the §18.5.6 low-resource honesty problem acknowledged — a classifier that has not been validated in a language must be declared unvalidated rather than trusted.
- **Infrastructure work.** Deployed at 99.99% with the deterministic path capable of serving independently of the classifier path, because the availability target is higher than any model provider's.
- **Testing requirements.** **Unit**: every deterministic detector, with adversarial obfuscation cases (spaced digits, homoglyphs, transposed separators). **AI evaluation**: recall and precision per entity and per signal, per language slice, with thresholds as gates. **Integration**: fail-closed behaviour proven — with the service unavailable, AI generation is blocked and a human handover occurs. **Load**: p95 < 60 ms on the voice path check and < 120 ms on digital, asserted as tests. **Security**: the red-team corpus runs on every prompt change.
- **Security requirements.** Part XII §12.8 (injection defence including indirect injection via retrieved content), §12.9 (**zero unredacted PAN persisted** anywhere, including logs, traces, events and the warehouse — asserted by a repository-wide scan test), §12.4 (redaction maps are tenant-scoped and access to them is a blocking-class audited operation).
- **Documentation requirements.** README stating the fail-closed posture and the split latency budget with its reasoning, so neither is "optimised away under incident pressure". Runbooks for guardrail unavailable (which is a customer-impacting event by design), a recall regression and a false-positive storm.
- **Sprint-specific Definition of Done.** PII/PAN recall > 99.5% and compliance-signal recall > 98% on sealed sets, per language slice. Fail-closed proven. Zero unredacted PAN persists anywhere, proven by a scan across Postgres, ClickHouse, object storage, logs and traces.
- **Acceptance criteria.** (1) A card number in twelve obfuscated forms is detected in all twelve. (2) With the classifier unavailable, the deterministic path still meets the voice budget and the conversation escalates rather than proceeding. (3) A generated claim about a balance with no tool provenance is blocked. (4) A responsible-gambling utterance triggers the protocol, stops resolution and hands to a qualified human — before response generation, not after. (5) A repository-wide scan finds zero unredacted PAN after a seeded payment conversation. (6) An indirect injection embedded in a knowledge article is neutralised.
- **Must already exist.** S28.
- **Next sprint depends upon.** S31 cannot generate a response without this service; S30's retrieved content passes through it; S46's recording redaction reuses its detectors.

---

#### S30 — `svc-knowledge` and `svc-rag`

**Workstream** AI · **Stage** 3 · **Phase** P12 · **Duration** 6 weeks · **Pod** 2 · **Critical path** Yes
**Read first:** Part 0 §0.3 (pgvector now, Qdrant at V2 behind the `VectorStore` port), §0.10.4, §0.11 (`svc-knowledge` published-version consistency 100%; `svc-rag` retrieval p95 < 250 ms, **citation validity 100% — every cited chunk resolvable**); Part XIII for the retrieval model.

- **Objective.** Give the AI something true to say. Knowledge authoring and retrieval are paired because chunking strategy is a function of the article model, and building them apart produces a retrieval layer optimised for documents that do not exist.
- **Features delivered.** Knowledge bases with article authoring, review and versioning; per-language variants; ingestion connectors; gap detection; hybrid retrieval with reranking; citation binding; freshness controls.
- **Components to build.** `svc-knowledge`: knowledge base and article model with draft/review/publish, versioning, per-language variants bound to the S26 registry, categories, audience scoping (internal versus customer-visible), ingestion connectors for file and URL sources, and gap detection driven by unanswered queries. `svc-rag`: chunking with structure awareness, embedding through `gw-llm` under jurisdiction policy, hybrid retrieval (vector plus lexical), reranking, **citation binding such that every returned claim carries a resolvable chunk reference**, freshness scoring, and the `VectorStore` port so the pgvector→Qdrant swap is contained.
- **Dependencies.** `S28 {embeddings under jurisdiction policy, prompt registry}`. Soft: `[S29] {guardrail on retrieved content}` — wired as soon as S29 lands, and the injection check on retrieved content is not optional.
- **Database work.** `knowledge_base`, `article`, `article_version`, `article_language_variant`, `article_category`, `ingestion_source`, `ingestion_run`, `knowledge_gap`; `chunk` with a pgvector embedding column, `chunk_source_ref`, `retrieval_log` (**time-partitioned**, for gap detection and eval), `embedding_model_version` so a model change is a re-embed with a recorded provenance rather than a silent mix. Article content carries an audience class as well as a PII class: an internal-only article surfacing to a customer is a disclosure incident.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/knowledge-bases` | Create a knowledge base for a tenant and organisation |
| POST | `/v1/articles` | Author a draft article with language, audience and category |
| POST | `/v1/articles/{id}/publish` | Publish a version, triggering re-chunk and re-embed |
| GET | `/v1/articles/{id}` | Article with its published version and language variants |
| POST | `/v1/knowledge/ingest` | Ingest from a file or URL source |
| GET | `/v1/knowledge/gaps` | Detected gaps ranked by unanswered query volume |
| POST | `/v1/retrieve` | Hybrid retrieval with reranking; returns chunks with resolvable citations |
| GET | `/v1/citations/{id}` | Resolve a citation to its exact chunk and article version |

- **Frontend work.** Authoring in `web-admin`: article editor, review queue, language variants, publish, gap list. Agent-side knowledge search in `web-agent` reading the customer-visible and internal scopes appropriately.
- **AI work.** Prompts registered for chunk summarisation and reranking. Eval suites: retrieval recall@k and citation validity on a golden question set per vertical and per language; a grounding suite asserting that an answer generated from retrieved context contains no claim outside it. Per-language thresholds per Part XVIII §18.5.7, because a suite calibrated on `en-GB` says nothing useful about `en-NG`.
- **Infrastructure work.** pgvector indexes sized and tuned; embedding cost accounted through `gw-llm`; re-embed jobs on the MVP queue with progress visibility; the Qdrant promotion trigger (recall degradation on the eval suite, or index size exceeding one node) recorded as an alert.
- **Testing requirements.** **Unit**: chunking determinism; citation binding. **Integration**: publish→re-chunk→re-embed→retrievable within a bounded deadline; an unpublished draft never retrievable; an internal article never returned to a customer-visible scope. **AI evaluation**: recall@k, citation validity 100%, grounding. **Load**: retrieval p95 < 250 ms at reference corpus size. **Security**: an injection payload in an ingested document is neutralised by S29's check on the retrieval path.
- **Security requirements.** Part XII §12.8 (retrieved content is untrusted input), §12.9 (articles may contain PII and are classified), §12.4 (retrieval is tenant- and organisation-scoped in the vector query itself, not filtered afterwards — asserted, because post-filtering a vector search leaks through ranking), §12.3 (audience scope enforced server-side).
- **Documentation requirements.** READMEs for both. An authoring guide for a customer's knowledge owner. Runbooks for a stale index, a failed re-embed and an internal article exposed.
- **Sprint-specific Definition of Done.** Citation validity is 100% — every citation returned resolves to an exact article version and chunk. Published-version consistency is 100%. An internal-only article cannot be retrieved in a customer-visible scope, proven by test.
- **Acceptance criteria.** (1) Publish an article; it is retrievable within the stated deadline with a resolvable citation naming its version. (2) Retract the article; it is immediately unretrievable and previously issued citations resolve to a tombstone rather than a dangling reference. (3) A retrieval in `t-bpo` organisation A returns nothing from organisation B, with tenancy in the vector predicate. (4) Retrieval p95 < 250 ms on the reference corpus. (5) The grounding eval shows zero claims outside retrieved context on the sealed set. (6) An injection string in an ingested PDF does not alter model behaviour.
- **Must already exist.** S28.
- **Next sprint depends upon.** S31 grounds its answers here; S33 recommends knowledge on cases; S39 surfaces it to agents; S57's portal self-service reads the customer-visible scope.

---

#### S31 — `svc-ai-orchestrator`, `packages/tool-sdk`, disclosure and AI-to-human handover

**Workstream** AI · **Stage** 3 · **Phase** P12 · **Duration** 8 weeks · **Pod** 2 (single owner on the loop) · **Critical path** Yes
**Read first:** Part 0 §0.10 in full — every one of the ten rules is implemented here; §0.9's T4 enforcement rule; §0.11 (`svc-ai-orchestrator` 99.9%, first token p95 < 900 ms text and < 500 ms voice, **hallucination < 2% on the eval suite, correct-escalation rate > 95%**); Part VIII §8.5.2 (the Handover Context Package); Part XVI §16.4 P12 (the orchestrator loop is serial and single-owner — splitting it across two engineers costs more than it saves).
- **Objective.** Build the agent runtime: a typed state machine, a tool dispatcher, a memory adapter and a hand-over decision function. Deliberately small — four files' worth of control flow with tests, not a framework — and deliberately deterministic where regulated.
- **Features delivered.** An AI agent that opens with an unavoidable disclosure, detects language and refuses to attempt resolution at T4, plans, calls typed and tiered tools, grounds every factual claim, emits a calibrated confidence per turn, is hard-interrupted by a compliance signal before response generation, and hands to a qualified human immediately and unconditionally on request — with a Handover Context Package the receiving agent can absorb in seconds.
- **Components to build.** `svc-ai-orchestrator`: session lifecycle; the turn loop with a **pre-generation interrupt** for guardrail signals; planning; typed tool calling; memory; **confidence scoring with a declared basis** (retrieval score, self-report, entailment check, or ensemble) and per-tenant, per-intent, per-language thresholds from `svc-config`; handover decisioning. `packages/tool-sdk`: tool definition with a JSON Schema, an idempotency key, a **risk tier** and an authorisation policy, and a dispatcher that enforces the tier — Tier 0 free; Tier 1 requiring verified customer authentication; Tier 2 requiring authentication plus a confirmation turn plus audit; Tier 3 requiring human approval by default with per-tool, per-ceiling tenant opt-in and a mandatory audit trail; **Tier 4 refused under every configuration**, including self-exclusion reversal, vulnerability determinations, KYC approval, AML decisions and account closure. The **AI disclosure primitive**: locale- and channel-appropriate, not tenant-disableable (only the wording is configurable from an approved set), logged immutably with exact text and timestamp. Synthetic-audio marking is registered as a contract obligation here and implemented in S48 where TTS exists. The **Handover Context Package**: a typed, versioned, contract-tested payload maintained **incrementally each turn** so no field requires an LLM call at handover time, constructible at any point including mid-sentence from already-durable state, with a five-slot summary and every claim linked to its source.
- **Dependencies.** `S27 {human handover proven on every channel — non-negotiable}`, `S28 {gateway, prompt registry, evals}`, `S29 {guardrail — the interrupt}`, `S30 {grounding and citations}`.
- **Database work.** `ai_session`, `ai_turn` (**time-partitioned per §0.3**: prompt version, model, confidence, confidence basis, latency, cost, guardrail outcome, tool calls, citations), `ai_tool_call` (**time-partitioned**: tool, tier, arguments hash, idempotency key, authorisation decision, approval reference, result state), `ai_agent` (the configured, versioned agent per §0.14), `handover_context_package` (versioned payload with a completeness state), `disclosure_record` (immutable, with exact text — written to `svc-compliance` in S40 and held here until then, with the migration path recorded).
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/ai/sessions` | Start a session for a conversation, emitting the disclosure |
| POST | `/v1/ai/sessions/{id}/turns` | Process an inbound turn and produce a response or a handover |
| GET | `/v1/ai/sessions/{id}` | Session state, turns, confidence history and tool calls |
| POST | `/v1/ai/sessions/{id}/handover` | Force handover, honoured unconditionally |
| GET | `/v1/ai/sessions/{id}/handover-context` | The Handover Context Package, current as of the last turn |
| POST | `/v1/ai/tools` | Register a tool with its schema, tier and authorisation policy |
| GET | `/v1/ai/tools` | Tools available to an agent, filtered by tier and tenant policy |
| POST | `/v1/ai/tool-calls/{id}/approve` | Human approval of a Tier 3 call |
| GET | `/v1/ai/agents/{id}` | The configured, versioned AI agent definition |

- **Frontend work.** In `web-agent`: the Handover Context Package rendered for absorption with critical fields at p95 ≤ 1.5 s, an AI-handled indicator, the confidence and reason for escalation, and a Tier 3 approval queue. In `widget-web`: the disclosure occupies the slot reserved in S17.
- **AI work.** The whole sprint. Prompts registered and pinned for planning, response generation, summarisation and the entailment-based confidence check. Eval suites: **hallucination < 2%**, **correct-escalation rate > 95%**, tool-selection accuracy, confidence calibration (reliability diagram and Brier score), a T4 suite asserting **zero resolution attempts**, and a per-tier authorisation matrix suite asserting no tool executes above its permitted tier. Sealed sets held out, with the gate-to-sealed divergence monitored — a widening gap means the suite is being overfitted.
- **Infrastructure work.** Streaming response path with first-token measurement; per-session state in Valkey with durable turn records in Postgres; tool-call sagas on the MVP queue with the Temporal migration path recorded.
- **Testing requirements.** **Unit**: the turn state machine with 100% transition coverage; the tool-tier authorisation matrix with 100% deny-path coverage (§18.2.1 requires exactly this); confidence threshold resolution. **Integration**: guardrail interrupt firing before generation; a Tier 3 call blocking on approval; a Tier 4 call refused under a configuration that attempts to permit it. **AI evaluation** per Part XVIII §18.5 with per-language thresholds. **E2E journeys** (AI governance group): "prompt version pin → rollback in one call"; "guardrail interrupt on a responsible-gambling signal"; "T4-language contact producing zero resolution attempts"; "jurisdiction pin blocking a US endpoint for a Zambian tenant". **Chaos**: `gw-llm` unavailable, `svc-rag` unavailable, `svc-guardrail` unavailable — each degrades to a defined fallback **ending in route-to-human**, never in an apology and an ended conversation.
- **Security requirements.** Part XII §12.8 in full. §12.3 (tool authorisation is evaluated server-side per call, and the model's request is an input, never an authorisation). §12.10 (every tool call audited; Tier 3 execution is **blocking class**). §12.13 (EU AI Act Art. 50 disclosure and marking obligations — enforceable since 2 August 2026, penalties to €15m/3% turnover).
- **Documentation requirements.** README reproducing §0.10's ten rules as the service's acceptance standard. A tool-authoring guide in `packages/tool-sdk` with the tier decision tree. Runbooks for a hallucination report, a wrongly-refused escalation, a Tier 3 approval backlog and a disclosure failure (which is a regulatory incident, not a bug).
- **Sprint-specific Definition of Done.** All ten §0.10 rules are implemented and each has at least one test that fails if it is removed. The T4 prohibition is enforced. The Handover Context Package is constructible mid-turn without an additional model call. Hallucination and escalation thresholds met on sealed sets.
- **Acceptance criteria.** (1) Every AI-led conversation opens with a disclosure whose exact text and timestamp are logged immutably, and no configuration disables it. (2) A customer saying "I want a human" is handed over on that turn, on every channel, with no intervening prompt. (3) A responsible-gambling signal stops resolution **before** a response is generated and routes to a qualified human. (4) A Swahili voice contact produces zero resolution attempts and a phrase-bank acknowledgement; the same customer's Swahili chat is fully served. (5) A Tier 4 tool cannot be enabled; the attempt is refused at registration. (6) A Tier 3 refund blocks pending approval, and the approval is audited as blocking class. (7) Hallucination < 2% and correct-escalation > 95% on the sealed set, with the gate-to-sealed gap within 3 points. (8) With `gw-llm` down, the conversation routes to a human rather than failing.
- **Must already exist.** S27, S28, S29, S30.
- **Next sprint depends upon.** S32 meters the turns and writes the ledger; S33 uses the orchestrator for ticket intelligence; S39 reuses its retrieval and summarisation; S48 puts it on the voice path.

---

#### S32 — The Resolution Ledger and `svc-billing` metering

**Workstream** DATA · **Stage** 3 · **Phase** P12 · **Duration** 6 weeks · **Pod** 2 · **Critical path** Yes
**Read first:** Part 0 §D6 (the ledger is the invoice and buyers will contest it), §0.14 (Verified / Contained / Assisted definitions and the **tier-dependent verification basis**; automation-eligible contacts as the canonical denominator), §0.7 (`akili.billing.resolution.provisional` / `.finalised` / `.disputed` / `.adjusted`, `akili.billing.resolution.recorded`, `akili.billing.usage.metered`), §0.11 (**zero metering loss; ledger reconciles to 100%**); Part XXI §21.5; Part XVI §16.2 S8.

- **Objective.** Write the billable event and its provenance **in the same sprint as the AI turn that produces it**, because the evidence a customer disputes is the per-turn provenance captured at the time and none of it is achievable retroactively.
- **Features delivered.** Usage metering for every billable dimension; the Resolution Ledger with per-line provenance; the provisional→finalised transition at the verification window; dispute and adjustment states; a shadow-count feed a customer can reconcile against; and the classification of every automation-eligible contact as Verified, Contained or Assisted.
- **Components to build.** `svc-billing` metering ingestion from the event backbone with **zero loss** as an asserted property; the Resolution Ledger with a line per claimed resolution carrying conversation, turns, tools called, citations, confidence, language tier, verification basis and outcome; the verification state machine implementing the §0.14 rule that **at T1/T2 an LLM entailment check is a valid basis, at T3 it is not** (a T3 resolution is verified by a deterministic outcome signal or human sampling, never by AI judgement alone) and at T4 no AI resolution exists to verify; the **automation-eligible denominator** computed once, centrally, and consumed by every dashboard, forecast and invoice, because without a single canonical denominator containment rate is unfalsifiable; channel-banded rating inputs (digital and voice bands are different by design); the dispute and adjustment path.
- **Dependencies.** `S10 {reconciliation harness — serial ahead of the ledger}`, `S31 {AI turns, tool calls, confidence, citations}`.
- **Database work.** `usage_record` (**time-partitioned per §0.3**), `resolution_claim`, `resolution_ledger_line` with provenance references and a state (provisional, finalised, disputed, adjusted), `verification_evidence`, `automation_eligibility_record` (per contact, with the five exclusion reasons recorded individually so the denominator is auditable), `dispute`, `adjustment`. Every ledger write is a **blocking-class** audit operation (§0.11) — a ledger line that cannot be audited must not exist.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/usage/records` | Record metered usage, idempotently keyed |
| POST | `/v1/resolutions/claims` | Claim a resolution with full provenance |
| POST | `/v1/resolutions/{id}/verify` | Run verification appropriate to the language tier |
| POST | `/v1/resolutions/{id}/finalise` | Transition provisional to finalised at the window close |
| POST | `/v1/resolutions/{id}/dispute` | Raise a dispute, suspending the line |
| POST | `/v1/resolutions/{id}/adjust` | Apply an audited adjustment |
| GET | `/v1/ledger` | Query lines with provenance, filterable and exportable |
| GET | `/v1/ledger/shadow-count` | The customer-facing shadow count for reconciliation |
| GET | `/v1/containment` | Containment and automation rates against the canonical denominator |

- **Frontend work.** In `web-admin`: a ledger view with per-line drill-through to the conversation, the turns, the tools called and the citations — because the promise is an interrogable invoice, and a line a customer cannot drill into is a line they will dispute successfully. A dispute-raising action and an export.
- **AI work.** The entailment-based verification check is a registered, versioned prompt with its own eval suite, and its **use is gated by language tier** — the gate is code, not guidance. A calibration suite measures verification agreement against human sampling.
- **Infrastructure work.** Metering consumer with lag alerting and a zero-loss assertion; nightly reconciliation extended to cover ledger↔OLTP↔ClickHouse; export to object storage with signing.
- **Testing requirements.** **Unit**: rating rules; the verification basis selector per tier; the denominator's five exclusion rules. **Integration**: metering zero-loss under consumer restart and duplicate delivery; the provisional→finalised transition at the window boundary; dispute suspending and adjustment reversing correctly. **Reconciliation**: ledger reconciles 100% against OLTP and ClickHouse on a seeded dataset, and a deliberately introduced variance is detected. **Mutation testing** (quarterly, per §18.2.1) includes rating and Resolution Ledger rules as two of the five highest-risk modules. **E2E journey** (platform group): "invoice generation from the Resolution Ledger".
- **Security requirements.** Part XII §12.10 (every ledger write blocking-class audited; an adjustment records actor and reason), §12.3 (adjustment authority is separately permissioned from ledger read), §12.4 (per-organisation ledger isolation inside a BPO tenant, because a BPO bills its end-clients from this data).
- **Documentation requirements.** README stating the three resolution classes and the tier-dependent verification basis in the exact language of §0.14, because this is the definition a customer's finance team will read. A runbook for a reconciliation variance — a **commercial** incident. A customer-facing document explaining how a resolution is verified and how to dispute one.
- **Sprint-specific Definition of Done.** Every billable event has a ledger line with provenance. Reconciliation is zero-variance on a seeded dataset. A T3 resolution cannot be verified by AI judgement — the attempt is refused by code. The canonical denominator is computed once and consumed everywhere.
- **Acceptance criteria.** (1) An AI-resolved WhatsApp contact produces a provisional line whose drill-through shows every turn, tool call and citation. (2) At the window close the line finalises; a reopen inside the window prevents finalisation. (3) A T3-language resolution attempts AI verification and is refused, falling back to a deterministic signal or human sampling. (4) Ledger, OLTP and ClickHouse reconcile with zero variance across a 10,000-contact seeded month, and a seeded 0.05% variance is detected. (5) Two dashboards and one invoice report the same containment rate to the digit. (6) A ledger write is refused when `svc-audit` is unavailable.
- **Must already exist.** S10, S31.
- **Next sprint depends upon.** S40's compliance evidence; S41's Gate-3 evidence; S51's rating and invoicing; the pilot invoice itself.

---

#### S33 — (A-T7) Ticket AI intelligence

**Workstream** TKT·AI · **Stage** 3 · **Phase** P12 · **Duration** 4 weeks · **Pod** 2 · **Critical path** No (‖ S34–S38)
**Read first:** Annex A §A.8 (the capability set), §A.19 (autonomous resolution and the anti-pattern of closing tickets to hit a metric), §A.26 T7; Part 0 §0.10.5; Part XVIII §18.5.
- **Objective.** Apply the AI plane to the case domain with a tiered, evaluated, override-instrumented capability set, and with the write mode of every capability declared rather than assumed.
- **Features delivered.** Categorisation, subcategorisation, intent, urgency, sentiment and trajectory, summarisation, knowledge recommendation with citations, semantic duplicate detection with a human merge gate, and needs-human flagging — each in one of three declared modes: auto-apply, recommend, or abstain.
- **Components to build.** The capability set as orchestrator tool calls and prompts, each with a declared write mode, a confidence threshold with a declared basis, and a **tier binding on every write** so no AI write exceeds its permitted tier. Semantic duplicate detection over pgvector with **two thresholds** — a recommendation threshold and a higher merge-proposal threshold — and a human merge gate. Override-rate instrumentation as the primary drift detector. The AI-unavailable degradation path: ticket creation and agent work continue unchanged.
- **Dependencies.** `S25 {a populated multi-source corpus to classify}`, `S31 {orchestrator, tool tiers, confidence}`.
- **Database work.** `ticket_ai_annotation` (capability, value, confidence, basis, prompt version, model, mode, applied/recommended/abstained), `ticket_duplicate_candidate` with scores and gate state, `ai_override` recording every human correction — the override record is the drift signal and is therefore not optional.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/tickets/{id}/ai/classify` | Run the classification set and apply, recommend or abstain per mode |
| GET | `/v1/tickets/{id}/ai/annotations` | Annotations with confidence, basis and prompt version |
| POST | `/v1/tickets/{id}/ai/summary` | Generate or refresh a summary with citations |
| GET | `/v1/tickets/{id}/ai/duplicates` | Duplicate candidates with scores and gate state |
| POST | `/v1/tickets/{id}/ai/overrides` | Record a human override with the corrected value |
| GET | `/v1/tickets/{id}/ai/knowledge` | Recommended articles with resolvable citations |

- **Frontend work.** In `web-agent`: the AI summary on the case header (the slot reserved in S24), recommended category with a one-click accept or correct, duplicate-candidate banner with a merge proposal requiring explicit human confirmation, and recommended articles with visible citations. Every AI output is visibly marked as such.
- **AI work.** Golden sets per vertical and per language, versioned in `evals/`, with held-out splits: **≥ 300 tickets per vertical for category, ≥ 500 pairs for duplicate detection, ≥ 200 conversations for the create/no-create decision** (Annex A §A.25). Metrics: accuracy, macro-F1, per-class precision and recall, and calibration for probabilistic outputs. Slices by language tier, channel and organisation. A regression gate in `svc-aiops` on every prompt or model change, and a capability may not be enabled for a tenant until its vertical slice passes.
- **Infrastructure work.** Classification runs asynchronously off the create path so a slow model never delays ticket creation.
- **Testing requirements.** **AI evaluation** as above, with per-vertical thresholds. **Integration**: ticket creation succeeds with the AI plane entirely unavailable. **Unit**: mode selection and tier binding. **E2E journey** (case group): duplicate detection producing a merge proposal that requires human confirmation.
- **Security requirements.** Part XII §12.8 (case content is untrusted input to the model), §12.9 (annotations may restate PII and inherit the source field's class), §12.3 (an AI write is attributed to the AI agent principal, never to a human, so accountability is not laundered).
- **Documentation requirements.** README listing each capability, its mode, its threshold and its eval gate. A runbook for a classification-quality complaint that starts with the override rate.
- **Sprint-specific Definition of Done.** Every capability has a golden set and a passing eval on at least two verticals and three languages. No AI write exceeds its declared tier. Ticket creation succeeds with AI unavailable. Override rate is instrumented and visible.
- **Acceptance criteria.** (1) Category macro-F1 above the per-vertical threshold on held-out data, reported per language slice. (2) Duplicate detection at the merge threshold has a false-merge rate at or near zero, and no merge occurs without human confirmation. (3) With `gw-llm` unavailable, 100 tickets are created and worked normally, annotated as abstained. (4) An attempt to configure a capability in auto-apply mode above its permitted tier is refused. (5) The override rate for a deliberately degraded prompt rises and triggers the drift alert.
- **Must already exist.** S25, S31.
- **Next sprint depends upon.** S34 composes these outputs into automated actions.

---

#### S34 — (A-T8) `svc-workflow`

**Workstream** TKT · **Stage** 3 · **Phase** P12 · **Duration** 4 weeks · **Pod** 2 · **Critical path** No
**Read first:** Annex A §A.12 in full (triggers, conditions, actions, guardrails, the thirteen worked rules), §A.26 T8; Part 0 §0.11 (`svc-workflow` 99.9%, trigger→first action p95 < 2 s, **zero unbounded loops reaching production, action budget enforced 100%**), §0.5 (`svc-workflow` may *trigger* a send but never performs one).
- **Objective.** Deliver the trigger→condition→action automation engine with the guardrails that stop it becoming a self-inflicted incident: static loop analysis at publish, per-ticket execution locks, action budgets with visible suppression, dry-run, and a kill switch that works in under ten seconds.
- **Features delivered.** A trigger catalogue; a condition expression model with functions and time predicates; the action catalogue; versioned tenant workflow definitions; dry-run and simulation against historical tickets; staged rollout; kill switches; and the thirteen worked rules of Annex A §A.12.6 shipped as the default pack.
- **Components to build.** `svc-workflow` with the trigger catalogue bound to domain events (never to database polling), the condition evaluator, the action dispatcher that **calls** other services and never reaches into their data, a per-ticket execution lock preventing concurrent rule storms, static cycle analysis at publish time, runtime action budgets with **visible suppression recorded on the case** rather than a silent drop, dry-run against a held-out window, versioning with staged rollout by percentage or queue, and a kill switch per rule and per pack. Sends are triggered through `svc-notify` (S35), never performed here — the §0.5 ownership ruling.
- **Dependencies.** `S23 {SLA triggers — forbidden before the soak evidence}`, `S33 {AI outputs as condition inputs}`. Soft: `[S35] {notify for send actions}` — send actions are the last wired.
- **Database work.** `workflow_definition`, `workflow_version`, `workflow_rule`, `workflow_execution` (**time-partitioned**), `workflow_action_result`, `workflow_suppression`, `workflow_dry_run`. Definitions live in `svc-workflow` because they are behaviour, not configuration — recorded as an explicit boundary decision against `svc-config`.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/workflows` | Create a workflow definition |
| POST | `/v1/workflows/{id}/publish` | Publish with static cycle analysis and a staged-rollout scope |
| POST | `/v1/workflows/{id}/dry-run` | Simulate against a historical window and return projected actions |
| POST | `/v1/workflows/{id}/kill` | Disable immediately |
| GET | `/v1/workflows/{id}/executions` | Execution history with conditions evaluated and actions taken or suppressed |
| GET | `/v1/workflow-packs` | Available default packs including the thirteen worked rules |

- **Frontend work.** In `web-admin`: rule builder over the condition model, dry-run results with a diff against actual history, staged-rollout control, execution history, and a prominent kill switch. On the case in `web-agent`: suppressed actions shown, not hidden.
- **AI work.** None generated here; AI **outputs** are condition inputs, and a rule that acts on a low-confidence AI annotation must state the threshold in the condition rather than trusting the annotation.
- **Infrastructure work.** Execution on the MVP queue with per-tenant concurrency caps to prevent a noisy neighbour; the Temporal migration path recorded as the V1 change that removes the home-grown timer class entirely.
- **Testing requirements.** **Unit**: condition evaluator including time predicates and the injected clock; budget arithmetic. **Integration**: per-ticket lock under concurrent triggers; cyclic rule pairs halting within the depth limit; determinism (identical inputs, identical outputs, twice). **Simulation**: replay each rule set against 30–90 days of historical tickets from the seeded dataset and compare projected against actual. **Load**: trigger→first action p95 < 2 s under an event storm.
- **Security requirements.** Part XII §12.3 (a rule executes with a declared service principal and cannot exceed the permissions of its author), §12.10 (every execution and suppression audited), §12.11 (action budgets are also an abuse control — a runaway rule sending 10,000 messages is indistinguishable from an attack).
- **Documentation requirements.** README with the trigger and action catalogues and the guardrail semantics. A runbook for a runaway rule that starts with the kill switch. Documentation of the thirteen default rules as a customer-facing pack.
- **Sprint-specific Definition of Done.** Every worked rule is an automated test. Cyclic constructions halt within the depth limit. Dry-run matches actual behaviour on a held-out window. A rule can be killed in under ten seconds. Suppression is always visible on the case.
- **Acceptance criteria.** (1) All thirteen default rules pass as tests. (2) A deliberately cyclic rule pair halts and reports rather than looping. (3) A dry-run over 60 days of history matches actual outcomes within the stated tolerance. (4) A rule killed during an execution storm stops within ten seconds and the stop is audited. (5) A budget-suppressed action appears on the case with its reason. (6) The same input processed twice produces identical actions.
- **Must already exist.** S23 (with its soak evidence), S33.
- **Next sprint depends upon.** S36 expresses escalation as workflow plus policy.

---

#### S35 — `svc-notify`

**Workstream** OPS · **Stage** 3 · **Phase** P12 · **Duration** 2 weeks · **Pod** 1 · **Critical path** Yes
**Read first:** Part 0 §0.5 (the **customer-facing sends ownership ruling** — `svc-notify` owns single transactional sends to a customer; bulk and campaign belong to `svc-campaign`), §0.11 (dispatch p95 < 10 s, at-least-once delivery, **preference and quiet-hour respected 100%**), §0.15 R2 (**quiet hours are one policy, not one per channel**).
- **Objective.** Give the platform an owner for a single transactional send — an OTP, a resolution notification, a ticket acknowledgement, an appointment confirmation — and for internal notification to agents, supervisors and administrators. Without this the MVP has no owner for an OTP, which is the specific gap the §0.5 ruling closes.
- **Features delivered.** Notification routing across email, SMS, push, in-app and webhook, with per-recipient preferences, quiet hours and digesting; customer-facing transactional sends dispatched **through `gw-channel`** under the same consent and quiet-hour gates as any other send.
- **Components to build.** `svc-notify` with a template model per channel and locale, a preference store per recipient, quiet-hour evaluation delegated to `svc-compliance`'s jurisdiction policy (stubbed to the §0.15 R2 canonical default until S40, with the stub declared), digesting and rate limiting per recipient, at-least-once delivery with idempotency, and a dispatch path that uses `gw-channel` for customer-facing sends and direct transports for internal ones. Recipient-local time computed from the customer's stated timezone, falling back to the number's country, falling back to the tenant default — and where all three are unknown, **the contact is deferred, not sent**.
- **Dependencies.** `S08 {config, audit}`, `S16 {gw-channel dispatch and policy guards}`. Soft: `[S11] {consent record}`, `[S40] {jurisdiction policy}`.
- **Database work.** `notification_template`, `notification_preference`, `notification` (**time-partitioned**), `notification_delivery_attempt`, `quiet_hour_deferral`. Retention: notification content is minimised — the template reference and parameters are retained, not a rendered copy, except where a regulator requires the exact text sent.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/notifications` | Send a single notification to an internal or customer recipient |
| GET | `/v1/notifications/{id}` | Delivery state and attempts |
| GET | `/v1/notification-preferences/{recipient}` | Preferences and quiet-hour window |
| PUT | `/v1/notification-preferences/{recipient}` | Update preferences |
| POST | `/v1/notification-templates` | Author a template per channel and locale |
| POST | `/v1/notifications/preview` | Render and evaluate gates without sending |

- **Frontend work.** In `web-agent` and `web-admin`: a notification centre and a preference screen. Mentions from S24 route here rather than remaining in-app only.
- **AI work.** None.
- **Infrastructure work.** Dispatch workers on the MVP queue with per-recipient rate limits; provider transports for email and SMS through `gw-channel`'s existing connectors where they exist.
- **Testing requirements.** **Unit**: quiet-hour arithmetic across timezones and the three-level fallback, including the "all unknown → defer" case. **Integration**: at-least-once delivery with idempotent suppression of duplicates; preference respected; a quiet-hour deferral released at the window open. **Contract**: notification events. **Load**: dispatch p95 < 10 s.
- **Security requirements.** Part XII §12.9 (an OTP is never logged; notification bodies are excluded from traces), §12.12 (consent evaluated before any customer-facing send, and the evaluation recorded), §12.11 (per-recipient rate limits prevent notification-based abuse and OTP bombing).
- **Documentation requirements.** README stating the §0.5 split against `svc-campaign` explicitly, because the boundary will be tested by the first proactive-messaging request. A runbook for undelivered notifications and for an OTP not arriving.
- **Sprint-specific Definition of Done.** Quiet hours are evaluated identically for every channel from one policy. Preferences and quiet hours are respected 100% in test. An OTP path exists end to end and its content never appears in a log or a trace.
- **Acceptance criteria.** (1) The same recipient in the same jurisdiction receives the identical quiet-hour window on SMS and on WhatsApp. (2) A send inside quiet hours is deferred and released at the window open, with both events recorded. (3) A recipient with unknown timezone, unknown number country and no tenant default has the contact deferred, not sent. (4) A duplicate send request with the same idempotency key delivers once. (5) A seeded OTP value appears in zero logs, traces and events.
- **Must already exist.** S08, S16.
- **Next sprint depends upon.** S36's escalation fan-out; S49's campaign boundary; S57's portal notifications.

---

#### S36 — (A-T9) Escalations, merge, split and typed links

**Workstream** TKT · **Stage** 3 · **Phase** P12 · **Duration** 4 weeks · **Pod** 2 · **Critical path** No
**Read first:** Annex A §A.13 (merge, split, links, duplicates), §A.14 (escalation and **context travel — the non-negotiable requirement**), §A.26 T9; Part 0 §0.11.
- **Objective.** Make escalation data rather than convention, with context that travels so no customer is asked anything twice, and make merge reversible — because merge is otherwise irreversible and that failure is unrecoverable.
- **Features delivered.** A versioned escalation ladder as configuration; automatic and manual triggers; context snapshots; escalation overlay timers reported separately from base timers; notification fan-out with de-duplication, rate limits and quiet-hour handling; de-escalation with hand-back; parent/child escalation children; the full typed-link set; merge with survivor selection; **unmerge**; and split with an event manifest.
- **Components to build.** The escalation ladder in `svc-config` with levels, targets, triggers and timers; context snapshot capture at each escalation; overlay timers in `svc-sla` reported separately; fan-out through `svc-notify`; de-escalation with hand-back and audit; the typed-link model; merge with survivor selection that is **non-destructive** and preserves source breaches, CSAT attribution and ledger claims (voided exactly once); **unmerge restoring bit-for-bit pre-merge field state and event ownership**; split with an exact moved-event manifest. A compliance signal jumps directly to the highest level regardless of the current level.
- **Dependencies.** `S34 {workflow as the trigger and action substrate}`, `S35 {notification fan-out}`.
- **Database work.** `escalation`, `escalation_level_definition` (config), `escalation_context_snapshot`, `ticket_link` (typed), `ticket_merge`, `ticket_merge_source_state` (the unmerge record), `ticket_split`, `ticket_split_manifest`. Merge and split records are permanent even after unmerge, because the history of the operation is itself auditable.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/tickets/{id}/escalate` | Escalate to the next level or to a named level with a reason |
| POST | `/v1/tickets/{id}/de-escalate` | De-escalate with hand-back and audit |
| GET | `/v1/tickets/{id}/escalations` | Escalation history with context snapshots |
| POST | `/v1/tickets/merge` | Merge with survivor selection, non-destructively |
| POST | `/v1/tickets/merges/{id}/unmerge` | Restore the pre-merge state exactly |
| POST | `/v1/tickets/{id}/split` | Split with a moved-event manifest |
| POST | `/v1/tickets/{id}/links` | Create a typed link |

- **Frontend work.** In `web-agent`: escalate and de-escalate dialogs with mandatory reasons; the escalation banner with level and overlay timer; merge and split flows with an explicit preview of what will move; unmerge as a privileged action; the linked-cases panel.
- **AI work.** None new. AI duplicate proposals from S33 feed the merge gate but never execute a merge.
- **Infrastructure work.** Merge and split executed in a single transaction with crash-injection testing; notification volume budgeted so a breach cascade cannot self-DoS.
- **Testing requirements.** Annex A §A.25's merge/split rows in full: for generated merge groups, assert the survivor's event count equals the union of sources, no attachment orphaned, no link lost, source breaches preserved, CSAT attribution unchanged and ledger claims voided exactly once, across 10⁴ generated operations; then unmerge and assert bit-for-bit restoration; split manifests exact with no duplication or loss; **crash injection mid-merge leaving no hybrid state**. **E2E journeys**: "merge and split"; "SLA breach with escalation fan-out"; and the **"no repeated questions" assertion** on an escalated case.
- **Security requirements.** Part XII §12.3 (unmerge and split are privileged), §12.10 (every operation audited with a full before-and-after record), §12.4 (a merge cannot cross an organisation boundary — refused, not silently scoped), §12.9 (context snapshots inherit the field-level permissions of their contents, so an escalation cannot be used to widen access).
- **Documentation requirements.** README with the merge survivor rules and the ledger-safe merge semantics. A runbook for a wrong merge that begins with unmerge and for a notification cascade.
- **Sprint-specific Definition of Done.** The "no repeated questions" assertion passes. Overlay timers report separately from base timers. A compliance signal jumps to the top level regardless of the current one. Unmerge restores exactly. Notification volume stays within budget during a simulated breach cascade.
- **Acceptance criteria.** (1) 10⁴ generated merges lose nothing and every unmerge restores bit-for-bit. (2) Killing the process mid-merge leaves the pre- or post-state, never a hybrid. (3) An escalated case's receiving agent asks nothing already answered, asserted by a scripted journey. (4) A compliance-signal escalation reaches the top level in one step and is audited. (5) A simulated 500-case breach cascade produces notifications within budget with de-duplication. (6) A cross-organisation merge is refused.
- **Must already exist.** S34, S35.
- **Next sprint depends upon.** S37 needs escalation, merge and link events to report on.

---

#### S37 — (A-T10) Ticket analytics

**Workstream** TKT·DATA · **Stage** 3 · **Phase** P12 · **Duration** 2 weeks · **Pod** 1–2 · **Critical path** No
**Read first:** Annex A §A.20 (the metric set) and §A.26 T10; Part 0 §0.11 (`svc-analytics` real-time freshness < 10 s from queryability, **zero reconciliation variance**, drill-through reconciling exactly with its own aggregate); Part XI.
- **Objective.** Publish the case metric set with definitions defensible enough that a customer's operations director can manage a business on them, and with inclusion rules for merged, split, cancelled and anonymised tickets stated rather than implied.
- **Features delivered.** Real-time counts (created, resolved, backlog, ageing, breaches, queue health) with under-ten-second freshness; the batch set including cohort metrics; slowly-changing dimensions so a taxonomy rename does not alter last quarter's figures; every metric published with its definition, grain and time basis; and the resolution-ledger reconciliation export.
- **Components to build.** Ingestion of the ticket, SLA, escalation, merge and link events into ClickHouse with late-arrival handling; slowly-changing dimension tables for taxonomy, queue and organisation; the real-time and batch metric sets registered in `svc-analytics`' metric registry with explicit inclusion rules; the reconciliation export against the Resolution Ledger.
- **Dependencies.** `S10 {ingest, registry, reconciliation harness}`, `S36 {the events to report on}`.
- **Database work.** ClickHouse fact and dimension tables for the case domain; aggregate tables per real-time metric. Every table's sort key leads with tenant and organisation.
- **API work.** No new service; additions to `svc-analytics`: metric registrations, a case-metric query operation with drill-through, and a reconciliation-export endpoint.
- **Frontend work.** In `web-supervisor`: case tiles for backlog, ageing, breaches and queue health with drill-through to the case list. Every tile shows its metric definition on hover — a small feature that prevents a large class of dispute.
- **AI work.** None.
- **Infrastructure work.** Freshness measured **from queryability**, not from ingestion, because the two compose serially and the composed budget is what a customer experiences.
- **Testing requirements.** **Integration** against real ClickHouse: a taxonomy rename leaves last quarter's figures unchanged; a merged ticket is counted per the declared inclusion rule and not double-counted; an anonymised ticket disappears from PII-bearing dimensions but not from counts. **Reconciliation**: zero variance on a seeded dataset, and drill-through row counts matching their aggregate exactly. **Load**: real-time freshness under the reference event rate.
- **Security requirements.** Part XII §12.4 (warehouse tenancy predicate mandatory), §12.9 (dimension tables carry no unnecessary PII; drill-through re-checks field-level permissions rather than trusting the aggregate).
- **Documentation requirements.** A published metric dictionary — name, definition, grain, time basis, inclusion rules, owner — which is a customer-facing artefact. A runbook for a reconciliation variance.
- **Sprint-specific Definition of Done.** Every metric in Annex A §A.20 has a published definition, grain and time basis. A category rename does not alter historical figures. Ledger reconciliation variance is zero on a seeded dataset. Real-time freshness meets the SLO.
- **Acceptance criteria.** (1) Rename a category; last quarter's report is unchanged and this quarter's uses the new name. (2) A drill-through list has exactly the row count of its aggregate. (3) Real-time backlog updates within 10 s of a create, measured from queryability. (4) The ledger reconciliation export matches OLTP to zero variance. (5) A merged pair is counted once, per the published rule.
- **Must already exist.** S10, S36.
- **Next sprint depends upon.** S50's build-out; S54's deferred-work forecasting; S55's QA sampling frames.

---

#### S38 — `svc-email`

**Workstream** CHAN · **Stage** 3 · **Phase** P13 · **Duration** 4 weeks · **Pod** 1 · **Critical path** No (‖ S28–S37 — **this sprint exists to absorb a product engineer while the AI phase runs, and that is a legitimate reason for its position**)
**Read first:** Part 0 §0.11 (`svc-email` ingest→conversation p95 < 30 s, **zero silent drops**, bounce classified within 5 min); Part VII for threading.
- **Objective.** Deliver MIME ingest and egress, thread reconstruction against real-world malformed threads, attachment extraction, and bounce and DMARC handling — scoped to ingest, thread and reply, with no bulk sending, which belongs to `svc-campaign`.
- **Features delivered.** Inbound email becoming a conversation and, where the rules decide, a case; outbound replies preserving the thread; attachment extraction and scanning; quoted-reply stripping; bounce and complaint classification; DMARC, SPF and DKIM alignment.
- **Components to build.** `svc-email` with MIME parsing (encodings, multipart, inline images, calendar parts), thread reconstruction using message identifiers and subject/participant heuristics in that order of trust, quoted-reply and signature stripping, attachment extraction to object storage with scanning, egress with correct headers and threading references, bounce and complaint classification within five minutes, and suppression-list management. Delivered as a `gw-channel` connector where the envelope fits and as a service where MIME semantics exceed the envelope — the boundary is documented, because email is the channel that most tests it.
- **Dependencies.** `S12 {conversation write path}`, `S16 {envelope, dispatch, policy guards}`.
- **Database work.** `email_message` (raw headers and structure, content by reference), `email_thread_key`, `bounce_event`, `suppression_entry`, `dmarc_report_summary`. Raw MIME retained briefly for reprocessing and then dropped, with the retention class recorded — it is the highest-volume, lowest-value data in the platform.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/email/inbound` | Ingest a raw MIME message (from the transport), idempotently |
| POST | `/v1/email/outbound` | Send a reply preserving thread references |
| GET | `/v1/email/threads/{id}` | Reconstructed thread with confidence in the reconstruction |
| GET | `/v1/email/bounces` | Bounce and complaint events with classification |
| GET | `/v1/email/suppressions` | Suppression list, with reasons |

- **Frontend work.** In `web-agent`: an email composer variant with quoting controls, attachment handling and a visible thread view; a deliverability indicator when a recipient is suppressed.
- **AI work.** None new; the AI plane treats an email conversation like any other, and email handover is a **draft, not a conversation** — the orchestrator's email handover product is an unsent AI draft with every claim linked to its source, which is a behaviour of S31 exercised here.
- **Infrastructure work.** Inbound transport with durable buffering; DKIM signing keys in the secret store; a warm-up and reputation plan for the sending domain, which is a lead-time item like a carrier or a WABA.
- **Testing requirements.** **Integration**: a corpus of real-world malformed threads with an asserted reconstruction accuracy; zero silent drops under transport failure injection; bounce classification within five minutes. **Load**: ingest→conversation p95 < 30 s. **E2E journey** (digital group): "email thread reconstruction → ticket → reply".
- **Security requirements.** Part XII §12.7 (inbound size limits, attachment type restrictions), §12.9 (attachment scanning; PII in headers classified), §12.11 (spoofing and phishing detection on inbound; a forged sender must not be treated as a verified customer identity — this is the specific fraud path email introduces), §12.5 (encryption in transit with opportunistic TLS enforcement and a policy for downgrade).
- **Documentation requirements.** README with the threading trust order and the connector/service boundary. Runbooks for a deliverability drop, a bounce spike and a malformed-thread complaint.
- **Sprint-specific Definition of Done.** Zero silent drops proven under three failure injections. Thread reconstruction accuracy measured against the malformed corpus. Bounce classification within five minutes.
- **Acceptance criteria.** (1) A 500-message malformed corpus reconstructs at or above the stated accuracy, with a confidence value on each. (2) Killing the ingest worker mid-batch loses nothing. (3) A hard bounce is classified and suppressed within five minutes. (4) A reply preserves threading in Outlook, Gmail and Apple Mail. (5) A spoofed sender claiming a known customer address does not resolve to that customer identity without additional verification.
- **Must already exist.** S12, S16.
- **Next sprint depends upon.** Nothing inside Stage 3 — it is correctly placed off the critical path. S46 adds the voice equivalent of its source path; S49's campaign uses its egress.

---

#### S39 — `svc-agent-assist`

**Workstream** AI · **Stage** 3 · **Phase** P12 · **Duration** 4 weeks · **Pod** 1–2 · **Critical path** No — **V1, and a BUILD LATER candidate per Part XIV §14.7 item 3**
**Read first:** Part 0 §0.11 (`svc-agent-assist` 99.5%, suggestion p95 < 1.5 s **cancelled if missed**, never blocks the agent, **degradation is silent**); Part VIII for the assist surface; Part XIV §14.7 item 3 (promotion trigger: 200 human seats live, or the first AHT-reduction clause in a contract).
- **Objective.** Give the human agent a copilot that is genuinely optional: it must never block, never delay, and never be the reason a customer waits. This sprint is included here because the AI plane is warm, but it is explicitly deferrable — its promotion trigger is commercial and named.
- **Features delivered.** Real-time suggestions, next-best-action, live conversation summaries, knowledge surfacing with citations, and compliance nudges.
- **Components to build.** `svc-agent-assist` as a streaming consumer of the live conversation, producing suggestions with a hard deadline and **cancellation on miss** rather than late delivery; next-best-action from configured playbooks; live summarisation; knowledge surfacing through `svc-rag`; compliance nudges from `svc-guardrail` signals. A strict rule that no assist call is on the agent's critical path.
- **Dependencies.** `S30 {retrieval and citations}`, `S31 {orchestrator primitives, prompts}`.
- **Database work.** `assist_suggestion` (**time-partitioned**: type, content reference, latency, accepted/ignored/edited) — acceptance rate is the only honest measure of assist quality and must be captured from the first suggestion.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| GET | `/v1/assist/stream/{conversation_id}` | Stream suggestions for an active conversation |
| POST | `/v1/assist/{id}/feedback` | Record accepted, edited or ignored |
| POST | `/v1/assist/summarise` | Produce a live summary on demand |
| GET | `/v1/assist/next-best-action/{conversation_id}` | Playbook-derived next action with rationale |

- **Frontend work.** The assist panel in the slot reserved in S19, behind a feature flag. Suggestions are insertable with one keystroke and always editable. Nothing in the panel can steal focus.
- **AI work.** Prompts registered for suggestion, summarisation and next-best-action. Evals: suggestion relevance on a golden set per vertical; summary faithfulness (no claim outside the conversation); latency as a test assertion; and an acceptance-rate baseline established during the pilot rather than asserted in advance.
- **Infrastructure work.** Deployed at 99.5% with a circuit breaker that disables the panel entirely rather than degrading it visibly, because a slow suggestion is worse than none.
- **Testing requirements.** **Load**: suggestion p95 < 1.5 s with cancellation proven at the deadline. **Integration**: with the service down, the agent workspace is unaffected — asserted as a test, not an assumption. **AI evaluation**: relevance and faithfulness on sealed sets. **Accessibility**: the panel is reachable and dismissible by keyboard and does not disrupt screen-reader flow.
- **Security requirements.** Part XII §12.8 (live customer content is untrusted input), §12.9 (a suggestion must not surface a field the agent may not read — the assist path re-checks field permissions rather than inheriting the model's view), §12.3 (compliance nudges are advisory and cannot themselves take an action).
- **Documentation requirements.** README stating the never-block rule and the cancellation semantics. A runbook whose first step is "disable the panel".
- **Sprint-specific Definition of Done.** Assist never blocks or delays an agent action, proven by injecting a 10-second model latency. Acceptance rate is instrumented. The panel can be disabled per tenant, per team and globally.
- **Acceptance criteria.** (1) With the model at 10 s latency, suggestions are cancelled and the agent experiences no delay. (2) With the service down, every workspace journey passes unchanged. (3) A suggestion never contains a field the agent cannot read, asserted with a masked-field fixture. (4) Suggestion acceptance, edit and ignore are recorded for every suggestion. (5) Summary faithfulness shows zero claims outside the conversation on the sealed set.
- **Must already exist.** S30, S31.
- **Next sprint depends upon.** Nothing. This is a deferrable leaf, and it is the first sprint to cut if Stage 3 is under pressure.

---

#### S40 — Security hardening, `svc-compliance` core and the external pen test

**Workstream** SEC · **Stage** 3 · **Phase** P14 · **Duration** 4 weeks · **Pod** 2 + external · **Critical path** Yes
**Read first:** Part 0 §D7 (the margin is in the compliance and language SKUs), §0.10.1–.2 (disclosure and marking), §0.11 (`svc-compliance` breach clock start < 1 min, **100% AI-disclosure coverage**, retention actions within 24 h of due date), §0.15 R2; Part XII in full; Part XVI P14.
- **Objective.** Convert continuous security practice into the evidence a pilot and a bank's vendor review both require, and stand up the compliance core that the disclosure ledger, the retention matrix, the quiet-hour policy and the breach clocks all depend on. Findings arrive late and are structural rather than superficial, which is why the pen test is booked to complete four weeks before Pilot Entry, not one.
- **Features delivered.** A jurisdiction policy engine; the retention matrix with per-field-group enforcement; the AI-disclosure ledger; consent policy interpretation; DSAR fulfilment; the jurisdiction-parameterised breach-clock pipeline; SCC template, TIA generator and data-flow map; and a remediated external penetration test.
- **Components to build.** `svc-compliance` core: the jurisdiction policy engine (per-country rules for residency, retention, quiet hours, breach clocks, consent bases and model routing); the retention matrix with per-field-group floors and collision resolution; the **AI-disclosure ledger** receiving every disclosure record from S31; consent **policy interpretation** — the record stays in `svc-customer`, the policy lives here, and the split is the §0.5 ruling; DSAR intake, discovery, export and anonymisation; the breach-clock pipeline parameterised per jurisdiction (Zimbabwe 24 h, Rwanda 48 then 72 h, Nigeria and Egypt 72 h, Uganda immediately) — clocks that cannot be a runbook; SCC and TIA artefact generation and the data-flow map. Plus the platform-wide hardening pass: the **generated negative authorisation sweep across every endpoint returning zero successes**, DTMF-masking and channel-separation **design** evidence even though voice is not yet live (the PCI descoping claim is a pre-sales artefact), secret hygiene with per-cell key separation and an executed rotation.
- **Dependencies.** `S09 {edge}`, `S31 {disclosure records}`, `S32 {ledger — retention and export interact with it}`.
- **Database work.** `jurisdiction_policy`, `retention_rule` (per entity, per field group), `retention_execution`, `disclosure_ledger_entry` (immutable), `consent_policy`, `dsar_request` and `dsar_artifact`, `breach_incident` with clock state, `compliance_artifact` (SCC, TIA, data-flow map), `legal_hold` (coordinated with `svc-audit`'s). Retention execution is itself audited and its due dates are monitored.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| GET | `/v1/jurisdictions/{code}/policy` | The effective policy: residency, retention, quiet hours, breach clock, model allow-list |
| POST | `/v1/consent/evaluate` | Evaluate whether a contact is permitted, given the customer's consent record |
| GET | `/v1/quiet-hours/resolve` | Resolve the recipient-local quiet-hour window (one policy, all channels) |
| POST | `/v1/disclosures` | Record an AI disclosure immutably |
| GET | `/v1/disclosures/coverage` | Disclosure coverage against AI-led conversations — the 100% assertion |
| POST | `/v1/dsar/requests` | Raise a DSAR and drive it to export or anonymisation |
| POST | `/v1/retention/execute` | Execute due retention actions (scheduled; exposed for test and audit) |
| POST | `/v1/breaches` | Open a breach incident, starting the jurisdiction clock |
| POST | `/v1/artifacts/scc`, `/v1/artifacts/tia` | Generate an SCC pack or a transfer impact assessment |
| GET | `/v1/artifacts/data-flow-map` | The generated data-flow map for a tenant |

- **Frontend work.** In `web-admin`: a compliance section with the jurisdiction policy view, the retention matrix, disclosure coverage, DSAR queue, breach-clock dashboard and artefact generation. The DSAR queue in particular is operated by a customer's DPO, not by us.
- **AI work.** The disclosure primitive from S31 is now durably ledgered here. The **synthetic-audio marking obligation** is recorded as a dated commitment against S48 with a verification endpoint contract defined now, since Art. 50's marking obligation extends to 2 December 2026 for already-deployed generative systems.
- **Infrastructure work.** Per-cell key separation with one executed rotation; retention jobs scheduled with due-date monitoring; the pen test executed by the external vendor with a scoped, credentialed engagement; remediation tracked to closure.
- **Testing requirements.** Part XVIII §18.11 in full plus §18.4.5's generated negative authorisation sweep across **every** endpoint. Annex A's compliance test rows: retention class present on every field at publish time; field-group retention executing correctly with three colliding floors; legal hold blocking purge; a regulatory-flagged case unable to auto-close or be AI-resolved; breach-clock start within one minute; **no PAN persisting after guardrail redaction**. **E2E journeys** (platform group): "DSAR request → export → verification" and "retention job → recording deletion → audit trail". External pen test with all critical and high findings remediated.
- **Security requirements.** All of Part XII, with §12.12 and §12.13 as the sprint's specific deliverables. Threat-model refresh with a documented delta.
- **Documentation requirements.** The security and compliance evidence pack: architecture, data flows, subprocessors, encryption, access control, retention, incident response, and the pen-test attestation. A DPA and SCC template set. Runbooks for a DSAR, a suspected breach and a retention failure.
- **Sprint-specific Definition of Done.** The negative authorisation sweep returns zero successes. All critical and high pen-test findings are remediated, not accepted. Disclosure coverage is 100% against AI-led conversations. The breach clock is live and tested per jurisdiction. Secrets are clean of plaintext in git with per-cell separation and one executed rotation.
- **Acceptance criteria.** (1) The generated sweep across every endpoint returns zero unauthorised successes. (2) A DSAR completes end to end within the statutory window on a seeded customer with data in eight services, and the export is verifiable. (3) A retention run deletes exactly the due field groups on a case with three colliding floors and leaves the rest, audited. (4) A legal hold blocks a purge and the block is recorded. (5) A simulated breach starts the correct jurisdiction clock within one minute. (6) Disclosure coverage reports 100% with a named exception list of zero. (7) The pen-test report shows no open critical or high findings.
- **Must already exist.** S09, S31, S32. A pen-test vendor booked in S24's timeframe — a four-to-six week lead time. A native-speaker panel commissioned, because S41 depends on it and it has a two-to-three week turnaround.
- **Next sprint depends upon.** S41's gate evidence includes this sprint's outputs; S52 builds it out; every voice sprint inherits the PCI design evidence.

---

#### S41 — Gate-3 evidence assembly

**Workstream** HRD · **Stage** 3 · **Phase** P15 · **Duration** 4 weeks · **Pod** 2–3 + external · **Critical path** Yes
**Read first:** Part XVIII §18.13.3 (Gate 3) and §18.13.4 (**Gate 4, Pilot Entry, zero waivable items**), §18.5 (sealed sets), §18.8 (multilingual testing), §18.9 (load), §18.10 (chaos), §18.12 (data and migration testing); Part XVI P15 and §16.9.
- **Objective.** Assemble the evidence package that permits a real customer's real traffic onto the platform. This sprint produces no features. It produces proof, and the gate it feeds has **zero waivable items**.
- **Features delivered.** None. Deliverables are evidence artefacts.
- **Components to build.** No services. Built here: the full load harness at 100% of reference cell load; a 24-hour soak; the complete chaos catalogue executed in staging; the AI eval suite run on **gate and sealed** sets with the sealed result required within 3 points of the gate result; the native-speaker review panel's outputs for every offered language with **zero "wrong meaning" or "offensive" findings**; a full cell rebuilt from git plus backups with measured RPO ≤ 5 min and RTO ≤ 60 min; a migration rehearsal on a production-shaped copy; and the certified pre-AI baseline verification for the pilot customer.
- **Dependencies.** `S40 {remediated security posture, compliance core}`. Everything before it, in effect — this sprint tests the whole system.
- **Database work.** None new. The migration rehearsal exercises every migration in order against a production-shaped dataset, and the data-import path for the pilot customer's history is exercised with their real (anonymised) export.
- **API work.** None new. Every published contract is exercised by the API and contract suites at full breadth.
- **Frontend work.** None new. The E2E journey set (40–60 journeys per §18.2.2) runs in full on the real browser matrix, and the accessibility scan runs across every app.
- **AI work.** The full eval battery on sealed sets, per capability, per language slice, with cost and latency as assertions. Native-speaker validation is **0× accelerated by Claude Code** and is the item nobody schedules — it was commissioned in S40 for exactly this reason.
- **Infrastructure work.** Load at 100% of the reference cell profile; soak with **p99 drift ≤ 10% and flat resource curves**; chaos catalogue including the kills Annex A §A.22 requires (`svc-routing`, `svc-ai-orchestrator`, `gw-llm`, NATS and object storage independently); a restore drill; capacity-planning outputs recorded per §18.9.4.
- **Testing requirements.** Every Part XVIII level at full breadth, plus: soak, chaos, load, sealed-set evals, native-speaker review, restore drill and migration rehearsal. This is the only sprint in the plan whose testing requirement is "all of it".
- **Security requirements.** Confirmation that S40's remediation holds under load — several classes of authorisation defect only appear under concurrency. DAST run against the deployed staging cell. Secret-scan and dependency-scan clean across the whole repository, not only changed services.
- **Documentation requirements.** The Gate 3 and Gate 4 evidence packages, each criterion mapped to its artefact with a link. A commitment matrix stating, per SLO, what has been **measured** rather than intended — and where measurement is absent, saying so, because a commitment we have not measured is not made.
- **Sprint-specific Definition of Done.** Every Gate 4 criterion has an artefact. The sealed-to-gate eval divergence is within 3 points. Native-speaker review is complete for every offered language with zero critical findings. RPO and RTO are measured, not asserted.
- **Acceptance criteria.** (1) Load at 100% of the reference profile with every §0.11 SLO held, evidenced by a report. (2) A 24-hour soak with p99 drift ≤ 10% and flat memory and connection curves. (3) The full chaos catalogue passes with the declared degradation targets met. (4) Sealed-set eval results within 3 points of gate-set results. (5) Native-speaker sign-off for every offered language with zero "wrong meaning" or "offensive" findings. (6) A cell rebuilt from git plus backups with RPO ≤ 5 min and RTO ≤ 60 min measured. (7) A migration rehearsal on a production-shaped copy completes with zero data defects. (8) The pilot customer's pre-AI baseline is certified and frozen.
- **Must already exist.** S40. The native-speaker panel engaged. The pilot scope signed with numeric success criteria.
- **Next sprint depends upon.** S42 cannot begin without a passed Gate 4. There is no waiver available.

---

#### S42 — Pilot enablement and hypercare

**Workstream** HRD · **Stage** 3 · **Phase** P16 · **Duration** 4 weeks (then 60 days running) · **Pod** 2 + CE · **Critical path** Yes — **this is the sprint in which the platform takes its first paying customer**
**Read first:** Part XVI §16.10 in full (pilot design, scope limitation, success criteria, parallel running, rollback); Part XXI §21.11.4 (pilots are never free); Part XVIII §18.13.4.
- **Objective.** Put real customers of a real customer through the platform at bounded blast radius, raise the first invoice, and convert. The engineering team does not stop for the pilot — that is what the customer-engineer hire is for.
- **Features delivered.** Customer-visible: a running service. Internally: onboarding tooling, the Environment Readiness Check run on the customer fleet, data import, parallel-running instrumentation, a rollback path and a hypercare posture.
- **Components to build.** No new services. Built here: tenant and organisation provisioning for the pilot customer through `web-admin`; configuration of their queues, skills, taxonomy, SLA policies, business hours and dispositions; knowledge base seeded and reviewed; prompts tuned and pinned per their intent set; the data import executed with the rehearsed migration; parallel-running comparison instrumentation; the rollback runbook; and the hypercare rota.
- **Dependencies.** `S41 {Gate 4 passed with zero waivers}`.
- **Database work.** Production data import for the pilot customer, executed against the rehearsed path, with a reconciliation report against their source system. No schema change is permitted during hypercare's first two weeks.
- **API work.** None new. Any gap discovered during the pilot is a ticket in a later sprint, not a hot patch — with the explicit exception of a P1.
- **Frontend work.** None new beyond configuration. Usability findings are recorded and scheduled, not fixed live, unless they block work.
- **AI work.** Per-tenant prompt tuning against **their** intent set, with every change going through `svc-aiops`' promotion gate and its eval suite. Containment, verification and dispute rates are watched daily against the canonical denominator. The drift detectors from S28 and S33 are the early-warning system.
- **Infrastructure work.** Production cell monitoring with the on-call posture Part XIX §19.9.5 permits — business hours with best-effort P1 acknowledgement inside 60 minutes out of hours, because a three-person team cannot run follow-the-sun and any claim otherwise will be tested at 03:00 and found false. Error-budget tracking begins its 28-day window.
- **Testing requirements.** Continuous synthetic journeys in production. A daily smoke suite. The nightly reconciliation must be zero-variance every day of the pilot — a variance during a pilot is a commercial incident and is escalated as one.
- **Security requirements.** Production access limited and audited; break-glass rehearsed before it is needed; the customer's DPA and SCC pack executed; the AI disclosure verified live on their channels, not only in staging.
- **Documentation requirements.** Customer-facing administrator and agent guides; the pilot success-criteria document with its numeric targets; a weekly written report against those criteria; and an honest final assessment whether or not the criteria were met.
- **Sprint-specific Definition of Done.** The pilot is live on the agreed scope; the first invoice is raised; SLO attainment is being measured in the pilot cell; the written success criteria are being reported weekly against evidence.
- **Acceptance criteria.** (1) Real customer traffic is handled on at least two channels with SLOs held for 28 consecutive days. (2) The first invoice is raised from the Resolution Ledger and the customer can drill into every line. (3) Zero reconciliation variance for every day of the pilot. (4) No P1 open at pilot exit. (5) The written success criteria are met or not met, with evidence either way — and a documented, honest failure is an acceptable outcome of this sprint, whereas an undocumented success is not.
- **Must already exist.** S41 with a passed Gate 4. A signed pilot scope with numeric criteria. A certified pre-AI baseline frozen at least eight weeks earlier. The customer-engineer hire in post.
- **Next sprint depends upon.** S43 onward assume digital AI proven in production with a real customer — §16.2 S6 forbids starting voice before that is true.

---

### Stage 4 — Voice

Twenty weeks of the highest-variance work in the plan, and the most parallelisable: signalling, media, the carrier layer and the speech router are four genuinely independent tracks. Entry is conditional on digital AI being proven in production with a real customer, the voice engineer being in post, and carrier contracts and KYC being complete — which is why they are Discovery items.

---

#### S43 — `svc-telephony` and the carrier abstraction layer

**Workstream** VOICE · **Stage** 4 · **Phase** P17 · **Duration** 6 weeks · **Pod** 2 · **Critical path** No (‖ S44, S47)
**Read first:** Part 0 §D1 (telephony is the cost driver, not AI — 15.9× Nigeria, 20.4× Kenya), §0.11 (`svc-telephony` 99.95%, carrier selection p95 < 50 ms, **CDR completeness 100%**, fraud-rule evaluation on 100% of outbound attempts); Part VI in full; Part XIV §14.3.2; Part XX for the unit economics this service exists to protect.
- **Objective.** Build the mechanism of D1: number inventory, pluggable carrier adapters, least-cost routing with quality constraints, complete CDRs, deterministic fraud controls and per-country regulatory document tracking. Optimising model choice before fixing termination is misallocated effort; this is where the margin is.
- **Features delivered.** Number inventory with per-country regulatory state; carrier adapters with capability and coverage declarations; least-cost routing that respects quality and regulatory constraints; CDR capture and rating inputs; toll-fraud controls; and regulatory document tracking per country.
- **Components to build.** `svc-telephony` with the `CarrierAdapter` port (originate, terminate, capability, coverage, rate card, health) and at least two live adapters plus a retail fallback; number inventory with provisioning state, regulatory documents and expiry tracking; the least-cost router selecting on rate, measured quality (ASR, ACD, MOS) and regulatory permission, in that order of constraint — cheapest is not selected if quality or law forbids it; CDR capture with 100% completeness as an asserted property; **deterministic fraud rules** — per-tenant cost ceilings, destination allow-lists, velocity limits, premium-range blocks and concurrency caps (statistical scoring is deferred per Part XIV §14.7 item 12, with a named trigger); rate-card ingestion and margin visibility per route.
- **Dependencies.** `S08 {config, audit}`, `S10 {CDR analytics and rating inputs}`. External and serial: executed carrier contracts and completed KYC.
- **Database work.** `carrier`, `carrier_rate_card`, `carrier_route_quality` (rolling ASR/ACD/MOS per route), `number` with regulatory state and document references, `number_provisioning_request`, `cdr` (**time-partitioned per §0.3**, with 100% completeness monitored), `fraud_rule`, `fraud_event`, `regulatory_document` with expiry alerts. CDR completeness is monitored as a reconciliation between signalling events and CDR rows, because a missing CDR is lost revenue and an unbillable minute.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| GET | `/v1/numbers` | Number inventory with country, capability and regulatory state |
| POST | `/v1/numbers/provision` | Request provisioning, tracking documents and elapsed days |
| POST | `/v1/routes/select` | Select a carrier for a destination under cost, quality and regulatory constraints |
| GET | `/v1/routes/{destination}/quality` | Rolling quality metrics per carrier for a destination |
| GET | `/v1/cdrs` | CDR query with completeness indicators |
| POST | `/v1/fraud-rules` | Define deterministic fraud rules per tenant |
| GET | `/v1/fraud-events` | Fraud rule firings with the attempt blocked |
| GET | `/v1/regulatory-documents` | Documents per country with expiry and renewal state |

- **Frontend work.** In `web-admin`: number inventory, route quality, rate cards with margin per route, fraud rules and regulatory document tracking with expiry warnings. Route quality in particular must be visible, because D1's arbitrage is only real if quality holds.
- **AI work.** None. Carrier selection is deterministic and must remain so — an unexplainable routing decision on a regulated telephony path is not acceptable.
- **Infrastructure work.** Adapter credentials in the secret store per carrier per cell; quality probing scheduled per route; concurrency caps enforced at the service and again at the SBC in S44 (defence in depth against toll fraud, which is the actual threat).
- **Testing requirements.** **Unit**: least-cost selection under every combination of rate, quality and regulatory constraint; fraud-rule evaluation; CDR rating inputs. **Integration**: adapter failover; CDR completeness reconciliation detecting a seeded gap. **Load**: carrier selection p95 < 50 ms. **Security**: a toll-fraud attempt pattern (premium destination, high velocity) is blocked by rules alone.
- **Security requirements.** Part XII §12.11 in full (toll fraud is the named threat and the deterministic rules are the named control), §12.6 (carrier credentials), §12.12 (per-country regulatory permission is a routing constraint, not a document in a drawer), §12.10 (every fraud block and every manual route override audited).
- **Documentation requirements.** README with the adapter contract and the selection order of constraints. A per-country provisioning runbook recording actual elapsed days, because those numbers are the input to every future market-entry decision. A runbook for a carrier outage and for a suspected fraud event.
- **Sprint-specific Definition of Done.** Two live carrier adapters plus a retail fallback. CDR completeness 100% with reconciliation. Fraud rules evaluated on 100% of outbound attempts. Regulatory documents tracked with expiry alerts.
- **Acceptance criteria.** (1) A destination with two carriers selects the cheaper unless its rolling quality is below threshold, in which case it selects the other and records why. (2) A seeded CDR gap is detected by reconciliation within the monitoring window. (3) A premium-destination burst is blocked by rules with the attempt audited. (4) A number whose regulatory document is expiring produces a warning before expiry. (5) Carrier selection p95 < 50 ms in a load report. (6) Margin per route is visible and matches the rate card.
- **Must already exist.** S08, S10. Executed carrier contracts and completed KYC — if these are incomplete, this sprint cannot start, and that is the reason they are Discovery items.
- **Next sprint depends upon.** S44 originates and terminates through these adapters and enforces the same concurrency caps at the SBC.

---

#### S44 — `gw-voice` and the SIP edge

**Workstream** VOICE · **Stage** 4 · **Phase** P17 · **Duration** 6 weeks · **Pod** 2 · **Critical path** No
**Read first:** Part 0 §0.3 (Kamailio for signalling plus LiveKit SIP for media; Jambonz as the documented fallback), §0.11 (`gw-voice` **99.99%**, call setup p95 < 800 ms, post-dial delay p95 < 2 s, call failure rate < 0.5%); Part VI in full; Part XVIII §18.6.
- **Objective.** Terminate SIP safely and unify PSTN and WebRTC into one media plane, with the call and call-leg state machines exhaustively covered — Part VI already requires exhaustive transition coverage for `call` and `call_leg` and this is where that is delivered.
- **Features delivered.** Inbound and outbound PSTN calls; call-leg lifecycle; hold, mute, transfer (blind and warm), conference and consult; DTMF capture; recording capture triggers; supervisor barge and whisper; and the voice work-item path into `svc-routing`.
- **Components to build.** Kamailio as the carrier-facing SBC with TLS, registrar, topology hiding, rate and concurrency controls and fraud enforcement mirroring S43's caps. LiveKit SIP bridging to the LiveKit SFU so PSTN and WebRTC share one media plane. `gw-voice` as the TypeScript control service owning the `call` and `call_leg` state machines, media session control, DTMF events, transfer semantics, and work-item creation for `voice_inbound`, `voice_outbound` and `voice_webrtc` types. The documented Jambonz fallback path.
- **Dependencies.** `S13 {work item types and routing}`, `S43 {carrier adapters, number inventory, fraud caps}`.
- **Database work.** `call` and `call_leg` (**both time-partitioned**), `media_session`, `dtmf_event`, `transfer`, `conference`, `call_quality_sample` (jitter, loss, MOS estimate per leg). The call record is the parent of recording and transcript artefacts created in S46.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/calls` | Originate an outbound call through the selected carrier |
| GET | `/v1/calls/{id}` | Call with legs, state, quality samples and media session |
| POST | `/v1/calls/{id}/answer` | Answer an offered call, binding it to an agent leg |
| POST | `/v1/calls/{id}/hold`, `/unhold`, `/mute` | Media control |
| POST | `/v1/calls/{id}/transfer` | Blind or warm transfer with a consult leg |
| POST | `/v1/calls/{id}/conference` | Add a participant |
| POST | `/v1/calls/{id}/barge` | Supervisor barge or whisper, audited |
| POST | `/v1/calls/{id}/dtmf` | Send DTMF |
| POST | `/v1/calls/{id}/recording/mask` | Open or close a masking window (used by S46) |

- **Frontend work.** None here; the softphone is S45. A supervisor barge control lands in S56.
- **AI work.** None yet; the AI leg is S48. The media plane's hooks for an AI participant are defined now so S48 attaches rather than rebuilds.
- **Infrastructure work.** Kamailio and LiveKit deployed for 99.99% — the joint highest availability target in §0.11 — with multi-AZ media in `za-1` later and a documented single-region limitation now. Codec policy, jitter buffers, RTP port ranges, TURN through Cloudflare Realtime. SIP-level rate limits and IP reputation.
- **Testing requirements.** Part XVIII §18.6 in full: synthetic call generation with SIPp; call setup and post-dial-delay measurement; turn-taking, audio quality, DTMF and codec matrices; concurrency and resource profiling; **carrier failover**. **Unit**: the `call` and `call_leg` state machines with **100% transition coverage** (§18.2.1). **E2E journeys** (voice group): inbound PSTN answered by a human with wrap; warm transfer; supervisor barge. **Chaos**: carrier loss mid-call, SFU pod loss, SBC restart under load.
- **Security requirements.** Part XII §12.11 (SIP fraud: registration flooding, INVITE floods, premium-rate abuse, and the concurrency caps enforced at both layers), §12.5 (SRTP and SIP over TLS), §12.7 (SBC topology hiding; no internal addressing exposed), §12.10 (barge and whisper are audited — a supervisor listening to a call is a privacy event).
- **Documentation requirements.** README with the signalling and media topology and the Jambonz fallback decision criteria. Runbooks for one-way audio, high jitter, carrier registration failure, SBC saturation and a fraud burst. A packet-capture procedure, because SIP interop debugging is 1.0× accelerated and the tooling must be ready.
- **Sprint-specific Definition of Done.** Call setup p95 < 800 ms and failure rate < 0.5% on the reference route. Both state machines exhaustively covered. Carrier failover demonstrated under 2 s. Barge audited.
- **Acceptance criteria.** (1) An inbound PSTN call becomes a work item, is offered, answered and wrapped, with call setup p95 < 800 ms. (2) A warm transfer preserves the customer's media without a gap and records both legs. (3) Killing the primary carrier mid-registration fails over inside 2 s with no dropped active call. (4) A SIP INVITE flood is absorbed without affecting established calls. (5) 100% of `call` and `call_leg` transitions are covered by tests. (6) A supervisor barge produces an audit record naming the supervisor, the call and the mode.
- **Must already exist.** S13, S43. The voice engineer in post.
- **Next sprint depends upon.** S45's softphone attaches to this media plane; S46 captures from it; S48 puts an AI participant on it.

---

#### S45 — The softphone and WebRTC website calling

**Workstream** DESK·VOICE · **Stage** 4 · **Phase** P17 · **Duration** 4 weeks · **Pod** 2 · **Critical path** No
**Read first:** Part 0 §0.11 (`web-agent` degradation ladder including **L3 Voice-priority**; `widget-web` ≤ 60 KB gzip — the call path must fit inside it), §0.5 (browser baseline; the Tauri desktop wrapper is V2 and screen recording is therefore not available); Part VI for the WebRTC path; Part XVIII §18.7.
- **Objective.** Put a usable softphone in the agent desktop and a call button in the widget, on the same LiveKit media plane, without breaking either app's performance budget.
- **Features delivered.** Agent softphone: answer, hangup, hold, mute, transfer, consult, conference, DTMF keypad, device selection, connection-quality indicator, and voice-priority degradation. Customer-side WebRTC calling from the website widget with microphone permission handling and a graceful fallback to chat.
- **Components to build.** A LiveKit browser client integration in `web-agent` with device enumeration and selection, an audio-quality meter, and the **L3 Voice-priority degradation rung** — when a call is active and the connection degrades, digital concurrency drops to zero, assist streams pause, the context pane stops background refresh, and screen recording (when it exists) suspends, preserving the call, its controls, disposition capture and the already-delivered Handover Context Package. In `widget-web`: a call button, permission prompt handling, an in-call surface and a fallback, all inside the existing 60 KB budget — which means the WebRTC path is a **lazily loaded chunk**, not part of the initial bundle.
- **Dependencies.** `S17 {widget}`, `S19 {workspace}`, `S44 {media plane, call control}`.
- **Database work.** None new. Device selection is a user preference in `svc-config`'s user namespace.
- **API work.** Additions: a media-token endpoint scoped per call and per participant; a device-diagnostics submission used by the Environment Readiness Check.
- **Frontend work.** Softphone panel with all controls and states: idle, offered, connecting, active, held, transferring, consulting, conferencing, poor-connection, disconnected, permission-denied, no-device. Widget: pre-call permission explainer, in-call surface, mute, hangup, fallback-to-chat. Keyboard operability for every softphone control, because an agent on a call cannot hunt for a mouse.
- **AI work.** None.
- **Infrastructure work.** TURN through Cloudflare Realtime; media-token issuance with short TTLs; the Environment Readiness Check extended to test microphone access and network suitability for media, which is the check's most valuable output.
- **Testing requirements.** Part XVIII §18.7 in full: the browser and device matrix including **iOS Safari**, permission handling, degradation and load with a headless-Chrome fleet plus a synthetic LiveKit client. **E2E journeys** (voice group): "WebRTC widget call on iOS Safari"; inbound PSTN answered on the softphone with a warm transfer. **Load**: agent-side CPU and memory during a call while four digital conversations are open. Bundle-size gate on the widget maintained at 60 KB for the initial chunk.
- **Security requirements.** Part XII §12.7 (media tokens are per-call, short-lived and non-transferable), §12.5 (DTLS-SRTP end to end), §12.9 (no call audio buffered in the browser beyond the jitter buffer; nothing persisted client-side), §12.2 (a widget call from an unauthenticated visitor cannot inherit any customer identity without verification).
- **Documentation requirements.** Agent guide section for the softphone with the shortcut map. A customer-facing note on browser and network requirements. A runbook for "no audio", ordered by likelihood: device permission, device selection, network, TURN, codec.
- **Sprint-specific Definition of Done.** The softphone works on the full browser matrix. The widget call path does not increase the initial bundle beyond 60 KB. The L3 voice-priority rung engages measurably.
- **Acceptance criteria.** (1) An agent answers a PSTN call, holds, consults and completes a warm transfer entirely by keyboard. (2) A widget call connects on iOS Safari and falls back to chat cleanly when the microphone is denied. (3) The widget's initial bundle remains ≤ 60 KB with the call chunk loaded only on demand. (4) Degrading the agent's network during a call engages L3, drops digital concurrency to zero and preserves the call. (5) Device selection persists across sessions and is reported by the Environment Readiness Check.
- **Must already exist.** S17, S19, S44.
- **Next sprint depends upon.** S46 masks DTMF during a payment captured through this softphone; S48's AI voice agent shares the media plane.

---

#### S46 — `svc-recording` and `svc-transcript`

**Workstream** VOICE · **Stage** 4 · **Phase** P17 · **Duration** 6 weeks · **Pod** 2 · **Critical path** No
**Read first:** Part 0 §D7 (PCI **SAQ D = 329 controls versus SAQ A = 22** — native DTMF masking plus channel separation is the largest single compliance-cost lever a buyer has), §0.11 (`svc-recording` available for playback < 60 s after call end, **100% redaction coverage on masked windows, zero unredacted PAN persisted**; `svc-transcript` streaming segment p95 < 500 ms behind audio, batch < 0.3× realtime, **redaction propagated to 100% of derived artefacts**), §0.7 (`akili.voice.recording.available`, `akili.voice.dtmf.masked`, `akili.speech.transcript.completed`); Part XII §12.9.
- **Objective.** Deliver the PCI descoping capability as a product feature, and the transcript pipeline that QA, analytics and the AI plane all consume — paired because redaction must propagate from the audio to every derived artefact and building them apart guarantees a leak.
- **Features delivered.** Call recording with channel separation; DTMF masking windows; PCI and PII redaction; encryption and retention enforcement; playback authorisation; streaming and batch transcripts with diarisation; segment indexing; and redaction propagation to transcripts, summaries, analytics and events. Plus the **voice source path for ticket creation** deferred from S25.
- **Components to build.** `svc-recording`: capture from the media plane with **separate channels per participant** (the descoping lever), masking-window control driven by `gw-voice` DTMF events and by agent action, an audio redaction pipeline, encryption with per-cell keys, retention enforcement from the compliance matrix, and playback authorisation that is a permission check plus an audit record on every access. `svc-transcript`: streaming assembly with partials, diarisation aligned to the separated channels, batch assembly, segment indexing for search, and **redaction propagation** so a masked audio window is masked in the transcript, in any summary derived from it, in the analytics projection and in every event. Voice-sourced ticket creation with transcript, recording and summary attachment, completing Annex A T6.
- **Dependencies.** `S44 {media capture, DTMF events, call records}`. Soft: `[S47] {speech router}` — transcripts run on a single provider until the router lands, declared as an interim.
- **Database work.** `recording` (segments, channels, encryption key reference, retention state), `masking_window`, `redaction_map` (access-controlled, as in S29), `playback_access_log`, `transcript`, `transcript_segment` (**time-partitioned per §0.3**, with speaker, timing, confidence and redaction state), `transcript_index_entry`. Retention: recordings and transcripts are the largest storage line and carry jurisdiction-driven retention with the field-group discipline applied to transcript segments.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| GET | `/v1/recordings/{call_id}` | Recording metadata, channels, masked windows and availability |
| POST | `/v1/recordings/{id}/playback-url` | Authorised, expiring playback URL, audited on issue |
| POST | `/v1/recordings/{id}/mask` | Apply or extend a masking window post-hoc, audited |
| POST | `/v1/recordings/{id}/redact` | Apply redaction and propagate to derived artefacts |
| GET | `/v1/transcripts/{call_id}` | Transcript with segments, speakers and redaction applied |
| GET | `/v1/transcripts/{id}/stream` | Streaming transcript segments during a live call |
| POST | `/v1/transcripts/search` | Segment-level search within tenancy scope |
| POST | `/v1/tickets/from-call` | Create a ticket from a call with transcript and recording references |

- **Frontend work.** In `web-agent`: a "secure payment" control opening a masking window with visible state, a transcript view during and after a call, and playback with an explicit authorisation notice. In `web-supervisor` later: QA playback. The masking control must be unmistakable — an agent who cannot tell whether masking is active will read a card number into an unmasked recording.
- **AI work.** Summarisation of a call transcript reuses S31's registered prompts; a **redaction-propagation eval** asserts that no summary generated from a redacted transcript reintroduces the redacted value, which is the specific failure mode that turns a compliance control into a compliance incident.
- **Infrastructure work.** Audio processing workers in Python; object storage with per-cell encryption; a 60-second availability budget from call end measured; batch throughput below 0.3× realtime; the batch pipeline's scale trigger recorded per Part XIV §14.7 item 17.
- **Testing requirements.** **Integration**: masking window opened and closed at exact offsets with the audio verified silent in that range; redaction propagated to transcript, summary, analytics and events — asserted in all four. **Compliance tests**: **no PAN persists after redaction, a P1 release blocker**; playback without authorisation refused and audited. **Load**: availability < 60 s after call end; batch throughput. **E2E journey** (voice group): "DTMF-masked payment capture" end to end.
- **Security requirements.** Part XII §12.9 in full (this is its principal implementation), §12.5 (encryption at rest with per-cell keys; key destruction audited as blocking class), §12.3 (playback authorisation is a permission plus a purpose, and the purpose is recorded), §12.16 (the PCI descoping evidence pack is a certification-roadmap artefact and is produced here).
- **Documentation requirements.** The PCI descoping evidence pack — channel separation, masking windows, key management, access control — which is a **pre-sales** artefact and the largest compliance-cost lever available to a buyer. Runbooks for a missing recording, a masking failure (a P1), a failed redaction propagation and a retention execution error.
- **Sprint-specific Definition of Done.** 100% redaction coverage on masked windows. Zero unredacted PAN persisted, proven by a scan across audio, transcripts, summaries, events and the warehouse. Redaction propagates to 100% of derived artefacts. The voice ticket-creation path completes Annex A T6.
- **Acceptance criteria.** (1) A seeded card number read during a masked window is absent from the audio, the transcript, any summary, the analytics projection and every event. (2) A recording is playable within 60 s of call end and every playback is audited with a purpose. (3) An unauthorised playback attempt is refused and recorded. (4) A post-hoc redaction propagates to all derived artefacts within its stated window. (5) A call produces a ticket with transcript, recording and summary references. (6) Batch transcription completes below 0.3× realtime.
- **Must already exist.** S44.
- **Next sprint depends upon.** S47 routes speech for these transcripts; S55's QA samples them; S50's analytics projects them.

---

#### S47 — `svc-speech`: the multi-vendor router

**Workstream** AI · **Stage** 4 · **Phase** P17 · **Duration** 4 weeks · **Pod** 2 · **Critical path** No
**Read first:** Part 0 §D2 (**no single speech vendor covers African languages — the Speech Router is the moat**; Azure is the only vendor with `en-NG`/`en-KE`/`en-ZA`/`en-GH`), §0.9 (the tier table and the seventeen `tts = T4` rows), §0.11 (`svc-speech` 99.95%, STT partial p95 < 300 ms, TTS TTFB p95 < 250 ms, **WER within 15% of the declared per-language baseline**), §0.7 (`akili.speech.provider.degraded`); Part XIV §14.3.3.
- **Objective.** Build the moat: provider selection by language, dialect, accent and confidence, with a declared per-language baseline and a self-hosted tier for languages nobody sells. The single most commercially important row in the tier table is not an indigenous language — it is accented English, and Azure is the only vendor that recognises it.
- **Features delivered.** STT and TTS provider routing by language and modality tier; per-language declared baselines with drift detection; provider health and degradation events; cost-aware selection; and the self-hosted model serving path (first languages promoted in S48).
- **Components to build.** `svc-speech` with the `SpeechProvider` port (streaming STT, batch STT, TTS, capability declaration per locale, health) and adapters for the vendors §0.9 names per language; a selection engine reading the S26 tier registry and choosing by locale support first, then measured accuracy, then latency, then cost — never cost first; per-language WER baselines with a declared measurement method and continuous drift monitoring; TTS voice selection including the documented nearest-accent substitutions (Polly `en-ZA` *Ayanda* for `en-NG`, `en-KE`, `en-GH`); provider degradation detection emitting `akili.speech.provider.degraded`; and the self-hosted serving path scaffolded — model registry, versioning and an eval harness — without a GPU yet, since the satellites arrive in S48.
- **Dependencies.** `S26 {tier registry — routing is per-modality}`, `S28 {accounting and evals}`, `S46 {transcript pipeline to feed}`.
- **Database work.** `speech_provider`, `provider_locale_capability`, `language_baseline` (WER or MOS, measurement method, corpus reference, date), `speech_request_record` (**time-partitioned**: provider, locale, latency, confidence, cost), `self_hosted_model` with version and evaluation reference.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/stt/stream` | Streaming recognition with locale, tier context and confidence output |
| POST | `/v1/stt/batch` | Batch recognition for recordings |
| POST | `/v1/tts` | Synthesis with locale, voice selection and the marking obligation applied |
| GET | `/v1/speech/capabilities` | Locale coverage per provider with the declared baseline |
| GET | `/v1/speech/baselines/{locale}` | Baseline, measurement method and current drift |
| GET | `/v1/speech/health` | Provider health and degradation state |

- **Frontend work.** In `web-admin`: the language capability view from S26 extended with speech provider, voice, declared baseline and current drift — so a customer buying a Language Pack can see what they are buying.
- **AI work.** Per-language STT evaluation suites with the WER-within-15%-of-baseline threshold as a gate, and TTS evaluation covering naturalness and, critically, **native-speaker validation** which is 0× accelerated. The accented-English bake-off from Part XVI P02 is re-run as a registered eval so its result is a monitored number rather than a one-off finding.
- **Infrastructure work.** Provider credentials per cell; streaming connections pooled; the self-hosted serving path defined but unprovisioned until S48's satellites bring GPUs. Cost per minute tracked per provider against the Part XX budget, since telephony plus speech is the dominant term in a voice resolution's cost.
- **Testing requirements.** **Integration**: provider failover mid-stream without losing audio; a locale with no provider resolving to the tier registry's T4 behaviour rather than silently using a wrong locale — the most dangerous failure available here. **AI evaluation**: WER per locale against the declared baseline, on a held-out corpus, with the per-language thresholds of Part XVIII §18.5.7 and §18.8. **Load**: STT partial p95 < 300 ms, TTS TTFB p95 < 250 ms.
- **Security requirements.** Part XII §12.5 (audio in transit to providers; provider retention settings verified per provider and recorded), §12.12 (a provider outside the tenant's permitted jurisdiction is not selectable — the same zero-violation discipline as `gw-llm`), §12.9 (audio is PII and its provider egress is a documented data flow in the S40 data-flow map).
- **Documentation requirements.** README with the selection order and the per-language provider matrix taken from §0.9. A Language Pack customer-facing document stating exactly what is supported per language per modality, because the tier model is a product feature and must be legible. Runbooks for provider degradation and a WER drift alert.
- **Sprint-specific Definition of Done.** Every locale the platform offers has a declared baseline with a measurement method and a monitored drift. A locale with no provider resolves to T4, never to a substitute locale. Accented-English recognition is a monitored eval, not a memory.
- **Acceptance criteria.** (1) An `en-NG` call routes to the only provider supporting it and its WER is within 15% of the declared baseline on a held-out corpus. (2) Killing the selected provider mid-stream fails over with no lost audio and emits the degradation event. (3) A request for a locale with no coverage returns a T4 determination rather than a nearest-locale substitution. (4) TTS TTFB p95 < 250 ms for the offered voices. (5) A native speaker signs off each offered TTS voice with zero "wrong meaning" or "offensive" findings.
- **Must already exist.** S26, S28, S46. A written Azure commercial quote — Azure publishes no Speech prices and is the only vendor with the accented-English locales, so an absent quote is a named risk carried from Discovery.
- **Next sprint depends upon.** S48 needs the router to meet the TTFAB budget and to serve self-hosted models on the satellites.

---

#### S48 — The AI voice agent, the TTFAB budget and the `ke-1`/`ng-1` satellites

**Workstream** AI·INF · **Stage** 4 · **Phase** P17 · **Duration** 8 weeks · **Pod** 2–3 · **Critical path** No
**Read first:** Part 0 §D5 (latency has no slack; **TTFAB p50 < 800 ms, p95 < 1,500 ms**, and the component budget is 670–1,450 ms against an industry median P50 of 1.4–1.7 s), §0.6 (satellites versus full cells; **a GPU-less satellite is a media relay, not a satellite**), §0.11 (the footprint carve-out — no latency SLO for a jurisdiction with no local footprint), §0.10.2 (synthetic audio is marked, with a verification endpoint); Part VI for the budget decomposition; Part XVIII §18.6.2 for the measurement methodology.
- **Objective.** Put the AI on the voice path inside a budget with no slack, and build the footprint that makes the budget achievable — because routing Lagos audio to Gravelines consumes the entire LLM allowance and publishing a Lagos SLO while terminating in Europe is a commitment breached on day one.
- **Features delivered.** An AI voice agent with barge-in and turn-taking; streaming STT partials feeding the orchestrator; TTS with marking and a verification endpoint; per-country TTFAB measurement and published SLOs where a footprint exists; and the `ke-1` and `ng-1` media-and-inference satellites, each with at least one GPU.
- **Components to build.** The voice agent runtime on LiveKit Agents (Python) attaching an AI participant to the S44 media plane; turn-taking with barge-in, endpointing and interruption handling; the orchestrator's **voice profile** — first token p95 < 500 ms rather than 900 ms, and the reduced deterministic guardrail check set of S29 inline with the full classifier in parallel, interrupting mid-utterance if it fires late; TTS **marking** with a machine-readable signal and a public verification endpoint; TTFAB instrumentation at the measurement points Part XVIII §18.6.2 defines; and the satellites — Kamailio SBC, LiveKit SFU and SIP, `svc-speech` inference **including at least one GPU**, `gw-llm` egress and an edge cache, with **no data persisted locally** (media transits; transcripts and records are written to the parent cell).
- **Dependencies.** `S31 {orchestrator, tools, disclosure, handover}`, `S47 {speech router and baselines}`. Also `S45` in practice, since the media plane and its degradation behaviour must be proven with a human before an AI shares it.
- **Database work.** No new domain entities in the satellites, by design and by law — the satellite's "no data at rest" property is a compliance property and a test asserts it. In the parent cell: additions to `ai_turn` for voice-specific timings (endpoint detection, STT final, first LLM token, TTS TTFB, TTFAB) so the budget is decomposable per turn rather than only in aggregate.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/ai/voice-sessions` | Attach an AI participant to a call with a locale and agent configuration |
| GET | `/v1/ai/voice-sessions/{id}/timings` | Per-turn budget decomposition for diagnosis |
| POST | `/v1/tts/verify` | Public verification that an audio sample carries our synthetic marking |
| GET | `/v1/footprint/slo` | Per-jurisdiction latency commitment, derived from actual footprint |

- **Frontend work.** In `web-agent`: a live transcript of the AI leg, the Handover Context Package on takeover, and a one-touch takeover control. In `web-admin`: per-country TTFAB reporting and the footprint-derived SLO view, which is what stops sales asserting a latency commitment for a jurisdiction with no footprint.
- **AI work.** Voice-profile prompts registered separately from text prompts — a prompt tuned for text length will breach the voice budget, and treating them as one artefact is a common and expensive error. Eval suites: TTFAB as a **test assertion** per locale; barge-in correctness; endpointing accuracy across accents; a voice-specific hallucination and escalation suite; and the T4 voice prohibition asserted per language, which for five languages means voice is human-only until self-hosted synthesis exists. The first self-hosted TTS languages are promoted out of T4 here, each promotion gated on native-speaker sign-off and an announced `akili.language.tier.changed`.
- **Infrastructure work.** The satellites provisioned in Nairobi and Lagos with GPU nodes, and the "no persistence" property enforced by configuration and asserted by test. Media routing so a Nigerian call terminates and infers locally. Per-country TTFAB dashboards. **The footprint rule is enforced in code, not policy: the SLO endpoint derives the commitment from the deployed footprint, so a jurisdiction without a satellite cannot be given a latency commitment by configuration.**
- **Testing requirements.** Part XVIII §18.6 in full with §18.6.2's measurement methodology and measurement points; §18.6.3 turn-taking, audio quality, DTMF and codec matrices; §18.6.4 concurrency and carrier failover. **Load**: TTFAB p50 < 800 ms and p95 < 1,500 ms **measured per country where a footprint exists**. **Chaos**: satellite loss falling back to the parent cell with the SLO breach declared rather than hidden. **E2E journey** (voice group): "inbound PSTN → IVR → AI attempt → escalation with context → human answer → wrap".
- **Security requirements.** Part XII §12.5 (media encrypted between satellite and parent), §12.12 (a satellite must not persist data, which is what makes it lawful in a jurisdiction it is not licensed to store in — asserted by test, not by intention), §12.13 (Art. 50 marking with a working verification endpoint), §12.8 (voice injection: a caller reading an instruction aloud is a prompt-injection vector and is covered by the red-team corpus).
- **Documentation requirements.** README with the TTFAB budget decomposed by component and the measured value for each. A satellite runbook. A customer-facing latency commitment document generated from actual footprint. An ADR if any component of the budget cannot be met, because that is a Part 0 decision under pressure and must be escalated rather than absorbed.
- **Sprint-specific Definition of Done.** TTFAB p50 < 800 ms and p95 < 1,500 ms measured in at least one satellite country. Satellites hold no data at rest, proven. Synthetic marking is present on all TTS output with a working verification endpoint. No jurisdiction has a published latency SLO without a footprint.
- **Acceptance criteria.** (1) A Lagos call to an AI agent achieves TTFAB p50 < 800 ms and p95 < 1,500 ms, with the per-turn decomposition available. (2) A caller interrupting mid-utterance is handled correctly and the AI stops within the barge-in budget. (3) A guardrail signal firing late interrupts the utterance mid-stream. (4) An audio sample from the platform verifies as synthetic through the public endpoint. (5) A satellite's storage is empty of customer data after 1,000 calls, asserted by test. (6) Attempting to publish a latency SLO for a jurisdiction with no footprint is refused by the system. (7) A Swahili voice call produces zero AI resolution attempts until the self-hosted voice is promoted, and after promotion the tier change is announced and audited.
- **Must already exist.** S31, S45, S47. GPU capacity in-country, which is a procurement lead-time item.
- **Next sprint depends upon.** S49's outbound AI conversations; S58's load campaign includes the voice profile.

---

#### S49 — `svc-campaign` and outbound

**Workstream** CHAN · **Stage** 4 · **Phase** P17 · **Duration** 4 weeks · **Pod** 2 · **Critical path** No — **BUILD LATER candidate per Part XIV §14.7 item 1** (trigger: the first signed customer with a contracted outbound programme, or the second lost deal citing outbound)
**Read first:** Part 0 §0.5 (the **customer-facing sends ruling** — bulk and campaign here, single transactional sends in `svc-notify`), §0.11 (`svc-campaign` 99.5%, pacing decision p95 < 100 ms, **100% consent and quiet-hour gate evaluation**), §0.15 R2; Part VI for dialler modes.
- **Objective.** Deliver outbound as a distinct buying centre with distinct compliance exposure, with consent and quiet hours evaluated on **every** attempt and abandonment held inside the configured limit.
- **Features delivered.** Campaign definition; contact lists with de-duplication and suppression; pacing and dialler modes (preview, progressive, predictive); attempt strategies with retry rules; answering-machine detection; consent and quiet-hour gating; proactive messaging sends; and campaign reporting.
- **Components to build.** `svc-campaign` with campaign and list management, a pacing governor with abandonment control, the three dialler modes, attempt strategy with per-contact retry and cooling rules, answering-machine detection, and gate evaluation on every attempt against `svc-customer`'s consent record interpreted by `svc-compliance`'s policy — a **read-only evaluator** that is refused or permitted, never its own authority. Proactive messaging sends through `gw-channel`.
- **Dependencies.** `S35 {the notify boundary — a single send is not a campaign}`, `S40 {consent policy and quiet hours}`, `S44 {outbound voice}`.
- **Database work.** `campaign`, `campaign_list`, `campaign_contact` (**time-partitioned per §0.3**), `attempt`, `pacing_decision`, `amd_result`, `suppression_check`. Every attempt records its gate evaluation, because a POPIA fine reaches R10m with imprisonment for repeat offenders and an unexplainable attempt is indefensible.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/campaigns` | Define a campaign with mode, pacing and window |
| POST | `/v1/campaigns/{id}/lists` | Attach a contact list with de-duplication and suppression applied |
| POST | `/v1/campaigns/{id}/start`, `/pause`, `/stop` | Lifecycle control |
| GET | `/v1/campaigns/{id}/pacing` | Live pacing state, abandonment rate and headroom |
| GET | `/v1/campaigns/{id}/attempts` | Attempts with gate evaluations and outcomes |
| POST | `/v1/campaigns/{id}/preview-next` | Preview-mode next contact for an agent |

- **Frontend work.** In `web-admin`: campaign builder, list upload with validation, pacing controls and abandonment display. In `web-agent`: preview-mode contact card with accept and skip, and a visible reason when a contact is skipped by a gate.
- **AI work.** Optional AI-led outbound reuses S48's voice agent under the same disclosure and tier rules; nothing new is generated. Predictive pacing is a statistical model, and it is deliberately conservative because abandonment is a regulated number.
- **Infrastructure work.** Pacing decisions inside 100 ms; per-tenant concurrency caps shared with `svc-telephony`'s fraud caps; campaign execution on the MVP queue with the Temporal path recorded.
- **Testing requirements.** **Unit**: pacing arithmetic; abandonment computation; retry and cooling rules. **Integration**: 100% gate evaluation asserted — an attempt with no gate record is a test failure; a quiet-hour boundary crossing mid-campaign pausing correctly. **Load**: pacing decision p95 < 100 ms at reference list size; abandonment held within the configured limit under a synthetic answer-rate distribution. **E2E journey** (voice group): "outbound campaign attempt → AMD → connect → disposition".
- **Security requirements.** Part XII §12.12 (consent is the lawful basis for every outbound contact; the evaluation is recorded per attempt), §12.11 (a campaign is also a fraud and cost vector — per-tenant ceilings apply), §12.10 (campaign start, pacing override and list upload audited).
- **Documentation requirements.** README stating the `svc-notify` boundary and the consent evaluator's read-only role. A compliance note per jurisdiction on permitted windows and abandonment limits. Runbooks for an abandonment breach and a suppression failure.
- **Sprint-specific Definition of Done.** 100% of attempts carry a gate evaluation. Abandonment stays within the configured limit under load. Quiet hours are the single policy from §0.15 R2, not a campaign-local setting.
- **Acceptance criteria.** (1) A campaign crossing a quiet-hour boundary pauses at the boundary and resumes at the window open. (2) A contact who withdrew consent is skipped, and the skip is recorded with the consent reference. (3) Abandonment stays under the configured limit across 10,000 synthetic attempts. (4) Pacing decision p95 < 100 ms. (5) A campaign cannot be defined with a window a jurisdiction forbids. (6) A single transactional send is refused by this service and directed to `svc-notify`.
- **Must already exist.** S35, S40, S44.
- **Next sprint depends upon.** Nothing structurally. S58's hardening covers it.

---

### Stage 5 — Operations modules

Every sprint in this stage has a **commercial trigger**, and a theme without a trigger is a preference. These are 32+ weeks of work with no effect on the first invoice; pulling any of them forward is the most common scope error available to this team and the leading indicator that Part XVI's largest schedule accelerator is being given away.

---

#### S50 — `svc-analytics` build-out and the report engine

**Workstream** DATA · **Stage** 5 · **Duration** 6 weeks · **Pod** 2 · **Critical path** No · **Trigger:** the first Analytics Pro sale, or the first customer requiring per-organisation reporting
**Read first:** Part 0 §0.11 (`svc-analytics` 99.5% historical and **99.95% for the real-time operational seed path**; historical query p95 < 3 s; **zero reconciliation variance** and drill-through reconciling exactly with its own aggregate), §0.3 (the **100-customer SigNoz separation trigger**), §0.7 (`akili.analytics.restatement.published`, `akili.analytics.backfill.completed`); Part XI in full.
- **Objective.** Turn the metric registry and ingest spine into a product: the full metric set, a report engine, scheduled exports, per-organisation reporting for BPO end-clients, and a custom report builder — with reconciliation still absolute, because a wrong number is worse than a missing number.
- **Features delivered.** The full metric set across every domain; a report engine with saved and scheduled reports; exports (CSV, PDF, API); per-organisation dashboards for BPO end-clients; a custom report builder; drill-through everywhere; and an audited restatement path.
- **Components to build.** The report engine over the metric registry with dimension and filter composition; scheduled exports with delivery through `svc-notify` and `svc-integration`; per-organisation scoping so a BPO's end-client sees only its own data; the custom report builder constrained to registered metrics and dimensions (a builder that permits arbitrary SQL becomes an unreconcilable surface); embedded analytics for end-clients per the Part XIV §14.7 item 9 trigger; the restatement path emitting `akili.analytics.restatement.published`; and backfill emitting `akili.analytics.backfill.completed`.
- **Dependencies.** `S10 {ingest, registry, reconciliation}`, `S37 {the case metric set as the pattern}`.
- **Database work.** ClickHouse aggregate and dimension expansion across the voice, AI, WFM-input and billing domains; materialised views where the query pattern justifies them; the SigNoz separation executed or scheduled against the 100-customer trigger; retention and archival tiers per metric family.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/reports` | Define a report over registered metrics and dimensions |
| POST | `/v1/reports/{id}/run` | Execute with parameters, returning results and the definitions used |
| POST | `/v1/reports/{id}/schedule` | Schedule with a delivery target and format |
| GET | `/v1/reports/{id}/drill-through` | Row-level detail reconciling exactly with the aggregate |
| POST | `/v1/exports` | Request an export, signed and expiring |
| GET | `/v1/dashboards/organization/{id}` | Per-organisation dashboard payload |
| POST | `/v1/restatements` | Raise an audited restatement for a closed period |

- **Frontend work.** In `web-supervisor` and `web-admin`: the report library, the custom report builder, scheduled-report management, export history, and per-organisation dashboards. Every figure carries its definition and its time basis, and every aggregate is drillable.
- **AI work.** None generated. Natural-language report authoring is explicitly out of scope: a metric a customer cannot reconcile is worse than a metric they must define.
- **Infrastructure work.** Query concurrency limits per tenant to prevent a noisy neighbour on a shared OLAP engine; the ClickHouse replica (obligated in S10) in place; separation of SigNoz onto its own cluster at the trigger.
- **Testing requirements.** **Integration**: drill-through row counts matching aggregates exactly across every report; a restatement producing a corrected figure with the prior figure preserved and the restatement announced. **Load**: historical query p95 < 3 s at reference data volume with concurrent report execution; real-time seed path holding its 99.95% class while historical queries run — the specific interference the shared engine creates. **Reconciliation**: nightly zero-variance maintained across the expanded metric set.
- **Security requirements.** Part XII §12.4 (per-organisation scoping in the query, not the presentation layer), §12.9 (exports respect field-level permissions and are audited), §12.3 (report definitions are shareable but execution is always evaluated with the caller's permissions, never the author's).
- **Documentation requirements.** The published metric dictionary extended to every domain — a customer-facing artefact. A runbook for a reconciliation variance and for a slow report. A note on why the builder is constrained.
- **Sprint-specific Definition of Done.** Every metric has a published definition, grain, time basis and inclusion rules. Drill-through reconciles exactly. Historical query p95 < 3 s. The real-time class is unaffected by historical load.
- **Acceptance criteria.** (1) A BPO end-client's dashboard shows only its own organisation's data, verified by probe. (2) Every aggregate drills to a list whose row count matches. (3) Saturating historical queries does not breach real-time dashboard freshness. (4) A restatement corrects a closed period, preserves the prior figure and emits the restatement event. (5) A scheduled export delivers signed and expiring, and its access is audited.
- **Must already exist.** S10, S37.
- **Next sprint depends upon.** S54's forecasting inputs; S55's QA sampling frames; S56's supervisor build-out.

---

#### S51 — `svc-billing` build-out: rating, entitlements, invoicing, price books

**Workstream** DATA · **Stage** 5 · **Duration** 4 weeks · **Pod** 2 · **Critical path** No · **Trigger:** the second paying customer, or the first local-currency contract
**Read first:** Part 0 §D6 (hybrid pricing; **the resolution price is banded by channel, not global — digital $0.06–0.15, voice $0.22–0.35**; local-currency price lists), §0.11 (**zero metering loss; ledger reconciles to 100%**); Part XXI in full; Part XIV §14.3.10 (invoicing and tax are bought).
- **Objective.** Turn metering and the ledger into billing: rating with channel-banded resolution pricing, entitlements, subscriptions, multi-currency price books, and invoicing through a bought provider — because the ledger's semantics could not be modelled on top of someone else's schema, but tax and invoice delivery can be.
- **Features delivered.** Price books in ZAR, KES, NGN, EGP, MAD, GHS and USD; plans with platform fee, per-resolution bands and consumption pass-through; entitlement enforcement; subscription lifecycle; invoice generation with a reconcilable ledger appendix; and dunning through the bought provider.
- **Components to build.** The rating engine applying channel-banded resolution prices and consumption pass-through with visible cost transparency; entitlement definitions consumed by every service through `svc-config`; subscription lifecycle with proration; multi-currency price books with an explicit FX policy (rates fixed at invoice date and recorded, never re-derived); invoice assembly with the ledger as its appendix; and an integration to the bought invoicing and tax provider — the boundary being that we own the ledger and the rating, they own the document, the tax calculation and the payment collection.
- **Dependencies.** `S32 {metering and the Resolution Ledger}`.
- **Database work.** `price_book`, `price_book_entry` (per currency, per channel band), `plan`, `entitlement`, `subscription`, `subscription_item`, `invoice`, `invoice_line`, `fx_rate_snapshot`, `payment_reference`. Invoice lines reference ledger lines, never restate them, so the invoice and the ledger cannot diverge.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/price-books` | Define a price book with currency and channel bands |
| POST | `/v1/subscriptions` | Create or amend a subscription with proration |
| GET | `/v1/entitlements/{tenant_id}` | Effective entitlements, consumed by capability gating |
| POST | `/v1/invoices/generate` | Generate an invoice for a period with its ledger appendix |
| GET | `/v1/invoices/{id}` | Invoice with lines, ledger references and cost transparency |
| POST | `/v1/invoices/{id}/dispute` | Raise a dispute, linking to ledger disputes |
| GET | `/v1/rating/preview` | Preview the charge for a period before invoicing |

- **Frontend work.** In `web-admin`: plan and price-book administration, subscription view, invoice history with drill-through to ledger lines, entitlement display, and a cost-transparency panel showing consumption pass-through. A customer must be able to answer "why is this the number" without asking us.
- **AI work.** None.
- **Infrastructure work.** The bought provider integrated through `svc-integration`'s credential brokerage; FX snapshots taken and retained; invoice generation idempotent per period per tenant.
- **Testing requirements.** **Unit**: rating across every band, currency and proration case — a mutation-tested module per §18.2.1. **Integration**: invoice lines reconciling to ledger lines exactly; a ledger dispute suspending the corresponding invoice line; re-running generation for a period producing no duplicate. **Reconciliation**: 14 consecutive days of 100% ledger reconciliation, which Part XVIII §18.13.5 requires before Production Entry and which therefore starts here.
- **Security requirements.** Part XII §12.10 (every price-book change, subscription amendment and invoice adjustment audited), §12.3 (rating and adjustment authority separated from read), §12.6 (payment-provider credentials), and no card data touches our systems — the provider owns it, which is itself a descoping decision.
- **Documentation requirements.** A customer-facing billing explainer covering the resolution classes, the channel bands and the dispute path. A runbook for an invoice dispute and for an FX anomaly.
- **Sprint-specific Definition of Done.** Invoice lines reconcile to ledger lines with zero variance. A channel-banded price applies correctly to digital and voice resolutions. FX is snapshotted and recorded. Re-generation is idempotent.
- **Acceptance criteria.** (1) A month with 1,000 digital and 200 voice resolutions rates at the correct band prices in the tenant's currency. (2) An invoice's ledger appendix drills to every constituent conversation. (3) A disputed ledger line suspends its invoice line and the invoice states it. (4) Re-running generation for a closed period produces no duplicate. (5) Fourteen consecutive days of 100% reconciliation are recorded.
- **Must already exist.** S32.
- **Next sprint depends upon.** S58's Production Entry evidence includes this sprint's 14-day reconciliation.

---

#### S52 — `svc-compliance` build-out

**Workstream** SEC · **Stage** 5 · **Duration** 6 weeks · **Pod** 2 · **Critical path** No · **Trigger:** an EU end-client vendor review, a regulator deadline, or a PCI audit — usually pulled forward by an external event
**Read first:** Part 0 §D7 (the margin is here, not in the base platform), §0.11, §0.15 R2; Part XII §12.12–§12.16 in full; Part XIV (compliance packs as configuration).
- **Objective.** Turn the compliance core into the priced product D7 describes: per-jurisdiction retention matrices, DSAR automation, breach-clock automation, SCC and TIA generation, the AI-disclosure ledger as a reportable artefact, PCI descoping evidence packs, and vertical compliance packs as configuration.
- **Features delivered.** Full retention matrix administration with per-field-group floors; automated DSAR fulfilment including anonymisation with audit survival; the evidence triad; legal hold across services; breach-clock automation with regulator-ready notification drafts; SCC and TIA generation per counterparty; a data-flow map that regenerates as the architecture changes; and vertical compliance packs installable as configuration.
- **Components to build.** Retention matrix administration and execution across every service that holds customer data, with per-field-group resolution of colliding floors; DSAR orchestration fanning out to every owning service and assembling a verifiable export or executing anonymisation that survives audit; legal hold propagation; the breach-clock engine with jurisdiction-parameterised deadlines and drafted notifications; SCC and TIA generation parameterised by counterparty jurisdiction and transfer purpose; the data-flow map generated from service metadata rather than hand-drawn, so it cannot go stale; and vertical packs bundling queues, fields, workflows, prompts, knowledge templates and compliance rules as **configuration, never code**.
- **Dependencies.** `S40 {compliance core}`. Practically also every service that holds customer data, since DSAR and retention fan out to all of them.
- **Database work.** Expansion of the S40 entities: `retention_matrix_version`, `dsar_task` per owning service, `anonymisation_record`, `evidence_bundle`, `breach_notification_draft`, `compliance_pack`, `pack_installation`. Anonymisation records must prove what was anonymised without retaining what was removed — a design constraint worth stating because the naive implementation defeats the purpose.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/retention-matrices` | Author a matrix version per jurisdiction and entity |
| GET | `/v1/retention/due` | Actions due, with per-service fan-out state |
| POST | `/v1/dsar/{id}/execute` | Execute across every owning service, assembling an export or anonymising |
| GET | `/v1/dsar/{id}/evidence` | The evidence triad for the request |
| POST | `/v1/legal-holds` | Place a hold that propagates and blocks purge |
| POST | `/v1/breaches/{id}/notification-draft` | Generate a jurisdiction-correct notification draft |
| POST | `/v1/artifacts/tia` | Generate a transfer impact assessment for a counterparty |
| GET | `/v1/compliance-packs` | Available vertical packs with their rule sets |
| POST | `/v1/compliance-packs/{id}/install` | Install a pack for a tenant as configuration |

- **Frontend work.** In `web-admin`: the compliance workspace — retention matrix editor, DSAR queue with per-service progress, legal holds, breach dashboard with live clocks, artefact generation, pack installation, and the data-flow map. This is the surface a DPO or a bank's vendor reviewer is shown, and its quality is a sales asset.
- **AI work.** Notification and TIA drafting uses registered, versioned prompts with a **human approval gate that cannot be bypassed** — a regulator notification is a Tier 4 decision in substance, and the AI drafts, never files.
- **Infrastructure work.** Retention execution scheduled with due-date monitoring and a 24-hour execution SLO; DSAR fan-out with per-service timeouts and a partial-completion state that is visible rather than silently incomplete.
- **Testing requirements.** **Integration**: DSAR across every owning service on a seeded customer with data in every domain, asserting completeness; anonymisation leaving audit intact; retention executing exactly the due field groups with three colliding floors; legal hold blocking a purge and releasing correctly. **Compliance tests** from Annex A in full. **E2E journeys** (platform group): DSAR and retention journeys re-run at full breadth.
- **Security requirements.** All of Part XII §12.12–§12.16. Specifically: §12.13 (GDPR and the AI Act — no African country has EU adequacy, so SCCs plus a TIA are mandatory on every EU-facing engagement), §12.16 (the certification roadmap's evidence is produced here, not assembled in a panic during an audit).
- **Documentation requirements.** The full compliance evidence pack per jurisdiction. A DPO handbook for the workspace. Runbooks for a DSAR that cannot complete, a retention failure and a breach.
- **Sprint-specific Definition of Done.** A DSAR completes across every service that holds customer data. Retention executes within 24 hours of due date. Breach clocks are correct per jurisdiction. The data-flow map regenerates from service metadata. Packs install as configuration with no deployment.
- **Acceptance criteria.** (1) A DSAR on a customer with data in twelve services produces a complete, verifiable export within the statutory window. (2) An anonymisation leaves the audit trail intact and provable while removing the personal data. (3) A retention run on a case with three colliding floors deletes exactly the due groups. (4) A simulated Zimbabwean breach produces a 24-hour clock and a jurisdiction-correct draft; a Nigerian one produces 72 hours. (5) Installing a vertical pack configures queues, fields, workflows and prompts with no deployment. (6) The data-flow map reflects a newly added service without manual editing.
- **Must already exist.** S40.
- **Next sprint depends upon.** S58's Production Entry evidence; every enterprise contract.

---

#### S53 — `svc-integration`

**Workstream** OPS · **Stage** 5 · **Duration** 4 weeks · **Pod** 2 · **Critical path** No · **Trigger:** the second customer requiring a CRM or core-system integration
**Read first:** Part 0 §0.11 (`svc-integration` 99.5%, webhook dispatch p95 < 2 s, **signed delivery 100%, replayable for 7 days**), §0.5; Part XIV (integration marketplace is V1 and design-partner-specific integrations are professional services, not product).
- **Objective.** Build the integration hub so that customer-specific connectivity is configuration and credential brokerage rather than bespoke code carried by a team of five for three years.
- **Features delivered.** A connector registry; credential brokerage with rotation; outbound webhooks with signed delivery, retry and 7-day replay; inbound API keys with scoped access; field mapping; sync scheduling; and error surfacing to the customer rather than to us.
- **Components to build.** `svc-integration` with the connector registry (type, capability, auth mode, configuration schema), credential brokerage storing only references and delegating to the secret store, webhook dispatch with HMAC signing, exponential retry, dead-lettering and a 7-day replay window, a field-mapping engine between our contracts and a target schema, sync scheduling with watermarking, and an error console the customer can read. The CRM federation adapters that `svc-customer` declared as a port in S11 land here.
- **Dependencies.** `S08 {config, audit}`, `S11 {the federation port to satisfy}`.
- **Database work.** `connector`, `connector_instance`, `credential_reference`, `webhook_subscription`, `webhook_delivery` (**time-partitioned**, with signature, attempt history and replay state), `field_mapping`, `sync_run` with watermarks, `integration_error`.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| GET | `/v1/connectors` | Registry with capabilities and configuration schemas |
| POST | `/v1/connector-instances` | Configure an instance with brokered credentials |
| POST | `/v1/webhooks/subscriptions` | Subscribe to event types with a signing secret |
| GET | `/v1/webhooks/deliveries` | Delivery history with signatures and attempt detail |
| POST | `/v1/webhooks/deliveries/{id}/replay` | Replay inside the 7-day window |
| POST | `/v1/field-mappings` | Define a mapping between our contract and a target schema |
| POST | `/v1/syncs/{id}/run` | Trigger a sync, returning a watermark |
| GET | `/v1/integration-errors` | Customer-readable errors with remediation hints |

- **Frontend work.** In `web-admin`: connector catalogue, instance configuration, webhook subscriptions with delivery logs and replay, field-mapping editor, sync schedules and the error console. The error console matters commercially: an integration failure a customer can diagnose is a support ticket avoided.
- **AI work.** None.
- **Infrastructure work.** Dispatch workers with per-subscription rate limits; signing keys per subscription in the secret store; replay storage bounded at 7 days.
- **Testing requirements.** **Integration**: signed delivery verified by an independent verifier; retry to the terminal state; replay producing an identical signed payload; a slow endpoint not blocking other subscriptions. **Contract**: every event type available for subscription is schema-validated at dispatch. **Load**: dispatch p95 < 2 s at reference subscription count.
- **Security requirements.** Part XII §12.6 (credential brokerage — we hold references, not secrets, and rotation is supported), §12.7 (outbound requests are egress-controlled and cannot be used as an SSRF pivot — asserted by test against internal address ranges), §12.10 (credential creation, rotation and replay audited), §12.4 (a subscription cannot receive another tenant's events).
- **Documentation requirements.** A developer-facing webhook and API guide with signature verification examples in two languages. A runbook for delivery failures and credential expiry.
- **Sprint-specific Definition of Done.** 100% of deliveries are signed and independently verifiable. Replay works for 7 days and reproduces the payload exactly. An SSRF attempt to an internal address is refused.
- **Acceptance criteria.** (1) A subscriber verifies every delivery signature with the published algorithm. (2) A subscriber offline for 6 hours receives every event on recovery, in order, once. (3) A replay 6 days later reproduces the payload byte-for-byte; at 8 days it is refused. (4) A webhook URL pointing at an internal address is refused at configuration time. (5) A rotated credential takes effect with no delivery loss.
- **Must already exist.** S08, S11.
- **Next sprint depends upon.** S50's export delivery; every customer integration thereafter.

---

#### S54 — `svc-wfm` (incl. A-T12)

**Workstream** OPS · **Stage** 5 · **Phase** P19 · **Duration** 8 weeks · **Pod** 2 · **Critical path** No · **Trigger:** the first capacity-planning crisis at a 250+ seat account
**Read first:** Part 0 §0.2 principle 7 (WFM is on the wedge list deliberately — and the **solver, the labour-law content and HRIS/payroll are buy or integrate**), §0.11 (`svc-wfm` 99.5% and **never synchronous in a 99.99% path**; **WAPE < 15% at interval grain**, MAPE < 15% at daily grain for queues averaging ≥ 50 contacts/day, |bias| < 3%); Part IX in full; Annex A §A.26 T12; Part XIV §14.3.9.
- **Objective.** Deliver forecasting, staffing, scheduling, adherence and intraday, including the **deferred-work** stream that ticketing produces — and never mix deferred and real-time streams in one forecast, because they have different arrival, patience and drain dynamics.
- **Features delivered.** Erlang C **and** Erlang A with per-queue patience estimated from the tenant's own abandonment-versus-wait curve rather than a global constant; staffing requirements; schedules with shifts, breaks and leave; adherence and shrinkage; intraday re-forecasting; the deferred-work backlog-drain model; shift-aware assignment suppression near shift end; and schedule data feeding breach prediction.
- **Components to build.** `svc-wfm` with historical aggregation from `svc-analytics`; forecasting at interval and daily grain; Erlang C and A with estimated patience; the **backlog-drain staffing model** for deferred work alongside the real-time model; a **heuristic scheduler with constraint checkers and feasibility explainers** — the CP-SAT optimiser is bought and deferred per Part XIV §14.7 item 4, and the heuristic is retained forever as fallback and warm start; adherence computed from `svc-presence`'s contiguous timeline; shrinkage tracking within the 30–35% band with a 32.5% default; intraday re-forecast; and **schedule publication caching into `svc-routing` and `svc-presence`** so a 99.5% service never sits in a 99.99% path. Ticket arrival streams tagged deferred by interval, category, channel, language, priority and organisation; deferred AHT; backlog level and ageing profile.
- **Dependencies.** `S14 {contiguous agent-state timelines — at least one quarter of history, which is why this is a Stage 5 sprint and not an earlier one}`, `S37 {ticket arrival and backlog metrics}`, `S50 {the metric set}`.
- **Database work.** `forecast`, `forecast_version`, `staffing_requirement`, `schedule`, `shift`, `break`, `leave_request`, `adherence_record` (**time-partitioned per §0.3**), `shrinkage_component`, `patience_curve` per queue, `backlog_profile`. Forecasts are versioned and published; a published forecast is immutable so that variance analysis compares like with like.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/forecasts` | Produce a forecast for queues and a horizon, at interval and daily grain |
| POST | `/v1/forecasts/{id}/publish` | Publish, emitting the forecast event and caching downstream |
| GET | `/v1/forecasts/{id}/accuracy` | WAPE, MAPE where valid, and bias against actuals |
| POST | `/v1/staffing-requirements` | Compute requirements with Erlang C and A and estimated patience |
| POST | `/v1/schedules` | Generate a schedule with the heuristic scheduler and feasibility explanations |
| POST | `/v1/schedules/{id}/publish` | Publish, caching into routing and presence |
| GET | `/v1/adherence` | Adherence and shrinkage by agent, team and interval |
| POST | `/v1/intraday/reforecast` | Re-forecast a queue-day or a site intraday |
| GET | `/v1/backlog/drain-plan` | Deferred-work drain plan for a backlog and target |

- **Frontend work.** In `web-admin` and `web-supervisor`: forecast view with accuracy, staffing requirements, schedule editor with feasibility explanations, adherence board, shrinkage view, intraday re-forecast, and the backlog drain plan. Feasibility **explanations** matter more than optimality: a planner who cannot see why a schedule is infeasible will not trust it.
- **AI work.** Forecasting is statistical, not generative, and deliberately so — a forecast a planner cannot interrogate is not usable. Breach prediction (Annex A T12) is a calibrated model with a reported Brier score and lead-time distribution, and it is advisory until calibrated.
- **Infrastructure work.** Nightly full refresh under 4 hours; interactive queue-day re-forecast under 20 s; site intraday under 60 s. Schedules cached on publication and valid until superseded, so a WFM outage never affects routing.
- **Testing requirements.** **Unit**: Erlang C and A implementations against published reference values; patience estimation; shrinkage arithmetic; the backlog-drain model. **Integration**: schedule publication caching into routing and presence, with WFM then killed and routing unaffected. **Accuracy tests**: WAPE < 15% at interval grain and MAPE < 15% at daily grain for queues averaging ≥ 50 contacts/day on a held-out historical period — with MAPE explicitly **not** applied at interval grain, since it is unbounded as actuals approach zero. **Load**: the three refresh budgets.
- **Security requirements.** Part XII §12.9 (adherence and schedule data are employee personal data with their own retention and access rules — an agent may see their own adherence, a team lead their team's), §12.3 (leave and schedule approval permissions), §12.10 (schedule publication and adherence exception overrides audited).
- **Documentation requirements.** README stating the calibration defaults — AHT 4–7 min, FCR 70–85%, abandonment 2–5%, ASA ~28 s, **occupancy target 78% with a hard-cap warning at 85%**, shrinkage 32.5% within a 30–35% band — and why the occupancy target is 78%: teams targeting 78% retain agents roughly 20% longer than those targeting 85%, in a market running 30%+ annual attrition. A planner's guide. Runbooks for a forecast miss and a schedule publication failure.
- **Sprint-specific Definition of Done.** Accuracy thresholds met on held-out history. Deferred and real-time streams are never mixed in a forecast, asserted by test. Schedules are cached downstream and a WFM outage does not affect routing. The occupancy hard-cap warning fires at 85%.
- **Acceptance criteria.** (1) WAPE < 15% at interval grain and |bias| < 3% on a held-out quarter. (2) A forecast that mixes deferred and real-time arrivals is refused by validation. (3) Killing `svc-wfm` after publication leaves routing and presence fully functional. (4) An infeasible schedule returns a named, human-readable reason. (5) A backlog drain plan for a 60,000-case backlog produces a staffing profile that, replayed against actuals, drains within the stated horizon. (6) Setting an occupancy target above 85% produces a warning that is recorded.
- **Must already exist.** S14 with at least a quarter of contiguous timeline history, S37, S50.
- **Next sprint depends upon.** S55 uses handling time and QA-adjusted throughput; S56 renders the planning surfaces.

---

#### S55 — `svc-qa` (incl. A-T11) and `svc-gamification`

**Workstream** OPS · **Stage** 5 · **Phase** P20 · **Duration** 8 weeks · **Pod** 2 · **Critical path** No · **Trigger:** the first QA audit finding; gamification at 500 seats on one tenant or a BPO naming it in a tender
**Read first:** Part 0 §0.11 (`svc-qa` AI evaluation < 90 s per interaction, **Cohen's κ > 0.7 per question, per language**; `svc-gamification` ledger reconciles to 100%, **reversals only, never deletions**), §0.9 (AI evaluation is **advisory only at T3**), §0.15 R4 (the three gamification rules); Part X in full; Annex A §A.18 and §A.26 T11.
- **Objective.** Deliver quality management whose AI scorer has a measured agreement with humans — because shipping an unmeasured scorer is worse than no scorer, since it produces disciplinary decisions — and gamification whose rules cannot create customer harm.
- **Features delivered.** Scorecards; sampling frames including a higher sampling rate for AI-resolved cases; AI-assisted and human evaluation; calibration with κ reporting and automatic demotion to advisory; appeals; coaching plans; the eight ticket-specific QA dimensions; the reopen-rate guardrail that disables autonomous resolution for affected intents; and a points ledger with badges, leaderboards and challenges under the R4 guardrails.
- **Components to build.** `svc-qa` with scorecard definitions, sampling frames from interaction and ticket metadata, AI evaluation through registered prompts, human evaluation workflow, calibration sessions computing **Cohen's κ per question, per language**, automatic demotion of any question failing calibration to advisory, an appeals workflow, coaching plans with restricted visibility, and the **reopen-rate guardrail** that automatically disables autonomous resolution for an intent on a reopen spike. `svc-gamification` with a points ledger (append-only, **reversals only, never deletions**), badges, leaderboards, challenges, and the three R4 guardrails enforced in code: **AI agents never appear on human leaderboards**; a human who resolves a contact the AI pre-handled receives **full credit normalised for the difficulty of the residual work**; and **no rule may reference containment, deflection or escalation rate** — a validation that rejects such a rule at definition time, because rewarding an agent for not escalating converts a quality metric into a customer-harm mechanism.
- **Dependencies.** `S46 {transcripts at volume}`, `S50 {metric set}`, `S54 {handling time and throughput}`.
- **Database work.** `scorecard`, `scorecard_question`, `sampling_frame`, `evaluation`, `qa_answer` (**time-partitioned per §0.3**), `calibration_session`, `kappa_result` per question per language, `appeal`, `coaching_plan`; `points_ledger` (**time-partitioned**, append-only with reversal entries), `badge`, `badge_award`, `leaderboard_definition`, `challenge`. The points ledger reconciles to 100% and a deletion is impossible by construction, not by convention.
- **API work.**

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/scorecards` | Define a scorecard with questions, weights and modes |
| POST | `/v1/sampling-frames` | Define a frame with rates per segment, including AI-resolved uplift |
| POST | `/v1/evaluations` | Create an evaluation (AI-assisted or human) |
| POST | `/v1/evaluations/{id}/submit` | Submit scores with evidence references |
| POST | `/v1/calibrations` | Run a calibration session and compute κ per question per language |
| GET | `/v1/calibrations/kappa` | κ results with advisory-demotion state |
| POST | `/v1/appeals` | Raise and adjudicate an appeal |
| POST | `/v1/coaching-plans` | Create a plan from a failing evaluation |
| GET | `/v1/points/{agent_id}` | Points ledger with reversals visible |
| POST | `/v1/leaderboards` | Define a leaderboard, validated against the R4 prohibitions |

- **Frontend work.** In `web-supervisor`: evaluation workspace with playback and transcript, calibration view with κ, appeals queue, coaching plans, and leaderboards. In `web-agent`: an agent's own scores, appeals and points, with reversals visible — an invisible reversal destroys trust in the ledger.
- **AI work.** Evaluation prompts registered per scorecard question, with eval suites measuring agreement against human scores. **κ > 0.7 per question, per language, is a gate**, and any question below it is demoted to advisory automatically. AI evaluation is **advisory only at T3** by code, per §0.9. Evaluation completes within 90 s per interaction as a test assertion.
- **Infrastructure work.** Evaluation workers with a bounded queue; playback authorisation through `svc-recording` with every access audited.
- **Testing requirements.** **Integration**: sampling frames producing the declared rates including the AI-resolved uplift; a κ below threshold demoting a question automatically; the reopen-rate guardrail disabling an intent on a seeded reopen spike; a ledger reversal reconciling to zero net. **Unit**: the R4 validations — a leaderboard rule referencing containment is rejected; an AI agent cannot be added to a human leaderboard; residual-difficulty normalisation. **AI evaluation**: κ per question per language on a labelled set.
- **Security requirements.** Part XII §12.9 (evaluation records are employee personal data; coaching plans have restricted visibility), §12.3 (an agent may read their own evaluations and appeal them but not alter them), §12.10 (score changes, appeal outcomes and ledger reversals audited).
- **Documentation requirements.** README stating the κ gate, the T3 advisory rule and the three R4 prohibitions verbatim. A QA manager's guide. A runbook for a κ regression and for a disputed evaluation.
- **Sprint-specific Definition of Done.** κ > 0.7 per question per language, with automatic demotion where not met. AI evaluation is advisory at T3 by code. The three R4 rules are enforced by validation. The points ledger reconciles to 100% with reversals only.
- **Acceptance criteria.** (1) κ is computed and reported per question per language, and a question at κ = 0.6 is demoted to advisory automatically. (2) A T3-language interaction's AI evaluation is marked advisory regardless of confidence. (3) A leaderboard definition referencing escalation rate is rejected at definition time with a reason citing R4. (4) An AI agent cannot appear on a human leaderboard. (5) A human resolving an AI-pre-handled contact receives full credit, normalised, and the normalisation is explainable. (6) A seeded reopen spike disables autonomous resolution for the affected intent and the disablement is audited. (7) A points reversal leaves a visible entry and the ledger reconciles.
- **Must already exist.** S46, S50, S54.
- **Next sprint depends upon.** S56 renders these surfaces; S58's Gate 6 evidence includes the κ results.

---

#### S56 — `web-supervisor` and `web-admin` build-out

**Workstream** DESK · **Stage** 5 · **Duration** 6 weeks · **Pod** 2 · **Critical path** No · **Trigger:** the first 100+ seat account, or the second customer request for intraday management
**Read first:** Part 0 §0.11 (app SLOs for both); Part VIII and Part XI for the surfaces; Part IX and Part X for the WFM and QA screens.
- **Objective.** Complete the two consoles so a supervisor can run a floor and an administrator can configure everything the platform now does — because the MVP consoles from S20 cover only the configuration that existed then, and the platform has since grown eleven services.
- **Features delivered.** Supervisor: wallboards with configurable tiles, intraday management, live monitoring with barge and whisper, agent coaching, queue management, alert configuration, and the WFM and QA surfaces. Admin: the remaining configuration surfaces — AI agents and prompts, language and phrase banks, compliance, billing, integrations, telephony, campaign, gamification — plus tenant and organisation administration at BPO scale.
- **Components to build.** Configurable wallboard framework with a tile registry, so a new metric becomes a tile without a release. Intraday management reading `svc-wfm`. Live monitoring with barge and whisper through `gw-voice`, audited. Coaching surfaces from `svc-qa`. In `web-admin`: the prompt registry and eval history view (extending S28's minimal surface), the language capability and phrase-bank authoring UI deferred from S26, the compliance workspace from S52, billing administration from S51, integration administration from S53, telephony administration from S43, campaign administration from S49, and gamification administration from S55 — each as a screen over an existing contract, with **no new backend behaviour**, which is what makes a six-week app sprint feasible.
- **Dependencies.** `S50 {metric set and report engine}`, `S54 {WFM surfaces}`. Soft: `[S55] {QA surfaces}`, `[S51]`, `[S52]`, `[S53]`.
- **Database work.** None owned. Wallboard and tile configuration lives in `svc-config`.
- **API work.** No new domain endpoints. BFF read-aggregation additions per screen, each with a stated payload budget so the wallboard's 2.0 s first paint survives the added tiles.
- **Frontend work.** All of it. Roughly twenty new screens across two apps, each with the six standard states, keyboard operability and the accessibility gate. The tile registry is the load-bearing piece: without it, every new metric is a frontend release.
- **AI work.** None generated. The prompt registry view must show version, changelog, eval results and a rollback button, because §0.10.8 promises rollback is one call and an operator needs to be able to make it under pressure.
- **Infrastructure work.** RUM on both apps against their §0.11 budgets; per-tenant tile-count limits so a customer cannot build a wallboard that breaches its own freshness SLO.
- **Testing requirements.** **E2E journeys**: supervisor intraday adjustment; live monitor with barge; prompt rollback from the UI; a vertical pack installed from the UI. **Load**: wallboard first paint and tile update at the maximum permitted tile count. **Accessibility** across every new screen. **Manual exploratory**: charters on the wallboard and the compliance workspace, both novel surfaces.
- **Security requirements.** Part XII §12.3 (the administrative surface is where privilege escalation is most attractive — every screen's operations are permission-checked server-side and the negative sweep covers them), §12.10 (barge and whisper audited; prompt promotion audited), §12.4 (a BPO's organisation-scoped supervisor sees one organisation's floor).
- **Documentation requirements.** Complete administrator and supervisor guides. A tile-authoring note for the registry.
- **Sprint-specific Definition of Done.** A new metric becomes a wallboard tile with no frontend release. Every configuration surface for every shipped service exists. Both apps hold their §0.11 budgets at maximum permitted density.
- **Acceptance criteria.** (1) Registering a metric makes it available as a tile without a deployment. (2) A supervisor performs an intraday staffing adjustment and the change is reflected in routing behaviour. (3) A prompt rollback executed from the UI takes effect on the next request. (4) Wallboard first paint p95 < 2.0 s at the maximum tile count. (5) Every new admin operation appears in the negative authorisation sweep with zero unauthorised successes. (6) An organisation-scoped supervisor cannot view another organisation's floor.
- **Must already exist.** S50, S54.
- **Next sprint depends upon.** Nothing structurally.

---

#### S57 — `web-portal` (incl. A-T13)

**Workstream** DESK · **Stage** 5 · **Duration** 4 weeks · **Pod** 2 · **Critical path** No · **Trigger:** the first customer requiring end-customer ticket visibility (Part XIV §14.7 item 10)
**Read first:** Annex A §A.16 in full, especially **§A.16.3 what must not be exposed**, and §A.26 T13; Part 0 §0.11 (`web-portal` 99.9%, page interactive p95 < 2.0 s **on a 3G profile**, **no internal data ever rendered**); Part XII §12.2 and §12.9.
- **Objective.** Give end customers a self-service surface that cannot leak anything internal — the negative requirement is the sprint's substance, and a penetration test must find no exposure of internal notes, AI reasoning, SLA internals, other customers' data or other organisations' cases.
- **Features delivered.** Create, view, reply, upload, status and expected-response window, close, reopen, CSAT, and knowledge self-service. Magic-link authentication, SSO via Keycloak, existing-account federation, and step-up authentication before any sensitive field renders.
- **Components to build.** `apps/web-portal` with the case surfaces, a customer-visible timeline filtered **server-side** by requesting identity — including correct filtering of a merged case's timeline, which is the subtlest exposure in the whole feature — magic links that are single-use, short-TTL and rate-limited, SSO and federation, step-up authentication enforced **before** any P3 or financial field renders, full localisation including right-to-left, notification preferences, and knowledge self-service reading only the customer-visible scope from `svc-knowledge`. Deflection measured with the **72-hour signal**, not by ticket absence — because absence of a ticket is not evidence of a resolved question.
- **Dependencies.** `S30 {customer-visible knowledge scope}`, `S35 {notifications}`, `S36 {merge semantics the timeline filter must respect}`.
- **Database work.** `portal_identity`, `magic_link` (single-use, hashed, TTL), `portal_session`, `csat_response`, `deflection_signal`. No case data is duplicated; the portal reads through `svc-ticket` with a customer-scoped principal.
- **API work.** A separate public API surface, deliberately distinct from the internal one so an internal field cannot leak by contract drift:

| Method | Path | Purpose |
|---|---|---|
| POST | `/public/v1/portal/magic-link` | Request a magic link, rate-limited |
| POST | `/public/v1/portal/session` | Exchange a magic link or SSO assertion for a session |
| POST | `/public/v1/portal/step-up` | Step-up authentication before sensitive fields |
| GET | `/public/v1/portal/cases` | The requester's own cases only |
| GET | `/public/v1/portal/cases/{id}` | Customer-visible case view with a filtered timeline |
| POST | `/public/v1/portal/cases` | Create a case |
| POST | `/public/v1/portal/cases/{id}/replies` | Reply, with attachment upload |
| POST | `/public/v1/portal/cases/{id}/close`, `/reopen` | Close or reopen |
| POST | `/public/v1/portal/csat` | Submit CSAT |
| GET | `/public/v1/portal/knowledge` | Customer-visible knowledge search |

- **Frontend work.** All of it: case list, case detail with filtered timeline, create, reply, upload, close, reopen, CSAT, knowledge search and article view, notification preferences, and the authentication flows. Performance budget for a **3G profile**, which is the binding constraint. Full localisation. Accessibility gate.
- **AI work.** None customer-facing beyond knowledge search, which returns cited articles and never a generated answer in this sprint — a generated answer on an unauthenticated surface is an entirely different risk posture and needs its own sprint.
- **Infrastructure work.** Separate public ingress with its own rate limits and WAF rules; magic-link email delivery through `svc-notify`; the portal's own error budget.
- **Testing requirements.** **Security**: a penetration test scoped specifically at this surface, with the §A.16.3 exposure list as its checklist. **Integration**: merged-case timeline filtering per requesting identity; step-up enforced before any sensitive field; magic-link single-use and TTL. **E2E journey** (case group): "portal create → reply → resolve → reopen" on a throttled 3G profile. **Load**: page interactive p95 < 2.0 s on 3G.
- **Security requirements.** Part XII §12.2 (magic links single-use, short-TTL, rate-limited; step-up before sensitive data), §12.9 (the §A.16.3 not-exposed list enforced **server-side**, never by the UI), §12.4 (an end customer of organisation A cannot enumerate organisation B; a requester cannot see another requester's case even within one organisation), §12.7 (public ingress hardening and abuse controls).
- **Documentation requirements.** A customer-facing portal guide. A security note documenting the exposure controls, which will be requested in every vendor review. A runbook for magic links not arriving.
- **Sprint-specific Definition of Done.** A penetration test finds no exposure of internal notes, AI reasoning, SLA internals, other customers' data or other organisations' cases. Magic links are single-use, short-TTL and rate-limited. Step-up is enforced before any P3 or financial field renders. Deflection is measured with the 72-hour signal.
- **Acceptance criteria.** (1) The API response body for a case contains no internal note, no AI reasoning, no SLA internal and no other party's data — asserted on the body, not the rendering. (2) A merged case's timeline shows only the events the requesting identity is entitled to. (3) A magic link used twice is refused; used after its TTL, refused; requested 20 times in a minute, rate-limited. (4) A financial field does not render until step-up completes. (5) Page interactive p95 < 2.0 s on a 3G profile. (6) A deflection is counted only when no contact follows within 72 hours.
- **Must already exist.** S30, S35, S36.
- **Next sprint depends upon.** S58's hardening covers the portal surface.

---

### Stage 6 — Hardening and launch

Two sprints, no new features, and the only two sprints whose output is entirely evidence. Part XVIII §18.13.5 requires **production-cell** evidence for chaos, DR and reconciliation: staging evidence is not accepted.

---

#### S58 — Production hardening campaign (incl. A-T14)

**Workstream** HRD · **Stage** 6 · **Phase** P18 · **Duration** 6 weeks · **Pod** 3 · **Critical path** Yes
**Read first:** Annex A §A.22 (twenty failure modes) and §A.26 T14; Part XVIII §18.9 (load), §18.10 (chaos), §18.8 (multilingual), §18.5 (AI evals), §18.13.5 (Gate 5) and §18.13.6 (Gate 6); Part 0 §0.11 in full.
- **Objective.** Prove the whole platform operable, scalable and defensible under load, failure and multilingual traffic — and close out the domain-specific hardening Annex A T14 requires.
- **Features delivered.** No new user features. Delivered: failure-mode coverage with runbooks, archival tiers with restore, per-tenant rate limits and budgets, noisy-neighbour dashboards, the Typesense migration, the materialised timeline projection, and complete SLO alerting with error-budget policy across every service.
- **Components to build.** Failure-mode coverage for all twenty rows of Annex A §A.22 with a detection signal, an alert and a runbook each. Archival tiers with restore and an indexed cold manifest. Field-group retention execution at scale. Per-tenant rate limits, budgets and noisy-neighbour dashboards. The **Typesense migration** for agent-facing search per domain service, using `packages/search` conventions, with **no shared index** — each domain owns its collection and cross-domain search remains a federated BFF query. The **materialised timeline projection** for `svc-ticket`. SLO recording rules and error-budget policy for every service in §0.11, with the freeze rule active: exhausting 100% of an error budget freezes feature deployment for that service.
- **Dependencies.** `S49 {the last Stage 4 surface}`, `S52 {compliance build-out}`, `S55 {QA and gamification}`. In practice, the whole platform.
- **Database work.** Archival tier movement with an indexed cold manifest and a proven restore; partition maintenance verified across every partitioned table; index review under production-shaped data volumes; the materialised timeline projection with a rebuild path.
- **API work.** No new endpoints. Every published contract is exercised at full breadth under load, and any contract whose behaviour under load differs from its documentation is a defect fixed here.
- **Frontend work.** No new screens. Every app is load-tested at its §0.11 budget with the real browser matrix, and the noisy-neighbour and error-budget dashboards land in `web-admin`.
- **AI work.** The full eval battery re-run on sealed sets across every capability and every offered language, with per-language thresholds and the §18.8 multilingual matrix. Native-speaker review re-run for any language added since S41. Cost per interaction re-measured against the Part XX budget at production volumes, because unit cost at scale is a different number from unit cost in staging.
- **Infrastructure work.** Load at and beyond the reference cell profile including the voice profile; an 8-hour soak with p99 drift ≤ 10%; the full chaos catalogue executed **in the production cell** in a declared window with automatic abort; capacity-planning outputs per §18.9.4; the ClickHouse replica in place; SigNoz separated if the customer count has crossed 100.
- **Testing requirements.** Everything in Part XVIII at full breadth, plus Annex A §A.25's load rows: a 200,000-item backlog assignment with bounded runtime, bounded notification volume, idempotency on re-run and no agent starvation; an incident spike at 15× mean arrival for 10 minutes; sustained write load at V1 peak with a 60,000-case open backlog. Chaos confirming ticket creation and agent work survive the independent loss of `svc-routing`, `svc-ai-orchestrator`, `gw-llm`, NATS and object storage.
- **Security requirements.** A second external penetration test covering the surfaces added since S40 — voice, portal, integrations, campaign. DAST across every public surface. The negative authorisation sweep re-run across the now-complete endpoint set with zero successes. Part XII §12.15 (security operations: detection, response and the on-call path) proven, not documented.
- **Documentation requirements.** A runbook for every one of the twenty Annex A failure modes plus every §0.11 service. The capacity model. The error-budget policy with its freeze mechanics. The Gate 5 and Gate 6 evidence packages.
- **Sprint-specific Definition of Done.** Every Annex A §A.22 row has a detection signal, an alert and a runbook. All §0.11 SLOs are met under load. Chaos confirms ticket creation and agent work survive every independent dependency loss. A case is restored from the cold tier and the restoration is audited. Error-budget policy is active.
- **Acceptance criteria.** (1) Load at 100% of the reference profile including voice, with every SLO held. (2) An 8-hour soak with p99 drift ≤ 10% and flat resource curves. (3) A 200,000-item backlog assignment completes in its window, is idempotent on re-run and starves no agent. (4) A 15× incident spike for 10 minutes is absorbed without breaching write latency. (5) Independent loss of routing, AI, `gw-llm`, NATS and object storage each leaves ticket creation and agent work functional. (6) A case restored from cold storage is complete and the restore is audited. (7) The negative sweep across every endpoint returns zero successes. (8) Every offered language passes its per-language thresholds and native-speaker review.
- **Must already exist.** S49, S52, S55. Twenty-eight days of SLO attainment in the pilot cell.
- **Next sprint depends upon.** S59 cannot pass Gate 5 without this sprint's evidence.

---

#### S59 — The `za-1` cell, the DR drill programme and Production Entry

**Workstream** INF·HRD · **Stage** 6 · **Phase** P18 · **Duration** 6 weeks · **Pod** 2–3 · **Critical path** Yes
**Read first:** Part 0 §0.6 (the cell plan; **`af-south-1` has three availability zones all within Cape Town and there is no "Johannesburg AZ"** — Johannesburg presence is a colocated media and SBC edge), §0.11 (the RPO/RTO qualification and the platform-level contractual commitments), §0.7 (`akili.platform.failover.executed`); Part XVIII §18.13.5 (**Gate 5, zero waivable items**); Part XIX for the cell topology; Part XVI §16.11.
- **Objective.** Prove the cell model by building the second cell, prove recovery by drilling it in production, and enter general availability under a commitment matrix that exactly matches measured capability.
- **Features delivered.** The `za-1` cell serving South African tenants under POPIA with data resident in Cape Town; an optional Teraco Johannesburg media and SBC edge where a customer requires it; a rehearsed DR programme; and general availability.
- **Components to build.** `za-1` provisioned from the same OpenTofu modules and ArgoCD app-of-apps as `eu-1`, with **zero application code change** — which is the test of the cell model, not a convenience. The global registry mapping tenants to cells. A tenant migration path between cells for a customer whose residency requirement changes, executed once as a rehearsal. The DR programme: a documented drill catalogue, a schedule, and executed drills for node loss, AZ loss, database failover, object-storage loss and cell loss, with `akili.platform.failover.executed` emitted and RTO attainment measured. The commitment matrix generated from measured SLO attainment.
- **Dependencies.** `S58 {hardening evidence, capacity model}`.
- **Database work.** A physically separate Postgres cluster in `za-1` — not a logical database in a shared cluster, which would share WAL, backups, host and superuser across jurisdictions. A separate ClickHouse, separate object storage and separate keys. Cross-cell replication of customer data is **prohibited** and the prohibition is asserted by test, not by policy.
- **API work.** No new domain endpoints. The global registry's tenant-to-cell resolution and a cell-health endpoint per cell.
- **Frontend work.** None new. The apps are cell-agnostic, which is asserted by running the full E2E journey set against `za-1` unchanged.
- **AI work.** Model routing for `za-1` restricted to endpoints permitted for a South African tenant, verified as a zero-violation assertion exactly as in `eu-1`. Evals re-run in-cell, because provider endpoints and latencies differ by region and an eval result from another cell is not evidence for this one.
- **Infrastructure work.** `af-south-1` across all three AZs, accepting the ~15% premium and the reduced service availability for the residency cell. The optional Johannesburg media and SBC edge as a colocation, correctly described. Backup, restore, monitoring, alerting and on-call for a second cell — which doubles the operational surface and is the real cost of the residency SKU. A staffed and **unannounced-page-tested** on-call rota.
- **Testing requirements.** The full E2E journey set executed against `za-1` unchanged. Cross-cell isolation asserted: a `za-1` tenant's data is unreachable from `eu-1` and no replication exists. The DR drill catalogue executed **in the production cell** with measured RPO and RTO. Fourteen consecutive days of clean analytics↔OLTP reconciliation and 14 days of 100% Resolution Ledger reconciliation, both of which Gate 5 requires.
- **Security requirements.** Part XII §12.5 (per-cell key separation with independent rotation), §12.4 (cross-cell isolation), §12.12 (residency evidence for POPIA, and an honest statement of the cell-loss RTO where no lawful second location exists — a hard-localisation cell's cell-loss RTO is 4–24 hours and is disclosed contractually, because committing 60 minutes where the law forbids a second site would be a commitment we could not honour), §12.15 (on-call and incident response staffed and tested).
- **Documentation requirements.** The Gate 5 evidence package. The commitment matrix, stating per SLO what has been measured and over what window. The DR drill catalogue with results. A residency and data-flow document per cell. The status page and the incident-communication templates.
- **Sprint-specific Definition of Done.** `za-1` serves traffic from the same charts with zero application code change. A DR drill has been executed in the production cell with RPO and RTO measured. Fourteen days of clean analytics and ledger reconciliation. The on-call rota is staffed and has been page-tested unannounced. **The commitment matrix exactly matches measured capability** — nothing is committed that has not been measured.
- **Acceptance criteria.** (1) `za-1` is provisioned and serving with no application code change and the full journey set green. (2) A `za-1` tenant's data is provably unreachable from `eu-1` and no replication path exists. (3) A DR drill in the production cell measures RPO ≤ 5 min and RTO ≤ 60 min for in-cell failure, and the platform event is emitted. (4) Fourteen consecutive days of zero analytics reconciliation variance and 100% ledger reconciliation. (5) An unannounced page reaches a human inside the committed acknowledgement window. (6) Every row of the commitment matrix cites a measurement and a window; any SLO without one is absent from the matrix rather than asserted. (7) Gate 5 passes with **zero waivers**.
- **Must already exist.** S58. A signed South African customer — a cell is built against a signature, never speculatively.
- **Next sprint depends upon.** Nothing. This is the end of the planned sequence. Everything beyond it is contract-triggered: hard-localisation cells, multi-carrier redundancy per country, dedicated cells, BYOC and white-label, the Tauri desktop and React Native supervisor, and `eg-1` — each with the observable trigger recorded in Part XIV §14.7 and Part XVI §16.12.

---

## 17.4 Critical path and parallelisation

### 17.4.1 The strictly serial spine

These sprints cannot be parallelised with each other by any amount of headcount. Each consumes an artefact the previous one produces, and in several cases the constraint is contract review, which Part XVI §16.5.3 identifies as "negative and irreducible" — the CTO is the bottleneck by design and cannot delegate it without losing the property that makes S1 work.

| Segment | Chain | Pod-weeks | Why serial |
|---|---|---|---|
| Foundation walls | S01 → S02 → S05 → S06 → S07 → S08 → S09 | 24 | Contracts before tenancy, tenancy before the outbox, outbox before identity, identity before config/audit, config before the gateway's policy plane |
| Domain spine | S12 → S13 → S14 → S15 | 20 | Conversation gives the work item a `source_ref`; routing gives presence something to have capacity for; presence gives the desktop an offer to receive |
| Channel and workspace | S16 → S19 | 12 | The envelope precedes the composer |
| Ticket core | S21 → S22 → S23 → S24 → S25 | 18 | Annex A's own chain, and S23's soak gates every later consumer of the clock |
| Handover | S27 | 2 | Requires S19, S25 and S26; gates every AI sprint |
| AI loop | S28 → S30 → S31 → S32 | 26 | Gateway before retrieval, retrieval before grounding, grounding before the ledger's provenance |
| Pilot gate | S40 → S41 → S42 | 12 | Zero-waiver gates in sequence |
| **MVP critical path** | | **114** | |
| Voice | S43 → S44 → S46 → S47 → S48 | 30 | Carrier before SBC, SBC before capture, capture before the router, router before the budget |
| Launch | S58 → S59 | 12 | Evidence before the gate |

**The MVP critical path is 114 pod-weeks — roughly 26 months of elapsed calendar with unlimited engineers and no compression.** Enlarging pods on critical-path sprints compresses this sub-linearly, realistically to about 0.8× (≈ 91 weeks ≈ 21 months), because the compressible part is implementation and the incompressible parts are contract review, the single-owner orchestrator loop, and the external clocks. §17.7 notes that this figure and the effort-based figure converge, which is the reason to trust both.

### 17.4.2 What genuinely parallelises

| Parallel group | Sprints | Condition |
|---|---|---|
| Foundation tracks | S03 ‖ S04 ‖ (S01→S02); S10 ‖ S07/S08 | Five near-independent tracks. This is where the third and fourth engineers pay for themselves immediately |
| Core domain | S11 ‖ S12 | Customer and conversation are independent |
| Channels | S17 ‖ S18 ‖ S19 | Widget, WhatsApp and workspace are independent after S16 |
| Consoles | S20 ‖ S21–S23 | The admin and supervisor consoles are independent of the ticket core |
| Language | S26 ‖ S21–S25 | The tier registry does not depend on ticketing |
| AI plane | S29 ‖ S30 ‖ (S28 tail) | Guardrail, retrieval and the prompt/eval infrastructure are three independent tracks |
| Ticket AI and email | S33 ‖ S34 ‖ S38 ‖ S39 | All off the critical path; S38 exists specifically to absorb a product engineer while the AI phase runs |
| Voice | S43 ‖ S44 ‖ S47; S45 ‖ S46 | Signalling, media, carrier and speech are four genuinely independent tracks — the most parallelisable phase in the plan and the reason it most rewards the fifth and sixth hires |
| Operations modules | S50 ‖ S51 ‖ S52 ‖ S53; S54 ‖ S55 | Almost fully independent; S56 depends on S50 and S54 |

### 17.4.3 What does not parallelise, and must not be attempted

| Sprint or activity | Why adding a person makes it worse |
|---|---|
| **S31** — the orchestrator loop | Single-owner work. A second engineer inside the turn loop produces merge conflicts and inconsistent state handling. A second engineer *beside* it on tools and evals is positive |
| **Contract review** (every sprint) | Irreducible CTO bottleneck. It is also the highest-leverage hour in the project |
| **S05** — tenancy and the isolation generator | One design, one implementer. Two people produce two conventions and the generator has to encode both |
| **S23** — the SLA clock | Calendar arithmetic is a single coherent model. Splitting it is how DST bugs are born |
| **S44/S48** — SIP interop and the TTFAB budget | 1.0× Claude Code multiplier; the bottleneck is packet captures, carrier support tickets and patience |
| **Native-speaker validation** (S26, S41, S47, S58) | 0× multiplier. It requires native speakers and has a two-to-three week turnaround |
| Carrier KYC, WABA onboarding, Azure pricing, regulatory registration | Zero. These are external clocks. More engineers do not shorten a Meta policy review |

### 17.4.4 Concurrency by team size

| Team | Concurrent sprints | Shape | Consequence |
|---|---|---|---|
| **3 engineers** | 1.2 | One critical-path pod plus a half-time second track | Only the foundation tracks parallelise usefully. Everything after S15 is effectively serial. Part XVI §16.8.5 is right that a three-person team cannot hold more than two hard workstreams at once |
| **5 engineers** | 1.9 | One critical-path pod of 2, one parallel pod of 2, one floating engineer on platform and evidence | The plan's designed shape. Parallel groups in §17.4.2 are exploitable; the critical path still governs |
| **8 engineers** | 3.0 | Critical-path pod, a second feature pod, a voice pod and a platform/SRE function | **The plan becomes dependency-bound rather than capacity-bound.** Beyond five engineers the binding constraint is §17.4.1, not effort, and the marginal engineer's value moves to Stage 4 and Stage 5 breadth |

### 17.4.5 The specific hand-offs that create idle time

| Hand-off | Idle risk | Mitigation |
|---|---|---|
| S02 → S05 | Contract review is a serial CTO activity while two engineers wait | Overlap with S03 and S04, which need no contract review |
| S09 → S11/S12 | Both domain sprints wait on the gateway's tenant resolution | Develop against `packages/tenancy` directly with the gateway stubbed; the trusted-header contract is fixed in S02 |
| S16 → S18 | WABA onboarding is an external clock and may not be complete | S17 and S19 absorb the pod; web chat carries the phase |
| S23 → everything | No consumer may treat the clock as authoritative until the soak passes | Consumers develop against a fake `svc-sla` port from `packages/testing`, but no consumer *ships* before the evidence exists |
| S31 → S32/S33 | Single-owner loop; two pods wait | The waiting pods take S38 and S34's condition model, both of which need only settled contracts |
| S41 → S42 | Gate 4 has zero waivable items; a failure idles everything | Book the pen test to complete four weeks before the gate and commission the native-speaker panel at the start of S28, not the end of S41 |
| S42 → S43 | Voice cannot start until digital AI is proven in production, and pilot support consumes 40–60% of a five-person team | This overlap is permitted **only** if the customer-engineer and voice-engineer hires are in post. If either slips, the correct decision is to move the voice start deliberately rather than discover it three months later |
| S48 → nothing | GPU procurement in Nairobi and Lagos is an external clock | Order at the start of Stage 4, not when the sprint begins |

---

## 17.5 The MVP cut line

### 17.5.1 The four lines, drawn explicitly

| Tier | Sprints | What it is | What it deliberately lacks |
|---|---|---|---|
| **MVP — sellable** | **S01 – S38, S40 – S42** (S39 deferrable) | A complete digital contact centre with an AI agent: web chat, WhatsApp, email, widget, agent desktop, admin and supervisor consoles, universal work item and ACD, presence, real-time, ticketing with a proven SLA clock, workflow automation, escalation, the AI loop with disclosure, guardrails, RAG, tiered tools and governed prompts, the Handover Context Package, the Resolution Ledger, analytics with reconciliation, the compliance core, and a remediated pen test | **Voice entirely.** No `gw-voice`, `svc-telephony`, `svc-recording`, `svc-transcript`, `svc-speech`, no satellites, no `svc-campaign`. No WFM, no QA, no gamification, no customer portal, no integration hub, no invoicing engine |
| **V1** | **S43 – S53**, then **S58 – S59** | Voice: carrier abstraction, SIP edge, softphone, WebRTC calling, recording with PCI descoping, transcripts, the speech router, the AI voice agent inside the TTFAB budget, the `ke-1`/`ng-1` satellites, outbound. Plus the analytics, billing, compliance and integration build-outs, hardening and General Availability with the `za-1` cell | WFM, QA, gamification, the portal, the full consoles |
| **V2** | **S54 – S57** | `svc-wfm` with forecasting, scheduling and adherence; `svc-qa` with κ-calibrated AI evaluation; `svc-gamification`; the full supervisor and admin consoles; `web-portal` | — |
| **Enterprise** | Beyond S59, **contract-triggered only** | Hard-localisation cells (`xx-1`: Rwanda, Zambia, Ethiopia); multi-carrier redundancy per country for the 99.99% voice commitment; dedicated cells and databases; BYOC and white-label; the Tauri desktop wrapper and the React Native supervisor; `eg-1`; Qdrant; OpenFGA; Kafka/Redpanda as an analytics log; self-hosted models for languages 6–13 | Nothing is built speculatively. Every item has an observable trigger in Part XIV §14.7 or Part XVI §16.12 |

### 17.5.2 The sprint at which the platform can take its first paying customer

**S42.**

The mechanism is precise. S41 assembles the Gate 4 (Pilot Entry) evidence package, which has **zero waivable items**. S42 onboards the pilot customer and **raises the pilot invoice** — Part XXI §21.11.4 is explicit that pilots are never free, priced at list for everything consumed and capped at $4,000 mid-market or $15,000 enterprise. First revenue is therefore the pilot invoice inside S42; first *recurring* revenue is the converted twelve-month contract, which lands at the latest thirty days after pilot end.

Three qualifications, stated so the number is not misread:

1. **S39 (`svc-agent-assist`) is not required.** It is the first sprint to cut under pressure and its promotion trigger is commercial (200 human seats live, or the first AHT-reduction clause in a contract).
2. **The MVP ships without two items Part XIV places on the wedge list** — carrier abstraction and the speech router. Part XIV §14.6.5 states that "nothing on the wedge list moves"; Part XVI §16.2 S6 makes the MVP digital-only unconditionally. This plan follows Part XVI, and §17.7.2 records the disagreement rather than hiding it. The commercial consequence is real: the digital-only MVP competes on channel ownership, the routing engine, the ticket/SLA engine and the Resolution Ledger, and cannot yet compete on African voice economics.
3. **An earlier General Availability is available by cutting V2.** S58 and S59 harden and launch whatever surface has shipped; if S54–S57 are deferred, they run directly after S53 and their scope shrinks accordingly. That is the "GA-early" configuration and it is the recommended one, because Part XVI §16.13.1 identifies scope discipline — specifically holding WFM, QA, campaign, gamification, the portal and the custom report builder out of Stages 1–4 — as the single largest schedule lever available, worth three to four months and costing nothing but the founders continuing to say no.

### 17.5.3 The leading indicator that the cut line is being given away

Part XVI §16.13.1 names it and this plan makes it mechanical: **count the services created against this plan's stage allocation at every gate.** Any service created outside its stage's planned set is the signal. Concretely — `svc-wfm`, `svc-qa`, `svc-gamification`, `svc-campaign`, `web-portal` or `svc-integration` appearing in the repository before S42 has shipped means the lever has been given away, and the correct response at the gate is to stop that work rather than to re-plan around it.

---

## 17.6 Sprint-zero conventions for the implementing agent

Practical instructions for the Claude Code sessions that will execute this plan. These are not aspirational; each one exists because its absence produces a specific, expensive failure.

### 17.6.1 What to read, in this order, before writing a line

1. **`part-00-canonical-decisions.md` in full.** Not summarised, not skimmed. The service inventory (§0.5), the event taxonomy (§0.7), the Universal Work Item (§0.8), the language tiers (§0.9), the AI behaviour contract (§0.10), the SLO table (§0.11), the repository layout (§0.12), the Definition of Done (§0.13), the glossary (§0.14) and the standing rulings (§0.15) are all specification.
2. **This file's entry for the sprint being executed**, including its "must already exist" and "next sprint depends upon" fields.
3. **The domain part(s) named in that sprint entry.**
4. **Part XVIII §18.2** (test levels and what belongs at each) and **§18.13** (the gates).
5. **The Part XII section(s) named in the sprint entry.**
6. **`docs/adr/` in the repository** — decisions already made, including any superseding a Part 0 position.

### 17.6.2 Coding standards, which come from Part 0 and not from preference

| Area | Standard |
|---|---|
| Languages | TypeScript 5.7+/Node 22 LTS/NestJS 11 for business services; Python 3.12/FastAPI/Pydantic v2/`uv` for AI, ML and data services; Python (LiveKit Agents) on the media path. Go **only** if profiling forces it, and then with an ADR |
| Frontend | React 19, TypeScript, Vite, TanStack Router + Query, Tailwind 4, shadcn/ui, Zustand. `widget-web` is vanilla TypeScript plus Preact in a Shadow DOM |
| Stores | PostgreSQL 17 via CloudNativePG; pgvector in the same Postgres; Valkey 8; NATS JetStream; ClickHouse; Cloudflare R2. **No service reads another service's tables** — enforced by a CI check on connection strings |
| Async | Events for facts, APIs for questions. Never both for the same purpose |
| Durable work | BullMQ on Valkey (TypeScript) and `taskiq` on the same Valkey (Python) at MVP; Temporal at V1. The dual-queue MVP is ADR-002 and is not to be re-litigated per sprint |
| Repository | Trunk-based development, short-lived branches, Conventional Commits, forward-only migrations, contract changes additive within a major version |
| Prohibited | LangChain/LangGraph as the agent framework, LangSmith, GraphQL, Kafka at MVP, microservice-per-entity, a rented omnichannel layer, per-MAU identity vendors, managed CCaaS as a base, Vapi/Retell/Bland as the production voice runtime |

### 17.6.3 The prohibition on inventing names

**Service, app, package, event-domain and event-type names come from Part 0 only.** There are exactly 37 services, 5 apps and the packages listed in §0.12. Specifically:

- There is **no `svc-search`** — that would violate "one domain, one owner". Each domain service owns its own Typesense collection using the shared search client; cross-domain search is a federated BFF query.
- There is **no `message` domain** in the event taxonomy — messages are an entity within `conversation`.
- Every event type has exactly **four** segments, `akili.<domain>.<entity>.<action>`, with the entity named in full and the action in past tense. A three-segment or plural-entity type is a contract defect and the CI linter rejects it.
- The **near-miss collision** is the most dangerous contract defect in this system. `akili.ticket.ticket.status_changed` and `akili.ticket.ticket.status_changed` are both syntactically legal, mean the same thing, and have different subjects. CI catches this, not review.
- **If a needed name genuinely does not exist in Part 0, stop and flag it as a gap.** Add it to `packages/contracts` under the four-segment rule *and* raise it as an ADR proposal against §0.7 in the same pull request. Do not quietly coin a name. §17.7.4 lists the gaps already identified.

### 17.6.4 The order of work within a sprint

1. Add or amend the OpenAPI operations and event schemas in `packages/contracts`. Get them reviewed.
2. Regenerate the TypeScript and Python clients. Commit the generated output.
3. Write the migration through `packages/tenancy`'s helper, which emits the `tenant_id`/`organization_id` pair, the indexes and the RLS policies.
4. Let the generator emit the isolation test for every new table. **Run it and watch it fail before the table exists, then pass.**
5. Implement, with `packages/telemetry` imported from the first commit.
6. Write the tests at the level Part XVIII §18.2 assigns them to. A unit test may not open a socket; an E2E journey may not assert a branch.
7. Emit events through the outbox. Never from application code.
8. Assign a retention class and a PII class to every new data element.
9. Write the README and the runbook for the top three failure modes.
10. Demonstrate the acceptance criteria in staging and record the evidence.

### 17.6.5 Contracts before implementation, without exception

A pull request that adds a service method with no corresponding contract entry is rejected. This is not a documentation habit — it is the mechanism by which a small team parallelises. Two engineers can build `svc-routing` and `web-agent` simultaneously only because the work-item contract was settled first. A team that starts with a service and back-fills the contract has chosen serial development and will discover it in month five.

### 17.6.6 The tenant-isolation test for every new table

Non-waivable, per §0.13.3. The generated suite must cover: same tenant and organisation (allow), same tenant other organisation (deny), other tenant (deny), an organisation **set** spanning two organisations (allow both, deny a third), tenancy context deliberately unset (**connection rejected**), and context set outside the transaction under transaction-mode pooling (rejected). Beyond the database: cache keys, object-storage prefixes, NATS subjects, search collections and ClickHouse query predicates all carry the tenancy discriminator and are separately asserted. A cross-organisation probe returns **404, not 403** — 403 confirms existence.

### 17.6.7 Observability from the first commit of every service

Traces spanning the new path, RED metrics exported, structured logs carrying `tenant_id`, `organization_id` and `trace_id` and carrying no PII, `/healthz` and `/readyz` implemented, and an SLO recording rule plus a burn-rate alert derived from the service's row in §0.11. A service with no SLO row does not exist; if you are building one, Part 0 is wrong and that is an ADR.

### 17.6.8 What to do when this plan and reality disagree

- **A sprint's scope is larger than its declared duration.** Extend the sprint. Do not descope the Definition of Done, and do not split the sprint in a way that leaves the system undemonstrable at the boundary.
- **A dependency is missing.** Check the "must already exist" field. If the dependency is genuinely absent, the earlier sprint is not done and the correct action is to finish it, not to stub around it — with the one exception of a declared soft dependency, whose substitute is named in the entry.
- **Part 0 appears to be wrong.** Raise an ADR proposal. Do not diverge silently. §0.15 R5 is explicit: where a downstream document has reasoned carefully to a different conclusion, that reasoning is an ADR proposal against Part 0, not a silent divergence.
- **A quality gate fails.** See §17.6.9.

### 17.6.9 A failing quality gate blocks the sprint

It is not deferred, not carried as debt, and not waived at pod level. The waiver mechanics are Part XVIII's and they are deliberately expensive: a dated entry in `docs/adr/waivers/` naming the criterion, the reason, the compensating control, a maximum thirty-day expiry and a remediation issue; **the CTO is the only waiver authority; and a waiver may not be renewed.** Gates 4, 5 and 6 have **zero waivable items** — there is no waiver to seek.

The reason to hold this line is arithmetic rather than moral. §0.13 roughly doubles the cost of "it works", and Part XIV's estimates include it. A sprint that skips the isolation test, the runbook or the SLO alert has not gone faster; it has moved the cost to a month when there are thirty-seven services and a customer on the phone.

---

## 17.7 Honest schedule assessment

### 17.7.1 The arithmetic of this plan

| Quantity | Value | Basis |
|---|---|---|
| Sprints | **59** | §17.2 |
| Pod-weeks | **266** | Sum of declared durations |
| Engineer-weeks of pod assignment | **526** | Duration × declared pod size, range midpoints |
| Engineer-months of assigned presence | **121** | 526 ÷ 4.33 |
| Delivered plan effort at Part XIV's 0.8 delivery factor | **≈ 97 EM** | 121 × 0.8 |
| Part XIV raw BUILD estimate | **246 EM** | §14.6.3 |
| Less items still deferred at the end of S59 (languages 6–13, Qdrant, OpenFGA, Kafka, Tauri/React Native, five channel connectors, hard-localisation cells, `eg-1`) | **≈ 22 EM** | §14.7 |
| **In-plan scope, Part XIV basis** | **≈ 224 EM** | |
| Blended Claude Code multiplier implied by this plan | **2.3×** | 224 ÷ 97 |
| Blended Claude Code multiplier defensible from Part XVI §16.8.4 | **1.7 – 2.05×** | Weighted by this plan's work mix: ~55% patterned backend at 2.0–2.5×, ~15% frontend at 1.1–1.3×, ~12% voice/media at 1.0–1.05×, ~10% AI/eval at 1.8–2.2×, ~8% infrastructure at 1.6–2.0× |
| **Effort shortfall** | **≈ 22 – 24 EM, or 22 – 25%** | 224 ÷ 1.9 = 118 EM required against 97 assigned |

**Stated plainly: this sprint plan is roughly a quarter optimistic in effort, and the honest correction is to read every declared duration as 25% longer — 266 pod-weeks becomes 330.** That correction is applied in the calendar figures below.

### 17.7.2 Elapsed calendar

Using the corrected requirement of **118 EM of delivered effort** for the full plan and **≈ 78 EM** for the MVP subset (S01–S38, S40–S42; Part XIV per-service basis ≈ 159 raw EM at a 2.05× MVP-weighted multiplier, the MVP being the most patterned part of the plan):

| Team | Effective EM/month (0.8 factor) | MVP (S42) | Full plan (S59) |
|---|---|---|---|
| **3 engineers** | 2.4 | **32 months** | **49 months** |
| **5 engineers** | 4.0 | **20 months** | **30 months** |
| **8 engineers** | 6.4 | 12 months by effort — but **21 months** by dependency, and the dependency governs | 18 months by effort — but **≈ 26 months** by dependency |
| **Part XVI's ramp** (3 → 4 at M5 → 5 at M10 → 6 at M12 → 7 at M16 → 8 at M18) | — | **≈ month 20** | **≈ month 27** |

Two independent methods converge on the MVP date, which is the reason to believe it. The **effort** method on Part XVI's own hiring ramp gives month 20. The **dependency** method — 114 pod-weeks on the critical path in §17.4.1, compressed sub-linearly to about 0.8× by enlarging critical-path pods — gives 91 weeks, or month 21. Two methods with different failure modes landing two months apart is a much stronger signal than either alone.

### 17.7.3 Where this disagrees with Part XVI and Part XIV, explicitly

| Milestone | Part XVI plan | Part XVI honest range (§16.14.1) | Part XIV (§14.6.5) | **This plan** |
|---|---|---|---|---|
| Foundation complete (G1) | M4.5 | M5 – M6 | — | **M6 – M7** (S10 complete) |
| Digital core complete (G2) | M9.5 | M10 – M12 | — | **M13 – M15** (S27 complete) |
| Pilot Entry (G3 / Gate 4) | M12.5 | M13 – M16 | — | **M19 – M20** (S41 complete) |
| **First revenue (pilot invoice)** | **M13** | **M14 – M17** | sellable MVP M13–14 at 4 engineers, or M11 at 5 | **M20** (S42) |
| Production Entry / GA | M17.5 | M20 – M24 | V1 ≈ M21 | **M24 – M26** (S59, GA-early configuration) |
| Full plan through V2 | M22 – M26 | M22 – M27 | 246 EM ≈ M35 | **≈ M27** |

**The disagreement is material and it is concentrated on first revenue: this plan says month 20 where Part XVI says month 13 and its own honest range says month 14–17.** Three reconciling observations, in order of importance:

1. **Part XVI's M13 requires a blended Claude Code multiplier of roughly 3.9×, which its own §16.8.4 does not support.** Part XVI's ramp delivers about 39 EM of effort by month 13. The MVP's scope on Part XIV's per-service estimates is about 159 raw EM. That ratio is 4.1×, against a stated ceiling of 2.0–2.5× **on the most accelerated categories only** and 1.0–1.3× on frontend, voice, GPU and integration debugging. Part XVI states the correct reading itself — "Claude Code buys roughly the breadth of a 10–12 person team on patterned work while leaving the depth constraints of a 5-person team fully intact" — and then draws a calendar that assumes it also buys depth.
2. **Part XIV's milestone-scope figures are internally inconsistent with its own per-service table, and this is the single most consequential arithmetic error in the blueprint.** §14.6.5 puts the sellable MVP at "≈ 54 EM". Summing §14.6.2's own per-service estimates for the subsystems §14.6.5 names for that milestone — the wedge demo's contracts, platform, one app, WhatsApp connector, `svc-conversation`, `gw-llm` and a thin orchestrator, **plus** `gw-voice`, `svc-telephony`, `svc-recording`, routing, presence, SLA, ticket, customer, knowledge, RAG, guardrail, the speech router, identity, config, audit, billing with the Resolution Ledger, minimal compliance, analytics and ingest, and the admin and supervisor consoles — gives **≈ 113 EM at full scope**, and about 80–90 EM even if every "minimal" component is taken at half. The headline 54 is therefore understated by a factor of roughly 1.5–2.1, and every date derived from it inherits the error. Part XIV's *conclusion* — that the BUILD list cannot be delivered by the available team in the available time — is correct and is if anything understated.
3. **Part XVI §16.5.1's net critical path of 57 weeks to first invoice is not reconcilable with the dependency graph.** Its own chain sums to 74 weeks before a claimed 17 weeks of overlap. This plan's equivalent chain is 114 pod-weeks, and the difference is almost entirely that §16.5.1 prices each link at the duration of a single focused pod while ignoring the §0.13 Definition of Done that Part XIV explicitly says roughly doubles the cost of "it works".

**The recommendation is Part XIV's Option A jointly with Option B, and it is unchanged by this analysis: re-base the dates and move scope to BUILD LATER.** Concretely: plan cash against **month 20 for the pilot invoice and month 23 for the first recurring contract**; hold S39, S49 and S54–S57 out of everything before GA; and treat the GA-early configuration in §17.5.2 as the default rather than the fallback. Re-basing costs nothing but candour and it makes every downstream commitment — SLOs, satellite dates, pilot conversions — honest.

### 17.7.4 Is it achievable?

**The scope is right and the calendar is not, and that is a much better failure than the reverse.**

The sequencing is forced rather than chosen: contracts before services, tenancy before any table, the outbox before any state change, observability from the first sprint, routing before AI because AI needs somewhere to hand over to, digital before voice because the digital loop validates the AI stack at a tenth of the complexity, the SLA clock proven before anything depends on it, and metering built with the feature it measures. Nothing in that ordering needs changing, and every one of the nine prohibitions in Part XVI §16.2 is respected by this sprint sequence.

What is not achievable is 59 sprints of this scope on the calendar Part XVI draws, with three engineers growing to seven, at the multipliers this blueprint itself declares. The honest positions are:

- **First cash from a customer: month 20.** Month 13 is not achievable; month 17 is achievable only if the design partner signs in Discovery, the AI phase loses nothing to eval churn, and S54–S57 are held out entirely.
- **First converted recurring contract: month 23.**
- **General availability with voice in the `eu-1` and `za-1` cells: month 24–26** in the GA-early configuration; month 30 if WFM, QA, gamification and the portal are built first, which is the specific error to avoid.
- **The full 59 sprints: month 27** on Part XVI's ramp, month 30 at a flat five engineers, and month 49 at three.

Three things would move these dates, and only one of them is an engineering decision. A design partner signed in Discovery with a data-access clause is worth two to three months because it removes the largest source of drift, which is building against an imagined customer. An excellent SRE in post from S04 is worth one to two months and protects the residency SKU that ADR-001's fallback would forfeit. Scope discipline enforced by the gates — holding S39, S49 and S54–S57 out of everything before GA — is worth three to four months, costs nothing, and requires only that the founders keep saying no. The leading indicator that the third lever is being given away is a service appearing in the repository outside its planned stage, and §17.5.3 makes that countable at every gate.

**The single most likely way this timeline fails is not any of the above.** It is building too much before selling anything: passing the foundation and core gates cleanly, feeling productive, and arriving at month 20 with an excellent platform and no signed customer. This plan's structural contribution to preventing that is that S42 is a *sprint*, with acceptance criteria, an invoice and a falsifiable outcome — and that a documented, honest failure at S42 is an acceptable result while an undocumented success is not.

### 17.7.5 Inconsistencies and gaps found while writing this plan

Recorded rather than resolved silently, per §0.15 R5. Items 1–3 are ADR proposals against Part 0 or corrections to a downstream part; items 4–9 are gaps requiring content that does not yet exist.

| # | Item | Nature | Position taken here |
|---|---|---|---|
| 1 | **Part XVI §16.4 P03 exit criteria state "`svc-identity` fronting Keycloak with realm-per-tenant".** Part 0 §0.3 explicitly rejects realm-per-tenant ("does not scale past the low hundreds of realms") and mandates a **hybrid** strategy with a hard architectural review at 200 realms | **Direct contradiction with a binding decision** | Part 0 wins (§0.15 R5). S07 implements the hybrid strategy. Part XVI P03's exit criterion must be corrected |
| 2 | **Part XIV §14.6.5's milestone-scope figures (wedge ≈ 18 EM, sellable MVP ≈ 54 EM, V1 ≈ 97 EM) are inconsistent with the sum of its own §14.6.2 per-service estimates** for the subsystems it names — the sellable MVP list sums to ≈ 113 EM at full scope | **Internal arithmetic inconsistency, and the most consequential one in the blueprint** because every date in §14.6.5 derives from it | Corrected in §17.7.3. Part XIV's conclusion stands and is understated |
| 3 | **Part XIV §14.6.5's "sellable MVP" includes voice** (`gw-voice`, `svc-telephony`, `svc-recording`, the speech router) and states that "nothing on the wedge list moves". **Part XVI §16.2 S6 makes the MVP digital-only unconditionally** | **Direct contradiction between two downstream parts** | Part XVI followed, because its S6 reasoning is explicit and load-bearing for the whole plan. The consequence — an MVP that cannot compete on African voice economics — is stated in §17.5.2 rather than hidden |
| 4 | **Part XIV §14.6.5 states "no Part XVI is defined anywhere in Part 0"** and cross-checks against Part XXI §21.14 instead | **Stale** — Part XVI now exists | Part XIV's cross-check should be re-run against Part XVI |
| 5 | **Annex A Appendix A.1 item 1** claimed Part 0 §0.7 listed non-conformant three-segment ticket event names | **Resolved.** Part 0 v1.3 lists the conformant four-segment forms, and the final coherence audit normalised every occurrence across the set | Closed; Annex A's appendix has been updated |
| 6 | **Annex A Appendix A.1 item 2** claims §0.11 omits an SLO for `svc-workflow` | **Stale** — v1.3 includes `svc-workflow` at 99.9% with trigger→first action p95 < 2 s. However, Annex A's assumed **rule-evaluation p95 < 500 ms from trigger event** is a *different* metric from Part 0's and is not in §0.11 | S34 implements Part 0's metric. Annex A's additional metric is an ADR proposal, not an assumption |
| 7 | **Annex A §A.26 T6 lists `gw-voice` and `svc-transcript` as prerequisites**, and **T11/T12/T13 require `svc-qa`, `svc-wfm` and `web-portal`** — all of which Part XVI places in Stage 4 or Stage 5 | **Cross-stage dependency that makes the T1–T14 chain unschedulable as a single block** | T6 is split: digital source paths at S25, the voice source path at S46. T11 folds into S55, T12 into S54, T13 into S57, T14 into S58. Annex A's chain order is preserved throughout |
| 8 | **`packages/search`** is referenced in Part 0 §0.3 as the shared indexing client but is absent from the §0.12 repository layout | **Gap** (minor) | Created in S58 with the Typesense migration; §0.12 should list it |
| 9 | **Event-name gaps.** §0.7 publishes a *representative* list. No canonical types exist for the `knowledge`, `workflow`, `identity`, `config`, `integration` or `gamification` domains, and Annex C uses `akili.ai.handover.context_incomplete`, which appears nowhere in Part 0. Part 0 §0.5 also points to a **Part XV** for the MVP subset, §0.9 to **Part V §5.9**, and several sections to **Annex D** — none of which exist in the current document set | **Gap** | **No event name has been invented in this document.** Sprints requiring an unnamed event are instructed to register it in `packages/contracts` under the §0.7 four-segment rule **and** raise an ADR proposal against §0.7 in the same pull request. The missing parts are flagged for authorship; this plan does not assume their contents |

