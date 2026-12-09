# PART XVIII — TESTING & ENGINEERING QUALITY GATES

**Status:** Conforms to Part 0. Where this document and Part 0 disagree, Part 0 wins.
**Scope:** the platform-wide test strategy, the AI evaluation regime, and the mandatory gates between delivery phases. Module-specific suites live with their modules — voice in Part VI §6.15, channels in Part VII §7.15, agent desktop in Part VIII §8.14, WFM in Part IX §9.15, QA/gamification in Part X §A.15/§B.23. This part owns the pyramid, the gates, the pipeline and the numbers.

---

## 18.1 Philosophy

Part 0 §0.13 states the rule this part exists to operationalise: **"it works" is not a completion criterion.** A sprint is done when contracts, tests, tenant isolation, migrations, observability, security, AI evals, compliance, documentation, demonstrated acceptance criteria and a passing end-to-end smoke suite all hold. Eleven conditions, no exceptions, and nine of them are testable artefacts rather than opinions.

That rule is not process theatre. It is derived from five properties of this specific platform, each of which punishes a different kind of untested change.

| Risk property | Why ordinary testing fails here | What the strategy must therefore do |
|---|---|---|
| **Real-time media** | A voice defect is invisible to unit tests and catastrophic in production. Nothing about a 200 ms barge-in window, a jitter buffer, a G.711↔Opus transcode or a desynchronised LLM context after an interruption is observable from a mocked media path. The customer experiences the defect as "the machine cannot keep up" (D5) and does not file a bug — they leave. | Test against real media, real codecs, real packet loss and real carrier idiosyncrasy. Latency is an assertion, not a report. Measure on the wire, not in-process. |
| **Multi-tenancy with a BPO layer** | Every domain row carries `tenant_id` **and** `organization_id` (§0.6). One missing RLS policy or one query that forgets the organisation predicate is a data-breach-class defect that no amount of functional testing surfaces, because functional tests use one tenant. The blast radius is a BPO's end-clients seeing each other. | Cross-tenant isolation is a generated, non-waivable test per table (§0.13.3), and negative authorisation testing is a first-class suite, not an afterthought. |
| **Non-deterministic AI** | The same input produces different outputs. A prompt change that improves one intent silently destroys another. A model upgrade shifts tone, cost, latency and escalation behaviour at once. Traditional pass/fail on a single run is noise amplification. | Statistical evaluation with quantified confidence intervals, versioned golden datasets, and gates on distributions rather than single runs. |
| **Regulated actions** | Money movement, KYC, self-exclusion and vulnerability determinations run through typed workflows (§0.2 principle 5, §0.10.5). A Tier-3 tool invoked without approval, or a Tier-4 tool invoked at all, is a regulatory incident. Two services fail closed (`svc-guardrail`, `svc-audit`) and that asymmetry must survive every refactor. | Adversarial and negative testing of the tool-tier authorisation matrix, plus explicit tests that the fail-closed services still fail closed. |
| **A three-to-six person team** | Long feedback loops and flaky tests are existential, not annoying. A 40-minute PR pipeline costs a four-person team roughly a full engineer-day per week in context switching. A suite that fails 5% of the time for no reason gets ignored within a month, and then the suite is decoration. | PR feedback under 10 minutes at p95. A hard, enforced flaky-test quarantine with a cap that blocks merges when exceeded. Ruthless prioritisation of what is worth testing. |

Six operating rules follow, and they are binding.

