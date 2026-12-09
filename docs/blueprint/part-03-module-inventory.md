# PART III — COMPLETE MODULE INVENTORY

**Status:** Reference document. Conforms to Part 0 v1.2. Service names, event names, language tiers, SLOs and the work-item model are taken from Part 0 and are not restated or varied here.
**Purpose:** One structured entry per module, so that scope, ownership, dependency order and delivery stage are unambiguous before a line of code is written.
**Relationship to Part 0:** A module is a *product* unit — what a customer buys, configures or is trained on. A service is a *deployment* unit. The mapping is many-to-many and §3.5 proves it is total in both directions.

---

## 3.1 How to read an entry

Every module below carries the same eleven fields. The prose fields answer "what" and "why"; the table answers everything else.

| Field | What it must contain |
|---|---|
| **What it does** | Two to three sentences. Functional, not aspirational. |
| **Why it exists** | The business reason it cannot be omitted. If a module cannot answer this in one sentence it is a feature, not a module. |
| **Depends on** | Named services and modules whose absence makes this module non-functional. |
| **Depended on by** | Named services and modules that break or degrade without it. |
| **APIs exposed** | The externally-callable surface, by resource group. Every one is an OpenAPI 3.1 document in `packages/contracts`. |
| **Events emitted / consumed** | Canonical `akili.<domain>.<entity>.<action>` names per §0.7. Four segments, past tense, no exceptions. |
| **Data owned** | The tables and objects this module's services are the sole writer of, per §0.2.3. |
| **Testing** | The specific test classes that constitute proof, beyond the universal §0.13 baseline (unit ≥80%, contract tests, RLS isolation test, integration against real Postgres/NATS/Valkey/ClickHouse). |
| **Scaling and limit** | The scaling axis, and the named ceiling at which the design must change. A module without a stated limit has not been thought about. |
| **Owning services** | From §0.5. Exactly one service is the *system of record*; others are participants. |
| **Stage** | MVP / V1 / V2 / Enterprise. |
| **Build–buy–integrate** | See key below. Cross-references Part XIV. |

### 3.1.1 Delivery stage definitions

| Stage | Meaning | Horizon |
|---|---|---|
| **MVP** | Required before the first paying tenant. If it is absent the product cannot be sold or cannot be operated safely. | Months 0–12 |
| **V1** | Required before the first enterprise or BPO tenant, and before the `ke-1` / `ng-1` satellites publish a TTFAB SLO. | Months 12–24 |
| **V2** | Depth and scale. Deferred deliberately; its absence costs deals but does not break the platform. | Months 24–36 |
| **Enterprise** | Contract-triggered. Built when a signed contract pays for it, priced as a distinct SKU, never speculatively. | On demand |

Where a module spans stages the entry states the MVP subset explicitly. "MVP" never means "complete".

### 3.1.2 Build–buy–integrate key

| Code | Meaning |
|---|---|
| **BUILD (wedge)** | On the §0.2.7 wedge list: channel ownership, carrier abstraction, African language capability, the routing engine, the ticket/SLA engine, AI-native workforce planning, the AI governance loop. Never outsourced, never rented, never a partner integration. |
| **BUILD** | Built because no third party delivers it inside our unit-cost budget, residency constraints or contract-first discipline — but not itself a differentiator. |
| **BUY** | Consumed from a commercial vendor through a port with at least two implementations. Vendor lock-in is a design defect. |
| **OSS-SELFHOST** | Open source, operated by us, chosen for residency and unit cost per ADR-001. |
| **INTEGRATE** | The customer's existing system, federated rather than replaced. |

Most modules are mixed. Where they are, the classification names the dominant treatment and the entry says what the exception is.

---

## 3.2 The twenty-five modules of the source brief

### M01 — Omnichannel Contact Management

**What it does.** Terminates every inbound and outbound digital channel — web chat, WhatsApp, SMS, USSD, email, Facebook, Instagram, X, Telegram, in-app — and normalises each to one canonical message envelope with a stable conversation thread, participant set, delivery state and read receipt semantics. Hosts channel connectors through the Connector SDK, so a new channel is a connector plus a work-item `type`, not a core change. Enforces channel-level policy guards, including the hard WhatsApp gambling guard.

**Why it exists.** Channel ownership is D3 — the single biggest architectural divergence from the closest observable competitor, which rents its entire ingestion layer and thereby caps its channel coverage, its residency and its gross margin simultaneously.

| | |
|---|---|
| **Depends on** | `svc-identity`, `svc-config` (channel definitions, templates), `svc-customer` (identity resolution), `svc-compliance` (residency and consent policy), `svc-realtime` (client fan-out) |
| **Depended on by** | M02, M04, M05, M06, M26, M28, M35, M37 — and every AI and routing path. Nothing customer-facing works without it |
| **APIs exposed** | `/channels`, `/conversations`, `/messages`, `/attachments`, `/templates`, `/connectors`, `/webhooks/inbound/{connector}` |
| **Events emitted** | `akili.conversation.conversation.created`, `akili.conversation.message.received`, `akili.conversation.message.sent`, `akili.conversation.message.delivered`, `akili.conversation.message.failed`, `akili.conversation.message.suppressed`, `akili.conversation.session.started`, `akili.conversation.session.expiring`, `akili.conversation.session.expired`, `akili.conversation.conversation.closed` |
| **Events consumed** | `akili.config.channel.updated`, `akili.config.template.approved`, `akili.customer.consent.changed`, `akili.compliance.policy.published` |
| **Data owned** | `channel`, `channel_credential`, `connector_registration`, `conversation`, `message`, `message_delivery`, `attachment`, `session` (`message` time-partitioned per §0.3) |
| **Testing** | Connector conformance suite per channel (ordering, idempotency, retry, media, encoding); provider-sandbox integration tests; envelope round-trip property tests; 24-hour retry replay test; policy-guard tests asserting a gambling marketing template on an African WABA is rejected before dispatch |
| **Scaling and limit** | Horizontal per connector on NATS consumer groups; `message` partitioned monthly. Limit: a single tenant exceeding ~2,000 inbound messages/second on one connector saturates provider rate limits before it saturates us — the ceiling is the provider's, and the design response is per-tenant connector sharding with dedicated WABA numbers |
| **Owning services** | `gw-channel` (system of record for the envelope), `svc-conversation` (system of record for the thread), `svc-email`, `widget-web`, `svc-realtime` |
| **Stage** | **MVP** (web chat, WhatsApp, email, SMS) → V1 (USSD, social, outbound proactive) → V2 (Telegram, Apple/Google business messaging, RCS) |
| **Build–buy–integrate** | **BUILD (wedge)**. Channel *transport* is BUY (Meta Cloud API direct or 360dialog at €49/number flat rather than Twilio's $0.005/message, which is 75% of Meta's own Nigerian utility rate) |

### M02 — AI Text Agent

**What it does.** Runs an autonomous conversational agent on digital channels: session lifecycle, planning, typed tool calling, memory, confidence scoring and the handover decision. Grounds every factual claim in a tool result or a cited knowledge chunk, applies the tool risk tiers, and emits a confidence score with a declared basis on every turn.

**Why it exists.** It is the wedge SKU (Part XXI §21.10.1) and the primary revenue line: verified digital resolutions at $0.15 against Intercom Fin's $0.99 and Sierra's ~$1.50.

| | |
|---|---|
| **Depends on** | `gw-llm`, `svc-rag`, `svc-guardrail`, `svc-language`, `svc-aiops` (pinned prompt versions), `svc-knowledge`, `svc-conversation`, `svc-customer`, `svc-integration` (tools), `svc-routing` (handover) |
| **Depended on by** | M06 (creates work items on handover), M07, M21/M41 (resolution claims), M12 (AI evaluation), M14, M27 |
| **APIs exposed** | `/ai/sessions`, `/ai/turns`, `/ai/agents`, `/ai/tools`, `/ai/handover`, `/ai/confidence-policies` |
| **Events emitted** | `akili.ai.session.started`, `akili.ai.turn.completed`, `akili.ai.tool_call.executed`, `akili.ai.confidence.below_threshold`, `akili.ai.handover.requested`, `akili.ai.resolution.claimed`, `akili.ai.disclosure.delivered`, `akili.ai.summary.generated`, `akili.ai.session.ended` |
| **Events consumed** | `akili.conversation.message.received`, `akili.ai.guardrail.triggered`, `akili.compliance.signal.detected`, `akili.speech.language.switched`, `akili.config.version.published` |
| **Data owned** | `ai_agent`, `ai_session`, `ai_turn`, `ai_tool_call`, `ai_memory`, `handover_context` (`ai_turn` and `ai_tool_call` time-partitioned) |
| **Testing** | Golden-dataset eval suites per intent per language in `evals/`; hallucination rate < 2% and correct-escalation rate > 95% as release gates; adversarial prompt-injection suite; tool-tier authorisation tests asserting Tier 4 is unreachable under every tenant configuration; T4-language enforcement test asserting no resolution attempt occurs |
| **Scaling and limit** | Horizontal, stateless per turn with session state in Valkey. Limit: provider concurrency and per-tenant token budget, not our compute — `gw-llm` degrades to a cheaper model tier before failing |
| **Owning services** | `svc-ai-orchestrator` (system of record), `gw-llm`, `svc-rag`, `svc-guardrail` |
| **Stage** | **MVP** |
| **Build–buy–integrate** | **BUILD**, on plain provider SDKs plus Pydantic models. Explicitly **not** LangChain/LangGraph (§0.4): framework abstraction churn is a direct threat to versioned, auditable, deterministic behaviour. Models are **BUY** behind `gw-llm` |

### M03 — AI Voice Agent

**What it does.** The same orchestrator on the voice media path: barge-in and turn detection, streaming STT, incremental generation, streaming TTS, DTMF handling, warm transfer to a human with context, and recording/masking coordination. Runs on LiveKit Agents in-region so that TTFAB stays inside its budget.

**Why it exists.** Voice remains the dominant channel in African contact centres, and it is the highest-value resolution ($0.35 against $0.15 digital). It is also the module where D5 is either honoured or breached.

| | |
|---|---|
| **Depends on** | M02, `svc-speech`, `gw-voice`, `svc-telephony`, `svc-recording`, `svc-transcript`, `svc-language` (effective **voice** tier), `gw-llm` |
| **Depended on by** | M06, M12, M31, M34, M41 |
| **APIs exposed** | `/ai/voice/sessions`, `/ai/voice/barge-policies`, `/ai/voice/turn-detection`, `/ai/voice/transfer` |
| **Events emitted** | `akili.ai.session.started`, `akili.ai.turn.completed`, `akili.ai.disclosure.delivered`, `akili.voice.barge.started`, `akili.ai.handover.requested`, `akili.speech.marking.applied` |
| **Events consumed** | `akili.voice.call.answered`, `akili.speech.transcript.partial`, `akili.speech.confidence.below_threshold`, `akili.speech.provider.degraded`, `akili.voice.dtmf.masked` |
| **Data owned** | `voice_ai_session`, `turn_timing_record`, `barge_event` (no separate transcript store — `svc-transcript` owns that) |
| **Testing** | Synthetic-caller harness with recorded African-accented audio per locale; TTFAB budget assertion per component (STT, LLM, TTS, network) with a failing build above p95 1,500 ms; barge-in latency tests at the 300 ms floor as well as the 800 ms ceiling; degraded-provider failover tests; test asserting a T4-effective-voice language never reaches synthesis |
| **Scaling and limit** | One agent process per concurrent call, GPU-backed STT/TTS in-region. Limit: **GPU capacity in the satellite**, not CPU. A GPU-less satellite is not a satellite; it is a media relay, and it fails D5 by construction |
| **Owning services** | `svc-ai-orchestrator`, `svc-speech`, `gw-voice` |
| **Stage** | **V1** (a deliberate deferral: voice is only sellable where a cell or satellite publishes a TTFAB SLO, and only in T1/T2 effective-voice languages) |
| **Build–buy–integrate** | **BUILD** on **OSS-SELFHOST** LiveKit Agents. Vapi/Retell/Bland are pre-MVP validation only — $0.05–0.31/min platform fees on top of telephony destroy D1's economics and none solves African language coverage (§0.4) |

### M04 — AI Email Agent

**What it does.** Handles asynchronous email threads end-to-end: MIME parsing, thread reconstruction, quote and signature stripping, attachment extraction and classification, intent detection, drafted or autonomous reply, and case creation where the request cannot be closed in the thread. Applies a distinct confidence policy because email allows deliberation that voice does not.

**Why it exists.** Email is the dominant channel for insurance, banking back-office and B2B support, is the cheapest channel to automate, and is where the longest-lived cases originate. Amazon Connect charges **$0.080 per email** — the highest per-unit rate in its price list — which is the size of the opportunity.

| | |
|---|---|
| **Depends on** | `svc-email`, M02, `svc-rag`, `svc-ticket`, `svc-guardrail`, `svc-customer` |
| **Depended on by** | M07, M14, M41 |
| **APIs exposed** | `/email/mailboxes`, `/email/threads`, `/email/drafts`, `/email/routing-rules`, `/email/dmarc-reports` |
| **Events emitted** | `akili.email.message.ingested`, `akili.email.thread.matched`, `akili.conversation.message.sent`, `akili.ai.resolution.claimed` |
| **Events consumed** | `akili.conversation.message.received`, `akili.ticket.ticket.created`, `akili.customer.profile.merged` |
| **Data owned** | `mailbox`, `email_message`, `mime_part`, `thread_link`, `bounce_record`, `dmarc_result` |
| **Testing** | Corpus-based thread-reconstruction tests across Outlook, Gmail, Zimbra and mobile client quoting styles; malformed-MIME fuzzing; bounce-classification accuracy within 5 minutes; attachment-borne PII redaction tests; loop-detection tests (auto-responder ping-pong) |
| **Scaling and limit** | Horizontal on ingest workers; per-mailbox ordering preserved. Limit: attachment virus-scanning and OCR throughput, which is CPU-bound and the first thing to queue under load |
| **Owning services** | `svc-email` (system of record), `svc-ai-orchestrator` |
| **Stage** | **MVP** (ingest, threading, drafted reply) → V1 (autonomous reply, attachment intelligence) |
| **Build–buy–integrate** | **BUILD** ingest and threading. **BUY** outbound SMTP reputation and inbound spam/virus scanning |

### M05 — Human Agent Desktop

**What it does.** The single workspace in which a human handles every channel: work-item inbox, softphone with device control, chat and email composers, customer context, case timeline, knowledge panel, agent-assist surface, disposition and wrap-up, and presence controls. Runs in a browser on constrained hardware over unreliable networks, with state that survives a reconnect.

**Why it exists.** It is the product that agents and supervisors touch for eight hours a day, and the reason a seat is worth $19–45. A contact-centre platform is judged on this screen and nothing else.

| | |
|---|---|
| **Depends on** | `svc-realtime`, `svc-routing`, `svc-presence`, `svc-conversation`, `svc-ticket`, `svc-customer`, `svc-knowledge`, `gw-voice`, `svc-agent-assist`, `svc-identity`, `svc-config` |
| **Depended on by** | M12 (screen context), M13, M27, M36, M37, M44 |
| **APIs exposed** | Consumes the agent BFF: `/desktop/bootstrap`, `/desktop/work-items`, `/desktop/actions`, `/desktop/preferences`. Federated cross-domain search is fanned out by the BFF, never by a shared index (§0.3) |
| **Events emitted** | `akili.agent.state.changed`, `akili.agent.session.connected`, `akili.voice.disposition.captured`, `akili.ai.suggestion.accepted`, `akili.ai.suggestion.rejected` |
| **Events consumed** | `akili.routing.work_item.offered`, `akili.routing.work_item.assigned`, `akili.conversation.message.received`, `akili.sla.breach.imminent`, `akili.ai.suggestion.offered`, `akili.ai.wrapup.drafted` |
| **Data owned** | `agent_preference`, `desktop_layout`, `recent_item` (all user-scoped; the desktop owns no domain data — deliberately) |
| **Testing** | Playwright end-to-end journeys per channel; network-degradation tests at 3G, 500 ms RTT and 5% packet loss; reconnect-with-active-call tests; accessibility (keyboard-only, screen reader) tests; performance budget asserting first-interaction under 3 s on the reference low-spec machine; audio-device permission matrix per supported browser |
| **Scaling and limit** | Client-side; the constraint is `svc-realtime` fan-out and the browser. Limit: **Chrome ≤ 109 (the Windows 7 ceiling) is unsupported** because Tailwind 4 requires Chrome 111+ — which is why M44 exists |
| **Owning services** | `web-agent` (system of record for nothing; it is a view), `svc-realtime`, `svc-presence` |
| **Stage** | **MVP** |
| **Build–buy–integrate** | **BUILD**. Component layer is **OSS-SELFHOST** (shadcn/ui, owned not vendored). Desktop wrapper (Tauri 2) is **V2**, needed only for device control and screen recording |

### M06 — Automatic Contact Distribution (ACD)

**What it does.** Turns every routable thing into a work item and assigns it: configurable routing engine over skills, language, priority, segment and compliance flags; runtime queue state, depth and wait times; overflow, failover, callback and re-queue; per-channel concurrency accounting through `concurrency_cost`. Reads queue and skill *definitions* from `svc-config` through a cached projection and never writes them.

**Why it exists.** It is the mechanism that makes "add a channel without redesigning the core" true (§0.8), and it is on the wedge list. Every other module's value is delivered through it.

| | |
|---|---|
| **Depends on** | `svc-config` (definitions), `svc-presence` (live availability), `svc-language` (required-language tier), `svc-sla` (priority inputs), `svc-wfm` (published schedules, cached) |
| **Depended on by** | Everything routable: M01, M02, M03, M04, M05, M07, M12, M26, M27, M37, M40 |
| **APIs exposed** | `/work-items`, `/queues/{id}/state`, `/assignments`, `/offers`, `/callbacks`, `/routing/simulate` |
| **Events emitted** | `akili.routing.work_item.enqueued`, `akili.routing.work_item.offered`, `akili.routing.work_item.assigned`, `akili.routing.work_item.rejected`, `akili.routing.queue.overflowed` |
| **Events consumed** | `akili.agent.state.changed`, `akili.agent.capacity.exhausted`, `akili.conversation.message.received`, `akili.voice.call.offered`, `akili.ai.handover.requested`, `akili.ticket.ticket.escalated`, `akili.wfm.schedule.published`, `akili.config.queue.updated` |
| **Data owned** | `work_item`, `assignment`, `offer`, `routing_decision`, `queue_runtime_state`, `callback_request` (`work_item` and `routing_decision` time-partitioned) |
| **Testing** | Deterministic routing-decision replay against recorded queue states; fairness and starvation tests; USSD concurrency test asserting `concurrency_cost` 1.0 prevents multi-session assignment; overflow and failover chain tests; a soak test asserting no work item is unrouted beyond 60 s without an explicit overflow decision; 99.99% availability chaos tests with `svc-presence` degraded |
| **Scaling and limit** | Sharded by queue; assignment is a single-writer decision per queue to keep ordering. Limit: **~500 offers/second per queue shard**; beyond that the queue must be split, which is a configuration change, not a code change |
| **Owning services** | `svc-routing` (system of record for runtime state), `svc-presence`, `svc-config` (definitions) |
| **Stage** | **MVP** |
| **Build–buy–integrate** | **BUILD (wedge)** |

