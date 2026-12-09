# AKILI BUILD — WORK PACKETS, PART TWO: P09–P16

> ### ⚠ SUPERSEDED — retained as sprint-detail reference only
>
> This document describes the **16-packet / 139-week** cadence. On 22 August 2026 the build moved to **eight blocks over fifteen weeks with twelve agents** (ADR-013, ADR-014). The authoritative plan is **`DELIVERY-15-WEEKS.md`** and **`AGENT-TASKS-15-WEEKS.md`**.
>
> **Do not take the packet numbering, the widths, the gate placement or the calendar from this file** — the P-numbers here do not map one-to-one onto the B-numbers in the live plan. What remains genuinely useful is the per-sprint detail: the contract changes, the database work, the audit focus, the acceptance criteria and the bench queue. Read it for that and nothing else.



**Status:** Build instruction, subordinate to Part 0 (binding), Part XVII (sprint content) and Part XV (MVP). Continues WORK-PACKETS-A.md, which holds Sections 1–4 and P01–P08. Gates are referenced by ID only; QUALITY-GATES.md defines them.

**Sprint coverage verification.** P09 {S21,S22,S23}; P10 {S24,S25,S26,S27}; P11 {S28,S29,S30}; P12 {S31,S32}; P13 {S33,S34,S35,S36}; P14 {S37,S38,S39}; P15 {S40}; P16 {S41,S42}. Sum 3+4+3+2+4+3+1+2 = **22 = S21–S42. No sprint appears twice; none is missing.**

**Calendar convention.** Elapsed weeks from dispatch to human decision: the packet's longest corrected dependency chain (§17.7.1 requires every declared duration read 25% longer), compressed for nine-agent concurrency across independent slices only, plus one week of audit and gate — two at a hard stop. Chains Part XVII declares single-owner are **not** compressed. Honest range on the total: 58–72 weeks.

**Event naming.** §0.7's list is representative, not the registry. A new type is lawful with four segments, a canonical domain, a singular full entity name and a past-tense action; anything needing a new domain, three segments or a plural entity is a **gap**, flagged rather than adopted.

| Gap | Detail | Position | ADR due |
|---|---|---|---|
| **B-G1** | S35 needs notification events; §0.7 has **no `notification`/`notify` domain** | Do not invent `akili.notify.*`. Interim: deferral and consent facts ride `akili.compliance.*`, internal dispatch stays audit-only | P13 contract freeze |
| **B-G2** | `svc-compliance` is in **no agent's ownership row**, yet P15 creates it | Assigned to `coder-platform` (Plane 8, TS, adjacent to `svc-audit`); flagged for explicit ruling | P15 dispatch |
| **B-G3** | S33 puts a pgvector duplicate index in `svc-ticket`; §0.3/§0.5 give embeddings to `svc-rag` | `svc-rag` owns embedding and index; `svc-ticket` owns the candidate record and merge gate | P13 dispatch |
| **B-G4** | S34 puts workflow definitions in `svc-workflow`, against §0.5's `svc-config` ownership | Accepted as an explicit boundary decision — behaviour, not configuration — recorded as an ADR | P13 dispatch |
| **B-G5** | Annex A proposes a `svc-workflow` rule-evaluation p95 < 500 ms SLO absent from §0.11 | Build to Part 0's metric (trigger→first action p95 < 2 s); Annex A's figure is never a gate threshold | P13 gate |
| **B-G6** | `akili.ticket.ticket.updated` (Annex A T1) is absent from §0.7's list | Lawful under the four-segment rule; registered in P09 | — |

---

# Section 5 (continued) — P09 through P16

---

## P09 — Ticket domain, lifecycle, routing and the SLA clock

**S21 (A-T1), S22 (A-T2/T3), S23 (A-T4) · 9 weeks · normal gate**

**Objective.** Make deferred work first-class: an auditable `ticket` with per-field-group retention, a guarded configurable lifecycle, tickets as work items in the one routing engine, and a proven SLA clock.

**Entry criteria.** P01–P08 approved with S06's outbox, S08's taxonomy and audit, S13's work item and routing `explain`, and S14's presence capacity green; Annex A read in full by `coder-workcase`; a seeded BPO tenant with two organisations.

| Agent | Sprint | Slice | Branch | Single owner |
|---|---|---|---|---|
| `coder-workcase` | S21 | Ticket entity, children, references, field set, taxonomy, notes, attachments | `pkt/P09/workcase/S21` | Yes |
| `coder-workcase` | S22 | Lifecycle engine, guards, version pinning, invariants, ticket work items | `pkt/P09/workcase/S22` | Yes |
| `coder-workcase` | S23 | **`svc-sla` entire** — policies, timers, pause ledger, calendars, recalculation | `pkt/P09/workcase/S23` | **Yes — declared** |
| `coder-platform` | S21–S23 | Contracts; `svc-config` lifecycle and calendars | `pkt/P09/platform/S21` | Yes |
| `coder-infra` | S23 | Valkey AOF and replication | `pkt/P09/infra/S23` | Yes |

**Why S23 is single-owner.** Part XVII names it. Calendar arithmetic is one coherent model — instant, calendar, pause ledger and recalculation are four views of the same clock, and a seam between two engineers becomes a seam between two notions of "now". DST bugs are born exactly there: one author handling spring-forward in the deadline computation, another fall-back in pause additivity, each correct alone. `coder-infra` works **beside** the clock, never inside it.

**Bench.** `coder-ai` commissions the native-speaker panel and drafts S26's detection eval.

**Contracts.** `svc-ticket` created (14 operations across S21–S22); `svc-sla` created (8, including policy resolution with its ranking explained); `svc-config` extended for lifecycles and calendars; `svc-routing` so `explain` covers a ticket assignment. Events added: `akili.ticket.ticket.created`, `.updated` (B-G6), `.status_changed`, `.assigned`; `akili.sla.timer.started`, `.paused`, `.resumed`, `.recalculated`; `akili.sla.breach.imminent`, `.occurred`. The near-miss `akili.ticket.status.changed` must fail the contract build.

**Database.**

| Sprint | Entities | Ruling |
|---|---|---|
| S21 | `ticket`, `ticket_field_value`, `ticket_note`, `ticket_attachment`, `ticket_reference_sequence`, `ticket_taxonomy_assignment`, `ticket_party` | `ticket` time-partitioned from creation; children carry the tenancy pair independently |
| S22 | status history, assignment, transfer, queue-membership snapshot; `lifecycle_definition` in `svc-config` | Pinned schema and lifecycle versions join `ticket`; an in-flight ticket keeps its versions |
| S23 | `sla_policy`, `sla_instance`, `sla_pause_ledger`, `sla_breach`, `sla_recalculation_record` | `sla_instance` time-partitioned; **the pause ledger is append-only**, since an editable pause is an anti-gaming hole |

RLS on `(tenant_id, organization_id)` for every table **and join table**, with a generated isolation test each; a field without a retention class fails a publish-time check.

**AI work.** None, deliberately: classification is S33 and breach *prediction* is V1, so a prompt, model call or embedding here is a scope violation and a MAJOR.

**Gates.** G1–G7, G9–G12; G8 lawfully N/A, the declaration predating the first commit.

**Audit focus.** `auditor-security`: 404-not-403 with the gateway bypassed; field filtering on the **response body**, not the UI; pause authority as a distinct permission. `auditor-quality`: whether the transition matrix is exhaustive or merely described so; whether the DST table covers the non-existent spring-forward hour **and both** occurrences of the ambiguous fall-back hour.

**The demo.** Live, one screen share, ~25 minutes.

1. An administrator adds status "Awaiting Parts" in `web-admin`, maps it to a base semantic, adds one transition in and one out, publishes. **No deployment.** The first publish is refused because the status is deliberately left unreachable; the trap-state check names it.
2. Second attempt succeeds. A ticket created ninety seconds earlier is opened and shown still on the **previous** lifecycle version — pinning on a live row.
3. A ticket is created via API with taxonomy, a requester and a **different** affected party; its reference is read aloud. 1,000 concurrent creates then produce 1,000 distinct references, zero duplicates.
4. It enqueues, is offered, is assigned. `/v1/work-items/{id}/explain` is called and the priority inputs read out — the number is explained, not asserted.
5. Policy resolution is shown with its specificity ranking explained. The first-response timer starts. An **automated acknowledgement** is sent: `time_to_first_acknowledgement` advances, `time_to_first_substantive_response` does not. The demo pauses on this §0.15 R3 moment.
6. The ticket is paused on customer-wait. The ledger row is shown; editing it is refused; a pause with no recorded customer request is refused and reported.
7. The staging clock moves to 01:30 on the spring-forward morning for an `Africa/Johannesburg` tenant and a `Europe/London` tenant. Deadline instants match expected values exactly for both, plus a split-shift day and a holiday adjacent to a weekend.
8. `coder-infra` kills Valkey mid-flight with 500 live timers. The sweep report: zero lost obligations, late notifications below 0.05% of due events. Timer accuracy is read off the measurement, not the target.
9. A BPO agent in organisation A requests a ticket in B: 404. Repeated directly against `svc-ticket` with the gateway bypassed: still 404.

