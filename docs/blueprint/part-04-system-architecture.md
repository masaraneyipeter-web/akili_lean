# PART IV — DETAILED SYSTEM ARCHITECTURE

**Scope of this part.** This is the integrative view: the layers, the traffic paths through them, the component reference for every service, and the cross-cutting concerns that no single service owns. Domain depth lives elsewhere — voice in Part VI, channels in Part VII, the desktop in Part VIII, ticketing in Annex A, AI in Part V, data in Part XIII. Read this part to understand how the pieces fit; read those to understand each piece.

**Conformance.** Every service name, event name, store choice and SLO in this document is taken from Part 0 v1.3. Nothing here introduces a new service or a new event type.

---

## 4.1 The architecture in one diagram

```
                                    CUSTOMER
   ┌──────────────┬──────────────┬──────────────┬──────────────┬──────────────┐
   │  Voice/PSTN  │   WebRTC     │  Web chat    │  WhatsApp    │  Email       │
   │  SMS / USSD  │  (website)   │  (widget)    │  FB/IG/TG/X  │              │
   └──────┬───────┴──────┬───────┴──────┬───────┴──────┬───────┴──────┬───────┘
          │              │              │              │              │
   ═══════▼══════════════▼══════════════▼══════════════▼══════════════▼═══════
                        COMMUNICATION PLANE  (protocol termination)
    ┌──────────────────────────┐   ┌──────────────────────────────────────┐
    │ Kamailio SBC → LiveKit   │   │  gw-channel                          │
    │ gw-voice · svc-telephony │   │  ├─ connector: web / widget          │
    │ svc-recording            │   │  ├─ connector: WhatsApp / Meta       │
    │ svc-transcript           │   │  ├─ connector: Telegram / X          │
    └────────────┬─────────────┘   │  └─ connector: SMS / USSD            │
                 │                 └───────┬──────────────┬───────────────┘
                 │                         │              │  svc-email
                 └───────────┬─────────────┘              │
                             ▼                            ▼
                   ┌───────────────────────────────────────────┐
                   │  svc-conversation — system of record       │
                   │  canonical message envelope, threading     │
                   └───────────────────┬───────────────────────┘
                                       │  emits work items
   ════════════════════════════════════▼═══════════════════════════════════════
                              AI PLANE  (attempts first)
    ┌───────────────┬───────────────┬───────────────┬───────────────┐
    │ svc-guardrail │ svc-language  │ svc-speech    │ svc-rag       │
    │ (pre-empts)   │ (tier gate)   │ (STT/TTS)     │ (+knowledge)  │
    └───────┬───────┴───────┬───────┴───────┬───────┴───────┬───────┘
            └───────────────┴───────┬───────┴───────────────┘
                    ┌───────────────▼────────────────┐      ┌─────────────┐
                    │  svc-ai-orchestrator           │◄────►│  gw-llm     │
                    │  session · plan · typed tools  │      │  routing    │
                    │  confidence · handover decision│      │  budgets    │
                    └───────────────┬────────────────┘      │  residency  │
                                    │                       └──────┬──────┘
                    resolves ────────┤──────── hands over          │
                        │            │             │        svc-aiops
                        ▼            │             ▼       (prompts, evals)
                  [ Verified /       │      ┌──────────────────────────┐
                    Contained ]      │      │  WORK DISTRIBUTION PLANE │
                                     │      │  svc-routing (ACD)       │
   ══════════════════════════════════▼══════│  svc-presence            │
                CASE & CUSTOMER PLANE       │  svc-workflow · svc-sla  │
    ┌──────────────┬──────────────┬─────────└──────────┬───────────────┘
    │ svc-customer │ svc-ticket   │ svc-knowledge      │ offers work item
    │ (Customer360)│ (cases, SLA) │ (articles, gaps)   ▼
    └──────┬───────┴──────┬───────┴───────┐  ┌──────────────────────────┐
           │              │               │  │  EXPERIENCE PLANE        │
           │              │               └─►│  web-agent (desktop)     │
           │              │                  │  svc-agent-assist        │
           │              │                  │  web-supervisor          │
           │              │                  │  svc-realtime · api-gw   │
           │              │                  └──────────┬───────────────┘
           ▼              ▼                             │
   ════════════════════════════════════════════════════▼════════════════════
                     EVENT PLANE — NATS JetStream (CloudEvents 1.0)
        every state change above emits; every consumer below subscribes
   ═════════════╤═════════════════╤═════════════════╤═══════════════════════
                ▼                 ▼                 ▼
      ┌──────────────┐  ┌──────────────┐  ┌──────────────────────────┐
      │ ANALYTICS    │  │ WORKFORCE &  │  │  PLATFORM PLANE          │
      │ job-ingest   │  │ QUALITY      │  │  svc-identity svc-config │
      │ svc-analytics│  │ svc-wfm      │  │  svc-audit svc-billing   │
      │ (ClickHouse) │  │ svc-qa       │  │  svc-notify svc-compliance│
      │              │  │ svc-gamific. │  │  svc-integration         │
      └──────────────┘  └──────────────┘  │  svc-campaign (V1)       │
                                          └──────────────────────────┘
   ═════════════════════════════════════════════════════════════════════════
      DATA PLANE   Postgres 17 (+pgvector) · ClickHouse · Valkey · R2 · Typesense
      INFRASTRUCTURE   k3s on OVH bare metal (eu-1) · AWS af-south-1 (za-1)
                       satellites: ke-1, ng-1 (media + inference, no persistence)
      CROSS-CUTTING    OpenTelemetry → SigNoz · Langfuse · Keycloak · OpenBao
```