### M07 — Ticketing & Case Management

**What it does.** Owns the case as the connective layer across conversations, channels and time: lifecycle and status machine, per-organization custom schemas and fields, links, merge and split, participants, notes, approvals, attachments, timeline, and SLA timers with pause/resume against business hours. A case may span many conversations and many agents and still read as one story.

**Why it exists.** Without a case, everything not finished inside a conversation is lost. It is also on the wedge list because the ticket/SLA engine is what makes configuration-over-code visible to a buyer, and because it is the anchor of the Resolution Ledger's reopen and merge rules.

| | |
|---|---|
| **Depends on** | `svc-config` (schemas, statuses, dispositions, SLA policies), `svc-conversation`, `svc-customer`, `svc-identity`, `svc-workflow`, `svc-sla` |
| **Depended on by** | M04, M08, M10, M12, M14, M28, M35, M39, M41, M45 |
| **APIs exposed** | `/tickets`, `/tickets/{id}/timeline`, `/tickets/{id}/links`, `/tickets/merge`, `/tickets/split`, `/tickets/bulk`, `/approvals`, `/sla-instances` |
| **Events emitted** | `akili.ticket.ticket.created`, `akili.ticket.ticket.status_changed`, `akili.ticket.ticket.assigned`, `akili.ticket.ticket.escalated`, `akili.ticket.ticket.merged`, `akili.ticket.ticket.split`, `akili.ticket.ticket.resolved`, `akili.ticket.ticket.reopened`, `akili.ticket.approval.requested`, `akili.ticket.approval.decided`, `akili.ticket.legal_hold.changed`, `akili.sla.timer.started`, `akili.sla.timer.paused`, `akili.sla.breach.imminent`, `akili.sla.breach.occurred` |
| **Events consumed** | `akili.conversation.conversation.closed`, `akili.ai.handover.requested`, `akili.routing.work_item.assigned`, `akili.config.ticket_schema.published`, `akili.compliance.retention.enforced` |
| **Data owned** | `ticket`, `ticket_field_value`, `ticket_schema_binding`, `ticket_link`, `ticket_note`, `ticket_participant`, `approval`, `sla_policy_instance`, `sla_instance` (`sla_instance` time-partitioned) |
| **Testing** | State-machine exhaustive transition tests; merge/split reversibility tests; SLA timer accuracy tests at ±5 s including the per-minute reconciliation sweep with the scheduler deliberately killed; business-hours and holiday-calendar tests per jurisdiction; per-organization schema isolation tests; reopen-voids-resolution test asserting the billing consequence |
| **Scaling and limit** | Horizontal; `sla_instance` partitioned. Limit: timer fan-out at ~50,000 concurrently-running SLA instances per cell on BullMQ, which is the trigger for the V1 Temporal migration rather than a scaling exercise |
| **Owning services** | `svc-ticket` (system of record), `svc-sla` |
| **Stage** | **MVP** (lifecycle, fields, SLA, timeline, merge) → V1 (approvals, linked hierarchies, bulk operations = Ticketing Pro) |
| **Build–buy–integrate** | **BUILD (wedge)** |

### M08 — CRM / Customer 360

**What it does.** Resolves identity across channels and identifiers into one profile, holds attributes, segments, preferences, consent, risk indicators and interaction history, and federates to external systems of record (Salesforce, Dynamics, core banking, policy administration, player accounts) with a bounded timeout and cached fallback. Merge and unmerge are fully reversible operations.

**Why it exists.** Every AI grounding decision, routing priority, consent check and personalisation depends on knowing who is calling. It is also the boundary that stops us becoming a CRM: we federate, we do not attempt to be the customer's system of record.

| | |
|---|---|
| **Depends on** | `svc-identity`, `svc-integration` (federation), `svc-compliance` (lawful basis), `svc-config` (segment definitions) |
| **Depended on by** | M01, M02, M03, M04, M06, M07, M26, M28, M29, M34, M35, M45 |
| **APIs exposed** | `/customers`, `/customers/search`, `/customers/{id}/timeline`, `/customers/merge`, `/customers/unmerge`, `/segments`, `/identities`, `/external-profiles` |
| **Events emitted** | `akili.customer.profile.created`, `akili.customer.profile.merged`, `akili.customer.profile.unmerged`, `akili.customer.identity.linked`, `akili.customer.segment.changed`, `akili.customer.consent.changed`, `akili.customer.preference.updated` |
| **Events consumed** | `akili.conversation.conversation.created`, `akili.voice.call.answered`, `akili.ticket.ticket.created`, `akili.integration.sync.completed` |
| **Data owned** | `customer`, `customer_identity`, `customer_attribute`, `segment_membership`, `external_profile_cache`, `merge_journal` |
| **Testing** | Identity-resolution precision/recall against a labelled fixture including African name variants, transliterations and phone-format variance; merge/unmerge round-trip tests; federation timeout tests asserting the 800 ms bound with cached fallback; profile-read p95 < 250 ms load test |
| **Scaling and limit** | Horizontal; identity graph resolution is the expensive path and is cached. Limit: identity-resolution cost grows superlinearly above ~50m profiles per cell, at which point resolution moves to an offline projection with online lookup |
| **Owning services** | `svc-customer` (system of record) |
| **Stage** | **MVP** (profile, identity resolution, history) → V1 (segments, external federation) → V2 (predictive risk indicators) |
| **Build–buy–integrate** | **BUILD** the profile and resolution graph; **INTEGRATE** every external system of record. Never BUY a CDP — it would put customer data in a third-party processor and break D4 |

### M09 — Knowledge Management

**What it does.** Authors, versions, translates and publishes knowledge articles with per-language variants and approval workflow; ingests external sources (websites, PDFs, Confluence, SharePoint, Zendesk Guide) through connectors; chunks, embeds and serves retrieval with citation binding, freshness scoring and hybrid lexical/vector search; detects gaps from unresolved AI turns and failed searches.

**Why it exists.** "Grounded or silent" (§0.10.4) is unimplementable without a knowledge base whose citations resolve. It is also the highest-leverage lever on containment rate, and gap detection is what converts AI failures into a content backlog rather than a support escalation.

| | |
|---|---|
| **Depends on** | `svc-rag`, `svc-language` (variant tiers), `svc-integration` (ingestion connectors), `svc-identity` (authoring permissions), `svc-config` |
| **Depended on by** | M02, M03, M04, M27, M28, M33, M36 |
| **APIs exposed** | `/knowledge/bases`, `/articles`, `/articles/{id}/versions`, `/articles/{id}/variants`, `/knowledge/search`, `/knowledge/retrieve`, `/knowledge/gaps`, `/knowledge/sources` |
| **Events emitted** | `akili.knowledge.article.published`, `akili.knowledge.article.deprecated`, `akili.knowledge.source.ingested`, `akili.knowledge.gap.detected` |
| **Events consumed** | `akili.ai.confidence.below_threshold`, `akili.ai.turn.completed`, `akili.qa.quality_signal.detected`, `akili.speech.translation.completed` |
| **Data owned** | `knowledge_base`, `article`, `article_version`, `article_variant`, `chunk`, `embedding`, `source_registration`, `knowledge_gap` |
| **Testing** | Retrieval quality (recall@k, MRR) against a labelled question set per language; citation-resolvability test asserting 100% of cited chunks resolve; published-version consistency test; re-embedding correctness on article update; redaction propagation into chunks and embeddings |
| **Scaling and limit** | pgvector in the same Postgres at MVP, promoted to self-hosted Qdrant at V2 behind the `VectorStore` port. Limit: **pgvector index build and recall degrade above roughly 5m chunks per cell** — that number, not a date, is the promotion trigger |
| **Owning services** | `svc-knowledge` (system of record), `svc-rag` |
| **Stage** | **MVP** (authoring, versioning, retrieval, citations) → V1 (per-language variants, ingestion connectors, gap detection) → V2 (Qdrant, reranking, auto-drafting) |
| **Build–buy–integrate** | **BUILD** authoring and retrieval orchestration; **BUY** embedding models behind `gw-llm`; **OSS-SELFHOST** the vector store |

### M10 — Workflow Automation

**What it does.** Evaluates tenant-defined trigger → condition → action rules against domain events and schedules, with versioned definitions, an action budget, loop detection and durable long-running orchestration. Actions include ticket mutation, notification, outbound message, integration call, approval request, escalation and AI invocation.

**Why it exists.** It is the executable form of "configuration over code": the mechanism by which a new escalation path, a new approval chain or a new vertical pack behaviour ships without a deployment.

| | |
|---|---|
| **Depends on** | `svc-config` (definitions), NATS JetStream, Temporal (V1), `svc-identity` (action authorisation), every service whose API an action may call |
| **Depended on by** | M07, M11, M12, M23, M26, M29, M35, M36, M40, M43 |
| **APIs exposed** | `/workflows`, `/workflows/{id}/versions`, `/workflows/{id}/runs`, `/workflows/simulate`, `/actions/catalogue` |
| **Events emitted** | `akili.workflow.rule.executed`, `akili.workflow.rule.suppressed`, `akili.workflow.action.failed`, `akili.workflow.loop.detected`, `akili.workflow.approval.granted` |
| **Events consumed** | Any event in the taxonomy — this is the one service with a legitimate wildcard subscription, bounded by per-tenant rule registration |
| **Data owned** | `workflow_definition`, `workflow_version`, `workflow_run`, `workflow_step_result`, `action_budget_ledger` |
| **Testing** | Simulation harness replaying historical event streams against a candidate workflow version; loop-detection tests asserting zero unbounded loops reach production; action-budget enforcement tests; idempotency tests on retried actions; trigger-to-first-action p95 < 2 s load test |
| **Scaling and limit** | Horizontal workers; Temporal at V1 removes the home-grown timer class entirely. Limit: rule-evaluation cost is linear in registered rules per event type — above ~2,000 rules per tenant per event type, evaluation must move to a compiled predicate index |
| **Owning services** | `svc-workflow` (system of record) |
| **Stage** | **MVP** (event triggers, core actions) → V1 (Temporal, long-running approvals, scheduled triggers) → V2 (visual builder) |
| **Build–buy–integrate** | **BUILD** the engine; **OSS-SELFHOST** Temporal on Postgres at V1 |

### M11 — Workforce Management

**What it does.** Forecasts contact volume and AHT per queue per interval, computes staffing requirements with Erlang C **and** Erlang A, generates schedules with shifts, breaks, leave and skills, tracks adherence and shrinkage, and re-forecasts intraday. Forecasts explicitly against a containment rate, so automation is an input to the plan rather than a surprise.

**Why it exists.** It is deliberately on the wedge list (§0.2.7): Amazon Connect charges **$27/agent/month** for forecasting and scheduling, so this is where seat pricing is defensible; and in a market running 30%+ annual attrition, a module that demonstrably lowers attrition is worth more per seat than a dialler. The occupancy evidence is quantified — teams targeting **78% retain agents roughly 20% longer** than those targeting 85%.

| | |
|---|---|
| **Depends on** | `svc-analytics` (historical volumes), `svc-presence` (agent-state timeline), `svc-routing`, `svc-config` (queues, skills, business rules), `svc-integration` (HRIS/payroll) |
| **Depended on by** | M06 (cached schedules), M12, M36, M37, M40 |
| **APIs exposed** | `/wfm/forecasts`, `/wfm/staffing`, `/wfm/schedules`, `/wfm/shifts`, `/wfm/leave`, `/wfm/adherence`, `/wfm/shrinkage`, `/wfm/intraday`, `/wfm/scenarios` |
| **Events emitted** | `akili.wfm.forecast.published`, `akili.wfm.forecast.accuracy_degraded`, `akili.wfm.schedule.published`, `akili.wfm.adherence.breached`, `akili.wfm.occupancy.threshold_breached`, `akili.wfm.agent_availability.changed`, `akili.wfm.intraday.rebalanced` |
| **Events consumed** | `akili.agent.state.changed`, `akili.routing.work_item.assigned`, `akili.analytics.metric_definition.published`, `akili.billing.resolution.recorded` (containment input) |
| **Data owned** | `forecast`, `forecast_version`, `staffing_requirement`, `schedule`, `shift`, `break_assignment`, `leave_request`, `adherence_record`, `shrinkage_profile` (`adherence_record` time-partitioned) |
| **Testing** | Backtest harness asserting **WAPE < 15%** at interval grain and **MAPE < 15% at daily grain** for queues averaging ≥50 contacts/day, with \|bias\| < 3%; Erlang C and Erlang A numerical tests against published reference calculators; patience-parameter estimation tests from the tenant's own abandonment-versus-wait curve; adherence contiguity test asserting no gaps or overlaps in the agent-state timeline |
| **Scaling and limit** | Batch forecasting is embarrassingly parallel per queue-interval; scheduling is the hard part. Limit: **schedule optimisation is combinatorial and becomes intractable above roughly 2,000 agents × 14 days × 15-minute granularity in one solve** — the design response is hierarchical decomposition by site and skill group, not a bigger machine |
| **Owning services** | `svc-wfm` (system of record) |
| **Stage** | **V1** (forecasting, staffing, scheduling, adherence) → V2 (multi-site follow-the-sun, agent self-service bidding, shift marketplace) |
| **Build–buy–integrate** | **BUILD (wedge)** for forecasting, containment-sensitive planning and adherence. **BUY/INTEGRATE** the schedule optimisation solver, jurisdiction labour-law rule content, and HRIS/payroll (Part IX §9.16) |

### M12 — Quality Assurance

**What it does.** Samples or evaluates 100% of interactions against tenant scorecards, using AI scoring where the language tier permits and human evaluation where it does not; supports calibration sessions, evaluator drift detection, appeals, score adjustment and coaching-plan creation. Evaluates AI agents on the same scorecards as humans, so the two are comparable.

**Why it exists.** Quality is contractual in outsourcing: a BPO's own client SLAs are scored, and QA at 2% sampling is the industry's standing compromise with cost. Evaluating everything is only possible if the evaluator is cheap, which is the whole argument.

| | |
|---|---|
| **Depends on** | `svc-transcript`, `svc-recording`, `svc-analytics`, `gw-llm`, `svc-language` (tier gating), `svc-config` (scorecards), `svc-routing` (QA review work items), `svc-identity` |
| **Depended on by** | M13, M14, M27, M36, M41 (T3 verification basis) |
| **APIs exposed** | `/qa/scorecards`, `/qa/assignments`, `/qa/evaluations`, `/qa/calibrations`, `/qa/appeals`, `/qa/coaching-plans`, `/qa/sampling-policies` |
| **Events emitted** | `akili.qa.scorecard.published`, `akili.qa.assignment.created`, `akili.qa.evaluation.completed`, `akili.qa.evaluation.released`, `akili.qa.appeal.raised`, `akili.qa.appeal.resolved`, `akili.qa.calibration.completed`, `akili.qa.evaluator.drift_detected`, `akili.qa.ai_evaluation.rejected`, `akili.qa.quality_signal.detected`, `akili.qa.compliance_check.failed` |
| **Events consumed** | `akili.speech.transcript.completed`, `akili.conversation.conversation.closed`, `akili.voice.call.ended`, `akili.ai.session.ended`, `akili.config.version.published` |
| **Data owned** | `scorecard`, `scorecard_version`, `qa_assignment`, `qa_evaluation`, `qa_answer`, `calibration_session`, `appeal`, `coaching_plan` (`qa_answer` time-partitioned) |
| **Testing** | AI/human agreement measured as **Cohen's κ > 0.7 per question, per language**, as a release gate; drift-detection tests on synthetic evaluator populations; appeal-workflow state tests; tier-gating test asserting AI evaluation is **advisory only at T3** and absent at T4; sampling-policy statistical tests |
| **Scaling and limit** | Batch scoring is parallel per interaction. Limit: **LLM cost per evaluated interaction** — 100% evaluation is only affordable at the cheap-model tier, so the design constraint is that the scoring prompt must fit a Flash-Lite-class model, not a flagship |
| **Owning services** | `svc-qa` (system of record) |
| **Stage** | **V1** |
| **Build–buy–integrate** | **BUILD** the scorecard engine, calibration and appeals; **BUY** the scoring model behind `gw-llm` |

### M13 — Gamification

**What it does.** Maintains a points ledger, badges, levels, leaderboards, team challenges and peer recognition driven by QA scores, adherence, resolution outcomes and CSAT, with configurable rules and reward fulfilment. Includes explicit guardrails against perverse incentives — metric-gaming detection, economy freeze, opt-out, and reversal-only correction.

**Why it exists.** Attrition above 30% is the defining operational cost of African BPO work, and recognition mechanics are among the cheapest interventions available. The guardrails exist because a naive points system reliably produces exactly the behaviour it rewards: short calls, premature closures and gamed dispositions.