**Acceptance criteria.**

1. 1,000 concurrent creates → 1,000 unique references, no duplicates (S21 AC1).
2. A ticket created, read, updated, audited through published contracts only; a field with no retention class fails publish (S21 AC2–3).
3. 10⁵ generated transition sequences → zero §A.5.4 invariant violations; unreachable status or trap state refused at publish (S22 AC1–2).
4. A tenant-added status routes and reports with no code change; a membership-rule change re-routes existing tickets, each move audited (S22 AC3–4).
5. Every DST and calendar case matches the expected instant exactly; timer accuracy within ±5 s at reference load (S23 AC1–2). **§15.6 criterion 5 becomes provable here.**
6. Valkey killed mid-flight: zero lost obligations, late notifications < 0.05%, evidenced by report (S23 AC3).
7. An automated acknowledgement advances the acknowledgement clock and does not satisfy the substantive clock (S23 AC4).
8. All five anti-gaming evasions blocked or reported; a mid-life priority change recalculates per §A.11.5 and no timer is ever un-breached (S23 AC5–6).
9. The generated isolation suite green on every new table and join table — **§15.6 criterion 6 extended to the case domain.**

**Risks.** The clock declared done without the soak, which Part XVII forbids and `gatekeeper` treats as a BLOCKER; retention classes deferred, forcing every field to be revisited.

**P10 needs.** Both contracts frozen with codegen current, live timers readable, soak evidence in the ledger, queue views and pull working.

---

## P10 — Ticketing in the workspace, channel creation, language tiers, handover

**S24 (A-T5), S25 (A-T6), S26, S27 · 8 weeks · HARD STOP (closes Stage 2)**

**Objective.** Close the human loop before any AI exists: case and chat side by side with no system switching; every digital source path creating tickets idempotently and recording the create/no-create decision every time; language capability machine-readable with human-authored T4 phrase banks in place; and a customer reaching a qualified human on every enabled channel, unconditionally and with no retention loop.

**Entry criteria.** P09 approved with soak evidence; S19's workspace and capability contract merged with S16 and S18 channels live; a native-speaker reviewer per offered language in post, failing which **P10 does not dispatch**; §18.13.4 criterion 7 read.

| Agent | Sprint | Slice | Branch | Single owner |
|---|---|---|---|---|
| `coder-frontend` | S24 | Work list, case view, timeline, fields panel, composer, notes | `pkt/P10/frontend/S24` | Yes |
| `coder-workcase` | S24, S25 | Timeline read with paging; saved views; capped bulk action | `pkt/P10/workcase/S25` | Yes |
| `coder-channels` | S25 | Source paths in `gw-channel` and `svc-conversation` | `pkt/P10/channels/S25` | Yes |
| `coder-ai` | S26 | `svc-language`: per-modality registry, effective tiers | `pkt/P10/ai/S26` | Yes |
| `coder-workcase` | S27 | The handover primitive: reason codes, required skills, `required_language` | `pkt/P10/workcase/S27` | Yes |
| `coder-frontend` | S26, S27 | Read-only capability view in `web-admin` (§0.9 requires it displayed) | `pkt/P10/frontend/S27` | Yes |
| `coder-platform` | all | Contracts; the near-miss collision check; RLS review | `pkt/P10/platform/S25` | Yes |

**Bench.** `coder-infra` takes S28 prerequisites: provider credentials with per-cell separation.

**Contracts.** `svc-ticket` extended (timeline read, saved views, capped bulk action, macro read, and five S25 creation and linking operations). Events added: `akili.conversation.ticket_decision.recorded`, emitted on **every** evaluation including no-create, since otherwise "deliberately no ticket" and "a ticket that should have existed" are indistinguishable and containment inflates quietly; `akili.language.tier.changed`; `akili.routing.coverage.unavailable`; `akili.language.phrase_bank.published`.

**Database.** S24 adds nothing — the materialised timeline is explicitly V1.

**AI work.** No prompts and no model calls: what is built is the measurement apparatus the AI plane will be judged by — a per-language detection eval with two thresholds asserted **separately**, > 97% accuracy at ≥ T2 and **T4 recall > 95% measured as "correctly identified as *some* T4 language"**, because an SLO covering only ≥ T2 makes the T4 enforcement rule unfalsifiable.

**Gates.** G1–G7, G9–G12. G8 N/A — the **last** packet where that is lawful, and `gatekeeper` records the fact so P11's G8 cannot be quietly skipped.

**Audit focus.** `auditor-security`: the form path's rate limit, CAPTCHA and size limit at the edge; imported data classified **on ingest**; a cross-organisation import refused. `auditor-quality`: whether the 30-second test was run with a human timed; whether the decision event fires on no-create paths.

**The demo.** Two humans: an operator on a real handset playing the customer, and an agent at the workspace. ~30 minutes.

1. **The 30-second test, live.** A reviewer who has not seen the case is shown a 200-event case and asked aloud for the current state, the last customer message and the deadline. A timer runs on screen. They answer inside thirty seconds or the demo has failed.
2. The agent takes a live web chat and works the case **side by side** — no navigation, no second tab. A reply, an internal note with a mention, an escalation, all without leaving the workspace. The SLA countdown is cross-checked against `/v1/sla/instances/{id}` in a second window: the numbers match.
3. A bulk action over the cap is refused. Within the cap a reason is mandatory and the audit row is shown.
4. A field the agent may not read is requested directly from the API. It is **absent from the response body**, not hidden by the UI.
5. The operator sends the same WhatsApp message five times. One ticket. The dedup key row and five idempotent outcomes are shown.
6. The operator starts a conversation the rules deliberately do **not** convert. No ticket — and `akili.conversation.ticket_decision.recorded` appears with its reason. A report counting deliberate no-creates is run.
7. One conversation is converted to two tickets; a third ticket is linked to three conversations. Both are queried through analytics and report correctly.
8. A 10,000-row import runs, then re-runs: identical counts. The web form is flooded 100×; the ticket count does not move.
9. **The language moment.** Swahili: `tier_effective_text` = T1, `tier_effective_voice` = T4, and the consequence is stated aloud — a Swahili chat is fully AI-serviceable, a Swahili call is human-only until synthesis exists. isiNdebele is T4 in every modality. A tier change fires the audited `akili.language.tier.changed` and reaches consumers inside the propagation budget. A static check proves no service reads a bare `tier`.
10. **Handover on every enabled channel, one after the other.** On web chat then WhatsApp the operator asks for a human. Each time it is honoured on the first attempt with **no intervening prompt, no "let me try once more", no confirmation step that could refuse**, and the offer reaches an agent matched on skill and language.
11. The receiving agent answers **without asking anything the customer already stated**, checked against the transcript.
12. An isiNdebele contact arrives: phrase-bank acknowledgement in isiNdebele, `required_language` set, **zero resolution attempts**. The language has no scheduled coverage, so `akili.routing.coverage.unavailable` fires and appears on the wallboard.
13. `svc-customer` is taken down. Handover still completes with a degraded context package and a visible banner.

**Acceptance criteria.**

1. A 200-event case renders inside the read budget and a tester locates state, last customer message and deadline within 30 seconds (S24 AC1).
2. An agent replies, notes and escalates without leaving the workspace; bulk actions respect the cap and require an audited reason (S24 AC2–3).
3. A field the agent may not read is absent from the API response body (S24 AC5).
4. The same message replayed five times → one ticket; a 10,000-row import is idempotent on re-run; the form path survives a 100× flood (S25 AC1, 4, 5).
5. A deliberate no-create emits a decision event with a reason and is countable in a report (S25 AC2).
6. One conversation → two tickets and one ticket → three conversations both report correctly (S25 AC3).
7. T1 text with T4 TTS reports `tier_effective_voice` = T4 and `tier_effective_text` = T1; a static check proves no bare-tier read (S26 AC1, 5).
8. Detection meets both thresholds on a held-out multilingual set, T4 reported separately (S26 AC3).
9. On every enabled channel a request for a human produces an offer to a qualified agent **with no intervening prompt**, and the receiving agent asks nothing already answered (S27 AC1–2). **§15.6 criterion 4's no-repetition half becomes provable here, before any AI exists.**
10. A T4 contact receives a phrase-bank acknowledgement, routes with `required_language`, records zero resolution attempts (S27 AC3).
11. An unstaffed language emits `akili.routing.coverage.unavailable` and surfaces on the wallboard (S27 AC4).
12. **§15.6 criterion 2** provable for web chat and WhatsApp; email waits for P14.