---

## 4.2 The nine layers

The system is described two ways, and both are needed. **Planes** are ownership groupings — who builds and operates what (Part 0 §0.5). **Layers** are architectural concerns that cut across planes. A service belongs to exactly one plane and participates in several layers.

| Layer | What it is | Principal components | The failure it prevents |
|---|---|---|---|
| **Frontend** | Everything running in a browser or on a device | `web-agent`, `web-admin`, `web-supervisor`, `web-portal`, `widget-web` | Agents switching systems; a widget breaking a customer's website |
| **Backend** | Domain business logic and state ownership | 30 of the 37 services | Business rules leaking into the UI or into prompts |
| **AI** | Inference, retrieval, orchestration, governance | `gw-llm`, `svc-ai-orchestrator`, `svc-rag`, `svc-speech`, `svc-language`, `svc-guardrail`, `svc-agent-assist`, `svc-aiops` | Ungoverned model access; unversioned prompts; unbounded cost |
| **Communication** | External protocol termination and normalisation | Kamailio, LiveKit, `gw-voice`, `gw-channel`, `svc-telephony`, `svc-email`, `svc-recording`, `svc-transcript` | Channel specifics contaminating the core |
| **Data** | Persistence, retention, residency | Postgres 17, pgvector, ClickHouse, Valkey, R2, Typesense | Cross-tenant leakage; unbounded retention; residency breach |
| **Event** | Asynchronous fact propagation | NATS JetStream, the transactional outbox, CloudEvents envelopes | Distributed monolith coupling; lost state changes |
| **Analytics** | Aggregation, metrics, reporting | `job-ingest`, `svc-analytics`, ClickHouse | Analytics bolted on late and never trusted |
| **Infrastructure** | Compute, network, deployment, cells | k3s, OpenTofu, Helm, ArgoCD, Cloudflare | Non-reproducible environments; residency as a manual process |
| **Security & Observability** | Identity, authorisation, secrets, audit, telemetry | Keycloak, OpenBao, `svc-identity`, `svc-audit`, `svc-compliance`, OTel, SigNoz, Langfuse | Security as a later phase; unobservable failures |

### Why layers, not tiers

A conventional three-tier description (presentation / application / data) is useless here, because the hardest parts of this system are the ones that do not fit it: a media path with a 1,500 ms end-to-end budget, an event backbone whose consumers must be idempotent, and an AI plane whose behaviour is probabilistic and must be governed. The nine layers above are chosen so that each one has a **distinct failure mode and a distinct owner**, which is the only property that makes a layering scheme worth having.

---

## 4.3 The five traffic paths

Every request in the system follows one of five paths. Each has a different latency budget, a different consistency requirement and a different degradation strategy. Confusing them is the most common source of architectural error in a contact-centre platform.

### Path 1 — Synchronous media (the hardest)

```
Customer audio → Kamailio → LiveKit → gw-voice → svc-speech (STT)
  → svc-guardrail (fast path) → svc-ai-orchestrator → gw-llm
  → tool calls → svc-speech (TTS) → LiveKit → Customer
```

**Budget: TTFAB p50 < 800 ms, p95 < 1,500 ms.** Non-negotiable, and there is essentially no slack — the optimised component budget totals 670–1,450 ms while industry median p50 is already 1.4–1.7 s. Network alone is 100–300 ms, which is why the media plane and the inference must be in-region (D5) and why `svc-guardrail` runs a reduced 60 ms deterministic check set on this path rather than its 120 ms digital budget.

**Consistency:** none required. Nothing on this path waits for a database write. State is written asynchronously behind the audio.

**Degradation ladder:** STT vendor failover (< 200 ms) → cheaper model tier → filler utterance while a tool call completes → apologise and transfer to human → hold with treatment. **Never silence, never a dropped call.**

### Path 2 — Asynchronous conversation

```
Inbound message → gw-channel connector → normalise → svc-conversation
  → work item → [AI attempt] or [svc-routing → agent]
  → outbound render → connector → provider
```

**Budget:** ingest-to-acknowledge p95 < 500 ms; AI first token p95 < 900 ms. A human customer typing tolerates a second in a way a talking customer does not.

**Consistency:** strong on the message store. A message must be durable before it is acknowledged to the provider, because a lost message is unrecoverable and invisible.

**Degradation:** store-and-forward with retries to 24 hours. Zero message loss is an SLO, not an aspiration.

