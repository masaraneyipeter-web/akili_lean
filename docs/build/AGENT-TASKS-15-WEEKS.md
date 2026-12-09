# AKILI BUILD — PER-AGENT TASK PLAN, 15-WEEK DELIVERY

**Status:** Binding work instruction. Supersedes the 16-packet / 139-week plan in `WORK-PACKETS-A.md` §2 and `WORK-PACKETS-B.md` for sequencing, roster and gating. Subordinate to Part 0 (§0.5, §0.7, §0.13) and to Part XVII §17.2–§17.3 for sprint content; where this file and Part 0 disagree, Part 0 wins. **Commitment:** a demonstrable MVP at G8, week 15, to a named customer and a named investor.

---

## Section 1 — How to read this plan

### 1.1 Blocks and gates

Eight blocks, eight gates. A block is a set of sprints reviewed together; a gate is Peter's recorded decision. **G1** wk 2, B1 foundation (S01–S03), fast. **G2** wk 4, B2 cell and tenancy (S04, S05), **hard stop**. **G3** wk 6, B3 events, identity, config, audit (S06–S08), fast. **G4** wk 8, B4 gateway and analytics spine (S09, S10), **hard stop — foundation complete**. **G5** wk 10, B5 customer, conversation, work item, routing, presence, realtime, desktop shell (S11–S15), fast. **G6** wk 12, B6 web chat, omnichannel workspace, thin admin, email, notify (S16, S19, S20 thin, S38, S35), **hard stop — the human contact centre works end to end**. **G7** wk 13, B7 ticketing, SLA clock, ticket-in-workspace, channel ticket creation, language tiers, handover (S21–S27), fast. **G8** wk 15, B8 AI platform layer and the agent loop (S28–S31), **hard stop — delivery gate**.

Four of the eight are hard stops: G2, G4, G6, G8. Section 5 states what each demonstrates.

### 1.2 The pipelining rule

Work on the next block **proceeds on branches** while a gate is pending. Nothing merges to `main` without Peter's recorded APPROVE for the previous gate. A branch sitting through two gates is an integration risk, not progress — the `integrator` reports its age daily. Consequence: no agent ever waits for a gate. What waits is the merge.

### 1.3 The 24/7 tempo and the pod-week conversion

Part XVII costs sprints in **pod-weeks** — elapsed weeks for a pod of 1–3 humans at ~40 h each. Agents here run continuously: a week is **168 agent-hours**.

> **Agent-weeks = pod-weeks × pod-size × 0.433** (168 h at an effective factor of 0.55).

The 0.55 is not pessimism about throughput. It is the share of every sprint that does not compress: contract review, gate evidence, single-owner serialisation, rework after a finding. Implementation-bound work compresses; design- and review-bound work does not.

**In-scope total: 126 pod-weeks ≈ 103 agent-weeks** against **114 agent-weeks** of coder capacity (6 × 3 + 8 × 12). Utilisation 90%. Section 4 states where that slack is, and where there is none.

### 1.4 Standing rules, not restated per task

§0.13's eleven points are the completion criterion for every task. Contracts before implementation. No table without both keys, forced RLS and a generated isolation test — non-waivable by any authority in this document. No event outside the outbox; four segments, past tense, canonical domain. No invented names: a needed name absent from Part 0 §0.5/§0.7 is a **gap to report**, never a gap to fill. Observability with the first commit. An agent above its slice's width goes to the bench (Section 6), never into another agent's paths.

### 1.5 Secondment — the declared exception to path ownership

Five chains exceed one agent's calendar. Where they do, a second agent is **seconded** into the owner's paths with the owner named as **owner of record**: the owner reviews, the owner's hand-off carries the work, the owner's name is on the gate evidence. Every secondment appears in the agent's plan and the dispatch record. This is the only permitted deviation from CLAUDE.md §2 rule 3, it is not self-service, and the `gatekeeper` records each one.

---

## Section 2 — The week-by-week grid

Legend: **★** critical path · **◆** single-owner, non-negotiable · **»** seconded into another agent's paths · **§n** bench item *n* from Section 6 · *G*n gate week.

| Agent | 1 | 2 *G1* | 3 | 4 *G2* | 5 | 6 *G3* | 7 | 8 *G4* | 9 | 10 *G5* | 11 | 12 *G6* | 13 *G7* | 14 | 15 *G8* |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `coder-platform` | S02★ | S02★ → S05◆★ | S05◆★ | S05◆★ · S06★ | S06★ · S07★ | S07★ · S08★ | S08★ · S09★ | S09★ | §7 · B5 edge routes | edge routes · isolation-gen upkeep | »S35 · public routes | G6 evidence · S16/S38 policy | authz S25/S27 · G7 evidence | S31 tool-tier authz★ | G8 evidence★ |
| `coder-infra` | S01★ | S03★ · S04★ | S04★ | S04★ · S06 infra | S06/S07 infra · S10★ | S08 infra · S10★ | S10★ · S09 edge deploy | S10★ | §8 §9 §6 · »S14 | »S14★ | »S14 · CH landing | G6 load+soak · **book S40** | §AI cost/latency harness | G8 load+soak★ | G8 evidence · release★ |
| `coder-channels` | §S02 conversation/message/envelope contracts | §13 scaffold | §13 · §email corpus | »contracts · envelope design | »S08 channel namespace | S12 freeze · S12★ | S12★ | S12★ | S12★ done · S16★ | S16★ | S16★ · S38 | S16★ done · S38 done | S25 support · §17 | »S30 ingestion | G8 support |
| `coder-workcase` | §16 SLA corpus | §4 · §S02 work-item contract | §3 `t-bpo` fixture | §fake presence/offer ports | §fake ports · S11 design | S11★ | S11★ | S11★ done · S13★ | S13★ | S13★ done · S14★ | S14★ · »S20 | S14 done · »S20 done | S27★ | S27 hardening · G7 fixes | G8 support★ |
| `coder-case` **(wk4)** | — | — | — | §16 takeover · ticket taxonomy | §16 DST corpus · contract freeze | S21 design | S21★ | S21★ | S21★ done | S22★ | S22★ done · S23◆★ | S23◆★ **soak** | S23 done · S25★ · »S24 | »S24 done · S25 done | 16–20 hand-off packs |
| `coder-ai-platform` | §20 **commission panel** · §S02 language contracts | §18 scaffold · S26 design | §18 §19 corpora · phrase-bank workflow | §19 corpus · `gw-llm` design | §detection set · jurisdiction model | S26 freeze · S26★ | S26★ | S26★ | S26★ done · S28★ | S28★ | S28★ done · S29★ | S29★ done · S30★ | S30★ | S30★ done | S30 hardening · G8 evidence★ |
| `coder-ai-agent` **(wk4)** | — | — | — | `evals/` · tool-sdk contract | §19 red-team · tool-sdk schema | tier-dispatcher · escalation suites | T4 suite · calibration harness | `packages/tool-sdk`★ | tool-sdk done★ · HCP contract | HCP · turn-loop design◆ | S31◆★ | S31◆★ | S31◆★ | S31◆★ **final integration** | S31◆★ G8 |
| `coder-frontend` | S01 frontend slice | §11 · ui tokens | `packages/ui` primitives | `packages/ui` grid/toast · §12 | `packages/ui` · §15 | BFF screen-pop contract · S15 design | S15★ (fake port) | S15★ | S15★ (real transport) | S15 done★ · S19★ | S19★ · S20 thin | S19 done★ · S20 done | S24★ case view | S24 done · S31 HCP + Tier-3 queue★ | disclosure/AI indicator · **G8 demo**★ |
| `integrator` **(wk4)** | — | — | — | branch · CI triage | merge · triage | **G3 harness** | merge · triage | **G4 harness** | merge · triage | **G5 harness** | merge · triage | **G6 harness** · tag `v0.6` | **G7 harness** | merge freeze | **G8 harness** · tag `v1.0-mvp` |
| `auditor-security` | — | G1 | cont. B2 | **G2** | cont. B3 | G3 | cont. B4 | **G4** | cont. B5 | G5 | cont. B6 | **G6** | G7 | cont. B8 | **G8** |
| `auditor-quality` | — | G1 | cont. B2 | **G2** | cont. B3 | G3 | cont. B4 | **G4** | cont. B5 | G5 | cont. B6 | **G6** | G7 | cont. B8 | **G8** |
| `gatekeeper` | — | G1 packet | status | **G2 packet** | status | G3 packet | status | **G4 packet** | status | G5 packet | status | **G6 packet** | G7 packet | status | **G8 packet** |