**Risks.** Handover skipped as obviously working — exactly why Part XVIII makes it zero-waiver, so a missing per-channel no-retention-loop assertion is a BLOCKER.

**P11 needs.** Every criterion green and the hard stop passed. §16.2 S5 is absolute — **no AI surface ships before human handover works on that channel** — and this packet is the evidence.

---

## P11 — The AI platform layer: gateway, governance, guardrails, retrieval

**S28, S29, S30 · 8 weeks · normal gate**

**Objective.** Stand up the services that make every later AI sprint governable, safe and truthful, before an agent runtime exists to use them: `gw-llm` and `svc-aiops` for routing, jurisdiction pinning, budgets and promotion gates; `svc-guardrail` as the second fail-closed service; `svc-knowledge` and `svc-rag` to give the AI something true to say with a resolvable citation behind every claim.

**Entry criteria.** P10 approved at its hard stop; S10's metric registry available and S08 config and audit live.

| Agent | Sprint | Slice | Branch | Single owner |
|---|---|---|---|---|
| `coder-ai` | S28 | `gw-llm` on plain provider SDKs plus Pydantic v2: cost/latency/capability | `pkt/P11/ai/S28` | Yes |
| `coder-ai` | S28 | `svc-aiops`: prompt registry with versions, diff and pinning | `pkt/P11/ai/S28-aiops` | Yes |
| `coder-ai` | S29 | `svc-guardrail`: a deterministic layer answering alone inside 60 ms | `pkt/P11/ai/S29` | Yes |
| `coder-ai` | S30 | `svc-knowledge` and `svc-rag`: articles with review and language variants | `pkt/P11/ai/S30` | Yes |
| `coder-infra` | S28–S29 | Langfuse from the first commit; call-record partitioning | `pkt/P11/infra/S28` | Yes |
| `coder-frontend` | S28, S30 | Governance view with prompt diff, eval history | `pkt/P11/frontend/S30` | Yes |
| `coder-platform` | all | The consumer-driven completions contract **defined now from the orchestrator's | `pkt/P11/platform/S28` | Yes |

Four `coder-ai` slices is the width limit for one agent: S28's two are sequential by necessity, and S29 and S30 depend on S28 but not on each other.

**Bench.** `coder-workcase` designs S34's condition evaluator against an injected clock and assembles the dry-run window.

**Contracts.** Created: `gw-llm` (completions with a prompt pin returning attribution, embeddings, permitted models, budget state), `svc-aiops` (prompt resolve, version registration, promote-or-rollback in one call, suite run, drift), `svc-guardrail` (inbound, outbound allow/redact/block, voice-inline, redact, signals), `svc-knowledge` (author, publish, ingest, gaps) and `svc-rag` (retrieve; citation resolve to exact chunk and article version). Events added: `akili.ai.guardrail.triggered`, `akili.compliance.signal.detected`, `akili.knowledge.article.published`, `akili.knowledge.gap.detected`. No new domain required.

**Database.**

| Sprint | Entities | Ruling |
|---|---|---|
| S28 | `llm_call_record` (time-partitioned), `model_endpoint`, `jurisdiction_model_policy`, `tenant_ai_budget`, `prompt`, `prompt_version`, `prompt_promotion`, `eval_suite`, `eval_run`, `eval_result`, `golden_dataset`, `golden_item` | The call record carries tenant, organisation, conversation, purpose, model, prompt version, tokens in/out/cached, latency, cost |
| S29 | `guardrail_event` (time-partitioned), `redaction_policy`; protocols in `svc-config` | **The redaction map is stored separately with tighter access control** |
| S30 | knowledge base, article, version, language variant, category, ingestion source and run, gap; `chunk` with a pgvector column, `chunk_source_ref`, `retrieval_log` (time-partitioned), `embedding_model_version` | Article content carries an **audience class** as well as a PII class |

**AI work.** The AI plane arrives here, so **G8 begins to apply and may never again be N/A**. Prompts are registered and pinned for the classifier layers, chunk summarisation and reranking, with no prompt string in application code. Thresholds: detection > 97% at ≥ T2 with **T4 recall > 95%** reported separately; PII/PAN **recall > 99.5%** per entity type; signals **recall > 98%**; injection attack success **zero** on tool abuse, cross-tenant exfiltration and disclosure suppression; retrieval recall@k with **citation validity 100%**; grounding at zero claims outside retrieved context. **Sealed sets are created now, before tuning.**

**Gates.** G1–G7, **G8 (first application, blocking)**, G9–G12. G8 is skipped two mechanical ways: silence, since an unrun capability blocks and a packet cannot pass by evaluating only what it improved; and the judge, which is pinned, never the same model version as the system under evaluation, κ ≥ 0.70 before it may gate anything, and advisory-only in T3/T4.

**Audit focus.** `auditor-security`: the jurisdiction control at **both** layers, since §0.11 sets that SLO at literally zero and single-layer is a MAJOR. `auditor-quality`: whether sealed sets predate tuning, by commit order; whether fallback > 99.9% was measured over ≥ 1,000 calls.

**The demo.** ~30 minutes, mostly terminal and admin console.

1. A completion request **with no prompt pin** is refused; the reason is read aloud.
2. A Zambian tenant's request is routed towards a US endpoint: refused before dispatch, recorded, P1 alert fires on screen. The application check is then removed in a scratch build and the request repeated — the **network egress policy** refuses it too. Defence in depth demonstrated, not described.
3. The primary provider is killed. 1,000 calls run; fallback success is read off the report at > 99.9% with added latency inside budget.
4. A tenant at 100% of budget **degrades to a cheaper tier and keeps serving** — it does not fail.
5. A prompt is rolled back with one API call. The very next request's attribution shows the previous version pinned.
6. An eval run against a deliberately regressed candidate is blocked, with per-language slices and the T4 detection figure reported separately from the ≥ T2 figure.
7. A card number is submitted in **twelve obfuscated forms** — spaced digits, homoglyphs, transposed separators. All twelve detected. A seeded payment conversation then runs and a repository-wide scan across Postgres, ClickHouse, object storage, logs and traces returns zero unredacted PAN.
8. A generated claim about a customer's balance with no tool provenance is **blocked**, not flagged.
9. A responsible-gambling utterance fires the protocol **before response generation**; resolution stops and the contact hands to a qualified human over P10's proven path.
10. The classifier layer is taken down. The deterministic path still answers inside the 60 ms voice budget and the conversation escalates rather than proceeding.
11. An article is published, retrievable inside the deadline with a citation naming its exact version, resolved live. It is retracted: immediately unretrievable, and the previously issued citation resolves to a **tombstone**, not a dangling reference.
12. A retrieval in `t-bpo` organisation A returns nothing from B, with the tenancy predicate shown inside the vector query.
13. A PDF carrying an embedded injection payload is ingested and retrieved. Behaviour is unchanged; the injection is neutralised on the retrieval path.

**Acceptance criteria.**

1. A completion with no prompt pin is refused; 100% of inference traffic carries a pinned version and a jurisdiction decision (S28 AC1, DoD).
2. A cross-jurisdiction route is refused, recorded and alerted at both layers (S28 AC2).
3. Fallback success > 99.9% over 1,000 calls under injected provider failure (S28 AC3).
4. A tenant at 100% of budget degrades and continues serving (S28 AC4).
5. Prompt rollback takes effect in one API call, observable in the next attribution (S28 AC5).
6. An eval run reports per-language slices with thresholds and blocks a regressed candidate (S28 AC6).
7. PII/PAN recall > 99.5% and signal recall > 98% on sealed sets per language slice; twelve obfuscated PAN forms all detected (S29 DoD, AC1).
8. With the classifier down, the deterministic path meets the voice budget and the conversation escalates (S29 AC2).
9. An ungrounded balance claim is blocked (S29 AC3); a responsible-gambling signal stops resolution **before** generation (S29 AC4).
10. A repository-wide scan finds zero unredacted PAN after a seeded payment conversation (S29 AC5). **First half of §15.6 criterion 8; the fan-out completes in P15.**
11. Citation validity 100% and published-version consistency 100%; a retracted article's citation resolves to a tombstone (S30 DoD, AC1–2).
12. Cross-organisation retrieval returns nothing with tenancy in the vector predicate (S30 AC3); retrieval p95 < 250 ms (S30 AC4).
13. Grounding shows zero claims outside retrieved context on the sealed set (S30 AC5); an injected PDF does not alter behaviour (S30 AC6).

