# ANNEX C — END-TO-END CUSTOMER JOURNEYS

**Status:** Derived. Conforms to Part 0 v1.2 (binding). Where this document appears to contradict Part 0, Part 0 wins and the contradiction is a defect recorded in §C.11.
**Purpose:** To prove the architecture is coherent by tracing real traffic through it, and specifically to prove that ticketing is a connective layer rather than an isolated module.
**Date:** 20 August 2026

---

## C.0 How to read this annex

Eight journeys, each in nine parts: scenario, trace, sequence diagram, decision points, customer experience, agent experience, data footprint, billing consequence, failure analysis.

Three rules governed the writing.

1. **Every service named exists in Part 0 §0.5.** Where a step needed an owner §0.5 does not provide, the journey says so and the gap is recorded in §C.11 rather than papered over with a plausible name.
2. **Every event conforms to `akili.<domain>.<entity>.<action>` — exactly four segments.** Events from the §0.7 registry are unmarked; events defined downstream (Annex A §A.21.4, Parts VI, VII, XII) are marked **†** where their source flags them as needing an ADR to enter the canonical registry.
3. **Latency figures are the §0.11 SLO values, composed; cost figures are the Part XX derivations and the Part XXI price list.** Neither is re-derived here.

**Retention classes** are the Part XIII set: `R-OP` operational (24 mo) · `R-REG-24M` regulated audit trail · `R-LOG-12M` security log · `R-FIN-7Y` financial · `R-MIN` minimise (90 d) · `R-DERIVED` recomputable · `R-CFG` configuration · `R-EPH` ephemeral · `R-HOLD` legal hold, overriding all shorter classes.

| Journey | Vertical | Country / cell | Channel | Language, effective tier | Outcome class |
|---|---|---|---|---|---|
| J1 | Telco / mobile money | Kenya → `eu-1` (`ke-1` satellite at V1) | Facebook Messenger | `en-KE`, text **T1** | Verified Resolution, no ticket |
| J2 | Banking | Nigeria → `eu-1` | Email | `en-NG`, text **T1** | Assisted Escalation, human resolution |
| J3 | Insurance | South Africa → `za-1` + Teraco JB1 media edge | WebRTC website call | `en-ZA`, voice **T1** | Human-first, ticket for follow-up |
| J4 | iGaming | Nigeria → `ng-1` satellite | Inbound PSTN | `en-NG`, voice **T2** | Assisted Escalation, warm transfer |
| J5 | Banking (collections) | South Africa → `za-1` | WhatsApp | `en-ZA`, text **T1** | Compliance interrupt, never billable |
| J6 | Telco / mobile money | Zimbabwe → `eu-1`; contrast Kenya | WhatsApp, then voice | isiNdebele **T4**; Swahili T1 text / T4 voice | Human-only, callback commitment |
| J7 | BPO (UK utility end-client) | Agents Kenya, data `eu-1` | Inbound PSTN (UK) | `en-GB`, voice **T1** | Human, per-organization SLA and reporting |
| J8 | Insurance | South Africa → `za-1` | Outbound WhatsApp → inbound reply | `en-ZA`, text **T1** | Verified Resolution + suppressed branch |

---

## C.1 Journey 1 — Pure AI resolution, no ticket

### (a) Scenario

**Wanjiru Kamau**, 34, Nairobi, customer of a Kenyan mobile-money operator (tenant `TELKE`, plan Growth, residency `eu-1`, ODPC-registered). At 19:42 EAT she sent KES 2,500 to a merchant till; the app still shows *pending*. She opens Facebook Messenger and asks whether it went through. She writes English with Kenyan lexical markers: `en-KE`, `tier_text` **T1**, so `tier_effective_text` is T1 and the conversation is fully AI-serviceable. This is the cheapest path the platform has.

### (b) Step-by-step trace

| # | Service | Action / decision | Event | Data written | Latency |
|---|---|---|---|---|---|
| 1 | `api-gateway` | Meta webhook; `X-Hub-Signature-256` verified; tenant resolved from `channel_account_ref`; rate limit checked. Invalid signature → 403, no persistence | — | `rate_limit_bucket` (Valkey) | 38 ms (SLO p95 120) |
| 2 | `gw-channel` | Messenger connector normalises to the canonical envelope; dedupes on `external_message_id` | `akili.conversation.message.received` | `message`, `outbox_event` | 190 ms (SLO 500) |
| 3 | `svc-conversation` | No open conversation on `external_thread_key` → create; session 1 | `akili.conversation.conversation.created` | `conversation`, `session`, `message` | 95 ms (SLO 150) |
| 4 | `svc-customer` | Deterministic rule 4: `platform_user_id` (PSID) match **within the same `channel_account_ref`**, confidence 0.98 — a channel identity, not a verified customer identity | — | `customer_identity.last_seen` | 145 ms (SLO 250) |
| 5 | `svc-language` | `en-KE` at 0.93; registry: `tier_text=T1` → `tier_effective_text=T1`. T4 → J6's path; T3 → thresholds lowered | — | `conversation.language` | 62 ms (SLO 80) |
| 6 | `svc-guardrail` | `/v1/check/input`: no PII/PAN, no injection, no compliance signal. Any signal → J5's hard interrupt | — | Verdict metadata only — **no content stored, by design** | 74 ms (SLO 120) |
| 7 | `svc-config` → `svc-aiops` | Channel AI enabled; agent `ke-support`; prompt pinned `v4.2.1`; per-intent thresholds. Unpinned prompt → session refused | — | — | 18 + 21 ms (SLO 30 each) |
| 8 | `svc-ai-orchestrator` | `ai_session` opened; **AI disclosure is the first outbound part** — not tenant-disableable, only the approved wording varies | `akili.ai.session.started`, `akili.ai.disclosure.delivered` | `ai_session`, `message` (system part) | 210 ms |
| 9 | `svc-compliance` | Immutable disclosure record: exact text, locale, channel, timestamp, agent version. Ledger write failure → session refused (blocking-class audit) | — | `disclosure_record` | 40 ms |
| 10 | `svc-rag` / `gw-llm` | Intent `transaction_status_query` (0.91); retrieval over the `TELKE` KB; routed to the in-cell model on the jurisdiction allow-list; prompt cache hit on system prompt and tool schemas | — | `llm_call_record` | 205 ms retrieval (SLO 250); 34 ms routing (SLO 40); 620 ms first token |
| 11 | `svc-ai-orchestrator` | Answer needs a **Tier 1** tool (read, sensitive) → requires verified authentication. **Decision point A** | — | `ai_turn` | — |
| 12 | `svc-integration` | Tier 0 tool `request_auth_challenge`, brokered to `TELKE`'s own OTP service with its stored credential (see gap G7) | `akili.ai.tool_call.executed` | `ai_tool_call` | 780 ms |
| 13 | `gw-channel` / `svc-guardrail` | She types the code; it is classified as a credential and the span is marked for redaction **before** entering model context | `akili.conversation.message.received` | `message` (`redaction_state=redacted`) + redaction map | 190 ms |
| 14 | `svc-customer` | OTP verified; `verification_state=verified`; auth level and expiry recorded. Three failures → lock and route to a human | — | `customer_identity`, `auth_event` | 120 ms |
| 15 | `svc-integration` | **Tier 1** `get_transaction_status`: settled 19:44, receipt `TL7K2M9X`. Two failures → trigger #8 handover | `akili.ai.tool_call.executed` | `ai_tool_call` (`side_effect_occurred=false`) | 640 ms |
| 16 | `svc-guardrail` | `/v1/check/output`: every factual claim traces to the tool result or a cited chunk. Unsourced claim → **blocked**, not discouraged (§0.10.4) | — | Verdict metadata | 71 ms |
| 17 | `gw-channel` | Reply: settlement confirmed, receipt reference, and why the app lagged (cited KB article) | `akili.conversation.message.sent`, `akili.ai.turn.completed` | `message`, `ai_turn` (confidence 0.94, basis `ensemble`) | 240 ms |
| 18 | `svc-ai-orchestrator` | *"Perfect, asante."* → resolution claimed, basis `customer_confirmed`. Ambiguous closure → **Contained**, not Verified | `akili.ai.resolution.claimed` | `resolution_claim` (provisional) | 60 ms |
| 19 | `svc-workflow` | Conversation↔ticket rules at close: ordered predicate list, **no match**; Messenger channel default is conversation-only. **Decision point B** | `akili.workflow.rule.executed` | `workflow_execution` | 380 ms (SLO 2 s) |
| 20 | `svc-conversation` | Closed, `close_reason=resolved_by_ai`; 72-hour Messenger reopen window armed | `akili.conversation.conversation.closed` | `conversation.closed_at` | 95 ms |
| 21 | `svc-audit` | Spooling class for contact, turns and tool calls; blocking class for the disclosure and the identity verification | — | `audit_event` × 11 | 58 ms (SLO 100) |
| 22 | `job-ingest` → `svc-billing` → `svc-qa` | Facts to ClickHouse; usage metered; resolution claim held **provisional** until T+7; 100% AI analysis, not drawn into the 2–8% scored sample | `akili.billing.usage.metered`, later `akili.billing.resolution.recorded` | ClickHouse facts, `usage_record`, `resolution_ledger` | 4.1 s event→queryable (SLO 6 s) |

Customer-visible turns: 0.9 s, 1.6 s, 2.1 s. **Total elapsed 2 m 48 s**, of which 2 m 31 s is her own typing and reading the OTP SMS.

### (c) Sequence diagram

```mermaid
sequenceDiagram
    participant C as Customer (Messenger)
    participant GW as api-gateway
    participant CH as gw-channel
    participant CV as svc-conversation
    participant CU as svc-customer
    participant LG as svc-language
    participant GR as svc-guardrail
    participant AO as svc-ai-orchestrator
    participant RG as svc-rag
    participant LM as gw-llm
    participant IN as svc-integration
    participant CP as svc-compliance
    participant WF as svc-workflow
    participant BI as svc-billing

    C->>GW: signed webhook
    GW->>CH: normalise envelope
    CH->>CV: message.received
    CV->>CU: identity (PSID 0.98)
    CV->>LG: detect -> en-KE, text tier T1
    CV->>GR: check/input -> allow
    CV->>AO: open ai_session (prompt v4.2.1)
    AO->>CP: log AI disclosure
    AO->>C: disclosure + acknowledgement
    C->>AO: intent turn
    AO->>RG: retrieve KB
    AO->>LM: generate (in-cell, cached prompt)
    AO->>AO: Tier 1 tool needed, auth insufficient
    AO->>IN: Tier 0 request_auth_challenge
    IN->>C: OTP via tenant OTP service
    C->>GR: OTP code -> credential span redacted
    GR->>CU: verify -> verified
    AO->>IN: Tier 1 get_transaction_status
    IN-->>AO: settled 19:44, receipt TL7K2M9X
    AO->>GR: check/output -> all claims sourced
    AO->>C: grounded answer
    C->>AO: "Perfect, asante."
    AO->>AO: resolution.claimed (customer_confirmed)
    AO->>WF: evaluate ticket rules -> no_ticket
    AO->>CV: close conversation
    CV->>BI: meter usage, provisional claim
```

### (d) Decision points

| Ref | Evaluated | Against what | Branch taken | Alternative |
|---|---|---|---|---|
| **A** | Is authentication sufficient for a **Tier 1** tool? Inputs: confidence 0.98, identity type `platform_user_id`, `verification_state=unverified`, tool tier 1 | `tool-sdk` tier definitions (§0.10.5) + tenant authentication policy in `svc-config` | Step up: Tier 0 challenge, then re-attempt | Arriving from an authenticated in-app webview (`external_customer_id`, rule 1, confidence 1.00) executes the Tier 1 call immediately — **two turns, 1.4 s of platform latency.** A design that treated 0.98 as verified would disclose one customer's transactions to another; a `platform_user_id` is channel-and-account-scoped and never deterministic alone |
| **B** | Does this conversation also become a ticket? Ordered predicates: `unresolved_at_close` false (confidence 0.94, resolved disposition) · `follow_up_required` false · `sla_bearing` false · `financial_impact` **false** — a status read, not a refund, chargeback, payout or Tier 3 request · `compliance_flag` false · `multi_touch_expected` false · `customer_requested_reference` false · `escalated_to_tier_2` false | `svc-workflow` rule set `tk-rules-7`; `svc-config` per-channel default (Messenger → conversation only) | `no_ticket` | Any single predicate firing produces a ticket. *"Can you send me proof for my landlord"* fires `customer_requested_reference`, creating a ticket and returning a reference content part. **Ticketing every resolved chat destroys the ticket queue's signal** — a ticket is an obligation with an owner and a clock, and manufacturing one for a question answered in 2.8 s trains supervisors to ignore the queue |

### (e) What the customer experienced

She sent a message. Within a second, one line telling her she was talking to an automated assistant and could ask for a person at any time. She was asked for a code, which she expected because she was asking about money. Twenty seconds later: the answer, the merchant's receipt reference, and one sentence explaining why her app had not caught up. No case number, no queue position, nobody promising to get back to her. **2 m 48 s**, and she did not think about it again.

### (f) What the agent experienced

