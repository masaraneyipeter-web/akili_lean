# PART 0 — CANONICAL ARCHITECTURE DECISIONS

**Status:** Binding. Every other document in this blueprint conforms to this file.
**Version:** 1.4 — incorporates 37 corrections raised by the domain deep-dives and by tracing eight end-to-end journeys through the architecture (Annex C). Version history and the rejected proposals are in Annex D.
**Working codename:** **AKILI** (Swahili: *intelligence, wisdom*). Internal codename only — trademark clearance is a separate workstream (see Part XXII).
**Owner:** Founding engineering team, Enexus Services Limited
**Date:** 20 August 2026
**Change control:** Any change to this file is an ADR (Architecture Decision Record) and requires a documented supersession. Downstream documents must be re-checked.

> **Read this first.** This file exists so that no two documents in the blueprint — and no two Claude Code sprints — invent competing names, stacks or contracts. If a downstream document contradicts this file, this file wins.

---

## 0.1 The seven decisions that shape everything else

These come directly from the market and vendor research (Annex D). They are the load-bearing conclusions.

| # | Decision | Why | Consequence |
|---|---|---|---|
| **D1** | **Telephony is the cost driver in Africa, not AI.** Build a Carrier Abstraction Layer with per-country local termination and CPaaS only as fallback. | Nigerian mobile termination is $0.2349/min on Twilio vs ~$0.0148/min on Africa's Talking — a **15.9×** spread. Kenya is **20.4×**. At Twilio rates telephony is ~94% of a voice-AI minute; on local interconnect it is ~50% of a ~$0.03/min call. | `svc-telephony` with pluggable carrier adapters and least-cost routing is a **Sprint V1 requirement**, not a V2 optimisation. Optimising model choice before fixing termination is misallocated effort. |
| **D2** | **No single speech vendor covers African languages. The Speech Router is the moat.** | Deepgram supports exactly **one** African language (Afrikaans) and **zero** African-accented English variants. Google Chirp covers 11 indigenous languages but has **no** `en-NG`/`en-KE`/`en-ZA`/`en-GH`. Azure is the **only** vendor with those accented-English locales — and publishes no prices. For indigenous-language **TTS** commercial coverage is effectively one Afrikaans voice (Google) and one South African English voice (AWS Polly *Ayanda*). | `svc-speech` is a first-class multi-vendor router with a **self-hosted model tier** for languages nobody sells. Language capability is tiered (§0.9) and exposed as product configuration, never assumed uniform. |
| **D3** | **Own the channel layer. Do not rent it.** | Faroflow rents its entire omnichannel ingestion from Zendesk Sunshine Conversations (per its own subprocessor page), which caps its channel coverage, its data residency (USA/Canada for that component) and its gross margin. Tugi Tark and Cevro both claim their own queue. | `gw-channel` with a Connector SDK is a **BUILD**. This is the single biggest architectural divergence from the closest observable competitor. |
| **D4** | **Region is a product feature, not a deployment detail.** | **Rwanda** (Law 058/2021 Art. 50), **Zambia** (DPA 2021 s.70(1) — covers *processing*, not just storage) and **Ethiopia** (Proclamation 1321/2024) impose hard in-country data requirements. **Kenya** DPA s.50 lets the Cabinet Secretary switch localisation on by instrument. Ghana's pending 2025 Bill would add it. | The platform deploys as an **isolated single-jurisdiction cell** — control plane, data plane, recordings, transcripts, embeddings and vector indexes all pinned. Model routing is a per-tenant, per-jurisdiction policy. See §0.6. |
| **D5** | **Latency has no slack. Put media and inference in-region.** | Acceptable TTFAB is **300–800 ms**; the optimised component budget is **670–1,450 ms** end-to-end; industry median P50 is already **1.4–1.7 s**. Network alone is 100–300 ms. Routing Lagos audio to us-east-1 consumes the entire LLM allowance. A South African operator reports that under 300 ms the bot "sounds abrasive" and over 700 ms "the customer realises they are talking to a machine that cannot keep up." | Published, monitored **TTFAB SLO per country**: P50 < 800 ms, P95 < 1,500 ms. Media plane in Cape Town / Johannesburg / Nairobi / Lagos / Cairo. The legal argument (D4) and the latency argument converge on the same architecture. |
| **D6** | **Western per-resolution pricing does not clear in Africa, and the clearing price differs by channel.** | A South African agent at R8,500–R12,000/month handling ~1,000 contacts implies a human cost of roughly **$0.50–$0.70 per contact**. Sierra ~$1.50/resolution, Lorikeet $0.80–1.50, Intercom Fin $0.99 are therefore **more expensive than a human in Nairobi or Johannesburg**. Incumbent seats cluster $55–$250 against an agent whose fully-loaded cost is $450–$650/month. Separately, the delivered cost of a voice resolution is roughly **5.4× that of a digital one** (Part XX), because telephony dominates. | Pricing is **hybrid**: low platform fee ($15–45/seat) + per verified automated resolution + consumption pass-through, with local-currency price lists (ZAR, KES, NGN, EGP, MAD, GHS). **The resolution price is banded by channel, not global: digital $0.06–$0.15, voice $0.22–$0.35.** A single channel-agnostic band cannot hold — at $0.10 a voice resolution is loss-making; at $0.35 a digital one fails the human-cost clearing test. The **Resolution Ledger is a first-class, auditable, exportable domain object** — it is the invoice and buyers will contest it. See Part XXI. |
| **D7** | **The margin is in the compliance and language SKUs, not the base platform.** | PCI-DSS **SAQ D = 329 controls vs SAQ A = 22 controls**; native DTMF masking plus channel separation is the largest single compliance-cost lever available to a buyer. EU AI Act Art. 50 transparency duties became enforceable **2 August 2026** (penalties to €15m/3% turnover) and most African BPO work is UK/EU/US-facing (South Africa: UK 55%, US 33%). No African country has EU adequacy, so SCCs plus a transfer impact assessment are mandatory on every EU-facing engagement. | Ship SCC templates, a TIA generator, a data-flow map, watermarked TTS with a verification endpoint, and an unavoidable AI-disclosure primitive **as product features**. Price them. |

---

## 0.2 Design principles (in priority order — ties break downward)

1. **Configuration over code.** Routing rules, SLAs, workflows, statuses, scorecards, prompts, queues, dispositions, retention and language policy are tenant data, versioned and auditable. A new queue, a new ticket status, a new escalation path or a new vertical pack must never require a deployment.
2. **Contract-first.** Every service publishes an OpenAPI 3.1 document and every event a JSON Schema, both generated from a single source in `packages/contracts`. Types are generated for TypeScript and Python. A service may not be called except through its published contract.
3. **One domain, one owner, one store.** No service reads another service's tables. Cross-domain reads go through APIs or projections built from events.
4. **Events for facts, APIs for questions.** State changes emit events (CloudEvents 1.0). Queries are synchronous API calls. Never both for the same purpose.
5. **Deterministic where regulated, probabilistic where helpful.** Money movement, account changes, self-exclusion, KYC decisions and compliance actions run through typed, testable, audited workflows. The LLM chooses *which* workflow and gathers *inputs*; it does not improvise the action.
6. **Degrade, never fail closed on customer contact.** Every AI dependency has a defined fallback ending in "route to human". A customer must always be able to reach a person.
7. **Buy commodity, build the wedge.** Explicit per-subsystem classification in Part XIV. The wedge is: **channel ownership, carrier abstraction, African language capability, the routing engine, the ticket/SLA engine, AI-native workforce planning, and the AI governance loop.** Everything else is bought, integrated or open-source-self-hosted. (WFM is on the wedge list deliberately: Amazon Connect charges $27/agent/month for forecasting and scheduling plus $12/agent/month for evaluations, so it is where seat pricing is defensible; and a WFM module that demonstrably lowers attrition is worth more per seat than a dialler in a market running 30%+ annual attrition. The *solver*, the labour-law content, and HRIS/payroll are buy/integrate — see Part IX §9.16.)
8. **Cost is a design constraint with a number attached.** Every service carries a cost-per-unit budget (Part XX). A feature that cannot be delivered inside its unit-cost budget is redesigned, not shipped.
9. **Multi-tenant by construction, siloed on demand.** Shared-schema plus row-level security by default; promotion of a tenant to a dedicated database or a dedicated jurisdiction cell must require **zero application code change**.
10. **Observable before feature-complete.** A service is not done until its traces, metrics, logs, health checks and SLO alerts exist.

---

## 0.3 Technology stack — binding choices

### Languages and runtimes

| Layer | Choice | Rationale | Rejected |
|---|---|---|---|
| Business services | **TypeScript 5.7+ / Node 22 LTS, NestJS 11** | One language shared with the frontend; largest hiring pool in Nairobi/Lagos/Cape Town/Johannesburg; excellent real-time ecosystem; NestJS gives DI, module boundaries and OpenAPI generation out of the box | Java/Spring (heavier, slower iteration for a small team); Go for everything (worse developer velocity on CRUD-heavy domains) |
| AI / ML / data services | **Python 3.12, FastAPI, Pydantic v2, `uv`** | Unavoidable ecosystem: model SDKs, `pgvector` tooling, forecasting (`statsmodels`, `scipy`, `prophet`-class), audio (`torchaudio`, `faster-whisper`), eval tooling | Node for AI (fights the ecosystem constantly) |
| Voice media / agent runtime | **Python (LiveKit Agents)** on the media path; **Go** only if profiling forces it | LiveKit Agents is the strongest open realtime-agent framework and is Python-first | Building a bespoke media pipeline (months of work, no differentiation) |
| SIP edge / SBC | **Kamailio** (signalling, registrar, TLS, fraud controls) + **LiveKit SIP** (media bridge) | Kamailio is the proven carrier-facing SBC; LiveKit SIP unifies PSTN and WebRTC into one media plane | Asterisk/FreeSWITCH as primary (heavier operationally for our use); Jambonz (good alternative, documented in Part VI as the fallback path) |
| Frontend | **React 19, TypeScript, Vite, TanStack Router + Query, Tailwind 4, shadcn/ui, Zustand** | Fast, boring, hireable. shadcn/ui gives an owned (not vendored) component layer | Next.js (SSR buys us nothing for an authenticated console and adds a server runtime); Angular (hiring); Vue (ecosystem depth for data grids) |
| Embeddable widget | **Vanilla TypeScript + Preact, Shadow DOM, target < 60 KB gzip** | Must not conflict with the host page's framework or CSS, and must load on a 3G Lagos connection | React widget (bundle size); iframe-only (breaks mobile viewport and audio permissions) |
| Desktop wrapper (V2) | **Tauri 2** | Small binary, needed only for softphone device control and screen recording | Electron (150 MB+ per install on constrained BPO desktops) |
| Mobile supervisor (V2) | **React Native / Expo** | Code sharing with web | Native twice |