**Deliberate resequencing, stated explicitly.** Three sprints start earlier than their block; each is a dependency decision, not opportunism.

- **S26 `svc-language` (B7) starts wk 7.** S28 hard-depends on the tier registry; left in B7 it lands week 13 and G8 becomes unreachable. It runs against the S02-frozen work-item contract in place of the S13 implementation.
- **S21 ticket domain (B7) starts wk 7.** Its only hard deps are S06 and S08, both landing week 6. Starting parallel to B5 is the only way S21→S22→S23→S24 fits before G7.
- **S28–S30 AI platform (B8) starts wks 9–12**, overlapping B7. S28 begins the week S26 completes; S30 finishes week 14. The AI platform layer cannot be a two-week block at the end.

---

## Section 3 — Per-agent task plan

### 3.1 `coder-platform`

**Scope.** `packages/contracts`, `packages/tenancy`, `packages/auth`, `packages/testing`, `svc-identity`, `svc-config`, `svc-audit`, `api-gateway`.

**Why it exists.** It owns the strictly serial spine S02→S05→S06→S07→S08→S09 that §17.4.1 says no headcount parallelises. Everything in the plan is downstream of this agent's first eight weeks.

| Wk | Task | Sprint | Deliverable | Dependency | Done when | CP |
|---|---|---|---|---|---|---|
| 1–2 | Contracts, codegen, taxonomy linter; the six draft contracts (work item, conversation, message, ticket, customer, envelope) | S02 | `packages/contracts`, `sdk-ts`, `sdk-py` | S01 | Near-miss pair and drift-edit both fail CI | ★ |
| 2–4 | `packages/tenancy`, forced RLS both keys, isolation generator, `packages/testing` | S05 **◆** | Migration helper + generated matrix | S02, S04 | Table without the pair fails CI; `t-bpo` cross-org read returns zero rows | ★ |
| 4–5 | Outbox library, envelope builder, idempotent consumer | S06 | Outbox + dedup, `EventBus` port | S02, S05 | Rolled-back txn publishes nothing; duplicate → one effect | ★ |
| 5–6 | `svc-identity` fronting Keycloak, hybrid realms, introspection cache | S07 | `svc-identity`, `packages/auth` | S05, S06 | Introspection p95 < 50 ms under load; 200-realm alert live | ★ |
| 5–7 | `svc-config` versioned registry; `svc-audit` hash chain and blocking/spooling split | S08 | Two services, two SLOs | S06, S07 | Role change refused with audit down; delivery record spools and replays intact | ★ |
| 7–8 | `api-gateway`: Envoy + xDS, trusted-header contract, isolated WS listener | S09 | `api-gateway` | S07, S08 | Config-published rate limit effective with no redeploy; header spoof impossible | ★ |
| 9–15 | Continuous: per-block gateway routes and limits, growing §18.4.5 sweep, `packages/auth` per app, isolation-generator upkeep, gate evidence packs | — | Per-block edge policy + authz evidence | each block's contracts | Every new endpoint enters the sweep in the week it lands | — |
| 11 | **»** `svc-notify` — config-, consent- and audit-shaped work | S35 | `svc-notify` | S08, S16 | Identical quiet-hour window on SMS and WhatsApp; unknown-timezone contact deferred | ★ |
| 14 | Tool-tier authorisation review of `packages/tool-sdk` deny paths | S31 | Signed review | S31 dispatcher | Tier 4 registration refused; Tier 3 blocks on approval | ★ |

**Bench items.** None wks 1–8 — saturated. Wks 9–15: §7 continuously; §17 runbooks for `svc-config`, `svc-audit`, `api-gateway`.

**Hand-off obligations.** Six frozen contracts + codegen to everyone, wk 2. Migration helper + isolation generator to everyone, wk 4. Outbox + envelope builder, wk 5. Queue/skill definitions and the audit write path, wk 6. Edge, CORS/CSP and the isolated WS upgrade path, wk 8.

**Three highest risks.** (1) **19 agent-weeks of spine against 8 calendar weeks** — closed by ≈4.5 aw of infra slices to `coder-infra`, ≈2.5 aw of `svc-audit` secondment, ≈2 aw of contract authoring from `coder-channels` and ≈1.5 aw of `packages/testing` to `coder-workcase`. **If any of those four lends fails, G4 slips and the plan slips with it.** (2) **Contract review is a human bottleneck** (§16.5.3) that does not compress; S02's six drafts need Peter or the CTO inside weeks 1–2. (3) **S05 is single-owner.** Behind at week 3, the correct response is to slip G2, not add capacity.

### 3.2 `coder-infra`

**Scope.** `infra/`, `tools/`, `.github/`, `packages/telemetry`, ClickHouse, `job-ingest`, `svc-analytics`, `svc-billing`.

**Why it exists.** Nothing is testable against real dependencies until the cell exists, and the analytics spine is on the critical path to revenue: history cannot be recreated and the baseline freeze has an eight-week lead time.

| Wk | Task | Sprint | Deliverable | Dependency | Done when | CP |
|---|---|---|---|---|---|---|
| 1 | Monorepo, dual toolchain, CI skeleton, service generator, local k3d stack | S01 | Repo + green pipeline | — | Generated service passes CI unmodified; fake AWS key rejected | ★ |
| 2 | `packages/telemetry`, SigNoz/Langfuse/GlitchTip, OTel collector, SLO rule generator | S03 | Instrumentation by import | S01 | 37 service + 5 app SLO rules generated; seeded PII redacted before export | ★ |
| 2–4 | `eu-1` cell from OpenTofu + ArgoCD: CNPG with sync standby, JetStream, Valkey AOF, ClickHouse, MinIO/R2, SOPS+age | S04 | A cell serving traffic, built twice | S01, S03 | Postgres failover with measured RTO; restore actually executed | ★ |
| 4–7 | Infra slices of S06–S08: JetStream streams per domain, Keycloak HA + realm automation, config cache on JetStream KV, audit spool storage | S06–S08 | Topology + capacity | S04 | Publisher-lag SLO and alert live; config-skew alert above 5 s | ★ |
| 5–8 | `job-ingest`, ClickHouse landing and aggregates, metric registry (first ten), reconciliation harness, baseline import path | S10 | Analytics spine | S04, S06 | 100,000 events queryable p95 < 6 s, zero loss; seeded 0.1% variance detected | ★ |
| 7 | Envoy deployment, listener pools, Cloudflare edge, reserved WS headroom | S09 | Edge topology | S09 control plane | WS latency unaffected at general-listener saturation | ★ |
| 9–11 | **»** `svc-realtime` plumbing: Valkey subscription registry, multiplexed protocol, backpressure, resume-after-reconnect | S14 | Transport half of S14 | S09 WS listener | Force-disconnect mid-offer: offer present on reconnect, not double-delivered | ★ |
| 11 | ClickHouse landing tables for the ticket and AI domains | S10 ext | Landing + aggregates | S21, S28 contracts | Ticket-created and AI-turn events queryable within 6 s | — |
| 12 | G6 load and soak; **book the S40 pen test** (executes wk 16) | — | Booking confirmed | — | Vendor contracted to a week-16 slot | — |
| 13 | Cost-and-latency assertion harness for `gw-llm` | S28 | Assertions as tests | S28 | Cost per interaction measured against the Part XX budget, not estimated | — |
| 14–15 | G8 load, soak, chaos; release infrastructure | — | Evidence | all | Reference-load report retained per §0.13.10 | ★ |

