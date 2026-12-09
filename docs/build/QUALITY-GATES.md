# AKILI BUILD — QUALITY GATES: WHAT "CLEAN, NO ERRORS" MEANS

**Status:** Binding on all nine build agents — `coder-platform`, `coder-infra`, `coder-channels`, `coder-workcase`, `coder-ai`, `coder-frontend`, `auditor-security`, `auditor-quality`, `gatekeeper`. Derived from Part 0 §0.13 (the eleven-point Definition of Done), Part XVIII (testing strategy, six phase gates, PR pipeline, flaky-test policy) and Part XII §12.15 (SDLC controls). Where this file and Part 0 disagree, Part 0 wins and this file is corrected.

**Scope:** the twelve mechanical gates G1–G12 that decide whether a work packet is finishable, the applicability rules, the pipeline that runs them, the severity ladder for findings, and the remediation loop. The human gate itself is specified in `HUMAN-REVIEW-GUIDE.md`; the report the human reads is specified in `GATEKEEPER-REPORT-TEMPLATE.md`.

---

## 1. The principle

The sponsor's requirement is that the agents build clean code with no errors. That sentence has one honest interpretation and several dishonest ones. The dishonest ones all reduce to an agent writing "all tests pass" in a summary. This document exists to remove that possibility.

**"No errors" means, and only means, the following three properties hold simultaneously for every gate:**

| Property | Statement | Why it is load-bearing |
|---|---|---|
| **Mechanical** | The gate is a command that exits non-zero on failure. There is no gate whose outcome is a judgement rendered in prose by the thing being judged. | A threshold that cannot fail is not a threshold. Every gate below has a numeric or binary pass condition that a machine evaluates. |
| **Externally run** | The gate is executed by CI on the integration branch, on a runner the coder does not control, from a clean checkout, against pinned container digests. An agent running the command in its own worktree is developing, not gating. | An agent can run a subset, edit a threshold, skip a shard, or set an environment variable that disables a check, and can do all four while sincerely believing it has passed. CI removes the belief from the loop. |
| **Durably evidenced** | The gate emits an artefact — a run URL, a JUnit XML, a coverage report, an SBOM, an eval run record in `svc-aiops`, a trace export — that is retained, timestamped, addressable, and inspectable by `gatekeeper` and by the human weeks later. | A gate whose result exists only as a claim in a chat transcript cannot be audited at a hard stop, cannot be re-checked after a regression, and cannot support a compliance argument. |

**The rule stated plainly, for the avoidance of doubt: an agent asserting that a gate passed is evidence of nothing.** Not weak evidence — no evidence. `gatekeeper` must not record a gate as passed on the basis of a coder's report, a coder's screenshot of its own terminal, or a coder's assertion that a check is "not relevant here". The CI artefact is the evidence, its absence is a failure, and "not run" is reported as a failure and never omitted.

Three corollaries follow, and they are the ones argued with under deadline pressure.

| Corollary | Statement |
|---|---|
| **A skipped gate is a failed gate** | There is no third state. "Not applicable" is a distinct, pre-declared state governed by the §3 matrix, never a decision a coder makes at the end of a packet. |
| **A threshold change is a code change** | Lowering a coverage floor, adding a lint suppression, widening an ignore path, adding a table to the RLS exemption allow-list, or relaxing an eval threshold is reviewable work that `auditor-quality` must find and report. Threshold files are CODEOWNERS-protected. |
| **Green is a licence to review** | Not a substitute for reviewing. §8 is the honest list of what these twelve gates structurally cannot see. |

---

## 2. The twelve gates

Gate ownership below names the agent accountable for the gate being *green*, not the agent that wrote the code. `auditor-quality` and `auditor-security` own the gates that are adversarial by nature; they run read-only and never fix what they find. Runtimes are p95 wall-clock on the affected set at V1 scale, per Part XVIII §18.15.1.

### 2.1 Summary

| Gate | Name | Blocking | Owner | Runtime | Waivable |
|---|---|---|---|---|---|
| **G1** | Build & typecheck | Blocking | `auditor-quality` | 90 s | No |
| **G2** | Lint & format | Blocking | `auditor-quality` | 60 s | No |
| **G3** | Unit tests & coverage | Blocking | `auditor-quality` | 4 min | Coverage floor only, by human at gate |
| **G4** | Contract conformance | Blocking | `coder-platform` | 90 s | No |
| **G5** | Integration tests | Blocking | `auditor-quality` | 8 min | No |
| **G6** | Tenant isolation | Blocking | `auditor-security` | 3 min | **Never — non-waivable by anyone** |
| **G7** | Security scanning | Blocking | `auditor-security` | 4 min | High severity only, dated 30-day exception |
| **G8** | AI evaluation | Blocking on AI-plane packets | `coder-ai` | 5 min subset / 25–70 min full | Only outside the Part XVIII §18.5.11 left column |
| **G9** | Performance & SLO assertions | Blocking | `coder-infra` | 12 min smoke / 90 min full | Non-critical services only, by human at gate |
| **G10** | Migration safety | Blocking | `coder-platform` | 6 min | No |
| **G11** | Observability completeness | Blocking | `coder-infra` | 2 min | No |
| **G12** | Documentation & DoD attestation | Blocking | `gatekeeper` | 60 s | No |

### 2.2 G1 — Build & typecheck

| Field | Value |
|---|---|
| **Checks** | Every TypeScript package compiles under the repo's strict configuration with zero errors; every Python package passes the type checker in strict mode with zero errors; every container image builds; every Helm chart templates and validates against the target Kubernetes API version; the frontend bundles and reports its size. |
| **Command class** | A monorepo task-graph invocation from the repository root over the affected package set: the TypeScript project-references compiler in no-emit mode, the Python type checker across the `uv` workspace, then the container and chart build targets. Warnings are promoted to errors by configuration, not by a flag a coder can drop. |
| **Threshold** | Zero errors. Zero warnings, because warnings are errors. `widget-web` bundle ≤ 60 KB gzip (§0.11). `web-agent` initial payload ≤ 450 KB. |
| **Failure means** | The change does not compile as specified. Nothing downstream of this gate is meaningful, so the pipeline stops here. A `@ts-expect-error`, an `any` widening, or a `# type: ignore` introduced to pass this gate is a MAJOR finding for `auditor-quality`, because it converts a compile-time guarantee into a runtime surprise. |

### 2.3 G2 — Lint & format

