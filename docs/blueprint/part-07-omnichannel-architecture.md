# PART VII — OMNICHANNEL ARCHITECTURE

**Status:** Conforms to Part 0 (canonical decisions). Where this document appears to extend Part 0, the extension is called out explicitly and requires an ADR.
**Scope:** the digital channel layer — `gw-channel`, `svc-conversation`, `svc-email`, `widget-web`. Voice signalling and media are Part VI. Ticketing depth is Annex A. Routing internals are Part VIII.
**Owner:** Communication plane.

---

## 7.1 The core thesis: own the channel layer

Canonical decision **D3** states it flatly — `gw-channel` with a Connector SDK is a **build**, and it is the single biggest architectural divergence from the closest observable competitor. This section states why, because it is the decision most likely to be re-litigated under delivery pressure, and the one where renting looks cheapest on the day you make it.

The rentable alternative is a hosted omnichannel ingestion layer — Zendesk Sunshine Conversations being the canonical example, and the component that our nearest observable competitor rents outright according to its own published subprocessor list. Renting it buys perhaps four weeks of engineering time in exchange for five permanent structural losses.

| Dimension | Rented channel layer (Sunshine Conversations class) | Owned `gw-channel` |
|---|---|---|
| **Data residency** | The channel component's processing region is the vendor's choice. For Sunshine Conversations that is USA/Canada. Every inbound WhatsApp body, every attachment, every phone number transits a US processor before it reaches our store. | Ingestion terminates inside the jurisdiction cell (§0.6). A Zambian or Ethiopian tenant's message never leaves the cell. Hard-localisation cells (`xx-1`) are possible **only** with an owned channel layer. |
| **Compliance posture** | Zambia DPA s.70(1) covers *processing*, not just storage — a US-hosted ingestion hop is a live breach question, not a paperwork question. Rwanda Art. 50 and Ethiopia 1321/2024 are equally unforgiving. Every EU-facing engagement inherits a second sub-processor into the TIA. | One fewer sub-processor on every SCC/TIA pack. `svc-compliance` can assert end-to-end custody of message content. This is the D7 margin argument made concrete. |
| **Per-message economics** | Rented layers meter per message or per MAU. The observable market price of a rented digital message is Amazon Connect's **$0.010 per chat message** and **$0.080 per email**; Twilio's WhatsApp BSP markup is **$0.005 per message inbound or outbound**. | Marginal cost is the carrier/platform fee plus compute. At Nigerian WhatsApp utility rates of **$0.0067/message**, our marginal cost *is* Meta's rate; a rented BSP layer at $0.005 adds **75%** on top of Meta's own cost. |
| **Channel roadmap** | USSD, Africa's Talking SMS, local aggregators and regional super-apps are not on a Western vendor's roadmap and never will be. USSD is the single most-used interactive channel in much of West and East Africa and no rented omnichannel layer offers it. | A new channel is a connector. USSD, Africa's Talking SMS, and any future local aggregator ship on our schedule, not a vendor's. |
| **Gross margin** | A per-message cost of goods that scales linearly with the customer's success, on a product whose price point must clear against a **$0.50–$0.70 per contact** human alternative (D6). | Channel COGS collapses to pass-through carrier fees. The platform fee is protected. |
| **Data ownership** | Message history, delivery receipts and identity graph live in the vendor's schema. Customer 360 (§7.7) becomes a federation problem across a boundary we do not control. | `svc-conversation` is the system of record. Identity resolution operates on complete first-party data. |

The decisive arithmetic: at **1,000,000 digital messages per month** — a single mid-sized BPO tenant — a rented layer priced at Connect's observable $0.010/message is **$10,000/month of pure COGS**. The owned path at that volume is one 360dialog number at **€49/month** flat with zero message markup, plus Meta's pass-through rates, plus compute that fits inside an existing OVH RISE-L box at **$177/month**. The rented layer costs more per month than the entire compute substrate of a jurisdiction cell.

The counter-argument — that building channel connectors is a long grind of vendor-specific quirks — is true and is exactly why §7.4 exists. The Connector SDK is the mechanism that converts an open-ended grind into a bounded, repeatable, days-not-months unit of work. The build is not "write ten integrations"; it is "write one framework and ten thin adapters".

**Non-negotiable consequence:** no code path in AKILI may depend on a channel-specific field. Every consumer downstream of `gw-channel` — `svc-routing`, `svc-ai-orchestrator`, `web-agent`, `svc-analytics` — sees only the canonical message envelope (§7.2) and the capability matrix (§7.3).

---

## 7.2 The canonical message envelope

The envelope is the contract that makes D3 affordable. Every connector's sole inbound job is to produce a valid envelope; every connector's sole outbound job is to render one. Nothing else in the platform knows what WhatsApp is.

The envelope lives in `packages/contracts` as a JSON Schema, is persisted by `svc-conversation` in the `message` table (time-partitioned by `pg_partman` per §0.3), and is the payload shape of `akili.conversation.message.received` and `akili.conversation.message.sent`.

### 7.2.1 Identity and addressing

| Field | Type | Semantics |
|---|---|---|
| `message_id` | ULID | Platform-assigned, monotonic, primary key. Never a provider id. |
| `tenant_id`, `organization_id` | UUID | Mandatory on every row (§0.6). RLS-enforced. |
| `conversation_id` | ULID | Owning conversation (§7.8). |
| `session_id` | ULID | Owning session — one continuous connected period (§0.14). |
| `channel_id` | UUID | Tenant-configured channel instance in `svc-config`. |
| `channel_type` | enum | `whatsapp`, `web_chat`, `webrtc_voice`, `email`, `sms`, `ussd`, `messenger`, `instagram`, `telegram`, `x_dm`, `apple_bm`, `google_bm`, `voice`. |
| `channel_account_ref` | string | The tenant's identity on that channel: WABA phone number id, Page id, IG professional account id, Telegram bot id, inbound mailbox, shortcode, service code. Multi-account per channel is mandatory — a BPO runs one WABA per end-client organisation. |
| `direction` | enum | `inbound`, `outbound`. |
| `sender` | participant ref | `{ kind: customer \| human_agent \| ai_agent \| system \| integration, actor_id, display_name, avatar_ref }`. |
| `recipient` | participant ref | Same shape. Group-capable channels carry an array. |
| `customer_id` | UUID, nullable | Resolved by `svc-customer` (§7.7). Null until resolution completes — never blocks ingestion. |
| `channel_identity` | object | The raw channel-scoped identity: `{ type: msisdn \| email \| platform_user_id \| visitor_token, value_hash, value_encrypted, display_hint }`. Stored hashed for lookup and encrypted for display; never logged in plaintext. |

### 7.2.2 External identifiers and threading

| Field | Type | Semantics |
|---|---|---|
| `external_message_id` | string | Provider's id (WhatsApp `wamid`, Message-ID header, Telegram `message_id`). Unique per `(channel_id, external_message_id)` — the idempotency key for inbound dedup. |
| `external_thread_id` | string, nullable | Provider thread handle where one exists (email `References` chain root, IG thread id). |
| `provider_conversation_ref` | string, nullable | Provider-side conversation grouping where billing depends on it. |
| `reply_to_message_id` | ULID, nullable | Internal quoted-message pointer. |
| `quoted_content_snapshot` | object, nullable | Denormalised excerpt of the quoted message, because the original may later be redacted or deleted. |
| `threading_keys` | string[] | Ordered list of keys the connector believes identify this thread: `msisdn:+234…`, `email-msgid:…`, `visitor:…`, `ticket-ref:AK-10233`. `svc-conversation` matches on these in declared priority order. This array is the entire threading mechanism — channel-agnostic by construction. |

### 7.2.3 Content parts

Content is **always an ordered array of typed parts**, never a string. A WhatsApp interactive reply, an email with three attachments and an inline image, and a plain SMS all use the same structure.

| Part type | Payload fields | Notes |
|---|---|---|
| `text` | `body`, `format` (`plain` \| `markdown_subset` \| `html_sanitised`), `truncated_from_length` | `markdown_subset` is our declared safe subset: bold, italic, strikethrough, monospace, ordered/unordered list, link. Rendering per channel is governed by §7.3. |
| `media` | `media_id`, `kind` (`image` \| `video` \| `audio` \| `voice_note` \| `document` \| `sticker`), `mime_type`, `bytes`, `filename`, `caption`, `duration_ms`, `width`, `height`, `checksum_sha256`, `storage_ref`, `transcode_variants[]`, `scan_verdict` | `storage_ref` is R2 or per-jurisdiction S3. `scan_verdict` from the AV/content scan gate — media is never surfaced to an agent before verdict. |
| `location` | `lat`, `lon`, `accuracy_m`, `label`, `address`, `is_live` | |
| `contact_card` | `name`, `phones[]`, `emails[]`, `org` | WhatsApp/Telegram contact shares. |
| `interactive_request` | `interaction_kind` (`quick_replies` \| `buttons` \| `list` \| `carousel` \| `form` \| `url_button` \| `call_button` \| `flow`), `options[] { option_id, label, description, payload, media_ref }`, `header`, `footer`, `degradation_hint` | Emitted outbound. `degradation_hint` tells the renderer how to collapse the interaction on a low-capability channel. |
| `interactive_response` | `responds_to_message_id`, `option_id`, `payload`, `free_text_fallback` | Inbound. `free_text_fallback` carries the raw text when the customer typed "2" instead of tapping. |
| `template_ref` | `template_id`, `template_version`, `provider_template_name`, `language`, `category` (`marketing` \| `utility` \| `authentication` \| `service`), `variables{}`, `approval_state` | The billable object on WhatsApp. Category drives cost (§7.11). |
| `system` | `event_kind` (`joined`, `left`, `transferred`, `session_expired`, `channel_switched`, `ai_disclosure`, `consent_captured`, `recording_started`, `redaction_applied`), `payload{}` | System parts are first-class messages so the transcript is complete and the AI-disclosure ledger (§0.10.1) has a message to point at. |
| `reference` | `entity_type` (`ticket` \| `order` \| `article` \| `payment`), `entity_id`, `display_ref` | Used when a channel needs a human-readable reference (§7.10). |

### 7.2.4 Delivery state, reactions, edits

| Field | Type | Semantics |
|---|---|---|
| `delivery_state` | enum | `queued` → `submitted` → `accepted_by_provider` → `delivered` → `read` (terminal-happy); `failed`, `rejected_by_policy`, `expired`, `suppressed` (terminal-sad). Monotonic: a later provider callback may never move state backwards. |
| `delivery_attempts` | int | Incremented per submission attempt; retry policy in §7.12. |
| `failure` | object, nullable | `{ taxonomy_code, provider_code, provider_message, retryable, retry_after_ms, remediation_hint }`. Taxonomy in §7.4.5. |
| `reactions` | array | `{ actor_ref, emoji, applied_at, removed_at }`. Reactions are mutations on the target message, not new messages, so they do not create work items. |
| `edit_history` | array | `{ revision, edited_at, previous_content_digest }`. Original content is retained per retention class; the digest proves what changed without duplicating body text. |
| `deleted_at`, `deleted_by`, `deletion_scope` | ts / ref / enum | `customer_side`, `agent_side`, `both`. Channel deletion semantics differ wildly; the envelope records intent and the connector honours what the channel permits. |

### 7.2.5 Timestamps and clock skew

Five distinct times, all RFC3339 UTC, all stored:

| Field | Source | Use |
|---|---|---|
| `provider_timestamp` | Provider payload | Untrusted. Display only after skew correction. |
| `received_at` | `gw-channel` ingest edge | **Authoritative ordering key.** Assigned before any parsing. |
| `persisted_at` | `svc-conversation` write | Durability boundary; the ack point for the 500 ms ingest SLO. |
| `delivered_at`, `read_at` | Provider callbacks | Receipt semantics; per-channel availability in §7.3. |
| `client_composed_at` | Widget / agent desktop | Optimistic-UI reconciliation. |

**Clock-skew handling.** Providers lie about time — Telegram and Meta both emit timestamps that can precede or trail our edge by seconds, and email `Date:` headers are attacker-controlled. Rules:

1. Ordering within a conversation uses `(received_at, message_id)` — never `provider_timestamp`. ULID monotonicity breaks ties inside the same millisecond.
2. `gw-channel` maintains a per-`channel_account_ref` rolling skew estimate (median of `received_at − provider_timestamp` over the last 500 events) as `provenance.clock_skew_ms`.
3. If `|skew| > 300 s`, the message is flagged `timestamp_suspect`, `received_at` is used for all logic, and the connector health signal degrades.
4. Outbound-then-inbound races (customer replies to a message we have not yet marked `accepted_by_provider`) are resolved by `received_at`; the reply is never reordered behind its trigger.
5. Analytics grain in ClickHouse uses `received_at`; SLA timers in `svc-sla` use `persisted_at`. Neither ever uses provider time.

### 7.2.6 Language, redaction, provenance

| Field | Type | Semantics |
|---|---|---|
| `language_detected` | BCP-47 | From `svc-language`. |
| `language_confidence` | 0–1 | Below the per-tenant threshold the message is treated as `und` and routed by channel default. |
| `language_tier` | T1–T4 | Copied from the `svc-language` registry (§0.9) at write time so downstream consumers need no lookup. A T4 message must not reach `svc-ai-orchestrator` for resolution. |
| `script`, `direction_hint` | enum | `ltr` / `rtl` — drives widget and desktop rendering for Arabic. |
| `translation` | object, nullable | `{ target_language, translated_parts[], engine, engine_version, back_translation_score }` — never overwrites source content. |
| `redaction` | object | `{ state: none \| pending \| applied, rules_applied[], spans[] { part_index, start, end, class, replacement_token }, applied_by, applied_at }`. Redaction is **span-based on a retained original**, not destructive, until retention enforcement deletes the original. `svc-guardrail` owns the spans; `gw-channel` applies them before any egress. |
| `pii_classes_present` | string[] | `pan`, `msisdn`, `email`, `national_id`, `dob`, `address`, `health`, `biometric`. Drives per-jurisdiction routing decisions in `gw-llm`. |
| `provenance` | object | `{ connector_name, connector_version, sdk_version, webhook_delivery_id, signature_verified, signature_algorithm, ingest_node, raw_payload_ref, raw_payload_retained_until, replay_of_message_id, clock_skew_ms, provider_account_ref }`. |
| `billing` | object | `{ billable_category, provider_charge_currency, provider_charge_amount, charge_source: provider_reported \| rate_card_estimate, rate_card_version }`. Populated when the provider reports a charge or a rate card applies; feeds `akili.billing.usage.metered`. |
| `compliance` | object | `{ consent_basis_id, disclosure_message_id, policy_guards_evaluated[], policy_guard_verdict, jurisdiction }`. |

