# ANNEX A — TICKETING & CASE MANAGEMENT (DOMAIN SPECIFICATION)

**Status:** Binding domain specification. Subordinate to `part-00-canonical-decisions.md`; where this document and Part 0 disagree, Part 0 wins and this document is amended by ADR.
**Owning service:** `svc-ticket` (Plane 4 — Customer & Case). Direct collaborators: `svc-sla`, `svc-workflow`, `svc-routing`, `svc-ai-orchestrator`, `svc-config`, `svc-audit`, `svc-compliance`, `svc-billing`.
**Codename:** AKILI. **Date:** 20 August 2026.

---

## A.1 Thesis — ticketing is the connective layer, not a module

A CCaaS platform without a case model is a switchboard. Conversations arrive, are handled, and evaporate. Everything the buyer actually pays for — SLA accountability, quality management, workforce forecasting, resolution-based billing, regulatory audit trail, customer history — requires a durable object that outlives the conversation that created it. That object is the ticket.

`svc-ticket` is the only entity in AKILI that simultaneously references a customer, one or more conversations, one or more interactions, a queue, an assignment, an SLA policy, a workflow instance, a QA scope, a resolution claim in the billing ledger, and a retention class. It is the join. Six consequences follow, and each is a design constraint rather than an aspiration:

| Concern | Why it needs the ticket | What it uses |
|---|---|---|
| **Accountability** | An SLA cannot attach to an ephemeral conversation that ends when the customer closes the browser tab. It attaches to a case that persists until resolution is verified. | `sla_policy_id`, deadlines, pause ledger |
| **Continuity** | Africa/emerging-market traffic is multi-channel and interrupted: a WhatsApp thread on Monday, a call on Tuesday, an email on Thursday, all one problem. Only a case can hold that together. | conversation links, interaction links |
| **Quality** | `svc-qa` evaluates resolution quality, documentation quality and compliance adherence, none of which are observable from a single message stream. | timeline, resolution ledger, notes |
| **Forecasting** | `svc-wfm` must forecast deferred work separately from real-time work; deferred work is *tickets in a backlog with an arrival distribution and an ageing profile*, not calls in Erlang C. | created/resolved counts, backlog, AHT |
| **Monetisation** | D6 makes the Resolution Ledger the invoice. A Verified Resolution is asserted against a case, not a chat session, because verification is post-hoc and the case is what survives long enough to be verified. | resolution verification state |
| **Regulatory defence** | MGA Art. 19 requires a clear and detailed audit trail of player interactions for at least two calendar years; UKGC's identify/act/evaluate cycle requires evidence that an identified risk was acted on and the action evaluated. Both are case-shaped, not message-shaped. | audit history, compliance flags, timeline |

### What breaks if ticketing is bolted on late

This is stated concretely because "integrate early" is otherwise unfalsifiable advice.

1. **Retrofitting `organization_id`.** Part 0 §0.6 makes `tenant_id` + `organization_id` mandatory on every domain table and explicitly non-retrofittable. A ticket store built without the BPO dimension cannot report, bill or partition per end-client, and backfilling organisation attribution onto historical cases is guesswork.
2. **SLA timers become unauditable.** If pause/resume semantics are added after status management exists, historical tickets have no pause ledger, so every SLA report before the change is incomparable with every report after it. Buyers treat SLA discontinuities as evidence of unreliability.
3. **The Resolution Ledger cannot be reconciled.** Billing on verified resolutions requires the verification state to be a first-class, immutable, event-sourced attribute from the first ticket. Bolt it on and the first quarter's invoices are unprovable, which is the single most dangerous commercial failure mode in the D6 pricing model.
4. **Merge becomes lossy forever.** Merge and split semantics must be defined before tenants accumulate data. Systems that add merge later almost always implement it destructively, and the resulting analytics gaps are permanent.
5. **Routing forks.** If tickets are not work items under §0.8 from the start, a second routing path appears — "ticket assignment" beside "contact routing" — and the two diverge in skills, capacity accounting and reporting. Part 0's universal work item exists specifically to prevent this.
6. **Custom schemas calcify.** Vertical packs are configuration (§0.14). If categories, statuses and fields are enumerated in code because the first ticket table was expedient, every vertical becomes a code branch and the horizontal ICP thesis collapses.

**Design stance.** Ticketing is built in Sprint T1 as domain foundation, before agent workspace, before AI, before analytics. `svc-ticket` is on the critical path of `svc-sla`, `svc-workflow`, `svc-qa`, `svc-wfm`, `svc-billing` and `svc-analytics`, and is therefore treated as core infrastructure with a 99.9% availability SLO and a write p95 under 200 ms (§0.11).

---

## A.2 Ticket sources — every creation path

Every ticket carries `source_type` and `created_by_type` (`customer` | `human_agent` | `ai_agent` | `system` | `integration`). No creation path bypasses the canonical create pipeline, which is: idempotency check → tenant/organisation resolution → schema resolution → field defaulting → dedup evaluation → guardrail scan → persist → `akili.ticket.ticket.created` → workflow trigger evaluation → SLA policy binding → routing enqueue.

| # | Source | Trigger | Default field population | Dedup check | Human confirmation |
|---|---|---|---|---|---|
| 1 | **Customer — portal** | Authenticated submit in `web-portal` | requester = authed identity; channel `portal`; category from portal form; language from profile/browser; segment/VIP from `svc-customer`; jurisdiction from tenant+customer | Exact: open ticket, same requester, same category, created < 24 h. Semantic: pgvector similarity on subject+description ≥ threshold | No. Duplicate suggestion shown to the customer before submit ("is this about your existing case #…?") |
| 2 | **Customer — public web form** | Unauthenticated submit | requester resolved by email/phone match, else provisional contact; channel `web_form`; org resolved from form key | Exact on email + subject hash < 1 h (protects against double-submit); semantic on description | No. CAPTCHA plus rate limit instead |
| 3 | **Customer — email** | `svc-email` ingest, no thread match | Thread reconstruction first; subject → `subject`; body → `description`; attachments extracted; language detected by `svc-language`; category by AI (see A.8) | Thread-id / references match → append to existing ticket, not new. Then exact on message-id, then semantic | No, but AI categorisation confidence below threshold leaves `category` unset rather than guessing |
| 4 | **Agent-created** | Human agent action in `web-agent` (blank ticket, or "create from conversation") | Prefilled from conversation context: customer, conversation, channel, language, segment; `created_by` = agent; queue defaults to agent's team queue | Live duplicate panel while typing (semantic, on the customer's open + recently closed tickets) | Not required, but the agent must dismiss a surfaced duplicate explicitly, and the dismissal is audited |
| 5 | **AI-created (conversational)** | `svc-ai-orchestrator` determines the contact needs durable follow-up | Full population: category, subcategory, intent, urgency, sentiment, summary as description, transcript linked, AI confidence recorded | Semantic dedup mandatory before create; on match the AI links rather than creates | Tier 1 write when it only records; **Tier 2** when it also commits a customer-visible promise. Autonomous create allowed; autonomous *close* is not (A.19) |
| 6 | **Auto from conversation (digital)** | Conversation ends in a non-resolved terminal state, or a predicate in the conversion rule set fires (A.6) | conversation_id, channel, customer, language, transcript link, AI summary, sentiment trajectory | Open ticket on same conversation → link, never duplicate | No |
| 7 | **Auto from social** | Inbound social DM/mention matching a service predicate (`gw-channel` connector) | channel `social_<network>`; requester from social handle → identity resolution in `svc-customer`; public/private visibility flag | Handle + 24 h window, exact; semantic on content | No. Public-channel tickets are flagged `public_thread` so replies pass the outbound policy check |
| 8 | **Auto from voice** | Call ends with disposition in the ticket-generating set, or agent presses "create case", or AI post-call analysis flags unresolved | call_id, recording ref, transcript ref, AI call summary as description, disposition, wrap-up notes, duration → `handling_time_seconds` | Same customer, same intent, open ticket within 7 days → suggest link | Agent-initiated: no. AI post-call: no confirmation to create, but assignment recommendation requires acceptance |
| 9 | **Auto from live chat / widget** | Chat ends unresolved, or customer requests follow-up, or AI hands over after hours | conversation link, chat transcript, page URL / app context, visitor metadata | Session + visitor id, exact; semantic on content | No |
| 10 | **Auto from WebRTC call** | Same as voice; `channel = webrtc` and the widget context is retained | As voice, plus originating page, device, network quality metrics (useful for fault tickets in telco) | As voice | No |
| 11 | **Internal ticket** | Agent, supervisor or another service raises work with no external requester (facilities, access request, back-office task) | `requester_type = internal`; requester = staff user; `customer_visible = false`; queue = internal; no CSAT | Exact on requester + category + 24 h | No |
| 12 | **Escalation ticket** | Escalation action creates a *child* case for a specialist or compliance function while the parent remains owned by L1 | parent_ticket_id, inherited customer/conversation/segment/jurisdiction, escalation_level + 1, escalation reason, full context snapshot | Existing open child of same type on same parent → block and surface | Supervisor-configurable: some escalation types (compliance, regulator complaint) require approval before creation |
| 13 | **System — SLA breach** | `akili.sla.breach.occurred` on a case where the tenant's policy says a breach raises a governance case | Links breached ticket as `caused_by`; category `sla_breach`; queue = operations | One breach case per breached timer per ticket | No |
| 14 | **System — incident linkage** | An incident cluster is confirmed (A.8) and a master incident case is opened; member tickets become children | Incident master: category `incident`; children linked `incident_of` | Cluster key uniqueness | Cluster *detection* is automatic; promotion to a master incident requires a human (operations) — Tier 2 |
| 15 | **System — QA failure** | `akili.qa.evaluation.completed` with score below the tenant's coaching threshold, or a compliance-fail item | Coaching case: requester_type internal; affected party = the evaluated agent; linked to the evaluated interaction; `pii_scope = staff` | One per evaluation | No, but visibility is restricted to the agent, their leader and QA |
| 16 | **Integration-created** | Inbound webhook or CRM sync via `svc-integration` | `source_system`, `source_reference`, mapped fields per the connector's field map; unmapped fields land in custom fields | `source_system` + `source_reference` uniqueness is enforced as a hard constraint | No |
| 17 | **Bulk import** | Admin migration job | Schema-validated CSV/JSONL; `source_system = import`; original id retained as `source_reference`; timers not started retroactively unless explicitly requested | `source_system` + `source_reference` uniqueness; report-only dry run first | Import plan requires admin approval; no SLA breach events are emitted for imported history |
| 18 | **Scheduled / recurring** | `svc-workflow` scheduled action (periodic compliance review, monthly reconciliation task) | Template-driven; owner from the template; due date computed | Template + period key uniqueness | No |

**Idempotency rule.** Every create path supplies an idempotency key: portal/form submissions use a client-generated ULID; email uses `message-id`; voice uses `call_id` + purpose; integrations use `source_system` + `source_reference`; AI uses `ai_session_id` + purpose. Duplicate keys return the existing ticket. This is the primary defence against the duplicate-ticket storm failure mode (A.22).

**Guardrail rule.** Description and attachments pass through `svc-guardrail` before persistence. PAN detection redacts in place and raises `akili.compliance.signal.detected`; vulnerability, self-harm, responsible-gambling, AML and legal-threat signals set the corresponding regulatory flag, force minimum priority and, per §0.10 rule 7, prevent autonomous AI handling regardless of source.

---

## A.3 Ticket data model

### A.3.1 Classification keys used in the tables

**PII class:** `P0` non-personal · `P1` pseudonymous identifier · `P2` identifying/contact data · `P3` special-category or regulated-sensitive (health, vulnerability, RG status, biometric, criminal) · `P4` payment data (never persisted in the clear; masked at ingest).

**Retention class:** `R-OP` operational default, per-tenant, typically 24 months · `R-REG-24M` regulated interaction audit trail, minimum two calendar years (MGA Art. 19) · `R-LOG-12M` security/audit log, ≥ 12 months with ≥ 3 months hot-searchable (PCI Req. 10) · `R-FIN-7Y` financial record · `R-MIN` minimise aggressively, default 90 days · `R-DERIVED` recomputable, retained only while the source is retained · `R-HOLD` legal hold, overrides all shorter classes. The effective class for any field is `max(tenant policy, jurisdiction policy, data-class floor)` resolved by `svc-compliance` — see A.11.6.

**Mutability:** `IMM` immutable after create · `SYS` system-maintained only · `MUT` mutable by authorised actor · `APP` append-only · `DER` derived/computed.

### A.3.2 Base fields (from the canonical brief)

| Field | Type | Card. | Req. | Default | Mut. | Who may change | Cust. visible | PII | Retention | Indexed |
|---|---|---|---|---|---|---|---|---|---|---|
| `ticket_id` | ULID | 1 | yes | generated | IMM | — | no | P1 | R-OP | PK |
| `reference` | string (human-readable, per-tenant prefix + sequence, e.g. `ACME-CS-000123`) | 1 | yes | generated | IMM | — | yes | P1 | R-OP | unique |
| `customer_id` | ULID → `svc-customer` | 0..1 | no | resolved | MUT | agent, admin, identity-resolution job | no | P1 | R-OP | yes |
| `contact_id` | ULID (specific contact/persona of the customer) | 0..1 | no | resolved | MUT | agent, admin | no | P1 | R-OP | yes |
| `conversation_ids` | ULID[] | 0..n | no | from source | APP | system, agent (link/unlink) | partly | P1 | R-REG-24M | yes |
| `channel` | enum (source channel of origin) | 1 | yes | from source | IMM | — | yes | P0 | R-OP | yes |
| `subject` | string ≤ 255 | 1 | yes | AI or customer input | MUT | requester, agent | yes | P2 | R-OP | FTS |
| `description` | rich text | 1 | yes | first message / AI summary | MUT (edits versioned) | requester (portal, before first response), agent | yes | P2 | R-OP | FTS |
| `category` | ref → tenant taxonomy | 0..1 | conditional | AI or form | MUT | agent, workflow, AI (Tier 1) | configurable | P0 | R-OP | yes |
| `subcategory` | ref → taxonomy (child of category) | 0..1 | conditional | AI | MUT | as category | configurable | P0 | R-OP | yes |
| `issue_type` | ref → taxonomy (question / incident / problem / request / complaint / dispute / fault) | 1 | yes | `question` or from schema | MUT | agent, workflow, AI (Tier 1) | yes | P0 | R-OP | yes |
| `priority` | enum `low`\|`normal`\|`high`\|`urgent`\|`critical` | 1 | yes | schema default | MUT | agent (bounded), supervisor, workflow, AI recommend-only by default | yes | P0 | R-OP | yes |
| `severity` | enum `s1..s4` (impact scale, independent of urgency) | 0..1 | no | derived | MUT | agent, supervisor, workflow | no | P0 | R-OP | yes |
| `status` | ref → lifecycle state | 1 | yes | `new` | MUT (transition-guarded) | per transition matrix (A.5) | yes (mapped label) | P0 | R-OP | yes |
| `substatus` | ref → tenant substatus within status | 0..1 | no | none | MUT | agent, workflow | configurable | P0 | R-OP | yes |
| `customer_segment` | string (snapshot at create, refreshed on demand) | 0..1 | no | from `svc-customer` | SYS/MUT | system, supervisor override | no | P1 | R-OP | yes |
| `vip_status` | enum `none`\|`vip`\|`vip_plus`\|`named_account` | 1 | yes | from `svc-customer` | MUT | system, supervisor | no | P1 | R-OP | yes |
| `language` | BCP-47 | 1 | yes | detected by `svc-language` | MUT | agent, customer (portal) | yes | P0 | R-OP | yes |
| `assigned_team_id` | ULID | 0..1 | no | from routing | MUT | routing, supervisor, workflow | no | P0 | R-OP | yes |
| `assigned_agent_id` | ULID | 0..1 | no | from routing | MUT | routing, supervisor, agent (self-assign if permitted) | configurable | P1 | R-OP | yes |
| `queue_id` | ULID | 1 | yes | from routing rules | MUT | routing, supervisor, workflow | no | P0 | R-OP | yes |
| `sla_policy_id` | ULID | 0..1 | no | matched by `svc-sla` | SYS | `svc-sla` on (re)evaluation | no | P0 | R-OP | yes |
| `sla_deadline_resolution` | timestamptz | 0..1 | no | computed | SYS | `svc-sla` only | yes (as "expected by") | P0 | R-REG-24M | yes |
| `sla_deadline_first_response` | timestamptz | 0..1 | no | computed | SYS | `svc-sla` only | yes | P0 | R-REG-24M | yes |
| `sla_deadline_next_response` | timestamptz | 0..1 | no | computed | SYS | `svc-sla` only | no | P0 | R-REG-24M | yes |
| `escalation_level` | int 0..n | 1 | yes | 0 | SYS | escalation engine only | no | P0 | R-OP | yes |
| `parent_ticket_id` | ULID | 0..1 | no | null | MUT | agent, workflow | no | P1 | R-OP | yes |
| `child_ticket_ids` | derived from parent links | 0..n | — | — | DER | — | no | P1 | R-DERIVED | yes |
| `related_ticket_links` | typed edge set (A.13) | 0..n | no | — | APP (soft-delete) | agent, AI (suggest), workflow | no | P1 | R-OP | yes |
| `related_interaction_ids` | ULID[] → interactions | 0..n | no | from source | APP | system, agent | no | P1 | R-REG-24M | yes |
| `tags` | string[] from tenant tag registry (+ free tags if permitted) | 0..n | no | AI-suggested | MUT | agent, workflow, AI (Tier 1) | configurable | P0 | R-OP | yes |
| `internal_notes` | note[] (see child entity) | 0..n | no | — | APP | agent, supervisor, AI | **no** | P2 | R-OP | FTS (internal scope) |
| `public_notes` | note[] (customer-visible replies/comments) | 0..n | no | — | APP | agent, requester, AI (with approval per A.19) | yes | P2 | R-REG-24M | FTS |
| `attachments` | attachment[] (object-store refs) | 0..n | no | — | APP | agent, requester, system | per-attachment flag | P2/P3 | R-OP or R-MIN | metadata only |
| `audit_history` | audit_event[] in `svc-audit` | 0..n | yes | — | APP | nobody (append-only) | no | P2 | R-LOG-12M / R-REG-24M | yes |
| `created_at` | timestamptz | 1 | yes | now() | IMM | — | yes | P0 | R-REG-24M | yes |
| `updated_at` | timestamptz | 1 | yes | now() | SYS | — | no | P0 | R-OP | yes |
| `first_response_at` | timestamptz | 0..1 | no | null | SYS | set once by first qualifying outbound | yes | P0 | R-REG-24M | yes |
| `resolved_at` | timestamptz | 0..1 | no | null | SYS | lifecycle engine | yes | P0 | R-REG-24M | yes |
| `closed_at` | timestamptz | 0..1 | no | null | SYS | lifecycle engine | yes | P0 | R-REG-24M | yes |
| `reopened_at` | timestamptz (last) | 0..1 | no | null | SYS | lifecycle engine | yes | P0 | R-OP | yes |
| `resolution_reason` | ref → tenant resolution reason list | 0..1 | on resolve | — | MUT (locked after close+N days) | agent, AI (with verification) | configurable | P0 | R-OP | yes |
| `disposition` | ref → tenant disposition tree (outcome coding) | 0..1 | on close | — | MUT | agent, workflow | no | P0 | R-OP | yes |
| `csat_score` / `csat_comment` / `csat_responded_at` | int + text + ts | 0..1 | no | — | IMM once submitted | requester only | yes (own) | P2 | R-OP | score indexed |
| `root_cause` | ref → tenant root-cause taxonomy | 0..1 | no | AI-suggested | MUT | agent, problem manager, AI (suggest) | no | P0 | R-OP | yes |

### A.3.3 Additions a world-class system requires — explicitly called out

Every field below is an addition to the base brief. The justification column states what fails without it.