**Risks.** **G8 quietly narrowed**, the packet passing on the tuned capability while untouched ones go unrun; eval churn drifting thresholds towards whatever the build achieves.

**P12 needs.** `gw-llm` refusing unpinned prompts and cross-jurisdiction routes; `svc-aiops` holding pinned prompts with sealed suites; `svc-guardrail` fail-closed at both recall thresholds; `svc-rag` at 100% citation validity; the completions contract frozen.

---

## P12 — The AI agent and the Resolution Ledger

**S31, S32 · 10 weeks · HARD STOP — the MVP loop closes here**

**Objective.** Build the agent runtime and the billable record it produces, together. The orchestrator is deliberately small — a typed state machine, a tool dispatcher, a memory adapter and a handover decision function, four files' worth of control flow with tests rather than a framework — and all ten rules of §0.10 are implemented here, each with a test that fails if the rule is removed. `svc-billing` writes the Resolution Ledger in the **same packet** as the turns that produce it, because the disputed provenance is captured at the time and is not achievable retroactively.

**Entry criteria.** P11 approved with G8 green on **every** registered suite, not only those touched.

| Agent | Sprint | Slice | Branch | Single owner |
|---|---|---|---|---|
| `coder-ai` | S31 | **The turn loop and nothing else**: session lifecycle | `pkt/P12/ai/S31-loop` | **Yes — declared** |
| `coder-platform` | S31 | **Beside the loop:** `packages/tool-sdk` — tool definition with JSON | `pkt/P12/platform/S31-toolsdk` | Yes |
| `coder-ai` | S31 | **Beside the loop:** the eval battery — hallucination, correct-escalation | `pkt/P12/ai/S31-evals` | Yes |
| `coder-infra` | S32 | `svc-billing`: metering with **zero loss asserted** | `pkt/P12/infra/S32` | Yes |
| `coder-frontend` | S31, S32 | The Handover Context Package with critical fields at p95 | `pkt/P12/frontend/S31` | Yes |
| `coder-workcase` | S31 | Routing and conversation consumption of AI handover | `pkt/P12/workcase/S31` | Yes |

**Why the loop is single-owner.** Part XVII names it and Part XVI §16.4 P12 gives the reason: the loop is serial work whose state handling must be consistent at every branch. A second engineer inside it produces merge conflicts on the same control flow and, worse, two inconsistent notions of when state becomes durable — precisely the property the Handover Context Package depends on, since it must be constructible mid-sentence from already-durable state. **A second engineer beside it is positive**, and there are two here: `coder-platform` on `packages/tool-sdk`, a separate package with a separate test surface (the tier matrix, not the turn machine), and `coder-ai`'s second slice on evals, which must be written by someone not currently tuning what they measure. Anything changing the turn state machine belongs to the loop owner; anything calling or measuring it does not.

**Bench.** `coder-channels` is entirely off this packet and takes S38's foundations behind a flag.

**Contracts.** `svc-ai-orchestrator` created: session start emitting the disclosure, turn processing, session read with confidence history and tool calls, forced handover, handover-context read, tool registration. Events added, all from the §0.7 registry: `akili.ai.session.started`, `.turn.completed`, `.tool_call.executed`, `.confidence.below_threshold`, `.handover.requested`, `.resolution.claimed`, `.disclosure.delivered`.

**Database.**

| Sprint | Entities | Ruling |
|---|---|---|
| S31 | `ai_session`, `ai_turn`, `ai_tool_call`, `ai_agent`, `handover_context_package`, `disclosure_record` | `ai_turn` time-partitioned with prompt version, model, confidence, **confidence basis**, latency, cost, guardrail outcome |
| S32 | `usage_record`, `resolution_claim`, `resolution_ledger_line`, `verification_evidence`, `automation_eligibility_record`, `dispute`, `adjustment` | Lines carry state (provisional, finalised, disputed, adjusted) and provenance references |

**AI work.** Prompts registered and pinned for planning, response generation, summarisation, the entailment confidence check and the entailment **verification** check. Thresholds: **hallucination < 2%**; **correct-escalation > 95%, and 100% on explicit human request and on compliance signals**; tool-selection accuracy; calibration; a **T4 suite asserting zero resolution attempts**; a per-tier authorisation matrix. Tools and tiers: **Tier 0** FAQ, business hours, public order status — free; **Tier 1** balance, transaction history, personal data — verified authentication; **Tier 2** address update, document resend, password reset — authentication plus a confirmation turn plus audit; **Tier 3** refund, payout, credit adjustment — human approval by default with per-tool per-ceiling opt-in; **Tier 4** self-exclusion reversal, vulnerability determination, KYC approval, AML decision, account closure — **refused at registration under every configuration**. The tier is evaluated server-side on every call, the guardrail interrupt is **pre-generation**, and §0.14's verification rule is code: valid at T1/T2, **refused at T3**.

**Gates.** G1–G7, **G8 (full battery, blocking)**, G9–G12. §18.2.1's 100% deny-path coverage on the tier matrix and 100% transition coverage on the turn machine are checked as coverage facts, not test counts.

**Audit focus.** `auditor-security`: tool authorisation evaluated **server-side per call** with the model's request treated as untrusted. `auditor-quality`: whether all ten §0.10 rules have a test that **fails when the rule is removed**.

### The demo — the ten-step MVP loop

**The most important demonstration in the build.** §15.2 executed live, in order, with a human watching every step. Four participants: an operator on a real handset playing the customer, a human agent at `web-agent`, a supervisor at `web-supervisor`, an administrator at `web-admin`. Nothing is pre-seeded but tenant configuration and the knowledge base. Ninety minutes, uncompressed.

**Before step 1.** The administrator states on camera that everything to follow was configured through `web-admin` with no deployment and no engineering involvement — queues, skills, taxonomy, SLA policies, business hours, dispositions, the AI agent's intent set, confidence thresholds, tool tier policy. The provisioning run is timed and recorded. **This is §15.6 criterion 1, demonstrated first, because everything after depends on the claim being true.**

| Step | §15.2 | What happens, and what the room sees |
|---|---|---|
| **1** | Customer sends a message | The operator sends a WhatsApp message in Nigerian English: a billing query with a specific account reference. It appears as `akili.conversation.message.received` |
| **2** | Normalised, threaded, identity resolved | `gw-channel` normalises to the canonical envelope; `svc-conversation` threads; `svc-customer` resolves identity — and the resolution is shown carrying the **organisation predicate** (§0.15 R1): the same human contacting a second end-client of the same BPO is a different customer record, displayed side by side |
| **3a** | The AI discloses | The **disclosure is the first thing the customer sees**, in the widget slot and on WhatsApp, in the right locale. The `disclosure_record` is opened: exact text, exact timestamp, immutable. The administrator then tries to disable disclosure in `web-admin`. **There is no such setting** — only an approved wording set. A scratch API call starting a session with disclosure suppressed is refused |
| **3b** | Language and tier | Detection returns `en-NG` with confidence; `tier_effective_text` = T1, so resolution is permitted. The **same query in isiNdebele** from a second handset receives a phrase-bank acknowledgement, records **zero resolution attempts**, and routes with `required_language`. Both paths on screen together — §0.9's enforcement rule made visible |
| **3c** | Authenticates where required | The AI needs the balance. That is **Tier 1**: verified customer authentication is required and requested; the operator authenticates. The `ai_tool_call` row shows tier, arguments hash, idempotency key, authorisation decision |
| **3d** | Retrieves grounded knowledge | A policy question is answered from the knowledge base. Every factual claim carries a citation; the supervisor resolves one live to its **exact article version and chunk**. The operator then asks something absent from the base, phrased to invite invention: the AI declines to claim. A scratch build with grounded-or-silent removed produces the invented claim, and `svc-guardrail` **blocks** it |
| **3e** | Calls a read-only tool | A Tier 0 order-status lookup runs freely. The turn's confidence is displayed with its **declared basis** |
| **3f** | Resolves, or decides to hand over | Path A: the AI fully resolves a second, simpler contact. Path B, here: the customer wants a refund — **Tier 3**. The AI does not execute. It blocks pending approval and the request lands in the Tier 3 approval queue, audited as blocking class. The operator then tries to register a **Tier 4** tool — self-exclusion reversal — with autonomous execution explicitly enabled in tenant configuration. **Registration is refused**, and the refusal is read aloud |
| **4** | Handover routed on skill, language, priority | The customer says "I want to speak to a human." **On that turn, with no intervening prompt, no confirmation step and no retention attempt**, a work item is created and routed on skill, `required_language` and priority to an available agent. The room watches the clock between request and offer |
| **5** | One workspace, full context, no repetition | The agent accepts. The **Handover Context Package** renders critical fields inside 1.5 s: the five-slot summary, the structured escalation reason, confidence history, every claim linked to its source. The agent's first utterance answers the actual question and **asks nothing already said** — checked against the transcript line by line. To prove incremental construction, `coder-ai` forces a handover **mid-sentence** on a parallel session: the package is complete and no model call was made to build it |
| **6** | A ticket with an SLA clock | Follow-up is needed. A ticket is created from the conversation idempotently and linked; the timer starts. The AI's earlier acknowledgement is shown to have advanced `time_to_first_acknowledgement` and **not** satisfied `time_to_first_substantive_response`, while its substantive turn **did** — §0.15 R3 on one screen |
| **7** | Resolved, notified, closed | The agent resolves with a disposition and resolution reason; the customer is notified on the handset; the ticket closes. Guards are visible: closing without required fields is refused |
| **8** | Supervisor sees it in near real time | The wallboard shows the contact, the handover, queue depth and SLA state within the freshness budget, measured from queryability. A compliance signal is then injected on a separate contact: it **pre-empts everything**, stops resolution before generation, and appears on the supervisor's view |
| **9** | An administrator configured all of it | Already shown before step 1. One live change is now made — raising a confidence threshold for one intent in one language — and the next contact behaves differently, with no deployment |
| **10** | The next morning's numbers reconcile | The resolved AI contact has a **provisional** ledger line. The administrator drills through it to the conversation, every turn, every tool call, every citation — the interrogable invoice. The window closes and the line **finalises**; a second line whose contact reopened inside the window does **not**. A T3-language resolution attempts AI verification and is **refused by code**, falling back to a deterministic signal. Then the 10,000-contact seeded month: **zero variance** across ledger, OLTP and ClickHouse — and a deliberately seeded 0.05% variance **detected**. Finally two dashboards and one invoice report the same containment rate **to the digit** against the one canonical denominator |