### Path 3 — Interactive request/response

```
Browser → Cloudflare → api-gateway (auth, tenant resolution, rate limit)
  → BFF composition → domain service → Postgres (RLS-scoped)
```

**Budget:** service write p95 < 200 ms; screen-pop to interactive p95 < 1.0 s.

**Consistency:** strong, read-your-writes within a tenant.

**Degradation:** cached reads, stale-while-revalidate on reference data, and the desktop's L0–L5 degradation ladder (Part VIII) which sacrifices dashboards and history before it sacrifices the ability to handle the contact in front of the agent.

### Path 4 — Real-time push

```
State change → domain service → outbox → JetStream
  → svc-realtime → WebSocket → browser
```

**Budget:** event-to-client p95 < 300 ms generally; **< 150 ms for work-item offers**, which run in their own subscription class at 99.99% because a 99.99% router delivering through a 99.9% transport is bounded at 99.9%.

**Consistency:** eventual, but ordered per subject and idempotent per event id.

**Degradation:** reconnect with a replay window; the client reconciles from a REST snapshot on reconnect rather than assuming continuity.

### Path 5 — Analytical and batch

```
Domain events → JetStream → job-ingest → ClickHouse (async inserts)
  → materialised views → svc-analytics → dashboards / reports / exports
                      → R2 archive (cold)
```

**Budget:** event-to-queryable p95 < 6 s (deliberately tighter than the 10 s dashboard-freshness SLO, because the two compose serially); historical query p95 < 3 s.

**Consistency:** at-least-once ingestion with order-independent, idempotent storage and nightly reconciliation against OLTP. Exactly-once is not claimed.

**Degradation:** ingestion lag is visible in the UI as a freshness indicator. A wrong number is worse than a late number, so the system displays staleness rather than hiding it.

---

## 4.4 Component reference

For every service: purpose, inputs, outputs, dependencies, principal APIs, data owned, and its two or three most consequential failure modes. Scaling characteristics are in the plane sections of Parts VI–XIII; this table is the integration contract.

### Plane 1 — Edge & Experience

| | `api-gateway` |
|---|---|
| **Purpose** | Single ingress for all HTTP and WebSocket traffic. Terminates TLS, introspects tokens, resolves tenant and organisation, enforces rate limits and quotas, routes to services, taps audit. |
| **Inputs** | HTTPS/WSS from browsers, widgets, customer API clients, inbound webhooks |
| **Outputs** | Authenticated, tenant-scoped requests to services; rejected requests with typed errors |
| **Dependencies** | Keycloak (introspection), `svc-identity`, `svc-config` (per-tenant routing and limits via xDS), Valkey (rate-limit counters) |
| **Principal APIs** | Not a domain API — a transparent proxy. Exposes `GET /healthz`, `GET /readyz`, and the OpenAPI aggregation endpoint |
| **Data owned** | None. Rate-limit counters in Valkey are ephemeral. |
| **Failure modes** | Keycloak unavailable → cached JWKS validation continues, introspection-dependent flows degrade to token-signature-only for a bounded window, then reject. Config drift → stale routing until xDS reconverges; the previous config is retained rather than falling back to permissive. Certificate expiry → total outage, so cert-manager expiry alerting is a P1 alert at 21 days. |

| | `svc-realtime` |
|---|---|
| **Purpose** | WebSocket/SSE fan-out hub. Delivers work-item offers, agent and queue state, live transcripts and dashboard updates. |
| **Inputs** | JetStream subscriptions; client subscribe/unsubscribe |
| **Outputs** | Typed messages to connected clients; presence signals to `svc-presence` |
| **Dependencies** | JetStream, Valkey (connection registry), `svc-identity` |
| **Principal APIs** | `WS /v1/stream` (multiplexed subscription), `GET /v1/stream/snapshot` (reconnect reconciliation) |
| **Data owned** | Connection registry (ephemeral). No domain data. |
| **Failure modes** | Node loss → clients reconnect to another node and reconcile from snapshot; in-flight offers are re-offered by `svc-routing` after its offer timeout, so an offer is never lost, only delayed. Fan-out storm (a supervisor opening 40 dashboards) → per-connection subscription caps and server-side aggregation, not client polling. Slow consumer → bounded per-connection buffer then disconnect, never head-of-line blocking for other clients. |

| | `web-agent` / `web-supervisor` / `web-admin` / `web-portal` / `widget-web` |
|---|---|
| **Purpose** | The five user-facing surfaces. See Part VIII for the desktop and supervisor, Part VII for the widget, Annex A for the portal. |
| **Inputs** | REST via `api-gateway`; push via `svc-realtime`; media via LiveKit |
| **Outputs** | User actions as API calls; telemetry |
| **Dependencies** | `api-gateway`, `svc-realtime`, LiveKit, `svc-config` (capability and feature gating) |
| **Data owned** | Local UI state only. Never authoritative. |
| **Failure modes** | Degradation ladder L0–L5 (Part VIII §8.2): dashboards and history are shed before interaction handling. Bundle regression → the ≤ 60 KB widget budget and 450 KB desktop budget are CI-enforced size gates, not guidelines. Browser below the Chrome 111 baseline → the Environment Readiness Check catches it pre-sales, not on go-live day. |