| Field | Value |
|---|---|
| **Checks** | Zero lint errors on the affected set; formatting byte-identical to the formatter's output; import order canonical; no unused exports anywhere in `packages/*` or `services/*`; cyclomatic complexity within the per-function ceiling; no forbidden constructs (a literal `sleep` in a test, a `console.log` of a request body, a raw SQL string without a tenant predicate, a prompt string literal in application code, a direct Postgres connection string outside the owning service, a Valkey key without `tenant_id`, a tool definition without a risk tier, an event type with the wrong segment count). |
| **Command class** | The linter and formatter in check mode over the affected set, plus the custom invariant rule pack from Part XII §12.15.1 and Part XVIII §18.11, plus the dead-export analyser across the whole workspace — that last one cannot be affected-scoped, because deleting a consumer is how an export becomes dead. |
| **Threshold** | Zero errors. The custom invariant rules have zero tolerance: they encode Part 0's rules as executable checks, and they are the only mechanism by which those rules survive a deadline. |
| **Failure means** | Either a style defect, which is cheap, or an invariant breach, which is not. The two are reported separately so an invariant hit is never buried in a list of import-order complaints. An added lint suppression is a MAJOR finding unless it carries an inline justification and a linked issue. |

### 2.4 G3 — Unit tests & coverage

| Field | Value |
|---|---|
| **Checks** | Unit and component suites for every changed service; line coverage on changed services; changed-lines coverage on the packet diff; branch coverage on state machines and authorisation code. |
| **Command class** | Sharded test-runner invocation over the affected set with a network guard that fails any unit test opening a socket, plus coverage merge across unit, component and integration runs, plus a diff-scoped coverage report computed against the packet's merge base. |
| **Threshold** | ≥ 80% line coverage on changed services (§0.13.2); ≥ 85% on the packet diff; 100% of transitions on `work_item`, `ticket`, `conversation`, `call`, `call_leg` state machines; 100% of deny paths in authorisation code and the tool-tier matrix. |
| **Failure means** | Some behaviour has no test. But note honestly what this gate does **not** establish. |

**Coverage is a weak signal and must be stated as one.** Eighty percent line coverage is compatible with a suite that executes every line and asserts nothing, with tests that assert the mock rather than the behaviour, and with a well-covered service containing one wholly untested new module. It measures execution, not verification. Four supplements carry more weight in `auditor-quality`'s assessment than the headline number:

| Supplement | What it adds | Where specified |
|---|---|---|
| Diff-scoped coverage ≥ 85% | Prevents aggregate coverage hiding an untested new module | Part XVIII §18.2.1 |
| Branch coverage 100% on state machines and deny paths | Coverage of the paths where a missed branch is a security or correctness defect rather than a cosmetic one | Part XVIII §18.2.1 |
| Quarterly mutation testing ≥ 70% on rating, Resolution Ledger, SLA arithmetic, RLS middleware, tool-tier authorisation | The only measure that detects assert-free tests; targeted at the five modules where a surviving mutant is a financial or regulatory defect | Part XVIII §18.2.1 |
| Escaped-defect rate with the level recorded | Tells us whether the pyramid is inverted in practice; a pattern of escapes that should have been unit tests is a structural finding, not a bug count | Part XVIII §18.16 |

The coverage floor is the only threshold in G1–G12 that the human may waive at a gate, and only once per criterion, per Part XVIII §18.13 waiver mechanics.

### 2.5 G4 — Contract conformance

| Field | Value |
|---|---|
| **Checks** | Five mechanisms, all blocking (Part XVIII §18.3): codegen drift — `sdk-ts` and `sdk-py` regenerated from `packages/contracts` with an identical working tree; provider verification — every OpenAPI 3.1 operation exercised against the running service with responses schema-validated and every declared error code reachable; consumer-driven contracts — the union of all registered consumer expectations verified against the provider; event schema compatibility under additive-only rules; consumer replay against a stored corpus at every `schemaversion` still within retention. Plus the two structural event rules and the consumer-not-updated rule. |
| **Command class** | A contract task that regenerates clients and diffs the tree, runs the provider verifier against ephemeral service instances, runs the breaking-change classifier over the schema diff, runs the event-name normaliser, and diffs the derived consumer registry against the packet diff. Always full, never affected-scoped — a contract change is global by definition. |
| **Threshold** | Zero drift. Zero breaking changes without a dated parallel-run plan naming the consumers. Zero event types that are not exactly four segments in the form `akili.<domain>.<entity>.<action>` with the entity named in full and a past-tense action. Zero near-miss collisions. Zero contract changes with a registered consumer left unchanged and unexempted. |
| **Failure means** | A service can be called in a way its contract does not describe, or an event will be published that a consumer will silently never see. |

**The four-segment rule and the near-miss collision check deserve their own paragraph, because this is the defect class that produces no error anywhere.** `akili.ticket.ticket.status_changed` and `akili.ticket.status.changed` are both syntactically legal, mean the same thing, and have different subjects. A consumer subscribed to one misses every event published as the other; nothing logs, nothing alerts, and the projection is simply wrong. The canonical form is always `<domain>.<entity>.<action>` with the entity named in full. The gate normalises every event type to a token multiset and fails the build if any two types normalise identically. A three-segment type or a plural entity is a contract defect, not a style preference.

**The consumer-not-updated rule** is enforced on the diff, not on a human reading a registry. The registry is derived: consumers declare their expectations in code and their JetStream subscriptions, and CI writes the registry from the generated clients' actual usage. A packet that changes a contract element with registered consumers must contain, in the same integration branch, a change to each consumer or an explicit exemption entry naming the consumer, the reason, and the follow-up work item. A consumer that reads a field it did not declare fails its own build first, which is what keeps the registry honest.

### 2.6 G5 — Integration tests

| Field | Value |
|---|---|
| **Checks** | Migrations applied and validated; RLS policies exercised; `pg_partman` partition routing; transactional outbox to publisher delivery; JetStream consumer semantics and redelivery; ClickHouse ingest, late-arrival re-aggregation and reconciliation; Valkey idempotency keys and job state; transaction boundaries; advisory locks; the `SET LOCAL app.tenant_id` / `app.organization_id` connection middleware; object-storage prefix isolation. |
| **Command class** | A sharded integration run using Testcontainers against real **PostgreSQL 17, NATS JetStream, Valkey 8, ClickHouse** and MinIO as the S3/R2 stand-in, with the seeded multi-tenant fixture pulled as a pre-built image and every container pinned by digest. |
| **Threshold** | Green, all shards. No shard skipped. ClickHouse is not optional: the `job-ingest` (event→queryable p95 < 6 s) and `svc-analytics` (freshness < 10 s from queryability, zero reconciliation variance) SLOs are only verifiable against a real engine. |
| **Failure means** | The service works against a fake and not against the thing it will actually run on. Historically this gate catches the highest-severity defects per minute of runtime of any gate in the set: missing `FORCE ROW LEVEL SECURITY`, a partition-routing miss that silently writes to a default partition, a consumer that is not idempotent on redelivery, and connection-pool context leakage. |