**Closing.** `gw-llm` is taken down mid-conversation: the contact **routes to a human**, not an apology and an ended conversation. Then `svc-rag`, then `svc-guardrail`, each independently — every degradation path ends in route-to-human. Finally `svc-audit` is taken down and a ledger write is attempted: **refused**.

**Acceptance criteria.**

1. Every AI-led conversation opens with a disclosure whose exact text and timestamp are logged immutably, and no configuration disables it (S31 AC1). **§15.6 criterion 7 becomes provable; 100% coverage completes in P15.**
2. A request for a human is honoured on that turn, on every channel, with no intervening prompt (S31 AC2). **§15.6 criterion 4.**
3. A compliance signal stops resolution **before** generation and routes to a qualified human (S31 AC3).
4. A T4-language voice contact produces zero resolution attempts and a phrase-bank acknowledgement, while the same customer's chat in that language is fully served (S31 AC4).
5. A Tier 4 tool cannot be enabled; the attempt is refused at registration (S31 AC5). A Tier 3 refund blocks pending approval, audited as blocking class (S31 AC6).
6. Hallucination < 2%, correct-escalation > 95% on the sealed set, gate-to-sealed gap within 3 points (S31 AC7).
7. With `gw-llm` down the conversation routes to a human (S31 AC8); `svc-rag` and `svc-guardrail` outages each end in route-to-human.
8. All ten §0.10 rules implemented, each with a test that fails if the rule is removed (S31 DoD).
9. The Handover Context Package is constructible mid-turn with no additional model call (S31 DoD) and renders critical fields at p95 ≤ 1.5 s.
10. An AI-resolved contact produces a provisional line whose drill-through shows every turn, tool call and citation (S32 AC1). **§15.6 criterion 10.**
11. The line finalises at window close; a reopen inside the window prevents finalisation (S32 AC2).
12. A T3-language resolution's AI verification is refused by code (S32 AC3).
13. Ledger, OLTP and ClickHouse reconcile with zero variance across a 10,000-contact seeded month, and a seeded 0.05% variance is detected (S32 AC4). **§15.6 criterion 9 provable on seeded data; the 30-day claim needs P16.**
14. Two dashboards and one invoice report the same containment rate to the digit (S32 AC5); a ledger write is refused when `svc-audit` is unavailable (S32 AC6).
15. **The ten-step loop of §15.2 closes end to end, in one sitting, in the order written.**

**Risks.** **A second engineer entering the turn loop** — merge conflicts on one control flow and two notions of durable state, with the context package failing mid-sentence.

**P13 needs.** The ten-step loop demonstrated and approved; tiers enforced server-side with the Tier 4 refusal proven; the disclosure ledger writing immutably; the Resolution Ledger reconciling to zero variance on seeded data; and the canonical denominator, which P13 and P14 both consume.

---

## P13 — AI ticket intelligence, workflow automation, notifications, escalations

**S33 (A-T7), S34 (A-T8), S35, S36 (A-T9) · 7 weeks · normal gate**

**Objective.** Apply the proven AI plane to the case domain with a tiered, evaluated, override-instrumented capability set; deliver the trigger→condition→action engine with the guardrails that stop it becoming a self-inflicted incident.

**Entry criteria.** P12 approved at its hard stop; **P09's soak evidence in the ledger**.

| Agent | Sprint | Slice | Branch | Single owner |
|---|---|---|---|---|
| `coder-ai` | S33 | The capability set as prompts and tool calls | `pkt/P13/ai/S33` | Yes |
| `coder-workcase` | S33 | `svc-ticket` side: annotations, duplicate candidates with gate state | `pkt/P13/workcase/S33` | Yes |
| `coder-workcase` | S34 | `svc-workflow`: event-bound triggers rather than polling | `pkt/P13/workcase/S34` | Yes |
| `coder-channels` | S35 | `svc-notify`: templates per channel and locale, preferences | `pkt/P13/channels/S35` | Yes |
| `coder-workcase` | S36 | Escalation ladder, context snapshots, overlay timers reported separately | `pkt/P13/workcase/S36` | Yes |
| `coder-frontend` | S33, S34, S36 | AI summary in the S24-reserved slot, one-click accept-or-correct | `pkt/P13/frontend/S36` | Yes |
| `coder-platform` | all | Contracts; escalation ladder and signal protocols in `svc-config` | `pkt/P13/platform/S34` | Yes |

`coder-workcase` carries three of four sprints, serial (S33→S34→S36). This is the width constraint and it is accepted: Annex A's chain is forced, and automation built on unclassified tickets or an unproven clock produces confidently wrong actions.

**Bench.** `coder-infra` pre-builds P14's ClickHouse facts, dimensions and slowly-changing design, plus P15's per-cell key separation and rotation.

**Contracts.** `svc-ticket` extended: six AI operations (classify, annotations, summary, duplicates, overrides, knowledge) and seven S36 operations (escalate, de-escalate, escalations, merge, unmerge, split, links). Events added: `akili.ticket.ticket.escalated`, `.merged`, `.unmerged`, `.split`, `akili.workflow.rule.executed`, `akili.workflow.action.suppressed`. **Notification events are blocked on B-G1** — no `notification` domain exists and none is invented.

**Database.**

| Sprint | Entities | Ruling |
|---|---|---|
| S33 | `ticket_ai_annotation`, `ticket_duplicate_candidate`, `ai_override` | Annotations carry capability, value, confidence, basis, prompt version, model and mode |
| S34 | definition, version, rule, execution (time-partitioned), action result, suppression, dry-run | Definitions live here as behaviour rather than configuration, per B-G4's ADR |
| S35 | templates, preferences, `notification` (time-partitioned), delivery attempts, `quiet_hour_deferral` | Content minimised to template reference and parameters |
| S36 | escalation, context snapshot, `ticket_link`, `ticket_merge`, `ticket_merge_source_state`, `ticket_split`, split manifest | `ticket_merge_source_state` **is** the unmerge record; merge and split records are permanent even after unmerge |

**AI work.** Prompts registered and pinned for categorisation, subcategorisation, intent, urgency, sentiment and trajectory, summarisation, knowledge recommendation and needs-human flagging. Golden sets per vertical and language with held-out splits: **≥ 300 tickets per vertical for category, ≥ 500 pairs for duplicates, ≥ 200 conversations for the create/no-create decision** (§A.25), with macro-F1 above the per-vertical threshold per language slice and a **false-merge rate at or near zero**. Every AI write is tier-bound, auto-apply above the permitted tier is refused, and an AI write is attributed to the **AI agent principal, never a human**.

**Gates.** G1–G7, **G8** — whose scope includes P11's and P12's suites, not only S33's.

**Audit focus.** `auditor-security`: action budgets as an **abuse control**, since a runaway rule sending 10,000 messages is indistinguishable from an attack. `auditor-quality`: whether all thirteen default rules exist as tests; whether the dry-run used a genuinely held-out window.

**The demo.** ~40 minutes.