### Plane 2 — Communication

| | `gw-channel` |
|---|---|
| **Purpose** | Terminate every digital channel protocol and normalise to the canonical message envelope. Hosts connectors via the Connector SDK. |
| **Inputs** | Provider webhooks and streams; outbound send requests from `svc-conversation`, `svc-notify`, `svc-campaign` |
| **Outputs** | `akili.conversation.message.received`; provider API calls; delivery receipts |
| **Dependencies** | Provider APIs, `svc-config` (channel accounts, capability matrix), `svc-compliance` (consent, quiet hours), `svc-guardrail` (outbound content checks), R2 (media) |
| **Principal APIs** | `POST /v1/channels/{id}/webhook`, `POST /v1/messages/send`, `GET /v1/channels/{id}/capabilities`, `GET /v1/channels/{id}/health` |
| **Data owned** | Connector state, session windows, provider cursors, delivery receipts, template registry |
| **Failure modes** | Provider outage → store-and-forward queue with retries to 24 h; the customer-visible effect is delayed delivery, never loss. Duplicate webhook delivery → idempotency on provider message id. Session-window expiry mid-conversation → the capability matrix downgrades the reply to a template send or defers it; it does not fail silently. **Provider account suspension** (a real risk on Meta channels) → the channel is marked unavailable, work reroutes, and an operator alert fires; no engineering mitigation exists for a policy suspension. |

| | `gw-voice` |
|---|---|
| **Purpose** | Voice call control: signalling, leg lifecycle, DTMF, hold, transfer, conference, supervisor monitor/whisper/barge, recording control, disposition. |
| **Inputs** | SIP from Kamailio; WebRTC from LiveKit; control API from `web-agent` and `svc-ai-orchestrator` |
| **Outputs** | `akili.voice.call.*` events; media routing instructions; recording triggers |
| **Dependencies** | Kamailio, LiveKit, `svc-telephony`, `svc-recording`, `svc-speech`, `svc-routing` |
| **Principal APIs** | `POST /v1/calls`, `POST /v1/calls/{id}/answer|hold|transfer|conference|hangup`, `POST /v1/calls/{id}/dtmf`, `POST /v1/calls/{id}/mask` |
| **Data owned** | `call`, `call_leg`, call state machines, DTMF masking windows |
| **Failure modes** | Media node loss → **a call in progress cannot be rescheduled**; it drops. Mitigation is anti-affinity, small blast radius per node, and automatic callback offer to affected numbers. Kamailio failover → active dialogs survive via shared state; new calls route to the standby. Carrier failure mid-call → the leg drops and the platform initiates an outbound callback if consent permits. |

| | `svc-telephony` |
|---|---|
| **Purpose** | The Carrier Abstraction Layer (D1). Number inventory, carrier adapters, least-cost and quality-based routing, CDRs, fraud controls, per-country regulatory document tracking. |
| **Inputs** | Route requests from `gw-voice`; carrier CDRs and quality feeds; number provisioning requests |
| **Outputs** | Carrier selection decisions; `akili.voice.*` CDR events; fraud alerts; spend metering |
| **Dependencies** | Carrier APIs and SIP trunks, `svc-config`, `svc-billing`, `svc-compliance` |
| **Principal APIs** | `POST /v1/routes/select`, `GET /v1/numbers`, `POST /v1/numbers/provision`, `GET /v1/cdr`, `GET /v1/carriers/health` |
| **Data owned** | `number_inventory`, `carrier_route`, CDRs, carrier quality history, regulatory document status per number |
| **Failure modes** | Primary carrier degradation → quality-based failover on ASR/ACD/PDD thresholds within seconds. **Toll fraud** → per-tenant hard spend caps (hard stops, not degradations, unlike LLM budgets), destination allow-lists, velocity limits. Regulatory document lapse on a number → the number is withdrawn from routing before the regulator withdraws it. |

| | `svc-conversation` · `svc-email` · `svc-recording` · `svc-transcript` · `svc-campaign` |
|---|---|
| **Purpose** | `svc-conversation`: the message system of record and threading. `svc-email`: MIME ingest/egress, thread reconstruction, attachments, bounce handling. `svc-recording`: capture, redaction, encryption, retention, playback authorisation. `svc-transcript`: streaming and batch transcript assembly, diarisation, redaction propagation. `svc-campaign` (V1): outbound campaigns, pacing, dialler modes. |
| **Owned data** | `conversation`, `session`, `message`, `message_attachment` · `email_message` · `call_recording`, `masking_window` · `transcript`, `transcript_segment` · `campaign`, `campaign_contact` |
| **Shared failure theme** | All four write derived artefacts from customer content, so all four are inside the **redaction fan-out guarantee**: a PAN detected in audio must not survive in a transcript, a summary, a QA sample, a search index or an embedding. Redaction runs **pre-persistence**, and a redaction failure blocks persistence rather than persisting and cleaning up later. |