### Data stores

| Store | Choice | Used for | Notes |
|---|---|---|---|
| OLTP | **PostgreSQL 17** (CloudNativePG operator, self-hosted) | All transactional domain data | Shared schema + `tenant_id` + `organization_id` + **Row-Level Security**. **One physically separate cluster per jurisdiction cell** — not a logical database in a shared cluster, which would share WAL, backups, host and superuser across jurisdictions and fail Rwanda Art. 50, Zambia s.70(1) and Ethiopia 1321/2024. `pg_partman` time-partitioning on every table exceeding ~10M rows/month: `message`, `ai_turn`, `ai_tool_call`, `audit_event`, `work_item`, `transcript_segment`, `usage_record`, `routing_decision`, `adherence_record`, `outbox_event`, `points_ledger`, `campaign_contact`, `qa_answer`, `sla_instance`, `guardrail_event`, `llm_call_record`. |
| Vector | **pgvector** (same Postgres) → **Qdrant** self-hosted at V2 | RAG embeddings, semantic ticket dedup | Starting in Postgres avoids a second system, a second backup story and a second residency surface. Promote only when recall or index size demands it; the `VectorStore` port makes this a contained swap. |
| Cache / ephemeral state **and (at MVP only) durable job state** | **Valkey 8** (Redis-compatible, BSD) | Agent presence, routing state, rate limits, idempotency keys, WebSocket session registry, and — at MVP only — BullMQ/`taskiq` job queues | Valkey not Redis: licence certainty. **Classification caveat:** at MVP this store holds durable obligation state (SLA timers, escalation jobs), which is not "ephemeral". It therefore runs with AOF persistence and replication at MVP, and `svc-sla`'s reconciliation sweep (§0.11) exists specifically to make a Valkey loss survivable. Temporal at V1 moves durable obligations to Postgres and restores Valkey to a genuinely ephemeral role. |
| Event backbone | **NATS JetStream** | Domain events, work queues, real-time fan-out, KV for config cache | Chosen over Kafka for a bootstrapped team: single binary, no JVM/ZooKeeper, native multi-tenancy via accounts, subject hierarchies that map cleanly to `<domain>.<entity>.<action>`, built-in KV and object store. **Escape hatch:** the `EventBus` port allows adding Redpanda/Kafka as an analytics ingestion log at V2 if JetStream retention/replay proves insufficient. |
| CDC | **Transactional outbox** (`outbox_event` table + publisher worker) | Guaranteed event emission with the state change | Debezium rejected — it would drag in Kafka purely for CDC. |
| Analytics / OLAP | **ClickHouse** self-hosted. Single node is acceptable **only until the first paying customer**; a replica is mandatory before Pilot Entry. | Interaction analytics, real-time dashboards, KPI store, metric aggregation, log/trace backend for SigNoz (until 100 customers — see below) | Enormous cost win at contact-centre volumes. No African region exists on ClickHouse Cloud, Confluent or Snowflake — self-hosting is also the residency answer. **The replica is not optional:** §0.11 commits `svc-analytics` to 99.95% on the real-time operational seed path, which a single node cannot deliver. Do not soften the SLO to keep the single node. |
| Object storage | **Cloudflare R2** (primary, zero egress) + **per-jurisdiction S3-compatible** where localisation is mandated | Recordings, transcripts, attachments, exports, backups | R2's zero egress is decisive: recording retrieval and QA playback are egress-heavy. |
| Search | **Postgres FTS** (MVP) → **Typesense** self-hosted (V1) | Ticket/conversation/knowledge search | ClickHouse handles analytical text search; Typesense handles typo-tolerant agent-facing search. **No `svc-search` exists** — that would violate "one domain, one owner". Each domain service owns and maintains its own Typesense collection (`svc-ticket`, `svc-knowledge`, `svc-conversation`, `svc-customer`), projected from its own events, using a shared `packages/search` client for indexing conventions, tenant scoping and query building. Cross-domain search in the Agent Desktop is a federated query fanned out by the BFF, not a shared index. |
| Durable orchestration | **MVP:** BullMQ on Valkey for TypeScript services, `taskiq` on the **same Valkey** for Python services (BullMQ is Node-only and ten services in §0.5 are Python — a single queue technology is not available across both at MVP). **V1:** **Temporal** self-hosted on Postgres, which has first-class TypeScript *and* Python SDKs and therefore unifies both. | SLA timers, escalation chains, campaign orchestration, AI tool-call sagas, long-running approvals | Temporal removes an entire class of home-grown timer bugs. Deferring it to V1 is a deliberate complexity-deferral, at the cost of a dual-queue MVP. **Consequence to accept:** the `svc-sla` ±5 s timer-accuracy objective is demanding on BullMQ; §0.11 therefore specifies a reconciliation sweep so a missed scheduler wake-up degrades to a *late* notification, never a lost obligation. |
| Time series (infra) | ClickHouse via **SigNoz** | Metrics, traces, logs | One OLAP engine to operate, not three. |

### Platform and operations

| Concern | Choice | Notes |
|---|---|---|
| Orchestration | **Kubernetes (k3s, self-managed)** | One substrate everywhere. Cluster per jurisdiction cell. |
| Compute substrate | **OVH bare metal (RISE line)** for the EU/global cell; **AWS `af-south-1`** for the South Africa cell; local providers for hard-localisation cells | OVH RISE-L (16c/32t, 128 GB, 1 Gbps) at **$177/mo** is the published-price bootstrapper baseline. Hetzner's June 2026 repricing (dedicated-CPU cloud up ~170%) removed its historic advantage. AWS `af-south-1` carries roughly a **+15%** premium over `eu-west-1` and has reduced service availability — accepted for the SA residency cell only. |
| IaC | **OpenTofu** (infra) + **Helm** (workloads) + **ArgoCD** (GitOps) | Every environment reproducible from git. **OpenTofu, not Terraform:** we reject Redis and Vault on licence grounds and choose Valkey and OpenBao, so applying a different standard to the IaC tool would be incoherent. Terraform is BUSL-1.1; OpenTofu is the MPL-2.0 fork and is drop-in at our usage level. |
| CI/CD | **GitHub Actions** → ArgoCD | Trunk-based, short-lived branches, preview environments per PR. |
| Secrets | **SOPS + age + External Secrets Operator** (MVP) → **OpenBao** (V1) | OpenBao (Apache-2.0 Vault fork) avoids BSL exposure. |
| Identity | **Keycloak** self-hosted | OIDC/SAML/SCIM included; **no per-MAU cost** — decisive when a single BPO tenant may have 5,000+ agent accounts. Auth0/WorkOS/Clerk rejected on unit economics at BPO scale. **Realm strategy is hybrid, not realm-per-tenant:** realm-per-tenant does not scale past the low hundreds of realms, so a dedicated realm is provisioned **only** where a tenant requires its own SSO/SCIM/IdP isolation; all other tenants share a realm with tenant scoping carried in the token claim and enforced by RLS. Hard architectural review at **200 realms**. |
| Observability | **OpenTelemetry** everywhere → **SigNoz** self-hosted (ClickHouse-backed) | Reuses the ClickHouse we already run. Datadog rejected: $15–23/host plus $1.70/million indexed log events is 1–2 orders of magnitude too expensive at contact-centre log volume, and its LLM-observability pricing is not even public. **Mandatory separation trigger:** SigNoz shares the analytics ClickHouse only until **100 customers**, after which it moves to its own cluster. Sharing beyond that point means a log or trace flood during an incident can breach a customer's dashboard freshness SLO at precisely the worst moment. |
| LLM observability | **Langfuse** self-hosted | OSS, self-hostable, no per-trace vendor bill. Deliberately **not** LangSmith — see §0.4. |
| Error tracking | **GlitchTip** self-hosted | Sentry's self-hosted deployment is materially heavier to operate for equivalent value at our scale. Revisit only if GlitchTip's SDK compatibility becomes limiting. |
| Feature flags | **OpenFeature** + **Unleash** self-hosted | Flags are also how vertical packs and per-tenant capability gating ship. |
| API edge | **Envoy** as `api-gateway`, with a Node control plane | TLS, auth introspection, tenant resolution, rate limiting, request routing, WAF hooks. Kong OSS was the alternative and is **rejected**, not deferred: Envoy's xDS control plane lets tenant routing and rate-limit policy be driven from `svc-config` without a gateway redeploy. |
| CDN / edge | **Cloudflare** | Widget delivery, TURN (Cloudflare Realtime), DDoS, WAF, R2 co-location. |
| WebRTC media | **LiveKit** self-hosted SFU; **Cloudflare Realtime TURN** for relay | Cloudflare Realtime at $0.05/GB egress with 1,000 GB free covers roughly **46,000 free audio call-hours** — it removes SFU/TURN cost from the model almost entirely at MVP scale. |
| Monorepo | **pnpm workspaces + Turborepo** (TS), **`uv` workspaces** (Python), single git repository | One repo, one CI, one contract package. |