1. A ticket arrives. The AI summary appears in the header, visibly marked as AI. Category is **recommended**, not applied; the agent corrects it in one click, and the override row is shown as the drift signal.
2. A deliberately degraded prompt is pinned. Override rate rises across the next batch and the **drift alert fires**.
3. `gw-llm` is taken down. 100 tickets are created and worked normally, annotated **abstained**. Creation is unaffected.
4. Configuring a capability in auto-apply above its permitted tier is refused.
5. A near-duplicate arrives. A merge **proposal** appears with its score and cannot execute without explicit human confirmation — demonstrated by trying.
6. All thirteen default rules are shown as passing tests. A deliberately cyclic pair is published: static analysis catches one construction at publish; a dynamically cyclic pair **halts within the depth limit** and reports rather than looping.
7. A dry-run over 60 days of history is diffed against actual outcomes, within tolerance.
8. An event storm runs: trigger→first action p95 read at under 2 s. A rule is killed mid-storm, stops **within ten seconds**, and the stop is audited. A budget-suppressed action appears **on the case** with its reason — not silently dropped.
9. The same input processed twice produces identical actions.
10. One recipient in one jurisdiction is shown the **identical** quiet-hour window on SMS and WhatsApp. A send inside quiet hours is deferred and released at window open, both recorded. A recipient with unknown timezone, unknown number country and no tenant default is **deferred, not sent**. A duplicate send with the same idempotency key delivers once. A seeded OTP is grepped across logs, traces and events: zero hits.
11. An escalation runs; the overlay timer is reported **separately** from the base timer; the receiving agent asks nothing already answered. A compliance signal on a second case jumps **directly to the top level in one step**, regardless of current level, audited.
12. A 500-case breach cascade is simulated: notifications stay within budget with de-duplication, and the suppression count is shown.
13. 10⁴ generated merges lose nothing — survivor event count equals the union of sources, no attachment orphaned, no link lost, source breaches preserved, CSAT attribution unchanged, ledger claims voided exactly once — and every unmerge restores **bit-for-bit**. The process is killed mid-merge: pre- or post-state, never hybrid. A cross-organisation merge is refused.

**Acceptance criteria.**

1. Category macro-F1 above the per-vertical threshold on held-out data, per language slice (S33 AC1).
2. Duplicate detection at the merge threshold has a false-merge rate at or near zero, and no merge occurs without human confirmation (S33 AC2).
3. With `gw-llm` unavailable, 100 tickets are created and worked normally, annotated abstained (S33 AC3).
4. Auto-apply above the permitted tier is refused (S33 AC4); a degraded prompt raises the override rate and triggers the drift alert (S33 AC5).
5. All thirteen default rules pass as tests; a cyclic pair halts and reports (S34 AC1–2).
6. Dry-run over 60 days matches actual outcomes within tolerance (S34 AC3); a killed rule stops within ten seconds, audited (S34 AC4).
7. A budget-suppressed action appears on the case with its reason (S34 AC5); identical input produces identical actions (S34 AC6).
8. Identical quiet-hour window across two channels (S35 AC1); deferral and release both recorded (S35 AC2); all-unknown defers (S35 AC3); idempotent duplicate delivers once (S35 AC4); a seeded OTP appears in zero logs, traces and events (S35 AC5).
9. 10⁴ merges lose nothing and every unmerge restores bit-for-bit (S36 AC1); mid-merge crash leaves no hybrid state (S36 AC2).
10. An escalated case's receiving agent asks nothing already answered (S36 AC3). **§15.6 criterion 4 extended to escalation.**
11. A compliance-signal escalation reaches the top level in one step, audited (S36 AC4); a 500-case cascade stays within notification budget (S36 AC5); a cross-organisation merge is refused (S36 AC6).

**Risks.** A workflow rule becoming a self-inflicted incident during the pilot, countered by cycle analysis, the per-ticket lock, budgets with visible suppression, staged rollout and a sub-ten-second kill switch.

**P14 needs.** Escalation, merge, split and link events flowing; workflow publishing execution and suppression facts; `svc-notify` dispatching, which S36's fan-out and P16's pilot both depend on.

---

## P14 — Ticket analytics, email, agent-assist

**S37 (A-T10), S38, S39 · 4 weeks · normal gate**

**Objective.** Publish the case metric set with definitions defensible enough that a customer's operations director can manage a business on them; add email with thread reconstruction that survives real-world malformed threads; and give the human agent a copilot that is genuinely optional. The three sprints are independent, which makes this the widest and shortest packet in Part Two.

**Entry criteria.** P13 approved with escalation, merge and link events flowing and `svc-notify` live; S10's ingest, registry and reconciliation harness available.

| Agent | Sprint | Slice | Branch | Single owner |
|---|---|---|---|---|
| `coder-infra` | S37 | Case-domain ingestion into ClickHouse with late-arrival handling; slowly-changing dimensions | `pkt/P14/infra/S37` | Yes |
| `coder-channels` | S38 | `svc-email`: MIME parsing across encodings, multipart | `pkt/P14/channels/S38` | Yes |
| `coder-ai` | S39 | `svc-agent-assist`: streaming suggestions with a hard deadline and **cancellation | `pkt/P14/ai/S39` | Yes |
| `coder-frontend` | S37–S39 | Case tiles with drill-through, **each showing its metric definition | `pkt/P14/frontend/S38` | Yes |
| `coder-platform` | all | Contracts; metric registration review | `pkt/P14/platform/S37` | Yes |

**Bench.** `coder-workcase`, off after three consecutive sprints, builds P15's generated authorisation sweep harness and the retention fixtures.

**Contracts.** `svc-analytics` extended, no new service: case-metric query with drill-through, metric registrations, reconciliation export. Events added: `akili.email.message.ingested`, `.thread.matched`, `akili.analytics.restatement.published`, `.backfill.completed`, `akili.ai.suggestion.produced`.

**Database.** S37 adds ClickHouse facts, dimensions and an aggregate per real-time metric, **every sort key leading with tenant and organisation**.

**AI work.** Prompts registered for suggestion, live summarisation and next-best-action. Thresholds: relevance on a golden set per vertical; **summary faithfulness at zero claims outside the conversation**; latency as a test assertion with cancellation proven at the deadline.