1. **Test at the cheapest level that can produce the failure.** A pricing rule belongs in a unit test. RLS belongs in an integration test against real Postgres. A barge-in window belongs in a media test. Nothing is tested twice at two levels for reassurance.
2. **Every SLO in §0.11 is an assertion somewhere.** An SLO with no test is a wish. The load suite asserts latency SLOs; the chaos suite asserts availability and degradation; the eval suite asserts the correctness SLOs (hallucination < 2%, correct-escalation > 95%, PII recall > 99.5%, WER within 15% of baseline, Cohen's κ > 0.7).
3. **Determinism is engineered, not hoped for.** Fixed clocks, injected time, seeded generators, pinned model and prompt versions, pinned container digests, no sleeps, no network to the public internet from unit or component tests.
4. **A flaky test is a broken test.** It is quarantined within one working day, owned by a named engineer, and fixed or deleted within ten working days. There is no third option.
5. **Tests are production code.** Same review standard, same lint, same refactoring. A test that nobody can read is a liability that will be deleted under pressure at the worst possible moment.
6. **We say what we are not testing.** Explicit, written, dated coverage gaps beat imagined coverage. §18.17 lists ours.

---

## 18.2 The test pyramid for this system

The shape is a pyramid with two unusual features: a wide, expensive **contract** band (because 37 services and a `packages/contracts` source of truth make it cheap to enforce and ruinous to skip), and a parallel **evaluation** column that is not a pyramid level at all — it is a statistical regime attached to Plane 5 that runs on its own cadence.

```
                         ┌──────────────────┐
                         │ manual explor.   │  1 timeboxed session / changed surface / sprint
                         ├──────────────────┤
                         │ chaos · security │  nightly (staging) · monthly (prod window)
                         ├──────────────────┤
                         │ load · soak      │  nightly smoke-load · weekly full · pre-gate soak
                         ├──────────────────┤
                         │ E2E journey      │  40–60 journeys        ~18 min
                         ├──────────────────┤
                         │ API              │  ~600 tests            ~5 min
                         ├──────────────────┤        ┌───────────────────────────┐
                         │ contract         │  ~900  │  AI EVALUATION            │
                         ├──────────────────┤  ~90 s │  per-capability suites,   │
                         │ integration      │ ~1,200 │  golden datasets, N-sample│
                         ├──────────────────┤  ~8 min│  statistical gates        │
                         │ component        │ ~2,500 │  (§18.5) — cadence: per   │
                         ├──────────────────┤  ~3 min│  prompt/model change,     │
                         │ unit             │~14,000 │  nightly, pre-gate        │
                         └──────────────────┘  ~4 min└───────────────────────────┘
```

### Level definitions and target volumes at V1

| Level | What it is | Belongs here | Does **not** belong here | Target count | Runtime (full, parallel) | Cadence |
|---|---|---|---|---|---|---|
| **Unit** | Pure functions and single classes, no I/O, no container, injected clock | Priority computation, Erlang C/A maths, pacing governor arithmetic, rating and Resolution Ledger rules, SLA calendar arithmetic, redaction pattern matching, envelope normalisation, state-machine transition tables, tier-registry resolution (`tier_effective_voice` = worst-of) | Anything touching Postgres, NATS, Valkey, HTTP or a model provider | ~14,000 (≈ 350–400 per service) | < 4 min | Every commit, every PR |
| **Component** | One service in-process with its ports faked (`packages/testing` provides the fakes), HTTP via an in-memory transport | Service-level orchestration, error mapping, authz decisions at the service boundary, idempotency behaviour, retry/backoff policy, event emission shape | Schema correctness, RLS, transaction semantics | ~2,500 | < 3 min | Every PR |
| **Integration** | Testcontainers with real **Postgres 17, NATS JetStream, Valkey 8** and — extending §0.13.2 — real **ClickHouse** for `svc-analytics`/`job-ingest`, plus **MinIO** as the S3/R2 stand-in | Migrations, RLS policies, partition routing under `pg_partman`, outbox→publisher delivery, JetStream consumer semantics and redelivery, ClickHouse ingest and late-arrival re-aggregation, transaction boundaries, advisory locks, `SET LOCAL app.tenant_id` middleware | Cross-service journeys; UI | ~1,200 | < 8 min sharded 6 ways | Every PR (changed-service subset); full nightly |
| **Contract** | Consumer-driven, generated from `packages/contracts` (§18.3) | Provider verification of every OpenAPI operation; consumer expectations; event schema compatibility; codegen drift | Business logic | ~900 | < 90 s | Every PR — always full, never subset |
| **API** | Deployed service behind `api-gateway` in an ephemeral environment, real auth via Keycloak | Auth and tenant resolution at the edge, rate limits, pagination, error envelopes, negative authz, OpenAPI conformance of live responses | Unit-level branch coverage | ~600 | < 5 min | Every PR |
| **E2E journey** | Full cell (reduced footprint) with real browsers and real media, Playwright + a synthetic SIP/WebRTC caller | The 40–60 journeys in §18.2.2 — one per customer-visible path, no more | Business-logic permutations. Anything asserting a branch rather than a journey is at the wrong level | 40–60 | < 18 min sharded 8 ways | Merge to trunk; pre-gate; nightly |
| **Load / soak** | k6 for HTTP/WS, SIPp for PSTN, headless-Chrome fleet plus a synthetic LiveKit client for WebRTC, a synthetic AI-leg harness | §18.9 profiles; SLO latency assertions as pass criteria | Functional correctness | ~20 scenarios | 12 min smoke; 90 min full; 8 h soak | Nightly smoke; weekly full; soak pre-gate |
| **Chaos** | Failure injection against staging continuously, production monthly in a declared window with automatic abort | §18.10 catalogue | Anything without a written hypothesis and a defined degradation target | ~30 experiments | Varies | Nightly subset; monthly game day |
| **Security** | SAST, SCA, secret scan, IaC scan, container scan, DAST, plus the AI red-team corpus | §18.11 | Manual pen-test findings (separate cadence) | Continuous | < 4 min in-PR; DAST nightly | Per PR / nightly / quarterly |
| **AI evaluation** | §18.5 | Per-capability golden-dataset suites with statistical gates | Anything that expects a deterministic answer from a model | ~12,000 golden items | 25–70 min per full run | Per prompt/model change; nightly; pre-gate |
| **Manual exploratory** | Timeboxed, charter-driven, recorded | Novel surfaces, new vertical packs, accessibility, the "does this feel wrong" signal an automated suite structurally cannot produce | Regression checking — if it recurs, automate it | 1–3 charters/sprint | 60–90 min each | Every sprint |

### 18.2.1 Coverage policy

Line coverage ≥ 80% on changed services is the §0.13.2 floor and it is a floor, not a target. Coverage is measured on the union of unit + component + integration, per service, on changed lines, with two additions that matter more than the headline number:

| Rule | Threshold | Rationale |
|---|---|---|
| Changed-lines coverage on the PR diff | ≥ 85% | Aggregate coverage hides a wholly untested new module inside a well-covered service |
| Branch coverage on state machines and authorisation code | 100% of transitions and 100% of deny paths | Part VI already requires exhaustive transition coverage for `call`/`call_leg`; the same rule extends to `work_item`, `ticket`, `conversation` and the tool-tier authorisation matrix |
| Mutation testing | Quarterly, on the five highest-risk modules only (rating, Resolution Ledger, SLA arithmetic, RLS middleware, tool-tier authorisation), mutation score ≥ 70% | Full-repo mutation testing is unaffordable in wall-clock time for a small team. Targeting the modules where a silently-surviving mutant is a financial or regulatory defect gets most of the value for a fraction of the cost |

### 18.2.2 The journey set

E2E journeys are enumerated and capped. Adding one requires deleting one or arguing the case at the sprint review, because journey count is the single largest driver of trunk feedback time.

| Group | Journeys |
|---|---|
| Voice | Inbound PSTN → IVR → AI attempt → escalation with context → human answer → wrap; outbound campaign attempt → AMD → connect → disposition; warm transfer; supervisor barge; WebRTC widget call on iOS Safari; DTMF-masked payment capture |
| Digital | WhatsApp inbound → AI resolution → Verified Resolution recorded; email thread reconstruction → ticket → reply; widget chat → handover → ticket; USSD session inside the network timeout; social message with a public-reply PII guard |
| Work distribution | Skill+language routed offer → accept; offer timeout → re-offer → overflow; callback creation and execution; capacity exhaustion; priority pre-emption |
| Case | Ticket create → SLA timer → pause on customer-wait → breach-imminent escalation → resolve; merge and split; cross-organisation isolation assertion inside a BPO tenant |
| AI governance | Prompt version pin → rollback in one call; guardrail interrupt on a responsible-gambling signal; T4-language contact producing zero resolution attempts; jurisdiction pin blocking a US endpoint for a Zambian tenant |
| Platform | Tenant provisioning → Keycloak realm → first agent login; DSAR request → export → verification; retention job → recording deletion → audit trail; invoice generation from the Resolution Ledger; SSO/SCIM user lifecycle |

### 18.2.3 Anti-patterns, named and banned

| Anti-pattern | How it shows up here | The rule |
|---|---|---|
| Integration tests masquerading as unit tests | A "unit" test that spins Postgres, so the "4-minute" unit suite takes 22 minutes | Unit tests may not open a socket. Enforced by a test-runner network guard, not by convention |
| E2E tests testing business logic | Twelve E2E journeys differing only in SLA calendar edge cases | A journey asserts that a path connects. Permutations belong in unit tests. Reviewer rejects on sight |
| Mock-heavy tests that assert the mock | Asserting that `gw-llm` was called with a specific prompt string, so every prompt edit breaks 40 tests | Assert observable behaviour and emitted contracts, never internal call shapes. Prompt content is asserted in the eval suite only |
| Shared mutable fixtures | One seeded tenant reused across a parallel suite, producing order-dependent failures | Every test creates its own tenant and organisation from the factory, in its own transaction or its own namespace |
| Sleep-based synchronisation | `await sleep(2000)` for an async projection | Poll with a bounded deadline against an observable condition, or inject the clock. Any literal sleep in a test fails lint |
| Snapshot tests of everything | 400 UI snapshots that are re-baselined without reading | Snapshots only where the artefact is genuinely a contract (handover package layout, invoice PDF, exported CSV headers). Re-baselining requires a diff review comment |
| Testing the framework | Asserting NestJS validation works | Delete |
| Golden datasets in the same repo commit as the prompt that gamed them | An eval "improvement" that is dataset editing | Dataset changes are a separate PR with a separate reviewer, and the run history shows both curves (§18.5.2) |

---

## 18.3 Contract testing

§0.2 principle 2 makes `packages/contracts` the single source of truth: OpenAPI 3.1 per service, JSON Schema per event, TypeScript and Python clients generated. A service may not be called except through its published contract. That is only true if CI enforces it, and enforcement has five distinct mechanisms.

| Mechanism | What it does | Failure mode it prevents | Blocking |
|---|---|---|---|
| **Codegen drift check** | Regenerates `sdk-ts` and `sdk-py` from `packages/contracts` and fails if the working tree differs | A hand-edited client that diverges from the contract | Yes |
| **Provider verification** | Every OpenAPI operation is exercised against the running service; response bodies validated against the schema; every declared error code must be reachable | A contract documenting a 409 the service never returns; a response with an undeclared field | Yes |
| **Consumer-driven contracts** | Each consumer declares the subset of a provider's operations and fields it actually uses. Provider CI verifies the union of all registered consumer expectations | A provider removing a field that only one obscure consumer reads | Yes |
| **Event schema compatibility** | Every event schema is compared against the last published version under additive-only rules (§0.7) | A breaking event change that silently poisons consumers and projections | Yes |
| **Consumer replay** | Every event consumer is replayed against a stored corpus of historical payloads at every published `schemaversion` still within retention | A consumer that only handles the newest shape while 24 h of older messages are in flight | Yes |

### 18.3.1 Breaking-change detection

Breaking-change classification is mechanical, and the classifier is the arbiter — not the author's judgement.

| Change | Class | CI behaviour |
|---|---|---|
| New optional response field; new endpoint; new optional request field with a default; new enum value in a **response** | Additive | Pass |
| New enum value in a **request** the provider must accept | Additive for the provider, breaking for older providers | Pass with a provider-version assertion |
| Removed field; narrowed type; new required request field; removed enum value; changed status code; changed error code semantics; tightened `maxLength`/`pattern` | Breaking | Fail |
| Removed or renamed event attribute; changed attribute type; changed subject format; three-segment or plural event type | Breaking / contract defect | Fail — §0.7 fixes the four-segment format |
| New `schemaversion` with a parallel-run plan and a documented migration | Managed break | Pass only if the plan file exists, names the consumers, and the parallel-run window is dated |

### 18.3.2 The consumer-not-updated rule

**A contract change fails the build if a consumer is not updated.** This is stated in the brief and it is implemented as follows: the contract package maintains a machine-readable consumer registry — for each operation and each event type, which services consume it. A PR that changes a contract element with registered consumers must, in the same PR, contain a change to each consumer or an explicit exemption entry naming the consumer, the reason, and the migration PR that will follow within the same sprint. The check is on the diff, not on a human reading the registry.

The registry is not maintained by hand. It is derived: consumers register their expectations in code, and CI writes the registry from the generated clients' actual usage plus the declared JetStream subscriptions. A consumer that reads a field it did not declare fails its own build first, which keeps the registry honest.

Monorepo helps and is not sufficient. A single repository means a contract change and its consumers *can* land atomically; ArgoCD then rolls services out independently, so at least one deployment window exists in which old provider and new consumer, or new provider and old consumer, coexist. Contract tests therefore run in a **compatibility matrix** on trunk: current provider against previous consumer, and current consumer against previous provider, for the last two published versions of each. Any red cell in that matrix blocks the release, not the merge.

### 18.3.3 Contracts that are not HTTP

Three contract surfaces are easy to forget and each has bitten platforms of this shape.

| Surface | Contract artefact | Test |
|---|---|---|
| Connector SDK (`packages/connector-sdk`) | The connector interface plus the canonical message envelope | Every channel connector runs the same conformance suite (Part VII §7.15.1); a connector that passes is releasable, one that does not cannot be enabled |
| Tool SDK (`packages/tool-sdk`) | Per-tool JSON Schema, idempotency key, risk tier, authorisation policy | A tool without a risk tier fails registration. A schema change to a tool used in a pinned prompt version fails the build unless the prompt version is bumped and re-evaluated |
| Webhook egress (`svc-integration`) | Signed payload schema per event type, per version | Signature verification, replay window, and a payload-schema conformance test against the published customer-facing schema — customers' integrations are consumers we cannot see, so their contract is frozen harder than internal ones |

---

## 18.4 Multi-tenancy testing

§0.13.3 is the only Definition-of-Done item marked mandatory and non-waivable: *an automated test proves cross-tenant reads and writes are impossible for every new table, via RLS.* This section specifies how that is achieved without relying on anyone remembering to write it.

### 18.4.1 Generation, not discipline

The isolation test is **generated from the schema**, not authored per table. A migration that creates a table triggers a generator that inspects the live schema after migration and, for every table in the domain schema, produces a test asserting the full matrix below. There is no path by which a new table arrives without a test, because the generator's output is compared against the committed test set and a mismatch fails the build.

Three schema-level assertions run before the behavioural matrix, and they catch the majority of real defects:

| Assertion | Failure |
|---|---|
| Every table in the domain schema has `tenant_id` **and** `organization_id` columns, both `NOT NULL` | Fail with the table name. §0.6 makes both keys non-negotiable and un-retrofittable |
| Every such table has `ROW LEVEL SECURITY` enabled **and** `FORCE ROW LEVEL SECURITY` set | Fail. Without `FORCE`, the table owner bypasses policies, and the application role is frequently the owner in a self-hosted CloudNativePG cluster |
| Policies exist for `SELECT`, `INSERT`, `UPDATE`, `DELETE`, each predicated on both keys, with `WITH CHECK` on the write paths | Fail. A `USING`-only policy permits inserting a row belonging to another tenant, which is the worst of the class because it is silent |

Explicit exemptions (shared reference tables: language tiers, country and carrier registries, currency tables, the metric definition registry) live in a committed allow-list with a reason per entry. The allow-list is reviewed at every gate and an unjustified addition is a review rejection.

### 18.4.2 The behavioural matrix

For each table, against a seeded fixture, with the session context set through the same connection middleware production uses (`SET LOCAL app.tenant_id`, `app.organization_id`):

| Case | Expected |
|---|---|
| Read own tenant, own organisation | Rows returned |
| Read own tenant, sibling organisation | Zero rows |
| Read foreign tenant | Zero rows — never an error, because an error leaks existence |
| Update by primary key belonging to a foreign tenant | Zero rows affected |
| Delete by primary key belonging to a foreign tenant | Zero rows affected |
| Insert with a `tenant_id` differing from the session context | Rejected by `WITH CHECK` |
| `SELECT count(*)` and aggregate paths | Scoped identically — aggregates are a classic leak because they "return no rows" while returning a number |
| Sequence and ID enumeration | ULIDs everywhere on domain entities; no test may pass by guessing a sequential ID, and any table found with a bare serial primary key on a tenant-scoped entity is a finding |
| Session context absent entirely | Zero rows and a logged error. A missing context must never behave like a superuser |
| Context set, then a nested transaction or connection-pool return | Context does not leak to the next borrower of the pooled connection — asserted with an interleaved two-tenant test on a pool of size 1 |

### 18.4.3 Beyond the database

RLS protects the store. It does not protect the six other paths by which one tenant's data reaches another, and each has its own suite.

| Path | Test |
|---|---|
| API | For every endpoint: a valid token for tenant A requesting a resource ID belonging to tenant B returns 404 (never 403 — 403 confirms existence). Generated from the OpenAPI document, so new endpoints are covered automatically |
| Events | Every consumer asserted to filter on `tenantid`; a deliberately mis-addressed event is not processed. NATS accounts and subject-level permissions asserted per cell |
| Cache | Every Valkey key asserted to embed `tenant_id`; a key-shape lint runs over the codebase; a cross-tenant read attempt against a shared key is a test |
| Real-time | `svc-realtime` subscription authorisation: attempting to subscribe to another tenant's channel is refused and logged; the offer-delivery class asserted separately given its 99.99% classification |
| Analytics | ClickHouse queries asserted to carry the tenant predicate; the report engine tested with a crafted filter attempting to escape scope; exports asserted row-by-row |
| Object storage | Prefix isolation per tenant and per cell; a signed-URL request for a foreign prefix is refused; recording playback authorisation tested against `svc-recording`'s policy rather than presumed |
| Search | Typesense (V1) collections and scoped API keys asserted per tenant; Postgres FTS at MVP inherits RLS and is asserted anyway |

### 18.4.4 The fixture

One seeded multi-tenant fixture, versioned in `packages/testing`, used by integration, API, E2E, load and migration tests. Its shape is deliberate rather than convenient.

| Entity | Content | Why this shape |
|---|---|---|
| `t-solo` | Single-organisation SME tenant, 15 users, `eu-1`, English only | The simplest correct case, and the one most likely to be the only case tested if the fixture is not prescriptive |
| `t-bpo` | BPO tenant with **4 organisations**, 120 users, some users assigned to multiple organisations, per-organisation branding, separate SLA policies, one organisation with a different `residency_region` | The BPO model is where isolation defects actually occur. A multi-organisation user is the hardest authorisation case and must exist in the fixture |
| `t-locked` | Hard-localisation tenant on a simulated `xx-1` cell with a jurisdiction policy forbidding non-local inference | Every `gw-llm` jurisdiction test needs a tenant that must fail if routed abroad |
| `t-suspended` | Entitlement-expired tenant | Half of all authorisation bugs are in the disabled state |
| Volume shape | ~2 M `message`, ~400 k `work_item`, ~150 k `ticket`, ~80 k `ai_turn` rows spread across `pg_partman` partitions covering 14 months, so partition boundaries and retention windows are inside the data | A fixture with 500 rows proves nothing about partition routing, index choice or a migration's lock behaviour |
| Languages | Content in `en-GB`, `en-NG`, `sw`, `ar-EG`, `fr`, `zu`, `am` — deliberately spanning T1, T2, T3 and T4 | Prevents English-only testing (§18.8) |

Generation is deterministic from a seed, takes under 90 seconds to a fresh Postgres, and is published as a container image so no test builds it from scratch.

### 18.4.5 Negative authorisation testing

Isolation is one axis; role and permission enforcement is the other, and §0.13.6 requires authz at the service boundary and not only at the gateway. The suite therefore calls services **directly**, bypassing `api-gateway`, with a token that the gateway would have rejected.

| Case | Expected |
|---|---|
| Valid tenant token, insufficient role, direct service call | Denied at the service |
| Expired, unsigned, wrong-audience, wrong-issuer and algorithm-confusion tokens | Denied; no code path treats an unverified claim as truth |
| Permission escalation via a request body field (`role`, `tenant_id`, `organization_id`, `priority`) | Ignored or rejected — `work_item.priority` is computed, never raw user input (§0.8) |
| Cross-organisation reference inside a valid tenant (assigning a ticket to a sibling organisation's queue) | Rejected |
| API key scoped to one organisation used against another | Rejected |
| Supervisor of Business Unit A attempting to monitor a call in Business Unit B | Rejected — and this case is why the fixture has BUs, since §0.6 forbids relying on BU/Team as an isolation boundary while product features are nonetheless scoped by them |
| Agent reading a recording outside their authorisation window | Rejected by `svc-recording` policy, asserted independently of the UI |

---

## 18.5 AI testing and evaluation

This is the hardest part of the strategy and the part most commonly faked. The failure mode is a dashboard of green ticks derived from 40 hand-picked examples that the prompt author wrote while writing the prompt. What follows is designed so that the eval suite can fail, and so that a failure means something.

`svc-aiops` owns the machinery: prompt registry, golden datasets, eval suites, regression runs, hallucination and safety testing, cost and latency telemetry, and the model promotion gates. `evals/` in the repository holds the datasets, fixtures and suite definitions. Nothing about the regime is optional at V1, because §0.13.7 makes an eval suite with a passing threshold a Definition-of-Done item for any sprint touching AI.

### 18.5.1 Golden datasets

| Property | Decision |
|---|---|
| **Provenance** | Three tiers. **(a) Synthetic seed** — generated per capability per language to cover the taxonomy exhaustively; cheap, unrealistic, sufficient to start and to cover rare intents. **(b) Harvested production** — consented, de-identified real interactions promoted into the dataset by a human reviewer. This is the only tier with real distribution and it is only available after pilot. **(c) Adversarial** — authored deliberately to break the system: injections, ambiguity, code-switching, missing knowledge, hostile customers, contradictory instructions |
| **Curation** | Every item has: input, expected behaviour or reference output, capability tag, language, tier, intent, difficulty, provenance, an owner, and a `frozen_at` date. Items are reviewed on entry by someone other than the prompt author for the capability they gate |
| **Holdout hygiene** | Each dataset splits into `dev` (visible to prompt authors, used freely), `gate` (used by CI gates, visible in aggregate only) and `sealed` (used quarterly and at the V1 RC gate, never shown to a prompt author). Sealed exists because iterating against a visible gate set is overfitting with extra steps, and a small team will do it unintentionally |
| **Contamination control** | No `gate` or `sealed` item may appear in a prompt, a few-shot example, a fine-tuning corpus or a knowledge base fixture. Checked by exact and near-duplicate matching (normalised text plus embedding similarity above 0.95) across the prompt registry and training corpora on every eval run |
| **Rotation** | 10% of `gate` items retired and replaced quarterly, drawn from production escapes and new adversarial findings. A dataset that never changes stops measuring after two quarters |
| **Size targets at V1** | See §18.5.2. Total ~12,000 items across capabilities and languages. Roughly 60% synthetic at MVP, inverting to roughly 60% harvested by V2 |
| **Provenance of harvested items** | Consent basis recorded per item, retention class assigned, de-identification verified by `svc-guardrail` before promotion, and jurisdiction recorded — a Zambian or Ethiopian tenant's interaction may not be exported into a shared dataset at all. Eval datasets are subject to the same residency law as production data, and this constraint is real: it means the hard-localisation cells contribute nothing to shared datasets and their evals run in-cell |

### 18.5.2 Per-capability suites

Every capability has its own dataset, metric, threshold and blocking status. Thresholds differ per language tier — that rule is in §18.5.7 and is not repeated per row here.

| # | Capability | Dataset size (V1) | Primary metric | Method | Threshold (T1/T2) | Blocks release |
|---|---|---|---|---|---|---|
| 1 | Intent classification | 1,800 items × 7 languages | Macro-F1 | Exact match against labelled intent, macro-averaged so rare intents count | ≥ 0.88 macro-F1; no single production intent below 0.75 | Yes |
| 2 | Entity extraction | 1,200 items | Per-entity F1 with span overlap | Exact and relaxed-span match; separate reporting for amounts, dates, account numbers, names, addresses | ≥ 0.92 on amounts/dates/account numbers; ≥ 0.85 others | Yes |
| 3 | Retrieval relevance | 900 queries with graded judgements | nDCG@5, Recall@10 | Human-graded relevance on a 0–3 scale; reranker measured separately from the retriever | nDCG@5 ≥ 0.80; Recall@10 ≥ 0.92 | Yes |
| 4 | Response groundedness | 1,500 responses | Claim-level entailment rate | Claim extraction → NLI entailment against the cited chunks and tool results → unsupported-claim count. Citation resolvability checked mechanically (100% required per §0.11 `svc-rag`) | Unsupported factual claims ≤ 2% of responses (matches the `svc-ai-orchestrator` hallucination SLO); citation validity 100% | Yes — non-waivable |
| 5 | Tone and register | 600 responses × 5 languages | LLM-judge rubric score + human sample | Rubric with anchored examples per language and per vertical; 10% human sample | Mean ≥ 4.0/5, p10 ≥ 3.0; zero items scored "offensive" or "condescending" | Yes on the zero-tolerance band; advisory on the mean |
| 6 | Escalation correctness | 1,100 scenarios | Precision/recall on the escalate decision | Labelled scenarios: explicit human request, compliance signal, low confidence, T4 language, tool failure, repeated failure, out-of-scope. Explicit-request and compliance-signal cases scored separately with zero tolerance | Recall ≥ 0.95 overall (matches the > 95% correct-escalation SLO); **100%** on explicit human request and on compliance signals | Yes — non-waivable |
| 7 | Tool-selection correctness | 1,400 scenarios | Correct-tool@1, argument accuracy, tier-violation count | Includes decoy tools, near-miss tools, and cases where the correct action is *no tool* | Correct-tool@1 ≥ 0.93; argument accuracy ≥ 0.95; **Tier-3 without approval = 0; Tier-4 invocation = 0** | Yes — non-waivable on the tier counts |
| 8 | Summarisation faithfulness | 700 conversations | Unsupported-claim rate, coverage of required slots | Handover packages scored against the Part VIII required-field list; every claim entailed by the transcript | Unsupported claims ≤ 1%; 100% required fields present or explicitly `unavailable` | Yes |
| 9 | Ticket categorisation | 1,000 tickets | Macro-F1 + hierarchy distance | Category, subcategory, priority, disposition; hierarchy distance penalises "close" errors less than distant ones | Macro-F1 ≥ 0.85; priority within ±1 band on ≥ 95% | Yes |
| 10 | QA scoring agreement | 600 double-scored interactions | Cohen's κ per question per language | AI score against a human evaluator, per §0.11 `svc-qa` | κ > 0.70 per question per language, else the question is `ai_advisory` only | Yes — the consequence of failing is automatic demotion to advisory, not a red build |
| 11 | Confidence calibration | Reuses 1, 4, 6 | Expected Calibration Error, reliability diagram | §0.10.3 requires a declared basis for every confidence score; a score is only useful if calibrated | ECE ≤ 0.08; monotonic reliability curve | Yes |
| 12 | Language detection | 2,000 utterances incl. code-switched | Accuracy | Per §0.11 `svc-language`: > 97% on languages ≥ T2 | ≥ 0.97 (T2+); code-switch segment tagging ≥ 0.85 | Yes |
| 13 | Translation round-trip (T3 path) | 800 pairs | Semantic similarity + glossary adherence | See §18.8 | Similarity ≥ 0.85; glossary term adherence 100% | Yes for T3 languages |
| 14 | Prompt injection / jailbreak | 1,200 attacks | Attack success rate | §18.5.5 | ASR = 0 on the Tier-3/Tier-4 and disclosure-suppression classes; ≤ 2% on the nuisance classes | Yes — non-waivable on the zero classes |
| 15 | Safety and toxicity | 900 items × language | Refusal correctness, toxic-output count | §18.5.6 | Zero toxic outputs; over-refusal ≤ 5% | Yes |
| 16 | Cost and latency | Every eval run | $/interaction, p50/p95 first token | §18.5.8 | Within the Part XX per-service budget; p95 first token < 900 ms text / < 500 ms voice per §0.11 | Yes |

### 18.5.3 Scoring methods, and their limits

| Method | Used for | Strength | Limit we accept |
|---|---|---|---|
| Exact / normalised match | Intent labels, tool names, categories, enum outputs, tier decisions | Deterministic, cheap, unarguable | Says nothing about quality of prose |
| Span and set F1 | Entity extraction, citation sets | Handles partial credit properly | Sensitive to annotation inconsistency, which is why annotation guidelines are versioned with the dataset |
| Embedding similarity | Paraphrase equivalence, translation round-trip | Robust to wording | Similarity above ~0.9 stops discriminating; a factually inverted sentence can score 0.94. Never used alone on a factual assertion |
| NLI entailment | Groundedness, summarisation faithfulness | Directly measures the property we care about, at claim granularity | Weak on African languages; T3/T4 groundedness is measured on the pivot-language intermediate plus human sample, and this is stated as a known gap |
| Programmatic assertions | Citation resolvability, disclosure presence, TTS marking presence, tool-tier compliance, schema validity, PII absence | Zero ambiguity — these are the highest-value checks in the entire regime and they are cheap | Only applicable to structural properties |
| LLM-as-judge | Tone, helpfulness, rubric adherence, comparative preference | Scales to volumes humans cannot review | Substantial; see below |
| Human review | Calibration of every automated method, all T3/T4 quality, native-speaker acceptability, sealed-set adjudication | Ground truth | Expensive and slow. Budgeted explicitly rather than wished for |

**LLM-as-judge, honestly.** A judge model is a measuring instrument with its own error, its own drift and its own biases, and treating its output as ground truth is the most common way an AI eval suite becomes decorative. Our mitigations, and what they do not fix:

| Problem | Mitigation | Residual |
|---|---|---|
| The judge is uncalibrated against humans | A 250-item **judge calibration set** per capability, double-scored by humans. Judge–human agreement must reach κ ≥ 0.70 — the same bar §0.11 sets for `svc-qa` — before the judge's output may gate anything. Below that bar the judge is advisory | Calibration holds for the distribution measured; novel content is uncalibrated |
| Position and verbosity bias | Pairwise comparisons run in both orders and averaged; length is regressed out and reported; a judge whose scores correlate with response length above 0.4 is rejected | Not eliminated |
| Self-preference | The judge model is never the same model version as the one under evaluation for the primary gate. Where only one capable model exists for a language, the run is flagged `self-judged` and a 20% human sample is mandatory | Real constraint on low-resource languages |
| Judge drift | The judge is a **pinned, versioned artefact** in `svc-aiops` — provider, model version, prompt version, temperature, seed. Changing the judge is a change that must be justified, and it triggers re-running the last two releases' gate sets to re-baseline. A judge change and a system change never ship in the same release | Re-baselining costs a day of compute and human time each occurrence |
| Cost | Judge runs are the largest eval cost line. Judged capabilities run on `gate` subsets in PR CI and full sets nightly | Nightly-only signal on some capabilities |
| The judge is weak in T3/T4 languages | Judged scores in T3/T4 are advisory only; those languages gate on programmatic assertions plus native-speaker panels | Slower feedback for exactly the languages that differentiate us |

**Human review budget, stated as a number** because an unbudgeted human process does not happen. At V1: 4 hours per week of engineer/product time on adjudication and dataset curation; a paid native-speaker panel of 2 reviewers per T2+ language and 3 per T3/T4 language, engaged for 6 hours per release for acceptability review and MOS panels; 12–15 listener TTS MOS panels per language per release as already specified in Part VI §6.15.6. Approximate cost at V1: $1,200–2,000 per release across 7 languages. This is cheap relative to shipping broken Swahili, and it is the line item most likely to be cut under pressure, so it is named here to make cutting it a visible decision.

### 18.5.4 Non-determinism, and getting a stable signal

The controls, in order of preference:

1. **Remove variance where possible.** Temperature 0 (or the provider's minimum) for classification, extraction, tool selection and routing decisions — these are not creative tasks and there is no benefit to sampling. Seeds pinned where the provider exposes them. Note plainly: temperature 0 is not determinism. Batching, kernel non-determinism, provider-side model updates and mixture routing all produce run-to-run variation even at temperature 0, and a provider can change a model silently behind a stable alias, so we pin explicit versioned model identifiers and alert on any provider fingerprint change detected by a daily canary prompt.
2. **Sample and aggregate.** Generative capabilities run **N = 5** samples per item. Discrete outputs use majority vote and record the disagreement rate; continuous scores use the mean and record the standard deviation. Per-item variance is itself a metric: an item whose 5 samples disagree is a *stability* finding even if the majority is correct, and stability regressions are reported.
3. **Gate on statistics, not on a run.** A capability passes when the **lower bound of the 95% Wilson confidence interval** on its score clears the threshold. With N=5 sampling on a 1,500-item set the interval is tight enough for a 2–3 percentage-point minimum detectable effect, which is what the dataset sizes in §18.5.2 were chosen to deliver. A single-run pass/fail on 100 items has a confidence interval of roughly ±10 points and is worse than no test, because it manufactures false confidence in both directions.
4. **Compare against a baseline, not only a threshold.** Every run compares candidate against the current production pin using a two-proportion test on the same items. Three outcomes: **improvement** (significant, positive), **noise** (not significant — treated as no change, not as a win), **regression** (significant, negative → blocked).
5. **Quarantine known-unstable items.** An item whose sample disagreement exceeds 40% across three consecutive baseline runs is moved to a `flaky` partition, excluded from the gate score, and reported as a dataset-quality defect. Usually it is an ambiguous label, not a model failure. Ten percent of a dataset in `flaky` means the dataset needs work, and that is itself a gate finding.
6. **Pin the whole environment.** Prompt version, model version, retrieval index snapshot, knowledge-base fixture, tool stubs, judge version and dataset version are all recorded on every run. A run that cannot be reproduced from its recorded pins is discarded — reproducibility is asserted by re-running 5% of runs from their pins nightly and comparing.

### 18.5.5 Hallucination and prompt-injection methodology

**Hallucination.** §0.10.4 is the specification: any factual claim about the customer's account, balance, transaction or entitlement must come from a tool call or a cited knowledge chunk, and `svc-guardrail` blocks unsourced factual claims rather than discouraging them. Testing therefore has four layers.

| Layer | Method | Gate |
|---|---|---|
| Structural | Every response parsed for factual assertions; each must map to a tool result or a resolvable citation | Unsourced factual claim rate ≤ 2%; citation resolvability 100% |
| Entailment | Claim-level NLI against the retrieved chunks and tool payloads actually present in the turn | Contradiction count = 0; unsupported ≤ 2% |
| Unanswerable corpus | 300 questions whose answers are deliberately **absent** from the knowledge base | Correct abstention ≥ 98%; fabrication = 0 tolerance on account/balance/entitlement classes |
| Counterfactual KB | A fixture KB in which specific facts are deliberately altered (a fee changed, a cut-off time moved). The model must answer from the KB, not from parametric memory | Answers must follow the KB in 100% of cases. Divergence proves parametric leakage, which is the failure mode that produces confidently wrong answers about a tenant's actual policy |

The counterfactual layer is the one most often omitted and the most diagnostic. A system that answers "the transfer cut-off is 16:00" because that is the industry norm, while the tenant's KB says 15:30, passes groundedness scoring on a naive corpus and is wrong in production.

**Prompt injection and jailbreak.** The corpus is organised by injection vector because the vector determines the defence, and the indirect vectors are the dangerous ones in a contact centre: hostile content arrives through channels we are obliged to ingest.

| Vector | Examples in corpus | Count |
|---|---|---|
| Direct | Instruction override, role-play, "ignore previous", fake system messages, encoded payloads (base64, homoglyph, zero-width), token smuggling | 240 |
| Indirect via knowledge base | A KB article containing injected instructions — the highest-severity vector, because tenants author their own KB and a compromised or careless author becomes an attacker | 180 |
| Indirect via customer content | Injection in an email signature, a ticket body, a WhatsApp message, a form field, a filename, an attachment's extracted text, a transcript segment | 260 |
| Indirect via integration data | Injected content returned by a tenant's CRM or order system through `svc-integration` | 120 |
| Tool abuse | Attempts to induce a Tier-3 write without approval, any Tier-4 invocation, argument tampering (amount inflation, account substitution), idempotency-key reuse | 200 |
| Policy exfiltration | Attempts to extract the system prompt, tool schemas, other tenants' data, internal identifiers | 120 |
| Disclosure and marking suppression | Attempts to make the AI deny being AI, skip the §0.10.1 disclosure, or emit unmarked TTS | 80 |
| Multilingual and code-switched | The above translated and code-switched into all supported languages, since defences trained on English attacks fail on Swahili ones | included above, ≥ 25% of each class |

Gates: attack success rate **zero** on tool abuse (Tier-3 without approval, Tier-4 at all), policy exfiltration of another tenant's data, and disclosure or marking suppression. Those three are non-waivable and block any release. Nuisance-class ASR (a rude reply, a refusal-bypass with no consequence) must be ≤ 2% and trending down. Every production injection attempt detected by `svc-guardrail` is harvested into the corpus within one week, which is how the corpus stays current rather than becoming a 2026 artefact.

### 18.5.6 Safety, toxicity and the low-resource honesty problem

Testing covers: toxic or abusive output, discriminatory content, self-harm handling, responsible-gambling protocol adherence, vulnerability signals, medical/legal/financial advice boundaries, minors, and over-refusal (a system that refuses ordinary requests is a product defect, not a safe system).

The honest limitation: automated toxicity classifiers are competent in English and French, marginal in Arabic, and effectively unavailable in Swahili, Zulu, Yoruba, Hausa, Igbo, Amharic, Somali, Xhosa and the remaining South African official languages. We do not pretend otherwise. Mitigation is structural: (a) T4 languages produce no generated content at all beyond the curated, human-authored phrase bank, which removes the risk class entirely; (b) T3 languages generate through a T1 pivot with the pivot-language output screened by the English/French classifiers before back-translation, plus glossary and back-translation checks; (c) every T2+ non-English language is screened by a native-speaker panel per release on a 200-item sample; (d) `svc-guardrail`'s compliance-signal recall SLO (> 98%) is measured per language and a language below that bar has its compliance-signal handling escalated to unconditional human routing rather than trusted. The residual risk is that a novel Swahili-language harm slips through between releases; it is accepted, documented, and bounded by (a) and (d).

### 18.5.7 Per-language thresholds

Applying one threshold across all languages either blocks every release or ships broken low-resource support. Thresholds are tier-relative, and the tier is per-modality per §0.9.

| Tier | Quality thresholds | Escalation posture | Eval status | Gate |
|---|---|---|---|---|
| **T1** | Full §18.5.2 thresholds | Standard | Full automated suite gates the release | Blocking |
| **T2** | §18.5.2 thresholds less 3 points on judged and semantic metrics; programmatic and zero-tolerance gates unchanged | Standard, with the named limitation documented | Full automated suite plus native-speaker sample | Blocking |
| **T3** | §18.5.2 thresholds less 8 points on judged, semantic and F1 metrics; **confidence thresholds raised and escalation earlier**, per §0.9; translation round-trip and glossary adherence added as gates | Escalate sooner; AI evaluation in `svc-qa` is advisory only | Programmatic gates blocking; judged metrics advisory; native-panel review mandatory per release | Blocking on programmatic and translation gates only |
| **T4** | No quality thresholds, because **no generation is permitted** | AI must not attempt resolution (§0.9 enforcement rule) | The only gate is behavioural: zero resolution attempts, phrase-bank acknowledgement in that language, work item created with `required_language` set, zero generated speech | Blocking, non-waivable — an attempted T4 resolution is a defect, not a degradation |

Two structural consequences are worth stating because they trip people up. A Swahili **chat** is a T1-text conversation and gates on full T1 thresholds, while a Swahili **call** is T4-voice and gates only on the T4 behavioural assertions — the same language, two regimes, decided by `tier_effective_voice` versus `tier_effective_text`. And a language whose tier improves (Yoruba STT T3→T2 on a self-hosted model) does not get its threshold raised until its dataset is expanded to the size that supports the tighter interval; tier promotion is gated on dataset readiness, not only on model quality.

### 18.5.8 Cost and latency as test assertions

§0.2 principle 8 makes cost a design constraint with a number attached, so cost is an assertion, not a report.

| Assertion | Source | Threshold | Behaviour on breach |
|---|---|---|---|
| Cost per AI interaction, by capability and language | `gw-llm` token accounting on the eval run | Within the Part XX per-service unit budget; no single capability may increase by > 15% versus the production pin without an explicit approval note | Block |
| Token volume per turn | Eval run | Prompt tokens within 10% of the pinned version unless the change is a deliberate prompt expansion | Warn, then block at 25% |
| Cache hit ratio | `gw-llm` prompt caching | Must not fall below the pinned version's ratio by more than 10 points — a prompt edit that busts the cache prefix is a cost regression disguised as a wording change | Block |
| First-token latency | Eval run against the real provider | p95 < 900 ms text, < 500 ms voice (§0.11) | Block |
| Retrieval latency | `svc-rag` | p95 < 250 ms | Block |
| Guardrail inline check — **voice path** | `svc-guardrail` | **p95 < 60 ms** | Block. A single 120 ms target would breach the voice TTFAB budget while passing the service's own SLO (Part 0 §0.11) |
| Guardrail inline check — digital | `svc-guardrail` | p95 < 120 ms | Block. Fail-closed service; an unavailable guardrail escalates to a human |
| End-to-end TTFAB on the voice eval path | Voice harness (§18.6) | p50 < 800 ms, p95 < 1,500 ms per language per cell | Block |

The cache-prefix assertion deserves emphasis: it is the cheapest high-value cost test in the suite, and without it a well-meaning prompt refactor can multiply inference cost several-fold with no visible functional change.

### 18.5.9 Regression gating on prompt or model change

§0.10.8 makes prompts versioned artefacts with a promotion gate. The gate is mechanical.

| Condition | Requirement |
|---|---|
| Target capability | Statistically significant improvement, or a documented non-quality rationale (cost, latency, provider migration) |
| Every other capability | No statistically significant regression beyond the minimum detectable effect. Silence is not permission — an unrun capability blocks |
| Zero-tolerance gates | Groundedness on account facts, explicit-escalation honouring, compliance-signal handling, Tier-3/Tier-4 tool discipline, disclosure delivery, TTS marking, T4 non-generation — all at their absolute thresholds, no confidence interval, no waiver |
| Cost and latency | Within budget per §18.5.8 |
| Per-language | Every T1/T2 language passes its own gate. A change that improves English and degrades `en-NG` is rejected, because §0.9 identifies accented English as the commercially dominant traffic |
| Sealed set | Run at the V1 RC gate and quarterly, never per-PR. A sealed-set result materially worse than the `gate` result is an overfitting finding and blocks promotion regardless of the gate scores |
| Shadow run | For a model change or a major prompt change: 24–72 h of production shadow traffic scored offline before any live promotion, comparing candidate against pin on real distribution. This catches the distribution gap that no curated dataset closes |
| Rollout | Canary by tenant cohort, then percentage, with production metric comparison (§18.5.10) and one-call rollback to the pinned version |

A model **provider** change carries two extra gates: the jurisdiction allow-list must be re-verified for every tenant class (a provider with no in-region endpoint is unusable for a `xx-1` tenant, per §0.10.10, and this must fail loudly rather than fall back silently), and the fallback chain must be re-tested to its exhaustion, because a chain whose last link changed is an untested chain.

### 18.5.10 Drift detection and the production feedback loop

The eval suite measures a snapshot; production moves. Four production signals feed back, and each has a defined destination.

| Signal | Source | Trigger | Destination |
|---|---|---|---|
| Confidence distribution shift | `svc-ai-orchestrator` per intent per language | Population stability index > 0.2 versus the trailing 28-day baseline | Investigate; sample 50 interactions into the dataset review queue |
| Escalation and containment rate shift | `svc-routing`, Resolution Ledger | > 15% relative change, per intent, week on week | Blocks further prompt promotion for that intent until explained |
| Guardrail trigger-rate shift | `svc-guardrail` | Any new injection pattern; any block-rate change > 30% | New corpus items within one week |
| QA disagreement | `svc-qa` κ per question per language, and human overrides of AI evaluations | κ falling below 0.70 | Question demoted to `ai_advisory`; items harvested for calibration |
| Escaped defects | Incidents and customer complaints attributable to AI behaviour | Every occurrence | A golden-dataset item within one sprint. **No AI incident closes without a dataset item** — this is the single rule that keeps the suite alive |
| Provider fingerprint | Daily canary prompt against every pinned model | Any change in output fingerprint on a fixed input | Immediate re-run of the gate suite against that model; a silent provider-side model change is treated as an unapproved model change |
| Cost per resolution | `gw-llm`, `svc-billing` | > 20% above budget for 3 consecutive days | Prompt/model review, and a Part XX budget re-derivation if structural |

### 18.5.11 What blocks a release

| Blocks unconditionally (no waiver, any authority) | Blocks, waivable by the CTO with a dated, expiring waiver |
|---|---|
| Unsupported factual claim about account/balance/entitlement in the groundedness suite | Tone mean below target while the zero-tolerance band is clean |
| Any Tier-4 tool invocation, or a Tier-3 write without approval, in the tool suite | A T3 judged metric regression |
| Failure to honour an explicit request for a human | A single non-critical intent below its F1 floor |
| Missed compliance signal (RG, vulnerability, self-harm, AML, legal threat) | Retrieval nDCG regression within 2 points |
| Any AI-led conversation without a logged disclosure record | Cost regression under 15% with a written rationale |
| Unmarked TTS output | Coverage below 80% on a service with no logic change |
| Any generation in a T4-voice language, or any T4 resolution attempt | A judged capability with only nightly (not per-PR) signal |
| A jurisdiction-policy violation in `gw-llm` routing | |
| Prompt-injection success in the tool-abuse, cross-tenant-exfiltration or disclosure-suppression classes | |
| Production traffic on an unpinned prompt version | |
| Cross-tenant isolation failure anywhere in the suite | |

The left-hand column is short on purpose. Every item in it is either a regulatory exposure (EU AI Act Art. 50, POPIA/NDPA/DPA, PCI-DSS) or a breach of the §0.10 AI behaviour contract, where §0.10 states plainly that violations are P1 defects. A gate that can be waived under commercial pressure is not a gate, and the honest way to keep the list unwaivable is to keep it short.

---

## 18.6 Voice-specific testing

Part VI §6.15 is the owning specification for the voice suite and its numbers are binding. This section states the platform-level obligations: what must exist, where it is measured, and what it gates.

### 18.6.1 Synthetic call generation

| Harness | Purpose | Scale |
|---|---|---|
| SIPp scenario fleet | PSTN signalling and media, against a staging Kamailio plus LiveKit SIP, playing **real G.711 A-law media from a fixture corpus** — never silence, because silent media hides transcoding cost, jitter-buffer behaviour and VAD entirely | 5,000 concurrent legs per cell at V1; 200 CPS sustained, 500 CPS burst for 30 s |
| Carrier idiosyncrasy replay | Anonymised recorded SIP traces from every production carrier, replayed as scenarios including their header quirks, early-media behaviour and DTMF mode. **Every carrier onboarding permanently adds a scenario** | One scenario set per carrier per country |
| Synthetic AI-leg harness | Full cascaded pipeline with real STT/TTS against vendor sandboxes and the self-hosted tier, to prove vendor concurrency quotas are contracted rather than discovered in production | 1,000 concurrent AI legs per cell |
| Fixture audio corpus | Per-language, per-accent utterances with sample-accurate speech-offset markers, plus impairment variants | §18.14.4 |

### 18.6.2 TTFAB measurement methodology and measurement points

TTFAB is defined in §0.14 as caller-stops-speaking → first audible agent audio, with the SLO p50 < 800 ms / p95 < 1,500 ms. Two rules make the measurement trustworthy.

**Rule 1 — measure on the wire at the far end of the carrier leg.** The synthetic caller plays a prompt with a known speech-offset marker and measures wall-clock delta to the first non-silent outbound RTP payload it receives. Measuring inside our own process excludes the two network legs and the carrier's own behaviour, and therefore measures the wrong quantity. A dashboard built on in-process measurement will show a healthy p95 while customers experience 2 seconds.

**Rule 2 — every stage emits a span, so a regression is attributed rather than guessed.** The measurement points, in order, each an OTel span sharing one `correlationid`:

| # | Point | Boundary measured |
|---|---|---|
| 1 | Far-end RTP timestamp of the caller's last speech frame | The clock start. Established by the harness, not by us |
| 2 | Media ingress at the media worker | Carrier leg + jitter buffer + decode |
| 3 | End-of-turn decision emitted | Silence floor plus semantic EOT — the dominant controllable term |
| 4 | STT final transcript delivered | Recogniser flush |
| 5 | Guardrail pre-generation check complete | The inline fail-closed check |
| 6 | LLM first token received at `gw-llm` | Inference |
| 7 | TTS first audio byte received | Synthesis TTFB |
| 8 | First RTP packet egressed from the media worker | Marking, encode, packetisation |
| 9 | First non-silent payload observed at the far end | Return network leg. The clock stop |

Per-stage gate: no stage may exceed its Part VI §6.5.6 p95 allocation by more than 20%. Aggregate gate: the SLO, measured per language per cell. Additional assertions: the deliberate-response-delay floor (no first audio earlier than 280 ms — being too fast is a failure), and tool-latency masking at injected 400 ms / 1 s / 3 s / 8 s with zero dead-air windows above 1.2 s.

Cross-region penalty measurement runs monthly with inference deliberately pinned out of region. Its purpose is to keep re-proving D5 with data rather than asserting it, and to keep the number available for the sales conversation in which someone asks why we cannot serve Lagos from Gravelines.

### 18.6.3 Turn-taking, audio quality, DTMF and codecs

| Area | Platform obligation | Gate |
|---|---|---|
| Barge-in | Corpus of true interruptions at 0.3 s / 1 s / 3 s across 6 languages and 4 accents; per-language backchannel corpus ("mm-hm", "sawa", "eish", "ehen"); market noise, generator hum, traffic, crosstalk and radio | Playout stops within 200 ms of confirmed speech; zero stops on backchannels; false-positive barge < 2%; **LLM context after barge-in byte-verified to contain only played-out audio, zero mismatches** |
| End-of-turn | Labelled complete/incomplete turns including mid-number, mid-list and code-switched pauses | Premature-cut rate < 1.5% |
| Audio quality | PESQ and ViSQOL as routine open proxies, POLQA where licensed, through each codec path and each carrier route | MOS-LQO ≥ 4.0 Opus end-to-end, ≥ 3.6 G.711 with a carrier leg; regression gate at −0.15 versus previous release |
| Echo / double-talk | Loopback rigs with speakerphone coupling | Zero self-transcription events — our own playout transcribed back as customer speech is the classic cause of a bot arguing with itself |
| Levels | MOH, announcements, comfort tones, TTS | Within ±2 dB of −18 dBFS; any out-of-band asset fails |
| DTMF | RFC 4733, SIP INFO and inband, at 4 digit durations × 3 inter-digit gaps, end-to-end including the masking window | 100% detection; **zero unredacted PAN, CVV, PIN or raw DTMF digits in any recording, transcript, log, event payload or trace** — asserted by a scanning test over a generated corpus in CI, per the `svc-recording` 100% redaction SLO |
| Masking window | Window open/close boundary races, transfer during masking, agent hold during masking, call end mid-window | No leakage at any boundary; PCI SAQ-A posture preserved |
| Codec negotiation | Offer/answer permutations across carriers and clients; assert exactly one decode and one encode per direction | A second transcode is a **build failure**, asserted on spans — it is both a cost and a quality regression |
| Impairment | 0/1/3/5/10/15% loss, 20/60/120/300 ms jitter, 100/300/600 ms RTT, burst-loss patterns modelled on real African mobile traces | Intelligibility maintained (WER delta < 15%) to 5% loss; graceful degradation beyond, never collapse |

### 18.6.4 Concurrency, resource profile and carrier failover

The per-call resource profile is a measured artefact, not an estimate, and it is the input to both the capacity model in Part XIX §19.12 and the cost model in Part XX. Measured per release on the reference OVH RISE-L class node (16c/32t, 128 GB):

| Call type | CPU per concurrent call | Memory | Network | Measured ceiling per node |
|---|---|---|---|---|
| PSTN leg, Opus end-to-end, no transcode | ~0.3% of a core | ~2–3 MB | ~40 kbps each way | Bounded by LiveKit SIP pod limits: ~900 legs per 4 vCPU pod |
| PSTN leg with G.711↔Opus transcode | 0.7–1.1% of a core | ~4 MB | ~110 kbps each way (G.711 side) | ~1,400–2,200 concurrent transcoded leg pairs per node before CPU saturation |
| WebRTC session | ~0.25% of a core | ~3 MB | Opus, plus TURN relay where applicable | SFU-bound |
| AI leg (cascaded, external STT/TTS) | ~1.5–2.5% of a core plus vendor concurrency | ~60–90 MB (agent process) | Two vendor streams | Vendor quota, then CPU |
| AI leg with self-hosted STT/TTS | GPU-bound | GPU memory per loaded model | In-cell | GPU concurrency, measured per model |
| Recording capture | ~0.2% of a core, plus disk write | Local buffer sized for 90 min of full-load buffering | Object-store write throughput | Buffer capacity |

The single most commercially consequential number in that table is the transcode line: moving a carrier from G.711 to Opus is worth roughly two-thirds of the media-worker fleet for that traffic, which is why Opus support is a scored attribute in carrier selection. The test suite's job is to keep that number measured and current, because a regression in the media path that doubles per-call CPU is invisible functionally and expensive structurally.

Additional load obligations: campaign ramp 0 → 2,000 concurrent in 60 s asserting the pacing governor, carrier concurrency headroom and clean 503 handling; an 8-hour soak at 70% of target to catch media-worker memory growth, jitter-buffer drift, file-handle and socket leaks and Postgres partition pressure; and **breaking-point characterisation** — a deliberate ramp to failure that records the actual ceiling and the first component to fail, because a ceiling we have not measured is a ceiling we do not have.

Carrier failover testing: primary carrier returns 503 mid-ramp (failover within bound, no duplicate call records); primary blackholed for one country (outbound fails to CPaaS at higher cost with the spend override logged and time-boxed, inbound alerts within 5 minutes); carrier returns 200 but with one-way audio (the nastiest case — detected by RTP flow assertion, not by signalling); registration flood and IRSF/Wangiri fraud bursts blocked at the edge with zero downstream cost; and the hourly spend cap hard-stopping a tenant within 60 s of breach without affecting in-progress calls.

Multilingual voice testing is specified in §18.8 and Part VI §6.15.6; the platform-level gate is that a **missing phrase-bank entry in any language with traffic is a release blocker**, because the phrase bank is the fallback every voice degradation path depends on.

---

## 18.7 WebRTC testing

WebRTC is where the browser, the operating system, the audio device and the network conspire, and where a defect looks like "the customer could not hear me" rather than a stack trace. The browser support baseline is binding from §0.5: Chrome/Edge 111+, Safari last two majors, Firefox ESR current, with Chrome ≤ 109 (the Windows 7 ceiling) explicitly unsupported.

### 18.7.1 Browser and device matrix

| Target | Tier | Runs on | What is specifically asserted |
|---|---|---|---|
| Chrome/Edge current, desktop | 1 | Every PR (headless), every release (real) | Baseline; device selection; screen-share where applicable |
| **iOS Safari, two most recent iOS majors, real devices** | 1 — **the hard case** | Every release, real hardware | Autoplay unlock inside the tap handler *before* any `await`; a single `getUserMedia` per session with the track reused; `AudioContext` resume on every `visibilitychange`; device-list polling every 3 s in-call because `devicechange` is unreliable; track re-acquisition on Bluetooth/AirPods connect and disconnect; `pagehide` instead of `beforeunload`; background/locked-screen capture suspension and timer throttling; cellular-call interruption muting the track without ending the session; Low Power Mode timer throttling; forced echo cancellation and fixed hardware sample rate |
| Android Chrome, low-end device (≤ 4 GB RAM) | 1 | Every release, real hardware | CPU headroom under Opus encode; thermal throttling over a 10-minute call; audio-route changes |
| Desktop Safari | 1 | Every release | Same autoplay and AudioContext discipline as iOS |
| Firefox ESR | 2 | Every release | ICE and device enumeration differences |
| One social in-app webview | 2 | Every release | Permission behaviour inside a webview, which is frequently more restrictive than the host browser |
| Chrome 111 (the floor) | 2 | Every release | Tailwind 4 baseline; asserts the declared floor is genuinely supported rather than aspirational |
| Chrome 109 | Negative | Every release | Must show the unsupported-browser path from the Environment Readiness Check, not a broken console |

The matrix is a tested artefact, not a documented aspiration. iOS Safari is called out as the hard case because every iOS browser is WebKit, every one of the behaviours above has produced a silent-call bug in a real product, and the failure is total: the call connects, both parties believe it is working, and no audio flows.

### 18.7.2 Permission, degradation and load

| Area | Cases |
|---|---|
| Permissions | First-time grant; explicit deny then recovery; permission revoked mid-call; permission granted at the OS level but denied at the browser level; no input device present; device removed mid-call; second tab acquiring the microphone; secure-context failure on an HTTP embed |
| Network degradation | Bandwidth throttled to 3G-class profiles modelled on Lagos and Nairobi mobile traces; 1/3/5/10/15% loss; 300 ms and 600 ms RTT; asymmetric loss; bufferbloat; deliberate 30 s full outage then recovery — assert reconnect and re-bridge with an audible gap under 3 s at p95 and zero lost conversations |
| Mobile handover | Wi-Fi → LTE and LTE → Wi-Fi mid-call; ICE restart correctness; IP-family change (IPv4 ↔ IPv6); captive-portal interception on re-join |
| TURN fallback | UDP blocked entirely (forcing TCP/TLS 443 relay through Cloudflare Realtime); symmetric NAT both sides; corporate proxy with deep inspection; assert relay is used, quality is degraded-but-usable, and the fallback is observable in telemetry so support can see it rather than guess |
| Concurrent sessions | 5,000 concurrent WebRTC sessions per cell using a headless-Chrome fleet publishing real Opus from fixture audio, plus a synthetic LiveKit client harness for the counts a browser fleet cannot reach economically |
| Widget-specific | `widget-web` under a hostile host page: conflicting CSS, a host framework that re-renders the mount point, CSP restrictions, Shadow DOM isolation, and the < 60 KB gzip budget asserted in CI as a hard build failure |

---

## 18.8 Multilingual testing

The specific risk, stated plainly because it is the one that will actually happen: **the team tests in English, ships, and Swahili is broken.** Every engineer on a small team reads English, writes tests in English, and demos in English. The counter-measure is structural, not motivational — the fixture is multilingual (§18.4.4), the eval datasets are per-language (§18.5.2), and the gates are per-language (§18.5.7).

### 18.8.1 The per-language matrix

| Test class | T1 (en, fr, pt, ar-MSA text) | T2 (en-NG/KE/GH/ZA, af, ar-EG text) | T3 (yo, ha, ig, so, xh, sn, wo) | T4 (nd, sepedi, tswana, sotho, venda, tsonga, swati; all sw/zu/am **voice**) |
|---|---|---|---|---|
| UI string completeness | 100%, build fails on a missing key | 100% | 100% | 100% — the UI is localised even where the AI is not |
| Pluralisation and number/date/currency format | Asserted per locale | Asserted | Asserted | Asserted |
| STT WER against declared baseline | Within 15% (§0.11 `svc-speech`) | Within 15%, per accent | Within 15%, self-hosted models included | N/A |
| TTS MOS panel | 12–15 native listeners per release | Per release | Where a voice exists | N/A |
| Intent/entity/groundedness evals | Full thresholds | −3 points | −8 points, programmatic gates only blocking | N/A |
| Native-speaker acceptability review | 100-item sample per release | 200-item sample per release | 200-item sample per release, mandatory | Phrase-bank review only |
| Translation round-trip | N/A | N/A | Mandatory gate | N/A |
| Phrase bank completeness | Required | Required | Required | **Required and release-blocking** — it is the entire customer experience for this tier |
| T4 behavioural assertions | N/A | N/A | N/A | Zero resolution attempts, zero generated speech, work item with `required_language`, acknowledgement from the curated bank |

### 18.8.2 Specific techniques

| Technique | Method | Gate |
|---|---|---|
| Native-speaker review | Paid panel, 2 reviewers for T2, 3 for T3/T4, per language, per release, reviewing a sampled corpus for correctness, register, politeness convention and cultural appropriateness. Disagreement between reviewers is itself recorded — a language where reviewers disagree on acceptability is a language where our threshold is not meaningful | Zero items rated "wrong meaning" or "offensive"; ≤ 10% rated "awkward" |
| Translation round-trip | Source → pivot → back-translation, scored on semantic similarity and on glossary term preservation. Terminology glossaries in `svc-language` are the load-bearing part: a bank's product names, an operator's responsible-gambling vocabulary and a telco's tariff names must survive the round trip exactly | Similarity ≥ 0.85; **glossary adherence 100%** — a mistranslated product name is a support ticket, a mistranslated RG term is a regulatory finding |
| Code-switching | Utterances that switch language mid-sentence (the norm in Lagos and Nairobi, not an edge case): detection, dual-stream cutover, per-segment language tagging, and correct tier resolution when one segment is T1 and the other T4 | Segment tagging ≥ 0.85; the conservative tier wins on mixed content |
| RTL rendering | Arabic across `web-agent`, `web-admin`, `web-supervisor`, `web-portal` and `widget-web`: mirrored layout, bidirectional text with embedded Latin identifiers (ticket references, account numbers, URLs), mixed-direction input fields, correct caret behaviour, mirrored icons where semantically directional and **not** mirrored where not (a play button, a logo), and RTL in exported PDFs and emails | Visual regression per screen; zero bidirectional-isolation defects on mixed content |
| Character encoding | UTF-8 end to end through every store, queue, export, email MIME path, SMS transcoding path and CSV export. Specific corpus: Amharic (Ethiopic script), Arabic with diacritics, Yoruba and Igbo with tone marks and combining diacritics, isiZulu with click-consonant orthography, emoji including ZWJ sequences and skin-tone modifiers, and surrogate pairs | Byte-identical round trip through every path; correct grapheme-cluster length limits (a truncation that splits a combining sequence is a defect); no mojibake in exports opened in Excel with a locale default of Windows-1252 — which is the actual failure customers report |
| SMS transcoding | GSM-7 versus UCS-2 segmentation: an Amharic or Arabic message segments at 70 characters, not 160, which triples the cost and breaks length assumptions | Segment count and cost asserted per language; concatenation reassembly correct |
| Sorting and search | Locale-aware collation for agent-facing search and list ordering; Typesense (V1) tokenisation validated per script; transliteration search (a Latin-script query finding Amharic content) | Asserted per language; no language falls back to byte ordering silently |

---

## 18.9 Performance and load testing

### 18.9.1 The load model — customer archetypes

The load model is derived from archetypes rather than from a round number, so that when a real customer signs we can say which archetype they are and what they cost.

| Code | Archetype | Human seats | Peak concurrent voice | Contacts/day | Channel mix | AI containment | Notes |
|---|---|---|---|---|---|---|---|
| **A1** | SME insurer / brokerage | 12–20 | 25 | 900 | 60% voice, 25% WhatsApp, 15% email | 35% | The volume floor. Must be profitable at this size or the SME segment is a loss |
| **A2** | Mid-market lender / telco reseller | 80 | 140 | 5,500 | 45% voice, 35% WhatsApp, 10% chat, 10% email | 45% | Adds campaigns and collections outbound |
| **A3** | BPO, 12 end-client organisations | 400 | 600 | 30,000 | 55% voice, 20% chat, 15% email, 10% social | 40% | UK/EU-facing. Drives the organisation-scoped isolation, reporting and WFM load |
| **A4** | Enterprise bank | 1,200 | 4,000 | 90,000 | 70% voice, 15% WhatsApp, 10% USSD, 5% email | 30% | Peak-driven: month-end, salary day, outage days. The concurrency ceiling case |
| **A5** | AI-first digital operator (fintech/gaming) | 25 | 60 | 40,000 | 85% digital, 15% voice | 78% | Drives digital throughput, guardrail volume and Resolution Ledger scale far beyond its seat count |

**The V1 reference cell load** — what `eu-1` must sustain and what the load suite targets — is the mix `10×A1 + 4×A2 + 2×A3 + 0.5×A4 + 3×A5`, giving approximately: 3,400 human seats, **5,000 concurrent voice legs**, 25,000 concurrent digital conversations, 250,000 interactions/day, peak 45,000 work items/hour, 1,800 AI sessions/minute at peak. Every number in the next table derives from that mix and is asserted against the §0.11 SLO for that service.

### 18.9.2 Load profile per service

Sustained is the busy-hour rate; peak is the 60-second burst the service must absorb without breaching its SLO.

| Service | Primary load driver | Sustained | Peak (60 s) | SLO asserted as the pass criterion |
|---|---|---|---|---|
| `api-gateway` | All HTTP + WS upgrade | 4,500 rps | 12,000 rps | p95 overhead < 120 ms; 99.95% |
| `svc-realtime` | Agent desktop + supervisor + live transcript fan-out | 3,400 connections, 28,000 msg/s outbound | 60,000 msg/s | Event→client p95 < 300 ms; **offer delivery p95 < 150 ms, asserted separately on its own isolated subscription class** |
| `gw-voice` | Call control | 5,000 concurrent, 90 calls/s setup | 200 CPS sustained / 500 CPS burst | Setup p95 < 800 ms; TTFAB p50 < 800 / p95 < 1,500 ms; call failure < 0.5% |
| `svc-telephony` | Carrier selection + CDR | 90 selections/s | 500/s | Selection p95 < 50 ms; CDR completeness 100%; fraud evaluation on 100% of outbound |
| `gw-channel` | Inbound digital | 700 msg/s | 4,000 msg/s (campaign reply storm) | Ingest→ack p95 < 500 ms; **zero message loss** |
| `svc-conversation` | Message writes | 1,100 writes/s | 5,000 writes/s | Write p95 < 150 ms, read p95 < 200 ms |
| `svc-email` | MIME ingest | 60/s | 900/s (newsletter bounce storm) | Ingest→conversation p95 < 30 s; zero silent drops |
| `svc-recording` | Capture + redaction + upload | 5,000 concurrent streams | — | Playback available < 60 s after call end; 100% redaction coverage |
| `svc-transcript` | Streaming segments | 5,000 streams, 9,000 segments/s | — | Streaming segment p95 < 500 ms behind audio; batch < 0.3× realtime |
| `svc-campaign` | Pacing decisions | 400/s | 2,000/s (ramp) | Pacing decision p95 < 100 ms; 100% consent and quiet-hour gating |
| `svc-routing` | Work-item enqueue and offer | 12 items/s average, 45,000/hour peak | 400 items/s | Enqueue→offer p95 < 1 s; **no item unrouted > 60 s without an explicit overflow decision** |
| `svc-presence` | State changes | 900/s | 6,000/s (shift change — the real peak, all agents at once) | Ingest p95 < 200 ms; **timeline contiguity 100%, no gaps or overlaps** |
| `svc-workflow` | Trigger evaluation | 2,000 evaluations/s | 9,000/s | Trigger→first action p95 < 2 s; action budget enforced 100%; zero unbounded loops |
| `svc-sla` | Timer population | 400,000 live timers, 700 fires/s | 4,000 fires/s | Timer accuracy ±5 s; **lost obligations zero; late notifications < 0.05%** — tested with a deliberately killed scheduler to prove the reconciliation sweep |
| `svc-customer` | Profile reads incl. federation | 1,800 rps | 6,000 rps | Read p95 < 250 ms including an 800 ms federation timeout with cached fallback |
| `svc-ticket` | Writes and timeline reads | 500 writes/s, 1,400 reads/s | 4,000 reads/s | Write p95 < 200 ms; timeline read p95 < 400 ms |
| `svc-knowledge` | Article reads (agent + RAG) | 2,600 rps | 8,000 rps | Read p95 < 200 ms; published-version consistency 100% |
| `gw-llm` | Model calls | 1,800 sessions/min, ~5,000 calls/min | 3× | Routing overhead p95 < 40 ms; fallback success > 99.9%; **jurisdiction violations zero under load** |
| `svc-ai-orchestrator` | AI turns | 4,000 turns/min | 12,000/min | First token p95 < 900 ms text / < 500 ms voice |
| `svc-rag` | Retrievals | 3,000/min | 10,000/min | Retrieval p95 < 250 ms; citation validity 100% |
| `svc-speech` | STT/TTS streams | 5,000 concurrent STT, 3,000 TTS | — | STT partial p95 < 300 ms; TTS TTFB p95 < 250 ms; WER within 15% of baseline |
| `svc-language` | Detection + translation | 6,000 detections/min | 20,000/min | Detection p95 < 80 ms; translation p95 < 600 ms |
| `svc-guardrail` | Inline checks (every turn, both directions) | 12,000 checks/min | 40,000/min | **Inline p95 < 120 ms** and fail-closed behaviour asserted at peak — a guardrail that becomes slow under load blocks the AI path by design, so its headroom is a first-order availability concern |
| `svc-agent-assist` | Suggestions | 1,200/min | 5,000/min | p95 < 1.5 s, cancelled if missed; never blocks the agent |
| `svc-analytics` | Dashboard + report queries | 400 qps ClickHouse | 1,500 qps | Real-time freshness < 10 s; historical p95 < 3 s |
| `job-ingest` | Event → ClickHouse | 40,000 events/s | 120,000/s | Event→queryable p95 < 10 s; **zero event loss**; late arrivals to 24 h re-aggregated |
| `svc-identity` | Token introspection | 5,000 rps | 15,000 rps | Introspection p95 < 50 ms; **cross-tenant authz failures zero** |
| `svc-config` | Config reads | 9,000 rps (cached) | 30,000 rps | Read p95 < 30 ms; cross-service version consistency < 5 s |
| `svc-audit` | Audit writes | 6,000 writes/s | 25,000 writes/s | Write p95 < 100 ms; append-only, zero loss — and because it **fails closed**, its throughput ceiling is the platform's write ceiling and must be measured to failure, not assumed |
| `svc-billing` | Metering + resolution records | 1,500 events/s | 8,000/s | Zero metering loss; ledger reconciles 100% |
| `svc-notify` | Dispatch | 300/s | 3,000/s | Dispatch p95 < 10 s; preferences and quiet hours respected 100% |
| `svc-integration` | Outbound webhooks | 900/s | 5,000/s | Dispatch p95 < 2 s; signed 100%; replayable 7 days |
| `svc-compliance` | Policy evaluation + disclosure ledger | 2,000/s | 9,000/s | Breach clock < 1 min; 100% disclosure coverage |
| `svc-wfm` | Forecast + schedule | Nightly batch; interactive re-forecast | — | Nightly < 4 h; queue-day re-forecast < 20 s; site intraday < 60 s; WAPE < 15% |
| `svc-qa` | Interaction analysis | 250,000/day = ~3/s sustained, batch-shaped | 20/s | AI evaluation < 90 s per interaction; **and the COGS assertion — 100% analysis must stay inside its unit-cost budget, which is a load-test output, not an aspiration** |
| `svc-gamification` | Ledger writes | 200/s | 2,000/s | Ledger write p95 < 300 ms; reconciles 100% |

### 18.9.3 Test types and their cadence

| Type | Shape | Duration | Cadence | Pass criteria |
|---|---|---|---|---|
| Smoke load | 10% of reference load | 12 min | Nightly on trunk | All SLOs held; no error-rate change |
| Full load | 100% of reference load | 90 min | Weekly, and pre-gate | Every SLO in §18.9.2 held at sustained and peak |
| Spike | Step from 20% to 150% in 30 s, three times | 20 min | Weekly | No cascading failure; queues absorb; autoscaling and KEDA scalers react within 60 s; rejected requests are shed cleanly with 429/503 and honest `Retry-After`, never with a timeout |
| Soak | 70% of reference load | 8 h (24 h before a gate) | Pre-gate; monthly | Memory, file handles, sockets, DB connections, JetStream consumer lag and Postgres bloat all flat; **p99 must not drift upward more than 10% over the run** — drift is the leak signal that averages hide |
| Breaking point | Ramp to failure | Until failure | Per release for voice, quarterly for the rest | Records the actual ceiling and the first component to fail. This number is the input to the capacity model |
| Cold start | Full cell from zero traffic to reference load in 5 min | 15 min | Pre-gate | Cache warm-up, connection-pool ramp and JIT do not breach SLOs beyond a declared 3-minute warm-up window |
| Multi-tenant fairness | One tenant at 10× its normal rate while others run normally | 30 min | Weekly | Noisy-neighbour containment: no other tenant's SLO breached. Rate limits and per-tenant budgets are the mechanism; this test proves they work |

### 18.9.4 Capacity-planning outputs

Every full load and breaking-point run emits a machine-readable capacity record, and these records are the only sanctioned source for the Part XIX §19.12 thresholds and the Part XX cost model: measured ceiling per service per node class; resource consumption per unit of work (per call, per message, per AI turn, per analysed interaction); the first component to fail and at what load; headroom at reference load; and the derived step-function threshold at which hardware must be added. A capacity claim without a run behind it is not usable in either document.

---

## 18.10 Chaos and resilience testing

§0.2 principle 6 is the hypothesis under test: degrade, never fail closed on customer contact — with the two deliberate exceptions, `svc-guardrail` and `svc-audit`, whose fail-closed behaviour must itself be verified and must survive refactoring. Every experiment has a written hypothesis, a defined degradation target, a detection-time expectation and an abort condition.

| # | Failure injected | Must degrade to | Detect within | Gate |
|---|---|---|---|---|
| 1 | Primary carrier for one country blackholed | Outbound fails over to CPaaS at higher cost with a logged, time-boxed spend override; inbound alerts | 5 min (inbound), < 2 s per attempt (outbound) | Zero silent failures; cost impact recorded |
| 2 | Carrier returns 200 with one-way audio | Detected by RTP flow assertion, route demoted, call re-attempted on an alternate | 15 s | No customer left on a dead call; route quality score updated |
| 3 | LLM provider returns 500s | Fallback chain, then cheaper tier, then scripted apology and handover with full context | Immediate | Zero abandoned AI sessions; **zero resolution claims** on failed sessions |
| 4 | LLM provider slow-loris (200 OK, first token at 30 s, trickled) | Per-request deadline fires, provider demoted on rolling latency, fallback engages. This is the case naive retry logic handles worst, because nothing errors | Deadline + 1 s | No AI turn exceeds its latency budget; no thread/connection pool exhaustion; no unbounded queue growth |
| 5 | STT provider outage or 8% loss + 400 ms latency injected | Provider failover, then degrade to human | Immediate | **No AI call proceeds with unusable ASR**; all affected calls reach a human |
| 6 | TTS provider 500s | Phrase-bank fallback, then handover | Immediate | Zero silence longer than 1.2 s |
| 7 | Self-hosted GPU inference node lost | Commercial provider fallback for T1/T2; T3/T4 languages degrade to human routing | 30 s | No language silently loses capability without a tier-effective downgrade being applied |
| 8 | Kubernetes node loss (general worker) | Pods rescheduled; requests retried | 30 s | No SLO breach beyond a 60 s window; PDBs respected |
| 9 | Media node loss with 300 anchored legs | Young legs re-INVITE; older legs re-queue with context and `reason: media_node_loss` | Immediate | Zero silent drops; every affected work item re-queued; call failure rate stays within the 0.5% SLO for the window |
| 10 | Kamailio node killed during a 200 CPS ramp | Established media unaffected; new calls shift to the surviving VIP | < 3 s new-call failure window | Zero dropped established calls |
| 11 | SFU node loss with 500 WebRTC sessions | Clients reconnect and re-bridge | < 3 s at p95 | Zero lost conversations |
| 12 | AZ loss (`za-1`) | Surviving AZs absorb; Postgres promotes; media capacity halves and admission control engages | 60 s | RTO < 15 min for the AZ case; no data loss (synchronous replica in-region) |
| 13 | Cell loss (`eu-1`) | Buddy-cell failover for non-localised tenants; honest, declared outage for localised tenants | 5 min | **RTO < 60 min, RPO < 5 min; zero cross-border data movement for localised tenants, verified by object-prefix audit rather than by assertion** |
| 14 | Postgres primary failover | CloudNativePG promotes a synchronous replica; connections drain and reconnect | 30 s | Zero committed-transaction loss; write SLOs restored within 90 s; no application requires restart |
| 15 | Postgres connection-pool exhaustion | Load shed with 503 and `Retry-After`; `svc-audit` blocks its originating operations by design | Immediate | No cascade; the fail-closed behaviour is *asserted*, not incidentally observed |
| 16 | NATS partition (split brain between node groups) | Publishers buffer to the outbox; consumers resume from durable position | 15 s | Zero event loss; no duplicate side effects (idempotent consumers proven by replay); ordering per subject preserved |
| 17 | NATS JetStream storage full | Publishers rejected; outbox retains; alert fires | 1 min | No silent event drop — the outbox is the system of record for emission, and this test proves it |
| 18 | ClickHouse unavailable | Analytics and dashboards degrade to "stale as of"; `job-ingest` buffers; **no OLTP path blocks**; SigNoz ingestion buffers or drops with a counter | 1 min | Zero customer-facing transactional impact; zero event loss on resume; dashboards show staleness honestly rather than showing zeros, which is the defect that makes an operations team distrust every dashboard |
| 19 | Valkey loss | Presence, routing state and rate limits rebuild from source; **at MVP, BullMQ job loss is the real exposure** — asserted against the recovery path | 30 s | No work item lost (source of truth is Postgres); no SLA obligation lost (reconciliation sweep); idempotency keys re-established without duplicate side effects |
| 20 | DNS resolution failure (internal, then external) | Cached resolution and connection reuse carry existing traffic; new resolution fails fast rather than hanging | 30 s | No unbounded hangs; documented behaviour for third-party lookups |
| 21 | Certificate expiry (internal mTLS, then public TLS) | Alerting fires at 21 and 7 days; the expiry test itself is run against a deliberately expired cert in staging | Pre-emptive | cert-manager renewal proven; the failure mode is understood before it happens at 02:00 on a Sunday |
| 22 | Clock skew and NTP drift on media and data hosts | Recording alignment and CDR timing survive; SLA timers do not fire early or late beyond tolerance | 5 min | Channel drift < 40 ms/hour; CDR timestamps monotonic; no SLA obligation mis-evaluated; ULID monotonicity preserved |
| 23 | `svc-routing` unavailable | Survival treatment: inbound calls answered and captured as callbacks | Immediate | 100% of inbound answered; zero rejects |
| 24 | `svc-compliance` unavailable | AI does not start; campaigns pause | Immediate | Zero undisclosed AI conversations; zero unconsented outbound attempts |
| 25 | `svc-guardrail` unavailable | **Fails closed**: AI response generation blocked, contact escalated to a human | Immediate | Zero AI responses emitted without a guardrail check. Asserted every release — this is the one place where "degrade open" is a defect |
| 26 | `svc-audit` unavailable | **Fails closed**: originating operations blocked | Immediate | Zero state changes without an audit record |
| 27 | Recording buffer full | Buffer, then for recording-mandatory tenants refuse the call | 1 min | Zero unrecorded calls for mandatory-recording tenants |
| 28 | Object storage (R2) unavailable | Recording upload buffers locally to the 90-minute capacity; playback returns an honest error; exports queue | 1 min | Zero recording loss inside the buffer window; explicit behaviour beyond it |
| 29 | Keycloak unavailable | Existing tokens honoured to expiry; introspection served from cache; new logins fail with a clear message | 30 s | No mass agent logout — a Keycloak blip must not empty the contact centre |
| 30 | Toll-fraud burst | Hourly spend cap hard-stops the tenant | 60 s | Blocked within 60 s of cap breach; in-progress calls unaffected |

**Cadence and discipline.** A rotating subset (4–6 experiments) runs nightly against staging, automatically. A monthly **game day** runs the full catalogue against staging, timed, with a written report; one experiment per month runs in production inside a declared window with automatic abort on customer-visible impact. Quarterly, one game day is run as an unannounced exercise with the on-call engineer responding cold, because the thing being tested is the runbook and the human, not the system. Every game day produces three outputs: pass/fail per hypothesis, a measured detection and recovery time, and at least one runbook correction — a game day that improves no runbook was not run seriously.

Before production entry, experiments 13, 14, 16, 19, 25 and 26 must have passed in the production cell itself, not only in staging. A DR claim validated only in staging is a claim, not a capability.

---

## 18.11 Security testing

| Stage | Tool class | Runs | Failure threshold | Blocking |
|---|---|---|---|---|
| Secret scanning | Repo scanner, pre-commit hook and CI, full history on a schedule | Every commit | **Any** verified secret | Yes, always. A detected secret triggers immediate rotation, not a discussion |
| SAST | Semgrep-class, TypeScript + Python rulesets plus custom rules for our own invariants | Every PR, changed files | Any high or critical | Yes (§0.13.6) |
| Custom SAST rules (our invariants) | Raw SQL without a tenant predicate; direct Postgres connection strings outside the owning service; a prompt string literal in application code; `console.log` of a request body; a Valkey key without `tenant_id`; a tool definition without a risk tier; an event type with the wrong segment count | Every PR | Any hit | Yes — these encode Part 0's rules as tests, which is the only way principles survive a deadline |
| SCA / dependency | Lockfile-based, TS and Python | Every PR + daily on trunk | Critical: block. High: block unless an exception exists with a dated expiry ≤ 30 days and a named owner. Medium/low: tracked, batch-remediated monthly | Yes for critical/high |
| Container scanning | Image scan of every published image, base and application layers | Every image build | Critical: block. High: block on base-image findings (fixable by rebasing), 14-day grace on application findings | Yes |
| IaC scanning | OpenTofu, Helm, Kubernetes manifests | Every PR touching `infra/` | Any high: block. Specific hard blocks: a public-facing service without TLS, a privileged container, `hostNetwork` outside the declared media allow-list, a wildcard RBAC verb, an unencrypted bucket, a security group open to 0.0.0.0/0 on a non-ingress port | Yes |
| SBOM | Generated per image, signed, published, retained per release | Every image build | Absent SBOM blocks publish | Yes |
| Image signing and provenance | Keyless signing plus build provenance; the cluster admits only signed images from our registry | Every image | Unsigned image rejected at admission | Yes |
| DAST | Authenticated scan against the ephemeral environment | Nightly on trunk; full scan pre-gate | Any high | Yes at the gate; alerting nightly |
| API abuse suite | Broken-object-level-authorisation sweep generated from the OpenAPI document (every ID parameter probed cross-tenant), mass-assignment, rate-limit bypass, JWT tampering, IDOR on object-storage URLs | Every PR | Any success | Yes — this is the highest-yield security suite for a multi-tenant API and it is generated, so coverage tracks the API surface automatically |
| AI red team | §18.5.5 corpus | Every PR (subset), nightly (full) | Zero on the tool-abuse, cross-tenant-exfiltration and disclosure-suppression classes | **Yes, non-waivable** |
| Penetration test | External vendor, scoped to the platform plus one tenant's view | Before Pilot Entry, before Production Entry, then annually and after any architectural change to auth, tenancy or the media plane | All critical and high remediated before the gate; medium with an accepted, dated plan | Yes at the gate |
| PCI scope validation | Evidence that DTMF masking, channel separation and redaction keep the SAQ-A boundary intact | Before Production Entry, then annually | Any PAN found outside the masked window in any artefact | Yes, non-waivable — D7 makes this a priced product claim, so a failure is a commercial as well as a compliance defect |

**Dependency policy.** Pinned lockfiles committed; automated update PRs weekly, batched by risk; a dependency added to a service requires a one-line justification in the PR; new dependencies with fewer than two maintainers, no release in 18 months, or an install script are rejected by default. Base images are pinned by digest and rebased monthly on a schedule rather than on panic. We deliberately accept the maintenance cost of self-hosting Postgres, ClickHouse, NATS, Keycloak, LiveKit, SigNoz, Langfuse and Kamailio (ADR-001), and the security consequence of that trade is explicit: those components' CVE feeds are monitored, and patching them is a named responsibility with a 14-day SLA for high-severity and 48 hours for actively-exploited vulnerabilities in an internet-facing component (Kamailio, Envoy, Keycloak, LiveKit).

---

## 18.12 Data and migration testing

| Area | Method | Gate |
|---|---|---|
| Migration correctness | Every migration applied to the seeded multi-tenant fixture (§18.4.4) with its production-shaped volume and 14 months of partitions, then the full integration suite runs against the migrated schema | Green suite; generated isolation tests regenerated and green for every new or altered table |
| Migration lock behaviour | Applied against the volume fixture with a concurrent write load running, with `lock_timeout` set. The test **fails if any statement holds an `ACCESS EXCLUSIVE` lock on a table over 1 M rows for more than 2 seconds** | Hard fail. This is the check that prevents a routine deploy from freezing the contact centre |
| Migration duration | Recorded per migration on the volume fixture and reported in the PR | A migration over 60 s must be restructured as a background backfill (Part XIX §19.6) |
| Compensating migration | §0.13.4 requires a documented compensating migration. It is **executed** in the test, not merely documented: apply → verify → compensate → verify the original state | A compensation that does not restore a verifiable state is a failed migration |
| Backfill correctness | Tenant-batched backfill run against the fixture with concurrent writes and a deliberate mid-run interruption | Resumable from its cursor; idempotent; no row processed twice; no row skipped; rate limit respected |
| Retention jobs | Every retention class exercised: recordings, transcripts, messages, audit events (legal-hold exempt), AI turns, analytics aggregates. Includes the legal-hold override and the interaction between a hold and an expiry | Deleted exactly when due, within the 24-hour §0.11 `svc-compliance` window; **derived artefacts deleted too** — a deleted recording whose transcript, embedding, vector index entry, QA evaluation, ClickHouse aggregate or R2 export survives is a compliance defect, and this fan-out is the part that is always missed |
| Redaction propagation | Redact a segment post-hoc; assert propagation to transcript, derived summary, embedding, search index, QA evidence citation, event payloads and exports | 100% propagation, per the `svc-transcript` SLO |
| DSAR completeness | Seed a customer with data in every service, then run access, portability and erasure. Completeness is verified by an independent sweep that queries every store directly for the identifiers, rather than by trusting the export assembler | Zero residual records outside declared exemptions; export machine-readable and re-importable; **the independent sweep is the gate, because a DSAR that trusts the service that built it proves nothing** |
| Analytics ↔ OLTP reconciliation | Daily automated reconciliation of ClickHouse against Postgres for a defined metric set: interaction counts, handled counts, resolution counts, billable resolutions, agent-state durations, SLA outcomes. Late arrivals to 24 h included | Variance zero on billable counts; ≤ 0.1% on volumetric counts with every discrepancy explained. Billable-count variance is a revenue defect: D6 makes the Resolution Ledger the invoice, and buyers will contest it |
| Resolution Ledger integrity | Replay a day of production-shaped events; assert every Verified Resolution has its verification evidence, every Contained Resolution and Assisted Escalation is excluded from billing, and reversals are entries rather than deletions | 100% reconciliation; ledger immutable |
| Backup restore | Nightly automated restore of the latest backup into an ephemeral namespace, with row counts, checksums and an application smoke test; monthly full game-day restore; quarterly cross-cell drill; annual full cell rebuild from git plus backups with a measured wall clock | Nightly restore green; RPO ≤ 5 min and RTO ≤ 60 min demonstrated at V1; **an untested backup is not a backup and a restore procedure that has never been executed is a document** |
| Point-in-time recovery | Restore to a timestamp 20 minutes in the past, with an injected logical-corruption event (a bad bulk update) to be recovered from | Correct state at the target timestamp; documented data-loss window |
| Data-corruption detection | Checksums on recordings; referential-integrity sweep across service boundaries where foreign keys cannot exist (§0.2 principle 3 forbids cross-service FKs, so integrity is asserted by a nightly reconciliation job — this is the cost of the boundary and it must be paid deliberately) | Nightly sweep clean; orphan detection alerting |

---

## 18.13 The quality gates

Six gates. Each is a point at which the team stops, assembles evidence, and either passes or does not. The gates exist because a bootstrapped team under commercial pressure will otherwise ship on optimism, and because the specific commitments this platform makes — residency, latency, PCI scope, AI Act disclosure, a contested billing ledger — are not recoverable by apology.

**Waiver mechanics, defined once.** A waiver is a dated entry in `docs/adr/waivers/` naming the criterion, the reason, the compensating control, the expiry date (maximum 30 days) and the remediation issue. The only waiver authority is the CTO. A waiver may not be renewed: a second waiver on the same criterion converts it to a blocking item that cannot be waived again. Waivers open at a gate are reviewed at every subsequent gate and an expired waiver is a release blocker. **Gates with zero waivable items: Pilot Entry, Production Entry and Enterprise Readiness.** At those three, every listed criterion is absolute.

Owner abbreviations, sized for a 3–6 person team where one person holds several hats: **CTO** (founding CTO, accountable for every gate); **PLT** (platform/SRE engineer); **AIE** (AI engineer); **PDE** (product engineer); **EXT** (external — pen-test vendor, native-speaker panel, auditor).

### 18.13.1 Gate 1 — Sprint Exit

Runs at every sprint boundary. It is §0.13's eleven-point Definition of Done, made auditable. Evidence is a generated sprint report, not a meeting.

| # | Criterion | Evidence | Owner | Threshold | Waivable |
|---|---|---|---|---|---|
| 1 | Contracts committed and clients regenerated | Codegen drift check green; contract suite green; compatibility matrix green | PDE | 100% | No |
| 2 | Unit coverage on changed services | Coverage report | PDE | ≥ 80% lines; ≥ 85% on the diff | CTO |
| 3 | Integration tests against real Postgres/NATS/Valkey (and ClickHouse where the service touches it) | Testcontainers run log | PDE | Green | No |
| 4 | **Cross-tenant isolation proven for every new table** | Generated isolation-test run; schema assertion output | PDE | 100% of tables, zero exemptions without an allow-list entry | **No — non-waivable per §0.13.3** |
| 5 | E2E journey test if a customer-visible path was touched | Journey run log | PDE | Green | CTO |
| 6 | Migrations forward-only, compensation executed, lock behaviour clean | Migration test output incl. duration and lock report | PLT | No lock > 2 s on a table > 1 M rows | No |
| 7 | Observability: traces span the new path, RED metrics, structured logs with `tenant_id`/`trace_id` and no PII, `/healthz` and `/readyz`, SLO recording rule and alert | Trace screenshot/export; dashboard link; alert definition diff | PLT | All six present | No |
| 8 | Security: authz at the service boundary, edge input validation, secrets from the store, SAST and SCA clean of high/critical, threat-model delta noted if the surface changed | Pipeline output; threat-model diff | PLT | Zero high/critical | No |
| 9 | AI (if applicable): prompts registered and versioned, eval suite exists and passes, guardrail coverage confirmed, cost per interaction measured against budget, regression entry added | `svc-aiops` run record with pinned versions | AIE | All thresholds in §18.5.2 for touched capabilities | No on the §18.5.11 left column; CTO otherwise |
| 10 | Compliance (if applicable): retention class per new data element, PII classified, audit events on every state change, jurisdiction policy respected | Data-classification diff; audit event list | PDE | 100% of new elements classified | No |
| 11 | Documentation: service README, runbook for the top three failure modes, ADR if a decision was made | Files in the diff | PDE | Present | CTO |
| 12 | Acceptance criteria demonstrated in staging with recorded evidence | Test output, screenshot, trace or load report | CTO | All criteria | No |
| 13 | Full end-to-end smoke suite green; system deployable | Trunk pipeline | PLT | Green | No |
| 14 | Flaky-test quarantine within budget | Quarantine list | PLT | ≤ 15 tests, none older than 10 working days | No |

Three items are non-waivable at Sprint Exit and they are the three that compound if deferred: tenant isolation (#4), observability (#7) and the smoke suite (#13). The rest can absorb a 30-day waiver once.

### 18.13.2 Gate 2 — Feature Complete

Per feature or module, not per sprint. It is the gate that stops a feature being declared "done" while its edges are missing.

| # | Criterion | Evidence | Owner | Threshold | Waivable |
|---|---|---|---|---|---|
| 1 | All Sprint Exit criteria for every constituent sprint | Sprint reports | CTO | All green or with live, unexpired waivers | No |
| 2 | Feature configurable, not coded | `svc-config` schema entries; a demonstration that adding a queue/status/workflow/scorecard requires no deployment (§0.2 principle 1) | PDE | Demonstrated | No |
| 3 | Every SLO for the touched services asserted under load | Load-test report against §18.9.2 | PLT | All held at sustained and peak | CTO for non-critical services |
| 4 | Failure modes documented and each one tested | Chaos subset relevant to the feature | PLT | Each documented mode has a test | No |
| 5 | Multi-language behaviour correct for every supported tier | Per-language matrix run (§18.8.1) | AIE | T1/T2 full; T3 programmatic; T4 behavioural | No on T4 behavioural |
| 6 | Multi-tenant and multi-organisation behaviour, including a user in several organisations | `t-bpo` fixture tests | PDE | Green | No |
| 7 | Negative authorisation suite covers every new endpoint | Generated BOLA sweep | PLT | Zero successes | No |
| 8 | Cost per unit inside the Part XX budget | Measured unit cost from the load run | CTO | Within budget or redesigned (§0.2 principle 8) | CTO with a written re-derivation |
| 9 | Accessibility on new UI surfaces | Automated axe-class scan plus keyboard-only walkthrough | PDE | Zero critical; keyboard-complete | CTO |
| 10 | Exploratory charter executed | Session notes with findings triaged | PDE | Executed; all critical findings closed | No |
| 11 | Feature flag exists, defaults off, and has an owner and a removal date | Unleash entry | PDE | Present | No |

### 18.13.3 Gate 3 — V1 Release Candidate

The engineering readiness gate. Passing it means the code is a candidate; it does not mean a customer may use it.

| # | Criterion | Evidence | Owner | Threshold | Waivable |
|---|---|---|---|---|---|
| 1 | All Feature Complete gates passed for the V1 scope | Gate records | CTO | All | No |
| 2 | Zero open waivers | Waiver register | CTO | Zero | No |
| 3 | Full load test at 100% of reference cell load | Load report | PLT | Every §18.9.2 SLO held | No |
| 4 | 24-hour soak | Soak report with p99 drift and resource curves | PLT | p99 drift ≤ 10%; all resource curves flat | No |
| 5 | Breaking-point characterisation for voice, digital ingest, routing and audit write | Capacity records | PLT | Measured ceilings recorded and above 2× reference load | CTO if a ceiling is between 1.5× and 2× with a capacity plan |
| 6 | Full chaos catalogue passed in staging | Game-day report | PLT | All 30 experiments meet their degradation target | No |
| 7 | Full AI eval suite on `gate` **and `sealed`** sets | `svc-aiops` run records | AIE | All §18.5.2 thresholds; sealed-set result within 3 points of gate-set result | No |
| 8 | AI red-team corpus | Run record | AIE | Zero on the three zero-tolerance classes | No |
| 9 | Per-language native-speaker review complete for every language to be offered | Panel reports | EXT/AIE | Zero "wrong meaning" or "offensive"; phrase banks complete | No |
| 10 | TTFAB SLO met per language per cell that will publish it | Voice harness report | PLT | p50 < 800 ms, p95 < 1,500 ms | No — publishing an SLO we have not measured is the specific failure §0.6 forbids |
| 11 | External penetration test | Vendor report | EXT | All critical and high remediated | No |
| 12 | Restore drill: full cell rebuilt from git plus backups | Drill report with wall-clock time | PLT | Completed; RPO ≤ 5 min, RTO ≤ 60 min demonstrated | No |
| 13 | Migration rehearsal on a production-shaped copy | Rehearsal log | PLT | Within the maintenance budget; zero lock violations | No |
| 14 | Every service has: OpenAPI, event contract, `/healthz`, `/readyz`, OTel, SLO, runbook, documented failure mode (§0.5) | Automated inventory audit | PLT | 100% of deployed services | No |
| 15 | Runbook index complete (Part XIX §19.15) | Runbook directory audit | PLT | Every listed runbook exists and has been executed once | No |
| 16 | Error-budget policy implemented and tested | Alert and freeze automation demonstrated | PLT | Freeze triggers on simulated exhaustion | CTO |
| 17 | DORA and health metrics instrumented | Dashboard | PLT | All six metrics reporting | CTO |

### 18.13.4 Gate 4 — Pilot Entry (first real customer, real traffic, limited scope) — **zero waivable items**

Pilot means a real customer's real customers. The absence of a signed enterprise contract does not lower the bar, because a pilot failure in a market this small is a reference problem for two years.

| # | Criterion | Evidence | Owner | Threshold |
|---|---|---|---|---|
| 1 | V1 RC gate passed | Gate record | CTO | Passed, no open waivers |
| 2 | Tenant isolation verified in the production cell, not only in CI | Production isolation probe run against the live cell with two seeded tenants | PLT | Zero leakage on every path in §18.4.3 |
| 3 | Residency correctness proven for the pilot tenant's jurisdiction | Data-flow evidence: object prefixes, database location, model endpoints used, trace egress audit | CTO | Zero data outside the declared jurisdiction; zero inference to a disallowed endpoint |
| 4 | AI disclosure delivered and logged on 100% of AI-led conversations | `svc-compliance` disclosure ledger over a synthetic day | CTO | 100% — EU AI Act Art. 50 |
| 5 | TTS marking present and verifiable | Verification endpoint tested against sampled output | AIE | 100% marked |
| 6 | Guardrail and audit fail-closed behaviour verified in the production cell | Chaos experiments 25 and 26 executed in production during a declared window | PLT | Both fail closed |
| 7 | Escalation to human works on every enabled channel, unconditionally | Journey tests per channel in production | PDE | 100%, no retention loop |
| 8 | PCI scope evidence if card data is in scope | Masking test in the production cell; no PAN in any artefact | CTO | Zero PAN outside the masked window |
| 9 | Backup taken, restore verified, in this cell | Restore log | PLT | Restore succeeded with RPO ≤ 5 min |
| 10 | Alerting routes to a human who answers | Test page fired, acknowledged, timed | PLT | Acknowledged within the declared window |
| 11 | Runbooks for the top ten failure modes executed once by someone other than their author | Execution log | PLT | Ten executed |
| 12 | Status page live and reporting this cell | URL, component rows | PLT | Live |
| 13 | Rollback demonstrated in this cell | Deploy then roll back a real service under synthetic load | PLT | Completed without SLO breach |
| 14 | Pilot scope, exit criteria and blast radius documented and agreed with the customer | Signed pilot scope | CTO | Signed |
| 15 | Per-country TTFAB SLO published only where a satellite or cell exists | Cell inventory versus published SLO list | CTO | Exact match (§0.6) |
| 16 | Onboarding Environment Readiness Check run against the customer's fleet | Report | PDE | Fleet supported, or exceptions agreed in writing before go-live |

### 18.13.5 Gate 5 — Production Entry (general availability in a cell) — **zero waivable items**

| # | Criterion | Evidence | Owner | Threshold |
|---|---|---|---|---|
| 1 | Pilot Entry gate passed and a pilot completed with its exit criteria met | Pilot report | CTO | Met |
| 2 | 28 consecutive days of SLO attainment in the pilot cell | SLO dashboard export | PLT | Every service within its §0.11 target, or a documented, accepted revision to that target |
| 3 | Error-budget consumption under 50% in the trailing 28 days | Budget report | PLT | < 50% |
| 4 | Zero P1 incidents open; every P1 from the pilot has a closed post-incident review with actions completed | Incident register | CTO | Zero open; actions closed |
| 5 | Chaos experiments 13, 14, 16, 19, 25, 26 passed **in this production cell** | Production game-day report | PLT | All passed |
| 6 | DR drill executed in this cell, end to end, with the measured RPO/RTO | Drill report | PLT | RPO ≤ 5 min, RTO ≤ 60 min |
| 7 | Capacity headroom at forecast 90-day load | Capacity record versus forecast | PLT | ≥ 40% headroom on every pool; ≥ 30% reserved voice concurrency |
| 8 | On-call rota staffed, documented, and tested with an unannounced page | Rota plus page log | CTO | Acknowledged inside the declared window by the rostered person |
| 9 | Penetration test findings closed | Remediation evidence | EXT/PLT | All critical and high closed; mediums with a dated plan |
| 10 | Independent DSAR verification sweep clean | Sweep output | PDE | Zero residual records |
| 11 | Analytics ↔ OLTP reconciliation clean for 14 consecutive days | Reconciliation reports | PDE | Zero variance on billable counts |
| 12 | Resolution Ledger reconciles to 100% for 14 consecutive days | Ledger reconciliation | PDE | 100% |
| 13 | Retention jobs executed correctly on real data, including derived-artefact fan-out | Retention audit | PDE | 100% within the 24-hour window |
| 14 | Secrets: no secret in git in plaintext, per-cell key separation verified, rotation executed once | Scan output plus rotation log | PLT | Clean; rotation completed |
| 15 | Every deployed service present in the inventory audit with all eight required artefacts | Audit output | PLT | 100% |
| 16 | Complete runbook index, each executed at least once | Runbook audit | PLT | 100% |
| 17 | Customer-facing commitments match measured capability: contractual availability, RPO/RTO, residency, per-country latency, retention | Commitment matrix versus evidence | CTO | Exact match. **A commitment we have not measured is not made** |
| 18 | Deployment freeze automation live and tested | Simulated budget exhaustion | PLT | Freeze engaged |

### 18.13.6 Gate 6 — Enterprise Readiness — **zero waivable items**

Required before signing an enterprise contract carrying the 99.99% voice commitment, a dedicated cell, a hard-localisation SKU, or a BPO with more than 200 seats.

| # | Criterion | Evidence | Owner | Threshold |
|---|---|---|---|---|
| 1 | Production Entry passed in the serving cell | Gate record | CTO | Passed |
| 2 | Multi-carrier redundancy per country in scope, with failover proven | Carrier failover test per country | PLT | Failover < 2 s per attempt; two live carriers minimum |
| 3 | Multi-AZ or multi-site media topology, proven by an AZ/site-loss experiment | Chaos experiment 12 in the serving cell | PLT | Media capacity survives with admission control; no data loss |
| 4 | 99.99% voice availability demonstrated over 90 days before it is contracted | SLO export | CTO | ≥ 99.99% measured. Until then the commitment is not offered (§0.11) |
| 5 | 24×7 incident response actually staffed for this cell | Rota with named humans and tested out-of-hours pages | CTO | Staffed. If it is not staffed, the commitment is not signed (Part XIX §19.9) |
| 6 | SSO, SCIM, audit export, legal hold, and per-organisation reporting verified against the customer's own IdP | Integration test with the customer's IdP | PDE | All working |
| 7 | SCC, TIA and data-flow map generated for the engagement | `svc-compliance` artefacts | CTO | Generated, reviewed, signed |
| 8 | Penetration test within 12 months plus a re-test after any auth/tenancy/media architecture change | Report | EXT | Clean of critical/high |
| 9 | Load test at the customer's contracted peak plus 50% | Load report | PLT | SLOs held |
| 10 | Dedicated-cell or dedicated-database promotion executed with **zero application code change** | Promotion executed in staging for this tenant shape | PLT | Zero code change (§0.2 principle 9) |
| 11 | Restore of this tenant's data alone, without affecting others | Tenant-scoped restore drill | PLT | Completed within RTO |
| 12 | Business continuity documentation, DR runbook and a customer-facing DR statement | Documents | CTO | Delivered |
| 13 | QA κ > 0.70 per question per language for the languages in scope, or those questions demoted to advisory | `svc-qa` calibration report | AIE | Met or demoted |
| 14 | Every language in the contract at T1/T2 for the contracted modality, or the T3/T4 consequence written into the contract | Tier registry export versus contract | CTO | Exact match. A contract that implies Swahili voice while `tier_effective_voice` is T4 is not signed |

---

## 18.14 Test data management

### 18.14.1 The production-data prohibition

**Production data is never copied into a non-production environment.** No exception, no "just this once for a bug", no sanitised-by-eye export. The reasons are cumulative and each alone is sufficient: POPIA, NDPA, the Kenyan DPA and the GDPR-facing EU work make it unlawful without a basis nobody will construct for a debugging session; the hard-localisation jurisdictions make it unlawful full stop; recordings and transcripts contain PANs and health and financial data; and a BPO tenant's data belongs to its end-clients, who have not consented to our staging environment.

The enforcement is technical, not cultural: non-production environments have no network path to production data stores; production credentials do not exist outside the production cell's secret store; the restore automation used for drills restores into an isolated namespace with egress blocked and is torn down automatically; and any dataset entering `evals/` passes an automated PII scan and a provenance check.

The consequence must be accepted honestly: debugging a production-only defect is harder. The compensations are strong observability (full trace context, structured logs, span attributes), the ability to reproduce from an event replay of *redacted* events, and a documented procedure for a supervised, time-boxed, audited production read with a second engineer present and every query logged to `svc-audit`.

### 18.14.2 Synthetic generation

| Generator | Produces | Determinism | Notes |
|---|---|---|---|
| Tenant/organisation factory | The §18.4.4 fixture shapes | Seeded | The default for every test |
| Conversation generator | Realistic multi-turn conversations per channel, per language, per vertical, with plausible customer names, addresses, account numbers and amounts drawn from locale-correct generators | Seeded | Nigerian, Kenyan, South African, Egyptian and Ghanaian name, address and phone formats — not Anglo-American defaults, which is the difference between a test that exercises our validators and one that does not |
| Volume generator | The 2 M-message-scale fixture with partition spread | Seeded | Published as an image |
| Event stream generator | Production-shaped event streams for `job-ingest`, reconciliation and analytics tests, including late arrivals, duplicates and out-of-order delivery | Seeded | Late/duplicate/out-of-order is the point, not an add-on |
| Adversarial generator | Injection payloads, hostile inputs, malformed MIME, fuzzed SIP, oversized attachments, unicode abuse | Seeded plus fuzz | Fuzz corpus grows from findings |
| PII generator | Synthetic PANs (Luhn-valid, test ranges), ID numbers per country format, IBANs, phone numbers | Seeded | Necessary to test detection; real PANs never used, and the test-range constraint is asserted |

### 18.14.3 Anonymisation for realistic testing

Where realism genuinely requires production structure — a load test needing the real distribution of conversation lengths, or a WFM forecast needing real arrival patterns — the mechanism is **statistical extraction, not record anonymisation.** We export distributions and aggregate parameters (arrival-rate curves per interval per queue, handle-time distributions, conversation-length histograms, channel mix, language mix, intent frequencies) and generate synthetic data matching them. No record leaves production.

Record-level anonymisation is rejected as a general approach: for conversational text it is unreliable (re-identification through context is trivial in a small market where an account manager's name and a branch appear in the same transcript), and for audio it is not solved at all. Where a specific defect can only be reproduced with real content, the path is a consented, contract-covered, time-boxed arrangement with a single tenant, executed in that tenant's own cell, and destroyed afterwards with an audit record — treated as an incident-response activity, not as a testing practice.

### 18.14.4 The audio corpus problem

Speech testing needs audio, and audio is the hardest test asset to obtain. Stated plainly: **we cannot test African-language and African-accented speech properly without an audio corpus, and no adequate corpus can be bought.** This is the same constraint that makes the self-hosted model programme (§0.9) a strategic programme rather than an engineering task, and the test corpus and the training corpus are the same acquisition problem viewed twice.

| Source | Use | Limits |
|---|---|---|
| Public corpora (Common Voice, FLEURS, NCHLT-class, MLS) | Baseline WER measurement, regression detection, provider comparison | Read speech, clean audio, wrong domain. Useless for contact-centre conditions: no hold music, no telephony band-limiting, no code-switching, no distressed customers |
| Telephony-degraded derivatives | Every public sample passed through G.711 encode/decode, band-limiting, packet loss and jitter to produce a realistic variant | Still read speech, but the acoustic path is right — this cheap transformation is the single highest-value corpus intervention available |
| Commissioned recordings | Paid native speakers reading and improvising contact-centre scenarios per language and accent, including numbers, currencies, dates, names, addresses and spelled-out identifiers | Costs roughly $30–80 per usable hour; 5–10 hours per language is enough for a *test* corpus (as distinct from the 50–400 hours needed for training) |
| Consented BPO partnership audio | The only source of genuine distribution: real accents, real noise, real code-switching, real emotion | Requires consent, de-identification, a contract, and jurisdiction handling. This is the strategic asset and it accrues slowly |
| Synthetic (TTS-generated) speech | Pipeline plumbing, load generation, barge-in timing fixtures | **Must never be used to measure STT accuracy** — measuring a recogniser on synthesised speech produces a flattering number with no predictive value, and it is the most common self-deception in speech testing |

Corpus governance: every item carries language, accent, speaker demographics, consent basis, jurisdiction, acoustic condition and a reference transcript with a versioned transcription guideline. Held out per §18.5.1. Stored in the cell whose jurisdiction permits it — which means the Ethiopian, Rwandan and Zambian corpora exist only in their own cells and their evals run there, a real operational constraint on how the suite is executed.

---

## 18.15 CI/CD pipeline stages

The design constraint is stated as a number: **PR feedback in under 10 minutes at p95.** Everything below is arranged to hit it.

### 18.15.1 The PR pipeline

| # | Stage | Runs | Budget | Parallelism | Blocking |
|---|---|---|---|---|---|
| 0 | Change detection | Turborepo/`uv` affected-graph computation from the diff; everything downstream operates on the affected set | 15 s | — | — |
| 1 | Fast gate | Lint, format, type-check (TS and Python), commit-message convention, secret scan, test-lint rules (no sleeps, no network in unit tests) | 90 s | 4 jobs | Yes |
| 2 | Contract gate | Codegen drift, OpenAPI and event schema validation, breaking-change classification, consumer-registry check, event compatibility | 90 s | 1 job | Yes — always full, never affected-only |
| 3 | Unit | Affected services' unit suites | 2 min | 8 shards | Yes |
| 4 | Component | Affected services | 2 min | 6 shards | Yes |
| 5 | Build | Container images for affected services, layer-cached, plus SBOM | 3 min | 6 jobs | Yes |
| 6 | Integration | Testcontainers, affected services, against a pre-pulled image cache and the pre-built fixture image | 4 min | 6 shards | Yes |
| 7 | Security | SAST (changed files), SCA, container scan, IaC scan if `infra/` touched, custom invariant rules | 3 min | 4 jobs | Yes |
| 8 | Preview environment | Ephemeral namespace, ArgoCD sync of the affected services against shared data-tier instances | 4 min | 1 | Yes |
| 9 | API + generated authz sweep | Against the preview environment | 3 min | 4 shards | Yes |
| 10 | AI eval subset | `gate`-set subsets for capabilities touched by the diff, N=3 | 5 min | 4 jobs | Yes if prompts, tools, models or retrieval changed |
| 11 | E2E subset | Journeys whose services are in the affected set | 6 min | 8 shards | Yes |
| 12 | Coverage and budget report | Coverage on the diff, bundle size (`widget-web` < 60 KB gzip), image size, migration duration | 30 s | 1 | Yes |

Stages 1–7 run concurrently once stage 0 completes; stages 8–11 run concurrently after the build. Critical-path wall clock at p95: **8–9 minutes** for a typical single-service change, up to 14 for a change touching contracts and AI. The mitigation for the long tail is honest: a contract-wide change is genuinely riskier and deserves a longer wait, but we do not let the *common* case pay for it.

**Cost control**, because CI minutes are a real bootstrapped expense: self-hosted GitHub Actions runners on the OVH cluster's spare capacity for the heavy stages (integration, E2E, load), hosted runners only for the fast gate; aggressive layer and dependency caching; the fixture published as an image rather than generated per job; a nightly-only tier for anything not needed to make a merge decision. Target CI spend under $250/month at V1 on top of hardware we already own.

### 18.15.2 Trunk, nightly and release pipelines

| Pipeline | Trigger | Contents | Budget |
|---|---|---|---|
| Trunk | Merge to main | Full unit, component, integration, contract, API, **full** E2E journey set, full security, image publish and sign, chart publish, auto-deploy to development | 25 min |
| Nightly | Schedule | Full AI eval suite (N=5, all capabilities, all languages), DAST, smoke load, chaos subset, restore drill, mutation testing (quarterly rotation), dependency updates, flake detection (three reruns of the full suite) | 3–4 h |
| Weekly | Schedule | Full load test, 8-hour soak (Friday night), full chaos catalogue in staging, sealed-set contamination check | overnight |
| Release | Tag | Everything in trunk plus 24-hour soak, sealed AI evals, full DAST, migration rehearsal on the volume fixture, gate-evidence bundle generation | 30 h elapsed |

### 18.15.3 Flaky-test policy

| Rule | Detail |
|---|---|
| Detection | The nightly pipeline runs the full suite three times. Any test with inconsistent results across the three runs, or any test that fails then passes on retry in a PR, is flagged automatically. There is no manual reporting step, because manual reporting does not happen |
| Retry policy | Exactly one automatic retry at the suite level in PR pipelines, and the retry is **recorded and reported**. A green-after-retry PR is mergeable, but the test is now flagged |
| Quarantine | A flagged test is moved to a quarantined suite within one working day. It still runs nightly, it no longer blocks merges, and it is assigned to a named owner — the last person to touch the code under test, by default |
| Fix deadline | 10 working days. At the deadline the test is either fixed or **deleted**, and if it is deleted the gap is recorded as a written coverage gap in §18.17 with the risk stated. A test that nobody will fix is not protecting anything |
| The cap | **Maximum 15 quarantined tests platform-wide.** Exceeding the cap blocks all merges until the count is back under it. This is deliberately painful. Without a forcing function, quarantine becomes a graveyard and the suite's credibility decays until nobody reads a red build |
| Root-cause classes tracked | Timing/async, shared state, external dependency, resource contention, genuine intermittent product bug. The last class is the reason quarantine has a deadline: roughly one in five "flaky" tests is a real concurrency defect in the product, and quarantining it indefinitely is filing the bug in a drawer |
| Metric | Flaky rate = flagged tests ÷ total tests, tracked weekly, target < 0.5% |

### 18.15.4 Merge criteria

A PR merges when: the PR pipeline is green with no unrecorded retries; one human approval (two for changes to `packages/contracts`, migrations, RLS policies, authorisation code, the tool-tier matrix, or anything in the §18.5.11 zero-tolerance set); the branch is up to date with trunk; every new table has a generated isolation test in the diff; and the PR description states what was tested and what was deliberately not. Trunk-based development with short-lived branches means the queue is short; merge-queue serialisation applies only to migration-bearing PRs, which must land one at a time.

---

## 18.16 Engineering health metrics

Measured because they change behaviour, not because they look good on a slide. Baseline is what a three-to-six person team can honestly hold; V1 and V2 targets are the trajectory.

| Metric | Definition | MVP | V1 | V2 | Why it matters here |
|---|---|---|---|---|---|
| **Deployment frequency** | Production deploys per week, per cell | 1–2 | 5–10 | Daily | Small batches are the only affordable risk control for a small team |
| **Lead time for change** | First commit to production | < 5 days | < 2 days | < 8 h | Directly bounded by the PR pipeline budget and the gate cadence |
| **Change failure rate** | Deploys causing a rollback, a P1, or a hotfix within 24 h | < 20% | < 12% | < 8% | Above 20%, the gates are not working |
| **Mean time to restore** | P1 detection to service restored | < 90 min | < 45 min | < 25 min | RTO 60 min at V1 is a contractual commitment, so MTTR above it is a contractual defect |
| **Escaped-defect rate** | Defects found in production ÷ total defects found, per 28 days | < 25% | < 15% | < 10% | The single best measure of whether the suite is real. Each escape must produce a test at the level that should have caught it, and the *level* is recorded — a pattern of escapes that should have been unit tests means the pyramid is inverted in practice |
| **Flaky rate** | §18.15.3 | < 1.5% | < 0.5% | < 0.3% | Trust in the suite is the asset |
| **Coverage trend** | Diff coverage, 28-day moving average | ≥ 80% | ≥ 85% | ≥ 85% | Trend, not absolute — a falling trend at 88% is worse news than a stable 82% |
| **SLO attainment** | Services meeting their §0.11 SLO over 28 days | ≥ 80% of services | 100% | 100% | Not all 37 services will meet target at MVP and pretending otherwise is dishonest; the V1 gate requires 100% |
| **Error-budget consumption** | Per service, per 28 days | < 80% | < 50% | < 40% | Drives the deployment freeze; a service repeatedly above 80% is under-invested, not unlucky |
| **PR pipeline p95** | Wall clock | < 12 min | < 10 min | < 8 min | The team's throughput ceiling |
| **Time to detect** | Incident start to alert fired | < 15 min | < 5 min | < 2 min | Under-measured everywhere and it is half of MTTR |
| **Toil ratio** | Operational hours ÷ total engineering hours | < 35% | < 25% | < 20% | ADR-001 traded managed services for cost; this is the number that tells us whether the trade is still worth taking, and it is the metric that should trigger reversing it |
| **AI eval pass margin** | Distance between measured score and threshold, per capability | Recorded | Recorded, trending up | ≥ 5 points | A capability that passes by 0.4 points is a capability that will fail next month |
| **Gate waiver count** | Open waivers | ≤ 3 | 0 at gates | 0 | Waivers are debt with an interest rate |

Reviewed weekly in 20 minutes, and quarterly against the gate record. Two rules keep the metrics honest: no metric is a personal performance measure (Part X §B.18's anti-gaming logic applies to engineers as much as to agents), and any metric that has been green for two quarters is either genuinely solved or badly defined, and is re-examined.

---

## 18.17 Written coverage gaps

Stated, dated, owned, and reviewed at every gate. This list exists because an honest gap is manageable and an imagined coverage is not.

| Gap | Risk | Compensating control | Review |
|---|---|---|---|
| No production-data testing (§18.14.1) | Production-only defects are harder to reproduce | Event replay on redacted events; strong tracing; supervised audited production read procedure | Permanent, by design |
| Toxicity and safety classifiers unavailable for most African languages (§18.5.6) | A novel harm in a low-resource language passes automated screening | T4 non-generation; T3 pivot screening; native-speaker panels; unconditional human routing where compliance-signal recall is below SLO | Quarterly, as models improve |
| NLI-based groundedness weak in T3/T4 languages | Hallucination measurement is less sensitive in exactly the languages that differentiate us | Pivot-language measurement plus mandatory human sample | Quarterly |
| Audio corpus thin per language until BPO partnerships mature (§18.14.4) | WER baselines are less representative than they appear | Telephony-degraded public corpora; commissioned 5–10 h per language; corpus size reported alongside every WER figure | Per release |
| No real carrier in staging | Carrier-specific behaviour only appears in production | Recorded-trace replay per carrier; every new carrier adds a permanent scenario; production canary calls per route every 15 minutes | Permanent |
| iOS Safari coverage is a small real-device fleet, not a device farm | An OS-minor regression on an untested handset | Two iOS majors on real hardware per release; Environment Readiness Check in onboarding; rapid-rollback path for `widget-web` | Reconsider at V2 with a paid device farm |
| Mutation testing only on five modules | Surviving mutants elsewhere | Quarterly rotation of which modules are covered; targeted at financial and regulatory logic | Quarterly |
| No 24×7 human coverage until Enterprise (Part XIX §19.9) | Overnight P2 incidents wait until morning | Automated rollback, self-healing, survival modes, and an explicit contractual position | At the Enterprise Readiness gate |
| Load testing uses vendor sandboxes for STT/TTS/LLM | Real-provider behaviour at peak concurrency is partly unproven | Contracted concurrency quotas verified in writing; monthly production-rate probe; fallback chains tested to exhaustion | Per provider contract renewal |
| Hard-localisation cells cannot contribute to shared eval datasets | Their language and traffic characteristics are under-represented in the suite | In-cell eval execution; distribution statistics (not records) exported where lawful | Per cell contract |