> **Explicit trade-off, stated once so it is not re-litigated per sprint (ADR-001):** self-hosting Postgres, ClickHouse, NATS, Keycloak, LiveKit, SigNoz and Langfuse instead of buying managed equivalents costs roughly **$3,300/month at 100 customers** against **$17,000–22,000** for managed equivalents — a saving of **$14,000–19,000/month**, materially larger than a first estimate suggests. It requires one genuinely SRE-capable engineer from Sprint F1. That is the bootstrapper's trade and we are taking it deliberately.
>
> **The fallback is not like-for-like, and this must not be misread.** If the SRE hire does not happen, the managed path (Neon, ClickHouse Cloud, Grafana Cloud) is viable *only* for a non-localised business: **neither ClickHouse Cloud nor Confluent offers an African region**, so that path forfeits D4 entirely — no hard-localisation cells, no Rwanda, Zambia or Ethiopia, and no in-country residency SKU. Taking the fallback is therefore a decision to abandon a differentiator and a revenue line, not merely to accept a higher run rate. Reviewed at the V1 gate.

---

## 0.4 What we deliberately do NOT use

| Not using | Reason |
|---|---|
| **LangChain / LangGraph** as the agent framework | Our differentiator is *deterministic, auditable, regulated* workflows with typed tool contracts and step-level provenance. Framework abstraction churn is a direct threat to that, and it makes prompt/version governance someone else's schema. We build `svc-ai-orchestrator` on plain provider SDKs plus Pydantic models. (Note: Faroflow's subprocessor list shows LangChain used for logging, implying a LangChain/LangGraph orchestration stack — this is a considered divergence, not an oversight.) |
| **LangSmith** | Would put our AI trace data — including customer conversation content — in a third-party US processor, directly conflicting with D4. Langfuse self-hosted instead. |
| **Zendesk Sunshine Conversations** or any rented omnichannel layer | See D3. Channel ownership is the wedge. |
| **GraphQL** | Adds a schema-stitching and N+1 problem for zero benefit on an authenticated console with well-known access patterns. REST + OpenAPI + a thin BFF per app. |
| **Kafka at MVP** | Operational weight unjustified before V2 analytics volume. NATS JetStream first, documented escape hatch. |
| **Microservice-per-entity** | 37 services grouped in 8 planes, with clear bounded contexts. Anything finer is a distributed monolith with extra latency. |
| **Managed CCaaS as a base** (Amazon Connect, Twilio Flex) | Amazon Connect is the real price floor at $0.038/voice-min and it is tempting — but its African DID coverage is South-Africa-only from `af-south-1`, some generative features are unavailable there, and building on it forfeits both the carrier-abstraction margin (D1) and the residency story (D4). We benchmark against Connect in Part XX; we do not build on it. |
| **Vapi / Retell / Bland** as the production voice runtime | Excellent for prototyping and a legitimate week-1 spike, but $0.05–0.31/min platform fees on top of telephony destroy D1's economics at scale, and none of them solve African language coverage. Used only for pre-MVP validation. |
| **WhatsApp as an acquisition channel for gambling verticals** | No African country is on Meta's permitted Real Money Gambling list, and even approved businesses may not promote or transact. Supported as a *service* channel on an approved WABA only, with a hard policy guard in `gw-channel`. |
| **Per-MAU identity vendors** | See Keycloak rationale. |

---

## 0.5 Service inventory — canonical names

Naming: `svc-*` for domain services, `gw-*` for gateways that terminate an external protocol, `web-*` for user-facing apps, `job-*` for scheduled workers. Directory: `services/<name>`, `apps/<name>`.

Every service in the table has, without exception: an OpenAPI document, a published event contract, a `/healthz` and `/readyz` endpoint, OTel instrumentation, an SLO in §0.11, a runbook, and a documented failure mode.

### Contested-ownership rulings

Four entities have more than one plausible owner. Principle 3 (§0.2) requires exactly one. These rulings are binding and resolve the ambiguity permanently.

| Entity | Owner of record | Other services' role |
|---|---|---|
| **Queue / skill definition** | `svc-config` — name, membership rules, SLA default, business hours, permissions, metric configuration. The administrator's write path. | `svc-routing` owns *runtime state* only: current depth, wait times, assignment decisions. It reads definitions through a cached projection and never writes them. `svc-presence` owns live agent-skill availability. |
| **Consent** | `svc-customer` owns the consent **record** — the fact that a person granted or withdrew a permission, when, through what mechanism, and with what evidence. It is customer data and lives with the customer. | `svc-compliance` owns the **policy that interprets** the record: what a given jurisdiction requires, what basis is valid, what expiry applies. `svc-campaign` and `gw-channel` are **read-only evaluators** that call the policy and are refused or permitted. **This ruling matters more than it looks:** consent is the legal basis for every outbound contact, and POPIA fines reach R10m with imprisonment for repeat offenders. An ambiguous owner here is a compliance defect, not untidiness. |
| **Customer-facing sends** | Split by cardinality, and the split is the ruling. `svc-notify` owns **single transactional sends to a customer** (an OTP, a resolution notification, a ticket acknowledgement, an appointment confirmation) — dispatched through `gw-channel`, subject to the same consent and quiet-hour gates. `svc-campaign` (V1) owns **bulk and campaign** sends, pacing, dialler modes and list management. | Without this split, MVP has no owner for an OTP — `svc-notify` was scoped to internal notification and `svc-campaign` does not exist until V1. `svc-workflow` may *trigger* a send but never performs one. |
| **Curated phrase banks** | `svc-language` — the versioned, human-authored, per-language acknowledgement and protocol phrase banks required by the T4 enforcement rule (§0.9) and the compliance protocols, **including recorded audio** for T4 voice, since no synthesis exists for those languages. | `svc-knowledge` owns customer-facing *knowledge content*; phrase banks are language assets with a different review workflow (native-speaker sign-off, not subject-matter sign-off) and a different failure mode. `svc-ai-orchestrator` reads them. |

### Plane 1 — Edge & Experience

| Service | Purpose | Language |
|---|---|---|
| `api-gateway` | TLS termination, JWT introspection, tenant resolution, rate limiting, request routing, audit tap | Envoy + Node control plane |
| `svc-realtime` | WebSocket/SSE fan-out hub: agent desktop state, supervisor dashboards, live transcripts | TS |
| `web-agent` | Agent Desktop (omnichannel workspace) | React |
| `web-admin` | Administration & configuration console | React |
| `web-supervisor` | Real-time operations, wallboards, intraday | React |
| `web-portal` | Customer self-service ticket portal | React |
| `widget-web` | Embeddable chat + WebRTC call widget | Preact/TS |

### Plane 2 — Communication

| Service | Purpose | Language |
|---|---|---|
| `gw-channel` | Normalises every inbound/outbound digital channel to a canonical message envelope; hosts channel connectors via the Connector SDK | TS |
| `gw-voice` | SIP/WebRTC signalling, call leg lifecycle, media session control, DTMF, recording capture, transfer | TS control + Kamailio/LiveKit |
| `svc-telephony` | **Carrier Abstraction Layer:** number inventory, carrier adapters, least-cost routing, CDRs, fraud controls, regulatory document tracking per country | TS |
| `svc-conversation` | Conversation and message system of record; threading, participants, state machine, read receipts | TS |
| `svc-email` | MIME ingest/egress, thread reconstruction, attachment extraction, bounce/DMARC handling | TS |
| `svc-recording` | Recording pipeline, PCI/PII redaction, DTMF masking windows, encryption, retention enforcement, playback authorisation | TS + Python (audio) |
| `svc-transcript` | Streaming and batch transcript assembly, diarisation, segment indexing, redaction propagation | Python |
| `svc-campaign` **(V1)** | Customer-facing outbound: campaign definition, contact lists, pacing and dialler modes (preview/progressive/predictive), attempt strategies, answering-machine detection, consent and quiet-hour gating, proactive messaging sends. Distinct from `svc-notify`, which is scoped to internal per-user notification. | TS |

### Plane 3 — Work Distribution

| Service | Purpose | Language |
|---|---|---|
| `svc-routing` | **ACD:** universal work-item model, configurable routing engine, **runtime** queue state, priority, overflow, failover, callback | TS |
| `svc-presence` | Agent state, capacity, channel concurrency limits, real-time occupancy | TS |
| `svc-workflow` | Trigger→condition→action automation engine; versioned tenant workflow definitions; Temporal workers | TS |
| `svc-sla` | SLA policy evaluation, timer start/pause/resume, breach prediction, escalation triggers | TS |

### Plane 4 — Customer & Case

| Service | Purpose | Language |
|---|---|---|
| `svc-customer` | Customer 360: identity resolution, profile, consent, preferences, segments, risk indicators, external CRM federation | TS |
| `svc-ticket` | Ticketing & case management: lifecycle, fields, links, merge/split, timeline, comments, custom schemas | TS |
| `svc-knowledge` | Knowledge bases, article authoring and versioning, ingestion connectors, gap detection, per-language variants | TS |

### Plane 5 — AI

| Service | Purpose | Language |
|---|---|---|
| `gw-llm` | **LLM Gateway:** provider routing, jurisdiction pinning, cost/latency policy, prompt caching, fallback chains, token accounting, per-tenant budgets | Python |
| `svc-ai-orchestrator` | Agent runtime: session lifecycle, planning, typed tool calling, memory, confidence scoring, handover decisioning | Python |
| `svc-rag` | Chunking, embedding, hybrid retrieval, reranking, citation binding, freshness | Python |
| `svc-speech` | **Speech Router:** STT/TTS provider selection by language/dialect/accent/confidence; self-hosted model serving for unsupported languages | Python |
| `svc-language` | Language and dialect detection, translation routing, terminology glossaries, transliteration, the language-capability tier registry, and the **curated phrase banks** (human-authored per-language acknowledgement and protocol text, plus recorded audio for T4 voice languages) | Python |
| `svc-guardrail` | PII/PAN detection and redaction, prompt-injection defence, output policy checks, toxicity, compliance signal detection (RG/AML/vulnerability) | Python |
| `svc-agent-assist` | Real-time human copilot: suggestions, next-best-action, live summaries, knowledge surfacing, compliance nudges | Python |
| `svc-aiops` | **AI Governance:** prompt registry and versioning, eval suites, golden datasets, regression runs, hallucination and safety testing, cost/latency telemetry, model promotion gates | Python |