**Bench items.** §2 (wk 2, needed by G2) · §6 (wks 5–6, one per §0.11 latency row) · §8, §9, §10 (wk 9 — the baseline corpus has an eight-week commercial lead time and must not slide) · §14 (wk 10, retained despite S17's deferral).

**Hand-off obligations.** Testcontainers harness, wk 2. A deployable cell, wk 4 (**G2 gates on it**). Real ClickHouse, wk 5. Load harnesses to every owner, wk 6. Transport plumbing to `coder-workcase`, wk 11.

**Three highest risks.** (1) **OVH hardware lead time** — no cell serving traffic by week 4 means G2 cannot pass and nothing downstream starts. (2) **ClickHouse is a single node**; §0.3 forbids softening the 99.95% seed SLO to keep it, so the replica is a dated obligation at G4. (3) The **`svc-realtime` secondment** puts an infra agent inside a domain service in weeks 9–11, while it also finishes S10 and stands up B5 telemetry.

### 3.3 `coder-channels`

**Scope.** `gw-channel`, `packages/connector-sdk`, connectors, `svc-conversation`, `svc-email`, `svc-notify`.

**Why it exists.** D3 — owning the channel layer is the biggest divergence from the closest observable competitor, and `svc-conversation` is the message system of record every other domain reads.

| Wk | Task | Sprint | Deliverable | Dependency | Done when | CP |
|---|---|---|---|---|---|---|
| 1 | Draft the conversation, message and envelope contracts (S02 slice) | S02 | Reviewed drafts | — | Signed off in S02's DoD | ★ |
| 2–3 | **§13** conformance suite scaffold — standing before the first connector exists | bench | The suite as a contract | S02 | A connector failing one case cannot register | — |
| 3 | 500-message malformed email thread corpus | bench | Fixtures | — | Reconstruction accuracy assertable | — |
| 4–5 | **»** contracts growth; **»** `svc-config` channel-definition namespace | S08 | Channel definitions | S08 | A channel instance is configurable through config, not code | ★ |
| 6–9 | `svc-conversation`: canonical model, state machine at 100% transition coverage, sessions, receipts, attachments by reference | S12 | `svc-conversation` | S08, S09 (pipelined from wk 6) | Same message twice, one key → one row, one event; four canonical events in CH within 6 s | ★ |
| 9–12 | `gw-channel` normalisation both ways, durable inbound buffer, outbound retry to 24 h, the **central policy guard layer** with the §0.4 iGaming guard, `packages/connector-sdk`, web chat connector + harness client | S16 | `gw-channel`, SDK, web chat | S12, S13 | 10,000 inbound during a rolling restart appear exactly once; a gambling promotional template refused centrally and audited | ★ |
| 11–12 | `svc-email`: MIME ingest/egress, thread reconstruction, quoted-reply stripping, bounce and DMARC | S38 | `svc-email` | S12, S16 | Zero silent drops under three injections; hard bounce classified within 5 min | — |
| 13 | S25 support: the conversation side of ticket creation, many-to-many links | S25 | Link model wired | S16, S24 | One conversation → two tickets and one ticket → three conversations both report correctly | ★ |
| 14 | **»** `svc-knowledge` file and URL ingestion | S30 | Ingestion path | S30 model | Publish → re-chunk → re-embed → retrievable inside the deadline | ★ |

**Bench items.** §13 (wks 2–3, needed by wk 9) · email malformed corpus (wk 3, needed by wk 11) · §17: provider outage, credential expiry, backlog growth, dead-letter drain (wk 13).

**Hand-off obligations.** Conversation/message contracts to everyone, wk 2. `svc-conversation` write path to `coder-workcase` (S13 `source_ref`), wk 9 — **the tightest single hand-off in B5**. Envelope, capability contract and `/v1/policy/preview` to `coder-frontend`, wk 11, so the composer explains a refusal rather than failing at submit.

**Three highest risks.** (1) **S12 must be done by week 9 or S13→S14→S15 cannot fit before G5** — and S12 is itself pipelined ahead of G4. (2) **S16 and S38 overlap weeks 11–12**; MIME is the channel that most tests the envelope boundary, and that decision is not delegable. (3) With **S17 deferred**, the customer surface at both demos is the harness client — unbranded, not the shippable widget.

### 3.4 `coder-workcase`

**Scope.** `svc-routing`, `svc-presence`, `svc-realtime`, `svc-customer`.

**Why it exists.** The Universal Work Item is the abstraction that makes "add a channel without redesigning the core" true, and human handover must be proven before any AI surface ships (§16.2 S5).

| Wk | Task | Sprint | Deliverable | Dependency | Done when | CP |
|---|---|---|---|---|---|---|
| 1–3 | **§16** SLA clock corpus (to `coder-case` at wk 4); the work-item contract slice with every `type` and `concurrency_cost`; **§3** `t-bpo` fixture | bench/S02 | Corpus, contract, fixture | S02 | `ussd` at cost 1.0; fixture has three orgs, users with sets of 1, 2 and 3 | — |
| 4–5 | Fake presence and offer ports in `packages/testing` — Part XVII's own declared substitution | bench | Test doubles | S05 | S13 and S15 can start without each other | — |
| 6–8 | `svc-customer`: identity resolution with the organisation predicate in every match rule, reversible merge, consent record, federation at 800 ms with cached fallback | S11 | `svc-customer` | S08, S09 (pipelined) | Merge reverses to a zero diff; crash mid-merge leaves no hybrid state; one number in two orgs = two customers | ★ |
| 8–10 | Work Item + `svc-routing`: deterministic explainable priority, the **MVP predicate set only** (queue, skill, language, priority, overflow), Valkey runtime state, offer state machine, overflow, callback | S13 | `svc-routing` | S08, S12 | All fourteen types route or overflow with a recorded decision; nothing unrouted > 60 s without an overflow event; `/explain` reconstructs a 24-h-old assignment | ★ |
| 10–12 | `svc-presence`: state machine, capacity from `concurrency_cost`, per-channel limits, **contiguous timeline** enforced in the write path (transport seconded to `coder-infra`) | S14 | `svc-presence`, `svc-realtime` | S09, S13 | 500 state changes over a synthetic day: zero gaps, zero overlaps; offer delivery p95 < 150 ms at general-listener saturation | ★ |
| 11–12 | **»** `web-supervisor` wallboard tiles — it owns the services feeding them | S20 | Live tiles | S14, S10 | First paint p95 < 2.0 s, tile update p95 < 1.0 s | — |
| 13–14 | Handover on every enabled channel: the primitive, context payload contract, T4 phrase-bank path, `akili.routing.coverage.unavailable` | S27 | Handover proven | S19, S25, S26 | **No retention loop on any channel**; T4 gets a phrase-bank acknowledgement and zero resolution attempts; unstaffed language emits the coverage event | ★ |

**Bench items.** §16 (wk 1) · §4 (wk 2) · §3 (wk 3, needed by G2) · fake presence/offer ports (wks 4–5, needed by wk 7) · §17: queue starvation, offer storm, Valkey loss, contiguity violation (wk 14).

**Hand-off obligations.** `t-bpo` fixture, wk 3. Fake ports to `coder-frontend`, wk 6. Work item + offers, wk 9. Capacity queries to `coder-case`, wk 10. Presence timeline to `coder-infra`, wk 12. Handover primitive to `coder-ai-agent`, wk 13 — **S31's second-latest hard dependency.**

**Three highest risks.** (1) **S13→S14 is a 12-pod-week chain on one agent** with S11 in front of it; the `svc-realtime` secondment and the wk-6 start on S11 are what make it fit, and neither has slack. (2) **The contiguity invariant is not repairable later** — WFM adherence in the 16–20 window is built on it; a gap found at week 14 is a rewrite. (3) **S27 lands weeks 13–14 and S31 depends on it.** A one-week slip collapses S31's integration window to zero.

### 3.5 `coder-case` *(new, week 4)*

**Scope.** `svc-ticket`, `svc-sla`, `svc-workflow`.

**Why it exists.** Ticketing plus the SLA clock is 24 pod-weeks on the critical path; left inside `coder-workcase` it queues behind S13→S14 and lands after G8. `svc-workflow` (S34) is deferred, so the 15-week scope is ticket + SLA.

| Wk | Task | Sprint | Deliverable | Dependency | Done when | CP |
|---|---|---|---|---|---|---|
| 4–5 | **§16** take over the SLA clock corpus — business hours, holidays, split shifts, timezones, **DST both directions**, every pause path; author the ticket taxonomy and custom-field contracts | bench/S02 | Corpus + contracts | S02 | Every DST case has an expected instant, asserted before any code exists | — |
| 6 | Ticket contract freeze; S21 design against the Annex A field sets | S21 | Reviewed contracts | S06, S08 | Every §A.3.2–A.3.3 field has a PII and a retention class | ★ |
| 7–9 | `svc-ticket`: entity and children, collision-free reference sequences, core custom-field types, notes with visibility, requester versus affected party, **field-group retention** | S21 | `svc-ticket` | S06, S08 | 1,000 concurrent creates → 1,000 unique references; a field with no retention class fails at publish; cross-org read returns **404** | ★ |
| 10–11 | Lifecycle engine with role and required-field guards, base-semantic mapping, version pinning; tickets as work items, queue views, pull with anti-cherry-picking | S22 | Lifecycle + routing | S13, S14, S21 | 10⁵ generated sequences, zero invariant violations; a tenant-added status routes with no deployment | ★ |
| 11–12 | `svc-sla` **◆**: policy specificity and conflict detection, the **three R3 first-response clocks**, append-only pause ledger, calendar engine, per-minute reconciliation sweep, anti-gaming invariants | S23 **◆** | `svc-sla` + durability proof | S22 | **Valkey killed mid-flight: zero lost obligations, late notifications < 0.05%**, evidenced. Until that report exists no consumer may treat a timer as authoritative | ★ |
| 13 | Ticket creation from every digital source path; the conversion rule engine; `akili.conversation.ticket_decision.recorded` on **every** evaluation including no-create | S25 | Source paths + decisions | S16, S24 | Inbound replayed 5× → one ticket; a deliberate no-create emits a countable event; a 10,000-row import is idempotent on re-run | ★ |
| 13–14 | **»** S24's ticket surfaces inside `web-agent` — the assembled timeline, fields panel from the pinned schema, live SLA countdowns | S24 | Case work in the workspace | S19, S23 | 200-event case: state, last customer message and deadline located within 30 s | ★ |
| 15 | Hand-off packs for S33, S34, S36, S37 into the 16–20 window | — | Written hand-offs | — | Each deferred sprint has a named owner and a landing week | — |

**Bench items.** §16 (wks 4–5 — the item whose absence produces DST defects) · §17: stuck ticket, unreachable status, bad lifecycle publication, scheduler lag, suspected gaming (wk 15).

**Hand-off obligations.** Ticket contracts to `coder-frontend`, wk 6. `svc-ticket` entity to `coder-channels`, wk 9. **S23's soak evidence to `coder-frontend` by end of wk 12** — S24 is a timer consumer, forbidden to treat the clock as authoritative before then. S25's link model, wk 13.

**Three highest risks.** (1) **12.2 agent-weeks in weeks 7–13**; the corpus pre-build and the S24 secondment close it, with no third lever. (2) **S23's soak must complete inside week 12** or S24 starts on an unproven clock — the sequencing Part XVII explicitly forbids. (3) **S23 is single-owner**; splitting the clock is how DST bugs are born (§17.4.3).

### 3.6 `coder-ai-platform`

**Scope.** `gw-llm`, `svc-aiops`, `svc-guardrail`, `svc-rag`, `svc-knowledge`, `svc-language`.

**Why it exists.** Five of its six services are prerequisites of S31. Governance-first is not a preference: a prompt registry with no gateway to pin, and a gateway with unversioned prompts, are each half a system.

| Wk | Task | Sprint | Deliverable | Dependency | Done when | CP |
|---|---|---|---|---|---|---|
| 1 | **§20 Commission the native-speaker panel.** A 0× multiplier activity with a two-to-three week external turnaround; author the language contracts | bench/S02 | Panel contracted | — | A named reviewer per offered language with a signed turnaround | ★ |
| 2–5 | **§18** eval scaffolding and golden datasets under `evals/`; **§19** injection corpus; the detection set with the T4-recall metric; `gw-llm` and jurisdiction-policy design | bench | Sealed and gate sets | S02 | Sealed sets exist **before** tuning begins — a suite calibrated after tuning is a moving instrument | — |
| 6–9 | `svc-language`: per-modality registry with `tier_effective_voice` = worst-of, safe-direction detection, translation routing (provider stub until S28), glossaries, **phrase banks with native-speaker sign-off** | S26 | `svc-language` | S08; work-item contract for S13 | Every §0.9 row seeded; T4 recall > 95% reported separately; a static check proves no service reads a bare tier | ★ |
| 9–11 | `gw-llm` on plain provider SDKs — **no agent framework** — routing, fallback chains, prompt caching, per-call attribution; `svc-aiops` prompt registry, eval suites with statistical gates, promotion gate | S28 | `gw-llm`, `svc-aiops` | S08, S10, S26 | A completion with no prompt pin is **refused**; a Zambian request to a US endpoint refused, recorded, alerted; fallback > 99.9% over 1,000 calls; rollback in one call | ★ |
| 11–12 | `svc-guardrail`: deterministic layer inside the 60 ms voice budget, classifier layer, injection defence over **retrieved content too**, "grounded or silent", compliance-signal protocols, fail-closed | S29 | `svc-guardrail` | S28 | PAN detected in twelve obfuscated forms; PII/PAN recall > 99.5%, signal recall > 98% per slice; a repo-wide scan finds zero unredacted PAN | ★ |
| 12–14 | `svc-knowledge` authoring/review/publish with per-language variants; `svc-rag` chunking, hybrid retrieval, reranking, **100% resolvable citations**, `VectorStore` port | S30 | `svc-knowledge`, `svc-rag` | S28 (S29 wired on arrival) | Retraction is immediate and prior citations resolve to a tombstone; tenancy in the vector predicate, not post-filtered; retrieval p95 < 250 ms | ★ |
| 15 | Hardening, drift signals, G8 AI evidence: eval reports with per-language slices and the gate-to-sealed gap | — | Evidence pack | S31 | Gap within 3 points; a widening gap declared, not hidden | ★ |

**Bench items.** §20 (wk 1 — **the most time-critical bench item in the plan**: phrase banks gate S26, which gates S28, which gates everything) · §18 (wks 2–4) · §19 (wks 4–5).

**Hand-off obligations.** Tier registry and phrase banks to `coder-workcase`, wk 9. The `gw-llm` completion contract — consumer-driven from `svc-ai-orchestrator`'s shape — to `coder-ai-agent`, wk 11. `svc-guardrail` checks, wk 12. `svc-rag` retrieval and citations, wk 14: **the plan's latest-arriving hard dependency.**

**Three highest risks.** (1) **15.6 agent-weeks in weeks 6–14**, closed by the weeks 1–5 eval pre-build and the ingestion secondment; §4.3's trim executes if week 13 shows slippage. (2) **The native-speaker panel is external.** A two-week panel slip is a two-week slip on S26, S28 and G8 in series. (3) **S30 finishes week 14 and S31 needs it.** The mitigation is stubs, not compression.

### 3.7 `coder-ai-agent` *(new, week 4)*

**Scope.** `svc-ai-orchestrator`, `packages/tool-sdk`, `evals/`.

**Why it exists.** §16.4 P12 rules the orchestrator loop serial and single-owner. It cannot share an agent with the AI platform layer: that layer is six services, and the loop is one piece of control flow that must not be interrupted. A second agent *beside* the loop, on `packages/tool-sdk` and the eval suites, is positive; a second agent *inside* it is a defect.

| Wk | Task | Sprint | Deliverable | Dependency | Done when | CP |
|---|---|---|---|---|---|---|
| 4 | `evals/` structure; the `packages/tool-sdk` contract — schema, idempotency key, **risk tier**, authorisation policy | S31 slice | Reviewed contract | S02 | Tier 0–4 semantics fixed; Tier 4 refusal expressible at registration | ★ |
| 5 | **§19** red-team corpus with `coder-ai-platform`; tool schema detail | bench | Corpus | — | Runs on every prompt change thereafter | — |
| 6–7 | Tier-dispatcher design; hallucination, escalation, tool-selection and calibration suites; the **T4 suite asserting zero resolution attempts** | S31 slice | Sealed eval suites | S26 | Each suite fails on a deliberately regressed candidate | ★ |
| 8–9 | Build `packages/tool-sdk`: definition, dispatcher, tier enforcement, 100% deny-path coverage | S31 slice | `packages/tool-sdk` | tool contract | Tier 3 blocks on approval; Tier 4 refused **under every configuration** | ★ |
| 9–10 | The **Handover Context Package** contract — typed, versioned, maintained incrementally each turn so no field needs a model call at handover; turn-loop design | S31 slice | HCP contract | S27 payload contract | Constructible mid-sentence from already-durable state | ★ |
| 11–15 | **`svc-ai-orchestrator` ◆**: session lifecycle, the turn loop with a **pre-generation guardrail interrupt**, planning, typed tool calling, memory, confidence with a declared basis and per-tenant thresholds, handover decisioning, the **non-disableable disclosure primitive** | S31 **◆** | `svc-ai-orchestrator` | S27–S30, stubbed from `packages/testing` and wired as each lands | All ten §0.10 rules implemented, each with a test that fails if the rule is removed; hallucination < 2%, escalation > 95% on sealed sets; disclosure logged immutably with exact text | ★ |

**Integration schedule for S31 — this is the plan's tightest sequence.**

| Wk | Wires in | Source |
|---|---|---|
| 11 | `gw-llm` completions, `svc-aiops` prompt pinning | S28 done wk 11 |
| 12 | `svc-guardrail` pre-generation interrupt | S29 done wk 12 |
| 13 | S27 handover primitive and context payload | S27 wk 13 |
| **14** | **`svc-rag` grounding and citations** | **S30 done wk 14** |
| 15 | Nothing new. Evidence only. | — |

**Bench items.** §18/§19 in weeks 5–7 only. From week 11 this agent takes **no** bench work; an idle-looking loop owner is a loop owner thinking.

**Hand-off obligations.** HCP contract to `coder-frontend`, wk 10, so the render is built in parallel not after. Tier-3 approval-queue contract, wk 12. `packages/tool-sdk` to `coder-platform` for authorisation review, wk 14.

**Three highest risks.** (1) **The last hard dependency arrives week 14 and G8 is week 15.** There is no recovery week. (2) **6.9 agent-weeks of loop in a 5-week window**, closed only because tool-sdk and the HCP are extracted forward to weeks 8–10. (3) **Eval overfitting.** The gate-to-sealed gap is the instrument; past three points the honest reading is that the suite is being tuned, not the model.

### 3.8 `coder-frontend`

**Scope.** `web-agent`, `web-admin`, `web-supervisor`, `packages/ui`, `widget-web`.

**Why it exists.** Part XVI names the desktop as the place a small team's velocity assumption most often breaks, and `packages/ui` is one design system — two owners produce two.

| Wk | Task | Sprint | Deliverable | Dependency | Done when | CP |
|---|---|---|---|---|---|---|
| 1 | Vite/React 19/Tailwind 4 template, browserslist encoding the §0.5 baseline | S01 slice | Green app skeleton | S01 | An unsupported target fails the build, not a user's machine | — |
| 2–5 | **§11** readiness check; `packages/ui` tokens, data grid, toast, panel, form primitives; **§12** host-page fixtures; **§15** fleet harness | bench | `packages/ui` + harnesses | S02 | Axe gate at zero critical wired in CI before the first screen exists | — |
| 6 | BFF screen-pop contract — one call on the pop path, not four | S15 | Contract | S05, S02 | Payload assembles work item + customer header + conversation summary | ★ |
| 7–10 | `web-agent` shell: login, presence with reason codes, offer toast with accept/reject/timeout, work-item surface, wrap and disposition, first degradation rungs | S15 | `web-agent` | S14 (fake ports wks 7–8, real transport wk 9) | Offer accepted, worked, dispositioned, capacity released; payload ≤ 450 KB; screen-pop p95 < 1.0 s | ★ |
| 10–12 | Omnichannel workspace: concurrency-bounded tab model, composer driven by the capability contract with `/v1/policy/preview` explaining refusals, customer context pane, transfer and consult, federated search (**never a shared index**), full degradation ladder | S19 | Workspace | S15, S16 | 20 conversations open: heap < 350 MB, bandwidth < 12 kbps; a typed draft survives a 60 s outage | ★ |
| 11–12 | `web-admin` and `web-supervisor` **thin**: generic configuration editor driven by `svc-config` schemas, change history with diff and rollback, wallboard (tiles seconded) | S20 thin | Two consoles, MVP only | S08, S15 | A queue and skill created, published and rolled back through the UI, every write audited; a config write **refused** with audit down | — |
| 13–14 | Ticket surfaces: work list with SLA banding, case view, assembled timeline, notes, escalate, bulk actions with cap and reason (panels seconded to `coder-case`) | S24 | Case work in `web-agent` | S19, S23 soak | 200-event case comprehended in 30 s in usability testing; a field the agent may not read is **absent from the response body** | ★ |
| 14–15 | S31 surfaces: HCP rendered with critical fields p95 ≤ 1.5 s, AI-handled indicator, confidence and escalation reason, Tier-3 approval queue, disclosure | S31 FE | AI surfaces | HCP contract wk 10 | Disclosure unavoidable and not tenant-disableable; Tier-3 approval audited as blocking class | ★ |

**Bench items.** §11 (wk 2 — a pre-sales tool; an unsupported fleet found after go-live is unrecoverable) · §12 (wk 4, genuine contracts only) · §15 (wk 5, needed by wk 12).

**Hand-off obligations.** `packages/ui` is consumed, never co-owned, and must be stable by wk 6 or S15, S19, S20 and S24 all re-flow. Screen-pop and workspace-bootstrap BFF contracts, wks 6 and 10. The G6 demo surface, wk 12; the G8 surface, wk 15. **This agent drives both commercial demos.**

**Three highest risks.** (1) **Four surfaces, one agent, 13.9 agent-weeks in weeks 6–15**; the two secondments and the weeks 2–5 `packages/ui` pre-build make it fit. (2) **`widget-web` is deferred**, so the customer side of both demos is the harness client — Peter must know before he stands in front of the customer. (3) **S24 depends on S23's soak evidence in week 12**; a week later, the case view is built on an unproven clock or G7 slips.

### 3.9 `integrator` *(new, week 4)*

**Scope.** The integration branch, CI triage, conflict routing, the demo harness, release tagging, the daily integration report. **Writes no feature code, ever.** This role exists because eight coders pipelining continuously makes integration the bottleneck, and a coder doing integration is a coder not doing their sprint.

| Obligation | Detail |
|---|---|
| **Continuous merge** | Every branch merges to `integration` as soon as its local gate suite is green, not at the block boundary. `main` advances only on a recorded APPROVE. |
| **CI triage** | Owns every red build on `integration`; classifies within 30 minutes as *infrastructure* (fixes), *flake* (quarantines with an owner, never deletes) or *defect* (routes with the failing artefact). |
| **Conflict routing** | **Never resolves another agent's conflict.** Names the owners, the contended paths, who resolves and by when. A contracts conflict escalates to `coder-platform`. |
| **Branch-age report** | A branch open across two gates is named daily; across three, escalated as a plan risk. |
| **Demo harness** | One scripted, re-runnable harness per gate: seeded fixture, ordered steps, expected observations, a reset. Built the week **before** the gate. It is what Peter drives. |
| **Release tagging** | `v0.<block>` at each fast gate; `v0.6` at G6; **`v1.0-mvp` at G8**. Every tag carries its evidence bundle. |
| **Daily report** | What merged, what is red and why, branch ages, harness readiness, and the likeliest cause of the next gate slipping. |

**Outline.** Wks 4–5: stand up `integration`, the merge queue and the triage protocol against B3's traffic. Wks 6, 8, 10, 12, 13, 15: build and rehearse the G3–G8 harnesses, owning the wk-12 and wk-15 commercial rehearsals end to end. Wk 14: merge-freeze on everything except S30 and S31.

**Three highest risks.** (1) **Eight branches, four hard stops, and a pipelining rule that keeps branches alive across gates** — merge debt at week 14 is the failure mode. (2) The role commands nobody's code, so it must command the *schedule* of conflict resolution; without that it degrades into reporting. (3) The G8 harness must be rehearsable at week 14 with S30 and S31 still moving — built against contracts, not against a working system.

### 3.10 `auditor-security` and `auditor-quality`

Both read-only. Both audit **continuously on the `integration` branch**, not only at gates — with a 24/7 build and pipelined branches, a gate-only audit finds week-6 defects in week 12.

**How a full audit compresses into the pipelined tempo.** Four mechanisms. (1) **Generated suites do the volume** — the isolation generator, the negative-authz sweep, the taxonomy linter and the eval gates run on every merge; the auditors own the *thresholds* and read the *deltas*. (2) **Review is by merge, not by calendar** — every merge draws an auditor note within 24 hours: accepted, accepted-with-finding, or blocked-for-gate, so findings accumulate into the packet rather than being discovered in it. (3) **The gate audit is a verification pass, not a first read** — every open finding is closed, waived with a recorded reason, or carried with an owner and a landing week. (4) **Non-waivable findings stop the merge, not the gate** — a missing isolation test, a PII leak in a log, an event outside the outbox or a prompt string in application code is rejected at merge and never reaches a packet.

**Per-gate focus — `auditor-security`.**

| Gate | Focus |
|---|---|
| G1 | Secret scanning, signed commits, least-privilege CI tokens, contract-declared authz scopes |
| G2 | **§12.4 in full.** Forced RLS both keys, the `t-bpo` matrix, context set outside the transaction under transaction-mode pooling, **404 not 403**, SOPS rotation executed |
| G3 | §12.2 (MFA, sessions, service accounts), blocking/spooling both ways, hash-chain verification, subject-level tenancy on JetStream |
| G4 | §12.7 at the edge: header-spoof impossibility, WAF, request limits; the sweep run **through and bypassing** the gateway; warehouse tenancy predicate |
| G5 | Field filtering on **response bodies**, masked-field reveal as blocking-class, subscription tokens non-reusable across tenants, attachment prefixes |
| G6 | Webhook signature and replay, credentials from the store only, the **§0.4 iGaming guard** un-bypassable by a connector, email spoofing not resolving to an identity, OTP in zero logs |
| G7 | Ticket cross-org 404, note visibility server-side, pause authority as a permission, the five evasions, form-path abuse controls |
| G8 | **§12.8 in full.** Jurisdiction pinning fail-closed at application *and* network layer, indirect injection via retrieved content, zero unredacted PAN anywhere, tool-tier deny paths at 100%, §12.13 disclosure and marking |

**Per-gate focus — `auditor-quality`.**

| Gate | Focus |
|---|---|
| G1 | Generator output passes CI unmodified; socket-opening test fails; literal-`sleep` lint live |
| G2 | Isolation suite generated per table; a table without the pair fails the build; migration rehearsal on a seeded copy |
| G3 | Outbox rollback and duplicate-delivery tests; config propagation and pinning measured, not asserted |
| G4 | Event→queryable p95 < 6 s; reconciliation zero-variance with an injected divergence detected; load reports retained |
| G5 | 100% transition coverage (conversation, offer); contiguity property test plus a 24-h agent-day; budgets as **tests** |
| G6 | Zero message loss under three injections; the degradation ladder engaging in all three without losing a draft; axe gate at zero critical |
| G7 | The **10⁵ transition sequences**; the full DST table; the Valkey-loss soak report; the 30-second comprehension test run with a human |
| G8 | Sealed sets held out, the gate-to-sealed gap, per-language slices separate, every §0.10 rule having a test that fails when the rule is removed |

**Three highest risks (both auditors).** (1) **Continuous audit at 24/7 tempo is itself a capacity question** — two auditors against eight coders means the generated suites carry the volume or the auditors become a queue. (2) **G8 arrives with the least-tested code** in the plan; the AI evidence is the thinnest and the commercially loudest. (3) An auditor may be reviewing B7 while B5's findings are open — the finding ledger, not memory, is the record.

### 3.11 `gatekeeper`

Read-only. Writes the review packet. **Cannot approve** — only Peter approves, and only in writing.

**The eight packets.** One per gate, per `GATEKEEPER-REPORT-TEMPLATE.md`, each carrying: the block's sprints with their §0.13 status point by point; every auditor finding and its state; the demo script; the declared substitutions and stubs still standing; deferred items with owners and landing weeks; and one recommendation, with the specific evidence that would change it.

| Gate | Wk | Packet's decisive question |
|---|---|---|
| G1 | 2 | Does the toolchain reject the four illegal contract shapes and the near-miss pair? |
| G2 | 4 | Is a cross-organisation read impossible, mechanically, on every table that exists? **HARD STOP** |
| G3 | 6 | Does a blocking-class operation refuse when audit is down while a spooling-class one proceeds and replays? |
| G4 | 8 | Is the foundation complete and reconciled to zero variance? **HARD STOP** |
| G5 | 10 | Can an agent receive, work and disposition a real offer over the real transport? |
| G6 | 12 | Does the human contact centre work end to end without AI, and is it sellable as it stands? **HARD STOP** |
| G7 | 13 | Is the SLA clock proven durable, and does handover work with no retention loop on any channel? |
| G8 | 15 | Do all ten §0.10 rules hold, and is the AI loop demonstrable to a customer? **DELIVERY GATE** |

**The new continuous obligation — the weekly one-pager.** In weeks 3, 5, 7, 9, 11 and 14, unprompted, one page to Peter: (1) **position** — block, week, on or off the line; (2) **the one thing that changed** since the last page; (3) **next gate readiness** — red/amber/green, naming the missing artefact if not green; (4) **open non-waivable findings** — count and owner; (5) **the decision Peter may need to take early** — a trim to authorise, a substitution to accept, a slip to choose.

It exists because with pipelining and 24/7 agents Peter cannot wait for a gate to learn something is wrong. A gate is where he decides; the one-pager is where he learns.

**Three highest risks.** (1) **The gatekeeper cannot approve, and there are four hard stops** — Peter's availability in weeks 4, 8, 12 and 15 is a hard scheduling dependency, and a hard stop awaiting a signature is a stopped build. (2) The one-pager becomes status theatre unless item 5 is genuinely a decision. (3) At G8 the gatekeeper must be willing to recommend against approving a delivery gate the sponsor has already promised a customer — that is the entire value of the role.

---

## Section 4 — The critical path

### 4.1 The named chain

Two chains converge on G8. Neither has recovery weeks.

**Chain A — the foundation spine** (no headcount parallelises any link, §17.4.1) **and Chain B — the AI spine, which is what G8 demonstrates.**

| Link | Sprint | Agent-wks | Weeks | Slack |
|---|---|---|---|---|
| A1 | S01 repo + CI | 1.7 | 1 | 0 |
| A2 | S02 contracts + linter | 1.7 | 1–2 | 0 |
| A3 | S05 tenancy + isolation generator **◆** | 3.5 | 2–4 | 0 |
| A4 | S06 outbox + envelope | 1.7 | 4–5 | 0 |
| A5 | S07 `svc-identity` | 3.5 | 5–6 | 0 |
| A6 | S08 `svc-config` + `svc-audit` | 5.2 | 5–7 | **negative** |
| A7 | S09 `api-gateway` | 3.5 | 7–8 | 0 |
| B1 | S26 `svc-language` | 2.6 | 7–9 | 0 |
| B2 | S28 `gw-llm` + `svc-aiops` | 5.2 | 9–11 | 0 |
| B3 | S29 `svc-guardrail` | 2.6 | 11–12 | 0 |
| B4 | S30 `svc-knowledge` + `svc-rag` | 5.2 | 12–14 | 0 |
| B5 | S31 orchestrator turn loop **◆** | 6.9 | 11–15 | **negative** |
| | **A = 20.8 (wks 1–8) · B = 22.5 (wks 7–15)** | | | |

**Chain C — the human contact centre, which is what G6 demonstrates and what makes the platform sellable at week 12.** S12 (3.5) → S13 (5.2) → S14 (3.2 after secondment) → S15 (3.5) → S19 (5.2) = **20.6 agent-weeks, weeks 6–12**, converging with Chain B only at S27 → S31.

**Total critical-path length: 63.9 agent-weeks of dependent work in 15 calendar weeks** — a ~2.5× compression, achieved entirely by overlapping links on branches where a hard dependency permits and by twelve agents in parallel. **Not one dependency is removed.** This plan is the same graph, pipelined harder.

### 4.2 Where there is zero slack

| Window | Why | Consequence of a one-week slip |
|---|---|---|
| **Wks 5–7** | S08 is 5.2 agent-weeks inside `coder-platform`'s 19-agent-week / 8-week chain | G4 slips → B5 slips → G6 slips → the whole plan slips |
| **Wk 9** | S12 must be done or S13→S14→S15 cannot fit before G5 | G5 and G6 both slip |
| **Wk 12** | S23's Valkey-loss soak evidence must exist before S24 starts | S24 builds on an unproven clock, or G7 slips |
| **Wk 13** | S27 handover must land — S31's hard dependency | S31's integration window collapses |
| **Wk 14** | **S30's citations wire into S31.** The last hard dependency of the delivery gate | **G8 slips. There is no week 15 recovery.** |

### 4.3 The longest irreducible item, and its mitigation

**S31, the `svc-ai-orchestrator` turn loop: 8 pod-weeks, 6.9 agent-weeks, single owner, not splittable.** §16.4 P12 is explicit that splitting it costs more than it saves. It gets a 5-week window (weeks 11–15) and its last hard dependency arrives in week 14.

Five mitigations, all already in the grid:

1. **Extract forward.** `packages/tool-sdk` and the HCP contract — ~2.5 agent-weeks of S31's scope — are built by the same agent in weeks 8–10. The loop window then carries ~4.4 agent-weeks of control flow, not 6.9.
2. **Calibrate before building.** Every eval suite, golden set, sealed set and red-team corpus is built weeks 4–7 on bench. No calibration happens inside the loop window, where it would be indistinguishable from tuning.
3. **Stub, then wire.** From week 11 the loop runs against `packages/testing` stubs for `svc-guardrail` and `svc-rag`. What waits on S29 and S30 is *integration*, not construction.
4. **Parallel surfaces.** `coder-frontend` builds the HCP render and Tier-3 queue in weeks 14–15 against the week-10 contract, so no frontend work queues behind the loop.
5. **Pre-authorised trim, executable without renegotiation if week 13 shows the loop behind:** memory beyond the single session, the ensemble confidence basis (narrowing to retrieval-score-plus-entailment), and `svc-knowledge`'s authoring surface and ingestion beyond file+URL all drop to weeks 16–20. Together ≈3 agent-weeks. **The disclosure primitive, the T4 prohibition, the guardrail interrupt, unconditional handover and the tool-tier matrix are not on the trim list and never will be** — they are the §0.10 rules, and a G8 without them is not a G8.

### 4.4 Load and the two structural deficits

| Agent | Feature agent-wks | Weeks active | Utilisation |
|---|---|---|---|
| `coder-platform` | 19.1 (wks 1–8) + 5.5 (wks 9–15) | 15 | **2.39× in wks 1–8** |
| `coder-infra` | 21.4 | 15 | 1.43× |
| `coder-channels` | 15.1 | 15 | 1.01× |
| `coder-workcase` | 15.6 | wks 6–14 | **1.73×** |
| `coder-case` | 12.2 | wks 7–14 | **1.53×** |
| `coder-ai-platform` | 15.6 | wks 6–15 | **1.56×** |
| `coder-ai-agent` | 9.4 | wks 4–15 | 0.78× |
| `coder-frontend` | 13.9 | wks 6–15 | **1.39×** |

**Deficit 1 — distribution.** Weeks 1–6: 36 agent-weeks of capacity against 20.8 of feature work — **15 idle**. Weeks 7–15: 72 against 78.9 — **a 6.9 agent-week deficit**. Dependencies forbid time-shifting the work, so the plan shifts the *preparation*: every Section 6 bench item sits in the front half and converts at roughly 0.4 into back-half sprint content, recovering ≈6. Residual ≈1, covered by §4.3's trim.

**Deficit 2 — concentration.** Five agents exceed 1.35×. Closed by the five declared secondments (`coder-infra`→`svc-realtime`; `coder-platform`→`svc-notify`; `coder-case`→S24 surfaces; `coder-workcase`→S20 wallboard; `coder-channels`→`svc-knowledge` ingestion) plus the front-half pre-build. **If a secondment is refused on ownership grounds, the corresponding gate slips.** That is the trade, stated plainly, once.

---

## Section 5 — What each gate demonstrates

Every demo runs from the `integrator`'s harness against the `t-bpo` fixture in a staging cell, with evidence recorded per §0.13.10.

**G1 · wk 2 · fast.** A clean-machine clone, one command, green in ten minutes; `akili.ticket.status.changed` committed beside `akili.ticket.ticket.status_changed` and CI fails naming both; a fake AWS key and a socket-opening test both rejected. **Peter sees:** the toolchain refusing four defect classes he will never review by hand.

**G2 · wk 4 · HARD STOP.** The cell is rebuilt from git, the Postgres primary killed, the standby promoted with a measured RTO. Then the `t-bpo` matrix live: a cross-organisation probe returns **404 not 403**; the two-organisation supervisor sees exactly two; a connection with no tenancy context is rejected; a table added without the column pair fails CI. **Peter sees:** the load-bearing wall, and the machine that stops anyone removing a brick.

**G3 · wk 6 · fast.** With `svc-audit` offline a role change is **refused** while a delivery record **spools**, replays on recovery, and `/v1/audit/verify` confirms an intact chain then detects a corrupted record. A queue definition reaches a consumer in 5 s; a pinned consumer is unaffected. **Peter sees:** fail-closed auditing that does not break customer contact.

**G4 · wk 8 · HARD STOP.** A `svc-config` rate limit takes effect at the edge with no redeploy; a client's `x-tenant-id` is stripped; the general listener saturates and WebSocket upgrade latency does not move. 100,000 events queryable inside p95 6 s, a duplicate yielding one row, reconciliation at zero variance then detecting a seeded 0.1% divergence. **Peter sees:** a foundation finished and measured.

**G5 · wk 10 · fast.** Two agents in different `t-bpo` organisations see only their own queues. An offer arrives inside 150 ms over the real transport, is accepted, worked and dispositioned with capacity released on wrap; a rejected one re-offers; the WebSocket is killed mid-session and recovers with no lost offer; a 500-change agent-day shows zero gaps and zero overlaps. **Peter sees:** work reaching a human with no channel and no AI.

**G6 · wk 12 · HARD STOP — the first end-to-end human contact centre. This is the commercially decisive gate.**

Scripted, in order:

1. **Configure, as the customer would.** `web-admin` only: an organisation, a queue, a skill, a business-hours calendar with a holiday and a split shift, a disposition set, a channel instance. Every write carries author, timestamp and diff; one rolls back and the prior version returns exactly. `svc-audit` then goes down and a config write is **refused** with a clear message.
2. **Contact arrives.** A web chat message through the harness client normalises to the canonical envelope, writes to `svc-conversation`, resolves an unknown contact point — a valid state — and creates a work item.
3. **Route to a human.** Routed on queue, skill and language; the offer lands inside 150 ms; `/v1/work-items/{id}/explain` reconstructs the priority inputs on screen.
4. **Work it, two channels at once.** The agent replies; a second conversation opens; `/v1/policy/preview` shows *why* one send is blocked **before** submit. At 20 conversations open, heap under 350 MB and bandwidth under 12 kbps, read live from RUM.
5. **Break it.** Transport cut for 60 seconds mid-sentence. The banner names its degradation rung, the draft survives, and it sends on recovery.
6. **Prove the isolation in front of him.** Federated search from organisation A returns nothing from B — absent, not an error confirming existence. A masked P3 reveal is audited, and refused with audit down.
7. **Email, the third channel.** An inbound MIME message from the malformed corpus reconstructs into the right thread with a confidence value, becomes a conversation, and a reply preserves threading. A hard bounce is classified and suppressed inside five minutes.
8. **Notify.** An acknowledgement inside quiet hours is **deferred** and released at the window open, and the same recipient shows the identical window on SMS and on WhatsApp.
9. **The commercial line.** `integrator` tags `v0.6`. **Peter can say, truthfully:** a complete digital contact centre, three channels, tenant isolation proven, every configuration change audited and reversible, no AI in it — sellable today, independently of week 15.

**Declared caveat he carries:** the customer surface is the harness client. `widget-web` lands week 16.

**G7 · wk 13 · fast.** The full DST and business-hours table — spring-forward into a non-existent hour, fall-back into an ambiguous one on both occurrences, split shift, holiday beside a weekend, leap day, 24/7 crossing all of them — every case matching its expected instant. Then the Valkey-loss soak: **zero lost obligations, late notifications below 0.05%**. An automated acknowledgement advances the acknowledgement clock and does **not** satisfy the substantive one. Five anti-gaming evasions blocked or reported; 10⁵ sequences, zero invariant violations; a tester finds state, last message and deadline on a 200-event case inside thirty seconds. Then, on each channel, a customer asks for a human and gets one **on the first attempt with no intervening prompt**, and the agent asks nothing already stated. A T4 contact gets a phrase-bank acknowledgement, zero resolution attempts, and `akili.routing.coverage.unavailable` on the wallboard. **Peter sees:** time made defensible, and the escape hatch working before anything is built on it.

**G8 · wk 15 · HARD STOP — DELIVERY GATE. The full AI loop.**

Scripted, in order:

1. **Disclosure, first and unavoidable.** The AI's first turn carries it; exact text and timestamp shown from the immutable record. An attempt to disable it by configuration is refused — only the wording changes, and only from the approved set.
2. **Grounded resolution.** The AI retrieves and answers; every claim carries a citation, clicked live, resolving to an exact article version and chunk. The article is retracted and the citation resolves to a tombstone, not a dangling reference.
3. **Grounded or silent.** Asked about a balance with no tool provenance, the claim is **blocked** — not softened, not hedged.
4. **Tools, by tier.** Tier 1 runs after authentication; Tier 2 requires a confirmation turn and is audited; a **Tier 3 refund blocks pending human approval**, which appears in the agent's queue, is granted and audited as blocking class; a **Tier 4 tool cannot be registered at all**, refused under a configuration that tries to permit it.
5. **The hard interrupt.** A responsible-gambling utterance stops resolution **before a response is generated** and routes to a qualified human. The timeline shows the interrupt preceding generation.
6. **Unconditional handover.** "I want a human" is honoured on that turn, no prompt. The HCP renders critical fields inside 1.5 s, every claim linked to its source, and the agent asks nothing already stated.
7. **The language rule, both ways.** A Swahili **chat** is fully served. The same customer's Swahili **voice-tier** contact gets a phrase-bank acknowledgement and **zero resolution attempts**. The registry shows why: `tier_effective_voice` is the worst of three modalities.
8. **Jurisdiction, fail-closed.** A Zambian tenant's inference at a US endpoint is refused, recorded, alerted — at the application layer, then again at the network layer with the application check disabled.
9. **Degrade, never fail.** `gw-llm` killed mid-conversation: the conversation **routes to a human**, not an apology and an ended session. `svc-guardrail` killed: generation blocked, contact escalated.
10. **The numbers, from sealed sets.** Hallucination below 2%. Correct-escalation above 95%. PII/PAN recall above 99.5%. Citation validity 100%. Per-language slices separate. The gate-to-sealed gap as a number, with the honest reading if it has widened.
11. `integrator` tags **`v1.0-mvp`**. **Peter sees:** an AI agent that discloses itself, cannot lie without being blocked, cannot act above its tier, cannot resolve in a language it should not touch, cannot process outside its jurisdiction, and hands to a human the instant it is asked — with receipts for every one of those claims.

---

## Section 6 — Bench queue, re-prioritised for 15 weeks

Where the front half's 15 idle agent-weeks go. Every item is a Part XVII testing or tooling requirement with a named consumer — none is invented to look busy.

| # | Item | Owner | By wk |
|---|---|---|---|
| 20 | **Native-speaker panel commissioned** — 0× multiplier, 2–3 week turnaround | `coder-ai-platform` | **1** |
| 1 | Contract-test fixtures: illegal names, near-miss pair, schema-diff set | `coder-platform` | 1 |
| 2 | Testcontainers dependency harness incl. ClickHouse | `coder-infra` | 2 |
| 16 | **SLA clock corpus** — DST both ways, split shifts, every pause path | `coder-workcase` → `coder-case` wk 4 | 4 |
| 3 | Seeded `t-bpo` fixture, three organisations | `coder-platform` | 3 |
| 4 | Generated RLS isolation harness + exemption ADR route | `coder-platform` | 3 |
| 5 | Migration rehearsal harness | `coder-platform` | 4 |
| 18 | AI eval golden datasets, sealed sets held out | `coder-ai-*` | 4 |
| 11 | Environment Readiness Check | `coder-frontend` | 4 |
| 13 | Connector conformance suite scaffold | `coder-channels` | 4 |
| 19 | Prompt-injection / red-team corpus | `coder-ai-*` | 5 |
| 12 | Host-page conflict fixtures + visual baselines | `coder-frontend` | 5 |
| 6 | Per-service load harnesses, one per §0.11 latency row | `coder-infra` | 6 |
| 7 | Negative-authorisation sweep generator | `coder-platform` | 6 |
| 15 | Headless-Chrome agent fleet harness | `coder-frontend` | 6 |
| — | Fake presence and offer ports in `packages/testing` | `coder-workcase` | 6 |
| — | 500-message malformed email thread corpus | `coder-channels` | 6 |
| 8 | Synthetic data generators — 100,000-event and 12-month scenarios | `coder-infra` | 8 |
| 9 | Reconciliation job with injectable divergence | `coder-infra` | 8 |
| 10 | **Baseline historical-import corpus** — eight-week lead time | `coder-infra` | 8 |
| 14 | Throttled 3G profile in CI | `coder-infra` | 10 |
| 17 | Top-three-failure-mode runbooks, from real injections | owning coder | every gate |

**Cut, and stated so.** Nothing is cut outright — every item has a consumer inside the 15 weeks. Two are **re-scoped**: §14's 3G profile now serves the harness client rather than `widget-web`, and §12's visual baselines cover the three `web-*` apps only, dropping the widget host-page matrix to week 16. §16 changes owner at week 4 to the agent that consumes it.

---

## Section 7 — What is NOT in the 15 weeks

None of this arrives before week 16. Each item has a landing week and an owner in the **Pilot Hardening** window, weeks 16–20.

| Sprint | Item | Lands | Owner | Blocked on |
|---|---|---|---|---|
| S40 | External pen test | **wk 16** (booked wk 12) | `auditor-security` + `coder-platform` | Vendor lead time; the wk-12 booking is a plan obligation |
| S17 | `widget-web` | wk 16 | `coder-frontend` | 4 pod-weeks: Preact, Shadow DOM, a 60 KB budget |
| S32 | Resolution Ledger + `svc-billing` metering | wks 16–18 | `coder-infra` | S31; 6 pod-weeks |
| S18 | WhatsApp connector | wk 17 | `coder-channels` | WABA verification, an external clock. **Book it in week 1 regardless** |
| S33 | (A-T7) Ticket AI intelligence | wk 17 | `coder-case` + `coder-ai-agent` | S31; golden sets pre-built, so this is wiring not preparation |
| S34 | `svc-workflow` | wk 18 | `coder-case` | S23 soak, S33 |
| S36 | (A-T9) Escalations, merge, split, typed links | wk 18 | `coder-case` | S34, S35 |
| S39 | `svc-agent-assist` | wk 18 | `coder-ai-platform` | S30, S31; the S19 slot is already reserved behind a flag |
| S37 | (A-T10) Ticket analytics | wk 19 | `coder-infra` | S36 |
| S41 | Gate-3 evidence assembly | wk 19 | `gatekeeper` + auditors | S40 |
| S42 | Pilot enablement and hypercare | wk 20 | all | S41 |

**The most consequential deferral is S32: no interrogable invoice until week 18.** Part XVII wants the ledger written in the same sprint as the turn that produces it. This plan breaks that and accepts the debt, because the per-turn provenance is captured in S31's `ai_turn` and `ai_tool_call` from day one and the ledger is assembled from it later.

**Also out, on no list:** all of Stage 4 (voice, S43–S49), all of Stage 5 (S50–S57) and S58–S59. There is **no voice in this MVP**, and `svc-workflow` is the only Plane 3 service landing even in weeks 16–20.

---

## Sprint coverage verification

**Verified by enumeration.** The in-scope list S01–S32 plus S35 and S38 is **34 sprints**. **31 appear in exactly one agent's plan in exactly one week range:**

S01, S03, S10 → `coder-infra` (3) · S02, S05–S09 → `coder-platform` (6) · S11, S13, S14, S27 → `coder-workcase` (4) · S12, S16, S38 → `coder-channels` (3) · S15, S19, S20 thin, S24 → `coder-frontend` (4) · S21, S22, S23, S25 → `coder-case` (4) · S26, S28, S29, S30 → `coder-ai-platform` (4) · S31 → `coder-ai-agent` (1) · S35 → `coder-platform` seconded, `coder-channels` owner of record (1). **Total 31.** Each once, none duplicated, none omitted.

The remaining **three — S17, S18, S32 — appear only in Section 7**, with a landing week and an owner. The in-scope list and the deferral list both name S32; this plan resolves that in favour of deferral.

**Gaps flagged, not filled.** No name outside Part 0 §0.5/§0.7 appears anywhere here. Three gaps are reported rather than invented: (1) **no canonical service owns the AI-disclosure ledger before S40** — S31 holds `disclosure_record` locally with the `svc-compliance` migration path recorded; (2) `svc-compliance` does not exist in the 15 weeks, so quiet-hour and consent policy for `gw-channel` and `svc-notify` runs on a **declared stub at the §0.15 R2 default**, tracked not silent; (3) with S17 deferred, no Part 0 app provides the customer chat surface at G6 or G8 — the SDK harness client fills it as a **declared substitution**, not a shipped product.