`raw_payload_ref` points at the immutable original provider payload in object storage, retained for a short window (default 7 days, per-jurisdiction override) purely for replay and dispute resolution. Retention of the raw payload is a distinct retention class from the message body, because the raw payload contains provider metadata we do not want in a DSAR export.

### 7.2.7 Why this makes "add a channel without redesigning the core" true

```
  provider webhook            connector                 canonical envelope        everything else
 ┌──────────────────┐   ┌──────────────────────┐   ┌────────────────────────┐   ┌───────────────────┐
 │ WhatsApp Cloud   │──▶│ inbound normalise    │──▶│ identity + threading   │──▶│ svc-conversation  │
 │ Telegram Bot API │──▶│ signature verify     │   │ content parts          │   │ svc-routing       │
 │ Meta Messenger   │──▶│ idempotency          │   │ delivery state         │   │ svc-ai-orch.      │
 │ Africa's Talking │──▶│ media fetch          │   │ language + tier        │   │ web-agent         │
 │ widget-web       │──▶│ session window       │   │ redaction spans        │   │ svc-analytics     │
 └──────────────────┘   └──────────────────────┘   │ provenance             │   └───────────────────┘
        capability matrix ◀── declared by ─────────┘ (single schema)
```

Three properties do the work. **One** — the envelope has no channel-specific fields; anything channel-specific lives in `provenance` or the capability matrix, both of which are data. **Two** — content is a typed part array, so a channel that adds a new content kind adds a part type additively (§0.7: schema evolution is additive-only) rather than changing existing consumers. **Three** — capability is declared, not inferred, so a consumer asks "may I send buttons here?" instead of branching on `channel_type`. The number of `switch (channel_type)` statements permitted outside `services/gw-channel/connectors/` is zero, and a CI lint enforces it.

---

## 7.3 Channel capability model

Every connector publishes a **capability descriptor**, versioned alongside the connector, stored in `svc-config` and cached in the NATS JetStream KV bucket. It is served to `web-agent`, `svc-ai-orchestrator`, `svc-agent-assist` and `widget-web` on session start and invalidated by `akili.config.channel.updated`.

### 7.3.1 Capability matrix (MVP + V1 channels)

Legend: ● full · ◐ partial/constrained · ○ none · † template/approval required

| Capability | WhatsApp | Web chat | Email | SMS | USSD | Messenger | Instagram | Telegram | X DM | WebRTC voice |
|---|---|---|---|---|---|---|---|---|---|---|
| Rich text | ◐ (bold/italic/strike/mono) | ● | ● (HTML) | ○ | ○ | ○ | ○ | ● (MarkdownV2/HTML) | ○ | n/a |
| Markdown subset | ◐ | ● | ● | ○ | ○ | ○ | ○ | ● | ○ | n/a |
| Attachments | ● | ● | ● | ○ | ○ | ● | ● | ● | ◐ | ○ |
| Max attachment size | 16 MB media / 100 MB doc | 25 MB (our limit) | 25 MB (our limit) | ○ | ○ | 25 MB | 25 MB | 50 MB (bot API) | ◐ | n/a |
| Image / video / audio / doc | ●/●/●/● | ●/●/●/● | ●/●/●/● | ○ | ○ | ●/●/●/● | ●/●/●/○ | ●/●/●/● | ●/●/○/○ | ○ |
| Voice notes | ● | ● | ○ | ○ | ○ | ● | ● | ● | ○ | n/a |
| Typing indicator | ◐ (outbound only) | ● | ○ | ○ | ○ | ● | ● | ● | ○ | n/a |
| Read receipts | ● | ● | ○ | ○ | ○ | ● | ◐ | ○ | ○ | n/a |
| Delivery receipts | ● | ● | ◐ (DSN only) | ◐ (carrier DLR) | ○ | ● | ● | ◐ | ○ | n/a |
| Reactions | ● | ● | ○ | ○ | ○ | ● | ● | ● | ○ | n/a |
| Reply-to / quoting | ● | ● | ● (References) | ○ | ○ | ● | ● | ● | ○ | n/a |
| Message edit | ○ | ● | ○ | ○ | ○ | ○ | ○ | ● | ○ | n/a |
| Message delete | ◐ (own, time-bound) | ● | ○ | ○ | ○ | ◐ | ◐ | ● | ◐ | n/a |
| Quick replies | ● (≤3 buttons) | ● | ○ | ○ | ● (numbered menu, native) | ● | ● | ● (inline kb) | ○ | n/a |
| Buttons (URL/call) | ● | ● | ◐ (link only) | ○ | ○ | ● | ● | ● | ○ | n/a |
| List / carousel | ● (list ≤10) | ● | ○ | ○ | ◐ (paged menu) | ● | ◐ | ◐ | ○ | n/a |
| Forms | ● (Flows) | ● (native) | ○ | ○ | ● (sequential prompts) | ○ | ○ | ◐ (webapp) | ○ | n/a |
| Session window | 24 h service window | connection-scoped | none | none | **60–180 s hard** | 24 h | 24 h | none | 24 h | call-scoped |
| Proactive outbound | †template | ◐ (if connected) | ● | ● | **○ (pull-only)** | †message tag | †human agent tag | ● | ◐ | ● (click-to-call) |
| Template required outbound | ● | ○ | ○ | ○ | n/a | ◐ | ◐ | ○ | ○ | n/a |
| Character limit | 4,096 body / 1,024 caption | 8,000 (our limit) | none | 160 GSM-7 / 70 UCS-2 per segment | **182 per screen** | 2,000 | 1,000 | 4,096 | 10,000 | n/a |
| Agent identity display | ○ (WABA name only) | ● (name + avatar) | ● (From display) | ○ | ○ | ○ (Page name) | ○ (IG handle) | ○ (bot name) | ○ | ● |
| End-user identity available | MSISDN + profile name | anonymous → identified | email + display name | MSISDN only | **MSISDN (network-supplied)** | scoped PSID + name | scoped IGSID + handle | Telegram id + handle | handle | widget-supplied |
| Concurrent-session model | async | sync | async | async | **sync blocking** | async | async | async | async | sync |

USSD's 182-character screen limit and 60–180 second network session are the two hardest constraints anywhere in the matrix and they are the reason USSD gets first-class treatment rather than being bolted onto SMS.

### 7.3.2 How consumers use the matrix

`web-agent` reads the descriptor and **removes affordances rather than letting an agent compose an impossible message**. The composer for an SMS conversation has no attachment button, shows a live GSM-7/UCS-2 segment counter, and warns before a fourth segment. The composer for WhatsApp outside an open service window disables free text entirely and offers only approved utility/service templates, with the estimated per-message charge shown inline from the rate-card version in `billing.rate_card_version`.

`svc-ai-orchestrator` receives the descriptor as part of its session context and constrains generation before it happens — the model is instructed with the actual limits, and the emitted `interactive_request` is validated against the descriptor before rendering. If the model proposes six quick replies for WhatsApp (max three), the orchestrator does not truncate silently; it re-renders through the degradation ladder and records the event.

**The degradation ladder** is declared per interaction kind, evaluated top-down until a supported form is found:

| Interaction | Ladder |
|---|---|
| `buttons` (≤3) | native buttons → quick replies → **numbered list in text with an instruction line** ("Reply 1 for Balance, 2 for Statement") → plain question |
| `list` (≤10) | native list → paged buttons (3 per page + "More") → numbered text list, paged at the channel's character limit → plain question |
| `carousel` | native carousel → list → sequence of media+caption messages → text summary with links |
| `form` | native form (Flows / widget form) → sequential single-field prompts with validation per turn → link to `web-portal` form |
| `url_button` | native URL button → link in text (with short-link where character-limited) |
| `call_button` | native call button → "Call us on +234…" text → callback offer |
| `media` unsupported | inline media → link to a signed, expiring URL → text description of the attachment |
| `typing indicator` unsupported | drop silently, no error |
| `read receipt` unsupported | suppress the read-status UI element; do not fabricate it |

Three rules make degradation safe. First, an `interactive_request` always carries a `degradation_hint` naming the semantic intent (`choose_one`, `confirm`, `collect_fields`) so the fallback preserves meaning rather than layout. Second, the numbered-list fallback registers a **response map** in Valkey keyed on `(conversation_id, message_id)` with the channel's session TTL, so an inbound "2" is resolved back to `option_id` and emitted as a proper `interactive_response` — the AI and the workflow engine never see a bare "2". Third, degradation is **recorded**, not silent: the message carries `provenance.degraded_from` and `svc-analytics` reports degradation rates per channel, because a high degradation rate on a growing channel is a connector roadmap signal.

A capability the channel lacks is never a failure. `gw-channel` returns HTTP 422 with a taxonomy code only when the requested content cannot be degraded at all — practically, only unsupported media on a text-only channel with media links disabled by tenant policy.

---

## 7.4 The Connector SDK

`packages/connector-sdk` is a framework, not a library of integrations. It supplies the transport server, webhook plumbing, idempotency store, retry engine, rate limiter, media pipeline, session-window tracker, health reporter and replay harness. A connector supplies only channel-specific behaviour. The SDK is versioned semantically and connectors declare the SDK major they target.

### 7.4.1 Required behaviours

Eleven behaviours are mandatory. A connector missing any one fails its contract test and cannot be registered.