### Plane 6 — Workforce & Quality

| Service | Purpose | Language |
|---|---|---|
| `svc-wfm` | Forecasting (Erlang C + Erlang A), staffing requirements, scheduling, shifts, breaks, leave, adherence, shrinkage, intraday | Python |
| `svc-qa` | Scorecards, sampling, AI-assisted and human evaluation, calibration, appeals, coaching plans | TS + Python (scoring) |
| `svc-gamification` | Points ledger, badges, leaderboards, challenges, guardrails against perverse incentives | TS |

### Plane 7 — Analytics

| Service | Purpose | Language |
|---|---|---|
| `svc-analytics` | Metric definition registry, aggregation pipelines, report engine, scheduled exports, custom report builder | TS + ClickHouse |
| `job-ingest` | Event → ClickHouse ingestion, late-arrival handling, schema evolution, S3/R2 archival | TS |

### Plane 8 — Platform

| Service | Purpose | Language |
|---|---|---|
| `svc-identity` | Tenants, organizations, teams, users, roles, permissions, API keys, SSO/SCIM (fronts Keycloak) | TS |
| `svc-config` | Versioned tenant configuration registry: **definitions** of queues, skills, channels, business hours, SLA policies, statuses, dispositions, tags, custom fields, vertical packs | TS |
| `svc-audit` | Append-only audit log, tamper-evidence, retention, export, legal hold | TS |
| `svc-billing` | Usage metering, **Resolution Ledger**, rating, entitlements, subscriptions, invoicing, multi-currency price books | TS |
| `svc-notify` | Notification routing across email/SMS/push/in-app/webhook with per-recipient preferences and quiet hours. Serves **both** internal recipients (agents, supervisors, admins) **and** single transactional customer-facing sends — OTPs, resolution notifications, acknowledgements — dispatched via `gw-channel` under the same consent and quiet-hour gates. Bulk and campaign sends belong to `svc-campaign`. | TS |
| `svc-integration` | Integration hub: connector registry, credential brokerage, outbound webhooks with signed delivery and replay, field mapping, sync scheduling | TS |
| `svc-compliance` | Jurisdiction policy engine, retention matrix enforcement, DSAR fulfilment, consent, breach-clock automation, SCC/TIA artefact generation, AI-disclosure ledger | TS |

**Total: 5 apps + 37 services.** Not all exist at MVP — see Part XV for the MVP subset and Part XVII for the sprint in which each is created.

**Browser support baseline** (binding for all `web-*` apps and `widget-web`): Chrome/Edge 111+, Safari last 2 major versions, Firefox ESR current. Tailwind 4 requires Chrome 111+, which means **Chrome ≤ 109 — the ceiling on Windows 7 — is unsupported**. This is a deliberate trade: the BPO install base does contain such machines, so an **Environment Readiness Check** is shipped as a pre-sales and onboarding tool that reports browser, RAM, screen resolution, audio devices and network quality against the requirements in Part VIII §8.2. Discovering an unsupported fleet during onboarding is recoverable; discovering it after go-live is not.

---

## 0.6 Multi-tenancy, residency and the cell model

### Tenancy model (BPO-aware)

```
Cell (deployment boundary, jurisdiction-pinned)
  └── Tenant (paying customer)                    ─┐
        └── Organization (BPO's end-client)        ─┴─ the two tenancy levels; both appear on every row
              └── Business Unit                    ─┐
                    └── Team                       ─┴─ operational groupings, not isolation boundaries
```

**Two tenancy levels, one deployment boundary, two operational groupings.** Precisely: `tenant_id` and `organization_id` are the isolation keys present on every domain row and enforced by RLS. Business Unit and Team are routing, planning and reporting groupings — they are *not* isolation boundaries and must never be relied on for access control. The Cell is a deployment boundary above tenancy, not a tenancy level.

- **Cell** — an independently deployed stack pinned to a jurisdiction. Has its own Kubernetes cluster, Postgres, ClickHouse, object storage, media plane and model endpoints. Cells share only the *global registry* (which cell a tenant lives in) and the CI/CD pipeline. Cells never replicate customer data across jurisdictions.
- **Tenant** — a paying customer. Carries `residency_region`, `plan`, `entitlements`, `jurisdiction_policy_id`.
- **Organization** — required for the BPO model: a BPO is one tenant with many end-clients, each needing isolated data, separate reporting, separate branding, separate SLAs, and in some cases separate residency. Every domain table carries **both** `tenant_id` and `organization_id`. This is non-negotiable and cannot be retrofitted.
- **Business Unit / Team** — operational grouping for routing, WFM and reporting.

### Isolation mechanics

| Level | Default | Promotion path (no code change) |
|---|---|---|
| Row | `tenant_id` + `organization_id` on every table; **Postgres RLS on both keys**. The connection middleware sets a tenant identifier **and an organisation set** — a set, not a single value, because a BPO supervisor legitimately spans several end-clients while an end-client's own user must see exactly one. A single-valued organisation variable cannot express both, and omitting the organisation predicate entirely would leave cross-organization reads inside a BPO tenant unprotected at the data layer. RLS is `FORCE`d and verified by an automated test generated for every new table on every migration. **Connection-pooling constraint:** session variables and transaction-mode pooling do not mix — the context must be set inside the transaction, and the pooler configuration is part of the isolation test surface, not an operational detail. | — |
| Schema | Shared schema | Per-tenant schema for large tenants |
| Database | Shared cluster | Dedicated Postgres cluster (`tenant.database_url` indirection) |
| Cell | Regional shared cell | Dedicated single-tenant cell (enterprise / hard-localisation SKU) |

### Cell plan

| Cell | Location | Serves | Trigger |
|---|---|---|---|
| `eu-1` | OVH Gravelines / Frankfurt | EU-facing BPO work, global default, non-localised African markets | MVP |
| `za-1` | AWS `af-south-1` (Cape Town), **all three AZs** — plus an optional Teraco JB1 (Johannesburg) media/SBC edge site | South Africa (POPIA), SADC | First SA enterprise customer. **Correction of a common error:** `af-south-1`'s three availability zones are all within the Cape Town region and no AWS Local Zone exists in Johannesburg, so there is no "Johannesburg AZ". Johannesburg presence, where a customer requires it for call-path latency or resilience, is a colocated media and SBC edge, not an AWS AZ. |
| `ke-1` | Nairobi | Kenya (ODPC; latent s.50 localisation), East Africa | **Media + inference satellite at V1**; full cell on Kenyan enterprise win or ODPC instrument |
| `ng-1` | Lagos | Nigeria (NDPA/GAID) | **Media + inference satellite at V1**; full cell on Nigerian tier-1 customer |
| `eg-1` | Cairo | Egypt (PDPL 151/2020, licensing regime, Oct 2026 deadline) | Egyptian BPO customer |
| `xx-1` | Rwanda / Zambia / Ethiopia — single-country cells | **Hard localisation.** Rwanda Art. 50, Zambia s.70(1) (processing too), Ethiopia 1321/2024 | Contract-triggered only; priced as a dedicated SKU |

### Satellites versus full cells — resolving the D5 tension

D5 commits to a published per-country TTFAB SLO, and D1 says Nigeria and Kenya are the market. But a *full* cell is expensive and only a hard-localisation law or an enterprise contract justifies one. The resolution is a two-stage footprint:

| | **Media + inference satellite** | **Full cell** |
|---|---|---|
| Contains | Kamailio SBC, LiveKit SFU/SIP media, `svc-speech` inference **including at least one GPU** (without it, audio travels to the parent cell for STT and the entire D5 network budget is consumed — the GPU is the whole point), `gw-llm` egress, edge cache | Everything: full control plane, Postgres, ClickHouse, object storage, all 37 services |
| Data at rest | **None persisted locally** — media transits, transcripts and records are written to the parent cell | All customer data resident |
| Solves | Latency (D5) | Latency **and** residency (D4) |
| Cost | **Roughly 20–30% of a full cell** (≈$1,200/month against a full `eu-1` cell at ≈$4,700), driven by the accelerator. A GPU-less satellite is cheaper at ~17% but does not satisfy D5 and is therefore not a satellite — it is a media relay. | Full |
| Timing | **`ke-1` and `ng-1` at V1** | Contract-triggered |

This is the honest reading: at **MVP** the per-country TTFAB SLO is published only for jurisdictions where a satellite or cell exists — which at MVP means `eu-1` and `za-1`. Nigeria and Kenya get their SLO at V1 when the satellites land. Publishing a Lagos latency SLO while terminating in Gravelines would be a commitment we would breach on day one, and the blueprint says so rather than papering over it.

**Rule:** a jurisdiction with hard localisation gets a full cell or gets no service. There is no partial compliance. A jurisdiction with a latency commitment gets at least a satellite. Neither rule is negotiable at sales' request.

---

## 0.7 Event taxonomy

**Envelope:** CloudEvents 1.0 over NATS JetStream. Subject = event type.

**Type format:** `akili.<domain>.<entity>.<action>` — lower snake, past tense verbs.

**Required attributes:** `id` (ULID), `source` (service name), `type`, `time` (RFC3339 UTC), `subject` (primary entity id), `datacontenttype`, `dataschema` (versioned schema URI), plus extensions: `tenantid`, `organizationid`, `traceid`, `correlationid`, `causationid`, `schemaversion`, `jurisdiction`.

**Canonical domains:** `conversation`, `voice`, `email`, `ticket`, `customer`, `routing`, `agent`, `ai`, `speech`, `language`, `knowledge`, `workflow`, `sla`, `qa`, `survey`, `wfm`, `gamification`, `campaign`, `billing`, `identity`, `config`, `compliance`, `integration`, `analytics`, `platform`.