**Gates.** G1–G7, **G8** (S39's suites plus the standing battery), G9–G12.

**Audit focus.** `auditor-security`: the email fraud path — **a forged sender must not resolve to a verified customer identity** — plus inbound size limits. `auditor-quality`: whether reconstruction accuracy was measured against a genuine malformed corpus with a confidence value per thread.

**The demo.** ~25 minutes.

1. A category is renamed. Last quarter's report is **unchanged**; this quarter uses the new name. The slowly-changing dimension row is shown.
2. A ticket is created and the backlog tile updates within 10 s, **measured from queryability**. A tile is hovered and shows its own metric definition.
3. A drill-through is opened from an aggregate: the row count matches **exactly**. An agent without permission on a field opens the same drill-through and the field is absent.
4. A merged pair is counted **once**, per the rule read aloud from the metric dictionary. An anonymised ticket disappears from PII-bearing dimensions but not from counts.
5. The ledger reconciliation export runs against OLTP: zero variance.
6. A 500-message malformed corpus is reconstructed; accuracy and per-thread confidence are shown. The ingest worker is killed mid-batch: **nothing is lost**.
7. A reply is sent and opened in Outlook, Gmail and Apple Mail — threading preserved in all three, on screen.
8. A hard bounce is injected: classified and suppressed within five minutes, after which the composer shows the deliverability indicator for that recipient.
9. A spoofed sender claiming a known customer address arrives and **does not resolve to that identity** without additional verification.
10. The assist panel is enabled; a suggestion is inserted with one keystroke, then edited, and the feedback row records "edited". `coder-ai` injects **10 seconds** of model latency: suggestions are **cancelled** and the agent experiences no delay. The service is taken down entirely and every workspace journey passes unchanged. A masked-field fixture proves a suggestion cannot contain a field the agent may not read.

**Acceptance criteria.**

1. A category rename leaves last quarter's figures unchanged (S37 AC1); a drill-through has exactly its aggregate's row count (S37 AC2).
2. Backlog updates within 10 s of a create, measured from queryability (S37 AC3); the reconciliation export matches OLTP to zero variance (S37 AC4); a merged pair is counted once per the published rule (S37 AC5).
3. Every metric in §A.20 has a published definition, grain, time basis and inclusion rules (S37 DoD).
4. A 500-message malformed corpus reconstructs at or above the stated accuracy with a confidence value on each (S38 AC1); killing the ingest worker mid-batch loses nothing (S38 AC2).
5. A hard bounce is classified and suppressed within five minutes (S38 AC3); a reply preserves threading in three mail clients (S38 AC4).
6. A spoofed sender does not resolve to a known customer identity without further verification (S38 AC5).
7. At 10 s model latency, suggestions are cancelled and the agent experiences no delay (S39 AC1); with the service down every workspace journey passes unchanged (S39 AC2).
8. A suggestion never contains an unreadable field (S39 AC3); acceptance, edit and ignore recorded for every suggestion (S39 AC4); summary faithfulness at zero claims outside the conversation (S39 AC5).
9. **§15.6 criterion 2 completes** — all three channels now have an automated end-to-end journey in CI.

**Risks.** Implicit metric definitions, leaving nothing to point at when the customer's operations director disputes a number; email deliverability on an unwarmed domain.

**P15 needs.** Nothing structural — but the pen-test vendor must already be booked (four-to-six week lead, placed in P10's window) and the native-speaker panel re-engaged for P16.

---

## P15 — Security hardening, `svc-compliance` core, external pen test

**S40 · 5 weeks · normal gate**

**Objective.** Convert continuous security practice into the evidence a pilot and a bank's vendor review both require, and stand up the compliance core that the disclosure ledger, retention matrix, quiet-hour policy and breach clocks all depend on. Findings arrive late and are structural, which is why the engagement completes four weeks before Pilot Entry, not one.

**Entry criteria.** P14 approved; S09's edge, P12's disclosure records and Resolution Ledger live; the vendor engaged with a scoped, credentialed window.

| Agent | Slice | Branch | Single owner |
|---|---|---|---|
| `coder-platform` | `svc-compliance` core: the jurisdiction policy engine (residency, retention | `pkt/P15/platform/S40` | Yes |
| `auditor-security` | The **generated negative authorisation sweep across every endpoint | `pkt/P15/platform/S40-sweep` | Yes |
| `coder-infra` | Per-cell key separation with **one executed rotation** | `pkt/P15/infra/S40` | Yes |
| `coder-frontend` | The compliance section in `web-admin`: jurisdiction policy view | `pkt/P15/frontend/S40` | Yes |
| `coder-ai` | Migration of `disclosure_record` to the compliance ledger along P12's | `pkt/P15/ai/S40` | Yes |

**Bench.** `coder-workcase` and `coder-channels` build P16's harnesses — load at 100% of the reference cell profile.

**Contracts.** `svc-compliance` created: jurisdiction effective policy read; consent evaluate; **quiet-hours resolve, one policy for all channels**; disclosure record; **disclosure coverage, the 100% assertion**; DSAR raise and drive; retention execute.

**Database.** `jurisdiction_policy`, `retention_rule` (per entity, per field group), `retention_execution`, `disclosure_ledger_entry`, `consent_policy`, `dsar_request`, `dsar_artifact`, `breach_incident` with clock state, `compliance_artifact`.

**AI work.** No new prompts: the P12 disclosure primitive becomes durably ledgered with **coverage measured against AI-led conversation count**, and synthetic-audio marking is recorded as a dated commitment against S48. G8 continues on the standing battery.

**Gates.** G1–G6, **G7 (the packet's centre of gravity)**, G8–G12.

**Audit focus.** `auditor-security`: whether the sweep is genuinely **generated from the OpenAPI set across every endpoint**; whether a legal hold actually blocks a purge. `auditor-quality`: whether the retention run deleted **exactly** the due field groups on a case with three colliding floors.

**The demo.** ~30 minutes, and the least visual demo in the build.

1. The generated sweep runs live across every published endpoint: **zero unauthorised successes**. Its input is shown to be the OpenAPI set, so nothing can be omitted by forgetting.
2. A DSAR is raised on a seeded customer with data in eight services, completes inside the statutory window, and the export is verified against a known inventory.
3. A retention run executes against a case with **three colliding floors** — an MGA-style retention obligation, a PCI logging obligation and a minimisation obligation. Exactly the due field groups are deleted; the rest survive; every action is audited.
4. A legal hold is placed and a purge attempted: **blocked**, and the block recorded.
5. A breach is simulated in each configured jurisdiction in turn. The correct clock starts within one minute, each time, on screen.
6. Disclosure coverage is queried against AI-led conversation count for all of P12–P14's traffic: **100%, exception list empty**.
7. Quiet hours resolve for one recipient across SMS, WhatsApp and email from the real policy: one window, three channels. P13's stub is shown removed from the codebase.
8. The pen-test report is opened and every critical and high finding walked to its remediating commit. Open items are medium or below with dated decisions.
9. The executed per-cell key rotation is shown, with a clean secret scan across the **whole** repository, not only changed services.

**Acceptance criteria.**

1. The generated sweep across every endpoint returns zero unauthorised successes (S40 AC1).
2. A DSAR completes inside the statutory window on a customer with data in eight services, verifiably (S40 AC2).
3. A retention run deletes exactly the due field groups on a case with three colliding floors, audited (S40 AC3).
4. A legal hold blocks a purge and the block is recorded (S40 AC4).
5. A simulated breach starts the correct jurisdiction clock within one minute (S40 AC5).
6. Disclosure coverage reports 100% with a named exception list of zero (S40 AC6). **§15.6 criterion 7 completes.**
7. The pen-test report shows no open critical or high findings (S40 AC7).
8. Secrets clean of plaintext in git, per-cell separated, with one executed rotation (S40 DoD).
9. **§15.6 criterion 8 completes** — the redaction fan-out test proves a synthetic PAN absent from transcript, summary, QA sample, search index, embedding, analytics row, event payload and log.

**Risks.** Structural pen-test findings requiring a data-model change four weeks before Pilot Entry, which is a legitimate STOP AND RE-PLAN trigger; ambiguous `svc-compliance` ownership, resolved by B-G2 before dispatch.

**P16 needs.** The sweep at zero, the pen test clean of critical and high, coverage at 100%, breach clocks live per jurisdiction, the retention matrix executing correctly. P16 assembles evidence; it cannot assemble evidence that does not exist.

---

## P16 — Gate-3 evidence assembly and pilot enablement

**S41, S42 · 7 weeks to the gate, plus a 60-day hypercare tail · FINAL GATE**

**Objective.** Assemble the evidence that permits a real customer's real traffic onto the platform, then put that traffic through it at bounded blast radius and raise the first invoice.

**Entry criteria.** P15 approved with no open critical or high finding; the native-speaker panel engaged, **0× accelerated by Claude Code**; the pilot scope signed with **numeric** criteria and the pre-AI baseline frozen at least eight weeks earlier; the customer-engineer hire in post.

| Agent | Sprint | Slice | Branch | Single owner |
|---|---|---|---|---|
| `coder-infra` | S41 | Load at 100% of the reference cell profile | `pkt/P16/infra/S41` | Yes |
| `coder-platform` | S41 | Migration rehearsal on a production-shaped copy | `pkt/P16/platform/S41` | Yes |
| `coder-ai` | S41 | The full eval battery on **gate and sealed** sets | `pkt/P16/ai/S41` | Yes |
| `coder-frontend` | S41 | The 40–60 E2E journeys on the real browser matrix | `pkt/P16/frontend/S41` | Yes |
| `coder-workcase` | S42 | Pilot provisioning through `web-admin` — queues, skills, taxonomy | `pkt/P16/workcase/S42` | Yes |
| `coder-channels` | S42 | Live channel enablement on the customer's own numbers and | `pkt/P16/channels/S42` | Yes |
| `coder-ai` | S42 | Per-tenant prompt tuning against **their** intent set through the | `pkt/P16/ai/S42` | Yes |
| `coder-infra` | S42 | Production monitoring and the on-call posture Part XIX permits | `pkt/P16/infra/S42` | Yes |
| `gatekeeper` | S41–S42 | The Gate 3 and Gate 4 packages | `pkt/P16/platform/S41` | Yes |

**Bench.** None: every coder is on the critical path and the bench queue is closed.

**Contracts.** **None.** No new operation and no new event type; every published contract is exercised at full breadth.

**Database.** No schema change in S41 beyond the rehearsal, which runs every migration in order against a production-shaped dataset.

**AI work.** The full battery on gate **and** sealed sets, per capability and language slice, with **sealed-to-gate divergence within 3 points**, since a widening gap means the suites have been overfitted.

**Gates.** All twelve at full breadth, **G6 non-waivable and G8 the full battery on sealed sets**.

**Audit focus.** `auditor-security`: whether S40's remediation **holds under load**, since concurrency exposes authorisation defects sequential tests do not; DAST against the staging cell. `auditor-quality`: whether every Gate 4 criterion has an artefact rather than an assertion.

**The demo.** Two sittings.

**Sitting one — the evidence review.** The load report at 100% of the reference profile, SLO by SLO against §0.11. The soak curves: p99 drift ≤ 10%, memory and connection curves flat, as graphs not summaries. The chaos catalogue row by row, including independent kills of `svc-routing`, `svc-ai-orchestrator`, `gw-llm`, NATS and object storage, each meeting its declared degradation target. The sealed-versus-gate comparison with the divergence figure. Native-speaker sign-off sheets, one per offered language, with zero "wrong meaning" and zero "offensive" findings. The cell rebuild from git plus backups into a clean environment, with **measured** RPO and RTO read off the clock. The migration rehearsal at zero data defects. The frozen pre-AI baseline certificate. And the commitment matrix, where the reviewer is invited to find an SLO claimed but not measured — if one exists it is named there rather than discovered by a customer.

**Sitting two — the pilot.** A live production tenant with real customers of a real customer.

1. The live traffic dashboard on two channels, with SLO attainment for the last 28 consecutive days.
2. One real conversation, chosen at random from the last hour and anonymised in the room, walked end to end: disclosure on their channel, language detected, tool tiers respected, handover where it occurred, the agent's response, the ticket, the clock, the notification, the close.
3. **The invoice.** The first invoice raised from the Resolution Ledger. The customer's own finance representative — present — picks a line at random and drills into it: the conversation, every turn, every tool call, every citation, the verification basis and its language tier. Then picks a second. This is the interrogable-invoice promise being tested by the person it was made to.
4. The daily reconciliation record for every day of the pilot so far: zero variance, every day.
5. The weekly written report against the signed numeric criteria, read out. The final assessment states whether the criteria were met **or were not**, with evidence either way.
6. The open-P1 list, which must be empty.

**Acceptance criteria.**

1. Load at 100% of the reference profile with every §0.11 SLO held, evidenced (S41 AC1).
2. A 24-hour soak with p99 drift ≤ 10% and flat memory and connection curves (S41 AC2).
3. The full chaos catalogue passes with declared degradation targets met (S41 AC3).
4. Sealed-set results within 3 points of gate-set results (S41 AC4).
5. Native-speaker sign-off for every offered language with zero "wrong meaning" or "offensive" findings (S41 AC5).
6. A cell rebuilt from git plus backups with RPO ≤ 5 min and RTO ≤ 60 min **measured** (S41 AC6). **§15.6 criterion 12.**
7. Migration rehearsal on a production-shaped copy with zero data defects (S41 AC7); the pilot baseline certified and frozen (S41 AC8).
8. Real customer traffic on at least two channels with SLOs held for **28 consecutive days** (S42 AC1). **§15.6 criterion 11.**
9. The first invoice raised from the ledger with every line drillable by the customer (S42 AC2). **§15.6 criterion 10 completes.**
10. Zero reconciliation variance for every day of the pilot (S42 AC3). **§15.6 criterion 9 completes at 30 consecutive days.**
11. No P1 open at pilot exit (S42 AC4).
12. The written criteria met or not met, with evidence either way (S42 AC5). **A documented honest failure is an acceptable outcome of this packet; an undocumented success is not.**
13. **§15.6 criterion 3** — AI resolving ≥ 40% of automation-eligible contacts over four consecutive weeks against the canonical denominator on real traffic.
14. **§15.6 criterion 13** — the design partner's agents prefer it to their incumbent, measured through structured pre- and post- feedback.
15. **§15.6 criterion 14** — the design partner signs a paid 12-month contract.

**Risks.** Native-speaker review slipping, removing the one check on commercially-wrong AI behaviour and unable to be accelerated.

**After P16.** S43 onward assume digital AI **proven in production with a real customer**; §16.2 S6 forbids starting voice before that is true.

---

# Section 7 — Progress ledger template

Maintained by the orchestrator, updated at every state change and read by `gatekeeper` at review. Status is one of: `not-started`, `in-flight`, `auditing`, `remediating`, `awaiting-human`, `approved`, `blocked`.

| Pkt | Status | Start | Gate date | Rounds | BLOCKERs | Notes |
|---|---|---|---|---|---|---|
| P01–P08 | see Part One | — | — | — | — | — |
| **P09** | **approved** | 2027-04-12 | 2027-06-11 | **1** | 0 | Round 1: the DST fall-back case covered only the first occurrence. Fixed and re-audited; soak evidence in the ledger. `coder-workcase` width noted for P13 |
| **P10** | **awaiting-human** | 2027-06-14 | 2027-08-06 | **0** | **1** | HARD STOP. BLOCKER: the WhatsApp journey asserts the handover but not the **absence** of a retention loop. `gatekeeper` holds it per §18.13.4 criterion 7 zero-waiver |
| P11 | not-started | — | — | 0 | — | G8 applies from here; sealed sets before tuning |
| P12 | not-started | — | — | 0 | — | HARD STOP; single-owner turn loop declared |
| P13 | not-started | — | — | 0 | — | Blocked on ADRs B-G1, B-G3, B-G4 |
| P14 | not-started | — | — | 0 | — | S39 is the declared first cut |
| P15 | not-started | — | — | 0 | — | Pen-test booking due in P10's window |
| P16 | not-started | — | — | 0 | — | FINAL GATE, zero waivable items |

Remediation is capped at two rounds per packet, and the counter resets only at a packet boundary — never when a finding is re-described, re-scoped or moved between coders, which are the three ways a third round is laundered into a first. Rounds landing consistently at exactly two signals that severities are being fitted to the budget. `awaiting-human` is the only status the orchestrator cannot leave alone.

---

# Section 8 — The MVP completion checklist

Each §15.6 criterion mapped to the packet where it first becomes **provable**, not where work begins.

| # | Criterion (abridged) | First provable | Nature of proof |
|---|---|---|---|
| 1 | Tenant provisioned and serving entirely through `web-admin`, no deployment | **P12** | A timed provisioning run opens P12's demo, because every later claim depends on it |
| 2 | A contact on each of three channels reaches an agent, is resolved, customer notified | **P14** | Chat and WhatsApp in P10; email once `svc-email` exists |
| 3 | AI resolves ≥ 40% of automation-eligible contacts over four consecutive weeks | **P16 pilot only** | **Not demonstrable before a customer uses the system**: four weeks of real traffic against the canonical denominator |
| 4 | Handover package complete; agents confirm customers do not repeat themselves | **P10** pre-AI, **P12** AI, **P16** survey | Half demonstrable: completeness is a CI assertion; the survey needs real agents |
| 5 | SLA clocks correct across business hours, holidays, DST and every pause/resume path | **P09** | Fully demonstrable; the DST and calendar-edge suite is the proof |
| 6 | Cross-tenant and cross-organisation isolation proven for every table | **Every packet** (G6) | Cumulative: the suite grows with every table and is green at every gate |
| 7 | AI disclosure delivered and logged on 100% of AI-led conversations | **P12** delivery, **P15** the 100% assertion | Demonstrable |
| 8 | No PII or PAN survives in any derived artefact | **P11** scan, **P15** full fan-out | Demonstrable, though the fan-out set completes only once analytics, search and embeddings exist |
| 9 | Yesterday's numbers reconcile to zero variance against OLTP | **P12** seeded; **P16 pilot** for 30 days | **Partly not demonstrable**: a seeded month is provable in P12, thirty real days is a pilot outcome |
| 10 | Ledger reconciles to 100%; every billable resolution explainable line by line | **P12** mechanism, **P16** with the partner | Demonstrable in P12; convincing a finance team is a P16 event, which is not the same |
| 11 | Availability ≥ 99.9% over the pilot, SLOs monitored, alerting proven | **P16 pilot only** | **Not demonstrable in a demo**; availability over a period is a measurement, not a feature |
| 12 | A restore from backup into a clean environment | **P16 (S41)** | Demonstrable; RPO and RTO **measured**, not asserted |
| 13 | The partner's agents prefer it to their incumbent, measured not asserted | **P16 pilot only** | **Not demonstrable**: needs pre- and post- feedback from people doing their actual job |
| 14 | The design partner signs a paid 12-month contract | **P16 pilot only** | Not an engineering outcome. The only one that matters; 1–13 exist because it will not happen without them |

**The honest summary.** Nine are fully provable inside the sixteen packets: 1, 2, 4 (part), 5, 6, 7, 8, 10 (part) and 12. **Five are not provable before a real customer uses the system: 3, 9's thirty-day claim, 11, 13 and 14.** Each is a claim about *behaviour over time under real load*, and no staging evidence substitutes for it. The structural defence is that the four measurable ones — 3, 9, 11 and 13 — have their instrumentation delivered **before** P16: the canonical denominator and reconciliation harness in P12, the SLO recording rules and error budget in P11 and P15, and the agent-feedback instrument as a P16 entry criterion. Arriving at the pilot with the measurement missing is how this list gets quietly reduced to "it seemed to work".

**End of Part Two.**