| # | Behaviour | Required data / obligations |
|---|---|---|
| 1 | **Inbound normalisation** | Map one provider event to zero or more envelopes. Must be total: an unrecognised event type produces a `system` part with `event_kind: unmapped_provider_event` and the raw payload reference, never a dropped message and never an exception. Must be pure and side-effect free so it is replayable. |
| 2 | **Outbound rendering** | Map one envelope plus the capability descriptor to one or more provider API calls. Must apply the degradation ladder, enforce character and part limits, and return a per-part mapping of `message_id → external_message_id` so receipts can be correlated. |
| 3 | **Webhook verification** | Declare the verification handshake (Meta's `hub.challenge`, a token echo, a subscription confirmation) and complete it idempotently. Re-verification must not disturb live traffic. |
| 4 | **Signature validation** | Declare algorithm, header, secret reference and canonicalisation. Validate on the **raw body before parsing**. A failed signature is a 401, is counted, and is never processed. Absence of a signature scheme on a channel is declared explicitly as `signature: none` with a compensating control (IP allow-list or shared-secret path token) — it may not be left unspecified. |
| 5 | **Idempotency** | Declare the provider dedup key. Inbound: `(channel_id, external_message_id)` unique index plus a Valkey seen-set with a 26-hour TTL for hot-path rejection. Outbound: caller-supplied `idempotency_key` persisted with the result for 24 hours; a repeat returns the original result without re-sending. Both directions must be exactly-once observable, at-least-once internally. |
| 6 | **Media fetch / upload** | Inbound: fetch by provider handle within the provider's URL validity window, verify declared MIME against sniffed MIME, enforce size caps, checksum, scan, store to the cell's object storage, then emit. Outbound: upload or pre-register media, honour per-channel format and size constraints, transcode where required (declared transcode profile per channel), cache the provider media handle for reuse. |
| 7 | **Rate-limit handling** | Declare published limits per endpoint class and per account. Implement a token bucket in Valkey keyed on `channel_account_ref` and endpoint class, plus reactive backoff on 429/`retry_after` with full jitter: base 1 s, factor 2, cap 5 min, ceiling 24 h total. Rate-limited outbound is **queued, never dropped** (§7.12). |
| 8 | **Session-window tracking** | Declare window semantics: trigger event, duration, what re-opens it, what may be sent inside versus outside, and the billing consequence of each. Maintain window state in Valkey with a Postgres shadow for audit, emit `akili.conversation.session.expiring` at a configurable pre-warning and `akili.conversation.session.expired` at close. |
| 9 | **Error taxonomy mapping** | Map every provider error to the canonical taxonomy (§7.4.5). An unmapped provider error maps to `provider_unknown`, is retried conservatively, and raises a connector-health warning naming the unmapped code — so unmapped errors surface as work rather than silent misbehaviour. |
| 10 | **Health reporting** | Emit a structured health snapshot every 30 s: provider reachability, signature failure rate, 4xx/5xx rates by class, current rate-limit headroom, webhook lag (now − `provider_timestamp` p95), outbound queue depth and age, session-window population, account standing where the provider exposes it. Drives `/readyz` and `akili.integration.connector.health_changed`. |
| 11 | **Replay** | Given a stored raw payload, re-run normalisation and produce a byte-identical envelope modulo `message_id`, `received_at` and `provenance.replay_of_message_id`. Replay is the mechanism for backfilling a connector bug fix and is a mandatory contract test. |

### 7.4.2 Connector lifecycle

```
 registered ──▶ verifying ──▶ active ──┬──▶ degraded ──┬──▶ active
                                       │              └──▶ suspended
                                       ├──▶ rate_limited ──▶ active
                                       ├──▶ paused (tenant/operator) ──▶ active
                                       └──▶ suspended (provider action) ──▶ recovering ──▶ active
                                                                                └──▶ terminated
```

| State | Inbound | Outbound | Trigger out |
|---|---|---|---|
| `registered` | rejected | rejected | credentials + capability descriptor accepted |
| `verifying` | accepted, buffered | rejected | webhook handshake succeeds |
| `active` | accepted | sent | — |
| `degraded` | accepted | sent with elevated retry | health snapshot breaches thresholds; recovers on two clean windows |
| `rate_limited` | accepted | queued | bucket exhausted; recovers on refill |
| `paused` | accepted, buffered | queued | operator or tenant action; used during credential rotation |
| `suspended` | accepted, buffered | **blocked** | provider account action (§7.12.2). Requires human clearance to leave. |
| `recovering` | accepted | drained at reduced rate | provider reinstates; drains oldest-first with a rate ceiling |
| `terminated` | rejected with receipt | rejected | tenant removes the channel; history retained per retention class |

Inbound is accepted in every state except `registered` and `terminated`. That is the store-and-forward guarantee (§7.12.2): we never refuse a customer's message because our egress is broken.

### 7.4.3 Versioning

Connectors carry two versions: **connector version** (semver, our code) and **provider API version** (the provider's, e.g. a Graph API version string). Both are recorded in `provenance` on every message, which is what makes a post-hoc "why did this render wrongly in March" question answerable.

Rules: a connector may support at most two provider API versions concurrently, with the older marked deprecated and an expiry date in the registry. Provider API upgrades run as a canary by `channel_account_ref` — one internal account, then 5% of tenant accounts, then all — with automatic rollback on error-rate regression. Capability descriptor changes are additive within a connector major; removing a capability is a major bump and triggers a `svc-config` migration that recomputes affected tenant channel configurations and notifies `web-admin`.

### 7.4.4 Adding a channel in days

The bounded work for a new text channel:

| Step | Deliverable | Typical effort |
|---|---|---|
| 1 | Capability descriptor and session-window declaration | 0.5 day |
| 2 | Inbound normaliser + fixture corpus (≥30 recorded payloads) | 1–2 days |
| 3 | Outbound renderer + degradation ladder bindings | 1–2 days |
| 4 | Signature/verification module | 0.5 day |
| 5 | Error taxonomy mapping table | 0.5 day |
| 6 | Rate-limit and media profile declaration | 0.5 day |
| 7 | Contract-test suite pass (generic suite, no new test code) | 0.5 day |
| 8 | Sandbox/mock provider definition for CI | 0.5 day |

Five to eight engineering days for a channel resembling one we already support; two to three weeks for a channel with a genuinely novel interaction model (USSD was the novel one — synchronous, stateful, screen-budgeted). The SDK earns its keep from connector three onwards.

### 7.4.5 Error taxonomy

Canonical, closed set. Every provider error maps here; the taxonomy determines retry behaviour and agent-visible messaging.

| Code | Meaning | Retry | Agent-visible |
|---|---|---|---|
| `auth_invalid` | Credentials rejected/expired | no | yes — admin action |
| `auth_scope_missing` | Permission not granted | no | yes — admin action |
| `signature_invalid` | Inbound signature failed | n/a | no — security alert |
| `rate_limited` | Provider throttle | yes, honour `retry_after` | no |
| `session_window_closed` | Free-form send outside window | no — convert to template path | yes — offers template |
| `template_not_approved` | Template missing/rejected | no | yes |
| `template_param_mismatch` | Variable count/type wrong | no | yes — defect |
| `recipient_unreachable` | Number not on channel / deregistered | no | yes |
| `recipient_opted_out` | Blocked by consent state or provider block | no | yes |
| `content_rejected_policy` | Provider policy rejection | no | yes — compliance |
| `content_too_large` | Size/character breach | no — degrade and resend | no |
| `media_fetch_failed` | Inbound media unavailable | yes, bounded (§7.12.2) | yes — placeholder |
| `media_unsupported` | Format not accepted | no — transcode or link | no |
| `provider_unavailable` | 5xx / timeout / DNS | yes to 24 h | after 15 min |
| `provider_account_suspended` | Account action | no — connector `suspended` | yes — P1 |
| `provider_unknown` | Unmapped | yes, conservative | after 15 min |
| `internal_error` | Our defect | yes | after 15 min |
| `policy_guard_blocked` | Our own guard refused the send (§7.5.5) | no | yes — with reason |

---

## 7.5 Per-channel connector design

### 7.5.1 Voice — pointer

PSTN and SIP voice is Part VI (`gw-voice`, `svc-telephony`, Kamailio + LiveKit SIP). Voice enters this document only where it touches conversation identity: a call leg produces `voice_inbound`/`voice_outbound` work items, and `gw-voice` writes `system` and `transcript`-derived messages into the same `conversation` when identity resolution (§7.7) links the calling MSISDN to an existing customer. Channel-switch continuity (§7.8.5) treats a voice session as one session inside a conversation exactly as a chat visit is. The economics that govern voice — the 15.9× Nigerian and 20.4× Kenyan termination spreads between Twilio and Africa's Talking — belong to D1 and Part VI.

### 7.5.2 Email — pointer with envelope obligations

`svc-email` owns MIME. It is a peer of `gw-channel`, not a connector inside it, because MIME parsing, thread reconstruction, bounce/DMARC handling and attachment extraction are a domain rather than an adapter. `svc-email` emits the same canonical envelope and the same `akili.conversation.message.received` event, and `svc-conversation` cannot tell the difference.

Envelope-level obligations: `threading_keys` derived in priority order from (1) our `Reply-To` plus-address token, (2) `In-Reply-To`/`References` chain, (3) subject-line ticket reference `[AK-nnnnn]`, (4) `(from_address, normalised_subject)` within a configurable window; `external_message_id` = RFC 5322 `Message-ID`; inline images become `media` parts with `content_id` preserved for HTML rewriting; quoted-reply trimming produces a `text` part with `truncated_from_length` set and the full body retained; DSN and DMARC reports become `system` parts against the original outbound message rather than new inbound conversations. Delivery receipts are DSN-only — email has no read receipt and the capability matrix says so, so the agent desktop never displays one.

### 7.5.3 Live chat / website messaging

| Aspect | Design |
|---|---|
| Transport | WebSocket to `svc-realtime` for the live path; HTTPS POST fallback with long-poll for restrictive networks and for the offline queue drain. Widget never talks to `gw-channel` directly — `svc-realtime` terminates the socket and forwards to the `web_chat` connector. |
| Auth | Unauthenticated visitor: signed, short-lived visitor token minted by the widget bootstrap endpoint against the tenant's public site key, bound to origin and IP-prefix. Authenticated visitor: host page supplies a JWT signed with the tenant's shared secret carrying `external_customer_id`, `email`, `msisdn` claims — this is the deterministic identity signal for §7.7. |
| Session window | Connection-scoped. A dropped socket does not end the session: a 5-minute grace with the same `session_id` on reconnect; beyond that a new session in the same conversation. |
| Rate limits | Ours to set: 20 messages/minute/visitor, 5 file uploads/session, 1 MB/s per socket, 100 sockets/minute/IP-prefix at the edge. |
| Media | Direct-to-storage upload via pre-signed URL; the widget never proxies bytes through the API. AV scan gate before agent visibility. |
| Identity signals | Visitor token, host-page JWT claims, page URL and referrer, prior conversation cookie, email/phone captured in a pre-chat form. |
| Failure modes | Third-party CSP blocking the bootstrap script; host-page CSS leakage (mitigated by Shadow DOM); mobile Safari socket suspension on backgrounding; corporate proxies stripping WebSocket upgrade; clock skew on the client affecting optimistic ordering. |
| Cost | Zero marginal provider cost. This is the cheapest channel we operate and the reason the widget is an MVP channel. |

### 7.5.4 WebRTC voice widget

Same widget bundle, same session, an audio call instead of text. Signalling via `svc-realtime`, media via self-hosted LiveKit SFU with **Cloudflare Realtime TURN** for relay at **$0.05/GB egress with 1,000 GB free** — approximately **46,000 free audio call-hours** at Opus rates, which removes SFU/TURN cost from the MVP model almost entirely (§0.3). Work item type `voice_webrtc`, concurrency cost 1.0, TTFAB SLO identical to PSTN (p50 < 800 ms, p95 < 1,500 ms) because the customer cannot tell which transport they are on.

Connector obligations: microphone permission pre-flight with a degraded path to "request a callback" if denied; codec negotiation constrained to Opus mono at 24 kbps to match the SFU cost model; network-quality telemetry surfaced to the agent; automatic PSTN-callback offer after two failed ICE negotiations; `system` parts for call start, hold, transfer and end written into the same conversation, so the transcript is unified with the chat that preceded it.

### 7.5.5 WhatsApp

The highest-value and highest-constraint channel in these markets.

**BSP decision.** Three viable paths, and the choice is per-tenant configuration in `svc-config`, not a platform-wide commitment — the connector abstracts the BSP behind one interface.

| Path | Fee above Meta | Throughput | Operational reality |
|---|---|---|---|
| **Meta Cloud API direct** | **$0** | Standard tier | We hold the WABA relationship, embedded signup, number hosting, template submission and appeals. Most control, most operational burden, zero markup. |
| **360dialog** | **€49/month per number** (Regular, <4 h support SLA); **€99** (Premium, <30 min SLA + pre-verification); **€249** (High Throughput, **1,000 msg/s** versus standard **80 msg/s**). Partner Platform: €250/mo + €49/channel (Starter) → €1,000/mo + €15/channel (Premium). | 80 → 1,000 msg/s | **Zero message markup — Meta fees pass straight through.** The correct default for Africa-focused volume. |
| **Twilio** | **$0.005 per message**, inbound or outbound. Utility outside window $0.0034; authentication $0.0034 charged even in-window. | High | Convenient, and punitive here. |

**Break-even:** Twilio's $0.005/message against 360dialog's €49 flat means **360dialog wins above roughly 9,800 messages/month per number** (at €≈$ parity). Below that, Twilio is cheaper and the €49 is dead weight — which is exactly the small-tenant case, so the connector supports both and `web-admin` shows the crossover.

**The punchline for emerging markets:** at the Nigerian utility rate of **$0.0067/message**, Twilio's $0.005 platform fee is **75% of Meta's own cost**. On low-value transactional traffic — an OTP, a delivery notification, a balance alert — a BSP markup of that proportion is not a convenience premium, it is a structural margin transfer. Any Africa-focused high-volume deployment defaults to 360dialog or Cloud API direct.

**Meta rate card (per message, USD, Aug 2026).** Service messages have been free for all businesses since 1 Nov 2024; billing has been per-message rather than per-24-hour-conversation since 1 July 2025; utility is free inside an open customer-service window; authentication is charged even inside it; volume tiers are market-and-category specific and reset monthly.

| Market | Marketing | Utility | Authentication | Auth-International | Service | Marketing ÷ Utility |
|---|---|---|---|---|---|---|
| Nigeria | 0.0516 | 0.0067 | 0.0067 | 0.0750 | free | 7.7× |
| Kenya | 0.0225 | 0.0040 | 0.0040 | — | free | 5.6× |
| South Africa | 0.0379 | 0.0076 | 0.0076 | 0.0200 | free | 5.0× |
| Egypt | 0.0644 | 0.0036 | 0.0036 | 0.0650 | free | 17.9× |
| Rest of Africa (indicative) | 0.016–0.020 | 0.008–0.012 | — | — | free | ~2× |

South Africa's $0.0379/$0.0076 is triple-corroborated (BSP rate card, MyBroadband at ZAR 0.62/ZAR 0.12, Ominiflow); Nigeria, Kenya and Egypt are single-source and flagged as such. The research summarises the marketing-to-utility spread as 6–18×; the market-by-market ratios computed from the rate card are 5.0–17.9× and that is the range we model against. Either way the design conclusion is identical and it drives §7.11: **route re-engagement through utility templates, service replies or voice — never marketing templates.**

| Aspect | Design |
|---|---|
| Transport | Provider webhook → HTTPS POST to `gw-channel`; outbound REST to Cloud API or BSP. |
| Auth | System-user access token (Cloud API) or BSP API key; `X-Hub-Signature-256` HMAC-SHA256 over the raw body validated pre-parse. Token rotation via `svc-integration` credential brokerage with connector `paused` during rotation. |
| Session window | 24-hour customer-service window opened by any inbound customer message. Inside: free-form and non-template messages are free. Outside: template only, priced by category. Free-entry-point conversations carry 72 hours of free messaging. Window state per `(channel_account_ref, msisdn)` in Valkey with a Postgres shadow. |
| Rate limits | Per-number messaging throughput tiered by Meta and by BSP plan (80 msg/s standard, 1,000 msg/s on 360dialog High Throughput); separate quality-rating-driven send limits; separate Graph API call limits. Token bucket per number; campaign sends (§7.11) draw from a lower-priority bucket than conversational replies so a campaign can never starve a live conversation. |
| Media | Inbound by media id with a short-lived download URL — fetch immediately, never lazily, because the handle expires. 16 MB media / 100 MB document caps. Outbound uploads return reusable media handles; cache per `(channel_account_ref, checksum)` to avoid re-uploading the same PDF a thousand times in a campaign. |
| Identity signals | MSISDN (E.164, high-confidence deterministic), WhatsApp profile name (display only, unverified, never used for matching), `wa_id`. |
| Known failure modes | Template rejection or pause on quality signals; quality rating drop cascading into a reduced messaging tier; number migration between BSPs losing template approvals; 24-hour window expiring mid-conversation (§7.12.2); duplicate webhook delivery on Meta retries; account restriction or ban (§7.12.2); the same MSISDN being a different person after a SIM recycle. |

**iGaming policy guard — hard requirement.** Per Meta's Business Policy and the 27 Aug 2024 messaging-policy update, Real Money Gambling is permitted only in **Australia, India (with state-level carve-outs), Japan, Colombia, Mexico and Peru**. **No African country is on the permitted list.** Approval requires an application form plus explicit written approval from WhatsApp, and even for approved businesses **direct promotion and transaction of RMG services remain prohibited** — only support, transactional messages, onboarding and compliant informational content are allowed. 18+ age verification is mandatory and local licensing must be satisfied.

Part 0 §0.4 therefore designates WhatsApp as a **service channel only** for gambling verticals, with a hard guard in `gw-channel`. Implementation:

1. A tenant carries a `vertical` attribute; the `igaming` vertical sets `whatsapp_policy_profile = rmg_restricted` on every WhatsApp channel it owns.
2. Under that profile the connector **rejects at submit time**, before any provider call: any `template_ref` with `category = marketing`; any template whose approved body matched the prohibited-content classifier at approval time; any outbound in a campaign context; any message containing a deposit, bonus, odds, free-bet or promotional-offer signal per the `svc-guardrail` classifier.
3. Rejections return `policy_guard_blocked` with the policy citation, are logged to `svc-audit`, and emit `akili.compliance.signal.detected`. They are visible to the tenant in `web-admin` as a compliance event, not hidden as an error.
4. The guard is **not tenant-disableable**. Removing it requires a signed jurisdiction exception in `svc-compliance` referencing an actual written Meta approval document, and it still cannot enable `marketing` category.

The commercial consequence, stated plainly so nobody designs around it: for an African iGaming operator, WhatsApp is a support channel. Acquisition and promotion run on **voice and SMS**, which is what the architecture is built for.

### 7.5.6 Facebook Messenger

| Aspect | Design |
|---|---|
| Transport | Graph API webhooks; outbound Send API. Shares Meta webhook infrastructure and signature scheme with WhatsApp and Instagram — one signature module, three connectors. |
| Auth | Page access token per Page; app-level `X-Hub-Signature-256`. Page-scoped tokens must be re-consented when a tenant changes Page admin. |
| Session window | 24-hour standard messaging window from the last user interaction. Outside it, only permitted message tags (account update, post-purchase update, confirmed event update) or the human-agent tag, which extends to 7 days for human-handled support. Tag misuse is a Page-level policy risk. |
| Rate limits | Page-level Send API rate governed by follower count; Graph API app-level call limits shared across all Meta connectors — the token bucket is therefore **shared per Meta app**, not per connector, or one busy WhatsApp tenant throttles another tenant's Messenger. |
| Media | Attachment upload API with reusable attachment ids; 25 MB cap. |
| Identity | Page-Scoped ID (PSID) — **stable per Page, not across Pages**, and never an MSISDN. Cross-channel linking to a customer requires a separate signal (§7.7). |
| Failure modes | PSID churn when a tenant migrates Pages; message tag rejection; Page unpublished or restricted; app review lapse revoking `pages_messaging`. |
| Cost | No per-message Meta fee. |

### 7.5.7 Instagram DM

Shares Meta transport, signature and app-level rate budget with Messenger. Differences that matter: identity is an Instagram-Scoped ID (IGSID) tied to a professional account; the 24-hour window plus human-agent tag applies; **story mentions and story replies arrive as messages with an ephemeral media reference that expires in 24 hours**, so inbound media must be fetched immediately or it is gone; 1,000-character limit; no document attachments; read receipts are partial. Instagram is disproportionately important for consumer retail and D2C tenants in Nigeria, Kenya and Egypt, which is why it is V1 rather than V2.

### 7.5.8 Telegram

| Aspect | Design |
|---|---|
| Transport | Bot API. Webhook mode in production (long-polling only as a diagnostic fallback). |
| Auth | Bot token in the webhook path plus a `X-Telegram-Bot-Api-Secret-Token` header — Telegram provides **no HMAC signature**, so the compensating controls are the secret-token header, a high-entropy path segment and an IP allow-list, declared explicitly as `signature: none` per §7.4.1(4). |
| Session window | **None.** Telegram permits unsolicited outbound to any user who has started the bot. This makes it the cheapest proactive channel we have and the one most exposed to abuse — frequency capping (§7.11) is enforced by us because Telegram will not enforce it for us. |
| Rate limits | ~30 messages/second overall and ~1 message/second per chat (documented Bot API guidance); 20 messages/minute per group. Bucket per chat and per bot. |
| Media | Up to 50 MB via Bot API by file id; reusable file ids across sends; `getFile` for inbound download. |
| Identity | Numeric Telegram user id (stable, global), optional `@username` (mutable — never a matching key), optional phone number **only if the user explicitly shares a contact card**. |
| Failure modes | User blocks the bot (403 — must set consent state, not retry); bot token leakage; webhook certificate issues; MarkdownV2 escaping errors producing garbled text (mitigated by rendering through the SDK's markdown-subset serialiser, never string concatenation). |
| Cost | Free. |

### 7.5.9 X / Twitter DM

Scoped honestly: API access tiers and pricing have been volatile and no rate card was verifiable in the Aug-2026 research. The connector is **V2, entitlement-gated**, with a capability descriptor assuming the pessimistic case: 24-hour window semantics, image and video only, no reactions, read receipts or delivery receipts, 10,000-character body, handle-only identity (mutable, therefore never a deterministic matching key). The API tier is a tenant-supplied credential and the connector surfaces its quota consumption, because the tenant pays for it directly.

### 7.5.10 SMS and USSD

These are two channels, not one, and conflating them is the most common architectural error in platforms built for Western markets.

**SMS.**

| Aspect | Design |
|---|---|
| Transport | Provider webhook inbound (Africa's Talking, local aggregators, Twilio as fallback); REST outbound. Provider is per-country configuration under `svc-telephony`'s carrier abstraction, so the SMS connector inherits least-cost routing rather than reimplementing it. |
| Auth | Per-provider API key plus HMAC or IP allow-list depending on provider capability. |
| Session window | None. Consent state is the gate, not a window. |
| Rate limits | Per-provider and per-shortcode throughput; carrier-level throttling on long-code sends. Campaign traffic uses a separate bucket and a separate sender identity from transactional traffic wherever the country permits. |
| Media | None. MMS is not modelled — media degrades to a signed short link (§7.3.2). |
| Segmentation | 160 characters GSM-7, 70 UCS-2; concatenated segments are billed per segment and the composer shows the count. Non-Latin content (Arabic, Amharic) silently forces UCS-2 and halves capacity — the segment counter is script-aware, not length-only. |
| Identity | MSISDN only. Deterministic, high-confidence, and the strongest cross-channel key we have (§7.7). |
| Failure modes | Sender-ID registration requirements per country; DLR arriving hours late or never; number portability breaking carrier-based routing assumptions; SIM recycling attaching an MSISDN to a new person; DND registry blocking (Nigeria shortcode **2442**). |
| Cost | Per-country, per-provider; rated by `svc-telephony`. |

**USSD — first-class channel.**

USSD carries a large share of interactive customer self-service in Nigeria, Kenya, Ghana, Tanzania and Uganda because it works on every handset, needs no data bundle and no app install. It is also structurally unlike every other channel here, and the envelope had to accommodate it rather than the reverse.

| Aspect | Design |
|---|---|
| Transport | Synchronous HTTP request/response against a provisioned service code (`*384*NNN#`). The aggregator holds the network session open and **blocks waiting for our response**. There is no webhook-and-callback pattern — a slow response ends the customer's session. |
| Auth | Shared secret plus IP allow-list; the aggregator is the only permitted caller. |
| Session semantics | **Hard network session of roughly 60–180 seconds depending on the operator, with a per-request response deadline of a few seconds.** Session state is keyed on the aggregator's session id and held in Valkey with a TTL matching the operator window plus a small grace. State must be reconstructible from the message log, because losing it mid-menu is a dropped customer. |
| Screen budget | **182 characters per screen**, including the menu options and the trailing prompt. Content must be composed against this budget, not truncated to it. Long content paginates with an explicit "0. Back / 99. More" convention configured per tenant. |
| Interaction model | Numbered menus only. The USSD renderer is the canonical consumer of the degradation ladder: `buttons`, `list`, `carousel` and `form` all collapse to numbered menus and sequential prompts, with the response map resolving digits back to `option_id`. |
| Proactive | **Impossible.** USSD is pull-only. Nothing may be sent to a customer who has not dialled in. The capability descriptor declares `proactive: none` and the outbound path returns `content_rejected_policy` for any attempt. Where a tenant wants USSD-style engagement, the compliant pattern is an SMS invitation to dial the service code. |
| Concurrency | **Synchronous and blocking**, like voice. An AI or human agent handling a USSD session cannot be doing anything else. This is why USSD needs its own work-item type and a concurrency cost of 1.0 (§7.9). |
| Identity | Network-supplied MSISDN — no self-declaration, no spoofing at the aggregator boundary. USSD is consequently one of the **highest-trust identity signals** available and an excellent verification channel. |
| Failure modes | Session timeout mid-flow (the dominant failure — every flow must be resumable by re-dial with state recovered from the last completed step); aggregator timeout on our slow response, which we treat as an SLO breach with a dedicated p99 budget well inside the operator deadline; operator-specific screen-length and encoding quirks; duplicate requests when the aggregator retries a timed-out step. |
| Cost | **Africa's Talking publishes USSD session pricing from KES 0.25 to NGN 12 per session** (per-country). Session-based, not message-based — a design consideration for flow length, since a longer menu tree does not cost more but a re-dial does. |

USSD's per-request deadline is the tightest latency constraint in the digital channel layer. The AI path for USSD must therefore be pre-warmed, template-heavy and short-context, or it must not be AI at all; a T3/T4 language on USSD routes straight to a deterministic menu, never to a model.

### 7.5.11 Apple Messages for Business and Google Business Messages — V2

Both V2, both entitlement-gated. Each requires per-tenant brand registration and approval with verified business identity documents, and neither is available in the markets driving MVP revenue — note that Apple Messages is **not available in AWS `af-south-1`** for Amazon Connect, a useful signal about regional availability generally. They earn V2 for enterprise tenants with EU/US-facing consumer brands, where entry-point placement in Maps and Search has real value. Design obligations when built: a brand-registration state machine in `svc-config` with per-brand approval artefacts; capability descriptors with rich interactive types (list pickers, time pickers, and Apple Pay — a Tier 3 tool interaction under §0.10.5, therefore human-approved by default); opaque per-brand identity requiring the same non-deterministic linking path as PSID/IGSID.

---

## 7.6 The website messaging widget (`widget-web`)

### 7.6.1 Architecture and budget

Two-stage load. A **loader** of under 3 KB gzip is what the host page embeds: it reads configuration from data attributes, establishes the Shadow DOM host, renders the launcher, and does nothing else until interaction or a proactive trigger fires. The **core bundle** — Preact, state, transport, composer, media, i18n — loads on first interaction against a **hard ceiling of 60 KB gzip** (§0.3), enforced as a CI budget check that fails the build. Locale bundles, emoji data and the WebRTC module are separate chunks loaded on demand; the WebRTC module in particular is never in the initial payload because most visitors never call.

The 60 KB ceiling is a Lagos-3G constraint, not an aesthetic one. On a 200 kbps connection with 300 ms RTT, 60 KB is roughly 2.5 seconds to interactive; a React-based widget at 150 KB+ is over six seconds and the visitor is gone.

### 7.6.2 Isolation

Shadow DOM with a closed root. All styles are injected into the shadow root as a single constructed stylesheet with CSS custom properties for tenant theming; no host page selector can reach in and no widget style can leak out. No global variables beyond a single namespaced object. No global event handlers on `document` except a single passive listener behind a feature flag for proactive scroll triggers. No polyfills that patch built-ins. Fonts are host-system stacks by default — the widget never blocks on a webfont — with an optional tenant webfont loaded `font-display: swap` in the deferred chunk.

### 7.6.3 Offline queueing and reconnection

Outbound messages are written to IndexedDB with a client-generated `client_message_id` before any network attempt, rendered optimistically as `queued`, and drained in order on reconnect. That id becomes the outbound `idempotency_key` at `gw-channel`, so a message composed offline and retried across two reconnects is delivered exactly once. Reconnection uses exponential backoff with full jitter (1 s base, 30 s cap) plus immediate retry on `online` and on `visibilitychange` to visible — mobile Safari suspends sockets on backgrounding, and the retry-on-foreground path is what makes the widget feel reliable on a phone. On reconnect the widget requests messages after its last known `message_id`, so a long absence costs one delta fetch. Connection state is shown persistently and non-modally; queued messages are never silently dropped and never silently duplicated.

### 7.6.4 Visitor identification

| Stage | Mechanism | Identity strength |
|---|---|---|
| Anonymous | First-party `localStorage` visitor token plus a signed cookie fallback; scoped to the tenant's site key and origin | weak — device, not person |
| Semi-identified | Pre-chat form capturing name plus email or MSISDN, validated client-side and re-validated server-side | medium — self-declared |
| Identified | Host-page JWT signed with the tenant's shared secret carrying `external_customer_id`, `email`, `msisdn`, `locale`, `segment`, with `exp` and `aud` claims | **strong — deterministic** |
| Verified | Identified plus a channel-verified signal (OTP completed, or arriving from an authenticated portal session) | strongest — unlocks Tier 1+ tools per §0.10.5 |

Identity promotion is monotonic within a session and never silently demoted: a visitor who identifies mid-conversation triggers `akili.customer.identity.linked` and the conversation's `customer_id` is set, but an anonymous return visit on the same device does **not** automatically assume the identified customer unless the host page re-asserts the JWT. Cross-device linking happens only through §7.7's deterministic rules.

### 7.6.5 Page context, proactive triggers, forms, upload

**Page context** captured per message: current URL (path and whitelisted query parameters only — a per-tenant allow-list, because URLs in African e-commerce routinely carry MSISDNs and order references), page title, referrer, viewport, user agent, locale, timezone, and a bounded tenant-defined custom-attributes object. Full journey capture (page sequence, time on page, cart value) is opt-in per tenant, is subject to consent state, and is retained under its own retention class.

**Proactive triggers** evaluate client-side against a rule set delivered with the loader configuration: time on page, scroll depth, exit intent, URL pattern, referrer, returning-visitor status, cart-value threshold, and a server-pushed trigger for a queued outbound message. Every trigger is gated by business hours from `svc-config`, by current queue availability (never invite a chat into a 40-minute wait), by a per-visitor frequency cap, and by a dismissal memory that suppresses re-invitation for a configurable period. Triggers are marketing surfaces and therefore fall under the consent rules of §7.11 wherever they collect data.

**Pre-chat and in-chat forms** are declarative field definitions from `svc-config`, rendered natively in the widget, with client and server validation, per-field PII classification, and conditional visibility. In-chat forms are the widget's rendering of the `form` interaction kind, which is what lets the same AI flow run as a WhatsApp Flow, a widget form and a sequence of USSD prompts.

**File upload** is direct-to-storage via a pre-signed URL with a per-tenant MIME allow-list, a 25 MB default cap, client-side image downscaling before upload (a decisive bandwidth win on mobile), progress and cancel, AV scan gate before the agent sees anything, and a clear error path when the scan verdict is adverse.

### 7.6.6 Accessibility, i18n, RTL

WCAG 2.2 AA as the contract: full keyboard operation with a visible focus ring and documented tab order; the message list as an ARIA live region with polite announcements and a "new messages" affordance rather than forced scroll; focus trap while open, restored to the launcher on close; 4.5:1 contrast enforced against tenant theme colours by a build-time check that rejects a failing palette; `prefers-reduced-motion` honoured; 44×44 px minimum targets; screen-reader labels for every state including connection and delivery status.

i18n covers UI strings, date/time and number formatting and pluralisation, with locale chunks loaded on demand. RTL is a full mirror driven by CSS logical properties throughout — no `left`/`right` in the stylesheet — with bidirectional isolation on interpolated user content so an Arabic message containing a Latin order reference renders correctly. Language precedence: visitor choice, host-page configuration, `navigator.language`, tenant default.

### 7.6.7 Hosting the call button

The WebRTC call button lives in the same widget, the same Shadow DOM and the same session. Pressing it does not open a new context: it requests microphone permission, joins a LiveKit room, and writes `system` parts into the **same conversation** the visitor was already typing in. The agent sees one conversation containing chat messages and a voice session. The call button is capability-gated (hidden when `svc-presence` reports no voice capacity, outside voice business hours, or on a browser without the required WebRTC support), and the degraded path is always an explicit callback request rather than a dead button.

---

## 7.7 Identity resolution across channels

`svc-customer` owns this. It is the mechanism behind Customer 360 and it is the highest-consequence data operation in the platform: a wrong merge exposes one customer's history to another and is a reportable breach under POPIA, the NDPA and every other regime in scope.

### 7.7.1 Model

```
customer (person)
   └── customer_identity (n)
         { identity_type, value_hash, value_encrypted, channel_scope,
           verification_state, confidence, first_seen, last_seen,
           source_signal, jurisdiction, consent_ref }
```

Identity types and their properties:

| Type | Uniqueness | Verifiable | Stability | Matching use |
|---|---|---|---|---|
| `msisdn` | global | yes (OTP, USSD network-supplied, inbound call ANI) | medium — SIM recycling | **deterministic** |
| `email` | global | yes (link/OTP) | high | **deterministic** |
| `external_customer_id` | tenant-scoped | asserted by tenant | high | **deterministic, highest priority** |
| `national_id` / KYC ref | jurisdiction-scoped | yes | high | deterministic where lawful; jurisdiction-gated |
| `platform_user_id` (PSID, IGSID, Telegram id, X id) | **channel-and-account-scoped** | no | medium | never deterministic on its own |
| `visitor_token` | device-scoped | no | low | probabilistic only |
| `email_alias` (plus-addressed) | derived | inherits | high | normalised to base address |

### 7.7.2 Deterministic rules

Evaluated in priority order on every inbound message; the first match wins and stops evaluation.

| Priority | Rule | Confidence |
|---|---|---|
| 1 | `external_customer_id` from a valid host-page JWT or an authenticated portal session | 1.00 |
| 2 | Verified `msisdn` exact match after E.164 normalisation with per-country rules | 0.99 |
| 3 | Verified `email` exact match after normalisation (lowercase, plus-address stripped, provider dot rules applied only for known providers) | 0.99 |
| 4 | `platform_user_id` exact match **within the same `channel_account_ref`** | 0.98 (same channel identity, not necessarily the same person cross-channel) |
| 5 | Unverified `msisdn` or `email` exact match where the tenant's policy permits unverified matching | 0.85 |
| 6 | Active `visitor_token` on the same device within the session window | 0.80 (device-level) |

Normalisation is where these rules actually live or die. MSISDN normalisation must handle local-format entry (`0803…` → `+234803…`), leading-zero trunk codes, and the fact that a Nigerian number typed by a customer, supplied by an aggregator and returned by a CRM may differ in three ways. Normalisation rules are per-country configuration in `svc-config`, versioned, and tested against a corpus per market.

### 7.7.3 Probabilistic candidates

Where no deterministic rule matches, `svc-customer` computes candidate links and **never auto-merges**. Signals: display-name similarity (channel profile names are noisy and weak); device and IP-prefix co-occurrence with a visitor token; temporal proximity of a chat and a call within a short window; an order or ticket reference mentioned in message content; a shared page-context custom attribute.

Candidates above a per-tenant threshold surface in `web-agent` as "possibly the same customer" with an explicit link action, and in `web-admin` as a merge queue. Every accepted suggestion is recorded with the agent, the signals and the score — which is both an audit requirement and the training corpus for improving the scoring later. Probabilistic linking is **advisory to a human, always**. Auto-merge on probabilistic evidence is prohibited; it is a Tier 4 action in the §0.10.5 sense.

### 7.7.4 Merge and unmerge

Merge is a first-class, reversible operation. On merge: a surviving `customer_id` is chosen (oldest verified, or explicitly selected), all identities re-point, conversations, tickets, consent records and preferences are re-parented, a `customer_merge` record captures the full pre-state of both profiles, and `akili.customer.profile.merged` is emitted. Consumers — `svc-ticket`, `svc-conversation`, `svc-analytics` — are idempotent on it. Conflicting scalar attributes (two different names, two different languages) are resolved by a declared precedence: verified over unverified, tenant-asserted over self-declared, most recent over oldest — and every conflict is retained in the merge record rather than discarded.

Unmerge restores from the merge record and emits `akili.customer.profile.unmerged` (extension in the canonical form, ADR required). Records created **after** the merge and attributable to only one side are re-parented by their originating identity; records that cannot be attributed stay with the surviving profile and are listed in the unmerge report. Unmerge is available for a bounded window (default 90 days) after which the merge record's pre-state is subject to retention. Both operations are audited with actor, reason and evidence, and both are blocked while a DSAR or legal hold is active on either profile.

### 7.7.5 Consent implications

Cross-channel linking is itself a processing activity, and this is where a Customer 360 feature becomes a compliance surface.

1. **Consent is per channel and per purpose, never global.** A customer who consented to WhatsApp service messages has not consented to SMS marketing. Linking identities must not silently widen a consent basis; `customer_identity.consent_ref` binds each identity to the basis under which it was collected.
2. **Merge does not union consent.** The merged profile holds the union of *identities* and the intersection-by-purpose of *permissions*: the most restrictive applicable state per channel and purpose wins. Merging can only ever reduce what we may send.
3. **Suppression is sticky to the identity, not the profile.** An opt-out on an MSISDN survives merge, unmerge and profile deletion, held in a suppression list that is deliberately outside normal profile deletion (a legitimate-interest record of a refusal, which is the standard construct — and the only way to honour a DND registration after a profile is erased).
4. **Jurisdiction is carried on the identity.** Linking a `za` identity to a `ke` identity does not move either one's residency or its applicable law; the profile records both and `svc-compliance` evaluates rules per identity.
5. **DSAR and erasure operate on the resolved profile** but must enumerate every linked identity and channel in the export, because a data subject asking "what do you hold about me" is entitled to know that their Telegram id and their WhatsApp number were linked, and on what evidence.
6. Every link, merge, unmerge and consent change emits an event (`akili.customer.identity.linked`, `akili.customer.profile.merged`, `akili.customer.profile.unmerged`, `akili.customer.consent.changed`) into the audit stream. There is no unlogged path to changing the identity graph.

---

## 7.8 Conversation lifecycle and threading

### 7.8.1 The nesting

```
customer ──1:n──▶ conversation ──1:n──▶ session ──1:n──▶ message
                       │                    │
                       │                    └─ work_item (0:n)
                       └─ ticket (0:n, via §7.10)
```

A **conversation** is a durable thread on a channel identity, potentially spanning months. A **session** is one continuous connected period inside it — one chat visit, one call, one WhatsApp 24-hour service window, one USSD network session. Messages belong to exactly one session. Work items attach to sessions, not conversations, which is what makes a re-opened conversation route independently of its history.

### 7.8.2 State machine

| From | Event | To | Notes |
|---|---|---|---|
| — | first inbound / first outbound | `open` | emits `akili.conversation.conversation.created` |
| `open` | assigned to AI | `ai_handling` | disclosure delivered as a `system` part before the first AI turn (§0.10.1) |
| `ai_handling` | handover requested / confidence below threshold / compliance signal / explicit human request | `pending_agent` | `akili.ai.handover.requested` |
| `open`/`pending_agent` | work item assigned | `agent_handling` | |
| `agent_handling` | agent awaits customer | `awaiting_customer` | starts idle timer |
| `agent_handling` | awaiting internal dependency | `on_hold` | pauses SLA per `svc-sla` policy |
| `awaiting_customer` | inbound message | `agent_handling` | resumes SLA |
| `awaiting_customer` | idle timeout | `pending_close` | sends the configured warning message where the channel permits |
| any active | agent/AI closes | `resolved` | resolution proposed; reopen window opens |
| `pending_close` | reopen timer expires | `resolved` | |
| `resolved` | inbound inside reopen window | `agent_handling` or `ai_handling` | same conversation, **new session** |
| `resolved` | reopen window expires | `closed` | `akili.conversation.conversation.closed`; terminal for routing |
| `closed` | inbound | new `conversation`, linked via `previous_conversation_id` | history remains visible; §7.10 may attach both to one ticket |
| any | tenant/customer erasure | `purged` | content removed per retention; skeleton retained for audit counts |

### 7.8.3 Per-channel timers

| Channel | Idle warning | Idle auto-close | Reopen window | Rationale |
|---|---|---|---|---|
| Web chat | 3 min | 10 min | 30 min | Synchronous expectation; visitor has usually left |
| WebRTC voice | n/a | on call end | 30 min | Session is the call |
| WhatsApp | 12 h | 24 h (aligned to the service window) | 72 h | Aligning auto-close to the free window is a cost decision, not a UX one — reopening after 24 h costs a template |
| Messenger / Instagram | 12 h | 24 h | 72 h | Matches the platform window |
| Telegram | 24 h | 72 h | 7 d | No platform window; generous because outbound is free |
| SMS | 4 h | 24 h | 48 h | Per-segment cost discourages long idles |
| USSD | n/a | **on network session end (60–180 s)** | 15 min (re-dial resumes state) | Network-bound; resumption is the whole design |
| Email | none | 7 d after last message | 30 d | Asynchronous by nature |
| X DM | 12 h | 24 h | 72 h | Window-bound |

All values are per-tenant, per-channel configuration in `svc-config` with these as defaults. Timers are `svc-workflow` durable timers (BullMQ at MVP, Temporal at V1 per §0.3), not application `setTimeout`.

### 7.8.4 Auto-close policy

Auto-close is a state transition with side effects, and getting it wrong either burns agent capacity or abandons customers. Rules: auto-close never fires while a work item is `active` or `wrapping`; it never fires while an SLA timer is running unless the SLA is customer-response-bound; it always writes a `system` part recording the reason so the transcript explains itself; it sends a closing message only where the channel permits free-form outbound at that moment (never spending a WhatsApp template to say "we're closing this chat"); it triggers the §7.10 ticket-conversion evaluation; and it can be configured to request CSAT, subject to the same frequency capping as any other outbound (§7.11).

### 7.8.5 Continuity across a channel switch

The scenario in the brief: a customer starts on web chat, calls in, then replies by email. Three conversations exist because there are three channel identities, and that is correct — a conversation is bound to a channel identity. Continuity is delivered by three mechanisms rather than by forcing them into one thread.

1. **Identity resolution (§7.7)** collapses all three onto one `customer_id`. This is the precondition; without it there is no continuity.
2. **`web-agent` renders a unified customer timeline** across all conversations, tickets, calls and emails for that `customer_id`, ordered by `received_at`, with channel badges. The agent experiences one history.
3. **A `continuation_group_id`** links conversations the platform believes are the same episode: same `customer_id`, within a configurable window (default 24 h), and either overlapping intent classification or an explicit agent link. The group is what carries context forward — the AI summary, the collected slots, the compliance flags, the assigned agent preference — and it is what `svc-routing` uses to attempt last-agent routing so the customer does not re-explain.

When a channel switch is deliberate — an agent moving a customer from chat to voice, or a USSD session offering a WhatsApp follow-up — the originating conversation gets a `system` part with `event_kind: channel_switched` carrying the target conversation id, and the target gets the reciprocal. That pair is what makes the handover auditable and what lets analytics measure switch rates, which are a strong signal of channel-capability gaps.

---

## 7.9 Channel → work item conversion

`svc-routing` knows only work items (§0.8). Channel connectors never talk to the router; `svc-conversation` creates work items in response to conversation state, which keeps a single place responsible for "does this need a human or an AI right now".

### 7.9.1 Trigger rules

| Channel | Work item created when | Type | Concurrency cost | Notes |
|---|---|---|---|---|
| Web chat | first inbound of a session | `chat` | 0.25 | 4 concurrent chats per agent at cost 1.0 capacity |
| WebRTC voice | call offered | `voice_webrtc` | 1.00 | Blocking |
| WhatsApp | first inbound of a session, or inbound after `awaiting_customer` | `social_message` | 0.20 | 5 concurrent |
| Messenger / Instagram / Telegram / X | as WhatsApp | `social_message` | 0.20 | |
| SMS | first inbound of a session | `social_message` (see §7.9.3) | 0.15 | Highest concurrency — lowest expectation of immediacy |
| USSD | session start | **`ussd`** (see §7.9.3) | **1.00** | Synchronous and blocking; also latency-capped |
| Email | inbound with no active work item on the thread | `email` | 0.10 | 10 concurrent |
| Voice (PSTN) | call offered | `voice_inbound` / `voice_outbound` | 1.00 | Part VI |
| Any | ticket needs follow-up (§7.10) | `ticket` | 0.10 | |
| Any | AI escalates | inherits channel type | inherits | `routing_context` carries the AI summary |

Concurrency costs are defaults; `svc-presence` enforces per-agent, per-channel and blended caps from tenant configuration. The rule that matters: **the sum of a blended agent's active work-item costs may not exceed their capacity, and any item with cost 1.0 is exclusive.** A USSD session and a voice call cannot coexist on one agent, and neither can coexist with anything else.

### 7.9.2 AI-first handling

Every digital channel is AI-first by default. The sequence: inbound arrives and is persisted; language is detected and tiered; guardrails run; if the language tier is T1–T3 and the tenant's channel configuration permits AI, `svc-conversation` opens an `ai_session` rather than enqueuing to a human, and the conversation enters `ai_handling` after the disclosure `system` part is written. No human work item exists yet, which is the entire point — containment costs no agent capacity.

A human work item is created at handover, and it is created **with context**: `routing_context` carries the AI summary, the collected slots, the confidence trajectory, the detected intent, any compliance flags, and the customer's sentiment. Because the AI already established language, the work item's `required_language` and `required_skills` are populated accurately, which improves first-contact resolution rather than merely saving handle time.

Four hard rules from §0.10 apply without exception. A T4 language never reaches AI resolution — it gets an acknowledgement from the curated phrase bank and a work item with `required_language` set. An explicit request for a human is honoured immediately and unconditionally on every channel. A guardrail compliance signal interrupts before response generation and routes to a qualified human. And every AI dependency failure degrades to a human work item rather than to an error — a channel where the AI is unavailable behaves exactly like a channel with AI disabled.

### 7.9.3 SMS and USSD work-item types — resolved

An earlier draft of Part 0 §0.8 omitted `sms` and `ussd` from the work-item `type` enum. **Part 0 v1.1 added both**, with the reasoning this part supplied: SMS can be carried asynchronously at fractional concurrency, but USSD cannot. A USSD session is synchronous and blocking against a network-enforced timeout of roughly 60–180 seconds, so it carries `concurrency_cost` 1.0 — the same as a voice call. Mapping it to `social_message` at cost 0.20 would let the router hand one agent five simultaneous sessions, four of which would time out at the network before the agent reached them. USSD is a first-class channel in African markets and is modelled as one. No ADR outstanding.

---

## 7.10 Conversation ↔ ticket decision logic

Annex A covers ticketing in depth. This section covers only the conversion decision: when does a conversation also become a `ticket`?

Three outcomes: **conversation only** (transient, resolved in-session, no follow-up, no SLA obligation beyond response time); **ticket only** (an inbound artefact with no conversational thread — a webhook from an integration, a portal submission, a bulk import); **both** (the common case for anything that outlives the session).

### 7.10.1 The rules engine

Evaluation runs at three points: conversation close, explicit agent action, and workflow trigger. It is a `svc-workflow` rule set — configuration, not code (§0.2.1) — evaluated as an ordered predicate list where the first match wins and the outcome is `create_ticket` or `no_ticket`.

| Predicate | Definition | Default outcome |
|---|---|---|
| `unresolved_at_close` | Conversation closed with a disposition in the unresolved set, or AI confidence below threshold at close | ticket |
| `follow_up_required` | Agent set a follow-up, or a promise-detection classifier fired on the transcript ("I'll get back to you") | ticket |
| `sla_bearing` | An SLA policy applies to the intent or the customer's entitlement tier | ticket |
| `financial_impact` | Refund, chargeback, payout, billing dispute, or a Tier 3 tool call was requested | ticket |
| `compliance_flag` | `svc-guardrail` raised RG, AML, vulnerability, complaint or legal-threat | **ticket, always** |
| `multi_touch_expected` | Intent is classified as requiring a back-office dependency or a third party | ticket |
| `customer_requested_reference` | Customer explicitly asked for a reference or case number, or the channel requires one for continuity | ticket |
| `escalated_to_tier_2` | Any escalation beyond first line | ticket |
| `channel_default` | Per-channel default when no predicate matched | see below |

`compliance_flag` is non-overridable: a tenant may not configure a compliance-flagged conversation to avoid producing a ticket, because the ticket is the audit artefact.

### 7.10.2 Per-channel defaults

| Channel | Default | Reasoning |
|---|---|---|
| Email | **always ticket** | Asynchronous by nature; every email is a case with a reference. The reference is what makes threading work (§7.5.2). |
| Voice (PSTN) | ticket if not resolved in-call | Call-centre norm; wrap-up disposition drives it |
| WebRTC voice | as PSTN | |
| Web chat | conversation only unless a predicate fires | Most chats are answered and done; ticketing every chat destroys the ticket queue's signal |
| WhatsApp | conversation only unless a predicate fires | Same, plus the 72-hour reopen window handles most natural follow-up |
| Messenger / Instagram / Telegram / X | conversation only unless a predicate fires | |
| SMS | conversation only unless a predicate fires | |
| USSD | **conversation only, always, unless `compliance_flag` or `financial_impact`** | Sessions are seconds long and pull-only; there is no way to give the customer a reference within the screen budget except as a final screen, and a ticket the customer cannot follow up on is administrative noise |
| Portal / integration inbound | **ticket only** | No conversational thread exists |

When a ticket is created from a conversation, the linkage is bidirectional and many-to-many: a conversation may attach to several tickets (a customer raised two unrelated issues in one chat — agents split them) and a ticket accumulates many conversations across channels and months. The `continuation_group_id` from §7.8.5 is a strong hint for attaching a new conversation to an existing open ticket rather than creating a duplicate, and semantic ticket dedup via `pgvector` (§0.3) is applied on ticket creation to catch the rest.

Where the channel supports it, the ticket reference is returned to the customer as a `reference` content part, degraded to text where necessary. `akili.ticket.ticket.created` carries `source_conversation_id` so the ticket timeline reconstructs the conversation without duplicating message content.

---

## 7.11 Outbound and proactive messaging

Outbound is where a channel platform becomes a regulatory liability. The design assumption is that **every outbound message is presumed non-compliant until it passes the guard chain**.

### 7.11.1 The outbound guard chain

Evaluated in order on every outbound message, campaign or transactional, with no bypass path. A failure at any stage produces `delivery_state: suppressed` with the failing stage recorded, emits `akili.conversation.message.suppressed` (extension, ADR required), and is visible in the campaign report — suppressions are reported, never hidden.

| # | Gate | Rule |
|---|---|---|
| 1 | **Identity valid** | Recipient identity exists, is normalised, is reachable on this channel |
| 2 | **Consent basis** | A live consent record exists for this channel **and** this purpose, with a recorded basis, timestamp, source and evidence. Marketing on an African-market channel defaults to requiring **prior express consent** (see §7.11.4). |
| 3 | **Suppression list** | Not on the tenant suppression list, the global platform suppression list, or a jurisdiction registry (Nigeria DND, DMASA-derived lists in South Africa) |
| 4 | **Vertical policy guard** | The §7.5.5 class of check — e.g. iGaming plus WhatsApp plus marketing category is refused outright |
| 5 | **Quiet hours** | Recipient-local time inside the tenant's permitted window (default 08:00–20:00 recipient local), derived from MSISDN country, profile timezone or jurisdiction, in that order. Transactional categories may be configured to bypass, and bypass is audited. |
| 6 | **Frequency cap** | Per recipient, per channel, per purpose, over rolling windows (default: 1 marketing/day, 3 marketing/week, 10 total/day). Caps are enforced in Valkey with a Postgres ledger for audit. |
| 7 | **Session window / template** | If the channel window is closed, only an approved template of a permitted category may be sent |
| 8 | **Cost ceiling** | Estimated send cost checked against the campaign budget and the tenant's monthly channel budget; a hard stop degrades or halts rather than overspending (§0.10.9 pattern) |
| 9 | **Content policy** | `svc-guardrail` output checks: PII leakage, prohibited claims, missing mandatory disclosures, mandatory opt-out instruction present where required |
| 10 | **Rate limit** | Campaign bucket, strictly lower priority than conversational replies |

### 7.11.2 Campaigns versus transactional

| Aspect | Campaign | Transactional |
|---|---|---|
| Trigger | Scheduled or segment-driven from `svc-analytics` | Event-driven from `svc-integration` or a workflow |
| Consent | Marketing purpose; prior express consent | Purpose-bound (order, payment, security); legitimate interest or contract |
| Category on WhatsApp | `marketing` — 5.0–17.9× utility cost | `utility` or `authentication` |
| Rate priority | Lowest | Above campaign, below conversational |
| Throttle | Ramped: token-bucket send rate with a configurable ramp so a 100,000-recipient send does not exhaust the number's quality budget in five minutes | Immediate |
| Reply handling | Replies create conversations and work items — **capacity planning is part of campaign approval**, and `web-admin` refuses to schedule a campaign whose projected reply volume exceeds forecast staffing from `svc-wfm` without an explicit override | Replies create conversations normally |
| Cost model | Pre-send estimate per recipient from the rate card, actual from provider reporting, variance reported | Metered per message |

The campaign-reply capacity check is not a nicety. A WhatsApp campaign to 50,000 Nigerian recipients at a 4% reply rate is 2,000 inbound conversations, each of which is a free service window and a work item. Campaigns that ignore this are how contact centres are destroyed by their own marketing department.

### 7.11.3 Template management

Templates are versioned tenant configuration in `svc-config` with a lifecycle mirrored against the provider's approval state.

| State | Meaning |
|---|---|
| `draft` | Authored, not submitted |
| `internal_review` | Passed to compliance review where the tenant enables it; content policy checks run here |
| `submitted` | Sent to the provider (WhatsApp template submission) |
| `approved` | Usable; provider template name and language variant recorded |
| `rejected` | Provider rejected; reason recorded; a resubmission is a new version, never an edit |
| `paused` | Provider paused for quality; may not be sent; existing sends drain |
| `disabled` | Provider disabled or tenant retired |

Rules: every template is multi-language with one variant per BCP-47 locale and per-locale approval state, so a template may be live in `en` and pending in `sw`. Variable definitions are typed with sample values and validated at send time — a parameter-count mismatch is `template_param_mismatch` and is a defect, not a runtime surprise. Category is declared and validated, since a marketing body submitted as utility is how WABAs get restricted. Approval state changes emit `akili.config.template.approved` / `.rejected` (extensions, ADR required) and feed a dashboard, because template rejection is a recurring operational tax that needs to be measured. Templates carry an owning organisation for BPO isolation, and a template approved for one end-client is not usable by another.

### 7.11.4 Compliance guards by jurisdiction

| Jurisdiction | Requirement | Enforcement |
|---|---|---|
| **South Africa (POPIA)** | **Prior consent required for electronic direct marketing.** The DMASA opt-out registry is pre-emptive. Penalties to **R10m**, and repeat offenders face up to **10 years' imprisonment**. | Marketing to a `za` identity requires a consent record with basis `express_consent`, a source, a timestamp and retained evidence. No consent record means gate 2 suppresses the send. The consent artefact is exportable, because in a POPIA enquiry the burden is on the tenant to produce it. |
| **Nigeria (NCC / NDPA)** | **DND shortcode 2442** must be honoured. Callers and senders must identify themselves and state their purpose (Consumer Code of Practice Regs 2007). NDPA 2023 / NDPC governs marketing data. | DND state is a suppression source refreshed on a schedule and on send failure; sender identity and purpose are mandatory template fields for `ng` marketing templates, validated at approval. |
| **Egypt (PDPL 151/2020)** | A **licence is required to conduct direct electronic marketing**, with an October 2026 compliance deadline. | Marketing on an `eg` channel is entitlement-gated on a recorded PDPC licence reference in `svc-compliance`; absent it, gate 4 refuses. |
| **Kenya (DPA)** | Registration with the ODPC; gaming and betting are mandatory-registration categories. | Registration reference recorded; vertical-specific gating. |
| **EU-facing traffic (AI Act Art. 50)** | AI disclosure obligations live since **2 Aug 2026**, penalties to **€15m/3% turnover**; marking of synthetic content extends to **2 Dec 2026** for already-deployed systems. | Any AI-authored outbound carries the disclosure primitive and is logged to the disclosure ledger. Not tenant-disableable (§0.10.1). |
| **WhatsApp (all markets)** | Meta's own policy sits above local law where it is stricter — notably RMG (§7.5.5). | Vertical policy guard at gate 4. |

Opt-out enforcement is channel-appropriate and always available: `STOP` and its localised equivalents on SMS parsed per-country; a native opt-out button on WhatsApp marketing templates; an unsubscribe header and link on email; `/stop` on Telegram; the platform block on Meta channels honoured as a consent-state change rather than a delivery error. An opt-out is processed **before** the next send under all circumstances, is applied to the identity rather than the profile (§7.7.5), and propagates within seconds via `akili.customer.consent.changed`.

---

## 7.12 Failure modes and resilience

The `gw-channel` SLO is **99.95% availability, inbound ingest→ack p95 < 500 ms, zero message loss, delivery retried to 24 h** (§0.11). Zero message loss is an absolute, and everything in this section exists to hold it.

### 7.12.1 Failure catalogue

| Failure | Detection | Response |
|---|---|---|
| **Provider outage** | Error rate > 20% over 60 s, or p95 latency > 5× baseline, or three consecutive timeouts | Connector to `degraded`; circuit breaker per `(provider, endpoint class)`, half-open with a single probe. Inbound still accepted — webhooks often arrive while the API is down. Outbound queues with backoff to the 24 h horizon, then `expired` with agent and tenant notified. Alternative-provider failover (clear for SMS, possible for WhatsApp via a second BSP on a second number) is opt-in per tenant, because a different sender number is a different thread to the customer. |
| **Webhook storm** | Queue depth and ingest rate; causes are provider backlog replay, campaign reply bursts, misconfigured retry loops | The ingest edge does only signature verification, raw-body persist, JetStream enqueue, 200 — normalisation, media fetch and identity resolution are asynchronous consumers. A storm therefore becomes queue depth, not webhook failure; a non-200 would trigger the provider's own retry and amplify it. Per-`channel_account_ref` edge buckets with 429 as a last resort; a shed-load path that persists and returns 200 without enqueuing, reconciled later from storage; stateless ingest scaled on queue depth. |
| **Duplicate delivery** | Duplicate rate per connector (a rising rate usually means our acks are slow, not that the provider changed) | Unique index on `(channel_id, external_message_id)` as the hard guarantee; Valkey seen-set (26 h TTL) for cheap hot-path rejection; `webhook_delivery_id` in `provenance` distinguishes re-delivery from a genuine duplicate; consumers idempotent on CloudEvents `id` (§0.7). |
| **Out-of-order delivery** | Status callbacks routinely precede the send response they refer to | Ordering by `(received_at, message_id)`, never provider time (§7.2.5). `delivery_state` transitions are **monotonic** — a late `delivered` after `read` is logged but does not move state back. A callback for an unknown `external_message_id` parks in a pending-correlation table for 15 min and re-matches. The desktop reconciles by `client_message_id`, never by position. |
| **Media fetch failure** | `media_fetch_failed` rate per connector | Fetch eagerly during normalisation, never lazily on agent view — some handles expire in minutes. Retry 5 times over 10 min. On final failure emit the message with the `media` part in state `unavailable` plus the provider's metadata. **Message text is never withheld because its attachment failed.** |
| **Session-window expiry mid-conversation** | Window tracker; the most common operational surprise on Meta channels | `akili.conversation.session.expiring` at 60 min and 10 min; live countdown in `web-agent`; on close the composer disables free text and offers approved utility/service templates with estimated cost. Free-form against a closed window is refused locally as `session_window_closed` **before** any provider call. Outbound composed inside the window but sent after it converts to the configured template equivalent, or surfaces to the agent — never a silent drop and never a silent charge. |
| **Rate limiting** | Bucket headroom in health snapshots | Conversational replies, transactional sends and campaign sends draw from **separate priority buckets** on the same provider quota. A campaign can exhaust its own bucket; it can never delay a reply to a waiting customer. |
| **Provider account suspension** | Account-status webhooks where available, plus a taxonomy shift toward `content_rejected_policy` / `provider_account_suspended` | Connector to `suspended` — **outbound blocked, inbound still accepted.** P1 alert plus tenant notification with the provider's stated reason. Queued outbound held, not expired, for the 24 h horizon. Fallback channel policy offered subject to consent on that channel. Appeal artefacts (template history, quality trajectory, complaint signals) assembled automatically. |

Suspension is the failure with the worst blast radius, so the controls are mostly preventive: quality rating monitored per number with automatic marketing throttling on a decline, templates pre-screened by the content classifier at approval, and the §7.5.5 iGaming guard — a single marketing template on a gambling WABA can end the channel. **Per-organisation WABA separation for BPO tenants** means one end-client's suspension does not take the others down, an isolation property available only because we own the connector layer.

### 7.12.2 Store-and-forward: the zero-loss guarantee

```
 inbound:  webhook ─▶ verify sig ─▶ persist raw to object store ─▶ enqueue (JetStream, acked)
                                            │                            │
                                            └── 200 to provider ◀────────┘
                                                       ▼
                                     normalise ─▶ svc-conversation write ─▶ event
                                          │  (failure ⇒ NAK, redeliver, DLQ after N)

 outbound: accept + persist (queued) ─▶ guard chain ─▶ provider submit ─▶ status callbacks
                                            │              │
                                            │              └─ retry w/ jitter to 24 h ─▶ expired
                                            └─ suppressed (reported)
```

Five invariants, each with a test in the suite:

1. **Persist before ack.** No provider receives a 200 until the raw payload is durable in object storage and the JetStream publish is acknowledged. If either fails, we return 5xx and let the provider retry.
2. **Persist before submit.** No outbound reaches a provider before it exists in Postgres as `queued`. A crash between persist and submit results in a retry, which idempotency makes safe.
3. **NAK, never drop.** A normalisation failure NAKs the JetStream message for redelivery; after N attempts it lands in a dead-letter stream that is monitored, alerted, and replayable once the bug is fixed (§7.4.1(11)). A DLQ entry is an engineering task, not a lost message.
4. **Retry to 24 h.** Outbound retries for a full 24 hours before `expired`, with the agent notified at 15 minutes so the human can choose another channel rather than waiting a day.
5. **Reconciliation.** A job walks object storage for raw payloads with no corresponding message row over the last 48 hours and replays them. This is the backstop that makes "zero message loss" a claim we can evidence rather than assert, and it is what catches the failure mode nobody predicted.

---

## 7.13 Component reference

### 7.13.1 `gw-channel`

| Attribute | Detail |
|---|---|
| **Purpose** | Terminate every external digital channel protocol; normalise inbound to the canonical envelope; render and deliver outbound; own connector lifecycle, session windows, rate limits, idempotency and the outbound guard chain. |
| **Language / runtime** | TypeScript 5.7 / Node 22, NestJS 11 (§0.3) |
| **Inputs** | Provider webhooks (HTTPS); outbound send commands from `svc-conversation`, `svc-ai-orchestrator`, `svc-workflow`, `svc-notify`; channel configuration from `svc-config`; consent and suppression state from `svc-customer`; redaction spans from `svc-guardrail`; credentials from `svc-integration` |
| **Outputs** | Canonical envelopes to `svc-conversation`; provider API calls; delivery-state updates; connector health; usage records to `svc-billing` |
| **Dependencies** | Postgres (idempotency, delivery ledger, session shadow, connector registry), Valkey (buckets, seen-sets, session windows, response maps), NATS JetStream, object storage (raw payloads, media), `svc-config`, `svc-customer`, `svc-guardrail`, `svc-integration`, `svc-compliance` |
| **Key APIs** | `POST /v1/webhooks/{connector}/{account}` — provider ingest · `GET /v1/webhooks/{connector}/{account}` — verification handshake · `POST /v1/messages` — send · `POST /v1/messages/batch` — campaign submit · `GET /v1/channels/{id}/capabilities` — descriptor · `GET /v1/channels/{id}/session/{identity}` — window state · `GET /v1/connectors` — registry and versions · `POST /v1/connectors/{id}/pause` · `POST /v1/connectors/{id}/resume` · `POST /v1/replay` — replay raw payloads · `GET /v1/media/{id}` — signed fetch · `POST /v1/media` — outbound register |
| **Data stored** | `channel_connector`, `channel_account`, `inbound_dedup`, `outbound_delivery`, `session_window_shadow`, `rate_limit_audit`, `connector_health_snapshot`, `suppression_event`. Raw payloads in object storage with a short retention class. No message bodies — those belong to `svc-conversation`. |
| **Events emitted** | `akili.conversation.message.received`, `akili.conversation.message.sent`, `akili.conversation.message.delivered`, `akili.conversation.message.read`, `akili.conversation.message.failed`, `akili.conversation.message.suppressed`, `akili.conversation.session.started`, `akili.conversation.session.expiring`, `akili.conversation.session.expired`, `akili.integration.connector.health_changed`, `akili.integration.connector.rate_limited`, `akili.integration.connector.suspended`, `akili.compliance.signal.detected`, `akili.billing.usage.metered` |
| **Events consumed** | `akili.config.channel.updated`, `akili.customer.consent.changed`, `akili.customer.profile.merged`, `akili.config.template.approved`, `akili.compliance.retention.enforced` |
| **Failure modes** | Provider outage; webhook storm; duplicate and out-of-order delivery; media fetch failure; session-window expiry; rate limiting; account suspension; credential expiry; signature-secret rotation race |
| **Scaling** | Stateless ingest, horizontally scaled on queue depth and request rate; per-connector consumer groups so one slow connector cannot block another; sharded rate-limit keyspace in Valkey. **Limits:** provider quotas are the ceiling (WhatsApp 80 msg/s standard, 1,000 msg/s on 360dialog High Throughput; Telegram ~30 msg/s and ~1 msg/s per chat; Meta app-level Graph budget shared across WhatsApp, Messenger and Instagram). Design target 5,000 inbound events/s per cell with the ingest path under 500 ms p95. |
| **SLO** | 99.95% availability; ingest→ack p95 < 500 ms; zero message loss; delivery retried to 24 h (§0.11) |

### 7.13.2 `svc-conversation`

| Attribute | Detail |
|---|---|
| **Purpose** | System of record for conversations, sessions, messages, participants and read state; owns the conversation state machine, threading resolution and work-item creation triggers. |
| **Inputs** | Canonical envelopes from `gw-channel` and `svc-email`; voice session events from `gw-voice`; agent actions from `web-agent`; AI turns from `svc-ai-orchestrator`; timers from `svc-workflow` |
| **Outputs** | Persisted conversations and messages; work-item creation requests to `svc-routing`; conversation events; ticket-conversion decisions to `svc-ticket`; transcript feed to `svc-analytics` via `job-ingest` |
| **Dependencies** | Postgres (partitioned `message`), Valkey (presence of active conversations, read-state cache), JetStream, `svc-customer` (identity), `svc-config` (timers, policies), `svc-routing`, `svc-workflow`, `svc-sla` |
| **Key APIs** | `POST /v1/conversations` · `GET /v1/conversations/{id}` · `GET /v1/conversations` — filter by customer, channel, state, assignee · `POST /v1/conversations/{id}/messages` — agent/AI send · `GET /v1/conversations/{id}/messages` — paginated history · `POST /v1/conversations/{id}/transition` — state change with reason · `POST /v1/conversations/{id}/assign` · `POST /v1/conversations/{id}/read` · `POST /v1/conversations/{id}/link` — continuation group or ticket · `POST /v1/conversations/{id}/switch-channel` · `GET /v1/customers/{id}/timeline` — unified cross-channel timeline · `POST /v1/conversations/{id}/redact` |
| **Data stored** | `conversation`, `session`, `message` (partitioned), `message_part`, `participant`, `read_receipt`, `reaction`, `continuation_group`, `conversation_link`, `conversation_state_history` |
| **Events emitted** | `akili.conversation.conversation.created`, `.closed`, `.reopened`, `.channel_switched`, `akili.conversation.session.started`, `.expired`, `akili.conversation.message.received` (post-persist, enriched), `akili.conversation.reaction.added` |
| **Events consumed** | `gw-channel` message events, `akili.voice.call.*`, `akili.email.message.ingested`, `akili.routing.work_item.assigned`, `akili.ai.handover.requested`, `akili.customer.profile.merged`, `akili.compliance.retention.enforced` |
| **Failure modes** | Threading mis-resolution merging two customers' threads (the highest-severity defect in this service); partition maintenance lag; hot conversation contention on a viral campaign reply; read-receipt storms; unbounded history read on a two-year email thread |
| **Scaling** | Read-heavy; `pg_partman` monthly partitions on `message` with a read replica for history; cursor pagination mandatory (no offset); ClickHouse for anything analytical. **Limits:** design target 20,000 messages/s write per cell; single-conversation write contention above ~50 messages/s is the known hot spot, mitigated by per-conversation serialisation through a keyed queue. |
| **SLO** | 99.95%; write p95 < 150 ms; read p95 < 200 ms (§0.11) |

### 7.13.3 `svc-email`

| Attribute | Detail |
|---|---|
| **Purpose** | MIME ingest and egress, thread reconstruction, attachment extraction, bounce/DMARC/DSN handling, per-organisation sending identity. |
| **Inputs** | Inbound SMTP or provider webhook; outbound sends from `svc-conversation`; DNS/DMARC/DKIM state; DSN and feedback-loop reports |
| **Outputs** | Canonical envelopes; deliverability signals; suppression events on hard bounce and complaint |
| **Dependencies** | Postgres, object storage (raw MIME and attachments), JetStream, `svc-conversation`, `svc-customer`, `gw-channel` (guard chain reuse for outbound consent and suppression) |
| **Key APIs** | `POST /v1/inbound/mime` — SMTP relay handoff · `POST /v1/messages` — send · `GET /v1/threads/{id}` — reconstructed thread · `POST /v1/mailboxes` — configure inbound address · `GET /v1/mailboxes/{id}/health` — DNS/SPF/DKIM/DMARC state · `GET /v1/deliverability` — bounce, complaint and reputation summary · `POST /v1/suppressions` — manage suppression list |
| **Data stored** | `email_message` (headers, envelope-from, routing decisions), `email_thread_key`, `attachment_ref`, `bounce_event`, `dmarc_report`, `mailbox_config`, `suppression`. Raw MIME in object storage. |
| **Events emitted** | `akili.email.message.ingested`, `akili.email.thread.matched`, `akili.conversation.message.received`, `akili.conversation.message.failed` |
| **Events consumed** | `akili.conversation.message.sent` (for outbound rendering), `akili.customer.consent.changed` |
| **Failure modes** | Thread mis-match on subject-only heuristics; auto-responder loops (defended by rate-limiting per address pair, `Auto-Submitted` header detection and a loop counter in a custom header); DMARC misalignment on a tenant's custom domain silently destroying deliverability; attachment bombs and deeply nested MIME; encoding failures on non-UTF-8 legacy mail; oversized threads |
| **Scaling** | Parse work is CPU-bound and horizontally scalable; attachment extraction offloaded to a worker pool with per-message CPU and memory ceilings. **Limits:** provider send quotas and per-domain reputation ramp are the real constraint, not compute. |
| **SLO** | Inherits `gw-channel` ingest characteristics. **Part 0 §0.11 publishes no SLO row for `svc-email` — see §7.16.** |

### 7.13.4 `widget-web`

| Attribute | Detail |
|---|---|
| **Purpose** | Embeddable chat and WebRTC call widget for tenant websites and web apps. |
| **Language / runtime** | Vanilla TypeScript + Preact, Shadow DOM, **< 60 KB gzip** (§0.3) |
| **Inputs** | Host-page configuration (site key, locale, theme, identity JWT, custom attributes); visitor interaction; WebSocket events from `svc-realtime`; capability descriptor and channel config |
| **Outputs** | Visitor messages; media uploads direct to storage; page-context and journey telemetry (consent-gated); WebRTC signalling; proactive-trigger evaluations |
| **Dependencies** | Cloudflare CDN for delivery; `svc-realtime` (WebSocket); `gw-channel` (via `svc-realtime`); LiveKit + Cloudflare Realtime TURN (voice); object storage (pre-signed upload); `svc-config` (bootstrap configuration) |
| **Key APIs consumed** | `GET /v1/widget/bootstrap` — configuration and visitor token · `WS /v1/realtime` — bidirectional message stream · `POST /v1/widget/messages` — HTTP fallback send · `GET /v1/widget/messages` — delta fetch after `message_id` · `POST /v1/widget/uploads` — pre-signed URL request · `POST /v1/widget/identify` — identity assertion · `POST /v1/widget/voice/token` — LiveKit join token · `POST /v1/widget/events` — trigger and telemetry batch |
| **Data stored** | Client-side only: `localStorage` visitor token and preferences; IndexedDB outbound queue and recent history cache. No server-side state of its own. |
| **Events** | Emits none directly (all via `svc-realtime` → `gw-channel`); consumes conversation and delivery-state events for its own rendering |
| **Failure modes** | Host CSP blocking the bootstrap; ad-blocker or corporate proxy blocking the socket upgrade; mobile Safari socket suspension; IndexedDB unavailable in private browsing (degrades to in-memory queue with an explicit warning); host-page framework conflict (mitigated by Shadow DOM and zero globals); clock skew affecting optimistic ordering; bundle-size regression (blocked in CI) |
| **Scaling** | Static asset served from CDN edge — effectively unlimited. **Limits:** socket fan-out is `svc-realtime`'s constraint (§0.11: event→client p95 < 300 ms), not the widget's. |

---

## 7.14 MVP / V1 / V2 / Enterprise split

### 7.14.1 Channels

| Channel | Stage | Justification |
|---|---|---|
| **Website chat (`widget-web`)** | **MVP** | Zero marginal cost, no provider approval, no rate card, fastest path to a demonstrable omnichannel product, and the surface where the Connector SDK gets validated against a channel we fully control. |
| **WhatsApp** | **MVP** | Non-negotiable for these markets. It is the dominant consumer messaging channel in Nigeria, Kenya, South Africa, Ghana and Egypt, and no African deal is winnable without it. Ships Cloud API direct plus 360dialog; Twilio as a small-tenant option. |
| **Email (`svc-email`)** | **MVP** | Every B2B tenant needs it; it is the default ticket-bearing channel; and it is the only channel where we control both ends of the protocol. |
| **Voice (PSTN + WebRTC)** | **MVP** | Part VI. Listed here because the omnichannel claim is empty without it, and because D1 makes voice the commercial wedge. |
| SMS | **V1** | High value in Africa but requires per-country sender-ID registration and DND integration; it rides `svc-telephony`'s carrier abstraction, which must exist first. |
| **USSD** | **V1** | Strategically distinctive and a genuine differentiator no Western platform offers. V1 rather than MVP because it needs the `ussd` work-item type (ADR, §7.9.3), aggregator agreements per country, and a latency budget tighter than anything else in the digital layer. |
| Facebook Messenger | **V1** | Shares Meta infrastructure with WhatsApp, so marginal cost to add is low once WhatsApp exists. |
| Instagram DM | **V1** | Same infrastructure; disproportionately valuable to consumer-retail and D2C tenants. |
| Telegram | **V1** | Cheapest connector to build (no signature scheme, no session window, free messaging), meaningful in Egypt, Ethiopia and among crypto/fintech audiences. |
| X / Twitter DM | **V2** | Low volume, volatile API access and pricing, tenant-supplied credentials. Entitlement-gated. |
| Apple Messages for Business | **V2** | Per-tenant brand registration; limited regional availability; enterprise value only. |
| Google Business Messages | **V2** | As above. |
| Local super-apps / regional aggregators | **Enterprise / contract-triggered** | Built on demand against a signed contract, which is exactly the capability D3 buys. |

Four MVP channels — web chat, WhatsApp, email, voice — is the decisive answer. It covers the synchronous digital case, the dominant regional messaging case, the ticket-bearing asynchronous case and the revenue-driving voice case, while exercising the full envelope (text, media, interactive, template, session window, proactive) so the Connector SDK is proven rather than theoretical before connector count grows.

### 7.14.2 Capabilities

| Capability | MVP | V1 | V2 | Enterprise |
|---|---|---|---|---|
| Canonical envelope, all part types | ● | | | |
| Capability matrix + degradation ladder | ● | | | |
| Connector SDK + contract tests | ● | | | |
| Store-and-forward, retry to 24 h, reconciliation | ● | | | |
| Session-window tracking and warnings | ● | | | |
| Deterministic identity resolution | ● | | | |
| Probabilistic candidates + merge UI | | ● | | |
| Unmerge | | ● | | |
| Conversation state machine + per-channel timers | ● | | | |
| Continuation groups / channel-switch continuity | | ● | | |
| Ticket-conversion rules engine | ● (defaults) | ● (full predicate config) | | |
| Template management + approval workflow | ● (WhatsApp) | ● (all channels, multi-language) | | |
| Transactional outbound + guard chain | ● | | | |
| Campaign sends + ramping + reply-capacity check | | ● | | |
| Quiet hours + frequency capping | ● | | | |
| Jurisdiction compliance guards (POPIA, DND, PDPL) | ● (ZA, NG) | ● (KE, EG, GH) | | |
| iGaming policy guard | ● | | | |
| Widget: offline queue, i18n, RTL, WCAG 2.2 AA | ● | | | |
| Widget: proactive triggers, journey capture | | ● | | |
| Widget: WebRTC call button | ● | | | |
| Widget: co-browse / screen share | | | ● | |
| Connector replay + backfill tooling | | ● | | |
| Multi-BSP failover per channel | | | ● | |
| Per-organisation channel isolation (BPO) | ● | | | |
| Custom connector SDK exposed to customers | | | | ● |
| Dedicated provider accounts / BYO WABA | | | | ● |

---

## 7.15 Testing approach

### 7.15.1 Connector contract tests

A **single generic suite** runs against every connector; a new connector adds fixtures and a descriptor, not test code. That is what makes §7.4.4's five-to-eight-day estimate credible. Per connector it asserts: every fixture normalises to a schema-valid envelope; normalisation is total (unknown event types produce `unmapped_provider_event`, never an exception) and pure (same input, same output, no network); every declared-supported capability round-trips outbound→mock→inbound; every declared-unsupported capability degrades per the ladder without erroring; signature validation rejects tampered bodies, replayed timestamps and wrong secrets; the documented provider error catalogue maps into the taxonomy with no `provider_unknown`; rate-limit responses produce backoff, not failure; replay of every fixture is byte-identical modulo the three permitted fields.

### 7.15.2 Provider sandbox and mock strategy

Three tiers, used deliberately:

| Tier | Mechanism | Runs | Purpose |
|---|---|---|---|
| **Mock** | Recorded-fixture HTTP mock per provider, generated from real captured traffic, in the repo | Every PR, offline | Fast, deterministic, no credentials, no rate limits |
| **Sandbox** | Provider test environments — Meta test WABA and test numbers, Telegram test bot, aggregator sandbox where offered | Nightly | Catches contract drift the mock cannot see |
| **Live canary** | One internal `channel_account_ref` per provider in the staging cell, exercised by a synthetic conversation every 15 minutes | Continuous | Detects provider-side change before a customer does; feeds the same health metrics as production |

The mock tier is authoritative for CI, the live canary for alerting. Sandboxes are the weakest link — several diverge from production on rate limiting and session windows — so a sandbox pass is never sufficient evidence for a release.

### 7.15.3 Idempotency and duplicate delivery

Deliver the same webhook twice, ten times, and concurrently from two ingest pods: assert one message row and one emitted event. Re-deliver after the Valkey seen-set TTL expires: assert the Postgres unique index still catches it. Submit the same outbound `idempotency_key` twice concurrently: one provider call, one identical result. Kill the ingest pod between raw-payload persist and JetStream publish, and again between JetStream ack and the `svc-conversation` write: provider retry and JetStream redelivery each recover with no duplicate. Corrupt a raw payload in storage: the reconciliation job reports rather than silently skips.

### 7.15.4 Session-window tests

Time is injected, never slept. Assert: free-form send succeeds at window − 1 s and is refused locally at window + 1 s with no provider call; expiring warnings fire at both thresholds exactly once; an inbound message re-opens the window and resets timers; outbound composed inside the window but sent after expiry converts to a template or surfaces to the agent, never drops; USSD network-session expiry leaves state such that a re-dial resumes at the last completed step; the WhatsApp free-entry-point 72-hour window is honoured; per-channel reopen windows produce a new session inside the same conversation, not a new conversation.

### 7.15.5 Multilingual content tests

A corpus per market: Latin, Arabic (RTL, with embedded Latin order references to exercise bidirectional isolation), Amharic (Ethiopic), and emoji including ZWJ sequences and skin-tone modifiers. Assert: SMS segmentation is script-aware (GSM-7 versus UCS-2 boundary detected, segment count correct with combining characters); the USSD 182-character budget and WhatsApp body/caption limits are computed on **encoded** length, not JavaScript string length; truncation is grapheme-cluster-safe; language detection returns the expected BCP-47 tag and tier, with a T4 detection asserted to block the AI resolution path; translation round-trips preserve interactive option identifiers; RTL rendering is snapshot-verified in the widget suite.

### 7.15.6 Widget cross-browser matrix

Playwright, run nightly and on any widget change. Real devices via a device cloud for the mobile rows, because emulated Safari does not reproduce the socket-suspension behaviour that matters most.

| Environment | Tier | Notes |
|---|---|---|
| Chrome / Edge latest, desktop | Tier 1 — full functional + a11y + visual | |
| Safari latest, macOS | Tier 1 | |
| Firefox latest, desktop | Tier 1 | |
| Chrome Android (latest, latest − 2) | Tier 1 — includes WebRTC and background/foreground cycling | Dominant African mobile browser |
| Safari iOS (latest, latest − 1) | Tier 1 — includes socket suspension and permission prompts | |
| Samsung Internet | Tier 2 — functional | Material Android share in Africa |
| Opera Mini (Android) | Tier 2 — **graceful degradation only**: assert the widget either works in the HTTP-fallback transport or fails to a visible "contact us" link, never a broken UI | Non-trivial share in West Africa; extreme proxy behaviour |
| UC Browser | Tier 3 — smoke | |
| Chrome / Firefox latest − 4 | Tier 2 — functional | Long-lived corporate BPO desktops |

Additional widget assertions: bundle budget (loader < 3 KB, core < 60 KB gzip) as a failing CI check; cold load on a throttled 200 kbps / 300 ms RTT profile interactive inside 3 s; no style leakage in either direction against three hostile host pages (Bootstrap, Tailwind with aggressive resets, a legacy page with global `* { }` rules); axe-core clean at WCAG 2.2 AA; keyboard-only completion of a full conversation including file upload; screen-reader announcements verified on NVDA and VoiceOver.

### 7.15.7 Load profile per channel

Load tests run per channel with distinct shapes, because a peak that is benign on email is pathological on USSD.

| Channel | Shape | Target | Assertion |
|---|---|---|---|
| Web chat | Sustained concurrency with 30 s think time | 10,000 concurrent sockets per cell | Event→client p95 < 300 ms; zero socket drops during a rolling deploy |
| WhatsApp inbound | Burst — campaign reply spike | 0 → 2,000 msg/s in 10 s, 5 min sustained | Ingest ack p95 < 500 ms; zero loss; queue drains within 2 min of burst end |
| WhatsApp outbound | Campaign ramp | 100,000 messages at the provider rate ceiling | No conversational reply delayed > 2 s by campaign traffic (bucket isolation) |
| Email | Steady with attachment-heavy tail | 500 msg/s, 20% with attachments ≥ 5 MB | Parse worker memory ceiling never breached; no thread mis-match |
| SMS | Steady plus DLR storm | 1,000 msg/s out, 3,000 DLR/s in | Status callbacks correlate; monotonic state preserved |
| USSD | **Concurrency-bound, latency-critical** | 2,000 concurrent sessions | **p99 response well inside the aggregator deadline**; zero session-state loss; state recoverable after a pod kill |
| Voice / WebRTC | Concurrent calls | Per Part VI | TTFAB p50 < 800 ms, p95 < 1,500 ms |
| Mixed realistic | Production channel mix at 3× forecast peak | — | All SLOs held; no channel starves another |

Chaos scenarios run against the mixed profile: kill a random `gw-channel` pod mid-burst; partition Valkey; make a provider return 100% 429 for 60 s then recover; make a provider return 100% 500 for 10 minutes; delay all webhooks by 90 s; deliver every webhook exactly twice; expire every media handle before fetch. The pass criterion for all seven is the same and it is the one that matters: **zero message loss, and every SLO either held or degraded within its documented envelope.**

---

## 7.16 Issues raised against Part 0 — all resolved

This part was drafted against Part 0 v1.0 and raised seven defects. **All seven were accepted and corrected in Part 0 v1.1–v1.3.** They are retained here as a record of the change, not as outstanding work — no ADR is required for any of them.

| # | Raised | Resolution in Part 0 |
|---|---|---|
| 1 | §0.8 work-item `type` enum omitted `sms` and `ussd`; USSD cannot be mapped to `social_message` because it is synchronous and blocking at concurrency cost 1.0 | **v1.1** added both types with the concurrency reasoning stated in §0.8 |
| 2 | §0.7 declared `message` as a canonical domain while every event placed messages under `conversation` | **v1.1** removed `message` as a domain and made the four-segment rule explicit |
| 3 | Service and app counts did not reconcile with the tables | **v1.1** corrected to 5 apps + 37 services; the tables now enumerate exactly that |
| 4 | §0.11 published no SLO for seventeen named services despite §0.5 claiming every service had one | **v1.1** completed the table; **v1.3** added front-end application SLOs as well |
| 5 | No service owned customer-facing outbound | **v1.1** added `svc-campaign` for bulk and campaign sends; **v1.3**'s ownership ruling scoped `svc-notify` to internal *and* single transactional customer-facing sends, closing the MVP gap where an OTP had no owner |
| 6 | §0.9 gave Arabic a split "T1 text / T2 voice" tier that was not a value in its own four-tier model | **v1.1** made the registry **per-modality** (`tier_text`, `tier_stt`, `tier_tts`, with effective voice tier being the worst of the three) |
| 7 | Terminology drift on `widget-web` between §0.3 and §0.5 | Cosmetic; `widget-web` is an app per §0.5 and §0.12, and §0.3's entry describes its technology choice |

Separately, a discrepancy in the vendor research rather than Part 0: §2.2 of the pricing research states WhatsApp marketing is "6–18× utility in every African market", but the rate-card figures give 5.0× (South Africa), 5.6× (Kenya), 7.7× (Nigeria) and 17.9× (Egypt). This document models the computed per-market ratios.

Separately, a discrepancy in the vendor research rather than Part 0: §2.2 of the pricing research states WhatsApp marketing is "6–18× utility in every African market", but the rate-card figures give 5.0× (South Africa), 5.6× (Kenya), 7.7× (Nigeria) and 17.9× (Egypt). This document models the computed per-market ratios.