### Plane 3 — Work Distribution

| | `svc-routing` |
|---|---|
| **Purpose** | The ACD. Owns the Universal Work Item, the configurable routing engine, runtime queue state, priority, overflow, failover and callback. |
| **Inputs** | Work items from every channel and from `svc-ticket`; agent availability from `svc-presence`; rules from `svc-config`; schedules from `svc-wfm` (cached, never synchronous) |
| **Outputs** | `akili.routing.work_item.assigned`, `.enqueued`, `.rejected`, `akili.routing.queue.overflowed`, `akili.routing.coverage.unavailable` |
| **Dependencies** | `svc-presence`, `svc-config`, `svc-realtime`, Valkey, `svc-sla` |
| **Principal APIs** | `POST /v1/work-items`, `POST /v1/work-items/{id}/accept|reject|park|transfer`, `GET /v1/queues/{id}/state`, `POST /v1/routing/simulate` |
| **Data owned** | `work_item`, `assignment`, `routing_decision`, runtime queue state |
| **Failure modes** | `svc-presence` unavailable → route on last-known state with a shortened offer timeout; never route to an agent who cannot be confirmed present for longer than that window. Offer never accepted → re-offer to the next candidate after timeout, with a bounded re-offer count before overflow. Rule misconfiguration → `POST /v1/routing/simulate` exists precisely so a rule can be tested against historical work items before activation; unsimulated rule changes are refused on production tenants. No eligible agent → the treatment ladder, which **always terminates in a durable outcome** (callback, ticket, voicemail), never in a dead end. |

| | `svc-presence` · `svc-workflow` · `svc-sla` |
|---|---|
| **Purpose** | `svc-presence`: agent state, capacity, channel concurrency, occupancy. `svc-workflow`: the trigger→condition→action engine and Temporal workers. `svc-sla`: policy evaluation, timer lifecycle, breach prediction, escalation. |
| **Owned data** | `agent_state_event` (contiguity 100% — WFM adherence depends on it) · `workflow_definition`, `workflow_run` · `sla_instance`, `sla_pause_ledger` |
| **Critical failure modes** | `svc-presence`: a gap or overlap in the agent-state timeline silently corrupts every adherence and occupancy number downstream, so contiguity is an SLO with an alert, not an assumption. `svc-workflow`: **infinite loops** are the characteristic failure — mitigated by loop detection, per-run action budgets, dry-run simulation against historical data, and staged rollout. `svc-sla`: **timer drift** on the MVP Valkey-backed queue — mitigated by a per-minute deadline reconciliation sweep so a missed scheduler wake-up produces a *late* notification rather than a lost obligation. Temporal at V1 removes the class. |

### Plane 4 — Customer & Case

| | `svc-customer` · `svc-ticket` · `svc-knowledge` |
|---|---|
| **Purpose** | `svc-customer`: Customer 360 — identity resolution, profile, consent record, segments, risk indicators, external CRM federation. `svc-ticket`: cases, lifecycle, custom schemas, timeline, merge/split/link. `svc-knowledge`: knowledge bases, article versioning, ingestion, gap detection. |
| **Owned data** | `customer`, `customer_identity`, `customer_consent`, `customer_merge`, `segment` · `ticket`, `ticket_comment`, `ticket_link`, `ticket_field_value` · `knowledge_base`, `knowledge_article`, `article_version` |
| **Principal APIs** | `GET /v1/customers/{id}/360`, `POST /v1/customers/merge`, `POST /v1/customers/unmerge` · `POST /v1/tickets`, `PATCH /v1/tickets/{id}`, `POST /v1/tickets/merge`, `GET /v1/tickets/{id}/timeline` · `GET /v1/knowledge/search`, `POST /v1/articles/{id}/publish` |
| **Critical failure modes** | `svc-customer`: **external CRM federation timeout** — bounded at 800 ms with a cached fallback, because a slow Salesforce must never delay a screen-pop; and **merge errors**, which is why every merge is non-destructive and reversible. `svc-ticket`: merge data loss (mitigated by non-destructive merge with mandatory unmerge, and by source SLA breaches surviving merge so that merging cannot launder a breach); duplicate-ticket storms from an incident (mitigated by incident clustering with a human promotion gate). `svc-knowledge`: a stale published article is worse than a missing one, so publication is versioned and the AI cites the version it used. |

### Plane 5 — AI

Covered in depth in Part V. The integration contract:

| Service | Inputs | Outputs | The failure mode that matters |
|---|---|---|---|
| `gw-llm` | Inference requests with tenant, purpose, jurisdiction | Completions, token accounting, cost attribution | **Jurisdiction policy violation must be impossible, not unlikely** — Zambia s.70(1) covers processing, so routing a Zambian tenant's inference to a US endpoint is a legal breach, and this is the only chokepoint that can prevent it. Zero tolerance. |
| `svc-ai-orchestrator` | Conversation context, tools, prompts, tier | Responses, tool calls, confidence, handover decisions | Loop without progress; hallucinated tool parameters; failing to escalate when it should. All three are eval-gated. |
| `svc-rag` | Query, tenant, language, filters | Ranked chunks with citations | Retrieving a stale or wrong-language chunk and grounding a confident wrong answer on it. Citation validity is 100% or the answer is blocked. |
| `svc-speech` | Audio stream or text, language tier | Transcript segments or audio | Vendor outage mid-call; a T4 language reaching the synthesis path at all. |
| `svc-language` | Text or audio sample | Detected language, tier, translation | **T4 mis-detection** — an undetected T4 language means the AI attempts a language it cannot handle. Low-confidence detection with a T4 candidate resolves *to* T4, the safe direction. |
| `svc-guardrail` | Inbound and outbound content, context | Allow / redact / block / interrupt, signals | Fails **closed**. An unavailable guardrail blocks AI generation and escalates to a human. |
| `svc-agent-assist` | Live conversation, customer context | Suggestions, next-best-action, summaries | Must **never block the agent**; degradation is silent and a missed latency window cancels the suggestion rather than delivering it late. |
| `svc-aiops` | Prompts, datasets, eval runs | Versioned prompts, eval verdicts, promotion gates | An uncalibrated evaluator makes quality unmeasurable — the most insidious failure in the AI plane, because everything looks fine. |

### Planes 6–8 — Workforce, Analytics, Platform

| Service | Purpose | Owned data | The failure mode that matters |
|---|---|---|---|
| `svc-wfm` | Forecasting, staffing, scheduling, adherence, intraday | `forecast`, `staffing_requirement`, `schedule`, `shift`, `adherence_record` | Never synchronous in a 99.99% path — schedules are cached into `svc-routing` on publication. A forecast that is confidently wrong is worse than one flagged as low-confidence. |
| `svc-qa` | Scorecards, sampling, AI and human evaluation, calibration, appeals, coaching | `qa_scorecard`, `qa_evaluation`, `qa_appeal`, `calibration_session` | AI scores used as the sole basis for a consequential decision about a person. Structurally prevented, not merely discouraged. |
| `svc-gamification` | Points, badges, leaderboards, challenges | `points_ledger` (append-only, reversals not deletions), `badge`, `integrity_flag` | Rewarding a metric that damages customers. Prohibited-metric list is enforced in the rule engine, not in a policy document. |
| `svc-analytics` · `job-ingest` | Metric registry, aggregation, reports; event ingestion | ClickHouse facts and dimensions | A wrong number destroys trust permanently. Reconciliation variance against OLTP is zero or the dashboard shows a warning. |
| `svc-identity` | Tenants, orgs, users, roles, permissions, SSO/SCIM | `tenant`, `organization`, `user`, `role`, `permission`, `api_key` | Cross-tenant authorisation failure. Zero tolerance; tested on every migration. |
| `svc-config` | Versioned tenant configuration definitions | `queue`, `skill`, `sla_policy`, `channel`, custom fields, vertical packs | Config drift between services; a bad config reaching production untested. Every config change is versioned and revertible in one call. |
| `svc-audit` | Append-only tamper-evident audit log | `audit_event` | Fails **closed** for the blocking class (permissions, config, retention, reveals, exports, Tier 3 tools, ledger writes) and **spools** for the contact path. Both properties hold only because the classes are separated. |
| `svc-billing` | Metering, the Resolution Ledger, rating, invoicing | `usage_record`, `resolution_record`, `invoice`, `subscription` | Metering loss (zero tolerance) and an uninterrogable ledger — the invoice is contested by design, so it must be explainable line by line. |
| `svc-notify` | Internal notifications and single transactional customer sends | `notification` | Notification floods during an incident. Per-recipient rate limits and digest collapsing. |
| `svc-integration` | Connector registry, credential brokerage, signed webhooks | `integration_connection`, `webhook_subscription` | A tenant's credentials leaking into logs, prompts or events. Credentials are brokered, never handed to the caller. |
| `svc-compliance` | Jurisdiction policy, retention matrix, DSAR, breach clocks, disclosure ledger | `jurisdiction_policy`, `retention_policy`, `dsar_request`, `ai_disclosure_record`, `breach_incident` | A breach clock started by a human in a runbook rather than by code on detection. Zimbabwe is 24 hours; that cannot depend on someone reading an email. |

---

## 4.5 Cross-cutting concerns

These belong to no single service, which is exactly why they must be designed centrally and enforced mechanically. Every one of them is a place where a distributed system quietly rots.

### 4.5.1 Tenancy

Every request carries a tenant and an organisation context, established at `api-gateway` from the token and asserted again at each service boundary — never trusted from the gateway alone. Every domain row carries both keys. RLS is `FORCE`d on both. The organisation predicate matters as much as the tenant one: inside a BPO tenant, one end-client seeing another's data is as serious a breach as cross-tenant leakage, and the automated isolation test covers both.

