# PART XI — ANALYTICS & REPORTING

**Scope.** `svc-analytics` and `job-ingest` (Part 0 §0.5, Plane 7), the ClickHouse OLAP layer (§0.3), the real-time path through `svc-realtime`, the R2 archive, the metric definition registry, the dashboard and reporting product surface, and the interaction-analytics pipeline.

**Binding inputs.** Part 0 v1.1 §0.2 (configuration over code; events for facts, APIs for questions; cost as a design constraint), §0.3 (ClickHouse self-hosted, NATS JetStream, transactional outbox, R2), §0.6 (`tenant_id` + `organization_id` on every row; the cell model), §0.7 (CloudEvents taxonomy), §0.9 (per-modality language tiers), §0.11 (`svc-analytics` real-time freshness < 10 s, historical query p95 < 3 s, 99.5% availability; `job-ingest` event→queryable p95 < 10 s, zero event loss, late arrivals to 24 h), §0.14 (Verified Resolution / Contained Resolution / Assisted Escalation). Metric definitions for ticketing extend Annex A §A.20 rather than restating it; WFM interval actuals are the contract described in Part IX §9.

---

## 11.1 Thesis and the two workloads

Analytics is where a contact-centre platform is believed or disbelieved. Every other subsystem is judged by whether it worked; analytics is judged by whether its numbers agree — with the floor supervisor's own eyes, with the customer's previous vendor, with the invoice, and with itself. A platform that routes perfectly and reports inconsistently loses the renewal, because the buyer cannot defend a number they do not understand to their own management.

There are exactly two customer-facing analytical workloads, and they have almost nothing in common.

| | **Real-time operational analytics** | **Historical analytical reporting** |
|---|---|---|
| Question form | "What is happening right now, and what will breach in the next five minutes?" | "What happened, why, and is it better or worse than before?" |
| Used to | Run the floor this minute | Manage the business, prove an SLA, price a contract, decide a headcount |
| Time horizon | Now, plus the current interval and current day | Yesterday to five years |
| Result set | Tens to low hundreds of rows | Hundreds to tens of thousands of rows, from scans of 10⁸–10¹⁰ |
| Query concurrency | High — every supervisor, every wallboard, every agent's own tile, refreshing continuously | Low — tens of concurrent analysts per cell |
| Freshness | **< 10 s** (§0.11) | Hours to T+1 is acceptable; the day's own figures are provisional and labelled |
| Latency target | Sub-second render from a pushed delta | **p95 < 3 s** (§0.11) |
| Correctness standard | Provisional, monotonic within a snapshot sequence, converging | Exact, reproducible, stable, defensible two years later |
| Cardinality | Bounded by live queues, agents and open work | Unbounded by history |
| Store | Valkey live counters + authoritative state owners (`svc-routing`, `svc-presence`) | ClickHouse facts and pre-aggregates; R2 for cold |
| Query path | Snapshot-then-delta over WebSocket via `svc-realtime` | Metric query API over pre-aggregates in `svc-analytics` |
| Caching | Compute once per tenant per second, fan out to N viewers | Pre-aggregation cascade plus a result cache keyed on definition hash |
| Failure posture | Degrade to "delayed by N s"; never blank a dashboard | Refuse rather than approximate; a missing number beats a wrong one |

**Conflating them is the classic CCaaS analytics failure**, and it presents in four recognisable shapes. First, running the wallboard off the OLTP database: it works at ten agents and takes the ACD down at five hundred, because sixty supervisors polling twelve tiles is a sustained read load on the same rows the router is writing. Second, running the wallboard off the warehouse: every five-second poll becomes a columnar scan, the cost curve goes vertical with viewer count rather than with contact volume, and freshness quietly becomes a lie because the query takes longer than the refresh interval. Third, running history off real-time counters: counters cannot be re-derived, so one late event, one duplicate delivery or one restarted process silently corrupts last month with no way to detect or repair it. Fourth — and most damaging commercially — implementing each metric where it is displayed, so that the wallboard's AHT, the monthly report's AHT and the QA scorecard's AHT are three different arithmetics over three different populations. The customer finds the discrepancy within a fortnight, and from that point every conversation is an audit rather than a renewal.

There is a third workload that is deliberately **not** analytics: metering and money. The Resolution Ledger, usage metering and rating live in `svc-billing` (§0.5) with a zero-metering-loss and 100%-reconciliation objective (§0.11); the audit log lives in `svc-audit`, append-only and tamper-evident. Analytics *reports on* both and reconciles *against* both, and is never the source of truth for either. An invoice computed from a ClickHouse aggregate is an invoice that cannot be defended when a buyer contests it, and D6 says buyers will contest it.

Six commitments follow, and they constrain everything in this part.

1. **Two paths, one semantic layer.** Different stores, different queries, different caches, different SLOs — but a single registered definition per metric, compiled to both paths.
2. **Analytics is derived, and rebuildable from first principles.** Every fact, aggregate and dashboard number must be reproducible from the event journal by a deterministic recomputation. Anything that cannot be rebuilt is not allowed to be authoritative.
3. **Freshness is a first-class, visible property.** Every number carries a freshness state. A number without a freshness state is a defect.
4. **A wrong number is worse than a missing number.** Suppress, refuse, or label — never estimate silently.
5. **No high-availability path may depend synchronously on analytics.** `svc-analytics` is a 99.5% service (§0.11); `svc-routing` is 99.99% and `gw-voice` is 99.99%. No routing, pacing, offer or media decision may block on an analytics read. `svc-wfm` (99.5%) may read it, and does so behind a freshness watermark with an explicit stale state (Part IX §9.13).
6. **The historical path never reads event grain for a user-facing query.** It reads pre-aggregates. Event grain exists for drill-through, rebuild and forensic work, all of which are governed.

---

## 11.2 Architecture

### 11.2.1 The path

```
 producer service (37 of them)
   state change  ─▶  outbox_event (same Postgres txn)  ─▶  publisher worker
                                                              │
                                            NATS JetStream (per-cell, subject = event type)
                                                              │
                        ┌─────────────────────────────────────┼──────────────────────────────┐
                        │                                     │                              │
                 svc-realtime                             job-ingest                    job-ingest
              (live counters, Valkey)              (fact loader, batched)          (raw journal writer)
                        │                                     │                              │
             WebSocket fan-out                          ClickHouse                    Cloudflare R2
        web-supervisor / web-agent            facts ─▶ MV cascade ─▶ interval          append-only
        wallboards, live tiles                 ─▶ daily ─▶ monthly rollups            event journal
                        │                                     │                       (replay source)
                        └──────────────┬──────────────────────┘                              │
                                       │                                                     │
                                 svc-analytics ◀────────────── replay / backfill ─────────────┘
                       metric registry · query engine · report builder
                       exports · schedules · thresholds · embed tokens
                                       │
                    web-supervisor · web-admin · web-agent · web-portal · embedded client views
                    svc-wfm (interval actuals) · svc-qa · svc-knowledge · svc-integration
```

Producers never write to ClickHouse. `job-ingest` never calls another service's database. Emission is guaranteed by the transactional outbox (§0.3), so a fact that changed state in Postgres is a fact that will eventually reach analytics — the outbox is what makes the zero-event-loss objective in §0.11 achievable rather than aspirational.

### 11.2.2 `job-ingest`: consume, validate, enrich, batch, load

One durable JetStream pull consumer per event domain (§0.7 canonical domains), with a consumer group per fact-table family so a slow table cannot block a fast one. Per message: decode the CloudEvents envelope; validate against the `dataschema` URI from `packages/contracts`; extract `tenantid`, `organizationid`, `traceid`, `schemaversion`, `jurisdiction`; resolve dimension surrogate keys against a local snapshot of the dimension tables (kept warm in Valkey and NATS KV, refreshed on `svc-config` and `svc-identity` change events); map to one or more target fact rows; append to the in-memory batch for that table.

Enrichment is strictly **key resolution and denormalisation**, never inference. `job-ingest` may look up the surrogate key of the queue an event names; it may not decide what the event meant.

### 11.2.3 Batching, async inserts and the freshness budget

ClickHouse punishes small frequent inserts: each insert creates a part, parts must merge, and unmerged part counts throttle and then reject inserts. The loader therefore flushes a batch when the **first** of these is true: 1 s of linger, 100,000 rows, or 32 MB. High-volume tables use explicit client-side batching with synchronous insert acknowledgement, because we want back-pressure and an ack we can rely on before advancing the JetStream consumer. The long tail of low-volume tables uses server-side asynchronous inserts with wait-for-flush semantics, which gives the same durability guarantee without a thousand tiny client batches.

| Stage | p95 budget |
|---|---|
| Producer commit → outbox publisher → JetStream accept | 1,000 ms |
| JetStream delivery to consumer | 50 ms |
| Decode, validate, enrich, map | 200 ms |
| Batch linger | 1,000 ms |
| ClickHouse insert and part visibility | 500 ms |
| Materialised-view cascade to interval grain | 500 ms |
| Query, serialise, render | 1,500 ms |
| **End to end** | **≈ 4,750 ms against a < 10 s SLO** |

Roughly 5 s of headroom, which is the right amount: it absorbs a merge pause or a burst without breaching, and it does not tempt anyone into a design that needs all 10 s. Note that §0.11 states `job-ingest` event→queryable p95 < 10 s *and* `svc-analytics` dashboard freshness < 10 s; these compose serially, so the ingest budget is operated at **6 s** internally and the two SLOs are alerted separately (see §11.13 and the reply note on Part 0).

**What breaks the freshness SLO**, in observed order of likelihood:

| Cause | Mechanism | Mitigation |
|---|---|---|
| Producer burst | A dialler campaign or a carrier reconnection storm produces 20× normal event rate; consumer lag grows | Horizontal scale on lag; per-domain consumers so voice bursts do not delay ticket freshness |
| Merge pressure / too many parts | Over-frequent flushes, or too many partitions touched per insert | Linger floor; partition by day not hour on hot tables; never insert across many partitions in one batch |
| Deep MV cascade | Insert-time work multiplies; a three-hop cascade with a heavy aggregate state doubles insert latency | Cascade depth capped at three; MV count per hot fact capped at six; no joins in an MV |
| Schema-invalid event storm | A producer ships a contract violation; every message dead-letters and retries | Dead-letter immediately, alert on DLQ depth > 0 for 5 min, never retry-loop a schema failure |
| Late dimension | Event references a queue created milliseconds earlier and not yet projected | Inferred placeholder dimension row, reconciliation pass corrects; **never block ingestion on a dimension miss** |
| ClickHouse unavailable or slow | Inserts fail or throttle | Stop acking; lag grows; freshness state degrades truthfully; zero loss |
| Cross-cell | — | Cannot occur: analytics is in-cell by construction (§0.6). There is no cross-jurisdiction ingestion path |

### 11.2.4 Back-pressure

Back-pressure is expressed as consumer lag, never as loss. When ClickHouse degrades, `job-ingest` stops acknowledging, JetStream retains, lag grows, the freshness watermark moves backwards, and dashboards render **Delayed** with the actual lag in seconds. Analytics streams are configured with 72 hours of JetStream retention, which is the operational recovery window; the R2 journal is the unbounded one. Two rules: `job-ingest` must never drop an event to protect its own latency, and it must never apply pressure back to a producer — a producer blocked on analytics would convert a 99.5% dependency into a 99.99% path, violating commitment 5.

### 11.2.5 Idempotency and deduplication

Every consumer is idempotent on the CloudEvents `id` (ULID), per §0.7. Two layers, because one is not enough:

1. **Ingest-side short-circuit.** A rolling Valkey set of seen event ids with a 24-hour TTL absorbs the overwhelmingly common case: at-least-once redelivery and operator-triggered replay inside the window.
2. **Store-side convergence.** Event-grain fact tables use a replacing engine with the event id in the sort key, so duplicates collapse on merge. Revisioned facts (see below) use a monotonic `revision` as the version column.

Store-side dedup is *eventual*. The consequence is a hard rule: **no product query reads a raw event-grain fact table directly.** Product queries read pre-aggregates built by materialised views that are themselves keyed to be dedup-safe, or dedup-aware views. A query that would double-count an un-merged duplicate is a correctness bug even if it is fast.

Duplicate rate is monitored per producer. A spike means a producer is replaying, and that is worth knowing before the numbers move.

### 11.2.6 Late arrivals, out-of-order events and revisioned facts

Every fact row carries two timestamps: **`event_time`** (the CloudEvents `time`, in UTC — the business truth) and **`ingest_time`** (when `job-ingest` wrote it). Partitioning, ordering and every aggregate key on `event_time`. `ingest_time` exists to measure ourselves and to find late arrivals.

Arrival order is never trusted. Interaction-level facts are produced by a **deterministic fold over the event set**, not by incremental mutation:

- A terminal event (`akili.conversation.conversation.closed`, `akili.voice.call.ended`) schedules an assembly task after a short settle delay.
- Assembly reads every event for that interaction, computes one immutable `fact_interaction` row with `revision = 1`, and writes it.
- Any later event for the interaction within 24 h triggers reassembly, producing `revision = n+1`. The replacing engine keeps the maximum revision; downstream aggregates recompute for the affected partition.
- Because assembly is a pure function of the event set, replaying the same events in any order yields the same row. This is the property that makes rebuild credible, and it is tested directly (§11.15).

| Arrival | Treatment |
|---|---|
| ≤ 24 h late (the §0.11 window) | Lands in its true `event_time` partition; affected interval, daily and monthly aggregates are re-derived; no marker on the report |
| > 24 h late | Accepted into the fact table, flagged `late_beyond_window`, counted in a data-quality metric, and **excluded from automatic re-aggregation**. Correcting the published period requires an explicit, audited restatement (§11.3.4) |
| Out of order within the window | Absorbed by the fold; no special handling needed |
| Duplicate | Absorbed by dedup; counted |
| Schema-invalid | Dead-lettered with the raw payload retained; alerted; never inferred |

The 24-hour boundary is a product promise, not an implementation detail: inside it, numbers self-heal; outside it, numbers change only when someone decides they should and a restatement record says so.

### 11.2.7 Replay and backfill

Three distinct operations, deliberately not conflated:

| Operation | Source | Use | Governance |
|---|---|---|---|
| **Replay** | JetStream by stream sequence or time, within retention | Recover from a loader bug or an outage inside 72 h | Tenant-scoped, rate-limited, audited |
| **Journal replay** | The R2 append-only event journal, written by `job-ingest` independently of ClickHouse | Rebuild a fact table after a schema fix, a mapping bug, or storage loss beyond JetStream retention | Audited; writes to a shadow table and swaps atomically |
| **Derived rebuild** | Existing fact tables | Recompute aggregates after a materialised-view fix or a metric major version | Audited; does not re-ingest |

Every rebuild writes to a shadow table and swaps by atomic rename, so a partially rebuilt table is never queryable. Rebuilds are tenant-scoped and admitted through the same query-governance quota as exports, so a rebuild cannot starve live dashboards. Every rebuild that changes a number for a period the tenant has already seen emits a restatement record and marks affected saved views and prior exports as superseded. Rebuild is a customer-visible event because its output is a customer-visible number.

The R2 journal is written on the ingest path, not derived from ClickHouse, precisely so that a ClickHouse-side error cannot destroy the ability to recover from it. It is stored partitioned by date and tenant, in a columnar file format, and integrity-verified on a schedule (§11.13). Zero egress on R2 (§0.3) is what makes routine verification and full rebuild affordable.

### 11.2.8 Schema evolution

Event schemas are additive-only within a major version (§0.7). The fact schema follows the same discipline:

| Change | Handling |
|---|---|
| New event field | New nullable column with a documented default; populated forward only. **Never backfilled by inference** — a null means "not recorded", which is information |
| Renamed field | New column; both written during the parallel-run period; the old column retained until its retention class expires |
| Type change | New column; the old column frozen; any metric reading it takes a **major** version bump |
| Removed field | Column retained until retention expiry; metrics depending on it are deprecated with an effective date |
| New event type | New fact table or new discriminated rows; registered before the producer ships (contract-first, §0.2.2) |
| Unknown field on a known type | Captured in a bounded `raw_extra` map column so nothing is lost while the contract catches up; a non-empty `raw_extra` rate above a threshold alerts |

Every fact row stores `schemaversion`. A metric definition declares which schema versions can answer it, so a query over a range that predates a field returns a **partial** state naming the gap rather than a number computed over an inconsistent population. This is the difference between "we started measuring hold time in March" and "hold time collapsed in February".

---

## 11.3 The semantic layer — the metric definition registry

This is the most important design decision in this part, and the one with the largest commercial consequence.

### 11.3.1 Why it exists

Without a central registry, AHT means three things in three dashboards. Concretely, the divergences are always the same handful: does AHT include after-call work; does it include hold; does it include transferred-away time; is it the mean over interactions or over agent-handled segments; is a chat handled concurrently with two others counted at wall-clock or at attributed time; does an abandoned-after-answer call count; is the denominator interactions or agent-touches. Six binary choices produce sixty-four defensible numbers, and a platform that lets each surface pick will ship at least three of them.

The failure is not technical. It is that the buyer catches it, and once caught, three things follow: every number in the product is re-litigated, the operational decisions taken on those numbers are questioned retroactively, and — in a gamified BPO where scores drive bonuses (Part X §B) — the discrepancy becomes an argument about pay. Metrics also feed the resolution ledger conversation (D6), WFM forecast accuracy (Part IX), QA scoring and routing priority. An ambiguous definition is therefore not a reporting nuisance; it is a dispute generator wired into billing, staffing and remuneration.

So: **every KPI is defined exactly once, in `svc-analytics`, as versioned configuration (§0.2 principle 1), and every surface compiles from that definition.** Dashboards, the report builder, exports, the metric API, webhooks, threshold alerts, QA scorecard measures, WFM inputs and gamification rules all reference `metric_key@version`. A dashboard tile containing its own arithmetic is a defect, not a shortcut.

### 11.3.2 What a definition contains