| Field | Type | Card. | Req. | Default | Mut. | Who may change | Cust. visible | PII | Retention | Indexed | Justification |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `tenant_id` | ULID | 1 | yes | context | IMM | — | no | P0 | R-OP | yes (RLS) | Part 0 §0.6. RLS predicate; without it there is no isolation test to pass. |
| `organization_id` | ULID | 1 | yes | context | IMM (transfer is an audited admin operation) | admin only | no | P0 | R-OP | yes (RLS) | The BPO model. One BPO tenant, many end-clients, separate reporting, branding, SLAs and sometimes residency. Non-retrofittable. |
| `business_unit_id` | ULID | 0..1 | no | from queue | MUT | supervisor | no | P0 | R-OP | yes | Routing, WFM and reporting grouping below organisation. |
| `jurisdiction` | ISO-3166 + policy id | 1 | yes | resolved from tenant, organisation, customer residence and channel | SYS (MUT with audit) | compliance admin | no | P0 | R-OP | yes | Retention, model allow-list, breach clock and lawful-basis all key off it. D4/§0.10 rule 10. A ticket without a jurisdiction cannot be retained lawfully or routed to a compliant model. |
| `source_type` | enum (A.2 rows) | 1 | yes | from path | IMM | — | no | P0 | R-OP | yes | Distinguishes AI-created from agent-created from imported. Required for honest deflection and automation metrics. |
| `source_system` | string | 0..1 | no | — | IMM | — | no | P0 | R-OP | yes | Migration and CRM federation lineage. |
| `source_reference` | string | 0..1 | no | — | IMM | — | yes (optional) | P1 | R-OP | unique with `source_system` | Idempotency for integrations and imports; the hard defence against duplicate storms. |
| `requester_id` | ULID (who asked) | 0..1 | no | from source | MUT | agent | yes | P1 | R-OP | yes | The requester and the affected party differ constantly: a parent reports on a child's account, a corporate admin reports for an employee, a BPO client's agent reports for an end user, a relative reports a vulnerability concern. Conflating them corrupts CSAT targeting, consent, DSAR scope and RG intervention. |
| `affected_party_id` | ULID (whose account/service) | 0..1 | no | = requester | MUT | agent, compliance | no | P1 | R-OP | yes | As above. Also the correct subject for DSAR and RG marker aggregation. |
| `affected_party_relationship` | enum `self`\|`guardian`\|`authorised_rep`\|`employer`\|`third_party`\|`unknown` | 1 | yes | `self` | MUT | agent | no | P0 | R-OP | no | Determines whether information may lawfully be disclosed to the requester. |
| `watchers` | user[] + external cc[] | 0..n | no | — | APP | agent, requester (portal cc) | partly | P2 | R-OP | yes | Email cc semantics, supervisor follow, account-manager visibility on VIP cases. Without it, cc'd parties silently drop out of email threads. |
| `handling_time_seconds` | int (sum of agent focus + call/chat time) | 1 | yes | 0 | SYS | — | no | P0 | R-OP | yes | AHT for deferred work feeds `svc-wfm` and cost-per-ticket. Cannot be derived after the fact. |
| `effort_points` | numeric (optional tenant complexity score) | 0..1 | no | — | MUT | agent | no | P0 | R-OP | no | Backlog capacity planning where minutes are a poor proxy. |
| `reopen_count` | int | 1 | yes | 0 | SYS | — | no | P0 | R-OP | yes | Reopen rate is the primary honesty check on premature closure, including AI closure. |
| `transfer_count` | int | 1 | yes | 0 | SYS | — | no | P0 | R-OP | yes | Detects routing misconfiguration and hot-potato behaviour. |
| `touch_count` | int (distinct agent handling episodes) | 1 | yes | 0 | SYS | — | no | P0 | R-OP | yes | One-touch resolution rate; correlates with CSAT more strongly than raw resolution time. |
| `agent_reply_count` / `customer_reply_count` | int | 1 | yes | 0 | SYS | — | no | P0 | R-OP | yes | Distinguishes a long case from a churning case. |
| `pending_since` | timestamptz | 0..1 | no | null | SYS | lifecycle engine | no | P0 | R-OP | yes | Ageing within a pending state; drives reminder and auto-close workflows. |
| `pending_reason` | ref → tenant list | 0..1 | conditional (required when status is pending) | — | MUT | agent | configurable | P0 | R-OP | yes | Anti-gaming: "pending customer" with no reason is the standard SLA-evasion move. |
| `next_action_owner` | enum `us`\|`customer`\|`third_party` + user ref | 1 | yes | `us` | MUT | agent, workflow | yes (coarse) | P1 | R-OP | yes | Makes "who is blocking" queryable, which is what supervisors actually need from a backlog. |
| `next_action_due_at` | timestamptz | 0..1 | no | — | MUT | agent, workflow | yes | P0 | R-OP | yes | The commitment the agent made, which is frequently tighter than the SLA. |
| `financial_impact_amount` / `financial_impact_currency` | numeric + ISO-4217 | 0..1 | no | — | MUT | agent, finance | no | P2 | R-FIN-7Y | yes | Disputes, chargebacks, withdrawals, credit adjustments. Prioritisation, approval thresholds (Tier 3 ceilings) and financial reconciliation all need it. Multi-currency is mandatory given the ZAR/KES/NGN/EGP/MAD/GHS price lists in D6. |
| `regulatory_flags` | enum[] `rg_marker`\|`self_exclusion`\|`vulnerability`\|`aml`\|`fraud`\|`kyc`\|`complaint_regulated`\|`regulator_correspondence`\|`legal_threat`\|`data_subject_request`\|`breach_related`\|`pci_scope` | 0..n | no | from `svc-guardrail` | APP (clear requires compliance role) | guardrail, compliance officer | no | P3 | R-REG-24M | yes | MGA Art. 17A markers of harm, UKGC identify/act/evaluate, breach clocks and DSAR all need a queryable flag on the case, not a note buried in text. Flags raise the retention floor and disable AI autonomy. |
| `complaint_stage` | enum `none`\|`internal`\|`final_response`\|`adr`\|`regulator` + `complaint_received_at` | 0..1 | no | `none` | MUT | agent, compliance | yes | P2 | R-REG-24M | yes | Regulated complaint clocks (banking, insurance, gambling) are separate from operational SLAs and have statutory deadlines. |
| `consent_basis` | ref → `svc-customer` consent record + lawful basis enum | 0..1 | no | resolved | SYS | compliance | no | P2 | R-REG-24M | yes | Outbound contact on a case must be lawful; recording, transcript retention and AI processing all depend on the basis captured at the time, not the basis today. |
| `sentiment_current` / `sentiment_trajectory` | numeric + enum `improving`\|`stable`\|`deteriorating` | 0..1 | no | — | DER | AI only | no | P2 | R-DERIVED | yes | A snapshot sentiment is close to useless; the derivative predicts escalation and dissatisfaction. |
| `ai_created` / `ai_resolved` / `ai_assisted` | bool | 1 | yes | false | SYS | — | no | P0 | R-OP | yes | Honest automation reporting and the deflection-vs-resolution distinction (A.19). |
| `ai_confidence_at_resolution` | numeric 0..1 + `confidence_basis` enum | 0..1 | no | — | IMM | — | no | P0 | R-OP | yes | §0.10 rule 3 requires an explicit, calibrated confidence with a declared basis. |
| `ai_human_verified` | bool + verifier + timestamp | 0..1 | no | false | SYS | agent/supervisor action | no | P0 | R-REG-24M | yes | The gate between Contained and Verified in the ledger. |
| `resolution_verification_state` | enum `unverified`\|`verified`\|`contained`\|`assisted`\|`disputed`\|`reversed` | 1 | yes | `unverified` | SYS (state machine) | verification engine, billing dispute process | no | P0 | R-FIN-7Y | yes | This is the billable unit under D6 and buyers will contest it. It must be event-sourced, immutable in history, and reconcilable to the invoice. |
| `billable_resolution_id` | ULID → Resolution Ledger | 0..1 | no | — | IMM | — | no | P0 | R-FIN-7Y | yes | The join from case to invoice line. |
| `knowledge_article_refs` | article[] + version + usage outcome (`used`\|`used_insufficient`\|`not_relevant`) | 0..n | no | — | APP | agent, AI | no | P0 | R-OP | yes | Article effectiveness, knowledge-gap detection and citation provenance under §0.10 rule 4. |
| `knowledge_gap_flag` | bool + suggested topic | 0..1 | no | false | MUT | agent, AI (suggest) | no | P0 | R-OP | yes | Turns unresolved cases into knowledge backlog rather than tribal memory. |
| `duplicate_of_ticket_id` | ULID | 0..1 | no | — | MUT | agent, workflow | no | P1 | R-OP | yes | Distinct from merge: marks a case closed as duplicate without destroying it. |
| `merged_into_ticket_id` | ULID | 0..1 | no | — | SYS | merge operation | no | P1 | R-OP | yes | Survivor pointer; makes merge reversible and analytics attributable. |
| `merge_group_id` | ULID | 0..1 | no | — | SYS | merge operation | no | P1 | R-OP | yes | Groups a merge event's participants so unmerge can restore exactly. |
| `split_from_ticket_id` + `split_at` | ULID + ts | 0..1 | no | — | IMM | — | no | P1 | R-OP | yes | Lineage for cases carved out of a multi-issue contact. |
| `deletion_state` | enum `active`\|`anonymisation_pending`\|`anonymised`\|`purge_pending`\|`purged` + timestamps + basis | 1 | yes | `active` | SYS | compliance engine | no | P0 | per class | yes | DSAR erasure and retention expiry must be a visible state, not a silent mutation, so that reporting can exclude anonymised rows and audits can prove the action. |
| `legal_hold` | bool + case ref + set_by + set_at | 1 | yes | false | MUT | legal/compliance role only | no | P0 | R-HOLD | yes | Overrides every retention job. Without it, litigation-relevant data is destroyed by a cron. |
| `custom_field_values` | typed key/value set validated against schema version | 0..n | no | schema defaults | MUT | per field-level permission | per field | per field | per field | selected fields indexed | Vertical packs as configuration. |
| `schema_version` | int | 1 | yes | current | IMM | — | no | P0 | R-OP | yes | In-flight tickets keep the schema they were created under (A.4). |
| `lifecycle_id` + `lifecycle_version` | ULID + int | 1 | yes | current | IMM | — | no | P0 | R-OP | yes | Same reasoning for the state machine. |
| `timezone` | IANA tz | 1 | yes | from queue/customer | MUT | agent | no | P0 | R-OP | no | SLA clock arithmetic and "expected by" display must agree. |
| `business_hours_calendar_id` | ULID | 1 | yes | from queue/policy | SYS | `svc-sla` | no | P0 | R-OP | yes | Pinned at policy binding so a calendar edit does not retroactively move historical deadlines. |
| `reference_search_vector` | tsvector / Typesense doc id | 1 | yes | — | DER | — | no | P2 | R-DERIVED | yes | Agent-facing search is a product feature with its own latency budget. |
| `embedding_id` | pgvector ref | 0..1 | no | — | DER | — | no | P2 | R-DERIVED | yes | Semantic dedup, related-ticket linking, incident clustering. Jurisdiction-pinned per D4. |
| `row_version` | int | 1 | yes | 1 | SYS | — | no | P0 | R-OP | no | Optimistic concurrency. Two agents editing one case is the normal state, not an edge case. |
| `last_customer_activity_at` / `last_agent_activity_at` | timestamptz | 0..1 | no | — | SYS | — | partly | P0 | R-OP | yes | Drives reminders, auto-close, and customer-waiting-time SLAs without scanning the timeline. |
| `sla_pause_ledger` | append-only interval[] with reason + actor | 0..n | no | — | APP | `svc-sla` | no | P0 | R-REG-24M | yes | The only defensible way to prove an SLA calculation two years later. |

### A.3.4 Child entities

| Entity | Key attributes | Notes |
|---|---|---|
| `ticket_note` | id, ticket_id, author (human/AI/system), visibility (`internal`\|`public`\|`org_restricted`), body, redaction state, edited_from, channel_of_origin | Public notes are the customer-facing reply stream; edits are versioned, never overwritten. |
| `ticket_attachment` | id, object ref, filename, mime, size, checksum, scan verdict, visibility, redaction state, uploaded_by | Malware scan before availability; PCI/PII scan before customer-visible exposure. |
| `ticket_link` | source_id, target_id, type (A.13), created_by, confidence (if AI), confirmed_by, active | Typed, directional, soft-deletable. |
| `ticket_participant` | ticket_id, actor, role (`assignee`\|`collaborator`\|`watcher`\|`approver`\|`escalation_owner`), from/to | Supports multi-party cases without abusing the assignee field. |
| `ticket_field_change` | ticket_id, field, old, new, actor, actor_type, reason, at | Projection of the audit stream, indexed for the timeline. |
| `ticket_sla_instance` | ticket_id, timer type, policy version, target, deadline, paused_ms, state, breached_at | One row per timer per case; the SLA source of record. |
| `ticket_approval` | ticket_id, type, requested_by, approver(s), state, decision, reason, at | Tier 3 tool calls and financial actions. |
| `ticket_resolution_claim` | ticket_id, claimant (ai_agent/human), claim time, verification state transitions, evidence refs | Feeds `akili.billing.resolution.recorded`. |

---

## A.4 Custom schemas — tenant-defined without deployment

Part 0 §0.2 principle 1 is binding: a new queue, status, category or field must never require a deployment. `svc-config` is the registry; `svc-ticket` is a consumer that caches definitions from the NATS JetStream KV bucket and validates against them.

### A.4.1 What a tenant may define

| Artefact | Scope | Definable properties |
|---|---|---|
| **Category tree** | tenant, optionally per organisation | name, per-language labels, parent, active/deprecated, default priority, default queue, default SLA policy, default issue type, required custom fields, whether customer-selectable in portal |
| **Subcategory** | child of category | as above; depth capped at 4 to keep pick-lists usable and reporting comprehensible |
| **Issue type** | tenant | name, semantics (question/incident/problem/request/complaint/dispute/fault), whether it participates in problem management, whether it is regulated |
| **Custom field** | tenant, org, or category-scoped | key, label per language, type, cardinality, default, validation, help text, placement, conditional visibility, per-queue requirement, per-role read/write, customer visibility, PII class, retention class, whether indexed, whether reportable dimension |
| **Field types** | — | text, long text, integer, decimal, money (amount+currency), boolean, date, datetime, duration, single-select, multi-select, hierarchical select, user ref, team ref, customer ref, ticket ref, URL, email, phone (E.164), country, currency, file ref, computed (expression over other fields, read-only), external lookup (via `svc-integration`, cached) |
| **Validation** | per field | required, min/max, length, regex, allowed set, cross-field predicate ("refund_amount required when category = refund"), uniqueness within an open set, external validation call with timeout and fail-open/fail-closed choice |
| **Conditional visibility** | per field | boolean expression over other field values, queue, channel, segment, VIP, jurisdiction, role, lifecycle state |
| **Per-queue field requirements** | queue × field | optional / required-on-create / required-on-resolve / required-on-close / read-only / hidden. Requirement at resolve is the useful one: it forces disposition discipline without obstructing intake. |
| **Statuses and substatuses** | tenant | label per language, mapped base semantic (see A.5 invariants), colour, whether counted open, SLA timer effect, allowed substatuses |
| **Transitions** | tenant | from → to, allowed roles, required fields, required approval, guard predicate, side-effect actions, whether customer-triggerable |
| **Resolution reasons, dispositions, root causes, tags, pending reasons** | tenant | flat or hierarchical lists with per-language labels, active flags, and required/optional binding to statuses |
| **Vertical pack** | tenant | a signed bundle of all of the above plus workflows, SLA policies, queues, prompts and KB templates, installable and upgradeable as a unit |

### A.4.2 Schema versioning

A tenant's ticket schema is an immutable, numbered version. Editing produces a draft; publishing produces version *n+1* with a changelog, an author, an effective timestamp and an optional staged rollout (percentage of new tickets, or specific queues/organisations first). `akili.config.ticket_schema.published` is emitted; consumers refresh.

**Change classification.**

| Class | Examples | In-flight effect |
|---|---|---|
| **Additive** | new optional field, new category, new tag, new resolution reason, widened select list | In-flight tickets see the new artefact immediately; unset new fields read as null. No migration. |
| **Restrictive** | field becomes required, select value removed, category deprecated, validation tightened | In-flight tickets keep their original `schema_version` and are **not** retroactively invalidated. New requirements apply at the next *transition that declares them* (typically resolve/close), and only for tickets created on or after the publishing version — unless the admin explicitly opts into retrofit, which runs as a visible backfill job with a dry-run report. |
| **Breaking** | field type change, key reuse, category re-parenting that changes reporting lineage | Not permitted as an edit. The old field is deprecated (hidden, retained, still reportable) and a new field is created. Re-parenting creates a new node and marks the old one deprecated so historical aggregates remain stable. |
| **Deletion** | field removed | Soft-delete only. Data is retained under its retention class, excluded from forms, still exportable and reportable. Hard purge is a separate, audited compliance operation. |

**Rules on in-flight tickets.** A ticket carries `schema_version` and `lifecycle_version` for life. Rendering uses the ticket's version, so an agent never sees a form that contradicts the data. Reporting resolves dimensions through a slowly-changing-dimension table in ClickHouse keyed by (artefact id, version, valid_from, valid_to), so a category rename does not silently rewrite last quarter's figures. Deprecated values remain selectable on tickets that already hold them and are not selectable on new ones.

**Guardrails.** Publishing runs a validation pass: no cycles in conditional visibility, no orphaned required fields, no unreachable statuses, no transition matrix that traps a ticket, select lists under a size ceiling, custom-field count under a per-tenant ceiling (indexes are finite), and every new field assigned a PII class and retention class — the last is non-waivable, enforcing §0.13 item 8 at configuration time rather than at review time.

---

## A.5 Ticket lifecycle and status management

### A.5.1 Default lifecycle

```
                        ┌──────────────────────────── Cancelled
                        │                                  ▲
  New ──► Open ──► Assigned ──► In Progress ──┬──► Resolved ──► Closed
   │        │          │             │        │        ▲          │
   │        │          │             │        │        │          │
   │        │          │             ├──► Pending Customer        │
   │        │          │             ├──► Pending Internal        │
   │        │          │             ├──► Pending Third Party     │
   │        │          │             └──► Escalated ──────┘       │
   │        │          │                                          │
   │        └──────────┴──► Merged / Duplicate                    │
   │                                                              │
   └──────────────────────────────► Reopened ◄─────────────────────┘
                                       │
                                       └──► In Progress
```

### A.5.2 Status table

`FR` = first-response timer, `NR` = next-response timer, `RES` = resolution timer, `CWT` = customer-waiting-time timer.

| Status | Base semantic | Who may set | Trigger | FR | NR | RES | CWT | Counts open | Notifications | Automations |
|---|---|---|---|---|---|---|---|---|---|---|
| **New** | intake | system only | Ticket created; not yet triaged or enqueued as offered | run | — | run | run | yes | Requester acknowledgement (if channel permits); queue arrival to supervisors on threshold | Categorise, prioritise, SLA bind, dedup, route |
| **Open** | queued/unassigned | system, routing, supervisor | Enqueued and awaiting assignment; also the state after unassignment | run | run | run | run | yes | Queue backlog alerts | Backlog assignment sweep, ageing escalation |
| **Assigned** | owned, not started | routing, supervisor, agent (accept/self-assign) | Work item assigned to an agent | run | run | run | run | yes | Assignee notification; VIP fan-out | Acceptance timer; auto-reassign on non-acceptance |
| **In Progress** | actively worked | assignee, supervisor | Agent begins work (explicit, or first reply/first note) | run | run | run | run | yes | None by default | Handling-time accrual starts; agent-assist activates |
| **Pending Customer** | blocked on requester | assignee, workflow, AI (Tier 2, with a sent request) | Information requested from the requester | **paused** | paused | **paused** | **run** | yes (separately bucketed) | Request-for-information to requester; reminder schedule armed | Reminder ladder; auto-resolve after N days of silence (configurable, disabled for regulated flags) |
| **Pending Internal** | blocked on another internal team | assignee, workflow | Dependency on engineering, finance, back office | run if no first response yet | paused | paused | run | yes | Notify dependency owner + assignee | Dependency chase workflow; child ticket often created |
| **Pending Third Party** | blocked externally | assignee, workflow | Awaiting carrier, PSP, card scheme, regulator, vendor | run if no first response yet | paused | paused | run | yes | Notify assignee on chase date | Chase schedule; external reference recorded |
| **Escalated** | raised a level | escalation engine, supervisor, agent (request) | Manual or automatic escalation | run | run | run | run | yes | Fan-out per A.14 | Escalation SLA overlay applied; context snapshot taken |
| **Resolved** | solution provided, awaiting confirmation | assignee, AI (bounded — A.19), workflow | Agent or AI asserts the issue is solved | stop | stop | **stop** | stop | **no** (in "pending confirmation" bucket) | Resolution notice to requester; CSAT survey armed | Confirmation window timer; auto-close after N days; resolution verification job |
| **Closed** | terminal | system (auto-close), supervisor, requester (portal) | Confirmation window elapsed, requester confirms, or supervisor closes | stop | stop | stop | stop | no | Closure notice (configurable) | Resolution ledger claim finalised; retention clock starts; QA sampling eligible |
| **Reopened** | returned to work | requester reply, agent, supervisor, workflow | Requester responds after resolve/close within the reopen window, or explicit reopen | new NR only | **restart** | **restart** (new target, original retained) | run | yes | Assignee + team leader; VIP fan-out | Reopen count increments; reopen-reason capture; original resolution claim disputed |
| **Cancelled** | terminal, no service delivered | supervisor, requester (portal, pre-first-response), workflow | Withdrawn, created in error, spam, out of scope | stop | stop | stop | stop | no | Requester notice if customer-raised | Excluded from resolution metrics and from the ledger |
| **Merged** | terminal, absorbed | merge operation only | Merged into a survivor | stop | stop | stop | stop | no | None to requester (survivor communicates) | Timeline pointer to survivor; unmerge remains possible |
| **Duplicate** | terminal, duplicate of another | agent, workflow (with confirmation) | Confirmed duplicate, kept distinct rather than merged | stop | stop | stop | stop | no | None | `duplicate_of` set; contact-rate metrics still count the contact |

### A.5.3 Configurable lifecycles

A tenant may add statuses, rename any status per language, add substatuses, restrict transitions by role, require fields or approvals on a transition, and define more than one lifecycle (for example: a support lifecycle, a regulated-complaint lifecycle with statutory stages, a back-office task lifecycle, an iGaming withdrawal-review lifecycle). A lifecycle is selected by issue type, category, queue or organisation. Every custom status **must** declare a base semantic from the fixed set `intake | queued | owned | active | pending_customer | pending_internal | pending_external | escalated | resolved | closed | cancelled | absorbed`, because reporting, SLA behaviour and the WFM backlog model key off the semantic, not the label.

### A.5.4 Invariants that cannot be configured away

1. Every lifecycle has exactly one intake state and at least one terminal state, and every state can reach a terminal state. Verified at publish time.
2. `created_at`, `first_response_at`, `resolved_at`, `closed_at` are set by the engine, never by a user or a workflow.
3. A ticket in a `resolved`, `closed` or `cancelled` semantic has no running SLA timer. A ticket in an `active` or `queued` semantic has at least one.
4. Only one status is current; status history is append-only and immutable.
5. Transition to a terminal state requires the fields declared required-on-close by the effective schema.
6. A ticket carrying any `regulatory_flags` value cannot be auto-closed by a silence timer and cannot be resolved by AI without human verification.
7. `Merged` may only be set by the merge operation, and only with a survivor pointer.
8. Reopen after close is permitted only inside the tenant's reopen window; beyond it a new ticket is created and linked `relates_to` to the original. Unbounded reopening destroys cohort reporting.
9. Every status change emits `akili.ticket.ticket.status_changed` with old, new, actor, actor type, reason and the SLA timer effect applied. No silent status changes exist, including those made by workflows and AI.
10. Pending states require `pending_reason`. This is the anti-gaming invariant and is not tenant-disableable.

---

## A.6 Omnichannel → ticket conversion rules

### A.6.1 The three outcomes

| Outcome | Meaning | When it is right |
|---|---|---|
| **Stays a conversation** | Handled and closed within the conversation; interaction recorded for analytics; no case created | Answered in-session, no commitment made, no follow-up owed, no regulatory flag |
| **Becomes a ticket** | The conversation is the intake; the case carries the work forward | Asynchronous by nature (email, most social), or unresolved, or a commitment was made |
| **Both** | Conversation continues live *and* a case exists in parallel | Long-running issue where the customer is still online; escalations; incidents; anything requiring an audit trail while the chat is open |

### A.6.2 Per-channel default rules

| Channel | Default | Rationale | Common tenant override |
|---|---|---|---|
| Email | **Always ticket** | Email is inherently deferred and threaded; there is no "session" to resolve in | None |
| Web form / portal | **Always ticket** | The submission *is* a case | None |
| Live chat (widget) | **Conditional** | Most chats resolve in session | iGaming and banking often force a case on any payment-related intent |
| WhatsApp / Messenger / Instagram / Telegram | **Conditional, biased to ticket** | Session boundaries are fuzzy; customers return hours later | BPO tenants often force ticket for billable-contact evidence |
| SMS | **Conditional** | Usually notification-adjacent, low complexity | Force ticket for fault reports |
| Social public mention | **Ticket if a service request** | Reputational exposure needs tracking; marketing chatter does not | Sentiment threshold override |
| Voice inbound | **Conditional, biased to conversation** | FCR is high on voice; forcing a case on every call floods the backlog | Telco faults and insurance claims force a case on every call |
| Voice outbound / callback | **Ticket if part of an existing case, else conditional** | Outbound usually *is* case work | — |
| WebRTC (in-app call) | As voice, plus app context | | |
| Internal request | **Always ticket** | | |
| Proactive/campaign outbound | **Conversation unless a reply requires action** | Avoids one case per campaign contact | Force ticket for regulated outreach (RG intervention, collections) |

### A.6.3 Configurable predicate set

The conversion decision is a tenant-authored ordered rule list. Each rule is a predicate over the following signals, with the first match winning and a channel default as the fallback:

`resolution_state` (AI resolved / AI failed / human resolved / abandoned / no answer) · `intent` and `intent_confidence` · `category` and `subcategory` · `sentiment` and `sentiment_trajectory` · `customer_segment`, `vip_status` · `regulatory_flags` from `svc-guardrail` · `financial_impact_amount` above a threshold · `commitment_detected` (the agent or AI promised a future action) · `handover_occurred` · `conversation_duration` or `message_count` above a threshold · `transfer_count` · `channel` and `direction` · `business_hours` state at conversation end · `language_tier` (T3/T4 biases to ticket because AI confidence is structurally lower) · `existing_open_ticket_for_customer` · `queue` · `organization_id` · `jurisdiction` · `attachment_present` · `follow_up_required_flag` set by the agent · `disposition`.