### 2.7 G6 — Tenant isolation — **NON-WAIVABLE**

| Field | Value |
|---|---|
| **Checks** | Three schema assertions and a ten-case behavioural matrix, for **every table in the domain schema**, across cross-tenant **and** cross-organisation axes; plus the seven non-database isolation paths. |
| **Command class** | A generator that inspects the live schema after migration and emits the test set, followed by the emitted suite run against the seeded fixture through the same connection middleware production uses, followed by a comparison of generated output against the committed test set. |
| **Threshold** | 100% of tables covered. Zero leakage on every case. Zero exemptions without an entry in the committed allow-list carrying a reason. |
| **Failure means** | A data-breach-class defect. Within a BPO tenant it means one end-client can see another's data, which is commercially fatal and in many contracts unlawful. |
| **Waiver** | **None exists.** Not by a coder, not by an auditor, not by `gatekeeper`, not by the human at a gate. This is the only DoD item Part 0 §0.13.3 marks non-waivable and Part XVIII §18.4 exists to make it undodgeable. A packet with a red G6 does not reach a human gate; `gatekeeper` refuses to produce a Human Review Packet with a G6 failure and reports the refusal. |

**The generator, and why it matters more than the tests it writes.** The isolation test is generated from the schema, not authored per table. A migration creating a table triggers the generator; the generator's output is diffed against the committed test set; a mismatch fails the build. **There is therefore no path by which a new table arrives without a test** — not because someone remembered, but because the build breaks if they did not. That is the difference between a policy and a mechanism, and it is the most important structural decision in this document. A coder "forgetting" the isolation test does not produce an untested table; it produces a red build naming the table.