| | |
|---|---|
| **Depends on** | `svc-qa`, `svc-analytics`, `svc-presence`, `svc-wfm`, `svc-identity`, `svc-config` (rules) |
| **Depended on by** | M36, M37 |
| **APIs exposed** | `/gamification/rules`, `/points`, `/badges`, `/leaderboards`, `/challenges`, `/rewards`, `/recognition` |
| **Events emitted** | `akili.gamification.points.awarded`, `akili.gamification.points.reversed`, `akili.gamification.points.settled`, `akili.gamification.badge.awarded`, `akili.gamification.level.changed`, `akili.gamification.leaderboard.published`, `akili.gamification.challenge.started`, `akili.gamification.challenge.completed`, `akili.gamification.integrity.flagged`, `akili.gamification.integrity.decided`, `akili.gamification.economy.frozen`, `akili.gamification.reward.redeemed`, `akili.gamification.reward.fulfilled`, `akili.gamification.participant.opted_out` |
| **Events consumed** | `akili.qa.evaluation.released`, `akili.ticket.csat.received`, `akili.wfm.adherence.breached`, `akili.ai.resolution.claimed` |
| **Data owned** | `gamification_rule`, `points_ledger`, `badge_award`, `level_state`, `leaderboard_snapshot`, `challenge`, `reward_redemption`, `integrity_flag` (`points_ledger` time-partitioned) |
| **Testing** | Ledger reconciliation test asserting 100% balance and **reversals only, never deletions**; adversarial metric-gaming simulations; economy-freeze test asserting no award escapes during a freeze; per-language fairness test asserting agents on T3/T4 languages are not systematically penalised by tier-driven AHT differences |
| **Scaling and limit** | Append-only ledger, horizontal. Limit: leaderboard recomputation at ~5,000 participants per tenant moves from on-demand to scheduled snapshots |
| **Owning services** | `svc-gamification` (system of record) |
| **Stage** | **V2** |
| **Build–buy–integrate** | **BUILD**. Reward catalogue fulfilment is **INTEGRATE** (airtime, mobile money, vouchers — country-specific) |

### M14 — Analytics & Reporting

**What it does.** Registers metric definitions, ingests every domain event into ClickHouse with late-arrival handling and audited restatement, serves real-time operational dashboards and historical reports, and provides a custom report builder with scheduled exports and per-organization report packs. Every aggregate drills through to the interactions that produced it.

**Why it exists.** Contact centres are managed by number, and outsourcing contracts are paid by number. A platform whose numbers do not reconcile with its own operational state or its own invoice is unusable at any price.

| | |
|---|---|
| **Depends on** | `job-ingest`, ClickHouse, NATS JetStream, `svc-config` (metric definitions), every event-emitting service |
| **Depended on by** | M11, M12, M13, M26, M34, M35, M37, M41 |
| **APIs exposed** | `/metrics/definitions`, `/reports`, `/reports/{id}/run`, `/dashboards`, `/exports`, `/query` (bounded ad-hoc), `/drill-through` |
| **Events emitted** | `akili.analytics.metric_definition.published`, `akili.analytics.metric_definition.deprecated`, `akili.analytics.metric_variant.registered`, `akili.analytics.report.delivered`, `akili.analytics.export.completed`, `akili.analytics.restatement.published`, `akili.analytics.backfill.completed`, `akili.analytics.reconciliation.failed`, `akili.analytics.freshness.degraded`, `akili.analytics.ingest.lagging`, `akili.analytics.event.dead_lettered`, `akili.analytics.schema.violated`, `akili.analytics.threshold.breached` |
| **Events consumed** | All of them |
| **Data owned** | `metric_definition`, `report_definition`, `dashboard`, `export_job`, and every ClickHouse fact and aggregate table |
| **Testing** | Reconciliation tests asserting **zero variance** against OLTP and against the Resolution Ledger; drill-through equality tests; freshness test asserting **event→queryable p95 < 6 s** and dashboard freshness < 10 s measured from queryability; late-arrival re-aggregation tests to 24 h plus an audited restatement path beyond it; schema-evolution tests |
| **Scaling and limit** | ClickHouse single node → cluster. Limit: **SigNoz shares the analytics ClickHouse only until 100 customers**, after which it moves to its own cluster — beyond that a log or trace flood during an incident can breach a customer's dashboard freshness SLO at precisely the worst moment |
| **Owning services** | `svc-analytics` (system of record for definitions and reports), `job-ingest` (ingestion) |
| **Stage** | **MVP** (standard report library, real-time wallboards) → V1 (custom builder, scheduled exports, per-organization packs) → V2 (cohort and journey analysis) |
| **Build–buy–integrate** | **BUILD** the metric registry and report engine on **OSS-SELFHOST** ClickHouse. Not BUY: neither ClickHouse Cloud nor Confluent offers an African region, so managed analytics forfeits D4 |

### M15 — WebRTC

**What it does.** Provides browser-based real-time audio for the agent softphone and for customer-initiated calls from the widget or portal: SFU media, TURN relay, device enumeration and permission handling, jitter and packet-loss adaptation, network diagnostics and call-quality telemetry. Unifies with PSTN through the same media plane so a WebRTC leg and a SIP leg are indistinguishable to the router.

**Why it exists.** It removes the desk phone and the per-agent hardware cost, which matters disproportionately at African BPO scale, and it is the only way a customer can start a voice call from a web page without paying for a PSTN leg.

| | |
|---|---|
| **Depends on** | `gw-voice`, LiveKit SFU, Cloudflare Realtime TURN, `svc-identity` (token issuance), `svc-presence` |
| **Depended on by** | M03, M05, M16, M28, M31, M37, M44 |
| **APIs exposed** | `/webrtc/tokens`, `/webrtc/rooms`, `/webrtc/devices`, `/webrtc/quality`, `/webrtc/diagnostics` |
| **Events emitted** | `akili.voice.leg.created`, `akili.voice.leg.released`, `akili.voice.quality.degraded`, `akili.agent.session.connected` |
| **Events consumed** | `akili.voice.call.offered`, `akili.voice.call.answered`, `akili.voice.call.ended` |
| **Data owned** | `media_session`, `media_leg`, `quality_sample` (quality samples flow to ClickHouse, not Postgres) |
| **Testing** | Network-impairment matrix (loss, jitter, reordering, bandwidth throttling) per supported browser; device permission and hot-swap tests; TURN fallback tests with UDP blocked; MOS estimation regression; concurrency soak at target concurrent calls per SFU node |
| **Scaling and limit** | Self-hosted SFU, horizontal per node. Limit: **CPU-bound at roughly 500 consumers per worker core** — bandwidth is not the constraint; a 1 Gbps port carries ~20,800 concurrent audio streams. Cloudflare Realtime's 1,000 GB free tier covers roughly **46,000 audio call-hours**, which removes SFU/TURN cost from the model almost entirely at MVP scale |
| **Owning services** | `gw-voice` (system of record for the leg), `widget-web`, `web-agent` |
| **Stage** | **MVP** (agent softphone) → V1 (customer-initiated calls from widget and portal) → V2 (video, screen share, co-browse) |
| **Build–buy–integrate** | **OSS-SELFHOST** LiveKit SFU; **BUY** Cloudflare Realtime TURN. Not BUY managed WebRTC: Chime SDK at $0.0017/attendee-minute is ~14× self-hosted marginal cost |

### M16 — Telephony / SIP

**What it does.** The Carrier Abstraction Layer: number inventory and provisioning, per-country carrier adapters, least-cost routing with quality and failover policy, CDR capture and reconciliation, toll-fraud controls, and per-country regulatory document tracking with expiry alerting. Signalling terminates on Kamailio; media bridges into the LiveKit plane through LiveKit SIP.

**Why it exists.** D1. Nigerian mobile termination is **$0.2349/min on Twilio against ~$0.0148/min on a domestic aggregator — 15.9×**; Kenya is **20.4×**. At Twilio rates telephony is ~94% of a voice-AI minute; on local interconnect it is ~50% of a ~$0.03/min call. Optimising model choice before fixing termination is misallocated effort.

| | |
|---|---|
| **Depends on** | `svc-config`, `svc-identity`, `svc-billing` (rating inputs), `svc-compliance` (per-country regulatory rules), carrier and CPaaS adapters |
| **Depended on by** | M03, M06, M15, M21, M26, M31, M40, M41, M42 |
| **APIs exposed** | `/telephony/numbers`, `/telephony/carriers`, `/telephony/routes`, `/telephony/rate-cards`, `/telephony/cdrs`, `/telephony/regulatory-documents`, `/telephony/byoc` |
| **Events emitted** | `akili.voice.number.provisioned`, `akili.voice.number.suspended`, `akili.voice.route.selected`, `akili.voice.carrier.failed_over`, `akili.voice.carrier.drained`, `akili.voice.cdr.reconciled`, `akili.voice.fraud.blocked`, `akili.voice.regulatory.document_expiring` |
| **Events consumed** | `akili.voice.call.initiated`, `akili.voice.call.ended`, `akili.billing.usage.metered`, `akili.compliance.policy.published` |
| **Data owned** | `phone_number`, `carrier`, `carrier_route`, `rate_card`, `rate_card_version`, `cdr`, `fraud_rule`, `regulatory_document` |
| **Testing** | Carrier-adapter contract tests against provider sandboxes; least-cost routing decision tests with quality and failover weighting; CDR completeness assertion at **100%**; fraud-rule evaluation asserted on **100% of outbound attempts**; a specific regression test asserting South African traffic pins to the local POP, because the misconfiguration penalty is **8.1–14.5×** |
| **Scaling and limit** | Horizontal signalling behind Kamailio; carrier selection p95 < 50 ms. Limit: **carrier concurrency and commercial minimums**, not our compute. Each new country is a legal and commercial workstream (Nigerian Certificate of Incorporation plus in-country business address plus executed Letter of Authorization; Kenyan address inside the prefix locality with PO boxes refused) |
| **Owning services** | `svc-telephony` (system of record), `gw-voice` |
| **Stage** | **MVP** (two carriers, South Africa and one CPaaS fallback) → V1 (Kenya and Nigeria local interconnect, LCR, BYOC) → V2 (five-plus countries, wholesale SIP tier) |
| **Build–buy–integrate** | **BUILD (wedge)** the abstraction, LCR and CDR layer; **OSS-SELFHOST** Kamailio and LiveKit SIP; **BUY** carriers and CPaaS fallback; **INTEGRATE** customer BYOC trunks |

### M17 — Multilingual AI

**What it does.** Owns the per-modality language capability registry — `tier_text`, `tier_stt`, `tier_tts`, and the derived `tier_effective_text` and `tier_effective_voice` — plus language and dialect detection, translation routing, terminology glossaries, transliteration and back-translation checking. Enforces the rule that a T4-effective conversation must not receive an AI resolution attempt.

**Why it exists.** D2. No single vendor covers African languages, so capability must be declared and enforced rather than assumed. A single tier per language cannot describe reality: Swahili has good recognition and **no synthesis at all**, so a Swahili chat is fully AI-serviceable while a Swahili call is human-only.

| | |
|---|---|
| **Depends on** | `svc-speech`, `gw-llm`, `svc-aiops` (quarterly capability probe), `svc-config` |
| **Depended on by** | M02, M03, M04, M06 (required-language routing), M09, M12, M13, M32, M33, M41 (verification basis by tier) |
| **APIs exposed** | `/language/detect`, `/language/tiers`, `/language/translate`, `/language/glossaries`, `/language/transliterate`, `/language/capability-probe` |
| **Events emitted** | `akili.speech.language.switched`, `akili.speech.language.unsupported`, `akili.speech.translation.completed`, `akili.language.tier.changed` |
| **Events consumed** | `akili.conversation.message.received`, `akili.speech.transcript.partial`, `akili.speech.provider.degraded`, `akili.speech.model.promoted` |
| **Data owned** | `language`, `language_tier_registry`, `glossary`, `glossary_term`, `translation_cache`, `capability_probe_result` |
| **Testing** | Detection accuracy **> 97% on languages ≥ T2** including code-switched utterances, which are the norm in Nairobi and Lagos; back-translation fidelity tests on T3 pivot paths; glossary-override tests; a mandatory enforcement test asserting that a T4-effective conversation produces an acknowledgement from the curated phrase bank and a work item, never a generated answer |
| **Scaling and limit** | Detection p95 < 80 ms, translation p95 < 600 ms, both cached. Limit: the **registry itself is the bottleneck on market entry** — a new language requires probe evidence, a phrase bank, glossaries and a QA agreement measurement before it can be promoted above T4, which is a content programme measured in weeks per language |
| **Owning services** | `svc-language` (system of record for the registry), `svc-speech` |
| **Stage** | **MVP** (registry, detection, T4 enforcement, accented-English routing) → V1 (translation-mediated T3 path, glossaries) → V2 (transliteration, dialect-level routing) |
| **Build–buy–integrate** | **BUILD (wedge)** the registry, enforcement and routing; **BUY** translation and detection providers; **OSS-SELFHOST** self-hosted models for uncovered languages |

### M18 — AI Governance

**What it does.** Registers and versions every prompt with changelogs, eval results and a promotion gate; runs eval suites, golden datasets and regression tests; performs hallucination and safety testing; tracks cost, latency and quality telemetry per prompt version; and gates model promotion. Runs the quarterly automated capability probe that re-validates the language tier table.

**Why it exists.** It is the mechanism that makes §0.10 enforceable rather than aspirational: no prompt string in application code, 100% of production traffic on a pinned version, rollback in one API call. It is also on the wedge list, because auditable AI behaviour is what a bank's model-risk function actually buys.

| | |
|---|---|
| **Depends on** | `gw-llm`, Langfuse (self-hosted), `svc-guardrail`, ClickHouse, `evals/` fixtures |
| **Depended on by** | M02, M03, M04, M12, M17, M27, M32 |
| **APIs exposed** | `/aiops/prompts`, `/aiops/prompts/{id}/versions`, `/aiops/evals`, `/aiops/eval-runs`, `/aiops/golden-datasets`, `/aiops/promotions`, `/aiops/telemetry` |
| **Events emitted** | `akili.ai.guardrail.triggered`, `akili.speech.model.promoted`, `akili.config.version.published` (prompt version pins), `akili.analytics.threshold.breached` (cost and latency budgets) |
| **Events consumed** | `akili.ai.turn.completed`, `akili.ai.tool_call.executed`, `akili.ai.confidence.below_threshold`, `akili.qa.evaluation.completed`, `akili.speech.provider.degraded` |
| **Data owned** | `prompt`, `prompt_version`, `eval_suite`, `eval_run`, `golden_dataset`, `promotion_decision`, `llm_call_record` (time-partitioned) |
| **Testing** | Meta-testing: every eval suite must itself have a regression fixture; promotion-gate tests asserting an unevaluated prompt version cannot reach production; prompt-resolution p95 < 30 ms cached; a test asserting 100% of production traffic references a pinned version |
| **Scaling and limit** | Eval runs are batch and parallel. Limit: **eval cost grows with the product of prompt versions and dataset size** — the discipline is a fixed monthly eval budget per prompt family, enforced in `gw-llm` |
| **Owning services** | `svc-aiops` (system of record) |
| **Stage** | **MVP** (prompt registry, versioning, pinning, basic evals) → V1 (regression suites, promotion gates, capability probe) → V2 (automated red-teaming) |
| **Build–buy–integrate** | **BUILD (wedge)** the registry and gates on **OSS-SELFHOST** Langfuse. Deliberately not LangSmith: it would place AI trace data, including customer conversation content, in a third-party US processor, in direct conflict with D4 |

### M19 — Administration

**What it does.** The configuration surface for everything tenant-defined: queues, skills, channels, business hours, SLA policies, statuses, dispositions, tags, custom fields, routing rules, workflows, scorecards, retention classes, language policy, vertical packs and entitlements — all versioned, diffable, revertible and audited. Also the user, team, role and permission surface.

**Why it exists.** It is the executable form of design principle 1. If a customer cannot make a change themselves, we have sold a services engagement wearing a SaaS invoice.

| | |
|---|---|
| **Depends on** | `svc-config`, `svc-identity`, `svc-audit`, Unleash/OpenFeature (entitlement gating) |
| **Depended on by** | Every module. `svc-config` read p95 < 30 ms cached, with version consistency across services within 5 s |
| **APIs exposed** | `/config/{domain}`, `/config/versions`, `/config/diff`, `/config/revert`, `/users`, `/teams`, `/roles`, `/permissions`, `/entitlements` |
| **Events emitted** | `akili.config.version.published`, `akili.config.queue.updated`, `akili.config.channel.updated`, `akili.config.ticket_schema.published`, `akili.config.template.approved`, `akili.identity.user.provisioned`, `akili.identity.grant.changed` |
| **Events consumed** | `akili.identity.user.deactivated`, `akili.billing.entitlement.changed`, `akili.compliance.policy.published` |
| **Data owned** | `config_namespace`, `config_version`, `config_entry`, `queue_definition`, `skill_definition`, `business_hours`, `sla_policy`, `status_definition`, `disposition`, `custom_field`, `entitlement` |
| **Testing** | Round-trip diff and revert tests on every namespace; propagation-latency test asserting < 5 s consistency across all subscribing services; permission-matrix tests including the BPO case where a supervisor spans several organizations; a test asserting no configuration change is possible without an audit record (audit is **blocking** for configuration changes) |
| **Scaling and limit** | Read-heavy, cached in NATS KV. Limit: configuration payload size per tenant — above ~10 MB of resolved configuration, the desktop bootstrap breaches its 3 s budget on a low-spec machine, so large namespaces must be lazily fetched |
| **Owning services** | `svc-config` (system of record for definitions), `svc-identity` (system of record for principals), `web-admin` |
| **Stage** | **MVP** |
| **Build–buy–integrate** | **BUILD**; identity is **OSS-SELFHOST** Keycloak (hybrid realm strategy per §0.3, no per-MAU cost — decisive when one BPO tenant may have 5,000+ agent accounts) |

### M20 — Security

**What it does.** Authentication, authorisation and tenant isolation across every surface: OIDC/SAML SSO, SCIM provisioning, MFA, API keys, JWT introspection at the edge, tenant and organisation resolution, per-service authorisation, row-level security on both isolation keys, encryption at rest and in transit, secret management, prompt-injection defence and PII/PAN detection.

**Why it exists.** Isolation failure is the one defect that ends the company. It is also a sales gate: a bank's third-party risk process is passed or failed on this module's evidence.

