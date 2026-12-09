# PART XIII — DATA ARCHITECTURE

**Binding parent:** Part 0 v1.1. Every service name, store choice, event name, tenancy rule and convention below is taken from it. Where this document adds detail it adds detail only; where it appears to conflict, Part 0 wins and the conflict is an ADR.

**Classification keys used throughout** (established in Annex A §A.3.1 and reused verbatim so that one vocabulary spans the blueprint):

**PII class** — `P0` non-personal · `P1` pseudonymous identifier · `P2` identifying/contact data · `P3` special-category or regulated-sensitive (health, vulnerability, RG status, biometric, criminal) · `P4` payment data, never persisted in the clear.

**Retention class** — `R-OP` operational default, per-tenant, typically 24 months · `R-REG-24M` regulated interaction audit trail, ≥ 2 calendar years (MGA Art. 19) · `R-LOG-12M` security/audit log, ≥ 12 months with ≥ 3 months hot-searchable (PCI Req. 10) · `R-FIN-7Y` financial record · `R-MIN` minimise aggressively, default 90 days · `R-DERIVED` recomputable, retained only while its source is retained · `R-CFG` configuration, retained for the life of the tenant plus the audit floor · `R-EPH` ephemeral, seconds to hours, never backed up · `R-HOLD` legal hold, overrides every shorter class.

The effective class for any field is `max(tenant policy, jurisdiction policy, data-class floor)`, capped by hard localisation and overridden by legal hold, resolved by `svc-compliance`. §13.10 gives the matrix.

---

## 13.1 Principles

These are the data-layer expression of Part 0 §0.2. They are stated as rules with a stated failure mode, because a principle whose violation is invisible is decoration.

| # | Principle | What it means concretely | What breaks without it |
|---|---|---|---|
| **DP1** | **One domain, one owner, one store.** | Every table has exactly one owning service from the §0.5 inventory. That service is the only process with write credentials, and in the normal case the only process with read credentials. `svc-ticket` owns `ticket`; `svc-conversation` owns `conversation` and `message`; `svc-routing` owns `work_item`. No exceptions, including "just for reporting". | Shared tables become an undeclared API. The first cross-service `SELECT` freezes the schema of the owning service permanently, and the second one makes every migration a cross-team negotiation. This is how a microservice estate becomes a distributed monolith with worse latency. |
| **DP2** | **No cross-service database access.** | Enforced three ways, not one: a per-service Postgres role with grants only on its own tables; a CI check on connection strings (§0.12); and an automated test asserting that each service's role is denied on a foreign table. Prose discipline is not enforcement. | A service that reads another's tables cannot be deployed, scaled, partitioned, promoted to a dedicated database or moved to another cell independently — which destroys the promotion path in §13.6. |
| **DP3** | **Events for facts, APIs for questions.** | State changes emit CloudEvents on NATS JetStream via the transactional outbox. Queries are synchronous REST calls against a published OpenAPI contract. Never both for the same purpose, and never an "event" that is really a command. | Dual mechanisms produce two answers that disagree, and nobody can say which is authoritative. Command-shaped events couple the producer to the consumer's internals and re-create the shared database in message form. |
| **DP4** | **Projections, not joins across services.** | Where a service needs another domain's data on its read path, it maintains a local, eventually-consistent projection built from events, with a declared staleness bound and a documented rebuild procedure. `svc-routing` holds a projection of skills and schedules; `svc-wfm` holds interval actuals; `svc-qa` holds interaction stubs. A projection is owned by its consumer and is never authoritative. | Synchronous cross-service reads on a hot path multiply availability. A 99.5% service inside a 99.99% path caps that path at 99.5%, which is exactly the trap Part 0 §0.11 calls out for `svc-wfm` inside `svc-routing`. |
| **DP5** | **Every row carries `tenant_id` and `organization_id`.** | Both columns, NOT NULL, on every domain table without exception, including junction tables, ledgers, outbox rows, partition children and archived objects. Both are in the RLS predicate. Business Unit and Team are groupings on top and are never used for isolation. | Part 0 §0.6: non-retrofittable. Retrofitting `organization_id` onto a live BPO tenant's history is an unbounded data-archaeology project, because the information needed to populate it no longer exists. |
| **DP6** | **Retention and jurisdiction are properties of the data, not of a policy document.** | Every persisted element carries a resolvable retention class and a jurisdiction. Every object key encodes cell, tenant and organisation. Deletion is a scheduled, audited, verified event emitting `akili.compliance.retention.enforced`, not a cron job's good intentions. | A retention promise that lives only in a PDF is discovered to be false during a regulator's inspection or a DSAR, at which point it is a breach rather than a bug. |
| **DP7** | **Derived artefacts inherit the classification of their source.** | A transcript of a call containing a PAN is cardholder data. So is its summary, its QA sample, its search document and its embedding. Classification propagates along the artefact graph, and the artefact graph is materialised at write time. | Reconstructing "what was derived from this recording" after the fact is impossible, so retro-redaction and erasure cannot be proven complete. §13.11. |
| **DP8** | **The analytics grain is not the transactional grain.** | Postgres holds the current state and the operational history needed to run a contact centre. ClickHouse holds the immutable fact stream at analytics grain. The same number is computed once, in one place, from one definition in the `svc-analytics` metric registry. | Two systems computing "AHT" from two schemas produce two numbers, and the platform loses the argument with the customer about their own invoice. |
| **DP9** | **Ledgers are append-only; corrections are entries, not updates.** | `points_ledger`, `resolution_record`, `usage_record`, `audit_event`, `sla_pause_ledger` and `outbox_event` are insert-only. A reversal is a new row referencing the original. No `UPDATE`, no `DELETE`, enforced by grant and by reconciliation. | D6 makes the resolution ledger the invoice. A mutable invoice line is not evidence, and buyers *will* contest it. |
| **DP10** | **Identifiers are ULIDs, times are `timestamptz` in UTC, money is minor units plus ISO-4217.** | ULID for lexicographic-sortable, time-ordered, index-friendly keys generated client-side without a round trip. No `timestamp without time zone` anywhere. No floating-point money. IANA zone stored alongside any wall-clock intent (schedules, business hours, quiet hours). | Sequential integers leak volume and force server round-trips; naive timestamps produce the 23- and 25-hour-day bugs that WFM adherence cannot survive; float money produces reconciliation failures nobody can explain. |
| **DP11** | **Configuration is versioned data with an effective window.** | Queues, SLA policies, scorecards, prompts, routing rules, retention matrices and language tiers are rows with a semantic version and an effective-from/to. Operational records pin the version they were evaluated under. | Without pinning, editing an SLA policy silently rewrites two years of historical compliance, and no dispute about a past breach can be settled. |
| **DP12** | **Volume is designed for before it arrives.** | Any table projected to exceed roughly 50 million rows per year at the 100-customer point is time-partitioned from its first migration, not when it becomes a problem. Partitioning a live 400-million-row table is an outage. | The alternative is discovering the need during an incident, which is when the migration is least safe to perform. |

---

## 13.2 Store topology

Seven stores, each with a single justification. Adding an eighth requires an ADR that names what the existing seven cannot do.

| Store | Role | Non-negotiable property it provides |
|---|---|---|
| **PostgreSQL 17** (CloudNativePG, self-hosted, one cluster per cell) | System of record for all transactional domain state | Transactions across a domain's tables, RLS as the isolation primitive, `pg_partman` time-partitioning, and the transactional outbox that makes event emission atomic with the state change |
| **pgvector** (in the same Postgres) | RAG embeddings, semantic dedup, related-case linking | One backup story, one residency surface, one operational skill set. Promoted to Qdrant only when recall or index size forces it, behind the `VectorStore` port |
| **ClickHouse** (self-hosted, single node → cluster, per cell) | Analytics facts, KPI store, real-time aggregates, and the SigNoz metrics/traces/logs backend | Columnar compression and aggregation at contact-centre volume for a two-orders-of-magnitude cost saving over the alternatives, self-hosted so that it is also the residency answer |
| **Valkey 8** | Ephemeral state: presence, routing candidate sets, rate limits, idempotency keys, WebSocket session registry, live counters, BullMQ/`taskiq` queues | Sub-millisecond read/write on state that must never be durable and must never be backed up |
| **NATS JetStream** | The event log; work queues; KV for config cache | Ordered, replayable, at-least-once delivery with per-cell accounts, subject hierarchies matching `akili.<domain>.<entity>.<action>`, and no JVM to operate |
| **Cloudflare R2** (primary) / **per-jurisdiction S3-compatible** (where localisation is mandated) | Recordings, transcript documents, attachments, exports, archived partitions, backups | Zero egress on an egress-heavy workload (QA playback, recording retrieval, restore drills), plus object-lock for compliance retention |
| **Typesense** (V1; Postgres FTS at MVP) | Typo-tolerant agent-facing search across tickets, conversations and knowledge | Sub-100 ms search with typo tolerance and per-tenant scoping that Postgres FTS cannot deliver at volume, and that ClickHouse is the wrong shape for |

### 13.2.1 Data class → store map

Volumes assume the §13.17 assumption set. "Growth" is with respect to interaction volume unless stated.

| Data class | Primary store | Secondary / derived | Rows or size @ 100 customers | @ 1,000 customers | Growth driver | Retention class | Access pattern |
|---|---|---|---|---|---|---|---|
| Tenancy, identity, roles, permissions | Postgres | Keycloak (auth realms) | ~180 k rows | ~1.5 M rows | Agents | `R-CFG` | Low-volume read-mostly, cached hard |
| Tenant configuration (queues, skills, SLA policies, dispositions, tags, custom fields, calendars, vertical packs) | Postgres | JetStream KV cache | ~900 k rows | ~7 M rows | Tenants × config depth | `R-CFG` | Read-very-hot, write-rare; p95 < 30 ms cached |
| Customer profiles and identities | Postgres | Typesense (search), pgvector (dedup) | ~14 M customers, ~34 M identities | ~90 M / ~220 M | End-customer base | `R-OP` | Point read by id or identity hash; write on every first contact |
| Conversations and sessions | Postgres (partitioned) | ClickHouse `interaction_fact` | ~8.6 M/month | ~65 M/month | Interactions | `R-OP` / `R-REG-24M` | Hot for 30 days, then archival read |
| Messages | Postgres (partitioned, monthly) | ClickHouse `message_fact`, Typesense, R2 archive | ~70 M/month | ~525 M/month | Interactions × messages | `R-OP` | Timeline read by conversation; append-heavy |
| Message attachments | **R2** | Postgres metadata row only | ~2.1 M objects/month, ~64 TB/yr | ~16 M/month | Interactions × attach rate | `R-OP` / `R-MIN` | Write once, read rarely, signed-URL delivery |
| Call and call-leg records (CDR) | Postgres | ClickHouse | ~5.8 M calls, ~13 M legs/month | ~43 M / ~98 M | Voice interactions | `R-REG-24M` (CDR is billing evidence) | Point read; monthly aggregation |
| **Raw audio recordings** | **R2 / in-country S3 only** | — | ~9.3 TB/month, ~112 TB @ 12 mo | ~70 TB/month | Voice minutes × channels | Per matrix, default 12 mo | Write once; read on QA sample and dispute (< 3% of objects) |
| Transcript documents (canonical, per call) | **R2 only** | — | ~5.8 M objects/month, ~5 GB/month gzipped | ~43 M, ~38 GB/month | Voice interactions | Follows recording | Read on QA, dispute, DSAR, re-analysis |
| Transcript segments (index) | Postgres (partitioned, weekly) | ClickHouse | ~90 M/month | ~680 M/month | Voice minutes | `R-MIN` in Postgres (90 d), full history in R2 | Range scan by call; keyword pre-filter |
| Tickets and case data | Postgres | ClickHouse `ticket_event_fact`, Typesense | ~5.0 M/month | ~38 M/month | Interactions × ticket rate | `R-OP` / `R-REG-24M` | Read-write hot for the case life, then read-rare |
| Work items and assignments | Postgres (partitioned) | ClickHouse `work_item_fact` | ~16.5 M/month | ~124 M/month | Interactions × 1.15 | `R-OP` | Hot for minutes; then analytics only |
| Routing decisions | Postgres (partitioned) → ClickHouse-primary at V2 | ClickHouse | ~50 M/month | ~375 M/month | Work items × candidate evaluations | `R-MIN` (90 d) | Write-only in practice; read on dispute and tuning |
| Agent state timeline | Postgres (partitioned) | ClickHouse `agent_state_fact`, Valkey (live) | ~10.6 M/month | ~79 M/month | Agents × state changes | `R-OP` (24 mo — WFM needs history) | Contiguous range scan per agent per day |
| AI sessions, turns, tool calls | Postgres (partitioned, monthly) | ClickHouse `ai_turn_fact`, Langfuse traces | ~7.9 M sessions, ~47.5 M turns, ~19 M tool calls/month | ~59 M / ~356 M / ~142 M | AI-touched interactions × turns | `R-MIN` for content, `R-OP` for metadata | Session replay; eval sampling; cost attribution |
| Prompts and versions | Postgres | — | ~40 k rows | ~300 k | Tenants × prompt count | `R-CFG` | Read-hot, cached; p95 < 30 ms |
| Knowledge articles and versions | Postgres | Typesense, R2 (attachments) | ~600 k articles, ~2.4 M versions | ~4 M / ~16 M | Tenants × KB size | `R-CFG` | Read-hot; version-pinned |
| Chunks and embeddings | Postgres + pgvector | — | ~4.8 M chunks/vectors (KB) + bounded conversation set | ~32 M | KB size × languages × model versions | `R-DERIVED` | ANN search p95 < 250 ms |
| QA evaluations, answers, evidence | Postgres (partitioned) | ClickHouse `quality_fact` | ~1 M evaluations, ~24 M answers/month | ~7.5 M / ~180 M | Sampling rate × questions | `R-REG-24M` consequential, `R-MIN` advisory | Read by evaluation; aggregate by agent |
| WFM forecasts, schedules, adherence | Postgres | ClickHouse (actuals) | ~65 M interval rows/month | ~490 M | Agents × intervals | `R-OP` | Bulk read by site-week; write by publication |
| Gamification ledger | Postgres (partitioned) | ClickHouse | ~4.8 M/month | ~36 M/month | Agents × award events | `R-OP` | Fold per participant; reconciled daily |
| Usage records and resolution ledger | Postgres (partitioned) | ClickHouse `usage_fact` | ~86 M usage, ~2.4 M resolutions/month | ~650 M / ~18 M | Interactions × metered dimensions | `R-FIN-7Y` | Append; monthly aggregation; dispute read |
| Invoices, subscriptions, plans, entitlements | Postgres | — | ~40 k rows/month | ~300 k | Tenants | `R-FIN-7Y` | Low volume, high consequence |
| Audit events | Postgres (partitioned, weekly) → R2 archive | ClickHouse (SigNoz for infra logs only) | ~290 M/month | ~2.2 Bn/month | Every state change | `R-LOG-12M` min, `R-REG-24M` where flagged | Append-only; filtered read by subject; 3 months hot |
| Outbox events | Postgres (partitioned, daily, aggressively pruned) | JetStream | ~450 M/month written, < 2 M resident | ~3.4 Bn written | Every state change | `R-EPH` (72 h) | Write-then-claim-then-delete |
| Notifications, webhook deliveries | Postgres (partitioned) | — | ~22 M/month | ~165 M/month | Events × subscriptions | `R-MIN` (30 d delivery log, 7 d replay per §0.11) | Append; retry scan |
| Ephemeral: presence, offers, rate limits, idempotency, live counters, session registry | **Valkey only** | — | ~2 M keys resident | ~15 M keys | Concurrent agents and calls | `R-EPH` | Sub-ms; lost on restart by design |
| Event log | JetStream | R2 (long-term archive of content-free streams) | ~450 M msgs/month, 7-day resident window | ~3.4 Bn/month | All events | `R-EPH` (7 d default; 24 h for content-bearing) | Sequential consume; bounded replay |

### 13.2.2 What must not go in Postgres, stated as prohibitions

| Prohibited | Why | Where it goes instead |
|---|---|---|
| **Raw audio, in any form** — no `bytea` recordings, no base64 in JSONB, no "small clips for QA" | A 112 TB estate in a database whose backup, WAL, vacuum and replication paths are tuned for rows. One 10 MB `bytea` insert per call destroys WAL volume, PITR window and replica lag simultaneously | R2 or in-country S3, with a Postgres row holding key, checksum, duration, codec, channel map, encryption key id and redaction-window references |
| **Full transcripts as text blobs** — no single column holding a 6,000-word call transcript | TOAST churn, index bloat, and a full-table read on every DSAR. Worse, a blob is unaddressable: redaction and citation need spans, not prose | The canonical transcript document is an R2 object (WebVTT + JSON sidecar). Postgres holds `transcript_segment` rows — bounded text, offsets, channel, speaker, language, confidence, redaction spans — and only for the searchable window |
| **Analytics-grain event rows** — no `interaction_fact`-shaped tables, no per-minute metric rows, no "reporting tables" maintained by triggers | These are append-only, never updated, queried by aggregation across hundreds of millions of rows. That is precisely the workload Postgres is worst at and ClickHouse is built for, and the columnar compression difference is roughly 10–20× | ClickHouse, populated by `job-ingest` from the event stream |
| **Streaming (interim) transcript segments** | They are superseded by the batch transcript-of-record within minutes, and they outnumber it by roughly 4× because partials are revised | Retained as an R2 object only where an AI dispute or `svc-aiops` regression needs evidence of what the model actually reasoned over |
| **Infrastructure logs, traces and metrics** | Volume exceeds domain data by an order of magnitude and has none of its transactional requirements | ClickHouse via SigNoz |
| **Presence, offer state, rate-limit counters, idempotency keys** | Write amplification on data whose value expires in seconds, and a durability guarantee nobody needs | Valkey |
| **Unredacted content of any kind (`P4`, and `P3` outside its declared home)** | PCI Req. 3 and the SAQ D/SAQ A boundary. A PAN in a JSONB column is stored cardholder data and drags the whole cluster into scope | Nowhere. Redaction is pre-persistence (§13.11) |
| **Large binary attachments, exports, model artefacts** | Same reasoning as audio | R2 |

### 13.2.3 Per-cell independence

Each cell has its own Postgres cluster, its own ClickHouse, its own Valkey, its own JetStream account set, its own object storage bucket and its own Typesense. Nothing is shared but the global registry (§13.13) and the CI/CD pipeline. This is what makes a hard-localisation cell possible at all: there is no shared row, no shared index, no shared backup and no shared key.

> **Inconsistency flagged for ADR:** Part 0 §0.3 describes the OLTP store as a "logical database per jurisdiction cell", which implies one physical cluster with many databases. §0.6 states that a cell "has its own Kubernetes cluster, Postgres, ClickHouse, object storage, media plane and model endpoints". A logical database inside a shared cluster shares WAL, backups, superuser, host and network with other jurisdictions, and would not satisfy Rwanda Art. 50, Zambia s.70(1) or Ethiopia 1321/2024. This document follows §0.6: **one physical Postgres cluster per cell.** Recorded as an ADR candidate in §13.20.

---
## 13.3 The conceptual data model

Organised by bounded context, one context per plane of Part 0 §0.5. Rules that apply to every table below and are therefore not repeated in every row:

- `tenant_id` and `organization_id` are present, NOT NULL, and in the RLS predicate (DP5).
- `id` is a ULID. `created_at` and `updated_at` are `timestamptz` in UTC.
- `business_unit_id` and `team_id` are present where the entity is subject to operational grouping, and are nullable.
- Every state change emits an audit event to `svc-audit` and, where §0.7 defines one, a domain event via the outbox.
- "Volume @ scale" means rows per month at the 100-customer point unless the row says `total`, using the §13.17 assumptions. Where an entity is configuration, the figure is a standing total.
- Entities marked **+** are additions to the brief's list; the justification column states what fails without them.

### 13.3.1 Plane 1 — Edge & Experience

This plane is deliberately almost stateless. `api-gateway` and `svc-realtime` hold no domain data; the `web-*` apps hold none at all. Everything here lives in Valkey and dies with the process.

| Entity | Purpose | Key attributes | Owner | Relationships | Volume @ scale | Partitioning | Retention |
|---|---|---|---|---|---|---|---|
| `realtime_subscription` **+** | One client's live subscription set: which queues, agents, conversations and dashboards a socket is watching, and its subscription class (offer-delivery vs general, per §0.11) | connection_id, user_id, subscription_class, topics[], last_ack_seq, connected_at | `svc-realtime` (Valkey) | user 1 : 0..n | ~30 k resident keys | — | `R-EPH` |
| `rate_limit_bucket` **+** | Token bucket per tenant, per API key, per route class | key, window_start, count | `api-gateway` (Valkey) | api_key 1 : 0..n | ~400 k keys | — | `R-EPH` |
| `idempotency_record` **+** | Response memo for a client-supplied idempotency key | key, request_hash, status, response_ref, expires_at | `api-gateway` (Valkey) | — | ~2 M keys/day | — | `R-EPH` (24 h) |
| `widget_install` **+** | A `widget-web` deployment: allowed origins, host-JWT public key, capability flags, branding ref | id, channel_account_id, origins[], jwt_jwks_ref, features | `svc-config` (Postgres) | channel_account 1 : 0..n | ~2 k total | — | `R-CFG` |

**Design note.** The offer-delivery subscription class is a separate Valkey keyspace with its own eviction policy and its own alerting, because §0.11 classes it at 99.99% while general fan-out is 99.9%. Mixing them in one keyspace means a dashboard subscription storm can evict an offer subscription, which loses a call.

### 13.3.2 Plane 2 — Communication

| Entity | Purpose | Key attributes | Owner | Relationships | Volume @ scale | Partitioning | Retention |
|---|---|---|---|---|---|---|---|
| `channel` | A configured channel type instance for a tenant/organisation: its modality, capability set, default queue, business hours, consent requirements | id, type (`voice`\|`chat`\|`email`\|`whatsapp`\|`sms`\|`ussd`\|`social`\|`webrtc`), capability_profile_ref, default_queue_id, calendar_id, language_policy, state | `svc-config` | organization 1 : 0..n channel; channel 1 : 0..n channel_account | ~1.2 k total | — | `R-CFG` |
| `channel_account` | The concrete external endpoint: a WABA phone number, an SMTP/IMAP mailbox, a Telegram bot, a DID, a Facebook page, a USSD shortcode. Credentials by reference only | id, channel_id, external_account_id, display_identity, credential_ref (OpenBao path), verification_state, throughput_limits, sender_registration_refs, jurisdiction | `svc-config` | channel 1 : 0..n; 1 : 0..n conversation | ~3.5 k total | — | `R-CFG` |
| `conversation` | The threaded engagement on one channel with one customer. Spans sessions. The digital system of record | id, channel_id, channel_account_id, customer_id?, external_thread_key, state, language, first_message_at, last_activity_at, closed_at, close_reason, participant_set_ref, jurisdiction | `svc-conversation` | customer 1 : 0..n; 1 : 1..n session; 1 : 1..n message; m : n ticket | ~8.6 M/month | Monthly range on `created_at` | `R-OP`, `R-REG-24M` where regulated-flagged |
| `session` | One continuous connected period within a conversation — one call, one chat visit, one USSD dialogue | id, conversation_id, started_at, ended_at, end_reason, channel_session_ref, device_context, network_quality_summary | `svc-conversation` | conversation 1 : 1..n | ~11 M/month | Monthly, co-located with conversation | `R-OP` |
| `message` | One inbound or outbound message in its canonical envelope form (Part VII §7.2) | id, conversation_id, session_id?, direction, sender_ref, sender_type (`customer`\|`human_agent`\|`ai_agent`\|`system`), content_parts[], external_message_id, delivery_state, language_detected, redaction_state, provenance, sent_at, received_at, sequence | `svc-conversation` | conversation 1 : 1..n; 1 : 0..n attachment | ~70 M/month | **Monthly range on `created_at`**, per §0.3 | `R-OP`; `R-MIN` on free-text where no regulatory driver |
| `message_attachment` | Object-store reference plus safety metadata for a file on a message | id, message_id, object_key, filename, mime, bytes, checksum, scan_verdict, redaction_state, visibility, thumbnail_key? | `svc-conversation` | message 1 : 0..n | ~2.1 M/month | Follows parent | `R-OP` / `R-MIN` |
| `interaction` | **The analytics grain (§0.14):** one completed customer engagement on one channel. Derived, immutable once sealed | id, conversation_id (exactly one), channel, direction, customer_id?, started_at, ended_at, handling_agent_ids[], ai_involvement (`none`\|`assisted`\|`contained`\|`verified`), outcome, disposition_id?, aht_components, sealed_at | `svc-conversation` (writer) → ClickHouse `interaction_fact` | conversation 1 : 1..n interaction; interaction n : 0..n ticket | ~14.4 M/month | Monthly | `R-OP` in Postgres 90 d; full history in ClickHouse |
| `call` | A voice interaction across all its legs: the CDR head | id, conversation_id, session_id, direction, from_e164_hash, to_e164_hash, carrier_id, route_id, sip_call_id, answered_at, ended_at, duration_billable_s, termination_cause, cost_minor, currency, recording_state, masking_window_count | `gw-voice` (lifecycle) / `svc-telephony` (rating) | conversation 1 : 0..n; 1 : 1..n call_leg | ~5.8 M/month | Monthly | `R-REG-24M` (billing and regulatory evidence) |
| `call_leg` | One participant's media/signalling leg — caller, agent, AI runtime, transfer target, conference member | id, call_id, role, endpoint_type, sip_uri_or_room, participant_ref, joined_at, left_at, codec, jitter/loss/mos summary, dtmf_mode, recorded (bool) | `gw-voice` | call 1 : 1..n | ~13 M/month | Monthly, co-located with call | `R-REG-24M` |
| `call_recording` | Metadata for one recorded channel of one call. **Never the audio itself** | id, call_id, call_leg_id?, channel_map, object_key, codec, bitrate, bytes, duration_ms, checksum, encryption_key_id, redaction_state, masking_windows[], lifecycle_state, available_at, delete_after | `svc-recording` | call 1 : 0..n; 1 : 0..n transcript | ~13 M/month | Monthly | Per matrix; default 12 mo, `R-HOLD` overrides |
| `transcript` | The transcript-of-record head for one call or one voice session: which document, which model, which version supersedes which | id, call_id, source (`streaming`\|`batch`), provider, model_id, model_version, language_primary, languages_detected[], word_count, document_object_key, supersedes_id?, redaction_state, confidence_mean, produced_at | `svc-transcript` | call 1 : 1..n; 1 : 1..n transcript_segment | ~7 M/month | Monthly | Follows recording; document in R2 |
| `transcript_segment` | One diarised, time-boxed utterance. The searchable and citable unit | id, transcript_id, start_ms, end_ms, channel, speaker_ref, speaker_role, language, text (bounded), confidence, redaction_spans[], is_final | `svc-transcript` | transcript 1 : 1..n | ~90 M/month | **Weekly range**, per §0.3 | `R-MIN` in Postgres (90 d hot); full document retained in R2 |
| `email_message` | The MIME-level record behind a message on the email channel: headers, threading keys, DMARC/SPF/DKIM verdicts, bounce classification | id, message_id (RFC 5322), in_reply_to, references[], thread_key, envelope_from, envelope_to[], cc[], bcc_hash[], auth_results, bounce_class?, raw_object_key, size_bytes | `svc-email` | message 1 : 0..1 | ~14 M/month | Monthly | `R-OP`; raw MIME in R2, `R-MIN` |
| `campaign` | An outbound campaign definition: pacing mode, attempt strategy, quiet hours, consent predicate, target list, abandonment ceiling | id, name, mode (`preview`\|`progressive`\|`predictive`\|`message`), queue_id, list_id, pacing_params, attempt_policy, quiet_hours_ref, consent_predicate, amd_policy, state, version, window | `svc-campaign` | organization 1 : 0..n; 1 : 1..n campaign_contact | ~1.5 k total | — | `R-CFG` |
| `campaign_contact` | One contact's membership and attempt history in one campaign | id, campaign_id, customer_id?, identity_ref, attempt_count, last_attempt_at, next_eligible_at, outcome, disposition_id?, consent_evaluation, suppression_reason?, call_ids[] | `svc-campaign` | campaign 1 : 1..n; customer 1 : 0..n | ~6 M/month | **Monthly** (added to the §0.3 partition list — see §13.20) | `R-OP`; consent evaluation `R-REG-24M` |
| `number_inventory` **+** | A DID or shortcode held with a carrier, with its regulatory documents, port state and cost | id, e164_or_code, country, carrier_id, capability_set, regulatory_doc_refs[], assignment (channel_account_id?), monthly_cost_minor, state | `svc-telephony` | channel_account 0..1 : 1 | ~14 k total | — | `R-CFG`; regulatory docs `R-FIN-7Y` | 
| `carrier_route` **+** | A rateable route: carrier, destination prefix, quality metrics, price, eligibility flags including inband-DTMF exclusion | id, carrier_id, prefix, price_minor_per_min, asr, acd, mos_p50, dtmf_mode, masked_flow_eligible, state, effective_window | `svc-telephony` | carrier 1 : 0..n; call n : 1 | ~250 k total | — | `R-CFG` (versioned; historical rates retained `R-FIN-7Y`) |
| `masking_window` **+** | One PCI DTMF-masking window on one call: the tamper-evident proof that masking occurred | id, call_id, call_leg_id, opened_at, closed_at, open_trigger_event_id, close_reason, digit_count, suppressed_byte_ranges, operator_ref, prev_hash, hash | `svc-recording` | call 1 : 0..n | ~0.6 M/month | Monthly | `R-LOG-12M` minimum (PCI Req. 10) |

**Why these additions.** Without `number_inventory` and `carrier_route` as first-class rows, least-cost routing (D1) is a spreadsheet, per-country regulatory document tracking has no home, and a route whose DTMF is inband-only cannot be programmatically excluded from masked payment flows — which reintroduces the exact silent-failure mode Part VI §6.9.4 refuses. Without `masking_window` as an append-only hash-chained record, the answer to an auditor's "prove masking happened on this call" is a policy document, which is not evidence. `interaction` is listed as an entity rather than a pure ClickHouse construct because sealing it is a transactional decision (when is a chat "complete"?) and because `svc-qa`, `svc-billing` and `svc-wfm` all need a stable id to reference.

**A note on `channel_account` credentials.** The row holds an OpenBao path, never a secret. A WhatsApp system-user token in a Postgres column is a token in every backup, every replica, every logical dump and every developer's restored snapshot.

### 13.3.3 Plane 3 — Work Distribution

**Ownership boundary stated explicitly**, because Part 0 §0.5 lists "queues, skills" under both `svc-config` and `svc-routing`. This document resolves it as: **`svc-config` owns the definitions** (`queue`, `skill`, `routing_rule`, `sla_policy`, `disposition`, `tag`, `business_hours_calendar`) as versioned tenant configuration, consistent with §0.2 principle 1; **`svc-routing` owns the runtime** (`work_item`, `assignment`, `routing_decision`, queue runtime state in Valkey) and holds a read-only projection of the definitions. `svc-routing` never writes a definition; `svc-config` never writes a work item. This is an ADR candidate (§13.20).