Four of these exist for reasons worth recording. **`language`** is separate from `speech` because translation, glossary and tier-registry events occur on text channels where no speech is involved. **`survey`** exists because a CSAT survey can follow a voice-only interaction that never produced a ticket, so `akili.ticket.csat.received` cannot carry it. **`platform`** carries operational facts — failover executed, DR drill completed, RTO attainment measured, cell provisioned — which otherwise have no lawful event type. **`campaign`** is distinct from `workflow` per the ownership ruling in §0.5.

There is no `message` domain: messages are an entity within `conversation` (`akili.conversation.message.received`). Every event type has exactly **four** segments — `akili`, domain, entity, past-tense action. A three-segment or plural-entity type is a contract defect.

**Near-miss collisions are the most dangerous contract defect in this system** and must be caught by CI, not by review. `akili.ticket.ticket.status_changed` and `akili.ticket.status.changed` are both syntactically legal, mean the same thing, and have different subjects — a consumer subscribing to one silently misses every event published as the other, with no error anywhere. The canonical form is always **`<domain>.<entity>.<action>` with the entity named in full**, so: `akili.ticket.ticket.status_changed`. The contract build fails on any two event types whose normalised token multiset is identical.

**Representative events** (the full registry lives in `packages/contracts/events`):

```
akili.conversation.conversation.created
akili.conversation.message.received
akili.conversation.message.sent
akili.conversation.conversation.closed
akili.voice.call.offered            akili.voice.call.answered
akili.voice.call.transferred        akili.voice.call.ended
akili.voice.recording.available     akili.voice.dtmf.masked
akili.email.message.ingested        akili.email.thread.matched
akili.routing.work_item.enqueued    akili.routing.work_item.assigned
akili.routing.work_item.rejected    akili.routing.queue.overflowed
akili.agent.state.changed           akili.agent.capacity.exhausted
akili.ai.session.started            akili.ai.turn.completed
akili.ai.tool_call.executed         akili.ai.confidence.below_threshold
akili.ai.handover.requested         akili.ai.resolution.claimed
akili.ai.guardrail.triggered        akili.ai.disclosure.delivered
akili.ticket.ticket.created         akili.ticket.ticket.status_changed
akili.ticket.ticket.assigned        akili.ticket.ticket.escalated
akili.ticket.ticket.merged          akili.ticket.ticket.resolved
akili.speech.transcript.completed   akili.speech.provider.degraded
akili.campaign.contact.attempted    akili.campaign.campaign.completed
akili.sla.timer.started             akili.sla.timer.paused
akili.sla.breach.imminent           akili.sla.breach.occurred
akili.customer.profile.merged       akili.customer.consent.changed
akili.compliance.signal.detected    akili.compliance.retention.enforced
akili.qa.evaluation.completed       akili.qa.appeal.raised
akili.wfm.forecast.published        akili.wfm.adherence.breached
akili.billing.resolution.recorded   akili.billing.usage.metered
akili.analytics.restatement.published
akili.analytics.backfill.completed
akili.billing.resolution.provisional  akili.billing.resolution.finalised
akili.billing.resolution.disputed     akili.billing.resolution.adjusted
akili.conversation.ticket_decision.recorded
akili.routing.coverage.unavailable    akili.language.tier.changed
akili.survey.response.received        akili.platform.failover.executed
```

**Four of these deserve explanation, because each closes a gap found by tracing real journeys through the architecture:**

- **`billing.resolution.*` lifecycle.** The Resolution Ledger is the invoice (D6). It needs provisional→finalised transition at the verification window, plus dispute and adjustment states, plus a shadow-count feed the customer can reconcile against. Without these events the contractual promise of an interrogable invoice cannot be delivered.
- **`conversation.ticket_decision.recorded`.** Emitted whenever the conversation-versus-ticket rules engine decides, *including when it decides no ticket is needed*. Without it, "deliberately no ticket" and "a ticket that should have existed but was missed" are indistinguishable in analytics — which makes the rules engine untunable and quietly inflates the containment story.
- **`routing.coverage.unavailable`.** Emitted when a required skill or language has no scheduled coverage. This is the signal that binds the T4 language rule (§0.9), the handover treatment ladder and WFM coverage planning together. Without it, a T4 contact routes into a queue nobody staffs and simply waits.
- **`language.tier.changed`.** A tier change alters AI behaviour, verification basis, QA authority and gamification weighting simultaneously. It must be an announced, audited event, never a silent config edit.

**Rules.** Events are immutable facts, never commands. Every consumer is idempotent, keyed on `id`. Schema evolution is additive-only; a breaking change means a new `schemaversion` and a parallel-run migration. Every event that carries customer content is subject to the same redaction pipeline as its source artefact.

---

## 0.8 The Universal Work Item

Everything routable is a **work item**. This single abstraction is what makes "add a channel without redesigning the core" true, and it is the reason ticketing is a connective layer rather than a silo.

```
work_item
  id, tenant_id, organization_id
  type            : voice_inbound | voice_outbound | voice_webrtc | chat | email
                  | social_message | sms | ussd | ticket | callback | task
                  | qa_review | approval
  source_ref      : { conversation_id? , call_id? , ticket_id? , email_id? }
  customer_id?
  channel_id?
  queue_id
  priority        : 0..100 (computed, never raw user input)
  required_skills : [{ skill_id, min_proficiency }]
  required_language : bcp47
  sla_policy_id?
  state           : pending | offered | assigned | active | parked | wrapping | done | abandoned
  concurrency_cost: numeric  -- how much of an agent's capacity this consumes
  routing_context : jsonb    -- segment, VIP, sentiment, AI summary, compliance flags
  created_at, enqueued_at, first_assigned_at, closed_at
```

A voice call, a WhatsApp message, an email, a ticket needing follow-up, a QA review task and a supervisor approval are all work items with different `type`, `concurrency_cost` and routing predicates. `svc-routing` knows only work items. Adding a channel means adding a connector and a `type` — not touching the router.

**`ussd` is deliberately its own type, not `social_message`.** A USSD session is synchronous and blocking against a network-enforced session timeout of roughly 60–180 seconds; it carries `concurrency_cost` 1.0, the same as a voice call. Mapping it to `social_message` at a fractional concurrency cost would let the router hand one agent five simultaneous sessions, four of which would time out at the network before the agent reached them. USSD is a first-class channel in African markets and is modelled as one.

---

## 0.9 Language capability tiers

Language support is **tiered per modality, declared and enforced** — never assumed uniform. `svc-language` owns the tier registry; `svc-speech`, `gw-llm`, `svc-qa` and `svc-gamification` read it; the Agent Desktop and admin console display it.

### The registry is per-modality, not per-language

A single tier per language cannot describe reality: Arabic has strong text and adequate speech; Swahili has good recognition and no synthesis at all. Every language therefore carries **three current tiers and one target**:

| Field | Meaning |
|---|---|
| `tier_text` | Native LLM comprehension and generation quality |
| `tier_stt` | Speech recognition availability and accuracy |
| `tier_tts` | Speech synthesis availability and naturalness |
| `tier_effective_text` | = `tier_text`. Governs digital channels. |
| `tier_effective_voice` | = **worst of** `tier_text`, `tier_stt`, `tier_tts`. Governs voice channels. A language with T1 text and no TTS is T4 for voice. |
| `tier_target_text`, `tier_target_stt`, `tier_target_tts` + `target_date` (absolute, with a year) | Roadmap only. **Never** consulted at runtime. Per-modality, because a language's plan is usually to fix one modality — "Yoruba: STT to T2 by 2027-Q2" — not to lift all three. A single `tier_target` field could not represent the registry's own initial data. |

Consumers read `tier_effective_text` or `tier_effective_voice` depending on channel. Nothing reads a bare "tier".

| Tier | Definition | Behaviour |
|---|---|---|
| **T1 — Native** | Production-grade in this modality | Native LLM, native RAG, native KB, native speech. Standard escalation thresholds. |
| **T2 — Native, assisted** | Good but with a named limitation (accent gap, one voice only, dialect gap) | Native path with a documented compensation. Standard escalation. |
| **T3 — Translation-mediated** | Weak native quality but usable | Detect → translate to a T1 pivot → reason → translate back, with glossary and back-translation check. **Confidence thresholds raised, escalate sooner.** AI evaluation in `svc-qa` is advisory only. |
| **T4 — Human-only** | No reliable capability in this modality | AI **must not** attempt resolution. Acknowledge from a curated, human-authored phrase bank and route. Language becomes a hard routing skill. |

**Initial assignment** (from the vendor capability research; re-validated each quarter by an automated capability probe in `svc-aiops`):