**Standing rules that ship in the default pack (and are not removable):** any regulatory flag forces a case; any confirmed financial dispute forces a case; any explicit escalation forces a case; any T4 language contact forces a case with `required_language` set on the work item, per §0.9's enforcement rule.

### A.6.4 Worked flow 1 — chat where AI fails and a human resolves

A customer opens the widget on a Nigerian bank's site in `en-NG`. `gw-channel` normalises the message and `svc-conversation` creates the conversation; `svc-ai-orchestrator` delivers the mandatory AI disclosure (§0.10 rule 1) which is logged to `svc-compliance`. The customer reports that a transfer debited but did not arrive. The AI classifies the intent as `payments.transfer_not_received`, calls a Tier 1 read tool to fetch transaction status, and finds the transaction in a pending-settlement state it cannot interpret. Its confidence on the resolution path falls below the tenant's per-intent threshold, so it emits `akili.ai.confidence.below_threshold`, does not improvise (rule 4 — grounded or silent), and requests handover.

At handover, the conversion rule `handover_occurred AND category ∈ payments` fires: a ticket is created with `source_type = auto_conversation`, `ai_created = true`, `ai_assisted = true`, the AI summary as description, the transcript linked, category and subcategory pre-populated with confidence recorded, `financial_impact_amount` extracted from the transaction, sentiment `deteriorating`, and priority raised by the payments rule. The customer stays online, so the outcome is **both** — the conversation remains live and the case exists in parallel. `svc-routing` enqueues a work item of type `chat` with the payments skill and `en-NG` language, `concurrency_cost` set for live chat, and the case reference in `routing_context`.

A human agent accepts. `web-agent` opens the conversation and the case side by side; the case shows the AI's reasoning summary, the tools it called and their results. The agent identifies a settlement-file mismatch, applies a Tier 2 reversible correction, explains it, and the customer confirms. The agent sets `Resolved` with `resolution_reason = settlement_correction`, disposition coded, root cause suggested by AI and accepted. The resolution claim is recorded as **Assisted Escalation** — AI gathered context then handed to a human — and is therefore **not billed** under §0.14. The confirmation window elapses without a reply and the workflow closes the case. CSAT is surveyed against the requester, not the AI session.

### A.6.5 Worked flow 2 — email where AI reads, creates, categorises, prioritises and assigns

An email arrives at a telco's support address. `svc-email` handles MIME, extracts a photograph of a router, reconstructs threading, finds no matching thread, and emits `akili.email.message.ingested`. `svc-guardrail` scans: no PAN, no vulnerability signal. `svc-language` detects French with high confidence — a T1 language, so the native text path applies.

`svc-ai-orchestrator` reads the body and attachment metadata and produces: intent `technical.broadband_no_sync`; category `technical_support` / subcategory `fixed_broadband`; issue type `fault`; urgency `high` (the sender states they work from home and have been offline two days); sentiment negative and deteriorating across the thread's quoted history; a three-line summary. Each output carries a confidence and a declared basis. Categorisation confidence is above the auto-apply threshold so it is applied; urgency is above the recommend threshold but below auto-apply for priority, so priority is set from the category default and the AI's urgency is attached as a recommendation visible to the agent.

Dedup runs: semantic similarity against the customer's open cases finds a fault case from six weeks ago, now closed. Similarity is above the *link* threshold but below the *duplicate* threshold, so the AI creates a `relates_to` link rather than a duplicate — and the recurrence contributes to the recurring-issue detector. `svc-customer` resolves the sender to an existing customer, segment `consumer`, no VIP. Jurisdiction resolves from the tenant's cell and the customer's country.

`svc-sla` matches a policy on (channel = email, category = technical_support, priority = high, business-hours calendar = Abidjan) and sets a four-business-hour first response and a two-business-day resolution target. `svc-routing` enqueues a `email` work item requiring the fixed-broadband skill, French, and the fault-diagnosis proficiency; the assignment recommender proposes three agents ranked by historical performance on this subcategory and current workload. Because the tenant has enabled auto-assign for email, the top-ranked available agent is assigned directly and `akili.routing.work_item.assigned` fires. The agent's first substantive reply stamps `first_response_at` and stops the FR timer. No human confirmed anything in this flow except the reply itself; every AI write was Tier 1 (classification metadata) except the link creation, which is Tier 2 and audited.

### A.6.6 Worked flow 3 — voice call creating a case with transcript and summary, routed to a specialist team

A player calls an iGaming operator's Maltese-licensed brand about a withdrawal that has been pending five days. `gw-voice` handles signalling via Kamailio and LiveKit SIP; `svc-telephony` selects a least-cost local termination. The AI voice agent discloses it is AI, authenticates the player (Tier 1 read after verified authentication), and reads the withdrawal status. The withdrawal is held pending an enhanced due-diligence review — a KYC/AML matter, which is **Tier 4** and prohibited to AI under §0.10 rule 5. The orchestrator stops attempting resolution and routes to a human immediately.

The voice conversion rule fires on `regulatory_flags ∋ kyc` and creates a case: channel `voice_inbound`; `call_id`, recording reference and `svc-transcript` diarised transcript attached; the AI's call summary as description; `regulatory_flags = [kyc, aml]`; `financial_impact_amount` set to the withdrawal amount in the player's wallet currency; priority `urgent` by the VIP-withdrawal rule because the player's segment is `vip`; `affected_party = requester`, relationship `self`. Because the case carries a regulatory flag, retention resolves to `R-REG-24M` — MGA Art. 19's two-calendar-year interaction audit trail — and the case is excluded from every auto-close and AI-resolution path.

`svc-routing` enqueues a `ticket` work item for the payments-compliance specialist queue with skills `kyc_review` and `withdrawals`, language `en-GB`, and a `sla_policy_id` matching the VIP withdrawal policy (30-minute first response, 4-hour resolution, 24/7 calendar). Because the player is still on the line, the router also offers a live transfer to that queue if an agent is available within the tenant's warm-transfer window; if not, the AI states the case reference and expected callback window from the SLA deadline, and the case proceeds asynchronously with a callback work item attached. Every marker relevant to Art. 17A — reversal of a withdrawal pending processing, deposit frequency, bonus requests — is available to the specialist on the case, because the RG marker set is attached as regulatory flags and as read-only computed fields sourced from `svc-customer`.

---

## A.7 Conversation ↔ Ticket ↔ Customer ↔ Interaction relationship model

### A.7.1 Diagram

```
                          ┌──────────────┐
                          │   customer   │  (svc-customer)
                          └──────┬───────┘
                    1             │             1
        ┌───────────────────────┬─┴─┬───────────────────────┐
        │ 0..n                  │   │ 0..n                  │ 0..n
        ▼                       │   ▼                       ▼
┌────────────────┐              │ ┌────────────────┐  ┌────────────┐
│  conversation  │              │ │     ticket     │  │  contact   │
│ (svc-conv.)    │              │ │  (svc-ticket)  │  │ (persona)  │
└───────┬────────┘              │ └───┬────────┬───┘  └────────────┘
        │ 1                     │     │        │ 0..n
        │                       │     │        └────────► ticket (parent/child, typed links)
        │ 0..n                  │     │
        ▼                       │     │  m : n  via ticket_conversation
┌────────────────┐              │     │
│    message      │◄────────────┘     │
└───────┬────────┘                    │
        │ aggregated into             │
        ▼                             │
┌────────────────┐   0..n             │
│  interaction   │◄───────────────────┘   m : n  via ticket_interaction
│ (analytics     │
│  grain)        │
└────────────────┘

work_item ──► routes exactly one of { conversation session | ticket | callback | task | qa_review | approval }
```

### A.7.2 Cardinalities and the reason for each

| Relationship | Cardinality | Why |
|---|---|---|
| customer → conversation | 1 : 0..n | A customer contacts on many channels over time. |
| customer → ticket | 1 : 0..n | The case history is the asset that makes a Customer 360 useful. |
| customer → contact | 1 : 0..n | One customer may have several personas (personal and business email, two phone numbers, a social handle). Identity resolution merges the customer, not the contacts. |
| conversation → message | 1 : 1..n | Definitional. |
| conversation → session | 1 : 1..n | A chat visited three times is one conversation, three sessions (§0.14). |
| conversation → interaction | 1 : 1..n | An interaction is a completed engagement on one channel — the analytics grain. A conversation spanning a chat and a later chat yields two interactions. |
| **interaction → conversation** | **n : 1 (exactly one)** | An interaction is a slice of exactly one conversation. This is what makes analytics attributable: every interaction has one unambiguous channel, one time window, one participant set. |
| **interaction → ticket** | **n : 0..n** | An interaction may relate to no case (resolved in session), one case, or several (a call covering two separate issues that were split). Making this many-to-many is what allows an honest split. |
| **conversation → ticket** | **m : n** | A conversation may spawn several cases (multi-issue contact) and a case may span many conversations (a dispute pursued over chat, email and two calls). Modelling this as one-to-many in either direction is the single most common design error in ticketing systems and it is unrecoverable once data exists. |
| ticket → ticket (parent/child) | 1 : 0..n, acyclic, depth ≤ 5 | Escalation children, incident members, task breakdown. Depth is bounded so rollups terminate and the UI stays legible. |
| ticket → ticket (typed link) | m : n, directional | duplicate_of, caused_by, blocks, relates_to, incident_of. |
| ticket → assigned agent | 1 : 0..1 current, 1 : 0..n historical | Single accountable owner at any moment; full ownership history retained. Multiple simultaneous "owners" destroy accountability; collaborators cover the real need. |
| ticket → work_item | 1 : 0..n | A case may generate many routable work items over its life (initial assignment, a callback, a QA review, an approval). |
| ticket → sla_instance | 1 : 0..n | One per timer type per policy version. |
| ticket → organization | n : 1 | Immutable in practice; transfer is an audited admin operation because it moves data between reporting and billing boundaries. |

**Consequence for the timeline.** Because a case may span conversations, the ticket timeline is a *merge* of events from `svc-ticket`, `svc-conversation`, `gw-voice`, `svc-email`, `svc-sla`, `svc-workflow`, `svc-ai-orchestrator` and `svc-audit`, ordered by event time — not a table read. See A.15.

---

## A.8 AI-powered ticketing — `svc-ai-orchestrator` + `svc-ticket`

Every capability below is bound to the Tier 0–4 tool risk model of §0.10 rule 5. Reading signals is not a tool call; *writing to the ticket* is, and each write has a tier. Confidence is always explicit with a declared basis (§0.10 rule 3), thresholds are per-tenant, per-intent, per-language configuration, and every prompt is a versioned artefact in `svc-aiops` (§0.10 rule 8).

Three write modes are used throughout: **auto-apply** (above the high threshold, applied and audited), **recommend** (between thresholds, surfaced to a human, one-click accept), **abstain** (below the low threshold, nothing written — an unset field is better than a wrong one, because a wrong category silently poisons routing, SLA and reporting).

| # | Capability | Input signals | Output | Confidence handling | Approval | Tier | Evaluation |
|---|---|---|---|---|---|---|---|
| 1 | **Ticket creation** | Conversation transcript, channel, intent, guardrail flags, conversion predicates | New ticket with populated fields | Creation itself is deterministic (rule-driven); field population is confidence-gated | None to create; close is never autonomous | 1 (record) / 2 (when a customer-visible commitment is made) | Precision/recall against a labelled set of conversations that should and should not create cases; duplicate-creation rate |
| 2 | **Categorisation** | Subject, description, transcript, customer history, category tree with per-language labels and examples | `category` | Auto-apply ≥ high; recommend between; abstain below | None on auto-apply; agent may override, and overrides are the training signal | 1 | Accuracy, macro-F1 per category on a golden set of ≥ 300 labelled tickets per tenant vertical; per-language breakdown; drift alarm on override rate |
| 3 | **Subcategorisation** | As above, conditioned on the chosen category | `subcategory` | Stricter threshold than category (error cost is higher because routing depends on it) | None | 1 | As above, plus conditional accuracy given a correct parent |
| 4 | **Intent detection** | Message text, dialogue act sequence, prior intents | Intent + confidence | Multi-intent output permitted, ranked; multi-intent is a split candidate | None | 0 (metadata only) | Top-1 and top-3 accuracy; multi-intent detection recall |
| 5 | **Urgency** | Language cues, stated deadlines, outage indicators, financial amount, elapsed time | Urgency score | Recommend by default | Priority change from urgency requires agent or workflow | 1 (write to a recommendation field) | Correlation with realised breach and escalation; calibration curve |
| 6 | **Priority setting** | Urgency, severity, segment, VIP, financial impact, regulatory flags, category defaults, SLA headroom | `priority` | Auto-apply only where the tenant has enabled it *and* the change is an increase; decreases always require a human | Decrease requires human | 2 (it changes SLA obligations) | Distribution drift monitoring; breach-rate change after enabling; audit of every AI priority change |
| 7 | **Sentiment and trajectory** | Message-level sentiment sequence, escalation language, punctuation/prosody on voice | `sentiment_current`, `sentiment_trajectory` | Continuous, no gate | None | 0 | Agreement with human labels on a sampled set; predictive value for CSAT |
| 8 | **VIP detection** | `svc-customer` segment, lifetime value, deposit/spend volume, named-account list, explicit statement of status | VIP recommendation | Recommend only — VIP status is owned by `svc-customer`, never asserted by AI | Supervisor confirms | 1 | False-positive rate; VIP-miss rate (the expensive error) |
| 9 | **SLA determination** | Category, priority, segment, channel, queue, jurisdiction, contract terms | Recommended `sla_policy_id` | `svc-sla` matching is deterministic; AI only assists where a tenant's policy set is ambiguous | Policy binding is deterministic; AI recommendation requires acceptance | 1 | Match rate against the deterministic matcher; any divergence is a policy-definition defect |
| 10 | **Assignment recommendation** | Required skills, language, historical performance on this category, current workload, availability, prior involvement with this customer | Ranked agent list with reasons | Ranked, never single-answer; the router makes the decision | Auto-assign is a tenant setting; recommend otherwise | 2 (assignment) | Acceptance rate of the top recommendation; resolution time and CSAT of AI-assigned vs rule-assigned cohorts |
| 11 | **Team recommendation** | As above at team granularity, plus queue capacity and business hours | Recommended team/queue | Auto-apply on high confidence for well-separated taxonomies | None on auto-apply | 2 | Mis-route rate measured as transfer_count after AI assignment |
| 12 | **Response suggestion / drafting** | Case timeline, KB retrieval with citations, tenant tone guide, customer language and tier | Draft reply with inline citations | Drafts are never sent autonomously outside the narrow autonomous-resolution envelope (A.19); unsourced factual claims are blocked by `svc-guardrail` | Agent edit-and-send is the default | 0 to draft; 2 to send | Human edit distance, send-without-edit rate, factual-accuracy audit, hallucination rate against the §0.11 < 2% target |
| 13 | **History summarisation** | Full timeline, prior cases, recordings and transcripts | Rolling case summary + "what changed since you last looked" | Regenerated on material change; every claim traceable to a timeline event | None (read-only artefact) | 0 | Human rating of usefulness; the 30-second comprehension test (A.15); omission rate on adversarial cases |
| 14 | **Duplicate detection (semantic, pgvector)** | Embedding of subject + description + first messages; customer id; time window; category | Ranked duplicate candidates with similarity scores | Two thresholds: *link* and *duplicate*. Never auto-merges. | **Merge always requires human confirmation** | 2 to link; **3 to merge** (destructive-adjacent, and merge is reversible only because we built unmerge) | Precision at the duplicate threshold on a labelled pair set; false-merge rate is a P1 metric |
| 15 | **Related-ticket linking** | Embeddings, shared entities (transaction id, order id, IMSI, account), temporal proximity | Suggested typed links | Auto-apply `relates_to` above threshold; typed causal links recommend only | Causal links require a human | 2 | Human acceptance rate; link precision |
| 16 | **Recurring-issue and incident-cluster detection** | Ticket embeddings over a sliding window, arrival rate versus baseline, shared entities, geography, product, error codes | Candidate cluster with member list, growth rate and blast-radius estimate | Cluster surfaced to operations with evidence; auto-linking of members only after promotion | **Promotion to a master incident requires a human** | 2 (link members) / 3 (mass status change on members) | Time-to-detection versus the first human report; false-cluster rate; precision of membership |
| 17 | **Root-cause identification** | Case timeline, resolution text, linked incident, prior cases with the same root cause, change records if integrated | Suggested `root_cause` + rationale | Recommend by default; auto-apply permitted only within a confirmed incident cluster where the cause is already established | Agent or problem manager confirms | 1 | Agreement with problem-management review; stability of root-cause distributions |
| 18 | **Knowledge recommendation** | Case text, category, language, customer entitlements | Ranked articles with passages and citations | Retrieval score is the confidence basis; low scores return nothing rather than the least-bad article | None (read-only) | 0 | Click-through, use-and-resolve rate, and article-insufficient feedback feeding `svc-knowledge` gap detection |
| 19 | **Next-action recommendation** | Case state, pending reason, SLA headroom, playbook for the category, prior successful paths | Recommended next action + owner + due date | Recommend; auto-apply only for benign actions the tenant has whitelisted (e.g. set a chase date) | Human for anything customer-visible | 1 to 2 | Acceptance rate; effect on resolution time and reopen rate |
| 20 | **Escalation** | SLA headroom, sentiment trajectory, reopen count, transfer count, regulatory flags, explicit customer demand, breach prediction | Escalation trigger | Explicit customer demand for a human is unconditional and immediate (§0.10 rule 6) and bypasses all thresholds | None needed to escalate — escalation is fail-safe | 2 | Correct-escalation rate against the §0.11 > 95% target; over-escalation rate as the counterweight |
| 21 | **SLA-breach prediction** | Time elapsed, remaining budget, queue depth, staffing from `svc-wfm`, category median handling time, assignee load, historical breach rate for this cohort, pending state and reason, business-hours remaining | Breach probability + expected breach time | Calibrated probability; alerting bands are tenant config | None (advisory) | 0 | Brier score and calibration plot; precision/recall at the alerting band; lead time distribution |
| 22 | **Dissatisfaction prediction** | Sentiment trajectory, reply latency, reopen count, transfer count, unanswered questions in the thread, prior CSAT | Dissatisfaction risk | Advisory; drives supervisor attention and save offers | None | 0 | AUC against realised CSAT and complaint escalation |
| 23 | **Needs-human-intervention identification** | Confidence history, guardrail flags, language tier, stalled progress, repeated identical replies, customer frustration markers | Flag + reason | Fail-safe: any doubt flags. Under-flagging is the expensive error | None | 0 to flag, 2 to reassign | Recall on a labelled set of cases that should have had human intervention earlier |
| 24 | **Autonomous field completion at intake** | Everything above | A fully populated intake record | Composite confidence; abstain per field independently | None | 1 | Per-field accuracy; the share of cases requiring zero agent triage |
| 25 | **Post-resolution verification** | Resolution text, customer confirmation, reopen within window, follow-up contact within window, CSAT | Verification verdict driving `resolution_verification_state` | Conservative by construction: inconclusive resolves to **Contained**, not Verified | Disputes go to a human | 1 (writes verification state) | Reconciliation against a human-audited sample each billing period; this evaluation is contractual, not internal |

**Evaluation infrastructure.** Every capability has a golden dataset in `evals/` with per-language and per-vertical slices, a promotion gate in `svc-aiops`, and a regression run on every prompt or model change. A capability may not be enabled for a tenant until its eval passes the tenant's vertical slice. Live traffic is monitored for override rate, which is the cheapest available drift detector: a rising agent-override rate on categorisation is a model or taxonomy problem before it is a training problem.

---

## A.9 Ticket routing — integration with `svc-routing`

### A.9.1 Tickets as work items

A ticket needing human attention produces a work item of `type = ticket` with `source_ref.ticket_id` set (§0.8). `svc-routing` knows nothing about categories, SLAs or lifecycles — it consumes queue, priority, required skills, required language, `sla_policy_id`, `concurrency_cost` and `routing_context`. This is what makes ticket routing and contact routing the same engine, one set of rules, one set of reports, and one place to fix a routing bug.

`svc-ticket` computes `priority` (0–100, never raw user input) as a deterministic, auditable function of: base priority from the priority enum, severity, VIP and segment weights, SLA urgency (a monotonic function of remaining budget, which makes an ageing case naturally overtake a fresh one), regulatory flags, financial impact band, reopen and escalation level, and an explicit supervisor boost with a decay. The function is versioned config; its inputs are recorded on the work item so any assignment decision can be explained after the fact.

### A.9.2 Routing attribute set

| Attribute | Source | Use |
|---|---|---|
| Skills + minimum proficiency | ticket category/subcategory → skill map (config) | Hard filter |
| Language + language tier | ticket `language`, `svc-language` | Hard filter; T4 makes language a mandatory skill |
| Product / service line | custom field or category | Hard filter or preference |
| Issue type | ticket | Preference; some types need certification |
| Customer segment, VIP status | `svc-customer` snapshot | Priority weight; dedicated queue eligibility |
| Priority, severity | ticket | Ordering |
| Geography / region | customer, jurisdiction | Hard filter where local presence or local law is required |
| Regulatory requirement | `regulatory_flags`, jurisdiction | **Hard filter** — an AML case routes only to AML-certified agents; a Rwandan tenant's case routes only within `xx-1` |
| Agent availability and state | `svc-presence` | Hard filter |
| Current workload and concurrency headroom | `svc-presence`, open assignment count | Balancing |
| Historical performance on this category | `svc-analytics` projection (resolution time, reopen rate, CSAT, QA score by agent × category) | Ranking preference, capped so it cannot starve newer agents |
| Specialist knowledge / certifications | `svc-identity` attributes | Hard filter |
| Prior involvement with this customer or case | ticket history | Strong preference — continuity beats marginal skill fit for reopened and escalated cases |
| SLA urgency | `svc-sla` remaining budget | Ordering, and the trigger for pre-emption |
| Shift end proximity | `svc-wfm` schedule | Suppression — do not assign a two-hour case fifteen minutes before shift end |
| Cost / seat tier | `svc-identity` | Optional preference for BPO tenants routing by billing tier |

### A.9.3 Configurable rule model

Ordered rule sets per queue and per organisation, each rule being: a **match predicate** over ticket and customer attributes; a **target** (queue, team, agent pool, skill expression, or named agent); a **strategy**; **overflow** with a delay and a target; and a **fallback**. Strategies: `most_idle`, `round_robin`, `least_loaded`, `best_fit_skill`, `highest_historical_performance`, `sticky_to_prior_agent`, `broadcast_to_pool_with_claim`, `manual_pull_from_queue`. Rule sets are versioned, simulatable against historical work items, and staged by percentage.

### A.9.4 Bulk and backlog assignment

Deferred work permits strategies that real-time work cannot:

| Strategy | Mechanism | When |
|---|---|---|
| **Continuous push** | Each work item offered as capacity appears | Normal operation |
| **Pull / cherry-pick** | Agents pull from a queue view within permission bounds | Expert queues, BPO teams that prefer autonomy; requires anti-cherry-picking controls (oldest-first enforcement or a bounded visible window) |
| **Batch assignment sweep** | Periodic job assigns the whole backlog by a global objective — minimise predicted breaches subject to skill and capacity constraints | Shift start, after an outage, after a backlog spike |
| **Shift-start distribution** | Pre-allocate an agent's day from the backlog, respecting scheduled hours from `svc-wfm` | Back-office and email-heavy operations |
| **Load levelling** | Reassign from overloaded to underloaded agents within a team, with a cap on reassignments per case per day | Intraday |
| **Breach-risk triage** | Order by predicted breach probability × business weight, not by age | Whenever the backlog exceeds capacity — this is the difference between missing the cheap SLAs and missing the expensive ones |
| **Follow-the-sun handover** | Reassign open cases across regions at shift boundaries with a handover note requirement | Multi-region BPO tenants |