| | |
|---|---|
| **Depends on** | `svc-identity`, `api-gateway`, `svc-guardrail`, `svc-audit`, Keycloak, SOPS/age → OpenBao (V1) |
| **Depended on by** | Every module without exception |
| **APIs exposed** | `/auth/token`, `/auth/introspect`, `/auth/sso/{realm}`, `/scim/v2/*`, `/api-keys`, `/security/policies`, `/guardrail/scan` |
| **Events emitted** | `akili.identity.authorization.denied`, `akili.identity.session.revoked`, `akili.identity.breakglass.granted`, `akili.identity.api_key.issued`, `akili.ai.guardrail.triggered` |
| **Events consumed** | `akili.identity.user.deactivated`, `akili.compliance.policy.published`, `akili.config.version.published` |
| **Data owned** | `api_key`, `authorization_grant`, `session`, `security_policy`, `guardrail_event` (time-partitioned); principals live in Keycloak, fronted by `svc-identity` |
| **Testing** | The non-waivable per-table RLS isolation test generated on every migration, asserting cross-tenant **and** cross-organization reads and writes are impossible; a pooler-configuration test, because session variables and transaction-mode pooling do not mix and the pooler is part of the isolation surface, not an operational detail; authorisation tests at the service boundary as well as the gateway; SAST and dependency scanning clean of high and critical; adversarial prompt-injection corpus; PII/PAN detection recall **> 99.5%** |
| **Scaling and limit** | Token introspection p95 < 50 ms, cached. Limit: `svc-guardrail` **fails closed** — an unavailable guardrail blocks AI response generation and escalates to a human, so guardrail capacity is a hard ceiling on AI throughput, deliberately |
| **Owning services** | `svc-identity`, `api-gateway`, `svc-guardrail` |
| **Stage** | **MVP** |
| **Build–buy–integrate** | **BUILD** authorisation and isolation; **OSS-SELFHOST** Keycloak, Envoy, OpenBao; **BUY** nothing per-MAU |

### M21 — Billing & Subscription Management

**What it does.** Meters usage, rates it against multi-currency price books, manages subscriptions, entitlements, committed volumes, allowances and overages, and issues invoices with a line-level breakdown the customer can audit. Enforces per-tenant AI budgets with soft-warn and hard-stop that degrades to a cheaper model tier rather than failing the contact.

**Why it exists.** Hybrid pricing (D6) is only credible if the meter is trustworthy. Consumption pass-through at a published multiple, per-route telephony rating, per-organization billing pass-through for BPOs and six local-currency price books cannot be bolted on later without re-rating history, which the commercial model forbids.

| | |
|---|---|
| **Depends on** | `svc-telephony` (CDRs), `gw-llm` (token accounting), `svc-ai-orchestrator` (resolution claims), `svc-identity`, `svc-audit` (blocking class), `svc-config` (entitlements) |
| **Depended on by** | M19 (entitlement gating), M26 (campaign cost control), M41, and every metered module |
| **APIs exposed** | `/billing/subscriptions`, `/billing/usage`, `/billing/price-books`, `/billing/invoices`, `/billing/entitlements`, `/billing/budgets`, `/billing/credits` |
| **Events emitted** | `akili.billing.usage.metered`, `akili.billing.resolution.recorded`, `akili.billing.invoice.issued`, `akili.billing.budget.exhausted`, `akili.billing.entitlement.changed`, `akili.billing.resolution.credited` |
| **Events consumed** | `akili.voice.cdr.reconciled`, `akili.ai.resolution.claimed`, `akili.ticket.resolution.verified`, `akili.conversation.message.sent`, `akili.identity.user.provisioned` (seat counting) |
| **Data owned** | `subscription`, `price_book`, `price_book_version`, `usage_record`, `rated_line`, `invoice`, `invoice_line`, `credit_note`, `budget`, `entitlement_grant` (`usage_record` time-partitioned) |
| **Testing** | **Zero metering loss** assertion under broker failure and consumer restart; rating tests per currency and per volume tier; seat-counting tests on the peak-count-in-month rule with mid-month proration; a hard test asserting **no retroactive re-rating is possible**; FX and rounding tests per currency; audit-blocking test asserting a ledger write is refused when `svc-audit` is unavailable |
| **Scaling and limit** | Metering is append-only and horizontal; rating is batch. Limit: month-end rating window — above roughly 500m usage records per cell per month, rating must move from batch-on-Postgres to incremental rating on ClickHouse with Postgres holding only rated lines |
| **Owning services** | `svc-billing` (system of record) |
| **Stage** | **MVP** (subscriptions, metering, seat billing, resolution ledger, one currency) → V1 (multi-currency, per-organization pass-through, budgets) → V2 (committed-volume contracts, revenue recognition export) |
| **Build–buy–integrate** | **BUILD** metering, rating and the ledger; **INTEGRATE** payment gateways and mobile money per market; **BUY** nothing that would hold usage data outside the cell |

### M22 — Integration Platform

**What it does.** Registers connectors, brokers credentials, maps fields, schedules synchronisation, and dispatches signed outbound webhooks with replay. Hosts the Connector SDK and the tool definitions that the AI agent may call, with each tool carrying a JSON Schema, an idempotency key, a risk tier and an authorisation policy.

**Why it exists.** An AI agent that cannot call the customer's core banking, policy administration or player-account system can answer questions but cannot resolve anything, and a resolution is the billable unit. Integration is therefore directly upstream of revenue.

| | |
|---|---|
| **Depends on** | `svc-identity`, `svc-config`, `svc-audit`, `svc-workflow`, `packages/tool-sdk`, `packages/connector-sdk` |
| **Depended on by** | M02, M03, M04, M08, M09, M11, M26, M28, M38, M39, M45 |
| **APIs exposed** | `/integrations/connectors`, `/integrations/credentials`, `/integrations/mappings`, `/integrations/syncs`, `/webhooks/outbound`, `/webhooks/deliveries`, `/tools` |
| **Events emitted** | `akili.integration.connector.health_changed`, `akili.integration.connector.rate_limited`, `akili.integration.connector.suspended`, `akili.integration.sync.completed`, `akili.integration.webhook.delivered`, `akili.integration.credential.rotated` |
| **Events consumed** | Any event a tenant subscribes a webhook to; `akili.config.version.published`; `akili.identity.grant.changed` |
| **Data owned** | `connector`, `connector_instance`, `credential_reference`, `field_mapping`, `sync_schedule`, `sync_run`, `webhook_subscription`, `webhook_delivery`, `tool_definition` |
| **Testing** | Connector conformance suite; credential-rotation tests with zero in-flight failures; signed-delivery verification tests; **7-day replay** tests; rate-limit and backpressure tests; tool-tier authorisation tests asserting a Tier 3 tool cannot execute without the configured approval and a Tier 4 tool cannot execute at all |
| **Scaling and limit** | Horizontal dispatchers; webhook dispatch p95 < 2 s. Limit: **the slowest customer endpoint sets the queue depth** — per-subscription concurrency caps and circuit breakers are mandatory, not optional |
| **Owning services** | `svc-integration` (system of record) |
| **Stage** | **MVP** (webhooks, credential brokerage, three connectors) → V1 (Connector SDK published, sync scheduling, field mapping) → V2 (marketplace) |
| **Build–buy–integrate** | **BUILD** the hub and SDK; **INTEGRATE** each target system. Not BUY an iPaaS: it would place customer data in a third-party processor and break D4 |

### M23 — Notifications

**What it does.** Routes internal, per-user notifications across email, SMS, push, in-app and webhook, honouring per-user preferences, channel fallback and quiet hours. Scoped deliberately to *internal* notification — supervisors, agents, administrators — and never to customer-facing outbound, which belongs to M26.

**Why it exists.** SLA breaches, escalations, approvals, budget exhaustion, breach clocks and shift changes are worthless if nobody is told. The scope boundary against `svc-campaign` exists so that consent and quiet-hour law is enforced in exactly one place.

| | |
|---|---|
| **Depends on** | `svc-identity` (recipients, preferences), `svc-config`, email/SMS/push providers |
| **Depended on by** | M07, M10, M11, M12, M24, M26, M37, M40 |
| **APIs exposed** | `/notifications`, `/notifications/preferences`, `/notifications/templates`, `/notifications/digests` |
| **Events emitted** | `akili.integration.webhook.delivered` (webhook class), plus delivery telemetry to ClickHouse |
| **Events consumed** | `akili.sla.breach.imminent`, `akili.sla.breach.occurred`, `akili.ticket.ticket.escalated`, `akili.ticket.approval.requested`, `akili.wfm.schedule.published`, `akili.billing.budget.exhausted`, `akili.compliance.notification.overdue`, `akili.qa.evaluation.released` |
| **Data owned** | `notification`, `notification_preference`, `notification_template`, `delivery_attempt`, `digest_state` |
| **Testing** | At-least-once delivery tests with duplicate suppression; preference and quiet-hour tests asserting **100%** respect; storm-suppression and digest tests (a queue breaching SLA 400 times must not send 400 messages); template rendering tests per locale |
| **Scaling and limit** | Horizontal; dispatch p95 < 10 s. Limit: notification storms during an incident — the design response is aggregation windows and per-recipient rate caps, defined in configuration |
| **Owning services** | `svc-notify` (system of record) |
| **Stage** | **MVP** |
| **Build–buy–integrate** | **BUILD** routing and preferences; **BUY** transport (SMTP, SMS, push) |

### M24 — Audit & Compliance

**What it does.** Two tightly-coupled halves. `svc-audit` maintains an append-only, hash-chained, tamper-evident record of every state change, permission grant, masked-field reveal, export, impersonation and Tier 3 tool execution, with retention, legal hold and export. `svc-compliance` runs the jurisdiction policy engine: retention matrix enforcement, DSAR fulfilment, consent basis, breach-clock automation, SCC and TIA artefact generation, and the AI-disclosure ledger.

**Why it exists.** D7: the margin is in compliance. Also the plainer reason — POPIA, NDPA, ODPC, PDPL, Rwandan Art. 50, MGA Art. 19's two-year interaction audit trail and PCI Requirement 10's one-year-with-three-months-searchable are not optional, and the breach clocks (**Zimbabwe 24h, Rwanda 48h→72h, Nigeria and Egypt 72h, Uganda immediately**) are too short to be a runbook.

| | |
|---|---|
| **Depends on** | Every service (as an audit emitter), `svc-config`, `svc-identity`, object storage |
| **Depended on by** | Every module. Audit is a **blocking** dependency for permission grants, configuration changes, retention and jurisdiction policy changes, masked-field reveals, exports, impersonation, break-glass, Tier 3 tool execution, key destruction, consent changes and every Resolution Ledger write |
| **APIs exposed** | `/audit/events`, `/audit/export`, `/audit/legal-holds`, `/compliance/policies`, `/compliance/retention`, `/compliance/dsar`, `/compliance/breaches`, `/compliance/artefacts`, `/compliance/disclosures` |
| **Events emitted** | `akili.compliance.policy.published`, `akili.compliance.signal.detected`, `akili.compliance.retention.enforced`, `akili.compliance.breach.detected`, `akili.compliance.breach.assessed`, `akili.compliance.notification.filed`, `akili.compliance.notification.overdue`, `akili.compliance.dsar.fulfilled`, `akili.compliance.disclosure.recorded`, `akili.compliance.legal_hold.applied`, `akili.compliance.residency.violation_blocked` |
| **Events consumed** | Every event carrying a state change; `akili.ai.disclosure.delivered`; `akili.customer.consent.changed`; `akili.identity.grant.changed` |
| **Data owned** | `audit_event` (append-only, hash-chained, time-partitioned), `retention_policy`, `retention_action`, `dsar_request`, `breach_incident`, `breach_clock`, `compliance_artefact`, `disclosure_record` |
| **Testing** | Tamper-evidence verification tests on the hash chain; the fail-closed split test asserting the **blocking** class refuses and the **spooling** class proceeds with a hash-chained local spool replayed on recovery; breach-clock tests per jurisdiction asserting start within 1 minute of detection; retention-execution tests asserting action within 24 h of due date; DSAR completeness tests across every store including transcripts, embeddings and analytics; 100% AI-disclosure coverage assertion |
| **Scaling and limit** | Append-only, partitioned, archived to object storage. Limit: **`svc-audit` is 99.99% precisely because a fail-closed dependency at 99.95% would mathematically bound every 99.99% service that writes audit records** — its availability is the ceiling on the platform's |
| **Owning services** | `svc-audit`, `svc-compliance` |
| **Stage** | **MVP** (audit log, retention matrix, disclosure ledger, DSAR export) → V1 (breach clocks, SCC/TIA generation, per-jurisdiction packs) → Enterprise (regulator registration artefacts per country) |
| **Build–buy–integrate** | **BUILD**. The per-jurisdiction rule content is the compliance-operations library that constitutes the moat; the software around it is unremarkable |

### M25 — Monitoring & Observability

**What it does.** Collects OpenTelemetry traces, metrics and logs from every service into self-hosted SigNoz on ClickHouse; hosts SLO recording rules, error budgets and alerting; tracks errors in GlitchTip and LLM behaviour in Langfuse; and exposes health and readiness for every service. Enforces the error-budget policy: exhausting a service's budget freezes its feature deployment.

**Why it exists.** Design principle 10 — a service is not done until its traces, metrics, logs, health checks and SLO alerts exist. Also because we publish SLOs and per-country TTFAB commitments, and an unmeasured commitment is a fiction.

| | |
|---|---|
| **Depends on** | OpenTelemetry SDKs in `packages/telemetry`, ClickHouse, SigNoz, GlitchTip, Langfuse |
| **Depended on by** | Every module, and M40 directly |
| **APIs exposed** | `/healthz` and `/readyz` on every service; SigNoz query and dashboard APIs; `/slo/status` aggregation for the public status page |
| **Events emitted** | None on the domain bus. **This is deliberate:** telemetry is not a domain fact and must not compete with customer traffic on NATS |
| **Events consumed** | None. Ingestion is via OTLP, not the event bus |
| **Data owned** | ClickHouse trace, metric and log tables; SLO recording rules; alert definitions; error-budget state |
| **Testing** | Trace-completeness tests asserting a full span tree across every customer-visible path; SLO recording-rule tests against synthetic timeseries; alert-firing tests; a cardinality budget test, because unbounded label cardinality is the standard way an observability stack takes down the analytics cluster it shares |
| **Scaling and limit** | Limit: **shared ClickHouse until 100 customers, then a dedicated cluster** — a mandatory separation trigger, not a preference, because a log flood during an incident would otherwise breach a customer's dashboard freshness SLO at the worst possible moment |
| **Owning services** | **No domain service owns this.** It is a platform capability owned by the observability stack plus `packages/telemetry`. §3.5 records this as the one deliberate gap in the service map |
| **Stage** | **MVP** |
| **Build–buy–integrate** | **OSS-SELFHOST** throughout. Datadog is rejected on unit economics: $15–23/host plus **$1.70 per million indexed log events** is one to two orders of magnitude too expensive at contact-centre log volume, and its LLM-observability pricing is not even public |

---

## 3.3 Additional modules the source list omits

Twenty modules follow. Each entry opens with **why it is an addition** — the specific gap in the twenty-five that makes it necessary. These are not nice-to-haves; nine of them are MVP or V1, and four of them (M26, M29, M30, M41) are load-bearing for decisions D1, D4, D6 and D7.

### M26 — Outbound & Campaign Management

**Why it is an addition.** The source list omits outbound entirely. **No contact centre platform is credible without it** — collections, retention, appointment reminders, payment reminders, KYC chase, proactive service notifications and win-back are half of the work an African BPO is paid for, and the dialler is the single most-asked-for feature in outbound BPO RFPs. Amazon Connect prices outbound campaigns separately at **$0.045/min plus $0.005 per attempt**, which is the market's own admission that this is a distinct product.

**What it does.** Defines campaigns over contact lists with attempt strategies, retry windows and disposition-driven progression; runs preview, progressive and predictive dialler modes with pacing control and answering-machine detection; and sends proactive digital messages (WhatsApp utility templates, SMS, email) as campaign steps. Gates every attempt on consent, quiet hours, do-not-contact registries and jurisdictional marketing rules before dialling.

| | |
|---|---|
| **Depends on** | M29 (consent — hard gate), `svc-telephony`, `gw-voice`, `gw-channel`, `svc-routing` (agent availability for progressive/predictive), `svc-customer` (lists, segments), `svc-billing` (cost control), `svc-compliance` (per-jurisdiction rules) |
| **Depended on by** | M35 (survey dispatch), M14, M41, M37 |
| **APIs exposed** | `/campaigns`, `/campaigns/{id}/contacts`, `/campaigns/{id}/pacing`, `/dialler/modes`, `/attempt-strategies`, `/suppression-lists`, `/proactive-sends` |
| **Events emitted** | `akili.campaign.campaign.launched`, `akili.campaign.contact.attempted`, `akili.campaign.contact.connected`, `akili.campaign.contact.suppressed`, `akili.campaign.pacing.adjusted`, `akili.campaign.abandonment.threshold_breached`, `akili.campaign.campaign.completed` |
| **Events consumed** | `akili.customer.consent.changed`, `akili.agent.state.changed`, `akili.voice.call.ended`, `akili.voice.disposition.captured`, `akili.compliance.policy.published` |
| **Data owned** | `campaign`, `campaign_step`, `contact_list`, `campaign_contact`, `attempt`, `attempt_strategy`, `suppression_entry`, `pacing_state` (`campaign_contact` time-partitioned) |
| **Testing** | Pacing-algorithm simulation asserting abandonment stays inside the configured limit under varying agent availability; **100% consent and quiet-hour gate evaluation** asserted on every attempt with a deliberately-adversarial list containing withdrawn consents and out-of-hours contacts; AMD accuracy tests; a specific test asserting a WhatsApp *marketing* template is rejected for a gambling tenant on an African WABA, since no African country appears on Meta's permitted RMG list and even approved businesses may not promote or transact |
| **Scaling and limit** | Horizontal per campaign; pacing decision p95 < 100 ms. Limit: **predictive pacing is only stable above roughly 25 concurrently-available agents on a queue** — below that, statistical pacing overshoots and the abandonment rate becomes a regulatory problem, so small queues are restricted to progressive by configuration |
| **Owning services** | `svc-campaign` (system of record) |
| **Stage** | **V1** |
| **Build–buy–integrate** | **BUILD** the pacing engine, attempt strategies and consent gate; **BUY** carriers through M16 and AMD models |

### M27 — Agent Assist / Real-time Copilot

**Why it is an addition.** It is a different product from the AI agent and cannot be folded into it. The AI agent *replaces* a human turn; the copilot *augments* one. They have opposite latency contracts (the copilot is cancelled if it misses its budget and degrades silently; the agent must always answer), opposite failure semantics, opposite SLOs (99.5% versus 99.9%) and a separate price — **$9/seat/month against Zendesk Copilot's $50, Freshworks' $29 and Cresta/Observe.AI at ~$69**. It is also the only SKU with genuine bottom-up pull: agents ask for it.

**What it does.** Listens to the live interaction and offers the human real-time reply suggestions, next-best-action, knowledge surfacing, live translation, compliance nudges, sentiment and escalation warnings, and drafts the after-call summary and disposition for correction rather than composition. Never blocks the agent.