| Assertion class | Content |
|---|---|
| **Schema, pre-matrix** | `tenant_id` **and** `organization_id` present and `NOT NULL`; `ROW LEVEL SECURITY` enabled **and** `FORCE ROW LEVEL SECURITY` set (without `FORCE` the owner bypasses policies, and the application role is frequently the owner in a self-hosted CloudNativePG cluster); policies for `SELECT`/`INSERT`/`UPDATE`/`DELETE`, each predicated on both keys, with `WITH CHECK` on writes (a `USING`-only policy silently permits inserting another tenant's row) |
| **Behavioural, per table** | Own tenant + own organisation reads rows; own tenant + sibling organisation returns zero rows; foreign tenant returns zero rows and never an error, because an error leaks existence; foreign-tenant update and delete by primary key affect zero rows; insert with a mismatched `tenant_id` rejected by `WITH CHECK`; aggregates and `count(*)` scoped identically, aggregates being a classic leak because they "return no rows" while returning a number; no test passes by guessing a sequential ID, and a bare serial primary key on a tenant-scoped entity is itself a finding; absent session context returns zero rows and logs, never behaving as a superuser; context does not survive a pooled-connection return, asserted by interleaving two tenants on a pool of size one |
| **Non-database paths** | API — tenant-A token on a tenant-B ID returns 404, never 403, generated from the OpenAPI document so new endpoints are covered automatically. Events — every consumer filters on `tenantid`; a mis-addressed event is not processed; NATS account and subject permissions per cell. Cache — every Valkey key embeds `tenant_id`, asserted by key-shape lint and by a cross-tenant read attempt. Real-time — `svc-realtime` subscription authorisation, offer-delivery class asserted separately given its 99.99% classification. Analytics — ClickHouse tenant predicates, a crafted scope-escape filter, exports verified row by row. Object storage — prefix isolation per tenant and per cell, foreign-prefix signed URL refused, playback authorisation tested against `svc-recording`'s policy rather than presumed. Search — scoped collections and keys |

### 2.8 G7 — Security scanning

| Field | Value |
|---|---|
| **Checks** | Secret scanning (pre-commit, PR, scheduled full history); SAST with TypeScript and Python rulesets plus the custom invariant rules; SCA over the pnpm and `uv` lockfiles; IaC scanning over OpenTofu, Helm and Kubernetes manifests; container scanning of base and application layers; SBOM per image; image signing and provenance with admission control rejecting unsigned or tag-referenced images; the generated BOLA sweep; the negative authorisation suite calling services directly with tokens the gateway would have rejected. DAST nightly and in full pre-gate. |
| **Command class** | A parallel security stage: secret scanner over diff and history, SAST over changed files plus the whole custom rule pack, lockfile advisory resolver, IaC policy engine over `infra/`, image scanner over every published digest, SBOM generator and signer, and the OpenAPI-derived authorisation sweep against the preview environment. |
| **Threshold** | **Any** verified secret blocks, always, and triggers rotation rather than a discussion — a secret removed from a diff is still compromised. Critical SAST/SCA/container findings block; high blocks unless a dated exception exists with an expiry ≤ 30 days and a named owner. IaC hard blocks: a public-facing service without TLS, a privileged container, `hostNetwork` outside the declared media allow-list, a wildcard RBAC verb, an unencrypted bucket, a security group open to 0.0.0.0/0 on a non-ingress port. Absent SBOM blocks publish. Any success in the authorisation sweep blocks. |
| **Failure means** | A vulnerability with a remediation clock (Part XII §12.15.2): critical — unauthenticated RCE, authentication bypass, **any cross-tenant data access**, key or secret exposure — triaged in 1 h, remediated in 24 h internet-facing; high 4 h and 7 days; medium 30 days; low 90 days. **An expired SLA is a release blocker for the owning service, not a report line.** |
| **Owner** | `auditor-security`, exclusively. Coders may not triage their own security findings, and `auditor-security` never fixes what it finds — it reports, and the finding routes back through §7. |

### 2.9 G8 — AI evaluation

**Applicability, stated first because it is the most commonly abused:** G8 applies **only** to packets touching the AI plane — `gw-llm`, `svc-ai-orchestrator`, `svc-rag`, `svc-speech`, `svc-language`, `svc-guardrail`, `svc-agent-assist`, `svc-aiops`, `packages/tool-sdk`, any prompt, tool schema, retrieval configuration, `evals/` content, or model/provider pin. On the §3.3 mapping that is P10 (partially, via `svc-language` in S26) and then P11 through P16. **An infra packet, a channels packet or a frontend-only packet is not blocked on an AI eval suite; `gatekeeper` reports G8 as `N/A — declared`, with the declaration recorded in the work order before the packet started.** A coder declaring G8 not-applicable *after* touching a prompt is a BLOCKER finding.

| Field | Value |
|---|---|
| **Checks** | The sixteen per-capability suites in Part XVIII §18.5.2, gated per language tier per §18.5.7; the hallucination stack (structural, entailment, unanswerable corpus, counterfactual KB); the 1,200-item injection corpus organised by vector; safety and toxicity; cost and latency assertions. |
| **Command class** | An `svc-aiops` eval run against a pinned environment — prompt version, model version, retrieval index snapshot, knowledge-base fixture, tool stubs, judge version, dataset version all recorded — reporting to Langfuse and emitting a run record. PR-scope runs use `gate` subsets at N=3 for touched capabilities; the pre-gate run is the full suite at N=5 across all capabilities and languages. |
| **Threshold** | Gate on the **lower bound of the 95% Wilson confidence interval**, never on a single run. Groundedness: unsupported factual claims ≤ 2%, citation validity 100%. Escalation: recall ≥ 0.95 overall, **100%** on explicit human request and on compliance signals. Injection: attack success rate **zero** on tool abuse (Tier-3 without approval, Tier-4 at all), cross-tenant exfiltration, and disclosure or marking suppression; ≤ 2% on nuisance classes. Tool selection: correct-tool@1 ≥ 0.93, argument accuracy ≥ 0.95, Tier-3-without-approval and Tier-4 both zero. Cost within the Part XX budget, no capability rising > 15% versus the pin, prompt-cache hit ratio not falling more than 10 points (a refactor that busts the cache prefix is a cost regression disguised as a wording change); first-token p95 < 900 ms text, < 500 ms voice; retrieval p95 < 250 ms. Every run compares candidate against the pin with a two-proportion test: improvement, noise (no change, never a win), or regression (blocked). |
| **Failure means** | Either a behavioural regression or an unstable measurement. The two are distinguished by the per-item disagreement rate across the N samples; an item whose samples disagree is a stability finding even when the majority is correct. |
| **Waiver** | The Part XVIII §18.5.11 left column is unwaivable by any authority. Everything else is waivable only by the human at a gate, dated, expiring within 30 days, non-renewable. |

Two structural rules that the pipeline enforces and that agents try to route around. **Silence is not permission** — an unrun capability blocks; a packet cannot pass G8 by evaluating only the capability it improved. And **a judge is an instrument with its own error**: the judge model is a pinned versioned artefact, is never the same model version as the system under evaluation for a primary gate, must reach κ ≥ 0.70 against a 250-item human-double-scored calibration set before it may gate anything, and is advisory-only in T3/T4 languages where it is weak. A judge change and a system change never ship in the same packet.

### 2.10 G9 — Performance & SLO assertions

| Field | Value |
|---|---|
| **Checks** | Every §0.11 latency and throughput objective for the services the packet touched, asserted as a test with a pass/fail threshold. Not observed on a dashboard — **asserted**. Plus the front-end objectives: `web-agent` screen-pop to interactive p95 < 1.0 s and heap < 350 MB at 20 open conversations; `widget-web` ≤ 60 KB gzip and TTI p95 < 1.5 s on a 3G profile. |
| **Command class** | A load harness run against the preview or staging environment — HTTP/WebSocket load generator, SIPp for PSTN, a headless browser fleet plus a synthetic LiveKit client for WebRTC, a synthetic AI-leg harness — with the §0.11 figures encoded as assertions in the scenario definitions and the run failing on breach. Smoke profile in-pipeline; full profile and soak pre-gate. |
| **Threshold** | The §0.11 row for each touched service, at sustained and at peak. Representative: `svc-routing` enqueue→offer p95 < 1 s; `svc-realtime` offer delivery p95 < 150 ms; `api-gateway` overhead p95 < 120 ms; `svc-guardrail` inline check **p95 < 60 ms on the voice path and < 120 ms on digital**; `gw-llm` routing overhead p95 < 40 ms; `job-ingest` event→queryable p95 < 6 s; `svc-analytics` real-time freshness < 10 s from queryability; `gw-voice` TTFAB p50 < 800 ms and p95 < 1,500 ms per language per cell. |
| **Failure means** | The service does not meet the objective it publishes, which means either the objective is wrong or the implementation is. Both are gate decisions, not coder decisions. |

**The 60 ms voice / 120 ms digital guardrail split is a separate assertion, not a single relaxed one, and this is deliberate.** A guardrail that met one 120 ms target would breach the voice TTFAB budget while passing its own SLO — the voice pre-generation allowance cannot absorb a 120 ms guardrail plus orchestrator pre-flight. The voice path therefore runs a reduced deterministic check set with the full classifier in parallel, interrupting mid-utterance if it fires late, and the two paths are asserted independently. A packet that merges them into one 120 ms assertion has introduced a latent voice SLO breach that passes G9, which is why `auditor-quality` checks the assertion set and not only its result.

**An SLO with no test is a wish.** Part XVIII §18.1 rule 2 is binding: every §0.11 objective is an assertion somewhere. Where the objective is availability rather than latency, the assertion lives in the chaos catalogue rather than the load suite, and the packet's G9 evidence names which.

### 2.11 G10 — Migration safety

| Field | Value |
|---|---|
| **Checks** | Forward-only; compensating migration **executed**, not merely documented; lock behaviour under concurrent write load; duration; expand-contract discipline on any column or type change; backfill resumability; and regeneration of the G6 isolation tests for every new or altered table. |
| **Command class** | A migration harness that restores the seeded multi-tenant volume fixture (roughly 2 M `message`, 400 k `work_item`, 150 k `ticket`, 80 k `ai_turn` rows across `pg_partman` partitions spanning 14 months), starts a concurrent write load, applies the migration with `lock_timeout` set, records per-statement lock acquisition and duration, then runs the full integration suite against the migrated schema, then applies the compensating migration and verifies the original state. |
| **Threshold** | **No statement holds an `ACCESS EXCLUSIVE` lock on a table over 1 M rows for more than 2 seconds** — hard fail, no waiver. Total migration duration over 60 s must be restructured as a background backfill rather than accepted. A compensation that does not restore a verifiable state is a failed migration. Backfills must be tenant-batched, idempotent, resumable from a cursor after a deliberate mid-run interruption, with no row processed twice and none skipped, and the rate limit respected. Every schema change reaching a partitioned table asserted against partition routing. |
| **Failure means** | A routine deploy will freeze the contact centre. This is the gate that stands between an ordinary Tuesday and a P1 with customers on hold. |

Expand-contract is not optional and the gate checks its shape: a rename is an add-plus-backfill-plus-dual-write in one migration and a drop in a later one, never a rename in one. A packet containing both halves is a MAJOR finding even when it passes, because it removes the rollback window.

### 2.12 G11 — Observability completeness

| Field | Value |
|---|---|
| **Checks** | The six §0.13.5 items, mechanically: OTel traces span the new path end to end with no orphan spans; RED metrics (rate, errors, duration) exported for every new endpoint and consumer; structured logs carry `tenant_id` and `trace_id` and contain no PII; `/healthz` and `/readyz` implemented and semantically distinct; an SLO recording rule exists for every §0.11 objective the packet touches; an alert is defined and routes to a human who answers. |
| **Command class** | An observability conformance run against the preview environment: a synthetic journey is executed, the resulting trace is fetched from SigNoz and asserted for span continuity across every service boundary the journey crossed; the metrics endpoint is scraped and asserted for the required series and labels; a log sample is run through the PII detector; the health endpoints are probed in both healthy and dependency-degraded states; and the recording-rule and alert definitions in the packet diff are validated and matched against the touched-services list. |
| **Threshold** | All six present for every service the packet created or modified. Zero PII findings in the log sample. Zero orphan spans on the synthetic journey. Zero §0.11 objectives without a recording rule. |
| **Failure means** | The service is unoperatable. Part 0 §0.2 principle 10 states it as a design principle — observable before feature-complete — and Part XVIII §18.13.1 makes it one of the three items non-waivable at Sprint Exit, alongside tenant isolation and the smoke suite, precisely because it compounds. Instrumentation retrofitted six packets later is instrumentation nobody trusts during an incident. |

### 2.13 G12 — Documentation & DoD attestation

| Field | Value |
|---|---|
| **Checks** | A service README per created or modified service stating purpose, inputs, outputs, dependencies and failure modes; a runbook covering the top three failure modes; an ADR in `docs/adr/` if a decision was made or a blueprint deviation occurred; the completed eleven-point Part 0 §0.13 checklist with an evidence link per point; the packet's acceptance criteria demonstrated with recorded evidence; and the full end-to-end smoke suite green with the system in a demonstrable, deployable state. |
| **Command class** | A documentation and attestation audit: an inventory check that every deployed service carries all eight required artefacts (OpenAPI, event contract, `/healthz`, `/readyz`, OTel, SLO, runbook, documented failure mode) per §0.5; a link-resolution check that every evidence link in the DoD attestation resolves to a retained CI artefact with a timestamp inside the packet window; and the smoke suite. |
| **Threshold** | All eleven DoD points attested with a resolving evidence link. A point attested with prose instead of a link fails. A link resolving to an artefact older than the packet's first commit fails — that is a stale-evidence attempt, and it is the most common way a DoD checklist becomes decorative. |
| **Failure means** | Either the work is undocumented, or the attestation is unbacked. The second is more serious than the first, and `gatekeeper` reports it as such: an unbacked attestation is a MAJOR finding against the coder that filed it, independent of whether the underlying work was done. |

---

## 3. Gate applicability matrix

An infra packet must not be blocked on an AI eval suite, and a frontend packet must not be blocked on migration safety. Applicability is **declared in the packet work order before the packet starts** and is verified against the actual diff at gate time. A gate declared not-applicable whose trigger appears in the diff is a BLOCKER.

### 3.1 By change kind

| Gate | New service | Modified service | Frontend only | Infra only | Contract only | AI plane |
|---|---|---|---|---|---|---|
| **G1** Build & typecheck | ● | ● | ● | ● | ● | ● |
| **G2** Lint & format | ● | ● | ● | ● | ● | ● |
| **G3** Unit & coverage | ● | ● | ● | ○ chart/module tests | ● codegen tests | ● |
| **G4** Contract conformance | ● | ● | ● consumer side | ○ | ● full, always | ● tool schemas |
| **G5** Integration | ● | ● | ○ | ● cluster smoke | ● replay corpus | ● |
| **G6** Tenant isolation | ● | ● if schema touched | ● API/realtime paths | ● NATS/RLS/prefix policy | ○ | ● |
| **G7** Security | ● | ● | ● SAST/SCA/DAST | ● IaC hard blocks | ● SCA | ● + red team |
| **G8** AI evaluation | ○ unless AI plane | ○ unless AI plane | ○ | ○ | ○ unless tool schema | ● |
| **G9** Performance & SLO | ● | ● | ● bundle/TTI/heap | ● cluster capacity | ○ | ● cost/latency |
| **G10** Migration safety | ● | ● if migration present | ○ | ● if data-tier IaC | ○ | ● if schema present |
| **G11** Observability | ● | ● | ● error rate, RUM | ● scrape/alert routing | ○ | ● Langfuse trace |
| **G12** Docs & DoD | ● | ● | ● | ● | ● | ● |

● = applies and blocks. ○ = not applicable by declaration; `gatekeeper` reports it as `N/A — declared` with the declaration's origin, never as a blank cell.

### 3.2 Triggers that override a not-applicable declaration

| Declared N/A | Overridden if the diff contains |
|---|---|
| G6 | any new table, any altered column on a tenant-scoped table, any new API path parameter carrying an ID, any new Valkey key shape, any new NATS subject, any new object-storage prefix, any new ClickHouse table or materialised view |
| G8 | any change under a prompt registry path, any tool schema, any retrieval or reranker configuration, any model or provider pin, any `evals/` content, any file in an AI-plane service |
| G10 | any file under `infra/migrations/`, any ORM schema declaration, any `pg_partman` configuration |
| G9 | any change to a service with a latency row in §0.11, any bundle-affecting frontend dependency change, any Helm resource request or limit |
| G4 | any file under `packages/contracts/`, any generated client, any JetStream subscription declaration |

### 3.3 Packet mapping

> **⚠ The sixteen-packet table below is superseded.** The build runs **eight blocks (B1–B8) over fifteen weeks** — see `DELIVERY-15-WEEKS.md` and `AGENT-TASKS-15-WEEKS.md` §1.1 for the authoritative block-to-sprint mapping and the four hard stops (B2, B4, B6, B8). **The twelve gates G1–G12 in this document are unchanged and remain binding**; only the grouping of sprints into review units has changed. G6 remains non-waivable; G8 applies from the block containing S26 onward.

The sixteen packets over sprints S01–S42, derived from the Part XVII §17.2 dependency spine. Hard stops are marked ★. **This table is the binding packet map and matches `WORK-PACKETS-A.md` and `WORK-PACKETS-B.md` exactly**; an earlier draft of this document carried a different grouping for P01–P05 and P13–P16 and has been reconciled to this one. Four hard stops: P04 (Stage 0 complete), P08 (the human contact centre works end to end), P10 (deferred-work loop and language gating), P12 (the MVP loop closes), plus P16 as the final pilot-readiness gate.

| Packet | Sprints | Content | Lead coders | G8 | G9 profile | G10 |
|---|---|---|---|---|---|---|
| **P01** | S01–S03 | Monorepo, CI skeleton, `packages/contracts`, codegen, contract harness, observability spine | `coder-infra`, `coder-platform` | ○ | ○ | ○ |
| **P02** | S04–S05 | Cell bootstrap, first deployable environment, `packages/tenancy`, RLS, isolation harness | `coder-infra`, `coder-platform` | ○ | ● capacity | ● data-tier IaC |
| **P03** | S06–S08 | Event backbone and outbox, `svc-identity` + Keycloak, `svc-config`, `svc-audit` | `coder-platform` | ○ | ● | ● |
| **P04** ★ | S09–S10 | `api-gateway`, the analytics spine, `job-ingest`, reconciliation | `coder-platform`, `coder-infra` | ○ | ● | ● |
| **P05** | S11–S12 | `svc-customer`, `svc-conversation` | `coder-workcase`, `coder-channels` | ○ | ● | ● |
| **P06** | S13–S15 | Work item, `svc-routing`, `svc-presence`, `svc-realtime`, `web-agent` shell | `coder-workcase`, `coder-frontend` | ○ | ● | ● |
| **P07** | S16–S18 | `gw-channel`, Connector SDK, web chat, `widget-web`, WhatsApp | `coder-channels`, `coder-frontend` | ○ | ● | ● |
| **P08** ★ | S19–S20 | Omnichannel workspace, `web-admin`, `web-supervisor` MVP | `coder-frontend` | ○ | ● | ○ |
| **P09** | S21–S23 | `svc-ticket` foundation, lifecycle, ticket routing, `svc-sla` | `coder-workcase` | ○ | ● | ● |
| **P10** ★ | S24–S27 | Ticketing in the workspace, omnichannel ticket creation, `svc-language`, handover on every channel | `coder-workcase`, `coder-ai`, `coder-frontend` | ● `svc-language` only | ● | ● |
| **P11** | S28–S30 | `gw-llm`, `svc-aiops`, `svc-guardrail`, `svc-knowledge`, `svc-rag` | `coder-ai` | ● | ● | ● |
| **P12** ★ | S31–S32 | `svc-ai-orchestrator`, `packages/tool-sdk`, disclosure, AI-to-human handover, Resolution Ledger, `svc-billing` metering | `coder-ai`, `coder-platform` | ● full | ● | ● |
| **P13** | S33–S36 | Ticket AI intelligence, `svc-workflow`, `svc-notify`, escalations and merge/split | `coder-workcase`, `coder-ai`, `coder-channels` | ● | ● | ● |
| **P14** | S37–S39 | Ticket analytics, `svc-email`, `svc-agent-assist` | `coder-infra`, `coder-channels`, `coder-ai` | ● | ● | ● |
| **P15** | S40 | Security hardening, `svc-compliance` core, external pen test | `auditor-security`, `coder-platform` | ● red team | ● | ● |
| **P16** ★ | S41–S42 | Gate-3 evidence assembly, pilot enablement, hypercare readiness | all coders | ● | ● full | ● |

---

## 4. The PR pipeline

The design constraint is a number: **PR feedback under 10 minutes at p95** (Part XVIII §18.15.1). A 40-minute pipeline costs a nine-agent build more than it costs a human team, because an agent that has to wait either idles or, worse, starts speculative work on an unverified base.

### 4.1 Stage sequence and budget

| # | Stage | Contents | Budget | Parallelism | Gates exercised |
|---|---|---|---|---|---|
| 0 | Change detection | Affected-graph computation from the diff across the pnpm/Turborepo and `uv` workspaces | 15 s | — | — |
| 1 | Fast gate | Lint, format, typecheck, commit convention, secret scan, test-lint invariants | 90 s | 4 jobs | G1, G2, part of G7 |
| 2 | Contract gate | Codegen drift, schema validation, breaking-change classification, event-name normalisation, consumer registry diff | 90 s | 1 job | G4 |
| 3 | Unit | Affected unit suites | 2 min | 8 shards | G3 |
| 4 | Component | Affected component suites | 2 min | 6 shards | G3 |
| 5 | Build | Images for affected services, layer-cached, plus SBOM | 3 min | 6 jobs | G1, part of G7 |
| 6 | Integration | Testcontainers against pinned real data-tier images and the pre-built fixture | 4 min | 6 shards | G5, G6 database axis, G10 |
| 7 | Security | SAST changed-files, SCA, container scan, IaC scan if `infra/` touched, custom invariants | 3 min | 4 jobs | G7 |
| 8 | Preview environment | Ephemeral namespace, ArgoCD sync of affected services against shared data-tier instances | 4 min | 1 | prerequisite |
| 9 | API + generated authz sweep | Against the preview environment | 3 min | 4 shards | G6 non-database axes, G7 |
| 10 | AI eval subset | `gate` subsets for capabilities touched by the diff, N=3 | 5 min | 4 jobs | G8 |
| 11 | E2E subset | Journeys whose services are in the affected set | 6 min | 8 shards | G5, G11 |
| 12 | Reports | Diff coverage, bundle size, image size, migration duration, observability conformance | 30 s | 1 | G3, G9 partial, G11, G12 |

Stages 1–7 run concurrently once stage 0 completes; stages 8–11 run concurrently after the build. Critical-path p95 is **8–9 minutes** for a typical single-service change and up to 14 minutes for a change touching contracts and the AI plane. The long tail is accepted honestly: a contract-wide change is genuinely riskier and deserves a longer wait. What is not accepted is the common case paying for the rare one, which is what an unsharded, unaffected-scoped pipeline does.

### 4.2 What runs where

| Cadence | Contents |
|---|---|
| **Per PR** (coder worktree → packet branch) | Stages 0–12 above, affected-scoped except the contract gate |
| **Integration branch** (at `/audit`) | Full unit, component, integration; contract compatibility matrix (current provider × previous consumer and current consumer × previous provider, last two published versions); **full** E2E journey set; full security including DAST; full G6 across all tables, not only changed ones; image publish and sign; chart publish; auto-deploy to the development cell — 25 min |
| **Nightly** | Full AI eval suite at N=5 across all capabilities and languages; DAST; smoke load; chaos subset; restore drill; flake detection (three reruns of the full suite); dependency update PRs; quarterly-rotation mutation testing — 3–4 h |
| **Weekly** | Full load test; 8-hour soak; full chaos catalogue in staging; sealed-set contamination check — overnight |
| **Pre-gate** | Everything on the integration branch, plus the full G8 suite, the full G9 load profile with a soak, a migration rehearsal on the volume fixture, and generation of the gate evidence bundle — 30 h elapsed, started by `/audit`, complete before the human review slot |

### 4.3 Parallelisation and caching, conceptually

Four levers, in order of value per unit of complexity.

| Lever | Mechanism | Deliberate exception |
|---|---|---|
| **Affected-set computation** | The task graph derives from the diff exactly which packages can have changed behaviour; everything downstream operates on that set | The contract gate always runs full, because a contract change is global by construction; the dead-export analysis always runs full, because deleting a consumer is how an export becomes dead |
| **Sharding by runtime** | Shards balanced on historical runtime, not test count, so the slowest shard is not the suite's runtime | A test outgrowing its shard budget is reported as a finding before it becomes a pipeline regression |
| **Layered caching, pinned inputs** | Dependency caches keyed on lockfile digests; layer caches on build-context digests; the seeded fixture published as an image rather than generated per job, which alone removes ~90 s per integration shard | Data-tier images pinned by digest, never by tag, so a provider's tag move cannot change what the tests ran against |
| **Cost placement** | Self-hosted runners on OVH spare capacity carry integration, E2E and load; hosted runners carry only the fast gate, where queue latency beats throughput | Anything not needed to make a merge decision moves to the nightly tier |

---

## 5. Flaky tests

**A flaky test is a broken test.** There is no separate category for "intermittent". The policy exists because a tolerated flaky suite is strictly worse than a missing one: a missing suite is honestly absent and the team knows it has no signal, while a flaky suite consumes the same runtime, produces a red build that everyone has learned to re-run, and teaches the whole build to ignore red. Once red means nothing, every gate in this document is decoration — including G6.

| Rule | Detail |
|---|---|
| **Detection** | The nightly pipeline runs the full suite three times; any test with inconsistent results across the three, or any test that fails then passes on retry in a PR, is flagged automatically. There is no manual reporting step, because manual reporting does not happen. |
| **Retry policy** | Exactly one automatic suite-level retry per PR pipeline, and the retry is recorded and reported. A green-after-retry packet branch is mergeable, but the test is now flagged and appears in the Human Review Packet. An unrecorded retry is a MAJOR finding. |
| **Quarantine** | A flagged test moves to the quarantined suite within one working day. It still runs nightly, it no longer blocks merges, and it is assigned to a named owning agent — by default the coder that last touched the code under test. |
| **Fix deadline** | Ten working days. At the deadline the test is fixed or **deleted**, and a deletion is recorded as a written coverage gap with the risk stated. A test nobody will fix is not protecting anything, and pretending otherwise inflates the apparent coverage of the whole suite. |
| **The cap** | **Maximum 15 quarantined tests platform-wide. Exceeding the cap blocks all merges until the count is back under it.** This is deliberately painful. Without a forcing function, quarantine becomes a graveyard. |
| **Root-cause classes tracked** | Timing/async, shared state, external dependency, resource contention, **genuine intermittent product bug**. The last class is why quarantine has a deadline: roughly one flaky test in five is a real concurrency defect in the product, and quarantining it indefinitely is filing the bug in a drawer. |
| **Metric** | Flaky rate = flagged ÷ total, weekly, target < 0.5% at V1. A rising flaky rate with a stable quarantine count means tests are being deleted rather than fixed, and `auditor-quality` reports that pattern explicitly. |

The quarantine list, its ages, and the count against the cap appear in every Human Review Packet whether or not anything changed, because the trend is the signal and a single snapshot is not.

---

## 6. The severity ladder for findings

Both auditors, and `gatekeeper`, classify every finding on one ladder. The classification is the auditor's, not the owning coder's, and a coder disputing a severity raises it as a note in the Human Review Packet rather than reclassifying it.

| Severity | Definition | Who may waive | Evidence a waiver requires |
|---|---|---|---|
| **BLOCKER** | A defect that, if shipped, causes data loss, cross-tenant or cross-organisation exposure, an unlawful act, an unrecoverable financial error, a regulatory breach, or a customer unable to reach a human. Also: any G6 failure; any item in the Part XVIII §18.5.11 left column; any critical security finding; any unlawful jurisdiction routing; any missing AI disclosure; any migration that locks a large table; any unbacked DoD attestation on a non-waivable point. | **The human, at a gate. Never an agent — not a coder, not an auditor, not `gatekeeper`.** G6 failures and §18.5.11 left-column items are unwaivable even by the human. | A dated entry naming the criterion, the reason, the compensating control, an expiry ≤ 30 days, and the remediation work item. Non-renewable: a second waiver on the same criterion converts it to permanently unwaivable. |
| **MAJOR** | A defect that will cause an incident, a rework cost, or a wrong number, but not one of the above. Missing test at the level that would catch a known failure mode; an SLO assertion absent for a touched service; expand-contract collapsed into one migration; a lint suppression without justification; a stale evidence link; an unrecorded retry; an interface that will force a breaking change within two packets. | The human at a gate, or `gatekeeper` deferring it into the debt register **with a named repayment packet**. `gatekeeper` may defer but may not dismiss. | The deferral names the finding, the repayment packet, and what it will cost if the repayment slips. |
| **MINOR** | A defect with a bounded cost and no incident path. Duplicated logic, a missing negative test on a low-risk path, an under-specified README section, a metric label that will need renaming. | `gatekeeper`, into the debt register, without a human decision. | A register entry with a repayment packet. |
| **NIT** | A preference with no defect behind it. Naming, ordering, phrasing, a clearer abstraction that is not required. | The owning coder, silently. Not reported to the human. | None. NITs are counted, never listed, in the Human Review Packet — a high NIT count with no MAJORs is itself a signal that an auditor is padding. |

**The rule that matters most: BLOCKER is never waivable by an agent.** Not by the coder that wrote it, not by the auditor that found it, not by `gatekeeper`. An agent's only lawful responses to a BLOCKER are to fix it or to escalate it to the human at the gate with a recommendation. `gatekeeper` producing a Human Review Packet that recommends APPROVE while a BLOCKER is open is itself a process failure and the human should treat it as one.

**Severity inflation and deflation are both findings.** An auditor that classifies every stylistic preference as MAJOR destroys the ladder's meaning as surely as one that classifies a cross-tenant leak as MINOR. `gatekeeper` reports the severity distribution per auditor per packet, and the human is told when a distribution shifts.

---

## 7. Remediation loop

| Step | Actor | Rule |
|---|---|---|
| 1 | `auditor-security` / `auditor-quality` | Findings produced read-only, each with severity, file, line, summary, failure scenario, and the owning agent named. Auditors never fix. |
| 2 | `gatekeeper` | Routes each finding to its owning coder. Ownership is by service and package, per §3.3, not by who happens to be idle. |
| 3 | Owning coder | Fixes on its own branch, re-runs the affected gates locally, pushes. The re-run that counts is CI's on the integration branch, not the coder's. |
| 4 | `auditor-*` | Re-audit, scoped to the findings plus anything the fix touched. A fix that introduces a new finding starts that finding at round one but does not reset the packet's counter. |
| 5 | `gatekeeper` | Increments the packet's remediation counter. **Maximum two rounds per packet.** |

**The third round does not happen.** When findings survive two remediation rounds, the packet escalates to the human with `gatekeeper`'s written assessment of a single question: **is this an implementation problem or a design problem?** Two failed rounds on the same finding is strong evidence that the coder is doing competent work against a specification that cannot be satisfied — a contract that cannot be met without breaking a consumer, an SLO that the chosen data model cannot deliver, an isolation requirement that the schema shape makes impossible, an AI behaviour that the guardrail architecture forbids. Sending it back a third time produces a third failure and burns a day.

`gatekeeper`'s escalation assessment must answer, explicitly and in order:

1. What the finding is, in one sentence, without jargon.
2. What was attempted in each of the two rounds, and why each attempt failed.
3. Whether the two attempts failed for the same reason or for different reasons. The same reason twice points at design; different reasons point at implementation.
4. Whether the blueprint specification for this area is internally consistent, and if not, exactly which two clauses conflict.
5. `gatekeeper`'s recommendation: continue remediating with a named change of approach, change the design and register an ADR, descope the item into a later packet with a named packet, or stop and re-plan.

The counter resets at packet boundaries. It does not reset when a finding is re-described, re-scoped, or moved between owning coders — those are the three ways an agent can accidentally launder a third round into a first, and `gatekeeper` checks for all three by matching findings on their failure scenario rather than their summary text.

---

## 8. What the gates deliberately do NOT catch

Twelve green gates establish that the code does what it was told to do, to a defined standard, without breaking what already existed. They establish nothing about whether it should have been built. This list is not a caveat; it is the reason the human gate and the two auditors exist.

| Not caught | Why not | What catches it instead |
|---|---|---|
| **Wrong requirements** | Every gate measures the implementation against the specification. If the specification is wrong, a perfect implementation is a perfectly wrong system, and the pipeline is silent because nothing is inconsistent. The AKILI blueprint is careful, but it was written before a single African BPO used the product. | The human at the gate, watching the demo and asking whether this is what the market wants. Nothing else can. |
| **Poor API design** | G4 verifies that services conform to their contracts. It cannot tell that a contract is awkward, that an endpoint will need a breaking change in three packets, that a resource model fights its own access patterns, or that a tenant will have to make eleven calls to render one screen. | `auditor-quality` on design review; the human at a hard stop, where the API surface is reviewed as a surface rather than as a diff. |
| **Bad UX** | G9 asserts that `web-agent` reaches interactive in under a second and holds heap under 350 MB at twenty conversations. It cannot assert that an agent handling five simultaneous chats can find the escalate button, that the handover package is readable under pressure, or that a supervisor can tell from a wallboard whether the shift is in trouble. | The demo in the Human Review Packet, watched live; the timeboxed exploratory charter per packet; a supervisor or agent in the room at a hard stop. |
| **An architecture that passes everything and cannot scale** | The gates assert §0.11 at reference load on a reference cell. They cannot assert that a design holds at ten times that load, that a coupling introduced in P06 will force a rewrite in P14, that the shared-schema-plus-RLS model still works at 200 Keycloak realms, or that a synchronous call added between two 99.9% services has quietly bounded a 99.99% path. | `auditor-quality`'s architectural review, the breaking-point characterisation at the V1 RC gate, and the human asking at every hard stop what the next order of magnitude looks like. |
| **AI behaviour that is technically correct and commercially wrong** | G8 asserts that the AI is grounded, escalates correctly, resists injection, and stays inside its cost budget. It cannot assert that the tone is right for a Nigerian bank's customers, that the escalation is early enough to protect a relationship, that a technically correct refusal is the answer a paying tenant wants, or that a resolution the ledger will bill is one the customer would agree was resolved. **This is the failure mode most likely to reach production, because it passes every check.** | Native-speaker panels; the human listening to real conversations at every AI-plane gate; the pilot; and the fact that D6 makes the Resolution Ledger contestable by the customer, which is the ultimate check on this class. |
| **Emergent behaviour across packets** | Every gate is scoped to a packet's diff plus regression. Nothing in G1–G12 asks whether the sixteen packets have assembled into a coherent product rather than sixteen well-tested subsystems. | The hard stops after P04, P08, P10 and P12, whose whole purpose is to review the assembly rather than the parts. |
| **Whether the estimate was honest** | The gates measure output quality, not schedule integrity. A packet delivered on time by descoping quietly passes every gate. | The deviations section of the Human Review Packet, the debt register, and the human comparing what was built against what the packet said it would build. |

**A green pipeline is a licence to review, not a substitute for one.** Everything in the left column above is a decision, and none of the nine agents is authorised to make it. That is the whole reason the sponsor's second requirement exists — that work proceeds to the next part only after the human reviewer has given the go-ahead through `gatekeeper` — and it is why the orchestrator refuses to dispatch packet *N+1* without a recorded human decision on packet *N*. The gates make "no errors" mechanical. Only the human makes it right.
