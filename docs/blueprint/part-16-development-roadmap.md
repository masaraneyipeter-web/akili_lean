# PART XVI — DEVELOPMENT ROADMAP (DAY 0 TO PRODUCTION)

**Status:** Planning document. Subordinate to Part 0 (binding). Sprint-level detail lives in **Part XVII**; gate mechanics live in **Part XVIII**; environment and cell topology live in **Part XIX**; unit costs live in **Part XX**; the commercial motion this roadmap serves lives in **Part XXI**; the risks it runs live in **Part XXII**.

**Team assumption throughout:** two founders (CEO/commercial, CTO/engineering) plus **3 engineers at Day 0, growing to 6–8 by month 12–18**, with Claude Code as an implementation force multiplier. Loaded engineer cost is taken at **$3,500/month** (Part XX assumption A-27) wherever a cost is stated.

---

## 16.1 What this part is, and what it deliberately is not

This part gives the **phase-level shape** of the build: the order, the reasoning behind the order, the gates between stages, the calendar, the staffing, and the honest assessment of elapsed time. It does not enumerate sprints, stories or acceptance criteria — Part XVII does that, and duplicating it here would create two documents that drift apart within a month.

Three structural decisions are made here and are relied on by every later section.

| Decision | Statement | Consequence |
|---|---|---|
| **Twenty phases, six stages, five gates** | The twenty named phases are grouped into six stages. A gate sits at every stage boundary and maps onto a numbered gate in Part XVIII §18.13 | Nobody has to hold twenty transitions in their head. Five decisions punctuate eighteen months |
| **Four of the twenty phases are spines, not blocks** | **Deployment, Analytics, Security and Testing** are continuous from the first sprint to the last. Each has a named phase window where its *step change* lands, but each is instrumented from Sprint F1 | A spine that is scheduled as a block gets deferred under pressure and then cannot be retrofitted. §16.2 principle S9 explains why analytics specifically cannot be added later |
| **Digital before voice, unconditionally** | The MVP is a digital-only product. Voice is a Stage 4 phase | This single choice is what makes an 18-month plan credible for a team this size. §16.2 principle S6 defends it |

---

## 16.2 The sequencing logic

The order is not a preference. It falls out of nine dependency principles, each of which forbids a particular reordering. Stated as principles rather than as a list of tasks, because the principles survive re-planning and a task list does not.

### S1 — Nothing exists before the contract package exists

Part 0 §0.2 principle 2 makes every service callable only through a published contract, and §0.13.1 makes contract commitment a condition of every sprint's completion. That is not a documentation habit; it is the mechanism by which a three-person team parallelises at all. Two engineers can build `svc-routing` and `web-agent` simultaneously only if the work-item contract is settled first. Therefore `packages/contracts`, the codegen pipeline for TypeScript and Python, and the contract-test harness are the **first thing built after Architecture closes**, before any domain service. A team that starts with a service and back-fills the contract has chosen serial development and will discover it in month five.

### S2 — Tenancy and identity are load-bearing walls, not features

`tenant_id` **and** `organization_id` on every row, with forced Row-Level Security on both keys, is declared non-retrofittable in Part 0 §0.6. The organisation key exists for the BPO model, which Part XXI §21.9 makes the primary named channel. A schema shipped without the organisation key does not need a migration later — it needs a rewrite of every query, every projection, every ClickHouse table and every RLS policy in the system. Identity follows immediately, because the RLS predicate is populated from an authenticated principal and there is no way to test isolation without one. **Foundation therefore ends with a generated cross-tenant isolation test running against every table in CI** (Part XVIII §18.13.1 criterion 4, non-waivable), and that capability is a Stage 1 exit criterion.

### S3 — The event bus and the outbox precede every state change

Part 0 §0.2 principle 4 splits facts from questions: state changes emit CloudEvents, queries are API calls. Part 0 §0.3 makes the transactional outbox the CDC mechanism. Any domain service written before the outbox pattern exists will emit events from application code as a side effect, will lose them on rollback, and will need every write path re-plumbed. The outbox is a Foundation artefact, in the shared package, used by the first domain service and every one after it.

### S4 — Observability is an exit criterion, never a follow-up sprint

Part 0 §0.2 principle 10 says a service is not done until its traces, metrics, logs, health checks and SLO alerts exist. The practical reason is arithmetic: at V1 there are 37 services, and a team of six cannot debug an emergent latency problem across 37 uninstrumented services. The commercial reason is that Part 0 §0.11's SLOs are contractual at Part XXI's Growth tier and above, and **a commitment we have not measured is not made** (Part XVIII §18.13.5 criterion 17). SigNoz, the OTel collector topology and the SLO recording rules are Stage 1, not Stage 3.

### S5 — Routing must precede AI, because AI needs somewhere to hand over to

This is the most frequently inverted dependency in AI-first contact-centre builds, and inverting it is fatal. Part 0 §0.10.6 states that an explicit customer request for a human is honoured **immediately and unconditionally on every channel**, and §0.10.7 makes a guardrail compliance signal a hard interrupt that stops resolution and hands to a qualified human. Both are absolute. Both are unimplementable without a work-item model, a queue, a presence service and an agent who can receive an offer. An AI agent built before the ACD exists has exactly one failure mode available to it — apologise and end the conversation — which is precisely the behaviour Part 0 §0.2 principle 6 forbids. **Sequence: universal work item → queue and routing runtime → presence → agent desktop offer/accept → human handover proven end to end → only then the AI orchestrator.** The AI phase inherits a working escape hatch rather than promising one.

### S6 — Voice comes after digital, because the digital loop validates the AI stack at a tenth of the complexity

A digital AI conversation exercises `gw-channel`, `svc-conversation`, `gw-llm`, `svc-ai-orchestrator`, `svc-rag`, `svc-guardrail`, `svc-language`, `svc-aiops`, the disclosure primitive, the Resolution Ledger and the handover path. A voice AI conversation exercises all of that **plus** Kamailio signalling, carrier interconnect and KYC-gated number provisioning, LiveKit SIP and SFU media, jitter and codec handling, barge-in and turn-taking, streaming STT partials, TTS time-to-first-byte, DTMF masking windows, recording capture and redaction, and a TTFAB budget with, per Part 0 §D5, **no slack at all** — an optimised component budget of 670–1,450 ms against an industry median P50 of 1.4–1.7 s.

Three further facts make the ordering non-negotiable for this team. First, Part 0 §0.9 shows that the five commercially interesting indigenous languages are **T4 for voice and T1 for text** — a Swahili chat is fully AI-serviceable today; a Swahili call is human-only until synthesis exists. Second, Part XIX §19.14 confirms there is **no GPU at MVP**, so the self-hosted speech tier that unblocks those languages cannot exist before V1. Third, Part XXI §21.10.1 makes the digital AI agent on WhatsApp and web chat the commercial wedge, priced per verified resolution with no migration required — so digital-first is also the fastest route to a signature. Building voice first would mean spending the runway on the hardest engineering to reach the slowest sale.

### S7 — The ticket SLA clock is proven before anything is allowed to depend on it

`svc-sla` carries a **± 5 second timer-accuracy objective** (Part 0 §0.11) and at MVP runs on BullMQ over Valkey, because Temporal is deliberately deferred to V1 (Part 0 §0.3). Part 0 acknowledges this openly: the objective is demanding on BullMQ, which is why a per-minute deadline reconciliation sweep exists so that a missed scheduler wake-up degrades to a *late* notification rather than a *lost* obligation.

The reason this must be proven early is the dependency fan-out. Escalation chains, `svc-workflow` triggers, breach prediction, supervisor alerting, QA sampling windows, WFM adherence intervals, the Resolution Ledger's reopen window and every contractual response-time commitment in a customer's SLA policy all read the clock. A timer defect discovered after four of those consumers exist is four investigations, not one. **The proof is explicit and belongs to Stage 2: a soak test that kills Valkey mid-flight and demonstrates zero lost obligations and late notifications below 0.05% of due events.** Until that evidence exists, no consumer may treat a timer as authoritative.

### S8 — Billing metering is built with the feature it measures, never after it

Part 0 §D6 makes the Resolution Ledger a first-class, auditable, exportable domain object and states plainly that buyers will contest it. Part XXI §21.5 builds an entire dispute mechanism on top of it and Part XXI §21.10.4 tracks resolution dispute rate as a P1-class commercial signal with a **< 1.5% target**. Part XVIII §18.13.5 criteria 11 and 12 require the ledger to reconcile to 100% and to reconcile against OLTP for **14 consecutive days** before Production Entry. None of that is achievable retroactively, because the evidence a customer disputes is the per-turn provenance captured at the time. The metering and the ledger row are therefore written in the same sprint as the AI turn that produces them.

### S9 — Analytics is instrumented from the first sprint, and this is not negotiable

Four independent reasons, none of which is "dashboards are nice".

| Reason | Mechanism | What retrofitting costs |
|---|---|---|
| **The event contract shape is decided by the analytics grain** | `job-ingest` projects CloudEvents into ClickHouse; Part 0 §0.11 requires event-to-queryable p95 < 6 s and zero event loss, with late arrivals to 24 h re-aggregated | Discovering in month 10 that an event lacks a dimension the metric needs means a new `schemaversion` and a parallel-run migration (Part 0 §0.7), on live data |
| **History cannot be recreated** | ClickHouse can only aggregate events that were emitted | Every month of un-instrumented operation is a permanent hole in the customer's trend line and in our own SLO evidence |
| **The reconciliation requirement is absolute** | Part 0 §0.11 demands **zero reconciliation variance** against OLTP and against the Resolution Ledger; "a wrong number is worse than a missing number" | A reconciliation harness written after the fact is a forensic exercise across two stores with different histories |
| **The pilot's ROI case has an eight-week lead time** | Part XXI §21.11.4 requires a **certified pre-AI baseline frozen before day 1** of any pilot, and Part IX §9.12 requires it **≥ 8 weeks before launch** | If the ingestion path for a customer's historical contact data is not working two months before pilot start, the pilot either runs without a baseline — making the ROI arguable and the invoice disputable — or slips by a quarter |

The last row is the one founders miss. **Analytics is on the critical path to first revenue not because of dashboards but because of the baseline freeze.**

### Sequencing principles restated as prohibitions

| # | You may not | Because |
|---|---|---|
| S1 | Write a service before its contract is in `packages/contracts` | Parallelism collapses; §0.13.1 fails |
| S2 | Create a table without `tenant_id`, `organization_id` and an RLS isolation test | Not retrofittable (§0.6) |
| S3 | Emit an event from application code outside the outbox | Events are lost on rollback (§0.3) |
| S4 | Declare a service done without traces, RED metrics, health checks and an SLO alert | §0.2 principle 10; §0.11 becomes unprovable |
| S5 | Ship an AI surface before human handover works on that channel | §0.10.6 and §0.10.7 are absolute |
| S6 | Start voice before a digital AI conversation is contained, verified, billed and escalated in production | Ten times the surface, no additional validation |
| S7 | Let a second consumer depend on the SLA clock before the Valkey-loss soak passes | One investigation becomes four (§0.11) |
| S8 | Ship a billable event without its ledger row and provenance | §D6; 14-day reconciliation (§18.13.5) |
| S9 | Defer analytics instrumentation to "when there is data" | The baseline freeze has an 8-week lead time (§9.12) |

---

## 16.3 The stage and phase map

Six stages, twenty phases, five gates. Durations are elapsed calendar, not effort.

| Stage | Name | Window | Phases | Gate at exit | Part XVIII gate |
|---|---|---|---|---|---|
| **0** | Discovery & Architecture | M0.0 – M1.5 | P01 Discovery · P02 Architecture | **G0 — Architecture Baseline** | — (new; defined in §16.9) |
| **1** | Foundation | M1.5 – M4.5 | P03 Foundation · P04 Deployment · P05 Analytics *(spine start)* | **G1 — Foundation Ready** | §18.13.1 cadence begins |
| **2** | MVP Core (digital, human-served) | M4.5 – M9.5 | P06 Core Platform · P07 Omnichannel · P08 ACD · P09 Agent Desktop · P10 Ticketing · P11 Human Handover | **G2 — Digital Core Feature Complete** | §18.13.2 Gate 2 |
| **3** | MVP Completion & Pilot | M9.5 – M15.0 | P12 AI · P13 Email · P14 Security · P15 Testing · P16 Pilot | **G3 — Pilot Entry, then Pilot Exit** | §18.13.3 Gate 3 → §18.13.4 Gate 4 |
| **4** | V1 | M13.0 – M18.0 | P17 Voice · P18 Production | **G4 — Production Entry** | §18.13.5 Gate 5 |
| **5** | V2 / Enterprise | M18.0 – M26.0+ | P19 WFM · P20 QA *(+ campaign, gamification, hard-localisation cells)* | **G5 — Enterprise Readiness** | §18.13.6 Gate 6 |

Stages 3 and 4 deliberately overlap between M13 and M15: the pilot runs while the voice build starts. That overlap is the single riskiest scheduling choice in this plan and §16.8 states the condition under which it is permitted (the fifth engineer must be in post) and §16.13 names it as the most likely source of slip.

---

## 16.4 Phase specifications

Each phase carries: duration, objective, entry criteria, exit criteria, team shape, the split between parallelisable and serial work, and its dominant risk. Team abbreviations follow Part XVIII: **CTO**, **PLT** (platform/SRE), **PDE** (product engineer), **AIE** (AI engineer), **VOE** (voice/SIP engineer), **CE** (customer engineer), **EXT** (external), **CEO** (commercial).

### Stage 0 — Discovery & Architecture

