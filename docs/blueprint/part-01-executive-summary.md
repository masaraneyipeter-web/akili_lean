# PART I — EXECUTIVE SUMMARY

**Project:** a hybrid Contact Centre Management / CCaaS platform combining AI agents, human agents, ticketing, workforce management, quality assurance and analytics — built for African and emerging markets, architected from day one to compete globally.
**Working codename:** AKILI (naming and trademark clearance is a separate workstream).
**Company:** Enexus Services Limited. Bootstrapped.
**Status of this document set:** complete architectural, product and implementation blueprint. No code has been written. That is deliberate — this exists so that implementation can begin without redesigning the system halfway through.

---

## 1. The opportunity, in five facts

Everything in this blueprint follows from research conducted on 20 August 2026 against primary sources. Five findings define the opportunity.

**One. The market is large, growing, and served badly.** Africa's contact-centre workforce is roughly 750,000–1.2 million and may double by 2030. South Africa alone has 300,000+ agents across 1,200+ operations, with export revenue growing from $1.04bn to ~$2.91bn in five years; Morocco has 120,000 seats, Egypt 100,000, Kenya 50,000. These operations are served either by Western CCaaS priced at 10–47% of an agent's own monthly salary, or by nothing.

**Two. Western AI pricing does not clear here.** A South African agent at R8,500–R12,000/month handling ~1,000 contacts implies a human cost of **$0.50–0.70 per contact**. Sierra prices at ~$1.50 per resolution, Lorikeet at $0.80–1.50, Intercom Fin at $0.99. Every one of them is *more expensive than a human in Nairobi or Johannesburg*. The AI value proposition in these markets is therefore not labour arbitrage — it is capacity, 24×7 coverage, language reach, consistency and compliance.

**Three. The language capability that would matter does not exist.** Deepgram — the default choice for voice AI — supports exactly **one** African language and **zero** African-accented English variants. Google Chirp recognises eleven indigenous languages but speaks only Afrikaans. **Azure is the only vendor on earth offering `en-NG`, `en-KE`, `en-ZA` and `en-GH` recognition** — and publishes no prices anywhere. For synthesis, seventeen African languages have **no commercial voice at any price**; total commercial coverage is one Afrikaans voice and one South African English voice.

**Four. The incumbents have not taken the continent.** NICE launched a South-Africa-resident instance in December 2025 — South Africa only. Genesys has a *satellite media* region in Cape Town, not a core region, and its December 2025 expansion added no sub-Saharan Africa. Meanwhile **Rwanda, Zambia and Ethiopia impose hard in-country data requirements** — Zambia's covering *processing*, not merely storage — which no incumbent can serve at all, and Kenya can activate the same by ministerial instrument.

**Five. The buyers are funded and procurement-ready.** One pan-African BPO group is deploying roughly **$144m of a $378m investment specifically on AI, automation and CX technology** across seven African countries. Another runs 18,000 agents across 19 countries and already uses conversational AI in production. These are multi-country buyers who need multi-tenant-within-tenant with per-country residency toggles — and no incumbent offers it.

---

## 2. The seven decisions that define the architecture

Each is derived from evidence, not preference. Each is expensive to reverse. Together they are the blueprint.

