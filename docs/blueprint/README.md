# AKILI — PLATFORM BLUEPRINT

**A hybrid Contact Centre Management / CCaaS platform: AI agents + human agents + ticketing + workforce management + quality assurance + analytics.** Built for African and emerging markets, architected from day one to compete globally.

**Enexus Services Limited · 20 August 2026 · Working codename AKILI (naming and trademark clearance is a separate workstream)**

> **No code has been written and none should be until Part 0 has been read.** This document set exists so that implementation can begin without redesigning the system halfway through. It is a blueprint, not a proposal.

---

## Start here

| If you have | Read |
|---|---|
| **10 minutes** | Part I — Executive Summary |
| **1 hour** | Part I, then Part 0 (canonical decisions), then Part XXIII (the recommendation) |
| **A build to start** | Part 0, then Part XV (MVP), then Part XVII (the 59 sprints), then Part XXIV (what to do on Monday) |
| **A decision to challenge** | Part 0 §0.1 (the seven decisions), Part XIV (build vs buy), Annex D (the evidence and the decision log) |
| **Doubts about the numbers** | Part XX (cost), Part XXI (commercial), `research/` (every price with its source URL) |

---

## The document set

### Binding

| Document | What it settles |
|---|---|
| **[Part 0 — Canonical Architecture Decisions](part-00-canonical-decisions.md)** | **BINDING, v1.4.** The seven load-bearing decisions, ten design principles, the technology stack, all 37 services and 5 apps, the event taxonomy, the Universal Work Item, the per-modality language tier registry, the AI behaviour contract, every SLO, the tenancy and cell model, the Definition of Done, and the standing rulings. **Where any other document contradicts this file, this file wins.** |

### Product and architecture

| Document | Contents |
|---|---|
| [Part I — Executive Summary](part-01-executive-summary.md) | The opportunity in five facts, the seven decisions, the numbers, the MVP, the risks, the recommendation |
| [Part II — Product Vision](part-02-product-vision.md) | The problem, the wedge, the three product modes, differentiation ranked and defended, target segments, the global path |
| [Part III — Complete Module Inventory](part-03-module-inventory.md) | All 25 briefed modules plus 20 argued additions, each with dependencies, communication, data, testing and scaling; the dependency matrix and module↔service map |
| [Part IV — Detailed System Architecture](part-04-system-architecture.md) | The nine layers, the five traffic paths and their budgets, the component reference for every service, cross-cutting concerns, the failure-mode matrix, the scaling model |
| [Part V — AI Architecture](part-05-ai-architecture.md) | The LLM gateway, the agent runtime, confidence and hallucination control, the tool risk tiers, retrieval, guardrails, **the multilingual programme**, AI governance |
| [Part VI — Voice & WebRTC Architecture](part-06-voice-webrtc-architecture.md) | Carrier abstraction, the SIP edge, the realtime AI voice loop and the TTFAB budget, WebRTC calling, recording with PCI descoping, voice analytics |
| [Part VII — Omnichannel Architecture](part-07-omnichannel-architecture.md) | The canonical message envelope, the channel capability matrix, the Connector SDK, every channel connector, identity resolution, the conversation↔ticket decision |
| [Part VIII — Human Agent Architecture](part-08-human-agent-architecture.md) | The agent desktop, **AI-to-human handover and the Handover Context Package**, agent-assist, presence and occupancy, the supervisor experience |
| [Part IX — Workforce Management](part-09-workforce-management.md) | Forecasting, Erlang C and Erlang A done properly, scheduling optimisation, intraday, adherence, and AI-native capacity planning |
| [Part X — Quality Assurance & Gamification](part-10-quality-assurance-and-gamification.md) | Scorecards, sampling, AI-assisted evaluation with calibration, appeals, coaching — and gamification designed against perverse incentives |
| [Part XI — Analytics & Reporting](part-11-analytics-and-reporting.md) | The two workloads, the semantic metric layer, ~130 metrics with definitions and 2026 benchmarks, the dimensional model, BPO multi-level reporting |
| [Part XII — Security & Compliance](part-12-security-and-compliance.md) | The threat model, authorisation, tenant isolation, encryption, **AI security**, the jurisdiction policy engine, every African data-protection regime with its actual requirements, the EU AI Act as engineering |
| [Part XIII — Data Architecture](part-13-data-architecture.md) | Store topology, the full conceptual data model by bounded context, the identity spine, partitioning, the ClickHouse model, the retention and jurisdiction matrix, DSAR execution |

### Decisions, plan and economics

| Document | Contents |
|---|---|
| [Part XIV — Build vs Buy vs Integrate](part-14-build-buy-integrate.md) | 93 subsystems classified across five verdicts, ten quantified deep-dives, the anti-pattern register, vendor concentration risk, and the total BUILD estimate |
| [Part XV — MVP Definition](part-15-mvp-definition.md) | The ten-step loop, module-by-module scope, the four stages, 14 acceptance criteria, **what deferring voice costs**, and the honest schedule reconciliation |
| [Part XVI — Development Roadmap](part-16-development-roadmap.md) | 20 phases in 6 stages with 5 gates, the critical path, Discovery done properly, staffing, pilot design, production launch |
| [Part XVII — Claude Code Sprint Plan](part-17-claude-code-sprint-plan.md) | **59 sprints**, each with all sixteen required fields; the critical path, the MVP cut line, and the conventions for the implementing agent |
| [Part XVIII — Testing & Quality Gates](part-18-testing-and-quality-gates.md) | The test pyramid, contract testing, tenancy testing, **AI evaluation methodology**, voice and multilingual testing, chaos, and six mandatory phase gates |
| [Part XIX — Deployment Architecture](part-19-deployment-architecture.md) | Environments, the cell and satellite topology, Kubernetes design, the cell bootstrap runbook, progressive delivery, HA, DR, capacity |
| [Part XX — Infrastructure Cost Model](part-20-infrastructure-cost-model.md) | Customer archetypes, unit cost built from first principles, fixed and variable cost at 10/50/100/500/1,000 customers, the self-hosted GPU crossover, sensitivity analysis |
| [Part XXI — Commercial Model](part-21-commercial-model.md) | The clearing envelope, the competitive price landscape, the recommended hybrid model with every SKU priced, the Resolution Ledger as a commercial artefact, margin by archetype, the BPO motion |
| [Part XXII — Key Risks](part-22-key-risks.md) | 51 risks with leading indicators, mitigations and owners; the ranked top ten; the four load-bearing assumptions; and a pre-mortem |
| [Part XXIII — Recommended Architecture](part-23-recommended-architecture.md) | The recommendation as a decision, the five hardest-to-reverse choices, six rejected alternatives argued fairly, what it does not solve, the conformance invariants |
| [Part XXIV — Final Implementation Sequence](part-24-final-implementation-sequence.md) | The first ten days, the first 90 days, the ordered master checklist, the decision log, the stop conditions, first-customer readiness |