#### P01 — Discovery (M0.0 – M1.0, 4 weeks)

| Aspect | Specification |
|---|---|
| **Objective** | Convert the blueprint's assumptions into either evidence or a named risk, and start every long-lead-time external process. Discovery is not requirements-gathering — the blueprint is the requirements. It is **falsification**. |
| **Entry** | Part 0 v1.2 accepted as binding. Two founders available. Company entity and bank account exist (Africa's Talking and Meta onboarding both require them). |
| **Exit** | Three to five design-partner prospects named and qualified (§16.6.1); the eleven Discovery questions answered or explicitly deferred with an owner (§16.6.2); every long-lead process *started* with a dated reference (§16.6.3); regulatory registrations filed or scheduled (§16.6.4); beachhead chosen and written down; trademark clearance search on AKILI commissioned. |
| **Team** | CEO + CTO full-time. Engineers 1–3 onboard during this window and spend it on the P02 spikes, not on Discovery. |
| **Parallel** | All commercial, carrier, vendor and regulatory conversations run in parallel and must — the KYC and BSP clocks are the binding constraint, not our effort. |
| **Serial** | Beachhead choice is serial and gates the residency work in P02. |
| **Risk** | Discovery becomes a research project. **Counter: it is time-boxed to four weeks and its exit is a set of started processes, not a document.** |

#### P02 — Architecture (M0.5 – M1.5, 4 weeks, overlapping P01)

| Aspect | Specification |
|---|---|
| **Objective** | Turn Part 0's decisions into buildable artefacts: the contract skeleton, the repository, the ADR set, and four de-risking spikes that could each invalidate a Part 0 decision. |
| **Entry** | P01 running; three engineers onboarded; monorepo and CI account provisioned. |
| **Exit** | Monorepo per Part 0 §0.12 with pnpm/Turborepo and `uv` workspaces building green; `packages/contracts` skeleton with codegen producing TypeScript and Python clients; the work-item, conversation, message, ticket and event-envelope contracts drafted and reviewed; ADR-001 (self-hosting) and ADR-002 (dual-queue MVP) written and accepted; **four spikes completed with written findings** — (a) accented-English STT bake-off, (b) local-termination call test, (c) LiveKit SIP + Kamailio hello-world, (d) a throwaway voice-agent prototype on Vapi or Retell purely to calibrate latency expectations, as Part 0 §0.4 explicitly permits for pre-MVP validation. |
| **Team** | CTO leads. PLT on repo, CI and the Kamailio spike. AIE on the STT bake-off. PDE on the contract skeleton. |
| **Parallel** | All four spikes are parallel and independent. Contract drafting is parallel to spikes. |
| **Serial** | Contract review is serial and is the CTO's bottleneck; it is also the highest-leverage hour in the whole project. |
| **Risk** | Spike results contradict Part 0 — for example, Azure quotes an unaffordable rate, or a Lagos call test shows unusable jitter. **This is a success, not a failure: it is exactly what the spikes are for, and it is cheaper here than in month twelve.** A contradicted decision becomes a superseding ADR before Foundation starts. |

### Stage 1 — Foundation

#### P03 — Foundation (M1.5 – M4.5, 12 weeks)

| Aspect | Specification |
|---|---|
| **Objective** | Build the walls that cannot be moved: tenancy, identity, configuration, the event backbone, the outbox, the shared packages, and the isolation test generator. |
| **Entry** | G0 passed. Contract codegen green. SRE-capable engineer in post (ADR-001 precondition). |
| **Exit** | `svc-identity` fronting Keycloak with the hybrid realm strategy of Part 0 §0.3 (dedicated realm only where a tenant requires its own SSO/SCIM isolation); `svc-config` serving versioned tenant configuration with a < 30 ms cached read; `svc-audit` append-only with the blocking/spooling split of Part 0 §0.11 implemented and tested; NATS JetStream with subject hierarchy and the outbox publisher; `packages/tenancy`, `auth`, `telemetry`, `testing` published; **a generated RLS isolation test for every table, failing the build if a table is added without one**; the `t-bpo` multi-organisation fixture from Part XVIII §18.4.4 exists; Postgres with a synchronous standby and a demonstrated failover. |
| **Team** | PLT lead (tenancy, Keycloak, NATS, Postgres, the isolation generator). PDE on `svc-config`, `svc-audit`, shared packages. CTO on contracts and review. AIE splits to P05. |
| **Parallel** | Identity, config and the event backbone are three independent tracks after the contracts land. |
| **Serial** | `packages/tenancy` is serial ahead of every service. The isolation-test generator is serial ahead of Stage 2 — building it after ten tables exist means retro-fitting ten tests and trusting them. |
| **Risk** | Foundation over-runs because it is invisible and unsellable, and the founders' instinct is to cut it. **Counter: G1's exit criteria are mechanical and evidence-based, and the isolation generator saves more time in Stage 2 than it costs here.** |

#### P04 — Deployment (M1.5 – M3.5 as a phase; continuous thereafter)

| Aspect | Specification |
|---|---|
| **Objective** | Make every environment reproducible from git and make deployment boring, at the MVP footprint of Part XIX §19.14 — three OVH machines plus a small second control-plane node. |
| **Entry** | G0 passed. OVH order placed in P01 (lead time is real — Part XIX §19.12.3). |
| **Exit** | OpenTofu per-cell modules; Helm chart per service plus an umbrella; ArgoCD app-of-apps; the Part XIX §19.4.5 bootstrap sequence executed from zero to serving traffic **twice**, the second time by someone who did not write it; SOPS + age + External Secrets working; PR preview environments; trunk-based CI with the heavy PR pipeline that compensates for staging sharing hardware with development. |
| **Team** | PLT owns entirely. |
| **Parallel** | Fully parallel to P03 after the first week. |
| **Serial** | The cell bootstrap is serial ahead of any integration test that needs real Postgres, NATS, Valkey and ClickHouse — which Part 0 §0.13.2 makes mandatory. |
| **Risk** | Hardware lead time. **Counter: order in Discovery week 1, and keep the development cell on a single node until the order lands.** |

#### P05 — Analytics (M2.5 – M4.5 as a phase; continuous thereafter; Analytics Pro at Stage 5)

| Aspect | Specification |
|---|---|
| **Objective** | Stand up the measurement spine before there is anything to measure: ClickHouse, `job-ingest`, the metric definition registry, the reconciliation harness, and SigNoz on the same engine. |
| **Entry** | Event envelope contract frozen. Cell bootstrap available. |
| **Exit** | ClickHouse single node; `job-ingest` consuming JetStream with idempotency on event `id`, late-arrival handling to 24 h and R2 archival; **event-to-queryable p95 measured at < 6 s** (Part 0 §0.11 — deliberately tighter than the 10 s dashboard budget because the two compose serially); the metric definition registry with its first ten metrics; the **OLTP↔ClickHouse reconciliation job running nightly and reporting zero variance**; SigNoz and Langfuse live; the historical-import path for a customer's pre-AI baseline data specified and smoke-tested with synthetic data. |
| **Team** | AIE lead (Python ingest and the reconciliation harness), PLT on ClickHouse and SigNoz. |
| **Parallel** | Fully parallel to P03. |
| **Serial** | The reconciliation harness is serial ahead of the Resolution Ledger in P12. |
| **Risk** | Treated as a Stage 3 concern and deferred. **Counter: S9. The baseline freeze has an eight-week lead time and the ledger has a fourteen-day reconciliation requirement; both are unrecoverable if this slips.** |

### Stage 2 — MVP Core (digital, human-served)

The objective of Stage 2 as a whole is a **complete digital contact centre with no AI in it**: a customer sends a WhatsApp message, it becomes a work item, it routes to a human on a real agent desktop, a ticket carries an SLA clock, and everything is audited, isolated, instrumented and reconciled. Shipping a human-served product first is not a detour. It is the escape hatch that Part 0 §0.2 principle 6 and §0.10.6 require, and it is independently sellable.

#### P06 — Core Platform (M4.5 – M6.5, 8 weeks)

| Aspect | Specification |
|---|---|
| **Objective** | The domain core: `svc-conversation` as system of record, `svc-customer` with identity resolution and consent, and the `api-gateway` edge with tenant resolution and rate limiting. |
| **Entry** | G1 passed. Isolation generator live. |
| **Exit** | Conversation and message state machine with threading, participants and read receipts, meeting write p95 < 150 ms and read p95 < 200 ms; customer profile with identity resolution, consent and **fully reversible merges**; Envoy edge with JWT introspection, tenant resolution and xDS-driven policy from `svc-config`; `svc-realtime` fan-out hub with the **separately classed offer-delivery subscription** required by Part 0 §0.11. |
| **Team** | PDE ×2 (the fourth hire lands here), CTO on contracts, PLT on the gateway. |
| **Parallel** | Conversation and customer are independent. The gateway is independent of both. |
| **Serial** | The conversation contract is serial ahead of P07 and P09. |
| **Risk** | Scope creep into Customer 360 and external CRM federation, which is a V1 concern. **Counter: the Stage 2 exit criterion is "a human can answer a WhatsApp message", and anything not on that path is deferred by default.** |

#### P07 — Omnichannel (M6.0 – M8.0, 8 weeks)

| Aspect | Specification |
|---|---|
| **Objective** | Own the channel layer, per Part 0 §D3 — the single biggest divergence from the closest observable competitor. Build `gw-channel`, the Connector SDK, and the first two connectors: **WhatsApp and web chat**. |
| **Entry** | Conversation contract frozen. WABA verified and BSP live (started in P01; **this is the item most likely to be late**). |
| **Exit** | Canonical message envelope; Connector SDK with a documented contract and a conformance suite; WhatsApp connector on 360dialog or Cloud API direct, with the **hard iGaming policy guard** of Part 0 §0.4 implemented in `gw-channel` rather than in a connector; `widget-web` under **60 KB gzip** with Shadow DOM isolation, verified on a throttled 3G profile; inbound ingest-to-ack p95 < 500 ms; zero message loss with retry to 24 h. |
| **Team** | PDE lead, second PDE on the widget. |
| **Parallel** | The widget and the WhatsApp connector are independent after the envelope lands. |
| **Serial** | The envelope is serial ahead of both connectors and ahead of P13 Email. |
| **Risk** | Meta onboarding, template approval and policy review are outside our control. **Counter: start in P01 week 1; keep web chat as the connector that proves the SDK so that a WhatsApp delay cannot block the phase.** |

#### P08 — ACD (M6.5 – M8.0, 6 weeks)

| Aspect | Specification |
|---|---|
| **Objective** | The universal work item and the routing runtime — the abstraction that makes "add a channel without redesigning the core" true (Part 0 §0.8). |
| **Entry** | Work-item contract frozen. `svc-config` serving queue and skill **definitions** (the ownership split in Part 0 §0.5 must be respected from the first commit: definitions in config, runtime state in routing). |
| **Exit** | Work item with all types including `ussd` at `concurrency_cost` 1.0; configurable routing with skills, priority, overflow and callback; `svc-presence` with channel concurrency limits and **100% agent-state timeline contiguity** — no gaps, no overlaps, because WFM adherence later depends on it; enqueue-to-offer p95 < 1 s; no work item unrouted beyond 60 s without an explicit overflow decision. |
| **Team** | PDE lead with CTO. |
| **Parallel** | Presence is parallel to routing. |
| **Serial** | Routing is serial ahead of P09 and, by S5, ahead of P12. |
| **Risk** | The routing engine becomes a rules language. **Counter: configuration over code means tenant-authored predicates, not a DSL; the MVP predicate set is queue, skill, language, priority and overflow, and nothing else.** |

#### P09 — Agent Desktop (M7.0 – M9.0, 8 weeks)

| Aspect | Specification |
|---|---|
| **Objective** | `web-agent` as a genuinely usable omnichannel workspace, plus a minimal `web-supervisor` wallboard and `web-admin` for the configuration surfaces that exist. |
| **Entry** | Routing offers deliverable over `svc-realtime`. Browser baseline confirmed against the design partner's fleet by the Environment Readiness Check. |
| **Exit** | Offer, accept, reject, reply, transfer, wrap and disposition on chat and WhatsApp; conversation history and customer context panes; presence and state control; keyboard-complete and passing an axe-class scan with zero critical findings; the **Environment Readiness Check shipped as a pre-sales and onboarding tool** reporting browser, RAM, resolution, audio devices and network quality. |
| **Team** | Frontend-leaning PDE lead, second PDE on the BFF and federated search fan-out. |
| **Parallel** | Admin and supervisor surfaces are parallel to the agent workspace. |
| **Serial** | The agent workspace is serial ahead of P11 and therefore ahead of P12. |
| **Risk** | The agent desktop is where a small team's velocity assumption most often breaks, because it is broad rather than deep and Claude Code helps less with interaction design than with services. **Counter: the fourth hire is deliberately frontend-leaning, and shadcn/ui is an owned component layer rather than a vendored one.** |

#### P10 — Ticketing (M8.0 – M9.5, 6 weeks)

| Aspect | Specification |
|---|---|
| **Objective** | `svc-ticket` and `svc-sla` — the connective layer, and the clock that S7 requires to be proven before dependants exist. |
| **Entry** | Conversation and work-item contracts frozen. Annex A reviewed. |
| **Exit** | Ticket lifecycle, custom fields and schemas, links, merge and split with the ledger-safe merge rules of Annex A, timeline and comments; SLA policy evaluation with start, pause, resume and breach prediction; **the S7 proof: a soak that kills Valkey mid-flight showing zero lost obligations and late notifications below 0.05% of due events**; business-hours and calendar handling across the target jurisdictions. |
| **Team** | PDE lead, PLT on the durability soak. |
| **Parallel** | Ticket CRUD is parallel to the SLA engine. |
| **Serial** | The SLA proof is serial ahead of any second consumer of the clock. |
| **Risk** | Timer accuracy on BullMQ under load. **Counter: ADR-002 accepts the dual-queue MVP with eyes open, the reconciliation sweep is the designed mitigation, and Temporal at V1 removes the class of defect entirely.** |

#### P11 — Human Handover (M9.0 – M9.5, 2 weeks)

| Aspect | Specification |
|---|---|
| **Objective** | Prove, before any AI exists, that a conversation can be escalated to a qualified human on every enabled channel, unconditionally, with full context. |
| **Entry** | P09 and P10 complete. |
| **Exit** | Handover with conversation history, customer context and a structured reason code; skill and language routing on handover with `required_language` set; **journey tests demonstrating that no retention loop exists on any channel**; the curated human-authored phrase bank for T4 acknowledgement, per Part 0 §0.9's enforcement rule, in place before the AI can reach a T4 language. |
| **Team** | PDE with CTO. |
| **Parallel** | Nothing. It is a short integration phase by design. |
| **Serial** | Entirely serial, and it is the gate on P12. |
| **Risk** | It is small enough to be skipped as "obviously working". **Counter: Part XVIII §18.13.4 criterion 7 makes it a zero-waiver Pilot Entry condition, so it is tested now or it blocks the pilot later.** |

### Stage 3 — MVP Completion & Pilot

#### P12 — AI (M9.5 – M12.5, 12 weeks)

| Aspect | Specification |
|---|---|
| **Objective** | The digital AI agent: the product. `gw-llm`, `svc-ai-orchestrator`, `svc-rag`, `svc-guardrail`, `svc-language`, `svc-knowledge`, `svc-aiops`, the disclosure primitive, and the Resolution Ledger in `svc-billing`. |
| **Entry** | G2 passed. Human handover proven on every enabled channel. Reconciliation harness green. |
| **Exit** | `gw-llm` with provider routing, **jurisdiction pinning with zero policy violations**, fallback chains, prompt caching and per-tenant budgets with soft-warn and hard-stop degrading to a cheaper tier; orchestrator with typed tiered tools per Part 0 §0.10.5, calibrated confidence, and the guardrail hard interrupt evaluated **before** response generation; `svc-guardrail` with PII/PAN recall > 99.5% and compliance-signal recall > 98%, **failing closed**; RAG with 100% citation validity; `svc-aiops` with the prompt registry, golden datasets, eval suites and promotion gates, and **100% of production traffic on a pinned prompt version**; the AI disclosure primitive, non-disableable, logged immutably; the language tier registry enforced, including the T4 prohibition; the Resolution Ledger producing Verified / Contained / Assisted classifications with per-line provenance; hallucination < 2% on the eval suite and correct-escalation rate > 95%. |
| **Team** | AIE lead, second AI-capable engineer or the CTO in the code, PDE on the ledger and the admin surfaces. |
| **Parallel** | Guardrail, RAG and the prompt/eval infrastructure are three independent tracks. The ledger is independent of all three. |
| **Serial** | The orchestrator loop is serial and single-owner; splitting it across two engineers costs more than it saves. |
| **Risk** | This is the phase where a small team most easily loses a month to non-determinism and eval churn. **Counter: Part XVIII §18.5 defines the methodology up front — sealed sets, per-language thresholds, κ calibration, cost and latency as test assertions — so quality is measured against a fixed instrument rather than an evolving opinion.** |

#### P13 — Email (M11.0 – M12.0, 4 weeks)

| Aspect | Specification |
|---|---|
| **Objective** | `svc-email`: MIME ingest and egress, thread reconstruction, attachment extraction, bounce and DMARC handling. |
| **Entry** | Message envelope frozen. Connector SDK proven by two connectors. |
| **Exit** | Ingest-to-conversation p95 < 30 s; **zero silent drops**; bounce classified within 5 minutes; thread reconstruction correct against a corpus of real-world malformed threads; attachments scanned and redaction-eligible. |
| **Team** | PDE, single owner. |
| **Parallel** | Fully parallel to P12. **This is the phase that exists to absorb a product engineer while the AI phase runs, and that is a legitimate reason for its position.** |
| **Serial** | Nothing depends on it inside Stage 3. |
| **Risk** | Email is deceptively deep — encodings, threading heuristics, quoted-reply stripping, deliverability reputation. **Counter: it is scoped to ingest, thread and reply, with no campaign or bulk sending, which belongs to `svc-campaign` at V1.** |

#### P14 — Security (M11.0 – M12.5 as a phase; baseline continuous from P03)

| Aspect | Specification |
|---|---|
| **Objective** | Convert continuous security practice into the evidence a pilot and a bank's vendor review both require, and close the specific commitments of Part 0 §D7. |
| **Entry** | Feature surface stable enough to test. Pen-test vendor booked (a four-to-six week lead time; book it in P09). |
| **Exit** | External penetration test with all critical and high findings remediated; the generated **negative authorisation sweep** across every endpoint returning zero successes; secrets clean of plaintext in git with per-cell key separation and one executed rotation; DTMF-masking and channel-separation design evidenced even though voice is not yet live, because the PCI descoping claim is a **pre-sales** artefact; SCC template, TIA generator and data-flow map generated by `svc-compliance` for the first EU-facing engagement; the jurisdiction-parameterised breach-clock pipeline live and tested, because Part 0 §D4's clocks — Zimbabwe 24 h, Rwanda 48 h then 72 h, Nigeria and Egypt 72 h, Uganda immediately — cannot be a runbook. |
| **Team** | PLT lead, EXT pen-test vendor, CTO on compliance artefacts. |
| **Parallel** | The pen test is parallel to remediation of earlier findings. |
| **Serial** | Remediation is serial ahead of Pilot Entry, which has zero waivable items. |
| **Risk** | Findings arrive late and are structural rather than superficial. **Counter: book the test to complete four weeks before the Pilot Entry gate, not one.** |

#### P15 — Testing (M11.5 – M12.5 as a phase; continuous from P03)

| Aspect | Specification |
|---|---|
| **Objective** | Assemble the Part XVIII Gate 3 evidence package: load, soak, chaos, AI evals on sealed sets, native-speaker language review, restore drill and migration rehearsal. |
| **Entry** | Feature freeze on the pilot scope. |
| **Exit** | Full load test at 100% of reference cell load with every SLO held; **24-hour soak with p99 drift ≤ 10% and flat resource curves**; the full chaos catalogue passed in staging; AI eval suite green on gate **and sealed** sets with the sealed result within 3 points of the gate result; native-speaker review complete for every offered language with zero "wrong meaning" or "offensive" findings; a full cell rebuilt from git plus backups with a measured RPO ≤ 5 min and RTO ≤ 60 min; migration rehearsal on a production-shaped copy. |
| **Team** | PLT lead, AIE on evals, EXT native-speaker panel. |
| **Parallel** | Load, chaos and evals run in parallel. The native-speaker panel is external and parallel, but has a two-to-three week turnaround and must be commissioned in P12. |
| **Serial** | Gate 3 is serial ahead of Gate 4. |
| **Risk** | The native-speaker panel is the item nobody schedules and it blocks a zero-waiver gate. **Counter: commission it at the start of P12, not the end of P15.** |

#### P16 — Pilot (M12.5 – M15.0, 10 weeks: 2 weeks onboarding, 60 days running)

Specified in full in §16.10.

| Aspect | Specification |
|---|---|
| **Objective** | Put real customers of a real customer through the platform, at bounded blast radius, and convert. |
| **Entry** | Part XVIII Gate 4 passed with **zero waivers**; signed pilot scope with numeric success criteria; certified pre-AI baseline frozen ≥ 8 weeks earlier; pilot invoice raised. |
| **Exit** | Written success criteria met or not met, with evidence; a signed 12-month contract or a documented, honest failure; 28 days of SLO attainment in the pilot cell begun. |
| **Team** | CTO as incident lead, CE as the customer's day-to-day contact, CEO on conversion. **The engineering team does not stop for the pilot — that is what the CE hire is for.** |
| **Parallel** | P17 Voice runs in parallel from M13, and this is permitted only if the fifth engineer is in post. |
| **Serial** | Conversion is serial ahead of Production Entry, because Part XVIII §18.13.5 criterion 1 requires a completed pilot with its exit criteria met. |
| **Risk** | The pilot never converts. §16.10.7 treats this as a first-order commercial risk with named counters. |

### Stage 4 — V1

#### P17 — Voice (M13.0 – M18.0, 20 weeks)

| Aspect | Specification |
|---|---|
| **Objective** | The full voice plane: `gw-voice`, `svc-telephony` as a carrier abstraction layer, `svc-recording`, `svc-transcript`, streaming speech through `svc-speech`, and the `ke-1`/`ng-1` media-and-inference satellites. |
| **Entry** | Digital AI proven in production with a real customer. VOE hire in post. Carrier contracts and KYC complete — started in P01, and if they are not complete this phase cannot start, which is why they are Discovery items. |
| **Exit** | Kamailio SBC with TLS, registrar and fraud controls; LiveKit SIP and SFU unifying PSTN and WebRTC; `svc-telephony` with pluggable carrier adapters, **least-cost routing, per-country regulatory document tracking and 100% CDR completeness**, per Part 0 §D1; recording with DTMF masking windows and **100% redaction coverage, zero unredacted PAN persisted**; streaming transcript within 500 ms of audio; **TTFAB p50 < 800 ms and p95 < 1,500 ms measured per country where a satellite exists**; the satellites live, each with at least one GPU — a GPU-less satellite is a media relay and does not satisfy Part 0 §D5; the first self-hosted TTS languages promoted out of T4. |
| **Team** | VOE lead, PLT on the satellites and the media topology, AIE on the speech router and the self-hosted tier. |
| **Parallel** | Signalling, media, the carrier layer and the speech router are four genuinely independent tracks — voice is the most parallelisable phase in the plan, which is why it is also the phase that most rewards the fifth and sixth hires. |
| **Serial** | Carrier provisioning is serial and external. The satellite build is serial ahead of publishing any Nigerian or Kenyan latency SLO. |
| **Risk** | Highest-variance phase in the plan. Carrier interop, jitter on African last-mile networks, and the TTFAB budget's total absence of slack are all outside our control. **Counter: publish no latency SLO for a jurisdiction without a footprint (Part 0 §0.6, a hard rule), and treat Jambonz as the documented fallback signalling path.** |

#### P18 — Production (M15.5 – M17.5, 8 weeks)

| Aspect | Specification |
|---|---|
| **Objective** | General availability in `eu-1` and `za-1` under a 99.95% platform commitment, with the operating posture of §16.11. |
| **Entry** | Pilot completed with criteria met; 28 consecutive days of SLO attainment; error-budget consumption < 50%; zero open P1s. |
| **Exit** | Part XVIII Gate 5 passed with zero waivers, including 14 days of clean analytics↔OLTP reconciliation, 14 days of 100% Resolution Ledger reconciliation, a DR drill in the production cell, a staffed and unannounced-page-tested on-call rota, and a **commitment matrix that exactly matches measured capability**. |
| **Team** | Whole team. Feature work is frozen for the first two weeks of hypercare. |
| **Parallel** | `za-1` build-out is parallel to `eu-1` GA. |
| **Serial** | Gate 5 is serial ahead of any enterprise contract. |
| **Risk** | Launching into a commitment we have measured in staging but not in production. **Counter: Gate 5 requires production-cell evidence for chaos experiments, DR and reconciliation — staging evidence is not accepted.** |

### Stage 5 — V2 / Enterprise

#### P19 — WFM (M18.0 – M22.0, 16 weeks)

| Aspect | Specification |
|---|---|
| **Objective** | Forecasting, staffing, scheduling, adherence and intraday — on the wedge list deliberately, because it is where seat pricing is defensible against Amazon Connect's $27/agent/month forecasting-and-scheduling charge and $12/agent/month evaluations charge. |
| **Entry** | 100% contiguous agent-state timelines from `svc-presence` for at least one quarter — without that history there is nothing to forecast from. A customer with a capacity-planning problem, per Part XXI §21.10.2 stage 5. |
| **Exit** | Erlang C **and** Erlang A with per-queue patience estimated from the tenant's own abandonment-versus-wait curve rather than a global constant; **WAPE < 15% at interval grain**; MAPE < 15% at daily grain for queues averaging ≥ 50 contacts/day; bias within 3%; the calibration defaults of the research — AHT 4–7 min, FCR 70–85%, abandonment 2–5%, ASA ~28 s, occupancy target **78%** with a hard-cap warning at 85%, shrinkage 32.5% within a 30–35% band; schedules cached into routing and presence on publication so that a 99.5% service never sits in a 99.99% path. |
| **Team** | AIE or a data-capable hire, PDE on scheduling UI. |
| **Parallel** | Forecasting and scheduling are separable; the solver, labour-law content and HRIS/payroll are buy or integrate per Part 0 §0.2 principle 7. |
| **Serial** | Adherence depends on presence-timeline contiguity established in P08. |
| **Risk** | Building a scheduling optimiser instead of buying a solver. **Counter: Part 0 is explicit that the solver is bought.** |

#### P20 — QA (M20.0 – M24.0, 16 weeks)

| Aspect | Specification |
|---|---|
| **Objective** | Scorecards, sampling, AI-assisted and human evaluation, calibration, appeals and coaching plans — plus `svc-gamification` with guardrails against perverse incentives. |
| **Entry** | Transcripts at volume. A customer with a QA audit finding. |
| **Exit** | AI evaluation within 90 s per interaction; **Cohen's κ > 0.7 per question, per language**, with any question failing calibration demoted to advisory; AI evaluation advisory-only at T3 per Part 0 §0.9; appeals workflow; gamification ledger reconciling to 100% with reversals only, never deletions. |
| **Team** | AIE on scoring, PDE on workflow. |
| **Parallel** | Gamification is parallel and independent. |
| **Serial** | κ calibration is serial ahead of selling QA into an enterprise, per Part XVIII §18.13.6 criterion 13. |
| **Risk** | Shipping an AI scorer whose agreement with humans is unmeasured, which is worse than no scorer because it produces disciplinary decisions. **Counter: κ > 0.7 is a gate condition, and demotion to advisory is the designed failure mode.** |

---

## 16.5 Critical path analysis to first revenue

**Definition.** First revenue is the **pilot invoice** (Part XXI §21.11.4: pilots are never free, priced at list for everything consumed, capped at $4,000 mid-market or $15,000 enterprise). First *recurring* revenue is the converted 12-month contract, which lands 30 days after pilot end at the latest.

### 16.5.1 The chain

| # | Critical-path item | Weeks | Why it is serial |
|---|---|---|---|
| 1 | Discovery: beachhead, design partners, carrier and BSP processes started | 4 | Nothing about the target jurisdiction can be built before it is chosen; external clocks start here |
| 2 | Contract package and codegen | 3 | S1 — every downstream service depends on it |
| 3 | Tenancy, RLS, identity, isolation-test generator | 5 | S2 — not retrofittable |
| 4 | Event backbone, outbox, shared packages | 3 | S3 — every write path uses it |
| 5 | Analytics ingest + reconciliation harness | 3 | S9 — the baseline freeze and the ledger both need it |
| 6 | `svc-conversation` + `api-gateway` + `svc-realtime` | 6 | The message system of record |
| 7 | `gw-channel` + WhatsApp/web connectors | 5 | S6 — the digital loop |
| 8 | Work item + routing + presence | 5 | S5 — AI needs somewhere to hand over to |
| 9 | Agent desktop: offer, accept, reply, wrap | 6 | S5 — a queue with no receiving human is not a handover |
| 10 | Ticketing + SLA clock, proven | 5 | S7 — proven before dependants |
| 11 | Human handover proven on every channel | 2 | Zero-waiver Pilot Entry criterion |
| 12 | AI: gateway, orchestrator, guardrail, RAG, aiops, disclosure | 11 | The product |
| 13 | Resolution Ledger with per-line provenance | 2 | S8 — the invoice |
| 14 | Security hardening + external pen test + remediation | 4 | Zero-waiver gate; external lead time |
| 15 | Gate 3 evidence: load, soak, chaos, sealed-set evals, native-speaker panel, restore drill | 4 | Zero-waiver gate |
| 16 | Pilot onboarding, ERC, baseline freeze verification, signed scope | 2 | Contractual |
| 17 | Pilot month 1 → first invoice | 4 | Revenue |
| | **Critical path total** | **74 weeks ≈ 17 months** | |
| | **Less overlap achievable inside the chain** (items 5–7 partially concurrent with 3–4; 13 inside 12; 14 partially inside 15) | **−17 weeks** | |
| | **Net critical path to first invoice** | **≈ 57 weeks ≈ 13 months** | |

### 16.5.2 What is NOT on the critical path

This is the more useful half of the analysis, because it is the list of things that must not be allowed to consume the critical path's engineers.

| Off the critical path | Where it lands | What it would cost to pull forward |
|---|---|---|
| Voice: `gw-voice`, `svc-telephony`, `svc-recording`, `svc-transcript`, Kamailio, LiveKit SIP | P17, Stage 4 | 20 weeks of the highest-variance work in the plan, for zero effect on the first invoice |
| Satellites `ke-1` and `ng-1`, GPU inference, self-hosted speech tier | Stage 4 | Hardware, GPU operations and a data-acquisition programme |
| Email | P13 — parallel, absorbing a spare engineer | Nothing; it is correctly placed off-path |
| WFM, QA, gamification, campaign/dialler | Stage 5 | 32 weeks. The most common scope error available to this team |
| Temporal, Typesense, Qdrant, OpenBao, Tauri desktop, mobile supervisor | V1/V2 per Part 0 §0.3 | Real operational weight, no first-invoice effect |
| `web-portal`, full `web-supervisor`, custom report builder, Analytics Pro | V1 | A minimal wallboard suffices for a pilot |
| `za-1` cell, dedicated cells, hard-localisation cells | Contract-triggered | Only build a cell against a signature |
| External CRM federation, integration marketplace | V1 | Design-partner-specific integrations are professional services, not product |

### 16.5.3 Where parallelism helps and where it does not

| Situation | Effect of adding a person |
|---|---|
| Foundation tracks (identity / config / event bus / deployment / analytics) | **Strongly positive.** Five near-independent tracks; this is where the third and fourth engineers pay for themselves immediately |
| Voice (signalling / media / carrier / speech) | **Strongly positive.** Four independent tracks; the reason the fifth and sixth hires are timed for M11–M13 |
| The orchestrator loop | **Negative.** Single-owner work; a second engineer inside it produces merge conflicts and inconsistent state handling |
| Contract review | **Negative and irreducible.** The CTO is the bottleneck by design and cannot delegate it without losing the property that makes S1 work |
| Carrier KYC, WABA onboarding, Azure pricing negotiation, regulatory registration | **Zero.** These are external clocks. More engineers do not shorten a 15-working-day Rwandan certificate or a Meta policy review |
| Agent desktop breadth | **Positive but sub-linear.** Interaction consistency degrades with more hands; two is the useful maximum |
| Gate evidence assembly | **Mildly positive.** Load, chaos and evals parallelise; the native-speaker panel and the pen test are external and fixed |

---

## 16.6 Discovery, done properly

Discovery for a team that already holds this blueprint is not requirements-gathering. It is four things: **recruiting design partners, falsifying assumptions, starting external clocks, and choosing the beachhead.** Four weeks, two founders, and an exit measured in started processes rather than pages.

### 16.6.1 Design-partner recruitment — target 3 to 5, by profile

We recruit by profile, not by opportunistic introduction, because the profile determines which assumption each partner tests.

| # | Profile | Size | Why this profile | What they specifically validate | Target |
|---|---|---|---|---|---|
| **DP-1** | **Pan-African BPO**, multi-country, ≥ 2 end-clients, of the CCI Global (~15,000 staff, $378m investment with ~38% to AI and CX technology) or iSON Xperiences (18,000 staff, 19 countries, 37 centres) class | 300–1,500 seats | Part XXI §21.9 makes the BPO the primary named channel; these buyers are procurement-ready, technology-hungry and multi-country | The `organization` tenancy level, per-end-client reporting and branding, white-label, seat-band economics, multi-jurisdiction residency | 1 signed as design partner |
| **DP-2** | **South African mid-market insurer, broker or lender**, POPIA-regulated, ZAR-billed | 20–60 seats | The self-serve and Growth-tier motion; also the segment where NICE's December 2025 in-country CXone Mpower instance makes us compete on something other than residency | Price envelope at $19–29/seat, ZAR billing, digital containment on English | 1–2 |
| **DP-3** | **Kenyan bank, SACCO or telco**, ODPC-registered | 80–200 seats | Swahili and `en-KE`; the latent s.50 localisation question; a market with 50,000 BPO agents and a National BPO Policy launched 17 July 2026 | Accented-English STT quality, the Swahili text/voice tier asymmetry, KES billing, ODPC compliance packaging | 1 |
| **DP-4** | **Nigerian tier-2 bank, fintech or telco** | 100–300 seats | The 15.9× termination arbitrage, `en-NG`, NDPA/GAID registration, and the market Part 0 §D1 is built around | Local termination economics, `en-NG` STT, NGN billing, NDPC DCPMI obligations | 1 |
| **DP-5** | **Small regulated digital operator** — iGaming, lending or insurtech — Lagos or Nairobi | 6–20 seats | Tests the pure self-serve wedge: a card, at 23:00, with no meeting | Self-serve onboarding, the WhatsApp policy guard, the Compliance Pack's willingness-to-pay | 1 |

**What a design partner is and is not.** A design partner gets founder access, roadmap influence, an advisory seat, free implementation and an extended resolution allowance — the structural concessions in Part XXI §21.11.5. A design partner does **not** get a rate discount, because the first deal sets the market's belief about our price and beliefs outlast contracts. A design partner that will not sign a paid pilot at list is not a design partner; it is a research interview, which is also valuable but must be labelled correctly.

**Recruitment mechanics.** Sequence: BPESA and industry-body events for DP-1 and DP-2; warm introductions through the founders' network for DP-3 and DP-4, because in a market of 1,200+ South African operations and one industry body, cold outbound is both slow and reputationally visible; content and a published price list for DP-5, which is the only profile that will self-select. Target ten qualified conversations to land four partners.

### 16.6.2 The eleven questions that must be answered before Foundation starts

Each has an owner and a falsification method. An unanswered question at G0 is a named risk carried into Part XXII, not a blocker — but it must be named.

| # | Question | Why it gates Foundation | Method | Owner |
|---|---|---|---|---|
| 1 | **Which jurisdiction is the beachhead, and therefore which cell is `eu-1` versus first-satellite?** | Determines residency policy, cell plan and which regulatory registrations are urgent | Design-partner pipeline weighted by seat count and time-to-signature | CEO |
| 2 | **What is Azure's actual price for `en-NG`/`en-KE`/`en-ZA`/`en-GH` STT?** | Azure is the *only* vendor with those locales and publishes no prices; commitment tiers exist at 2,000/10,000/50,000 hours. Part XX's whole voice unit cost rests on an assumption here | Written quote from Microsoft, with a named commitment tier | CTO |
| 3 | **Is accented-English STT accuracy good enough to sell?** | If not, the product is a translation-mediated system in its own primary market | Blind WER bake-off: Azure vs Google Chirp vs Deepgram vs AssemblyAI on ≥ 4 hours of real Nigerian, Kenyan and South African contact-centre audio | AIE |
| 4 | **Can we actually obtain Nigerian and Kenyan DIDs, and how long does it take?** | Nigeria requires a Certificate of Incorporation, a proof of business address *inside Nigeria*, and an executed Letter of Authorization; Kenya requires a local address inside the prefix locality with PO boxes rejected. Twilio's own Nigeria pages contradict each other — treat Nigerian inbound as "apply and hope" | Actually apply, in week 1, in both countries, and record elapsed days | CEO |
| 5 | **Does local termination hold up on quality, not just price?** | The 15.9× (Nigeria) and 20.4× (Kenya) arbitrage is the economic foundation of D1. Africa's Talking Voice is live in **only Kenya, Uganda and Nigeria**, despite pricing seven countries | 500 real test calls per route; measure ASR, ACD, MOS and billed rate against quoted rate | CTO |
| 6 | **Which BSP, and how long does WABA onboarding take?** | 360dialog at €49/month flat beats Twilio's $0.005/message above ~9,800 messages/month; at Nigerian utility rates Twilio's fee is 75% of Meta's own cost | Open both accounts; measure verification elapsed time | CEO |
| 7 | **What is the design partner's desktop fleet?** | Tailwind 4 requires Chrome 111+, so Windows 7 machines capped at Chrome 109 are unsupported. Discovering this after go-live is unrecoverable | Run a manual Environment Readiness Check on a sample of 20 machines | PDE |
| 8 | **What does the design partner's contact mix actually look like — channel, language, intent?** | Determines the T1–T4 exposure, the containment forecast and therefore the pilot's success criteria | Two weeks of their ACD and ticketing exports | CEO |
| 9 | **Is card data in scope, and where?** | PCI SAQ D is 329 controls against SAQ A's 22. The answer changes the recording architecture, not a setting | Payment-flow walkthrough with the partner's compliance lead | CTO |
| 10 | **Is any end-client EU- or UK-facing?** | No African country has EU adequacy; SCCs plus a TIA are mandatory, and EU AI Act Art. 50 has been enforceable since 2 August 2026 with penalties to €15m/3% | End-client list with counterparty jurisdictions | CEO |
| 11 | **Who is the SRE-capable hire, and are they available?** | ADR-001's self-hosting trade requires them from Sprint F1. Without them, the fallback path forfeits D4 entirely — no hard-localisation cells, no residency SKU — which is a decision to abandon a differentiator and a revenue line | A signed offer, or a named alternative candidate with a date | CTO |

### 16.6.3 Long-lead commercial and vendor processes — all start in Discovery week 1

The defining property of these items is that **effort does not shorten them**. They are calendar, not work. Every one is started on Day 1 and tracked on a single sheet with a reference number and an elapsed-day counter.

| Process | Lead time | Why it cannot wait | Blocks |
|---|---|---|---|
| **Nigerian number provisioning** | 4–10 weeks, uncertain | Businesses only; needs CoI, in-Nigeria business address, executed LoA; NCC Do-Not-Disturb 2442 must be honoured | P17 Voice; the `ng-1` satellite; any Nigerian latency SLO |
| **Kenyan number provisioning** | 3–8 weeks | Local address within the prefix locality; PO boxes not accepted | P17 Voice; `ke-1` |
| **South African number provisioning** | 2–4 weeks | Business must hold a South African address for toll-free/national; local prefix rules for mobile | `za-1`; the pilot if it is South African |
| **Africa's Talking account, KYC and prepaid float** | 2–4 weeks | The 16–20× arbitrage lives here; setup fees KES 5,000 + 16% VAT, NGN up to 6,000 + 7.5% VAT; voice live only in KE/UG/NG | All African voice economics |
| **Azure Speech commercial negotiation** | 4–12 weeks | Prices are not published anywhere public; the retail price API is robots-disallowed. This is a procurement exercise, not a signup | Part XX's voice unit cost; the accented-English claim |
| **WhatsApp BSP and WABA onboarding** | 2–6 weeks | Business verification, display-name review, template approval, and — for any regulated vertical — policy review. **No African country is on Meta's permitted Real Money Gambling list** | P07 Omnichannel; the entire commercial wedge |
| **OVH bare-metal order** | 1–3 weeks, occasionally longer | Part XIX §19.12.3 names lead time as the real constraint on bare metal | P04 Deployment; every integration test needing real infrastructure |
| **Pen-test vendor booking** | 4–6 weeks to a slot | A zero-waiver Pilot Entry criterion | P14; Gate 4 |
| **Native-speaker language panel** | 2–3 weeks per round | Gate 3 criterion 9, zero-waiver | P15; Gate 3 |
| **Wholesale SIP or carrier interconnect discussions** | 8–16 weeks, with deposits | Deposits are working capital a bootstrapped company must plan for; Part XX defers direct interconnect past 100 customers for exactly this reason | Stage 4 cost optimisation, not MVP |
| **Trademark clearance for AKILI** | 6–16 weeks per registry | Part 0 states clearance is a separate workstream. Rebranding after a pilot is expensive and confusing | Public launch, not the pilot |

### 16.6.4 Regulatory registrations to begin immediately

Several of these have deadlines that are already running against us.

| Jurisdiction | Obligation | Timing | Cost |
|---|---|---|---|
| **South Africa** | Information Officer registration with the Information Regulator | Immediate; a live obligation | Nominal |
| **Kenya** | ODPC registration. Exemption requires turnover < KES 5m **and** < 10 employees **and** being outside the mandatory sectors — and **gaming and betting is a mandatory sector regardless of size** | Before processing | KES 4,000 (micro) to KES 40,000 (large); certificates valid 24 months |
| **Nigeria** | NDPC registration as a Data Controller/Processor of Major Importance where thresholds are met; DPO with credential criteria under GAID 2025 (effective 19 Sep 2025) | Register, then compliance audit within 15 months of commencing operations, then annually | Filing fees ₦100,000–₦1,000,000 by volume, from the 2026 cycle |
| **Ghana** | DPC registration — **mandatory before any processing**; renewal now requires a compliance gap analysis. Ghana declared 2026 a year of enforcement | Before processing | Fee-scaled; unregistered processing carries up to 250 penalty units or 2 years' imprisonment, with personal director liability |
| **Egypt** | PDPL **licences** — separately for acting as controller/processor, processing sensitive data, transferring abroad, and direct e-marketing | **Compliance deadline October 2026** | Not published; assume a professional-fee-heavy process |
| **Rwanda / Zambia / Ethiopia** | Registration under Rwanda Arts. 29/31 (certificate within 30 working days), Zambia and Ethiopia as applicable | **Only when a contract triggers a cell.** A hard-localisation jurisdiction gets a full cell or gets no service | Contract-funded |
| **EU** | AI Act Art. 50 conformity: disclosure, synthetic-content marking and a detection mechanism | **Art. 50 enforceable since 2 August 2026; the marking/detection deadline for already-deployed generative systems is 2 December 2026** | Engineering, not fees — but the penalty is €15m or 3% of worldwide turnover |
| **All EU-facing work** | SCCs plus a transfer impact assessment on every engagement, because no African country has EU adequacy | Per engagement | Productised in `svc-compliance` per D7 |

**The founder-level reading.** Two of these are effectively deadlines rather than tasks: Egypt's October 2026 licensing deadline and the EU AI Act's 2 December 2026 marking obligation. Both fall inside this roadmap's first four months. The AI Act one is the more important because it is unavoidable — most African BPO work is UK/EU/US-facing (South Africa: UK 55%, US 33%) — and because it is the reason the disclosure primitive and watermarked TTS are Part 0 §0.10 obligations rather than roadmap features.

---

## 16.7 The calendar, months 0 to 18

### 16.7.1 Gantt

```
                        M0  M1  M2  M3  M4  M5  M6  M7  M8  M9  M10 M11 M12 M13 M14 M15 M16 M17 M18
P01 Discovery           ██  ██  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··
P02 Architecture        ▓▓  ██  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··
P03 Foundation          ··  ▓▓  ██  ██  ██  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··
P04 Deployment          ··  ▓▓  ██  ██  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ░░
P05 Analytics spine     ··  ··  ▓▓  ██  ██  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ░░
P06 Core Platform       ··  ··  ··  ··  ▓▓  ██  ██  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··
P07 Omnichannel         ··  ··  ··  ··  ··  ··  ██  ██  ▓▓  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··
P08 ACD                 ··  ··  ··  ··  ··  ··  ▓▓  ██  ██  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··
P09 Agent Desktop       ··  ··  ··  ··  ··  ··  ··  ▓▓  ██  ██  ··  ··  ··  ··  ··  ··  ··  ··  ··
P10 Ticketing + SLA     ··  ··  ··  ··  ··  ··  ··  ··  ██  ██  ··  ··  ··  ··  ··  ··  ··  ··  ··
P11 Human Handover      ··  ··  ··  ··  ··  ··  ··  ··  ··  ██  ··  ··  ··  ··  ··  ··  ··  ··  ··
P12 AI (digital)        ··  ··  ··  ··  ··  ··  ··  ··  ··  ▓▓  ██  ██  ██  ··  ··  ··  ··  ··  ··
P13 Email               ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ██  ▓▓  ··  ··  ··  ··  ··  ··
P14 Security            ··  ··  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ██  ██  ░░  ░░  ░░  ░░  ░░  ░░
P15 Testing             ··  ··  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ▓▓  ██  ░░  ░░  ░░  ██  ██  ░░
P16 Pilot               ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ▓▓  ██  ██  ██  ··  ··  ··
P17 Voice               ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ██  ██  ██  ██  ██  ██
P18 Production GA       ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ▓▓  ██  ██  ░░
P19 WFM                 ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ··  ▓▓
Commercial / partners   ██  ██  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ██  ██  ██  ██  ██  ██  ██  ██  ██
Regulatory / carrier    ██  ██  ██  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ██  ██  ░░  ░░  ░░  ░░
Language programme      ··  ▓▓  ··  ··  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ░░  ██  ██  ██  ██  ██  ██
Hiring                  ██  ··  ··  ··  ··  ▓▓  ··  ··  ··  ··  ██  ██  ▓▓  ··  ··  ··  ▓▓  ··  ··

GATES                       ◆G0         ◆G1                     ◆G2         ◆G3          ◆G3x    ◆G4
                            M1.5        M4.5                    M9.5        M12.5        M15     M17.5

██ primary build   ▓▓ ramping or partial   ░░ continuous / low intensity   ·· inactive
G0 Architecture Baseline · G1 Foundation Ready · G2 Digital Core Feature Complete
G3 Pilot Entry (XVIII Gate 4) · G3x Pilot Exit · G4 Production Entry (XVIII Gate 5)
```

### 16.7.2 Month-by-month workstream table

| Month | Engineering focus | Commercial / external | Headcount | Milestone |
|---|---|---|---|---|
| **M0** | Repo, CI, contract skeleton, four spikes | Discovery; all long-lead clocks started; OVH ordered; registrations filed | 2 + 3 | — |
| **M1** | Contracts reviewed; spike findings; ADRs | Design partners qualified; STT bake-off result; DID applications in | 2 + 3 | **G0** |
| **M2** | Tenancy, RLS, Keycloak, NATS, outbox; cell bootstrap | Azure negotiation; WABA verification | 2 + 3 | — |
| **M3** | `svc-config`, `svc-audit`, isolation generator; ClickHouse + `job-ingest` | Design-partner data exports received | 2 + 3 | — |
| **M4** | Foundation close-out; reconciliation harness green; Postgres failover proven | Beachhead confirmed; pilot candidate shortlist | 2 + 3 | **G1** |
| **M5** | `svc-conversation`, `api-gateway`, `svc-realtime` | Fourth engineer hired (frontend-leaning PDE) | 2 + 4 | — |
| **M6** | Core Platform close; `gw-channel` + Connector SDK; work item | Published price list live on the website *before* the first customer signs | 2 + 4 | — |
| **M7** | WhatsApp + web connectors; routing; presence; widget | Pilot LOI negotiation begins | 2 + 4 | — |
| **M8** | Agent desktop; ticketing; SLA engine | Environment Readiness Check run on the partner fleet | 2 + 4 | — |
| **M9** | SLA durability soak; human handover proven; desktop polish | Pilot scope drafting; **baseline freeze data collection starts (8-week lead)** | 2 + 4 | **G2** |
| **M10** | `gw-llm`, guardrail, RAG, aiops scaffolding | Fifth engineer hired (VOE); pen test booked; native-speaker panel commissioned | 2 + 5 | — |
| **M11** | Orchestrator loop; disclosure primitive; Email; security hardening | Pilot contract signed; **certified pre-AI baseline frozen** | 2 + 5 | — |
| **M12** | Resolution Ledger; eval suites on sealed sets; Gate 3 evidence | Pen test executed and remediated; pilot onboarding | 2 + 6 | **G3 / Gate 4** |
| **M13** | Pilot hypercare; Voice: Kamailio, LiveKit SIP, `svc-telephony` | **First invoice raised.** Carrier contracts executed | 2 + 6 | **First revenue** |
| **M14** | Voice media plane; recording and masking; pilot iteration | Pilot mid-point review against written criteria | 2 + 6 | — |
| **M15** | Streaming transcript; speech router; pilot close | **Pilot converts to a 12-month contract** or fails honestly | 2 + 6 | **G3x** |
| **M16** | TTFAB tuning; `za-1` build; 28-day SLO window running | Second and third customers onboarding | 2 + 7 | — |
| **M17** | Gate 5 evidence in the production cell; DR drill; on-call rota | GA announcement; Growth-tier self-serve opens | 2 + 7 | **G4 / GA** |
| **M18** | `ke-1`/`ng-1` satellites; Temporal migration; first self-hosted TTS | Enterprise pipeline; Compliance Pack sales | 2 + 7–8 | **V1** |

---

## 16.8 Staffing plan

### 16.8.1 Roles by phase

| Phase | CTO | PLT | PDE-1 | PDE-2 | AIE | VOE | CE | EXT |
|---|---|---|---|---|---|---|---|---|
| P01 Discovery | ● lead | ○ | ○ | — | ○ | — | — | — |
| P02 Architecture | ● lead | ● | ● | — | ● | — | — | — |
| P03 Foundation | ● | ● lead | ● | — | ○ | — | — | — |
| P04 Deployment | ○ | ● lead | — | — | — | — | — | — |
| P05 Analytics | ○ | ● | — | — | ● lead | — | — | — |
| P06 Core Platform | ● | ● | ● lead | ● | — | — | — | — |
| P07 Omnichannel | ○ | — | ● lead | ● | — | — | — | — |
| P08 ACD | ● | — | ● lead | ○ | — | — | — | — |
| P09 Agent Desktop | ○ | — | ● | ● lead | — | — | — | — |
| P10 Ticketing | ● | ● | ● lead | — | — | — | — | — |
| P11 Handover | ● lead | — | ● | ● | — | — | — | — |
| P12 AI | ● | ○ | ● | — | ● lead | — | — | — |
| P13 Email | — | — | — | ● lead | — | — | — | — |
| P14 Security | ● | ● lead | — | — | — | — | — | ● pen test |
| P15 Testing | ● | ● lead | ○ | ○ | ● | — | — | ● panel |
| P16 Pilot | ● lead | ● | ● | ○ | ● | — | ● lead | — |
| P17 Voice | ○ | ● | — | — | ● | ● lead | ○ | — |
| P18 Production | ● lead | ● lead | ● | ● | ● | ● | ● | — |
| P19 WFM | ○ | — | ● | — | ● lead | — | — | — |
| P20 QA | ○ | — | ● lead | — | ● | — | — | — |

● primary · ○ partial

### 16.8.2 The first three hires, and why in that order

| # | Role | Timing | Why this, why now |
|---|---|---|---|
| **1** | **Platform / SRE engineer (PLT)** | **Day 0, in post by Sprint F1** | **ADR-001 is conditional on this person existing.** Self-hosting Postgres, ClickHouse, NATS, Keycloak, LiveKit, SigNoz and Langfuse saves $14,000–19,000/month against managed equivalents at 100 customers — four to five engineers' worth of salary. And the fallback is not like-for-like: neither ClickHouse Cloud nor Confluent offers an African region, so the managed path forfeits D4 entirely, meaning no hard-localisation cells and no residency SKU. Hiring this person is therefore not an infrastructure decision but a product-scope decision |
| **2** | **Product engineer, TypeScript, backend-leaning (PDE-1)** | Day 0 | Owns the contract package and then the domain spine: config, audit, conversation, channel, routing, ticketing. The largest single body of work in the plan and the one Claude Code accelerates most, because it is contract-bound and pattern-dense |
| **3** | **AI engineer, Python (AIE)** | Day 0 | Owns `gw-llm`, the orchestrator, guardrail, RAG, aiops and the eval discipline — and, critically, owns the analytics spine in Stage 1 while the AI phase is still eight months away. An AI engineer with no ingestion pipeline to build in months 2–4 is an idle AI engineer |

### 16.8.3 Hires four to eight

| # | Role | Timing | Trigger | Why not earlier or later |
|---|---|---|---|---|
| **4** | **Product engineer, frontend-leaning (PDE-2)** | M5 | Core Platform contracts frozen | The agent desktop is broad rather than deep and is where a small team's velocity assumption most often breaks. Earlier is idle; later delays P09, which is on the critical path |
| **5** | **Voice / SIP engineer (VOE)** | M10–M11 | Carrier contracts executed | Voice is 20 weeks of the highest-variance work in the plan and it is four parallel tracks. Hiring at M13 when the phase starts means three lost months of ramp; hiring at M6 means paying for a specialist with nothing to specialise on |
| **6** | **Customer engineer / implementation and support (CE)** | M10–M12 | Pilot contract signed | **This hire exists so that the pilot does not stop engineering.** Part XXII names support burden overwhelming engineering as a first-order operational risk; the CE is the designed mitigation, and it is cheaper than the alternative, which is the CTO becoming first-line support |
| **7** | **Data / analytics engineer** | M14–M16 | 20+ customers, or the first Analytics Pro sale | ClickHouse scale-out, the custom report builder and the SigNoz separation that Part 0 §0.3 mandates at 100 customers |
| **8** | **Speech / ML specialist — fractional or contract first** | M15–M18 | First Language Pack sale, or the self-hosted TTS programme starting | Deliberately not a full-time hire at first. Research shows **50–400 hours of data** is sufficient to beat commercial APIs on these languages — reported Swahili 11.36% WER at 400h, Afrikaans 2.11% at 50h, isiZulu 7.89% at 50h, and fine-tuned Whisper cutting Hausa 40%→18.1%, Yoruba 48%→23.7%, Igbo 52%→22.4%. **The binding constraint is consented data acquisition and native-speaker validation, not modelling capacity.** A part-time specialist plus a BPO data partnership plus an academic collaboration beats a full-time hire with no corpus |

### 16.8.4 How Claude Code changes the shape of the plan

Being specific about this matters, because a wrong multiplier applied uniformly is how a plan becomes fiction.

| Work type | Multiplier | Reason |
|---|---|---|
| Contract-bound service scaffolding, CRUD, projections, DTOs, client generation | **2.0–2.5×** | The contract is the specification; the pattern repeats across 37 services; Part 0 §0.12's conventions are machine-readable |
| Test generation — unit, contract, the RLS isolation matrix, fixtures, synthetic data | **2.0–3.0×** | Part XVIII §18.4.1 explicitly chooses *generation, not discipline*, for isolation tests. This is the single highest-leverage use of Claude Code in the plan |
| Migrations, Helm charts, OpenTofu modules, ArgoCD manifests | **1.6–2.0×** | Repetitive and highly patterned |
| Runbooks, READMEs, ADRs, service documentation | **2.5–3.0×** | Part 0 §0.13.9 requires them for every service; without acceleration they are the first thing cut |
| Eval harnesses, golden-dataset tooling, red-team corpora | **1.8–2.2×** | Structured generation with human curation of the labels |
| Frontend interaction design and UX polish | **1.1–1.3×** | Components generate well; interaction judgement does not |
| Integration debugging against a live third party | **1.0–1.2×** | The bottleneck is the other system's behaviour |
| SIP and carrier interop, jitter and codec issues | **1.0×** | Packet captures, carrier support tickets and patience |
| GPU serving, CUDA, model quantisation and throughput tuning | **1.0–1.2×** | Empirical and hardware-specific |
| Native-speaker language validation | **0×** | Requires native speakers. Part XVIII Gate 3 criterion 9 is non-waivable for exactly this reason |
| Incident judgement, SLO calibration, error-budget decisions | **0×** | Judgement under uncertainty with commercial consequences |
| Carrier negotiation, Azure pricing, regulatory registration, sales | **0×** | External clocks and human relationships |

**The shape change, stated plainly.** A conventional team would staff this plan at 10–14 engineers and would spend a disproportionate share of that headcount on service scaffolding, test writing and documentation. Claude Code compresses precisely that share, which is why 3 growing to 7 is credible where it would otherwise be fantasy. What it does **not** compress is the external clock (Discovery's lead times), the specialist-judgement work (voice, GPU, language validation, incidents) or the review bottleneck (contract review remains the CTO's serial constraint). The correct reading is therefore: **Claude Code buys roughly the breadth of a 10–12 person team on patterned work while leaving the depth constraints of a 5-person team fully intact.** A plan that assumes it also buys depth will fail in P17.

### 16.8.5 What a three-person team cannot do in parallel — stated honestly

| Cannot | Consequence if attempted |
|---|---|
| **More than two "hard" workstreams at once** — where hard means novel, judgement-heavy and un-patterned | The third gets 30% attention and produces work that has to be redone. The plan is drawn so that at most two hard workstreams overlap at any time |
| **Voice and AI simultaneously at MVP** | Two 12-week novel builds with one AI engineer and no voice engineer. This is the specific reason for principle S6 |
| **A pilot and a new phase, without the CE hire** | Pilot support consumes the CTO and one engineer entirely, which is 40–60% of a five-person team. The M13–M15 overlap of the pilot and the voice build is permitted **only** because the CE and VOE hires land first. If either slips, the voice build slips with it — and that is the correct trade |
| **24×7 on-call** | Part XIX §19.9.5 is blunt: a three-person team cannot run follow-the-sun, and any claim otherwise will be tested at 03:00 and found false. At MVP the commitment is business hours with best-effort P1 acknowledgement out of hours inside 60 minutes, and the contractual availability figure is set accordingly. **Automation handles the night, because nobody else can** |
| **WFM or QA before V1** | 32 weeks of work with no effect on first revenue. They are Stage 5 |
| **More than three concurrent pilots** | Part XXI §21.11.4 caps it at three company-wide in years 1–2. In practice, with one CE, two is the real limit |
| **Custom development for cash** | Part XXII names this as a strategic risk. One custom integration becomes a maintenance obligation carried by a team of five for three years |

---

## 16.9 The gates

Five gates. G3 and G4 map directly onto Part XVIII §18.13.4 and §18.13.5 and inherit their **zero-waivable-items** property; G0 and G1 are defined here because they precede Part XVIII's first numbered gate. Waiver mechanics are Part XVIII's: a dated entry in `docs/adr/waivers/` naming the criterion, reason, compensating control, a maximum 30-day expiry and a remediation issue; the CTO is the only waiver authority; a waiver may not be renewed.

Every gate has three possible decisions, and naming them in advance is what stops a gate becoming a formality.

| Decision | Meaning | Trigger |
|---|---|---|
| **Proceed** | All exit criteria met, or met with live unexpired waivers where waivers are permitted | Default when evidence supports it |
| **Remediate** | Criteria missable within 30 days without changing scope | A bounded, dated fix list; the gate re-runs |
| **Re-scope** | The criteria cannot be met within the stage's remaining budget | Scope is cut, a Part 0 decision is superseded by ADR, or the stage is re-planned. **Re-scope is a legitimate and expected outcome, and pretending otherwise is what makes teams pass gates they have failed** |

### G0 — Architecture Baseline (M1.5)

| | |
|---|---|
| **Entry** | Part 0 v1.2 binding; three engineers onboarded; Discovery running |
| **Exit** | Monorepo green; contract codegen producing TS and Python clients; the five core contracts drafted and reviewed; ADR-001 and ADR-002 accepted; four spikes complete with written findings; design partners named; long-lead processes started with references; regulatory registrations filed or scheduled; beachhead chosen |
| **Evidence** | CI run; generated client packages; the four spike reports; the long-lead tracking sheet with elapsed-day counters; the design-partner pipeline |
| **Decision** | Proceed. **Remediate** if a spike is inconclusive but the risk is nameable. **Re-scope** if a spike contradicts a Part 0 decision — for example an unaffordable Azure quote, which would force either a superseding ADR on the accented-English claim or a change of beachhead. Re-scoping here is the cheapest re-scope available in the entire project |
| **Waivers** | Permitted, 30 days |

### G1 — Foundation Ready (M4.5)

| | |
|---|---|
| **Entry** | G0 passed; SRE-capable engineer in post; hardware delivered |
| **Exit** | The generated cross-tenant isolation test running against every table and failing the build on omission; `svc-identity`, `svc-config` and `svc-audit` live with their §0.11 latencies met; the audit blocking/spooling split implemented and tested; NATS with the outbox publisher; ClickHouse and `job-ingest` at event-to-queryable p95 < 6 s with zero loss; the OLTP↔ClickHouse reconciliation job reporting zero variance; SigNoz and Langfuse live; cell bootstrap executed twice, the second time by someone who did not write it; Postgres failover demonstrated |
| **Evidence** | Isolation-test run across all tables; reconciliation report; bootstrap log with wall-clock time; failover log; SLO dashboards |
| **Decision** | Proceed. **Remediate** on latency misses. **Re-scope** if the SRE hire has not happened — in which case ADR-001's fallback is invoked, which means abandoning the hard-localisation cells and the residency SKU, and that is a decision for both founders, taken explicitly and recorded, not a drift |
| **Waivers** | Permitted except on tenant isolation and observability, which are non-waivable per Part 0 §0.13 |

### G2 — Digital Core Feature Complete (M9.5) — Part XVIII Gate 2

| | |
|---|---|
| **Entry** | G1 passed; all constituent sprints green at Part XVIII Gate 1 |
| **Exit** | Part XVIII §18.13.2's eleven criteria for every Stage 2 module, plus three specific to this stage: **(a)** a customer message on WhatsApp or web chat reaches a human agent, is answered, ticketed and closed, with a full audit trail and correct analytics, in a demonstrated end-to-end journey; **(b)** the SLA clock's Valkey-loss soak passes with zero lost obligations; **(c)** human handover works unconditionally on every enabled channel with no retention loop |
| **Evidence** | Journey test recording; the durability soak report; per-channel handover journey tests; load report against Part XVIII §18.9.2; measured unit cost within the Part XX budget |
| **Decision** | Proceed to the AI phase. **Remediate** on anything except (a), (b) or (c). **Re-scope** the AI phase if handover is incomplete — S5 is absolute, and building an AI agent with no escape hatch violates Part 0 §0.10.6 |
| **Waivers** | Per Part XVIII Gate 2 |

### G3 — Pilot Entry (M12.5) — Part XVIII Gate 4, **zero waivable items**

| | |
|---|---|
| **Entry** | Part XVIII Gate 3 (V1 Release Candidate) passed with zero open waivers |
| **Exit** | All sixteen Gate 4 criteria. The five that most often surprise teams: tenant isolation verified **in the production cell**, not only in CI; residency correctness proven for the pilot tenant's jurisdiction including which model endpoints were used; AI disclosure delivered and logged on **100%** of AI-led conversations; guardrail and audit fail-closed behaviour verified in production during a declared window; and per-country TTFAB SLOs published **only** where a satellite or cell exists |
| **Evidence** | Production isolation probe; data-flow and trace-egress audit; disclosure ledger over a synthetic day; chaos experiments 25 and 26 executed in production; the cell inventory matched exactly against the published SLO list; signed pilot scope; Environment Readiness Check report |
| **Decision** | Proceed to pilot. **Remediate** with a dated fix list and re-run the gate. **Re-scope the pilot** — narrower channels, fewer intents, one queue — rather than waiving a criterion. In a market of 1,200+ South African operations and one industry body, a pilot failure is a reference problem for two years |
| **Waivers** | **None. Zero waivable items** |

### G3x — Pilot Exit (M15)

| | |
|---|---|
| **Entry** | 60 days of pilot running; monthly invoices raised and paid |
| **Exit** | The written numeric success criteria met, with evidence from the Resolution Ledger and the frozen baseline; the customer's decision recorded |
| **Evidence** | Ledger export; baseline comparison; CSAT comparison; TTFAB report where applicable; the pilot report |
| **Decision** | **Proceed** = a signed 12-month contract, or auto-conversion under Part XXI §21.11.4's opt-out mechanism. **Remediate** = the single 30-day extension at the same rate, with CEO approval, once only. **Re-scope** = criteria not met, fees refunded in full, no contract, and a written post-mortem naming which assumption failed. A refunded pilot with a clear finding is a better outcome than an unconverted pilot that drifts for six months |

### G4 — Production Entry (M17.5) — Part XVIII Gate 5, **zero waivable items**

| | |
|---|---|
| **Entry** | Pilot completed with criteria met |
| **Exit** | All eighteen Gate 5 criteria, including 28 consecutive days of SLO attainment, error-budget consumption under 50%, zero open P1s with all pilot P1 actions closed, chaos experiments 13/14/16/19/25/26 passed **in the production cell**, a DR drill with measured RPO ≤ 5 min and RTO ≤ 60 min, **14 consecutive days of clean analytics↔OLTP reconciliation**, **14 consecutive days of 100% Resolution Ledger reconciliation**, an on-call rota tested with an unannounced page, and a commitment matrix exactly matching measured capability |
| **Evidence** | SLO exports; incident register; production game-day report; DR drill report; reconciliation reports; page log; the commitment matrix |
| **Decision** | Proceed to GA. **Remediate** — GA slips, which is cheap. **Re-scope** the commitment: if 99.95% is not evidenced, the contract says 99.9%. **A commitment we have not measured is not made** |
| **Waivers** | **None** |

### G5 — Enterprise Readiness (Stage 5) — Part XVIII Gate 6, **zero waivable items**

Required before any contract carrying the 99.99% voice commitment, a dedicated cell, a hard-localisation SKU, or a BPO above 200 seats. Its two hardest criteria are structural rather than technical: 99.99% voice availability must be **demonstrated over 90 days before it is contracted**, and **24×7 incident response must actually be staffed** — which per Part XIX §19.9.5 means either two additional engineers at $6–10k/month fully loaded, or an outsourced first-line NOC in Nairobi or Cape Town at roughly $1.5–3k/month per follow-the-sun seat. The NOC is the intended path, and it works only because the runbooks are written to be executed by someone who did not build the system.

---

## 16.10 Pilot design

### 16.10.1 Selection criteria

The pilot customer is chosen, not accepted. Six criteria, all of which must hold.

| # | Criterion | Why |
|---|---|---|
| 1 | **A named executive sponsor with budget authority** | Part XXI §21.11.4 makes this a hard limit. A pilot without a sponsor has no one to convert it |
| 2 | **Contact volume between 3,000 and 30,000 digital contacts per month** | Below 3,000 the Resolution Ledger has no statistical weight and the ROI is arguable. Above 30,000 the blast radius is too large for a first production tenant on a three-machine cell |
| 3 | **Primary language at T1 or T2 effective-text tier** | Part 0 §0.9's enforcement rule prohibits AI resolution at T4. A pilot whose primary language is T3 is a pilot with raised confidence thresholds and earlier escalation, which will read as failure |
| 4 | **A jurisdiction where a cell or satellite exists** | At MVP that is `eu-1` and `za-1` only. No latency or residency commitment may be made elsewhere |
| 5 | **A desktop fleet that passes the Environment Readiness Check** | Chrome ≤ 109 on Windows 7 is unsupported. Exceptions must be agreed in writing before go-live |
| 6 | **Twelve weeks of exportable historical contact data** | Required for the certified pre-AI baseline. **No baseline, no pilot** |

Two disqualifiers, regardless of enthusiasm: a customer whose card data flows through the contact centre before the recording pipeline's PCI descoping is evidenced; and a customer whose end-clients are EU-facing before the SCC and TIA artefacts are generated and reviewed.

### 16.10.2 Scope limitation

The pilot's scope is written down and signed before day one, and everything not in it is explicitly out.

| Dimension | Pilot scope |
|---|---|
| Channels | **Two**: WhatsApp and web chat. Not email, not voice, not social |
| Queues | **One or two**, named |
| Intents | **Five to eight**, named, each with a documented resolution path and a tool tier |
| Languages | **One or two**, both T1/T2 effective-text |
| Seats | **Ten to thirty** human agents on the platform |
| Hours | Business hours only in the first two weeks, then extended if the SLO holds |
| Tool tiers | **Tier 0 and Tier 1 only.** No Tier 2 writes and no Tier 3 anything in a pilot |
| Integrations | **At most one** system of record, read-only |
| Volume cap | A hard per-day contact cap in `gw-channel`, raised weekly on evidence |

### 16.10.3 Success criteria, agreed in writing beforehand

Numeric, achievable, and signed. Part XXI §21.11.4's typical set, instantiated:

| Criterion | Target | Measured by |
|---|---|---|
| Digital containment on automation-eligible contacts | **≥ 45%** | The canonical denominator of Part 0 §0.14 — no other denominator is admissible |
| Verified Resolution rate | **≥ 70% of contained** | Resolution Ledger |
| CSAT | **No worse than the frozen baseline** | The customer's own survey instrument, not ours |
| First response time on escalated contacts | Within the SLA policy | `svc-sla` |
| Availability | **99.9% monthly** | Status page and SLO export |
| Zero tolerance | Zero unredacted PAN persisted; zero AI-led conversation without a logged disclosure; zero cross-tenant access; zero Tier 3 tool execution | Audit and compliance ledgers |

**Achievability is a design constraint on the criteria themselves.** A pilot with a 90% containment target on a T3 language is a pilot designed to fail, and writing one is our error, not the customer's.

### 16.10.4 Parallel running

The pilot runs **alongside the incumbent for its full duration** — never as a replacement. The AI agent sits *in front of* the existing estate, which Part XXI §21.10.1 identifies as the reason the wedge needs no migration and can be bought without a committee.

| Element | Specification |
|---|---|
| Topology | Inbound traffic on the piloted queues is split by a percentage that starts at **10%** and increases weekly on evidence: 10% → 25% → 50% → 75% |
| Incumbent status | Fully operational throughout. No decommissioning, no licence cancellation, no contract notice served |
| Reversion | A single configuration change in `svc-config` returns traffic to 0% with **no deployment** — this is Part 0 §0.2 principle 1 earning its place |
| Comparison | Both systems report against the same frozen baseline and the same metric definitions, so the comparison is arithmetic rather than argument |
| Duration for a migration customer | Part XXI §21.9.6 specifies **90 days** of dual-running at 50% of platform fees and full resolution fees, because during dual-running the AI is doing real work |

### 16.10.5 Data-migration rehearsal

Even a no-migration wedge has data to move: historical conversations for context, the knowledge base for RAG, customer records for identity resolution, and twelve weeks of contact history for the baseline.

| Step | Timing | Exit condition |
|---|---|---|
| **1. Extract and profile** | 8 weeks before go-live | Record counts, encoding, PII inventory and retention class agreed in writing |
| **2. Dry-run import into staging** | 6 weeks before | Row counts reconcile exactly; zero PII in a wrong class; zero PAN present |
| **3. Baseline freeze and certification** | **≥ 8 weeks before**, per Part IX §9.12 | A signed, ID-referenced pre-AI forecast and per-intent AHT distribution |
| **4. Knowledge base ingest and RAG quality check** | 4 weeks before | 100% citation validity; a native-speaker spot-check of retrieved answers |
| **5. Full rehearsal in the production cell with production-shaped volume** | 2 weeks before | Completed inside the maintenance window; zero lock violations; a measured rollback |
| **6. Cutover** | Go-live | Reconciliation report signed by both sides |

**The rehearsal is not optional and it is not the migration.** Part XVIII Gate 3 criterion 13 requires a rehearsal on a production-shaped copy; a first attempt in production is a first attempt in production.

### 16.10.6 Rollback and escalation

| Trigger | Action | Authority |
|---|---|---|
| Any cross-tenant data access | **Immediate 0% traffic**, incident declared, breach clock started in `svc-compliance` | Anyone. No approval needed |
| Any unredacted PAN persisted | Immediate 0%, recording pipeline halted | Anyone |
| Any AI-led conversation without a logged disclosure | Immediate 0% on AI, human-only mode | Anyone |
| Containment below 25% for three consecutive days | Traffic held at current percentage; root-cause review | CTO |
| CSAT more than 5 points below baseline for a week | Traffic reduced one step; intent set narrowed | CTO + customer sponsor |
| SLO breach consuming more than 50% of the monthly error budget | Feature freeze on the affected service per Part 0 §0.11 | Automatic |
| Customer requests reversion for any reason | 0% within the hour, no negotiation | Customer sponsor |

**Escalation path**, agreed in writing before go-live: named customer operational contact → named customer sponsor → our CE → our CTO → our CEO. P1 acknowledgement inside the declared window for the stage (Part XIX §19.9.5: business hours at MVP, best-effort 60 minutes out of hours — stated to the customer honestly, in the pilot scope document, before signature). Status-page post within 20 minutes of a declared incident; updates every 30 minutes; a blameless post-incident review within five working days with actions tracked to closure, and an open action blocks the next gate.

### 16.10.7 Conversion, and the specific danger of a pilot that never converts

**Conversion mechanism**, from Part XXI §21.11.4, restated because it is the whole point of the pilot: the pilot is **priced at list for everything consumed**, capped at $4,000 mid-market or $15,000 enterprise; **100% of pilot fees credit against year-one platform fees** if a contract is signed within **30 days of pilot end**, after which the credit lapses; the pilot **auto-converts to a 12-month contract at list on the pilot's scope** unless the customer gives written notice before the end date — opt-out, not opt-in, stated prominently at signature; and if the written success criteria are not met, **the fees are refunded in full and there is no contract**.

**The danger, named precisely.** A pilot that never converts is not a neutral outcome. It is the most expensive failure mode available to a bootstrapped company, and it fails in four compounding ways.

| How it damages | Mechanism |
|---|---|
| **It consumes the scarcest resource** | Pilot support consumes the CTO and one engineer at 40–60% of a five-person team. Two unconverted pilots running concurrently is the entire engineering capacity of the company, spent on revenue that never arrives |
| **It becomes a reference problem** | South African contact-centre operations is 1,200+ operations and one industry body. An unconverted pilot is discussed. It is not neutral information; it is read as "it did not work" |
| **It anchors the price at zero** | A pilot that drifts unpaid establishes that our product is free to try indefinitely, and every subsequent prospect will ask for the same terms |
| **It has no end** | This is the actual killer. A free pilot with no deadline has no sponsor, no consequence for failure and no forcing function. It does not fail; it simply continues, absorbing engineering attention, until the runway ends |

**What specifically prevents it, in this plan.** The pilot is paid, so there is a purchase order and therefore an internal owner on the customer's side. It has a 60-day end date with exactly one 30-day extension, approved by the CEO, once. It auto-converts unless the customer actively opts out, which reverses the default from "nothing happens" to "something happens". Its success criteria are numeric and signed in advance, so the answer at day 60 is arithmetic and not a matter of opinion. Its failure is a full refund, which makes an honest "no" cheap for the customer and therefore fast — and a fast no is enormously more valuable than a slow maybe. A maximum of three concurrent pilots exists company-wide, and with one customer engineer the operational limit is two. And no custom development is permitted inside a pilot, ever, because custom development is how a pilot acquires a reason to continue without converting.

---

## 16.11 Production launch

### 16.11.1 Readiness checklist

Part XVIII §18.13.5 is the authority and all eighteen of its criteria apply with zero waivers. The launch-specific additions, which are commercial rather than engineering:

| # | Item | Evidence |
|---|---|---|
| 1 | Published price list live on the website, and it has been live since M6 | The page, with its change history |
| 2 | The commitment matrix — availability, RPO/RTO, residency, per-country latency, retention — matches measured capability exactly | Matrix versus SLO exports |
| 3 | Terms, DPA, SCC template, TIA generator and sub-processor list published | The documents |
| 4 | Status page live, reporting this cell, with historical uptime visible | The URL |
| 5 | Support model published with real response targets for the actual rota | The support page, matching Part XIX §19.9.5 |
| 6 | Resolution Ledger dispute workflow live, with its SLAs published | Part XXI §21.5 |
| 7 | Billing, invoicing and local-currency price lists operational in the launch currencies | A test invoice in each currency |
| 8 | Self-serve signup, card and mobile-money payment tested end to end | Transaction records |
| 9 | Onboarding wizard plus Environment Readiness Check available pre-sales | The tool |
| 10 | Trademark position on AKILI resolved or a decision recorded to proceed at risk | Counsel's note |

### 16.11.2 Launch sequence

| Window | Actions |
|---|---|
| **T−14 days** | Gate 5 evidence assembled. Feature freeze begins. Final DR drill. On-call rota published with named humans and tested with an unannounced page |
| **T−7** | Pilot customer's traffic to 100%. Second customer onboarding begins in the same cell. Capacity headroom verified at ≥ 40% on every pool and ≥ 30% reserved voice concurrency |
| **T−3** | Status page and public documentation live. Support inbox and rota live. Deployment freeze automation tested by simulating budget exhaustion |
| **T−1** | Go/no-go with both founders. **No-go is a normal outcome; GA slipping a fortnight costs almost nothing** |
| **T0** | GA announced. Self-serve opens at Starter and Growth. Enterprise remains sales-led and gated on Gate 6 |
| **T+1 to T+14** | **Hypercare.** No feature deployments except defect fixes. Daily 30-minute SLO and error-budget review. Every new tenant onboarded by a human regardless of tier |
| **T+15 to T+30** | Feature deployments resume at one per day maximum, canary-first on `api-gateway`. Weekly SLO review. First post-launch capacity forecast |
| **T+30** | Launch retrospective. Error-budget consumption reviewed against the 50% threshold. Support-load measurement used to size the next hire |

### 16.11.3 First-thirty-days operating posture

| Dimension | Posture |
|---|---|
| Deployment | Frozen for 14 days except defects, then one per day maximum |
| Alerting | Every alert routed to a human who answers. Every page reviewed daily, including the ones that resolved themselves — an alert that fires and self-resolves is a defect in either the system or the alert |
| Tenant onboarding | Human-assisted for every tier, to learn where self-serve actually breaks |
| Cost | Daily per-tenant cost review. The specific watch item is a mis-routed trunk: Part XX shows a single tenant can generate **$90,000/month** of unbudgeted carrier cost, and the guard is `gw-llm` and `svc-telephony` budget hard-stops, not a monthly report |
| Metrics reviewed daily | Availability per service, TTFAB where voice is live, containment on the canonical denominator, Verified Resolution rate, dispute rate against the < 1.5% target, error-budget burn, cost per resolution against the Part XX budget |
| Decision authority | The CTO may unilaterally reduce traffic, disable a channel, disable AI for a tenant or revert a deploy. No approval sought |

### 16.11.4 The support model for a team that cannot yet run 24×7

Honesty here is a competitive asset, because every buyer has been sold a 24×7 promise that did not exist.

| Tier | What we actually commit | What backs it |
|---|---|---|
| **Starter** | Docs, community, email, 48-hour first response, business hours GMT+2. **99.5% availability, no credits** | Self-serve pricing funds no more, and saying so is more credible than a promise we would break |
| **Growth** | 12×5, 8-hour first response, chat and email. **99.9% with credits** | The business-hours rota of Part XIX §19.9.5 |
| **Enterprise** | Only sold after Gate 6, which requires 24×7 to be genuinely staffed | Two additional engineers, or the intended path: an outsourced first-line NOC in Nairobi or Cape Town at roughly $1.5–3k/month per follow-the-sun seat, executing runbooks and escalating to us |
| **Out of hours at MVP and V1** | A single shared alert number, P1 only, best-effort 60-minute acknowledgement at MVP and a 30-minute target at V1, compensated, with a mandatory recovery day after any night-time page | Sustainable only because P1 frequency is engineered down below two per month |
| **What actually covers the night** | Automated rollback on SLO burn; Postgres, carrier, LLM and speech-provider failover; media-node ejection with work-item re-queue; survival modes ending in "answer and capture a callback"; admission control and load shedding; per-tenant budget hard-stops | Every one of these is a chaos experiment in Part XVIII §18.10. **Their existence is the actual reason a small team can make an availability commitment at all** |

---

## 16.12 Post-launch roadmap themes

Themes, not features, each tied to the commercial trigger that justifies it. A theme without a trigger is a preference.

### V1 (M13–M20) — "Voice, and the second cell"

| Theme | Capability | Why | Commercial trigger |
|---|---|---|---|
| **Voice** | Full voice plane with carrier abstraction, least-cost routing, recording with DTMF masking, streaming transcript | The market's dominant channel, and the SKU with the highest per-resolution price ($0.22–0.35) | The first customer asking for voice — which per Part XXI §21.10.2 arrives at month 6–14 of a customer's life |
| **Latency footprint** | `ke-1` and `ng-1` media-and-inference satellites, each with a GPU | Without a GPU, audio travels to the parent cell for STT and the entire D5 network budget is consumed. Publishing a Lagos SLO while terminating in Gravelines is a commitment breached on day one | The first Nigerian or Kenyan voice deal |
| **Residency** | `za-1` full cell on AWS `af-south-1`, all three AZs, plus an optional Teraco Johannesburg media edge | NICE has held the South African residency high ground since December 2025 with Cape Town and Johannesburg data centres. We do not win SA on residency alone; we need parity to be in the conversation | The first South African enterprise customer |
| **Durable orchestration** | Temporal self-hosted on Postgres, unifying the TypeScript and Python queues | Removes an entire class of home-grown timer defects and restores Valkey to a genuinely ephemeral role | Reaching a scale where a lost SLA obligation is a contractual breach rather than an embarrassment |
| **Language tier lift** | Self-hosted TTS for Swahili, isiZulu, Amharic, Somali and isiXhosa | These five have T1/T2 recognition and T4 synthesis. **Synthesis alone is what blocks them, and closing it converts five languages from voice-unusable to T2** | The first Language Pack sale, or a market entry that requires one |
| **Outbound** | `svc-campaign`: pacing, dialler modes, answering-machine detection, consent and quiet-hour gating | A distinct buying centre with distinct compliance exposure | A collections or sales customer |

### V2 (M20–M32) — "Workforce, and the compliance SKU as a product"

| Theme | Capability | Why | Commercial trigger |
|---|---|---|---|
| **Workforce management** | Erlang C and A, staffing, scheduling, adherence, intraday | Amazon Connect charges $27/agent/month for forecasting and scheduling. This is where seat pricing is defensible, and in a market running 30%+ annual attrition a module that demonstrably lowers attrition is worth more per seat than a dialler — the occupancy evidence is specific: 78% versus 85% correlates with roughly 20% longer agent tenure | The first capacity-planning crisis at a 250+ seat account |
| **Quality and gamification** | Scorecards, AI-assisted evaluation with κ calibration, appeals, coaching, points ledger | Connect charges $12/agent/month for evaluations. Bundled with WFM at $12 it undercuts Connect's combined $39 by 4.9× | The first QA audit finding |
| **Compliance as product** | Per-jurisdiction retention matrices, DSAR automation, breach-clock automation, SCC/TIA generation, the AI-disclosure ledger, PCI descoping evidence packs | D7: the margin is here, not in the base platform. SAQ D's 329 controls against SAQ A's 22 is the largest single compliance-cost lever a buyer has | An EU end-client vendor review, a regulator deadline, or a PCI audit — usually pulled forward by an external event |
| **Vector and search maturity** | Qdrant where recall or index size demands it; Typesense per domain service | Contained swaps behind existing ports, not rewrites | Retrieval quality complaints, or agent-facing search latency |
| **Analytics depth** | Custom report builder, scheduled exports, per-organisation reporting, SigNoz on its own cluster | Part 0 mandates SigNoz separation at **100 customers**: sharing the analytics ClickHouse beyond that means a log flood during an incident can breach a customer's dashboard-freshness SLO at exactly the worst moment | 100 customers, or the first Analytics Pro sale |

### Enterprise (M24+) — "Contract-triggered capability, never speculative"

| Theme | Capability | Commercial trigger |
|---|---|---|
| **Hard-localisation cells** | `xx-1` single-country cells for Rwanda (Art. 50), Zambia (s.70(1), which covers *processing*), Ethiopia (1321/2024) | **A signed contract only.** Priced as a dedicated SKU at no less than 2.0× measured run cost. A jurisdiction with hard localisation gets a full cell or gets no service — there is no partial compliance |
| **Multi-carrier redundancy per country** | Two live carriers minimum with proven failover under 2 s | The 99.99% voice commitment, which is not offered until demonstrated over 90 days |
| **Dedicated cells and databases** | Promotion with **zero application code change** | An enterprise security review |
| **BYOC and white-label** | Customer-supplied carrier; full removal of "powered by" | The BPO motion |
| **Desktop and mobile** | Tauri 2 wrapper for softphone device control and screen recording; React Native supervisor app | A BPO requiring device-level control, or a supervisor population that manages from a phone |
| **`eg-1`** | Cairo cell | An Egyptian BPO customer — noting that Egypt's PDPL requires *licences* to act as a processor, to process sensitive data and to transfer abroad, with an October 2026 deadline, so this is a licensing project and not only a deployment |

---

## 16.13 What could compress or extend the timeline

### 16.13.1 The three things that would most accelerate it

| # | Accelerator | Effect | Leading indicator |
|---|---|---|---|
| **1** | **A design partner who commits to a paid pilot in Discovery, with data access and a named sponsor** | **−2 to −3 months.** It removes the largest single source of drift in the plan, which is building against an imagined customer. It fixes the intent set, the language tiers, the channel mix and the success criteria in month one instead of month nine, and it starts the eight-week baseline clock early enough that it never becomes the binding constraint | A signed design-partner agreement with a data-access clause by the end of **week 6**. If no partner has signed by week 10, the plan is now speculative and the pilot date should be re-forecast, not defended |
| **2** | **The SRE hire being genuinely excellent, in post from Sprint F1** | **−1 to −2 months**, and it protects D4. Foundation and Deployment are five near-independent tracks and this is the person who runs three of them. It also removes the ADR-001 fallback decision entirely, keeping the residency SKU and the hard-localisation cells on the table | A signed offer before G0. A cell bootstrapped from zero, twice, by the end of M3 — the second time by someone who did not write it |
| **3** | **Aggressive scope discipline enforced by the gates** — specifically holding WFM, QA, campaign, gamification, the portal and the custom report builder out of Stages 1–4 | **−3 to −4 months, and it is the largest single lever available.** These are 32+ weeks of work with zero effect on first revenue. This accelerator costs nothing and requires only that the founders keep saying no | Count of services created versus the Part XVII plan, reviewed at every gate. **Any service created outside the stage's planned set is the leading indicator that this lever is being given away** |

### 16.13.2 The three most likely to delay it

| # | Delay | Effect | Leading indicator |
|---|---|---|---|
| **1** | **Carrier and number provisioning, and the Azure Speech commercial process** | **+2 to +4 months on Stage 4**, and potentially on the beachhead choice. These are external clocks: Nigerian mobile numbers are business-only and need a Certificate of Incorporation, an in-Nigeria business address and an executed Letter of Authorization; Kenya requires a local address inside the prefix locality with PO boxes rejected; Twilio's own Nigerian pages contradict each other, so Nigerian inbound is "apply and hope"; Africa's Talking Voice is live in only three of the seven countries it prices; and Azure publishes no Speech prices at all | **Elapsed days on the Discovery tracking sheet.** Concretely: no Nigerian DID in hand by day 60, or no written Azure quote by day 75. Either indicator triggers an immediate re-plan of the beachhead rather than a hope that it resolves |
| **2** | **The pilot and the voice build overlapping at M13–M15 with the CE or VOE hires late** | **+2 to +3 months.** Pilot support consumes 40–60% of a five-person team. If the customer engineer is not in post, that load lands on the CTO and one engineer, and the voice build simply stops while appearing to continue | Hiring pipeline status at G2 (M9.5). **If neither the CE nor the VOE has a signed offer at G2, the correct decision at that gate is to move the voice start from M13 to M16 deliberately, rather than to discover it at M15.** Secondary indicator: pilot support hours per week exceeding 12 for either founder |
| **3** | **AI quality and evaluation churn in P12** | **+1 to +2 months.** This is where non-determinism meets a small team's patience. The specific failure is an uncalibrated eval suite: the team tunes prompts against a moving instrument, quality feels like opinion, and weeks disappear without a measurable delta. It is compounded by the accented-English and low-resource-language reality, where a suite calibrated on `en-GB` says nothing useful about `en-NG` | **Gate-set to sealed-set divergence.** Part XVIII requires the sealed result within 3 points of the gate result; a widening gap means the suite is being overfitted. Secondary indicators: κ below 0.7 on QA questions in the pilot language, and more than two prompt promotions per week without a corresponding eval-score movement |

---

## 16.14 An honest calendar assessment

### 16.14.1 The numbers

| Milestone | Plan as drawn | **Honest realistic range** | Confidence |
|---|---|---|---|
| G0 Architecture Baseline | M1.5 | M1.5 – M2 | High |
| G1 Foundation Ready | M4.5 | M5 – M6 | Medium-high |
| G2 Digital Core Feature Complete | M9.5 | M10 – M12 | Medium |
| G3 Pilot Entry | M12.5 | **M13 – M16** | Medium |
| **First revenue (pilot invoice)** | **M13** | **M14 – M17** | Medium |
| **First converted recurring contract** | **M15.5** | **M17 – M20** | Medium |
| G4 Production Entry / GA | M17.5 | **M20 – M24** | Medium-low |
| V1 complete (voice + satellites + Temporal + first self-hosted TTS) | M18–M20 | **M22 – M27** | Low-medium |
| First BPO contract above 200 seats (Gate 6) | M24+ | M28 – M36 | Low |

### 16.14.2 The verdict

**Is the plan aggressive, realistic or conservative? It is aggressive on the calendar and realistic on the scope — and that combination is the correct one for a bootstrapped company, provided the founders read it correctly.**

The scope judgement is sound. Digital-first, human-served core before AI, AI before voice, voice before workforce — that ordering is forced by the dependency principles in §16.2 and it is what makes the plan buildable at all. The MVP is deliberately a fraction of the 37-service architecture, and Part XIX §19.14 is explicit that the path from MVP to V1 is a procurement exercise and a set of replica-count changes rather than an architectural rewrite. Nothing in the scope needs cutting.

The calendar is where the optimism lives, in three specific places. **First, external clocks.** Roughly four months of this plan depend on processes we do not control — Nigerian and Kenyan number KYC, Azure's commercial process, Meta's WABA and policy review, a pen-test slot, a native-speaker panel, and hardware lead times. Every one is started on Day 1, which is the only available mitigation, and none of them is shortened by working harder. **Second, the M13–M15 overlap** of a live pilot and the start of the voice build assumes two hires land on time. **Third, the estimate assumes no serious spike surprise** — if the accented-English bake-off comes back at a WER that makes `en-NG` unsellable, or if Lagos jitter makes the TTFAB budget unreachable without a satellite that cannot be funded before revenue, the plan changes shape rather than slipping.

**My stated position, for the record:**

- **First cash from a customer: month 14–15.** The plan says 13. Thirteen is achievable if the design partner signs in Discovery and the AI phase does not lose a month to eval churn; fifteen is the number I would put in a runway model.
- **First converted recurring contract: month 17–18.**
- **V1, meaning voice in production with the Nigerian and Kenyan satellites live: month 22–24.** The plan says 18–20 and I do not believe it. Voice is 20 weeks of the highest-variance work in the plan, it depends on external carrier processes, and it starts while a pilot is live. A three-to-four month buffer on this milestone specifically is not pessimism; it is the honest read of a phase with four independent hard tracks and one specialist engineer.
- **The plan is roughly one quarter aggressive overall**, and the compression is concentrated in Stages 3 and 4.

**What this means for the runway.** A bootstrapped company should plan cash against **month 15 for first revenue and month 18 for the first recurring contract**, not against month 13. Infrastructure is not the constraint — pre-revenue burn is $643/month, which is a rounding error against a five-person payroll of roughly $17,500/month. The constraint is elapsed months of payroll before revenue, and the difference between a 13-month and a 15-month first invoice is roughly $35,000 of runway. That is the number to hold, and it is the specific reason accelerator #1 in §16.13.1 — a design partner signed in Discovery — is worth more than any engineering decision in this document.

**One closing discipline.** The single most likely way this timeline fails is not any of the delays in §16.13.2. It is building too much before selling anything: passing G1 and G2 cleanly, feeling productive, and arriving at month 14 with an excellent platform and no signed customer. Part XXII treats that as the plan's primary failure mode and names what prevents it. This roadmap's contribution to preventing it is structural and should be read as such — **the published price list goes live in month 6, the design partner signs in month 1, the pilot is paid, and the gates measure evidence rather than effort.**