| Entity | Purpose | Key attributes | Owner | Relationships | Volume @ scale | Partitioning | Retention |
|---|---|---|---|---|---|---|---|
| `queue` | A named work pool with its routing discipline, targets, overflow chain and eligibility | id, name, channel_types[], discipline (`fifo`\|`priority`\|`sla_risk`\|`value`), target_answer_s, overflow_chain[], max_wait_s, callback_policy, calendar_id, language_policy, version, state | `svc-config` | organization 1 : 0..n; queue 1 : 0..n work_item; m : n skill | ~4 k total | — | `R-CFG` |
| `skill` | A routable competency: language, product, system, certification, tier | id, name, type (`language`\|`product`\|`system`\|`compliance`\|`soft`), proficiency_scale, decay_policy, is_hard_requirement, version | `svc-config` | m : n agent_profile via `agent_skill`; m : n queue | ~2.5 k total | — | `R-CFG` |
| `agent_skill` | One agent's proficiency in one skill, with provenance and expiry | agent_profile_id, skill_id, proficiency, source (`assessed`\|`asserted`\|`certified`\|`inferred`), assessed_at, expires_at, certification_ref, active | `svc-identity` (roster owner) | agent_profile 1 : 0..n; skill 1 : 0..n | ~180 k total | — | `R-CFG` |
| `routing_rule` | A versioned predicate → target mapping evaluated in order: which queue, which priority contribution, which skills, which SLA policy | id, scope (channel/queue/organization), order, predicate_expr, effects (queue_id, priority_delta, required_skills, sla_policy_id, language), version, effective_window, state | `svc-config` | queue 1 : 0..n; work_item n : 1 (pinned version) | ~12 k total | — | `R-CFG` |
| `work_item` | **The universal routable unit (§0.8).** Everything routable is one | id, type (the §0.8 enum, including `ussd` as its own type), source_ref{conversation_id?, call_id?, ticket_id?, email_id?}, customer_id?, channel_id?, queue_id, priority (0..100, computed), required_skills[], required_language, sla_policy_id?, state, concurrency_cost, routing_context (jsonb), created_at, enqueued_at, first_assigned_at, closed_at | `svc-routing` | queue 1 : 0..n; 1 : 0..n assignment; 1 : 0..n routing_decision; ticket 1 : 0..n | ~16.5 M/month | **Monthly range**, per §0.3 | `R-OP` |
| `assignment` | One offer/accept/handle episode of one work item by one agent. **Not a column on `work_item`** | id, work_item_id, agent_profile_id, offered_at, responded_at, response (`accepted`\|`rejected`\|`timeout`), started_at, ended_at, end_reason, wrap_ended_at, concurrency_cost_realised, transfer_to_assignment_id? | `svc-routing` | work_item 1 : 0..n; agent_profile 1 : 0..n | ~19 M/month | Monthly | `R-OP` |
| `routing_decision` | Why this work item went where it did: the rule version, the candidate set, the scores, the chosen target, the elapsed time | id, work_item_id, decided_at, rule_version_ref, candidate_count, candidates_summary (bounded), chosen_target, score_breakdown, decision_reason, overflow_step, latency_ms | `svc-routing` | work_item 1 : 0..n | ~50 M/month | **Monthly**; ClickHouse-primary candidate at V2 | `R-MIN` (90 d) |
| `sla_policy` | A versioned SLA definition: timer types, targets, calendar, pause rules, escalation chain | id, name, scope_predicate, timers[{type, target_s, calendar_id, pause_rules}], escalation_chain_ref, warning_thresholds, version, effective_window | `svc-config` | ticket/work_item n : 0..1 (pinned) | ~1.8 k total | — | `R-CFG` |
| `sla_instance` **+** | One live or historical timer on one subject. The SLA source of record | id, subject_type, subject_id, timer_type, policy_version_ref, calendar_ref, started_at, target_at, paused_ms_total, state, breached_at?, satisfied_at? | `svc-sla` | ticket 1 : 0..n; work_item 1 : 0..n | ~12 M/month | Monthly | `R-REG-24M` |
| `sla_pause_ledger` **+** | Append-only pause intervals with reason and actor — the only defensible way to prove an SLA calculation two years later | sla_instance_id, seq, paused_at, resumed_at, reason_code, actor, actor_type | `svc-sla` | sla_instance 1 : 0..n | ~9 M/month | Follows parent | `R-REG-24M` |
| `business_hours_calendar` | Operating hours, holidays and exceptions in an IANA zone, versioned so a calendar edit cannot retroactively move historical deadlines | id, timezone (IANA), weekly_pattern, holiday_set_ref, exceptions[], version, effective_window | `svc-config` | queue/sla_policy/channel n : 1 | ~900 total | — | `R-CFG` |
| `disposition` | An outcome code in a tenant-defined tree, applied at close | id, parent_id?, code, label_i18n, applies_to_channels[], requires_reason_text, version, active | `svc-config` | interaction/ticket/campaign_contact n : 0..1 | ~9 k total | — | `R-CFG` |
| `tag` | A free or registry-controlled label applied to conversations, tickets, customers and articles | id, name, namespace, colour, is_restricted, created_by, active | `svc-config` | m : n via `tag_assignment` | ~14 k total | — | `R-CFG` |
| `tag_assignment` **+** | The polymorphic join — subject type, subject id, tag, actor, confidence where AI-suggested | subject_type, subject_id, tag_id, actor, actor_type, confidence?, assigned_at | `svc-config` | tag 1 : 0..n | ~11 M/month | Monthly | Follows subject |
| `workflow_definition` | A versioned trigger → condition → action automation for a tenant | id, name, trigger_spec, condition_expr, actions[], action_budget, loop_guard, scope, version, state, published_by, effective_window | `svc-workflow` | 1 : 0..n workflow_run | ~6 k total | — | `R-CFG` |
| `workflow_run` | One execution: which version, which subject, which steps, which outcome, which Temporal run | id, definition_version_ref, subject_type, subject_id, trigger_event_id, started_at, ended_at, state, steps[], actions_consumed, error?, temporal_run_id? | `svc-workflow` | definition 1 : 0..n | ~24 M/month | Monthly | `R-MIN` (90 d); `R-REG-24M` where the workflow is compliance-classed |
| `escalation_chain` **+** | Ordered escalation levels with target, delay and notification policy, referenced by SLA policies and workflows | id, levels[{order, delay_s, target_type, target_ref, notify_policy}], version | `svc-config` | sla_policy n : 0..1 | ~700 total | — | `R-CFG` |
| `queue_runtime_state` **+** | Live depth, oldest-waiting age, staffed count, offered/answered counters. **Valkey only** | queue_id → depth, oldest_enqueued_at, staffed, available, in_offer, rolling counters | `svc-routing` (Valkey) | queue 1 : 1 | ~4 k keys | — | `R-EPH` |

**Why `assignment` is a separate entity.** A work item is offered, rejected, re-offered, accepted, transferred, parked and resumed. Modelling the current agent as a column on `work_item` destroys the transfer count, the rejection rate, the offer-to-answer distribution and the concurrency realised — all four of which `svc-wfm` needs and none of which can be reconstructed later. Rejection data in particular is the single best detector of a mis-specified skill model.

**Why `routing_decision` exists at 50 M rows per month.** Every "why did this call go to the wrong agent" conversation with a customer is unanswerable without it, and every routing-rule tuning exercise is guesswork. It carries a 90-day retention and is the first table to move to ClickHouse-primary storage at V2, which is contained because no other service reads it (DP1).

### 13.3.4 Plane 4 — Customer & Case

| Entity | Purpose | Key attributes | Owner | Relationships | Volume @ scale | Partitioning | Retention |
|---|---|---|---|---|---|---|---|
| `customer` | The resolved person or account — the Customer 360 root | id, display_name, primary_language, timezone, segment_refs[], vip_status, risk_indicators, external_crm_refs[], jurisdiction, merged_into_id?, deletion_state, legal_hold, created_at | `svc-customer` | 1 : 0..n customer_identity; 1 : 0..n conversation; 1 : 0..n ticket; 1 : 0..n consent | ~14 M total, ~1.1 M new/month | Hash on `tenant_id` at V2 for very large tenants; not time-partitioned | `R-OP`; erasure via `deletion_state` |
| `customer_identity` | One channel-scoped identifier belonging to a customer, with its verification state and the consent basis under which it was collected | id, customer_id, identity_type, value_hash (HMAC, per-tenant key), value_encrypted, normalised_form_hash, channel_scope, channel_account_ref?, verification_state, confidence, source_signal, first_seen, last_seen, consent_ref, jurisdiction, active | `svc-customer` | customer 1 : 0..n | ~34 M total | Hash on `tenant_id` at V2 | `R-OP`; suppression survives erasure (§13.5) |
| `customer_consent` | One consent or lawful-basis record: purpose, channel, basis, evidence, window. Never a boolean on the profile | id, customer_id?, identity_id?, purpose, channel, basis (`consent`\|`contract`\|`legitimate_interest`\|`legal_obligation`\|`vital_interest`), state, captured_at, captured_via, evidence_ref, expires_at?, withdrawn_at?, jurisdiction, version | `svc-customer` | customer 1 : 0..n; identity 1 : 0..n | ~9 M total | — | `R-REG-24M` (proof of basis outlives the basis) |
| `customer_preference` **+** | Channel, language, contact-window and accessibility preferences, distinct from consent | id, customer_id, key, value, source, updated_at | `svc-customer` | customer 1 : 0..n | ~20 M total | — | `R-OP` |
| `suppression_entry` **+** | A sticky do-not-contact record bound to an **identity value hash**, deliberately outside profile deletion | identity_value_hash, identity_type, channel, scope (`marketing`\|`all`), reason, source (`customer`\|`dnd_registry`\|`regulator`\|`platform`), created_at, expires_at? | `svc-customer` | — (intentionally unparented) | ~1.4 M total | — | Indefinite (legitimate-interest record of a refusal) |
| `customer_merge` **+** | The full pre-state of a merge, which is what makes unmerge possible and the operation auditable | id, surviving_customer_id, merged_customer_ids[], merge_group_id, pre_state_snapshot, conflicts[], evidence, actor, actor_type, decided_at, unmerged_at? | `svc-customer` | customer 1 : 0..n | ~90 k/month | — | `R-OP`; snapshot subject to a 90-day unmerge window then minimised |
| `segment` | A named cohort: static list or stored predicate, with a materialisation policy | id, name, type (`static`\|`dynamic`), predicate_expr?, refresh_policy, size_estimate, version, state | `svc-customer` | m : n customer via `segment_membership` | ~2.5 k total | — | `R-CFG` |
| `segment_membership` **+** | Materialised membership with entry/exit timestamps, so a historical "was VIP at the time" claim is answerable | segment_id, customer_id, entered_at, exited_at?, source | `svc-customer` | segment 1 : 0..n | ~48 M total | Monthly on `entered_at` | `R-OP` |
| `ticket` | The case: the connective layer across conversations. Full field set in Annex A §A.3 | id, reference, customer_id?, requester_id?, affected_party_id?, channel, subject, description, category/subcategory/issue_type, priority, severity, status, substatus, queue_id, assigned_agent_id?, sla deadlines, jurisdiction, schema_version, lifecycle_version, regulatory_flags[], resolution_verification_state, deletion_state, legal_hold, row_version | `svc-ticket` | customer 1 : 0..n; m : n conversation; n : 0..n interaction; 1 : 0..n ticket (parent/child, depth ≤ 5) | ~5.0 M/month | Monthly on `created_at`, with an unpartitioned hot overlay for open cases older than the current partition set (§13.7) | `R-OP` / `R-REG-24M` per field group |
| `ticket_comment` | One note or reply on a case, internal or public, versioned on edit | id, ticket_id, author_ref, author_type, visibility (`internal`\|`public`\|`org_restricted`), body, redaction_state, edited_from_id?, channel_of_origin, created_at | `svc-ticket` | ticket 1 : 0..n | ~18 M/month | Monthly | Public `R-REG-24M`; internal `R-OP`; free text `R-MIN` where unregulated |
| `ticket_link` | A typed, directional, soft-deletable edge between cases: duplicate_of, caused_by, blocks, relates_to, incident_of | source_ticket_id, target_ticket_id, type, created_by, actor_type, confidence?, confirmed_by?, active | `svc-ticket` | ticket m : n ticket | ~1.6 M/month | — | Follows subject |
| `ticket_field_value` | One custom-field value, validated against the tenant's schema version. EAV by necessity, indexed selectively | ticket_id, field_definition_id, schema_version, value_typed (one of text/number/bool/date/ref/enum), value_search, updated_by, updated_at | `svc-ticket` | ticket 1 : 0..n; field_definition 1 : 0..n | ~40 M/month | Monthly, co-located with ticket | Per field definition |
| `custom_field_definition` **+** | The tenant-defined field: type, validation, permission, PII class, retention class, per-language labels | id, entity_type, key, type, validation, options[], required_when, permission_matrix, pii_class, retention_class, schema_version, active | `svc-config` | 1 : 0..n ticket_field_value | ~24 k total | — | `R-CFG` |
| `knowledge_base` | A per-organisation, per-language-set knowledge collection with its publication and embedding policy | id, name, default_language, languages[], visibility (`internal`\|`public`\|`mixed`), publication_workflow_ref, active_embedding_model_id, chunking_profile_id, state | `svc-knowledge` | organization 1 : 0..n; 1 : 0..n knowledge_article | ~600 total | — | `R-CFG` |
| `knowledge_article` | An article head: identity, ownership, lifecycle, current published version pointer | id, knowledge_base_id, slug, owner_ref, category_refs[], state (`draft`\|`in_review`\|`published`\|`deprecated`\|`archived`), current_version_id, review_due_at, usage_counters | `svc-knowledge` | knowledge_base 1 : 0..n; 1 : 1..n article_version | ~600 k total | — | `R-CFG` |
| `article_version` | An immutable published or draft version in one language, with its provenance and review record | id, article_id, language, semver, title, body, summary, source_refs[], author_ref, reviewer_ref?, published_at, superseded_by_id?, translation_of_version_id?, translation_method (`human`\|`mt_reviewed`\|`mt_raw`) | `svc-knowledge` | article 1 : 1..n; 1 : 0..n chunk | ~2.4 M total | — | `R-CFG` (versions are the audit trail of what was told to customers) |
| `knowledge_gap` **+** | A detected unanswered question with its evidence and its state, so unresolved cases become a knowledge backlog rather than tribal memory | id, knowledge_base_id, question_cluster_ref, occurrence_count, first_seen, last_seen, evidence_refs[], suggested_article_id?, state | `svc-knowledge` | knowledge_base 1 : 0..n | ~90 k total | — | `R-OP` |

**Why `customer_consent` is an entity and not a column set.** Consent is per channel, per purpose, per jurisdiction, with an evidence reference and a validity window, and a merge takes the *intersection* of permissions rather than the union (Part VII §7.7.5). None of that is expressible as booleans on a profile, and the failure mode — sending a marketing SMS on the strength of a WhatsApp service consent — is a regulatory event in every jurisdiction in scope.

**Why `suppression_entry` is deliberately unparented.** An opt-out must survive profile erasure. If suppression hangs off `customer_id` and the customer is erased, the next inbound contact creates a fresh profile with no suppression and the platform contacts someone who told it not to. The record is keyed on the identity value hash, holds no other personal data, and is the one construct explicitly exempt from erasure — a position that is defensible precisely because it exists to honour the data subject's own instruction.

**Why `ticket_field_value` is EAV despite the obvious cost.** Vertical packs are configuration, never code (§0.2 principle 1), so the field set is unknown at migration time. The mitigation is that hot fields declared `indexed` in their definition are materialised into a narrow per-organisation projection table maintained by `svc-ticket`, so list views and filters do not scan the EAV table. This is the one place where the read path is deliberately denormalised.

### 13.3.5 Plane 5 — AI

| Entity | Purpose | Key attributes | Owner | Relationships | Volume @ scale | Partitioning | Retention |
|---|---|---|---|---|---|---|---|
| `ai_agent` | A configured, versioned autonomous conversational agent (§0.14): its persona, channel scope, tool grants, thresholds, language policy, disclosure text set | id, name, channel_scope[], languages[], prompt_ref (pinned version), tool_grants[{tool_id, tier, ceiling}], confidence_thresholds{intent, language}, handover_policy, disclosure_variant_ref, model_policy_ref, version, state | `svc-ai-orchestrator` | organization 1 : 0..n; 1 : 0..n ai_session | ~1.2 k total | — | `R-CFG` |
| `ai_session` | One agent run bound to one conversation or call: the unit of containment, cost and resolution claim | id, ai_agent_version_ref, conversation_id?, call_id?, work_item_id?, customer_id?, language, started_at, ended_at, end_reason, outcome (`resolved`\|`handed_over`\|`abandoned`\|`blocked`), containment_class (`verified`\|`contained`\|`assisted`\|`none`), disclosure_record_id, total_cost_minor, total_tokens, handover_reason? | `svc-ai-orchestrator` | conversation 1 : 0..n; 1 : 1..n ai_turn | ~7.9 M/month | Monthly | Metadata `R-OP`; content refs `R-MIN` |
| `ai_turn` | One model interaction: what went in, what came out, at what cost, with what confidence and what basis | id, ai_session_id, seq, role, prompt_version_ref, model_id, model_version, provider, jurisdiction_of_inference, input_token_count, cached_token_count, output_token_count, latency_ms, ttft_ms, confidence, confidence_basis (`retrieval`\|`self_report`\|`entailment`\|`ensemble`), retrieval_refs[], guardrail_verdicts[], content_ref (R2 or bounded inline), cost_minor | `svc-ai-orchestrator` | ai_session 1 : 1..n; 1 : 0..n ai_tool_call | ~47.5 M/month | **Monthly range**, per §0.3 | Metadata `R-OP`; content `R-MIN` (30 d default) |
| `ai_tool_call` | One typed tool invocation: which tool, which version, which tier, which arguments (redacted), which result, which authorisation | id, ai_turn_id, tool_id, tool_version, risk_tier (0–4), idempotency_key, arguments_redacted, result_summary, result_status, authorisation_ref?, approval_ref?, latency_ms, retry_count, side_effect_ref? | `svc-ai-orchestrator` | ai_turn 1 : 0..n | ~19 M/month | Monthly | Tier 0–1 `R-MIN`; Tier 2–3 `R-REG-24M` (an action taken on a customer account is an audit obligation) |
| `tool_definition` **+** | The typed tool contract: JSON Schema, risk tier, authorisation policy, ceilings, per-tenant enablement | id, name, input_schema, output_schema, risk_tier, auth_policy, amount_ceiling?, requires_confirmation, requires_human_approval, idempotency_strategy, version, state | `svc-ai-orchestrator` | 1 : 0..n ai_tool_call | ~800 total | — | `R-CFG` |
| `prompt` | A named prompt artefact with an owner and a purpose. No prompt string exists in application code (§0.10 rule 8) | id, name, purpose, owner_ref, scope (platform\|tenant\|organization), languages[], current_production_version_id, state | `svc-aiops` | 1 : 1..n prompt_version | ~8 k total | — | `R-CFG` |
| `prompt_version` | An immutable version with a semantic version, changelog, eval results and a promotion state | id, prompt_id, semver, body, variables[], model_constraints, changelog, eval_run_ref, promotion_state (`draft`\|`candidate`\|`production`\|`rolled_back`\|`retired`), promoted_by, promoted_at, rollback_of_id? | `svc-aiops` | prompt 1 : 1..n; ai_turn n : 1 | ~40 k total | — | `R-CFG` (indefinite — a production turn two years old must resolve its exact prompt) |
| `knowledge_chunk` (`chunk`) | One retrievable unit derived from an article version or an ingested document, with its position and its chunking provenance | id, source_type (`article_version`\|`document`\|`ticket_resolution`), source_id, ordinal, text, token_count, heading_path, language, chunking_profile_id, content_hash, created_at, superseded_by_id? | `svc-rag` | article_version 1 : 0..n; 1 : 0..n embedding | ~4.8 M total | — | `R-DERIVED` |
| `embedding` | One vector for one chunk under one embedding model version, in one jurisdiction | id, chunk_id, model_id, model_version, dimensions, vector, normalised (bool), embedded_at, index_generation, jurisdiction | `svc-rag` (pgvector) | chunk 1 : 0..n (one per model version) | ~6.7 M total (KB) + bounded conversation set | Table partitioned by `model_version` then tenant bucket (§13.9) | `R-DERIVED`; destroyed with its chunk |
| `chunking_profile` **+** | The declared chunking strategy: target tokens, overlap, splitter, heading policy, language overrides. Versioned, because changing it invalidates every chunk produced under it | id, name, target_tokens, overlap_tokens, splitter (`heading`\|`semantic`\|`recursive`\|`table_aware`), min_chunk_tokens, language_overrides, version | `svc-rag` | 1 : 0..n chunk | ~60 total | — | `R-CFG` |
| `embedding_model` **+** | The registry entry for an embedding model: dimensions, distance metric, hosting (vendor or self-hosted), permitted jurisdictions, deprecation state | id, provider, model_id, version, dimensions, metric, hosting (`vendor_api`\|`self_hosted`), permitted_jurisdictions[], state (`active`\|`migrating`\|`deprecated`), replaced_by_id? | `svc-rag` | 1 : 0..n embedding | ~12 total | — | `R-CFG` |
| `retrieval_event` **+** | One retrieval: query (redacted), filters, candidate ids, rerank scores, citations returned, latency. The evidence behind "grounded or silent" | id, ai_turn_id?, query_redacted, filters, candidate_chunk_ids[], rerank_model_ref, scores[], cited_chunk_ids[], latency_ms | `svc-rag` | ai_turn 1 : 0..n | ~34 M/month | Monthly; ClickHouse-primary at V2 | `R-MIN` (30 d) |
| `evaluation_suite` | A named eval: dataset, metrics, thresholds, the surfaces it gates | id, name, target_surface, dataset_ref, metrics[{name, threshold, direction}], languages[], gating (bool), version, state | `svc-aiops` | 1 : 0..n evaluation_run | ~400 total | — | `R-CFG` |
| `evaluation_run` | One execution of a suite against one candidate artefact, with per-case results and a pass/fail verdict | id, suite_version_ref, candidate_type (`prompt_version`\|`model`\|`ai_agent_version`\|`retrieval_config`), candidate_ref, started_at, ended_at, results_summary, per_case_results_object_key, verdict, cost_minor, triggered_by | `svc-aiops` | suite 1 : 0..n; prompt_version 1 : 0..n | ~9 k/month | — | `R-CFG` (the promotion evidence) |
| `golden_dataset` **+** | A curated, consented, de-identified case set with expected outputs, versioned so a regression is comparable over time | id, name, language, case_count, provenance, consent_basis, deidentification_method, version, object_key | `svc-aiops` | evaluation_suite n : 1 | ~300 total | — | `R-CFG` |
| `guardrail_event` | One guardrail firing: what was detected, where, what was done, with what confidence | id, subject_type (`message`\|`ai_turn`\|`transcript_segment`\|`ticket_field`\|`outbound_payload`), subject_id, detector, detector_version, category (`pan`\|`cvv`\|`pii`\|`prompt_injection`\|`toxicity`\|`ungrounded_claim`\|`rg_marker`\|`aml`\|`vulnerability`\|`self_harm`\|`legal_threat`), severity, action (`redacted`\|`blocked`\|`escalated`\|`flagged`), span_count, confidence, latency_ms, fail_closed (bool) | `svc-guardrail` | polymorphic subject | ~26 M/month | Monthly | `R-REG-24M` for compliance categories; `R-LOG-12M` for `pan`/`cvv`; `R-MIN` otherwise |
| `ai_disclosure_record` **+** | The immutable proof that an AI disclosure was delivered: exact text, locale, channel, timestamp (§0.10 rule 1; EU AI Act Art. 50) | id, ai_session_id, conversation_id?, call_id?, variant_ref, exact_text, locale, channel, delivered_at, delivery_evidence (message_id / transcript offset), acknowledged (bool) | `svc-compliance` | ai_session 1 : 1 | ~7.9 M/month | Monthly | `R-REG-24M` (penalty exposure is €15 m / 3%) |
| `tts_marking_record` **+** | The watermark/marking assertion for one synthesised audio artefact, plus the verification token that the public endpoint resolves | id, artefact_ref, marking_method, marking_version, token, synthesised_at, voice_id, language | `svc-speech` | call/message 1 : 0..n | ~11 M/month | Monthly | `R-LOG-12M` |
| `language_capability` **+** | The per-modality tier registry row (§0.9): `tier_text`, `tier_stt`, `tier_tts`, derived effective tiers, target and target date, plus the provider bindings | language (BCP-47), tier_text, tier_stt, tier_tts, tier_effective_text (derived), tier_effective_voice (derived = worst of three), tier_target, target_date, stt_providers[], tts_providers[], notes, probe_run_ref, version | `svc-language` | consumed by `svc-speech`, `gw-llm`, `svc-qa`, `svc-gamification`, `svc-ai-orchestrator` | ~120 total | — | `R-CFG` |
| `glossary_term` **+** | A tenant terminology entry with per-language forms and do-not-translate flags, which is what makes T3 translation-mediated handling survivable | id, source_term, language_forms{}, do_not_translate, domain, approved_by, version | `svc-language` | organization 1 : 0..n | ~40 k total | — | `R-CFG` |
| `model_route_policy` **+** | The per-tenant, per-jurisdiction model allow-list with fallback chain and budget (§0.10 rule 10) | id, tenant_id, organization_id?, jurisdiction, purpose, allowed_models[], fallback_chain[], monthly_budget_minor, soft_warn_pct, hard_stop (bool), degraded_tier_model, version | `gw-llm` | tenant 1 : 0..n | ~1.4 k total | — | `R-CFG` |
| `llm_call_record` **+** | Per-call attribution: tenant, organisation, conversation, purpose, model, tokens, cached tokens, latency, cost, jurisdiction of inference (§0.10 rule 9) | id, ai_turn_id?, purpose, model_id, provider, endpoint_region, jurisdiction, input/cached/output tokens, latency_ms, cost_minor, budget_state, fallback_step | `gw-llm` | ai_turn 1 : 0..1 | ~52 M/month | Monthly; ClickHouse-primary at V2 | `R-MIN` (90 d) in Postgres; aggregates `R-FIN-7Y` |
| `agent_assist_suggestion` **+** | One copilot suggestion, whether it was shown, and whether the agent used it — the only honest measure of assist value | id, work_item_id, agent_profile_id, type (`reply`\|`article`\|`nba`\|`compliance_nudge`), content_ref, source_refs[], shown (bool), used (bool), edited (bool), latency_ms, cancelled (bool) | `svc-agent-assist` | work_item 1 : 0..n | ~29 M/month | Monthly; ClickHouse-primary at V2 | `R-MIN` (30 d) |

**Why `ai_turn` content is a reference, not a column.** A turn's prompt plus completion averages several kilobytes and there are 47.5 million per month at the 100-customer point — roughly 200 GB/month of text in Postgres, which is more than every other table combined. Content goes to R2 under the session's key prefix with a 30-day default lifecycle; the row keeps the metadata that cost attribution, latency analysis, confidence calibration and eval sampling actually need. Langfuse holds the trace view over the same period.

**Why `ai_disclosure_record` lives in `svc-compliance` and not with the session.** The penalty attaches to the provider, the record must survive the deletion of the conversation content it describes, and it must be producible as evidence in a jurisdiction where the conversation itself may have been minimised. Coupling it to `ai_session` retention would destroy the evidence at exactly the point it is needed.

**Why `embedding` is keyed on model version.** Vectors from two different embedding models are not comparable in the same index — the cosine space is different — so a "current" embedding column is a latent correctness bug the moment a model is upgraded. §13.9 covers the migration mechanics.

### 13.3.6 Plane 6 — Workforce & Quality