### Annexes

| Document | Contents |
|---|---|
| [Annex A — Ticketing & Case Management](annex-a-ticketing-and-case-management.md) | The full domain specification: the exhaustive ticket model, lifecycle, the SLA engine, the workflow engine, escalation, AI ticket intelligence, and sprints T1–T14 |
| [Annex B — Faroflow Analysis](annex-b-faroflow-analysis.md) | Competitive analysis of the closest observable competitor, separating the observable from the inferred from the unverifiable; ideas adopted, ideas rejected, and what to build that nobody has |
| [Annex C — End-to-End Journeys](annex-c-end-to-end-journeys.md) | Eight complete journeys traced service by service, with latency, data footprint and billing consequence — **and the 14 architectural gaps that tracing them found** |
| [Annex D — Research, Sources & Decision Log](annex-d-research-sources-and-decision-log.md) | The research method, the twelve findings that shaped the architecture, unresolved vendor contradictions, Part 0's version history, the ADR register, and the known stale cross-references |
| [`research/vendor_pricing_research.md`](research/vendor_pricing_research.md) | Raw research: telephony, messaging, speech, LLM, media, cloud and observability pricing — every row with its source URL |
| [`research/ccaas_market_research.md`](research/ccaas_market_research.md) | Raw research: competitor pricing, African market data, data-protection law by country, operational benchmarks, vertical compliance |

---

## The seven decisions, in one table

Read these and you have the architecture.

| | Decision | The evidence |
|---|---|---|
| **D1** | Carrier abstraction with per-country local termination. **Telephony, not AI, is the cost driver.** | Nigerian mobile termination is 15.9× more expensive on Twilio than on a domestic aggregator; Kenya 20.4×. At retail CPaaS rates telephony is ~94% of a voice-AI minute. |
| **D2** | Multi-vendor speech router with a **self-hosted model tier**. This is the moat. | Deepgram supports one African language and no accented English. Azure alone has `en-NG`/`en-KE`/`en-ZA`/`en-GH` and publishes no prices. Seventeen African languages have no commercial synthesis at any price. |
| **D3** | **Own the channel layer.** Do not rent it. | Renting caps channel coverage, data residency and margin simultaneously — and hands the conversation data to a supplier who also sells the end product. |
| **D4** | **Region is a product feature.** Jurisdiction-pinned cells. | Hard localisation in Rwanda, Zambia (covering *processing*) and Ethiopia; latent in Kenya; pending in Ghana. Transcripts and embeddings are personal data. |
| **D5** | Media and inference **in-region**. Latency has no slack. | Acceptable TTFAB is 300–800 ms against an optimised component budget of 670–1,450 ms. Network alone is 100–300 ms. |
| **D6** | Hybrid pricing, **banded by channel**: $15–45/seat + $0.06–0.15 digital / $0.22–0.35 voice per verified resolution. | A human contact in Johannesburg costs $0.50–0.70. Western per-resolution pricing is *more expensive than a human here*. |
| **D7** | **The margin is in the compliance and language SKUs**, not the base platform. | PCI SAQ D is 329 controls against SAQ A's 22. EU AI Act Art. 50 is enforceable since 2 August 2026 with penalties to €15m or 3% of turnover. No African country holds EU adequacy. |

---

## How to use this set

**The change-control rule.** Part 0 is the only binding document; everything else elaborates it. When a downstream document, or the code, contradicts Part 0, one of them is a defect and someone must say which. Divergence is recorded as an ADR in Annex D §D.6 — never as a silent edit. Part 0 is already at v1.4 having absorbed 37 corrections, and the register of statements in downstream documents that are now superseded is in Annex D §D.6.

**For each sprint.** Read Part 0 first, the relevant domain part second, then the sprint entry in Part XVII. Never invent a service name or an event name — if something is genuinely missing, that is a gap to raise, not a blank to fill.

**Keeping it alive.** Re-validate the vendor research quarterly: in the eighteen months before this was written, one hosting provider repriced by up to 170%, a realtime speech model was deprecated, WhatsApp changed its billing model and Meta changed its gambling policy. And trace a journey whenever something feels wrong — doing it eight times found fourteen gaps that reading could not.

---

## The one-sentence version

**Build a multi-tenant, API-first, cell-deployable contact-centre platform where the AI plane is governed rather than merely prompted, the channel and carrier layers are owned rather than rented, African language capability is engineered rather than assumed, and residency is a product feature — then sell it before it is finished, because the way this company fails is eighteen months of excellent engineering with nobody's signature on anything.**