Backlog sweeps are idempotent, bounded (a maximum number of assignments per run), rate-limited on notifications, and always dry-runnable.

### A.9.5 How ticket routing differs from real-time routing

| Dimension | Real-time (voice, live chat) | Deferred (ticket, email) |
|---|---|---|
| Offer semantics | Instant offer, seconds to accept, no-answer reassign | Assignment may be immediate or batched; acceptance windows in minutes |
| Cost of waiting | Customer is on the line; abandonment | Customer is absent; cost accrues against an SLA clock |
| Optimisation objective | Minimise answer time and abandonment | Maximise SLA achievement across a portfolio over hours or days |
| Reassignment | Expensive and visible | Cheap and routine |
| Capacity model | Concurrency slots, hard limits | Time budget over a shift; `concurrency_cost` is fractional |
| Pre-emption | Effectively impossible | Normal: a critical case displaces a normal one in an agent's ordered list |
| Batching | Never | Encouraged — batching identical cases raises throughput materially |
| Fairness | Per-contact | Per-shift workload equity, measurable and reportable |
| Failure mode | Ring-no-answer, abandonment | Silent ageing in an unwatched queue — which is why "no work item unrouted > 60 s without an explicit overflow decision" (§0.11) applies to tickets too |

---

## A.10 Ticket queues

### A.10.1 Queue properties

A queue is tenant configuration in `svc-config`, created by an administrator with no deployment.