| Field | Content and why it is mandatory |
|---|---|
| `metric_key` | Stable machine identifier; never reused, never renamed |
| `display_name` | Per-locale label |
| `business_definition` | Plain-language sentence, shown in the UI on every tile and in every export manifest. If it cannot be written in one sentence a supervisor understands, the metric is not ready |
| `computational_definition` | Precise prose formula naming source facts, fields, populations and arithmetic |
| `kind` | count · ratio · duration · rate · score · distribution · index |
| `unit` / `format` | Seconds, percent, currency (with the tenant's currency), count; display precision |
| `atomic_grain` | The fact grain it is computed at (e.g. one interaction, one work item, one agent-interval) |
| `allowed_grains` | Which dimensional roll-ups are legal, and which are explicitly illegal with a stated reason |
| `numerator_semantics` | Population, qualifying predicate, and what is deliberately excluded |
| `denominator_semantics` | Same, plus the exclusion rationale. For every ratio, both are separately queryable |
| `filters` | Mandatory filters (never removable), default filters (removable, shown), and forbidden filters |
| `time_basis` | `event_time` · `arrival_time` · `business_date` · `completion_cohort` — see §11.3.3 |
| `timezone_binding` | The reporting timezone source: tenant, organisation, queue, or site |
| `calendar_binding` | Business-calendar version for business-hours arithmetic |
| `null_policy` | What "no data" renders as, and how nulls in inputs propagate |
| `zero_denominator_policy` | Always "no value", never zero |
| `minimum_support` | Denominator floor below which the value is suppressed with a reason code |
| `outlier_policy` | Caps, winsorisation, or none — declared, never implicit |
| `inclusion_rules` | Merged, split, cancelled, spam, test, internal and anonymised entities: in or out, and why |
| `dedup_rule` | How the same underlying reality counted twice is prevented (transfers, reopens, revisions) |
| `owning_service` | Which service owns the source facts |
| `source_facts` | Fact tables and columns; enables blast-radius computation |
| `required_dimensions` | Dimensions that must be present for the metric to be computable |
| `availability` | Real-time · near-real-time · batch, and the provisional window |
| `benchmark` | Industry benchmark with citation, plus the tenant's target band |
| `direction` | Higher-is-better, lower-is-better, or band-optimal (occupancy is band-optimal — this matters) |
| `guardrail_pairing` | The metric it must never be displayed without (automation rate with CSAT and reopen rate; occupancy with attrition; AHT with FCR) |
| `version`, `status`, `effective_from`, `effective_to` | Lifecycle |
| `change_class`, `changelog`, `owner`, `approvals` | Governance |
| `definition_hash` | Content hash, stamped on every stored aggregate, cached result and export |

`guardrail_pairing` is not decoration. A registry that lets a tenant put automation rate on a wallboard alone will produce an operation that automates the wrong contacts, and Part X §B.18's anti-gaming argument applies identically to dashboards.

### 11.3.3 The semantic decisions, made once

**Time basis.** Four named bases, and every metric declares one.

| Basis | Meaning | Used for |
|---|---|---|
| `event_time` | When the fact occurred, in UTC, bucketed in the reporting timezone | Almost everything: volumes, handling, service level |
| `arrival_time` | When the platform learned of it | Data-quality metrics only, never a business metric |
| `business_date` | The business day per the bound calendar, which is not a 24-hour window and not a timezone offset | Daily reporting, SLA days, shift attribution |
| `completion_cohort` | Numerator and denominator drawn from the same cohort keyed on a completion event, not on the observation window | Reopen rate (cohort on resolution date), FCR, repeat contact, deflection |

The cohort rule is the one most often got wrong: a reopen rate computed as "reopens this month ÷ resolutions this month" mixes two populations and moves for reasons unrelated to quality. Annex A §A.20 already specifies cohort matching on resolution date; the registry enforces it for every cohort metric.

**Timezone and DST.** All facts store UTC instants. Every report resolves through a `reporting_timezone` and a business-calendar version bound at the **organisation** level, not the tenant level — because a BPO in Johannesburg reporting to a UK client has one floor and two calendars, and the UK client's SLA day shifts twice a year while the floor's does not. Consequences, stated so they are not rediscovered in production:

- Interval buckets are local wall-clock 15-minute buckets derived from the UTC instant. A spring-forward day has **92** intervals; a fall-back day has **100**, with the repeated local hour disambiguated by UTC offset. Neither is an error, and neither is allowed to produce a missing or duplicated bucket.
- A business day is defined by the calendar version, so a day may be 23 or 25 hours long, and per-day means must divide by realised interval count, not by 96.
- Scheduled reports fire on local wall-clock time with an explicit rule for the non-existent and the repeated hour: the non-existent hour fires at the next valid instant, the repeated hour fires once, on the first occurrence.
- Cross-timezone roll-ups within a tenant are computed in each organisation's own calendar and are labelled as mixed-calendar aggregates.

**Null versus zero.** A metric with no qualifying denominator returns **no value** and renders as "—". Zero is a measurement; blank is an absence; conflating them is how a dashboard reports 0% abandonment on a queue that took no calls and a supervisor concludes the queue is healthy. Ratios with a denominator below `minimum_support` are suppressed with a reason code, so a 100% FCR on one contact never appears in a league table or a gamification leaderboard.

**Durations.** Every duration declares calendar or business hours, its pause semantics, and its cap. Percentiles are preferred to means for anything a customer experiences (wait, first response, resolution); where a mean is shown it is always shown with its count and, for skewed distributions, its P90. Percentile aggregates are computed from mergeable quantile sketches, and the registry declares the error bound — approximation is acceptable **only** where declared.

**Denominator honesty.** Every containment, automation and deflection metric excludes ineligible contacts, and the eligibility predicate is itself a registered, versioned definition with its own business definition. A containment rate whose denominator is "all contacts" is a marketing number; one whose denominator is "contacts on intents the configured AI agent is entitled to attempt, in a language at tier T1 or T2 for the channel modality (§0.9), inside business-hour policy" is a number a buyer can act on.

### 11.3.4 Versioning, and what happens to history

Definitions are semantically versioned. The change class is computed from the diff, not asserted by the author:

| Class | Examples | Effect on history |
|---|---|---|
| **Patch** | Business-definition wording, added locale, added benchmark citation | None. Identical numbers |
| **Minor** | New optional filter, newly permitted dimension, tightened `minimum_support`, added guardrail pairing | History unchanged and comparable |
| **Major** | Numerator, denominator, time basis, exclusion set, dedup rule, calendar binding, or unit changes | History is **not** comparable. A version boundary is drawn |

The governing rule is: **numbers are never silently restated.** Mechanically:

1. Every stored aggregate row, cached result and export carries `metric_key`, `metric_version` and `definition_hash`.
2. A major version has an `effective_from`. Periods before it continue to resolve to the prior version; the platform can compute both on demand, because both definitions are still in the registry and the facts are unchanged.
3. A trend crossing a boundary renders a **visible break** with both series and an annotation naming the change — not a spliced line. Splicing two definitions into one line is the single most common way an analytics product tells a lie without anyone deciding to.
4. A tenant may request **recompute-history** to a new definition. It is explicit, audited (`svc-audit`), produces a restatement record with before/after aggregate values, and marks affected saved views, schedules and previous exports as superseded. The customer is notified, because they may have already sent the old number to their own board.
5. Scheduled reports **pin** a version. A pinned report never changes under a customer's feet; a pin two majors behind raises a deprecation warning with a migration diff.
6. Definitions used in contractual SLA reporting or in billing-adjacent reporting are **frozen for the contract term**, per organisation, and can change only by an amendment with an effective date. This is what makes the SLA report defensible two years later, which Annex A §A.19 also requires of the SLA timer record.

**Blast radius before publication.** The registry stores lineage, so publishing a version computes what it touches: dashboards, tiles, saved views, schedules, thresholds, QA scorecard measures, WFM inputs, gamification rules, external API consumers and embedded client views, per organisation. Publication is blocked until the blast radius is acknowledged. A metric with no fixture tests (§11.15) cannot be published at all.

**Tenant-authored metrics (V2).** Tenants may define *derived* metrics — arithmetic over registered primitives, with the full field discipline including a business definition and fixtures. They may not define primitives, because a primitive requires a fact, and a fact requires a contract. This keeps the customisation surface closed under correctness: everything a tenant can build is composed of things that are already reconciled.

---

## 11.4 The metric catalogue

Grain notation: **X** interaction · **T** ticket · **W** work item · **A** agent · **Q** queue · **C** channel · **L** language · **K** intent/category · **O** organisation · **U** customer · **S** session · **M** AI agent + prompt version · **I** 15-minute interval · **D** business day. "RT" = available on the real-time path with the < 10 s freshness SLO; "NRT" = near-real-time, under one minute; "B" = batch, with today's value provisional and labelled.

Benchmarks are the 2026 figures from the market research (§5.2 unless noted). Where no defensible 2026 benchmark exists the cell says so; borrowing a number would violate §11.1 commitment 4.

### 11.4.A Volume and demand

| Metric | Definition | Grain | Path | 2026 benchmark |
|---|---|---|---|---|
| Contacts offered | Count of work items entering a queue with `enqueued_at` in the interval, including those subsequently abandoned or overflowed; one count per work item, not per offer to an agent | W → I × Q × C × L × O | RT | — |
| Contacts handled | Count of work items reaching an agent-accepted or AI-accepted state; a work item handled by two agents in sequence counts once, with the transfer counted separately | W → I × Q × A × C | RT | — |
| Contacts abandoned | Count of work items terminated by the customer before acceptance; reported with and without short abandons | W → I × Q × C | RT | Abandonment 2–5% healthy, > 8% alert |
| Short abandons | Abandons within the configured short-abandon threshold (default 10 s), excluded from the headline abandonment ratio but always reported alongside it | W → I × Q | RT | — |
| Contacts deflected | Self-service sessions ending with no work item created and no contact from the same customer on the same intent within 72 h | S → D × K × C | B (72 h window) | — |
| Contact rate | Interactions per customer per period, and cases per customer per period | U → D, month | B | — |
| Repeat contact rate | Share of resolved contacts followed by a further contact from the same customer on the same intent within 7 days, cohorted on resolution date | U × K → D | B | — |
| Arrival concentration | Peak interval volume ÷ mean interval volume within the business day | Q → D | B | — |
| Inflow/outflow ratio | Contacts offered ÷ contacts resolved in the same window; sustained > 1 predicts backlog growth | Q → D | NRT | — |
| Code-switch density | Share of voice/chat interactions with segments in two or more languages, and mean switches per interaction | X → L × Q | B | — |
| Channel-shift rate | Share of customer journeys touching two or more channels for the same intent within 24 h | U × K → D | B | — |

### 11.4.B Handling

| Metric | Definition | Grain | Path | 2026 benchmark |
|---|---|---|---|---|
| **AHT** | Mean of (talk + hold + after-call work) over handled interactions, calendar seconds, per handling agent segment aggregated to the interaction; excludes queue wait, excludes time after transfer-away; capped at the policy maximum with the cap declared | X → I × Q × A × C × K | NRT | **Voice 4–7 min** general enquiries |
| Talk time | Connected media seconds with the agent present and not on hold | X → A × Q | NRT | — |
| Hold time / hold count | Total hold seconds and number of hold episodes; hold share = hold ÷ (talk + hold) | X → A × Q | NRT | — |
| ACW (wrap) | Seconds in the wrapping state attributable to the interaction, bounded by the configured wrap cap; over-cap wrap is reported separately as a compliance signal | X → A | NRT | — |
| AHT decomposition | Talk, hold and ACW as shares of AHT — always reported together, never AHT alone | X → Q × A | NRT | — |
| Digital handle time | Wall-clock seconds from first agent touch to last, per interaction | X → A × C | B | — |
| Digital attributed time | Handle time apportioned across concurrently handled interactions by `concurrency_cost` (§0.8), so the sum over an agent's interactions equals their occupied time | X → A | B | — |
| Transfer rate | Interactions with one or more transfers ÷ interactions handled; re-transfer rate is the share with two or more | X → Q × A | NRT | — |
| Touch count | Mean and P90 human touches per resolution; one-touch rate is the share with exactly one | T, X → K × A | B | — |
| AI-assist AHT delta | Matched-cohort difference in AHT between assisted and unassisted handling on the same intent, queue and language (Part VIII §8) | X → K × Q × L | B | **AI-assisted interactions 20–35% lower AHT** |
| Wrap compliance | Share of interactions where ACW ended within the configured cap without supervisor override | A → D | B | — |

### 11.4.C Service

| Metric | Definition | Grain | Path | 2026 benchmark |
|---|---|---|---|---|
| **Service level** | Share of contacts answered within the target seconds, per queue per interval, on the bound business calendar; the abandon treatment (excluded, counted as failures, or counted as failures only beyond the short-abandon threshold) is a declared parameter of the definition and printed on the report | W → I × Q × C × O | RT | No single defensible 2026 figure; commonly 80/20 |
| **ASA** | Mean seconds from enqueue to acceptance over answered contacts only; reported with P90 because the mean hides the tail | W → I × Q | RT | **Global average 28 seconds** |
| **Abandonment rate** | Abandoned ÷ offered, headline figure excluding short abandons, with the inclusive figure adjacent | W → I × Q × C | RT | **2–5% healthy; > 8% alert** |
| Abandon wait distribution | Distribution of wait seconds at abandonment, bucketed; the input to Erlang A patience estimation (Part IX) | W → Q × I | B | — |
| Longest wait (current) | Age of the oldest unaccepted work item in the queue, now | Q → live | RT | — |
| Longest wait (interval) | Maximum realised wait among contacts accepted or abandoned in the interval | Q → I | RT | — |
| Queue depth | Count of unaccepted work items at the interval boundary, by priority band | Q → I snapshot | RT | — |
| **EWT accuracy** | Mean absolute error between the EWT quoted to a customer and their realised wait, and the share of quotes within ±25%; measured per queue per method (§11.6.4) | Q → D | B | — |
| First response time | Digital: business minutes from inbound to first substantive agent or AI response; automated acknowledgements never qualify | X, T → Q × C | NRT | — |
| Answer rate | Answered ÷ offered on the voice path, including carrier-side failures reported separately | Q → I | RT | Call failure rate < 0.5% (§0.11) |
| Callback fulfilment | Callbacks offered, accepted, attempted, connected, and mean delay from promise to connection | Q → D | NRT | — |
| SLA achievement / breach | Per Annex A §A.20: timers stopped within target ÷ timers stopped, per timer type, never blended; breaches are timers whose deadline passed while running | timer → Q × K × priority × O | NRT / RT | — |
| Predicted breach | Open timers with breach probability above the alerting band (`svc-sla`) | timer → live | RT | — |

### 11.4.D Resolution

| Metric | Definition | Grain | Path | 2026 benchmark |
|---|---|---|---|---|
| **FCR** | Share of contacts resolved without a further contact from the same customer on the same intent within the configured window (default 7 days), cohorted on resolution date. Three measurement methods exist — no-repeat-contact, customer-confirmed at survey, and agent-disposition — and the registry names which one the tenant uses; they are not interchangeable and must never be compared | X, T → K × A × Q × L | B | **70–85% industry target; > 85% for AI-augmented on eligible tickets** |
| Resolution rate | Resolved ÷ created within the period, cohorted on creation date | T → K × Q | B | — |
| Reopen rate | Tickets reopened within the window ÷ tickets resolved in the window, cohorted on resolution date; reported per resolution mode (human, Verified, Contained) | T → A × K × mode | B | — |
| Escalation rate | Contacts reaching escalation level ≥ 1 ÷ contacts created | T, X → A × Q × K | B (RT counts) | — |
| Resolution time | Business minutes from creation to resolution, pauses excluded, reported as median and P90, alongside customer waiting time in calendar hours | T → K × Q | B | — |
| Backlog and ageing | Open items at the interval boundary, bucketed < 4 h, 4–24 h, 1–3 d, 3–7 d, 7–30 d, > 30 d | T → I snapshot | RT | — |
| One-and-done | Share resolved with touch count 1 and no reopen inside the window | T → A × K | B | — |

### 11.4.E Quality and experience

| Metric | Definition | Grain | Path | 2026 benchmark |
|---|---|---|---|---|
| **CSAT** | Mean of responses on the tenant's scale, normalised to percent-satisfied for benchmarking; always reported with response rate and with the resolution mode split | X, T → A × K × mode × L | NRT on submission, B aggregation | **85%+ target** |
| Survey response rate | Responses ÷ surveys delivered; a CSAT figure is never shown without it | X → C × L | B | — |
| NPS | Promoters minus detractors as a percentage of respondents, on an 11-point scale, per survey wave; never mixed with CSAT into a composite | U → wave × O | B | — |
| CES | Mean effort score on the tenant's scale, for transactional surveys | X → K | B | — |
| QA score | Weighted scorecard score from `svc-qa`, per scorecard version, human-authoritative and AI-advisory reported separately and never averaged together (Part X §A.5) | X → A × scorecard version | B | — |
| Compliance score | Share of mandatory compliance checks passed, per obligation class; failures are reported as counts, never diluted into a percentage alone | X → A × obligation | NRT | — |
| Sentiment | Customer sentiment at start, at end, and the trajectory delta; trajectory is the actionable figure, level is not | X → Q × K × L | B (live signals via `svc-agent-assist`) | — |
| Complaint rate | Interactions carrying a complaint or regulator-mention marker ÷ interactions | X → K × O | B | — |
| **AI vs human CSAT** | The same CSAT definition, split by resolution mode, on matched intents | X → K × mode | B | **AI 4.10/5 vs human 4.30/5** (indicative third-party figure; the platform's own matched-cohort measurement supersedes it per tenant) |

### 11.4.F Agent

| Metric | Definition | Grain | Path | 2026 benchmark |
|---|---|---|---|---|
| **Occupancy** | Productive seconds ÷ (productive + idle-but-available) seconds while logged in, excluding breaks, training, meetings and other non-productive scheduled states; the state set counted as productive is a declared parameter. Band-optimal, not higher-is-better | A → I × Q × D | NRT | **Target 78%**; healthy 75–82%, broad 75–85%; **above 85% reliably triggers CSAT decline and an attrition spike within 90 days**; below 70% signals wasted capacity; teams targeting 78% retain agents roughly **20% longer** than those targeting 85% |
| Utilisation | Productive seconds ÷ paid seconds. Distinct from occupancy: occupancy asks how busy an available agent was, utilisation asks how much of the paid hour was productive | A → D | B | — |
| Adherence | Adherent seconds ÷ scheduled seconds, where adherent means the agent's dominant state matched the scheduled activity within tolerance (Part IX) | A → I × D | NRT | Commonly quoted 85–92%; **not a defensible 2026 benchmark figure** and shipped without one |
| Conformance | Total worked seconds ÷ total scheduled seconds, indifferent to when they were worked. Reported with adherence, because high conformance with low adherence is a scheduling problem, not a discipline problem | A → D | B | — |
| **Shrinkage** | Paid seconds unavailable for contact handling ÷ paid seconds, split into external (holiday, sickness, public holidays, paid breaks, absence, lateness) and internal (meetings, coaching, training, one-to-ones, system downtime, interdepartmental assistance) | A, team → D, week | B | **30–35% of paid time**; Dimension Data average **35%**; platform default **32.5%** (Part IX) |
| Productivity | Contacts handled per productive hour, always reported with FCR and QA score to prevent the volume-only reading | A → D × K | B | — |
| Attrition | Leavers in the period ÷ mean headcount, annualised; reported with first-90-day attrition separately because the drivers differ | team → month | B | African BPO context: 30%+ annual attrition (Part 0 §0.2.7) |
| Absence rate | Unplanned absent scheduled seconds ÷ scheduled seconds | A → week | B | — |
| State-time distribution | Share of logged-in time by state and sub-state; the contiguity guarantee from `svc-presence` (§0.11) means these sum to logged-in time exactly | A → D | RT (live), B | — |
| Coaching hours | Coaching seconds delivered per agent per period, from `svc-qa` plans | A → month | B | — |

### 11.4.G AI

| Metric | Definition | Grain | Path | 2026 benchmark |
|---|---|---|---|---|
| Automation-eligible share | Contacts on intents the configured AI agent is entitled to attempt, in a language at tier T1 or T2 for the channel modality (§0.9), within policy — the denominator for every automation metric | X → K × L × C | B | — |
| **Containment rate** | Contacts handled end to end with no human involvement ÷ automation-eligible contacts. Contained Resolutions are **not billed** (§0.14) and containment is never presented as the resolution rate | X → K × C × L × M | B (provisional RT, labelled) | — |
| **Verified resolution rate** | Verified Resolutions — AI-completed, passed post-hoc verification, not escalated (§0.14) — ÷ automation-eligible contacts. This is the billable population and reconciles to the Resolution Ledger with zero tolerance | X → K × M × O | B | Market outcome prices for context: Intercom $0.99, HubSpot ~$0.45 effective, Lorikeet $0.80–1.50, Sierra ~$1.50, Crescendo $2.99; AKILI targets **$0.10–$0.35** (D6) |
| **Assisted escalation rate** | Assisted Escalations — AI gathered context then handed to a human, **not billed** — ÷ contacts with AI involvement | X → K × M | B | — |
| Resolution mode mix | Verified / Contained / Assisted / human-only as shares of eligible contacts, always shown together. Showing one alone is prohibited by the guardrail pairing | X → K × C | B | — |
| AI confidence distribution | Distribution of turn-level confidence with its declared basis (§0.10.3), by decile | turn → M × K × L | B | — |
| Confidence calibration error | Mean absolute difference between mean predicted confidence and observed correctness within each confidence decile. A confident-and-wrong model is worse than an unconfident one, and only this metric shows it | M → week | B | — |
| Escalation reason distribution | Share of handovers by reason: explicit customer request (always honoured, §0.10.6), low confidence, compliance interrupt, tool failure, tier T3/T4 policy, loop detection, sentiment | X → M × K × L | B | — |
| **Hallucination rate** | Eval-suite measure per §0.11: share of responses containing an unsupported factual claim. In production, the proxy is the share of turns where a post-hoc entailment check against cited sources fails | M → release, week | B | **< 2% on the eval suite** (§0.11) |
| Guardrail trigger rate | `svc-guardrail` interventions ÷ turns, by class (PII/PAN, prompt injection, output policy, toxicity, compliance signal), with the false-positive rate from sampled review | turn → class × L | NRT | Detection recall > 99.5% PII/PAN, > 98% compliance signal (§0.11) |
| Tool-call success rate | Successful typed tool calls ÷ attempts, by tool and risk tier (§0.10.5), with latency P95 and error-class breakdown | call → tool × tier | NRT | — |
| Disclosure coverage | AI-led conversations with a logged disclosure record ÷ AI-led conversations. Target is **100%**; anything else is a P1 and a regulatory exposure under EU AI Act Art. 50 (live 2 Aug 2026, penalties to €15m/3% turnover) | X → C × L × O | RT | **100%** (§0.11, §0.10.1) |
| T4 attempt rate | AI resolution attempts on a conversation whose effective tier for its modality is T4. **Target zero**; a non-zero value is a defect, not a degradation (§0.9) | X → L × C | RT | **0** |
| **Cost per AI interaction** | Fully loaded inference, speech and platform cost per AI-handled interaction, from the cost spine | X → K × M | B | Self-service **$1.84** vs assisted **$13.50** per contact |
| Cost per verified resolution | Cost per AI interaction ÷ verified resolution rate; the number that decides whether the $0.10–$0.35 price band holds | K → month | B | — |
| Handover quality | Post-handover human AHT on assisted contacts versus AHT on comparable cold contacts. A negative delta means the AI is adding work, not removing it | X → K × Q | B | — |

### 11.4.H Ticket

Canonical definitions are in Annex A §A.20 and are registered here unchanged; the registry is the single implementation. Summarised for completeness: tickets created, resolved, closed; backlog and ageing buckets; first response time; resolution time; SLA achievement and breach per timer type; predicted breaches; paused fraction; reopen rate; escalation rate; transfer rate; touch count and one-touch rate; deferred handling time; cost per ticket; workload equity; root-cause distribution; knowledge effectiveness; resolution-ledger reconciliation variance (target **0**). Cost per ticket is defined as loaded agent minutes at the tenant's rate, plus AI inference cost, plus telephony cost, plus platform allocation, all attributed to the case from the cost spine (§11.5).

### 11.4.I Channel

| Metric | Definition | Grain | Path | Benchmark |
|---|---|---|---|---|
| Channel mix | Share of contacts by channel, and by `work_item.type` (§0.8) so USSD is visible separately from social message | X → C × D | RT | — |
| Containment by channel | Containment rate restricted to each channel; digital and voice are not comparable and are never blended | X → C | B | — |
| Cost per contact by channel | Fully loaded cost per contact, per channel, from the cost spine | X → C | B | Amazon Connect reference rates: voice $0.038/min, chat $0.010/msg, SMS $0.014/msg, email $0.080/email |
| Degradation rate | Share of outbound rich messages downgraded to a fallback rendering, per channel (Part VII §7) — a rising rate on a growing channel is a connector roadmap signal | message → C | B | — |
| Delivery, read and response rates | Outbound message delivery, read and reply rates where the channel reports them | message → C × template | NRT | — |
| Widget session abandonment | Widget sessions ending before a first agent or AI response | S → D | B | — |
| USSD session timeout rate | USSD sessions terminated by network timeout before resolution — the metric that justifies `concurrency_cost` 1.0 for USSD (§0.8) | S → D × Q | RT | — |
| Template rejection rate | Share of WhatsApp/RCS template sends rejected by the provider or blocked by the policy guard | message → template | NRT | — |
| Email thread health | Share of inbound emails correctly threaded, bounce rate by class, DMARC failures | message → domain | NRT | — |

### 11.4.J Language

Unique to this platform, and meaningful only because §0.9 makes capability machine-readable per modality. Every metric in this section is dimensioned by `tier_effective_text` or `tier_effective_voice` as appropriate, so a change in outcome can be attributed to a tier change rather than to chance.

| Metric | Definition | Grain | Path | Benchmark |
|---|---|---|---|---|
| Language mix | Share of interactions by detected language, and by requested versus served language | X → L × C × O | RT | Detection accuracy > 97% at ≥ T2 (§0.11) |
| Per-language containment | Containment rate restricted to each language, with the effective tier as a dimension | X → L × C | B | — |
| Per-language escalation rate | Escalation rate by language and tier; T3 escalates sooner by design (§0.9), so the comparison is against the tier's own expectation, not against T1 | X → L × tier | B | — |
| Per-language CSAT | CSAT by language, with response rate, because survey response rates themselves differ sharply by language | X → L | B | — |
| Per-language AHT delta | AHT by language relative to the tenant's T1 baseline on matched intents | X → L × K | B | — |
| **WER proxy** | Continuous proxy: mean per-segment STT confidence weighted by segment duration, per language per provider. Calibrated against **true WER** from a periodic human-transcribed audit sample, per language per provider per quarter. The proxy is monitored; the audit is authoritative | segment → L × provider | NRT (proxy), B (audit) | Declared baselines per §0.9; §0.11 requires WER within 15% of the declared baseline. Reference points: Swahili 11.36% at 400 h, Afrikaans 2.11% at 50 h, Zulu 7.89% at 50 h, fine-tuned Yoruba 23.7%, Hausa 18.1%, Igbo 22.4% |
| Translation-mediated share | Share of interactions handled through a T3 pivot, with back-translation check failure rate | X → L | B | — |
| T4 volume and coverage | Contacts in human-only languages, and the share arriving in an interval with no rostered agent holding that language skill — the operational cost of a T4 language, made visible | X → L × Q × I | RT | — |
| Provider selection outcome | Distribution of STT/TTS provider chosen by `svc-speech` per language, with realised confidence and latency, feeding router policy | segment → L × provider | B | — |
| Per-language QA agreement | Cohen's κ between AI and human evaluation per language (Part X §A.5); below threshold, AI evaluation is advisory only | evaluation → L | B | **κ > 0.7** (§0.11) |

### 11.4.K Commercial

| Metric | Definition | Grain | Path | Benchmark |
|---|---|---|---|---|
| Conversion rate | Contacts with a recorded conversion outcome ÷ contacts on a sales or retention intent | X → K × A × campaign | B | — |
| Revenue attribution | Recorded revenue attributed to contacts under a declared model — last-touch, assisted, or both reported side by side; never a single unlabelled number | X → campaign × K | B | — |
| **Cost per contact** | (Loaded agent seconds × rate) + AI inference + speech + telephony + platform allocation, per contact | X → C × Q × K × O | B | Self-service **$1.84**, assisted **$13.50** |
| Cost to serve | Cost per contact summed per customer per period, and per organisation per period | U, O → month | B | — |
| **AI cost per resolution** | AI-attributable cost ÷ Verified Resolutions | K → month | B | Against a $0.10–$0.35 target price (D6) |
| Telephony cost per minute | Realised carrier cost per connected minute by country and carrier, from `svc-telephony` CDRs — the D1 metric | minute → country × carrier | B | Nigeria ~$0.0148/min local vs $0.2349 Twilio (15.9×); Kenya 20.4× |
| Gross margin per tenant | Revenue less attributed variable cost, per tenant per month; internal only, never exposed to the tenant | tenant → month | B | Analytics infra budget ≤ ~1% of seat revenue (§11.11) |
| Campaign right-party connect | Connections reaching the intended party ÷ attempts (`svc-campaign`) | attempt → campaign | NRT | — |
| Dialler abandonment | Abandoned calls under the regulatory definition for the jurisdiction, ÷ connected calls, against the configured limit | attempt → campaign × country | RT | Within the configured regulatory limit (§0.11) |
| Consent gate rejection | Attempts blocked by consent or quiet-hour gating ÷ attempts — evidence of the 100% gate evaluation objective | attempt → campaign | NRT | 100% gate evaluation (§0.11) |

---

## 11.5 Dimensional model

### 11.5.1 Fact tables

Grain is stated as "one row per …" and is the single most important line in each row. Volumes are per **reference tenant**: 200 agents × 1,000 contacts/agent/month = 200,000 interactions/month, 55% voice at a 6-minute mean, 35% digital, 10% ticket-only.

| Fact | Grain — one row per … | Type | Key measures | Rows/month | Real-time? |
|---|---|---|---|---|---|
| `fact_interaction` | one completed customer engagement on one channel, at one revision (§0.14) | Accumulating snapshot, revisioned | Talk, hold, ACW, wait, handle, attributed time, transfers, touches, resolution mode, sentiment start/end, cost, revision | 200k (+30k revisions) | Seeded RT, authoritative B |
| `fact_work_item` | one work item lifecycle (§0.8) | Accumulating snapshot | Enqueue, offer count, reject count, requeue count, overflow decision, wait, priority at offer, abandon flag | 220k | RT |
| `fact_offer` | one offer of one work item to one agent | Transaction | Offered at, response, response seconds, reject reason, RONA flag | 280k | RT |
| `fact_agent_state_span` | one contiguous agent state span (contiguity guaranteed by `svc-presence`, §0.11) | Transaction | State, sub-state, start, end, duration, reason code, capacity at entry | 240k | RT |
| `fact_agent_interval` | one agent × one 15-minute local interval | Periodic snapshot | Seconds by state, productive, available, occupied, adherent, scheduled activity, contacts handled | 576k | NRT |
| `interval_actual` | tenant × organisation × queue × channel × language × 15-minute interval (the Part IX contract) | Periodic snapshot | Offered, handled, abandoned, short abandons, abandon-wait buckets, answered-wait quantile states, talk/hold/wrap, AHT quantile states, concurrency, SL numerator and denominator | 115k | RT for today |
| `fact_message` | one inbound or outbound message on a digital channel | Transaction | Direction, channel, template, delivery state, degradation flag, latency | 1.2m | NRT |
| `fact_ai_session` | one AI session (§0.7 `akili.ai.session.started`) | Accumulating snapshot | Turns, duration, outcome classification (Verified / Contained / Assisted / failed), handover reason, confidence summary, cost, prompt version, model | 120k | NRT |
| `fact_ai_turn` | one AI turn | Transaction | Tokens in/out/cached, latency, first-token latency, confidence, basis, citation count, guardrail verdict, cost | 840k | NRT |
| `fact_tool_call` | one typed tool invocation | Transaction | Tool, risk tier, outcome, latency, error class, authorisation path | 240k | NRT |
| `fact_guardrail_event` | one guardrail intervention | Transaction | Class, action, confidence, span reference, fail-closed flag | 360k | RT |
| `fact_transcript_segment` | one diarised, redacted transcript segment | Transaction | Speaker role, start/end offsets, duration, language, STT confidence, provider, silence-before, overlap flag, redaction state | 3.6m | B |
| `fact_interaction_analytics` | one interaction × one analysis pass version | Transaction | Topics, intent, sentiment trajectory, emotion, silence total and longest, crosstalk, talk-listen ratio, script-adherence results, phrase hits, model tier, pass version | 240k | B |
| `fact_sla_timer` | one SLA timer instance | Accumulating snapshot | Policy version, target, deadline, actual, paused duration, pause count, breach state, breach margin | 300k | RT |
| `fact_ticket_event` | one ticket state transition | Transaction | From/to status, actor, reason, assignment, escalation level | 440k | RT |
| `fact_ticket_snapshot` | one open ticket × one day | Periodic snapshot | Status, age bucket, priority, queue, assignee, SLA state — **backlog cannot be derived from transitions alone and needs this snapshot** | 900k | RT (interval snapshot) |
| `fact_survey_response` | one survey response | Transaction | Instrument, scale, score, verbatim reference, channel, latency from interaction | 30k | NRT |
| `fact_qa_evaluation` | one evaluation by one authority (projection of Part X) | Transaction | Scorecard version, authority, score, band, auto-fails, κ context | 220k (advisory + consequential) | B |
| `fact_quality_signal` | one machine observation × one interaction | Transaction | Signal type, value, confidence, span reference, model/prompt version | 2m | B |
| `fact_resolution_claim` | one resolution claim (read-only mirror of the Resolution Ledger) | Transaction | Class (Verified / Contained / Assisted), verification method and outcome, reversal reference, price, currency | 120k | B |
| `fact_usage_cost` | one costed unit — model call, speech second, carrier minute, message, storage allocation | Transaction | Quantity, unit, unit cost, currency, attributed interaction, attributed organisation | 1.8m | B |
| `fact_campaign_attempt` | one dial or send attempt | Transaction | Outcome, AMD result, consent gate result, quiet-hour result, attempt number | variable | RT |

Roughly **13–15 million fact rows per month per reference tenant**, of which transcript segments, usage-cost rows and quality signals are 60%.

Two structural rules. First, **`fact_interaction` is the analytics grain** (§0.14) and every other fact either rolls up to it or is explicitly independent of it (agent state, campaign attempts, queue intervals). Second, **`fact_usage_cost` is the cost spine**: every commercial metric in §11.4.K resolves through it, which is why cost is a fact and never a derived constant. A cost-per-contact figure computed from an assumed hourly rate is a number nobody can defend.

### 11.5.2 Conformed dimensions and SCD types

Facts store the **surrogate key resolved at event time**, plus the natural key for lineage. This is the mechanism that makes historical reports immune to later dimension edits: a rename cannot reach a fact row, because the fact row points at a version, not at a name.

| Dimension | SCD type | Justification |
|---|---|---|
| `dim_date`, `dim_interval` | **Type 0** — immutable | Generated, never changes |
| `dim_tenant` | **Type 2** on plan, entitlements, residency, currency; Type 1 on display name | Plan and entitlement changes must not retroactively alter what a period's reports could contain |
| `dim_organization` | **Type 2** on name, parent, branding version, SLA set, reporting timezone, calendar, residency | A BPO renames or re-scopes an end-client; last quarter's client report must not change. Also the single most permission-sensitive dimension (§11.8) |
| `dim_business_unit`, `dim_team` | **Type 2**, plus a **hierarchy bridge** with a version per reorganisation | Reorganisations are not renames. The bridge lets a report be run "as-was" (default) or "as-is" (opt-in, labelled). A tenant that restructures in March must still be able to see February as February |
| `dim_agent` | **Type 2** on team, business unit, site, role, employment status, skill set, shift pattern, per-organisation alias; **Type 1** on cosmetic attributes (avatar, display formatting); **Type 3** carrying `current_team_key` for the "as-is" pivot | The canonical requirement: an agent moves team on the 15th, and the old team's figures for the first half of the month must not migrate with them. Type 2 also makes attrition, tenure and adherence attributable to the team that owned the agent at the time |
| `dim_queue` | **Type 2** on name, parent, channel set, SLA policy binding, business calendar; Type 1 on description | The stated requirement: a rename must not alter last quarter. `queue_key` is stable; the version carries the name |
| `dim_skill` | **Type 2** on name and taxonomy parent | Skill taxonomies are re-cut regularly and routing history must stay interpretable |
| `dim_channel` | **Type 1** on labels, **Type 2** on capability version | Capability changes (a provider adds interactive templates) explain step changes in degradation rate |
| `dim_language` | **Type 2** on `tier_text`, `tier_stt`, `tier_tts`, `tier_effective_text`, `tier_effective_voice`, provider set | Tiers are re-validated quarterly by the `svc-aiops` capability probe (§0.9). A containment improvement must be attributable to a tier promotion, and that is only possible if the tier is a dimension version |
| `dim_intent` / `dim_category` | **Type 2**, plus a **mapping bridge for merges and splits** | A taxonomy merge is not a rename: two leaves becoming one node must be reportable either way. The bridge holds the mapping with an effective date, and the report declares which basis it used |
| `dim_disposition`, `dim_ticket_status` | **Type 2** with a stable semantic class (open / pending / resolved / closed) | Tenants add and rename statuses constantly (§0.2.1); the semantic class is what metrics key on, so a new status never breaks backlog |
| `dim_sla_policy` | **Version-as-row: Type 0 immutable versions under a Type 2 parent** | Annex A already records `policy_version` on every timer. A defensible SLA report two years later requires the policy exactly as it was |
| `dim_scorecard` / `dim_scorecard_version` | **Type 0 immutable versions** under a Type 2 parent | Part X versions scorecards; comparing scores across a major version is invalid and the dimension makes the boundary explicit |
| `dim_ai_agent`, `dim_prompt_version`, `dim_model` | **Type 0 immutable versions** | §0.10.8 pins production traffic to a prompt version. Containment, hallucination and cost are meaningless without the version as a dimension, and A/B comparison is impossible without it |
| `dim_customer_segment` | **Type 2** on definition; membership is a **periodic snapshot fact**, not a dimension attribute | Segment membership changes daily for behavioural segments; modelling it as a dimension attribute would produce a Type 2 explosion. Membership belongs in a fact |
| `dim_country`, `dim_carrier` | **Type 2** on regulatory and routing attributes; **rates live in `fact_usage_cost`** | Carrier rates change monthly; a rate in a dimension would silently reprice history |
| `dim_jurisdiction` | **Type 2** on policy version | Residency and model allow-lists change by instrument (§0.6, D4) |
| `dim_metric_definition` | **Type 0 immutable versions** | The registry is a dimension. Every stored aggregate joins to it |
| `dim_business_calendar` | **Type 0 immutable versions** | A calendar edit must not move a historical business day |

### 11.5.3 SCD mechanics and the awkward cases

Every Type 2 dimension carries `surrogate_key`, `natural_key`, `version`, `valid_from`, `valid_to`, `is_current` and `change_reason`. Loading rules:

- **Late-arriving dimension.** An event referencing a dimension row not yet projected inserts an **inferred** row (`inferred = true`) with the natural key and nothing else, and ingestion continues. A reconciliation pass replaces the attributes when the real record arrives, and the inferred count is a monitored data-quality metric. `job-ingest` never blocks on a dimension and never guesses an attribute.
- **Retroactive dimension correction.** An administrator fixing a wrongly recorded team assignment for last week is a legitimate operation. It creates a corrected version with the true `valid_from`, and it does **not** rewrite facts — instead it registers a restatement candidate. Whether historical aggregates are recomputed is an explicit, audited decision (§11.3.4), because someone may already have paid a bonus on the old number.
- **Erasure.** A DSAR erasure from `svc-compliance` tombstones the dimension row: attributes are replaced with a redacted marker, the surrogate key is retained, and facts are untouched. **Aggregates survive erasure; identities do not.** Without this, an erasure silently changes last year's contact volume, which is both wrong and a compliance problem in its own right.
- **Test and internal traffic.** Flagged at the dimension level (`is_test`, `is_internal`) and excluded by a mandatory default filter on every metric, with the exclusion printed. A load test that inflates a tenant's contact volume is a support incident that costs more than the flag.

---

## 11.6 Real-time operational analytics

### 11.6.1 The data path

The wallboard and supervisor dashboard are **snapshot-then-delta**, never poll. On subscribe, `web-supervisor` makes one `svc-analytics` call for a seed snapshot (queue state, agent state, today's accumulators, current interval series) and then holds a `svc-realtime` aggregate subscription over WebSocket for deltas. `svc-realtime` is a 99.9% service with a separately classed 99.99% offer-delivery channel (§0.11); dashboard subscriptions ride the general class, and each tile carries an independent health state so a failure degrades one tile rather than blanking a screen.

Live state comes from the authoritative owners — `svc-routing` for queues and work items, `svc-presence` for agent state — not from ClickHouse. ClickHouse serves the interval series for today, which is where "handled this interval" and "service level to date" come from once an interval closes.

### 11.6.2 Two classes of live counter, with different guarantees

| Class | Examples | Computation | Guarantee |
|---|---|---|---|
| **State-derived** | Calls waiting, agents by state, longest wait now, oldest ticket age, open work items | Full snapshot published every 1 s by the state owner, plus event deltas between snapshots; each snapshot carries `snapshot_seq` | Eventually consistent within 1 s; **monotonic within a snapshot sequence**; a client that misses a delta across a boundary discards and re-seeds rather than splicing |
| **Accumulating** | Offered / handled / abandoned today, service level to date, AHT today | Idempotent increments in Valkey keyed on `(tenant, organisation, queue, interval)`, deduplicated on event id; **reconciled at every interval close** against `interval_actual` | Provisional; converges to the batch figure at interval close. On divergence beyond tolerance the counter is **corrected to the ClickHouse value** and a data-quality event is raised — the rebuildable value wins |

Service level to date is **recomputed, not incremented**, because abandons reclassify: a contact waiting at the interval boundary may be answered inside target or abandon outside it, and an incremented counter cannot take that back. Recomputation over a bounded window is cheap; a counter that cannot be corrected is not.

Real-time figures are labelled **provisional** everywhere they appear. Nothing contractual, nothing billable and nothing in a customer-facing SLA report is ever read off the real-time path.

### 11.6.3 The wallboard payload

Per queue: depth by priority band, oldest age, EWT, agents eligible by state, offered/handled/abandoned today, service level to date, longest wait, at-risk item count. Per agent: state, sub-state, duration in state, current work items and capacity used, adherence flag, last state change. Per organisation: the same, scoped.

Sizing a 500-agent, 40-queue floor: roughly 200 bytes per queue row and 120 bytes per agent row gives a **~65 KB** full snapshot and **1–3 KB/s** of deltas. Deltas go on the wire, not snapshots; a full re-sync is sent on subscribe and every 60 s as a correctness anchor. On a constrained BPO network this matters: sixty supervisors at 65 KB every second would be 3.9 MB/s of avoidable traffic, and on an African link that is the difference between a working wallboard and a wallboard nobody trusts.

### 11.6.4 EWT

Three methods, chosen per queue with a declared fallback ladder:

| Method | Basis | When used |
|---|---|---|
| **Queue-position throughput** (default) | Position in queue × weighted rolling AHT ÷ effective concurrent handlers for the queue's skill set, adjusted for expected abandonment ahead | Always available; needs only live state |
| **Historical realised wait** | Percentile of realised wait for the same interval-of-week, queue and position band | Stable arrival patterns with scheduled staffing |
| **Erlang-A expectation** | `svc-wfm`'s current-interval requirement and patience parameter against live staffing (Part IX) | A published forecast and live schedule exist for the queue |

Guardrails, all mandatory: the quote is clamped to a floor and ceiling; it is monotone-smoothed so a customer is never told two minutes and then six; a queue whose EWT MAE exceeds the configured band **automatically degrades** to the coarsest method and then to no promise at all, because no estimate is better than a wrong one; callback offers use the EWT band, never the point estimate; and EWT accuracy (§11.4.C) is itself a reported metric, so the promise is audited rather than assumed.

### 11.6.5 Threshold alerting

A threshold references `metric_key@version`, a scope (tenant, organisation, queue, team, agent, channel, language), a comparator, a **minimum duration**, a **hysteresis band**, a minimum support, and a delivery policy. Real-time-set thresholds evaluate in `svc-realtime`; interval-grain thresholds evaluate in `svc-analytics` on interval close. Delivery goes through `svc-notify` with per-user preferences and quiet hours (§0.11).

Rules that exist because their absence destroys trust in alerting: hysteresis and minimum duration are not optional, so a queue oscillating around a limit does not page anyone; no alert fires below minimum support; trajectory alerts (service level *projected* to miss by end of interval) are first-class alongside level alerts, because an alert that fires after the interval is lost is only a record; alerts are suppressed during a declared incident (a carrier degradation reported by `svc-telephony`, a mass callback) to prevent storms; and every alert carries a deep link to the drill-through that produced it.

### 11.6.6 Concurrency, and the cost of naive polling

The naive design is a five-second poll per tile. Quantified: 60 supervisors × 12 tiles ÷ 5 s = **144 queries/s for one tenant**. At 100 such tenants that is **14,400 queries/s** against ClickHouse, each touching at least the current partition. ClickHouse is a scan engine, not a point-lookup engine; that workload needs an order of magnitude more hardware than the entire platform, and it is pure waste, because those 14,400 queries per second are the *same few dozen aggregates* recomputed for every viewer.

The design instead is: **compute once per tenant per second, fan out to N subscribers.** One aggregation worker per tenant shard maintains live state from the event stream; `svc-realtime` fan-out costs a cheap network send per subscriber. Query load against ClickHouse becomes a function of tenant count and interval cadence, **independent of viewer count**. Supporting mechanisms:

| Mechanism | Effect |
|---|---|
| Subscription deduplication | Identical scope-and-metric-set subscriptions share one computation |
| Client-declared coalescing | 1 s floor, 2 s default for interactive dashboards, 5 s for TV wallboards — nobody reads a wall-mounted screen at 1 Hz |
| Visibility suppression | A hidden browser tab receives nothing and re-seeds on focus |
| Subscription caps | Per session and per tenant, so one open dashboard-builder tab cannot subscribe to 400 queues |
| Scope collapsing | A supervisor watching 12 queues receives one multiplexed message, not 12 |
| Interval-close batching | Interval-grain tiles refresh on interval boundaries plus a provisional mid-interval update, not continuously |

The result is that adding a hundred viewers costs bandwidth and nothing else, which is the property that lets a 500-seat BPO put a wallboard in every team area without a conversation about cost.

---

## 11.7 Dashboards and the reporting product surface

### 11.7.1 Pre-built dashboards by persona

| Persona | The question it answers | Core tiles | Default scope | Refresh |
|---|---|---|---|---|
| **Agent** | "How am I doing, and what is waiting for me?" | Own handled today, own AHT with decomposition, own FCR, own CSAT and response rate, own QA score (released only), own adherence, own occupancy, personal queue and backlog, points and badges | Self only — an agent never sees another agent's figures (Part X §A.12) | RT |
| **Team leader** | "Who needs help in the next ten minutes?" | Live agent grid with state and duration, queue depth and longest wait, service level to date, at-risk work items, adherence exceptions, team AHT and FCR, coaching due, quality exceptions | Own team | RT |
| **Operations manager** | "Are we going to make the day, and where is the leak?" | Service level and abandonment by queue and interval against target, offered versus forecast, staffing versus requirement, occupancy band, transfer and repeat-contact rates, cost per contact, top intents by volume and by cost | Site or business unit | RT + NRT |
| **WFM planner** | "Was the forecast right, and what do I change intraday?" | Forecast versus actual versus required versus scheduled by interval, WAPE and bias, shrinkage actual versus planned, occupancy projection, backlog trajectory, projected end-of-day service level (Part IX) | Queue set | NRT (< 10 s per Part IX) |
| **QA manager** | "Where is quality drifting and is the evaluator trustworthy?" | Score distribution by scorecard version, auto-fail rates, calibration κ per question and language, exception queue depth, appeal volume and outcomes, compliance check failures, coaching effectiveness | Tenant or organisation | B |
| **AI operations** | "Is the AI earning its keep and behaving?" | Verified / Contained / Assisted mix, containment by intent and language, confidence distribution and calibration error, hallucination proxy, guardrail triggers by class, tool success and latency, escalation reasons, cost per interaction and per verified resolution, disclosure coverage, T4 attempt count | Tenant, by AI agent and prompt version | NRT |
| **Executive** | "Is this working, and what is it costing?" | Volume trend and mix, service level and CSAT trend against target, FCR, cost per contact and cost to serve, automation mix with its quality counterweights, attrition and shrinkage, per-organisation summary, benchmark comparison | Tenant | B, daily refresh |
| **BPO client-viewer** | "Is my supplier meeting my SLA?" | That organisation's volume, service level against **its own** SLA definition, abandonment, AHT, FCR, CSAT, SLA achievement and breach detail, backlog and ageing, resolution mix — branded, and scoped to that organisation only | Single organisation | NRT |

Every tile shows its metric's business definition on hover, its freshness state, its scope and its filter set. There is no such thing as a bare number in this product.

### 11.7.2 The custom report builder

The model is deliberately small: **measures** (from the registry only), **dimensions** (conformed dimensions and their SCD basis), **filters**, **time grain**, **comparison period**, sort, limit, and an optional pivot. Constraints that keep it honest:

- Only registry measures. There is no formula box.
- Grain compatibility is enforced. A request for occupancy by ticket category is refused **with an explanation** — occupancy's atomic grain is agent-interval and has no relationship to a ticket taxonomy. Refusing with a reason teaches the user the model; silently returning something plausible teaches them to distrust the product.
- Ratios are always recomputed from summed numerators and denominators. Averaging pre-aggregated ratios is arithmetically wrong and is impossible to express in this builder.
- Time grain is bounded by the metric's availability and the retention tier of the facts it needs; requesting 15-minute grain over three years is refused with the tier explanation and an offer of daily grain.
- Row and cell caps, a mandatory time bound, and quota admission (§11.10.5). A query estimated above the interactive budget is moved to the async path automatically, with the reason shown.
- Comparison periods: prior period, same period prior year, same interval-of-week, rolling window, and target or benchmark band. Uneven periods (28 versus 31 days, DST days, differing business-day counts) are normalised per-business-day with the normalisation stated, or refused where normalisation would mislead.

### 11.7.3 Drill-through

Every aggregate cell drills to its constituent facts and then to the interaction, conversation, ticket or evaluation. Two hard requirements:

1. **The drill-through list must reconcile exactly with the cell it came from.** It carries the same metric version, filter set, time basis and timezone binding. A tile showing 412 that drills to 408 rows is a P1 defect, because it is the single most common way a customer discovers they cannot trust the platform.
2. **Permissions and redaction apply at drill-through.** A supervisor with metric rights but not transcript rights sees counts, timestamps and dimensions, and not content. Redacted spans stay redacted. Drill-through into another organisation's interaction is impossible by construction, not by UI omission.

### 11.7.4 Saved views, scheduled delivery, exports

Saved views capture the full query plus the pinned metric versions, and are shareable within a permission scope. Schedules deliver on tenant or organisation local wall-clock time, business-calendar aware, through `svc-notify` or `svc-integration`; delivery is a signed, expiring link by default rather than an attachment, because emailing a spreadsheet of contact data across a jurisdiction boundary is a compliance event and `svc-compliance` gates it.

Export formats: CSV and an Excel-friendly variant for operational use, JSON for programmatic use, **Parquet** for large extracts, PDF for board packs. Every export — every single one — carries a **manifest**: metric keys and versions, definition hashes, filter set, timezone and calendar bindings, time basis, generated-at, freshness watermark and completeness state, row count, and the requesting principal. An export without a manifest is not a deliverable, because six months later nobody can say what the numbers meant.

### 11.7.5 API and webhook access

| Surface | Purpose |
|---|---|
| Metric query API | The same engine the UI uses; the UI has no privileged path |
| Metric definition API | Machine-readable definitions, so a customer's own BI tool can carry our semantics rather than reinvent them |
| Async export API | Large extracts to a signed R2 location or the customer's own bucket |
| Threshold webhooks | Signed, replayable for 7 days via `svc-integration` (§0.11) |
| Scheduled warehouse push (V2) | Parquet to the customer's object store, or a managed sync to their warehouse |

### 11.7.6 Embedded analytics for BPO end-clients

An embed token is minted per organisation and carries tenant, organisation, role, the allowed metric set, the allowed dimension set, and a row filter. It is short-lived and cannot be widened by parameter tampering — the server derives scope from the token, never from the request. Theming comes from the organisation's branding record. Two specific leaks are closed by design: **dimension-value lookups are permission-filtered** (otherwise a filter dropdown enumerates the BPO's other clients' queue names), and **error messages are scope-safe** (a "no access" and a "does not exist" are indistinguishable). Every embedded query emits an audit event.

### 11.7.7 Commercial position

Incumbents charge separately for exactly this surface: Genesys prices Speech & Text Analytics at 30–45 AI tokens per user per month at roughly $1.00 per token; Amazon Connect charges $0.015/min for conversational analytics (falling to $0.0125/min above 5M minutes), $0.006/min for screen recording and $12.00 per agent evaluated per month; Zendesk's WEM bundle is $50/agent/month and its Contact Center add-on $83/agent/month; Connect's forecasting and scheduling is $27/agent/month.

Against a $15–45/seat envelope (§3 of the research), an analytics add-on is the first line a buyer cuts. So: **the persona dashboard set, the report builder, drill-through, exports, scheduled delivery and the metric API are in the base platform.** The priced tiers are 100% interaction analytics, embedded client-facing analytics for BPOs, warehouse export, and dedicated-cluster analytics — capabilities with genuine marginal cost or genuine enterprise-only value.

---

## 11.8 BPO multi-level reporting

### 11.8.1 The requirement, concretely

A BPO tenant runs twelve end-clients on one floor. Each end-client needs its own dashboard, computed against **its own SLA definitions**, in **its own branding**, in **its own timezone and business calendar**, restricted to its own contacts — and must not be able to infer that the other eleven exist. The BPO's own management needs all twelve plus a roll-up. This is a genuine differentiator: it is what a pan-African BPO buyer such as CCI Global (operating across seven African countries) or iSON Xperiences (18,000 agents, 19 countries, 37 delivery centres) actually needs, and it is not offered by the incumbents at this price point.

### 11.8.2 Data model consequences

1. **`tenant_id` and `organization_id` on every fact and every dimension row** (§0.6). This cannot be retrofitted, which is why it is a Part 0 decision rather than a Part XI one.
2. **Per-organisation configuration, versioned:** SLA policy set, reporting timezone, business calendar, target bands, branding, retention class overrides and permitted metric set.
3. **Per-organisation metric variants.** Client A's service level is 80% within 20 seconds on 08:00–17:00 Europe/London; Client B's is 90% within 30 seconds, 24×7, Africa/Nairobi. Same `metric_key`, different registered parameter set, both printed on the report. The variant is a registry object with its own version and its own contractual freeze (§11.3.4).
4. **Roll-up requires an entitlement.** Cross-organisation aggregation is impossible without an explicit consolidated-reporting entitlement, matching Annex A §A.20. With the entitlement: definition-compatible metrics (volume, AHT, CSAT) roll up as weighted composites; **definition-incompatible metrics refuse to roll up** and instead report the constituents side by side. Averaging an 80/20 service level with a 90/30 service level produces a number that is true of nothing, and the platform says so rather than producing it.
5. **Federated roll-up across cells.** If one organisation has a hard-localisation requirement it lives in its own cell (§0.6), and there is then no single-query roll-up. The roll-up becomes a federated report: each cell exports **aggregate-grain only** to a designated cell, no row-level customer data crosses a jurisdiction, freshness is T+1, and the report states that it is a federated aggregate. Pretending a live cross-jurisdiction roll-up is possible would be a compliance failure dressed as a feature.

### 11.8.3 Permission consequences

| Capability | Platform operator | BPO tenant admin | BPO ops manager | Organisation viewer (end-client) |
|---|---|---|---|---|
| Own-organisation facts | all | all orgs | assigned orgs | own only |
| Other organisations' facts | all | all | assigned only | **never, by construction** |
| Other organisations' dimension values (queue, team, campaign names) | all | all | assigned | **never** — dimension lookups are permission-filtered |
| Cross-organisation roll-up | yes | with entitlement | with entitlement | never |
| Agent identity | pseudonymised by default | real | real | **per-organisation alias only** |
| Agent-grain occupancy / utilisation | yes | yes | yes | **refused — see below** |
| Transcript and recording content | audited purpose only | per policy | per policy | per contract, redacted, audited |
| Cost data | all | own | own | own cost-to-serve only if contractually shared |
| Export and API | all | yes | yes | scoped embed token only |

**The agent-privacy problem, and a named refusal.** A BPO agent may handle three clients' work in one shift. Client A must not see that agent's performance on Client B's work, and frequently must not see the agent's real name at all — contracts commonly require aliases. Resolution: `dim_agent` carries a per-organisation alias, and the embed scope resolves identity through it. Agent-grain metrics *derived from interactions* (handled, AHT, FCR, CSAT, QA score on that client's work) are computable per organisation because `fact_interaction` carries both keys. But **occupancy, utilisation, adherence and shrinkage are not divisible by client** — an agent's idle second belongs to no client — so these are **refused at agent grain to an organisation viewer** rather than apportioned. Apportioning them would produce a plausible, defensible-looking, wrong number, and a wrong number is worse than a missing one.

### 11.8.4 Commercial consequence

Per-organisation resolution counts, cost to serve and cost per contact are exportable, which is what lets a BPO price its own clients and defend its margin. That capability, more than any dashboard, is what makes the platform sticky with a BPO buyer: it becomes the system their commercial team runs on.

---

## 11.9 Data quality and trust

**A wrong number is worse than a missing number.** Every design choice below follows from that. The corollary is that the product must have a vocabulary for absence: unavailable, delayed, stale, rebuilding, partial, suppressed, restated. A platform with no way to say "I do not know" will invent an answer.

### 11.9.1 Reconciliation against the OLTP source of truth

| Job | Source of truth | Analytics side | Cadence | Tolerance | On breach |
|---|---|---|---|---|---|
| Interaction counts | `svc-conversation` + `gw-voice` counts by business date | `fact_interaction` | Hourly for today; nightly for T-1 to T-3; weekly for T-30 | **0** | Data-quality event, freshness state → Partial, targeted journal replay |
| Ticket lifecycle | `svc-ticket` status counts and backlog | `fact_ticket_snapshot`, `fact_ticket_event` | Nightly | **0** | As above; backlog tiles marked Partial |
| **Resolution ledger** | `svc-billing` Verified / Contained / Assisted counts and values | `fact_resolution_claim` | Daily and at billing-period close | **0** | **Blocks the billing run**, not the dashboard. D6 says buyers contest the invoice; a variance must never reach one |
| Agent state timeline | `svc-presence` (contiguity guaranteed, §0.11) | `fact_agent_state_span`, `fact_agent_interval` | Nightly | ± 1 s per agent-day; **zero gaps or overlaps** | Adherence and occupancy for the affected agent-days suppressed until repaired — a gap silently inflates occupancy |
| Interval identity | `svc-routing` | `interval_actual` | Per interval close | Offered = handled + abandoned + carried-forward, exactly | Interval flagged; SL to date recomputed |
| Cost spine | `gw-llm` token accounting, `svc-telephony` CDRs (100% completeness, §0.11), `svc-speech` usage | `fact_usage_cost` | Daily | 0.1% on value, 0 on CDR count | Commercial metrics for the period marked Partial |
| Survey | `svc-notify` dispatch counts | `fact_survey_response` | Daily | 0 | Response-rate figures suppressed |
| QA | `svc-qa` evaluation counts by state | `fact_qa_evaluation` | Daily | 0 | Quality dashboards marked Partial |

Reconciliation is not a background nicety. It is the mechanism by which we find out about a defect before the customer does, and its results are exposed to the customer (§11.9.4).

### 11.9.2 Completeness monitoring

| Control | What it catches |
|---|---|
| **Producer heartbeats** | Every producer emits a periodic heartbeat per tenant. Without it, "zero contacts this hour" and "the voice gateway stopped publishing" are indistinguishable. This is the single most important completeness control in the design |
| Stream sequence-gap detection | A lost or skipped JetStream sequence per consumer |
| Expected-versus-observed volume | Per stream per tenant against a seasonal baseline with a wide band; catches a partial producer failure that heartbeats would miss |
| Per-fact watermarks | `max(event_time)` ingested, and a **complete-through** watermark = the minimum across contributing producers' last heartbeat. Freshness states derive from complete-through, not from max event time |
| DLQ depth | Any schema-invalid event; non-zero for 5 minutes pages |
| Duplicate rate | A producer replaying, or an idempotency bug |
| Inferred-dimension rate | A dimension projection falling behind |
| Cardinality growth | A new dimension value explosion, which is almost always a bug (an id leaking into a label field) |
| Null-rate per column | A producer silently stopping population of a field after a deploy |
| Measure distribution drift | A sudden halving of AHT is far more likely a unit bug (ms versus s) than an operational triumph |

### 11.9.3 The freshness indicator

Every dashboard, tile, report and export carries a state derived from the complete-through watermark for the facts it depends on:

| State | Condition | Presentation |
|---|---|---|
| **Live** | Lag < 10 s | Normal, with the lag available on hover |
| **Delayed** | Lag 10–60 s | Amber marker with the actual lag in seconds |
| **Stale** | Lag > 60 s | Values greyed, lag shown, link to the status page. Values are still shown, because a supervisor with a 3-minute-old queue depth is better served than one with a blank screen — provided they know it is 3 minutes old |
| **Rebuilding** | A replay or backfill covers the queried range | Explicit banner; exports blocked for the range |
| **Restated** | The range was recomputed after publication | Marker linking to the restatement record and the before/after diff |
| **Partial** | One or more producers incomplete for the range | Names the incomplete domain, e.g. "voice complete, survey incomplete" |
| **Suppressed** | Below `minimum_support` | "—" with the reason on hover |

### 11.9.4 Investigating a discrepancy

The runbook, in order, because ad-hoc investigation of a numbers dispute is how a day disappears:

1. Reproduce with the exact metric version, filter set, timezone binding and time basis from the report manifest. Most reported discrepancies are two different questions.
2. Check the freshness and completeness state for the range.
3. Drill through and count. If the drill-through does not reconcile with the cell, the defect is in the query layer and it is a P1.
4. Run the reconciliation query for that entity against the OLTP source.
5. Check whether an SCD version boundary or a metric major version falls inside the range — a team reorganisation or a definition change explains a large share of "the number moved".
6. Check DLQ, duplicate, inferred-dimension and late-arrival counts for the range.
7. Check `svc-audit` for a rebuild, restatement or retroactive dimension correction touching the range.
8. If facts are wrong, replay from the R2 journal into a shadow table and diff against production. The diff is the answer, and it is evidence.

Escalation: a confirmed discrepancy in a **contractual SLA metric** or a **resolution-ledger metric** is a P1 with customer notification, because the customer may already have invoiced or been invoiced on it.

### 11.9.5 Trust as a product surface

Every tenant gets a **data quality page**, visible to them and not hidden internally: current freshness by domain, completeness status, last reconciliation result per job, open data incidents, recent restatements, and the definition registry with change history. Publishing our own data-quality status costs almost nothing and defuses the "your numbers are wrong" conversation before it starts — and when the numbers *are* wrong, having said so first is the difference between a support ticket and a lost renewal.

---

## 11.10 Performance and scale

### 11.10.1 Query patterns

| Pattern | Shape | Frequency | Target | Design response |
|---|---|---|---|---|
| Live tile | Few rows, current state | Continuous, high concurrency | Sub-second | Never touches ClickHouse — Valkey and `svc-realtime` (§11.6) |
| Intraday interval series | 96 points × queue set, today | Every interval close plus provisional mid-interval | < 500 ms | `interval_actual`, single-partition prune |
| Historical trend | 13–60 months, daily grain | Dozens/hour | < 1 s | Daily and monthly rollups |
| Comparative period | Two ranges, same shape | With every trend | < 1.5 s | Two rollup reads, computed in the query layer |
| Ad-hoc slice | Arbitrary dimensions, ≤ 90 days | Tens/hour | **< 3 s (§0.11)** | Fact tables with projections; quota-admitted, time-bound |
| Drill-through list | 100–1,000 rows, sorted, filtered | With every investigation | < 1 s | Ordering-key-aligned read on `fact_interaction` |
| Export | 10⁵–10⁸ rows | Daily/weekly | Async | Job to Parquet on R2, never a synchronous request |
| Interaction-analytics search | Text and phrase over segments | Tens/hour | < 3 s | Token skip indices; **mandatory bounded time range** |

### 11.10.2 Engine and ordering-key choices, per fact family

Described conceptually; the DDL lives in `infra/migrations`.

| Family | Engine choice | Ordering key shape | Why |
|---|---|---|---|
| Event-grain facts (`fact_ai_turn`, `fact_message`, `fact_tool_call`, `fact_guardrail_event`, `fact_offer`, `fact_ticket_event`, `fact_usage_cost`) | MergeTree | `(tenant_id, organization_id, <primary analysis dimension>, event_time, event_id)` | Every query is tenant-scoped, so the tenant leads the key: it is simultaneously the pruning strategy and the isolation story. A high-cardinality id first would destroy both |
| Revisioned facts (`fact_interaction`, `fact_work_item`, `fact_sla_timer`, `fact_ai_session`) | ReplacingMergeTree with `revision` as version | `(tenant_id, organization_id, queue_key, event_time, interaction_id)` | Reassembly on late events converges without mutation; queries read a dedup-aware view |
| Interval aggregates (`interval_actual`, `fact_agent_interval`) | AggregatingMergeTree, fed by materialised views from fact inserts | `(tenant_id, organization_id, queue_key, channel_key, language_key, interval_start)` | Aggregate **states** (not finals) so percentiles and distinct counts remain mergeable across intervals, days and months. Recomputing a percentile from raw for a 13-month trend is the thing this design exists to prevent |
| Daily / monthly rollups | AggregatingMergeTree / SummingMergeTree, cascaded from interval | `(tenant_id, organization_id, dimension keys, date)` | Cheap forever. This is what makes "this quarter versus the same quarter last year" a millisecond query |
| Snapshot facts (`fact_ticket_snapshot`, roster snapshots) | MergeTree, written by a scheduled job | `(tenant_id, organization_id, snapshot_date, status_class, queue_key)` | Backlog is a state, not a transition sum, and must be snapshotted to be reportable historically |
| Transcript segments | MergeTree with token skip indices | `(tenant_id, organization_id, interaction_id, start_offset)` | Co-locates a whole interaction's segments; text search is index-assisted and time-bounded |
| Dimensions | Small MergeTree with a dictionary layer | `(natural_key, valid_from)` | Dictionary lookup avoids joins on the hot path; SCD resolution is a range lookup |
| Embeddings | **Not in ClickHouse** | — | pgvector, then Qdrant (§0.3). An OLAP store is the wrong place for a vector index |

### 11.10.3 Materialised views and projections

Materialised-view discipline, stated as rules because each was learned expensively somewhere:

- One hop per view. Cascade depth capped at **three** (fact → interval → day → month).
- **No joins in a materialised view.** An insert-triggered join is a latency trap and a correctness trap, because the joined side may not exist yet.
- Every view is deterministic in `event_time`, so a replay reproduces it exactly.
- Every aggregate must be derivable from the fact table by a documented recompute, so a broken view is repairable rather than fatal.
- Maximum **six** materialised views on any high-volume fact, because each one multiplies insert work and the freshness budget in §11.2.3 is not elastic.

Projections serve the second and third useful ordering of the same fact: `fact_interaction` ordered by agent for agent-grain queries, and by customer for customer-history lookups. A projection is justified only when the pattern is frequent, dimension-leading, and not servable by an aggregate. Each costs 15–35% in insert time and storage, so the count is capped and reviewed quarterly against the actual query log rather than against intuition.

### 11.10.4 Partitions, tiering and TTL

| Table family | Partition | Hot (NVMe) | Warm | Cold (R2-backed) | Terminal |
|---|---|---|---|---|---|
| Event-grain facts | Day | 30 d | 90 d | To retention class | Deleted at class expiry |
| Revisioned interaction facts | Month | 90 d | 13 mo | To retention class | Deleted at class expiry |
| Interval aggregates | Month | 13 mo | 5 yr | — | Retained 5 yr |
| Daily / monthly rollups | Year | Indefinite (small) | — | — | Retained indefinitely |
| Transcript segments | Day | 90 d | — | To retention class | Deleted; redaction already applied pre-write |
| Interaction analytics | Month | 13 mo | 3 yr | — | Per class |
| Compliance-relevant facts | Month | Per class | Per class | Per class | **≥ 2 calendar years** (MGA Art. 19); PCI Req. 10 ≥ 1 yr with 3 months searchable |
| R2 event journal | Day × tenant | — | — | Always cold | Per retention class, integrity-verified |

Retention classes come from `svc-compliance`'s per-tenant, per-jurisdiction, per-data-class matrix. **Analytics does not invent retention**, and it does not extend it: a class expiry deletes analytics copies on the same schedule as the source artefact, including the R2 journal.

### 11.10.5 Query governance

| Control | Setting |
|---|---|
| Statement timeout | 5 s interactive, 30 s report-builder async submission, 15 min export |
| Concurrent queries | Per tenant and per role; a single tenant cannot occupy the pool |
| Bytes and rows read | Hard per-query caps by role, enforced server-side |
| Memory per query | Capped; spill rather than OOM; an OOM on a shared cluster is a multi-tenant outage |
| Result rows | Capped with an explicit truncation notice — never a silent truncation |
| **Mandatory time bound** | A fact-grain query without a time range is **rejected**, not silently limited |
| Cost-based admission | Estimated bytes above the interactive budget → forced to async with the reason shown |
| Workload isolation | Separate settings profiles per class; a dedicated node pool for export and ad-hoc at V2 |
| Per-tenant quota | Query count, bytes scanned and export volume per period; visible to the tenant in its own query log |

The governing objective: **a tenant's runaway query must never degrade another tenant's dashboard.** That is why interactive and ad-hoc are different classes with different budgets and, at V2, different hardware.

### 11.10.6 Caching layers

| Layer | Contents | TTL | Invalidation |
|---|---|---|---|
| Client (TanStack Query) | Tile results | 2–15 s | Subscription delta or focus |
| `svc-analytics` result cache (Valkey) | Query results keyed on tenant, organisation, `metric_version`, `definition_hash`, filter hash, grain, range, freshness bucket | Closed periods 24 h; ranges touching today 5–15 s | Definition hash change invalidates automatically; a restatement purges the range |
| **Pre-aggregation cascade** | Interval, daily, monthly rollups | Persistent | The real cache; everything else is a rounding error |
| ClickHouse query cache | Identical repeated queries over closed ranges only | Short | Never enabled for ranges including the open interval |
| Dictionary cache | Dimension lookups | Minutes | Dimension change event |

One rule dominates: **never cache a result whose range includes the open interval for longer than the freshness budget.** A stale cache is the most common way a platform breaches a freshness SLO while every component reports healthy.

### 11.10.7 Volume estimates

**Assumptions, stated so they can be challenged:** average customer = the reference tenant of 200 agents × 1,000 contacts/agent/month = **200,000 interactions/month**; 55% voice at a 6-minute mean, 35% digital, 10% ticket-only; 60% of interactions have an AI session; 100% transcript coverage on voice and chat; ~70 fact rows per interaction plus ~0.9m agent-state, interval and snapshot rows per tenant per month (§11.5.1); blended compressed row size ~45 bytes for numeric facts and ~200 bytes for text-bearing segment rows, giving **~1 GB/month/customer** of compressed growth, of which roughly a third is transcript-derived. Business-hours concentration ~4× mean, intraday peak a further 1.5×.

| | **10 customers** | **100 customers** | **1,000 customers** |
|---|---|---|---|
| Interactions / month | 2m | 20m | 200m |
| Fact rows / month | ~140m | ~1.4bn | ~14bn |
| Aggregate rows / month | ~7m | ~70m | ~700m |
| Compressed growth / month | ~10 GB | ~100 GB | ~1 TB |
| Hot set (90 d event grain + 13 mo aggregates) | ~35 GB | ~350 GB | ~3.5 TB |
| Cold in R2 (journal + tiered facts, 2 yr) | ~0.3 TB | ~3 TB | ~30 TB |
| Mean insert rate | ~54 rows/s | ~540 rows/s | ~5,400 rows/s |
| **Peak insert rate** | ~325 rows/s | ~3,200 rows/s | ~32,000 rows/s |
| Concurrent dashboard viewers | ~60 | ~600 | ~6,000 |
| ClickHouse aggregation queries/s (viewer-independent) | ~10 | ~100 | ~1,000 |
| Topology | 1 node, shared with SigNoz | 3-node replicated cluster + 1 export node; **SigNoz separated** | Per-cell 6–9 nodes sharded by tenant hash; separate observability cluster |
| Indicative infrastructure cost | ~$180/mo (OVH RISE-L, §0.3) | ~$1,000–1,500/mo | ~$4,000–7,000/mo per cell |

Insert throughput is not the constraint: a single node ingests well above 100,000 narrow rows/s. The constraints, in order, are **merge and part pressure** (managed by batching and day partitions), **query concurrency on the interactive class** (managed by the fan-out design and pre-aggregation), and **hot-set size versus NVMe** (managed by TTL tiering).

**Unit cost.** At 100 customers, ~$1,200/month across 20m interactions is **~$0.00006 per interaction** for storage and query. For comparison, Amazon Connect's conversational analytics at $0.015/min is **$0.09 for a 6-minute call**. The honest comparison is against our own interaction-analytics inference at ~$0.0033 blended (§11.12), giving ~$0.0034 all-in versus $0.09 — roughly **26× cheaper**, and that gap is the margin. ClickHouse Cloud would cost $436.95/month for a 2×8 GiB always-on Scale deployment plus ~$50.60/TB of storage, has no African region, and therefore fails D4 as well as the budget.

**Separating observability from product analytics is a scale decision with a date.** §0.3 puts SigNoz on ClickHouse to avoid operating three engines, which is right at MVP. By 100 customers it is wrong: an incident that floods logs must not degrade a customer's wallboard. The clusters separate at the 100-customer gate, and that is a scheduled action, not a discovery.

---

## 11.11 Cost control

Analytics is where cloud bills explode, for a structural reason: it is the only subsystem whose cost scales with *both* traffic and curiosity.

| Driver | Scales with | Control |
|---|---|---|
| Transcript and segment storage | Voice and chat minutes | Redact before write; segments with offsets in ClickHouse, artefacts in R2, never two copies of the text; 90-day hot tier |
| Event-grain fact storage | Contacts × events per contact | Day partitions, TTL tiering to R2-backed cold, deliberate omissions (below) |
| Query compute | Historically, viewers | The fan-out design makes interactive load **viewer-independent** (§11.6.6); pre-aggregation makes historical load range-independent |
| Ad-hoc and export | Tenant curiosity | Quotas, async-only above a threshold, Parquet to R2 where **zero egress** (§0.3) makes delivery free |
| Interaction-analytics inference | Interactions × model tier | Tiered screening and exception deep-scoring (§11.12) |
| Observability overlap | Log volume | Separate cluster at 100 customers; sampling; SigNoz retention policy |
| Rebuilds and replays | Operator behaviour | Audited, quota-admitted, and measured — a rebuild has a cost and it is attributed |

**Retention tiering** is set in §11.10.4. The economically important line is that **daily and monthly rollups are retained indefinitely while event grain is not**. Rollups are three to four orders of magnitude smaller and answer almost every historical question anyone actually asks; keeping them forever costs less than keeping one month of event grain.

**Pre-aggregation is the cost strategy, not an optimisation.** The rule: no user-facing historical query reads event grain. The query planner resolves the coarsest aggregate that satisfies the requested grain, dimensions and filters, and falls to fact grain only when a requested dimension is absent from every aggregate — at which point the query is time-bounded and quota-admitted. **Aggregate hit rate is a monitored metric with a > 95% target on interactive queries**; a sustained drop means either a new common pattern needs an aggregate or someone has built a dashboard the wrong way.

### 11.11.1 What is deliberately NOT stored at event grain

| Not stored | Kept instead | Why |
|---|---|---|
| Raw audio, and full transcript text in ClickHouse | Segments with offsets, speaker, language, confidence; audio in R2 owned by `svc-recording` | Duplicating audio into the OLAP tier multiplies the most expensive bytes in the platform |
| Per-token LLM detail | Per-call aggregates: tokens in/out/cached, cost, latency, model, prompt version | `gw-llm` already accounts per call (§0.10.9); token-level detail answers no product question |
| Tool-call request and response bodies | Tool name, risk tier, outcome, latency, error class, authorisation path | Payloads carry PII and are the largest rows; traces hold them briefly |
| Full AI reasoning traces | Outcome fields and confidence | Langfuse holds sampled traces at its own retention (§0.3) |
| Per-packet media quality | 10-second bucketed MOS, jitter, loss, and a per-call summary | Per-packet RTP telemetry is orders of magnitude larger than the calls it describes |
| Agent-desktop UI telemetry | 1% sampled, aggregated to per-session counters | Full keystroke-grain telemetry is the single fastest way to a runaway bill, and it answers questions QA answers better |
| Presence heartbeats | State spans only | Heartbeats are a liveness signal, not a fact |
| Vector embeddings | pgvector / Qdrant | Wrong store |
| Event grain beyond the warm window | Aggregates plus the R2 journal | A query needing event grain beyond the window triggers an explicit, audited, priced **restore-from-journal** job rather than silently returning fewer rows |

**Budgets** (§0.2 principle 8): `job-ingest` ≤ **$0.02 per 1,000 interactions** ingested and made queryable; `svc-analytics` ≤ **$0.15 per agent per month** for storage and query excluding interaction analytics; interaction analytics ≤ **$0.005 per interaction** screened, blended (aligned with Part X §A.13). Against a $25–45 seat, total analytics infrastructure must stay under roughly **1% of seat revenue**. A feature that cannot be delivered inside that is redesigned, not shipped.

---

## 11.12 Interaction analytics and speech/text analytics

### 11.12.1 What is extracted, from what, where

Analysis runs on the **redacted** transcript from `svc-transcript` plus the discrete-channel acoustic features computed once during recording post-processing, entirely in-cell. Nothing calls a third-party analytics API: Amazon Chime SDK call analytics at $0.023/min and AWS Transcribe Call Analytics at $0.030/min (falling to $0.0138/min above 1M minutes) are the make-versus-buy benchmarks, and on an already-transcribed call they are not competitive with our own pipeline (Part VI §6.9).

| Signal | Method | Grain | Tier | Primary consumers |
|---|---|---|---|---|
| Topic / theme | Taxonomy classification plus unsupervised clustering for the unmatched residue | X | Screening | `svc-knowledge`, product insight, `svc-config` |
| Intent and sub-intent | Classification against the tenant's registered intent taxonomy | X, turn | Screening | `svc-routing`, `svc-analytics` |
| Sentiment | Text sentiment per turn plus trajectory (start → end delta) | turn, X | Screening | `svc-qa` sampling bias, supervisor alerting |
| Emotion / arousal | Acoustic pitch variance, energy, speech rate on the customer channel | X | Deterministic | `svc-qa`, escalation prediction |
| Silence | Total, longest, share, and dead-air episodes over a threshold | X | Deterministic | `svc-qa`, AHT diagnosis |
| Crosstalk / overtalk | Overlapping speech duration and interruption count, by speaker | X | Deterministic | `svc-qa`, coaching |
| Talk-listen ratio | Agent speech seconds ÷ customer speech seconds | X | Deterministic | Coaching |
| Script adherence | Presence, order and placement of mandated elements: opening, identity verification, **AI disclosure**, consent capture, closing, regulated wording | X | Screening | `svc-qa`, `svc-compliance` |
| Keyword and phrase spotting | Tenant-configured deterministic matching with glossary and morphology | X, span | Deterministic (~$0) | `svc-qa`, alerting, competitor tracking |
| Compliance markers | RG markers-of-harm, AML signals, vulnerability, legal threat, regulator mention (from `svc-guardrail` plus the screening pass) | X, span | Screening + deep | `svc-compliance`, `svc-qa` |
| Knowledge gaps | High-volume topics with no article; articles marked used-insufficient; articles correlated with reopen | topic, article | Screening | `svc-knowledge` |
| Emerging topics | Incremental clustering of interaction summaries per tenant × organisation × language | cluster | Screening + embedding | Product insight, `svc-config`, `svc-aiops` |
| Root cause | Topic × cause × cost attribution | topic | Deep on exceptions | Executive and product reporting |

### 11.12.2 Cost tiering — the architecture, not an optimisation

Four tiers, and the whole design exists because 100% analysis with a frontier model is unaffordable and must never be attempted.

| Tier | Applied to | Method | Cost per interaction |
|---|---|---|---|
| 0 — Deterministic pre-pass | 100% | Phrase, regex, glossary, acoustic features, metadata | ~$0 |
| 1 — Screening | 100% | Cheap model (Gemini 2.5 Flash-Lite class at $0.10/$0.40 per 1M), rubric prompt-cached at 0.1× input, batch path at 50% off | **~$0.0002–0.00046** |
| 2 — Deep pass | Exceptions (~8%) | Frontier model (Claude Sonnet 5 class at $2/$10 per 1M) | ~$0.036 |
| 3 — Human | Exception subset | `svc-qa` evaluator | Part X §A budget |
| **Blended at an 8% exception rate** | | | **~$0.0033** |
| Naive all-frontier on 100% | | | **$0.036** — i.e. **$36/agent/month**, which inverts the gross margin of a $25–45 seat |

Cost rules, carried over from Part X §A.13 because they are the same pipeline and must not diverge:

- **Analytics never triggers STT.** At $0.0025/min a 6-minute call costs $0.015 to transcribe — 33× the screening inference and the dominant line item. Transcripts are produced once by `svc-transcript`.
- Acoustic features are computed once, during recording post-processing, and stored.
- Rubrics and taxonomies are prompt-cached; they are most of the screening input and are identical across thousands of interactions.
- Analysis runs on the batch path. The per-interaction latency objective applies once started, not end-to-end from call close.
- The deep tier is **budget-capped per tenant per period**, degrading to deterministic output rather than silently spending. An exception storm caused by a bad deploy or a new compliance rule must not become a bill.
- The exception rate is itself a monitored cost driver. Above 15% the thresholds are wrong, not the operation.

**Exception selection is risk-weighted, never random:** negative sentiment trajectory, any compliance marker, escalation, reopen, low AI confidence, long dead air, high crosstalk, low CSAT, high-value customer, a new prompt version in its first 48 hours, and membership of an unknown topic cluster.

### 11.12.3 Emerging-topic detection

Interaction summaries are embedded through the `svc-rag` embedding path and clustered incrementally per tenant × organisation × language. A cluster is flagged when its 7-day volume exceeds its own baseline by a factor and clears an absolute floor. The flag carries a generated candidate label, three representative **redacted** excerpts, volume trajectory, and estimated cost to serve. It routes to `svc-knowledge` as a gap candidate, to the tenant as product and root-cause insight, to `svc-config` as a taxonomy proposal, to `svc-routing` as a candidate routing intent, and to `svc-aiops` as candidate eval cases.

An emerging topic is always a **proposal**, never an automatic taxonomy change, because a taxonomy change has SCD consequences (§11.5.2) and would silently re-cut history.

### 11.12.4 Feeds and the single-pipeline rule

One analysis pass, many consumers. `svc-qa`'s advisory score and its exception queue are outputs of the same screening pass that produces `fact_interaction_analytics` — `fact_quality_signal` is the shared substrate. Two pipelines over the same transcripts would double the cost and guarantee divergent numbers, which is the §11.3 failure in a different costume.

Real-time signals are a different path: negative-trajectory and compliance-marker detection for live intervention run through `svc-agent-assist` and `svc-guardrail` on the streaming transcript, not through this batch pipeline. The split is deliberate and the two are reconciled at interaction close.

### 11.12.5 Language caveat, stated plainly

Analysis quality tracks the effective language tier (§0.9). Output for **T3** (translation-mediated) and **T4** languages is **advisory only**, never auto-fails, and never reaches `svc-gamification` — the same rule Part X applies to QA. Per-language confidence and the WER proxy (§11.4.J) are reported alongside every language's analytics, so a tenant can see which of its languages the analysis can be trusted for. A platform that reports isiZulu sentiment with the same confidence as English sentiment is lying about the one thing it claims as a differentiator.

### 11.12.6 Privacy

Redaction happens **before** analysis, not after. PAN, CVV and PII detection runs pre-persistence on every derived artefact — transcript, summary, analysis output, cluster label, representative excerpt — because a spoken PAN in a transcript is stored cardholder data exactly as it is in a recording, and the same logic extends to an LLM-generated summary and to a cluster label. Analysis output inherits the retention class and DSAR obligations of its source. The analytics store never holds an unredacted span, and that is asserted by test (§11.15), not assumed.

---

## 11.13 Component reference

### 11.13.1 `svc-analytics`

| Attribute | Detail |
|---|---|
| Purpose | Own the metric definition registry, the query engine over ClickHouse, the report builder, dashboards, scheduled delivery, exports, threshold evaluation on interval grain, embed tokens, and the data-quality and freshness surface |
| Language | TypeScript (NestJS) API and registry; ClickHouse for storage and computation (§0.5) |
| Inputs | ClickHouse facts and aggregates; `svc-realtime` for live seeds; `svc-identity` (principals, roles, entitlements); `svc-config` (queues, calendars, SLA policies, taxonomies); `svc-compliance` (retention classes, export gating); `svc-billing` (ledger for reconciliation); `svc-qa`, `svc-wfm` (metric consumers that also supply facts) |
| Outputs | Metric definitions; query results with manifests; dashboards and saved views; scheduled deliveries; exports to R2; threshold breach events; freshness and reconciliation status; embed tokens; interval actuals to `svc-wfm`; segment definitions to `gw-channel`/`svc-campaign` |
| Hard dependencies | ClickHouse, Valkey, NATS JetStream, `svc-identity`, `svc-config` |
| Soft dependencies | `svc-realtime`, `svc-notify`, `svc-integration`, `svc-billing`, `svc-compliance`, `svc-audit` |
| SLO | **99.5%** availability; **real-time dashboard freshness < 10 s**; **historical query p95 < 3 s** (§0.11). Internal: seed snapshot p95 < 400 ms; definition resolution p95 < 20 ms (cached); export job start < 60 s |
| Cost budget | ≤ **$0.15 per agent per month** excluding interaction-analytics inference |
| Data stored | Metric definitions and versions, dashboards, tiles, saved views, schedules, thresholds, embed-token grants, export jobs and manifests, restatement records, reconciliation results, query log (Postgres); result cache (Valkey); all facts, aggregates and dimensions (ClickHouse) |

**Key APIs**

| Method | Path | Purpose |
|---|---|---|
| GET | `/v1/metrics` | List registered definitions with status and version |
| GET | `/v1/metrics/{key}` | Full definition including version history and lineage |
| POST | `/v1/metrics` | Create a draft definition |
| POST | `/v1/metrics/{key}/versions` | Draft a version; returns computed change class and blast radius |
| POST | `/v1/metrics/{key}/versions/{v}/publish` | Publish with `effective_from`; blocked without fixtures and blast-radius acknowledgement |
| POST | `/v1/metrics/{key}/versions/{v}/deprecate` | Deprecate with a migration note |
| POST | `/v1/metrics/{key}/variants` | Register a per-organisation parameter variant (BPO SLAs) |
| POST | `/v1/query` | Synchronous metric query; returns data plus manifest |
| POST | `/v1/query/async` | Submit a query above the interactive budget; returns a job |
| GET | `/v1/query/async/{id}` | Status and result location |
| POST | `/v1/query/drill-through` | Constituent facts for a metric cell, reconciling exactly with it |
| GET | `/v1/snapshots/queue` | Real-time seed snapshot for wallboards |
| GET | `/v1/snapshots/agent` | Real-time agent-state seed snapshot |
| GET | `/v1/freshness` | Watermarks, complete-through and freshness state per fact domain |
| GET | `/v1/reconciliation` | Latest reconciliation results and variances |
| GET | `/v1/data-quality` | Tenant-facing data-quality page payload |
| POST | `/v1/dashboards` | Create or update a dashboard definition |
| POST | `/v1/saved-views` | Save a query with pinned metric versions |
| POST | `/v1/schedules` | Schedule delivery of a saved view |
| POST | `/v1/exports` | Request an export; returns a job |
| GET | `/v1/exports/{id}` | Export status, signed location and manifest |
| POST | `/v1/thresholds` | Define an alert threshold bound to `metric_key@version` |
| POST | `/v1/embed-tokens` | Mint a scoped embed token for one organisation |
| GET | `/v1/benchmarks` | Benchmark bands and citations per metric |
| POST | `/v1/restatements` | Request an audited history recompute |
| GET | `/v1/query-log` | The tenant's own query log and quota state |

**Events emitted**

`akili.analytics.metric_definition.published` · `akili.analytics.metric_definition.deprecated` · `akili.analytics.metric_variant.registered` · `akili.analytics.threshold.breached` · `akili.analytics.report.delivered` · `akili.analytics.export.completed` · `akili.analytics.freshness.degraded` · `akili.analytics.reconciliation.failed` · `akili.analytics.restatement.recorded` · `akili.analytics.topic.emerged`

**Events consumed:** every canonical domain in §0.7 — `conversation`, `voice`, `email`, `ticket`, `customer`, `routing`, `agent`, `ai`, `speech`, `knowledge`, `workflow`, `sla`, `qa`, `wfm`, `gamification`, `campaign`, `billing`, `identity`, `config`, `compliance`, `integration`.

**Failure modes**

| Mode | Detection | Behaviour | Blast radius |
|---|---|---|---|
| ClickHouse unavailable | Health probe, query errors | Historical tiles render Unavailable; live tiles unaffected (they come from `svc-realtime`); exports queue | Historical reporting only |
| ClickHouse slow (merge pressure) | Query p95 breach | Interactive queries shed to async with an explicit message; cache TTLs extended for closed ranges | Degraded, not down |
| Freshness watermark stale | Complete-through lag | Tiles render Delayed or Stale with the lag; alert; no number is presented as current | Trust preserved |
| Reconciliation variance | Nightly job | Data-quality event; affected domain marked Partial; ledger variance blocks the billing run | Scoped to the domain |
| Metric definition regression | Fixture tests in CI; golden-number regression | Publication blocked | None reaches production |
| Runaway tenant query | Quota and admission control | Query rejected with reason; tenant sees it in their query log | Isolated |
| Export flood | Quota | Queued and rate-limited; interactive class protected | Export latency only |
| Embed-token abuse | Rate limit, audit anomaly | Token revoked; organisation notified | Single organisation |

**Scaling.** Stateless API; scales on query concurrency and on scheduled-delivery fan-out. ClickHouse is the stateful limit (§11.10.7). Limits: concurrent interactive queries per tenant; rows returned per query; export bytes per period; dashboards, tiles, saved views, schedules and thresholds per tenant; subscriptions per session; registered metrics per tenant (platform metrics unlimited, tenant-derived metrics capped).

### 11.13.2 `job-ingest`

| Attribute | Detail |
|---|---|
| Purpose | Consume domain events from NATS JetStream, validate, enrich to dimensional keys, batch-load ClickHouse facts, maintain the R2 event journal, handle late arrivals and out-of-order events, run replay and backfill, and enforce additive schema evolution |
| Language | TypeScript (§0.5) |
| Inputs | NATS JetStream (all canonical domains); dimension snapshots from `svc-config` and `svc-identity`; retention classes from `svc-compliance`; fact schemas from `packages/contracts` |
| Outputs | ClickHouse fact rows and the materialised-view cascade; R2 append-only journal; dimension upserts including inferred placeholders; dead-letter records; lag, watermark and data-quality telemetry |
| Hard dependencies | NATS JetStream, ClickHouse, R2, Valkey (dedup and dimension cache) |
| Soft dependencies | `svc-config`, `svc-identity`, `svc-compliance`, `svc-audit` |
| SLO | **99.9%** availability; **event→queryable p95 < 10 s** (operated internally at 6 s); **zero event loss**; late arrivals to 24 h correctly re-aggregated (§0.11) |
| Cost budget | ≤ **$0.02 per 1,000 interactions** ingested and made queryable |
| Data stored | Facts, aggregates and dimensions in ClickHouse; the raw event journal in R2; consumer offsets in JetStream; dedup id set and dimension cache in Valkey; dead-letter records in Postgres |

**Key APIs** (operator and internal; no tenant-facing surface)

| Method | Path | Purpose |
|---|---|---|
| GET | `/v1/ingest/lag` | Per-stream consumer lag, watermark and complete-through per tenant |
| GET | `/v1/ingest/streams` | Registered consumers, target tables and health |
| POST | `/v1/ingest/replay` | Replay a stream range, or a tenant and range from the R2 journal, into a shadow table |
| POST | `/v1/ingest/backfill` | Recompute derived aggregates for a range without re-ingesting |
| GET | `/v1/ingest/dlq` | Inspect dead-lettered events with raw payloads |
| POST | `/v1/ingest/dlq/{id}/retry` | Retry after a contract or mapping fix |
| GET | `/v1/ingest/schema` | Registered fact schemas and `schemaversion` coverage per table |
| POST | `/v1/archive/verify` | Verify R2 journal integrity and completeness for a range |
| GET | `/v1/ingest/quality` | Duplicate rate, inferred-dimension rate, null rates, cardinality growth |

**Events emitted:** `akili.analytics.ingest.lagging` · `akili.analytics.event.dead_lettered` · `akili.analytics.replay.completed` · `akili.analytics.backfill.completed` · `akili.analytics.schema.violated` · `akili.analytics.archive.verified`

**Failure modes**

| Mode | Detection | Behaviour |
|---|---|---|
| ClickHouse insert failure | Insert error, ack stall | Stop acking; lag grows; **zero loss**; freshness degrades truthfully |
| Consumer lag from producer burst | Lag metric | Horizontal scale on lag; per-domain isolation so voice bursts do not delay ticket freshness |
| Schema-invalid event | Validation failure | Dead-letter with raw payload; alert; **never infer, never drop** |
| Dimension miss | Lookup failure | Inferred placeholder row; reconciliation corrects; ingestion never blocks |
| Duplicate storm | Duplicate-rate metric | Absorbed by two-layer dedup; producer investigated |
| Late arrival beyond 24 h | `ingest_time − event_time` | Accepted, flagged, excluded from automatic re-aggregation; restatement required |
| R2 unavailable | Write failure | ClickHouse path continues; journal writes buffered and retried; alert, because rebuild capability is degraded |
| Merge/part pressure | Part count, throttling | Increase linger, reduce partitions touched, scale merge capacity |
| Replay collision | Shadow-table lock | Serialised per table per tenant; concurrent replay rejected |

**Scaling.** Stateless consumers, one group per fact family, partitioned by tenant hash so ordering independence is preserved (the deterministic fold in §11.2.6 makes ordering irrelevant). Scales horizontally on JetStream consumer lag. Limits: batch size, in-flight batches per worker, concurrent replay jobs per cell, and a per-tenant replay rate cap so a rebuild cannot starve live ingestion.

---

## 11.14 MVP / V1 / V2 / Enterprise split

| Capability | MVP | V1 | V2 | Ent |
|---|---|---|---|---|
| `job-ingest` with dedup, late arrivals to 24 h, deterministic fold, day partitions | ✅ | | | |
| Metric registry with ~35 core definitions, business definitions, versioning, fixtures gate | ✅ | | | |
| SCD Type 2 on agent, queue, team, organisation, language from day one | ✅ | | | |
| ClickHouse single node; interval, daily and monthly aggregate cascade | ✅ | | | |
| Real-time wallboard and supervisor dashboard via `svc-realtime`, snapshot-then-delta, < 10 s | ✅ | | | |
| Fixed dashboards: agent, team leader, operations manager | ✅ | | | |
| CSV/Excel export with manifest; freshness indicator; nightly reconciliation on interactions and tickets | ✅ | | | |
| Ticket metric set (Annex A §A.20) and the service, handling, volume and agent-state sets | ✅ | | | |
| Custom report builder with comparison periods and drill-through | | ✅ | | |
| Saved views, scheduled delivery, threshold alerting with hysteresis | | ✅ | | |
| Full AI metric set with the Verified / Contained / Assisted split and ledger reconciliation | | ✅ | | |
| Per-language metric set, WER proxy, tier dimensioning | | ✅ | | |
| Interaction analytics: deterministic pre-pass plus 100% screening, exception deep tier | | ✅ | | |
| BPO per-organisation dashboards, per-organisation SLA variants, embedded client views | | ✅ | | |
| R2 event journal, journal replay, projections, per-tenant quotas, result cache | | ✅ | | |
| `interval_actual` contract to `svc-wfm`; QA and knowledge feeds | | ✅ | | |
| Tenant-authored derived metrics with fixtures | | | ✅ | |
| Emerging-topic detection and root-cause cost attribution | | | ✅ | |
| Warehouse push (Parquet to customer storage; managed warehouse sync) | | | ✅ | |
| Predictive metrics: projected end-of-day service level, breach probability, churn risk | | | ✅ | |
| Anonymised cross-tenant benchmarking, opt-in | | | ✅ | |
| Separate export/ad-hoc node pool; observability cluster separated | | | ✅ | |
| Mobile supervisor dashboards | | | ✅ | |
| Federated cross-cell roll-up at aggregate grain | | | ✅ | |
| Dedicated ClickHouse cluster per tenant | | | | ✅ |
| Contractually frozen metric definitions per organisation, with amendment workflow | | | | ✅ |
| Regulator-ready attestation exports with signed manifests | | | | ✅ |
| Cross-organisation benchmarking within a BPO tenant | | | | ✅ |
| Analytics in a dedicated jurisdiction cell, with cross-cell aggregation explicitly unavailable | | | | ✅ |

**The minimum credible analytics for a first paying customer** is three things: a live wallboard whose numbers match what the floor can see with its own eyes; a service-level and volume report that survives an argument with the customer's own operations director; and an export. Everything else can wait. What cannot wait, and is therefore in MVP despite being invisible in a demo, is the **metric registry** and **SCD Type 2 on agent and queue** — both are unretrofittable, and shipping without them guarantees a rewrite plus a credibility loss the second a customer renames a queue or moves an agent between teams.

**What they will immediately ask for next**, in the order they actually ask:

1. *"Why does this number differ from my old system?"* — which is a semantic-layer question, and the answer is already built: here is the definition, here is the drill-through, here is the reconciliation.
2. A custom report, because the fixed dashboards will not match their existing spreadsheet.
3. Scheduled email delivery to a manager who will never log in. This is worth more to the buyer than it looks and costs a week.
4. Per-client dashboards, if they are a BPO — and they usually are, in this market.
5. Interaction analytics, once they trust the operational numbers. Never before.

**Deliberately out of scope at MVP:** the report builder, interaction analytics, cross-tenant benchmarks, predictive metrics. A report builder over an incomplete registry does not produce insight; it produces wrong numbers faster, and at greater volume, with the customer's name on them.

---

## 11.15 Testing

| Test | Method | Pass criteria |
|---|---|---|
| **Metric definition unit tests** | A hand-computed fixture corpus per metric version: a synthetic tenant-day including an abandon at 19.9 s against a 20 s target, a call transferred twice, a conference, a chat handled concurrently with two others, an interaction spanning midnight, a ticket reopened twice, a survey arriving 6 days late, a queue with zero traffic, and a queue with one contact | Every metric matches the hand-computed value exactly. **A metric version without fixtures cannot be published** — enforced as a publication gate, not a convention |
| Golden-number regression | The whole registry computed over a frozen dataset, output diffed in CI | Any change requires an explicit version bump and an acknowledged diff; an unexplained diff fails the build |
| **Reconciliation against OLTP** | Seeded multi-tenant Postgres dataset; events generated from it; analytics compared with OLTP-computed truth | Counts and sums equal with **zero tolerance**; ledger reconciliation variance zero; agent-state seconds within ±1 s per agent-day with zero gaps or overlaps |
| **SCD correctness** | Agent moves team mid-month; queue renamed; team hierarchy reorganised; scorecard version published; organisation renamed; retroactive team correction applied | Prior-period reports byte-identical; as-was is the default and as-is is available and labelled; no fact row re-keyed; the retroactive correction produces a restatement candidate and does not silently change history |
| **Timezone and DST** | Tenant on Europe/London with organisations on Africa/Nairobi and Africa/Lagos; spring-forward and fall-back days; a queue with a 23-hour and a 25-hour business day | 92 and 100 intervals respectively with no duplicate or missing bucket; per-day means divide by realised interval count; SLA day boundaries per organisation; a scheduled report fires exactly once on both days |
| **Late arrival** | Inject events at +1 min, +2 h, +23 h, +25 h | Re-aggregation inside 24 h with no marker; `late_beyond_window` flag and no automatic re-aggregation beyond it; aggregate equals a full recompute in every case |
| **Replay determinism** | Replay a full day from the R2 journal into a shadow table | Byte-identical aggregates and byte-identical `fact_interaction` rows. This is the single most valuable test in this part: it is the proof that rebuild is safe |
| Out-of-order robustness | Shuffle each sampled interaction's event set through many permutations | The assembled fact row is identical regardless of arrival order |
| Deduplication | Deliver every event three times with the same id, and once with a mutated payload under the same id | Exactly one row; the mutation raises a data-quality alert rather than being silently absorbed |
| Schema evolution | Add a field, rename a field, change a type, remove a field, and replay across the boundary | Additive changes queryable; renamed field readable through both columns during parallel run; a range predating a field returns **Partial**, never a number over an inconsistent population |
| **Freshness SLO** | Sustained and burst load; then induce ClickHouse slowness | Event→queryable p95 < 10 s (internal target 6 s); dashboard freshness < 10 s; and under induced slowness the freshness indicator degrades **truthfully** — it must not claim Live, and must not claim Stale when it is Live |
| Back-pressure | Stop ClickHouse for 10 minutes under load | Zero event loss; lag recovers; no duplicate rows after recovery; no producer blocked or slowed; freshness state accurate throughout |
| **Query performance regression** | A frozen 13-month, ~1.5bn-row dataset and a fixed suite of ~40 representative queries across all eight patterns in §11.10.1 | Historical p95 < 3 s; every query within its bytes-read budget; aggregate hit rate > 95%; **CI fails on a > 20% regression in bytes read** — bytes read is a far more stable signal than wall time on shared hardware |
| **Permission tests for multi-level BPO reporting** | For every route — query, drill-through, export, schedule, embed, dimension-value lookup, webhook payload, alert body, error message, query log | Organisation A cannot observe organisation B's facts, dimension values, agent names, or existence; agent-grain occupancy, utilisation, adherence and shrinkage are refused to an organisation viewer; roll-up requires the entitlement; an embed token cannot be widened by parameter tampering; a "no access" is indistinguishable from a "does not exist" |
| Cross-tenant isolation | Every fact and dimension table, every API route, every cached result key | Cross-tenant reads impossible. **Mandatory and non-waivable** per §0.13.3 |
| Metric version pinning | Publish a major version while a pinned schedule and a saved view exist | The pinned artefacts produce unchanged output; a restatement marks them superseded; a trend crossing the boundary renders a break, not a spliced line |
| Suppression and null policy | Zero denominator, denominator below minimum support, no data at all | Renders "—" with a reason; never 0, never 100%, never omitted from the response silently |
| Drill-through reconciliation | For a sample of every metric kind, compare the tile value to the drill-through row count or sum | Exact agreement. Any mismatch is a P1 |
| Redaction verification | Inject synthetic PANs, national IDs and bank details into transcripts, notes, summaries, cluster labels and representative excerpts; scan every ClickHouse table, every export, every cached result and the R2 journal | **Zero** unredacted PAN or PII persisted anywhere in the analytics estate |
| Retention and erasure | DSAR erasure against a customer with interactions inside an MGA Art. 19 and a PCI Req. 10 obligation; class expiry across ClickHouse and the R2 journal | Identity removed, aggregates unchanged; regulatory retention wins on the compliance record; journal deleted on the same schedule as the source |
| Cost regression | Replay a fixed 10k-interaction corpus through ingest and interaction analytics | Ingest ≤ $0.02 per 1,000 interactions; interaction analytics blended ≤ $0.005 per interaction; deep-tier share ≤ 10% |
| Contract tests | OpenAPI documents and event schemas from `packages/contracts`; TS and Python clients regenerated; consumer-driven contracts for `svc-wfm`, `svc-qa`, `svc-billing`, `svc-knowledge` | Green per §0.13.1; additive-only evolution enforced in CI |