| | |
|---|---|
| **Depends on** | `svc-transcript` (streaming), `svc-rag`, `gw-llm`, `svc-knowledge`, `svc-language`, `svc-guardrail`, `svc-customer`, `svc-realtime` |
| **Depended on by** | M05, M12 (suggestion-acceptance as a quality signal), M36 |
| **APIs exposed** | `/assist/sessions`, `/assist/suggestions`, `/assist/next-best-action`, `/assist/summaries`, `/assist/nudges` |
| **Events emitted** | `akili.ai.suggestion.offered`, `akili.ai.suggestion.accepted`, `akili.ai.suggestion.rejected`, `akili.ai.summary.generated`, `akili.ai.wrapup.drafted` |
| **Events consumed** | `akili.speech.transcript.partial`, `akili.conversation.message.received`, `akili.routing.work_item.assigned`, `akili.compliance.signal.detected` |
| **Data owned** | `assist_session`, `suggestion`, `suggestion_outcome`, `wrapup_draft` |
| **Testing** | Suggestion-acceptance rate tracked as the primary quality metric; a hard test asserting a suggestion exceeding **p95 1.5 s is cancelled, not delivered late**; silent-degradation tests asserting the desktop is never blocked; RG and vulnerability nudge recall tests against a labelled corpus, since MGA Art. 18(2) requires staff able to recognise agitation, distress, intimidation and aggression and a copilot is the only scalable way to deliver that across a 500-seat floor |
| **Scaling and limit** | Horizontal, best-effort. Limit: **cost per assisted minute** — suggestions must run on a cheap model tier or the $9 seat price is negative-margin at realistic minute volumes |
| **Owning services** | `svc-agent-assist` (system of record) |
| **Stage** | **V1** |
| **Build–buy–integrate** | **BUILD**; models **BUY** behind `gw-llm` |

### M28 — Self-Service & Customer Portal

**Why it is an addition.** The twenty-five cover agent-facing and AI-facing surfaces but nothing the *end customer* logs into. Gartner's own numbers make the case commercially: cost per contact is **$1.84 self-service against $13.50 assisted** — a 7.3× difference that dwarfs every AI containment argument. It is also priced per tenant, never per end-user, because that meter would tax the customer's own customers.

**What it does.** Gives the end customer an authenticated portal to raise and track cases, search knowledge, resume conversations across devices, download documents, manage their own contact preferences and consent, and start a chat or WebRTC call with full context carried into the interaction. Per-organization branding and unlimited end-users.

| | |
|---|---|
| **Depends on** | `svc-ticket`, `svc-knowledge`, `svc-conversation`, `svc-customer`, `svc-identity` (end-customer identity), M29, M45, M15 |
| **Depended on by** | M35 (survey landing), M39 (historical case visibility after migration) |
| **APIs exposed** | `/portal/session`, `/portal/cases`, `/portal/knowledge`, `/portal/conversations`, `/portal/preferences`, `/portal/documents` |
| **Events emitted** | `akili.ticket.ticket.created`, `akili.conversation.conversation.created`, `akili.customer.preference.updated`, `akili.customer.consent.changed` |
| **Events consumed** | `akili.ticket.ticket.status_changed`, `akili.ticket.ticket.resolved`, `akili.knowledge.article.published` |
| **Data owned** | `portal_identity`, `portal_session`, `portal_branding`, `portal_document_grant` |
| **Testing** | Authorisation tests asserting an end customer can see exactly their own cases and nothing else, including in the BPO case where two organizations have colliding customer email addresses; low-bandwidth performance budget; deflection-measurement tests; accessibility tests |
| **Scaling and limit** | Public-facing, CDN-fronted, horizontal. Limit: **end-customer authentication volume** — portal identity is deliberately separate from `svc-identity`'s agent realms so a consumer login storm cannot degrade the agent desktop's token path |
| **Owning services** | `web-portal`, `widget-web`, `svc-ticket`, `svc-knowledge` |
| **Stage** | **V1** (case submission and tracking, knowledge search) → V2 (documents, conversation resume, per-organization branding at scale) |
| **Build–buy–integrate** | **BUILD** |

### M29 — Consent & Preference Management

**Why it is an addition.** Consent is treated in the twenty-five as a field on a customer record. It is not a field — **it is the legal basis for every outbound contact**, and it is the module that makes M26 lawful. POPIA requires prior consent for electronic direct marketing with the DMASA opt-out registry pre-emptive and **fines to R10m** with repeat-offender imprisonment; Nigeria's NCC Do-Not-Disturb shortcode 2442 must be honoured; Kenya, Ghana, Egypt and Morocco each add their own gate. A field cannot express purpose, channel, lawful basis, provenance, expiry, withdrawal and jurisdiction, and it cannot be evidenced to a regulator.

**What it does.** Records consent and preference as a versioned, evidenced, append-only history per customer, per purpose, per channel, per jurisdiction, with lawful basis, capture provenance, timestamp, wording shown and expiry. Evaluates a contactability decision on demand and answers "may we contact this person, on this channel, for this purpose, right now" as a single authoritative call.

| | |
|---|---|
| **Depends on** | `svc-customer` (subject), `svc-compliance` (jurisdiction policy and lawful-basis rules), `svc-audit` (blocking class — consent changes cannot proceed unaudited) |
| **Depended on by** | M01 (channel policy), M23, M26 (hard gate), M28, M35, M45 |
| **APIs exposed** | `/consent/records`, `/consent/evaluate`, `/consent/purposes`, `/preferences`, `/suppression/registries`, `/consent/evidence` |
| **Events emitted** | `akili.customer.consent.changed`, `akili.customer.consent.withdrawn`, `akili.customer.preference.updated`, `akili.compliance.consent.basis_evaluated` |
| **Events consumed** | `akili.compliance.policy.published`, `akili.customer.profile.merged` (consent must survive a merge without widening), `akili.conversation.message.received` (opt-out keywords) |
| **Data owned** | `consent_record`, `consent_purpose`, `preference`, `suppression_registry`, `suppression_entry`, `consent_evidence` |
| **Testing** | A merge test asserting consent is **narrowed, never widened**, when two profiles combine — the single most dangerous defect class in this module; opt-out keyword tests per language and channel; contactability-evaluation tests against a jurisdiction matrix fixture; evidence-export tests producing a regulator-presentable artefact; a test asserting withdrawal propagates to in-flight campaigns within seconds, not at the next campaign build |
| **Scaling and limit** | Evaluation is a cached read; history is append-only. Limit: contactability evaluation must stay under ~20 ms or it becomes the bottleneck in predictive pacing |
| **Owning services** | `svc-customer` (system of record for the consent record), `svc-compliance` (system of record for the policy that interprets it) |
| **Stage** | **MVP** — because M01 cannot lawfully send a single outbound message without it |
| **Build–buy–integrate** | **BUILD**; **INTEGRATE** national registries (DMASA, NCC DND) where an API exists |

### M30 — Data Residency & Jurisdiction Management

**Why it is an addition.** D4 says region is a product feature, and a product feature needs a module: something a customer buys, an administrator configures, and an auditor inspects. The twenty-five have no home for cell placement, tenant-to-cell assignment, model allow-listing, cross-border transfer decisions or residency attestation — and per §0.10.10 a Zambian tenant cannot route inference to a US endpoint, because s.70(1) covers *processing*, not merely storage.

**What it does.** Holds the global registry of which cell each tenant and organization lives in; enforces per-tenant, per-jurisdiction model and provider allow-lists at `gw-llm`; evaluates and records cross-border transfer decisions; generates residency attestations, data-flow maps, SCCs and transfer impact assessments; and orchestrates tenant promotion from shared schema to dedicated database to dedicated cell with zero application change.

| | |
|---|---|
| **Depends on** | `svc-compliance`, `svc-identity` (global registry), `gw-llm` (enforcement point), OpenTofu/ArgoCD (cell provisioning) |
| **Depended on by** | M02, M03, M17, M21, M22, M24, M31, M32, M40, and every module that persists customer data |
| **APIs exposed** | `/residency/tenants`, `/residency/cells`, `/residency/model-allowlists`, `/residency/transfers`, `/residency/attestations`, `/residency/promotions` |
| **Events emitted** | `akili.compliance.residency.violation_blocked`, `akili.compliance.policy.published`, `akili.compliance.export.completed` |
| **Events consumed** | `akili.identity.tenant.provisioned`, `akili.billing.entitlement.changed`, `akili.config.version.published` |
| **Data owned** | `cell_registry`, `tenant_placement`, `model_allowlist`, `transfer_decision`, `residency_attestation`, `promotion_job` |
| **Testing** | A **zero-tolerance** test asserting `gw-llm` refuses any inference call whose provider endpoint is outside a tenant's allow-list, including on fallback chains, because the fallback path is where this defect actually occurs; cross-cell read tests asserting no query can traverse a cell boundary; promotion tests asserting shared-schema → dedicated-database → dedicated-cell requires zero application code change; attestation-generation tests against each of Rwanda Art. 50, Zambia s.70(1) and Ethiopia 1321/2024 |
| **Scaling and limit** | One registry, many cells. Limit: **a hard-localisation cell has no lawful second location**, so its cell-loss RTO is 4–24 hours and must be disclosed contractually. Committing 60 minutes where the law forbids a second site is a commitment we could not honour |
| **Owning services** | `svc-compliance` (system of record for policy), `svc-identity` (system of record for placement), `gw-llm` (enforcement) |
| **Stage** | **MVP** (registry, model allow-lists, `eu-1` and `za-1`) → V1 (satellites, transfer decisions, SCC/TIA generation) → **Enterprise** (dedicated and hard-localisation cells, contract-triggered) |
| **Build–buy–integrate** | **BUILD (wedge)** |

### M31 — Recording & Interaction Capture

**Why it is an addition.** Recording is conflated with analytics in the twenty-five, and they are different products with different regulators. Recording is a PCI, POPIA, MGA and evidentiary artefact with its own retention clock, its own encryption and key management, its own playback authorisation and its own redaction obligations. It is also the single largest compliance-cost lever in the product: **SAQ D is 329 controls, SAQ A is 22**.

**What it does.** Captures voice, screen and digital interaction content; applies event-driven DTMF masking with comfort tones and channel separation so card data never enters the environment; encrypts at rest with per-tenant keys; enforces retention and legal hold; and authorises playback per user, per organization, per purpose with every reveal audited. Propagates redaction to every derived artefact.

| | |
|---|---|
| **Depends on** | `gw-voice`, `svc-transcript`, `svc-guardrail` (PAN/PII detection), `svc-compliance` (retention matrix), M30, object storage (R2 plus per-jurisdiction S3-compatible where mandated) |
| **Depended on by** | M03, M12, M24, M34, M36, M39 |
| **APIs exposed** | `/recordings`, `/recordings/{id}/playback`, `/recordings/{id}/redactions`, `/masking-windows`, `/screen-recordings`, `/retention-actions` |
| **Events emitted** | `akili.voice.recording.started`, `akili.voice.recording.available`, `akili.voice.recording.redacted`, `akili.voice.dtmf.masked`, `akili.voice.recording.retained`, `akili.voice.recording.deleted` |
| **Events consumed** | `akili.voice.call.answered`, `akili.voice.call.ended`, `akili.compliance.retention.enforced`, `akili.compliance.legal_hold.applied`, `akili.speech.transcript.redacted` |
| **Data owned** | `recording`, `recording_segment`, `masking_window`, `redaction_record`, `playback_grant`, `encryption_key_reference` |
| **Testing** | **100% redaction coverage on masked windows and zero unredacted PAN persisted**, asserted with synthetic card numbers spoken in every supported language; a test proving masking is **event-driven and automatic, never agent-triggered**, since agent compliance runs 80–95% and therefore contaminates 5–20% of recordings; tamper-evident masking-window log tests; playback-authorisation tests; availability-for-playback within 60 s of call end |
| **Scaling and limit** | Object storage, effectively unbounded. Limit: **egress cost on QA playback**, which is why R2's zero-egress pricing is decisive rather than merely convenient — recording retrieval is the single most egress-heavy operation in the platform |
| **Owning services** | `svc-recording` (system of record), `svc-transcript` |
| **Stage** | **MVP** (voice recording, DTMF masking, channel separation, retention) → V1 (screen recording, per-jurisdiction storage) → V2 (digital interaction replay) |
| **Build–buy–integrate** | **BUILD**. Not a partner integration: masking must be inside the media path we own, and Retell's practice of charging **+$0.01/min for PII removal** as an add-on is precisely the mistake — it is default-on and non-optional here |

### M32 — Speech Services

**Why it is an addition.** The twenty-five fold speech into "Multilingual AI", which hides the decisive engineering fact: **STT and TTS have completely different vendor landscapes, different failure modes, different unit costs and different self-hosting requirements.** Recognition is largely solved by Google Chirp across eleven African languages; synthesis is solved by nobody. A module that treats them as one thing cannot express that asymmetry, and the asymmetry is the entire self-hosted programme.

**What it does.** Routes STT and TTS requests to the right provider by language, dialect, accent, latency budget, cost and live confidence, with failover chains and per-provider circuit breakers; serves self-hosted fine-tuned models for languages no vendor sells; applies machine-readable marking to all synthetic audio with a public verification endpoint; and measures word error rate continuously against a declared per-language baseline.

| | |
|---|---|
| **Depends on** | `svc-language` (tier registry), `gw-llm`, GPU capacity in-cell or in-satellite, M30 (provider allow-lists), M18 (model promotion gates) |
| **Depended on by** | M03, M17, M27, M31, M33, M34, M36 |
| **APIs exposed** | `/speech/transcribe`, `/speech/synthesise`, `/speech/providers`, `/speech/models`, `/speech/baselines`, `/speech/marking/verify` |
| **Events emitted** | `akili.speech.provider.selected`, `akili.speech.provider.degraded`, `akili.speech.provider.failed_over`, `akili.speech.confidence.below_threshold`, `akili.speech.marking.applied`, `akili.speech.synthesis.completed`, `akili.speech.model.promoted` |
| **Events consumed** | `akili.language.tier.changed`, `akili.voice.quality.degraded`, `akili.compliance.policy.published` |
| **Data owned** | `speech_provider`, `provider_route`, `self_hosted_model`, `model_version`, `wer_baseline`, `wer_measurement`, `marking_record` |
| **Testing** | Per-language WER measured against the declared baseline with a **within-15%** release gate; TTS TTFB p95 < 250 ms and STT partial p95 < 300 ms; failover tests with each provider individually failed; marking-verification round-trip tests, which are the Art. 50 evidence; a routing test asserting `en-NG` goes to Azure — the only vendor with that locale — and never to Deepgram, which supports exactly one African language and no accented-English variants |
| **Scaling and limit** | Commercial providers scale on their side; self-hosted models scale on GPUs. Limit: **GPU capacity per cell or satellite is the binding constraint on voice concurrency**, and a satellite without a GPU is a media relay that fails D5 by construction |
| **Owning services** | `svc-speech` (system of record) |
| **Stage** | **MVP** (multi-vendor STT/TTS routing, accented English, marking) → **V1** (self-hosted tier: fine-tuned Whisper-large-v3 / MMS / W2v-BERT for STT, MMS-TTS / XTTS-v2 / Piper for TTS) → V2 (per-tenant voice cloning under consent) |
| **Build–buy–integrate** | **BUILD (wedge)** the router and self-hosted tier; **BUY** Azure (accented English — the only vendor, and it publishes no prices, which is a stated commercial dependency), Google Chirp (indigenous recognition), AssemblyAI at $0.0025/min (non-African traffic), Polly `en-ZA` Ayanda Generative and ElevenLabs Flash at ~75 ms TTFB |

### M33 — Translation & Localisation

**Why it is an addition.** T3 is a distinct runtime path, not a setting: detect → translate to a T1 pivot → reason → translate back, with glossary enforcement and a back-translation check, raised confidence thresholds and earlier escalation. It also covers a second, entirely separate concern the twenty-five ignore — product localisation, meaning the interface, notification templates, disclosure wordings, phrase banks and knowledge variants that a multilingual market requires.

**What it does.** Executes the translation-mediated conversation path with terminology glossaries, do-not-translate lists and back-translation fidelity checking; maintains curated human-authored phrase banks for T4 acknowledgement; and manages localisation of every user-facing string, template, disclosure and knowledge variant across supported locales with translation-memory reuse.

| | |
|---|---|
| **Depends on** | `svc-language`, `svc-speech`, `gw-llm`, `svc-knowledge`, `svc-config` |
| **Depended on by** | M02, M03, M04, M05, M09, M23, M27, M28 |
| **APIs exposed** | `/translation/translate`, `/translation/back-check`, `/translation/memory`, `/localisation/bundles`, `/localisation/phrase-banks`, `/localisation/disclosures` |
| **Events emitted** | `akili.speech.translation.completed`, `akili.config.template.approved` |
| **Events consumed** | `akili.speech.language.switched`, `akili.knowledge.article.published`, `akili.language.tier.changed` |
| **Data owned** | `translation_memory`, `glossary_binding`, `phrase_bank`, `phrase_bank_entry`, `localisation_bundle`, `disclosure_wording` |
| **Testing** | Back-translation fidelity thresholds per language pair with a failing gate; glossary-override tests asserting brand and product terms survive both directions; a test asserting T4 acknowledgements come **only** from the curated phrase bank and never from generation; disclosure-wording tests asserting every approved variant is present for every supported locale and channel, since Art. 50 disclosure must be locale- and channel-appropriate |
| **Scaling and limit** | Cached and memoised. Limit: **translation cost and fidelity, not throughput** — T3 doubles LLM calls per turn, which is why T3 confidence thresholds are raised and escalation is earlier by design rather than by tuning |
| **Owning services** | `svc-language` (system of record) |
| **Stage** | **MVP** (interface localisation, disclosure wordings, phrase banks) → **V1** (T3 conversation path, glossaries, back-translation) |
| **Build–buy–integrate** | **BUILD** the path and the phrase banks; **BUY** translation providers. Note the market context: commercial systems typically translate to English rather than reasoning natively, which is exactly why the T3 path is explicitly second-class and rate-limited rather than the default |

### M34 — Sentiment & Interaction Analytics

**Why it is an addition.** M14 reports on *operational* facts — volumes, times, states. Interaction analytics reports on *content*: what customers said, how they felt, which topics are emerging, which agents comply with script, where silence and overtalk occur. These are separate data products with separate pipelines, separate cost profiles and separate buyers. Amazon Connect prices conversational analytics separately at **$0.015/min**, which at 1,800 voice minutes is **$27/agent/month** — a whole seat's worth.