| Language | text | stt | tts | **voice eff.** | target | STT source | TTS source | Notes |
|---|---|---|---|---|---|---|---|---|
| English (en-GB/US) | T1 | T1 | T1 | **T1** | — | Any (AssemblyAI cheapest at $0.0025/min) | ElevenLabs Flash (~75 ms TTFB) / Polly | |
| English — Nigerian `en-NG` | T1 | T1 | T2 | **T2** | — | **Azure** — only vendor with `en-NG` | Polly `en-ZA` *Ayanda* (nearest accent) | Accented English is the dominant real traffic in NG/KE urban contact centres — this matters more than indigenous-language support |
| English — Kenyan `en-KE` | T1 | T1 | T2 | **T2** | — | **Azure** | Polly `en-ZA` *Ayanda* | |
| English — South African `en-ZA` | T1 | T1 | T1 | **T1** | — | Azure, AWS Transcribe | **Polly `en-ZA` Ayanda (Generative)** | Best commercial African-accent voice available anywhere |
| English — Ghanaian `en-GH` | T1 | T1 | T2 | **T2** | — | **Azure** | Polly `en-ZA` *Ayanda* | |
| French | T1 | T1 | T1 | **T1** | — | Any | Any | Francophone West/Central Africa |
| Portuguese | T1 | T1 | T1 | **T1** | — | Any | Any | Angola, Mozambique |
| Arabic — MSA | T1 | T1 | T2 | **T2** | — | Azure, Google | Polly `arb` (Standard only), Google `ar-XA` (Chirp3-HD) | |
| Arabic — Egyptian `ar-EG` | T1 | T2 | T3 | **T3** | T2 tts | Azure, Google | No `ar-EG` voice → MSA voice | Dialect variant, not a separate language |
| Afrikaans | T1 | T1 | T2 | **T2** | — | Google Chirp/Chirp3, Deepgram Nova-3 (its only African language), AWS | Google `af-ZA` **Standard only** — one female voice | The only indigenous-adjacent language with both STT and TTS commercially |
| Swahili | T1 | T1 | **T4** | **T4** → T2 | T2 tts Q2 | Google Chirp `sw`/`sw-KE`, Azure `sw-KE`/`sw-TZ`, Speechmatics | **None commercial → self-host** | `sw-TZ` unsupported on Google Chirp2. Voice-blocked purely by TTS. |
| Zulu | T2 | T1 | **T4** | **T4** → T2 | T2 tts Q2 | Google `zu-ZA`, Azure, AWS (batch + streaming) | **None commercial → self-host** | Reported 7.89% WER at 50 h W2v-BERT |
| Amharic | T2 | T1 | **T4** | **T4** → T3 | T3 tts Q3 | Google `am-ET` (incl. Chirp3), Azure | **None commercial → self-host** | AWS streaming unavailable in `af-south-1` |
| Somali | T3 | T1 | **T4** | **T4** | T3 tts | Google, Azure, AWS | **None → self-host** | |
| Xhosa | T3 | T2 | **T4** | **T4** → T3 | T3 tts Q3 | Google Chirp2 only | **None → self-host** | |
| Yoruba | T3 | T3 | **T4** | **T4** → T3 | T2 stt Q2 | Google Chirp/Chirp2; **fine-tuned Whisper** self-hosted | **None → self-host** | Fine-tuning reported to cut WER ~48% → 23.7% |
| Hausa | T3 | T3 | **T4** | **T4** → T3 | T2 stt Q2 | Google; AWS batch only; **fine-tuned Whisper** | **None → self-host** | Reported ~40% → 18.1% WER |
| Igbo | T3 | T3 | **T4** | **T4** → T3 | T2 stt Q2 | Google Chirp2; **fine-tuned Whisper** | **None → self-host** | Reported ~52% → 22.4% WER |
| Shona | T3 | T3 | **T4** | **T4** | T3 | Google `sn-ZW` | **None → self-host** | |
| Wolof | T3 | T3 | **T4** | **T4** | T3 | Google `wo-SN`, AWS batch | **None → self-host** | |
| **isiNdebele** | **T4** | **T4** | **T4** | **T4** | T3 (no date) | **No vendor support anywhere** | None | Human-only until a self-hosted model exists. Academic work notes isiNdebele is severely underrepresented even within African-language research models. |
| Sepedi, Tswana, Sotho, Venda, Tsonga, Swati | T4 | T4 | T4 | **T4** | T3 | Limited or none | None | SA official languages; 9 of the 11 are low-resource |

**The single most commercially important row in this table is not an indigenous language — it is `en-NG` / `en-KE` / `en-GH`.** Urban African contact-centre traffic is predominantly accented English, and Azure is the only vendor that recognises it. A platform that supports isiZulu but mis-transcribes Lagos English has solved the wrong problem.

**Read the `tts` column carefully.** Seventeen languages in this table carry `tts = T4` — no commercial synthesis exists for any of them. Of those, **five are voice-blocked *solely* by that absence**: Swahili, isiZulu, Amharic, Somali and isiXhosa all have T1 or T2 recognition paired with T4 synthesis. A further five (Yoruba, Hausa, Igbo, Shona, Wolof) need both recognition and synthesis work; the remaining seven (isiNdebele and the six-language Sepedi/Tswana/Sotho/Venda/Tsonga/Swati group) have nothing in any modality.

Recognition is largely solved by Google Chirp. **Synthesis is solved by nobody.** That asymmetry is the specific technical gap the self-hosted model programme exists to close, and it is unusually tractable: closing synthesis alone converts five languages from voice-unusable to T2, without touching recognition at all. That is the highest-leverage engineering programme in this blueprint.

**Self-hosted model tier** (`svc-speech`, V1): fine-tuned Whisper-large-v3 / MMS / W2v-BERT for STT, and MMS-TTS / XTTS-v2 / Piper for TTS, per language. Research indicates **50–400 hours** of data is sufficient to beat commercial APIs on these languages (reported Swahili 11.36% WER at 400h XLS-R; Afrikaans 2.11% at 50h Whisper; Zulu 7.89% at 50h W2v-BERT). Data acquisition — partnering with BPOs for consented, de-identified audio — is a strategic programme, not an engineering task. See Part V §5.9.

**Enforcement rule:** if a conversation's effective tier for its channel modality is T4, `svc-ai-orchestrator` must not attempt resolution. It acknowledges in that language from a curated, human-authored phrase bank and creates a work item with `required_language` set. Attempting T4 resolution is a defect, not a degradation. Note the practical consequence: a Swahili *chat* is fully AI-serviceable (T1 text) while a Swahili *call* is human-only (T4 voice) until synthesis exists. The registry makes that distinction machine-readable rather than a matter of judgement.

---

## 0.10 AI behaviour contract

Binding constraints on every AI surface. Violations are P1 defects.

1. **Disclosure is unavoidable.** Every AI-led conversation opens with a locale-appropriate, channel-appropriate AI disclosure, logged to `svc-compliance` as an immutable disclosure record with the exact text and timestamp. Required by EU AI Act Art. 50 (live since 2 Aug 2026, penalties to €15m/3% turnover) and it is also simply the right default. Not tenant-disableable — only the wording is configurable, from an approved set.
2. **Synthetic audio is marked.** All TTS output carries a machine-readable marking, with a verification endpoint. Art. 50's marking/detection obligation extends to 2 Dec 2026 for already-deployed generative systems.
3. **Confidence is explicit and calibrated.** Every AI turn emits a confidence score with a declared basis (retrieval score, self-report, entailment check, or ensemble). Thresholds are per-tenant, per-intent, per-language config — never hard-coded.
4. **Grounded or silent.** Any factual claim about the customer's account, balance, transaction or entitlement must come from a tool call or a cited knowledge chunk. No answer without provenance. Unsourced factual claims are blocked by `svc-guardrail`, not merely discouraged.
5. **Tools are typed and tiered.** Every tool has a JSON Schema, an idempotency key, a risk tier and an authorisation policy:
   - **Tier 0 — read-only, non-sensitive:** AI may call freely (FAQ lookup, order status, business hours).
   - **Tier 1 — read, sensitive:** requires verified customer authentication (balance, transaction history, personal data).
   - **Tier 2 — write, reversible:** requires authentication + confirmation turn + audit (update address, resend document, reset password).
   - **Tier 3 — write, irreversible or financial:** requires human approval by default; tenant may opt in to autonomous execution per tool, per amount ceiling, with a mandatory audit trail (refund, payout, credit adjustment).
   - **Tier 4 — prohibited to AI:** never autonomous under any configuration. Includes self-exclusion reversal, vulnerability/wellbeing determinations, KYC approval, AML decisions, account closure, and anything a regulator would call a "decision affecting the individual".
6. **Escalation always wins.** An explicit customer request for a human is honoured immediately and unconditionally on every channel. No retention loop, no "let me try once more", no exceptions.
7. **Compliance signals pre-empt everything.** If `svc-guardrail` detects a vulnerability, self-harm, responsible-gambling, fraud, AML, legal-threat or regulator-complaint signal, the AI stops attempting resolution, follows the configured protocol, and hands to a qualified human. This is a hard interrupt in the orchestrator loop, evaluated before response generation, not a post-hoc filter.
8. **Prompts are versioned artefacts.** No prompt string in application code. All prompts live in `svc-aiops` with semantic versions, changelogs, eval results and a promotion gate. Production traffic references a pinned version. Rollback is one API call.
9. **Every model call is attributed and budgeted.** `gw-llm` records tenant, organization, conversation, purpose, model, tokens, cached tokens, latency and cost on every call. Per-tenant monthly budgets with soft-warn and hard-stop, degrading to a cheaper model tier rather than failing.
10. **PII never leaves the jurisdiction without policy.** `gw-llm` enforces per-tenant, per-jurisdiction model allow-lists. A Zambian or Ethiopian tenant cannot route inference to a US endpoint — Zambia's s.70(1) covers *processing*, not just storage. Where no in-region commercial endpoint exists, the fallback is a self-hosted model in-cell or human handling.

---

## 0.11 Service Level Objectives

Per-service SLOs, measured on a 28-day rolling window. Error budget policy: exhausting 100% of an error budget freezes feature deployment for that service until the budget recovers.

**Every service has a row. No exceptions.** Availability figures below are *internal engineering targets* at V1 maturity; the *contractual* commitment to customers is stated separately at the foot of this section and is deliberately lower.