| | Decision | The evidence |
|---|---|---|
| **D1** | **Build a Carrier Abstraction Layer with per-country local termination.** Telephony, not AI, is the cost driver here. | Nigerian mobile termination is **$0.2349/min on Twilio versus ~$0.0148/min on Africa's Talking — 15.9×**. Kenya is 20.4×. At Twilio retail, telephony is ~94% of a voice-AI minute; on local interconnect it is ~50% of a ~$0.03 minute. Optimising model choice before fixing termination is misallocated effort. |
| **D2** | **Build a multi-vendor Speech Router with a self-hosted model tier.** This is the moat. | No single vendor covers African languages. Azure alone has accented English; Google Chirp alone has breadth in recognition; nobody has synthesis. Fine-tuning is reported to cut word error rates from ~40%→18.1% (Hausa), ~48%→23.7% (Yoruba), ~52%→22.4% (Igbo), and academic work shows 50–400 hours of data suffices to beat commercial APIs. |
| **D3** | **Own the channel layer. Do not rent it.** | The closest observable competitor rents its entire omnichannel ingestion from a third party, which caps its channel roadmap, pins that component's data to USA/Canada, and puts its per-message economics on someone else's price list — while that supplier also sells the end product. |
| **D4** | **Region is a product feature.** The platform deploys as an isolated, jurisdiction-pinned cell. | Hard localisation in Rwanda (Art. 50), Zambia (s.70(1), covering processing) and Ethiopia (1321/2024); latent in Kenya (s.50); pending in Ghana. Transcripts, summaries and embeddings are all personal data, so shipping audio to a US endpoint is a live legal question, not a latency one. |
| **D5** | **Put media and inference in-region. Latency has no slack.** | Acceptable time-to-first-audio is 300–800 ms; the optimised component budget totals 670–1,450 ms; the industry median p50 is already 1.4–1.7 s. Network alone is 100–300 ms. A South African operator reports that under 300 ms the bot sounds "abrasive" and over 700 ms the customer notices. Routing Lagos audio to Virginia consumes the entire inference allowance. |
| **D6** | **Hybrid pricing: low seat fee, per-resolution banded by channel, transparent consumption pass-through.** | The clearing envelope is **$15–45 per seat** (3–8% of agent cost) and **$0.06–0.15 per digital resolution / $0.22–0.35 per voice resolution** — banded because a voice resolution costs ~5.4× a digital one to deliver. The Resolution Ledger is the invoice, so it is a first-class auditable, exportable, disputable object. |
| **D7** | **The margin is in the compliance and language SKUs, not the base platform.** | PCI-DSS **SAQ D is 329 controls; SAQ A is 22** — architectural descoping is the largest compliance-cost lever a buyer has. EU AI Act Art. 50 became enforceable 2 August 2026 with penalties to €15m or 3% of turnover, and most African BPO work is UK/EU/US-facing. No African country holds EU adequacy, so SCCs and a transfer impact assessment are mandatory on every EU-facing engagement. Ship them as product. |

---

## 3. What is being built

A single multi-tenant platform of **37 services and 5 applications** across eight planes, operating in three modes from the same codebase: **AI contact centre**, **human contact centre**, and **hybrid** — the difference being configuration, not product.

| Plane | What it does |
|---|---|
| **Edge & Experience** | The agent desktop, admin console, supervisor operations, customer portal and embeddable widget |
| **Communication** | Terminates every channel — PSTN voice, WebRTC, web chat, WhatsApp, email, Telegram, Facebook, Instagram, X, SMS, USSD — and normalises it to one message envelope |
| **Work Distribution** | The ACD, the Universal Work Item, the routing engine, the automation engine and the SLA engine |
| **Customer & Case** | Customer 360, ticketing and case management, knowledge management |
| **AI** | The LLM gateway, agent orchestrator, retrieval, speech routing, language tiering, guardrails, agent-assist and AI governance |
| **Workforce & Quality** | Forecasting and scheduling, quality assurance, gamification |
| **Analytics** | Event ingestion, the metric semantic layer, real-time and historical reporting |
| **Platform** | Identity, configuration, audit, billing, notifications, integration, compliance |

Two abstractions make the whole thing hold together, and they are the most important design content in the blueprint:

**The Universal Work Item.** Everything routable — a call, a WhatsApp message, an email, a USSD session, a ticket needing follow-up, a QA review, a supervisor approval — is one entity with a type, a concurrency cost and routing predicates. The router knows only work items. Adding a channel means adding a connector, not touching the router. This is what makes "add channels without redesigning the core" true rather than aspirational.

**The per-modality language tier registry.** Every language carries three current tiers — text, recognition, synthesis — and the effective voice tier is the worst of the three. This produces the right behaviour automatically: a Swahili *chat* is fully AI-serviceable (T1 text) while a Swahili *call* is human-only (T4 voice, because no synthesis exists), and isiNdebele is human-only everywhere. A single tier per language cannot express that, and a platform that assumes uniform language capability will confidently mishandle its most important markets.

---

## 4. Build, buy, integrate

Of 93 classified subsystems: **45 BUILD, 30 SELF-HOST OSS, 16 BUY, 6 INTEGRATE, 1 BUILD LATER.** We run someone else's open source almost twice as often as we pay a vendor — which is the defining characteristic of a bootstrapped stack.

**We build** the wedge and only the wedge: the channel layer, the carrier abstraction, African language capability, the routing engine, the ticket and SLA engine, AI-native workforce planning, and the AI governance loop.

**We self-host** PostgreSQL, ClickHouse, NATS JetStream, Valkey, Keycloak, LiveKit, Kamailio, SigNoz and Langfuse on Kubernetes over OVH bare metal, with AWS `af-south-1` for the South African cell. This saves roughly **$14,000–19,000/month at 100 customers** and requires one genuinely SRE-capable engineer from the first sprint. The managed fallback is viable — but it forfeits D4 entirely, because neither ClickHouse Cloud nor Confluent offers an African region. That is a decision to abandon a differentiator, not merely to accept a higher run rate.