### 4.5.2 Idempotency

Every mutating API accepts an idempotency key; every event consumer deduplicates on event id. This is not optional politeness — with at-least-once delivery on JetStream and provider webhooks that duplicate freely, a non-idempotent consumer will double-charge, double-send or double-assign in production within days.

### 4.5.3 Correlation

A `correlation_id` is minted at the first external touch (a webhook, a SIP INVITE, a browser request) and travels through every API call, event, log line, trace and LLM call for the life of that interaction. `causation_id` records which event caused which. Without both, debugging a distributed AI conversation is guesswork.

### 4.5.4 Configuration resolution

Configuration resolves through a fixed precedence chain, and the chain is the same everywhere: **platform default → vertical pack → tenant → organisation → business unit → team → queue → individual override.** Every resolution is explainable: `svc-config` can answer "why does this queue have this SLA?" with the layer that supplied it. A system where nobody can explain an effective setting is a system nobody will trust with their routing rules.

### 4.5.5 Feature and capability gating

Three distinct mechanisms, deliberately not conflated: **feature flags** (Unleash) for progressive delivery and kill switches; **entitlements** (`svc-billing`) for what a plan has purchased; **capabilities** (`svc-config`) for what a channel or language can technically do. A feature can be flagged on, unentitled, and technically impossible on the current channel — and the UI must render all three states distinctly rather than showing a button that fails.

### 4.5.6 Degradation

Every service declares its degradation ladder as part of its contract, and the ladders compose so that the platform as a whole always terminates in "a human can reach the customer and the customer can reach a human". Two services fail closed (`svc-guardrail`, `svc-audit` for its blocking class); everything else degrades open. That asymmetry is deliberate and must survive the incident where someone wants to switch a guardrail off to clear a backlog.

### 4.5.7 The redaction fan-out

One rule with wide consequences: **a sensitive value detected in any artefact must not survive in any artefact derived from it.** A PAN spoken on a call must not appear in the recording, the transcript, the AI summary, the QA sample, the search index, the vector embedding, the analytics fact row, the event payload or the log line. Detection runs pre-persistence at each derivation point and a detection failure blocks the write. This single rule is what keeps PCI scope at 22 controls instead of 329.

---

## 4.6 Failure-mode matrix

The platform-level view: for each failure, its blast radius, detection, automatic mitigation and customer-visible impact. Runbooks are indexed in Part XIX.

| Failure | Blast radius | Detection | Automatic mitigation | Customer sees |
|---|---|---|---|---|
| Primary carrier degrades | One country's voice | ASR/ACD/PDD/MOS thresholds, seconds | Quality-based failover to secondary carrier | Nothing, if failover holds; otherwise call setup failures on new calls only |
| All carriers down in a country | That country's PSTN voice | Route-selection failures | Inbound: none available. Outbound: suppressed. Digital channels unaffected; customers steered to chat and WebRTC | PSTN unreachable; other channels normal |
| LiveKit media node loss | Calls on that node | Health check + active-session count | New calls avoid the node; **calls in progress drop** and affected numbers get an automatic callback offer | Dropped call, then a callback |
| STT vendor outage | AI voice in affected languages | Error rate and latency on `svc-speech` | Failover to the next vendor for that language tier; if none, AI voice disabled for those languages and calls route to humans | Slightly different recognition quality, or a human |
| TTS vendor outage | AI voice output | Same | Failover; if none available for that language, the call transfers to a human | A human answers |
| LLM provider outage | AI across all channels | `gw-llm` error rate | Fallback chain to the next provider, then to a cheaper tier, then AI disabled and all work routes to humans | Slower or human-handled; never a broken conversation |
| `svc-guardrail` unavailable | AI generation everywhere | Health check | **Fails closed** — AI stops generating; everything escalates to humans | A human answers, sooner than usual |
| Postgres primary failure | The whole cell's writes | CloudNativePG monitoring | Automatic failover to a synchronous replica; RPO ≈ 0 for synchronous, ≤ 5 min otherwise | Brief write errors during failover, then normal |
| ClickHouse unavailable | Analytics and dashboards | Query errors | Ingestion buffers in JetStream and replays; dashboards show a staleness indicator | Dashboards stale; contact handling unaffected |
| NATS JetStream partition | Event propagation | Cluster monitoring | Producers buffer in the outbox; consumers resume from their last position | Real-time updates lag; no data lost |
| Valkey loss (MVP) | Presence, rate limits, **SLA timers** | Health check | Presence rebuilds from clients within seconds; **SLA timers recovered by the reconciliation sweep**, producing late rather than lost notifications | Possible late SLA escalation; nothing lost |
| `svc-realtime` node loss | Connected clients on that node | Connection count drop | Clients reconnect elsewhere and reconcile from snapshot; unaccepted offers are re-offered | A brief reconnect indicator |
| Keycloak unavailable | New logins | Health check | Existing sessions continue on cached JWKS; new logins fail | Logged-in agents keep working; new logins blocked |
| Cell loss (`eu-1`) | All tenants in that cell | External monitoring | No automatic cross-cell failover for customer data — that is a deliberate residency decision, not an omission. Restore from backup in-region. | Extended outage. This is the platform's worst scenario and Part XIX states its honest RTO. |
| Cell loss (`xx-1`, hard-localisation) | That country's tenants | Same | **No lawful second location exists**, so RTO is 4–24 h and is disclosed contractually rather than papered over | Extended outage, contractually anticipated |
| Satellite loss (`ke-1`/`ng-1`) | Latency in that country | Health check | Traffic falls back to the parent cell; **TTFAB degrades and the SLO is breached**, but service continues | Noticeably slower AI voice; everything still works |
| Meta account suspension | WhatsApp / FB / IG | Provider webhooks and API errors | Channel marked unavailable; work reroutes to other channels; operator alert | Those channels unreachable. **No engineering mitigation exists for a policy action** — this is a commercial risk, recorded as such. |
| Prompt regression after a change | AI quality across tenants | `svc-aiops` eval gate pre-deploy; production drift monitors post-deploy | Version pinning means rollback is one API call | Ideally nothing; the gate exists to catch it before customers do |
| Runaway LLM spend | Cost, one tenant | Per-tenant budget monitors in `gw-llm` | Soft warn, then hard degrade to a cheaper model tier — never a hard stop on customer contact | Slightly lower AI quality |
| Runaway telephony spend / toll fraud | Cost, potentially severe | Velocity and destination anomaly detection | **Hard stop** on outbound for that tenant — unlike LLM budgets, because fraud losses are unrecoverable and can be large in minutes | Outbound calling suspended pending review |