| Service | Availability | Latency | Correctness / other |
|---|---|---|---|
| `api-gateway` | 99.95% general; **99.99% for the WebSocket upgrade and offer-delivery path** | p95 < 120 ms overhead | The same bounding logic applied to `svc-realtime` below applies to the edge the WebSocket is established through. That path runs on dedicated Envoy listeners with its own capacity headroom and its own alerting. |
| `svc-realtime` | 99.9% general; **99.99% for the offer-delivery subscription class** | Event→client p95 < 300 ms; offer delivery p95 < 150 ms | A 99.99% router delivering through a 99.9% transport is bounded at 99.9%. The work-item-offer channel is therefore separately classed, isolated and separately alerted. |
| `gw-voice` | 99.99% | Call setup p95 < 800 ms; **TTFAB p50 < 800 ms, p95 < 1,500 ms** | Post-dial delay p95 < 2 s; call failure rate < 0.5% |
| `gw-channel` | 99.95% | Inbound ingest→ack p95 < 500 ms | Zero message loss; delivery retried to 24 h |
| `svc-telephony` | 99.95% | Carrier selection p95 < 50 ms | CDR completeness 100%; fraud-rule evaluation on 100% of outbound attempts |
| `svc-conversation` | 99.95% | Write p95 < 150 ms; read p95 < 200 ms | |
| `svc-email` | 99.9% | Ingest→conversation p95 < 30 s | Zero silent drops; bounce classified within 5 min |
| `svc-recording` | 99.9% | Available for playback < 60 s after call end | **100%** redaction coverage on masked windows; zero unredacted PAN persisted |
| `svc-transcript` | 99.9% | Streaming segment p95 < 500 ms behind audio; batch < 0.3× realtime | Redaction propagated to 100% of derived artefacts |
| `svc-campaign` (V1) | 99.5% | Pacing decision p95 < 100 ms | Abandonment within configured limit; 100% consent and quiet-hour gate evaluation |
| `svc-routing` | 99.99% | Enqueue→offer p95 < 1 s | No work item unrouted > 60 s without an explicit overflow decision |
| `svc-presence` | 99.95% | State-change ingest p95 < 200 ms | Agent-state timeline contiguity 100% — no gaps, no overlaps (WFM adherence depends on it) |
| `svc-workflow` | 99.9% | Trigger→first action p95 < 2 s | Zero unbounded loops reaching production; action-budget enforced 100% |
| `svc-sla` | 99.95% | Timer accuracy ± 5 s | **Error-budget-bounded, not absolute:** a per-minute deadline reconciliation sweep guarantees a missed scheduler wake-up degrades to a *late* notification. Lost obligations: zero. Late notifications: < 0.05% of due events. |
| `svc-customer` | 99.95% | Profile read p95 < 250 ms (incl. external federation timeout of 800 ms with cached fallback) | Merge operations fully reversible |
| `svc-ticket` | 99.9% | Write p95 < 200 ms; timeline read p95 < 400 ms | |
| `svc-knowledge` | 99.9% | Article read p95 < 200 ms | Published-version consistency 100% |
| `gw-llm` | 99.95% | Routing overhead p95 < 40 ms | Fallback success > 99.9%; jurisdiction policy violations: **zero** |
| `svc-ai-orchestrator` | 99.9% | First token p95 < 900 ms (text); < 500 ms (voice) | Hallucination rate on eval suite < 2%; correct-escalation rate > 95% |
| `svc-rag` | 99.9% | Retrieval p95 < 250 ms | Citation validity 100% (every cited chunk resolvable) |
| `svc-speech` | 99.95% | STT partial p95 < 300 ms; TTS TTFB p95 < 250 ms | WER within 15% of declared per-language baseline |
| `svc-language` | 99.95% | Detection p95 < 80 ms; translation p95 < 600 ms | Detection accuracy > 97% on languages ≥ T2. **Separately and non-negotiably: T4 detection recall > 95%**, measured as "correctly identified as *some* T4 language" rather than as the exact language. The entire §0.9 T4 enforcement rule depends on detecting T4, so an SLO that covers only ≥ T2 would make the rule unfalsifiable. Low-confidence detection where a T4 language is among the top candidates resolves **to T4** — the safe direction. |
| `svc-guardrail` | 99.99% | Inline check p95 **< 60 ms on the voice path**, < 120 ms on digital | **PII/PAN detection recall > 99.5%; compliance-signal recall > 98%.** Fails *closed* — an unavailable guardrail blocks AI response generation and escalates to a human; it does not pass traffic through. **The split budget is deliberate:** a 120 ms guardrail plus orchestrator pre-flight consumes the entire voice pre-generation allowance in the TTFAB budget (Part VI), so a guardrail that met a single 120 ms target would breach the voice SLO while passing its own. The voice path uses a reduced deterministic check set with the full classifier running in parallel and interrupting mid-utterance if it fires late. |
| `svc-agent-assist` | 99.5% | Suggestion p95 < 1.5 s (cancelled if missed) | Never blocks the agent; degradation is silent |
| `svc-aiops` | 99.5% | Prompt resolution p95 < 30 ms (cached) | 100% of production traffic on a pinned prompt version |
| `svc-wfm` | 99.5% (never synchronous in a 99.99% path — schedules are cached into `svc-routing`/`svc-presence` on publication and remain valid until superseded) | Nightly full refresh < 4 h; interactive queue-day re-forecast < 20 s; site intraday re-forecast < 60 s | **WAPE < 15%** at interval grain; **MAPE < 15% at daily grain per queue** for queues with daily mean ≥ 50 contacts (MAPE is unbounded as actuals approach zero, so it is not a valid interval-grain metric); \|bias\| < 3% |
| `svc-qa` | 99.5% | AI evaluation < 90 s per interaction | AI/human score agreement (Cohen's κ) > 0.7 per question, per language |
| `svc-gamification` | 99.0% | Ledger write p95 < 300 ms | Ledger reconciles to 100%; reversals only, never deletions |
| `svc-analytics` | 99.5% historical; **99.95% for the real-time operational seed path** consumed by `web-supervisor`, `svc-wfm` intraday and live ticket views | Real-time dashboard freshness < 10 s **measured from queryability**; historical query p95 < 3 s | **Zero reconciliation variance** against OLTP and against the Resolution Ledger; drill-through must reconcile exactly with its own aggregate. A wrong number is worse than a missing number. |
| `job-ingest` | 99.9% | **Event→queryable p95 < 6 s** | Zero event loss; late arrivals to 24 h correctly re-aggregated, with an explicit audited restatement path beyond 24 h. **The 6 s figure is deliberate:** the two freshness budgets compose serially, so ingest cannot be allowed the full 10 s or the dashboard SLO breaches by construction. |
| `svc-identity` | 99.99% | Token introspection p95 < 50 ms | Cross-tenant authorisation failures: zero |
| `svc-config` | 99.95% | Config read p95 < 30 ms (cached) | Config version consistency across services < 5 s |
| `svc-audit` | **99.99%** | Write p95 < 100 ms | **Append-only, zero loss, tamper-evident.** Fails *closed* — but only for the blocking class (see below). Raised to 99.99% because a fail-closed dependency at 99.95% would mathematically bound every 99.99% service that writes audit records. |
| `svc-billing` | 99.9% | | **Zero** metering loss; resolution ledger reconciles to 100% |
| `svc-notify` | 99.5% | Dispatch p95 < 10 s | At-least-once delivery; preference and quiet-hour respected 100% |
| `svc-integration` | 99.5% | Webhook dispatch p95 < 2 s | Signed delivery 100%; replayable for 7 days |
| `svc-compliance` | 99.95% | Breach clock start < 1 min from detection | 100% AI-disclosure coverage; retention actions executed within 24 h of due date |

### Front-end application SLOs

The five apps in §0.5 also carry objectives; the claim that "every service has a row" was previously narrower than it read.

| App | Availability | Performance | Other |
|---|---|---|---|
| `web-agent` | 99.95% | Initial payload ≤ 450 KB; screen-pop to interactive p95 < 1.0 s; heap < 350 MB at 20 open conversations; steady-state bandwidth < 12 kbps | Unhandled-error rate < 0.1% of sessions; degradation ladder engages before any interaction is lost |
| `web-supervisor` | 99.9% | Wallboard first paint p95 < 2.0 s; live tile update p95 < 1.0 s | |
| `web-admin` | 99.5% | Page interactive p95 < 2.5 s | Every config write audited and versioned |
| `web-portal` | 99.9% | Page interactive p95 < 2.0 s on a 3G profile | No internal data ever rendered |
| `widget-web` | 99.95% | **≤ 60 KB gzip**; time-to-interactive p95 < 1.5 s on 3G; zero host-page CSS or JS conflicts | Offline queueing with no message loss across a reconnect |

**Two services fail closed** — `svc-guardrail` and `svc-audit`. Every other service degrades open. This asymmetry is deliberate and must not be "optimised" away under incident pressure.

### Reconciling fail-closed audit with "degrade, never fail closed on customer contact" (§0.2.6)

These two rules collide whenever the operation being audited is on the customer-contact path. The resolution is a scoped split, and it is binding:

| Class | Behaviour on audit unavailability | Operations |
|---|---|---|
| **Blocking** | The operation is **refused**. | Permission grants and role changes, configuration changes, retention and jurisdiction policy changes, masked-field reveals, data exports, impersonation and break-glass, **any Tier 3 tool execution**, key destruction, consent changes, and every write to the Resolution Ledger. |
| **Spooling** | The operation **proceeds**; the audit record is written to a durable, hash-chained local spool and replayed on recovery. A spool that cannot be written escalates to a P1 and *then* blocks. | Contact establishment, message delivery, AI turn completion, routing decisions, agent state changes. |

A customer can always reach a human even when the audit store is down. A supervisor cannot silently grant themselves a permission. Both properties hold simultaneously only because the classes are separated.

### Platform-level commitments (contractual, deliberately lower than the engineering targets above)

99.9% monthly platform availability at MVP; 99.95% at V1; **99.99% voice availability is an Enterprise-tier commitment only**, because it requires the multi-carrier and multi-AZ media topology described in Part VI.

**Footprint carve-out — read with §0.6.** The TTFAB latency SLO is committed **only for jurisdictions where a full cell or a media-and-inference satellite exists**. At MVP that is `eu-1` and `za-1`; Nigeria and Kenya receive their commitment at V1 when the satellites land. No contract may assert a latency SLO for a jurisdiction with no local footprint.

**RPO/RTO qualification.** RPO 5 min / RTO 60 min at V1 applies to **in-cell failure scenarios** (node, rack, AZ, database failover). It does **not** apply unqualified to cell loss: a hard-localisation cell (`xx-1`) has no lawful second location, so its cell-loss RTO is 4–24 hours and is disclosed as such in the contract. Committing 60 minutes where the law forbids a second site would be a commitment we could not honour.

---

## 0.12 Repository layout

```
akili/
├── apps/
│   ├── web-agent/  web-admin/  web-supervisor/  web-portal/  widget-web/
├── services/
│   ├── api-gateway/  svc-realtime/
│   ├── gw-channel/  gw-voice/  svc-telephony/  svc-conversation/
│   │   svc-email/  svc-recording/  svc-transcript/  svc-campaign/
│   ├── svc-routing/  svc-presence/  svc-workflow/  svc-sla/
│   ├── svc-customer/  svc-ticket/  svc-knowledge/
│   ├── gw-llm/  svc-ai-orchestrator/  svc-rag/  svc-speech/
│   │   svc-language/  svc-guardrail/  svc-agent-assist/  svc-aiops/
│   ├── svc-wfm/  svc-qa/  svc-gamification/
│   ├── svc-analytics/  job-ingest/
│   └── svc-identity/  svc-config/  svc-audit/  svc-billing/
│       svc-notify/  svc-integration/  svc-compliance/
├── packages/
│   ├── contracts/          # OpenAPI + JSON Schema source of truth; codegen TS + Python
│   ├── sdk-ts/  sdk-py/    # generated clients
│   ├── connector-sdk/      # channel connector framework
│   ├── tool-sdk/           # AI tool definition framework
│   ├── ui/                 # shared React component library
│   ├── auth/  telemetry/  tenancy/  testing/
├── infra/
│   ├── opentofu/          # per-cell
│   ├── helm/               # per-service charts + umbrella
│   ├── argocd/             # app-of-apps per cell
│   └── migrations/         # per-service, forward-only, tenant-safe
├── evals/                  # AI eval suites, golden datasets, regression fixtures
├── docs/
│   ├── adr/                # architecture decision records
│   ├── runbooks/
│   └── blueprint/          # this document set
└── tools/                  # dev scripts, load-test harnesses, data generators
```

**Conventions.** Trunk-based development. Conventional Commits. Every service containerised and independently deployable. Forward-only migrations, tenant-safe, tested against a seeded multi-tenant fixture. Contract changes are always additive within a major version. No service depends on another service's database — enforced by a CI check on connection strings.

---

## 0.13 Definition of Done — applies to every sprint, without exception

A sprint is complete only when **all** of the following hold. "It works" is not a completion criterion.

1. **Contracts** — OpenAPI and event schemas committed to `packages/contracts`; TS and Python clients regenerated; contract tests green.
2. **Tests** — unit ≥ 80% line coverage on changed services; integration tests against real Postgres, NATS, Valkey **and ClickHouse** via Testcontainers (ClickHouse is not optional: the `job-ingest` and `svc-analytics` SLOs are only verifiable against a real engine); API contract tests; at least one end-to-end journey test if the sprint touches a customer-visible path.
3. **Tenant isolation** — an automated test proves cross-tenant reads and writes are impossible for every new table, via RLS. This test is mandatory and non-waivable.
4. **Migrations** — forward-only, reversible by a documented compensating migration, tested on a copy of a seeded multi-tenant dataset.
5. **Observability** — OTel traces span the new path; RED metrics exported; structured logs with `tenant_id`, `trace_id`, no PII; `/healthz` and `/readyz` implemented; SLO recording rule and alert defined.
6. **Security** — authz enforced at the service boundary (not only the gateway); inputs validated at the edge; secrets from the secret store only; SAST and dependency scan clean of high/critical; threat-model delta noted if the attack surface changed.
7. **AI (if applicable)** — prompts registered and versioned in `svc-aiops`; eval suite exists and passes its threshold; guardrail coverage confirmed; cost per interaction measured against budget; a regression suite entry added.
8. **Compliance (if applicable)** — retention class assigned to every new data element; PII classified and tagged; audit events emitted for every state change; jurisdiction policy respected.
9. **Documentation** — service README (purpose, inputs, outputs, dependencies, failure modes); runbook for the top three failure modes; ADR if a decision was made.
10. **Acceptance criteria** — the sprint's stated criteria demonstrated in a staging environment, with evidence recorded (test output, screenshot, trace, or load-test report).
11. **System still works** — the full end-to-end smoke suite passes. The system is in a demonstrable, deployable state at every sprint boundary.

---

## 0.14 Glossary of terms used consistently throughout

| Term | Meaning in this blueprint |
|---|---|
| **Work item** | The universal routable unit (§0.8). Not "task", not "contact", not "job". |
| **Interaction** | A completed customer engagement on one channel — the analytics grain. |
| **Conversation** | A threaded sequence of messages on a digital channel, possibly spanning sessions. |
| **Session** | One continuous connected period within a conversation (one call, one chat visit). |
| **Case / Ticket** | Used interchangeably; the entity is `ticket`. A case may span many conversations. |
| **AI Agent** | A configured, versioned autonomous conversational agent (`ai_agent`). |
| **Agent** | A human. Always "human agent" where ambiguity is possible. |
| **Cell** | An independently deployed, jurisdiction-pinned stack (§0.6). |
| **Tenant** | A paying customer organisation. |
| **Organization** | An end-client within a tenant (the BPO model). |
| **Verified Resolution** | An AI-completed resolution that passed post-hoc verification and was not escalated — the billable unit (Part XXI). **Verification basis varies by language tier:** at T1/T2 an LLM entailment check is a valid basis; at **T3 it is not**, because §0.9 makes AI evaluation advisory only at that tier — a T3 resolution is verified by a deterministic outcome signal (the tool call succeeded, the customer confirmed, no reopen within the window) or by human sampling, never by AI judgement alone. At T4 no AI resolution exists to verify. |
| **Contained Resolution** | AI handled the contact with no human involvement but verification was inconclusive — **not billed**. |
| **Assisted Escalation** | AI gathered context then handed to a human — **not billed**. |
| **Automation-eligible contacts** | The canonical denominator for every containment and automation *rate*. A contact is automation-eligible if: its channel is AI-enabled for the tenant, its effective language tier for that modality is T1–T3, no pre-emptive compliance signal fired before the first AI turn, the tenant's AI budget was not exhausted, and no tenant policy excluded its queue or intent. Contacts excluded by any of these are removed from both numerator and denominator. Without a single canonical denominator, containment rate is unfalsifiable and every dashboard, forecast and invoice disagrees. |
| **TTFAB** | Time To First Audio Byte: caller stops speaking → first audible agent audio. The primary voice latency metric. |
| **Language tier** | T1–T4 capability classification (§0.9). |
| **Vertical pack** | A configuration bundle (queues, fields, workflows, prompts, KB templates, compliance rules) for an industry. Configuration, never code. |

---

## 0.15 Standing rulings

Cross-cutting decisions that emerged from tracing real journeys through the architecture (Annex C) and would otherwise be decided inconsistently in five different sprints.

### R1 — Customer identity inside a BPO tenant is scoped to the organisation

A `customer` row is scoped to `(tenant_id, organization_id)`. One human contacting two end-clients of the same BPO is **two customer records**, deliberately. The alternative — one record spanning organisations — is a data-isolation breach: end-client A would see that its customer also deals with end-client B, which is commercially unacceptable and in many contracts unlawful.

A **tenant-level identity link** may exist, but only as an explicitly opt-in, consent-gated, separately-permissioned feature that a BPO enables per end-client pair with both clients' agreement. It is off by default and it is never inferred. The identity-resolution rules in Part VII therefore always carry the organisation predicate; omitting it is a security defect, not a matching improvement.

### R2 — Quiet hours are one policy, not one per channel

Quiet-hour windows are a property of the **jurisdiction policy** in `svc-compliance`, evaluated identically for voice, SMS, USSD and messaging. The canonical default is **08:00–20:00 recipient-local Monday to Friday, 09:00–17:00 Saturday, no Sunday contact**, tightened where a jurisdiction requires it. Channels may not carry their own windows. A tenant seeing two different windows for the same jurisdiction because it used two channels is a defect — and the more permissive window is always the one that gets audited.

Recipient-local is computed from the customer's stated timezone, falling back to the number's country, falling back to the tenant's default. Where all three are unknown, the contact is deferred, not sent.

### R3 — SLA first-response semantics under AI handling

An **automated acknowledgement never satisfies a first-response SLA.** If it did, every tenant's first-response metric would become meaningless the day AI was enabled, and the number they use to manage their business would silently stop measuring anything.

Instead, three clocks run and all three are reported:

| Clock | Satisfied by | Purpose |
|---|---|---|
| `time_to_first_acknowledgement` | Any response including AI | Customer-experience measure |
| `time_to_first_substantive_response` | An AI turn that materially addresses the request, **or** a human response | The SLA-bearing clock |
| `time_to_first_human_response` | A human only | Reported where a tenant's contract or regulator requires human contact |

A resolution achieved entirely by AI satisfies the substantive clock — the AI's contribution is fully visible and creditable. A holding message does not.

### R4 — Gamification and the AI path

Three rules, all guards against incentives the AI path creates:

1. **AI agents never appear on human leaderboards.** An `ai_agent` is not a competitor; ranking humans against a system that handles ten thousand contacts an hour is demoralising and meaningless.
2. **A human who resolves a contact the AI pre-handled receives full credit**, normalised for the difficulty of the residual work. As containment rises the remaining human contacts get *harder*, so penalising agents for a rising AHT they did not cause is both unfair and a direct incentive to avoid escalated work.
3. **No gamification rule may reference containment, deflection or escalation rate.** Rewarding an agent for not escalating, or for pushing work back to AI, converts a quality metric into a customer-harm mechanism.

### R5 — When a downstream document contradicts this file

This file wins, and the downstream document is corrected — not the reverse. Where a downstream part has already reasoned carefully to a different conclusion, that reasoning is an ADR proposal against this file, raised explicitly, and not a silent divergence. Several such proposals were raised while this blueprint was drafted and are recorded in Annex D.