**What it does.** Scores sentiment and emotion trajectory across an interaction, detects topics and emerging themes without a predefined taxonomy, measures silence, overtalk, talk-time ratio and interruption, detects script and compliance-phrase adherence, and correlates all of it with outcome, CSAT, agent and queue.

| | |
|---|---|
| **Depends on** | `svc-transcript`, `svc-recording`, `gw-llm`, ClickHouse, `svc-analytics`, `svc-language` (tier gating on non-English content) |
| **Depended on by** | M12, M14, M35, M36, M37 |
| **APIs exposed** | `/interaction-analytics/sentiment`, `/interaction-analytics/topics`, `/interaction-analytics/acoustics`, `/interaction-analytics/adherence`, `/interaction-analytics/correlations` |
| **Events emitted** | `akili.analytics.sentiment.scored`, `akili.analytics.topic.emerged`, `akili.analytics.threshold.breached`, `akili.qa.quality_signal.detected` |
| **Events consumed** | `akili.speech.transcript.completed`, `akili.conversation.conversation.closed`, `akili.ticket.csat.received` |
| **Data owned** | ClickHouse `sentiment_score`, `topic_assignment`, `acoustic_metric`, `adherence_detection`; Postgres `topic_taxonomy`, `script_definition` |
| **Testing** | Sentiment agreement against human-labelled fixtures **per language**, with results published as advisory-only below T2 because a sentiment model that misreads a T3 language produces confident nonsense; topic-stability tests across time windows; acoustic-metric tests against synthetic overtalk; a cost-per-analysed-minute assertion |
| **Scaling and limit** | Batch on ClickHouse, parallel per interaction. Limit: **cost per analysed minute** — 100% analysis is only affordable on a cheap model tier, and voice is 5.4× the delivered cost of digital, so voice analytics must be sampled by policy above a configured volume |
| **Owning services** | `svc-analytics` (system of record), `svc-transcript`, `svc-qa` |
| **Stage** | **V1** (sentiment, acoustics, adherence) → V2 (unsupervised topic discovery, journey correlation) |
| **Build–buy–integrate** | **BUILD** the pipeline; **BUY** models behind `gw-llm` |

### M35 — Survey & Voice of Customer

**Why it is an addition.** The twenty-five treat CSAT as a metric. **Collection is a module**: instrument design, sampling policy, channel-appropriate delivery, response window, reminder logic, anonymity rules, response attribution to agent and interaction, and closed-loop follow-up on detractors. Without it, CSAT is either absent or borrowed from the customer's own SurveyMonkey account, in which case it cannot drive routing, QA or gamification.

**What it does.** Defines CSAT, NPS, CES and custom instruments with per-question logic; dispatches them on the right channel at the right moment under sampling and fatigue rules; collects, attributes and scores responses; and opens a closed-loop follow-up case on detractor responses with configurable thresholds.

| | |
|---|---|
| **Depends on** | `gw-channel`, `svc-campaign` (dispatch), `svc-ticket` (closed loop), `svc-customer`, M29 (survey contact is still contact), `svc-analytics`, `svc-config` (instruments) |
| **Depended on by** | M12, M13, M14, M34, M36 |
| **APIs exposed** | `/surveys/instruments`, `/surveys/dispatches`, `/surveys/responses`, `/surveys/sampling-policies`, `/surveys/closed-loop` |
| **Events emitted** | `akili.qa.survey.dispatched`, `akili.qa.survey.completed`, `akili.ticket.csat.received`, `akili.ticket.ticket.created` (closed loop) |
| **Events consumed** | `akili.conversation.conversation.closed`, `akili.voice.call.ended`, `akili.ticket.ticket.resolved`, `akili.customer.consent.changed` |
| **Data owned** | `survey_instrument`, `survey_version`, `survey_dispatch`, `survey_response`, `survey_answer`, `sampling_policy`, `fatigue_state` |
| **Testing** | Attribution tests asserting a response binds to exactly one interaction and one agent, including after a transfer; fatigue-suppression tests asserting a customer contacted four times in a week receives one survey; anonymity tests asserting an anonymised response cannot be re-identified through the analytics drill-through; consent-gate tests, since a survey dispatch is an outbound contact |
| **Scaling and limit** | Horizontal. Limit: **response rate, not throughput** — over-surveying destroys the instrument, so the sampling policy is a first-class configuration object with hard fatigue caps |
| **Owning services** | `svc-qa` (system of record for the instrument and response), `svc-campaign` (dispatch), `svc-ticket` (closed loop) |
| **Stage** | **V1** |
| **Build–buy–integrate** | **BUILD**. Not BUY: a third-party survey tool cannot attribute to an interaction, cannot respect our consent registry and would place response data outside the cell |

### M36 — Coaching & Learning

**Why it is an addition.** QA produces findings; findings without a delivery mechanism change nothing. Coaching is the module that converts an evaluation into a scheduled, tracked, evidenced intervention — and it is the mechanism by which the attrition argument becomes real, since the occupancy evidence (**78% target retaining agents ~20% longer than 85%**) only pays out if coaching time is actually protected in the schedule.

**What it does.** Creates coaching plans from QA findings, agent-assist rejection patterns and adherence data; reserves coaching slots inside the WFM schedule so the time genuinely exists; delivers micro-learning and knowledge assignments; tracks acknowledgement, completion and subsequent score movement; and closes the loop by measuring whether the intervention worked.

| | |
|---|---|
| **Depends on** | `svc-qa`, `svc-wfm` (slot reservation), `svc-knowledge`, `svc-gamification`, `svc-workflow`, `svc-identity` |
| **Depended on by** | M13, M37 |
| **APIs exposed** | `/coaching/plans`, `/coaching/sessions`, `/coaching/assignments`, `/coaching/effectiveness`, `/learning/modules` |
| **Events emitted** | `akili.qa.coaching_plan.created`, `akili.qa.coaching_session.completed`, `akili.wfm.coaching_slot.reserved` |
| **Events consumed** | `akili.qa.evaluation.released`, `akili.qa.appeal.resolved`, `akili.wfm.adherence.breached`, `akili.ai.suggestion.rejected`, `akili.wfm.schedule.published` |
| **Data owned** | `coaching_plan`, `coaching_session`, `learning_assignment`, `learning_completion`, `effectiveness_measurement` |
| **Testing** | Effectiveness measurement tests asserting pre/post score comparison uses matched interaction types; slot-reservation tests asserting coaching time survives intraday re-forecasting rather than being the first thing cut; acknowledgement audit tests, since MGA Art. 18(1) requires staff handling RG matters to be properly and routinely trained and that requires evidence |
| **Scaling and limit** | Horizontal. Limit: **supervisor capacity**, not compute — a coaching plan nobody delivers is worse than none, so the module caps open plans per supervisor by configuration |
| **Owning services** | `svc-qa` (system of record), `svc-wfm` |
| **Stage** | **V2** |
| **Build–buy–integrate** | **BUILD** plans and effectiveness; **INTEGRATE** the customer's LMS where one exists — we are not building a learning management system |

### M37 — Supervisor & Real-time Operations

**Why it is an addition.** The twenty-five name an agent desktop and analytics but not the supervisor surface, which is a distinct product with distinct users, distinct latency requirements and distinct permissions. It is also where the real-time seed path's **99.95%** availability class and sub-10-second freshness commitment are actually consumed, and where live intervention — monitor, whisper, barge, takeover, forced state change — lives.

**What it does.** Presents live queue, agent and interaction state with wallboards and intraday views; supports live monitor, whisper, barge and takeover on voice and digital; allows forced state change, re-skilling, queue re-prioritisation and overflow activation; surfaces SLA breach risk and occupancy warnings; and provides the intraday re-forecast and rebalance actions.

| | |
|---|---|
| **Depends on** | `svc-realtime`, `svc-routing`, `svc-presence`, `svc-analytics` (real-time seed path), `svc-wfm` (intraday), `gw-voice` (monitor/whisper/barge), `svc-identity` (elevated permissions) |
| **Depended on by** | M40 |
| **APIs exposed** | `/supervisor/live`, `/supervisor/wallboards`, `/supervisor/interventions`, `/supervisor/intraday`, `/supervisor/agent-actions` |
| **Events emitted** | `akili.agent.monitor.started`, `akili.voice.whisper.started`, `akili.voice.monitor.started`, `akili.voice.takeover.executed`, `akili.agent.presence.forced`, `akili.agent.occupancy.threshold_breached` |
| **Events consumed** | `akili.routing.work_item.enqueued`, `akili.routing.queue.overflowed`, `akili.agent.state.changed`, `akili.sla.breach.imminent`, `akili.wfm.occupancy.threshold_breached`, `akili.analytics.freshness.degraded` |
| **Data owned** | `wallboard_definition`, `intervention_record`, `supervisor_action` (all interventions are audited — a barge is a privacy event) |
| **Testing** | Freshness tests asserting **< 10 s measured from queryability**, not from ingestion, because the two budgets compose serially; intervention authorisation tests including the BPO case where a supervisor spans several organizations and must not monitor outside them; monitor/whisper/barge audio-path tests; a load test at 200 concurrent supervisors on a 2,000-agent tenant |
| **Scaling and limit** | Fan-out bound. Limit: `svc-realtime` subscription cardinality — a 2,000-agent wallboard subscribed by 200 supervisors is 400,000 state deltas per interval, so aggregation happens server-side and the client receives deltas, never full state |
| **Owning services** | `web-supervisor`, `svc-realtime`, `svc-analytics`, `svc-presence`, `svc-routing` |
| **Stage** | **MVP** (wallboards, live queue and agent state) → V1 (monitor/whisper/barge, intraday actions) → V2 (mobile supervisor on React Native) |
| **Build–buy–integrate** | **BUILD** |

### M38 — Sandbox & Developer Experience

**Why it is an addition.** We are contract-first and API-first (§0.2.2) and we sell to BPOs and banks whose integrators do the work. **An API-first platform without a sandbox cannot be adopted**: an integrator will not build against a production tenant with real customer data, and a bank's change process forbids it. This module is the difference between publishing an OpenAPI document and having someone use it.

**What it does.** Provisions isolated sandbox tenants with seeded, synthetic, realistic multi-tenant data; simulates channels, carriers, payment gateways and external systems so an integrator can exercise a full journey without a real WhatsApp number or a real card; provides API keys, request logs, webhook inspection, event replay and a mock LLM tier; and publishes documentation, SDKs and Postman collections generated from `packages/contracts`.

| | |
|---|---|
| **Depends on** | `svc-identity` (sandbox tenant class), `svc-integration` (connector simulators), `api-gateway`, `packages/contracts`, `packages/sdk-ts`, `packages/sdk-py` |
| **Depended on by** | M22, M39, and the entire partner motion |
| **APIs exposed** | `/sandbox/tenants`, `/sandbox/seed`, `/sandbox/simulators`, `/sandbox/request-log`, `/sandbox/replay`, plus the generated documentation portal |
| **Events emitted** | `akili.identity.sandbox.provisioned`, `akili.identity.api_key.issued` |
| **Events consumed** | `akili.config.version.published` (sandbox tracks production contracts) |
| **Data owned** | `sandbox_tenant`, `seed_dataset`, `simulator_config`, `request_log_entry` (retained 7 days) |
| **Testing** | A contract-parity test asserting the sandbox and production expose **byte-identical OpenAPI documents** — a sandbox that diverges is worse than none; seed-data realism tests including multi-organization fixtures; a hard test asserting no production data can reach a sandbox and no sandbox credential can authenticate against production; simulator fidelity tests per channel |
| **Scaling and limit** | Cheap, shared, ephemeral. Limit: sandboxes are **time-boxed and reclaimed**, because an unreclaimed sandbox estate becomes a second production environment nobody maintains |
| **Owning services** | `api-gateway`, `svc-identity`, `svc-integration` |
| **Stage** | **V1** — MVP customers are sold to directly; the first BPO or bank integration makes it mandatory |
| **Build–buy–integrate** | **BUILD**; documentation site generated from **OSS-SELFHOST** tooling over `packages/contracts` |

### M39 — Migration & Data Import

**Why it is an addition.** **Nobody buys a contact centre platform without migrating history**, and migration is the single largest objection in this market — which is precisely why the wedge is designed to avoid it. But at the platform sale it becomes unavoidable, and it is a real product: Part XXI prices migration from an incumbent at **from $12,000**, and Part XXI §21.9.6 makes it a BPO incentive. Treating it as a professional-services activity rather than a module means rebuilding it per deal.

**What it does.** Extracts, maps, validates and loads historical tickets, conversations, contacts, knowledge articles, recordings, custom fields, users, queues and configuration from named incumbents (Zendesk, Genesys, NICE, Freshdesk, Salesforce Service Cloud, on-premise PBX CDR sets) with dry-run, reconciliation reporting, idempotent re-runnable loads and a documented rollback. Preserves original identifiers so the customer's own reports still tie out.

| | |
|---|---|
| **Depends on** | `svc-integration`, `svc-ticket`, `svc-conversation`, `svc-customer`, `svc-knowledge`, `svc-recording`, `svc-identity`, `svc-config`, M38 |
| **Depended on by** | M28 (historical case visibility), M14 (historical reporting continuity) |
| **APIs exposed** | `/migration/projects`, `/migration/extracts`, `/migration/mappings`, `/migration/dry-runs`, `/migration/loads`, `/migration/reconciliation`, `/import/bulk/{domain}` |
| **Events emitted** | `akili.integration.import.completed`, `akili.integration.migration.completed`, `akili.analytics.backfill.completed` |
| **Events consumed** | `akili.integration.sync.completed` |
| **Data owned** | `migration_project`, `source_mapping`, `extract_batch`, `load_result`, `reconciliation_report`, `external_id_index` |
| **Testing** | Reconciliation tests asserting record counts, sums and referential integrity match the source **exactly**, with a named tolerance of zero on counts; idempotency tests asserting a re-run creates no duplicates; dry-run fidelity tests asserting the dry-run report predicts the real load; rollback tests; a test asserting imported history does **not** enter the Resolution Ledger or restate billing periods |
| **Scaling and limit** | Batch, throttled to protect live traffic. Limit: **the source system's export API**, always — every migration is rate-limited by the incumbent, and the design response is resumable checkpointed extraction rather than a bigger loader |
| **Owning services** | `svc-integration` (system of record for the migration project), plus per-domain bulk import endpoints on each owning service |
| **Stage** | **V1** (two named incumbents) → V2 (five-plus, self-serve dry-run) |
| **Build–buy–integrate** | **BUILD**. Per-source extractors are the recurring cost and are built as connectors on the Connector SDK, so each new incumbent is a connector, not a project |

### M40 — Business Continuity Console

**Why it is an addition.** We publish availability SLAs, a 99.99% voice commitment at Enterprise tier, and per-country TTFAB SLOs. Those commitments require an operational surface — and continuity in a contact centre is not generic infrastructure DR, because the failure modes are domain-specific: carrier failure, WABA suspension, LLM provider outage, speech provider degradation, cell loss. RPO/RTO is also not uniform: a hard-localisation cell **has no lawful second location**, so its cell-loss RTO is 4–24 hours and must be disclosed, not defaulted.

**What it does.** Presents live dependency health across carriers, channels, model providers, speech providers, cells and satellites; executes and rehearses documented failover playbooks (carrier drain, channel fallback, model chain override, degraded-AI mode, cell evacuation where lawful); manages planned-maintenance windows with customer notification; and records drill evidence and RPO/RTO attainment per scenario.

| | |
|---|---|
| **Depends on** | M25 (health signals), `svc-telephony`, `gw-channel`, `gw-llm`, `svc-speech`, `svc-config` (failover policy), `svc-notify`, M30 (lawful failover targets) |
| **Depended on by** | The platform-level commitments in §0.11, and every Enterprise contract |
| **APIs exposed** | `/continuity/dependencies`, `/continuity/playbooks`, `/continuity/executions`, `/continuity/drills`, `/continuity/maintenance-windows`, `/status` (public) |
| **Events emitted** | `akili.voice.carrier.drained`, `akili.speech.provider.failed_over`, `akili.integration.connector.suspended`, `akili.config.version.published` (policy overrides), `akili.compliance.notification.filed` (where an outage is a reportable event) |
| **Events consumed** | `akili.voice.carrier.failed_over`, `akili.speech.provider.degraded`, `akili.integration.connector.health_changed`, `akili.analytics.freshness.degraded`, `akili.billing.budget.exhausted` |
| **Data owned** | `dependency_registry`, `playbook`, `playbook_execution`, `drill_record`, `maintenance_window`, `rto_attainment` |
| **Testing** | Game-day exercises executed against staging with each dependency individually failed, with attainment recorded; a test asserting a playbook cannot select a failover target outside the tenant's lawful jurisdictions; public status-page accuracy tests; a test asserting degraded-AI mode still terminates in "route to human" on every channel, per §0.2.6 |
| **Scaling and limit** | One console per cell plus a cross-cell view. Limit: **the honest one is human** — a playbook nobody has rehearsed is documentation, which is why drill evidence is a first-class record rather than a report |
| **Owning services** | **No single owner in §0.5.** Composed from `web-admin`, `svc-config`, `svc-telephony` and `svc-compliance`. §3.5 records this as a gap requiring an ownership decision |
| **Stage** | **V1** (dependency health, carrier and provider failover, status page) → V2 (rehearsed playbooks, drill evidence, cell evacuation) |
| **Build–buy–integrate** | **BUILD** on **OSS-SELFHOST** telemetry |

### M41 — Resolution Ledger & Usage Metering

**Why it is an addition.** D6 states the Resolution Ledger is a **first-class, auditable, exportable domain object** and that buyers will contest it. An object that is the invoice, that carries a customer veto, a dispute workflow with published SLAs, a no-retroactive-re-rating rule and a tier-dependent verification basis is a module, not a table inside billing. It is also the artefact the entire commercial model rests on: get it wrong and every dashboard, forecast and invoice disagrees.

**What it does.** Records every resolution claim with its full evidentiary basis — channel, language and effective tier, verification method, tool-call evidence, escalation history, reopen status, merge lineage and cost — and classifies it as **Verified** (billable), **Contained** (free) or **Assisted Escalation** (free). Exposes the ledger to the customer for inspection, export and dispute, and enforces the canonical automation-eligible denominator so containment rate is falsifiable.