**We refuse** four tempting shortcuts, each with the arithmetic in Part XIV: building on Amazon Connect (whose $0.038/voice-min is the genuine price floor, and 1.46× our complete delivered minute); building on Twilio Flex; renting the channel layer and the voice runtime; and adopting an agent framework whose abstractions would take custody of the prompt versioning and trace provenance that regulated buyers require.

---

## 5. The numbers

### Cost

| | 10 customers | 100 | 1,000 |
|---|---|---|---|
| Cost per interaction | ~$0.038 | ~$0.038 | ~$0.038 |
| Cost per verified resolution | ~$0.10 | ~$0.092 | ~$0.092 |
| Pre-revenue infrastructure burn | **$643/month** | | |

**There is no unit-level economy of scale in this business.** Cost per interaction is flat from 50 to 1,000 customers, and — to two decimal places — it equals Amazon Connect's price for a single voice minute. At 1,000 customers the cost base is dominated by **telephony 35.5%, speech-to-text 22.8%, LLM inference 9.8%**. Telephony plus speech is 67%; LLM inference never exceeds 12% at any scale. Switching to Twilio African retail termination would add ~$6.5m/month and take gross margin from 65% to **−2.8%**. That single sensitivity is D1's entire justification.

### Price

| | |
|---|---|
| Core platform | $19 / $29 / $45 per seat (BPO band $16–24) |
| Verified resolution — digital | $0.15, tiering to $0.06 at volume |
| Verified resolution — voice | $0.35, tiering to $0.22 at volume |
| Contained and Assisted resolutions | **Free, every tier, forever** |
| WFM + QA bundle | $12/seat (against Amazon Connect's combined $39) |
| Compliance Pack | $250–$3,500 per jurisdiction — the D7 margin line, at ~92% |
| Language Pack | $450 per language; **accented English is free, in the base platform** |

Gross margin runs **62–64%** for SME through enterprise archetypes and **~50%** for a 2,000-seat BPO, where the gap is almost entirely telephony pass-through at thin margin — which is why bring-your-own-carrier is both margin- and gross-profit-accretive for that segment.

### Schedule

Three independent estimation methods disagree, and the disagreement is surfaced rather than averaged away. Part XVI's phase model gives month 13; Part XIV's engineer-month model gives month 13–14; **Part XVII's bottom-up 59-sprint plan gives month 20, by two independent calculations that converged.** Part XVII is the most rigorous.

**Plan against month 18 for first revenue and treat anything earlier as upside.** Total BUILD effort is ~214 engineer-months raw, ~246 with contingency; the binding constraint is calendar, not payroll. V1 with voice and the Nigerian and Kenyan satellites live is month 22–24.

---

## 6. The MVP

The smallest complete loop, on three channels, for one buyer profile.

**In:** web chat, WhatsApp and email; the AI text agent with grounded retrieval and typed read-and-reversible-write tools; AI-to-human handover with the full Handover Context Package; the ACD; the agent desktop; ticketing through the SLA engine; Customer 360; knowledge; analytics instrumented from the first sprint; full administration; and the non-negotiable security floor — tenant isolation, encryption, audit, guardrails failing closed, and the AI-disclosure ledger.

**Out:** voice, WebRTC, telephony, recording, WFM, QA, gamification, the customer portal, outbound campaigns, and certifications.

**Voice is deliberately deferred, and it is the most contested decision in the document.** It roughly triples the surface area and introduces the failure class — a dropped call in front of a new customer's operations director — that most reliably ends a pilot. The digital loop validates the same AI, routing, handover and ticket machinery at a third of the complexity, with failure modes that degrade rather than drop. What this costs is stated plainly in Part XV §15.7: it forfeits the majority of the market's contact volume, the IVR-replacement proposition, and the largest gross-profit line, until V1.

**The MVP is done when a design partner signs a paid twelve-month contract.** The other thirteen acceptance criteria exist because that will not happen without them.

---

## 7. Where the durable advantage is

Seven differentiators, ranked by durability rather than by demo appeal:

1. **Indigenous-language synthesis.** Seventeen languages have no commercial voice; five are voice-blocked *solely* by missing synthesis despite good recognition. Closing synthesis alone converts five languages from unusable to serviceable. This requires data and model work, not integration — and no vendor in the competitive set has any speech capability at all.
2. **Jurisdiction cells.** A competitor must re-architect, not configure.
3. **Owning the channel layer.** The switching cost runs the other way.
4. **Carrier abstraction with local termination.** Carrier relationships take years and nobody outside the region is motivated to build them.
5. **BPO multi-level tenancy.** Copyable, but nobody retrofits a two-key tenancy model cheaply.
6. **Compliance shipped as product.** High value now, will commoditise.
7. **Published pricing and published SLAs.** Trivially copyable — and valuable while it lasts, in a market where almost every vendor hides both.

**Note the uncomfortable pattern, because it should drive sequencing: the most durable advantages are the least demonstrable, and the most saleable are the least durable.** The compliance pack and the published price list win the first deals. The language models and the carrier relationships are what make the company hard to displace in three years. Both programmes must run at once, and the temptation will be to fund only the first.

---

## 8. The principal risks

| Risk | Why it is the one to watch |
|---|---|
| **Building too much before selling anything** | The most likely failure mode by a wide margin. Eighteen months of excellent engineering with no signed customer feels exactly like success until the month the money ends. The countermeasure is a paid design-partner agreement inside Discovery — paid for access and influence, not for a finished product. |
| **Azure as an unpriced single point of failure** | It is the sole source for African-accented English recognition, and it publishes no prices anywhere. This is a Day-1 commercial action, not a procurement detail. |
| **The SRE hire not happening** | ADR-001's entire economic case rests on it, and the fallback forfeits the residency differentiator. |
| **Containment below the business case** | Every unit-economic and headcount projection is sensitive to it, and it can be tested cheaply against a design partner's historical tickets *before* any of our code exists. |
| **The seat-count paradox** | If the product works, the customer needs fewer seats. Hybrid pricing exists precisely to keep our revenue aligned with their success rather than opposed to it. |
| **Well-capitalised AI-native challengers moving down-market** | Sierra at $15.8bn, Decagon at $4.5bn, Parloa at $3bn. None currently prices for these markets, and none has African language capability — but capital covers a lot of distance. |
| **Incumbent consolidation** | NICE acquired Cognigy for $955m. Incumbents can buy agentic capability rather than build it, which argues for an architecture that is cleanly separable and API-first. Ours is. |

---

## 9. How this blueprint was validated

Three practices found defects that reading alone would not have, and they are worth carrying into implementation:

1. **Writing every domain document *against* the binding decisions** rather than alongside them surfaced twenty corrections to Part 0 — including a queue-ownership ambiguity, a durable-orchestration choice unavailable to ten of the services that needed it, and two service-level objectives that composed serially into a guaranteed breach.
2. **Tracing eight complete customer journeys** through the architecture found fourteen further gaps, nine of which were invisible until someone tried to use the system rather than describe it: an unfalsifiable language rule, a guardrail latency budget that breached the voice SLO while passing its own, a curated phrase bank with no owning service, and no owner at all for a customer-facing one-time passcode at MVP.
3. **Making Part 0 the single binding document**, with every divergence recorded as an architecture decision rather than a silent edit, means the blueprint can be corrected rather than quietly abandoned.

Part 0 is now at version 1.4, having absorbed thirty-seven corrections, the last three found by a mechanical audit of the finished set. The full history and the register of stale cross-references are in Annex D. **The method is the transferable part: every sprint that cannot be traced end to end has found a gap, and the gap is worth more than the sprint.**

---

## 10. The recommendation

**Build it, in this order, against this architecture, with the MVP boundary drawn where Part XV draws it — and sell something before it is finished.**

The specific commitments:

- **Start the long-lead items on day one.** Nigerian and Kenyan number provisioning has real KYC lead time. Azure Speech has no published price and must be negotiated. WhatsApp BSP onboarding takes weeks. Regulatory registrations take months. None of these are engineering, all of them gate engineering, and all of them can start before the first line of code.
- **Build contracts, tenancy and observability first** — not a demo. A demo built before the tenancy model is a demo that gets thrown away, and the pressure to show something impressive early is answered by a deliberately scoped wedge demo, specified in Part XXIV, not by starting in the wrong place.
- **Run the two cheap falsification tests in the first eight weeks.** Take the digital-only proposition to ten qualified prospects and count how many will sign a paid design-partner agreement. Run the AI loop against a design partner's real historical tickets and knowledge base and measure containment. Together they cost about ten weeks of founder and one engineer's time, and between them they confirm or destroy the core of the plan — at a point where destroying it is still cheap.
- **Plan runway against month 18, not month 13.**
- **Fund the language programme early even though it will not close a deal this year.** It is the only advantage on the list that compounds.

The single most important thing to get right is not technical. **It is arriving at month 18 with a signed customer rather than a finished platform.** Everything in this blueprint is designed so that those two things are not in tension — but if they ever are, the customer wins.