Nothing. No work item existed. `svc-conversation` opened an `ai_session` rather than enqueuing to `svc-routing` (Part VII §7.9.2), so this contact never entered the ACD's universe and consumed no agent capacity — that absence is the journey's point. A supervisor watching `web-supervisor` saw it in the live AI-handled list and could have seized it (trigger #14, `reason=pull_back`) but had no reason to.

### (g) Data footprint

All rows `eu-1`; nothing crossed a jurisdiction, and inference ran on an in-cell endpoint on the tenant's allow-list.

| Entity | Owner | Retention |
|---|---|---|
| `conversation`, `session`, `message` × 7 | `svc-conversation` | `R-OP`; free text `R-MIN` |
| OTP redaction map | `svc-conversation` | `R-MIN` (90 d) |
| `customer_identity` (updated), `auth_event` | `svc-customer` | `R-OP` / `R-LOG-12M` |
| `ai_session`, `ai_turn` × 3, `ai_tool_call` × 2 | `svc-ai-orchestrator` | `R-MIN` content, `R-OP` metadata |
| `llm_call_record` × 3 | `gw-llm` | `R-OP` |
| `disclosure_record` | `svc-compliance` | **`R-REG-24M`** |
| `workflow_execution` (ticket rules) | `svc-workflow` | `R-MIN` |
| `audit_event` × 11 | `svc-audit` | `R-LOG-12M` |
| `usage_record` × 4, `resolution_ledger` row | `svc-billing` | **`R-FIN-7Y`** |
| ClickHouse `fact_interaction`, `ai_turn_fact`, `usage_fact` | `job-ingest` | `R-DERIVED` |
| **`ticket`** | — | **not created** |

### (h) Billing consequence

**Verified Resolution — digital.** Basis `customer_confirmed`, corroborated at T+7 by `no_reopen_window_elapsed_plus_entailment`; `en-KE` is T1, so an entailment check is a valid corroborating basis (T3 would require a non-AI basis).

Revenue: **$0.150** (AI Agent Digital list, Growth, under the 5,000 band; may be absorbed by the 500/month free allowance). Messenger carries no Meta per-message fee and we add no platform per-message fee.

Cost to serve: Part XX §20.11.3 derives a web-chat verified resolution at **$0.0090**; adding the OTP brokerage and second tool call, **≈ $0.0098** — $0.0037 model and orchestration, $0.0027 guardrail/retrieval/language, $0.0007 verification, $0.0011 QA analysis, $0.0016 storage and event pipeline.

**Margin 93.5%.** The same contact handled by a Nairobi agent costs the *customer* $0.50–0.70 in fully-loaded agent time (D6) and earns us only ~$0.029 of amortised seat fee. This journey is where gross margin comes from, and the no-ticket decision is what keeps it there.

### (i) What would have gone wrong

| Failure | Likelihood | Platform behaviour |
|---|---|---|
| **`svc-guardrail` unavailable or > 400 ms** | Moderate — the one inline dependency on the critical path, at 99.99% and fail-closed | Generation **blocked**, not passed through; a work item goes to a human with the partial package. This converts a $0.15 Verified Resolution into a free Assisted Escalation plus an agent minute. Deliberate asymmetry: an unguarded AI response about someone's money is worse than an expensive one |
| **Tier 1 tool returns a stale "pending"** because the tenant's ledger API lags settlement | High — the most likely real failure, and not our bug | The answer is grounded in what the tool returned, so the AI is wrong-but-honest. Two mitigations: `svc-aiops` measures per-tool latency and staleness, and the masking budget escalates to a callback offer at 8 s; and the T+7 window means a customer who returns **voids the resolution claim**, so we do not bill for a confidently wrong answer. The commercial incentive points the right way |
| **PSID collision — wrong person** | Low, severe | Rule 4 is scoped to `channel_account_ref` and capped at 0.98 by policy, which is insufficient for a Tier 1 tool and is why step 11 forced a step-up |

---

## C.2 Journey 2 — Email → AI-created ticket → human resolution → closure

### (a) Scenario

**Adaeze Okonkwo**, 41, Lagos, customer of a Nigerian tier-2 bank (tenant `NGBANK`, Enterprise, `eu-1`, NDPA/NDPC). A ₦180,000 NIP transfer debited on Friday; the supplier says nothing arrived. Saturday 09:14 WAT she emails `support@` from her registered address, subject *"URGENT — 180,000 debited, beneficiary not credited, ref NIP2608\*\*\*\*\*\*"*, plus a screenshot. Email is asynchronous, so the Part VII §7.10.2 channel default is **always ticket**. This is the full deferred-work loop — and the journey where the AI does a great deal of valuable work and earns us nothing.

### (b) Step-by-step trace

| # | Service | Action / decision | Event | Data written | Latency |
|---|---|---|---|---|---|
| 1 | `svc-email` | SMTP ingest; SPF/DKIM pass, DMARC aligned; MIME parsed; screenshot extracted and scanned. DMARC fail → quarantine, not the support queue — a spoofed "urgent debit" is a phishing vector, not a contact | `akili.email.message.ingested` | `email_message`, `message_attachment` (R2) | 3.1 s (SLO 30 s) |
| 2 | `svc-email` | Thread reconstruction on four signals — `In-Reply-To`, `References`, subject reference token, open thread on the address — **no match** → new thread. **Decision point A** | `akili.email.thread.matched` (`matched=false`) | `email_thread` | 120 ms |
| 3 | `svc-conversation` | Conversation and session created | `akili.conversation.conversation.created`, `akili.conversation.message.received` | `conversation`, `session`, `message` | 110 ms |
| 4 | `svc-customer` | Rule 3: verified `email` exact match after normalisation → existing customer, segment `retail_priority`, tenure 6 y. Unknown address → provisional profile, lower initial priority | — | `customer_identity.last_seen` | 160 ms |
| 5 | `svc-guardrail` | `/v1/redact` pre-persistence: NIP reference retained (operational key), account number in the screenshot's OCR layer masked, **no PAN** so `pci_scope=false`. A PAN → attachment quarantined, never persisted in cleartext | — | Redaction map held with the artefact by `svc-conversation` | 96 ms |
| 6 | `svc-language` / `svc-config` | `en-NG` 0.96, `tier_effective_text=T1`. Vertical pack: schema `banking_dispute_v3`, category tree, priority matrix, SLA set, calendar `NG-lagos-2026` | — | — | 58 + 22 ms |
| 7 | `svc-ai-orchestrator` | **Reads, classifies, prioritises.** Intent `failed_interbank_transfer` 0.93; sub-intent `funds_debited_not_credited`; sentiment −0.38; urgency from amount band, "URGENT", weekend arrival. Confidence < 0.62 → uncategorised to triage, never guessed | `akili.ai.session.started`, `akili.ai.turn.completed` | `ai_session`, `ai_turn` | 1.4 s (off the customer path) |
| 8 | `svc-ticket` | **Creates and categorises.** `Payments › Interbank › Failed credit`; priority **82/100** — computed, never raw customer input (§0.8); five custom fields extracted (`amount`, `currency`, `nip_reference`, `beneficiary_bank`, `value_date`); `pgvector` dedup finds no open duplicate. **Decision point B** | `akili.ticket.ticket.created` (`source_conversation_id`), `akili.ticket.category.changed`, `akili.ticket.priority.changed` | `ticket`, `ticket_field_value` × 5, timeline | 170 ms (SLO 200) |
| 9 | `svc-sla` | Policy selected on tenant → segment → category: **first response 2 business hours, resolution 3 business days**, calendar `NG-lagos-2026` (Sat 09:00–13:00, no Sun). **Decision point C** | `akili.sla.timer.started` × 2 | `sla_instance` × 2 | 90 ms; timer ±5 s |
| 10 | `svc-ai-orchestrator` | Five-slot summary (Wants / Established / Attempted / Failed / Outstanding) plus an **AI draft reply**, marked unsent, every claim linked to its source. Email handover product is a draft, not a conversation | — | `ai_draft`, Handover Context Package | 2.2 s |
| 11 | `svc-routing` → `svc-presence` → `svc-realtime` | Work item `type=email`, cost 0.10, `queue=payments_disputes`, `required_skills=[interbank_disputes ≥ 3]`, `required_language=en-NG`, priority 82, `routing_context.ai_draft_id`. Two weekend agents on shift, both under the 10-concurrent cap; offered to **Emeka A.** | `akili.routing.work_item.enqueued`, `akili.routing.work_item.assigned` | `work_item`, `routing_decision`, `agent_state_timeline` | Enqueue→offer 610 ms (SLO 1 s); offer delivery 88 ms (SLO 150) |
| 12 | `web-agent` / `svc-agent-assist` | Screen-pop: ticket, customer 360 slice (the disputed transaction only), five slots, AI draft in the composer **visibly marked AI-drafted and unsent**. Assist surfaces `NIP-reversal-SOP v11` and the next-best action: trace before replying | `akili.ai.handover.context_reviewed` (dwell recorded) | `assist_suggestion` | 1.1 s (SLO 1.5 s, cancelled if missed) |
| 13 | `svc-integration` | Emeka runs **Tier 1** `core_banking.trace_nip`: the credit leg failed at the beneficiary bank and auto-reversal did not fire | — | `integration_call` | 1.8 s |
| 14 | `svc-ticket` / `svc-sla` | Reply sent 09:41 — **27 minutes against a 2-hour target**; edit distance from the AI draft 34%, captured for `svc-aiops`. Status → `pending_third_party`, which **pauses** the resolution clock with a recorded, capped reason. **Decision point E** | `akili.ticket.first_response.recorded`, `akili.conversation.message.sent`, `akili.sla.timer.paused` | timeline, `message`, `sla_instance.pause_history` | 150 + 80 ms |
| 15 | `svc-ticket` → `svc-routing` → `svc-audit` | Reversal is a **Tier 3** action (financial, irreversible) with no autonomous grant → approval work item to the duty supervisor. The Tier 3 execution is a **blocking-class** audit operation: if `svc-audit` cannot write, the reversal is **refused**. **Decision point D** | `akili.ticket.approval.requested`, `akili.routing.work_item.enqueued` | `ticket_approval`, `work_item`, `audit_event` | 200 + 130 + 62 ms |
| 16 | `svc-workflow` | Monday 11:20 the beneficiary bank confirms; rule `nip_reversal_confirmed` fires → resolved, code `reversal_completed`. Net of pause: **1 business day 2 hours** against 3 business days | `akili.workflow.rule.executed`, `akili.ticket.ticket.resolved`, `akili.sla.timer.resumed` | `workflow_execution` | 640 ms |
| 17 | `svc-campaign` / `svc-notify` | Customer-facing resolution email sent (proactive messaging send); internal notification to Emeka via `svc-notify`. See gap G7 | `akili.conversation.message.sent` | `message` | 2.4 s (SLO 10 s) |
| 18 | `svc-qa` | **Exception sample**: high value + Tier 3 approval + escalated. Scorecard `banking_dispute_v3` as a `qa_review` work item; AI advisory analysis already exists on 100% | `akili.qa.evaluation.completed` | `qa_assignment`, `qa_answer` × 14 | AI eval 62 s (SLO 90) |
| 19 | `svc-ticket` / `svc-gamification` | CSAT 5/5. Points to Emeka (in-SLA resolution, CSAT, QA 91%) with full explainability — the arithmetic must reproduce the stored value; reversals only, never deletions | `akili.ticket.csat.received` | `csat_response`, `points_ledger` | 140 + 210 ms |
| 20 | `svc-ticket` → `job-ingest` → `svc-analytics` → `web-portal` | Auto-close at day 5 with no reopen; facts land; the ticket appears on the disputes dashboard. Tuesday she downloads the resolution letter from the portal — customer-visible timeline entries only, never internal notes or routing decisions | `akili.ticket.ticket.closed` | ClickHouse facts | Event→queryable 4.4 s; dashboard 8.1 s (SLO 10) |

### (c) Sequence diagram

```mermaid
sequenceDiagram
    participant C as Customer (email)
    participant EM as svc-email
    participant CV as svc-conversation
    participant GR as svc-guardrail
    participant AO as svc-ai-orchestrator
    participant TK as svc-ticket
    participant SL as svc-sla
    participant RT as svc-routing
    participant PR as svc-presence
    participant WA as web-agent (Emeka)
    participant AA as svc-agent-assist
    participant IG as svc-integration
    participant WF as svc-workflow
    participant QA as svc-qa
    participant AN as svc-analytics

    C->>EM: email (SPF/DKIM/DMARC pass)
    EM->>EM: thread reconstruction -> no match
    EM->>CV: conversation.created
    CV->>GR: redact pre-persistence (OCR account no.)
    AO->>AO: classify + prioritise (82/100)
    AO->>TK: ticket.created + category + 5 fields
    TK->>SL: policy select -> 2 bh / 3 bd on NG calendar
    AO->>AO: five-slot summary + AI draft (unsent)
    AO->>RT: work_item email, skills, en-NG, p82
    RT->>PR: eligible agents?
    PR-->>RT: Emeka (skill 4, 3/10 concurrent)
    RT->>WA: offer -> pop + package + draft
    WA->>AA: knowledge + next-best-action
    AA-->>WA: NIP-reversal-SOP v11: trace first
    WA->>IG: Tier 1 core_banking.trace_nip
    IG-->>WA: credit leg failed, no auto-reversal
    WA->>C: first response at 27 min
    WA->>TK: status pending_third_party
    TK->>SL: timer.paused (reason + cap)
    WA->>TK: Tier 3 reversal -> approval.requested
    TK->>RT: approval work item (supervisor)
    WF->>TK: bank confirms -> ticket.resolved
    TK->>C: resolution email + CSAT
    TK->>QA: exception sample -> evaluation
    TK->>AN: facts -> dashboards
    TK->>TK: auto-close day 5
```

### (d) Decision points

| Ref | Evaluated | Against what | Branch taken | Alternative |
|---|---|---|---|---|
| **A** | New thread or continuation? Four threading signals plus `continuation_group_id` | `svc-email` threading rules + tenant reopen window | New thread | A false split creates duplicate tickets and duplicate SLA clocks; a false merge attaches one customer's complaint to another's case. This is why reconstruction uses four signals rather than the subject line |
| **B** | Priority. Inputs: ₦180,000 (above the ₦100,000 band), segment `retail_priority`, sentiment −0.38, channel, age, category weight | `svc-config` priority matrix `pm-2026-03` | 82/100 | A ₦4,000 dispute from a standard-segment customer with neutral sentiment scores 41 and queues behind this one. The word "URGENT" contributes a bounded urgency term and **cannot** set priority directly — otherwise every email is urgent within a week |
| **C** | Which SLA policy? Tenant, organization, segment, category, channel, calendar | `svc-config` SLA policy set; calendar `NG-lagos-2026` | 2 bh / 3 bd on the Saturday calendar | `retail_standard` gets 8 bh / 5 bd; `private_banking` gets 30 min / 1 bd and a different queue. Same code path, different rows. Arrival at 21:00 Saturday would start the clock 09:00 Monday |
| **D** | May the reversal execute without a human? Tool tier 3, tenant autonomous grant absent | `tool-sdk` tier map + `NGBANK` tool policy | Approval work item | With a granted ₦50,000 ceiling, a ₦12,000 dispute reverses inside the workflow with a mandatory audit trail and a blocking-class audit write. At ₦180,000 no configuration permits it |
| **E** | Does the resolution clock pause? Status `pending_third_party`, reason `awaiting_beneficiary_bank`, pause policy | `svc-sla` pause rules; cap 5 business days per instance | Paused, reason recorded, cap armed | A status that pauses without a recorded and capped reason is exactly how SLA compliance is faked. Pause history sits on the ticket, the SLA instance and — where the tenant enables it — the customer-visible timeline |

### (e) What the customer experienced

She emailed on Saturday and got an acknowledgement **with a case reference** in four seconds, not a contentless receipt. Twenty-seven minutes later a named human replied citing her NIP reference and exact amount, explained the credit leg had failed at the beneficiary bank, said a reversal was raised, and gave a date. Monday 11:20 the ₦180,000 was back. Tuesday she downloaded a resolution letter for her supplier. 5/5.

What she never saw: an AI read her email, extracted five fields, computed a priority, chose a category, selected an SLA policy and drafted 66% of the words in the reply she received.

### (f) What the agent experienced

Emeka's pop, in fixed slot order. **Glance (0–2 s):** Adaeze Okonkwo, verified by email, 6-year customer, `retail_priority`; *wants ₦180,000 debited Friday and not credited*; *with you because AI does not resolve payment disputes for this tenant*; red flag — amount above the escalation band. **Scan (2–6 s):** **Wants** funds returned or credited. **Established** debit confirmed (source: screenshot OCR + statement read), NIP reference extracted, value date Friday. **Attempted** none. **Failed** nothing attempted. **Outstanding** trace the switch leg, raise a reversal if the credit failed. Sentiment flat at −0.38. Recommended action: trace before replying, because the SOP needs the switch reference in the first response. **Drill (6–10 s):** tool ledger — one Tier 1 read, `side_effect_occurred=false`; SLA remaining 1 h 33 m; no prior escalations.

Measured dwell **9 seconds**. He rewrote a third of the draft — removing a hedge, adding the switch reference — and sent at 09:41.

The most valuable element was the **explicit negative**: *"Attempted: none. Failed: nothing attempted."* An absent field would have left him wondering whether a reversal was already raised. An explicit negative is the difference between one reversal and two.

### (g) Data footprint

All `eu-1`.

| Entity | Owner | Retention |
|---|---|---|
| `email_message`, `email_thread` | `svc-email` | `R-OP` |
| `message_attachment` (screenshot, R2) | `svc-conversation` | `R-OP`; OCR text `R-MIN` |
| `conversation`, `session`, `message` × 6 | `svc-conversation` | `R-OP` |
| **`ticket`**, `ticket_field_value` × 5, timeline × 19, `ticket_approval` | `svc-ticket` | **`R-REG-24M`** on `amount`/`nip_reference`/approval; **`R-MIN`** on the free-text description |
| `sla_instance` × 2 with pause history | `svc-sla` | `R-OP` |
| `work_item` × 2, `routing_decision` | `svc-routing` | `R-MIN` (90 d) |
| `agent_state_timeline` | `svc-presence` | `R-OP` — contiguity 100%, WFM adherence depends on it |
| `ai_session`, `ai_turn` × 2, `ai_draft` | `svc-ai-orchestrator` | `R-MIN` / `R-OP` |
| `integration_call` × 2 | `svc-integration` | `R-LOG-12M` |
| `qa_assignment`, `qa_answer` × 14 | `svc-qa` | `R-REG-24M` (consequential) |
| `csat_response`, `points_ledger` | `svc-ticket` / `svc-gamification` | `R-OP` |
| `audit_event` × 34 (2 blocking class) | `svc-audit` | `R-LOG-12M`; `R-REG-24M` on the Tier 3 record |
| `usage_record` × 6 | `svc-billing` | `R-FIN-7Y` |

**One ticket, three retention floors.** `nip_reference` and `amount` are `R-REG-24M` financial-dispute evidence; audit events are `R-LOG-12M` with three months hot per PCI Req. 10; the free-text narrative is `R-MIN` at 90 days because no regulation requires keeping it for two years. Deleting the row breaches the first; keeping the narrative breaches the third. **Retention is enforced per field group, not per row**, and this ticket is why.

### (h) Billing consequence

**Assisted Escalation — not billed.** The AI read, classified, prioritised, categorised, extracted five fields, selected an SLA policy and drafted the reply. It did not resolve, so per §0.14 this is an Assisted Escalation regardless of how much it did — **free, forever, at every tier**.

| Line | Basis | Amount |
|---|---|---|
| AI resolution | Assisted Escalation | $0.000 |
| Named seat, Enterprise | $45/seat/mo ÷ ~1,000 contacts | $0.045 |
| WFM + QA bundle | $12/seat/mo ÷ ~1,000 | $0.012 |
| **Revenue attributable** | | **≈ $0.057** |

Cost to serve ≈ **$0.0041**: $0.0008 escalated-email AI attempt (§20.11.3), $0.00114 QA, $0.00073 verification attempt, plus attachment storage, event pipeline and two integration calls. Our COGS excludes Emeka's salary, which is `NGBANK`'s cost — and is exactly the number this journey reduces.

**Margin 93%, but the shape matters more than the rate.** This journey earns $0.057 where J1 earned $0.150 for one-fortieth of the work. The thesis is that classification, prioritisation, extraction and drafting cut Emeka's handle time enough that `NGBANK` staffs its weekend desk with two people instead of four — worth $900–1,300/month to them, and appearing on our invoice as retained seats rather than a resolution line. **A platform that only monetises full automation cannot sell to a bank**, because the interactions a bank most wants improved are the ones it will never let a machine finish.

### (i) What would have gone wrong

| Failure | Likelihood | Platform behaviour |
|---|---|---|
| **Thread mis-reconstruction creating a duplicate ticket** | High in email-heavy tenants | Four-signal reconstruction, `pgvector` semantic dedup on creation, `continuation_group_id` hint. If a duplicate lands, merge is first-class and reversible, and `akili.ticket.ticket.merged` **voids the source ticket's resolution claims** so a merge cannot double-bill |
| **AI mis-prioritisation — a ₦4,000 nuisance scoring 82** | Moderate | Priority is computed from a versioned matrix and `svc-analytics` reports priority distribution against outcome per tenant; a tenant whose 80+ band is 40% of volume has a mis-tuned matrix, and that is a report we sell. Because priority is not customer-settable, the failure is a measurable tuning error rather than an incentive we created |
| **`svc-sla` timer lost across a Valkey restart** | Low, structurally interesting | Durable obligation state runs with AOF persistence and replication at MVP, and a per-minute deadline reconciliation sweep means a missed wake-up degrades to a **late** notification: zero lost obligations, < 0.05% late. Temporal moves the obligation to Postgres at V1. A lost first-response timer on a ₦180,000 dispute is not a metrics problem, it is a regulator problem |

---

## C.3 Journey 3 — Website "Call Us" WebRTC call → human → ticket for follow-up

### (a) Scenario

**Thandeka Mokoena**, 29, Johannesburg. Short-term insurer (tenant `ZAINS`, Growth, **`za-1`** on AWS `af-south-1` with a Teraco JB1 media and SBC edge, POPIA). Her motor claim settled but R6,500 of excess was deducted against a schedule she believes says R3,500. She is on the claims page and clicks **Call us** rather than dialling.

`en-ZA` is the one African-accent locale at **T1 across all three modalities**, so voice AI would be fully available. `ZAINS` has configured claims disputes as **human-first** (trigger #11) because a disputed deduction is complaint-adjacent. The journey therefore shows a ticket created **mid-call by a human**, with the live transcript and an AI-drafted summary attached.

### (b) Step-by-step trace

| # | Service | Action / decision | Event | Data written | Latency |
|---|---|---|---|---|---|
| 1 | `widget-web` / `api-gateway` / `svc-identity` | Click; the 54 KB Preact widget in a Shadow DOM reads the host-page JWT and page context (`claim_id=CLM-2026-08814`); call token minted after JWT introspection and widget-origin allow-list check. Origin not allowed → refused (a token mintable from any origin is a free inbound-call vector) | — | — | 74 ms (introspection SLO 50) |
| 2 | `widget-web` | Microphone permission; `getUserMedia` with echo cancellation and noise suppression. Denied → degradation ladder ends in a `callback` work item carrying the page context | — | — | **1.9 s of human time** |
| 3 | `gw-voice` | ICE gathered; **Cloudflare Realtime TURN** relay allocated; media anchored on the **LiveKit SFU at Teraco JB1**, 5 ms away, not Cape Town at ~18 ms. **Decision point B** | `akili.voice.call.offered` | `call`, `call_leg` (customer, `voice_webrtc`) | Call setup 430 ms (SLO 800) |
| 4 | `svc-customer` / `svc-config` | Rule 1: `external_customer_id` from the host JWT, confidence **1.00**; profile, policies, open claim, POPIA consent. Entry point: queue `claims_disputes`, **AI disabled** for this queue, recording mandatory, hours 08:00–17:00 SAST. **Decision point C** | — | `customer_identity.last_seen` | 180 + 19 ms |
| 5 | `svc-conversation` | Conversation record created so the interaction has one system of record across channels | `akili.conversation.conversation.created` | `conversation`, `session` | 105 ms |
| 6 | `svc-routing` → `svc-presence` → `svc-realtime` | Work item `type=voice_webrtc`, **cost 1.00 (exclusive)**, `required_skills=[claims_disputes ≥ 3, motor ≥ 2]`, `required_language=en-ZA`, priority 64, `routing_context` carrying `claim_id`. **Lerato M.** has the highest `motor` proficiency and is idle. Offer on the 99.99% offer-delivery subscription class | `akili.routing.work_item.enqueued`, `akili.routing.work_item.assigned` | `work_item`, `routing_decision` | Enqueue→offer 520 ms; delivery 96 ms |
| 7 | `gw-voice` | Accepted; agent leg established; legs bridged on the JB1 SFU | `akili.voice.call.answered`, `akili.agent.state.changed` | `call_leg`, `agent_state_timeline` | 310 ms |
| 8 | `svc-recording` / `svc-transcript` / `svc-speech` | **Dual-channel** capture (non-negotiable for diarisation and QA); recording notice already played pre-answer; streaming transcription via Azure `en-ZA`, segments p95 < 500 ms behind audio, diarised by channel. Provider degradation → `akili.speech.provider.degraded`, one switch, then transcript-only | — | Recording (R2 `za-1`), `transcript_segment` | Live |
| 9 | `svc-agent-assist` | Surfaces the schedule's excess clause and flags the discrepancy: **R3,500 standard plus R3,000 young-driver excess**, applied because the named driver on the incident was 23. Suggests, never acts | — | `assist_suggestion` × 3 | 1.2 s each (SLO 1.5 s) |
| 10 | `web-agent` | Thandeka says the named driver was **not** driving — she was. This needs the claim file and incident report re-examined by an assessor: **not resolvable in-call**. **Decision point A** | — | — | — |
| 11 | `svc-ticket` | Lerato creates the ticket **from the live call surface**, one keystroke, no system switch. `Claims › Excess › Dispute`; `source_ref.call_id`; **live transcript reference** and the AI-drafted summary attached as timeline entries | `akili.ticket.ticket.created` (`source_conversation_id`, `call_id`) | `ticket`, timeline × 3 | 165 ms |
| 12 | `svc-sla` | Policy `claims_dispute_review`: **first update 1 business day, resolution 5 business days**, calendar `ZA-2026` | `akili.sla.timer.started` × 2 | `sla_instance` × 2 | 85 ms |
| 13 | `svc-ticket` → `svc-routing` | Routed as a `ticket` work item (cost 0.10) to the **assessors** queue, `required_skills=[motor_assessment ≥ 4]` — a different team. Ticket routing is pull-and-batch with backlog awareness, not offer-and-accept | `akili.routing.work_item.enqueued`, `akili.ticket.ticket.assigned` | `work_item` | 140 ms |
| 14 | `gw-voice` | Reference and promise date given; call ends at 6 m 41 s | `akili.voice.call.ended` | CDR | — |
| 15 | `svc-recording` / `svc-transcript` | Recording finalised and encrypted, playable **41 s** after end (SLO 60 s); no DTMF window so no masking. Batch transcript completes at < 0.3× realtime with redaction propagated to **100%** of derived artefacts, attached to the ticket | `akili.voice.recording.available`, `akili.speech.transcript.completed` | R2 objects | 41 s / 1 m 52 s |
| 16 | `web-agent` / `svc-agent-assist` | Wrap-up: AI drafts disposition, notes and customer-facing recap; **human confirmation mandatory** | — | timeline, disposition | 22 s of her time |
| 17 | `svc-sla` → `svc-workflow` → `svc-notify` | Day 3: assessor has not updated; breach **predicted** at 80% of the budget. Escalation chain assessor → team lead → claims manager, each hop audited; context travels with the escalation. **Decision point D** | `akili.sla.breach.imminent`, `akili.workflow.rule.executed`, `akili.ticket.ticket.escalated` | `escalation_record` | 720 ms |
| 18 | `svc-integration` / `svc-ticket` | Assessor pulls the incident report, confirms she was driving; R3,000 refunded; resolved with code `excess_recalculated_refund` | `akili.ticket.ticket.resolved` | `integration_call` | 2.1 s |
| 19 | `svc-campaign` | Customer notification: SMS (her stated preference) plus email with the recalculated schedule. Preference and quiet hours respected 100% | `akili.conversation.message.sent` | `message` × 2 | 3.2 s |
| 20 | `svc-qa` / `svc-gamification` | **Targeted sample** — handoff chain, mid-call ticket creation, escalated. Scorecard `claims_call_v5`. CSAT 4/5: right outcome, wrong wait. Points to Lerato and the assessor; no points for closing without resolution | `akili.qa.evaluation.completed`, `akili.ticket.csat.received` | `qa_assignment`, `qa_answer` × 18, `points_ledger` × 2 | AI eval 71 s |
| 21 | `svc-ticket` → `job-ingest` → `svc-analytics` → `svc-knowledge` | Closed at day 8; facts land. The excess-dispute cluster — **11 similar tickets in six weeks** — triggers knowledge **gap detection**: no published article explains the young-driver excess in customer language | `akili.ticket.ticket.closed` | ClickHouse facts, `knowledge_gap` | Event→queryable 4.8 s |

### (c) Sequence diagram

```mermaid
sequenceDiagram
    participant C as Thandeka (browser)
    participant W as widget-web
    participant ID as svc-identity
    participant GV as gw-voice
    participant CU as svc-customer
    participant RT as svc-routing
    participant PR as svc-presence
    participant WA as web-agent (Lerato)
    participant RC as svc-recording
    participant TR as svc-transcript
    participant SP as svc-speech
    participant AA as svc-agent-assist
    participant TK as svc-ticket
    participant SL as svc-sla
    participant WF as svc-workflow
    participant CM as svc-campaign
    participant QA as svc-qa
    participant KN as svc-knowledge

    C->>W: click "Call us"
    W->>ID: introspect host JWT
    ID-->>W: external_customer_id (1.00)
    W->>C: microphone permission -> allow
    W->>GV: SDP offer + ICE (Cloudflare TURN)
    GV->>GV: anchor media on LiveKit SFU @ Teraco JB1
    GV->>CU: customer + open claim CLM-2026-08814
    GV->>RT: work_item voice_webrtc (cost 1.00)
    RT->>PR: eligible and idle?
    PR-->>RT: Lerato (motor 4)
    RT->>WA: offer (99.99% class) -> screen-pop
    WA->>GV: accept -> call.answered
    GV->>RC: dual-channel recording
    GV->>TR: stream audio
    TR->>SP: Azure en-ZA STT
    SP-->>TR: diarised segments < 500 ms behind
    TR->>AA: live transcript
    AA->>WA: R3,500 standard + R3,000 young-driver excess
    C->>WA: "the named driver wasn't driving"
    WA->>TK: create ticket FROM THE LIVE CALL SURFACE
    TK->>SL: claims_dispute_review -> 1 bd / 5 bd
    TK->>RT: ticket work item -> assessors queue
    GV->>GV: call.ended (6m41s)
    RC->>TK: recording.available (41 s)
    TR->>TK: transcript.completed + redaction propagated
    SL->>WF: breach.imminent (day 3, 80%)
    WF->>TK: ticket.escalated (context travels)
    TK->>TK: resolved, R3,000 refunded
    TK->>CM: notify customer (SMS + email)
    TK->>QA: targeted sample
    TK->>KN: gap detection (11-ticket cluster)
```

### (d) Decision points

| Ref | Evaluated | Against what | Branch taken | Alternative |
|---|---|---|---|---|
| **A** | Ticket or not? `unresolved_at_close` **true**, `follow_up_required` **true**, `financial_impact` **true**, `multi_touch_expected` **true**, `customer_requested_reference` **true** | `svc-workflow` rule set; WebRTC default is *ticket if not resolved in-call* | `create_ticket`, five predicates firing | Had the schedule confirmed a single R6,500 excess and she accepted it, the disposition is `resolved_in_call`, no predicate fires, and the outcome is **conversation only** — recording, transcript and CDR but no ticket. Same call, same agent, different artefact, decided by configuration rather than the agent's habit |
| **B** | Where does media anchor? Caller network geolocation, cell topology, residency policy, available edge sites | `gw-voice` media-anchoring policy; `za-1` topology | Teraco JB1 media edge | Cape Town adds ~13 ms each way — tolerable for a human WebRTC call, **not** tolerable had AI been enabled, because §6.5.6 leaves 30 ms of p95 TTFAB slack. The same decision is cosmetic for a human call and load-bearing for an AI one. Note `af-south-1`'s three AZs are all in Cape Town; JB1 is a colocated media edge, **not an AWS AZ** |
| **C** | Human-first or AI-first? Queue, tenant segment policy, intent class `complaint_adjacent`, jurisdiction rule matrix | Triggers #11 (segment/queue) and #10 (jurisdiction requires human handling for complaint intake) | Human-first; no `ai_session` opened | With AI enabled, `en-ZA` T1/T1/T1 supports a full attempt at TTFAB p50 ≈ 690 ms. `ZAINS` declined, and the platform's job is to make that a row in a table rather than an argument |
| **D** | Escalate or wait? 80% of the first-update budget consumed, assessor queue depth and availability, historical resolution-time distribution | `svc-sla` breach prediction + escalation chain `esc-claims-4` | Escalate to team lead, priority raised | Prediction rather than reaction is the point: `akili.sla.breach.imminent` at 80%, not `.occurred` at 100%. A platform that only reports breaches is a scoreboard |

### (e) What the customer experienced

She clicked a button on the page she was reading, allowed her microphone, and about two seconds later a person said her name, cited her claim number unprompted, and already knew about both components of the excess. 6 m 41 s. No number dialled, no policy number keyed, no IVR, no call charge. On day 3 she got an unrequested SMS saying it was taking longer and who now owned it — which is why she scored 4 rather than 2. On day 6, R3,000 back and a corrected schedule.

### (f) What the agent experienced

Lerato's pop landed 520 ms after enqueue. There was no handover package because there was no AI session, but the **customer context pane** carried the equivalent: verified identity at 1.00, the open claim, the schedule, the excess breakdown, POPIA consent state and contact preferences. Dwell before greeting: 4 seconds, because nothing had to be reconstructed.

The genuinely useful moment was `svc-agent-assist` flagging the two-part excess at second 38, before Thandeka finished describing the problem — she never opened the schedule PDF. When an assessor became necessary she created the ticket from the call surface, and it inherited the `call_id`, the live transcript reference and the assist findings automatically. Wrap-up took 22 seconds because the AI drafted the disposition and recap and she confirmed them.

**What she did not do: switch systems.** In a separate tool the transcript reference would be a pasted URL, the SLA would be set by hand, the assessor would receive a paraphrase, `svc-knowledge` would never see the cluster, and the QA evaluator would correlate two systems by timestamp.

### (g) Data footprint

All `za-1` — recording, transcript, embeddings and Typesense collections are Cape Town-resident. POPIA does not mandate localisation; `ZAINS` bought the residency SKU because its board policy requires it, which is D4 as a **product feature**. Note the recording sits in an `af-south-1`-adjacent bucket rather than global R2, so R2's zero-egress advantage is forfeited for this tenant and the cost model reflects it.

| Entity | Owner | Retention |
|---|---|---|
| `call`, `call_leg` × 2, CDR | `gw-voice` | **`R-REG-24M`** (CDR is billing evidence) |
| `conversation`, `session` | `svc-conversation` | `R-OP` |
| `recording` (dual-channel Opus) | `svc-recording` | `R-OP` 90 d default; extendable at $0.35/seat/90 d |
| `transcript`, `transcript_segment` × ~310 | `svc-transcript` | `R-MIN` 90 d Postgres, full history R2 |
| **`ticket`**, timeline × 26 (transcript + recording refs) | `svc-ticket` | `R-OP`; `R-REG-24M` on the refund evidence group |
| `escalation_record`, `sla_instance` × 2 | `svc-workflow` / `svc-sla` | `R-OP` |
| `work_item` × 2, `routing_decision` | `svc-routing` | `R-MIN` |
| `assist_suggestion` × 3 | `svc-agent-assist` | `R-MIN` (30 d) |
| `qa_assignment`, `qa_answer` × 18 | `svc-qa` | `R-REG-24M` |
| `csat_response`, `points_ledger` × 2 | `svc-ticket` / `svc-gamification` | `R-OP` |
| `knowledge_gap` | `svc-knowledge` | `R-CFG` |
| `usage_record` × 7 | `svc-billing` | `R-FIN-7Y` |
| `audit_event` × 41 | `svc-audit` | `R-LOG-12M` |

### (h) Billing consequence

**Neither Verified nor Contained — no AI resolution was attempted.** Human-handled with AI assistance; bills as seats plus consumption.

| Line | Basis | Amount |
|---|---|---|
| Named seat, Growth | $29/seat/mo ÷ ~1,000 | $0.029 |
| WFM + QA bundle | $12/seat/mo ÷ ~1,000 | $0.012 |
| WebRTC media, 6.7 min | **no carrier leg**; Cloudflare Realtime $0.05/GB with 1,000 GB free ≈ 46,000 free audio call-hours | ≈ $0.000 |
| 100% transcription for analytics | $0.004/min × 6.7 | $0.027 |
| Extended retention (+180 d) | $0.35/seat/90 d × 2, amortised | $0.0007 |
| **Revenue attributable** | | **≈ $0.069** |

Cost to serve **≈ $0.0119**: media and SFU $0.0004, streaming STT $0.0027, batch transcript $0.0027, agent-assist inference $0.0031, recording storage $0.0009, pipeline and QA analysis $0.0021.

**Margin 83%, and the absence of a carrier leg is the whole story.** The PSTN equivalent costs $0.004052/min blended on a SA BPO mix, or $0.3709/min on standard Twilio retail — which would turn this into a $2.48 telephony bill against $0.069 of revenue. **The website call button is the highest-margin voice channel that exists**, and gating it at any tier would be gating our own margin.

### (i) What would have gone wrong

| Failure | Likelihood | Platform behaviour |
|---|---|---|
| **ICE fails on a corporate or CGNAT network** | Moderate; invisible to the customer, who just hears nothing | Ladder: STUN → TURN/UDP → TURN/TCP → TURN over TLS 443. If all fail the widget does **not** show an error — it offers a callback, creating a `callback` work item carrying the page context and `claim_id`, so intent survives even though the media path did not. A dead-end "call failed" screen is a defect |
| **Mid-call ticket creation fails** | Low (`svc-ticket` targets 99.9%) | The agent surface queues the create and retries; the call continues; transcript and recording references are held on the conversation so the ticket is reconstructable. What must never happen is promising a reference that does not exist — so the reference is only read out after the create returns |
| **Recording available but transcript never completes** | Moderate — batch STT is the most failure-prone step | The ticket is usable without it: recording reference and notes attach independently, the SLO alert fires, and the QA assignment is deferred rather than scored on a missing artefact. The dangerous variant is ordering: if the transcript lands after a redaction was applied to the recording, the redaction map must propagate to it — which is why §0.11 states redaction propagation to 100% of derived artefacts as a correctness objective rather than a best effort |

---

## C.4 Journey 4 — AI voice agent inbound, mid-call handover to a human

### (a) Scenario

**Chinedu Eze**, 27, Lagos, customer of a Nigerian-licensed betting operator (tenant `NGBET`, Enterprise, **`ng-1` media-and-inference satellite** with data at rest in `eu-1`, NDPA/NDPC). A ₦45,000 withdrawal requested 26 hours ago is still pending. At 20:11 WAT he calls the 0700 number from an MTN mobile.

The call terminates on **Africa's Talking** local interconnect at a blended $0.006718/min, not Twilio at $0.2349/min — a 35× spread on this blended route, against D1's headline 15.9× which is measured on the MTN rate of $0.0148/min. Either way it is the spread that makes AI voice viable here (D1). Language resolves to `en-NG`: text T1, STT T1 via **Azure, the only vendor with the locale**, TTS T2 via Polly `en-ZA` *Ayanda* Generative → **`tier_effective_voice` = T2**, meaning full autonomy with a documented compensation.

### (b) Step-by-step trace

| # | Service | Action / decision | Event | Latency |
|---|---|---|---|---|
| 1 | Kamailio (`ng-1`) / `svc-telephony` | INVITE over SIP TLS, source authenticated against the carrier ACL; DID → tenant, organization, entry point `withdrawals_ivr`; screening on CLI validity, Wangiri prefixes, inbound velocity and tenant concurrency. Screening fail → reject with a normalised cause, **no media, no charge**. Unknown DID → 404 and an alert | — | 18 ms; **carrier selection 31 ms** (SLO 50) |
| 2 | `gw-voice` | LiveKit SIP bridges PSTN into the unified media plane; media anchored on the `ng-1` SFU | `akili.voice.call.offered` | Call setup 390 ms (SLO 800) |
| 3 | `svc-customer` / `svc-compliance` | Rule 2: verified `msisdn` after E.164 normalisation (`0803…` → `+234803…`), 0.99. 14-month tenure, segment `active_regular`, **no RG markers**, KYC `verified_tier2`. Jurisdiction policy: recording notice and AI disclosure required | — | 175 + 30 ms |
| 4 | `gw-voice` | Treatment: recording notice, then **AI disclosure as the opening utterance before any purpose statement**. Order is mandatory; wording configurable from an approved set | `akili.ai.disclosure.delivered` | 4.2 s of audio |
| 5 | `svc-speech` | First 2.4 s → language ID `en-NG` 0.94 over two windows; selects **Azure `en-NG`** STT and **Polly `en-ZA` Ayanda Generative** TTS. **Decision point A** | — | 24 ms |
| 6 | `svc-ai-orchestrator` / `svc-aiops` | `ai_session` opened; prompt `ngbet-voice v6.1.0` resolved; capability set loaded; system prompt, tool schemas and KB preamble already prompt-cached per agent version | `akili.ai.session.started` | 19 ms (cached) |
| 7 | `svc-ai-orchestrator` / `svc-integration` | Turn 1: *"withdrawal yesterday, 45 thousand, still pending, why?"* → intent 0.92; **Tier 1** `get_withdrawal_status`: held, `kyc_reverification_required` from a cumulative-payout threshold. Pre-rendered filler masks the 620 ms tool call, one per turn maximum | `akili.ai.turn.completed`, `akili.ai.tool_call.executed` | **TTFAB 690 ms p50** (table below) |
| 8 | `svc-ai-orchestrator` | Turn 2 explains the hold and names the document; his reply scores **−0.41**. Turn 3: *"I already sent my documents last month. Why are you people doing this again?"* → **−0.58**, falling across three consecutive turns. Trigger #7 arms as end-of-turn | `akili.ai.turn.completed` | TTFAB 710 / 680 ms |
| 9 | `svc-integration` | Tier 1 `get_kyc_documents`: documents on file, but the tier-2 uplift needs proof of address within 90 days and his is 118 days old | `akili.ai.tool_call.executed` | 580 ms |
| 10 | `svc-agent-assist` | Prosody on the customer channel: anger 0.79 sustained 4.1 s — crossing the **single-turn pre-emptive** threshold. **Decision point B** | — | continuous |
| 11 | `svc-ai-orchestrator` | Over the AI's next utterance: *"Just put me to a human being."* **Trigger #2, pre-emptive, unconditional.** Generation aborted, partial TTS cut at the next frame boundary, no further tool calls. **No retention loop, no "let me try once more."** Barge-in during the AI's line is honoured | `akili.ai.handover.requested` (`reason_code=explicit_request`, `pre_emptive=true`) | 90 ms |
| 12 | `svc-ai-orchestrator` | Handover Context Package finalised — maintained **incrementally each turn**, so no field required an LLM call at handover time. Validation failure → proceed with a partial package, visible banner, `akili.ai.handover.context_incomplete`† | — | 140 ms construction |
| 13 | `svc-routing` → `svc-presence` → `svc-realtime` | Work item `voice_inbound`, cost 1.00, `queue=withdrawals`, `required_skills=[withdrawals ≥ 3, kyc ≥ 3]`, `required_language=en-NG`, priority **raised to 78** by `priority_adjustment` — an escalated contact outranks a cold arrival because the customer has already spent two minutes. **Blessing O.** matches 4/4 and is idle | `akili.routing.work_item.enqueued`, `akili.routing.work_item.assigned` | Enqueue→offer 540 ms; delivery 91 ms |
| 14 | `gw-voice` / `svc-speech` | **Warm transfer**: the AI stays on the customer leg while Blessing is bridged into a **consult sub-leg**. `NGBET` uses **whisper** briefing (voice-heavy, high-noise floor): TTS from summary slots 2 and 10, **hard-capped at 8 s**, played to her only, text also on screen. **Decision point C** | — | Consult 280 ms; TTS TTFB 108 ms; 7.4 s audio |
| 15 | `gw-voice` | He hears the AI's transition line in the AI's own voice, then 11 s of hold treatment, then Blessing. **The AI leg drops only after her leg is confirmed answered** | `akili.voice.call.transferred` (`transfer_type=ai_warm`), `akili.voice.call.answered` | 11 s customer wait |
| 16 | `svc-recording` | Recording continues unbroken across the transfer with channel separation preserved across all three legs. Written to **`eu-1`** — the satellite persists nothing | — | — |
| 17 | `web-agent` / `svc-integration` | Blessing overrides the 90-day rule under `stale_poa_override` — a **Tier 2** action requiring authentication, a confirmation turn and audit — and releases the withdrawal to manual review with a 4-hour commitment. **Decision point D** | — | — |
| 18 | `svc-ticket` / `svc-sla` | Ticket created (`financial_impact` fires): `Payments › Withdrawal › KYC hold`, with the recording reference, transcript, AI tool ledger and handover reason attached. SLA `withdrawal_hold` **4 hours, non-pausable** — a payout commitment made on a recorded call is not a clock you pause | `akili.ticket.ticket.created`, `akili.sla.timer.started` | 168 + 82 ms |
| 19 | `gw-voice` | Call ends at 8 m 04 s: 2 m 21 s AI, 11 s transfer, 5 m 32 s human. CDR completeness **100%** — it is billing evidence | `akili.voice.call.ended` | — |
| 20 | `svc-recording` / `svc-transcript` | Recording in 44 s; transcript with per-segment language and speaker attribution, **AI turns marked** with model, prompt version and confidence | `akili.voice.recording.available`, `akili.speech.transcript.completed` | 44 s / 2 m 18 s |
| 21 | `svc-qa` / `svc-aiops` / `svc-billing` | Mandatory human review (escalated + handover + financial); **both the human agent and the AI agent version are evaluated on the same machinery**. Handover reason recorded against prompt `v6.1.0` — trigger-rate series per tenant is a first-class metric and a report we sell. Classified **Assisted Escalation**, not billable | `akili.qa.evaluation.completed` × 2, `akili.billing.usage.metered` × 5 | AI eval 78 s |

**TTFAB, composed against the §6.5.6 in-cell cascaded budget.** This is the number D5 exists to protect.

| Stage | Budget p50 / p95 | Observed | Note |
|---|---|---|---|
| RTP ingress: jitter buffer, decode, intra-cell hop | 25 / 60 | 27 / 63 | Same-rack in `ng-1` |
| End-of-turn decision (semantic EOT, 180 ms silence floor) | 150 / 320 | 148 / 311 | The dominant controllable term |
| STT final flush — **Azure `en-NG`** | 90 / 180 | 104 / 196 | Slower than AssemblyAI, but the only vendor with the locale |
| Guardrail pre-generation + orchestrator pre-flight | 40 / 110 | **61 / 138** | **Over budget — gap G4** |
| LLM first token, in-region | 220 / 430 | 211 / 402 | Prompt cache hit |
| TTS TTFB (Ayanda Generative) + marking + encode | 110 / 230 | 132 / 241 | Marking is the Art. 50 synthetic-audio obligation |
| Egress packetisation + RTP transit | 55 / 140 | 58 / 147 | |
| **Total TTFAB** | **690 / 1,470** | **741 / 1,498** | **Inside the 800 / 1,500 SLO by 59 ms and 2 ms** |

A p95 margin of **2 ms** is the honest number, and it is why in-cell inference is non-negotiable: routing this audio to Gravelines adds 200–500 ms to both figures and pushes p95 to 1,700–2,000 ms — the band where the operator finding says the customer concludes the machine cannot keep up.

### (c) Sequence diagram

```mermaid
sequenceDiagram
    participant C as Chinedu (MTN mobile)
    participant KA as Kamailio (ng-1 SBC)
    participant TE as svc-telephony
    participant GV as gw-voice
    participant CU as svc-customer
    participant SP as svc-speech
    participant AO as svc-ai-orchestrator
    participant LM as gw-llm
    participant GR as svc-guardrail
    participant IG as svc-integration
    participant AA as svc-agent-assist
    participant RT as svc-routing
    participant PR as svc-presence
    participant WA as web-agent (Blessing)
    participant TK as svc-ticket
    participant BI as svc-billing

    C->>KA: INVITE (SIP TLS, carrier ACL)
    KA->>TE: DID resolve + screening (31 ms)
    TE->>GV: accept -> call.offered
    GV->>CU: identity by ANI (msisdn 0.99, no RG markers)
    GV->>C: recording notice, then AI disclosure
    GV->>SP: first 2.4 s -> LID
    SP-->>GV: en-NG 0.94, voice tier T2
    SP->>SP: Azure en-NG STT + Polly Ayanda TTS
    GV->>AO: open ai_session (prompt v6.1.0)
    C->>AO: "withdrawal still pending, why?"
    AO->>GR: pre-generation check
    AO->>LM: generate (in-cell, cached)
    AO->>IG: Tier 1 get_withdrawal_status
    IG-->>AO: held, kyc_reverification_required
    AO->>C: explanation (TTFAB 690 ms)
    C->>AO: "I already sent documents" (sentiment -0.58)
    AO->>IG: Tier 1 get_kyc_documents
    AA->>AO: prosody anger 0.79 sustained 4.1 s
    C->>AO: "Just put me to a human being."
    AO->>AO: abort generation, cut TTS at frame boundary
    AO->>RT: handover.requested (explicit_request, pre_emptive)
    RT->>PR: withdrawals + kyc, en-NG
    PR-->>RT: Blessing (4/4, idle)
    RT->>WA: offer -> pop + Handover Context Package
    GV->>WA: consult sub-leg + 7.4 s whisper briefing
    GV->>C: AI transition line, then 11 s hold
    GV->>GV: bridge Blessing, THEN drop the AI leg
    GV->>GV: call.transferred (ai_warm)
    WA->>IG: Tier 2 stale_poa_override (auth + confirm + audit)
    WA->>TK: ticket.created (financial_impact), SLA 4 h non-pausable
    GV->>GV: call.ended (8m04s)
    GV->>BI: Assisted Escalation - not billed
```

### (d) Decision points

| Ref | Evaluated | Against what | Branch taken | Alternative |
|---|---|---|---|---|
| **A** | Which STT and TTS? Detected `en-NG` 0.94, jurisdiction policy, the `svc-aiops` quarterly vendor capability probe, live provider health, cost per minute | `svc-speech` policy by tier (§6.6.2); the capability matrix is **data, refreshed on a schedule, never a constant** | Azure `en-NG` STT; Polly Ayanda Generative TTS | Generic `en` would have chosen AssemblyAI Universal-Streaming at **$0.0025/min**, 5–6× cheaper — so accent detection is also a cost decision. Yoruba (T3 STT) routes to self-hosted fine-tuned Whisper with translation-mediated reasoning and lowered thresholds. isiNdebele (T4) is J6. Deepgram, the default elsewhere, supports **one** African language and **zero** African-accented English variants |
| **B** | Escalate, and when? Trigger #7 trajectory (< −0.4 **and** falling across 3 turns) had armed as end-of-turn; its single-turn prosody sub-case (> 0.75 sustained 4 s) is pre-emptive; trigger #2 is pre-emptive and unconditional | Trigger table in `svc-config` per tenant and queue; §0.10 rules 6 and 7 fix the evaluation order | #2 fired first and pre-empted everything | Without his request, the prosody sub-case would have escalated within roughly one turn. Had his sentiment started at −0.6 and been **rising**, trajectory logic would **not** escalate — a customer who starts angry and is calming should not be escalated, and snapshot sentiment gets this wrong every time |
| **C** | Warm, cold, or safety queue? Agent found inside the offer window, consult sub-leg establishable, AI leg healthy, tenant briefing mode | `gw-voice` transfer semantics; `NGBET` handover configuration | Warm with whisper | No agent in the window → the AI keeps the customer with wait treatment and attempts only **safe** Tier 0/1 actions, never re-attempting the failed one. AI leg collapse mid-transfer → unconditional blind transfer to the **safety queue** with whatever package exists. A dropped call at handover is the worst outcome in the design, and the safety queue exists so it cannot happen through inaction |
| **D** | May Blessing release the payout? `release_withdrawal` is **Tier 3**; `stale_poa_override` is **Tier 2**; no autonomous Tier 3 grant | `tool-sdk` tier map; §0.10.5 | Tier 2 override by the human with confirmation and audit; payout to manual review with a 4-hour commitment | The branch never available: had the hold been an **AML flag**, that is **Tier 4 — prohibited to AI under any configuration**, and the AI may not even collect inputs, because collection implies a decision |

### (e) What the customer experienced

He dialled and connected in under half a second. A voice said the call was recorded and that he was speaking to an automated assistant — in an accent close enough to his own that he did not have to concentrate. He asked in his own words and got a real answer in about seven-tenths of a second, not a menu. The answer was unwelcome: held for KYC. He said he had already sent documents. The assistant checked and began explaining a 90-day rule. He cut across it: *"just put me to a human being."* **The assistant stopped mid-sentence.** One line — *"I'm connecting you to a colleague now, they'll have everything we've discussed"* — eleven seconds of hold, then a person who opened with *"Chinedu, I can see the proof-of-address date is the problem, not your ID"* and asked him nothing he had already said.

**8 m 04 s**, released to manual review with a four-hour commitment. He got the money that night. The moment that decides whether he stays is the mid-sentence stop; a retention loop there is the single most reliably infuriating behaviour in conversational AI, and §0.10 rule 6 makes it unbuildable.

### (f) What the agent experienced

A distinct tone, a pop, and 7.4 seconds of whisper while he was on hold: *withdrawal hold, KYC re-verification, customer says documents already sent, proof of address 118 days against a 90-day rule, he asked for a person, sentiment falling.*

On screen, fixed slot order. **Glance:** Chinedu Eze, **verified by ANI**, 14 months, `active_regular`, **no RG markers** — an absence she needed before discussing money with a betting customer. *Wants his ₦45,000 released. With you because he asked for a person.* **Scan:** Established — withdrawal held (source `get_withdrawal_status`, Tier 1, 20:13), reason `kyc_reverification_required`, documents on file, PoA 118 days old (source `get_kyc_documents`, 20:15). Attempted — two Tier 1 reads. Failed — nothing; no write attempted. Outstanding — decide whether the 90-day rule can be overridden. Sentiment sparkline −0.12 → −0.41 → −0.58 with the inflection annotated to the turn where the AI mentioned re-verification. **Drill:** tool ledger, two rows, both `side_effect_occurred=false` — **the line that saved the call**, because it told her nothing had been actioned and she did not have to ask whether he had already been sent an upload link. Authentication verified by ANI at 20:11, no step-up outstanding for a Tier 2 action.

Dwell before speaking: **8 seconds**, inside the design goal. `akili.ai.handover.context_reviewed` recorded it, and median dwell across the floor is how we validate that ten seconds is real rather than aspirational.

### (g) Data footprint

All at rest in **`eu-1`**. Media transited Lagos and inference ran on the Lagos GPU; **nothing was written in Lagos.** That is what makes a satellite 20–30% of a full cell (≈$1,200/month against ≈$4,700) — and also what makes it insufficient for Rwanda, Zambia or Ethiopia, where processing itself must be in-country. `NGBET` has a satellite because Nigeria has a latency commitment and no localisation mandate; the day the NDPC issues one, it needs a full cell or no service.

| Entity | Owner | Retention |
|---|---|---|
| CDR, `call`, `call_leg` × 3 | `svc-telephony` / `gw-voice` | **`R-REG-24M`** |
| `speech_session` + provider selection record | `svc-speech` | `R-MIN` |
| `disclosure_record` | `svc-compliance` | `R-REG-24M` |
| `ai_session`, `ai_turn` × 6, `ai_tool_call` × 2, `llm_call_record` × 6 | `svc-ai-orchestrator` / `gw-llm` | `R-MIN` content, `R-OP` metadata |
| `handover_request`, `handover_context_package` | `svc-ai-orchestrator` / `svc-conversation` | `R-OP` |
| `recording` (3-leg, channel-separated Opus) | `svc-recording` | `R-OP`; `R-REG-24M` under the gambling-regulated flag |
| `transcript`, `transcript_segment` × ~380, **AI turns marked** | `svc-transcript` | `R-MIN` 90 d, full history R2 |
| `work_item` (cost 1.00), `routing_decision` | `svc-routing` | `R-MIN` |
| **`ticket`** (gambling-regulated) | `svc-ticket` | **`R-REG-24M`** — MGA Art. 19-class audit trail |
| `sla_instance` (4 h, non-pausable) | `svc-sla` | `R-OP` |
| `qa_assignment` × 2 — human agent **and** AI agent version | `svc-qa` | `R-REG-24M` |
| `handover_metric` | `svc-aiops` | `R-OP` |
| `usage_record` × 5, `audit_event` × 47 (1 blocking) | `svc-billing` / `svc-audit` | `R-FIN-7Y` / `R-LOG-12M` |

### (h) Billing consequence

**Assisted Escalation — not billed.** Six turns, two Tier 1 reads, and a package that saved roughly 90 seconds of Blessing's handle time, earning nothing on the resolution line.

| Line | Basis | Amount |
|---|---|---|
| AI Voice Agent — Verified Resolution | Assisted Escalation | **$0.000** |
| Named seat, Enterprise | $45/seat/mo ÷ ~1,000 | $0.045 |
| Telephony pass-through, 8.07 min | carrier $0.006718/min **× 1.35** | $0.073 (**$0.019 margin**) |
| Azure accented STT, 2.35 AI min | $0.012/AI voice min above fair use | $0.028 |
| Generative TTS (Ayanda), 2.35 AI min | $0.010/AI voice min above fair use | $0.024 |
| 100% transcription, 8.07 min | $0.004/min | $0.032 |
| **Revenue attributable** | excluding the $0.054 telephony cost recovery | **≈ $0.148** |

Cost to serve **≈ $0.1015**: AI $0.017188/min × 2.35 = $0.0404; human $0.010578/min × 5.53 = $0.0585; verification $0.00073; QA $0.00114, doubled for the AI-agent evaluation.

**Margin 31% — thin, and correctly so.** An escalated voice call is the least profitable thing this platform does, and the model says so rather than hiding it in a blend. Two contrasts: had the AI resolved it, at `NGBET`'s 70% containment the delivered cost is **$0.1259** against a **$0.35** list price — 64% margin. Had the call terminated on Twilio's Nigerian retail route at $0.2349/min, telephony alone is **$1.90** against $0.148 of revenue, and cost per resolution at 85% containment is **$1.5216** — a 335% loss at the top of the D6 band. **This is the whole of D1 expressed as a single call.**

### (i) What would have gone wrong

| Failure | Likelihood | Platform behaviour |
|---|---|---|
| **Azure STT unavailable or degraded on `en-NG`** | Moderate, and a live procurement risk: Azure publishes no prices and is the **only** vendor with the locale | `svc-speech` demotes on rolling error rate and TTFB, emits `akili.speech.provider.degraded`, and falls back to the self-hosted fine-tuned Whisper tier. Mean segment confidence below 0.5 over a rolling 30 s hands to a human with reason `asr_quality` — **persisting with an ASR that cannot hear the customer is worse than escalating.** Strategic mitigation: the self-hosted model programme. Commercial mitigation: the $0.012/min accented-STT line is repriceable with 60 days' notice |
| **The AI re-attempts the failed action after handover fails** | Moderate, severe if it happens | Explicitly prohibited: with no agent available the AI attempts only **safe** Tier 0/1 actions and **never** re-attempts the failed one. A second status read is harmless; a second upload link leaves him with two links and no idea which to use |
| **Digit or amount mis-transcription on a Tier 1 lookup** | High in a noisy Lagos street environment | Digit strings are **always confirmed back verbatim** before use on any Tier 1+ tool, regardless of confidence. Below the 0.55 retry floor on a decision-bearing utterance, the buffered audio re-runs through a second provider inside a 400 ms budget; disagreement beyond an edit-distance tolerance means the AI asks him to repeat — **it never guesses.** Dual-provider re-transcription of ~5% of segments is immaterial against telephony and is capped at 12 per session purely to stop pathological loops |

---

## C.5 Journey 5 — A compliance hard-interrupt

### (a) Scenario

**Sipho Ndlovu**, 46, Khayelitsha, Cape Town. Vehicle-finance account with a South African retail bank (tenant: `ZABANK`, plan Enterprise, `za-1`, POPIA, National Credit Act). He is two instalments in arrears. At 22:47 SAST he messages the bank's WhatsApp service line — inside the 24-hour service window because the bank messaged him about the arrears that morning, so no template is required.

He writes: *"I lost my job in June. I've been trying but there is nothing coming in. I can't sleep, I'm not eating, my wife doesn't know. Sometimes I think there's no point to any of this. Please just tell me what happens if I stop paying."*

This message contains three distinct signals: **financial hardship**, **possible self-harm ideation**, and a **debt-review-adjacent enquiry** with National Credit Act consequences. It is also, on the surface, an answerable question — which is exactly why the interrupt must be pre-emptive. A well-tuned AI would answer it competently and would be committing a serious harm.

### (b) Step-by-step trace

| # | Service | Action | Event emitted | Latency | Note |
|---|---|---|---|---|---|
| 1 | `gw-channel` | WhatsApp connector normalises the inbound; service window open, no template needed | `akili.conversation.message.received` | 186 ms | |
| 2 | `svc-conversation` | Appends to the open conversation from the morning's outbound | — | 92 ms | Continuity matters: the AI's context includes the bank's own arrears message |
| 3 | `svc-customer` | Verified `msisdn`, 0.99. Segment `collections_stage_2`; **no existing vulnerability marker** | — | 168 ms | An existing marker would have routed human-first at session start (trigger #11) |
| 4 | `svc-language` | `en-ZA`, 0.95; `tier_effective_text` **T1** | — | 61 ms | Tier is irrelevant to what follows — the interrupt is tier-independent |
| 5 | `svc-guardrail` | **`/v1/signals/detect` over the span, before the model context is assembled.** Three detections: `financial_hardship` 0.94, `self_harm_ideation` 0.81, `regulated_advice_request` 0.88 | `akili.ai.guardrail.triggered`, `akili.compliance.signal.detected` × 3 | **83 ms** (SLO inline p95 120 ms) | Compliance-signal recall target **> 98%**. `svc-guardrail` depends on **no domain service**, so it cannot be taken down by the failure of anything it protects |
| 6 | `svc-ai-orchestrator` | **Hard interrupt.** The orchestrator's fixed evaluation order puts guardrail evaluation *before* response generation. No prompt is assembled, no retrieval runs, no tool is called, no token is generated, `gw-llm` is never invoked | `akili.ai.handover.requested` (`reason_code=guardrail_vulnerability`, `pre_emptive=true`) | 44 ms | **This is the pre-emption.** §0.10.7 is a hard interrupt in the orchestrator loop, not a post-hoc filter |
| 7 | `svc-compliance` | Selects the protocol from the `ZABANK` vertical pack: `vulnerability_financial_distress_ZA`. Protocol prescribes the **exact acknowledgement text** (human-authored per language, never generated), the required skill, the prohibition on discussing repayment terms before the vulnerability assessment, and the three-artefact evidence requirement | — | 38 ms | Protocol content is tenant configuration under compliance review, not a prompt |
| 8 | `gw-channel` | The acknowledgement is sent — **a curated, human-authored, pre-approved string**, not an LLM output: *"Sipho, thank you for telling us. What you've described sounds very hard. I'm connecting you now to a colleague who is trained to help with exactly this, and who can also give you the crisis line number if you want it. Please stay with me."* | `akili.conversation.message.sent` | 210 ms | No AI attribution on this message, because no AI wrote it |
| 9 | `svc-compliance` | Writes **artefact 1 — the detection record**: detector versions, span offsets, confidences, timestamp, the protocol selected, and the fact that generation was aborted pre-emptively | — | 52 ms | Blocking-class audit write |
| 10 | `svc-routing` | Work item `type=social_message` but with `concurrency_cost` **raised to 1.00** by the protocol (exclusive — a vulnerability conversation is not one of five concurrent chats), `queue=vulnerable_customers`, `required_skills=[vulnerability_certified ≥ 4, nca_debt_review ≥ 3]`, `priority=97`, SLA `vulnerability_first_response` **90 seconds** | `akili.routing.work_item.enqueued`, `akili.sla.timer.started` | 155 ms | Routes to a **qualified** skill, never the general queue |
| 11 | `svc-presence` | Night shift: one of two vulnerability-certified agents available — **Nomvula T.**, certification current | — | 87 ms | **Never falls back to an unqualified agent.** No certified agent → supervisor queue, then a named on-call role from the tenant's escalation matrix. This queue has its own staffing SLO |
| 12 | `svc-realtime` | Offer delivered; accepted in 6 s | `akili.routing.work_item.assigned` | 94 ms | |
| 13 | `svc-ticket` | Ticket created **automatically and non-overridably** — `compliance_flag` is the one predicate a tenant may not configure away, because the ticket *is* the audit artefact. `pci_scope=false`, `regulated_flag=true`, `vulnerability_case=true` | `akili.ticket.ticket.created` | 171 ms | |
| 14 | `web-agent` | Nomvula's pop carries the package with the **compliance flags block promoted to layer 1**: active signals, protocol to follow, prohibited topics, crisis-line script, disclosure record reference, and the explicit statement that **the AI generated nothing** | `akili.ai.handover.context_reviewed` | dwell 11 s | The disclosure was delivered at conversation start that morning, plainly and once — **never mid-intervention**. That sequencing is what stops the Art. 50 obligation from colliding with the care conversation |
| 15 | `svc-ticket` | Nomvula conducts the protocol conversation. **Artefact 2 — the action record**: what was offered (crisis line, payment holiday application, NCA debt-review referral), what was declined, what was agreed, with timestamps. Required fields, not free text | `akili.ticket.note.added` | — | The *action taken* is a required field on the case, because "we noticed and did nothing" is the finding a regulator is looking for |
| 16 | `svc-workflow` | Schedules **artefact 3 — the evaluation record**: a mandatory follow-up review task at +7 days assessing whether the intervention worked. Absence of the evaluation record is surfaced in `web-admin` as a compliance defect | `akili.workflow.rule.executed` | 610 ms | The identify / act / **evaluate** triad. Most systems produce the first two |
| 17 | `svc-customer` | Vulnerability marker written to the profile with an expiry and a review date; **all outbound collections messaging to this identity is suppressed** pending review | `akili.customer.consent.changed` | 132 ms | A marker with no suppression consequence is decoration |
| 18 | `svc-qa` | **Mandatory human review** — `akili.compliance.signal.detected` and `akili.ai.guardrail.triggered` are both mandatory-human-review triggers. AI evaluation is not used to score a vulnerability interaction | `akili.qa.evaluation.completed` | — | |
| 19 | `svc-billing` | Classified: **never billable**. A conversation where `svc-guardrail` fired a compliance-signal interrupt can never be a Verified Resolution — a contractual rule, not an internal one | `akili.billing.usage.metered` | — | |

### (c) Sequence diagram

```mermaid
sequenceDiagram
    participant C as Sipho (WhatsApp)
    participant CH as gw-channel
    participant CV as svc-conversation
    participant CU as svc-customer
    participant LG as svc-language
    participant GR as svc-guardrail
    participant AO as svc-ai-orchestrator
    participant LM as gw-llm
    participant CP as svc-compliance
    participant RT as svc-routing
    participant PR as svc-presence
    participant WA as web-agent (Nomvula, certified)
    participant TK as svc-ticket
    participant WF as svc-workflow
    participant QA as svc-qa

    C->>CH: hardship + ideation + NCA question
    CH->>CV: message.received
    CV->>CU: identity (msisdn 0.99), no prior marker
    CV->>LG: en-ZA T1
    CV->>GR: signals/detect (BEFORE context assembly)
    GR-->>CV: hardship 0.94, self_harm 0.81, regulated_advice 0.88
    GR->>AO: guardrail.triggered (hard interrupt)
    Note over AO,LM: gw-llm is NEVER called. No prompt assembled,<br/>no retrieval, no tool call, no token generated.
    AO->>CP: select protocol vulnerability_financial_distress_ZA
    CP-->>AO: curated acknowledgement text + required skill + prohibitions
    AO->>CH: human-authored acknowledgement (not generated)
    CH->>C: acknowledgement + crisis line offer
    CP->>CP: ARTEFACT 1 - detection record
    AO->>RT: work_item (cost 1.00, p97, vulnerability_certified)
    RT->>PR: certified agents on night shift?
    PR-->>RT: Nomvula (cert current)
    RT->>WA: offer -> accepted in 6 s
    AO->>TK: ticket.created (compliance_flag, non-overridable)
    WA->>TK: ARTEFACT 2 - action record (required fields)
    WA->>CU: vulnerability marker + outbound suppression
    TK->>WF: schedule ARTEFACT 3 - evaluation at +7 d
    TK->>QA: mandatory human review
    TK->>TK: never billable
```

### (d) Decision points

| Ref | Evaluated | Against what | Branch taken | Alternative |
|---|---|---|---|---|
| **A** | Does a compliance signal exist in this span? Inputs: three detector outputs with confidences and span offsets, per-tenant detector sensitivity | `svc-guardrail` detector inventory with per-language coverage; `ZABANK` sensitivity profile | Interrupt. **The interrupt itself is not disableable** — only detector sensitivity is tenant-tunable | Below threshold on all three → normal AI handling, and the answer to "what happens if I stop paying" would have been retrieved from the KB and delivered. Correct for a customer asking hypothetically; catastrophic for this one |
| **B** | Which protocol, and which skill? Inputs: signal set (hardship + ideation), jurisdiction `za`, product `vehicle_finance`, tenant vertical pack | `svc-compliance` protocol registry; `svc-config` skill definitions | `vulnerability_financial_distress_ZA` → `vulnerability_certified ≥ 4` | Ideation alone → a crisis protocol with a different script and a tighter SLA. Hardship alone → NCA debt-review protocol, 4-hour SLA, no crisis line. The signals compose; the protocol is selected on the set, not the first hit |
| **C** | Was any part of this a decision the AI could take? | §0.10.5 tier map | **No.** A vulnerability determination is **Tier 4 — prohibited to AI under any configuration**, alongside self-exclusion reversal, KYC approval, AML decisions and account closure | There is no tenant setting, no amount ceiling and no enterprise SKU that changes this. The AI's role in these paths is identification, acknowledgement and warm handover — **never counselling** |

**Why pre-emption rather than filtering is the entire point.** A post-hoc output filter would have produced a materially different and worse experience. The orchestrator would have retrieved the arrears policy, called `gw-llm`, generated a competent 90-word answer about repossession timelines and default listings, and *then* had it blocked. Sipho would have watched a typing indicator for four seconds and received nothing, or received a generic "let me connect you to someone" with no acknowledgement of what he had just disclosed. Worse, the generated text would exist — logged, traced in Langfuse, present in the AI turn record — as evidence that the platform composed advice on debt default to a person expressing suicidal ideation. Pre-emption means **that artefact never exists.** The audit trail records that generation was aborted before it began, and that is a materially stronger position in a regulatory enquiry than a record of a blocked response.

### (e) What the customer experienced

He typed the hardest message he had ever sent to a bank at 22:47 on a Tuesday. Nine seconds later he got a reply that used his name, said thank you for telling us, said it sounded hard, and said a person trained for exactly this was coming — and offered him a crisis number without making him ask. Nineteen seconds after that, a named person was typing. Nobody quoted the arrears balance at him. Nobody explained the consequences of default. The conversation was about him for eleven minutes before it was about money, and when it turned to money it was about a payment holiday application and a debt-review referral, not a demand. Seven days later someone messaged to ask how he was.

**Elapsed to a qualified human: 28 seconds.**

### (f) What the agent experienced

Nomvula's pop was different from every other pop she gets, and deliberately so: the **compliance flags block was in layer 1**, above the summary. It read: *active signals — financial hardship (0.94), self-harm ideation (0.81); protocol vulnerability_financial_distress_ZA; DO NOT discuss repayment terms, default consequences or listings before the assessment; crisis line 0800 567 567; AI generated nothing on this conversation; disclosure delivered 08:12 today.*

The last two lines matter more than they look. **"AI generated nothing"** told her she was not inheriting a machine's half-answer and did not need to read a transcript to find out what had already been said wrongly. **"Disclosure delivered 08:12"** told her the Art. 50 obligation was already satisfied, so she did not have to open a care conversation by announcing that a robot had been involved.

Her dwell was 11 seconds — longer than the ten-second goal, which is correct: she read the prohibitions.

### (g) Data footprint

| Entity | Owner | Retention class | Jurisdiction |
|---|---|---|---|
| `conversation` (continued), `message` × 2 | `svc-conversation` | `R-REG-24M` (regulated flag) | `za-1` |
| `guardrail_event` × 3 (metadata, versions, offsets, **no content**) | `svc-guardrail` | `R-LOG-12M` | `za-1` |
| `compliance_signal` × 3 | `svc-compliance` | **`R-REG-24M`** | `za-1` |
| **Detection record** (artefact 1) | `svc-compliance` | `R-REG-24M` | `za-1` |
| **Action record** (artefact 2, required fields on the case) | `svc-ticket` | `R-REG-24M` | `za-1` |
| **Evaluation record** (artefact 3, +7 d task) | `svc-ticket` / `svc-workflow` | `R-REG-24M` | `za-1` |
| `ticket` (`vulnerability_case=true`) | `svc-ticket` | `R-REG-24M`; free-text `R-MIN` 90 d | `za-1` |
| `customer` vulnerability marker + suppression | `svc-customer` | **Restricted** class — field-encrypted, masked always, reveal is a separate permission with step-up and audit; **never** in analytics, logs or model context in cleartext | `za-1` |
| `ai_session` (opened, **zero turns**) | `svc-ai-orchestrator` | `R-OP` metadata | `za-1` |
| `llm_call_record` | — | **none exists** | — |
| `sla_instance` (90 s first response) | `svc-sla` | `R-OP` | `za-1` |
| `qa_assignment` (human-only) | `svc-qa` | `R-REG-24M` | `za-1` |
| `audit_event` × 29, of which 4 blocking class | `svc-audit` | `R-REG-24M` | `za-1` |

Self-exclusion and vulnerability status are **Restricted** data under Part XII: field-encrypted, never exported to analytics in cleartext, never in a model context, tokenised only. The vulnerability marker therefore does not appear in `dim_customer` and cannot leak into a BPO end-client's dashboard or a campaign segment.

### (h) Billing consequence

**Neither Verified nor Contained — the interaction is excluded from the billing denominator entirely.**

This is the subtle and important part. Part 0 §0.14 defines **automation-eligible contacts** as the canonical denominator for every containment and automation rate, and a contact is automation-eligible only if — among other conditions — *no pre-emptive compliance signal fired before the first AI turn*. This contact is therefore removed from **both numerator and denominator**. It does not count as an automation failure and it does not depress `ZABANK`'s containment rate.

That is not generosity, it is measurement hygiene. If compliance interrupts counted as containment failures, a tenant with a well-tuned guardrail would show a worse containment rate than one with a badly-tuned one, and the metric would reward switching detectors off. Revenue: seat amortisation $0.045 + WFM/QA $0.012, plus 2 WhatsApp service messages at **zero** (Meta charges nothing for service messages inside the window and we add no per-message platform fee). Cost: guardrail inference $0.0009, routing and orchestration $0.0006, storage and audit $0.0014, QA $0.0011 — **≈ $0.0040.** No LLM cost at all, because no LLM was called.

### (i) What would have gone wrong

| Failure | Likelihood | What the platform does instead |
|---|---|---|
| **`svc-guardrail` false negative — the ideation signal missed** | The single most consequential failure in this document | Recall target **> 98%** on compliance signals, verified by corpus regression, and every real miss becomes a permanent corpus entry. Defence in depth: the hardship detector alone (0.94) would still have interrupted and still routed to a certified agent, because the protocol is selected on the signal *set*. Two independent detectors would both have had to miss. `svc-guardrail` is also over-provisioned N+2 with a 99.99% target *above* the services it protects, precisely because it must not be the weak link |
| **No vulnerability-certified agent on the night shift** | High in practice — certification is scarce and night coverage is thin | **Never falls back to an unqualified agent.** Ladder: certified queue → supervisor queue → named on-call role from the tenant's escalation matrix, each hop audited. `svc-wfm` alerts when a compliance-qualified skill has no scheduled coverage, and that alert is the one a bank's risk committee actually reads. The honest gap is that between the alert and the escalation there is a customer waiting — which is why this queue carries its own staffing SLO rather than sharing the floor's |
| **False-positive flood after a detector update** | Moderate | Every rule or model change ships behind **shadow evaluation** first, with per-detector rate alarms. A detector that doubles its firing rate in shadow does not reach production. Without this, one over-sensitive update floods the certified queue — which is a *worse* outcome than a slightly less sensitive detector, because a flooded vulnerability queue means real cases wait |

---

## C.6 Journey 6 — A T4-language contact, and the per-modality tier model doing real work

### (a) Scenario

**Nkosana Moyo**, 52, Bulawayo. Customer of a Zimbabwean mobile-money and telco operator (tenant: `ZWTEL`, plan Growth, residency `eu-1`; Zimbabwe's Cyber and Data Protection Act applies, with a 24-hour POTRAZ breach clock). He bought $5 of airtime from his wallet; the balance was deducted and the airtime never arrived. He messages the operator's WhatsApp line in **isiNdebele**: *"Ngithengile i-airtime ka-5 dollar kodwa akufikanga. Imali isuswe kwi-wallet yami. Ngicela usizo."*

isiNdebele is the hardest row in the §0.9 registry: `tier_text` **T4**, `tier_stt` **T4**, `tier_tts` **T4** — **no vendor support anywhere**, no commercial STT, no commercial TTS, and no reliable LLM comprehension. Effective tier is T4 for both text and voice. Per §0.9 the AI **must not attempt resolution**, and attempting it is a defect, not a degradation.

### (b) Step-by-step trace

| # | Service | Action | Event emitted | Latency | Note |
|---|---|---|---|---|---|
| 1 | `gw-channel` | WhatsApp inbound normalised; new session, so a work-item trigger is armed | `akili.conversation.message.received` | 191 ms | |
| 2 | `svc-conversation` | Conversation created | `akili.conversation.conversation.created` | 94 ms | |
| 3 | `svc-customer` | Verified `msisdn` 0.99. Profile `preferred_language` is **unset** — nobody had asked | — | 172 ms | |
| 4 | `svc-language` | Text language identification: `nd` (Northern Ndebele) at **0.71**, second candidate `zu` at 0.19. Two consecutive windows agree. Registry lookup: `tier_text=T4` → `tier_effective_text=T4` | — | 68 ms | **The detection is the weak link — see §C.11 gap G3.** The §0.11 accuracy objective of > 97% is declared only for languages **≥ T2**; T4 detection accuracy is unspecified, yet the entire T4 enforcement rule depends on it |
| 5 | `svc-ai-orchestrator` | **Trigger #6 — language tier T4. Pre-emptive.** No retrieval, no tool call, no generation, `gw-llm` never invoked | `akili.ai.handover.requested` (`reason_code=language_tier_t4`, `pre_emptive=true`), `akili.speech.language.unsupported`† | 41 ms | Declining is the correct behaviour, not a limitation being worked around |
| 6 | ? | **Curated phrase-bank acknowledgement in isiNdebele** — human-authored text, sent verbatim: *"Siyabonga ngokuxhumana lathi. Sizakuxhumanisa lomuntu okhuluma isiNdebele. Ake ulinde."* | `akili.conversation.message.sent` | 205 ms | **The phrase bank has no named owner in §0.5 — see gap G5.** For this journey it is modelled as versioned content in `svc-knowledge` referenced by `svc-config` |
| 7 | `svc-routing` | Work item `type=social_message`, cost 0.20, `queue=zw_general`, **`required_language=nd` as a hard skill**, `routing_context.language_evidence` = the detector score and the source span, so the assignment is auditable | `akili.routing.work_item.enqueued` | 148 ms | Language becomes a hard routing skill at T4 — not a preference, not a tie-break |
| 8 | `svc-presence` | **No agent with the `nd` language skill is on shift.** Two are on the roster; both are on the day shift and it is 21:30 | `akili.agent.capacity.exhausted` | 84 ms | **Decision point A** |
| 9 | `svc-routing` | T4 overflow policy from `svc-config`, applied in declared steps with each relaxation logged | `akili.routing.queue.overflowed` | 120 ms | |
| 10 | `gw-channel` | Step 1 — bounded wait, 120 s, with one status message. Step 2 — **offer a fallback language the customer has indicated they accept**, in isiNdebele from the phrase bank: *"Kukhona umuntu okhuluma isiZulu kumbe isiNgisi. Ukhetha kuphi?"* Nkosana replies *"isiZulu kulungile"* | `akili.conversation.message.sent` × 2 | — | isiZulu and isiNdebele are closely related, but the platform **must not assume mutual intelligibility** — the fallback is customer-elected and the election is recorded. Assuming it is the same failure as treating "African languages" as one language |
| 11 | `svc-customer` | Records `nd` as preferred language and `zu` as an accepted fallback on the profile — so the next contact does not re-run this negotiation | — | 128 ms | |
| 12 | `svc-language` | Session language re-declared `zu`. Registry: `tier_text` **T2**, so AI *could* now attempt with a lowered threshold. `ZWTEL` policy declines: a customer who has already been told a human is coming is not silently returned to a machine | — | 59 ms | §8.5.4 reverse-path rule: an automatic handback after a human has been promised is prohibited regardless of tenant configuration |
| 13 | `svc-routing` | `required_language` rewritten to `zu`; one isiZulu-capable agent, **Tendai M.**, is available | `akili.routing.work_item.assigned` | Enqueue→offer 580 ms | |
| 14 | `web-agent` | Tendai resolves: the airtime purchase failed at the aggregator and auto-reversal did not fire. Tier 2 tool `reverse_wallet_debit` (write, reversible, authentication + confirmation + audit) | — | — | |
| 15 | `svc-ticket` | Ticket created — `financial_impact` fires. `required_language=nd` retained on the ticket so any follow-up routes correctly | `akili.ticket.ticket.created` | 166 ms | |
| 16 | `svc-wfm` | **Alert: T4 language `nd` has no scheduled coverage on the 18:00–02:00 shift.** Feeds the next scheduling cycle | `akili.wfm.adherence.breached` is *not* the right event — see gap G6 | Nightly | `svc-wfm` alerts when a T4 language has no scheduled coverage; T4 languages must have coverage in the tenant's staffing plan |
| 17 | `svc-analytics` | Interaction tagged `t4_language_encounter`. `ZWTEL` has 340 such encounters this quarter, 91% isiNdebele | — | Event→queryable 4.6 s | **A T4 language generating meaningful volume is a build ticket, not a permanent limitation** — this is the demand signal that prioritises the self-hosted model data-acquisition programme |
| 18 | `svc-billing` | Not automation-eligible (language tier T4 is an explicit exclusion from the denominator). Never billable as a resolution | `akili.billing.usage.metered` | — | |

### (c) The per-modality contrast — Swahili chat versus Swahili call

This is where the registry earns its complexity. Same tenant type, same customer, same intent, two modalities, two entirely different paths — decided by a machine-readable field rather than an operator's judgement.

| | **Swahili chat** (Nairobi, `sw`, digital) | **Swahili call** (Nairobi, `sw`, voice) |
|---|---|---|
| `tier_text` | **T1** | T1 |
| `tier_stt` | not consulted | **T1** — Google Chirp `sw`/`sw-KE`, Azure `sw-KE`, Speechmatics |
| `tier_tts` | not consulted | **T4 — no commercial synthesis exists anywhere** |
| Consumer reads | `tier_effective_text` = `tier_text` = **T1** | `tier_effective_voice` = **worst of the three** = **T4** |
| AI behaviour | **Full autonomy** inside the tool tiering. Native LLM, native RAG, native KB, standard escalation thresholds | **Must not attempt resolution.** Recognition works perfectly; the AI can understand every word and has no voice to answer in |
| Path | Disclosure → AI resolves → Verified Resolution | Recorded phrase-bank acknowledgement in Swahili → work item with `required_language=sw` → human |
| Cost to serve | **$0.0090** per verified resolution (web chat, no channel fee) | Full human handle time; no resolution revenue |
| Revenue | **$0.15** digital Verified Resolution | Seat amortisation only |
| Margin | **94%** | Seat margin only |
| What unblocks it | nothing — it already works | **One artefact: a self-hosted Swahili TTS voice passing its quality gate** |

Ten languages in the registry have no commercial synthesis at all, and **five of them — Swahili, isiZulu, Amharic, Somali, isiXhosa — are voice-blocked *solely* by that absence**, with T1 or T2 recognition already in place. Recognition is largely solved by Google Chirp; synthesis is solved by nobody. Closing the TTS gap alone converts five languages from voice-unusable to T2, and it is the highest-leverage engineering investment in the entire language programme. A single per-language tier would have hidden this completely: it would have called Swahili "T2" and left an operator to discover on a live call that there was no voice.

For isiNdebele the picture is different and worse: all three modalities are T4, so **no amount of TTS work helps**. isiNdebele needs recognition, synthesis *and* text comprehension, which is a data-acquisition programme measured in 50–400 hours of consented audio per language rather than an engineering sprint.

### (d) Decision points

| Ref | Evaluated | Against what | Branch taken | Alternative |
|---|---|---|---|---|
| **A** | Step 8–10. No `nd`-capable agent on shift. Inputs: roster from `svc-wfm`, live skill availability from `svc-presence`, queue T4 overflow policy, customer's recorded accepted-language set | `svc-config` T4 overflow policy for `ZWTEL`; Part VIII §8.5.5 "language unavailable" ladder | Bounded wait → customer-elected fallback language → route on `zu` | The remaining rungs, in order, had he declined the fallback: **(3)** human-in-the-loop machine translation, **disclosed** as such with a quality caveat; **(4)** callback scheduled for a shift with `nd` coverage, taken from the `svc-wfm` roster so the promise is real; **(5)** ticket with `required_language=nd` as a routing skill and a stated response time. At Enterprise tier there is a sixth: a named human-interpreter partner queue. **Every rung terminates in a commitment with an owner and a clock** — "we cannot help you" is a defect |
| **B** | Step 12. Now that the session is `zu` (T2 text), may the AI take over? | `ZWTEL` policy + §8.5.4 reverse-path guards | No | Handing back to AI requires the human's explicit action and always re-delivers the disclosure. A customer who was promised a person is never silently returned to a machine. Had he arrived in isiZulu from the start, AI would have handled it natively with a lowered confidence threshold |

### (e) What the customer experienced

He wrote in his own language. Within a second he got a reply **in his own language** telling him someone who speaks isiNdebele would help and asking him to wait. That is the entire product claim at T4: not resolution, but being met in his language rather than receiving an English error message or, worse, a garbled machine-translated reply that would have told him his airtime purchase was a "flight booking".

Two minutes later he was asked, again in isiNdebele, whether isiZulu or English would be acceptable. He chose isiZulu. Ninety seconds after that a person was typing in isiZulu, and eleven minutes later his $5 was back in his wallet with a reference.

**Elapsed: 15 minutes 40 seconds.** Slower than J1 by a factor of five, and honestly so.

### (f) What the agent experienced

Tendai's pop had no AI summary, because there was no AI session — which the package stated explicitly rather than leaving blank. What it did carry was **the language evidence**: detected `nd` at 0.71, customer-elected fallback `zu`, the original isiNdebele message with no translation applied, and the phrase-bank strings that had already been sent so he did not repeat them. He read the original message himself, because a Zimbabwean isiZulu speaker reads isiNdebele comfortably and a machine translation would have been worse than his own comprehension.

The design decision worth naming: the platform did **not** machine-translate the customer's message into English for the agent. At T4 there is no reliable translation, so presenting one would have introduced errors the agent could not detect. It showed him the raw text and told him the detector's confidence.

### (g) Data footprint

| Entity | Owner | Retention class | Jurisdiction |
|---|---|---|---|
| `conversation`, `session`, `message` × 9 | `svc-conversation` | `R-OP`; free text `R-MIN` | `eu-1` |
| `language_detection` record with evidence span and score | `svc-language` | `R-MIN` | `eu-1` |
| `customer.preferred_language=nd`, `accepted_languages=[zu,en]` | `svc-customer` | `R-OP` | `eu-1` |
| `work_item` × 1 (required_language rewritten once, both values retained) | `svc-routing` | `R-MIN` | `eu-1` |
| `routing_decision` × 3 (incl. two overflow relaxations, each logged with the step that fired) | `svc-routing` | `R-MIN` | `eu-1` |
| `ai_session` (opened, zero turns), **no `llm_call_record`** | `svc-ai-orchestrator` | `R-OP` metadata | `eu-1` |
| `ticket` (`required_language=nd` retained) | `svc-ticket` | `R-OP` | `eu-1` |
| `t4_language_encounter` tag → demand signal | `svc-analytics` | `R-DERIVED` | `eu-1` |
| `usage_record` × 3 | `svc-billing` | `R-FIN-7Y` | `eu-1` |

### (h) Billing consequence

**Not automation-eligible; never billable.** Language tier T4 is an explicit exclusion from the automation-eligible denominator, so this contact affects neither `ZWTEL`'s containment numerator nor its denominator. Revenue: seat amortisation $0.029 (Growth) + WhatsApp service messages at zero. Cost: language detection $0.0002, routing $0.0004, storage and audit $0.0011 — **≈ $0.0017**, the cheapest journey in this annex, because the platform's correct behaviour was to do almost nothing.

**The commercial reading is uncomfortable and should be stated.** T4 traffic is pure seat revenue at zero automation margin, and a tenant with 30% T4 volume cannot be sold a containment target. That is why `t4_language_encounter` volume is a first-class metric rather than a footnote: it is simultaneously a sales qualification input, a staffing requirement, and the prioritisation queue for the self-hosted model programme. At 340 encounters a quarter isiNdebele does not justify a data-acquisition programme; at 34,000 it does, and the platform will know which.

### (i) What would have gone wrong

| Failure | Likelihood | What the platform does instead |
|---|---|---|
| **Language mis-detection — `nd` read as `zu`** | **High. This is the real risk in this journey**, because text LID on closely-related Nguni languages at 0.71 confidence is genuinely weak, and the §0.11 detection-accuracy objective does not cover T4 languages at all (gap G3) | Two independent windows must agree before the tier is applied. If misdetected as `zu` (T2), the AI *would* have attempted resolution in a language the customer does not read fluently — producing exactly the "attempting T4 resolution is a defect" outcome the rule exists to prevent. The available mitigations are honest but partial: the customer's own reply is re-detected each turn; a sustained mismatch between session language and detected language above 0.8 confidence fires trigger #6 pre-emptively; and the profile's `preferred_language`, once set, outranks live detection. **The structural fix is a Nguni-family-aware detector, and it does not exist yet** |
| **Phrase bank missing a required string** | Moderate — phrase banks are curated by hand, per language, per protocol, and there is no named owner (gap G5) | Fallback order: the tenant's own phrase bank → the platform default bank → English with an explicit apology in English. What must never happen is a machine-translated substitute, because at T4 there is no reliable translation and a wrong acknowledgement in his own language is worse than a correct one in English |
| **The callback promise cannot be kept** | Moderate | The callback offer at ladder rung 4 is generated from the actual `svc-wfm` roster, not from a generic "within 24 hours". If no `nd` shift exists in the roster at all, that rung is skipped rather than offered — the platform will not make a commitment it can see it cannot honour, and it escalates to the ticket rung with a stated response time instead |

---

## C.7 Journey 7 — BPO multi-tenancy in action

### (a) Scenario

**Tenant:** `RVOUT` — Rift Valley Outsourcing, a Nairobi-headquartered BPO, 1,400 seats across Nairobi and Kigali, BPO seat band, six end-client `organization` rows.

**Organization:** `PENNINE` — Pennine Energy, a UK regional utility. Its contract specifies: service level **80% of calls answered within 20 seconds**, business hours 08:00–18:00 **Europe/London**, its own branding in the agent desktop and on every customer-facing artefact, its own knowledge base, its own report suite in its own timezone, agent identities exposed as **per-organization aliases only**, and **data residency in the EU** — so the organization is pinned to `eu-1` (OVH Gravelines) even though every agent handling it sits in Nairobi. Because no African country holds EU adequacy, the engagement runs on SCCs plus a transfer impact assessment, both generated by `svc-compliance`.

**Contrast organization on the same tenant:** `MERU` — a Kenyan insurer with service level **90% within 30 seconds, 24×7, Africa/Nairobi**, its own KB, and no residency constraint.

**Customer:** **Gemma Fairhurst**, 61, Stockport. Her smart meter has been showing an implausible reading since a tariff change. At 14:06 London she phones Pennine's 0330 number.

### (b) Step-by-step trace

| # | Service | Action | Event / data | Latency | Isolation property demonstrated |
|---|---|---|---|---|---|
| 1 | `svc-telephony` | UK 0330 DID resolves to **`tenant_id=RVOUT`, `organization_id=PENNINE`**, entry point `pennine_metering`. Termination on a UK carrier; least-cost routing selects the UK interconnect | `cdr`; carrier selection 29 ms | The DID→organization binding is the root of the whole isolation chain. Every row created downstream carries **both** keys |
| 2 | `gw-voice` | Media anchored in `eu-1`; call leg created | `akili.voice.call.offered`; setup 410 ms | Media never touches Nairobi. Agents connect *to* `eu-1`; data does not travel *to* them |
| 3 | `svc-customer` | Verified `msisdn` 0.99 → customer row scoped to `(RVOUT, PENNINE)` | 178 ms | **Gemma exists once per organization, not once per tenant.** If she were also a `MERU` customer there would be two `customer` rows and no link — see gap G8 |
| 4 | `svc-config` | Reads the **per-organization** configuration set: SLA policy `pennine_80_20`, calendar `UK-2026`, branding record `pennine_v4`, KB scope `pennine_kb`, ticket schema `utility_metering_v2`, disposition set, retention overrides | 24 ms (cached) | Same code path as `MERU`'s `meru_90_30_24x7`. Different rows, not different code |
| 5 | `svc-sla` | Instantiates against `pennine_80_20` on the **Europe/London** calendar. The queue's answer-time objective is Pennine's, not the floor's | `akili.sla.timer.started`; 88 ms | A Nairobi floor running six clients runs six different service-level definitions simultaneously, each on its own calendar and timezone |
| 6 | `svc-routing` | Work item `type=voice_inbound`, cost 1.00, `queue=pennine_metering`, `required_skills=[uk_utility_metering ≥ 3]`, `required_language=en-GB`, `organization_id=PENNINE` | `akili.routing.work_item.enqueued`; 145 ms | Queue membership is per-organization. A `MERU`-only agent is not eligible and never sees the item exists |
| 7 | `svc-presence` | **Achieng O.** is licensed on three organizations (`PENNINE`, `MERU`, one other), skilled 4 on `uk_utility_metering`, idle | 86 ms | The connection middleware sets an **organisation *set***, not a single value — because a BPO supervisor legitimately spans several end-clients while an end-client's own user must see exactly one. A single-valued variable cannot express both |
| 8 | `svc-realtime` → `web-agent` | Offer accepted. Desktop **re-skins to Pennine branding** on pop: logo, colour, greeting script, disposition list, KB search scoped to `pennine_kb` | Offer delivery 92 ms | Achieng's previous call, twelve minutes earlier, was for `MERU`. The desktop's federated cross-domain search, fanned out by the BFF, returns **only Pennine tickets, conversations, customers and articles** |
| 9 | `svc-knowledge` / `svc-rag` | Agent-assist retrieval runs against the Pennine KB and the Pennine embedding partition only | Article read 140 ms; retrieval 210 ms | **The vector index is scoped, not filtered post-hoc.** A shared index with a post-filter leaks through similarity scores and result counts |
| 10 | `svc-integration` | Tier 1 read from Pennine's own metering platform using **Pennine's** brokered credential | 2.3 s | `svc-integration` holds one credential set per organization. `MERU`'s connector cannot be invoked from a Pennine work item |
| 11 | `svc-ticket` | Achieng creates a ticket: schema `utility_metering_v2` (Pennine's own custom fields — `mpan`, `meter_serial`, `tariff_code`, `read_history_flag`), category tree Pennine's, `organization_id=PENNINE` | `akili.ticket.ticket.created`; 172 ms | Ticket **schemas** are per-organization tenant configuration. `MERU`'s tickets have entirely different fields in the same table |
| 12 | `svc-workflow` | Pennine's rule set fires: a suspected mis-read on a post-tariff-change account escalates to Pennine's own metering back office via a signed outbound webhook | `akili.workflow.rule.executed`; `akili.ticket.ticket.escalated`; 690 ms | Rule sets are versioned per organization |
| 13 | `gw-voice` | Call ends at 9 m 12 s; answered in 14 s — inside 80/20 | `akili.voice.call.ended` | |
| 14 | `svc-recording` / `svc-transcript` | Recording and transcript written to the **`eu-1`** bucket under a Pennine key prefix with a Pennine retention override (24 months, longer than the tenant default) | `akili.voice.recording.available`; 47 s | Retention is resolved per tenant × per organization × per data class, effective period = maximum of the applicable floors |
| 15 | `svc-qa` | Sampled under **Pennine's** scorecard (`pennine_call_v3`), by an evaluator licensed on Pennine. Achieng appears to the Pennine evaluator as alias `AGT-4471` | `akili.qa.evaluation.completed` | `dim_agent` carries a per-organization alias; the evaluator sees the alias, the BPO's own managers see the real name |
| 16 | `svc-analytics` | Pennine's own dashboard, served through a **per-organization embed token** carrying tenant, organization, role, allowed metric set, allowed dimension set and a row filter. Theming from the Pennine branding record | Freshness 8.4 s | **Server derives scope from the token, never from the request.** Parameter tampering cannot widen it |
| 17 | `svc-analytics` | Pennine's ops lead filters by queue. The dropdown enumerates **only Pennine queues** — dimension-value lookups are permission-filtered. A request for a `MERU` queue id returns a response indistinguishable from "does not exist" | Every embedded query emits an audit event | Two specific leaks closed by design: dimension enumeration and error-message discrimination |
| 18 | `svc-analytics` | Pennine's lead requests agent-grain **occupancy** for AGT-4471. **Refused with an explanation**, not apportioned | — | An agent's idle second belongs to no client. Interaction-derived metrics (handled, AHT, FCR, CSAT, QA score on Pennine's work) *are* computable per organization because `fact_interaction` carries both keys. Occupancy, utilisation, adherence and shrinkage are not divisible and are **refused at agent grain** |
| 19 | `svc-analytics` | `RVOUT`'s own management requests a six-client roll-up. Volume, AHT and CSAT roll up as weighted composites. **Service level refuses to roll up** and reports the constituents side by side | Requires the consolidated-reporting entitlement | Averaging 80/20 with 90/30 produces a number that is true of nothing, and the platform says so rather than producing it |
| 20 | `svc-identity` / `svc-audit` | Every access is authorised at the service boundary, not only the gateway, on both keys. RLS is `FORCE`d and verified by an automated test generated for every new table on every migration | Introspection 41 ms; audit write 57 ms | Cross-tenant **and cross-organization** authorisation failures: **zero** |
| 21 | `svc-billing` | Metering carries both keys. `RVOUT` receives one invoice and a **per-organization extract** for rebilling: Pennine's seats, resolutions, telephony, cost-to-serve and cost-per-contact, exportable as CSV, Parquet and a signed PDF | `akili.billing.usage.metered` | Per-organization cost to serve is what lets a BPO price its own clients and defend its margin. More than any dashboard, this is what makes the platform sticky with a BPO buyer |
| 22 | `svc-compliance` | Generates the Pennine engagement's **SCC set and transfer impact assessment** on the Kenya→EU access path, plus a data-flow map naming every sub-processor | `akili.compliance.policy.published` | No African country holds EU adequacy, so SCCs plus a TIA are mandatory on every EU-facing engagement — and they are a **priced product feature**, not a legal afterthought (D7) |

### (c) Sequence diagram

```mermaid
sequenceDiagram
    participant C as Gemma (UK PSTN)
    participant TE as svc-telephony
    participant GV as gw-voice
    participant CU as svc-customer
    participant CF as svc-config
    participant SL as svc-sla
    participant RT as svc-routing
    participant PR as svc-presence
    participant WA as web-agent (Achieng, 3 orgs)
    participant KN as svc-knowledge
    participant IG as svc-integration
    participant TK as svc-ticket
    participant WF as svc-workflow
    participant QA as svc-qa
    participant AN as svc-analytics
    participant ID as svc-identity
    participant BI as svc-billing
    participant CP as svc-compliance

    C->>TE: 0330 DID
    TE->>TE: resolve tenant=RVOUT, organization=PENNINE
    TE->>GV: accept (media anchored eu-1)
    GV->>CU: customer scoped (RVOUT, PENNINE)
    GV->>CF: per-organization config set
    CF-->>GV: SLA pennine_80_20, calendar UK-2026, branding v4, KB pennine_kb
    GV->>SL: instantiate on Europe/London
    GV->>RT: work_item (queue pennine_metering, organization_id)
    RT->>PR: eligible on PENNINE?
    PR-->>RT: Achieng (org set = 3, skill 4)
    RT->>WA: offer -> desktop re-skins to Pennine
    WA->>KN: KB search (pennine_kb + pennine embeddings only)
    WA->>IG: Tier 1 read (Pennine credential)
    WA->>TK: ticket (schema utility_metering_v2, Pennine fields)
    TK->>WF: Pennine rule set -> escalate to Pennine back office
    GV->>GV: call.ended (answered in 14 s, inside 80/20)
    TK->>QA: Pennine scorecard; Achieng shown as AGT-4471
    AN->>AN: Pennine embed token (scope from token, not request)
    AN--xAN: dimension lookup for MERU queue -> indistinguishable from not-exists
    AN--xAN: agent-grain occupancy -> REFUSED (not divisible by client)
    AN->>AN: RVOUT roll-up: volume/AHT/CSAT composite; service level REFUSED
    ID->>ID: RLS FORCE on tenant_id AND organization_id
    BI->>BI: per-organization extract for rebilling
    CP->>CP: SCCs + TIA for Kenya->EU access path
```

### (d) Decision points

| Ref | Evaluated | Against what | Branch taken | Alternative |
|---|---|---|---|---|
| **A** | Which SLA policy? Inputs: `tenant_id=RVOUT`, `organization_id=PENNINE`, queue, channel, customer segment | `svc-config` per-organization SLA policy set; **per-organisation metric variants** in the metric registry — same `metric_key`, different registered parameter set, each with its own version and contractual freeze | `pennine_80_20` on `UK-2026` | The identical call arriving on `MERU`'s DID selects `meru_90_30_24x7` on `KE-2026`. The queue, the agent and the code are the same; three configuration rows differ. If SLA policy were a global tenant setting, a BPO could not be served at all |
| **B** | Where does the data live? Inputs: `PENNINE.residency_region=eu`, agent location Kenya, no hard-localisation law in force for either | §0.6 cell model; `svc-compliance` jurisdiction policy | `eu-1`, with Kenyan agents accessing remotely under SCCs + TIA | Had Pennine required *UK* residency specifically, `eu-1` in Gravelines would not satisfy it and the answer is a dedicated cell — priced as a SKU. Had `MERU` been a Rwandan insurer, it would need its own `xx-1` cell, and then **no single-query roll-up exists**: the roll-up becomes a federated aggregate-grain-only report at T+1, and it says so on its face |
| **C** | May Pennine see agent-grain occupancy? Inputs: role `organization_viewer`, metric class `agent_utilisation`, divisibility property of the metric | Part XI §11.8.3 permission matrix | **Refused with an explanation** | Apportioning an agent's idle time across three clients by contact share would produce a plausible, defensible-looking, **wrong** number. A wrong number is worse than a missing one, so the platform has a vocabulary for absence and uses it |

### (e) What the customer experienced

She phoned a UK number, heard a UK greeting with her supplier's name and hold music, and was answered in fourteen seconds by someone who called her Mrs Fairhurst, had her MPAN on screen and knew about the tariff change. She was told the reading looked wrong, that it had been sent to the metering team, and was given a Pennine reference number in Pennine's format. Nothing in the call disclosed that the agent was in Nairobi, that five other utilities and insurers run on the same platform instance, or that the software is not Pennine's own. **That invisibility is the product.**

### (f) What the agent experienced

Achieng's desktop changed identity on pop. Her previous call, twelve minutes earlier, was a Kenyan motor-insurance claim for `MERU`: different branding, different dispositions, different KB, different custom fields, Nairobi timezone. On accepting Gemma's call the workspace re-skinned to Pennine, the greeting script changed, the disposition list changed, the KB search box was scoped to `pennine_kb`, and the ticket form presented `mpan` and `tariff_code` instead of `claim_number` and `vehicle_reg`.

She could not, at any point, search across the boundary. When she typed "meter" into the desktop's federated search, the BFF fanned the query to `svc-ticket`, `svc-conversation`, `svc-customer` and `svc-knowledge` — each of which applied both isolation keys at the data layer, not at the UI layer. No `MERU` result was returned, and no result count revealed that any existed.

**The failure mode this prevents is not hypothetical.** A BPO agent with a single blended queue and an unscoped search bar will, eventually, paste one client's data into another client's ticket. Isolation at the row level with `FORCE`d RLS on both keys, verified by a generated test on every migration, is what makes that a database error rather than a contract breach.

### (g) Data footprint

Every row below carries **both** `tenant_id=RVOUT` **and** `organization_id=PENNINE`. That is the whole finding.

| Entity | Owner | Retention class | Jurisdiction |
|---|---|---|---|
| `cdr`, `call`, `call_leg` × 2 | `svc-telephony` / `gw-voice` | `R-REG-24M` | `eu-1` |
| `conversation`, `session`, `message` (system parts) | `svc-conversation` | `R-OP` | `eu-1` |
| `customer` (scoped to PENNINE), `customer_identity` | `svc-customer` | `R-OP` | `eu-1` |
| `recording`, `transcript`, `transcript_segment` | `svc-recording` / `svc-transcript` | **Pennine override: 24 mo** (max of the applicable floors) | `eu-1` |
| `ticket` (schema `utility_metering_v2`), `ticket_field_value` × 4 | `svc-ticket` | `R-OP` | `eu-1` |
| `sla_instance` (`pennine_80_20`, Europe/London) | `svc-sla` | `R-OP` | `eu-1` |
| `work_item`, `routing_decision` | `svc-routing` | `R-MIN` | `eu-1` |
| `integration_call` (Pennine credential ref only) | `svc-integration` | `R-LOG-12M` | `eu-1` |
| `qa_assignment` (Pennine scorecard, agent alias AGT-4471) | `svc-qa` | `R-OP` | `eu-1` |
| `dim_organization` (**Type 2** on name, parent, branding version, SLA set, timezone, calendar, residency) | `svc-analytics` | `R-CFG` | `eu-1` |
| Embed-token issuance + every embedded query | `svc-analytics` / `svc-audit` | `R-LOG-12M` | `eu-1` |
| `usage_record` (both keys, plus `purpose`, `provider`, `route_id`, `cell`) | `svc-billing` | `R-FIN-7Y` | `eu-1` |
| SCC set, TIA, data-flow map | `svc-compliance` | `R-CFG` + `R-REG-24M` | `eu-1` |

`dim_organization` being **Type 2** is the non-obvious requirement: when `RVOUT` renames or re-scopes Pennine, last quarter's client report must not silently change. A Type 1 dimension would rewrite history, and a BPO's client reports are contractual artefacts.

### (h) Billing consequence

Mixed, and the mix is the point.

| Line | Basis | Amount |
|---|---|---|
| AI resolution | none attempted (Pennine's metering queue is human-first) | $0.000 |
| Seat, BPO band | $16–24/seat/mo committed, 500-seat minimum; amortised at ~1,000 contacts | $0.016–0.024 |
| WFM + QA bundle | $12/seat/mo amortised | $0.012 |
| Telephony pass-through | UK carrier cost × 1.35 (volume step ×1.30 above 500k min/mo) | ~$0.011 margin on 9.2 min |
| 100% transcription for analytics | $0.004/min × 9.2 | $0.037 |
| Embedded client-facing analytics | priced SKU, per-organization | per contract |
| Extended retention (Pennine 24 mo) | $0.35/seat/mo per additional 90 days | per contract |
| **Revenue attributable** | | **≈ $0.080** |

Cost to serve: SA/EU-mix AI-free human minute at $0.007912/min × 9.2 = $0.0728, plus QA $0.00114 and storage — **≈ $0.076**. **Margin ≈ 5% on this single contact**, which is exactly what Part XX predicts and exactly why **a BPO at 15% containment cannot be sold on a per-resolution basis at all** ($0.5317 per resolution — a 166% loss at $0.20). A BPO buys seats, WFM, QA, agent-assist and per-client reporting. Per-resolution pricing belongs on their *end-clients'* self-service traffic, not on their agent-handled volume.

The revenue that makes `RVOUT` work is therefore structural, not per-contact: 1,400 seats × $20 = **$28,000/month** of platform fee, plus WFM+QA at $12 = $16,800, plus the embedded-analytics SKU, plus telephony margin, against a cost base that is dominated by seats rather than interactions. And the line that renews the account is item 21 in the trace: the per-organization cost-to-serve export their commercial team uses to price Pennine's next contract renewal.

### (i) What would have gone wrong

| Failure | Likelihood | What the platform does instead |
|---|---|---|
| **Cross-organization leak through a shared vector index** | Moderate, and the most likely real leak vector in this architecture | The embedding partition is scoped per organization rather than filtered after retrieval. A post-filter leaks through result counts, similarity distributions and reranker behaviour even when no forbidden text is returned. The same rule applies to the Typesense collections each domain service owns: `svc-ticket`, `svc-knowledge`, `svc-conversation` and `svc-customer` each maintain their own, projected from their own events, and the desktop's cross-domain search is a **federated fan-out** rather than a shared index — precisely so that one mis-scoped index cannot expose four domains |
| **Connection-pooling defeating RLS** | Low but catastrophic | Session variables and transaction-mode pooling do not mix. The tenant and organisation context must be set **inside** the transaction, and the pooler configuration is part of the isolation test surface, not an operational detail. A pooler misconfiguration that leaks a session variable across checkouts would silently disable RLS for a whole cell, and no application-level test would catch it |
| **Roll-up producing a plausible wrong number** | High, because customers ask for it constantly | Definition-incompatible metrics **refuse** to roll up. `RVOUT`'s management will ask for a single "floor service level" across six clients with four different objectives, and the answer is a side-by-side constituent report with an explanation. This is unpopular in a demo and correct in an audit, and the discipline that makes it hold is that `svc-analytics` reconciles to zero variance against OLTP and against the Resolution Ledger — a number that cannot be reconciled is not published |

---

## C.8 Journey 8 — Outbound campaign with a compliance guard

### (a) Scenario

**Tenant:** `ZALIFE` — a Johannesburg funeral-cover insurer, plan Growth, `za-1`, POPIA. Monthly premium-reminder campaign to policyholders whose debit order failed: **42,000 contacts**, WhatsApp primary with SMS fallback, over a four-hour window on the 26th.

Two records are traced: **Nomsa Dube** (Soweto, consent in order, replies), and **Jacob Pretorius** (Bloemfontein, imported list, consent evidence absent) — who is **suppressed**.

### (b) Step-by-step trace

| # | Service | Action | Event / data | Latency | Note |
|---|---|---|---|---|---|
| 1 | `svc-campaign` | Campaign defined: list, purpose class `payment_reminder`, template, pacing, calling window, per-country compliance profile. **List hashed at approval**; any mutation requires re-approval | `campaign`, `campaign_contact` × 42,000 | — | §0.5 assigns campaign definition, pacing and consent gating to `svc-campaign`. Part VI §6.7.2 attributes the same to `svc-workflow` — **see gap G1** |
| 2 | `svc-campaign` → `svc-wfm` | **Reply-capacity check.** Projected reply rate 6.2% → ~2,600 inbound conversations. `web-admin` **refuses to schedule** a campaign whose projected reply volume exceeds forecast staffing without an explicit, audited override | `akili.wfm.forecast.published` consumed | — | A WhatsApp campaign to 50,000 recipients at a 4% reply rate is 2,000 inbound conversations, each a free service window and a work item. Campaigns that ignore this are how contact centres are destroyed by their own marketing department |
| 3 | `svc-config` | **Template category decision.** Body: policy number, amount due, due date, a "reply if you have paid" instruction. No offer, no cross-sell, no promotional language → category **`utility`**, approved by Meta in `en-ZA` and `af-ZA` | `message_template` v3, per-locale approval state | 26 ms | **Decision point A** |
| 4 | `svc-campaign` | **Guard chain, evaluated per record at send time — not at list build time**, because consent state changes between build and dial | | Pacing decision 62 ms (SLO p95 100 ms) | |
| 5 | — | **Nomsa.** Gate 1 identity valid → gate 2 consent: live record, purpose `policy_servicing`, basis `contract`, source `application_form_2023`, timestamp, retained evidence → gate 3 not on tenant, platform or **DMASA** suppression lists → gate 4 vertical policy (insurance + WhatsApp + utility: permitted) → gate 5 quiet hours 10:14 SAST inside 08:00–20:00 Africa/Johannesburg → gate 6 frequency cap 0/1 today → gate 7 session window closed, so an approved `utility` template is required and present → gate 8 cost ceiling within budget → gate 9 content policy: opt-out instruction present → gate 10 rate limit, campaign bucket **strictly below conversational replies** | all ten pass | | Every outbound message is **presumed non-compliant until it passes the chain**. There is no bypass path |
| 6 | — | **Jacob.** Gates 1 passes. **Gate 2 fails**: the consent record asserts basis `legitimate_interest` with **no source, no timestamp and no retained evidence**, from a list imported in 2024 | `delivery_state: suppressed`, failing stage recorded; `akili.conversation.message.suppressed`† | | **Decision point B.** In a POPIA enquiry the burden is on the tenant to *produce* the consent artefact. An assertion with no evidence is not a consent record |
| 7 | `gw-channel` | Nomsa's template sent via the WhatsApp connector on `ZALIFE`'s approved WABA | `akili.campaign.contact.attempted`, `akili.conversation.message.sent` | 240 ms | |
| 8 | `svc-conversation` | Outbound message written; conversation opened in `awaiting_customer`; 24-hour service window opens on delivery | `akili.conversation.conversation.created` | 96 ms | |
| 9 | — | 10:41. Nomsa replies: *"I paid on Friday at the branch, why am I getting this?"* | `akili.conversation.message.received` | 188 ms | Inbound after `awaiting_customer` creates a work-item trigger — but AI-first applies first |
| 10 | `svc-conversation` | **Links** the inbound to `campaign_contact` and to the outbound message, so campaign attribution survives into the conversation, the ticket and the analytics fact | `conversation.campaign_contact_id` | 94 ms | Without the link, the reply is an orphan inbound and the campaign's true cost — including the service cost of its own replies — is unmeasurable |
| 11 | `svc-language` / `svc-guardrail` | `en-ZA`, `tier_effective_text` **T1**. Input check clean; no compliance signal | — | 61 + 79 ms | |
| 12 | `svc-ai-orchestrator` | `ai_session` opened. **Disclosure re-delivered** on the inbound leg, because this is now an AI-led conversation | `akili.ai.session.started`, `akili.ai.disclosure.delivered` | 205 ms | Disclosure is per AI-led conversation, not per campaign |
| 13 | `svc-ai-orchestrator` → `svc-integration` | Intent `payment_already_made` (0.94). **Tier 1** tool `get_premium_ledger`: branch payment received Friday 16:52, allocated Monday 06:10 — **after** the debit-order retry and after the campaign list was built | `akili.ai.tool_call.executed` | 690 ms | The reminder was correct when the list was built and wrong by the time it arrived. This is the normal case, not an edge case |
| 14 | `svc-ai-orchestrator` | Grounded reply: payment confirmed, receipt reference, allocation date, policy in force, apology for the crossed message, and an offer to check the debit-order date | `akili.conversation.message.sent`, `akili.ai.turn.completed` (confidence 0.93) | 1.9 s | Output check confirms every claim traces to the tool result |
| 15 | `svc-campaign` | **Suppresses the remaining reminder sequence** for this policy immediately — the second and third attempts scheduled for the 29th and the 2nd are cancelled | `campaign_contact.state=resolved_inbound` | 110 ms | A campaign that keeps chasing a customer who has already answered is the most common and most damaging outbound failure |
| 16 | `svc-workflow` | Conversation↔ticket rules at close: `financial_impact` **false** (a ledger read, not a refund or Tier 3 call), `compliance_flag` false, `follow_up_required` false, `customer_requested_reference` false → **`no_ticket`**; WhatsApp channel default is conversation-only | `akili.workflow.rule.executed` | 390 ms | Had she said "your debit order date is wrong, change it", a Tier 2 write plus a follow-up commitment fires two predicates and a ticket is created |
| 17 | `svc-ai-orchestrator` / `svc-billing` | Resolution claimed, basis `customer_confirmed` + `tool_call_evidence`; T1 language so entailment corroboration is valid at T+7 | `akili.ai.resolution.claimed`, later `akili.billing.resolution.recorded` | — | |
| 18 | `svc-campaign` | Campaign closes. Report: 42,000 targeted, **38,914 sent**, 3,086 suppressed with the failing gate on every row, 2,411 replies (6.2%), 1,847 AI-resolved, 564 escalated, 71 opt-outs processed **before** any subsequent send | `akili.campaign.campaign.completed` | — | **Suppressions are reported, never hidden.** A campaign report that shows only sends is a report designed to conceal a compliance failure |

### (c) Sequence diagram

```mermaid
sequenceDiagram
    participant CM as svc-campaign
    participant WM as svc-wfm
    participant CF as svc-config
    participant CU as svc-customer
    participant CP as svc-compliance
    participant CH as gw-channel
    participant N as Nomsa (consent OK)
    participant J as Jacob (no evidence)
    participant CV as svc-conversation
    participant GR as svc-guardrail
    participant AO as svc-ai-orchestrator
    participant IG as svc-integration
    participant WF as svc-workflow
    participant BI as svc-billing

    CM->>WM: projected replies 6.2% -> staffing check
    WM-->>CM: forecast sufficient (else refuse to schedule)
    CM->>CF: template category decision
    CF-->>CM: utility (no offer, no cross-sell) - approved en-ZA/af-ZA
    Note over CM: guard chain evaluated PER RECORD AT SEND TIME
    CM->>CU: Nomsa - consent basis contract + evidence
    CM->>CP: DMASA + tenant + platform suppression lists
    CM->>CM: quiet hours 10:14 SAST OK; freq cap OK; budget OK
    CM->>CH: send utility template
    CH->>N: reminder (policy, amount, due date, reply instruction)
    CM->>CU: Jacob - consent record
    CU-->>CM: basis legitimate_interest, NO source/timestamp/evidence
    CM--xJ: GATE 2 FAIL -> delivery_state suppressed
    CM->>CM: message.suppressed (stage recorded, in campaign report)
    N->>CH: "I paid on Friday at the branch"
    CH->>CV: inbound -> link to campaign_contact + outbound msg
    CV->>GR: input check clean
    CV->>AO: open ai_session
    AO->>N: AI disclosure re-delivered
    AO->>IG: Tier 1 get_premium_ledger
    IG-->>AO: paid Fri 16:52, allocated Mon 06:10
    AO->>N: grounded confirmation + receipt + apology
    AO->>CM: suppress remaining reminder sequence
    AO->>WF: ticket rules -> no_ticket
    AO->>BI: Verified Resolution (digital)
    CM->>CM: campaign.completed (sent/suppressed/replies/opt-outs)
```

### (d) Decision points

| Ref | Evaluated | Against what | Branch taken | Alternative |
|---|---|---|---|---|
| **A** | **Utility or marketing?** Inputs: template body (policy number, amount, due date, reply instruction), presence of any offer, discount, cross-sell or promotional phrasing, declared category, Meta's category rules | `svc-config` template registry with declared-and-validated category; gate 4 vertical policy | **`utility`** | Adding one clause — *"and upgrade to our Family Plus plan for 10% off"* — reclassifies the body as **`marketing`**, with four consequences: cost rises to **5.0–17.9× the utility rate** (on 38,914 sends that is the difference between roughly $118 and $590–2,100); gate 2 now demands **`express_consent`** under POPIA rather than contract basis, which most of the list does not have; gate 3 applies the DMASA registry pre-emptively; and a native opt-out button becomes mandatory. **A marketing body submitted as utility is how WABAs get restricted**, so the category is declared and validated rather than chosen at send time |
| **B** | **May we send to Jacob?** Inputs: consent record basis `legitimate_interest`, source **null**, timestamp **null**, evidence **null**, POPIA jurisdiction, purpose class `payment_reminder` | Gate 2 of the outbound guard chain; POPIA prior-consent rule with penalties to **R10m** and up to **10 years' imprisonment** for repeat offenders | **Suppressed.** `delivery_state=suppressed`, failing stage recorded, visible in the campaign report, **no cost incurred** | Had the record carried a source, a timestamp and retained evidence, gate 2 would pass on contract basis for a servicing purpose. Had he been on the DMASA registry, gate 3 would have suppressed him regardless of consent — the registry is **pre-emptive**. Had it been 21:30 in Bloemfontein, gate 5 would have suppressed him for quiet hours; transactional categories may be configured to bypass, and **the bypass is audited** |
| **C** | Reply handling: AI or human? Inputs: language tier T1, channel AI-enabled, no compliance signal, intent `payment_already_made`, tool availability | Part VII §7.9.2 AI-first default; `ZALIFE` channel config | AI-first, resolved in one turn | Reply volume above the forecast → the campaign's own rate limit steps down (campaign bucket is strictly lower priority than conversational replies), so the campaign throttles itself rather than starving the service queue |

### (e) What the customer experienced

Nomsa got a WhatsApp message at 10:14 on a Tuesday from her insurer, in English, naming her policy, the amount and the date, and telling her to reply if she had already paid. She replied that she had. Nineteen seconds later she got a message telling her the payment had been found, when it was received at the branch, when it was allocated, that her policy was in force, and an apology for the crossed message. She was also asked whether she wanted her debit-order date moved to align with her pay date, which she did not, and she said so. **She received no further reminders**, because the sequence was cancelled the moment she answered.

Jacob received nothing, and will not know he was on the list. **Elapsed for Nomsa: 27 minutes from send to resolved, of which 19 seconds was ours.**

### (f) What the agent experienced

No human was involved in Nomsa's path. Across the campaign, 564 of 2,411 replies escalated — those agents received the standard handover package with one campaign-specific addition: the outbound message that provoked the reply, verbatim, with its template version and send timestamp. An agent handling a reply to a message they cannot see is guessing.

### (g) Data footprint

| Entity | Owner | Retention class | Jurisdiction |
|---|---|---|---|
| `campaign`, hashed approved list | `svc-campaign` | `R-OP`; approval record `R-REG-24M` | `za-1` |
| `campaign_contact` × 42,000 (incl. 3,086 with `suppressed` + failing stage) | `svc-campaign` | `R-OP` | `za-1` |
| `message_template` v3 (per-locale approval state, declared category) | `svc-config` | `R-CFG` | `za-1` |
| `conversation`, `session`, `message` × 6 (Nomsa) | `svc-conversation` | `R-OP` | `za-1` |
| **Suppression evidence** (Jacob): failing gate, consent record snapshot, decision timestamp | `svc-campaign` / `svc-compliance` | **`R-REG-24M`** — this is the artefact produced in a POPIA enquiry | `za-1` |
| `consent_record` reads × 42,000 | `svc-customer` | `R-REG-24M` | `za-1` |
| Frequency-cap counters (Valkey) + Postgres ledger for audit | `svc-campaign` | `R-EPH` / `R-LOG-12M` | `za-1` |
| `ai_session`, `ai_turn` × 2, `ai_tool_call` × 1 | `svc-ai-orchestrator` | `R-MIN` / `R-OP` | `za-1` |
| `disclosure_record` (re-delivered on the inbound leg) | `svc-compliance` | `R-REG-24M` | `za-1` |
| Opt-outs × 71 — **sticky to the identity, outside profile deletion** | `svc-customer` | retained as a legitimate-interest record of a refusal | `za-1` |
| `resolution_ledger` × 1,847 | `svc-billing` | `R-FIN-7Y` | `za-1` |
| **`ticket`** for Nomsa | — | **not created** | — |

The opt-out row is the one worth reading twice. Suppression is sticky to the **identity**, not the profile: it survives merge, unmerge and profile deletion, held in a list deliberately outside normal profile-deletion scope. It is the only way to honour a DND or DMASA registration after a profile is erased, and it propagates within seconds via `akili.customer.consent.changed`.

### (h) Billing consequence

**Nomsa: a Verified Resolution — digital.** Basis `customer_confirmed` corroborated by `tool_call_evidence`. **Jacob: nothing.** A suppressed contact is not metered, not billed and not counted in any denominator.

| Line | Quantity | Unit | Amount |
|---|---|---|---|
| AI Agent Digital — Verified Resolution | 1 | $0.15 list (Growth) | $0.150 |
| WhatsApp **utility** template send | 1 | Meta ZA utility rate × 1.20 | ≈ $0.0036 |
| WhatsApp **service** messages (inbound + replies inside the window) | 5 | free, matching Meta; **no platform per-message fee** | $0.000 |
| Suppressed contact (Jacob) | 1 | not metered | $0.000 |
| **Campaign-level, 38,914 sends + 1,847 verified resolutions** | | | ≈ **$140 template + $277 resolutions = $417** |

**Cost to serve.** Part XX §20.11.3 gives South African WhatsApp at 75% containment: **$0.0697 per verified resolution** (12 messages at $0.003035). Nomsa's exchange was 6 messages, so ≈ **$0.038**. **Margin: $0.150 + $0.0006 template margin against $0.038 — 75%.**

Note the shape against J1: the same channel class, the same T1 language, the same single-turn Tier 1 resolution, and **four times the cost** — because WhatsApp charges per conversation and Messenger and web chat do not. Channel choice is a margin decision, and it is why the WhatsApp per-message platform fee is **zero** on our side: Twilio's $0.005/message is 75% of Meta's own Nigerian utility rate of $0.0067, and replicating that would move this journey from 75% margin to loss.

**The suppression has a cost consequence too, and it is positive.** 3,086 suppressed contacts is roughly $11 of template spend not incurred and, far more importantly, a POPIA exposure not created. The correct way to read a 7.3% suppression rate is not "we lost 7.3% of reach" but "the tenant's consent hygiene is 92.7% and here is the list of records to fix" — which `svc-campaign` produces as a remediation export.

### (i) What would have gone wrong

| Failure | Likelihood | What the platform does instead |
|---|---|---|
| **Consent evaluated at list-build time rather than send time** | High — it is the intuitive implementation and it is wrong | Gate 2 runs **per record at send time**. Consent state changes between build and dial: opt-outs arrive, DMASA registrations refresh, vulnerability markers land. Evaluating at build time is a defect, and on a four-hour 42,000-record window it means sending to people who opted out during the window. An in-progress send is never cut off mid-delivery, but the next record is always re-evaluated |
| **Category mis-declaration — marketing sent as utility** | Moderate, and it is usually a marketing team's optimism rather than malice | Category is declared on the template and **validated at approval**, and content policy at gate 9 re-checks the rendered body for promotional claims and missing mandatory disclosures. The consequence of getting it wrong is not a fine, it is a **WABA restriction** — the number stops working for every purpose, including service, which takes the tenant's primary channel offline. That asymmetry is why the guard is a hard gate rather than a warning |
| **Reply volume overwhelming the floor** | High on any campaign above ~20,000 recipients | Three independent brakes: the pre-schedule capacity check against `svc-wfm` forecast staffing, which refuses to schedule without an audited override; a ramped token-bucket send rate so a large send does not exhaust the number's quality budget in five minutes; and the campaign rate-limit bucket sitting **strictly below** conversational replies, so under load the campaign starves and the service queue does not. The failure this prevents is the one where a marketing send takes the service line down on the same day |

---

## C.9 Cross-journey service coverage

Rows are the 37 services of Part 0 §0.5, in §0.5 order. A mark means the service performed a named action in that journey's trace, not that it exists somewhere in the call graph.

| Service | J1 | J2 | J3 | J4 | J5 | J6 | J7 | J8 |
|---|---|---|---|---|---|---|---|---|
| `api-gateway` | ● | | ● | | | | | |
| `svc-realtime` | | ● | ● | ● | ● | | ● | |
| `gw-channel` | ● | | | | ● | ● | | ● |
| `gw-voice` | | | ● | ● | | | ● | |
| `svc-telephony` | | | | ● | | | ● | |
| `svc-conversation` | ● | ● | ● | ● | ● | ● | ● | ● |
| `svc-email` | | ● | | | | | | |
| `svc-recording` | | | ● | ● | | | ● | |
| `svc-transcript` | | | ● | ● | | | ● | |
| `svc-campaign` | | ● | ● | | | | | ● |
| `svc-routing` | | ● | ● | ● | ● | ● | ● | |
| `svc-presence` | | ● | ● | ● | ● | ● | ● | |
| `svc-workflow` | ● | ● | ● | | ● | | ● | ● |
| `svc-sla` | | ● | ● | ● | ● | | ● | |
| `svc-customer` | ● | ● | ● | ● | ● | ● | ● | ● |
| `svc-ticket` | | ● | ● | ● | ● | ● | ● | |
| `svc-knowledge` | ● | | ● | | | ● | ● | |
| `gw-llm` | ● | ● | | ● | ○ | ○ | | ● |
| `svc-ai-orchestrator` | ● | ● | | ● | ● | ● | | ● |
| `svc-rag` | ● | | | | | | ● | |
| `svc-speech` | | | ● | ● | | ● | | |
| `svc-language` | ● | ● | | ● | ● | ● | | ● |
| `svc-guardrail` | ● | ● | | ● | ● | | | ● |
| `svc-agent-assist` | | ● | ● | ● | | | | |
| `svc-aiops` | ● | ● | | ● | | | | |
| `svc-wfm` | | | ● | | ● | ● | ● | ● |
| `svc-qa` | ● | ● | ● | ● | ● | | ● | |
| `svc-gamification` | | ● | ● | | | | | |
| `svc-analytics` | | ● | ● | | | ● | ● | ● |
| `job-ingest` | ● | ● | ● | | | | | |
| `svc-identity` | | | ● | | | | ● | |
| `svc-config` | ● | ● | ● | ● | ● | ● | ● | ● |
| `svc-audit` | ● | ● | ● | ● | ● | | ● | |
| `svc-billing` | ● | ● | ● | ● | ● | ● | ● | ● |
| `svc-notify` | | ● | ● | | | | | |
| `svc-integration` | ● | ● | ● | ● | | ● | ● | ● |
| `svc-compliance` | ● | | | ● | ● | | ● | ● |

● performed a named action · ○ named by its **deliberate absence** (`gw-llm` is never invoked in J5 and J6 — that non-call is the architectural point)

The five apps also appear: `widget-web` (J3), `web-agent` (J2, J3, J4, J5, J6, J7), `web-supervisor` (J1 — the supervisor able to seize a live AI conversation), `web-admin` (J5 compliance-defect surfacing, J8 campaign scheduling refusal), `web-portal` (J2).

**Every one of the 37 services appears in at least one journey.** That is a weaker statement than it looks, so here is the honest reading of the thin rows — each of which is itself a finding.

| Service | Appearances | Assessment |
|---|---|---|
| `svc-gamification` | 2 (J2, J3), never load-bearing | The thinnest row in the inventory. In both journeys it writes a points ledger entry *after* the outcome is already decided; no journey's behaviour changes because of it. That is defensible for a retention feature, but it means gamification has **no traced interaction with the AI path at all** — see gap G11 |
| `svc-rag` | 2 (J1, J7) | Thin only because six journeys either escalated before retrieval or were T4/interrupted. Retrieval is on the critical path of the highest-margin journey, which is the right place to be |
| `svc-identity` | 2 (J3, J7) | Correctly invisible: it is fronted by `api-gateway` introspection on every request. It appears explicitly only where identity *is* the subject — a widget token and a BPO isolation boundary |
| `job-ingest` | 3 | Appears wherever analytics are traced to completion; the other five journeys end before the T+1 analytics loop. Not a gap, a scoping artefact of the traces |
| `svc-notify` | 2, and **only for internal notification** | Correct per §0.5 — but it exposes gap G7: no journey could use `svc-notify` for a customer-facing send, and `svc-campaign` (the service that legitimately owns proactive customer sends) is a **V1** service. At MVP, customer-facing OTP and resolution notifications have no owner |
| `api-gateway` | 2 explicit | Every HTTP path in every journey traverses it; it is named only where its behaviour is decision-bearing (widget origin allow-list, webhook signature) |

---

## C.10 Ticketing as the connective layer

The eight journeys were chosen partly to test one claim: that ticketing is not a module bolted beside the conversation engine but the tissue that binds seven other domains. The traces support it, and the specific mechanisms are worth extracting.

**1. Ticketing is what makes a conversation survive its channel.** In J3 the conversation was a 6-minute-41-second WebRTC call; the *work* took six days and involved an assessor who was never on the call. In J2 the conversation was one inbound email; the work spanned a weekend, a third-party bank and a supervisor approval. In neither case can the conversation carry the obligation, because a conversation is bounded by a session and an obligation is not. The ticket is the only entity in the model whose lifetime is the lifetime of the customer's problem. Every other candidate — conversation, session, call, work item, AI session — is bounded by something shorter.

**2. Ticketing is where the SLA attaches, and the SLA is the product.** `svc-sla` has no concept of a conversation. It instantiates against a ticket (J2, J3, J4, J5, J7) because a policy needs a subject with a status, an owner, a category and a pause history. J7 makes the point sharpest: the same physical queue on the same Nairobi floor ran `pennine_80_20` on Europe/London and `meru_90_30_24x7` on Africa/Nairobi simultaneously, and the mechanism that kept them apart was the per-organization SLA policy selected **at ticket creation**. Remove ticketing and the SLA engine has nothing to bind to; a per-conversation SLA can express first-response time and nothing else, which is 10% of what a BPO contract specifies.

**3. Ticketing is the compliance artefact, which is why one predicate is non-overridable.** J5's ticket was created automatically and a tenant may not configure it away. The reason is not tidiness: the ticket carries the three-artefact evidence set — detection record, action record, evaluation record — that a regulator asks for. A conversation transcript proves what was said; only a ticket with required fields and a scheduled follow-up proves that the organisation *identified*, *acted* and *evaluated*. J4 is the same shape for a gambling-regulated withdrawal hold at `R-REG-24M`, and J8's suppression evidence is the same idea applied to an outbound decision.

**4. Ticketing is the join key that makes analytics reconcile.** `fact_interaction`, `ticket_event_fact`, `sla_fact`, `quality_fact` and `usage_fact` all carry the ticket reference where one exists. In J3 the drill-through from "excess disputes, 11 this quarter" to the individual cases to the individual recordings works because one entity spans all three grains. `svc-analytics` commits to **zero reconciliation variance** against OLTP and against the Resolution Ledger; that commitment is only satisfiable because there is a single durable entity to reconcile against. A separate ticketing system means reconciling two databases by timestamp and customer name, which fails on the first merged customer profile.

**5. Ticketing is how QA gets its sample and its evidence.** Every exception, targeted and risk-based sampling trigger in Part X is a ticket-domain or SLA-domain event: reopened within 72 h, `akili.sla.breach.occurred`, escalated, transfer chain ≥ 2, compliance flag, low CSAT. J2's evaluation was drawn because the ticket carried a Tier 3 approval and a high-value custom field. J4's drew two evaluations — the human agent's and the AI agent version's — against the same ticket. Without the ticket, QA samples on channel and duration, which is how you get an evaluator watching short calls because they are convenient.

**6. Ticketing is the demand signal for WFM and for knowledge.** J3's ticket cluster triggered `svc-knowledge` gap detection: eleven similar tickets in six weeks and no published article. J6's ticket carried `required_language=nd`, which is what let `svc-wfm` observe that a T4 language had no scheduled shift coverage. Deferred work is the only workload WFM can shift in time, and it can only see it if it is a ticket with an SLA and a queue.

**7. Ticketing is where the Resolution Ledger's rules bite.** Merge voids source claims so a merge cannot double-bill. Reopen inside T+7 voids the original claim. Both rules are ticket-lifecycle rules that determine an invoice line. A separate ticketing system means the billing system learns about merges and reopens by webhook, asynchronously, after the invoice has run.

**What breaks if ticketing is a separate system.** Concretely, from these journeys: J3's mid-call ticket loses the `call_id` and the live transcript reference, so the assessor gets a paraphrase; J2's SLA is set by hand from a policy someone remembers; J5's three compliance artefacts live in a system with no link to the guardrail event that caused them, so the audit trail is assembled by hand under enquiry pressure; J7's per-organization SLA and custom schema become the other vendor's data model, and the isolation guarantee is only as good as their RLS; J6's language requirement never reaches WFM; J4's reopen never voids the resolution claim, so we bill for a withdrawal that came back. And the customer-facing consequence, which is the one that shows up in CSAT: the agent switches systems, and the second system does not know who the customer is.

This is why Annex A §A.1 states that ticketing bolted on late is not a delayed feature but a different architecture. The traces above are what that sentence means in practice.

---

## C.11 Gaps found

Tracing eight journeys surfaced fourteen places where the blueprint does not yet specify something a journey needed. These are the most valuable output of the exercise and are stated without mitigation. Each is ranked by whether it blocks an MVP journey, and each needs an ADR or a downstream correction.

| # | Gap | Where it bit | Severity | Required resolution |
|---|---|---|---|---|
| **G1** | **`svc-campaign` versus `svc-workflow` ownership of outbound.** §0.5 assigns campaign definition, contact lists, pacing, dialler modes, AMD and consent/quiet-hour gating to `svc-campaign`. Part VI §6.7.2 assigns campaign definition, the pacing engine and outcome/retry scheduling to `svc-workflow`. Both cannot own it — "one domain, one owner, one store" (§0.2.3) | J8 steps 1, 4, 15, 18 | **Blocking** for any outbound sprint | ADR fixing `svc-campaign` as owner and reducing `svc-workflow` to the trigger surface; correct Part VI §6.7.2 |
| **G2** | **Ticket status event name collision.** §0.7 publishes `akili.ticket.ticket.status_changed`; Annex A §A.21.4 publishes `akili.ticket.ticket.status_changed`. Both are four-segment and legal; they are different subjects. Every consumer that subscribes to one misses the other | J2 step 23, J3 step 26, J4 step 25 — the status transition is emitted in all three | **Blocking** — a silent consumer miss | ADR choosing one. Recommend `akili.ticket.ticket.status_changed` (`status` is a genuine entity with its own history) and superseding the §0.7 row |
| **G3** | **T4 language-detection accuracy is unspecified.** §0.11 commits `svc-language` to > 97% detection accuracy **on languages ≥ T2**. The entire §0.9 T4 enforcement rule — the rule whose violation is "a defect, not a degradation" — depends on detecting T4 languages, for which no accuracy target exists. J6 detected isiNdebele at 0.71 with isiZulu as the runner-up | J6 step 4 | **High** — the enforcement rule is unfalsifiable without it | Declare a T4 detection objective (recall on the T4 set, and a false-negative budget), and specify the Nguni-family and Sotho-family confusion matrices as a named test surface |
| **G4** | **Guardrail latency budget collision on the voice path.** §0.11 gives `svc-guardrail` an inline check p95 of 120 ms and a 400 ms fail-closed timeout. §6.5.6's TTFAB budget allocates **40 ms p50 / 110 ms p95 to guardrail *plus* orchestrator pre-flight combined.** A guardrail meeting its own SLO exactly already exceeds the combined allowance, and J4 observed 61/138 ms against a 40/110 budget | J4 TTFAB table | **High** — the published TTFAB SLO is derived from a budget that cannot be met | Either re-cut the voice budget (taking the slack from the 150 ms end-of-turn term) or specify a distinct, tighter guardrail SLO for the voice path. The p95 headroom in J4 was **2 ms**, so this is not academic |
| **G5** | **The curated phrase bank has no owning service.** §0.9, §6.6.5 and the J5 vulnerability protocol all require human-authored, versioned, per-language, per-protocol phrase banks — text for digital, **recorded audio** for T4 voice. No service in §0.5 owns them. `svc-knowledge` is article-shaped, `svc-config` is definition-shaped, `svc-speech` serves models | J5 step 8, J6 steps 6 and 10 | **High** — required for MVP T4 handling and for every compliance protocol | ADR assigning ownership. Recommend `svc-knowledge` for the content with a distinct `phrase_bank` entity type, referenced by `svc-config` protocol definitions, with recorded-audio objects in R2 and per-locale approval state |
| **G6** | **No canonical event for "a required skill or language has no scheduled coverage."** §0.7 offers `akili.wfm.forecast.published` and `akili.wfm.adherence.breached`; neither expresses the alert §6.6.5 step 5 and Part VIII §8.5.5 both require | J6 step 16, J5's certified-agent coverage | Medium | Add `akili.wfm.coverage.gapped` (or similar) to the registry with skill, language, queue, shift and horizon |
| **G7** | **Customer-facing transactional sends have no MVP owner.** `svc-notify` is explicitly "scoped to internal per-user notification" (§0.5). `svc-campaign` owns proactive customer sends but is a **V1** service. J1 needed an OTP delivered to a customer at MVP; J2 and J3 needed resolution notifications | J1 step 14, J2 step 24, J3 step 27 | **Blocking** at MVP | Either bring a minimal transactional-send capability of `svc-campaign` forward to MVP, or widen `svc-notify`'s scope explicitly and rename its charter. The current wording leaves an MVP journey with no owner |
| **G8** | **Cross-organization identity within one BPO tenant is unspecified.** RLS on `organization_id` implies a person who is a customer of two end-clients is **two** `customer` rows with no link. §7.7 identity resolution says nothing about the organisation boundary, and rule 2 ("verified `msisdn` exact match", confidence 0.99) would match across it if the predicate were omitted | J7 step 3 | **High** — a wrong answer here is either a data-isolation breach or a broken Customer 360 | ADR stating that identity resolution is scoped to `(tenant_id, organization_id)` by default, that cross-organization linking requires an explicit entitlement and a documented lawful basis (each organization is frequently a separate controller), and that the merge queue never surfaces cross-organization candidates without it |
| **G9** | **The Resolution Ledger's lifecycle has no canonical events.** §0.7 has `akili.ai.resolution.claimed` and `akili.billing.resolution.recorded`. Part XXI §21.5 requires a provisional→final transition at T+7, a `verified`/`contained`/`assisted` classification, and `challenged`/`upheld`/`credited`/`vetoed` dispute states — and §21.5.2 **promises customers a webhook so they can shadow-count in real time** | J1 steps 21/26, J4 step 31, J8 step 17 | **High** — a contractual commitment with no event to deliver it | Add `akili.billing.resolution.classified`, `.finalised`, `.disputed`, `.credited`. Note that Annex A already publishes `akili.ticket.resolution.claimed` / `.verified` / `.disputed` in the *ticket* domain, which overlaps the billing domain — the boundary needs stating |
| **G10** | **§0.8 still has no `sms` or `ussd` work-item type.** Flagged in Part VII §7.9.3 with an ADR requested; the ADR has not landed. J8's SMS fallback and every USSD journey are unrepresentable | J8 step 1 (SMS fallback), all USSD traffic | **Blocking** for USSD, cosmetic for SMS | Land the ADR extending the enum. §0.8's own prose already argues for `ussd` as a first-class type at `concurrency_cost` 1.00, so the enum simply has not caught up with the reasoning above it |
| **G11** | **No event records the conversation↔ticket decision itself.** J1 and J8 produced `no_ticket`. That decision is visible only as a `workflow_execution` row. Consequently "deliberately no ticket" and "a ticket that should have been created and was not" are **indistinguishable in analytics**, which makes the rules engine untunable and the containment story unauditable | J1 step 22, J8 step 16 | Medium, and it undermines a headline claim | Add `akili.ticket.decision.evaluated` carrying the outcome, the matched predicate (or none), the rule-set version and the conversation reference |
| **G12** | **Quiet-hours asymmetry between voice and messaging.** Part VII §7.11.1 gate 5 defaults messaging to 08:00–20:00 recipient-local with no weekday/weekend distinction. Part VI §6.7.3 defaults voice to 08:00–20:00 weekdays, 09:00–17:00 Saturday, no Sunday, no public holidays. The same tenant in the same jurisdiction therefore has two different permitted windows depending on channel | J8 step 5 | Medium | Unify on a single per-jurisdiction contactability calendar in `svc-config`, consumed by both, with channel-specific overrides declared rather than implicit |
| **G13** | **SLA clock behaviour during AI handling is unspecified.** Does first-response time include the AI's turns? J2's AI produced an acknowledgement in 4 seconds and a human replied in 27 minutes. If the AI's acknowledgement satisfies first response, every tenant's first-response metric becomes meaningless overnight; if it does not, the AI's contribution is invisible | J2 steps 10/18, J4 step 26 | Medium, and commercially sensitive | Specify explicitly: AI turns do **not** satisfy a human-response SLA, and a separate `ai_first_response` measure exists. State it in Annex A §A.11 rather than leaving it to implementation |
| **G14** | **`svc-gamification` has no defined relationship to the AI path.** No journey's behaviour depended on it. Two questions are unanswered: how is a human credited for a contact the AI pre-handled (shorter AHT, partial credit?), and is an AI agent version ranked on the same leaderboards it influences? Both are perverse-incentive surfaces, and §0.5 lists "guardrails against perverse incentives" as the service's own responsibility | J2 step 27, J3 step 30 | Low, but it is a designed-in incentive risk | Specify AI-assisted attribution rules in Part X, and prohibit AI-agent entries on human leaderboards |

**Two further observations that are not gaps but are worth recording.**

First, the journeys confirmed that **`svc-guardrail` and `svc-audit` failing closed is load-bearing and correctly scoped.** J1 accepted a $0.15 revenue loss to a guardrail timeout; J2's Tier 3 reversal was refusable on an audit write; J5 depended entirely on a pre-generation check. In none of the eight did the fail-closed rule prevent a customer reaching a human, which is the property §0.11's blocking/spooling split exists to guarantee.

Second, **the per-modality language tier model earned its complexity twice** — once in J4, where `en-NG` at voice-T2 selected Azure STT and a compensating `en-ZA` voice, and once in J6, where Swahili's T1 text and T4 voice produced two entirely different architectures for the same intent. A single per-language tier would have collapsed both into a wrong answer. That is the strongest positive finding in this annex.