| | |
|---|---|
| **Depends on** | `svc-ai-orchestrator` (claims), `svc-qa` (human and non-AI verification), `svc-ticket` (reopen and merge rules), `svc-language` (tier-dependent verification basis), `svc-billing`, `svc-audit` (**blocking** — every ledger write) |
| **Depended on by** | M21, M14 (reconciliation), M11 (containment input), and the entire commercial model |
| **APIs exposed** | `/ledger/entries`, `/ledger/export`, `/ledger/disputes`, `/ledger/denominators`, `/ledger/verification-bases` |
| **Events emitted** | `akili.ai.resolution.claimed`, `akili.ticket.resolution.claimed`, `akili.ticket.resolution.verified`, `akili.ticket.resolution.disputed`, `akili.billing.resolution.recorded`, `akili.billing.resolution.credited` |
| **Events consumed** | `akili.ai.session.ended`, `akili.ai.handover.requested`, `akili.ticket.ticket.reopened`, `akili.ticket.ticket.merged`, `akili.qa.evaluation.released`, `akili.compliance.signal.detected` |
| **Data owned** | `resolution_claim`, `resolution_verification`, `resolution_dispute`, `eligibility_snapshot`, `denominator_record` |
| **Testing** | Contractual rule tests, each mapping to a published commitment: a silence timeout never counts; any escalation voids the claim; a **T4** language can produce no claim at all; a guardrail compliance interrupt voids the claim; a reopen voids and re-evaluates; on merge only the survivor may produce a billable resolution; and a **T3** claim requires a non-AI verification basis, because §0.9 makes AI evaluation advisory only at T3. Plus a no-retroactive-re-rating test and a reconciliation test against both OLTP and ClickHouse |
| **Scaling and limit** | Append-only, partitioned. Limit: **dispute volume, not write volume** — the design target is disputes below 2% of billed resolutions, and the mechanism is transparency, since a buyer who trusts the ledger stops auditing it |
| **Owning services** | `svc-billing` (system of record), `svc-ai-orchestrator`, `svc-qa` |
| **Stage** | **MVP** — the first invoice depends on it |
| **Build–buy–integrate** | **BUILD (wedge)** |

### M42 — Fraud & Abuse Control

**Why it is an addition.** Two distinct fraud surfaces exist and the twenty-five address neither. **Toll fraud** is an existential unit-economics risk: a compromised SIP credential dialling premium international destinations at $0.53–$1.08/min to Morocco or Zambia can generate five figures of cost overnight, and we carry that cost. **Contact-centre social engineering** — account takeover through the support channel — is the attack path banks and iGaming operators actually worry about, and an AI agent that can be talked into a Tier 2 action is a new attack surface.

**What it does.** Evaluates every outbound call attempt against velocity, destination, pattern and spend rules before dialling, with automatic credential suspension and spend caps; detects account-takeover signals in support interactions (identity-answer anomalies, channel-switch patterns, verification retry velocity, voice-mismatch indicators); and enforces per-tenant, per-API-key rate and spend limits at the edge.

| | |
|---|---|
| **Depends on** | `svc-telephony`, `svc-guardrail`, `api-gateway`, `svc-customer`, `svc-audit`, `svc-billing` (spend signals) |
| **Depended on by** | M16, M26, M45, and the unit-cost model itself |
| **APIs exposed** | `/fraud/rules`, `/fraud/evaluations`, `/fraud/blocks`, `/fraud/spend-caps`, `/fraud/atc-signals` |
| **Events emitted** | `akili.voice.fraud.blocked`, `akili.voice.number.suspended`, `akili.identity.session.revoked`, `akili.compliance.signal.detected`, `akili.ai.guardrail.triggered` |
| **Events consumed** | `akili.voice.call.initiated`, `akili.billing.usage.metered`, `akili.customer.verification.completed`, `akili.identity.authorization.denied` |
| **Data owned** | `fraud_rule`, `fraud_evaluation`, `fraud_block`, `spend_cap`, `atc_signal` |
| **Testing** | Fraud-rule evaluation asserted on **100% of outbound attempts**, with a test proving evaluation is synchronous and pre-dial rather than post-hoc; velocity-attack simulations; spend-cap tests asserting a hard stop, not a warning; ATO detection recall against a labelled corpus; a false-positive budget test, because a fraud rule that blocks legitimate collections calls costs more than the fraud |
| **Scaling and limit** | Inline, must stay under the 50 ms carrier-selection budget. Limit: rules must be evaluable in constant time against cached counters — anything requiring a database round trip cannot be inline and must be a post-hoc detection instead |
| **Owning services** | `svc-telephony` (voice fraud), `svc-guardrail` (interaction fraud), `api-gateway` (edge limits) |
| **Stage** | **MVP** (toll-fraud rules, spend caps, edge limits) → V1 (ATO signals) → V2 (voice-mismatch indicators) |
| **Build–buy–integrate** | **BUILD** rules and enforcement; **BUY** destination risk intelligence |

### M43 — Vertical Pack Management

**Why it is an addition.** §0.14 defines a vertical pack as "a configuration bundle for an industry — configuration, never code", and the horizontal ICP treats banking, telco, BPO, insurance and iGaming as equals. That promise needs a mechanism: authoring, versioning, dependency declaration, installation, upgrade and drift detection for bundles spanning queues, fields, workflows, prompts, scorecards, KB templates and compliance rules. Without it, a vertical pack quietly becomes a fork.

**What it does.** Packages a coherent set of configuration objects across namespaces into a versioned, installable bundle with declared dependencies and conflict detection; installs it into a tenant with a preview and a rollback; detects and reports tenant drift from the pack baseline; and upgrades a pack without discarding tenant customisation.

| | |
|---|---|
| **Depends on** | `svc-config`, `svc-workflow`, `svc-aiops` (prompt versions in the pack), `svc-compliance` (pack-bundled jurisdiction rules), `svc-identity`, Unleash/OpenFeature (capability gating) |
| **Depended on by** | M19, and the entire horizontal-ICP claim |
| **APIs exposed** | `/vertical-packs`, `/vertical-packs/{id}/versions`, `/vertical-packs/install`, `/vertical-packs/preview`, `/vertical-packs/drift`, `/vertical-packs/upgrade` |
| **Events emitted** | `akili.config.vertical_pack.applied`, `akili.config.version.published` |
| **Events consumed** | `akili.config.version.published`, `akili.billing.entitlement.changed` |
| **Data owned** | `vertical_pack`, `pack_version`, `pack_object`, `pack_installation`, `drift_report` |
| **Testing** | Install/rollback round-trip tests per pack; conflict-detection tests where two packs claim the same queue or field; upgrade tests asserting tenant customisation survives; a **hard test asserting no pack contains executable code** — the moment one does, principle 1 has been abandoned; end-to-end journey tests per vertical (a bank complaint, an insurance claim, an iGaming self-exclusion, a telco top-up, a BPO end-client onboarding) |
| **Scaling and limit** | Configuration-scale. Limit: pack count times namespace breadth — above roughly a dozen packs, conflict detection needs a declared object-ownership model rather than pairwise comparison |
| **Owning services** | `svc-config` (system of record) |
| **Stage** | **V1** (two packs: iGaming and banking) → V2 (five packs, partner-authored packs) |
| **Build–buy–integrate** | **BUILD** the mechanism; pack **content** is authored by us and by partners, and is the cheapest differentiation we own |

### M44 — Environment Readiness & Endpoint Diagnostics

**Why it is an addition.** §0.5 commits to shipping an Environment Readiness Check as a pre-sales and onboarding tool, but no module in the twenty-five owns it. It exists because our browser baseline is Chrome/Edge 111+, which means **Chrome ≤ 109 — the ceiling on Windows 7 — is unsupported**, and the BPO install base does contain such machines. Discovering an unsupported fleet during onboarding is recoverable; discovering it after go-live is not.

**What it does.** Runs from a URL on a prospective agent's actual machine and reports browser and version, operating system, RAM, CPU class, screen resolution, audio input and output devices, microphone permission state, WebRTC connectivity including TURN reachability, jitter, packet loss and round-trip time, and DNS and TLS path health — scored against the Part VIII §8.2 requirements. Produces a shareable fleet report and continues as a live in-desktop diagnostic.

| | |
|---|---|
| **Depends on** | `widget-web` (delivery), `gw-voice` / M15 (media probes), `svc-config` (requirement thresholds), M25 (telemetry) |
| **Depended on by** | M05 (in-desktop diagnostics), the sales motion, and every onboarding |
| **APIs exposed** | `/readiness/checks`, `/readiness/reports`, `/readiness/requirements`, `/readiness/fleet-summary` |
| **Events emitted** | `akili.voice.quality.degraded` (live in-desktop path), plus telemetry to ClickHouse |
| **Events consumed** | `akili.config.version.published` (requirement threshold changes) |
| **Data owned** | `readiness_check`, `readiness_report`, `requirement_profile`, `fleet_summary` |
| **Testing** | Detection-accuracy tests across a browser and OS matrix including deliberately unsupported combinations; a test asserting Chrome 109 is reported as **unsupported with a clear remediation**, not as a warning; TURN-blocked network tests; a test asserting the check itself runs on an unsupported browser, since a readiness tool that requires a supported browser is useless |
| **Scaling and limit** | Static delivery plus a lightweight report endpoint. Limit: none material — it is deliberately the cheapest module in the platform and the one with the highest sales leverage per line of code |
| **Owning services** | `widget-web`, `web-admin`, `svc-config` |
| **Stage** | **MVP** — it is a pre-sales instrument, so it must precede the first sale |
| **Build–buy–integrate** | **BUILD** |

### M45 — Customer Identity Verification

**Why it is an addition.** §0.10.5 requires that **Tier 1 tools demand verified customer authentication** and Tier 2 requires authentication plus a confirmation turn — but nothing in the twenty-five owns customer-side verification. Without this module the tool tiers are unenforceable, which means every account-specific AI answer is either unauthorised or blocked. It is also the module that carries knowledge-based authentication, OTP, and the iGaming and banking KYC touchpoints, and it is a compliance surface in its own right: an AI agent that verifies a caller badly is a bank's worst outcome.

**What it does.** Executes configurable verification flows — knowledge-based questions, OTP over SMS, WhatsApp or email, portal-session assertion, external IdP or core-banking assertion — and issues a scoped, time-bounded verification assertion that tool authorisation consumes. Records the basis, the attempts and the outcome, and enforces retry velocity limits. Never makes a KYC or AML *decision*, which is Tier 4 and prohibited to AI.

| | |
|---|---|
| **Depends on** | `svc-customer`, `svc-workflow` (flow execution), `svc-guardrail`, `svc-integration` (external assertion sources), M29, M42, `svc-audit` |
| **Depended on by** | M02, M03, M04, M28, and every Tier 1, 2 and 3 tool call |
| **APIs exposed** | `/verification/flows`, `/verification/challenges`, `/verification/assertions`, `/verification/policies` |
| **Events emitted** | `akili.customer.verification.completed`, `akili.compliance.signal.detected` (on anomaly), `akili.ai.guardrail.triggered` |
| **Events consumed** | `akili.conversation.conversation.created`, `akili.voice.call.answered`, `akili.customer.identity.linked` |
| **Data owned** | `verification_flow`, `verification_challenge`, `verification_attempt`, `verification_assertion`, `verification_policy` |
| **Testing** | A hard test asserting **no Tier 1 tool executes without a valid, unexpired, correctly-scoped assertion**; retry-velocity tests; assertion-scope tests asserting a verification for one purpose cannot authorise another; a test asserting KYC approval, AML determination and vulnerability assessment are **unreachable** by the AI under every configuration, since those are Tier 4; per-language KBA tests, because a knowledge-based question mistranscribed at T3 is a false rejection |
| **Scaling and limit** | Inline, cached assertions. Limit: OTP delivery latency and cost per verification, which is why portal-session and IdP assertions are preferred where available |
| **Owning services** | `svc-customer` (system of record for the assertion), `svc-workflow`, `svc-guardrail` |
| **Stage** | **MVP** (KBA and OTP) → V1 (external assertion, portal session) → V2 (voice biometrics — noting Amazon Voice ID reached end of support on 20 May 2026, so this is a build-or-partner decision, not a buy) |
| **Build–buy–integrate** | **BUILD** the flow engine and assertion model; **BUY** OTP transport; **INTEGRATE** customer IdP and core-banking assertions |

---

## 3.4 Module dependency matrix

**Hard** means the dependent module is non-functional without it. **Soft** means it degrades but continues. Build tier is derived: a module may not be built before every module it hard-depends on. Ties inside a tier are free ordering.

| # | Module | Hard depends on | Soft depends on | Depended on by | Tier |
|---|---|---|---|---|---|
| M19 | Administration | — | M24 | All | **T0** |
| M20 | Security | M19 | M24 | All | **T0** |
| M24 | Audit & Compliance | M19, M20 | M25 | All | **T0** |
| M25 | Monitoring & Observability | — | — | All, M40 | **T0** |
| M30 | Data Residency & Jurisdiction | M19, M20, M24 | M25 | M02, M03, M17, M21, M22, M31, M32, M40 | **T0** |
| M01 | Omnichannel Contact Management | M19, M20, M29 | M08, M24, M30 | M02, M04, M05, M06, M26, M28, M35, M37 | **T1** |
| M08 | CRM / Customer 360 | M19, M20 | M22, M24, M29 | M01, M02–M04, M06, M07, M26, M28, M29, M34, M35, M45 | **T1** |
| M29 | Consent & Preference | M08, M24 | M30 | M01, M23, M26, M28, M35, M45 | **T1** |
| M06 | ACD | M19, M20 | M11, M17, M25 | M01–M05, M07, M12, M26, M27, M37, M40 | **T1** |
| M16 | Telephony / SIP | M19, M20, M30 | M21, M24, M42 | M03, M06, M15, M21, M26, M31, M40, M41, M42 | **T1** |
| M15 | WebRTC | M16, M20 | M25 | M03, M05, M16, M28, M31, M37, M44 | **T1** |
| M44 | Environment Readiness | M15, M19 | M25 | M05, sales, onboarding | **T1** |
| M07 | Ticketing & Case | M06, M08, M19, M20 | M10, M24 | M04, M08, M10, M12, M14, M28, M35, M39, M41, M45 | **T2** |
| M05 | Human Agent Desktop | M01, M06, M07, M15, M19, M20 | M09, M27 | M12, M13, M27, M36, M37, M44 | **T2** |
| M10 | Workflow Automation | M19, M20 | M07, M22, M23 | M07, M11, M12, M23, M26, M29, M35, M36, M40, M43, M45 | **T2** |
| M23 | Notifications | M19, M20, M29 | M10 | M07, M10–M12, M24, M26, M37, M40 | **T2** |
| M14 | Analytics & Reporting | M19, M20, M25 | All emitters | M11–M13, M26, M34, M35, M37, M41 | **T2** |
| M17 | Multilingual AI | M19, M32 | M18 | M02–M04, M06, M09, M12, M13, M32, M33, M41 | **T2** |
| M32 | Speech Services | M17, M30 | M18, M25 | M03, M17, M27, M31, M33, M34, M36 | **T2** |
| M31 | Recording & Capture | M15, M16, M20, M24, M30 | M32 | M03, M12, M24, M34, M36, M39 | **T2** |
| M33 | Translation & Localisation | M17, M32 | M09 | M02–M05, M09, M23, M27, M28 | **T2** |
| M09 | Knowledge Management | M19, M20 | M17, M22, M33 | M02–M04, M27, M28, M33, M36 | **T3** |
| M02 | AI Text Agent | M01, M09, M17, M18, M20, M30 | M08, M22, M45 | M06, M07, M21, M12, M14, M27, M41 | **T3** |
| M04 | AI Email Agent | M01, M02, M07 | M09, M08 | M07, M14, M41 | **T3** |
| M18 | AI Governance | M19, M20, M25 | M12 | M02–M04, M12, M17, M27, M32 | **T3** |
| M45 | Customer Identity Verification | M08, M10, M20, M24, M29 | M22, M42 | M02–M04, M28, all Tier 1–3 tools | **T3** |
| M42 | Fraud & Abuse Control | M16, M20, M24 | M08, M21 | M16, M26, M45, the unit-cost model | **T3** |
| M41 | Resolution Ledger & Metering | M02, M07, M17, M24 | M12, M14 | M11, M14, M21 | **T3** |
| M21 | Billing & Subscription | M16, M19, M24, M41 | M14, M22 | M19, M26, all metered modules | **T3** |
| M03 | AI Voice Agent | M02, M15, M16, M17, M31, M32 | M27, M41 | M06, M12, M31, M34, M41 | **T4** |
| M22 | Integration Platform | M19, M20, M24 | M10 | M02–M04, M08, M09, M11, M26, M28, M38, M39, M45 | **T4** |
| M26 | Outbound & Campaign | M01, M08, M16, M29, M06 | M21, M23, M30 | M14, M35, M37, M41 | **T4** |
| M27 | Agent Assist | M05, M09, M18, M32, M33 | M34, M45 | M05, M12, M36 | **T4** |
| M28 | Self-Service Portal | M07, M09, M20, M29, M45 | M15, M39 | M35 | **T4** |
| M37 | Supervisor & Real-time Ops | M06, M14, M20 | M11, M15, M31 | M40 | **T4** |
| M38 | Sandbox & Developer Experience | M19, M20, M22 | M25 | M22, M39, partner motion | **T4** |
| M39 | Migration & Data Import | M07, M08, M09, M22, M31 | M14, M38 | M14, M28 | **T4** |
| M11 | Workforce Management | M06, M14, M19 | M22, M41 | M06, M12, M36, M37, M40 | **T5** |
| M12 | Quality Assurance | M06, M14, M19, M31, M17 | M18, M27, M34, M35 | M13, M14, M27, M36, M41 | **T5** |
| M34 | Sentiment & Interaction Analytics | M14, M31, M32 | M17, M35 | M12, M14, M35–M37 | **T5** |
| M35 | Survey & Voice of Customer | M01, M07, M14, M29 | M26, M28, M34 | M12–M14, M34, M36 | **T5** |
| M36 | Coaching & Learning | M11, M12, M09 | M13, M27, M31 | M13, M37 | **T5** |
| M13 | Gamification | M12, M14, M19 | M11, M35, M36 | M36, M37 | **T5** |
| M40 | Business Continuity Console | M16, M25, M30, M37 | M23, M32 | Platform commitments, Enterprise contracts | **T5** |
| M43 | Vertical Pack Management | M10, M18, M19, M24 | M21 | M19, the horizontal-ICP claim | **T5** |

### 3.4.1 Derived build order