| Property | Definition |
|---|---|
| Identity | id, name, per-language display labels, description, code (used in references and exports) |
| Scope | tenant, organisation, business unit; a queue belongs to exactly one organisation or is shared explicitly |
| **Membership rules** | The predicate that admits a ticket: an expression over category, subcategory, issue type, channel, segment, VIP, priority, language, jurisdiction, regulatory flags, custom fields, financial band. Evaluated on create and on any change to a referenced field, so a re-categorised ticket moves queue automatically (and the move is audited). |
| Agent eligibility | Skills required, teams assigned, individual grants, certifications, language capability |
| **SLA defaults** | Default `sla_policy_id`, overridable by a more specific policy match |
| **Business hours** | Calendar reference, timezone, holiday set; may differ from the tenant default |
| **Permissions** | View, pull, assign-self, assign-others, reply, resolve, close, reopen, merge, split, escalate, bulk-act, export — each grantable by role |
| **Visibility** | Who sees the queue exists, who sees its contents, whether contents are masked (a BPO agent on client A must not see client B's queue; a compliance queue is invisible to L1) |
| **Overflow** | Threshold (depth, oldest-age, predicted breaches), delay, target queue or pool, and whether overflow notifies |
| **Capacity** | Maximum concurrent assignments per agent from this queue, maximum queue depth before intake diversion, target service level |
| Routing strategy | Default strategy and fallback (A.9.3) |
| Ordering | Default sort for pull views: priority then SLA urgency then age is the sane default; configurable |
| Auto-actions | Auto-assign on/off, auto-acknowledge template, auto-close window, reminder ladder |
| **Metrics** | Depth, oldest item age, arrival rate, resolution rate, average and P90 wait to first assignment, SLA achievement, breach count, abandonment (portal drop-off), backlog by ageing bucket, occupancy of eligible agents, transfer-in and transfer-out rates |
| Lifecycle | Draft → active → deprecated (accepts no new tickets, drains) → archived. Never hard-deleted while history exists. |

### A.10.2 Worked queue set

Horizontal queues shipped in the base pack:

| Queue | Membership | SLA default | Hours | Notes |
|---|---|---|---|---|
| General Support | fallback for unmatched | Standard | Business | The catch-all; a rising share here means the taxonomy is wrong |
| Payments | category `payments` | Priority-tiered, tighter | Extended | Financial impact drives priority |
| Billing Disputes | issue type `dispute` + financial impact > 0 | Regulated complaint clock | Business | Complaint stage tracked |
| Account Issues | category `account` | Standard | Business | |
| Technical Support | category `technical` | Severity-tiered | Extended | Severity separate from priority |
| Fraud | `regulatory_flags ∋ fraud` | Urgent, 24/7 | 24/7 | Restricted visibility; AI autonomy disabled |
| Compliance | `regulatory_flags ∋ aml, kyc, regulator_correspondence` | Statutory | 24/7 on-call | Tier 4 territory; certified agents only |
| Complaints | issue type `complaint` | Statutory + internal | Business | Two clocks: operational and regulatory |
| Escalations | `escalation_level ≥ 2` | Escalation overlay | Extended | Team leaders and above |
| Back Office | internal, no external requester | Task-based | Business | No CSAT |
| VIP | `vip_status ≠ none` | VIP policy | 24/7 | Named-agent stickiness |

Vertical-pack queues — configuration only, no code:

| Vertical | Queues | Distinctive properties |
|---|---|---|
| **iGaming** | Withdrawals, Deposits, Sportsbook, Casino, VIP, **Responsible Gaming** | Withdrawals: financial impact and reversal markers; VIP: 24/7 and named agents; Responsible Gaming: Art. 17A marker-driven membership, mandatory human handling on strong indicators of harm, `R-REG-24M` retention, AI resolution disabled, self-exclusion actions Tier 4 |
| **Banking** | Card Disputes, Loans, KYC, Transactions, Digital Channels | Card Disputes: scheme deadlines as hard SLAs, PCI scope flag, DTMF-masked recordings only; KYC: Tier 4 decisions, certified agents; Loans: financial impact and approval workflows |
| **Telco** | Provisioning, Roaming, Faults, Billing, Number Porting | Faults: severity-driven, incident clustering on network geography; Porting: regulatory deadlines; Roaming: partner-network third-party pending states |
| **Insurance** | Claims FNOL, Claims Assessment, Policy Servicing, Renewals, Complaints | Claims: long-lived cases with parent/child structure and third-party pending as the normal state |
| **BPO** | Per end-client mirrors of the horizontal set | Every queue scoped to one `organization_id`; cross-organisation visibility structurally impossible |

**Anti-pattern recorded deliberately.** Queues proliferate. A tenant with 200 queues has no routing model, it has a filing cabinet. `web-admin` surfaces queue-count and queue-utilisation warnings, and flags queues with zero arrivals over 30 days for deprecation.

---

## A.11 SLA engine — `svc-sla`

### A.11.1 Policy model

An SLA policy is versioned tenant configuration containing: a **scope predicate**, an ordered **specificity rank**, a set of **targets by timer type**, a **calendar**, **warning thresholds**, **escalation bindings**, and **pause rules**.

| Policy dimension | Values |
|---|---|
| Scope | organisation, queue, category/subcategory, issue type, channel, priority, severity, customer segment, VIP status, jurisdiction, language tier, contract id (custom field), financial band |
| Matching | Most-specific-wins with an explicit, published rank order; ties resolved by policy priority integer; exactly one policy binds and the binding is recorded with the policy version |
| Targets | Per timer type, per priority: duration in business or calendar minutes |
| Calendar | Business-hours calendar id, timezone, holiday set, or the sentinel 24/7 calendar |
| Warnings | One or more thresholds expressed as a percentage of target or an absolute lead time |
| Escalation | Actions on warning, on approach, on breach, and on breach + N |
| Pause rules | Which statuses pause which timers, plus the anti-gaming constraints |

### A.11.2 Timer types

| Timer | Starts | Stops | Pauses | Notes |
|---|---|---|---|---|
| **First response** | Ticket created (or first customer message on a reopened case) | First qualifying outbound to the requester | Pending Customer only, and only when the pending state was entered *after* a substantive outbound | Auto-acknowledgements do **not** stop it. This is the most-gamed timer in the industry and the rule is not tenant-configurable. |
| **Next response** | Each inbound customer message after the first response | Next qualifying outbound | Pending Customer | Cyclical; each cycle recorded separately |
| **Resolution** | Ticket created | Status enters a `resolved` semantic | Pending Customer, Pending Internal (optional), Pending Third Party | The headline commitment |
| **Customer waiting time** | Ticket created | Status enters `closed` | **Never pauses** | The honest metric. Runs on wall-clock or calendar hours regardless of pending states, and is what the customer actually experiences. Reported alongside resolution time specifically to expose pause abuse. |
| **Next action** | `next_action_due_at` set | Action completed | — | Internal commitment tracking, not a contractual SLA |
| **Update cadence** | Last customer-visible update | Next customer-visible update | Pending Customer | "Keep the customer informed every N hours" — the commitment that most reduces complaint escalation on long cases |
| **Escalation response** | Escalation created | Escalation owner takes action | — | Overlay timer, tighter than the base policy |
| **Regulatory clock** | Statutory trigger (complaint received, DSAR received, breach detected) | Statutory action completed | **Never pauses** | Calendar days or working days per jurisdiction. Independent of operational SLAs and cannot be waived by a tenant. |

### A.11.3 Calendars and clock arithmetic

Calendars are named tenant configuration: weekly opening pattern per day with multiple intervals (split shifts are normal in Africa and the Middle East), an IANA timezone, a holiday set (fixed, floating, and lunar-calendar holidays such as Eid, which move and must be data not code), and optional per-organisation overrides. A 24/7 calendar is the identity function.

**Arithmetic rules, stated because this is where SLA engines fail:**

1. All timestamps are stored UTC. All business-hours arithmetic is performed in the calendar's IANA zone using a zone database, never a fixed offset.
2. Deadline computation walks forward interval by interval, consuming target minutes only within open intervals, skipping holidays. It never multiplies by an average day length.
3. **DST spring-forward:** the 02:00–03:00 local hour does not exist. Minutes are consumed against real elapsed instants, so a deadline never lands in a non-existent local time; if the computed local time falls in the gap it is normalised forward.
4. **DST fall-back:** the ambiguous local hour occurs twice. The engine resolves ambiguity to the *first* occurrence for deadline display and always compares instants, not local strings, for breach evaluation. A case must not gain or lose an hour of SLA budget because of a clock change.
5. **Calendar change mid-life:** the calendar version is pinned at policy binding (`business_hours_calendar_id` plus version). Editing a calendar does not retroactively move existing deadlines. It applies to new bindings and to explicit recalculations only. Without this, a single holiday addition rewrites last month's breach report.
6. **Holiday added after a deadline was computed:** no retroactive change. An operations team may trigger an explicit, audited recalculation for a declared public holiday; the original deadline is retained alongside the revised one.
7. **Timezone change on a tenant or queue:** treated as a new calendar version.
8. Leap seconds and calendar reform are irrelevant at minute granularity and are explicitly out of scope; timer accuracy is ±5 s per §0.11.

### A.11.4 Pause and resume, and the anti-gaming rules

| Status semantic | FR | NR | RES | CWT | Update cadence |
|---|---|---|---|---|---|
| intake, queued, owned, active | run | run | run | run | run |
| pending_customer | pause* | pause | pause | run | pause |
| pending_internal | run* | pause (config) | pause (config) | run | run |
| pending_external | run* | pause | pause | run | run |
| escalated | run | run | run | run | run |
| resolved, closed, cancelled, absorbed | stop | stop | stop | stop (CWT stops at closed) | stop |

`*` First response never pauses before a substantive first response exists.

**Anti-gaming rules (invariants, not settings):**

1. Pending Customer requires a recorded outbound request for information in the preceding *N* minutes. No request, no pause.
2. `pending_reason` is mandatory (A.5.4 invariant 10).
3. A pause has a maximum duration per policy; on expiry the timer auto-resumes and an event is emitted. Indefinite pauses are how backlogs are hidden.
4. Pause count and total paused duration are first-class reported metrics per agent, team and queue. A team whose average paused fraction exceeds a threshold is flagged for review.
5. Customer waiting time never pauses, and every SLA report shows achieved-with-pauses and elapsed-without-pauses side by side.
6. Status flapping (pending → active → pending within a short window) is detected and reported; more than *k* flaps disables further pausing on that case until a supervisor intervenes.
7. Resolving and immediately reopening does not reset the resolution clock's original target; the original deadline and breach state are retained and a new cycle is recorded (`reopen_count` increments).
8. Bulk status changes affecting more than *k* tickets require a reason and are audited as a single administrative action with a listed scope.

### A.11.5 Warnings, prediction, escalation and recalculation

**Warning thresholds.** Configurable per policy: for example 50%, 75% and 90% of budget consumed, plus an absolute 30-minute lead time. Each threshold emits `akili.sla.breach.imminent` with remaining budget, predicted breach time and the current owner. Notification fan-out is rate-limited and deduplicated per case per threshold (see the notification-flood failure mode in A.22).

**Breach prediction.** Inputs: remaining business-hours budget; queue depth and arrival rate; staffing and scheduled capacity from `svc-wfm`; the cohort's historical handling-time distribution (category × priority × channel × language); the assignee's current open load and shift remainder; current status semantic and pending reason; reopen and transfer counts; whether the case has ever had a human touch. Output: a calibrated breach probability and an expected breach instant. Evaluation: Brier score and a reliability diagram on a rolling window, plus precision/recall at each alerting band and the distribution of lead time — a prediction that arrives ten minutes before breach is worthless regardless of its accuracy. The model is retrained per tenant once sufficient volume exists and falls back to a global model with tenant-level calibration until then.

**Escalation on approach and on breach.** On approach: notify assignee, then team leader, optionally reprioritise, optionally reassign to the highest-capacity qualified agent, optionally offer overflow. On breach: emit `akili.sla.breach.occurred`, stamp the breach on the timer instance, escalate a level, notify per the fan-out matrix, and — where the tenant has configured it — create a governance case (A.2 row 13). A breach never stops work and never closes a case.

**Performance recording.** Each timer instance records target, deadline, actual, paused duration, pause count, breach state, breach margin, policy id and policy version. This is the record that survives, and it is what makes an SLA report defensible two years later. Aggregates land in ClickHouse via `job-ingest`.

**Recalculation on mid-life change.** When priority, category, queue, segment, VIP status or policy changes:

| Situation | Rule |
|---|---|
| Priority increases | Recompute remaining budget under the new target, measured from the original start. If the new target is already exceeded, mark it breached immediately rather than granting a fresh clock. |
| Priority decreases | Never extend an already-consumed budget beyond the new target; the more generous of "original deadline" and "new target from start" is **not** granted — the new target from the original start applies, floored at now + a configured minimum grace so a decrease cannot cause a retrospective breach with no chance to act. |
| Policy changes because the ticket moved queue or was re-categorised | New policy binds; the elapsed clock carries over; a policy-change record is written with both policies and both deadlines. |
| VIP status discovered late | Treated as a priority increase. |
| Timer already breached | Breach is permanent. A later change cannot un-breach a timer; it may only open a new cycle. |
| First response already given | The FR timer is closed and immutable regardless of later changes. |

Every recalculation is a recorded event with before/after deadlines, the trigger and the actor. Silent deadline movement is the fastest way to lose a customer's trust in the platform's numbers.

### A.11.6 Retention as a matrix, not a setting

Retention on ticket data is resolved per tenant × per jurisdiction × per data class, and the effective period is the **maximum** of the applicable floors, capped by any hard localisation and overridden by legal hold.

| Driver | Requirement | Effect on ticket data |
|---|---|---|
| MGA Art. 19 | Clear and detailed audit trail of player interactions retained **at least two calendar years** | `R-REG-24M` on timeline, transcripts, notes, RG marker evidence, SLA instances for any case with a gambling-regulated flag |
| MGA Art. 17A | Markers-of-harm criteria documented, and behaviours triggering staff interaction, tool notification, limits or exclusion identified | RG marker set is a queryable field group on the case, evidenced with timestamps, and the *action taken* is a required field — not free text |
| UKGC identify / act / evaluate | Interaction systems must flag indicators in a timely manner for manual intervention, act in a timely manner, and evaluate | Three case artefacts: detection record, action record, evaluation record. Absence of the evaluation record is a compliance defect surfaced in `web-admin` |
| PCI DSS Req. 10 | ≥ 1 year of logs, ≥ 3 months immediately searchable | `R-LOG-12M` on ticket audit events; hot in Postgres/ClickHouse for 3 months, then archived to object storage with an indexed manifest |
| PCI SAQ D vs SAQ A | 329 controls vs 22 | Never persist PAN on a ticket. `svc-guardrail` redacts at ingest; attachments containing card images are quarantined. `pci_scope` flag drives evidence packs |
| GDPR / POPIA / NDPA minimisation | Retain no longer than necessary | `R-MIN` default 90 days for free-text fields with no regulatory driver; anonymisation rather than deletion where aggregates must survive |
| Breach clocks | Nigeria 72 h; Egypt 72 h to PDPC + 3 working days to individuals; Rwanda 48 h initial and 72 h formal; Zimbabwe 24 h to POTRAZ and 72 h to individuals | A `breach_related` flag starts the `svc-compliance` clock within 1 minute of detection (§0.11) and creates cases with statutory, non-pausable regulatory timers |
| Hard localisation | Rwanda Art. 50, Zambia s.70(1) (processing, not only storage), Ethiopia 1321/2024 | Ticket data, attachments, embeddings and search indexes stay in cell. Cross-cell ticket export is blocked, not warned |
| DSAR / erasure | Subject rights | `deletion_state` transitions with an audit record; anonymisation preserves counts and destroys identifiers |

**The collision is real and is resolved explicitly:** a gambling tenant's case in a POPIA jurisdiction with a card-dispute element has three floors (24 months regulated, 12 months log, 90 days minimisation) applying to *different fields of the same ticket*. Retention is therefore enforced per field group, not per row. Deleting a row would breach Art. 19; keeping the free-text description for two years would breach minimisation. Field-group retention is the only correct answer and it is designed in from Sprint T1.

---

## A.12 Ticket workflow engine — `svc-workflow`

### A.12.1 Model

**Trigger → Condition → Action → Outcome.** A rule is versioned tenant configuration. Triggers are event-driven or time-driven. Conditions are pure predicates evaluated against a snapshot. Actions are typed, idempotent and individually audited. The outcome (success, partial, failed, skipped, suppressed by budget) is recorded per execution with the rule version, the evaluated condition result and the action results.

### A.12.2 Trigger catalogue

| Class | Triggers |
|---|---|
| Lifecycle | ticket created; status changed (any, or specific from→to); resolved; closed; reopened; cancelled; merged; split; duplicate marked |
| Assignment | assigned; unassigned; reassigned; transferred; escalated; de-escalated; escalation owner changed |
| Field | any field changed; specific field changed; field changed to a value; custom field changed; tag added/removed; priority raised/lowered; category changed |
| Communication | customer message received; agent reply sent; internal note added; public note added; attachment added; email bounced; outbound delivery failed; customer opened portal case |
| SLA | timer started; warning threshold crossed; breach imminent (with lead time); breach occurred; timer paused; timer resumed; pause maximum exceeded; timer recalculated |
| Time | N minutes/hours/days after an anchor (created, assigned, last customer activity, last agent activity, pending since, resolved at, next action due); at a specific local time; on a schedule; on business-hours open/close; before a deadline |
| AI | classification produced; confidence below threshold; duplicate candidate found; incident cluster detected; dissatisfaction risk raised; breach predicted; needs-human flagged; handover requested |
| Compliance | regulatory flag set/cleared; guardrail signal detected; consent changed; DSAR received; legal hold set |
| Customer | CSAT submitted; CSAT below threshold; segment changed; VIP status changed; profile merged |
| External | inbound webhook; integration sync completed; integration failed |
| Relationship | link created; parent resolved; all children resolved; child breached |
| Approval | approval requested; approved; rejected; approval expired |
| Manual | agent invokes a macro; supervisor invokes a bulk action; admin runs a rule manually against a selection |

### A.12.3 Condition expression model

**Operands.** Ticket fields including custom fields; customer attributes from `svc-customer`; assignee and team attributes; queue attributes; SLA timer state and remaining budget; conversation attributes; AI outputs and confidences; counts (`reopen_count`, `touch_count`, `transfer_count`, reply counts); aggregates over the case's own history; tenant configuration values; and the current time in a named timezone.

**Operators.** Equality and ordering; `in` / `not in`; `contains` / `starts_with` / `matches` (bounded regex with a step limit); null checks; set intersection on tags and flags; numeric arithmetic with unit awareness for money and duration; boolean composition with explicit precedence and a bounded nesting depth.

**Functions.** `age_of(field)`, `business_minutes_between(a, b, calendar)`, `remaining_sla(timer)`, `percent_of_target(timer)`, `time_since_last_customer_message()`, `count_of(links, type)`, `has_flag(x)`, `is_within_business_hours(calendar)`, `language_tier()`, `currency_convert(amount, from, to, rate_date)`, `text_length(field)`, `similarity_to(ticket)`.

**Time predicates.** Absolute (`before 2026-09-01`), relative to an anchor (`> 4 business hours since assigned`), recurring window (`weekday between 08:00 and 17:00 Africa/Lagos`), calendar-aware (`within 2 business days of created`), and deadline-relative (`≤ 30 minutes before sla_deadline_first_response`).

**Aggregate predicates.** Over a scoped set with a window: `count of open tickets for this customer in 7 days > 3`; `count of tickets in category X across tenant in 15 minutes > 20` (the incident-storm predicate); `average CSAT for assignee over 30 days < 3.5`; `count of tickets in queue Q with predicted breach > 10`. Aggregates are evaluated against ClickHouse projections with a declared freshness bound, and a rule that depends on an aggregate declares its tolerance for staleness.

### A.12.4 Action catalogue

| Action | Notes |
|---|---|
| Set field / clear field | Field-level permission checked against the rule's effective principal, not bypassed |
| Set priority / severity / status | Status transitions obey the lifecycle guard; a workflow cannot make an illegal transition |
| Assign to agent / team / queue | Or "assign using strategy S" |
| Route / re-enqueue | Hands back to `svc-routing` |
| Add tag / remove tag | |
| Add internal note / add public note | Public notes from workflows use approved templates with per-language variants |
| Send notification | To requester, watchers, assignee, team, role, or external address, via `svc-notify` honouring preferences and quiet hours |
| Create child ticket / create linked ticket | From a template, with field mapping from the parent |
| Link tickets (typed) | |
| Escalate / de-escalate | Escalation is data (A.14) |
| Merge candidates | **Never autonomous** — creates a merge proposal requiring confirmation |
| Call webhook | Signed, retried with backoff, replayable via `svc-integration` |
| Invoke integration action | Typed connector action with a declared risk tier |
| Request approval | Creates a `ticket_approval` and a work item |
| Run AI task | Categorise, summarise, draft, classify — subject to the same tier rules |
| Apply macro | A named bundle of field sets plus a reply template |
| Start / stop / pause SLA timer | Restricted: only policies that declare workflow-controllable timers |
| Schedule future action | Named, cancellable, idempotent |
| Cancel scheduled action | By name |
| Snooze / set next action | Sets `next_action_owner` and `next_action_due_at` |
| Increment counter / set custom metric | For tenant-specific tracking |
| Record compliance evidence | Writes a structured evidence record to `svc-compliance` (used for UKGC evaluate) |
| Stop processing further rules | Explicit terminal action, so rule order is meaningful and controllable |

### A.12.5 Guardrails

| Guardrail | Mechanism |
|---|---|
| **Loop detection** | Every workflow execution carries a causation chain from the CloudEvents `causationid`. A rule may not fire more than *k* times on the same ticket within a window; a chain exceeding depth *d* is halted and reported; a rule whose action would re-trigger itself is rejected at publish time by static analysis of trigger/action overlap |
| **Action budgets** | Per tenant per hour: notifications, webhooks, AI tasks, ticket creations, bulk mutations. Exceeding a budget suppresses further actions of that class, emits an alert and records suppression on each affected ticket — visibly, never silently |
| **Idempotency** | Each action execution keyed on (rule version, ticket, trigger event id, action index). Replays are no-ops |
| **Dry run** | Publish-time evaluation against the last *N* days of real tickets, reporting which tickets would have matched and which actions would have run, without side effects |
| **Simulation** | Replay a rule set against a historical window and diff the outcome — projected SLA achievement, notification volume, assignment distribution — before enabling |
| **Versioning** | Rules are immutable versions with authorship and changelog; a ticket records the rule version that acted on it |
| **Staged rollout** | Enable for a percentage of new tickets, or a queue, or an organisation, with a one-click revert |
| **Ordering and determinism** | Explicit priority integers; ties broken by rule id; execution is single-threaded per ticket via a per-ticket lock so two rules cannot race on the same field |
| **Blast-radius limit** | A rule matching more than a configured share of the tenant's daily volume requires explicit acknowledgement at publish |
| **Kill switch** | Per rule, per rule set, per tenant, effective within seconds via the config KV bucket |
| **Observability** | Every execution emits `akili.workflow.rule.executed` with the outcome; a per-rule dashboard shows match rate, action success rate and suppression count |

### A.12.6 Worked rules

1. **Payment issue prioritisation.** *Trigger:* ticket created, or category changed. *Condition:* category is `payments` and issue type is not `question`. *Action:* set priority to `high` if currently lower; assign to queue Payments; add tag `payment`; record the reason. *Outcome:* the case is in the right queue with the right clock within a second of intake.
2. **VIP withdrawal.** *Trigger:* ticket created, or VIP status changed, or category changed. *Condition:* `vip_status ≠ none` and subcategory is `withdrawal` and financial impact > 0. *Action:* set priority `critical`; bind the VIP withdrawal SLA policy; route to the VIP specialist queue with strategy `sticky_to_prior_agent`; notify the account manager and the duty manager; add an internal note stating the applied rule. *Outcome:* a 30-minute first response commitment with a named owner.
3. **Breach approach.** *Trigger:* SLA warning, 30 minutes lead time on any timer. *Condition:* status semantic is not resolved/closed and the timer is running. *Action:* notify the assignee and the team leader once per timer per case; add the case to the supervisor's at-risk view; if unassigned, run a breach-risk assignment sweep on this queue. *Outcome:* one actionable alert, not a stream.
4. **Unresolved after X hours → L2.** *Trigger:* time, *X* business hours after assignment. *Condition:* status semantic is `owned` or `active`, escalation level is 0, and no public note has been sent in the last *X/2* hours. *Action:* escalate to level 1 with reason `stalled`; capture a context snapshot; assign to the L2 pool by best-fit skill; apply the escalation SLA overlay; notify the team leader. *Outcome:* stalling is caught by the system rather than by the customer.
5. **Customer responds after resolution → reopen.** *Trigger:* customer message received. *Condition:* status semantic is `resolved` or `closed`, and now is within the tenant's reopen window. *Action:* set status `Reopened`; restart the next-response and resolution timers as a new cycle while retaining the original; increment `reopen_count`; assign to the previous assignee if available, else to the team; mark the resolution claim disputed; notify the assignee and team leader. *Outcome:* no customer reply is ever lost to a closed case, and the resolution ledger is corrected rather than quietly wrong.
6. **Customer inactive X days → reminder.** *Trigger:* time, *X* days after `pending_since`. *Condition:* status semantic is `pending_customer` and no customer message since `pending_since` and no regulatory flag. *Action:* send reminder 1 from the template in the case language; schedule reminder 2 at *X*+3 and an auto-resolve proposal at *X*+7. *Outcome:* a bounded, polite ladder. Cases with a regulatory flag are excluded because a vulnerable customer's silence is not consent to close.
7. **Resolution confirmed → close.** *Trigger:* customer message received, or CSAT submitted, or time *N* days after resolved. *Condition:* status semantic is `resolved` and either the message matches a confirmation intent above the confidence threshold or the confirmation window has elapsed with no reply. *Action:* set status `Closed`; finalise the resolution claim; start the retention clock; make the case eligible for QA sampling. *Outcome:* closure is evidenced, and the difference between "customer confirmed" and "timed out" is recorded — the latter never counts as a Verified Resolution.
8. **Incident storm containment.** *Trigger:* aggregate, evaluated each minute. *Condition:* count of tickets created in category `technical/fixed_broadband` with the same geography in the last 15 minutes exceeds 20 and exceeds 5× the trailing 4-week baseline for that interval. *Action:* create an incident master case; propose the members as `incident_of` children; notify operations and the duty engineer; enable the incident acknowledgement template on the affected queues; suppress individual breach-approach notifications for member cases in favour of one aggregated alert. *Outcome:* an outage produces one managed incident, not 400 competing escalations and a notification flood.
9. **Responsible-gaming marker.** *Trigger:* compliance signal detected, or regulatory flag set. *Condition:* `regulatory_flags ∋ rg_marker` and the marker strength is `strong`. *Action:* set priority `urgent`; route to the Responsible Gaming queue with a certified-agent hard filter; disable AI autonomy on the case; set retention class `R-REG-24M`; create the detection evidence record; require an action record and, at closure, an evaluation record; notify the compliance officer. *Outcome:* UKGC identify/act/evaluate is evidenced by construction, and MGA Art. 17A behaviours map to recorded triggers.
10. **Card dispute scheme deadline.** *Trigger:* ticket created with issue type `dispute` and subcategory `card`. *Condition:* the scheme deadline custom field is set. *Action:* bind a policy whose resolution target is derived from the scheme deadline minus a safety margin; schedule escalations at 50% and 80% of the remaining window; require the chargeback reference field before resolve. *Outcome:* the operational clock is subordinated to the external clock rather than competing with it.
11. **First-response protection at business-hours open.** *Trigger:* business-hours open on a queue's calendar. *Condition:* tickets in the queue with a first-response timer at over 60% of budget. *Action:* run a bounded batch assignment sweep ordered by predicted breach; notify the team leader with a count, not a list. *Outcome:* overnight arrivals are triaged in the first ten minutes of the day.
12. **Silent auto-close guard.** *Trigger:* time, before an auto-resolve action executes. *Condition:* the case has a regulatory flag, or financial impact above a threshold, or a dissatisfaction risk above a threshold, or `reopen_count ≥ 2`. *Action:* cancel the auto-resolve; assign to a human for a decision; add an internal note with the reason. *Outcome:* the metric-chasing anti-pattern in A.19 is blocked mechanically, not by policy.
13. **De-escalation.** *Trigger:* status changed, or field changed. *Condition:* escalation level > 0 and the escalation reason condition no longer holds and the escalation owner has recorded a hand-back note. *Action:* reduce escalation level; return ownership to the originating team; remove the escalation SLA overlay while retaining its record; notify both parties. *Outcome:* escalation levels reflect reality instead of ratcheting upward permanently.

---

## A.13 Merging, splitting, linking, duplicates

### A.13.1 Merge

**Semantics.** Merge takes *n* source tickets into one **survivor**. Survivor selection is explicit, defaulting to the oldest ticket (which owns the earliest first-response obligation) with an option for "most progressed" or manual choice. Sources move to status `Merged` with `merged_into_ticket_id` and a shared `merge_group_id`. Sources are never deleted.

| Element | Behaviour on merge |
|---|---|
| Public notes and messages | Copied into the survivor's timeline as merged events, retaining original author, timestamp, channel and source ticket reference. Order is by original event time. |
| Internal notes | As above, with a merge marker |
| Attachments | Re-linked to the survivor; the object is not duplicated; original ticket reference retained |
| Conversations and interactions | Links added to the survivor (many-to-many, so no information is lost) |
| Requester and affected party | Survivor's retained; source requesters become watchers if different, so no one silently loses visibility of their own case |
| **SLA timers** | Source timers **stop** and are retained with their state and any breach recorded. The survivor's timers continue unchanged. The survivor does **not** inherit source deadlines, and a source breach is **not** erased — it remains a breach in reporting. This is the only defensible rule: merging must not be a breach-laundering tool. |
| Priority, category, custom fields | Survivor's values retained; conflicting source values recorded as merge metadata and surfaced for one-click adoption |
| Tags, watchers, links | Union |
| **CSAT** | Source surveys are cancelled if unsent; already-submitted CSAT stays attributed to its original ticket and is reported at the original ticket's grain. It is never re-attributed to the survivor. |
| **Analytics attribution** | Sources count as created and as resolved-by-merge, and are excluded from resolution-time and SLA-achievement averages with an explicit `merged` exclusion reason. Contact-rate metrics still count each original contact — the customer did contact twice, and hiding that would defeat the purpose of contact-rate measurement. |
| Resolution ledger | Source resolution claims are voided; only the survivor may produce a billable resolution. Prevents merge-driven double billing. |
| Escalations, approvals | Open source escalations and approvals transfer to the survivor with their history; closed ones remain on the source |
| Parent/child | Source children re-parent to the survivor; cycles are rejected |
| Audit | One `akili.ticket.ticket.merged` event per source plus a merge-group record listing survivor, sources, actor, reason and a full pre-merge snapshot |

**Constraints.** Merge across `organization_id` is prohibited. Merge across customers requires an elevated permission and a reason, and is blocked entirely when either case carries a `data_subject_request` or `legal_hold` flag. Merging more than *k* tickets at once requires supervisor approval. Merge is prohibited on closed cases beyond the reopen window.

**Reversibility.** **Unmerge is a requirement, not a nicety.** The pre-merge snapshot plus the merge-group record allows restoration of every source ticket to its pre-merge field state, its own timeline entries, its own attachments and its own link set. Timeline events created *after* the merge stay with the survivor unless explicitly reassigned by the operator performing the unmerge. SLA timers are not resurrected — the source timers were stopped and their final state is what is restored. Unmerge is permitted within a tenant-configured window (default 30 days) and is itself fully audited.

### A.13.2 Split

Split carves a new ticket out of an existing one when a single contact contains multiple issues — endemic in banking and telco.

| Element | Behaviour |
|---|---|
| Selection | Operator selects the timeline events, messages and attachments that move; the rest stay |
| New ticket | Inherits customer, requester, affected party, conversation links, organisation, jurisdiction, language and channel; gets a fresh category, priority and schema-default fields; `split_from_ticket_id` and `split_at` set; linked `relates_to` to the origin |
| SLA | New timers start at the split instant by default. An option exists to inherit the original start where the second issue was genuinely raised at first contact and the tenant's contract measures from first contact — this is a per-tenant policy choice, recorded on the ticket, not an ad-hoc operator decision |
| Original | Retains its timers and history; a split marker appears in its timeline |
| Attachments | Referenced by both if relevant to both; the object is stored once |
| Analytics | Both tickets count as created; the split relationship prevents double-counting of the originating contact in contact-rate metrics |
| Audit | `akili.ticket.ticket.split` with the moved-event manifest |

Split is not reversible by a single operation; the correct correction is to merge the two back, which is why merge is non-destructive.

### A.13.3 Parent/child and rollups

Hierarchies serve escalation children, incident members, multi-part projects (insurance claims, telco provisioning) and task breakdowns. Maximum depth 5, acyclic, enforced.

| Rollup rule | Behaviour |
|---|---|
| Status | Configurable: `parent_independent` (default), `parent_blocked_until_children_resolved`, `parent_auto_resolves_when_all_children_resolve` |
| SLA | Parent and child hold independent timers. A child breach raises a warning on the parent; it does not automatically breach the parent |
| Priority | Child inherits at creation; a later parent priority change optionally cascades (config), and a child priority above the parent's raises a flag for review |
| Resolution | Parent cannot be resolved while a blocking child is open, when the blocking policy is enabled |
| Effort and cost | Child handling time rolls up to a parent aggregate for cost-per-case reporting, while remaining attributed to the child's assignee for productivity reporting |
| Visibility | Children may be internal while the parent is customer-visible — the normal case for supplier or engineering children |
| Closure | Closing a parent proposes closing open children; it never closes them silently |

### A.13.4 Typed links

| Type | Direction | Semantics | Effects |
|---|---|---|---|
| `duplicate_of` | A → B | A is a duplicate of B | A closes as Duplicate; contact still counted; B accumulates the recurrence signal |
| `caused_by` | A → B | A was caused by B | Root cause suggestion propagates from B; useful for problem management |
| `blocks` / `blocked_by` | A → B | A blocks B | B's next-action owner becomes the blocker; optional automatic pending state |
| `relates_to` | symmetric | Contextual relationship | Surfaced in the agent's context panel; no automation |
| `incident_of` | A → B | A is a member of incident B | Bulk communication, bulk resolution proposal, aggregated notification suppression |
| `follow_up_of` | A → B | A is a follow-up after B closed | Reopen-adjacent metric: counts as a repeat contact |
| `split_from` / `merged_into` | A → B | Lineage | Analytics exclusion rules |

Links carry the creator, the creation basis (`human`, `ai_suggested_confirmed`, `workflow`), an AI confidence where applicable, and a soft-delete with an audit record.

### A.13.5 AI-assisted duplicate detection with a human gate

The detector embeds subject, description and the first *k* messages, and searches pgvector within a scope of the same tenant, organisation, customer (or contact-matched identity) and a time window, filtered by category compatibility. It combines cosine similarity with lexical overlap, shared structured entities (transaction id, order number, MSISDN, account number) and temporal proximity into a single score with a declared basis.

Two thresholds: above the **link** threshold the system creates a `relates_to` link automatically (Tier 2, audited). Above the **duplicate** threshold it creates a **merge proposal** shown to the agent with a side-by-side diff and the evidence for the match. **Merge is never autonomous** — it is Tier 3 in the §0.10 model because it changes the customer-visible case set and the billing record. False-merge rate is tracked as a P1 metric and every proposal decision (accept, reject, reject-with-reason) feeds threshold tuning per tenant.

---

## A.14 Escalation management

### A.14.1 Model

Escalation is **data**: an escalation policy is a versioned, ordered ladder of levels, each with an owner resolution rule, a response target, a notification set and an entry condition. Adding a level, changing an owner or inserting a compliance step is configuration.

| Level | Typical owner | Entry conditions | Response target | Notifications |
|---|---|---|---|---|
| 0 | L1 agent | Default | Base SLA | Assignee |
| 1 | Team leader | Stalled, SLA approach, customer request, sentiment deterioration, reopen ≥ 2 | Tighter overlay | Assignee + leader |
| 2 | Specialist / L2 | Technical complexity, skill mismatch, category-specific rule | Overlay | Leader + specialist pool |
| 3 | Manager | Level 2 breach, VIP dissatisfaction, financial impact above a threshold | Overlay | Manager + leader |
| 4 | Operations / duty manager | Incident linkage, multi-customer impact, systemic failure | Overlay, 24/7 | Operations rota |
| 5 | Compliance | Any regulatory flag, regulator correspondence, RG strong marker, DSAR, breach-related | Statutory clock | Compliance officer + DPO |
| 6 | Executive | Legal threat, media exposure, regulator enforcement, board-reportable financial impact | Named individuals | Executive list, rate-limited |

Levels 5 and 6 are not sequential — a compliance signal jumps directly to level 5 regardless of the current level, because §0.10 rule 7 makes compliance signals pre-emptive.

### A.14.2 Triggers

Automatic: SLA warning or breach; time in status beyond a threshold; no customer-visible update beyond the update-cadence target; sentiment trajectory deteriorating past a threshold; dissatisfaction risk above a band; explicit customer demand for escalation or for a human; reopen count threshold; transfer count threshold; regulatory flag set; incident membership; financial impact crossing a band; predicted breach above a probability; parent/child breach; approval expiry.

Manual: agent request (with a reason, subject to a leader's acceptance in some tenants); supervisor push; compliance pull.

### A.14.3 Context travel — the non-negotiable requirement

Every escalation captures a **context snapshot** and attaches it to the escalation record: the case summary at that instant, the full timeline reference, all linked conversations, recordings and transcripts, the AI reasoning trail and every tool call with inputs and outputs, actions already taken and their outcomes, the customer's profile and segment, prior related cases, current SLA state with remaining budget, the escalation reason in the escalating agent's own words, and the specific decision or authority being requested.

The requirement is stated as an acceptance criterion: **the receiving owner must not need to ask the customer or the previous owner a single question already answered in the case.** An escalation that fails this test is a QA-scored defect in documentation quality (A.18, `svc-qa`). Escalation without context is the most common cause of the "I've explained this three times" complaint, and it is a solved problem in a system where the case is the connective layer.

### A.14.4 SLA behaviour on escalation

The base policy's timers continue running — escalation does not pause the customer's clock. An **escalation overlay** timer starts with a tighter response target for the new owner. If the base resolution timer has already breached, the overlay measures time-to-recovery, which is the metric that matters after a breach. The overlay's breach escalates a further level. Overlays are recorded as separate timer instances so base SLA reporting stays comparable across escalated and non-escalated cases.

### A.14.5 Fan-out, de-escalation and audit

Notification fan-out is per level, deduplicated per case per level, rate-limited per recipient, and honours `svc-notify` quiet hours **except** for levels 4 and above, where the tenant may configure a break-glass override. Executive notifications are always rate-limited and aggregated.

De-escalation requires: the entry condition no longer holding, a hand-back note from the escalation owner, and acceptance by the receiving team. It reduces the level, removes the overlay (retaining its record) and notifies both parties. Levels do not decay automatically — an escalation that silently expires is worse than one that stays open.

Audit record per escalation: id, ticket, from level, to level, trigger type, trigger detail, actor, actor type, timestamp, from owner, to owner, context snapshot reference, response time achieved, outcome, de-escalation record. Emitted as `akili.ticket.ticket.escalated` and retained under `R-REG-24M` where any regulatory flag is present.

---

## A.15 Ticket timeline

### A.15.1 Composition

The timeline is a merged, chronologically ordered, immutable event stream. It is assembled by `svc-ticket` from its own events plus projections of events owned by other services, keyed on the ticket and ordered by event time with the CloudEvents `id` as a tiebreaker.

| Event class | Contents | Source |
|---|---|---|
| Creation | Source, creator, initial field set, originating conversation or call | `svc-ticket` |
| Customer messages | Body, channel, direction, attachments, delivery state, language, translation if applied | `svc-conversation`, `svc-email`, `gw-channel` |
| Agent responses | Body, channel, template or macro used, AI draft used and edit distance | `svc-ticket`, `svc-conversation` |
| AI interactions | Turn, model, prompt version, tools called with inputs and outputs, confidence and basis, a plain-language reasoning summary, guardrail verdicts | `svc-ai-orchestrator` (projection) |
| Internal notes | Author, body, mentions, visibility scope | `svc-ticket` |
| Status changes | From, to, actor, actor type, reason, SLA effect applied | `svc-ticket` |
| Assignment changes | From, to, actor, strategy, reason, routing inputs | `svc-routing` (projection) |
| Escalations | Level change, trigger, owner change, context snapshot reference | `svc-ticket` |
| SLA events | Timer start, pause with reason, resume, warning, breach, recalculation with before/after | `svc-sla` |
| Attachments | Filename, type, size, scan verdict, uploader, visibility | `svc-ticket` |
| Calls | Direction, duration, recording reference, transcript reference, disposition, DTMF-masking windows | `gw-voice`, `svc-recording`, `svc-transcript` |
| Emails | Headers summary, thread position, bounce and DMARC outcomes | `svc-email` |
| Chat transcripts | Session boundaries, transcript reference, visitor context | `svc-conversation` |
| Automated actions | Rule name and version, trigger, condition result, actions with outcomes, suppression if budgeted out | `svc-workflow` |
| Manual actions | Field edits, merges, splits, links, tag changes, bulk actions with the batch reference | `svc-ticket` |
| Approvals | Request, approver, decision, reason, timing | `svc-ticket` |
| Compliance events | Signal detected, flag set, disclosure delivered, consent change, retention action, legal hold | `svc-compliance`, `svc-guardrail` |
| QA events | Evaluation completed, score band, appeal raised (visibility restricted) | `svc-qa` |
| Resolution | Resolution reason, disposition, root cause, verification state transitions, ledger claim | `svc-ticket`, `svc-billing` |

### A.15.2 Rendering goal — the 30-second rule

The design target is that an agent picking up an unfamiliar case understands it in under 30 seconds. That is an explicit, testable acceptance criterion, measured in usability testing with a comprehension quiz, not a slogan.

Mechanisms: a persistent AI case summary at the top with a "what changed since you last viewed" delta; a compact header showing customer, segment, VIP, priority, status, SLA countdown, next-action owner and due; **default collapse** of low-signal events (field changes, automated notifications, delivery receipts) into grouped, expandable rows ("14 automated actions", "3 field changes by workflow *Payment Priority v4*"); consecutive same-actor same-type events grouped into one block; filter chips (customer-visible only, internal only, AI only, SLA only, compliance only, calls only); jump-to markers for first response, escalation, breach and resolution; and inline media — recordings play in place with the transcript synchronised, attachments preview without download.

Reading a translated case shows the original and the translation side by side, with the translation marked as machine-generated and the glossary version recorded, because a mistranslation in a regulated case is a compliance event.

### A.15.3 Immutability

Timeline entries are append-only. Nothing is edited or deleted in place. An edited note appends a new version and retains the prior one with authorship; a deleted note appends a redaction event and hides the body while retaining the fact, the actor and the reason. Redaction under DSAR or PII policy replaces content with a typed tombstone recording what class of data was removed, under what basis, by whom and when — so the audit trail survives the erasure, which is precisely what MGA Art. 19 and PCI Req. 10 require while minimisation duties are simultaneously satisfied. Tamper evidence is provided by `svc-audit`'s append-only log with chained hashing; the timeline's own ordering is verifiable against it.

---

## A.16 Customer portal — `web-portal`

### A.16.1 Capabilities

| Capability | Detail |
|---|---|
| Create a case | Category-driven form using the tenant's schema, with conditional fields, per-language labels, and duplicate suggestion before submit |
| View cases | Own cases; for a corporate contact with an entitlement, the organisation's cases |
| Reply | Threaded replies that append to the case's public note stream and stop the next-response timer |
| Upload | Attachments with size and type limits, malware scanning, and a card-image warning that blocks PAN uploads |
| Status | Tenant-mapped status labels, never internal substatuses |
| Expected response time | Derived from the bound SLA deadline, expressed as a window in the customer's timezone, never as a raw timestamp implying precision the operation cannot deliver |
| Close | Customer-initiated closure with a reason |
| Reopen | Within the reopen window, with a reason |
| Feedback | CSAT and comment on resolution |
| Knowledge self-service | Search and article view before submission, with deflection measured honestly (A.20) |
| Notifications | Preference management and channel choice, honouring `svc-notify` quiet hours |
| Language | Full localisation; case language set by the customer, not inferred and locked |

### A.16.2 Authentication

| Method | Use | Notes |
|---|---|---|
| **Magic link** (email or SMS OTP) | Default for consumer tenants | No password to manage; link scoped to one case or to the identity; short TTL; single use; rate-limited. Sufficient for P2 data; **not** sufficient to expose P3 or financial detail |
| **SSO (OIDC/SAML) via Keycloak** | Corporate and B2B tenants | Realm per tenant per §0.3 |
| **Existing account federation** | Banking, telco and iGaming tenants whose customers already have an account | The tenant's IdP authenticates; the portal receives a token and resolves the customer via `svc-customer`. This is the dominant pattern for the ICP and must be first-class, not an afterthought |
| **Step-up authentication** | Any case carrying financial, KYC or P3 data | Second factor required before the case body is shown |
| Anonymous with reference + verification | Low-friction status check | Reference plus a verified contact detail; shows status and expected time only, never content |

### A.16.3 What must not be exposed

Internal notes; internal substatuses and pending reasons; queue names and routing decisions; SLA policy internals, pause history and breach state (an "expected by" window is exposed, the machinery is not); AI reasoning traces, confidence scores, tool calls and prompt versions; other customers' data in any form, including in merged-case timelines; agent personal identity where the tenant configures pseudonymous agent display (common in fraud, collections and iGaming VIP operations, and a genuine staff-safety measure); QA scores and coaching records; cost, effort and financial-impact fields; other organisations' cases in a BPO tenant; and any field whose schema marks it not customer-visible — enforced server-side by the field permission model, never by the client.

Merged and split cases require particular care: a survivor's timeline may contain events originating from a different requester's source ticket. The portal filters timeline events by the requesting identity's entitlement, not by the ticket's identity.

### A.16.4 Recommendation on phasing

**V1, not MVP, and not V2.** The reasoning:

- **Not MVP.** MVP must prove the wedge: channel ownership, carrier abstraction, routing, ticketing, SLA and the AI loop. Portal traffic in the target markets is a small fraction of contact volume — WhatsApp, voice and email dominate — so a portal at MVP consumes sprint capacity for little contact deflection.
- **V1, firmly.** Three forces make it a V1 requirement rather than a V2 nicety. First, B2B and corporate tenants (banking corporate, telco enterprise, insurance brokers) treat a case portal as table stakes and will not sign without it. Second, DSAR and complaint workflows benefit materially from an authenticated channel with evidenced delivery. Third, self-service deflection is the cheapest cost lever available and needs the portal plus `svc-knowledge` to exist together.
- **Enterprise extensions at V2+:** organisation-level case visibility with role hierarchies, per-organisation branding and custom domains, entitlement-based SLA display, bulk case export for the customer's own reporting, and an embedded case widget inside the tenant's own authenticated app.

---

## A.17 Agent ticketing experience in `web-agent`

### A.17.1 The no-system-switching requirement

The agent handles a voice call, three chats, an email and a case backlog in one application, with one search, one customer context panel and one set of keyboard shortcuts. Ticketing is not a tab that opens a different product; it is a pane in the omnichannel workspace. Concretely: no separate login, no separate search, no copy-paste of case references between windows, no divergent customer view, and the case for a live conversation opens beside the conversation rather than replacing it. Every claimed AHT improvement from AI assist (the research puts it at 20–35%) is destroyed by context switching, which is why this is stated as a requirement rather than a preference.

### A.17.2 Surfaces

| Surface | Contents |
|---|---|
| **Work list** | Unified list of assigned work: live conversations, assigned cases, callbacks, approvals, QA tasks. Sorted by SLA urgency then priority then age; visually banded by breach risk; live SLA countdown per row |
| **Queue views** | Queues the agent may pull from, with depth, oldest age and predicted breaches; pull respects anti-cherry-picking controls |
| **Search** | Single search bar across cases, conversations, customers and knowledge, typo-tolerant (Typesense at V1), scoped by permission and organisation, with structured filters and free text; searching by reference, phone, email, transaction id or MSISDN all work |
| **Filters and saved views** | Every field including custom fields; boolean composition; saved views private, team-shared or tenant-published; a saved view can drive a badge count |
| **Bulk actions** | Multi-select with a hard cap and a confirmation step: assign, change status, add tag, apply macro, add note, escalate, close, propose merge. Every bulk action is one audited batch with a reason |
| **Case view** | Header (customer, segment, VIP, priority, status, SLA countdown, next-action owner and due), AI summary with change delta, timeline (A.15), fields panel with conditional visibility, links panel, attachments |
| **Reply composer** | Channel-aware; macros; templates with per-language variants; AI draft with citations and an accept/edit/discard action; snippet library; spell and tone check; send-and-set-status in one action; scheduled send; internal note toggle that is visually unmistakable |
| **Notes** | Internal notes with @mentions that notify via `svc-notify`; pinning for a case's key facts |
| **Status and disposition** | Guarded transitions showing only legal targets; required-field prompts inline rather than as a post-submit error |
| **Reassign / transfer** | To agent, team or queue, with a mandatory handover note above a configured case age |
| **Escalate** | Level selection with the reason taxonomy, context snapshot preview, and a warning if the receiving level's entry condition is not met |
| **Merge / split** | Side-by-side diff for merge; timeline-event selection for split; both showing the consequences before commit |
| **Tags** | Registry-backed with typeahead; free tags only if permitted |
| **Attachments** | Drag-drop, paste, screenshot capture; visibility toggle per attachment |
| **Knowledge search** | Context-aware, pre-populated from the case, with insert-with-citation and a "this article did not help" action that feeds gap detection |
| **Customer history** | Prior cases and interactions with outcomes, prior CSAT, open cases elsewhere, consent state, RG or vulnerability markers where the agent is authorised, and a repeat-contact warning |
| **Agent-assist rail** | Live suggestions from `svc-agent-assist`, next-best-action, compliance nudges, and the disclosure state on AI-involved cases |

Keyboard-first operation throughout, offline-tolerant drafts (a Lagos or Nairobi BPO desktop drops connectivity), and a hard rule that no destructive action is available without a confirmation and an audit record.

---

## A.18 Integrations with every other module

| Module | Interface | Events consumed by `svc-ticket` | Events emitted for it |
|---|---|---|---|
| **`gw-channel`** | `svc-ticket` never talks to connectors directly; it consumes normalised conversation events | `akili.conversation.message.received`, `akili.conversation.conversation.closed`, channel delivery failures | Outbound replies are published to `svc-conversation`, which `gw-channel` delivers; ticket status drives channel-specific templates (WhatsApp template windows, social public-reply policy) |
| **`svc-ai-orchestrator`** | REST for synchronous classification and drafting; events for asynchronous outputs | `akili.ai.handover.requested`, `akili.ai.confidence.below_threshold`, `akili.ai.resolution.claimed`, `akili.ai.tool_call.executed`, `akili.ai.guardrail.triggered` | `akili.ticket.ticket.created`, `akili.ticket.ticket.status_changed` so the orchestrator can maintain session context; ticket context supplied on request |
| **`svc-routing`** | `svc-ticket` creates and cancels work items via API; routing decisions arrive as events | `akili.routing.work_item.assigned`, `.rejected`, `akili.routing.queue.overflowed` | Work-item create/update with priority, skills, language, SLA policy and routing context; cancel on resolve |
| **`web-agent`** | BFF over `svc-ticket` OpenAPI, plus `svc-realtime` for live updates | — | Real-time ticket, timeline, SLA countdown and assignment updates over WebSocket |
| **`svc-customer`** | REST for profile, segment, consent, VIP, risk markers; events for changes | `akili.customer.profile.merged` (re-point tickets), `akili.customer.consent.changed` (gate outbound), segment and VIP changes | Ticket volume and outcome signals contributing to the customer's health and risk view |
| **`svc-knowledge`** | REST for search and article retrieval; events for usage and gaps | Article deprecation and version events (invalidate cited versions) | Article usage with outcome, `knowledge_gap_flag`, and **gap detection input**: clusters of recurring cases with no article used, or with `used_insufficient` feedback, or resolved by a free-text answer that recurs — surfaced as a ranked authoring backlog with the case evidence attached |
| **`svc-wfm`** | Event stream to ClickHouse projections consumed by forecasting | Schedule and staffing data for breach prediction and shift-aware assignment | Ticket arrival counts by interval, category, channel, language, priority and organisation; **handling time for deferred work**; backlog level and ageing profile; resolution throughput. **Deferred work forecasts differently:** email and case work has an arrival distribution *and* a serviceable-later property, so the staffing model is a backlog-drain model (arrivals, service rate, target completion window, ageing constraint) rather than Erlang C, which assumes instantaneous abandonment-sensitive queuing. Both models coexist and the ticket stream must be tagged deferred so `svc-wfm` never mixes them |
| **`svc-qa`** | REST for scope and scores; events for evaluation lifecycle | `akili.qa.evaluation.completed` (coaching case creation, agent scorecard on the case) | Sampling frames: which ticket interactions are in scope, with the metadata QA needs. **Ticket-specific QA dimensions:** response quality (clarity, completeness, grammar in the customer's language), factual accuracy against the case evidence, tone appropriateness, compliance adherence (disclosure present, prohibited advice absent, RG protocol followed), resolution quality (did it actually solve it — evidenced by no reopen and no repeat contact), SLA adherence including honest pause usage, documentation quality (would a colleague understand this case cold — the A.14.3 test), and customer-experience outcome (CSAT, sentiment trajectory) |
| **`svc-analytics`** | Events to `job-ingest` → ClickHouse; metric registry defines the semantics | — | Every ticket lifecycle, SLA, workflow and resolution event, with the dimensional attributes needed for A.20 |
| **`svc-notify`** | REST for send; preferences and quiet hours owned by notify | Delivery and bounce outcomes (a bounced resolution notice must not silently auto-close a case) | All ticket notifications with a deduplication key, a priority class and a rate-limit class |
| **`svc-config`** | Reads schemas, lifecycles, queues, SLA policies, taxonomies, workflows from the versioned registry via API and the JetStream KV cache | `akili.config.*.published` to refresh caches | Usage telemetry per configuration artefact, so admins can see which queues, categories and rules are actually used |
| **`svc-compliance`** | REST for policy resolution and evidence; events both ways | `akili.compliance.signal.detected`, `akili.compliance.retention.enforced`, DSAR and legal-hold instructions | Regulatory flags, consent basis in use, retention class per field group, breach-clock triggers, disclosure records on AI-involved cases, and the detection/action/evaluation evidence triad |
| **`svc-billing`** | REST for ledger writes; events for reconciliation | Ledger disputes and adjustments (set `resolution_verification_state` to `disputed` or `reversed`) | `akili.billing.resolution.recorded` on every resolution claim reaching a terminal verification state, carrying the case, the claimant, the evidence references and the verification basis — Verified is billable, Contained and Assisted are not (§0.14) |
| **`svc-audit`** | Append-only writes | — | Every state change, every permission-sensitive read on a flagged case, every bulk action, every configuration application |
| **`svc-integration`** | Outbound webhooks and connector actions | Inbound case creation and updates from CRMs and core systems | Signed, replayable webhooks on ticket events with per-subscription filtering |
| **`svc-identity`** | REST for users, roles, teams, permissions | Role and team changes (reassign orphaned cases) | — |
| **`svc-sla`** / **`svc-workflow`** | Bidirectional, detailed in A.11 and A.12 | Timer and rule events | Ticket state changes as triggers |

---

## A.19 Autonomous resolution

### A.19.1 Deflection is not resolution

Three distinct things are routinely conflated, and conflating them is how automation figures become fiction:

| Term | Definition | Counted as |
|---|---|---|
| **Deflection** | The customer found an answer without creating a case (a knowledge article read, a self-service action completed, a chatbot answer accepted before intake) | Deflection rate. **Never** a resolution. Measured with an explicit success signal — the session ended without a case *and* without a repeat contact within 72 hours — not merely by the absence of a ticket |
| **Contained Resolution** | AI handled the contact end-to-end with no human involvement, but post-hoc verification was inconclusive | Containment rate. **Not billed** (§0.14) |
| **Verified Resolution** | AI-completed resolution that passed post-hoc verification and was not escalated | Resolution rate. **Billable** at $0.10–$0.35 per D6 |
| **Assisted Escalation** | AI gathered context then handed to a human | Assist rate. **Not billed** |

Verification evidence: an explicit customer confirmation, or absence of reopen and absence of a repeat contact on the same intent within the tenant's verification window, plus no CSAT below the threshold and no downstream complaint. Inconclusive resolves downward to Contained. The asymmetry is deliberate: over-claiming a billable resolution is a commercial and reputational failure; under-claiming costs revenue on that transaction only.

### A.19.2 What AI may resolve autonomously

Permitted where **all** of the following hold: the intent is on the tenant's autonomous allow-list; the language is T1 or T2; confidence exceeds the per-intent, per-language threshold; every factual claim is grounded in a tool result or a cited knowledge chunk; no regulatory flag is present; the case carries no financial impact above the configured ceiling; the customer has not requested a human; and all tools used are Tier 0, Tier 1 or Tier 2.

Worked examples:

| Case | Tools used | Tier | Why permitted |
|---|---|---|---|
| "What are your opening hours in Lagos?" — answered, no case created | FAQ lookup | 0 | Deflection, not resolution |
| "Where is my order?" — status read, answered, case auto-created and auto-resolved | Order status read | 1 | Grounded, read-only, authenticated |
| "Resend my statement" — document re-sent to the address on file | Document resend | 2 | Reversible, authenticated, confirmation turn, audited |
| "Update my postal address" — changed with confirmation, case resolved | Address update | 2 | Reversible, audited, confirmation turn |
| "Reset my password" — self-service reset triggered | Password reset | 2 | Reversible, authenticated |
| "How do I set a deposit limit?" — explained and the RG tool page linked, no limit set by AI | KB lookup, link | 0 | Information only. Setting the limit would be a customer-affecting decision |
| Roaming activated on a prepaid line at the customer's request | Provisioning toggle | 2 | Reversible, ceiling-bounded, audited |
| Duplicate case detected and linked | Link creation | 2 | Metadata only; merge remains human-gated |

### A.19.3 What requires human approval

Tier 3 by default: refunds, goodwill credits, payouts, fee reversals, contractual concessions, plan changes with financial effect, bonus grants, write-offs. A tenant may opt in to autonomous execution **per tool, per amount ceiling, per currency**, with a mandatory audit trail, and the approval requirement returns automatically above the ceiling or on any anomaly signal.

Worked examples: a R150 goodwill credit within a configured ceiling for a named category, executed autonomously with an audit record and a daily reconciliation report; the same credit at R5,000, held for supervisor approval; a duplicate-charge refund where the duplicate is proven by two matching transaction records, executed autonomously if the tenant has enabled it and the amount is within the ceiling; a refund where the evidence is the customer's assertion alone, always held.

### A.19.4 What must always go to a human

Tier 4, never autonomous under any configuration: self-exclusion reversal; any vulnerability or wellbeing determination; KYC approval or rejection; AML decisions and suspicious-activity determinations; account closure; responsible-gambling interventions on a strong marker of harm; complaint final responses in regulated sectors; anything a regulator would characterise as a decision affecting the individual; DSAR substantive decisions; legal-threat responses; and any case in a T4 language, where §0.9's enforcement rule makes an AI resolution attempt a defect rather than a degradation.

Also always human, though not Tier 4 by tool: any case where the customer has asked for a person (§0.10 rule 6, unconditional and immediate); any case with a guardrail compliance signal (§0.10 rule 7, a hard interrupt evaluated before response generation); any case where confidence is below threshold, where the correct behaviour is to say so and hand over rather than to answer.

### A.19.5 The anti-pattern: closing tickets to hit a metric

Automated closure is a genuine efficiency and a genuine hazard. The hazard is that closure is the easiest thing to automate and the easiest metric to move, so a poorly governed system optimises for closures rather than outcomes. Controls, all mechanical:

1. AI-resolved cases are sampled by `svc-qa` at a **higher** rate than human-resolved cases, and the sample rate rises automatically when the reopen rate on AI-resolved cases rises.
2. **Reopen rate on AI-resolved cases is a guardrail metric with a hard threshold.** Exceeding it disables autonomous resolution for the affected intents automatically, not after a review meeting.
3. Repeat contact within the verification window voids the Verified claim and reverses the ledger entry.
4. Timing out a customer's silence into a closure never counts as a Verified Resolution (rule 7 in A.12.6).
5. Auto-close is blocked on regulatory flags, on financial impact above a threshold, on dissatisfaction risk above a band, and on `reopen_count ≥ 2` (rule 12 in A.12.6).
6. CSAT and complaint escalation are reported per resolution mode, side by side, on the same dashboard as the resolution rate. Automation rate is never shown without its quality counterweight.
7. `svc-gamification` guardrails against perverse incentives apply: closure count is never a scored metric on its own.

---

## A.20 Ticket analytics

Definitions matter more than the metric list; an undefined "resolution time" is the most common source of disputed reporting. Grain notation: `T` ticket, `A` agent, `Q` queue, `C` category, `O` organisation, `I` interval (15-minute), `D` day.

| Metric | Definition | Grain | Real-time or batch |
|---|---|---|---|
| Tickets created | Count of tickets with `created_at` in the interval, excluding cancelled-as-spam | T → I, D × C, Q, channel, O | **Real-time** |
| Tickets resolved | Count entering a `resolved` semantic in the interval; a reopen-then-resolve counts once per resolution cycle, with cycles reported separately | T → I, D | **Real-time** |
| Tickets closed | Count entering `closed` | T → D | Real-time |
| Backlog | Open tickets (statuses whose semantic counts open) at the interval boundary, bucketed by pending sub-state | T → I snapshot | **Real-time** |
| Ageing buckets | Backlog split by age since creation: < 4 h, 4–24 h, 1–3 d, 3–7 d, 7–30 d, > 30 d, in business or calendar hours as configured | T → I | Real-time |
| First response time | `first_response_at − created_at` in business minutes on the bound calendar, pauses excluded; auto-acknowledgements never qualify | T → mean, median, P90 by C, Q, A, channel | Real-time countdown, batch aggregation |
| Resolution time | `resolved_at − created_at` in business minutes, pauses excluded; reported alongside **customer waiting time** (same span, no pauses, calendar hours) | T → median and P90 | Batch |
| SLA achievement | Timers stopped within target ÷ timers stopped, per timer type. Reported per timer, never as one blended figure | timer → Q, C, priority, O | Near-real-time (< 1 min) |
| SLA breaches | Timers whose deadline passed while running | timer → I | **Real-time** |
| Predicted breaches | Open timers with breach probability above the alerting band | timer → live | **Real-time** |
| Paused fraction | Paused duration ÷ elapsed duration | T → A, Q | Batch, with real-time outlier alerts |
| Reopen rate | Tickets reopened within the window ÷ tickets resolved in the window, cohort-matched by resolution date | T → A, C, resolution mode | Batch |
| Escalation rate | Tickets reaching escalation level ≥ 1 ÷ tickets created | T → A, Q, C | Batch, real-time counts |
| Transfer rate | Mean `transfer_count`, and the share with `transfer_count ≥ 2` | T → Q, A | Batch |
| Touch count | Mean and P90 `touch_count`; **one-touch resolution rate** = share with `touch_count = 1` | T → C, A | Batch |
| Handling time (deferred AHT) | Mean `handling_time_seconds` for resolved tickets | T → C, A, channel | Batch |
| Contact rate | Interactions per customer per period, and cases per customer per period | customer → D, month | Batch |
| Repeat contact rate | Share of customers contacting again within 7 days on the same intent after a resolution | customer → C | Batch |
| Deflection rate | Self-service sessions ending with no case and no repeat contact in 72 h ÷ self-service sessions | session → D, C | Batch (needs the 72 h window) |
| AI resolution rate | Verified Resolutions ÷ eligible contacts, reported separately from containment rate | T → C, language, channel | Batch, with a real-time provisional figure marked provisional |
| Containment rate | Contained Resolutions ÷ eligible contacts | T → C | Batch |
| Human resolution rate | Human-resolved ÷ resolved | T → A, Q | Batch |
| AI assist rate | Assisted Escalations ÷ contacts with AI involvement | T → C | Batch |
| Cost per ticket | (Loaded agent minutes × rate) + AI inference cost + telephony cost + platform allocation, all attributed to the case | T → C, Q, channel, O | Batch |
| CSAT | Mean score and response rate; reported per resolution mode | T → A, C, resolution mode | Near-real-time on submission, batch aggregation |
| NPS / CES | Where the tenant surveys them | T → cohort | Batch |
| Root-cause distribution | Share of cases by `root_cause`, and unassigned share | T → C, product | Batch |
| Knowledge effectiveness | Article use-and-resolve rate; `used_insufficient` rate; gap-flag volume | article → D | Batch |
| Queue health | Depth, oldest age, arrival vs resolution rate, predicted breaches, eligible-agent occupancy | Q → I | **Real-time** |
| Workload equity | Distribution of assignments and handling time across eligible agents (Gini or P90/P50 ratio) | A → shift | Batch |
| Schema and rule usage | Cases per category, rule match rates, queue arrival counts | config artefact → D | Batch |
| Resolution ledger reconciliation | Verified count and value, disputes, reversals, reconciliation variance (target 0) | ledger → billing period | Batch, and the reconciliation must be exportable |

**Real-time set** (dashboards in `web-supervisor`, freshness < 10 s per §0.11): created, resolved, backlog, ageing buckets, breaches, predicted breaches, queue health, live SLA countdowns, at-risk case lists, CSAT arrivals.

**Batch set** (ClickHouse aggregates via `job-ingest`, with late-arrival handling): everything requiring a completion window, a cohort match or a cost allocation — reopen rate, deflection, repeat contact, cost per ticket, AI resolution rate, workload equity, root cause.

**Reporting invariants.** Every metric carries its definition, grain, filters and time basis (business vs calendar hours) on the report. Dimension values resolve through slowly-changing-dimension tables so renames and re-parenting do not rewrite history (A.4.2). Merged, split, cancelled and anonymised tickets have explicit, documented inclusion rules in every aggregate. Cross-organisation aggregation is impossible by construction for BPO tenants unless an explicit consolidated-reporting entitlement exists.

---

## A.21 Ticketing module architecture

### A.21.1 Services and responsibilities

| Service | Responsibility in this domain |
|---|---|
| `svc-ticket` | System of record: tickets, notes, attachments metadata, links, participants, timeline assembly, lifecycle enforcement, custom-schema validation, merge/split, resolution claims, search projections |
| `svc-sla` | Policy matching, timer instances, pause ledger, calendars, warnings, breach prediction, breach events, recalculation |
| `svc-workflow` | Trigger/condition/action rules, scheduled actions, action budgets, simulation, versioning (Temporal workers at V1) |
| `svc-routing` | Work-item creation for tickets, queue management, assignment strategies, backlog sweeps |
| `svc-config` | The registry for every configurable artefact in A.4 and A.10 |
| `svc-ai-orchestrator` | Every capability in A.8 |
| `svc-audit` | Append-only trail for the entire domain |
| `svc-compliance` | Retention matrix, regulatory flags, evidence triad, DSAR, legal hold |
| `job-ingest` | Event → ClickHouse for A.20 |

### A.21.2 `svc-ticket` API (representative, not exhaustive)

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/tickets` | Create a ticket (idempotency key required) |
| GET | `/v1/tickets/{id}` | Retrieve with field-level permission filtering |
| PATCH | `/v1/tickets/{id}` | Update fields with optimistic concurrency on `row_version` |
| POST | `/v1/tickets/{id}/transitions` | Perform a guarded status transition |
| GET | `/v1/tickets` | List and filter with cursor pagination |
| POST | `/v1/tickets/search` | Structured + full-text search (Postgres FTS at MVP, Typesense at V1) |
| GET | `/v1/tickets/{id}/timeline` | Merged timeline, cursor-paginated, with collapse hints |
| POST | `/v1/tickets/{id}/notes` | Add an internal or public note |
| PATCH | `/v1/tickets/{id}/notes/{noteId}` | Append a note version |
| POST | `/v1/tickets/{id}/attachments` | Register an attachment against a pre-signed upload |
| POST | `/v1/tickets/{id}/assign` | Assign or reassign with a reason |
| POST | `/v1/tickets/{id}/escalate` | Escalate with reason and context snapshot |
| POST | `/v1/tickets/{id}/de-escalate` | De-escalate with hand-back note |
| POST | `/v1/tickets/{id}/links` | Create a typed link |
| DELETE | `/v1/tickets/{id}/links/{linkId}` | Soft-delete a link |
| POST | `/v1/tickets/merge` | Merge with explicit survivor |
| POST | `/v1/tickets/unmerge` | Reverse a merge group within the window |
| POST | `/v1/tickets/{id}/split` | Split with a moved-event manifest |
| GET | `/v1/tickets/{id}/duplicates` | Duplicate candidates with evidence |
| POST | `/v1/tickets/{id}/resolution` | Assert a resolution with reason and disposition |
| GET | `/v1/tickets/{id}/resolution/verification` | Verification state and evidence |
| POST | `/v1/tickets/bulk` | Bulk action with a capped selection and a reason |
| GET | `/v1/tickets/{id}/approvals` · POST same | Request and decide approvals |
| POST | `/v1/tickets/{id}/csat` | Submit CSAT (requester-scoped token) |
| GET | `/v1/views` · POST · PATCH · DELETE | Saved views |
| GET | `/v1/schemas/ticket` | Effective schema for a context |
| GET | `/v1/schemas/ticket/versions/{v}` | A specific schema version |
| GET | `/v1/lifecycles/{id}` | Lifecycle definition and legal transitions |
| POST | `/v1/tickets/{id}/legal-hold` · DELETE | Set and release legal hold (restricted role) |
| POST | `/v1/tickets/{id}/anonymise` | Execute a DSAR anonymisation (compliance role) |
| GET | `/v1/tickets/{id}/audit` | Audit trail for the case |
| GET | `/v1/tickets/export` | Async export job with a signed artefact |

**`svc-sla`:** `POST /v1/sla/evaluate` (match a policy for a context) · `GET /v1/sla/instances?ticketId=` · `POST /v1/sla/instances/{id}/pause` · `/resume` · `POST /v1/sla/recalculate` · `GET /v1/sla/predictions?queueId=` · `GET /v1/calendars/{id}` · `POST /v1/calendars/{id}/simulate` (deadline arithmetic against a test instant).

**`svc-workflow`:** `GET/POST /v1/rules` · `POST /v1/rules/{id}/versions` · `POST /v1/rules/{id}/dry-run` · `POST /v1/rules/{id}/simulate` · `POST /v1/rules/{id}/enable` (with rollout percentage) · `POST /v1/rules/{id}/kill` · `GET /v1/executions?ticketId=` · `POST /v1/scheduled-actions/{name}/cancel`.

### A.21.3 Database entities (`svc-ticket`, owned exclusively)

`ticket` · `ticket_note` · `ticket_attachment` · `ticket_link` · `ticket_participant` · `ticket_field_change` · `ticket_status_history` · `ticket_custom_value` · `ticket_conversation` (join) · `ticket_interaction` (join) · `ticket_merge_group` · `ticket_merge_snapshot` · `ticket_split_record` · `ticket_escalation` · `ticket_escalation_snapshot` · `ticket_approval` · `ticket_resolution_claim` · `ticket_csat` · `ticket_embedding` · `ticket_search_doc` · `ticket_sequence` (per-tenant reference numbering) · `outbox_event`.

Every table carries `tenant_id` and `organization_id` with RLS. `pg_partman` time-partitions `ticket_field_change`, `ticket_status_history`, `ticket_note` and `ticket_embedding` — the high-volume append-only tables — consistent with §0.3. `ticket_sla_instance` and the pause ledger live in `svc-sla`; `ticket` holds only denormalised deadline copies for list rendering, refreshed by event, and those copies are never authoritative.

### A.21.4 Events

**Emitted** (extending the §0.7 registry in the `akili.<domain>.<entity>.<action>` form):

```
akili.ticket.ticket.created           akili.ticket.ticket.updated
akili.ticket.ticket.assigned          akili.ticket.ticket.unassigned
akili.ticket.ticket.status_changed           akili.ticket.ticket.resolved
akili.ticket.ticket.closed            akili.ticket.ticket.reopened
akili.ticket.ticket.cancelled         akili.ticket.ticket.escalated
akili.ticket.ticket.de_escalated      akili.ticket.ticket.merged
akili.ticket.ticket.unmerged          akili.ticket.ticket.split
akili.ticket.ticket.linked            akili.ticket.ticket.unlinked
akili.ticket.ticket.duplicate_marked  akili.ticket.note.added
akili.ticket.note.revised             akili.ticket.attachment.added
akili.ticket.participant.added        akili.ticket.priority.changed
akili.ticket.category.changed         akili.ticket.approval.requested
akili.ticket.approval.decided         akili.ticket.first_response.recorded
akili.ticket.resolution.claimed       akili.ticket.resolution.verified
akili.ticket.resolution.disputed      akili.ticket.csat.received
akili.ticket.schema.applied           akili.ticket.bulk_action.executed
akili.ticket.anonymisation.completed  akili.ticket.legal_hold.changed
akili.sla.timer.started               akili.sla.timer.paused
akili.sla.timer.resumed               akili.sla.timer.recalculated
akili.sla.breach.imminent             akili.sla.breach.occurred
akili.workflow.rule.executed          akili.workflow.rule.suppressed
akili.workflow.action.failed          akili.workflow.loop.detected
```

**Consumed:** `akili.conversation.*`, `akili.email.message.ingested`, `akili.voice.call.ended`, `akili.voice.recording.available`, `akili.routing.work_item.*`, `akili.ai.*`, `akili.customer.profile.merged`, `akili.customer.consent.changed`, `akili.qa.evaluation.completed`, `akili.compliance.signal.detected`, `akili.compliance.retention.enforced`, `akili.config.*.published`, `akili.billing.*` disputes.

All emission via the transactional outbox (§0.3), all consumers idempotent on event `id` (§0.7).

### A.21.5 Permission matrix

`R` read · `W` write · `—` none · `A` requires approval · `O` own cases only · `T` own team only

| Capability | Customer (portal) | Agent | Senior agent | Team leader | Supervisor | QA analyst | Compliance officer | Tenant admin | BPO admin (org-scoped) |
|---|---|---|---|---|---|---|---|---|---|
| View ticket (customer-visible fields) | O | R | R | R | R | R | R | R | R (own org) |
| View internal notes | — | R (T) | R (T) | R | R | R | R | R | R (own org) |
| View AI reasoning | — | R | R | R | R | R | R | R | R |
| Create ticket | W | W | W | W | W | — | W | W | W |
| Edit description/subject | O (pre-response) | W (O) | W (T) | W | W | — | W | W | W |
| Change category/priority | — | W (O) | W (T) | W | W | — | W | W | W |
| Lower priority | — | — | W (T) | W | W | — | W | W | W |
| Assign to self | — | W | W | W | W | — | — | W | W |
| Assign to others | — | — | W (T) | W | W | — | — | W | W |
| Reply to customer | W (own) | W (O) | W (T) | W | W | — | W | W | W |
| Add internal note | — | W | W | W | W | W | W | W | W |
| Resolve | O | W (O) | W (T) | W | W | — | W | W | W |
| Close | O | W (O) | W (T) | W | W | — | W | W | W |
| Reopen | O (window) | W (O) | W (T) | W | W | — | W | W | W |
| Cancel | O (pre-response) | — | — | W | W | — | W | W | W |
| Escalate | request | W | W | W | W | — | W | W | W |
| De-escalate | — | — | — | W | W | — | W | W | W |
| Merge | — | A | W (T) | W | W | — | W | W | W |
| Unmerge | — | — | — | A | W | — | W | W | W |
| Split | — | W (O) | W (T) | W | W | — | W | W | W |
| Bulk actions | — | — | limited | W | W | — | W | W | W |
| Cross-customer merge | — | — | — | A | A | — | W | W | — |
| Override SLA / recalculate | — | — | — | A | W | — | W | W | — |
| Configure schemas, lifecycles, queues | — | — | — | — | — | — | — | W | W (own org) |
| Configure SLA policies | — | — | — | — | — | — | R | W | W (own org) |
| Configure workflows | — | — | — | — | — | R | R | W | W (own org) |
| Enable autonomous AI resolution | — | — | — | — | — | — | A | W | A |
| Set/clear regulatory flags | — | set only | set only | set only | set only | — | W | R | — |
| Set/release legal hold | — | — | — | — | — | — | W | — | — |
| Anonymise / purge | — | — | — | — | — | — | W | — | — |
| Export tickets | — | — | — | W (T) | W | W | W | W | W (own org) |
| View QA scores on a case | — | O | O | R (T) | R | W | R | R | R (own org) |
| View cost fields | — | — | — | R | R | — | R | R | R (own org) |
| Cross-organisation view | — | — | — | — | — | — | — | W | **never** |

Enforcement is at the service boundary as well as the gateway (§0.13 item 6), and field-level permissions are applied on read, not only on write, so a hidden field never reaches the client.

### A.21.6 Notifications

Classes: requester-facing (acknowledgement, first response, update cadence, resolution, closure, reminder, CSAT), agent-facing (assignment, mention, SLA warning, escalation, reopen, approval), supervisor-facing (queue threshold, breach, incident cluster, at-risk list digest), and system-facing (webhook, integration failure). Every notification carries a deduplication key (case + class + threshold), a rate-limit class, a priority class, and a channel preference resolution through `svc-notify`. Digests replace individual messages above a per-recipient volume threshold — the mitigation for the notification-flood failure mode.

### A.21.7 Sub-engines

Four engines with clean boundaries: the **SLA engine** (`svc-sla`) owns time; the **routing engine** (`svc-routing`) owns who; the **automation engine** (`svc-workflow`) owns what happens next; the **AI engine** (`svc-ai-orchestrator`) owns inference. `svc-ticket` owns state and refuses to reimplement any of the four. Each engine is independently deployable, independently versioned and independently failable — degradation in one must not take the case store down (A.22).

---

## A.22 Failure modes

| # | Service | Failure mode | Detection | Blast radius | Mitigation | Runbook trigger | Customer impact |
|---|---|---|---|---|---|---|---|
| 1 | `svc-ticket` | Write latency breaches p95 200 ms (index bloat, hot partition, lock contention) | SLO alert on write p95; Postgres lock-wait and bloat metrics | Tenant-wide, agents blocked on save | Read replicas for list/search; per-ticket advisory locks kept short; autovacuum tuning; partition rotation; queue writes behind a bounded retry | p95 > 200 ms for 5 min | Slow saves; possible duplicate submissions |
| 2 | `svc-ticket` | **Duplicate ticket storm** (retrying email connector, webhook replay, portal double-submit, integration loop) | Creation-rate anomaly vs baseline per tenant per source; dedup-hit-rate collapse | Tenant-wide: queue flooding, notification flood, SLA timers on phantom cases, billing distortion | Mandatory idempotency keys on every path (A.2); `source_system`+`source_reference` unique constraint; per-tenant per-source create rate limit with shed-to-quarantine rather than reject; automatic quarantine queue with bulk merge tooling; circuit-breaker on the offending connector | Creation rate > 5× trailing baseline for 3 intervals, or dedup hit rate > 30% | Duplicate acknowledgements; confusing case references |
| 3 | `svc-ticket` | **Merge data loss** (partial merge, interrupted transaction, snapshot not taken) | Post-merge integrity check comparing pre-snapshot child counts to survivor counts; nightly reconciliation | Individual cases, but reputationally severe and legally dangerous | Merge is a single transaction with a mandatory pre-merge snapshot written first; sources never deleted; unmerge within the window; integrity check runs synchronously post-commit and raises immediately on mismatch | Any integrity mismatch, or an unmerge request that cannot be satisfied | Lost history, lost attachments, an angry customer repeating themselves |
| 4 | `svc-ticket` | Timeline read degradation on long cases (thousands of events, cross-service fan-out) | Timeline p95 read latency; event count per case distribution | Individual long-running cases (insurance claims, telco faults) | Cursor pagination newest-first; server-side collapse of low-signal events; a materialised timeline projection per case refreshed by event; cold events served from the archive with a visible loading state | Timeline p95 > 1.5 s | Case takes too long to open |
| 5 | `svc-ticket` | Search index divergence (Typesense or FTS stale) | Index lag metric; sampled consistency check between store and index | Tenant-wide search returns wrong or missing results | Index writes via the outbox with lag alerting; full reindex job per tenant; search falls back to Postgres FTS when lag exceeds a threshold, with a visible degraded-mode banner | Index lag > 60 s | Agents cannot find cases; duplicate creation rises |
| 6 | `svc-ticket` | Custom-schema validation rejects in-flight tickets after a restrictive publish | Publish-time static analysis; save-failure rate spike per tenant | Tenant-wide, agents cannot save | Schema version pinned per ticket (A.4.2); restrictive changes never retroactive; publish rollback in one call | Save-failure rate > 1% for a tenant | Work cannot be recorded |
| 7 | `svc-ticket` | Attachment store unavailable (R2 or regional S3) | Upload/download error rate; object-store health | Tenant-wide attachments | Uploads buffered and retried; the case remains usable without the attachment; downloads served from a secondary where residency allows; explicit "attachment temporarily unavailable" state, never a silent empty list | Error rate > 2% for 5 min | Cannot send or receive documents |
| 8 | `svc-sla` | **Timer drift** (scheduler lag, missed wake-up, BullMQ backlog, clock skew) | Timer accuracy monitor comparing scheduled vs actual fire time against the §0.11 ±5 s target; NTP skew alarm | Tenant-wide or cell-wide: warnings and breaches fire late or not at all, and SLA reporting becomes indefensible | Deadlines are **computed and stored**, never held only in a scheduler — so a missed wake-up is a late notification, not a lost obligation; a reconciliation sweep every minute finds any timer whose deadline has passed while running and emits the breach with the true instant; Temporal at V1 replaces the home-grown timer class; NTP enforced on all nodes; drift is an SLO with an error budget | Accuracy outside ±5 s for 3 consecutive checks, or any reconciliation-detected missed breach | Late escalation; a breach nobody was warned about |
| 9 | `svc-sla` | Calendar or DST arithmetic error | Property-based tests in CI; a daily canary computing known deadlines across DST boundaries and multiple zones; deadline-distribution anomaly detection | Tenant-wide, every deadline computed under the faulty calendar | Instant-based comparison only; zone database pinned and updated deliberately; calendar version pinned per ticket; a `simulate` endpoint for support to reproduce any computation | Canary mismatch, or any deadline landing outside opening hours | Wrong expected-by dates; unjustified breaches |
| 10 | `svc-sla` | Policy match ambiguity (two policies of equal specificity) | Publish-time conflict detection; runtime ambiguity counter | Tenant-wide inconsistency | Deterministic tie-break on policy priority integer then id; ambiguity is a publish-blocking error, not a warning; every binding records the policy version | Any runtime ambiguity event | Inconsistent commitments to similar customers |
| 11 | `svc-sla` | Pause abuse at scale (mass Pending Customer) | Paused-fraction metric per agent/team; flap detection | Tenant-wide reporting integrity | Anti-gaming invariants in A.11.4; customer-waiting-time reported alongside every SLA figure; supervisor alert on outliers | Team paused fraction above threshold | Real waiting times hidden; complaints |
| 12 | `svc-workflow` | **Infinite loop / rule cascade** (rule A sets a field triggering rule B which resets it) | Causation-chain depth counter; per-rule fire rate; action-budget consumption rate | Tenant-wide: CPU burn, notification flood, mutation storm, audit-log flood | Publish-time static analysis of trigger/action overlap; per-ticket per-rule fire cap in a window; chain depth limit; per-tenant hourly action budgets with visible suppression; per-ticket execution lock; per-rule kill switch effective in seconds | Chain depth > d, or a rule firing > k times on one ticket, or budget exhaustion | Notification spam; nonsensical status churn on their case |
| 13 | `svc-workflow` | **Notification flood** (a rule matching the whole backlog, or a breach cascade during an outage) | Notification send rate per tenant and per recipient; `svc-notify` queue depth | Tenant-wide, plus reputational damage with the tenant's own customers and possible sender-reputation loss | Per-recipient rate limits with automatic digesting; per-tenant hourly notification budget; blast-radius acknowledgement at publish for broad rules; incident mode that suppresses per-case breach notices in favour of one aggregated alert (A.12.6 rule 8); a global emergency notification pause | Send rate > 3× baseline, or any recipient exceeding a per-hour cap | Inbox flooded; trust lost |
| 14 | `svc-workflow` | Action failure with partial completion (webhook succeeded, field set failed) | Per-action outcome recording; partial-outcome counter | Individual cases, silently inconsistent | Actions are individually idempotent and individually recorded; no rule is treated as atomic across external boundaries; compensating retry with backoff; partial outcomes are visible on the case timeline, never hidden | Partial-outcome rate > 0.5% | An external system updated but the case does not reflect it |
| 15 | `svc-workflow` | Stale aggregate condition (ClickHouse projection lagging, so a storm rule fires late or not at all) | Projection freshness metric vs each rule's declared tolerance | Rules depending on aggregates | Rules declare a staleness tolerance and are skipped-with-alert rather than evaluated on stale data; incident detection additionally runs on a fast Valkey counter path independent of ClickHouse | Freshness beyond a rule's tolerance | Delayed incident detection |
| 16 | `svc-workflow` | Rule set regression after publish (a well-intentioned change breaks routing for a whole queue) | Post-publish anomaly detection on assignment distribution, breach rate and notification volume vs the pre-publish baseline | Tenant-wide | Mandatory dry-run and simulation; staged rollout by percentage; one-click revert to the prior version; the prior version stays warm | Any post-publish metric deviating beyond a band | Misrouted cases, missed SLAs |
| 17 | Cross-service | `svc-routing` unavailable | Health checks; work-item creation failure rate | Assignment stops | Tickets persist and queue locally in `Open`; a reconciliation sweep enqueues on recovery; agents may pull manually from queue views | Routing unavailable > 60 s | Slower first response |
| 18 | Cross-service | `svc-ai-orchestrator` or `gw-llm` unavailable | Health checks; classification timeout rate | AI enrichment stops | **Degrade, never fail closed** (§0.2 principle 6): tickets are created with fields unset rather than wrong, routed by deterministic category rules, and a backfill job re-classifies on recovery. Ticket creation never depends on an AI call succeeding | AI enrichment failure rate > 5% | Slower triage; no customer-visible failure |
| 19 | Cross-service | NATS JetStream unavailable | Stream health; outbox backlog depth | Event-driven automations, timeline projections, analytics | Outbox retains events durably and republishes in order on recovery; consumers idempotent; a visible "automation delayed" banner for supervisors | Outbox depth > threshold or stream unhealthy | Delayed notifications and automations |
| 20 | Cross-service | Cross-tenant or cross-organisation leakage via a query missing the RLS context | The mandatory, non-waivable isolation test on every table (§0.13 item 3); runtime assertion that `app.tenant_id` is set on every connection; anomaly detection on cross-tenant id references | **Catastrophic** — contractual and regulatory breach, breach clocks start | RLS as the primary control with application filters as defence in depth; connections rejected outright when the tenant context is unset; a CI check forbidding raw connection strings across service boundaries | Any assertion failure, in any environment | Data exposure and a mandatory breach notification within 24–72 h depending on jurisdiction |

---

## A.23 Scaling

### A.23.1 Volume assumptions (stated so they can be challenged)

| Horizon | Tenants | Agents | Tickets/day (all tenants) | Peak tickets/min | Timeline events/day | Open backlog |
|---|---|---|---|---|---|---|
| MVP (month 6) | 5–10 | 300 | 5,000 | 40 | 250,000 | 8,000 |
| V1 (month 12) | 30 | 2,000 | 40,000 | 300 | 2.4 million | 60,000 |
| V2 (month 24) | 100 | 10,000 | 250,000 | 2,000 | 18 million | 350,000 |
| Enterprise cell (single large BPO or telco) | 1 | 5,000 | 150,000 | 1,500 | 12 million | 200,000 |

Derivation: an agent handling deferred work resolves roughly 25–45 cases per shift at 4–7 minute AHT with 32.5% shrinkage; a telco or bank in a market of 20 million subscribers generates roughly 0.5–1.5 contacts per subscriber per year, of which 20–40% become cases. Peak-to-mean is assumed at 4× for intraday and 15× for incident spikes — the incident multiplier is the number that sizes the system, not the mean.

### A.23.2 Partitioning

`ticket` itself is **not** time-partitioned: the working set is the open backlog, which is queried by tenant, queue, assignee and status, and time-partitioning a table whose hot rows span months produces cross-partition scans on every list query. Instead: B-tree indexes on `(tenant_id, organization_id, status_semantic, priority, sla_deadline_resolution)` for work lists, `(tenant_id, customer_id, created_at desc)` for customer history, and partial indexes restricted to open statuses — which keeps the hot index small because closed tickets dominate the row count but never the query.

The append-only children *are* time-partitioned with `pg_partman`: `ticket_field_change`, `ticket_status_history`, `ticket_note`, `ticket_embedding`, `outbox_event`. Monthly partitions, with detach-and-archive after the retention hot window.

Promotion path per §0.6, with zero application change: shared schema → per-tenant schema → dedicated Postgres cluster → dedicated cell.

### A.23.3 Hot tenants

A single BPO or telco can be 60% of a cell's volume. Controls: per-tenant connection-pool ceilings so one tenant cannot exhaust the pool; per-tenant API rate limits and per-tenant work queues (NATS consumer per tenant for high-volume tenants, so a backlog in one does not delay another); per-tenant workflow action budgets (A.12.5); bulk operations always executed as bounded, resumable, low-priority jobs; automatic promotion recommendation in `web-admin` when a tenant exceeds a share threshold; and a per-tenant "noisy neighbour" dashboard so the decision is data-driven rather than reactive.

### A.23.4 Search at scale

Postgres FTS at MVP with a per-tenant GIN index and a strict result cap. Typesense at V1: one collection per cell with `tenant_id` and `organization_id` as mandatory filter fields enforced server-side by scoped API keys, so a client cannot construct a cross-tenant query. Documents contain only searchable projections, never P3 or P4 fields. Semantic search runs on pgvector (HNSW) with jurisdiction-pinned indexes; promotion to Qdrant at V2 happens behind the `VectorStore` port per §0.3. Search result permissions are applied after retrieval, and the count shown to the agent is the permitted count, never the raw index count — otherwise the result count itself leaks information.

### A.23.5 Timeline read performance

A materialised per-case timeline projection is maintained by event consumption, holding a compact representation (event type, actor, time, summary, reference) with the full payload fetched on expansion. Reads are newest-first and cursor-paginated with a default page of 50 and server-side collapse. Cases exceeding an event-count threshold get an automatic "earlier history" boundary served from the archive. Media is never inlined; recordings and transcripts are referenced and fetched on demand with pre-signed, short-lived, audit-logged URLs.

### A.23.6 Archival

Three tiers. **Hot** (Postgres): open cases, plus closed cases within the tenant's active window (default 90 days) — this is what the agent UI and search cover with full fidelity. **Warm** (ClickHouse + object storage): closed cases beyond the active window, queryable for reporting and retrievable into a read-only case view within seconds; PCI Req. 10's "3 months immediately searchable" maps to the hot tier and its "≥ 1 year" to the warm tier. **Cold** (object storage, compressed, per-jurisdiction bucket): beyond the reporting window to the end of the retention period, with an indexed manifest so a specific case can be restored on request for a DSAR, an audit or a regulator — MGA Art. 19's two calendar years is served here for gambling tenants.

Archival is per field group, not per row (A.11.6), and never crosses a jurisdiction boundary. Restoration is an audited operation. Purge at retention expiry is executed by `svc-compliance`, emits `akili.compliance.retention.enforced`, honours legal hold absolutely, and leaves the aggregate counts intact in ClickHouse so historical reporting does not develop holes as data ages out.

---

## A.24 MVP / V1 / V2 / Enterprise split

| Capability | MVP | V1 | V2 | Enterprise |
|---|---|---|---|---|
| Core CRUD, references, tenancy with `organization_id` | ● | | | |
| Default lifecycle with guarded transitions | ● | | | |
| Configurable lifecycles, custom statuses | | ● | | |
| Base field set + custom fields (core types) | ● | | | |
| Full custom-field type set, conditional visibility, per-queue requirements | | ● | | |
| Category/subcategory/issue-type taxonomy | ● | | | |
| Schema versioning with staged rollout and retrofit jobs | | ● | | |
| Vertical packs as installable, upgradeable bundles | | ● | ● (marketplace, tenant-authored) | |
| Notes (internal/public), attachments | ● | | | |
| Timeline (assembled, collapsed) | ● | | | |
| Materialised timeline projection, archive boundary | | ● | | |
| Queues with membership rules, permissions, SLA defaults | ● | | | |
| Overflow, capacity, queue metrics | | ● | | |
| Ticket work items in `svc-routing`, skill/language routing | ● | | | |
| Historical-performance and shift-aware routing | | ● | | |
| Backlog sweeps, batch assignment, breach-risk triage | | ● | | |
| Follow-the-sun handover, workload-equity enforcement | | | ● | |
| SLA policies, first-response/resolution timers, business hours | ● | | | |
| Next-response, customer-waiting-time, update-cadence, escalation-overlay timers | | ● | | |
| Pause/resume with anti-gaming invariants | ● | | | |
| Multi-timezone calendars, holidays, DST-correct arithmetic | ● | | | |
| Lunar-calendar holidays, per-organisation calendar overrides | | ● | | |
| Breach prediction (calibrated model) | | ● | | |
| Regulatory clocks (statutory, non-pausable) | | ● | | |
| Recalculation on mid-life change with full records | ● | | | |
| Workflow engine (triggers, conditions, core actions) | ● | | | |
| Full action catalogue, scheduled/cancellable actions | | ● | | |
| Dry-run, simulation against historical data, staged rollout | | ● | | |
| Action budgets, loop detection, kill switches | ● (budgets + loop detection) | ● (full) | | |
| Aggregate predicates and incident-storm rules | | ● | | |
| Merge with survivor selection, non-destructive | ● | | | |
| Unmerge | | ● | | |
| Split with event manifest | | ● | | |
| Parent/child with rollup rules | | ● | | |
| Typed links | ● (relates_to, duplicate_of) | ● (full set) | | |
| Escalation ladder as config, context snapshots | ● (2 levels) | ● (full ladder, de-escalation) | | |
| AI: categorisation, subcategorisation, intent, sentiment, summarisation | ● | | | |
| AI: priority/urgency, assignment recommendation, response drafting | | ● | | |
| AI: semantic duplicate detection (pgvector) with human gate | ● (detection) | ● (tuned thresholds, merge proposals) | | |
| AI: incident clustering, recurring-issue detection, root cause | | ● | | |
| AI: breach prediction, dissatisfaction prediction, needs-human flag | | ● | | |
| AI: knowledge recommendation with citations | ● | | | |
| Autonomous resolution (Tier 0–2 allow-list) | | ● | | |
| Tier 3 with per-tool ceilings and approval workflow | | | ● | |
| Resolution claims + verification state machine | ● | | | |
| Resolution Ledger integration and reconciliation export | ● | | | |
| Agent workspace: work list, case view, composer, search | ● | | | |
| Saved views, bulk actions, macros | ● (basic) | ● (full) | | |
| Typesense search, cross-entity unified search | | ● | | |
| Customer portal (create/view/reply/upload/CSAT, magic link + SSO) | | ● | | |
| Portal: organisation visibility, branding, custom domain, embedded widget | | | ● | ● |
| Analytics: real-time counts, backlog, ageing, breaches | ● | | | |
| Analytics: full metric set, cohort metrics, cost per ticket | | ● | | |
| Analytics: custom report builder, scheduled exports | | ● | ● | |
| QA integration (sampling frames, ticket scorecards) | | ● | | |
| WFM integration (deferred-work forecasting inputs) | | ● | | |
| Knowledge-gap detection from recurring cases | | ● | | |
| Compliance: regulatory flags, retention matrix, field-group retention | ● | | | |
| Compliance: DSAR anonymisation, legal hold, evidence triad | | ● | | |
| Archival tiers with restore | | ● | ● (cold tier automation) | |
| Per-tenant schema / dedicated database promotion | | | ● | ● |
| Dedicated jurisdiction cell | | | | ● |
| Tenant-authored workflow marketplace, API-first schema management | | | ● | ● |
| Custom retention SKUs, per-organisation residency | | | | ● |

---

## A.25 Testing approach

| Area | Approach | Pass criteria |
|---|---|---|
| **Lifecycle state machine** | Exhaustive transition-matrix test: for every lifecycle version, every (status, role, field-state) triple is asserted as permitted or rejected. Model-based testing generates random valid transition sequences and asserts the invariants of A.5.4 hold after each. Property tests assert unreachable states and traps are impossible | 100% of declared transitions covered; zero invariant violations across 10⁵ generated sequences |
| **SLA clock** | Property-based tests over generated calendars, targets and event sequences, asserting: monotonicity (more elapsed time never reduces consumed budget), pause additivity, and instant-comparison correctness. Explicit table-driven cases for **DST spring-forward** (deadline computed into the non-existent hour), **DST fall-back** (deadline in the ambiguous hour, both occurrences), business-hours open/close boundaries to the second, split-shift days, holidays adjacent to weekends, lunar-calendar holidays, month and year boundaries, leap day, and a 24/7 policy crossing all of the above. A daily canary in staging recomputes a fixed set of known deadlines across five timezones | Zero deviation from expected instants; canary green daily; timer accuracy within ±5 s under load |
| **SLA recalculation** | Table-driven: every combination of priority up/down, policy change, queue move, VIP discovery, and already-breached state, asserting the A.11.5 rules and that no timer is ever un-breached | All cases match the specification exactly |
| **Anti-gaming invariants** | Adversarial tests attempting each known evasion: pause without a request, pause beyond maximum, status flapping, resolve-reopen cycling, bulk pause | Every evasion blocked or detected and reported |
| **Workflow simulation** | Replay each rule set against 30–90 days of historical tickets from a seeded multi-tenant dataset, comparing projected against actual outcomes. Loop-detection tests construct deliberately cyclic rule pairs and assert halting within the depth limit. Budget tests assert visible suppression rather than silent drop. Determinism tests run the same input twice and diff | Simulation completes within a bounded time; every cyclic construction halts; suppression always recorded; identical inputs produce identical outputs |
| **Merge/split data integrity** | For generated merge groups: assert survivor event count equals the union of sources, no attachment orphaned, no link lost, source breaches preserved, CSAT attribution unchanged, ledger claims voided exactly once. Then unmerge and assert bit-for-bit restoration of pre-merge field state and event ownership. Split tests assert the moved-event manifest is exact and no event is duplicated or lost. Chaos variant: kill the process mid-merge and assert the transaction leaves either the pre- or post-state, never a hybrid | Zero loss across 10⁴ generated operations; unmerge restores exactly; crash-injection leaves no hybrid state |
| **Permissions** | Matrix-driven: for every role in A.21.5 × every capability × every scope (own, team, organisation, tenant), assert allow or deny at the service boundary with the gateway bypassed. Field-level read filtering asserted on the API response body, not the UI. Explicit tests that a BPO agent on organisation A receives 404, not 403, for organisation B's case — 403 confirms existence | 100% matrix coverage; no capability untested; cross-organisation probes return 404 |
| **Tenant isolation** | The mandatory non-waivable §0.13 item 3 test, extended to every ticket table and every join table, executed with RLS active and with the tenant context deliberately unset (which must reject the connection) | Cross-tenant read and write impossible; unset context rejected |
| **AI classification accuracy** | A labelled golden set per vertical and per language, versioned in `evals/`, with a held-out test split: ≥ 300 tickets per vertical for category, ≥ 500 pairs for duplicate detection, ≥ 200 conversations for the create/no-create decision. Metrics: accuracy, macro-F1, per-class precision/recall, calibration (reliability diagram, Brier score) for probabilistic outputs. Slices by language tier, channel and organisation. Regression gate in `svc-aiops` on every prompt or model change; a capability may not be enabled for a tenant until its vertical slice passes | Category macro-F1 above the per-vertical threshold; duplicate-detection precision at the merge threshold above the threshold with false-merge rate near zero; escalation recall > 95% (§0.11); hallucination rate < 2% (§0.11); calibration error within band |
| **Load: backlog assignment** | Assign a 200,000-item backlog under realistic skill and capacity constraints; assert bounded runtime, bounded notification volume, idempotency on re-run, and no starvation of any eligible agent. Separately, an incident-spike test at 15× mean arrival for 10 minutes | Sweep completes within its window; notifications within budget; re-run produces no additional assignments; spike absorbed without write-latency SLO breach |
| **Load: general** | Sustained write load at the V1 peak (300 tickets/min plus 10× that in timeline events) with a 60,000-case open backlog, list and search queries at agent concurrency | Write p95 < 200 ms; timeline read p95 < 1.5 s; no queue lag growth |
| **Contract tests** | OpenAPI and event-schema conformance for every emitted and consumed event, per §0.13 item 1; consumer-driven contracts for `svc-sla`, `svc-workflow`, `svc-routing`, `svc-analytics` | All green; additive-only schema evolution enforced in CI |
| **End-to-end journeys** | The three flows of A.6 automated end to end (chat handover, email intake, voice case with transcript), plus: escalation with context travel and the "no repeated questions" assertion; merge then unmerge; DSAR anonymisation with audit survival; SLA breach with escalation fan-out; portal create-reply-resolve-reopen; incident cluster from 30 arrivals to one master case; AI autonomous resolution with verification downgrade on a repeat contact | Every journey green in staging with recorded evidence per §0.13 item 10 |
| **Compliance tests** | Assert retention class present on every field (publish-time enforcement); assert field-group retention executes correctly on a case with three colliding floors; assert legal hold blocks purge; assert a `regulatory_flags` case cannot auto-close or be AI-resolved; assert breach-clock start within 1 minute; assert no PAN persists after guardrail redaction | 100% pass; PAN persistence is a P1 release blocker |
| **Chaos** | Kill `svc-routing`, `svc-ai-orchestrator`, `gw-llm`, NATS and the object store independently under load, asserting the degradation paths of A.22 rows 17–19 | Ticket creation and agent work continue in every case; no data loss; automatic recovery with backfill |

---

## A.26 Sprint mapping — T1 to T14

| Sprint | Objective | Must already exist | Built in this sprint | Definition of done (in addition to §0.13, which applies without exception) | Next sprint depends on |
|---|---|---|---|---|---|
| **T1 — Domain foundation** | The ticket as a first-class, tenant-isolated, auditable entity | `svc-identity`, `svc-config` (basic registry), `svc-audit`, Postgres with RLS, NATS, `packages/contracts` | `ticket` and child entities with `tenant_id` + `organization_id` and RLS; human-readable references with per-tenant sequences; base field set; core custom-field types; category/subcategory/issue-type taxonomy in `svc-config`; notes and attachments; field-group retention classes assigned to every field; core CRUD API; `akili.ticket.ticket.created`/`.updated` via the transactional outbox; audit emission on every state change | Every field in A.3.2 and A.3.3 exists with its PII and retention class; the non-waivable isolation test passes on every table; a ticket can be created, read, updated and audited through the published contract; reference generation is collision-free under concurrency | Lifecycle needs the entity, the audit trail and the schema registry |
| **T2 — Lifecycle** | A guarded, configurable, invariant-protected state machine | T1 | Default lifecycle of A.5.1; transition guards with role and required-field checks; status history; substatus; pending reason as a mandatory field; resolution reason, disposition, root cause; `akili.ticket.ticket.status_changed`; configurable lifecycle definitions with base-semantic mapping; the A.5.4 invariants enforced in code; `schema_version` and `lifecycle_version` pinning | The exhaustive transition-matrix test passes; every invariant has a failing-case test; a tenant can add a status and a transition through `web-admin` with no deployment; in-flight tickets keep their pinned versions | Routing needs statuses to decide what is assignable; SLA needs status semantics to decide timer effects |
| **T3 — Routing** | Tickets as work items in the one routing engine | T2, `svc-routing`, `svc-presence` | Work-item creation and cancellation from ticket state; deterministic priority computation with recorded inputs; skill and language mapping from taxonomy; queue model with membership rules, permissions, visibility and SLA defaults; assignment, reassignment, transfer with counters; queue views and pull with anti-cherry-picking; `akili.routing.work_item.*` consumption; the degradation path when routing is unavailable | A ticket flows create → enqueue → offer → assign with full traceability; membership-rule changes re-route existing tickets and the move is audited; a BPO agent cannot see another organisation's queue (404, not 403); priority is explainable for any assignment | The SLA engine needs a queue and an assignee to escalate to; the agent workspace needs a work list |
| **T4 — SLA engine** | Time as a first-class, defensible, auditable dimension | T3 | `svc-sla`: policy model with specificity ranking and conflict detection; first-response and resolution timers; pause/resume with the anti-gaming invariants; business-hours calendars with holidays, split shifts, multiple timezones and 24/7; DST-correct instant arithmetic; warning thresholds; breach events; recalculation rules; timer instances and the pause ledger as the record of truth; deadline reconciliation sweep; `akili.sla.*` events | The full DST and business-hours test table passes; the daily canary is green; timer accuracy within ±5 s under load; every anti-gaming evasion is blocked or reported; customer waiting time is reported alongside every SLA figure; recalculation matches the A.11.5 table exactly | The agent workspace needs live countdowns; automation needs SLA triggers; escalation needs breach events |
| **T5 — Agent workspace** | Ticketing inside `web-agent` with no system switching | T4, `svc-realtime`, `web-agent` shell | Work list with SLA banding; case view with header, fields panel and timeline; reply composer with macros and templates; internal notes with mentions; status, assign, escalate, tag, attach; search (Postgres FTS) with filters and saved views; bulk actions with caps and reasons; customer history panel; real-time updates over `svc-realtime`; keyboard-first operation; offline-tolerant drafts | The 30-second comprehension test passes in usability testing on a case with 200 timeline events; an agent handles a live chat and a case side by side without navigation; no destructive action lacks confirmation and audit; field-level permissions verified on the response body | Omnichannel creation needs a place for the created cases to be worked |
| **T6 — Omnichannel creation** | Every source path in A.2, with dedup | T5, `gw-channel`, `svc-conversation`, `svc-email`, `gw-voice`, `svc-transcript` | Creation from email, chat, WhatsApp/social, voice, WebRTC, portal-less web form, agent, internal, integration and import; idempotency keys on every path; conversion rule engine with the per-channel default table and the configurable predicate set; conversation↔ticket and interaction↔ticket many-to-many joins; exact-match dedup; transcript, recording and summary attachment; the standing non-removable conversion rules | All three A.6 worked flows pass end to end; the duplicate-storm load test produces zero duplicates; a conversation spawning two tickets and a ticket spanning three conversations both work and report correctly | AI intelligence needs a populated multi-source corpus to classify |
| **T7 — AI intelligence** | The A.8 capability set, tiered and evaluated | T6, `svc-ai-orchestrator`, `gw-llm`, `svc-rag`, `svc-guardrail`, `svc-aiops`, pgvector | Categorisation, subcategorisation, intent, urgency, sentiment and trajectory, summarisation, knowledge recommendation with citations, semantic duplicate detection with two thresholds and a human merge gate, needs-human flagging; three-mode write handling (auto-apply / recommend / abstain); confidence with declared basis on every output; tier binding on every write; prompts registered and versioned; golden sets and eval gates per vertical and language; the AI-unavailable degradation path | Every capability has a golden set and a passing eval on at least two verticals and three languages; no AI write exceeds its declared tier; ticket creation succeeds with AI unavailable; override rate is instrumented as the drift detector | Automation composes AI outputs into actions |
| **T8 — Automation** | `svc-workflow` for the ticket domain | T7 | Trigger catalogue; condition expression model with functions and time predicates; the action catalogue; per-ticket execution lock; loop detection with static analysis at publish; action budgets with visible suppression; dry-run; versioning; staged rollout; kill switches; the 13 worked rules of A.12.6 shipped as the default pack; `akili.workflow.*` events | Every worked rule is an automated test; cyclic rule constructions halt within the depth limit; dry-run reports match actual behaviour on a held-out window; a rule can be killed in under 10 seconds; suppression is always visible on the case | Escalation is expressed as workflow plus policy |
| **T9 — Escalations** | Escalation as data, with context that travels | T8 | Escalation ladder as versioned config; automatic and manual triggers; context snapshots; escalation overlay timers; notification fan-out with dedup, rate limits and quiet-hours handling; de-escalation with hand-back; the full audit record; parent/child escalation children; typed links; unmerge; split | The "no repeated questions" assertion passes on an escalated case journey; overlay timers report separately from base timers; a compliance signal jumps directly to level 5 regardless of current level; notification volume stays within budget during a simulated breach cascade | Analytics needs escalation, merge and link events to report on |
| **T10 — Analytics** | The A.20 metric set with defensible definitions | T9, `job-ingest`, ClickHouse, `svc-analytics` | Event ingestion with late-arrival handling; slowly-changing dimensions for taxonomy and queue changes; the real-time set (created, resolved, backlog, ageing, breaches, queue health) with < 10 s freshness; the batch set including cohort metrics; explicit inclusion rules for merged, split, cancelled and anonymised tickets; metric definitions published with every report; resolution-ledger reconciliation export | Every metric in A.20 has a published definition, grain and time basis; a category rename does not alter last quarter's figures; ledger reconciliation variance is zero on a seeded dataset; real-time dashboard freshness meets the SLO | QA and WFM consume the projections |
| **T11 — QA integration** | Ticket work inside the quality loop | T10, `svc-qa` | Sampling frames from ticket metadata with AI-resolved cases sampled at a higher rate; the eight ticket-specific QA dimensions of A.18; coaching case creation from failing evaluations with restricted visibility; QA events on the timeline; the reopen-rate guardrail that automatically disables autonomous resolution for affected intents | AI/human score agreement (Cohen's κ) > 0.7 per §0.11 on the ticket scorecard; documentation-quality scoring detects a context-free escalation; the guardrail demonstrably disables an intent on a seeded reopen spike | WFM uses handling time and QA-adjusted throughput |
| **T12 — WFM integration** | Deferred work forecast as deferred work | T11, `svc-wfm` | Ticket arrival streams tagged deferred, by interval, category, channel, language, priority and organisation; deferred AHT; backlog level and ageing profile; the backlog-drain staffing model alongside Erlang C/A for real-time; shift-aware assignment suppression near shift end; schedule data feeding breach prediction; breach prediction model with calibration reporting | Deferred and real-time streams are never mixed in a forecast; forecast MAPE within the §0.11 15% target at a 4-week horizon on the deferred stream; breach-prediction Brier score and lead-time distribution reported and within band | The portal adds a customer-facing surface on a stable core |
| **T13 — Customer portal** | `web-portal` on the case model | T12, `web-portal` shell, `svc-knowledge`, `svc-notify` | Create, view, reply, upload, status, expected-response window, close, reopen, CSAT, knowledge self-service; magic link, SSO via Keycloak, existing-account federation, step-up authentication; server-side enforcement of the not-exposed list including merged-case timeline filtering by requesting identity; full localisation; notification preferences | A penetration test finds no exposure of internal notes, AI reasoning, SLA internals, other customers' data or other organisations' cases; magic links are single-use, short-TTL and rate-limited; step-up is enforced before any P3 or financial field renders; deflection is measured with the 72-hour signal, not by ticket absence | Hardening covers the full surface including the portal |
| **T14 — Production hardening** | The domain is operable, scalable and defensible | T13 | Failure-mode coverage for all 20 rows of A.22 with runbooks; load tests at V1 peak and 15× incident spike; backlog-assignment load test; archival tiers with restore and an indexed cold manifest; field-group retention execution; DSAR anonymisation and legal hold; per-tenant rate limits, budgets and noisy-neighbour dashboards; Typesense migration; materialised timeline projection; chaos tests for every degradation path; SLO alerts and error-budget policy for `svc-ticket`, `svc-sla` and `svc-workflow`; complete runbooks | Every A.22 row has a detection signal, an alert and a runbook; all SLOs in §0.11 met under load; chaos tests confirm ticket creation and agent work survive the loss of routing, AI, NATS and object storage independently; a case can be restored from the cold tier and the restoration is audited; the full smoke suite passes per §0.13 item 11 | — |

**Sprint dependency chain, stated once:** T1 → T2 → T3 → T4 → T5 → T6 → T7 → T8 → T9 → T10 → {T11, T12} → T13 → T14. T11 and T12 may run in parallel once T10 lands. Nothing in T7 onwards may begin before T4, because an AI or automation layer built on an unproven SLA clock produces confidently wrong deadlines, which is worse than no deadlines at all.

---

## Appendix A.1 — Deviations and extensions recorded against Part 0

| Item | Nature | Detail |
|---|---|---|
| Ticket event names | **Closed** | An earlier draft of Part 0 §0.7 listed non-conformant three-segment ticket event names. Part 0 v1.3 lists the conformant four-segment forms — `akili.ticket.ticket.escalated`, `akili.ticket.ticket.resolved`, `akili.ticket.ticket.merged` — which is what this annex uses. No ADR required. |
| `svc-workflow` SLO | **Gap** | §0.5 states every service has an SLO without exception; §0.11 omits `svc-workflow`. This annex assumes 99.9% availability, rule-evaluation p95 < 500 ms from trigger event, and zero silent action loss, pending confirmation in Part 0. |
| Field-group retention | **Extension** | Part 0 §0.11's retention discussion and the research finding on colliding floors imply row-level retention. This annex specifies **per-field-group** retention as the only correct resolution of the MGA Art. 19 / PCI Req. 10 / minimisation collision. |
| Unmerge | **Extension** | Not mentioned in Part 0. Specified here as a requirement, because merge is otherwise irreversible and the failure is unrecoverable. |
| Requester vs affected party | **Extension** | Part 0's customer model does not distinguish them. Required for lawful disclosure, DSAR scope and RG marker attribution. |