| Entity | Purpose | Key attributes | Owner | Relationships | Volume @ scale | Partitioning | Retention |
|---|---|---|---|---|---|---|---|
| `forecast` | One published forecast: scope, horizon, interval grain, method, version, accuracy record | id, scope (queue/site/organization), channel, language?, horizon_start, horizon_end, interval_minutes, method, model_params, structural_break_refs[], version, published_at, published_by, wape, mape_daily, bias, state | `svc-wfm` | organization 1 : 0..n; 1 : 1..n forecast_interval | ~2.4 k/month | — | `R-OP` (24 mo — accuracy history is the model's evidence) |
| `forecast_interval` **+** | One interval's predicted volume, AHT and patience parameters, with prediction intervals | forecast_id, interval_start_utc, timezone, dst_flag, offset_minutes, volume_p50, volume_p10, volume_p90, aht_talk, aht_hold, aht_wrap, patience_theta | `svc-wfm` | forecast 1 : 1..n | ~34 M/month | Monthly on `interval_start_utc` | `R-OP` |
| `staffing_requirement` | The Erlang C / Erlang A output: required agents per interval per skill set, with the service-level assumption used | id, forecast_id, scope, interval_start_utc, required_fte, required_by_skill{}, service_level_target, occupancy_cap, shrinkage_applied, method (`erlang_c`\|`erlang_a`\|`simulation`), computed_at | `svc-wfm` | forecast 1 : 0..n | ~34 M/month | Monthly | `R-OP` |
| `schedule` | A published schedule for a scope and a date range, versioned so a republication is comparable | id, scope, period_start, period_end, version, state (`draft`\|`published`\|`superseded`), published_at, published_by, coverage_summary, solver_run_ref | `svc-wfm` | organization 1 : 0..n; 1 : 1..n shift | ~1.2 k/month | — | `R-OP`; labour-law evidence may raise to `R-FIN-7Y` per jurisdiction |
| `shift` | One agent's working day within a schedule | id, schedule_id, agent_profile_id, site_id, start_utc, end_utc, timezone, contract_ref, state, swap_of_shift_id?, overtime (bool) | `svc-wfm` | schedule 1 : 1..n; 1 : 1..n shift_segment | ~1.1 M/month | Monthly on `start_utc` | `R-OP` |
| `shift_segment` | One activity block within a shift: on-queue, break, lunch, training, coaching, meeting, project | id, shift_id, sequence, activity_code, start_utc, end_utc, paid (bool), skill_set_override?, channel_set_override?, locked (bool) | `svc-wfm` | shift 1 : 1..n | ~6.6 M/month | Monthly | `R-OP` |
| `leave_request` | A time-off request with its entitlement draw, approval chain and state | id, agent_profile_id, type, start_date, end_date, part_day_spec?, entitlement_ref, state, requested_at, decided_by?, decided_at, reason_code, accrual_impact | `svc-wfm` | agent_profile 1 : 0..n | ~26 k/month | — | `R-OP`; may be `R-FIN-7Y` where payroll-relevant |
| `adherence_record` | Scheduled versus actual state per agent per interval, with the conformance and adherence decomposition | id, agent_profile_id, interval_start_utc, scheduled_activity, actual_state_distribution{}, adherence_pct, conformance_pct, exception_code?, exception_approved_by? | `svc-wfm` | agent_profile 1 : 0..n | ~32 M/month | **Monthly** (added to the §0.3 partition list) | `R-OP` (24 mo) |
| `agent_state_event` **+** | The contiguous agent-state timeline: the invariant `svc-presence` guarantees at 100% (§0.11) | id, agent_profile_id, state, reason_code?, started_at, ended_at, duration_ms, channel_set_available, concurrency_at_entry, source (`agent`\|`system`\|`supervisor`\|`schedule`), prev_event_id | `svc-presence` | agent_profile 1 : 1..n | ~10.6 M/month | Monthly | `R-OP` (24 mo — adherence and WFM depend on it) |
| `shrinkage_actual` **+** | Realised shrinkage by category per interval per scope, so the next forecast uses measured rather than assumed shrinkage | scope, interval_start_utc, category, fte_lost, source | `svc-wfm` | — | ~4 M/month | Monthly | `R-OP` |
| `qa_scorecard` | The evaluation instrument: scope predicate, algorithm, thresholds, bands, current version | id, name, scope_predicate, algorithm, thresholds, bands, owner_ref, state, current_version_id | `svc-qa` | 1 : 1..n scorecard_version | ~200 total | — | `R-CFG` |
| `qa_evaluation` | One evaluation of one interaction by one authority (human or model) | id, assignment_id, interaction_ref, agent_profile_id, scorecard_version_ref, authority (`human`\|`ai`), evaluator_ref, prompt_version_ref?, score, band, pass_fail, auto_fail_set[], state, released_at, finalised_at, supersedes_id? | `svc-qa` | interaction 1 : 0..n; 1 : 1..n qa_answer | ~1.0 M/month (advisory + consequential) | Monthly | Consequential `R-REG-24M`; advisory `R-MIN` (180 d) |
| `qa_answer` **+** (child of the brief's `qa_evaluation`) | One answer to one question, with citation, override and confidence | evaluation_id, question_ref, value, na (bool), confidence, citation_ref, override_of?, override_reason | `svc-qa` | evaluation 1 : 1..n | ~24 M/month | Monthly, follows parent | Follows parent |
| `qa_appeal` | One appeal against an evaluation, with the independence attestation and per-question decisions | id, evaluation_id, appellant_ref, reason, state, reviewer_ref, independence_attestation, per_question_decisions[], outcome, audit_ref | `svc-qa` | evaluation 1 : 0..n | ~2 k/month | — | `R-FIN-7Y`-adjacent: 7 yr (employment consequence) |
| `coaching_session` | One coaching occurrence against a plan, with evidence and acknowledgement | id, coaching_plan_id, agent_profile_id, coach_ref, wfm_slot_ref?, held_at, duration_min, evidence_refs[], actions[], acknowledgement, agent_comment | `svc-qa` | coaching_plan 1 : 0..n | ~24 k/month | — | 3 yr (`R-OP` extended) |
| `gamification_rule` | A versioned award rule: triggers, eligibility, quality gate, award function, normalisation set, caps, cooling-off | id, name, triggers[], eligibility_predicate, quality_gate_ref, award_function, normalisation_set_ref, caps, cooling_off, provisionality_window, version, state, simulation_ref | `svc-gamification` | 1 : 0..n points_ledger | ~300 total | — | `R-CFG` |
| `points_ledger` | One append-only ledger entry. No update, no delete; reversals are new entries | id, participant_ref, rule_version_ref, source_event_id, interaction_ref?, raw_inputs, normalisation_values{}, points, state (`provisional`\|`confirmed`\|`reversed`), settlement_deadline, reverses_id?, reason_code, occurred_at, recorded_at | `svc-gamification` | rule 1 : 0..n; agent_profile 1 : 0..n | ~4.8 M/month | **Monthly** (added to the §0.3 partition list) | `R-OP`; reward-linked entries `R-FIN-7Y` |
| `badge` | A badge definition and, separately, an award instance | definition: id, criteria, rarity, visibility, repeatable · award: id, badge_id, participant_ref, evidence_refs[], awarded_at, revoked_at?, revoke_reason? | `svc-gamification` | badge 1 : 0..n award | ~300 definitions / ~90 k awards/month | — | `R-OP` |
| `leaderboard` | A board definition plus immutable snapshots, which is what makes a historical rank claim verifiable | definition: id, scope, cohort_definition, composite_metric, window, visibility, minimum_volume · snapshot: id, leaderboard_id, computed_at, entries[], normalisation_values{}, participant_count | `svc-gamification` | leaderboard 1 : 0..n snapshot | ~400 definitions / ~120 k snapshots/month | Monthly on snapshots | `R-OP` (snapshots 13 mo) |

### 13.3.7 Plane 7 — Analytics

Postgres holds only definitions and materialisation state here. Facts live in ClickHouse (§13.8).

| Entity | Purpose | Key attributes | Owner | Relationships | Volume @ scale | Partitioning | Retention |
|---|---|---|---|---|---|---|---|
| `kpi_definition` | The single authoritative definition of a metric: formula, grain, filters, unit, direction, ownership. One definition, one number (DP8) | id, key, display_name_i18n, formula_expr, grain, source_facts[], filters, unit, aggregation, direction, denominator_policy, version, state, owner_ref | `svc-analytics` | 1 : 0..n kpi_snapshot | ~450 total | — | `R-CFG` |
| `kpi_snapshot` | A materialised metric value for a scope and period — the row a wallboard, a scorecard target or a QBR pack reads | kpi_definition_version_ref, scope_type, scope_id, period_start, period_grain, value, numerator, denominator, sample_size, computed_at, is_provisional | `svc-analytics` (ClickHouse primary; Postgres only for pinned/contractual snapshots) | kpi_definition 1 : 0..n | ~180 M/month (ClickHouse) | ClickHouse monthly partition | `R-OP`; contractual snapshots `R-FIN-7Y` |
| `report_definition` **+** | A saved or scheduled report: query spec, filters, schedule, delivery targets, format, row cap | id, name, query_spec, scope, schedule_cron, timezone, delivery_targets[], format, row_cap, owner_ref, version | `svc-analytics` | 1 : 0..n export_job | ~9 k total | — | `R-CFG` |
| `export_job` **+** | One export execution: what was asked, what was produced, who received it, and the fact that customer data left the platform | id, report_definition_id?, requested_by, scope, filters_hash, row_count, object_key, delivered_to[], started_at, completed_at, state, redaction_profile_applied, jurisdiction | `svc-analytics` | report_definition 1 : 0..n | ~120 k/month | Monthly | `R-LOG-12M` (an export is a disclosure and must be auditable) |
| `ingest_checkpoint` **+** | Per-stream, per-fact-table consume position, watermark and late-arrival state — the thing that makes reprocessing safe | stream, consumer, last_seq, watermark_ts, late_window_end, lag_ms, dedup_token_horizon, updated_at | `job-ingest` | — | ~300 rows | — | `R-EPH` (operational state) |
| `backfill_run` **+** | One reprocessing job: range, reason, source, target, verification result | id, target_fact, range_start, range_end, reason, source (`jetstream_replay`\|`postgres_scan`\|`r2_archive`), rows_written, verification_delta, state, started_by | `job-ingest` | — | ~200/month | — | `R-LOG-12M` |

### 13.3.8 Plane 8 — Platform

| Entity | Purpose | Key attributes | Owner | Relationships | Volume @ scale | Partitioning | Retention |
|---|---|---|---|---|---|---|---|
| `tenant` | A paying customer. The outer isolation key | id, legal_name, trading_name, country, residency_region, cell_id, plan_id, jurisdiction_policy_id, database_url_ref, entitlement_digest, state (`trial`\|`active`\|`suspended`\|`terminating`\|`terminated`), onboarded_at | `svc-identity` | 1 : 1..n organization; 1 : 0..n everything | ~100 total | — | `R-FIN-7Y` (contractual party record) |
| `organization` | An end-client within a tenant — the BPO model. The second isolation key, present on every row | id, tenant_id, name, external_client_ref?, branding_ref, residency_override?, jurisdiction_policy_id?, default_language, state, created_at | `svc-identity` | tenant 1 : 1..n; 1 : 0..n business_unit | ~1.2 k total | — | `R-FIN-7Y` |
| `business_unit` | Operational grouping below organisation for routing, planning and reporting. **Not an isolation boundary** | id, organization_id, name, parent_business_unit_id?, site_refs[], cost_centre, state | `svc-identity` | organization 1 : 0..n; 1 : 0..n team | ~3.5 k total | — | `R-CFG` |
| `team` | The smallest operational grouping: a supervisor and their agents. **Not an isolation boundary** | id, business_unit_id, name, supervisor_user_id, site_id, timezone, state | `svc-identity` | business_unit 1 : 0..n; 1 : 0..n agent_profile | ~1.4 k total | — | `R-CFG` |
| `user` | A human principal: authentication identity, tenancy scope, status. Fronts a Keycloak realm subject | id, keycloak_subject, email, phone?, display_name, locale, timezone, state (`invited`\|`active`\|`suspended`\|`offboarded`), mfa_state, last_login_at, offboarded_at | `svc-identity` | 1 : 0..1 agent_profile; m : n role | ~14 k total | — | `R-OP`; identity retained per employment-record obligation |
| `agent_profile` | The contact-centre-specific extension of a user: capacity, channels, skills, team, employment attributes needed by WFM | id, user_id, team_id, employee_ref, hire_date, contract_type, weekly_hours, site_id, max_concurrency_by_channel{}, capacity_profile_ref, wrap_time_s, state, languages[] | `svc-identity` | user 1 : 0..1; 1 : 0..n agent_skill, assignment, shift, adherence_record | ~12 k total | — | `R-OP`; employment-linked fields per local labour law |
| `role` | A named permission bundle, scoped to tenant, organisation, business unit or team | id, name, scope_level, permission_ids[], is_system, tenant_id?, version | `svc-identity` | m : n user via `role_assignment`; m : n permission | ~600 total | — | `R-CFG` |
| `permission` | An atomic capability: a verb on a resource class, with optional field-level qualification | id, key (`resource:action`), resource_class, field_scope?, risk_class, description_i18n | `svc-identity` | m : n role | ~700 total | — | `R-CFG` |
| `role_assignment` **+** | The grant: which user holds which role over which scope, from when to when. Time-bounded grants are the norm, not the exception | user_id, role_id, scope_type, scope_id, granted_by, granted_at, expires_at?, reason | `svc-identity` | user 1 : 0..n | ~48 k total | — | `R-LOG-12M` (privilege history is an audit obligation) |
| `api_key` | A machine principal: hashed secret, scopes, rate class, IP allow-list, rotation state | id, name, key_hash, prefix, scopes[], rate_class, ip_allow_list[], created_by, last_used_at, expires_at, rotated_from_id?, revoked_at? | `svc-identity` | tenant 1 : 0..n | ~1.4 k total | — | `R-LOG-12M` after revocation |
| `audit_event` | One append-only, tamper-evident record of one state change or access decision | id, occurred_at, actor_ref, actor_type (`user`\|`api_key`\|`service`\|`ai_agent`\|`system`), action, resource_type, resource_id, before_hash, after_hash, changed_fields[], reason_code?, purpose?, trace_id, correlation_id, jurisdiction, prev_hash, hash | `svc-audit` | polymorphic | ~290 M/month | **Weekly range**, per §0.3 | `R-LOG-12M` floor; `R-REG-24M` where the subject is regulated-flagged; 3 months hot |
| `usage_record` | One metered unit of consumption, at the grain it will be rated on | id, occurred_at, metric_key, quantity, unit, subject_refs{conversation_id?, call_id?, ai_session_id?}, dimensions{channel, language, model, carrier, country}, source_event_id, rated (bool), rating_run_id? | `svc-billing` | tenant 1 : 0..n | ~86 M/month | **Monthly** (added to the §0.3 partition list) | `R-FIN-7Y` (aggregates); raw records 25 months then aggregate-only |
| `resolution_record` | **The Resolution Ledger entry (D6).** The billable unit, append-only, contestable, exportable | id, ai_session_id, conversation_id, customer_id?, claimed_at, claim_basis, verification_state (`unverified`\|`verified`\|`contained`\|`assisted`\|`disputed`\|`reversed`), verification_method, verified_at?, verifier_ref?, evidence_refs[], billable (bool), rate_applied_minor, currency, invoice_line_id?, reverses_id?, dispute_ref? | `svc-billing` | ai_session 1 : 0..1; 1 : 0..1 invoice_line | ~2.4 M/month | Monthly | `R-FIN-7Y` |
| `plan` | A published commercial plan: platform fee, included entitlements, per-unit rates, currency, region | id, code, name, currency, platform_fee_minor, included_entitlements{}, unit_rates{}, resolution_rate_minor, region, version, effective_window, state | `svc-billing` | 1 : 0..n subscription | ~90 total | — | `R-FIN-7Y` |
| `subscription` | A tenant's commitment to a plan version, with its term, quantities and discounts | id, tenant_id, plan_version_ref, term_start, term_end, seat_quantity, committed_units{}, discounts[], currency, billing_cycle, state, renewal_policy | `svc-billing` | tenant 1 : 0..n | ~140 total | — | `R-FIN-7Y` |
| `entitlement` | The resolved capability grant that services actually check: feature key, limit, state | id, tenant_id, organization_id?, feature_key, limit_value?, limit_period?, state, source (`plan`\|`override`\|`trial`), effective_window | `svc-billing` (authored) / `svc-config` (cached) | tenant 1 : 0..n | ~14 k total | — | `R-CFG` |
| `invoice` | One issued invoice with its immutable lines and its tax treatment | id, tenant_id, period_start, period_end, currency, subtotal_minor, tax_minor, total_minor, state, issued_at, due_at, paid_at?, lines[{metric, quantity, rate, amount, evidence_ref}], credit_note_of_id? | `svc-billing` | tenant 1 : 0..n | ~120/month | — | `R-FIN-7Y` |
| `notification` | One notification dispatched to one user through one transport, with its preference evaluation | id, user_id, event_ref, category, transport (`email`\|`sms`\|`push`\|`in_app`\|`webhook`), state, preference_evaluation, quiet_hours_deferred_until?, dispatched_at, delivered_at?, read_at?, failure_reason? | `svc-notify` | user 1 : 0..n | ~22 M/month | Monthly | `R-MIN` (30 d) |
| `webhook_subscription` | A tenant's outbound event subscription with its signing secret reference, filters and delivery policy | id, organization_id, target_url, event_types[], filter_expr?, signing_secret_ref, hmac_algorithm, retry_policy, state, last_success_at, consecutive_failures | `svc-integration` | organization 1 : 0..n | ~1.8 k total | — | `R-CFG` |
| `webhook_delivery` **+** | One delivery attempt with request/response summary, so replay (7 days per §0.11) is evidence-backed | id, subscription_id, event_id, attempt, request_hash, response_status, response_time_ms, error?, delivered_at, replayable_until | `svc-integration` | subscription 1 : 0..n | ~14 M/month | **Daily**, pruned aggressively | `R-MIN` (7 d replay, 30 d log) |
| `integration_connection` | A configured connection to an external system: connector, credentials by reference, field mapping, sync schedule, health | id, organization_id, connector_id, connector_version, credential_ref, scopes[], field_mapping_ref, sync_schedule, direction, state, last_sync_at, last_error, health | `svc-integration` | organization 1 : 0..n | ~2.4 k total | — | `R-CFG` |
| `retention_policy` | One row of the retention matrix: tenant × organisation × jurisdiction × data class → period, action, basis | id, tenant_id, organization_id?, jurisdiction, data_class, field_group?, period_days, action (`delete`\|`anonymise`\|`crypto_shred`\|`archive_then_delete`), driver, legal_basis_text, floor_source, version, effective_from | `svc-compliance` | tenant 1 : 0..n | ~9 k total | — | `R-CFG` (indefinite — the policy that governed a deletion must outlive it) |
| `jurisdiction_policy` | The per-jurisdiction rule bundle: localisation class, transfer bases, breach clock, model allow-list, DSAR clock, consent requirements | id, country, localisation (`none`\|`preference`\|`hard`\|`latent`), transfer_bases[], breach_clock{authority_hours, subject_hours}, dsar_days, model_allow_list_ref, recording_consent_mode, retention_floors{}, regulator_refs, version, effective_from | `svc-compliance` | tenant n : 1; organization n : 0..1 | ~40 total | — | `R-CFG` |
| `dsar_request` **+** | One data-subject request with its type, verification, scope, per-store execution state and evidence | id, subject_identifiers[], request_type (`access`\|`rectification`\|`erasure`\|`portability`\|`objection`\|`restriction`), received_at, verified_at, verification_method, jurisdiction, due_at, state, store_execution[{store, state, rows_or_objects, completed_at, evidence_ref}], outcome_package_key?, refusal_basis? | `svc-compliance` | customer 0..n : 0..n | ~1.2 k/month | — | `R-FIN-7Y`-class: 7 yr (proof of fulfilment) |
| `legal_hold` **+** | A time-bounded hold with a documented basis, which overrides every retention job | id, scope_type, scope_ids[], basis, matter_ref, set_by, set_at, expires_at?, released_by?, released_at? | `svc-compliance` | polymorphic | ~200 total | — | 7 yr after release |
| `breach_incident` **+** | One incident with its per-jurisdiction clocks, notification artefacts and affected-scope estimate | id, detected_at, clock_starts[{jurisdiction, authority_due_at, subject_due_at}], severity, affected_scope_estimate, containment_state, notifications[], root_cause_ref, closed_at | `svc-compliance` | — | ~5/year | — | `R-FIN-7Y` |
| `outbox_event` | The transactional outbox row: written in the same transaction as the state change, claimed and published by the publisher worker, then deleted | id (= CloudEvents id, ULID), aggregate_type, aggregate_id, type, subject, payload, headers{traceid, correlationid, causationid, schemaversion, jurisdiction}, created_at, claimed_at?, published_at?, attempts | Every service (one table per service database) | — | ~450 M/month written, < 2 M resident | **Daily range**, dropped rather than deleted | `R-EPH` (72 h) |

**Why `resolution_record` is separate from `ai_session`.** D6 makes it the invoice line. It must be immutable in history, individually contestable, exportable as evidence, reconcilable to `invoice`, and retained for seven years — none of which is true of an AI session whose content is minimised after 30 days. The join from case to invoice is `ticket.billable_resolution_id` → `resolution_record.id` → `invoice_line`, and every state transition of `verification_state` is an audit event.

**Why `audit_event` is hash-chained per partition.** Tamper-evidence needs a chain, but a single global chain serialises every write in the platform. The chain is per `(tenant_id, partition)` with the partition's opening hash sealed into the previous partition's closing record and the closing hash published to the audit export, which gives tamper-evidence without a global lock. A failed audit write blocks the originating operation (§0.11) — `svc-audit` is one of the two fail-closed services.

**Why `outbox_event` is partitioned daily and dropped.** At 450 million rows per month, deletion by `DELETE` produces more WAL and more vacuum work than the inserts did. Daily partitions that are detached and dropped once fully published cost nothing. The publisher claims by `id` range within the current partition, so the claim query never scans history.

---
## 13.4 Entity-relationship diagrams

Six focused diagrams. One diagram of ninety entities is a wall poster, not a design artefact. Cardinality notation: `1──n` one-to-many, `n──m` many-to-many via a named junction, `1──1` one-to-one, `0..1` optional.

### 13.4.1 The customer / conversation / interaction / ticket core

```
                              ┌──────────────────┐
                              │     customer     │  svc-customer
                              │  (resolved 360)  │
                              └───┬───┬───┬───┬──┘
              1                   │   │   │   │                    1
    ┌─────────────────────────────┘   │   │   └──────────────────────────────┐
    │ 0..n                            │   │ 0..n                       0..n  │
    ▼                          0..n   │   ▼                                  ▼
┌──────────────────┐                  │  ┌──────────────────┐   ┌────────────────────┐
│ customer_identity│◄─────────────────┘  │ customer_consent │   │      segment       │
│ msisdn|email|... │  1──n               │ purpose×channel  │   │  via membership    │
└────────┬─────────┘                     └──────────────────┘   └────────────────────┘
         │ 0..n consent_ref
         ▼
┌──────────────────┐        1        ┌──────────────────┐
│  suppression_    │                 │   conversation   │  svc-conversation
│  entry (sticky,  │                 │  one channel     │
│  unparented)     │                 └──┬────┬────┬─────┘
└──────────────────┘                    │    │    │
                          1──n (1..n)   │    │    │ 1──n (1..n)
                    ┌───────────────────┘    │    └──────────────────┐
                    ▼                        ▼                       ▼
            ┌──────────────┐        ┌──────────────────┐    ┌──────────────────┐
            │   session    │        │     message      │    │   interaction    │
            │ one visit /  │        │  canonical       │    │ ANALYTICS GRAIN  │
            │ one call     │        │  envelope        │    │ n──1 conversation│
            └──────┬───────┘        └────────┬─────────┘    └────────┬─────────┘
                   │ 0..n                    │ 0..n                  │
                   ▼                         ▼                       │ n──m
            ┌──────────────┐        ┌──────────────────┐             │  via
            │     call     │        │message_attachment│             │ ticket_
            │  CDR head    │        │  (R2 object ref) │             │ interaction
            └──┬────┬──────┘        └──────────────────┘             │
     1──n      │    │  0..n                                          │
   ┌───────────┘    └──────────────┐                                 │
   ▼                               ▼                                 ▼
┌──────────┐               ┌────────────────┐            ┌────────────────────┐
│ call_leg │               │ call_recording │            │      ticket        │  svc-ticket
│ per      │               │  metadata only │            │  the case          │
│ participant              │  audio in R2   │            └───┬────┬────┬──────┘
└──────────┘               └───────┬────────┘                │    │    │
                                   │ 1──n              1──n  │    │    │ n──m
                                   ▼                  ┌──────┘    │    └────────┐
                          ┌────────────────┐          ▼           │ 0..n        ▼
                          │   transcript   │   ┌──────────────┐   │      ┌─────────────┐
                          │  head; doc in  │   │ticket_comment│   │      │ ticket_link │
                          │  R2            │   └──────────────┘   │      │ typed edge  │
                          └───────┬────────┘                      ▼      └─────────────┘
                                  │ 1──n              ┌────────────────────┐
                                  ▼                   │ ticket_field_value │
                       ┌────────────────────┐         │ EAV + projection   │
                       │ transcript_segment │         └────────────────────┘
                       │ citable unit       │
                       └────────────────────┘

  conversation ──n──m── ticket        via ticket_conversation
  interaction  ──n──m── ticket        via ticket_interaction
  ticket       ──1──n── ticket        parent/child, acyclic, depth ≤ 5
  email_message ──0..1──1── message   (email channel only)
```

The three cardinalities that matter most, restated because getting them wrong is unrecoverable once data exists: `conversation ──n──m── ticket` (a multi-issue contact spawns several cases; a dispute pursued over chat, email and two calls is one case); `interaction ──n──1── conversation` (an interaction is a slice of exactly one conversation, which is what makes analytics attributable); `interaction ──n──m── ticket` (an interaction may relate to no case, one, or several after a split).

### 13.4.2 The routing and work-item model

```
   svc-config (definitions, versioned)          svc-routing (runtime)
 ┌───────────────────────────────────┐     ┌──────────────────────────────────────┐
 │  ┌───────────┐    ┌───────────┐   │     │                                      │
 │  │  queue    │n──m│   skill   │   │     │       ┌────────────────────┐         │
 │  └─────┬─────┘    └─────┬─────┘   │     │       │     work_item      │         │
 │        │                │         │     │       │  §0.8 UNIVERSAL    │         │
 │  ┌─────▼─────┐          │         │     │       │  type, priority,   │         │
 │  │routing_   │          │         │     │       │  concurrency_cost, │         │
 │  │rule       │──────────┼─────────┼────►│       │  required_skills,  │         │
 │  │(ordered)  │          │         │     │       │  routing_context   │         │
 │  └───────────┘          │         │     │       └──┬──────┬───────┬──┘         │
 │  ┌───────────┐          │         │     │    1──n  │      │ 1──n  │ 1──n       │
 │  │sla_policy │          │         │     │  ┌───────▼──┐ ┌─▼──────────────┐     │
 │  └─────┬─────┘          │         │     │  │assignment│ │routing_decision│     │
 │  ┌─────▼──────────────┐ │         │     │  │ offer →  │ │ why it went    │     │
 │  │business_hours_     │ │         │     │  │ accept → │ │ there; rule    │     │
 │  │calendar (IANA, ver)│ │         │     │  │ handle   │ │ version pinned │     │
 │  └────────────────────┘ │         │     │  └────┬─────┘ └────────────────┘     │
 │  ┌────────────────────┐ │         │     │       │ n──1                          │
 │  │escalation_chain    │ │         │     └───────┼───────────────────────────────┘
 │  └────────────────────┘ │         │             │
 └─────────────────────────┼─────────┘             ▼
                           │            ┌────────────────────┐
   svc-identity            │      n──m  │   agent_profile    │
 ┌─────────────────────────▼────────┐   │  capacity, channel │
 │ agent_skill (proficiency, expiry)│◄──┤  concurrency, team │
 └──────────────────────────────────┘   └─────────┬──────────┘
                                                  │ 1──n
   svc-sla                                        ▼
 ┌────────────────────┐  1──n  ┌──────────────────────────┐
 │   sla_instance     │───────►│    sla_pause_ledger      │
 │ one timer per      │        │ append-only intervals    │
 │ subject per type   │        │ + reason + actor         │
 └────────────────────┘        └──────────────────────────┘
        ▲ 0..n            ▲ 0..n
        │                 │
     ticket           work_item

   svc-workflow
 ┌─────────────────────┐ 1──n ┌──────────────┐
 │ workflow_definition │─────►│ workflow_run │──► actions (typed, budgeted, loop-guarded)
 │ trigger→cond→action │      └──────────────┘
 └─────────────────────┘

   work_item.source_ref resolves to EXACTLY ONE of:
     { conversation_id | call_id | ticket_id | email_id }
   and work_item.type ∈ { voice_inbound, voice_outbound, voice_webrtc, chat, email,
                          social_message, sms, ussd, ticket, callback, task,
                          qa_review, approval }
   ussd carries concurrency_cost 1.0 — network session timeout makes it blocking
```

### 13.4.3 The AI model

```
  svc-aiops (governance)                     svc-ai-orchestrator (runtime)
┌──────────────────────────┐            ┌───────────────────────────────────────┐
│  ┌────────┐  1──n        │            │        ┌──────────────┐               │
│  │ prompt │──────┐       │            │        │  ai_agent    │  versioned    │
│  └────────┘      ▼       │            │        │  persona,    │  config       │
│         ┌────────────────┴──┐  pinned │        │  tool_grants,│               │
│         │  prompt_version   │─────────┼───────►│  thresholds  │               │
│         │ semver, promotion │         │        └──────┬───────┘               │
│         └─────────┬─────────┘         │               │ 1──n                  │
│                   │ 1──n              │        ┌──────▼───────┐               │
│         ┌─────────▼─────────┐         │        │  ai_session  │──1──1──► ai_  │
│         │ evaluation_run    │         │        │ containment  │      disclosure│
│         │  verdict gates    │         │        │ class        │      _record   │
│         │  promotion        │         │        └──────┬───────┘   (svc-compliance)
│         └─────────▲─────────┘         │               │ 1──n                  │
│                   │ n──1              │        ┌──────▼───────┐               │
│         ┌─────────┴─────────┐         │        │   ai_turn    │               │
│         │ evaluation_suite  │         │        │ tokens, cost,│               │
│         │ + golden_dataset  │         │        │ confidence,  │               │
│         └───────────────────┘         │        │ basis        │               │
└──────────────────────────────────────┬┘        └──┬────────┬──┘               │
                                       │      1──n  │        │ 1──n            │
                                       │   ┌────────▼──┐  ┌──▼───────────────┐ │
                                       │   │ai_tool_   │  │ retrieval_event  │ │
                                       │   │call       │  │ query, candidates│ │
                                       │   │tier 0..4  │  │ citations        │ │
                                       │   └─────┬─────┘  └──┬───────────────┘ │
                                       │    n──1 │           │ n──m            │
                                       │   ┌─────▼─────────┐ │                 │
                                       │   │tool_definition│ │                 │
                                       │   │ JSON Schema,  │ │                 │
                                       │   │ risk tier     │ │                 │
                                       │   └───────────────┘ │                 │
                                       └─────────────────────┼─────────────────┘
                                                             │
  svc-rag                                                    ▼
┌───────────────────┐ 1──n ┌────────────┐ 1──n ┌─────────────────────────────┐
│ knowledge_base    │─────►│ knowledge_ │─────►│      article_version         │
│ active_embedding_ │      │ article    │      │ immutable, per language      │
│ model_id          │      └────────────┘      └──────────────┬───────────────┘
└─────────┬─────────┘                                         │ 1──n
          │                                                   ▼
          │  n──1                                    ┌──────────────────┐
          ▼                                          │ knowledge_chunk  │
┌───────────────────┐                                │ ordinal, heading │
│ chunking_profile  │───────────────────────────────►│ path, hash       │
│ versioned         │                                └────────┬─────────┘
└───────────────────┘                                         │ 1──n
                                                              ▼
                                          ┌───────────────────────────────────┐
                                          │            embedding              │
                                          │ ONE PER (chunk × model_version)   │
                                          │ vector, dimensions, jurisdiction  │
                                          └────────────────┬──────────────────┘
                                                           │ n──1
                                                 ┌─────────▼─────────┐
                                                 │  embedding_model  │
                                                 │ dims, metric,     │
                                                 │ hosting, allowed  │
                                                 │ jurisdictions     │
                                                 └───────────────────┘

  gw-llm                                       svc-guardrail
┌─────────────────────┐                   ┌──────────────────────────┐
│ model_route_policy  │  enforces         │ guardrail_event          │
│ per tenant ×        │◄──── every ai_turn│ polymorphic subject:     │
│ jurisdiction        │                   │ message | ai_turn |      │
│ allow-list, budget  │  1──n             │ transcript_segment |     │
└──────────┬──────────┘                   │ ticket_field | payload   │
           ▼                              └──────────────────────────┘
  ┌──────────────────┐                    FAILS CLOSED (§0.11)
  │ llm_call_record  │  full attribution
  └──────────────────┘
```

### 13.4.4 The WFM model

```
      svc-analytics (ClickHouse)                     svc-presence
   ┌──────────────────────────────┐            ┌────────────────────────┐
   │ interval actuals: offered,   │            │  agent_state_event     │
   │ handled, abandoned + WAIT    │            │  CONTIGUOUS timeline   │
   │ DISTRIBUTION, AHT decomposed │            │  no gaps, no overlaps  │
   └──────────────┬───────────────┘            └───────────┬────────────┘
                  │ consumed                               │ consumed
                  ▼                                        ▼
   ┌──────────────────────────────────────────────────────────────────────┐
   │                              svc-wfm                                 │
   │                                                                      │
   │   ┌──────────┐  1──n   ┌──────────────────┐                          │
   │   │ forecast │────────►│ forecast_interval│  volume p10/p50/p90,     │
   │   │ WAPE,    │         │ UTC + IANA + DST │  AHT talk/hold/wrap,     │
   │   │ MAPE,bias│         └────────┬─────────┘  patience θ (Erlang A)   │
   │   └────┬─────┘                  │                                    │
   │        │ 1──n                   │ drives                             │
   │        ▼                        ▼                                    │
   │   ┌──────────────────────────────────────┐                           │
   │   │      staffing_requirement            │  Erlang C / Erlang A      │
   │   │ required_fte per interval per skill  │  + shrinkage_actual       │
   │   └──────────────────┬───────────────────┘                           │
   │                      │ input to solver                               │
   │                      ▼                                               │
   │   ┌──────────┐ 1──n ┌────────┐ 1──n ┌────────────────┐               │
   │   │ schedule │─────►│ shift  │─────►│ shift_segment  │               │
   │   │ versioned│      │ per    │      │ on-queue|break │               │
   │   │ published│      │ agent- │      │ |training|     │               │
   │   └──────────┘      │ day    │      │ coaching       │               │
   │        │            └───┬────┘      └────────────────┘               │
   │        │                │ n──1                                       │
   │        │                ▼                                            │
   │        │        ┌────────────────┐  1──n  ┌────────────────┐         │
   │        │        │ agent_profile  │───────►│ leave_request  │         │
   │        │        └───────┬────────┘        └────────────────┘         │
   │        │                │ 1──n                                       │
   │        │                ▼                                            │
   │        │        ┌──────────────────────────────┐                     │
   │        └───────►│      adherence_record        │ scheduled vs actual │
   │                 │ adherence% + conformance%    │ per interval        │
   │                 └──────────────────────────────┘                     │
   └────────────────────────────┬─────────────────────────────────────────┘
                                │ published (cached, never synchronous)
                                ▼
             svc-routing / svc-presence hold the projection.
             99.5% svc-wfm never sits inside the 99.99% routing path.
```

### 13.4.5 The QA model

```
   ┌──────────────────┐  1──n   ┌────────────────────┐  1──n  ┌──────────────────┐
   │  qa_scorecard    │────────►│ scorecard_version  │───────►│scorecard_question│
   │ scope predicate  │         │ semver, effective  │        │ weight, auto-fail│
   │ algorithm, bands │         │ window, changelog  │        │ ai_evaluable     │
   └──────────────────┘         └─────────┬──────────┘        └────────┬─────────┘
                                          │ pinned                     │ n──1
                                          ▼                            │
   ┌──────────────┐  1──n  ┌────────────────────────┐                  │
   │ interaction  │───────►│    qa_assignment       │                  │
   │ (the sample) │        │ sampling reason,       │                  │
   └──────────────┘        │ evaluator, due_at,     │                  │
                           │ work_item ref (type    │                  │
                           │ qa_review)             │                  │
                           └───────────┬────────────┘                  │
                                       │ 1──n                          │
                                       ▼                               │
                           ┌────────────────────────┐                  │
                           │     qa_evaluation      │  authority:      │
                           │ score, band, pass/fail │  human | ai      │
                           │ supersedes chain       │                  │
                           └──┬─────────┬───────┬───┘                  │
                        1──n  │    1──n │       │ 0..n                 │
                    ┌─────────▼──┐  ┌───▼───────▼──┐  ┌────────────────▼──┐
                    │ qa_answer  │  │  qa_evidence │  │    qa_appeal      │
                    │ value, cite│  │ span, hash,  │  │ independence      │
                    │ override   │  │ redaction    │  │ attestation, per- │
                    └────────────┘  └──────────────┘  │ question decision │
                                                      └───────────────────┘
                           ┌────────────────────────┐
                           │ calibration_session    │  1──n  calibration_score
                           │ agreement stats (κ)    │        (human AND model
                           └────────────────────────┘         participants)
                           ┌────────────────────────┐
                           │  coaching_plan         │  1──n  coaching_session
                           │  baseline → target     │        (WFM slot reserved)
                           └────────────────────────┘
                           ┌────────────────────────┐
                           │  compliance_check      │  obligation × interaction
                           │  ≥ 2 calendar years    │  (MGA Art. 19)
                           └────────────────────────┘

   AI evaluation is ADVISORY ONLY where the interaction's language is T3 or below
   for its modality (§0.9). Consequential evaluation requires a human authority.
```

### 13.4.6 The platform and billing model

```
                        ┌──────────────────┐
                        │      tenant      │  residency_region, cell_id,
                        │  ISOLATION KEY 1 │  jurisdiction_policy_id,
                        └────┬────┬────┬───┘  database_url_ref
                   1..n      │    │    │ 0..n
       ┌──────────────────────┘    │    └──────────────────────┐
       ▼                           │ 0..n                      ▼
┌──────────────────┐               ▼                  ┌──────────────────┐
│   organization   │      ┌─────────────────┐         │   api_key        │
│ ISOLATION KEY 2  │      │  subscription   │         │ hashed, scoped   │
│ (the BPO model)  │      └────────┬────────┘         └──────────────────┘
└────┬─────────────┘               │ n──1
     │ 0..n                        ▼
     ▼                    ┌─────────────────┐  1──n  ┌──────────────────┐
┌──────────────────┐      │      plan       │───────►│   entitlement    │
│  business_unit   │      │ multi-currency  │        │ feature × limit  │
│ NOT isolation    │      │ ZAR KES NGN EGP │        └──────────────────┘
└────┬─────────────┘      │ MAD GHS         │
     │ 0..n               └─────────────────┘
     ▼
┌──────────────────┐  1──0..1  ┌──────────────────┐  n──m  ┌──────────────┐
│      team        │◄──────────│  agent_profile   │        │     role     │
│ NOT isolation    │           └────────┬─────────┘        └──────┬───────┘
└──────────────────┘                    │ 0..1 ▲                  │ n──m
                                        ▼      │ role_assignment  ▼
                                 ┌──────────────────┐      ┌──────────────┐
                                 │       user       │──────│  permission  │
                                 │ Keycloak subject │      └──────────────┘
                                 └──────────────────┘

   THE BILLING SPINE — D6's contestable object
   ┌──────────────┐      ┌────────────────────┐      ┌─────────────────┐
   │  ai_session  │─0..1─│ resolution_record  │─0..1─│  invoice line   │
   │              │      │ verification_state │      │  (in invoice)   │
   └──────────────┘      │ evidence_refs[]    │      └─────────────────┘
                         │ APPEND ONLY        │              ▲
                         └────────────────────┘              │
   ┌──────────────┐      ┌────────────────────┐              │
   │ every metered│─────►│   usage_record      │──── rated ───┘
   │ event        │      │ metric × dimensions │
   └──────────────┘      │ APPEND ONLY         │
                         └────────────────────┘

   COMPLIANCE AND GOVERNANCE
   ┌────────────────────┐        ┌────────────────────┐
   │ jurisdiction_policy│───────►│  retention_policy  │  tenant × org ×
   │ localisation class,│  n──m  │  jurisdiction ×    │  data class ×
   │ breach clock, DSAR │        │  field group       │  field group
   │ days, model list   │        └─────────┬──────────┘
   └─────────┬──────────┘                  │ governs
             │                             ▼
             │                   ┌────────────────────┐
             │                   │   legal_hold       │  OVERRIDES all
             │                   └────────────────────┘
             ▼
   ┌────────────────────┐        ┌────────────────────┐
   │  dsar_request      │        │  breach_incident   │
   │ per-store execution│        │ per-jurisdiction   │
   │ state + evidence   │        │ clocks             │
   └────────────────────┘        └────────────────────┘

   THE AUDIT AND EVENT SPINE (every service)
   state change ──► outbox_event (same transaction) ──► publisher ──► JetStream
                └─► audit_event (hash-chained, fails closed)
```

---
## 13.5 The identity spine

The highest-consequence data structure in the platform. A wrong merge exposes one customer's history to another and is a reportable breach under POPIA s.22, the NDPA, Rwanda Art. 43/44 and every other regime in scope. The design is therefore conservative by construction: deterministic linking is automatic, probabilistic linking is never automatic, and every operation is reversible.

### 13.5.1 The three layers

```
   LAYER 1 — the channel identifier (raw, external, untrusted)
   ┌────────────────────────────────────────────────────────────────────┐
   │ WhatsApp WA-ID  ·  Facebook PSID  ·  Instagram IGSID               │
   │ Telegram user id ·  X user id  ·  MSISDN  ·  email address         │
   │ visitor_token  ·  SIP From/ANI  ·  external_customer_id (tenant)   │
   └───────────────────────────┬────────────────────────────────────────┘
                               │ normalise (per-country, versioned, tested)
                               │ then HMAC with a per-tenant key
                               ▼
   LAYER 2 — customer_identity (the platform's addressable identity)
   ┌────────────────────────────────────────────────────────────────────┐
   │ identity_type, value_hash, value_encrypted, normalised_form_hash,  │
   │ channel_scope, channel_account_ref, verification_state, confidence,│
   │ source_signal, first_seen, last_seen, consent_ref, jurisdiction    │
   └───────────────────────────┬────────────────────────────────────────┘
                               │ resolution (deterministic, then human-gated)
                               ▼
   LAYER 3 — customer (the resolved person; the 360 root)
   ┌────────────────────────────────────────────────────────────────────┐
   │ display_name, primary_language, timezone, segments, vip_status,    │
   │ risk_indicators, external_crm_refs, jurisdiction, merged_into_id,  │
   │ deletion_state, legal_hold                                         │
   └────────────────────────────────────────────────────────────────────┘

   Conversations, tickets, calls and campaign contacts all reference LAYER 3.
   Consent, suppression and jurisdiction attach at LAYER 2.
```

**Why the split matters.** Conversations reference the resolved `customer`, so a merge re-points a single foreign key rather than rewriting history. Consent and jurisdiction attach to the *identity*, because a customer with a Kenyan MSISDN and a South African email is subject to two regimes simultaneously and a single profile-level jurisdiction field would be a lie. Suppression attaches to the identity **value hash** and to nothing else, so it survives the profile.

**Why values are hashed and encrypted, both.** The HMAC (per-tenant key, so the same MSISDN in two tenants produces two hashes and cross-tenant correlation is impossible even for an operator with a full dump) supports exact-match lookup on an equality index. The envelope-encrypted value supports display to an authorised agent and export in a DSAR. Neither alone is sufficient: a plaintext column makes every backup a contact-list breach, and a hash alone cannot answer a portability request.

### 13.5.2 Deterministic versus probabilistic

| | Deterministic | Probabilistic |
|---|---|---|
| Trigger | Exact match on a normalised, uniquely-owned identifier | No deterministic match, but corroborating weak signals |
| Signals | `external_customer_id` from a valid host-page JWT or authenticated portal session (1.00); verified MSISDN after E.164 normalisation (0.99); verified email after normalisation (0.99); `platform_user_id` within the same `channel_account_ref` (0.98); unverified MSISDN/email where tenant policy permits (0.85); active `visitor_token` on the same device in the session window (0.80, device-level) | Display-name similarity; device and IP-prefix co-occurrence; temporal proximity of a chat and a call; an order or ticket reference in message content; a shared page-context attribute |
| Action | Link automatically, record the rule and its priority | Create an `identity_link_candidate` row with the score and the contributing signals. **Never merge.** Surface in `web-agent` as "possibly the same customer" and in `web-admin` as a merge queue |
| Ceiling | Auto-link, no human | Human decision required. Auto-merge on probabilistic evidence is a **Tier 4** action in the §0.10 rule 5 sense — prohibited under every configuration |
| Recorded | Rule id, priority, confidence, timestamp | Signals, weights, score, threshold, the deciding human, their reason. This is both the audit record and the training corpus for improving the scorer |

Normalisation is where this lives or dies, and it is per-country versioned configuration in `svc-config` with a per-market test corpus. A Nigerian number typed by a customer (`0803…`), supplied by an aggregator (`234803…`) and returned by a CRM (`+234 803 …`) differ in three ways; a normaliser that gets any of them wrong either fails to link a returning customer or links two different people.

### 13.5.3 The merge / unmerge data model

**No destructive deletes.** Merge does not remove a row; it marks it. Three structures do the work.

| Structure | Contents | Role |
|---|---|---|
| **Surviving id** | `customer.merged_into_id` set on each non-surviving profile, pointing at the survivor. The survivor's own `merged_into_id` stays null | Every read path resolves through the pointer chain (depth-capped at 5, cycles rejected by constraint). A stale reference to a merged id still works, which is what makes the operation safe against in-flight requests |
| **Alias table** | `customer_alias`: `alias_customer_id` → `surviving_customer_id`, `merge_group_id`, `merged_at`, `active`. Populated transitively so the chain is one hop at read time | Lookups, analytics joins and external integrations resolve any historical id in one indexed hop. Without it, a two-year-old exported report referencing a merged id becomes unresolvable |
| **Merge record** | `customer_merge`: the complete pre-state of every participant, the conflict set with the losing values retained, the evidence, the actor, the reason | Unmerge restores from it. Conflicts are resolved by declared precedence — verified over unverified, tenant-asserted over self-declared, most recent over oldest — and every losing value is retained rather than discarded, because "what was their name before the merge" is a question a DSAR can ask |

**What moves and what does not.** Identities re-point to the survivor. Conversations, tickets, calls, campaign contacts, segment memberships and preferences re-parent by foreign key. Consent does **not** union — the merged profile holds the union of *identities* and the per-purpose, per-channel **intersection** of *permissions*, so a merge can only ever reduce what may be sent. Suppression entries do not move at all; they were never parented.

**Unmerge.** Available for a bounded window (default 90 days), emitting `akili.customer.profile.unmerged`. Records created after the merge are re-parented by their originating identity; records that cannot be attributed stay with the survivor and are enumerated in the unmerge report. Both merge and unmerge are blocked while a DSAR or legal hold is active on any participant — because erasing a profile mid-merge, or merging a profile under legal hold, produces a state nobody can reconstruct.

### 13.5.4 How analytics attribution survives a merge

This is the part that is usually got wrong, and the failure is silent: a dashboard that counted three customers yesterday counts one today, and nobody can explain the discontinuity.

| Mechanism | Design |
|---|---|
| **Facts carry the id observed at the time, plus a resolution key** | Every ClickHouse fact row carries `customer_id_observed` (immutable, what the system knew at event time) and `customer_key` (a per-tenant HMAC of the *resolved* id). The observed id makes the row reproducible; the resolved key makes it joinable |
| **`customer_key` is remapped, not recomputed row-by-row** | On `akili.customer.profile.merged`, `job-ingest` writes rows into a `customer_alias_dim` dictionary rather than mutating hundreds of millions of fact rows. Queries resolve through the dictionary at read time, which is a hash lookup, not a mutation |
| **Distinct-customer counts are defined on the resolved key** | The `svc-analytics` metric registry declares which key each metric counts on. "Unique customers contacted" resolves through the alias dictionary; "contacts handled" does not need resolution at all |
| **History is restated deliberately, never silently** | A merge emits a restatement marker for the affected periods. Dashboards show a restatement indicator; scheduled reports already delivered are not rewritten; contractual KPI snapshots are pinned and immutable (`kpi_snapshot.is_provisional = false`) so an invoice or an SLA credit cannot move because of a later merge |
| **Unmerge is symmetric** | The alias dictionary row is deactivated with an `effective_to`, so a query over a period before the unmerge resolves as it did then. This is why the dictionary is bitemporal rather than a simple map |

### 13.5.5 Consent implications of linking

Linking is itself a processing activity, which is where a Customer 360 feature becomes a compliance surface.

1. **Consent is per channel and per purpose, never global.** Consent to WhatsApp service messages is not consent to SMS marketing. `customer_identity.consent_ref` binds each identity to the basis under which it was collected, and linking cannot widen a basis.
2. **Merge intersects permissions.** Stated again because it is the rule most often implemented backwards.
3. **Suppression is sticky to the identity value.** It survives merge, unmerge and erasure.
4. **Jurisdiction stays on the identity.** Linking a `za` identity to a `ke` identity moves neither one's applicable law; `svc-compliance` evaluates per identity and takes the strictest applicable rule for any action touching both.
5. **A hard-localisation identity cannot be linked across a boundary at all.** A Rwandan or Zambian identity resident in `xx-1` cannot be linked to an identity in `eu-1`, because the link itself would constitute processing the Rwandan personal data outside Rwanda. The identity graph is therefore strictly intra-cell, and the correct product answer for a customer who exists in two cells is two profiles with no link — stated to the tenant explicitly rather than silently degraded.
6. **DSAR enumerates the graph.** A subject asking what is held about them is entitled to know that their Telegram id and their WhatsApp number were linked, and on what evidence. The access package includes the identity list, the link evidence and the merge history.

---

## 13.6 Multi-tenancy implementation

### 13.6.1 The RLS pattern, described

Every domain table carries `tenant_id` and `organization_id` as NOT NULL columns and has row-level security enabled and **forced** — forced matters, because a table owner is otherwise exempt from its own policies, and the owner is exactly the role a migration runs as.

Three policy shapes cover the estate:

| Policy shape | Predicate, in words | Applied to |
|---|---|---|
| **Tenant-scoped** | The row's `tenant_id` equals the tenant identifier in the current session's variable, and that variable is present and well-formed | Every domain table, without exception |
| **Organisation-scoped** | As above, plus: the row's `organization_id` is a member of the organisation set in the current session's variable, **or** the session carries an explicit tenant-wide scope grant | Every domain table. The organisation set, not a single value, because a BPO supervisor legitimately spans several end-clients while an end-client's own admin spans exactly one |
| **Service-scoped write** | The owning service's role may write; every other role may not, regardless of tenancy | Ledgers and append-only tables (DP9), where even the owning service may only insert |

The predicate is expressed once, in a shared migration helper in `packages/tenancy`, and applied by the same helper to every new table. A hand-written policy per table is how one table ends up with a subtly different predicate, and the difference is a cross-tenant read.

**Defence in depth, not RLS alone.** RLS is the backstop, not the only control. Authorisation is enforced at the service boundary too (§0.13 item 6), the gateway resolves tenancy from the token before the request reaches a service, and every query builder in `packages/tenancy` requires an explicit tenant scope argument. RLS exists to make a mistake in any of those three fail safe rather than fail silently.

### 13.6.2 The session-variable mechanism, and the PgBouncer trap

Part 0 §0.6 specifies `SET LOCAL app.tenant_id` in the connection middleware. Two details make this work or break it.

**Detail one: `SET LOCAL`, not `SET`.** `SET LOCAL` is scoped to the enclosing transaction and reverts on commit or rollback. Plain `SET` persists for the life of the session — and with a pooler, the "session" is a shared resource that the next tenant's request will inherit. A plain `SET` in a pooled environment is a cross-tenant data leak with no error message. Every tenant-scoped operation therefore runs inside an explicit transaction, even a single-statement read.

**Detail two: PgBouncer in transaction mode.** This is the trap, and it must be addressed rather than noted.

| Concern | Behaviour | Our design |
|---|---|---|
| Server connection reuse | In transaction mode, PgBouncer assigns a server connection per *transaction*. Session state set outside a transaction does not follow the client | All tenant context is set with `SET LOCAL` as the first statement inside the transaction that needs it. There is no code path that sets tenant context outside a transaction |
| Prepared statements | Protocol-level prepared statements are per-server-connection; historically incompatible with transaction pooling. PgBouncer 1.21+ supports them with a tracking cache | Prepared statements enabled with `max_prepared_statements` configured; the driver's statement cache is sized to match. Where a driver cannot cooperate, that service uses simple query mode — measured, not assumed |
| Advisory locks, temp tables, listen/notify, cursors held across transactions | All are session-scoped and unsafe under transaction pooling | Prohibited on the pooled path. Advisory locks are replaced by Valkey locks or by row-level locking inside a transaction; `LISTEN/NOTIFY` is replaced by JetStream; temp tables are prohibited outside migrations |
| Long-running work | A transaction that spans an external call holds a server connection and starves the pool | Hard rule: no network call inside a database transaction. Enforced by lint and by a test that fails when a transaction's duration exceeds a per-service budget |
| Migrations, `VACUUM`, `CREATE INDEX CONCURRENTLY` | Cannot run inside a transaction, and must not run through a transaction-mode pooler | A separate **direct** connection path bypassing PgBouncer, used by migrations, `job-*` workers doing bulk operations, and operator tooling. Two connection strings per service, with the direct one restricted by network policy to the migration job's service account |
| Verification | A wrong assumption here is invisible until it is a breach | A dedicated test suite runs the full API surface through a *real* PgBouncer in transaction mode with a pool size of one server connection and two tenants issuing interleaved requests, asserting that no response ever contains another tenant's row. Pool size one is deliberate: it forces the reuse that would otherwise occur only under load |

**Why not a schema-per-tenant approach to sidestep this?** Because `search_path` is session state too, so it has the identical problem with worse ergonomics, and because thousands of schemas multiply the catalogue, the migration time and the connection-level planning cost. Schema-per-tenant is a promotion step for a handful of very large tenants (§13.6.5), not a default.

### 13.6.3 The mandatory cross-tenant isolation test

Part 0 §0.13 item 3 makes this non-waivable. Its shape:

| Check | Method | Failure means |
|---|---|---|
| Every table has RLS enabled **and forced** | Catalogue introspection asserting zero domain tables without both, run in CI on every migration | A new table shipped without isolation |
| Every table's policy uses the shared predicate | Policy definitions compared against the canonical form generated by `packages/tenancy` | A hand-rolled predicate with a subtle difference |
| Every table has `tenant_id` and `organization_id`, NOT NULL | Catalogue introspection | DP5 violated; non-retrofittable |
| Cross-tenant read is impossible | Seed two tenants with structurally identical data. For every table, for every service API that reads it, request tenant B's row id while authenticated as tenant A. Assert 404 (not 403 — a 403 confirms existence) | A cross-tenant read path |
| Cross-tenant write is impossible | Same matrix for create, update, delete, and for foreign-key injection: attempt to create a child row in tenant A referencing a parent id in tenant B | A cross-tenant write or a referential leak, which is the most common real bug — the FK is valid, the RLS predicate on the parent was never checked |
| Cross-organisation read is impossible within one tenant | Same matrix at organisation grain, including the BPO case where the actor legitimately spans two of three organisations | The BPO model broken; end-client data commingled |
| Business Unit and Team are **not** treated as isolation | Assert that a query scoped only by `team_id`, with no tenant/organisation scope, is rejected rather than filtered | Someone has started using an operational grouping as a security boundary |
| Pooled reuse is safe | The PgBouncer suite in §13.6.2 | The session-variable leak |
| Bulk and analytical paths are covered too | The same matrix against exports, reports, ClickHouse queries, Typesense searches, vector searches and webhook payloads | The classic gap: RLS is perfect and the search index is shared |

The last row deserves emphasis. RLS protects Postgres. It does not protect ClickHouse, Typesense, Valkey, R2 or the vector index. Each of those has its own mandatory isolation mechanism — a `tenant_id` prefix in the ClickHouse row policy and in every query built by `svc-analytics`; per-tenant collection scoping and scoped search keys in Typesense; tenant-prefixed keyspaces in Valkey; tenant and organisation segments in every R2 object key; and tenant-partitioned vector indexes (§13.9). Each is tested by the same matrix.

### 13.6.4 Index design with `tenant_id` leading

| Rule | Reason |
|---|---|
| Every non-unique index on a tenant-scoped table leads with `tenant_id` | Every query carries a tenant predicate from RLS. An index that does not lead with it forces the planner to filter after the index scan, and a large tenant's data pollutes a small tenant's cache locality |
| Uniqueness is always scoped | A ticket reference, a queue name, a skill code, an email address are unique *within* a tenant (usually within an organisation). Global uniqueness on tenant data is a bug that surfaces as one tenant blocking another's configuration |
| Time-series tables index `(tenant_id, <partition key>, <selector>)` | The partition prunes, then the index seeks. `(tenant_id, created_at, conversation_id)` on `message` serves the timeline read; `(tenant_id, conversation_id, sequence)` serves the ordered replay |
| Hot foreign keys are indexed with the tenant prefix | An unindexed FK makes every parent delete a full scan of the child, which on a partitioned child is a full scan of every partition |
| Partial indexes carry the tenant column anyway | A partial index on open work items is small, but without the tenant column it still requires a filter step and it still mixes tenants in the same pages |
| Include-columns over wider composite keys where the read is covering | Covering the queue-depth and open-case list reads avoids the heap fetch, which at 16.5 M work items a month is the difference between a 30 ms and a 300 ms supervisor dashboard |
| Index count per table is budgeted | Every index is write amplification on tables taking hundreds of millions of inserts a month. A new index on a partitioned high-volume table requires a stated read path that needs it |

### 13.6.5 Noisy neighbours and per-tenant resource governance

Shared-schema multi-tenancy has one systemic failure mode: one tenant's behaviour degrades everyone else. Six controls, at six layers.

| Layer | Control | Enforced by |
|---|---|---|
| Edge | Per-tenant and per-API-key rate limits by route class, with burst allowance and a published 429 contract | `api-gateway`, Valkey token buckets |
| Query | Per-tenant statement timeout, row-count cap and result-size cap by query class. Interactive reads get a short timeout; exports get a long one on a separate connection pool | Postgres role-level settings plus `packages/tenancy` |
| Connection | Separate PgBouncer pools per workload class — interactive, background, analytics, migration — so a report cannot exhaust the pool that serves calls | PgBouncer pool configuration per service |
| Compute | Per-tenant concurrency limits on expensive operations: bulk imports, exports, re-embedding, backfills, campaign starts. Queued, not rejected, with a visible position | BullMQ/`taskiq` per-tenant queues with concurrency keys |
| AI cost | Per-tenant monthly token budget with soft-warn and hard-stop, degrading to a cheaper model tier rather than failing (§0.10 rule 9) | `gw-llm` `model_route_policy` |
| Storage | Per-tenant quotas on objects, attachments, KB size and vector count, with entitlement-driven limits | `svc-billing` entitlements checked at write time |
| Analytics | ClickHouse per-tenant query quotas and memory limits; heavy report classes routed to a separate replica | `svc-analytics` |

Observability closes the loop: every metric, log line and trace carries `tenant_id`, and a per-tenant resource dashboard with a "top consumers by class" view is a first-class operational tool. A noisy neighbour that cannot be *identified* in under a minute will be diagnosed by guesswork.

### 13.6.6 The promotion path, with zero application change

The promotion ladder from Part 0 §0.6, made concrete. The application's data access always goes through the same three indirections — a tenant-resolved connection handle, a tenant-scoped query builder, and an object-key builder — so every step below changes configuration and infrastructure only.

| Step | What changes | What the application sees | Trigger | Migration mechanics |
|---|---|---|---|---|
| **1. Shared schema + RLS** (default) | — | Connection from the shared pool; RLS applies the predicate | Every tenant starts here | — |
| **2. Dedicated schema** | The tenant's tables live in their own schema in the same database | Nothing. The connection handle resolves a schema qualification from tenant metadata; RLS remains enabled and forced as a second layer | A tenant whose largest tables dominate shared partitions, or whose migration windows need to be scheduled independently | Logical copy into the new schema with a change-data catch-up from the outbox, a brief write pause per service, a pointer flip in tenant metadata, then verification and drop |
| **3. Dedicated database** | The tenant's data moves to its own Postgres cluster | Nothing. `tenant.database_url_ref` resolves to a different DSN; the pool is created lazily per DSN | Volume, a per-tenant availability commitment, a per-tenant backup or PITR requirement, or a contractual isolation demand short of residency | Logical replication to the new cluster, publication of the tenant's subset, cutover with a write pause, verification of row counts and checksums per table, then removal of the source rows in a separate audited pass |
| **4. Dedicated cell** | Everything: Kubernetes cluster, Postgres, ClickHouse, Valkey, JetStream, object storage, media plane, model endpoints | Nothing at the application layer. The tenant is served by a different deployment of the same images; the global registry directs the tenant's DNS and auth to that cell | Hard localisation (Rwanda, Zambia, Ethiopia), a latent instrument being exercised (Kenya s.50), or an Enterprise single-tenant SKU | A full export/import with jurisdiction pinning, re-embedding in-cell if the embedding model differs (§13.9), object copy to in-country storage, then a **verified deletion** of the source data with evidence — because in a hard-localisation move, leaving a copy behind is the violation |

Three properties keep this honest. First, no application code ever names a database, a schema or a bucket. Second, every step is exercised on a real tenant in staging before it is offered — a promotion path that has never been run is a hypothesis. Third, step 4 is one-way for hard-localisation tenants: there is no "demote back to the shared cell", because that would move personal data out of the jurisdiction that required it.

---
## 13.7 Partitioning, archival and lifecycle

### 13.7.1 Partitioning strategy per high-volume table

`pg_partman` manages declarative range partitioning. Interval choice follows one rule: **a partition should hold between roughly 20 and 100 million rows.** Below that the partition count becomes the problem (planning time, catalogue bloat, autovacuum scheduling); above it, the individual partition becomes the problem (index size, detach duration, archive object size).

| Table | Partition key | Interval | Rows/partition @ 100 cust | Partitions retained hot | Pre-created | Detach-and-archive at | Notes |
|---|---|---|---|---|---|---|---|
| `audit_event` | `occurred_at` | **Weekly** | ~67 M | 13 (3 months, PCI Req. 10 searchable window) | 4 weeks ahead | 13 weeks | Hash chain seals at partition close (§13.3.8) |
| `message` | `created_at` | **Monthly** | ~70 M | 3 | 2 months ahead | 3 months (open conversations pinned) | §0.3 |
| `transcript_segment` | `created_at` | **Weekly** | ~21 M | 13 | 4 weeks ahead | 13 weeks | §0.3. Canonical document stays in R2 indefinitely per matrix |
| `ai_turn` | `created_at` | **Monthly** | ~48 M | 2 | 2 months ahead | 2 months | §0.3. Content already externalised to R2 |
| `work_item` | `created_at` | **Monthly** | ~17 M | 3 | 2 months ahead | 3 months | §0.3 |
| `assignment` | `offered_at` | Monthly | ~19 M | 3 | 2 | 3 months | Co-partitioned with `work_item` for locality |
| `routing_decision` | `decided_at` | Monthly | ~50 M | 3 | 2 | 3 months, then dropped (R-MIN 90 d) | ClickHouse-primary candidate at V2 |
| `outbox_event` | `created_at` | **Daily** | ~15 M | 3 days | 2 days ahead | **Dropped**, never archived | Publish-then-drop; `R-EPH` |
| `usage_record` | `occurred_at` | Monthly | ~86 M | 2 | 2 | 2 months → ClickHouse + R2, aggregates retained 7 yr | Added to the §0.3 list |
| `resolution_record` | `claimed_at` | Monthly | ~2.4 M | 25 | 2 | 25 months → R2, indexed manifest, 7 yr | The invoice evidence; retained hot for two billing years |
| `agent_state_event` | `started_at` | Monthly | ~11 M | 25 | 2 | 25 months | WFM needs 2 years of history for annual seasonality |
| `adherence_record` | `interval_start_utc` | Monthly | ~32 M | 25 | 2 | 25 months | Added to the §0.3 list |
| `forecast_interval` | `interval_start_utc` | Monthly | ~34 M | 25 | 6 months ahead (forecasts are forward-dated) | 25 months | Forward partitions are mandatory — a forecast writes into the future |
| `staffing_requirement` | `interval_start_utc` | Monthly | ~34 M | 25 | 6 ahead | 25 months | |
| `shift` / `shift_segment` | `start_utc` | Monthly | ~1.1 M / ~6.6 M | 25 | 6 ahead | 25 months | |
| `qa_evaluation` / `qa_answer` / `qa_evidence` | `created_at` | Monthly | ~1 M / ~24 M / ~29 M | 25 | 2 | 25 months (MGA Art. 19 floor) | |
| `guardrail_event` | `occurred_at` | Monthly | ~26 M | 13 | 2 | 13 months min; PCI categories 12 months | |
| `points_ledger` | `occurred_at` | Monthly | ~4.8 M | 13 | 2 | 13 months | Added to the §0.3 list |
| `ai_tool_call` | `created_at` | Monthly | ~19 M | 3 (Tier 0–1) / 25 (Tier 2–3) | 2 | Tier-dependent | Split by tier into two partitioned tables, because their retention floors differ by two years |
| `notification` | `created_at` | Monthly | ~22 M | 1 | 2 | Dropped at 30 d | |
| `webhook_delivery` | `delivered_at` | **Daily** | ~470 k | 30 days | 2 | Dropped at 30 d | 7-day replay window per §0.11 |
| `workflow_run` | `started_at` | Monthly | ~24 M | 3 | 2 | 3 months; compliance-classed runs 25 months | |
| `campaign_contact` | `created_at` | Monthly | ~6 M | 13 | 2 | 13 months | Added to the §0.3 list |
| `tag_assignment` | `assigned_at` | Monthly | ~11 M | 13 | 2 | Follows subject | |
| `segment_membership` | `entered_at` | Monthly | ~4 M | 25 | 2 | 25 months | |
| `interaction` | `started_at` | Monthly | ~14.4 M | 3 | 2 | 3 months (ClickHouse holds the history) | |
| `conversation` / `session` | `created_at` | Monthly | ~8.6 M / ~11 M | 3 | 2 | 3 months, open conversations pinned | |
| `call` / `call_leg` | `answered_at` / `joined_at` | Monthly | ~5.8 M / ~13 M | 25 | 2 | 25 months (CDR is billing and regulatory evidence) | |
| `call_recording` / `transcript` | `created_at` | Monthly | ~13 M / ~7 M | 13 | 2 | 13 months (metadata; objects follow the matrix) | |
| `ticket_comment` / `ticket_field_value` | `created_at` | Monthly | ~18 M / ~40 M | 13 | 2 | 13 months, open cases pinned | |

**Expected partition count at steady state**, 100-customer cell: roughly **560 partitions** across ~30 partitioned parents (weekly tables dominate the count; `audit_event` alone contributes 13 hot plus 4 future). At the 1,000-customer point the intervals shorten on the four largest tables — `audit_event` to daily, `message`, `transcript_segment` and `usage_record` to weekly — taking the count to roughly **1,900 partitions**, which is comfortable for Postgres 17's partition pruning but is the point at which per-tenant schema promotion (§13.6.6 step 2) becomes attractive for the largest tenants.

**The open-record problem.** Time-partitioning by creation date means a case open for eight months lives in a cold partition. Three mitigations, in order of preference: an index on `(tenant_id, status)` restricted to open states so the planner scans only the matching partitions; a narrow `open_work` projection table maintained by the owning service and holding only currently-open subjects; and a pin marker that prevents detachment of any partition containing an open subject. All three are used — the projection serves the list views, the partial index serves the searches, and the pin prevents the archival job from detaching a partition an agent is still working in.

### 13.7.2 Hot / warm / cold tiers

| Tier | Age boundary | Where | Query latency target | Access method | Cost posture |
|---|---|---|---|---|---|
| **Hot** | 0 – 90 days (0 – 3 months) for operational data; 0 – 3 months for audit (PCI Req. 10 "immediately searchable"); 0 – 30 days for AI turn content | Postgres attached partitions + Valkey caches + ClickHouse recent partitions + Typesense index + R2 standard for recordings | Interactive: p95 < 200 ms writes, < 400 ms timeline reads, < 3 s analytical | Normal service API | Highest per GB; smallest volume |
| **Warm** | 90 days – 25 months (operational); 3 – 13 months (audit); 12 – 25 months (recordings where the matrix requires) | ClickHouse (full fact history), Postgres detached-but-attached-read-only partitions for the 25-month regulated tables, R2 standard for objects | Reports and evidence retrieval: seconds. Not on any customer-facing latency path | Service API with an explicit `include_archived` scope, or the reporting API | Middle; ClickHouse compression does the work |
| **Cold** | Beyond the warm boundary to the retention limit; regulated floors up to 7 years | R2 (or in-country S3) as Parquet partition exports plus an indexed manifest; object-lock for compliance retention periods | Minutes. A retrieval is a job with a ticket, not a page load | `svc-analytics` archive query (ClickHouse reading the Parquet via an external table) or an explicit restore request | Lowest per GB; largest volume |
| **Purged** | Past the effective retention class | Nowhere. Deletion is verified and evidenced | — | Deletion certificate in `svc-compliance` | — |

### 13.7.3 Detach-and-archive to R2

The lifecycle for one partition, run by `job-ingest` on a schedule with a per-table lag guard:

1. **Eligibility.** The partition's upper bound is older than the table's hot window; no pin marker; no open legal hold covering rows in it; the ClickHouse projection for its range has been reconciled against it (§13.16) and matches.
2. **Freeze and verify.** The partition is set read-only. A row count, a per-tenant row count and a content checksum are computed and recorded in an `archive_manifest` row.
3. **Export.** The partition is written to R2 as Parquet, one object set per `(tenant_id, organization_id)` prefix under `cell/tenant/organization/table/yyyy/mm/` — tenant and organisation in the key, so a residency audit or a per-tenant export is a prefix listing, and a tenant deletion is a prefix delete.
4. **Verify the export.** Row counts and checksums re-read from the Parquet and compared to the manifest. A mismatch aborts the lifecycle and alerts; nothing is detached on an unverified export.
5. **Detach.** The partition is detached (concurrently, so no long lock on the parent) and remains present as a standalone table for a grace period (default 14 days) in case a reconciliation problem surfaces.
6. **Drop.** After the grace period the standalone table is dropped. The manifest records the drop with actor, time and the object keys that now hold the data.
7. **Emit.** `akili.compliance.retention.enforced` per table per range, with the manifest reference.

Archived objects are subject to their own lifecycle: R2 object-lock for the compliance retention period where a regulatory floor applies, then deletion by the retention job with a deletion certificate.

### 13.7.4 The read path for archived data

Three paths, chosen by what the caller actually needs. Making this explicit matters because "we archived it" too often means "we lost it".

| Need | Path | Latency | Notes |
|---|---|---|---|
| An aggregate or trend over any period | ClickHouse. Fact history is retained far longer than Postgres detail, so most historical questions never touch the archive at all | Sub-second to seconds | This is the answer for roughly 95% of historical queries and it is the reason Postgres can archive aggressively |
| A specific historical record — a two-year-old ticket, a disputed CDR, a QA evidence span | `svc-analytics` archive query: the manifest resolves the range to object keys, ClickHouse reads the Parquet as an external table filtered by tenant, organisation and id | 2 – 30 seconds | Exposed through the owning service's API with an `include_archived` flag, so callers do not need to know where the row lives. Audited as an access event |
| A bulk restoration — a regulator's request, litigation, a migration, a reprocessing run | A restore job re-creates a partition from Parquet, attaches it read-only, runs for a bounded window, then detaches and drops it | Minutes to hours | Requires an authorised purpose code; every restore is a `legal_hold`-adjacent audited operation with an expiry |

The manifest is the load-bearing component. Without a queryable index of "which object holds rows for tenant X, table Y, range Z", archived data is technically present and practically unreachable — which is worse than deletion, because it is still a disclosure obligation.

---
## 13.8 The analytics data model (ClickHouse)

### 13.8.1 Fact tables and their grain, stated precisely

Grain is the discipline that makes a warehouse trustworthy. A fact table whose grain is described loosely produces double-counted metrics that nobody can debug, so each grain below is stated as "one row per …" and is enforced by a uniqueness key.

| Fact table | **One row per** | Measures | Dimensions (keys) | Engine | Partition | Order by | Rows/month @ 100 cust |
|---|---|---|---|---|---|---|---|
| `interaction_fact` | one completed interaction (one channel, one time window, one conversation slice) | handle_ms, talk_ms, hold_ms, wrap_ms, queue_wait_ms, transfer_count, touch_count, message_count, ai_turn_count, cost_minor, csat, sentiment_end, abandoned (0/1), resolved_first_contact (0/1) | tenant, organization, business_unit, team, queue, channel, direction, language, agent (primary handler), ai_agent, disposition, segment, jurisdiction, date, interval_start | **ReplacingMergeTree**(version = `sealed_at`) | `toYYYYMM(started_at)` | (tenant_id, organization_id, started_at, interaction_id) | ~14.4 M |
| `message_fact` | one message | length_chars, parts_count, attachment_count, attachment_bytes, latency_from_prev_ms, redaction_span_count | tenant, organization, conversation, channel, direction, sender_type, language, date | **MergeTree** (immutable) | `toYYYYMM(sent_at)` | (tenant_id, organization_id, conversation_id, sent_at) | ~70 M |
| `work_item_fact` | one work item **terminal state** (not one per state change — those are in `work_item_event_fact`) | enqueue_to_offer_ms, offer_to_accept_ms, handle_ms, wrap_ms, reject_count, overflow_steps, sla_met (0/1), concurrency_cost_realised, priority_final | tenant, organization, queue, channel, type, required_language, skill_set_hash, agent, outcome, date | **ReplacingMergeTree**(version = `closed_at`) | `toYYYYMM(created_at)` | (tenant_id, organization_id, queue_id, created_at, work_item_id) | ~16.5 M |
| `agent_state_fact` | one contiguous agent-state interval | duration_ms, productive (0/1), on_queue (0/1), shrinkage_category, concurrency_at_entry, work_items_handled_in_state | tenant, organization, business_unit, team, agent, state, reason_code, site, date, interval_start | **MergeTree** (immutable; contiguity guaranteed upstream) | `toYYYYMM(started_at)` | (tenant_id, organization_id, agent_id, started_at) | ~10.6 M |
| `ai_turn_fact` | one AI turn | input_tokens, cached_tokens, output_tokens, cost_minor, latency_ms, ttft_ms, confidence, guardrail_fire_count, retrieval_count, citation_count, tool_call_count | tenant, organization, ai_agent, ai_session, model, provider, prompt_version, language, purpose, jurisdiction_of_inference, confidence_basis, date | **MergeTree** (immutable) | `toYYYYMM(occurred_at)` | (tenant_id, organization_id, ai_session_id, seq) | ~47.5 M |
| `sla_event_fact` | one SLA timer state transition (start, pause, resume, warn, breach, satisfy) | elapsed_ms_at_event, paused_ms_at_event, remaining_ms, target_ms | tenant, organization, subject_type, subject_id, timer_type, policy_version, queue, event_type, date | **MergeTree** (immutable) | `toYYYYMM(occurred_at)` | (tenant_id, organization_id, subject_id, occurred_at) | ~33 M |
| `ticket_event_fact` | one ticket state or field transition of a declared reportable field | duration_in_prev_state_ms, reopen_count_at_event, escalation_level_at_event, age_ms | tenant, organization, ticket, event_type, from_value, to_value, actor_type, queue, category, priority, date | **MergeTree** (immutable) | `toYYYYMM(occurred_at)` | (tenant_id, organization_id, ticket_id, occurred_at) | ~60 M |
| `quality_fact` | one **answer** within one released evaluation (grain deliberately at answer level, because question-level trend analysis is the point of QA) | value_numeric, weight, contributed_points, auto_fail (0/1), overridden (0/1), ai_human_delta | tenant, organization, agent, evaluator, authority, scorecard_version, question, language, interaction, date | **ReplacingMergeTree**(version = `finalised_at`) | `toYYYYMM(evaluated_at)` | (tenant_id, organization_id, evaluation_id, question_id) | ~24 M |
| `usage_fact` | one metered usage record | quantity, rated_amount_minor, unit_rate_minor | tenant, organization, metric_key, channel, language, model, carrier, country, currency, rating_run, date | **MergeTree** (immutable) + **AggregatingMergeTree** rollups | `toYYYYMM(occurred_at)` | (tenant_id, organization_id, metric_key, occurred_at) | ~86 M |
| `work_item_event_fact` **+** | one work-item state transition | duration_in_prev_state_ms, queue_depth_at_event, staffed_at_event | tenant, organization, work_item, from_state, to_state, queue, agent, date | MergeTree | `toYYYYMM(occurred_at)` | (tenant_id, organization_id, work_item_id, occurred_at) | ~66 M |
| `guardrail_fact` **+** | one guardrail event | span_count, confidence, latency_ms, blocked (0/1) | tenant, organization, subject_type, detector, category, severity, action, language, date | MergeTree | `toYYYYMM(occurred_at)` | (tenant_id, organization_id, category, occurred_at) | ~26 M |
| `resolution_fact` **+** | one resolution ledger entry state | rate_minor, billable (0/1), verification_latency_ms | tenant, organization, ai_agent, verification_state, verification_method, channel, language, date | ReplacingMergeTree(version = `state_changed_at`) | `toYYYYMM(claimed_at)` | (tenant_id, organization_id, resolution_id) | ~3 M |

**Why `interaction_fact` and `work_item_fact` are ReplacingMergeTree and the rest are not.** An interaction is sealed once but may be *corrected* — a late disposition, a CSAT arriving three days after the call, a merge remapping the customer key. A work item's terminal row is written when it closes but the wrap time may be revised. Both therefore need last-write-wins on a version column. Message, turn, state-interval and event facts are immutable by construction: the event happened, and a correction is a new event, not an amended row. Using ReplacingMergeTree where the data is genuinely immutable costs merge work and buys nothing; using MergeTree where corrections occur produces duplicate rows that surface as inflated counts weeks later.

**Where AggregatingMergeTree is used, and where it is not.** Pre-aggregation is applied only to the four query shapes that are (a) requested constantly and (b) expensive at raw grain: interval-grain queue statistics (the WFM feed and the intraday view), per-agent daily productivity, per-tenant daily usage rollups for invoicing, and per-model daily cost. Each is an `AggregatingMergeTree` target fed by an incremental materialised view, holding aggregate states (not final values) so that any higher-level rollup — day from interval, month from day — remains exact. Everything else is computed on demand from the raw facts, because a pre-aggregate is a second definition of a metric and DP8 permits only one.

### 13.8.2 Dimension and lookup tables

ClickHouse dimensions are `Dictionary`-backed lookups populated from Postgres by `job-ingest`, not slowly-changing-dimension tables with surrogate keys. The reason is pragmatic: a contact centre's dimensional cardinality is small (thousands of queues, tens of thousands of agents), dictionary lookups are memory-resident and fast, and the alternative — surrogate-key joins in a columnar engine — is the classic warehouse anti-pattern that turns a 200 ms scan into a 4 s join.

| Dimension | Source | Refresh | Type-2 history? | Why |
|---|---|---|---|---|
| `dim_tenant`, `dim_organization`, `dim_business_unit`, `dim_team` | `svc-identity` | On event, ≤ 60 s | **Yes** for team (agents move teams and "what did this team achieve in March" must be answerable as of March) | Reorganisations silently rewrite history otherwise |
| `dim_agent` | `svc-identity` | On event | **Yes** — team, site, contract type, skills-hash validity windows | Same reason |
| `dim_queue`, `dim_channel`, `dim_skill`, `dim_disposition`, `dim_tag` | `svc-config` | On event | **Yes** for queue (splits and merges are structural breaks) | A queue split makes pre-split history non-comparable; the validity window carries the break marker |
| `dim_sla_policy`, `dim_scorecard_question`, `dim_prompt_version`, `dim_kpi_definition` | `svc-config`, `svc-qa`, `svc-aiops`, `svc-analytics` | On event | **Yes**, by construction — these are versioned entities | A historical breach must be evaluable against the policy version in force then |
| `dim_language` | `svc-language` | On event | Yes | The tier registry changes; a T4→T2 promotion must not retroactively reclassify past interactions |
| `dim_model`, `dim_carrier`, `dim_country`, `dim_currency`, `dim_jurisdiction` | Registries | Daily | Rates yes, attributes no | Rate history is financial evidence |
| `customer_alias_dim` | `svc-customer` | On merge event | **Bitemporal** (§13.5.4) | Merge and unmerge attribution |
| `dim_date`, `dim_interval` | Generated | Static | — | Holiday sets per country, Ramadan-linked DST cases, fiscal calendars |

**No customer dimension.** ClickHouse holds `customer_key` (a per-tenant HMAC) and nothing else about the customer — no name, no MSISDN, no email. This is deliberate and it is the single decision that makes §13.12's erasure story tractable.

### 13.8.3 Ingestion via `job-ingest`

```
 owning service                                                       ClickHouse
 ┌──────────────┐  same txn   ┌──────────────┐   publish   ┌────────────────────┐
 │ state change │────────────►│ outbox_event │────────────►│  NATS JetStream    │
 └──────────────┘             └──────────────┘             │  akili.<dom>.<ent> │
                                                           │  .<action>         │
                                                           └─────────┬──────────┘
                                                                     │ durable pull
                                                                     │ consumer per
                                                                     │ fact table
                                                          ┌──────────▼──────────┐
                                                          │     job-ingest      │
                                                          │  ┌───────────────┐  │
                                                          │  │ validate vs   │  │
                                                          │  │ JSON Schema   │  │
                                                          │  ├───────────────┤  │
                                                          │  │ enrich from   │  │
                                                          │  │ dictionaries  │  │
                                                          │  ├───────────────┤  │
                                                          │  │ classify +    │  │
                                                          │  │ drop/hash PII │  │
                                                          │  ├───────────────┤  │
                                                          │  │ batch by      │  │
                                                          │  │ (table, part) │  │
                                                          │  └───────┬───────┘  │
                                                          └──────────┼──────────┘
                                                                     │ async insert
                                                                     │ + dedup token
                                                                     ▼
                                                        ┌────────────────────────┐
                                                        │  fact tables + MVs     │
                                                        │  + AggregatingMergeTree│
                                                        │    rollups             │
                                                        └────────────────────────┘
                                                                     │
                              ack to JetStream only after the insert is acknowledged
```

| Concern | Design |
|---|---|
| **Async inserts** | Enabled with `wait_for_async_insert` on, a busy timeout of 1 second and a batch-size threshold. This is the mechanism that reconciles the two conflicting requirements: ClickHouse wants large batches (a part per insert is the classic self-inflicted "too many parts" failure), while the freshness SLO wants sub-10-second visibility. A 1-second server-side buffer gives both. `wait_for_async_insert` on is non-negotiable — with it off, the insert is acknowledged before it is durable, and the JetStream ack that follows would drop the event |
| **Batching** | `job-ingest` batches client-side by `(table, partition)` up to 1 second or 50,000 rows, then hands the batch to the async-insert buffer. Two layers of batching is not redundant: client-side batching keeps the number of HTTP round trips down, server-side batching keeps the number of parts down |
| **Deduplication** | Every batch carries an insert deduplication token derived from `(consumer, stream, first_seq, last_seq)`. A JetStream redelivery after a crash between insert and ack produces the identical token and the insert is ignored. This is what makes at-least-once delivery behave as effectively-once at the row level |
| **Ordering** | Not required. Every fact carries its own event time and every ReplacingMergeTree carries an explicit version column, so out-of-order arrival within the late window is correct by construction rather than by luck |
| **Backpressure** | If ClickHouse is unavailable or slow, `job-ingest` stops acking; JetStream retains (7-day default) and the consumer resumes. The lag is a first-class SLI with an alert at 60 seconds and a page at 10 minutes. There is no in-memory buffer that can be lost |
| **Schema evolution** | Additive-only, matching §0.7. A new event field becomes a new nullable column with a default; `job-ingest` tolerates unknown fields on read and writes only what the target schema declares. A breaking change is a new `schemaversion` with a parallel column set and a dual-write window, never an in-place type change |
| **Isolation** | Every insert and every query carries `tenant_id`; ClickHouse row policies scope reads by tenant as a second layer; `svc-analytics` never builds a query without a tenant predicate |

### 13.8.4 Materialised views for real-time aggregates

Incremental materialised views, triggered on insert, writing to `AggregatingMergeTree` targets. Four of them, matching §13.8.1:

| View target | Grain | Feeds | Why it exists |
|---|---|---|---|
| `mv_queue_interval` | tenant × organization × queue × channel × 15-min interval | The WFM actuals feed, the intraday view, the supervisor wallboard's historical strip | The single most-queried shape in the platform. Scanning 16.5 M work items to draw a wallboard strip is indefensible |
| `mv_agent_day` | tenant × organization × agent × date | Agent scorecards, gamification normalisation factors, adherence context | Per-agent daily productivity is read by four services |
| `mv_usage_day` | tenant × organization × metric × date × currency | Invoicing, budget alerts, cost dashboards | Invoice generation must not scan 86 M raw usage rows per tenant per month |
| `mv_model_cost_day` | tenant × model × purpose × date | `gw-llm` budget enforcement, cost-per-interaction reporting | Budget checks are on a request path and cannot afford a raw scan |

Aggregate **states** are stored rather than finalised values, so a monthly figure derived from daily states is exactly equal to the same figure derived from raw facts. Storing finalised averages is the standard way to produce a monthly average that is the mean of daily means — a different and wrong number.

### 13.8.5 Meeting the <10 s dashboard freshness SLO

`svc-analytics` carries "real-time dashboard freshness < 10 s" and `job-ingest` carries "event → queryable p95 < 10 s" (§0.11). These are met by **two separate paths**, and conflating them is the design error to avoid.

| Path | What it serves | Mechanism | Freshness |
|---|---|---|---|
| **Live path** (not analytics at all) | Current queue depth, oldest waiting, agents by state, calls in progress, live SLA-at-risk list, live occupancy | Counters and sorted sets in **Valkey**, maintained synchronously by `svc-routing` and `svc-presence` as part of the state change, pushed to clients by `svc-realtime` over WebSocket | **Sub-second.** This is *state*, not a query. No analytical store is involved |
| **Near-real-time path** | Interval-grain metrics: contacts handled this interval, AHT so far today, service level today, containment rate today, cost today | JetStream → `job-ingest` (1 s batch) → async insert (1 s buffer) → incremental MV → `AggregatingMergeTree`; dashboard polls or is pushed on a 5-second cadence | **p95 < 10 s**, budget: publish ≤ 1 s, ingest batch ≤ 1 s, async buffer ≤ 1 s, MV materialisation ≤ 1 s, query ≤ 1 s, fan-out ≤ 0.3 s — roughly 5.3 s of the 10 s budget, leaving headroom for a redelivery |
| **Historical path** | Anything spanning more than today | Direct query against facts and rollups | p95 < 3 s (§0.11) |

The consequence, stated so that no one designs against it: **a wallboard number that must be correct to the second comes from Valkey, and a number that must be correct to the row comes from ClickHouse.** They will occasionally disagree by a few seconds during a burst. The dashboard labels which is which, and the reconciliation job (§13.16) proves they converge.

### 13.8.6 Late arrival, out-of-order and backfill

| Case | Handling |
|---|---|
| **Late arrival within 24 h** (the `job-ingest` SLO: "late arrivals to 24 h correctly re-aggregated") | The row is inserted with its true event time, landing in the correct partition. Incremental MVs recompute the affected aggregate state on insert, so interval aggregates self-correct without a rebuild. The affected interval is marked provisional in `kpi_snapshot` until the late window closes |
| **Late arrival beyond 24 h** | Accepted into the fact table (a fact is a fact) but the affected aggregate periods are queued for an explicit recompute job and the restatement is recorded in `backfill_run`. Silent restatement of a closed period is prohibited |
| **Out-of-order within a session or conversation** | Facts carry their own sequence and event time; no fact table depends on arrival order. ReplacingMergeTree version columns are event-time-derived, never ingest-time-derived — using ingest time would let a redelivered older row overwrite a newer one |
| **Duplicate delivery** | Insert deduplication token (§13.8.3) plus, as a second layer, `FINAL`-free deduplicating queries on ReplacingMergeTree via `argMax` on the version column, so a not-yet-merged duplicate cannot inflate a count |
| **Provisional intervals** | Intervals are provisional for a configurable window (4 hours, matching the WFM contract in Part IX) then final. Training reads only final data; intraday reads provisional and re-reads |
| **Reprocessing / backfill** | Three sources, in preference order: **JetStream replay** within the retention window (exact, cheapest); **Postgres scan** of the source table for the range (authoritative but only while the partition is hot); **R2 archive** re-ingestion from Parquet (for older ranges). Every run writes a `backfill_run` row with a verification delta against the source count |
| **Correcting a definition, not the data** | A changed `kpi_definition` creates a new version. Historical values computed under the old version are retained and labelled. Recomputing history under a new definition is an explicit, audited, announced action — because a customer's SLA credit was calculated under the old one |

### 13.8.7 The exactly-once question, answered honestly

End-to-end exactly-once does not exist here, and claiming it would be false. What exists is a chain of properties whose composition is *observationally* exactly-once for every query the platform serves:

| Link | Guarantee | Failure mode it removes |
|---|---|---|
| State change → `outbox_event` | **Exactly-once**, because it is one database transaction | The classic "committed the change, crashed before publishing" |
| `outbox_event` → JetStream | **At-least-once**, with the ULID event id as the deduplication key | A publish that succeeded but whose ack was lost produces a duplicate, not a loss |
| JetStream → `job-ingest` | **At-least-once** with durable pull consumers and explicit acks | A consumer crash mid-batch replays the batch |
| `job-ingest` → ClickHouse | **Idempotent** via the insert deduplication token; ack only after `wait_for_async_insert` returns | A replayed batch is ignored rather than doubled |
| Query time | **Deduplicating by construction**: immutable facts are unique on their natural key; mutable facts use ReplacingMergeTree with an event-time version and are read through `argMax` | An unmerged duplicate part cannot inflate a result |
| Verification | A nightly reconciliation compares per-tenant, per-day counts and key sums between the Postgres source and the ClickHouse fact for every fact table, alerting on any non-zero delta outside the late window | A systematic loss or duplication that all of the above missed |

The honest summary: **at-least-once delivery plus idempotent, order-independent, deduplicating storage, verified nightly against the transactional source of truth.** That is a stronger operational guarantee than an unverified exactly-once claim, because it fails loudly.

---
## 13.9 The vector / RAG data model

### 13.9.1 Entities and the chunking contract

The chain is `article_version → knowledge_chunk → embedding`, with a versioned `chunking_profile` and a registered `embedding_model` on either side. Nothing in that chain is optional, and every link is versioned, because every one of them is a thing that changes and invalidates what follows.

| Element | Metadata carried | Why it must be metadata rather than an implicit convention |
|---|---|---|
| `chunking_profile` | target_tokens, overlap_tokens, splitter (`heading`/`semantic`/`recursive`/`table_aware`), min_chunk_tokens, per-language overrides, version | Changing chunk size changes retrieval behaviour. Without a version on the chunk, an A/B of two chunking strategies is uninterpretable and a regression is undiagnosable |
| `knowledge_chunk` | source_type, source_id, ordinal, heading_path, token_count, language, `chunking_profile_id`, content_hash, superseded_by_id | `heading_path` is what makes a citation useful to a human ("Refunds → Timeframes → Cross-border"). `content_hash` is what makes re-embedding cheap: an article edit that does not change a chunk's text does not re-embed it |
| `embedding` | chunk_id, `model_id`, `model_version`, dimensions, vector, normalised, embedded_at, index_generation, jurisdiction | One row per (chunk × model version). A single "current vector" column makes a model upgrade a destructive, un-rollback-able operation |
| `embedding_model` | provider, model_id, version, dimensions, metric, hosting (`vendor_api`/`self_hosted`), permitted_jurisdictions[], state, replaced_by_id | The permitted-jurisdiction list is the enforcement point for §13.9.5. A US-hosted embedding API is simply not selectable for a Zambian or Ethiopian tenant |

Chunking is applied to three source types, with different profiles: knowledge articles (heading-aware, 400–600 tokens, 15% overlap); ingested documents from connectors (table-aware, because a PDF rate card chunked by paragraph produces useless retrieval); and resolved-ticket resolutions used for case-based retrieval (whole-resolution chunks, no overlap, with the disposition as metadata).

### 13.9.2 Index separation: per language and per tenant

Three separations, each for a different reason.

| Separation | Mechanism | Reason |
|---|---|---|
| **Per embedding model version** | The `embedding` table is partitioned by `model_version`, and each partition carries its own index. Queries always name a model version | Vectors from two models occupy different spaces. A single index over both returns nearest neighbours that are arithmetically nearest and semantically meaningless. This is a correctness boundary, not an optimisation |
| **Per tenant** | Within a model-version partition, sub-partitioning by a tenant bucket (hash of `tenant_id`, 16–64 buckets sized so no bucket exceeds roughly 1 M vectors). Very large tenants are promoted to their own bucket, and at §13.6.6 step 2 to their own schema | Two effects. First, isolation: a shared HNSW index searched with a post-filter can leak nothing by itself, but it forces over-fetching and its recall degrades as the filter becomes selective — a small tenant searching a shared index containing a large tenant's 5 M vectors gets poor recall for its own 800. Second, blast radius: an index rebuild for one tenant does not stall everyone |
| **Per language (or language family)** | A `language` column in the index's leading position for filtered scans, and separate buckets where a tenant's corpus is genuinely multilingual at scale | With a multilingual embedding model, cross-language retrieval is a *feature* (a Swahili question retrieving an English article is often correct, given T1 English knowledge bases and T1 Swahili text comprehension per §0.9). So language is a *filter with a default*, not a hard partition: the default is "this language plus the KB's default language", overridable per knowledge base. Hard-separating by language would break the single most valuable retrieval path in an African deployment |

Retrieval always carries `tenant_id`, `organization_id`, `knowledge_base_id`, `model_version` and a language set as filters, plus the article's publication state, so an unpublished draft can never be cited to a customer.

### 13.9.3 pgvector index choice and its trade-offs

| | **HNSW** (chosen) | IVFFlat (rejected as default) | Exact scan (used deliberately in two places) |
|---|---|---|---|
| Recall at practical settings | High; tunable with `ef_search` at query time without a rebuild | Lower for the same latency; sensitive to list count and to data drift | 100% |
| Build cost | Higher — the practical constraint on re-embedding windows | Lower | None |
| Memory | Graph must be largely resident for good latency; this is the real cost driver and the trigger for Qdrant | Lower | None |
| Insert behaviour | Incremental inserts are supported and cheap enough; no retraining | Requires a representative training set; degrades as the distribution shifts, needing periodic rebuilds | — |
| Filtered search | The weak point. Pre-0.8 pgvector over-fetches then filters and can under-return; 0.8's iterative index scan largely fixes this and is why the tenant-bucket partitioning above matters less than it used to — but partitioning is still the safer primary control | Same weakness, worse | Perfect |
| Verdict | **Default.** `halfvec` storage (16-bit) for a 2× memory saving at negligible recall cost on 1024-dimension models, with cosine distance on normalised vectors | Only for a corpus that is large, static and rebuilt on a schedule — which describes none of ours | Used for (a) buckets under ~5,000 vectors, where an exact scan beats an index on both latency and recall, and (b) evaluation runs, where ground-truth recall must be measured against exact results |

The declared operating point: p95 retrieval < 250 ms including rerank (§0.11 `svc-rag`), with recall@10 ≥ 0.95 measured against exact search on the golden dataset per language. Recall is a monitored metric with an alert, not a launch-day measurement — it degrades as a corpus grows, and the alert is the trigger for the Qdrant promotion in §0.3.

**The promotion trigger, stated numerically.** Move to Qdrant when any of: total resident vectors in a cell exceed ~25 M; HNSW graph memory exceeds ~40% of the Postgres host's RAM; p95 retrieval exceeds 250 ms at target recall; or a per-tenant index rebuild cannot complete inside its maintenance window. The `VectorStore` port makes this a contained swap, and the chunk/embedding entities are storage-agnostic by design — which is exactly why `embedding` carries `dimensions`, `metric` and `normalised` as data rather than as an assumption.

### 13.9.4 Re-embedding on model change

This is an operational problem, not a schema problem, and it is the one that bites hardest in practice: a provider deprecates a model with 90 days' notice, and the platform holds tens of millions of vectors computed with it.

| Stage | Action | Invariant maintained |
|---|---|---|
| **1. Register** | The new model is added to `embedding_model` in state `migrating`, with its dimensions, metric and permitted jurisdictions | Nothing reads it yet |
| **2. Evaluate** | An `evaluation_suite` runs retrieval quality for the new model against the golden dataset **per language**, comparing recall@k, citation validity and end-to-end answer quality. A model that is better in English and worse in Swahili is not an upgrade for this platform | Promotion is gated on evidence (§0.10 rule 8's discipline applied to embeddings) |
| **3. Dual-populate** | A backfill job embeds every live chunk under the new model version into the new partition, at a throttled rate with a per-tenant concurrency cap. Chunks whose `content_hash` is unchanged and which already have a vector for this model version are skipped | Reads continue against the old model version throughout. No downtime, no degraded retrieval |
| **4. Shadow-read** | Retrieval runs against both versions for a sampled percentage of live traffic; the divergence is recorded in `retrieval_event` and reviewed | A regression is detected on live traffic before cutover, not after |
| **5. Cut over** | `knowledge_base.active_embedding_model_id` is flipped, per knowledge base, per tenant — a pointer change, staged by cohort | Rollback is the reverse pointer flip, instant, with the old vectors still present |
| **6. Retire** | After a hold period (default 30 days) the old model's partition is dropped and the model row moves to `deprecated` | Storage is reclaimed only after rollback is no longer plausible |

Two hard rules. **A vector is never queried against a model version other than the one that produced it** — enforced by the partition boundary, so the failure mode is "no results" rather than "wrong results". And **a hard-localisation cell re-embeds in-cell with a self-hosted model**; it does not receive vectors computed elsewhere, because the text had to be sent somewhere to produce them.

### 13.9.5 The residency consequence: embeddings are personal data

Stated plainly because it is the point most often missed in RAG designs: **an embedding of text containing personal data is personal data.** It is derived from the personal data, it is specific to it, and modern inversion techniques recover recognisable content from vectors. This has four consequences that are not negotiable.

| Consequence | Design |
|---|---|
| Embeddings cannot cross a hard-localisation boundary | An `embedding` row carries `jurisdiction`. Cross-cell replication of embeddings is blocked at the storage layer, not warned about. Rwanda Art. 50, Zambia s.70(1) and Ethiopia 1321/2024 apply to the vector exactly as they apply to the transcript |
| **Computing** an embedding is processing | Zambia s.70(1) covers processing, not merely storage. Sending Zambian personal data to a US embedding API is therefore a violation even if the vector is stored in Lusaka. Hard-localisation cells use a self-hosted multilingual embedding model in-cell, and `embedding_model.permitted_jurisdictions` makes a vendor API unselectable for those tenants |
| Embeddings are in scope for erasure | An erasure request destroys the chunk and its vectors across every model version. Because a vector cannot be partially redacted, the only workable rule is the one Part VI §6.9.5 already states: **unredacted text is never embedded** (§13.11) |
| Embeddings of *conversation* content are the exposure, not knowledge articles | A knowledge article is the tenant's own published content and carries low personal-data risk. Conversation and ticket embeddings used for dedup and related-case linking are derived from customer content and carry the full risk. They are therefore bounded to a 90-day rolling window, computed on redacted text only, and are the first thing dropped when a tenant's residency posture tightens |

---
## 13.10 Retention and the jurisdiction matrix

### 13.10.1 The design

Retention is resolved as a **four-dimensional lookup**: tenant × jurisdiction × data class × field group. It is data (`retention_policy`, `jurisdiction_policy`), not a setting and not a document.

```
   INPUTS                                RESOLUTION                        OUTPUT
 ┌──────────────────┐
 │ data class of    │──┐
 │ the field group  │  │
 └──────────────────┘  │    ┌──────────────────────────────────┐
 ┌──────────────────┐  ├───►│  effective_period =              │   ┌─────────────────┐
 │ jurisdiction     │──┤    │    max( platform data-class floor│──►│ scheduled action│
 │ (from tenant,    │  │    │       , jurisdiction floor       │   │ + due date      │
 │  org, customer   │  │    │       , contractual floor        │   │ + action type   │
 │  residence,      │  │    │       , tenant configured        │   │ + evidence      │
 │  channel)        │  │    │       )                          │   └─────────────────┘
 └──────────────────┘  │    │  capped by hard localisation     │
 ┌──────────────────┐  │    │  overridden by legal_hold        │
 │ tenant policy +  │──┤    │  reduced by minimisation ONLY    │
 │ contract         │  │    │    where no floor applies        │
 └──────────────────┘  │    └──────────────────────────────────┘
 ┌──────────────────┐  │
 │ regulatory flags │──┘         Action ∈ { delete, anonymise,
 │ on the record    │                       crypto_shred,
 └──────────────────┘                       archive_then_delete }
```

**Conflict resolution, in four rules:**

1. **The strictest retention floor wins over minimisation.** If PCI Req. 10 requires a log for a year and minimisation argues for 90 days, the log is kept for a year. Minimisation is a *ceiling* on data with no floor, never an override of a statutory floor.
2. **Legal hold overrides deletion, always, and is itself bounded and audited.** A hold has a documented basis, a matter reference, an owner and an expiry; an indefinite hold with no basis is a compliance failure in the other direction.
3. **Hard localisation is a cap on *place*, not on *time*.** It never shortens or lengthens retention; it constrains where the data may be while retained, and it blocks the archive tier from using an out-of-jurisdiction bucket.
4. **Retention is applied at field-group grain, not row grain.** This is the only workable answer and it is designed in from the first migration. A gambling tenant's case in a POPIA jurisdiction with a card-dispute element has a 24-month regulated floor, a 12-month log floor and a 90-day minimisation ceiling applying to *different fields of the same ticket*. Deleting the row would breach MGA Art. 19; keeping the free-text description for two years would breach minimisation.

### 13.10.2 The worked matrix

Periods are the platform defaults; a tenant may lengthen within legality and may not shorten below a floor. "Driver" names the instrument that sets the floor.

| Data class / field group | POPIA / GDPR / NDPA minimisation | PCI DSS Req. 10 (≥ 1 yr, 3 mo searchable) | MGA Art. 19 (≥ 2 calendar yr) | Tax / accounting | Contractual | **Resulting rule** | Action at expiry |
|---|---|---|---|---|---|---|---|
| **Call recordings (audio)** | Pressure to minimise; consent-dependent in two-party-consent jurisdictions | Recording is *out* of scope only if masking works; a contaminated recording becomes cardholder data and inherits Req. 3 | Applies to gambling tenants' player interactions | — | Buyers commonly demand 6–24 mo | **12 months default**; 3 months for tenants with no regulatory driver; **24 months** where a gambling licence applies; contaminated recordings deleted or scrubbed immediately, never retained | `delete` from R2 with a deletion certificate; object-lock released first |
| **Transcripts (canonical document)** | Same pressure; a transcript is more searchable and therefore more sensitive than the audio | Same inheritance | Applies — a transcript is the practical form of the "detailed audit trail" | — | Often longer than audio, because it is cheap | **24 months** default (it is 1/2000th the size of the audio, so minimisation, not cost, is the constraint); **12 months** where no regulatory driver and the tenant elects | `delete`; or `anonymise` (entity redaction) where the tenant needs the text for model training under a separate basis |
| **Transcript segments (Postgres index)** | — | — | — | — | — | **90 days hot**, then dropped; the document in R2 is the record | `delete` (partition drop) |
| **Derived summaries, next-best-action, sentiment, AI notes** | Strong minimisation argument: they are re-derivable and rarely re-read | Inherits PAN scope if the source did | Where they form part of the interaction trail, yes | — | — | **`R-DERIVED`: retained only while the source artefact is retained, capped at 90 days unless attached to a ticket** — a summary in a ticket note follows the ticket | `delete` |
| **Embeddings** | Personal data; minimisation applies; cannot be partially redacted | Inherits — an embedding of unredacted PAN text is cardholder data, which is why it is never created | Not independently | — | — | **KB embeddings: life of the article version. Conversation/ticket embeddings: 90-day rolling window.** Destroyed with the chunk, and with the source on erasure | `delete` (vector row + index entry) |
| **Messages (digital content)** | Free text is the highest minimisation exposure | — | Yes for gambling tenants | — | 12–24 mo typical | **24 months** default; free-text bodies with no regulatory driver `R-MIN` at **90 days** with metadata retained; regulated tenants 24 months in full | `anonymise` body, retain envelope; or `delete` |
| **Tickets / cases** | Field-group split is essential | Audit events on the ticket carry the log floor | Timeline, notes, RG marker evidence, SLA instances: 24 months | Financial-impact fields feed accounting | Commonly 24–36 mo | **Structural and outcome fields 24 months; free-text description and notes `R-MIN` 90 days where unregulated; `financial_impact_*` 7 years; `regulatory_flags` and their evidence 24 months minimum** | Per field group: `delete`, `anonymise`, or retain |
| **Audit events** | Minimisation does not reach a legally-required log | **≥ 12 months, ≥ 3 months immediately searchable** — the binding floor | 24 months where the subject is regulated-flagged | — | SOC 2-style asks push to 12 mo+ | **12 months floor; 3 months hot in Postgres, 9 months warm in R2 with an indexed manifest; 24 months where regulated-flagged; 7 years for privilege changes, exports, DSAR actions and deletion certificates** | `archive_then_delete` |
| **PII fields on any entity** (name, MSISDN, email, address, national ID, DOB) | The core of minimisation; special-category fields (P3) have the shortest ceilings | — | Identity data supports the interaction trail | — | — | **Retained while the relationship is active plus 24 months; P3 fields (vulnerability, RG status, health) 12 months unless a regulatory floor applies, and never retained on a closed case with no flag.** Values are envelope-encrypted with a per-customer key | `crypto_shred` (destroy the per-customer key) as the primary mechanism; `delete` as the secondary |
| **Payment data (P4)** | — | Never retained. Authentication data must not be retained post-authorisation | — | Transaction *reference* is an accounting record | — | **Never persisted in the clear anywhere. Only a processor token, a masked last-four, an amount and a timestamp.** A detected PAN in any artefact is a P1 incident | N/A — nothing to expire |
| **Billing records: `usage_record`, `resolution_record`, `invoice`, `subscription`** | Cannot be minimised below the tax floor | — | — | **Typically 5–7 years across the jurisdictions in scope; 7 years adopted as the platform floor** | Buyers dispute invoices for months | **7 years.** Raw `usage_record` detail 25 months, then aggregate-only; `resolution_record` and `invoice` 7 years in full because they are the contested evidence | `delete` after 7 years |
| **QA evidence and evaluations** | Advisory AI scores minimise fast; consequential evaluations do not | — | Compliance checks: **≥ 2 calendar years** | — | Employment-law retention varies | **Consequential evaluations, answers, evidence and appeals: 24 months (appeals 7 years, because they have employment consequences). Advisory AI scores: 180 days.** Evidence spans reference the underlying artefact and expire with it or at their own floor, whichever is later | `delete`; evidence referencing a deleted artefact is deleted with it |
| **Agent-state data, adherence, schedules** | Employee personal data; minimisation applies but WFM needs history | — | — | Payroll-relevant records follow the tax floor | — | **25 months** (two years plus a month, so that annual seasonality has two full comparable cycles); payroll-relevant leave and overtime records 7 years; adherence exception decisions 24 months | `anonymise` to a pseudonymous agent key at 25 months, retaining the timeline shape for forecasting without the individual |
| **Gamification ledger** | — | — | — | Reward redemptions are financial | — | **13 months** for points entries; reward redemptions 7 years | `delete` / retain |
| **Event log (JetStream)** | The strongest minimisation lever available, because it is pure transport | — | — | — | — | **7 days** for content-free streams; **24 hours** for content-bearing streams | Stream age expiry |
| **Backups** | Cannot be selectively edited | — | — | — | RPO/RTO drive the window | **35 days PITR**, then expiry. Erasure is reconciled by tombstone replay after any restore (§13.12.6) | Automatic expiry |
| **Consent and suppression records** | Retaining the *proof* of a basis is itself a legitimate purpose | — | Self-exclusion records: duration of the agreement and thereafter as necessary | — | — | **Consent records: 24 months after the basis ends. Suppression entries: indefinite** — they exist to honour the subject's own refusal | Consent `delete`; suppression never |
| **AI disclosure records** | Cannot be minimised below the enforcement risk | — | — | — | — | **24 months** minimum (Art. 50 penalty exposure to €15 m / 3%); survives deletion of the conversation it describes | `delete` |
| **DTMF masking-window log** | — | **≥ 12 months** (in-scope system log) | — | — | Auditor evidence | **12 months**, hash-chained | `archive_then_delete` |

### 13.10.3 Field-group retention rather than row deletion

A row is not the unit of retention. Each entity declares field groups, and each group carries its own class:

| Example entity | Field group | Class | Rationale |
|---|---|---|---|
| `ticket` | `identity` (customer refs, requester, affected party) | Follows the customer's PII class; `crypto_shred` on erasure | The link, not the case, is the personal data |
| | `structure` (status, queue, priority, category, timestamps, counts) | `R-OP` 24 mo, then anonymised and retained indefinitely as a fact | Operational analytics must survive erasure, and anonymised counts are not personal data |
| | `content` (subject, description, notes) | `R-MIN` 90 d unregulated / `R-REG-24M` regulated | The highest-exposure, lowest-reuse group |
| | `financial` (`financial_impact_*`, resolution links) | `R-FIN-7Y` | Accounting and dispute |
| | `regulatory` (flags, RG evidence, complaint stage, consent basis) | `R-REG-24M` minimum | The floor that forbids row deletion |
| `customer` | `identifiers` | Crypto-shredded on erasure | |
| | `behavioural` (segments, counts, risk indicators) | Anonymised, retained | |
| `call` | `cdr` (duration, carrier, cost, cause) | `R-REG-24M` / `R-FIN-7Y` | Billing evidence and carrier dispute |
| | `parties` (from/to hashes) | Crypto-shredded on erasure | |

The practical consequence: an erasure request on a customer with an open regulated case does not delete the case. It destroys the identity linkage, retains the structural and regulatory groups, records the action, and leaves an auditable statement of what was retained and under which legal basis — which is exactly what the regimes in scope contemplate.

### 13.10.4 Crypto-shredding

Every customer has a data-encryption key, wrapped by a per-tenant key-encryption key held in OpenBao. All P2/P3 field values that identify the customer, all recording objects and all transcript objects are encrypted with the customer's DEK under envelope encryption.

| Property | Consequence |
|---|---|
| Erasure destroys the DEK | Every ciphertext everywhere — Postgres, R2, archived Parquet, **and every backup taken before the request** — becomes unrecoverable in one operation |
| Backups need no editing | This is the mechanism's decisive advantage. A backup is immutable; the key is not |
| Non-identifying data survives | Structural, regulatory and financial groups are not encrypted under the customer DEK, so the retention floors are honoured |
| It has real limits, stated | Crypto-shredding does not remove a row, so a store that leaks the *existence* of a record still leaks it. It does nothing for data that was never encrypted under that key — which is why the classification and tagging in §13.11 must be complete, and why `delete` remains the action for anything outside the envelope |
| Key destruction is itself evidenced | A destruction record with the key id, the request reference, the actor and the time, retained 7 years. The key is destroyed in the key store's audit log, not merely dereferenced |

### 13.10.5 Anonymisation versus deletion

| | Anonymisation | Deletion |
|---|---|---|
| What it is | Irreversible removal of the link between the data and an identifiable person, such that re-identification is not reasonably possible — including by combination with other data the platform holds | Removal of the data |
| When it is chosen | Where an aggregate, a count, a forecast input or a financial total must survive. Interaction facts, interval actuals, agent-state shape, invoice totals | Where the data has no surviving purpose, or where the subject's request and the absence of a floor both point to removal |
| How it is done | Replace direct identifiers with a per-tenant salted, **non-reversible** token (the salt is destroyed, distinguishing this from the pseudonymisation used operationally); generalise quasi-identifiers (exact timestamp → interval; exact age → band; free text → dropped, never "scrubbed"); enforce a k-anonymity threshold on any exported cohort, suppressing cells below it | Row removal, partition drop, object delete, vector delete, key destruction |
| The trap | Pseudonymisation is *not* anonymisation. A hashed MSISDN is still personal data, because the same input yields the same hash and the platform holds the mapping. Calling it anonymised is the most common compliance error in this area, and it is the one a regulator tests first | Deleting a row that a regulatory floor requires is equally a violation, in the other direction |
| Where declared | `retention_policy.action` is one of `delete`, `anonymise`, `crypto_shred`, `archive_then_delete`, and the choice is per field group, recorded, and evidenced on execution | Same |

---

## 13.11 PII classification and the derived-artefact problem

### 13.11.1 The classification scheme

Five levels, mapped onto the `P0`–`P4` PII classes already in use so that one field carries one pair of labels and not two competing vocabularies.

| Class | PII class | Definition | Examples | Storage rule | Access rule |
|---|---|---|---|---|---|
| **Public** | `P0` | Disclosable without harm | Business hours, published KB articles, queue names, tier registry, plan codes | No special handling | Any authenticated principal in the tenant; public KB is unauthenticated |
| **Internal** | `P0` | Operational data with no personal content | Queue depth, routing rule bodies, forecast parameters, config versions, aggregate metrics | Tenant-scoped | Role-gated |
| **Confidential** | `P1`–`P2` | Identifying or contact data, and pseudonymous identifiers | Customer name, MSISDN, email, address, agent employee reference, customer id, conversation content, ticket text | Envelope-encrypted at rest under the customer or tenant DEK for direct identifiers; tenant- and organisation-scoped; masked by default in UI and logs | Role- and purpose-gated; access to another agent's evaluations or another organisation's data is denied at the service boundary and by RLS |
| **Restricted** | `P3` | Special-category and regulated-sensitive | Health references, vulnerability assessments, responsible-gambling status and markers of harm, self-exclusion, biometric voiceprints, criminal or AML/fraud allegations, national identity numbers | Envelope-encrypted; field-level permission required; every read is an audited access event with a purpose code; excluded from exports unless explicitly and separately authorised; **never** sent to a model outside the jurisdiction's allow-list | Named-role-gated, purpose-coded, audited on read as well as write |
| **Regulated-payment** | `P4` | Cardholder data and sensitive authentication data | PAN, CVV, PIN, expiry, track data, and any of these in *any* representation — spoken, transcribed, summarised, embedded, indexed, logged | **Never persisted in the clear, anywhere, in any store, including logs, traces, event payloads, prompt caches and error reports.** Only a processor token, a masked last-four, an amount and a timestamp | No human or machine read path exists to a cleartext PAN inside the platform. Detection of one is a P1 incident with a defined response |

### 13.11.2 The tagging mechanism

Classification is not documentation; it is machine-readable metadata that drives behaviour.

| Layer | Mechanism | Enforced by |
|---|---|---|
| **Contract** | Every field in every JSON Schema and OpenAPI document in `packages/contracts` carries a classification extension: PII class, retention class, field group, and flags for exportability, loggability and model-eligibility. This is the single source of truth and it generates the rest | A CI check that fails the build if any field in any contract lacks a classification. An unclassified field cannot ship — this is the same discipline as §0.13 item 8 |
| **Schema** | The generated migration applies a column comment carrying the classification, and the field-group mapping is registered in `svc-compliance` | Catalogue introspection test: every column in every domain table resolves to a classification |
| **Runtime — logging** | The structured logger consults the generated classification map and refuses to emit `P2`+ values; `P4` patterns are additionally blocked by a detector on the log path, because the most common leak is a field nobody classified | A test that drives every API surface and asserts no `P2`+ value appears in any log line, trace attribute or error report |
| **Runtime — egress** | `svc-integration` applies the same map to outbound webhook and integration payloads, plus a detector as defence in depth. A tenant cannot configure an integration that exfiltrates a restricted field | Contract test per connector |
| **Runtime — model calls** | `gw-llm` refuses to forward a `P3` or `P4` field to any model, and refuses any model outside the tenant's jurisdiction allow-list for `P2` | Zero jurisdiction-policy violations (§0.11) |
| **Runtime — analytics** | `job-ingest` drops or hashes per the map before insert. ClickHouse holds no direct identifiers (§13.8.2) | The reconciliation and DSAR completeness tests |
| **Custom fields** | `custom_field_definition` carries `pii_class` and `retention_class` as required attributes. A tenant defining a field must classify it; the admin UI does not offer an unclassified option | Validation at definition time |
| **Free text** | Cannot be classified field-by-field, so it is classified at its maximum: any free-text field is treated as at least Confidential and is scanned by `svc-guardrail` on every write path | `svc-guardrail` inline validation on write, not only on AI paths |

### 13.11.3 The derived-artefact problem

The load-bearing point of this section, and the one most likely to be got wrong. Restating the research conclusion precisely: **if a spoken card number in a recording is stored cardholder data, then so is that number in an ASR transcript, in an LLM summary, in a QA sample, in a search index and in a vector embedding.** The same logic applies with equal force to `P3` data — a vulnerability disclosure in a call is special-category data in every derivative of that call.

The consequence is that **classification propagates along the artefact graph**, and the graph must be materialised at write time because it cannot be reconstructed afterwards.

```
                        ┌─────────────────────┐
                        │   AUDIO (per leg)   │  P4 risk at source
                        └──────────┬──────────┘
        redact at the tap ─────────┤ masked window byte ranges suppressed;
                                   │ original never written
                                   ▼
                        ┌─────────────────────┐
                        │ streaming transcript│──► LLM context ──► prompt cache
                        └──────────┬──────────┘     (redacted only; cache key
        detect pre-persist ────────┤                 computed on redacted text)
                                   ▼
                        ┌─────────────────────┐
                        │  batch transcript   │  second pass with masked-window
                        │  (the record)       │  ranges as ground truth
                        └───┬───┬───┬───┬─────┘
                            │   │   │   │
      ┌─────────────────────┘   │   │   └────────────────────────┐
      ▼                         ▼   ▼                            ▼
┌───────────┐         ┌──────────────┐  ┌──────────────┐  ┌─────────────┐
│ AI summary│         │  QA evidence │  │ search index │  │  embedding  │
│ + NBA     │         │  span/sample │  │  (Typesense) │  │  (pgvector) │
└─────┬─────┘         └──────┬───────┘  └──────┬───────┘  └──────┬──────┘
      │                      │                 │                 │
      ▼                      ▼                 ▼                 ▼
┌───────────┐         ┌──────────────┐  ┌──────────────┐  ┌─────────────┐
│ticket note│         │ coaching     │  │ analytics    │  │ related-case│
│/ field    │         │ evidence     │  │ (ClickHouse) │  │ suggestions │
└─────┬─────┘         └──────────────┘  └──────────────┘  └─────────────┘
      ▼
┌───────────┐  ┌──────────────┐  ┌──────────────┐
│ export /  │  │  webhook     │  │  notification│
│ report    │  │  payload     │  │  body        │
└───────────┘  └──────────────┘  └──────────────┘

  EVERY EDGE IS RECORDED IN artefact_lineage AT WRITE TIME.
  Nodes: {type, id, source_edge, redaction_state, classification}
```

### 13.11.4 Pre-persistence detection and redaction, per artefact

The rule is uniform: **detect and redact before the artefact is persisted, before it is transmitted, and before it is used as input to anything else.** Never as a cleanup pass, because a cleanup pass means the unredacted form existed in a durable store, in a WAL segment, in a replica and in a backup.

| Artefact | Detection point | Mechanism |
|---|---|---|
| Audio per channel | At the media tap, before any write | Masked-window byte ranges suppressed and replaced with comfort tone; the original is never written to disk. Channel separation means the customer's audio during a payment window is not routed to the recorder at all |
| Streaming transcript partials | Before the segment is persisted **and before it reaches `gw-llm`** | `svc-guardrail` PAN/CVV/PIN detection (Luhn-validated, context-aware) plus named-entity and identifier detection; spans replaced with typed placeholders |
| Batch transcript | Before persistence | Same detector plus a second pass using the masking-window ranges as ground truth |
| LLM prompt and completion | Pre-call and post-generation | Redacted input only; the prompt-cache key is computed on redacted content, because a cached prompt containing a PAN is a persistent breach. Completions re-scanned as defence in depth |
| AI summaries, NBA, assist suggestions | On generation | Generated from redacted sources, so they cannot contain what was never present; output re-scanned |
| Ticket fields, comments, custom fields | On write, on every path | Inline validation on the human write path too — an agent pasting a card number into a note is the most common real-world leak, and it does not go through any AI path |
| Search documents (Typesense) | On index | Indexed from redacted artefacts only. The search index is a full-text copy of the most sensitive content in the platform and is treated as such |
| Embeddings | Before embedding | **Unredacted text is never embedded.** A vector cannot be partially redacted, so there is no remediation short of deletion |
| QA samples, calibration sets, coaching evidence | On sample creation | Samples reference redacted artefacts by id. QA has no privileged unredacted view — the evaluator sees what the platform stored |
| Golden datasets and eval fixtures | On curation | De-identified with a recorded method and a consent basis; `golden_dataset.deidentification_method` is a required field |
| Analytics rows | On ingestion | `job-ingest` drops or hashes per the classification map; no direct identifiers reach ClickHouse |
| Exports, reports, webhooks, integration payloads, notifications | On egress | Same detector plus the classification map; a redaction profile is recorded on `export_job` |
| Logs, traces, error reports | On emit | Classification-aware logger plus a detector on the log path |
| Event payloads | On outbox write | An event carrying customer content is subject to the same redaction as its source artefact (§0.7). Content-bearing streams additionally carry a 24-hour age limit |

### 13.11.5 The fan-out propagation guarantee

Two guarantees, one forward and one backward.

**Forward guarantee — nothing unredacted is ever derived.** Every derivation reads a redacted source. This is enforced structurally: the artefact-creation APIs accept a *reference* to a persisted artefact, never raw content, and a persisted artefact is redacted by definition of the write path. A derivation cannot obtain unredacted content because none exists to obtain.

**Backward guarantee — retro-redaction reaches everything.** A discovered leak, a DSAR, a late detection or a legal-hold release triggers a propagation job that walks `artefact_lineage` from the source node to every descendant and applies the action. Its properties:

| Property | Design |
|---|---|
| Completeness | The walk is over a materialised graph, so completeness is provable by comparing the visited set against the descendant set. A node with no lineage edge is a defect, detected by a nightly orphan check (§13.16) |
| Per-node action | Redact in place where the artefact is span-addressable (transcript segment, ticket field, message part); **delete and re-derive** where it is not (summary, search document, embedding, analytics row); suppress and re-issue where it has left the platform (export, webhook — with a notification obligation) |
| Idempotency | Every node action is keyed on `(node_id, redaction_request_id)`, so a retry is safe and a partially-completed walk resumes |
| Evidence | `akili.compliance.retention.enforced` per artefact, plus a per-request completion certificate listing every node visited, its action and its verification |
| Bound | The whole walk completes within 24 hours of the compliance decision, matching the `svc-compliance` SLO. Nodes that cannot be reached (an export already delivered to a third party) are enumerated as residual risk with a named owner, not silently omitted |
| Verification | A synthetic test runs continuously: a canary token is injected into a test call's audio, and the test asserts the token appears in no recording, transcript, summary, ticket, QA sample, search index, embedding, analytics row, log line, trace or event payload. Failure suspends the affected path. This is the same posture as the hourly masked-flow test in Part VI §6.9.4 — the only acceptable evidence is a passing test, running now |

---
## 13.12 Data subject rights

`svc-compliance` owns fulfilment. It does not hold the data; it orchestrates the owning services, each of which exposes a contract-defined DSAR interface (`enumerate`, `export`, `rectify`, `erase`, `restrict`) for the subjects it owns. A service that cannot answer "what do you hold about this subject" in one call is not DSAR-complete and does not pass its Definition of Done.

### 13.12.1 The five rights and their execution

| Right | Execution | The hard part |
|---|---|---|
| **Access** | Fan-out `enumerate` then `export` across every owning service; assemble a package containing profile, identities (with the link evidence and merge history), consents, conversations and messages, call metadata, transcripts, tickets and comments, recordings (as retrievable references or media, per tenant policy), AI sessions and disclosures, QA evaluations concerning them, campaign contact history, suppression status, and the categories of recipient | Enumerating *derived* artefacts. An access request covers the AI summary and the QA evidence span, not just the source. `artefact_lineage` is what makes this answerable |
| **Rectification** | The owning service applies the correction; the correction propagates to projections by event; derived artefacts whose content depended on the corrected value are marked for re-derivation | Historical immutability. A corrected name does not rewrite a two-year-old ticket's audit trail — the audit trail records what was believed then. The export states both |
| **Erasure** | Field-group evaluation against the retention matrix (§13.10), then per-store execution: crypto-shred the customer DEK, delete or anonymise per field group, delete vectors, delete objects, deactivate suppressed-but-retained identities, write the deletion certificate | Erasure is almost never total. The output is a *statement*: what was destroyed, what was anonymised, what was retained, under which floor, with which legal basis, for how long. A regime-compliant refusal in part is normal; a silent partial deletion is not |
| **Portability** | A structured, machine-readable export (JSON plus CSV per entity, media as files) of data the subject provided or that was observed in the course of providing the service, excluding derived inferences the platform is not obliged to port and excluding other subjects' data appearing in the same conversation | Multi-party content. A call transcript contains the agent's speech; a group chat contains third parties. The export redacts other subjects rather than refusing the request |
| **Objection / restriction** | A restriction marker on the customer and on the affected identities, which suppresses processing for the objected purpose — automated decision-making, profiling, AI handling, marketing — while leaving the data in place. `svc-ai-orchestrator` refuses to handle a restricted subject and routes to a human; `svc-campaign` suppresses; `svc-customer` stops segment evaluation | It must be enforced at the *decision* point, not filtered at the reporting point. A restriction that only hides a row from a dashboard is not a restriction |

### 13.12.2 Per-store execution

| Store | Access / portability | Erasure | Notes |
|---|---|---|---|
| **Postgres** | Enumerate by `customer_id` and by every linked identity hash, across owning services | Field-group action per §13.10.3: crypto-shred identifiers, anonymise structural groups, delete unregulated free text, retain regulatory groups. Executed in bounded batches with the partition set as the work unit | The straightforward case, and the only store where a point delete is cheap |
| **ClickHouse** | Query facts by `customer_key` resolved through `customer_alias_dim` | **The honest problem, and the honest answer.** ClickHouse does not do point deletes well: `ALTER TABLE … DELETE` is an asynchronous mutation that rewrites every affected part, and running one per DSAR at even a modest request rate would keep the cluster permanently rewriting parts. Three-part solution: **(1) ClickHouse holds no direct identifiers at all** (§13.8.2) — no name, no MSISDN, no email — so the facts are pseudonymous, not identifying, on their own; **(2) the link is key-dependent** — `customer_key` is an HMAC under the customer's key, so destroying the key on erasure makes the fact rows unlinkable to the person, which is the crypto-shredding argument applied to the warehouse; **(3) where an actual row removal is required** — a regulator's direction, or a jurisdiction that will not accept the crypto-shred argument — deletions are **batched into a scheduled monthly mutation window** partition by partition, with a lightweight-delete mask providing immediate query-time exclusion in the interim. The tenant's DPA states which of (2) or (3) applies | Do not pretend point deletes are viable. Design the store so they are rarely needed, and batch them when they are |
| **R2 / in-country S3** | Prefix listing under `cell/tenant/organization/…` plus the object references held in Postgres | Object delete by key, or key destruction where the object is envelope-encrypted under the customer DEK. Object-lock must be released first, which requires the retention floor to have expired — a locked object cannot be deleted, and that is the point of the lock | The key convention is what makes both the enumeration and the deletion a prefix operation rather than a scan |
| **pgvector** | Enumerate vectors via `chunk → source_id` | Delete the chunk and every vector across every model-version partition, then confirm the index no longer returns them (an index entry surviving its row is the failure mode) | A vector cannot be redacted. Deletion is the only action |
| **Typesense** | Search by tenant-scoped filter on subject references | Document delete by id; the index is fully rebuildable from Postgres, so a rebuild is the backstop | Cheap to erase, easy to forget — it is the single most commonly missed store in DSAR designs |
| **Valkey** | Nothing durable to enumerate | Nothing to erase — keys expire in seconds to hours. Any DSAR-relevant key is invalidated by the erasure event | Stated explicitly so nobody has to wonder |
| **JetStream** | Not exported (it is transport, not a record) | **Not point-deleted.** Content-bearing streams carry a 24-hour maximum age and content-free streams 7 days, so the erasure obligation is satisfied by expiry within the DSAR window. Where a stream must be replayable for longer, its payloads carry references rather than content | This is a design choice made *for* this reason: a long-retention content-bearing event log is a DSAR liability with no compensating benefit |
| **Backups (Postgres, ClickHouse, object versions)** | Not exported | **Not edited.** Backups are immutable by design and a selectively-edited backup is not a backup. Three compensating controls: crypto-shredding makes pre-request backups useless for the identifiers; the PITR window is bounded at 35 days so the exposure closes; and every restore runs a mandatory **tombstone replay** step that re-applies the erasure register before the restored system accepts traffic. The restore runbook cannot be completed without it | Stated in the DPA. Claiming backups are edited would be false, and the tombstone replay is the industry-standard answer |
| **Langfuse traces / SigNoz** | Enumerable by trace attributes | Trace retention is 30 days and traces carry no `P2`+ content by construction (§13.11.2); erasure is by expiry | |
| **Exports already delivered, third-party integrations** | Enumerated from `export_job` and `integration_connection` | Cannot be recalled. Enumerated in the response as recipients, with a downstream notification where the contract requires it | Honesty here is a legal requirement, not a courtesy |

### 13.12.3 The DSAR fulfilment design

```
 request arrives (portal | email | agent | API | regulator)
        │
        ▼
 ┌─────────────────────┐   identity verification — proportionate to risk;
 │ dsar_request created│   an erasure request needs stronger proof than an
 │ state = received    │   access request, and a request from an unverified
 └──────────┬──────────┘   channel is not actioned
            ▼
 ┌─────────────────────┐   resolve the subject across the identity graph:
 │ scope resolution    │   every customer_identity, every merged profile,
 │ state = verified    │   every alias. Under-scoping is the commonest failure
 └──────────┬──────────┘
            ▼
 ┌─────────────────────┐   jurisdiction_policy.dsar_days sets due_at;
 │ jurisdiction + floor│   retention_policy sets what may be erased and what
 │ evaluation          │   must be retained; legal_hold blocks erasure entirely
 └──────────┬──────────┘
            ▼
 ┌─────────────────────────────────────────────────────────────┐
 │ fan-out to every owning service + every store               │
 │ store_execution[] : one row per store, per action, with      │
 │ counts, completion time and an evidence reference            │
 └──────────┬──────────────────────────────────────────────────┘
            ▼
 ┌─────────────────────┐   completeness check: every store reported; every
 │ verification        │   lineage descendant visited; residual items named;
 │                     │   a re-query returns nothing that should be gone
 └──────────┬──────────┘
            ▼
 ┌─────────────────────┐   package to R2, encrypted, single-use signed URL,
 │ deliver + certify   │   expiring; or the erasure statement; plus the
 │ state = fulfilled   │   deletion certificate. Retained 7 years as proof
 └─────────────────────┘
```

### 13.12.4 SLA

| Stage | Target | Driver |
|---|---|---|
| Acknowledge receipt | **72 hours** | Universal good practice; several regimes in scope expect prompt acknowledgement |
| Verify identity | 5 days, with one clarification round permitted | Proportionality |
| Complete access / portability | **21 days internal target**, statutory maximum being the shorter of the jurisdiction's limit (commonly 30 days; Kenya 30; GDPR/POPIA one month extendable) and any contractual commitment | 21 days leaves a 9-day buffer for the extension nobody wants to request |
| Execute erasure decision | **Decision within 21 days; execution across all stores within 30 days**, with derived-artefact propagation completing **within 24 hours of the decision** | The 24-hour figure is `svc-compliance`'s own SLO (§0.11) |
| ClickHouse mutation window (where actual removal applies) | Next scheduled window, at most 30 days, with query-time exclusion immediate | The batching compromise, disclosed in the DPA |
| Backup exposure closes | ≤ 35 days (PITR window) | Bounded by design |
| Deliver refusal or partial refusal | Same clock as fulfilment, with the basis stated | A refusal is a fulfilment |

Every stage transition is an audit event. A DSAR approaching its due date raises an alert at 50% and pages at 80% of the clock — because a missed DSAR deadline is itself a reportable failure in several of the regimes in scope.

### 13.12.5 Proving nothing is missed

Three mechanisms, because a DSAR completeness claim based on developer memory is worthless.

1. **Registry-driven fan-out.** The set of stores and services to be contacted is generated from the contract classification registry, not hand-maintained. A new service with a subject-bearing table appears in the fan-out automatically, and a service that does not implement the DSAR interface fails CI.
2. **The seeded-subject test.** A synthetic subject is seeded into every table, every object prefix, every index and every fact table by the integration fixture. A DSAR access request must return a reference to every seeded artefact; an erasure request must leave none. The test enumerates from the catalogue, so adding a table without adding it to the fixture fails the test rather than silently escaping the DSAR.
3. **The post-erasure sweep.** After execution, a scan re-queries every store for the subject's identifiers and keys. A non-zero result outside the declared retained set fails the request and raises an incident.

### 13.12.6 Tombstone replay

The erasure register is an append-only list of `(subject_key, action, field_groups, executed_at, request_id)`. It is retained for seven years and is deliberately **not** subject to erasure itself. Any restore — PITR, full restore, cell rebuild, staging refresh from production data — replays the register against the restored data before the system accepts traffic. The restore runbook has this as a gated step with sign-off; a restore that skips it is an incident, not a shortcut. This is also what makes staging refreshes lawful: production-derived staging data is restored, then tombstoned, then additionally pseudonymised.

---

## 13.13 Cross-cell data movement

### 13.13.1 The rule

**Customer data never replicates across a hard-localisation boundary. Full stop.** Not "is encrypted in transit", not "is transferred under SCCs", not "is aggregated first". For Rwanda (Art. 50), Zambia (s.70(1), which covers *processing*, not merely storage), Ethiopia (1321/2024), and Kenya if s.50 is exercised by instrument, the data stays in the cell. A jurisdiction with hard localisation gets a full cell or gets no service (§0.6), and the corollary at the data layer is that there is no code path capable of moving a domain row out of a cell.

For non-localised jurisdictions, cross-border transfer is permitted only on a documented basis — POPIA s.72's five bases, the NDPA's adequacy-or-approved-instrument test, Kenya's four bases, Egypt's PDPC approval, Morocco's CNDP prior authorisation — and the basis is recorded per tenant on `jurisdiction_policy` with the artefacts (SCCs, TIA, data-flow map) generated by `svc-compliance` as product features per D7.

### 13.13.2 What may and may not move

| Category | May it leave the cell? | Detail |
|---|---|---|
| Domain rows containing personal data (customer, conversation, message, ticket, call, transcript, QA, WFM) | **No** | No replication, no cross-cell read, no federated query, no "central reporting warehouse". There is no such warehouse |
| Recordings, transcripts, attachments, exports | **No** | Objects are written to the cell's bucket; the key convention includes the cell |
| Embeddings and vector indexes | **No** | Personal data (§13.9.5). Computing them elsewhere is itself prohibited in Zambia and Ethiopia |
| Event payloads on JetStream | **No** | JetStream accounts are per-cell. There is no cross-cell stream mirror for content-bearing subjects |
| Backups | **No** | Backups are written to the cell's own object storage, in-jurisdiction where localisation applies. Per-cell independence is a residency requirement, not just a blast-radius one |
| Configuration authored by the tenant (queues, SLA policies, prompts, scorecards) | **Only on explicit tenant-initiated export/import**, and only where it contains no personal data. A prompt containing a real customer example does not qualify and is blocked by the same detector as any other egress | Cross-cell configuration promotion is a deliberate product feature for multi-country tenants, gated on a content scan |
| Aggregate telemetry (§13.13.4) | **Yes**, within limits | Service SLIs, error budgets, infrastructure metrics, and billing unit counts |
| Global registry contents (§13.13.3) | **Yes** — this is the only always-replicated data | Deliberately minimal |
| Container images, Helm charts, migrations, contracts | **Yes** | Code and schema, not data. This is the CI/CD pipeline that §0.6 says cells share |

### 13.13.3 The global registry, deliberately minimal

The registry answers exactly one question — *which cell serves this tenant, and is that tenant entitled to service* — and it is designed so that its total compromise discloses nothing personal.

| Field | Purpose | Why it is safe to centralise |
|---|---|---|
| `tenant_id` | Routing key | An opaque ULID |
| Legal entity name, country of incorporation | Contract and cell assignment | Corporate registry information, not personal data |
| `cell_id`, cell endpoint, auth issuer URL | Where to send the tenant's traffic and where their Keycloak realm lives | Infrastructure metadata |
| `residency_region`, `jurisdiction_policy_id`, localisation class | Enforcing the residency rule at the edge, before a request enters a cell | Policy metadata |
| `state` (trial/active/suspended/terminating) | Service gating | — |
| `plan_code`, entitlement digest (a hash plus feature-flag set) | Capability gating without a call into the cell | No amounts, no usage, no customer counts |
| Break-glass administrative contact | Incident escalation | One named business contact, classified Confidential, minimised, and the only personal data in the registry — retained because a cell-down incident must be escalatable to a human |
| Aggregate health status per cell | Status page | — |

**Explicitly not in the registry:** any end-customer data; any agent or user record; any conversation, ticket, call or recording reference; any usage detail below the monthly aggregate; any credential; any configuration. It is a routing table with a contract attached.

### 13.13.4 Aggregate telemetry that is safe to centralise

| What | Grain | Safeguard |
|---|---|---|
| Service SLIs and error budgets | Per cell, per service, per minute | No tenant dimension. A cell-level availability figure discloses nothing about a tenant |
| Infrastructure metrics, logs and traces | Per cell; **traces and logs stay in-cell** and only aggregate metrics leave | Traces carry request context and can carry identifiers; they are not centralised. This is a deliberate constraint on the convenience of a single SigNoz |
| Billing unit counts | Per tenant, per metric, per month | Counts and rated amounts only. No `resolution_record` rows, no conversation references, no per-end-customer detail. The Resolution Ledger stays in-cell; **the invoice is assembled from monthly aggregates plus in-cell evidence pointers**, and a dispute is resolved by an in-cell evidence pull, not by a central copy |
| Capability probe results | Per language, per provider (the §0.9 quarterly re-validation) | Synthetic data only; no customer audio ever leaves a cell for a probe |
| Platform-wide product analytics | Per cell, per feature, per day, counts only | k-anonymity threshold with suppression of small cells, so a single-tenant cell's usage cannot be inferred |
| Security telemetry | Per cell, indicator-level | Indicators of compromise and rule hits, not payloads |

The uncomfortable consequence, accepted deliberately: **there is no single pane of glass containing every tenant's operational data, and there never will be.** Cross-cell product analytics are coarser than a single-region competitor's, and cross-cell customer support requires an in-cell session with an audited purpose code. That is the price of D4, and it is the thing being sold.

---
## 13.14 Migrations and schema evolution

### 13.14.1 Forward-only discipline

Migrations are forward-only. There is no `down` script, because a `down` script is a fiction: it is never tested against production data volumes, it cannot restore data a column drop destroyed, and its existence encourages the belief that a bad migration is reversible. Instead:

| Rule | Detail |
|---|---|
| One direction | Every migration moves forward. A mistake is corrected by a **compensating forward migration**, which is written, reviewed and tested like any other |
| Immutable once merged | A migration that has run in any environment is never edited. Editing it produces divergent schemas that the version table cannot detect |
| Ordered and hashed | Sequential identifiers plus a content hash recorded on application; a hash mismatch on startup halts the service rather than proceeding against an unknown schema |
| Per-service ownership | Migrations live in `infra/migrations/<service>` and run against that service's database or schema only. A migration touching two services' tables is rejected in review — it is DP1 violated in the most durable possible way |
| Data and schema separated | Schema changes are migrations. Data backfills are **jobs** with their own progress state, restartability, rate limits and observability. A backfill inside a migration blocks a deployment for hours and cannot be paused |
| Tested against seeded multi-tenant data | §0.13 item 4. The fixture contains at least three tenants, one of them a BPO with three organisations, and at least one table large enough for the timing to be meaningful |
| Runs on a direct connection | Not through PgBouncer's transaction pool (§13.6.2) |

### 13.14.2 Tenant-safe patterns for large tables

The binding constraint: **no migration takes a lock that blocks writes on a multi-million-row table for longer than the statement's lock timeout, which is set low deliberately.** Every migration sets a short `lock_timeout` and a bounded `statement_timeout`, so a migration that would block instead fails fast and is retried — a failed migration is recoverable, a two-minute exclusive lock on `message` during a Lagos morning peak is an outage.

| Change | Pattern | Why the naive approach fails |
|---|---|---|
| Add a nullable column | Direct. Metadata-only in Postgres 11+ | Safe |
| Add a column with a default | Direct, provided the default is **non-volatile** — metadata-only since Postgres 11. A volatile default rewrites the table | A volatile default on a 400 M-row table is a full rewrite under an exclusive lock |
| Add NOT NULL | Three steps: add a `CHECK` constraint marked not-valid (instant, metadata-only); backfill in batches; validate the constraint (a lighter lock that does not block reads or writes); then set NOT NULL, which Postgres 12+ can prove from the validated constraint without a scan | Setting NOT NULL directly scans the whole table under an exclusive lock |
| Add an index | Always concurrently, one index at a time, outside a transaction, with a retry on failure and a cleanup of any invalid index left behind | A plain index build takes a write lock for the duration |
| Drop an index | Concurrently. Preceded by a period with the index disabled from planning, to prove nothing regressed | Dropping an index that a query needed is discovered in production |
| Rename a column or table | **Never renamed in place.** Add the new name, dual-write from the application, migrate readers, then drop the old one in a later release | A rename is an instantaneous break for every running instance of the previous version, so it cannot be deployed without downtime |
| Change a column type | Expand–migrate–contract: add the new column; dual-write; backfill in batches; switch reads; verify equality; drop the old column in a later release | An in-place type change rewrites the table under an exclusive lock |
| Add a foreign key | Add as not-valid (instant), then validate (a lighter lock) | A validated FK addition scans and locks both tables |
| Partition an existing table | Create the partitioned parent, attach the existing table as the initial partition where the bound allows, otherwise dual-write and backfill in ranges, then swap. In practice: **do not get here.** DP12 says partition from the first migration for anything projected past ~50 M rows/year | Partitioning a live 400 M-row table by copy is measured in days and needs a write pause |
| Backfill | A job, not a migration: batched by primary-key range (never `OFFSET`), with a bounded batch size, a sleep between batches to leave headroom for autovacuum and replication, resumable progress state, per-tenant fairness so one large tenant does not starve the rest, and a kill switch | An unbatched update generates WAL faster than replicas can apply it, and a table-wide update bloats the table by its own size |
| Add a `CHECK` constraint | Not-valid, then validate | Same as FK |
| Drop a column | Only after a full release in which no code reads it, verified by log-based access checking. The drop itself is metadata-only | Dropping a column an old pod still selects is an instant error storm |

**The expand–migrate–contract shape, stated once as the general rule:** every non-trivial change is three deployments — expand the schema additively, migrate the data and the readers, contract by removing the old shape a release later. Two consequences that must be accepted rather than argued with each time: a schema change takes three deployments and roughly a week, and the codebase carries a dual-write path in the interim. Both are cheaper than a lock on `message`.

### 13.14.3 Additive-only contract evolution

Matching §0.7 and §0.13 item 1.

| Rule | Detail |
|---|---|
| Additive within a major version | New optional fields, new enum members **on output only**, new endpoints, new event types. Never a removal, a rename, a type change, a narrowing of a range, or a new required input |
| Enum asymmetry | A consumer must tolerate an unknown output enum member (mapping it to a declared "unknown" behaviour); a producer must not send a new input enum member to an older consumer. This asymmetry is what allows a new work-item type or a new channel to ship without a coordinated release |
| Events carry `schemaversion` | A breaking event change is a new version with a parallel-run window: both versions published, consumers migrated one at a time, the old version retired only when its consumer count reaches zero — which is measured, not assumed |
| Consumers are idempotent on event `id` | So a parallel run, a replay or a redelivery is safe |
| Contract tests both ways | Provider verification and consumer-driven contract tests, both generated from `packages/contracts`. A field removed from a schema fails the build of every consumer that reads it |
| Deprecation is dated | A deprecated field carries a removal date in the contract and a runtime usage counter, so the removal decision is evidence-based |

### 13.14.4 The CI check that no service connects to another's database

Four layers, because a single grep is not a control.

| Layer | Mechanism | Catches |
|---|---|---|
| Static | A CI check scanning every service's configuration, Helm values and code for a connection string, DSN, schema qualification or secret reference belonging to another service. Fails the build | The obvious case, and the accidental copy-paste |
| Grant | Each service has its own Postgres role with grants only on its own tables and its own sequences, plus `USAGE` on its own schema and nothing else. The grant set is generated from the service manifest, applied by migration, and diffed in CI | Anything the static check missed, at runtime |
| Runtime test | An integration test per service asserting that its role receives a permission error when selecting from a representative table of every other service | A grant that drifted |
| Network | Postgres users are additionally restricted by `pg_hba` and Kubernetes network policy to the owning service's service account | A stolen credential used from the wrong workload |

The same discipline applies to ClickHouse (per-service users, per-table grants; only `job-ingest` writes and only `svc-analytics` reads broadly), to Valkey (per-service key prefixes with ACLs), to JetStream (per-service consumer permissions, publish permissions scoped to the service's own subject prefixes), and to R2 (per-service scoped credentials by key prefix).

---

## 13.15 Backup, recovery and integrity

Target: **RPO 5 minutes, RTO 60 minutes** at V1 (§0.11).

### 13.15.1 Postgres — pgBackRest to R2

| Element | Design |
|---|---|
| Full backup | Weekly, per cell, to the cell's own object storage (R2, or in-country S3 where localisation applies) |
| Differential | Daily |
| WAL archiving | Continuous, with `archive_timeout` capped at **60 seconds** so that the archived-WAL lag alone cannot exceed the RPO. This is the control that makes RPO 5 minutes real rather than aspirational |
| Streaming replica | At least one synchronous-capable replica per cell for fast failover, which is what actually meets RTO; the backup meets the durability requirement, not the recovery-time one |
| PITR window | **35 days**, which also bounds the erasure-versus-backups exposure (§13.12.2) |
| Encryption | Backups encrypted with a repository key held in OpenBao, distinct from the application's per-tenant keys. Losing the application keystore must not lose the ability to restore, and losing the backup repository must not expose customer data |
| Retention of backups | Weekly fulls retained 5 weeks; one monthly full retained 12 months where a regulatory floor requires the ability to restore a historical state |
| Verification | Every backup's integrity is verified by pgBackRest on completion, and a **restore is performed weekly into a scratch namespace** with a schema and row-count comparison plus a smoke query set. An unverified backup is a hypothesis |
| Per-cell independence | Each cell backs up to its own bucket with its own credentials and its own repository key. No cell can read another's backups. This is a residency requirement as much as a blast-radius one |

### 13.15.2 ClickHouse

| Element | Design |
|---|---|
| Primary mechanism | Native incremental backups to object storage, daily incremental and weekly full, per cell |
| Why not "just re-ingest" | Because it is tempting and wrong: JetStream retains 7 days, and rebuilding 25 months of facts from R2 archives is measured in days. The backup is the fast path; re-ingestion is the last resort |
| Secondary mechanism | The facts are derivable. `job-ingest` can rebuild any range from JetStream (7 days), from Postgres (hot partitions) or from the R2 Parquet archive (everything else). This is a genuine second recovery path and it is exercised |
| RPO for analytics | **15 minutes**, deliberately looser than the OLTP RPO and stated as such. Losing 15 minutes of dashboard facts is recoverable by replay; losing 15 minutes of tickets is not |
| Materialised view targets | Backed up with the base tables; rebuildable from them if a restore is inconsistent |
| Verification | Weekly restore of a single partition into a scratch cluster, with a count and checksum comparison against the source |

### 13.15.3 Object storage

| Element | Design |
|---|---|
| Versioning | Enabled on the recording, attachment, transcript and archive buckets, with non-current version expiry at 35 days to match the PITR window |
| Object lock | Compliance-mode retention for the regulatory floor on recordings, masking-window logs, audit archives and resolution evidence. A locked object cannot be deleted by any credential, including the root one — which is the point |
| Checksums | Every object carries a checksum recorded in its Postgres metadata row; a nightly sampled verification reads objects and compares. Silent corruption in an object store is rare and catastrophic |
| Cross-region copy | **Only within the jurisdiction.** For `eu-1`, a second European region. For hard-localisation cells, a second in-country location or none — and "or none" is an accepted, documented, priced risk on the residency SKU, because a copy outside the jurisdiction is the violation the SKU exists to avoid |
| Lifecycle | Standard → archive tier at the warm boundary where the provider offers one, then deletion by the retention job with a certificate |

### 13.15.4 Valkey, JetStream, Typesense, Keycloak

| Store | Backup posture |
|---|---|
| **Valkey** | **Not backed up.** Everything in it is ephemeral by definition (§13.2.2). Recovery is repopulation: presence rebuilds from agent reconnection, routing state rebuilds from `work_item`, counters rebuild from ClickHouse, idempotency keys are allowed to be lost (the cost is a duplicate rejection, not a data loss). Stating this explicitly prevents someone adding durable state to Valkey later |
| **JetStream** | File-backed streams on replicated volumes with R=3 for the work-queue and event streams. Not separately backed up — the outbox is the durable source, so an unpublished event is recoverable from Postgres. A lost stream is a replay, not a loss |
| **Typesense** | Not backed up. Fully rebuildable from Postgres; the rebuild is a routine operation with a measured duration and is part of the drill set |
| **Keycloak** | Realm configuration exported nightly and version-controlled; the user store is in Postgres and is covered by pgBackRest. Realm-per-tenant means a single realm can be restored without touching others |

### 13.15.5 Restore testing cadence

| Drill | Frequency | Success criterion |
|---|---|---|
| Postgres full restore to scratch | Weekly, automated | Completes; schema matches; row counts match; smoke queries pass |
| Postgres PITR to an arbitrary timestamp | Monthly | Recovers to within the RPO of the chosen point; a known transaction just before the point is present and one just after is absent |
| ClickHouse partition restore | Weekly, automated | Counts and checksums match |
| Object checksum verification | Nightly, sampled | Zero mismatches |
| Typesense rebuild | Monthly | Completes inside its stated window; search results equivalent |
| **Full cell rebuild from backup into a clean cluster** | **Quarterly**, and mandatory before any new cell goes live | RTO met end to end, including DNS, auth, media plane and the tombstone replay step |
| Tombstone replay correctness | With every restore drill | The erasure register applies cleanly; a previously-erased seeded subject is absent after restore |
| Cross-cell independence | Quarterly | A restore in one cell demonstrably requires no credential, key or artefact from another |

A restore procedure that has not been executed this quarter is documentation, not a capability. The drill result — including the elapsed time against RTO — is recorded and is a standing agenda item at the V1 gate.

### 13.15.6 Integrity

| Mechanism | Applies to | Detects |
|---|---|---|
| Hash chaining per tenant per partition | `audit_event`, `masking_window` | Tampering, deletion, reordering |
| Checksums | Every R2 object, every archived Parquet partition, every backup set | Corruption, truncation, wrong-object writes |
| Ledger folds | `points_ledger`, `usage_record`, `resolution_record` | Arithmetic divergence, missing or duplicated entries |
| Referential invariants | Cross-table checks that cannot be expressed as FKs across partitions or across services | Orphans, dangling references, cycles in merge and parent chains |
| Reconciliation | Postgres ↔ ClickHouse ↔ invoice ↔ object store | Systematic loss, duplication or drift |
| Row versions | `row_version` on concurrently-edited entities | Lost updates from two agents editing one case, which is the normal state and not an edge case |

---
## 13.16 Data quality

Data quality is an operational discipline with alerts, not a reporting exercise. Every check below has an owner, a schedule, a threshold and an action. A check without an action is a metric nobody looks at.

### 13.16.1 The checks that matter operationally

| # | Check | Rule | Schedule | Threshold / action | Why it matters |
|---|---|---|---|---|---|
| 1 | **Agent-state timeline contiguity** | For every agent, for every logged-in period: states are contiguous with no gaps and no overlaps, covering the period exactly. Each event's `started_at` equals the previous event's `ended_at`; `prev_event_id` forms an unbroken chain | Continuous on ingest, plus a nightly full sweep per agent-day | `svc-presence` carries a **100%** contiguity objective (§0.11). A violation is **rejected on ingest** and alarmed; a nightly-detected violation is a P2 and blocks adherence computation for that agent-day rather than computing it wrongly | Adherence cannot be computed on a broken series, and WFM's entire value proposition rests on adherence being credible. A silently-imputed gap makes a supervisor's coaching conversation indefensible |
| 2 | **Interval actuals completeness (WFM)** | Every interval in the operating window for every active queue has a row. A missing interval is marked `gap` and **never imputed as zero** — a zero is a business fact ("closed"), a gap is not | Hourly for the current day; nightly for the prior 7 days | > 0.1% gaps in a queue-day blocks that day from the training set and raises a warning; > 2% pages | Conflating gap with zero teaches the forecaster that Sundays are quiet when the feed was down, and the error is invisible until staffing is wrong |
| 3 | **Interval reconciliation OLTP ↔ ClickHouse** | Per tenant, per queue, per day: counts of offered, handled and abandoned, and the sum of handle time, computed from Postgres source tables must equal the ClickHouse facts within the late-arrival window | Nightly, plus a rolling 4-hour check on the current day | Any non-zero delta outside the late window is a P2. A delta > 0.1% on any tenant-day pages | This is the check that catches an entire class of silent ingestion faults. Without it, the platform's dashboards drift from its own database and nobody knows which is right |
| 4 | **Resolution ledger reconciliation (billing)** | Three-way: `ai_session` outcomes with a resolution claim = `resolution_record` entries = `usage_fact` resolution rows; and the sum of billable resolutions per tenant-month = the invoice's resolution line quantity, exactly | Nightly, and a hard gate before invoice issue | **100% reconciliation required** (§0.11: `svc-billing` "resolution ledger reconciles to 100%"). Any discrepancy blocks invoice issue for that tenant and raises a P1 | D6 makes this the invoice and buyers will contest it. A ledger that reconciles to 99.9% is a ledger with a monthly argument attached |
| 5 | **Metering completeness** | Every event that should produce a `usage_record` produced one: per interaction, per AI turn, per voice minute, per message, cross-checked against `interaction_fact`, `ai_turn_fact` and the CDR | Nightly | **Zero** metering loss (§0.11). A gap is a P1 — it is revenue leakage in one direction or an over-charge in the other | |
| 6 | **CDR completeness** | Every `call` has at least two `call_leg` rows, a termination cause, a duration, a carrier and a rate; every carrier's own CDR export reconciles to ours within tolerance | Nightly; carrier reconciliation monthly | **100% CDR completeness** (§0.11). Carrier variance > 0.5% opens a dispute case, which is what pays for the check | Least-cost routing (D1) is only defensible if our minute counts match the carrier's |
| 7 | **Orphaned work items** | No `work_item` in a non-terminal state older than a configured threshold without an explicit overflow or escalation decision; no work item whose `source_ref` does not resolve; no work item in `assigned` whose assignment has no active agent session | Every 60 seconds (a live sweep, not a report) | §0.11: "no work item unrouted > 60 s without an explicit overflow decision". A stuck work item is remediated automatically — re-enqueued with its original priority and enqueue time preserved — and the incident is recorded. Repeat occurrences page | A stuck work item is a customer waiting with nobody aware. This is the single highest-severity data-quality failure in the platform because the harm is immediate and external |
| 8 | **Orphaned and dangling references generally** | No `assignment` without a work item; no `message` without a conversation; no `transcript_segment` without a transcript; no `qa_answer` without an evaluation; no `embedding` without a chunk; no object-metadata row without an object, and no object without a metadata row | Nightly, per partition | Any orphan is a P2 with a repair job. Objects without metadata rows are quarantined, not deleted — an unreferenced recording may be the only copy | Cross-partition and cross-service references cannot be enforced by foreign keys, so they must be enforced by reconciliation |
| 9 | **Artefact lineage completeness** | Every derived artefact has a lineage edge to its source; every source's descendant set is reachable | Nightly | A missing edge is a P2 and blocks the affected artefact from being served until repaired, because it cannot be redacted or erased reliably (§13.11.5) | This is what makes the DSAR and retro-redaction guarantees provable |
| 10 | **Redaction coverage** | The continuous canary test (§13.11.5); plus a nightly scan of a sampled population of transcripts, summaries, ticket notes, search documents and event payloads for PAN, CVV and identifier patterns | Continuous synthetic + nightly sample | **Zero unredacted PAN persisted** (§0.11). One detection is a P1 that suspends the affected path | The SAQ D/SAQ A boundary is the largest single compliance-cost lever in the product |
| 11 | **Transcript coverage** | Every recording that policy says should be transcribed has a completed transcript within its SLO; every transcript's duration matches its recording's within tolerance; segment time ranges are monotonic, non-overlapping per channel, and cover the call | Hourly | Coverage < 99.5% raises a warning; a duration mismatch > 2% flags the transcript as suspect and excludes it from QA sampling | A truncated transcript produces a confidently wrong QA score and a wrong compliance conclusion |
| 12 | **Outbox drain and publish lag** | No `outbox_event` unpublished older than 60 seconds; no outbox partition retained beyond 72 hours; the count published equals the count consumed per stream | Continuous | Lag > 60 s warns, > 5 min pages. A growing outbox is the earliest signal of an event-path failure and precedes every downstream symptom | |
| 13 | **RLS and classification coverage** | Every domain table has RLS enabled and forced, the canonical predicate, both tenancy columns, and every column resolves to a classification and a retention class | On every migration, in CI, plus a nightly production sweep | Any failure blocks the migration; a production-detected failure is a P1 | Catches drift from a manual change |
| 14 | **Retention job correctness** | For every `retention_policy`, the count of rows and objects past due is zero after the job runs; the job's dry-run diff matches its actual effect; no legal-hold-covered row was touched | Daily | Retention actions must execute **within 24 hours of the due date** (§0.11). A due-and-not-executed item is a P2; a hold violation is a P1 | An unexecuted retention action is a live compliance exposure |
| 15 | **Identity graph invariants** | No identity attached to two customers; no cycle in `merged_into_id`; chain depth ≤ 5; the alias table is transitively complete; every merged profile's records re-parented; no cross-cell link | Continuous on write, nightly sweep | Any violation is a P1 — a mis-linked identity is a potential cross-customer disclosure | §13.5 |
| 16 | **Consent and suppression integrity** | Every outbound contact attempt has an evaluated consent basis recorded; no attempt to a suppressed identity value; every quiet-hour evaluation recorded; self-exclusion propagated to every channel | Continuous, pre-send | 100% gate evaluation (§0.11 `svc-campaign`). A suppressed-identity send is a P1 with a regulatory notification path | An AI agent up-selling a self-excluded player is a licence-threatening event |
| 17 | **Gamification ledger fold** | Confirmed balance per participant equals the fold over confirmed entries minus reversals minus redemption debits; every redemption debit references exactly one entry and every refund exactly one debit | Daily | **100% reconciliation** (§0.11). Divergence freezes redemptions for the affected participant | |
| 18 | **SLA instance integrity** | Every SLA instance's elapsed plus paused equals wall-clock minus calendar-excluded time; every pause has a resume or an open reason; no pause without a reason code | Nightly | A divergence > 5 s on any instance is a P2; a pause with no reason code is a config defect surfaced in `web-admin` | "Pending customer" with no reason is the standard SLA-evasion move, and it must be visible |
| 19 | **Partition health** | Future partitions exist for every partitioned table to the configured horizon; no default partition has received rows; no partition exceeds its size budget; archived partitions have verified manifests | Hourly | A missing future partition is a P1 — the next insert fails and takes writes down. A row in a default partition indicates a key outside every bound, which is a data defect | The most common self-inflicted Postgres outage in a partitioned estate |
| 20 | **Forecast and schedule sanity** | No forecast published with WAPE above its SLO on backtest; no schedule with coverage below a floor; no shift outside contract limits or labour-law bounds; no interval with negative or impossible values | On publish | Publication is blocked, not warned. `svc-wfm` refuses to publish below 3 weeks of history and exposes a `provisional_template` instead (Part IX §9.2) | Publishing a bad forecast is worse than publishing none, because it will be staffed to |

### 13.16.2 How reconciliation runs and alerts

| Aspect | Design |
|---|---|
| Where | `job-ingest` owns the cross-store reconciliations; each owning service owns its own domain invariants; `svc-compliance` owns retention, lineage and DSAR checks; `svc-billing` owns the ledger and metering checks |
| Output | Every check writes a `data_quality_result` row: check id, scope, period, expected, actual, delta, verdict, run duration. Results are facts in ClickHouse, so a check's own history is queryable and a slowly-worsening delta is visible before it breaches |
| Alerting | Threshold breaches route through the standard alert path with a severity and a runbook link. A check that has not run is itself an alert — a silent check is worse than a failing one |
| Blocking gates | Four checks are hard gates rather than alerts: resolution reconciliation blocks invoice issue; contiguity violations block adherence computation; classification coverage blocks migrations; forecast sanity blocks publication. A gate that can be overridden without a recorded decision is not a gate |
| Tenant visibility | A per-tenant data-quality panel in `web-admin` exposes the checks that affect the tenant's own numbers — interval completeness, metering completeness, ledger reconciliation, transcript coverage. Showing the customer the health of their own data is what makes the invoice defensible before it is disputed |

---

## 13.17 Volume and cost projections

### 13.17.1 Assumptions, stated explicitly

Every number in this section derives from this table. Changing an assumption changes the projection; that is the point of stating them.

| Assumption | 10 customers | 100 customers | 1,000 customers | Basis |
|---|---|---|---|---|
| Average agent seats per customer | 80 | 120 | 90 | Early customers are mid-market BPOs and banks; at 100 the mix includes large BPOs (CCI Global-class, thousands of seats); at 1,000 an SME long tail dominates and pulls the mean down |
| Total agent seats | 800 | 12,000 | 90,000 | |
| Working days per month | 22 | 22 | 22 | |
| Interactions per agent per day | 50 | 50 | 50 | ~22 voice + ~28 digital. Consistent with the ~1,000 contacts/month/agent benchmark used in D6's cost-per-contact arithmetic |
| **Interactions per month** | **0.88 M** | **13.2 M** | **99 M** | Rounded to **1.0 M / 14.4 M / 108 M** to include portal, campaign and API-originated contacts |
| Voice share of interactions | 40% | 40% | 40% | Africa-weighted: voice remains dominant, with USSD and WhatsApp taking share from voice more slowly than in Western markets |
| Average handled call duration | 4.5 min | 4.5 min | 4.5 min | AHT ~5.5 min including wrap |
| **Voice minutes per month** | 1.8 M | 25.9 M | 194 M | interactions × 0.40 × 4.5 |
| Recorded channels per call | 2 | 2 | 2 | Dual-channel discrete capture is non-negotiable (Part VI §6.9.2) |
| Recording bitrate | Opus **24 kbps** per channel | same | same | 10.8 MB per channel-hour, i.e. **0.36 MB per call-minute** for two channels |
| Messages per digital interaction | 8 | 8 | 8 | Chat and WhatsApp skew higher, email and USSD lower |
| Average message row size | 1.2 kB | same | same | ~400 bytes of text plus envelope, delivery state and provenance metadata |
| Attachment rate | 3% of digital interactions, 1.6 MB mean | same | same | Documents and photographs dominate; KYC uploads push the mean up |
| Transcription coverage | 100% of AI-handled voice; 30% of human-handled voice at MVP rising to 100% at V1 | same | same | Cost of batch transcription is the constraint, not capability |
| Transcript text volume | ~900 bytes per call-minute | same | same | ~150 words/minute |
| Transcript segments | ~3.5 final segments per call-minute (batch only; streaming partials are never persisted to Postgres) | same | same | |
| AI-touched share of interactions | 55% | 55% | 55% | |
| AI turns per AI-touched interaction | 6 | 6 | 6 | |
| Tickets created per interaction | 0.35 | 0.35 | 0.35 | Most contacts resolve in session; email and complaints always create a case |
| Audit events per interaction | 20 | 20 | 20 | Plus configuration, administrative and access events |
| Usage records per interaction | 6 | 6 | 6 | Voice minutes, messages, AI tokens, resolutions, storage, integrations |
| Default retention applied to the cost model | Recordings 12 months; transcripts 24 months; Postgres hot 3 months + regulated tables 25 months; ClickHouse 25 months; archive to R2 thereafter | same | same | §13.10 |
| Object storage price | **$0.015 per GB-month** (R2 standard, zero egress) | same | same | Zero egress is the decisive property, not the per-GB rate |
| In-country S3 premium (hard-localisation cells) | ×3 to ×6 on the per-GB rate, no free egress | same | same | Priced into the residency SKU |

### 13.17.2 Row counts

Rows per month unless marked *total* (a standing figure) or *cumulative* (accumulated at the stated retention).

| Data class | 10 customers | 100 customers | 1,000 customers |
|---|---|---|---|
| Interactions | 1.0 M | 14.4 M | 108 M |
| Conversations | 0.6 M | 8.6 M | 65 M |
| Sessions | 0.76 M | 11 M | 82 M |
| Messages | 4.8 M | 70 M | 525 M |
| Message attachments | 0.15 M | 2.1 M | 16 M |
| Calls | 0.40 M | 5.8 M | 43 M |
| Call legs | 0.90 M | 13 M | 98 M |
| Call recordings (metadata rows) | 0.90 M | 13 M | 98 M |
| Transcripts | 0.48 M | 7.0 M | 52 M |
| Transcript segments | 6.3 M | 90 M | 680 M |
| Tickets | 0.35 M | 5.0 M | 38 M |
| Ticket comments | 1.3 M | 18 M | 137 M |
| Ticket field values | 2.8 M | 40 M | 302 M |
| Work items | 1.15 M | 16.5 M | 124 M |
| Assignments | 1.3 M | 19 M | 142 M |
| Routing decisions | 3.5 M | 50 M | 375 M |
| Agent-state events | 0.71 M | 10.6 M | 79 M |
| Adherence records | 2.1 M | 32 M | 238 M |
| Forecast intervals + staffing requirements | 4.5 M | 68 M | 508 M |
| AI sessions | 0.55 M | 7.9 M | 59 M |
| AI turns | 3.3 M | 47.5 M | 356 M |
| AI tool calls | 1.3 M | 19 M | 142 M |
| LLM call records | 3.6 M | 52 M | 390 M |
| Retrieval events | 2.4 M | 34 M | 256 M |
| Guardrail events | 1.8 M | 26 M | 195 M |
| QA evaluations / answers | 0.07 M / 1.7 M | 1.0 M / 24 M | 7.5 M / 180 M |
| Points ledger entries | 0.33 M | 4.8 M | 36 M |
| Usage records | 6.0 M | 86 M | 648 M |
| Resolution records | 0.17 M | 2.4 M | 18 M |
| Audit events | 20 M | 290 M | 2,180 M |
| Outbox events (written) | 31 M | 450 M | 3,380 M |
| Notifications | 1.5 M | 22 M | 165 M |
| Webhook deliveries | 1.0 M | 14 M | 105 M |
| Customers *(total)* | 1.2 M | 14 M | 90 M |
| Customer identities *(total)* | 2.9 M | 34 M | 220 M |
| Knowledge chunks *(total)* | 0.5 M | 4.8 M | 32 M |
| Embeddings *(total, KB + 90-day conversation window)* | 1.4 M | 6.7 M + ~13 M | 45 M + ~97 M |
| **ClickHouse fact rows (all tables)** | **~24 M** | **~350 M** | **~2,630 M** |

### 13.17.3 Storage and monthly cost

| Data class | Store | Monthly growth @ 100 cust | Cumulative at default retention @ 100 cust | Monthly cost @ 100 cust | Cumulative @ 1,000 cust | Monthly cost @ 1,000 cust |
|---|---|---|---|---|---|---|
| **Call recordings (audio)** | R2 | **9.3 TB** | **112 TB** (12 mo) | **~$1,680** | **840 TB** | **~$12,600** |
| Message attachments | R2 | 3.4 TB | 41 TB (12 mo) | ~$615 | 307 TB | ~$4,600 |
| Transcript documents | R2 | 5 GB (gzipped) | 120 GB (24 mo) | ~$2 | 900 GB | ~$14 |
| Streaming-transcript evidence objects | R2 | 12 GB | 36 GB (90 d) | < $1 | 270 GB | ~$4 |
| AI turn content objects | R2 | 190 GB | 190 GB (30 d) | ~$3 | 1.4 TB | ~$21 |
| Archived Postgres partitions (Parquet) | R2 | 210 GB | 5.2 TB (25 mo) | ~$78 | 39 TB | ~$585 |
| Backups (Postgres + ClickHouse) | R2 | — | ~4.5 TB (35 d PITR + monthlies) | ~$68 | ~34 TB | ~$510 |
| **Postgres hot** (3 mo + 25-mo regulated tables) | Postgres | ~420 GB | **~2.1 TB** | Included in compute | ~15.8 TB | Included in compute |
| **ClickHouse** (facts + rollups, compressed) | ClickHouse | ~22 GB | **~550 GB** (25 mo) | Included in compute | ~4.1 TB | Included in compute |
| pgvector (halfvec, 1024-dim) | Postgres | ~4 GB | ~40 GB | Included | ~290 GB | Included |
| Typesense | Typesense | ~6 GB | ~18 GB (90 d) | Included | ~135 GB | Included |
| SigNoz (metrics, traces, logs, 30 d) | ClickHouse | ~900 GB | ~900 GB | Included in compute | ~6.8 TB | Included in compute |
| Valkey resident | Valkey | — | ~8 GB | Included | ~60 GB | Included |
| **Total object storage** | | **~13.2 TB/mo** | **~163 TB** | **~$2,450/mo** | **~1,222 TB** | **~$18,330/mo** |

**Which data class dominates cost: recordings, by an order of magnitude.** At the 100-customer point, audio recordings plus attachments are roughly **94% of object-storage volume** and roughly **93% of object-storage spend**; recordings alone are 69% of the volume. Everything else in the platform — every message, every ticket, every AI turn, every fact row, every embedding, every backup — is the remaining 6%.

Four consequences follow, and they are the actionable content of this section:

| Consequence | Action |
|---|---|
| **Recording retention is the single largest cost lever in the data layer.** Moving the default from 24 months to 12 halves the largest line | Retention default is 12 months, with 24 only where a regulatory floor requires it and 3 months for tenants with no driver. This is a matrix entry (§13.10.2), so it is priced per tenant rather than absorbed |
| **Codec choice is a pricing decision.** Opus at 24 kbps per channel is already frugal; 16 kbps would cut a third off the dominant line at a measurable cost to STT accuracy on accented English | 24 kbps retained. The accuracy cost lands on `en-NG`/`en-KE` recognition — the commercially most important capability per §0.9 — so this is not a trade worth making |
| **Zero egress is worth more than the per-GB rate.** QA playback, recording retrieval, DSAR packages and restore drills are egress-heavy; a provider at half the storage rate with per-GB egress would cost more in total | R2 primary, confirming §0.3's reasoning with a number attached |
| **Hard-localisation cells invert the economics.** In-country S3 at 3–6× the rate with no free egress makes the same 112 TB cost $5,000–$10,000/month | The residency SKU is priced on storage as well as compute, and its default recording retention is 6 months unless the customer pays for more. This is the correct commercial answer, not a compromise |

For comparison, the compute baseline from §0.3 — OVH RISE-L at $177/month — means that at the 100-customer point the object-storage bill exceeds the bare-metal bill for the entire data plane by a wide margin. **The platform is a storage business with a compute component, not the reverse**, and the cost model in Part XX should be read accordingly.

---
## 13.18 MVP / V1 / V2 / Enterprise

### 13.18.1 Stores by stage

| Store | MVP | V1 | V2 | Enterprise |
|---|---|---|---|---|
| PostgreSQL 17 (CloudNativePG) | Yes — single cluster, one replica | Yes — replica per cell, PgBouncer pools per workload class | Yes — dedicated clusters for large tenants (§13.6.6 step 3) | Dedicated cluster or dedicated cell per tenant |
| pgvector | Yes — KB embeddings only | Yes — plus conversation dedup on a 90-day window | Promotion to **Qdrant** self-hosted on the §13.9.3 triggers | Qdrant, per cell |
| ClickHouse | Yes — single node, shared with SigNoz | Yes — separate node for SigNoz; facts on their own | Cluster with replication; per-tenant query quotas | Cluster per cell |
| Valkey 8 | Yes — single instance | Yes — replicated; separate keyspaces for offer-delivery vs general fan-out | Sharded | Sharded per cell |
| NATS JetStream | Yes — single server, file-backed | Yes — R=3 cluster, per-cell accounts | Optional Redpanda/Kafka as an **additional** analytics ingestion log if JetStream replay proves insufficient (the §0.3 escape hatch) | As V2 |
| Cloudflare R2 | Yes | Yes | Yes | Yes, **plus per-jurisdiction S3-compatible** for hard-localisation cells |
| Search | **Postgres FTS** | **Typesense** self-hosted | Typesense with per-tenant collections and scoped search keys | As V1/V2 |
| Durable orchestration | BullMQ (TS) + `taskiq` (Python) on the same Valkey | **Temporal** self-hosted on Postgres | Temporal | Temporal |
| OpenBao / secrets | SOPS + age + External Secrets Operator | **OpenBao**; per-tenant KEKs; per-customer DEKs for crypto-shredding | As V1 | Customer-managed keys (BYOK) as a priced option |

### 13.18.2 Model elements by stage

| Element | MVP | V1 | V2 | Enterprise |
|---|---|---|---|---|
| Tenancy: `tenant`, `organization` on every row; RLS forced | **Yes — non-negotiable from the first migration.** DP5 is not retrofittable | Yes | Yes | Yes |
| `business_unit`, `team` | `team` yes; `business_unit` schema present, UI minimal | Full | Full | Full + multi-country BU hierarchies |
| Universal `work_item`, `assignment`, `routing_decision` | Yes; `routing_decision` present but with a 30-day retention | Full, 90-day retention | `routing_decision` ClickHouse-primary | Full |
| Conversation / session / message / interaction | Yes | Yes | Yes | Yes |
| `call`, `call_leg`, `call_recording`, `masking_window` | Yes — masking from day one, because it is the SAQ A/D lever | Yes | Yes | Yes + per-route masked-flow eligibility |
| `transcript`, `transcript_segment` | Yes — batch only; streaming transcripts not persisted | Streaming + batch with supersession | Full, plus voice analytics facts | Full |
| `customer`, `customer_identity`, deterministic resolution | Yes | + probabilistic candidates, merge/unmerge, alias table | + external CRM federation, segment materialisation | Full |
| `customer_consent`, `suppression_entry` | Yes — consent as an entity from day one | Full, with per-purpose intersection on merge | Full | Full |
| `ticket` + comments, links, field values, custom schemas | Yes | Full incl. merge/split lineage | Full | Full + vertical packs |
| `sla_policy`, `sla_instance`, `sla_pause_ledger` | Yes | Full with Temporal timers | Breach prediction facts | Full |
| `workflow_definition` / `workflow_run` | Basic trigger→action | Full with Temporal, budgets, loop guards | Full | Full |
| AI: `ai_agent`, `ai_session`, `ai_turn`, `ai_tool_call`, `tool_definition` | Yes | Yes | Yes | Yes |
| `prompt`, `prompt_version`, `evaluation_suite`, `evaluation_run`, `golden_dataset` | `prompt` + `prompt_version` yes (§0.10 rule 8 has no MVP exemption); eval suites basic | Full eval and promotion gates | + automated capability probes, per-language regression | Full |
| `chunk`, `embedding`, `chunking_profile`, `embedding_model` | Yes — `embedding_model` versioning from day one, because retrofitting it is a re-embed of everything | Full with dual-populate and shadow-read | Qdrant, per-tenant indexes | Full |
| `guardrail_event`, `ai_disclosure_record`, `tts_marking_record` | Yes — all three. Art. 50 is live | Full | Full | Full |
| `language_capability` (per-modality tiers) | Yes — `tier_text`/`tier_stt`/`tier_tts` from day one | + quarterly probe results, glossaries | + self-hosted model registry per language | Full |
| WFM: `forecast`, `forecast_interval`, `staffing_requirement`, `schedule`, `shift`, `shift_segment`, `adherence_record` | Not present | **V1** — full model | + multi-site, multi-country capacity planning | + labour-law content packs, HRIS/payroll integration |
| `agent_state_event` (contiguous timeline) | **Yes at MVP** — WFM cannot be added later onto a broken timeline | Yes | Yes | Yes |
| QA: `qa_scorecard`, `qa_evaluation`, `qa_answer`, `qa_appeal`, `coaching_session` | Not present | **V1** — full model | + calibration, AI/human agreement tracking | Full |
| Gamification: `gamification_rule`, `points_ledger`, `badge`, `leaderboard` | Not present | Not present | **V2** | Full |
| `campaign`, `campaign_contact` | Not present | **V1** (`svc-campaign` is a V1 service per §0.5) | + predictive pacing facts | Full |
| Billing: `usage_record`, `resolution_record`, `plan`, `subscription`, `entitlement`, `invoice` | `usage_record` + `resolution_record` **yes** — D6 makes the ledger a first-class object, and metering cannot be backfilled | Full rating, multi-currency price books, invoicing | + revenue recognition, disputes workflow | + custom contracts, committed-use, per-organisation invoicing |
| `audit_event` (hash-chained), `outbox_event` | Yes — both, from the first migration | Yes | Yes | + external audit export, SIEM feed |
| `retention_policy`, `jurisdiction_policy`, `legal_hold` | Yes — a retention class on every element is a Definition-of-Done item (§0.13.8) | + automated enforcement jobs, breach-clock automation | + per-field-group crypto-shredding at scale | + customer-managed keys, per-organisation residency |
| `dsar_request` + per-store execution | Manual runbook with an audited record | **V1** — automated fan-out and certification | + self-service portal for tenants' own DSARs | Full |
| `artefact_lineage` | **Yes at MVP** — it cannot be reconstructed retrospectively | Full propagation jobs | Full | Full |
| Analytics facts | `interaction_fact`, `message_fact`, `work_item_fact`, `agent_state_fact`, `ai_turn_fact`, `usage_fact` | + `sla_event_fact`, `ticket_event_fact`, `quality_fact`, `guardrail_fact`, `resolution_fact`, `work_item_event_fact` | + voice analytics, forecast-accuracy facts, custom tenant facts | + tenant-defined facts and warehouse egress |
| Materialised views | `mv_queue_interval` only | All four | + per-tenant custom rollups | Full |
| Partitioning | `message`, `ai_turn`, `audit_event`, `work_item`, `transcript_segment`, `outbox_event` | All tables in §13.7.1 | Shorter intervals on the four largest; per-tenant schemas for the largest tenants | Dedicated clusters |
| Archive to R2 + manifest | Not present (retention is short enough that nothing has aged out) | **V1** — detach-and-archive with manifests and the archive read path | Full three-tier lifecycle | Full |
| Cells | `eu-1` only | `eu-1`, `za-1`, plus `ke-1` and `ng-1` **satellites** (no data at rest) | `eg-1` on customer trigger | Full cells, incl. `xx-1` hard-localisation single-country cells |

### 13.18.3 The three things that must be right at MVP or never

Stated separately because they are the irreversible decisions, and every other row above is deferrable.

1. **`tenant_id` + `organization_id` on every row, with RLS forced.** Retrofitting `organization_id` onto a live BPO tenant's history is unbounded, because the information needed to populate it no longer exists.
2. **The contiguous agent-state timeline and the metering/resolution ledger.** WFM, QA and billing are all V1 or later, but all three are built on data that must have been captured correctly from the first day of production traffic. A forecast cannot be built from a broken timeline and an invoice cannot be built from absent meters.
3. **Redaction pre-persistence, the artefact lineage graph, and a retention class on every element.** Each is a write-time obligation. There is no version of these that can be added afterwards, because the unredacted data will already exist in a backup, the lineage edges will already be unrecoverable, and the un-classified data will already be past its floor.

---

## 13.19 Testing

Every item below is a gate, not a suggestion. §0.13 makes the tenancy test non-waivable; this section extends the same posture to the rest of the data layer.

### 13.19.1 RLS and isolation tests

| Test | Method | Gate |
|---|---|---|
| Catalogue coverage | Every domain table has RLS enabled **and forced**, both tenancy columns NOT NULL, and the canonical predicate | Blocks the migration |
| Cross-tenant read/write matrix | Two structurally identical tenants; for every table and every reading API, request the other tenant's row id. Expect 404, not 403. Repeat for create, update, delete, and for foreign-key injection of a foreign parent id | Blocks merge |
| Cross-organisation matrix | The same at organisation grain, including a BPO actor legitimately spanning two of three organisations | Blocks merge |
| Grouping is not isolation | A query scoped only by `team_id` or `business_unit_id` must be rejected, not filtered | Blocks merge |
| Pooled-connection safety | The full API surface driven through a real PgBouncer in transaction mode with a **server pool size of one** and two tenants interleaving requests. Assert no response ever contains another tenant's row | Blocks merge |
| Non-Postgres stores | The same matrix against ClickHouse queries, Typesense searches, vector searches, Valkey keys, R2 object paths, export files and webhook payloads | Blocks merge |
| Negative control | A deliberately mis-scoped query is added to the suite and must **fail** the isolation assertion, proving the test can detect a leak | Blocks merge — a test that cannot fail is not a test |

### 13.19.2 Migration tests

| Test | Method |
|---|---|
| Seeded multi-tenant fixture | At least three tenants, one a BPO with three organisations, with data in every table and at least one table sized so that timing is meaningful. Every migration runs against it in CI |
| Idempotency and ordering | The full migration set applied from empty, and applied again from the current state; hashes verified; a deliberately corrupted hash must halt startup |
| Lock behaviour | Migrations run against a table under concurrent write load, with a low `lock_timeout`. A migration that would block writes must fail fast rather than succeed slowly |
| Timing budget | Each migration's duration is measured and compared to a budget scaled from the fixture to production row counts; an over-budget migration fails review |
| Compensating-migration test | For each migration, the documented compensating forward migration is applied and the resulting schema compared to the pre-state |
| Cross-service isolation | The four-layer check in §13.14.4, including the runtime permission test |
| Backfill jobs | Restartability from an arbitrary interruption point; per-tenant fairness; the kill switch; correctness of the final state against an independently computed expectation |
| Contract compatibility | Every migration paired with its contract change; a removal or narrowing fails; consumer contract tests run against the new provider |

### 13.19.3 Retention-job correctness tests

| Test | Method |
|---|---|
| Matrix resolution | A table-driven suite over tenant × jurisdiction × data class × field group, asserting the resolved period equals the maximum of the applicable floors, capped by localisation, overridden by hold. Includes the deliberately awkward case from §13.10.1: a gambling tenant's card-dispute case in a POPIA jurisdiction, with three different floors on three field groups of one row |
| Dry-run equivalence | Every job's dry-run diff must equal its actual effect, asserted by running dry, snapshotting, running live and comparing |
| Field-group precision | An expired group is removed and a co-resident retained group is untouched, verified field by field on the same row |
| Legal hold | A held subject survives every retention job; releasing the hold makes it eligible on the next run; a hold applied mid-run is honoured |
| Crypto-shred efficacy | After key destruction, every ciphertext for that subject is unreadable in Postgres, in R2, in archived Parquet **and in a restored backup taken before the request** |
| Anonymisation irreversibility | The salt is destroyed; re-identification is attempted with every other dataset the platform holds and fails; k-anonymity thresholds hold on exports |
| Object lock | A locked object cannot be deleted by any credential, including the administrative one, until its retention expires |
| Timeliness | Every due retention action executes within 24 hours of its due date (§0.11), asserted against a synthetic clock |
| Evidence | Every action emits `akili.compliance.retention.enforced` and produces a certificate resolvable two years later |

### 13.19.4 DSAR completeness tests

| Test | Method |
|---|---|
| Seeded-subject sweep | A synthetic subject is seeded into **every** table, object prefix, search index, vector partition and fact table by the fixture, enumerated from the catalogue rather than a hand-maintained list. Access must return a reference to every seeded artefact; erasure must leave none outside the declared retained set |
| Catalogue-driven fan-out | Adding a table with a subject reference and not adding it to the DSAR interface fails the test — the failure mode is a red build, not a missed disclosure |
| Derived-artefact coverage | Seeded content is derived through the full chain — transcript, summary, QA sample, search document, embedding, analytics row, export — and the access response must enumerate every descendant, proven against `artefact_lineage` |
| Merge-history coverage | A subject whose profile was merged twice and unmerged once must have all identities, both merge records and the link evidence in the access package |
| Post-erasure sweep | Every store re-queried by identifier and by key; a non-zero result outside the declared retained set fails the request |
| Store-by-store | Explicit assertions for the awkward stores: ClickHouse (unlinkability after key destruction, plus removal after the batched mutation window), R2 (prefix empty), pgvector (index returns nothing), Typesense (document absent), JetStream (expiry within the window), backups (tombstone replay leaves the subject absent) |
| Multi-party redaction | A portability export of a conversation containing a third party redacts the third party and retains the subject's own content |
| SLA | Clock arithmetic per jurisdiction, including the acknowledge, verify, fulfil and propagate stages, with alerting at 50% and 80% |
| Refusal path | A request with an unmet retention floor produces a partial refusal with a stated basis, not a silent partial deletion |

### 13.19.5 Analytics reconciliation tests

| Test | Method |
|---|---|
| Fact-to-source equality | For every fact table, per tenant per day: counts and key measure sums computed from the Postgres source must equal the ClickHouse fact, within the late-arrival window. Run nightly in production and in CI against the fixture |
| Metric definition equivalence | Every `kpi_definition` computed two ways — from raw facts and from its rollup — must agree exactly. This is the test that catches the mean-of-means class of error |
| Duplicate injection | The same event replayed 100 times must not change any count, proving the deduplication token and the ReplacingMergeTree version column both work |
| Out-of-order injection | Events delivered in reverse order must produce identical results to in-order delivery |
| Late arrival | An event 23 hours late must correctly re-aggregate its interval; one 25 hours late must land in the fact table and queue an explicit restatement rather than silently amending a closed period |
| Freshness | End-to-end event→queryable p95 measured continuously against the 10-second SLO, with the live Valkey path measured separately and the two labelled |
| Backfill idempotency | A backfill over a range already ingested changes nothing; a backfill over a gap fills exactly the gap; the `backfill_run` verification delta is zero |
| Restatement discipline | A merge, an unmerge and a definition change each produce the expected restatement marker, and a pinned contractual `kpi_snapshot` does not move |
| Invoice reconciliation | The invoice's quantities equal the ledger fold equals the fact aggregate, exactly, as a hard gate before issue |

### 13.19.6 Restore drills and data-quality tests

| Test | Frequency | Criterion |
|---|---|---|
| Postgres full restore to scratch | Weekly, automated | Schema and row counts match; smoke queries pass |
| PITR to an arbitrary timestamp | Monthly | Within RPO; a transaction just before the point present, one just after absent |
| ClickHouse partition restore | Weekly | Counts and checksums match |
| Full cell rebuild | Quarterly, and before any new cell goes live | RTO 60 minutes met end to end, including auth, media plane and tombstone replay |
| Tombstone replay | With every restore | A previously-erased seeded subject is absent after restore |
| Typesense and vector rebuild | Monthly | Completes in its window; results equivalent to pre-rebuild |
| Object checksum verification | Nightly, sampled | Zero mismatches |
| Data-quality check suite | Every check has a unit test with a synthetic violation | Each check detects its own violation — a contiguity gap, a missing interval, a ledger divergence, an orphaned work item, a missing partition, a lineage gap. A check that cannot detect its violation is not a control |
| Partition-horizon guard | Hourly in production; a test in CI | A missing future partition is detected before the first failed insert |
| Redaction canary | Continuous | The canary token appears in no artefact, index, log, trace or event payload |

---

## 13.20 Recorded ADR candidates against Part 0 v1.1

Raised here rather than resolved unilaterally, per the change-control rule at the head of Part 0.

| # | Observation | Where | Position taken in this document |
|---|---|---|---|
| **A** | §0.3's OLTP note says "**Logical** database per jurisdiction cell", while §0.6 says a cell has "its own … Postgres". A logical database inside a shared cluster shares WAL, backups, host and superuser across jurisdictions and would not satisfy Rwanda Art. 50, Zambia s.70(1) or Ethiopia 1321/2024 | §0.3 vs §0.6 | Followed §0.6: **one physical Postgres cluster per cell**. §0.3's wording should be corrected to "physical cluster per cell; logical database per service where co-tenancy is acceptable within a cell" |
| **B** | §0.5 assigns "queues, skills" to **both** `svc-config` ("versioned tenant configuration registry: queues, skills, channels…") and `svc-routing` ("universal work-item model, configurable routing engine, queues, skills, priority…"). Two owners for one entity contradicts §0.2 principle 3 | §0.5 | Resolved in §13.3.3: `svc-config` owns the **definitions**, `svc-routing` owns the **runtime** and holds a read-only projection. Part 0's `svc-routing` description should drop "queues, skills" |
| **C** | §0.6's isolation-mechanics row names only `SET LOCAL app.tenant_id`, while the surrounding text makes `tenant_id` **and** `organization_id` the isolation keys enforced by RLS. A single-variable mechanism cannot enforce a two-key predicate | §0.6 | Implemented as two session variables — a tenant identifier and an **organisation set** (not a single value, because a BPO supervisor legitimately spans several organisations) — plus an explicit tenant-wide scope grant. §0.6's row should name both |
| **D** | §0.3's `pg_partman` list names five tables (`message`, `ai_turn`, `audit_event`, `work_item`, `transcript_segment`) but omits several that exceed the same volume at the same scale: `usage_record` (86 M/month), `routing_decision` (50 M), `adherence_record` (32 M), `outbox_event` (450 M written), `campaign_contact`, `points_ledger`, `qa_answer`, `sla_instance`, `guardrail_event`, `llm_call_record` | §0.3 | §13.7.1 partitions all of them and flags the additions inline. This is incompleteness rather than contradiction, but DP12 makes it load-bearing: partitioning a live 400-million-row table is an outage |
| **E** | §0.7 lists `analytics` among the canonical domains but the representative event set contains no `analytics.*` event, and §0.11 requires `job-ingest` to handle late arrivals and re-aggregation — an operation with observable consequences that nothing currently announces | §0.7 | This document assumes `akili.analytics.restatement.published` and `akili.analytics.backfill.completed` are required additions to the registry, so that a restatement is a fact consumers can react to rather than a silent rewrite |

---

**End of Part XIII.**