---

## 4.7 Scaling model

| Dimension | Scales by | The binding constraint | First step-change |
|---|---|---|---|
| Digital message throughput | Horizontal `gw-channel` and `svc-conversation` replicas | Postgres write throughput on `message` | Partition pruning and read replicas |
| Concurrent voice calls | Horizontal LiveKit media nodes | **CPU per media node**, not bandwidth — roughly 500 consumers per worker core in practice, far below the ~20,800 streams a 1 Gbps port carries | Add media nodes; anti-affinity keeps the blast radius small |
| AI conversation concurrency | Horizontal `svc-ai-orchestrator`; provider rate limits | **Provider rate limits, not our compute** | Multi-provider routing in `gw-llm`; provisioned throughput at scale |
| Speech minutes | Vendor capacity + self-hosted GPU pool | GPU concurrency for self-hosted languages | Add GPU nodes; the build-versus-rent crossover is computed in Part XX |
| Work-item routing | Single-writer per queue with sharded queues | Routing decision latency under queue depth | Shard queues by tenant; the router is not a global lock |
| Analytics volume | ClickHouse shards | Ingestion rate and merge pressure | Replica first (mandatory before Pilot Entry), then shard |
| Tenant count | Cell capacity, then a new cell | Postgres connection count and Keycloak realm count (hard review at 200 realms) | Promote large tenants to dedicated schema, database, then cell |
| Jurisdictions | New cells | Operational capacity of a small team, not technology | Cell bootstrap is a runbook, not a project — that is what makes residency a product feature |

**The honest scaling statement.** This architecture is designed to reach roughly 1,000 customers and ~80,000 seats on the topology described, with the step-changes above taken as triggers fire. It is not designed for 100,000 customers, and pretending otherwise would distort every decision in the blueprint. The step-changes at V2 — Temporal replacing the dual queue, Qdrant replacing pgvector, a Kafka-class log joining NATS — are the ones that carry it further, and each has a named trigger rather than a date.

---

## 4.8 How this architecture is tested as a whole

Component testing is in Part XVIII. What is specific to the *system* view:

| Concern | Method |
|---|---|
| The five traffic paths | One end-to-end journey test per path, asserting the path's latency budget as a test assertion rather than a dashboard observation |
| Layer boundaries | A CI check that no service holds a connection string to another service's database; a contract test that every cross-service call goes through a published API |
| Event contract integrity | Schema compatibility checks, plus the near-miss collision check that fails the build on two event types with an identical normalised token multiset |
| Tenancy | The generated cross-tenant and cross-organisation isolation test for every new table. Non-waivable. |
| Degradation | Chaos game days that remove each dependency in turn and assert the declared ladder engages, ending in "a human can be reached" |
| The redaction fan-out | A synthetic PAN injected into audio, asserted absent from the recording, transcript, summary, QA sample, search index, embedding, analytics row, event payload and log |
| Residency | A test asserting that a tenant pinned to a hard-localisation cell cannot reach an out-of-region model endpoint or object store, from any code path |
| The whole system | The eight journeys in Annex C, automated, run on every release candidate |

That last row is the real integration test. If those eight journeys pass, with their latency budgets and data-footprint assertions, the architecture is working. If tracing a ninth journey reveals a service that does not fit, the architecture has a gap — and Annex C found fourteen of them by doing exactly that, which is the strongest argument for keeping the practice.