| Tier | Modules | Why this tier cannot be reordered |
|---|---|---|
| **T0 — Foundations** | M19, M20, M24, M25, M30 | Nothing may be built before isolation, audit and observability exist. Retrofitting RLS on both keys, or a cell boundary, is a rewrite (§0.6). Building a service without its SLO breaches §0.13 on the first sprint. |
| **T1 — Contact spine** | M01, M06, M08, M15, M16, M29, M44 | The channel layer, the router, the customer and the consent basis. M29 sits here and not later because M01 cannot lawfully send one outbound message without it. |
| **T2 — Work, case and language** | M05, M07, M10, M14, M17, M23, M31, M32, M33 | The human product. Language and speech land here rather than with AI because M06 needs `required_language` and M31 needs masking from the first recorded call. |
| **T3 — AI and money** | M02, M04, M09, M18, M21, M41, M42, M45 | AI cannot ship before governance (M18), grounding (M09), verification (M45) or the ledger (M41). M42 is here, not later, because toll fraud is an unbounded cost from the first outbound call. |
| **T4 — Voice, integration, outbound** | M03, M22, M26, M27, M28, M37, M38, M39 | Everything gated on a satellite footprint, an integrator, or a platform sale rather than a wedge sale. |
| **T5 — Workforce, quality, packaging** | M11, M12, M13, M34, M35, M36, M40, M43 | Everything that needs a running operation and accumulated history to be worth anything. |

**One rule the matrix encodes:** no module in T3 or above may be started while a T0 module lacks its SLO, its runbook or its isolation test. The ordering exists to make that check mechanical.

---

## 3.5 Module-to-service map

### 3.5.1 Module → owning services

The **system of record** is the single service that owns the module's authoritative state. Participants implement parts of the module but do not own its data.

| Module | System of record | Participants | Apps |
|---|---|---|---|
| M01 Omnichannel | `gw-channel` (envelope), `svc-conversation` (thread) | `svc-email`, `svc-realtime` | `widget-web` |
| M02 AI Text Agent | `svc-ai-orchestrator` | `gw-llm`, `svc-rag`, `svc-guardrail`, `svc-language` | — |
| M03 AI Voice Agent | `svc-ai-orchestrator` | `svc-speech`, `gw-voice`, `svc-transcript`, `gw-llm` | — |
| M04 AI Email Agent | `svc-email` | `svc-ai-orchestrator`, `svc-rag` | — |
| M05 Agent Desktop | — (a view; owns no domain data) | `svc-realtime`, `svc-presence` | `web-agent` |
| M06 ACD | `svc-routing` | `svc-presence`, `svc-config` | — |
| M07 Ticketing & Case | `svc-ticket` | `svc-sla`, `svc-workflow` | — |
| M08 Customer 360 | `svc-customer` | `svc-integration` | — |
| M09 Knowledge | `svc-knowledge` | `svc-rag` | — |
| M10 Workflow | `svc-workflow` | `svc-config` | — |
| M11 WFM | `svc-wfm` | `svc-presence`, `svc-analytics` | — |
| M12 QA | `svc-qa` | `svc-transcript`, `gw-llm` | — |
| M13 Gamification | `svc-gamification` | `svc-qa`, `svc-analytics` | — |
| M14 Analytics | `svc-analytics` | `job-ingest` | `web-supervisor` |
| M15 WebRTC | `gw-voice` | `svc-identity` (tokens) | `widget-web`, `web-agent` |
| M16 Telephony / SIP | `svc-telephony` | `gw-voice` | — |
| M17 Multilingual AI | `svc-language` | `svc-speech`, `svc-aiops` | — |
| M18 AI Governance | `svc-aiops` | `gw-llm`, `svc-guardrail` | — |
| M19 Administration | `svc-config` (definitions), `svc-identity` (principals) | `svc-audit` | `web-admin` |
| M20 Security | `svc-identity` | `api-gateway`, `svc-guardrail`, `svc-audit` | — |
| M21 Billing | `svc-billing` | `svc-telephony`, `gw-llm` | `web-admin` |
| M22 Integration Platform | `svc-integration` | `svc-workflow` | `web-admin` |
| M23 Notifications | `svc-notify` | `svc-identity` | — |
| M24 Audit & Compliance | `svc-audit`, `svc-compliance` | every service as emitter | `web-admin` |
| M25 Monitoring | **none** — platform stack + `packages/telemetry` | every service as emitter | — |
| M26 Outbound & Campaign | `svc-campaign` | `svc-telephony`, `gw-channel`, `svc-routing` | `web-admin` |
| M27 Agent Assist | `svc-agent-assist` | `svc-transcript`, `svc-rag`, `gw-llm` | `web-agent` |
| M28 Self-Service Portal | `svc-ticket`, `svc-knowledge` | `svc-conversation`, `svc-customer` | `web-portal`, `widget-web` |
| M29 Consent & Preference | `svc-customer` (record), `svc-compliance` (policy) | `svc-campaign`, `gw-channel` | `web-admin`, `web-portal` |
| M30 Data Residency | `svc-compliance` (policy), `svc-identity` (placement) | `gw-llm` (enforcement) | `web-admin` |
| M31 Recording & Capture | `svc-recording` | `svc-transcript`, `gw-voice`, `svc-guardrail` | `web-agent`, `web-supervisor` |
| M32 Speech Services | `svc-speech` | `svc-language`, `svc-aiops` | — |
| M33 Translation & Localisation | `svc-language` | `svc-knowledge`, `svc-config` | all apps |
| M34 Interaction Analytics | `svc-analytics` | `svc-transcript`, `svc-qa` | `web-supervisor` |
| M35 Survey & VoC | `svc-qa` | `svc-campaign`, `svc-ticket`, `gw-channel` | `web-portal` |
| M36 Coaching & Learning | `svc-qa` | `svc-wfm`, `svc-knowledge`, `svc-gamification` | `web-supervisor` |
| M37 Supervisor & Real-time Ops | `svc-realtime` (transport), `svc-routing` + `svc-presence` (state) | `svc-analytics`, `gw-voice` | `web-supervisor` |
| M38 Sandbox & DX | `svc-identity` (sandbox tenant class) | `api-gateway`, `svc-integration` | — |
| M39 Migration & Import | `svc-integration` | every domain service's bulk import | `web-admin` |
| M40 Business Continuity | **none** — composed | `svc-config`, `svc-telephony`, `svc-compliance` | `web-admin` |
| M41 Resolution Ledger | `svc-billing` | `svc-ai-orchestrator`, `svc-qa`, `svc-ticket` | `web-admin` |
| M42 Fraud & Abuse | `svc-telephony` (voice), `svc-guardrail` (interaction) | `api-gateway` | `web-admin` |
| M43 Vertical Packs | `svc-config` | `svc-workflow`, `svc-aiops`, `svc-compliance` | `web-admin` |
| M44 Environment Readiness | `svc-config` (thresholds) | `gw-voice` | `widget-web`, `web-admin` |
| M45 Identity Verification | `svc-customer` | `svc-workflow`, `svc-guardrail`, `svc-integration` | `web-portal` |

### 3.5.2 Service → modules (proving no service is orphaned)

All **37 services and 5 apps** of §0.5 appear. No entry is empty.

| Service | Modules it owns or participates in |
|---|---|
| `api-gateway` | M20, M38, M42 |
| `svc-realtime` | M01, M05, M27, M37 |
| `web-agent` | M05, M15, M27, M31 |
| `web-admin` | M19, M21, M22, M24, M26, M29, M30, M39, M40, M41, M42, M43, M44 |
| `web-supervisor` | M14, M31, M34, M36, M37 |
| `web-portal` | M28, M29, M35, M45 |
| `widget-web` | M01, M15, M28, M33, M44 |
| `gw-channel` | M01, M26, M29, M35 |
| `gw-voice` | M03, M15, M16, M31, M37, M44 |
| `svc-telephony` | M16, M21, M26, M40, M42 |
| `svc-conversation` | M01, M28 |
| `svc-email` | M01, M04 |
| `svc-recording` | M31 |
| `svc-transcript` | M03, M12, M27, M31, M34 |
| `svc-campaign` | M26, M29, M35 |
| `svc-routing` | M06, M26, M37 |
| `svc-presence` | M05, M06, M11, M37 |
| `svc-workflow` | M07, M10, M22, M43, M45 |
| `svc-sla` | M07 |
| `svc-customer` | M08, M29, M45 |
| `svc-ticket` | M07, M28, M35, M41 |
| `svc-knowledge` | M09, M28, M33, M36 |
| `gw-llm` | M02, M03, M12, M18, M21, M27, M30 |
| `svc-ai-orchestrator` | M02, M03, M04, M41 |
| `svc-rag` | M02, M09, M27 |
| `svc-speech` | M03, M17, M32 |
| `svc-language` | M17, M32, M33 |
| `svc-guardrail` | M18, M20, M31, M42, M45 |
| `svc-agent-assist` | M27 |
| `svc-aiops` | M17, M18, M32, M43 |
| `svc-wfm` | M11, M36 |
| `svc-qa` | M12, M34, M35, M36 |
| `svc-gamification` | M13, M36 |
| `svc-analytics` | M11, M13, M14, M34, M37 |
| `job-ingest` | M14 |
| `svc-identity` | M19, M20, M23, M30, M38 |
| `svc-config` | M06, M10, M19, M33, M40, M43, M44 |
| `svc-audit` | M19, M20, M24, M41, M42 |
| `svc-billing` | M21, M41 |
| `svc-notify` | M23 |
| `svc-integration` | M08, M22, M39, M45 |
| `svc-compliance` | M24, M29, M30, M40 |

### 3.5.3 The two acknowledged ownership gaps

Both are deliberate but both need a recorded decision, because §0.2.3 requires one owner per domain.

| Gap | Situation | Proposed resolution |
|---|---|---|
| **M25 Monitoring & Observability has no owning service** | Correct in kind — telemetry is not a domain and must not compete with customer traffic on NATS. But §0.5 asserts every service has an SLO, a runbook and OTel instrumentation, and nothing owns the machinery that makes that true. | Record as a **platform capability** owned by `packages/telemetry` plus the SigNoz/GlitchTip/Langfuse stack, with a named owning engineer rather than a service. Add to §0.5 as a non-service entry so it is not invisible. |
| **M40 Business Continuity Console has no owning service** | Composed from four services with no system of record for a playbook, a drill record or an RTO attainment. Those are durable, auditable objects and something must own them. | Assign the playbook and drill records to **`svc-config`** (they are versioned tenant and platform configuration) and the attainment record to **`svc-compliance`** (it is contractual evidence). No new service. |

---

## 3.6 Delivery-stage summary

| Module | MVP | V1 | V2 | Enterprise |
|---|---|---|---|---|
| M01 Omnichannel Contact Management | ● web chat, WhatsApp, email, SMS | ○ USSD, social, outbound | ○ Telegram, RCS, Apple/Google | |
| M02 AI Text Agent | ● | | | |
| M03 AI Voice Agent | | ● | ○ multi-intent, interruption tuning | |
| M04 AI Email Agent | ● ingest, threading, drafted reply | ○ autonomous reply | | |
| M05 Human Agent Desktop | ● | | ○ Tauri wrapper | |
| M06 ACD | ● | | | |
| M07 Ticketing & Case Management | ● core + SLA | ○ Ticketing Pro | | |
| M08 CRM / Customer 360 | ● profile, resolution | ○ segments, federation | ○ risk indicators | |
| M09 Knowledge Management | ● authoring, retrieval, citations | ○ variants, ingestion, gaps | ○ Qdrant, reranking | |
| M10 Workflow Automation | ● | ○ Temporal, approvals | ○ visual builder | |
| M11 Workforce Management | | ● | ○ multi-site, bidding | |
| M12 Quality Assurance | | ● | | |
| M13 Gamification | | | ● | |
| M14 Analytics & Reporting | ● standard reports, wallboards | ○ custom builder, exports | ○ cohort, journey | |
| M15 WebRTC | ● agent softphone | ○ customer-initiated | ○ video, co-browse | |
| M16 Telephony / SIP | ● ZA + one CPaaS fallback | ○ KE/NG interconnect, LCR, BYOC | ○ 5+ countries, wholesale | |
| M17 Multilingual AI | ● registry, detection, T4 enforcement | ○ T3 path, glossaries | ○ transliteration, dialects | |
| M18 AI Governance | ● registry, pinning, evals | ○ promotion gates, probe | ○ red-teaming | |
| M19 Administration | ● | | | |
| M20 Security | ● | | | |
| M21 Billing & Subscription | ● one currency | ○ multi-currency, per-org, budgets | ○ committed volume | |
| M22 Integration Platform | ● webhooks, credentials, 3 connectors | ○ Connector SDK, sync | ○ marketplace | |
| M23 Notifications | ● | | | |
| M24 Audit & Compliance | ● audit, retention, disclosure, DSAR | ○ breach clocks, SCC/TIA | | ○ regulator registration packs |
| M25 Monitoring & Observability | ● | | ○ dedicated cluster at 100 customers | |
| M26 Outbound & Campaign | | ● | ○ advanced pacing | |
| M27 Agent Assist | | ● | | |
| M28 Self-Service Portal | | ● cases, KB | ○ documents, branding at scale | |
| M29 Consent & Preference | ● | ○ national registries | | |
| M30 Data Residency & Jurisdiction | ● registry, allow-lists, 2 cells | ○ satellites, transfers, artefacts | | ● dedicated + hard-localisation cells |
| M31 Recording & Capture | ● voice, masking, retention | ○ screen, per-jurisdiction storage | ○ digital replay | |
| M32 Speech Services | ● multi-vendor routing, marking | ● self-hosted tier | ○ voice cloning | |
| M33 Translation & Localisation | ● UI, disclosures, phrase banks | ● T3 path, back-translation | | |
| M34 Sentiment & Interaction Analytics | | ● | ○ topic discovery | |
| M35 Survey & Voice of Customer | | ● | | |
| M36 Coaching & Learning | | | ● | |
| M37 Supervisor & Real-time Ops | ● wallboards, live state | ○ monitor/whisper/barge, intraday | ○ mobile | |
| M38 Sandbox & Developer Experience | | ● | | |
| M39 Migration & Data Import | | ● 2 incumbents | ○ 5+, self-serve dry-run | |
| M40 Business Continuity Console | | ● health, failover, status page | ○ drills, cell evacuation | |
| M41 Resolution Ledger & Metering | ● | | | |
| M42 Fraud & Abuse Control | ● toll fraud, spend caps | ○ ATO signals | ○ voice mismatch | |
| M43 Vertical Pack Management | | ● 2 packs | ○ 5 packs, partner-authored | |
| M44 Environment Readiness | ● | | | |
| M45 Customer Identity Verification | ● KBA, OTP | ○ external assertion | ○ voice biometrics | |

● = the stage at which the module first ships in a usable form. ○ = a later increment.

### 3.6.1 MVP scope at a glance

**Twenty-eight of forty-five modules ship at MVP**, in whole or in part: M01, M02, M04, M05, M06, M07, M08, M09, M10, M14, M15, M16, M17, M18, M19, M20, M21, M23, M24, M25, M29, M30, M31, M32, M33, M41, M42, M44. That is more than the ten-service MVP footprint in the cost model would suggest, because most MVP modules are thin slices across services that already exist rather than new services — five T0 foundation modules alone are carried almost entirely by `svc-identity`, `svc-config`, `svc-audit` and `svc-compliance`.

**What is deliberately absent at MVP, and the cost of its absence:**

| Absent | Consequence accepted |
|---|---|
| AI Voice Agent (M03) | No voice AI revenue for 12 months. Accepted because a voice SLO cannot be published without a satellite, and publishing a Lagos latency SLO while terminating in Gravelines would be a commitment breached on day one |
| Outbound & Campaign (M26) | Locked out of collections and retention deals. The largest single MVP scope omission and the most likely to be pulled forward by a signed contract |
| WFM (M11), QA (M12) | No workforce or quality revenue; the $12 bundle is a V1 line. Accepted because both need accumulated history to produce a defensible number |
| Agent Assist (M27) | The SKU with the strongest bottom-up pull is unavailable in year one |
| Portal (M28), Sandbox (M38), Migration (M39) | Cannot yet serve a self-service-led or integrator-led sale, and cannot yet displace an incumbent that holds the customer's history |
| Interaction analytics (M34), Survey (M35) | CSAT must be imported from the customer's own tooling, which weakens the QA and coaching argument |
| Gamification (M13), Coaching (M36) | The attrition argument is asserted rather than demonstrated until V2 |

---

## 3.7 Contract notes and open items carried into other parts

| # | Item | Where it must be resolved |
|---|---|---|
| 1 | **Consent had two claimants** — §0.5 gave "consent, preferences" to `svc-customer` and "consent" to `svc-compliance`, breaching §0.2.3. **Resolved in Part 0 v1.3**, adopting exactly the split M29 proposed: `svc-customer` owns the consent *record*, `svc-compliance` owns the *policy that interprets it*, and `svc-campaign` and `gw-channel` are read-only evaluators. | **Closed** — §0.5 ownership rulings |
| 2 | **No `survey` domain existed in §0.7**, so a survey following a voice-only interaction with no ticket had nowhere to land. **Resolved in v1.3**: `survey` is now a canonical domain and survey events move from `akili.qa.survey.*` to `akili.survey.*`. | **Closed** — §0.7 |
| 3 | **`svc-language` had no domain in §0.7**, forcing text-channel translation and glossary events under `speech`. **Resolved in v1.3**: `language` is a canonical domain. | **Closed** — §0.7 |
| 4 | **No domain covered platform operations**, leaving failover, drill and RTO-attainment events without a lawful type. **Resolved in v1.3**: `platform` is a canonical domain. | **Closed** — §0.7 |
| 5 | **M25 and M40 have no owning service.** §3.5.3 proposes resolutions for both. | ADR against §0.5 |
| 6 | **Build–buy–integrate classifications here are provisional** pending Part XIV, which is the authority. Where Part XIV disagrees, Part XIV wins and this document is re-checked. | Part XIV |
| 7 | **`svc-campaign` is V1 but §0.8 admits `voice_outbound` and `callback` work-item types at MVP.** The router therefore accepts types nothing generates for twelve months. Harmless, but it should be a recorded intent rather than an accident. | Part XV / XVII |
| 8 | **Vertical packs have two candidate mechanisms** — tenant configuration in `svc-config` (§0.2.1) and feature flags in Unleash (§0.3). M43 treats configuration as the mechanism and flags as capability gating only. Part 0 should say so explicitly. | ADR against §0.3 |

---

