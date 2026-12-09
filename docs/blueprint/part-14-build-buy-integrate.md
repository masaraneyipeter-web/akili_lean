# PART XIV — BUILD vs BUY vs INTEGRATE

**Status:** Conforms to Part 0 v1.2. Where this document extends Part 0, it says so and records a proposed ADR.
**Scope:** every major subsystem in the 37-service inventory (§0.5), classified, priced, and given an exit path.
**Cost basis:** `research/vendor_pricing_research.md` and `research/ccaas_market_research.md`, both fetched 20 August 2026, plus the derived unit costs in Part XX. Any figure not traceable to those files is labelled **[ESTIMATE]** with its reasoning shown.

---

## 14.1 The decision framework

Principle §0.2.7 — *buy commodity, build the wedge* — is a slogan until it has a test. This section is the test. It is applied identically to every row in §14.2, including the rows where the answer is uncomfortable.

### 14.1.1 The seven criteria

Each subsystem is scored against seven questions. They are ordered: a subsystem that fails C1 and C2 is bought regardless of what C4 says about cost, and a subsystem that fails C6 cannot be bought at any price.

| # | Criterion | The question | Why it is decisive for *this* company |
|---|---|---|---|
| **C1** | **Defensible differentiation** | If a competitor bought the same component from the same vendor, would our product be materially worse? | We are a challenger with no capital advantage. The only durable asset is a capability an incumbent cannot buy off a shelf. §0.2.7 enumerates seven: channel ownership, carrier abstraction, African language capability, the routing engine, the ticket/SLA engine, AI-native workforce planning, the AI governance loop. |
| **C2** | **Critical path to a published SLO** | Does an SLO in §0.11 depend on this component's latency, availability or correctness? | A bought component inside a 99.99% path bounds that path at the vendor's own availability. A 99.99% router delivering through a 99.9% transport is bounded at 99.9% — §0.11 already makes this argument for `svc-realtime`; it applies to every purchased dependency. |
| **C3** | **Switching cost if the decision is wrong** | If the vendor fails, triples its price, is acquired, or deprecates the product, what does it cost in dollars and engineer-days to leave? | Measured, not asserted. Amazon Nova Sonic is listed as deprecating September 2026 (research §5.1) after less than eighteen months of availability. Twilio announced the end-of-life of Programmable Video and then reversed it (research §7). Vendor roadmaps are not commitments. |
| **C4** | **True build cost** | Engineer-months to first production use, plus annual maintenance, plus the opportunity cost of what those months would otherwise have shipped. | At a loaded $3,500/month per engineer (Part XX A-27), an engineer-month is cheap in cash and ruinously expensive in calendar. A bootstrapped company's binding constraint is elapsed time, not payroll. |
| **C5** | **Margin forfeited at scale** | What does the vendor take per unit at 100 and at 1,000 customers, expressed against the D6 price bands? | D6 fixes digital resolutions at $0.06–$0.15 and voice at $0.22–$0.35. A per-unit vendor fee is not a cost line; it is a slice of a price we have already published. Any fee above roughly 20% of the unit price is disqualifying. |
| **C6** | **Residency (D4) and latency (D5)** | Can this component run inside a Rwandan, Zambian or Ethiopian cell? Can it answer inside the TTFAB budget from Lagos? | Zambia s.70(1) covers *processing*, not merely storage. Rwanda Art. 50 and Ethiopia 1321/2024 mandate in-country storage. Neither ClickHouse Cloud nor Confluent offers an African region (research §8.3); nor does any managed identity vendor. A component that cannot be deployed in-cell forecloses a revenue line, not merely a region. |
| **C7** | **Credible open-source self-host** | Is there a mature project with a permissive or copyleft-but-usable licence that we can run ourselves? | This is the question that changes the answer most often, and it is why the four verdicts in the source brief are insufficient. |

### 14.1.2 The five verdicts

The source brief specified four verdicts. This document uses five, and the fifth is the most frequently used one in the stack.

| Verdict | Definition | Obligations it creates |
|---|---|---|
| **BUILD** | We write the code, own the schema, and carry the maintenance forever. | A service in §0.5 with an OpenAPI document, an event contract, an SLO, a runbook and a Definition-of-Done per §0.13. |
| **BUY** | A commercial vendor, paid in cash, consumed through a port we define. | A named second source or a documented fallback, a switching-cost estimate in engineer-days, and a review trigger. |
| **INTEGRATE** | We adapt to a system the *customer* or a *partner* already owns, through a provider-agnostic interface. | A published connector contract, field mapping, and an explicit statement of which side is the system of record. We never assume we win a displacement fight we do not need to have. |
| **SELF-HOST OSS** | Someone else's open source, run by us, on our own infrastructure, in our own cells. | Version pinning, an upgrade budget in engineer-days per year, a backup and restore runbook, a licence review, and an owner. It is *not* free. |
| **BUILD LATER** | Deliberately deferred, with a named promotion trigger and a costed interim workaround. | The trigger must be observable — a customer count, a volume threshold, a signed contract, a named complaint — never "when we have time". |

**Why SELF-HOST OSS must be a fifth verdict.** Collapsing it into BUY hides the cost; collapsing it into BUILD hides the leverage. It is neither. ADR-001 in §0.3 already prices this trade: self-hosting Postgres, ClickHouse, NATS, Keycloak, LiveKit, SigNoz and Langfuse costs roughly **$3,300/month at 100 customers** against **$17,000–22,000** for managed equivalents — a saving of **$14,000–19,000/month** — in exchange for one genuinely SRE-capable engineer from Sprint F1. That is not a buy decision (we pay no licence and carry all the operational risk) and it is not a build decision (we write no database).

It is also, measurably, the dominant answer wherever we are *not* writing the code ourselves. Of the 93 rows in §14.2, 45 are BUILD — those are the 37 services and 5 apps that constitute the product. Of the remaining 53 rows, **30 are SELF-HOST OSS against 16 BUY, 6 INTEGRATE and 1 BUILD LATER**. Put plainly: **for every component we bring in from outside, we run someone else's open source almost twice as often as we pay a vendor.** A framework with only four verdicts would force 30 of those 53 decisions into a category that misprices them — and would make ADR-001, the largest single cost decision in the blueprint, unclassifiable.

For a bootstrapped company the verdict is also the one that resolves C5 and C6 simultaneously. A self-hosted component has no per-unit fee, so it cannot erode a published resolution price; and it deploys inside a Zambian cell, so it cannot foreclose a residency SKU. Those two properties are exactly the two that kill most commercial options in this market.

**The honest cost of the verdict, stated once.** SELF-HOST OSS converts a predictable monthly invoice into an unpredictable 03:00 page. It requires that someone can restore a Postgres cluster from PITR under pressure, upgrade Keycloak across a breaking realm migration, and diagnose a ClickHouse merge storm. §0.3's fallback note is correct and must not be softened: if the SRE hire does not happen, the managed path is viable *only* for a non-localised business, and taking it is a decision to abandon D4 and the revenue line attached to it — not merely to accept a higher run rate.

### 14.1.3 How ties break

When two verdicts score equally, the tie breaks in this order: **residency (C6) → margin at scale (C5) → switching cost (C3) → build cost (C4)**. Residency first because it is binary and legal. Margin second because a bootstrapped company dies of gross margin, not of engineering estimates. Build cost last because it is the criterion we are worst at estimating and the one most easily corrected by deferral.

---

## 14.2 The master classification table

Grouped by the eight planes of §0.5, followed by cross-cutting platform and go-to-market subsystems. Costs are indicative monthly figures at the **100-customer** scale point unless stated, because that is the scale at which Part XX's fixed-cost crossovers bite and at which §0.3's mandatory SigNoz separation trigger fires.

### Plane 1 — Edge & Experience

| Subsystem | Verdict | Chosen vendor / technology | Indicative cost | Reasoning (one sentence) | Switching cost if wrong | Review trigger |
|---|---|---|---|---|---|---|
| API edge / gateway | **SELF-HOST OSS** + BUILD control plane | Envoy (Apache-2.0) + Node xDS control plane | Compute only, ~$60/mo share | Envoy's xDS lets tenant routing and rate-limit policy be driven from `svc-config` without a gateway redeploy, which Kong OSS cannot do (§0.3). | Low — 10–15 engineer-days to move policy to another proxy; the control plane is ours either way | V1 gate; or first p95 gateway overhead breach of 120 ms |
| Real-time fan-out | **BUILD** | `svc-realtime`, TS, over NATS + WebSocket | Compute only | The offer-delivery path carries a 99.99% SLO and a 150 ms p95 (§0.11); no third-party fan-out service will underwrite that inside a Zambian cell. | High — it is the transport every app depends on | V1 gate |
| Agent Desktop, Admin, Supervisor, Portal | **BUILD** | React 19 / Vite / TanStack / Tailwind 4 / shadcn/ui / Zustand (§0.3) | Compute + CDN | The omnichannel workspace *is* the product surface; every incumbent's differentiation lives here. | Total — this is not switchable, it is rewritable | Never (irreversible, see §14.8) |
| Embeddable widget | **BUILD** | Vanilla TS + Preact, Shadow DOM, < 60 KB gzip | Cloudflare CDN, negligible | Must load on a 3G Lagos connection and must not collide with the host page's framework; no vendor widget meets both. | Medium — 15 engineer-days | V1 gate |
| Design system | **SELF-HOST OSS** (owned copy) | shadcn/ui + Radix primitives + Tailwind 4, vendored into `packages/ui` | $0 | shadcn/ui is copied into the repo rather than imported, so there is no upstream that can break or relicense us. | Nil by construction — we already own the source | Never |
| Charting | **SELF-HOST OSS** | Recharts (MIT), via shadcn charts; ECharts (Apache-2.0) as the escape hatch for dense supervisor wallboards | $0 | Charting is a solved commodity and building it is the anti-pattern in §14.4; Recharts is already implied by §0.3's shadcn/ui choice. **New in Part XIV — proposed ADR.** | Low — 5–8 engineer-days per surface | First wallboard that misses its render budget |
| CDN / WAF / DDoS | **BUY** | Cloudflare | ~$150/mo usage incl. R2 and Realtime (Part XX) | Nobody self-hosts DDoS absorption, and R2 co-location makes egress free where it matters most. | Medium — 10 engineer-days to move DNS, WAF rules and widget delivery | Annual; or a Cloudflare policy change affecting African PoPs |

### Plane 2 — Communication

| Subsystem | Verdict | Chosen vendor / technology | Indicative cost | Reasoning | Switching cost | Review trigger |
|---|---|---|---|---|---|---|
| Channel ingestion layer | **BUILD** | `gw-channel` + Connector SDK | Compute only | D3. Renting it caps channel coverage, residency and gross margin simultaneously — see §14.3.1. | Total | Never (irreversible) |
| Channel connectors (WhatsApp, web chat, email, SMS, USSD, Messenger, Instagram, Telegram) | **BUILD** on the SDK | Ours | Compute only | USSD and local aggregators are not on any Western vendor's roadmap and never will be (Part VII §7.1). | Per connector, low — 12–18 engineer-days each | Per-connector, on volume |
| WhatsApp BSP | **BUY**, dual-sourced | Meta Cloud API direct ($0 platform fee) as default; **360dialog €49/number** for pre-verification and a <4 h SLA; Twilio for sub-9,800-msg tenants | $49–$249/number/mo where used | Twilio's $0.005/message is **75%** of Meta's own Nigerian utility rate of $0.0067 — a structural margin transfer, not a convenience premium (research §2.3). | Low — 5 engineer-days per BSP adapter; the connector is ours | Volume crossover at 9,800 msg/number/month, computed and displayed in `web-admin` |
| Telephony carriers | **BUY**, multi-sourced, negotiated directly at scale | Africa's Talking (KE/UG/NG), Amazon Chime SDK PSTN (NG inbound $0.003/min), Twilio-**ZA POP** (ZA), wholesale SIP, client-delivered SIP | Usage; see §14.3.2 | The Nigeria spread is **15.9×** and Kenya **20.4×** — carrier selection dominates the entire AI stack by an order of magnitude (D1). | Low per carrier by design — that is the point of the abstraction | Quarterly rate review; any new local interconnect |
| Carrier abstraction layer | **BUILD** | `svc-telephony` — number inventory, adapters, least-cost routing, CDRs, fraud, per-country regulatory document tracking | Compute only | The abstraction *is* the margin; see §14.3.2. | Total | Never (irreversible) |
| SBC / SIP edge | **SELF-HOST OSS** | Kamailio (GPL-2.0) | Compute, ~$120/mo share | Kamailio is the proven carrier-facing SBC; a commercial SBC (Oracle, Ribbon) publishes no price and adds a licence per session — the exact per-unit fee C5 forbids. | Medium — 20–30 engineer-days to Asterisk/FreeSWITCH or Jambonz (documented fallback, Part VI) | V1 gate; or a second carrier refusing our signalling profile |
| Media SFU | **SELF-HOST OSS** | LiveKit (Apache-2.0), self-hosted, with LiveKit SIP bridging PSTN and WebRTC into one media plane | ~$0.00002/min (Part XX) | Self-hosted SFU is 3–13× cheaper per minute than LiveKit Cloud or Daily and ~14× cheaper than Chime SDK above 500–1,000 concurrent calls (research §7.1); see §14.3.7. | Medium — 25–40 engineer-days to mediasoup or Janus | 1,000 concurrent calls; or a LiveKit licence change |
| TURN / relay | **BUY** | Cloudflare Realtime, $0.05/GB with 1,000 GB free | ~$0 at MVP; ≈ 46,000 free audio call-hours | Free tier removes relay cost from the model almost entirely; the marginal rate of $0.0000176/min is negligible. | Very low — coturn self-hosted is a two-day fallback | 1,000 GB/month exceeded |
| Conversation system of record | **BUILD** | `svc-conversation` | Compute only | One domain, one owner, one store (§0.2.3); the message envelope is the contract every channel normalises to. | Total | Never |
| Email transport (customer channel) | **BUILD** the MIME layer, **BUY** deliverability | `svc-email` + AWS SES / Postmark for egress; inbound via our own MX | SES ≈ $0.10 per 1,000 **[ESTIMATE — not in research; Bird's published $0.42–0.80 per 1,000 is the only fetched comparator, research §1.5]** | Thread reconstruction, bounce classification and DMARC handling are ours; IP warming and deliverability reputation are not buildable at our volume. | Low — 5 engineer-days per ESP adapter | Deliverability incident; or 5M emails/month |
| SMS | **BUY** via carrier adapters | Africa's Talking, local aggregators, Twilio fallback | Usage; **per-country SMS rates are not published in the research file** — priced at contract | Same D1 logic as voice: domestic aggregators beat CPaaS retail by an order of magnitude. | Low | Per-country, on first volume |
| Recording pipeline | **BUILD** | `svc-recording` — DTMF masking windows, PCI/PII redaction, encryption, retention, playback authorisation | Compute + R2 storage ~$0.00002/min | SAQ D (329 controls) versus SAQ A (22 controls) is the largest single compliance cost lever available to a buyer (D7); a bought recorder puts the recording platform back in scope. | Total | Never (irreversible — a bought recorder cannot be descoped) |
| Transcript assembly | **BUILD** | `svc-transcript` | Compute | Diarisation, segment indexing and redaction propagation to 100% of derived artefacts is a compliance obligation, not a feature. | High | V1 gate |
| Outbound campaign / dialler | **BUILD LATER** (V1) | `svc-campaign` | — | Pacing, AMD, consent and quiet-hour gating are well understood but not needed to prove the wedge; Connect prices the comparator at $0.045/min + $0.005/attempt. | — | First customer with a contracted outbound programme |

### Plane 3 — Work Distribution

| Subsystem | Verdict | Chosen technology | Indicative cost | Reasoning | Switching cost | Review trigger |
|---|---|---|---|---|---|---|
| ACD / routing engine | **BUILD** | `svc-routing` over the Universal Work Item (§0.8) | Compute only | Named wedge component; the work-item abstraction is what makes "add a channel without redesigning the core" true, and no vendor exposes a routable abstraction that spans USSD and QA review tasks. | Total | Never (irreversible) |
| Presence / capacity | **BUILD** | `svc-presence` | Compute | Agent-state timeline contiguity of 100% is a hard requirement because WFM adherence depends on it (§0.11); no external presence service guarantees contiguity. | Total | Never |
| Workflow automation | **BUILD** the engine, **SELF-HOST OSS** the durable substrate | `svc-workflow` on BullMQ/`taskiq` (MVP) → Temporal (V1) | Compute | Tenant workflow definitions are configuration (§0.2.1); Temporal removes an entire class of home-grown timer bugs and has first-class TS *and* Python SDKs. | Engine: total. Substrate: 15–20 engineer-days | V1 gate — the Temporal migration is a scheduled decision, not a discovered one |
| SLA engine | **BUILD** | `svc-sla` with a per-minute reconciliation sweep | Compute | Named wedge component; ±5 s timer accuracy with zero lost obligations is the thing enterprise buyers actually test. | Total | Never |

### Plane 4 — Customer & Case

| Subsystem | Verdict | Chosen technology | Indicative cost | Reasoning | Switching cost | Review trigger |
|---|---|---|---|---|---|---|
| Customer 360 | **BUILD** core, **INTEGRATE** external CRM | `svc-customer` + federation adapters | Compute | Identity resolution, consent and preference are ours because they are compliance objects; the customer's Salesforce, Zoho, Dynamics or HubSpot remains the system of record for commercial data. | Core total; adapters 8–12 engineer-days each | Per CRM, on first request |
| CRM (customer-facing) | **INTEGRATE** | Salesforce, HubSpot, Zoho, Dynamics, Freshsales via `svc-integration` | $0 to us | Displacing a CRM is a fight we do not need; Salesforce Service Cloud runs $25–$550/seat and those buyers are not switching. | Nil | Per connector |
| Ticketing / case management | **BUILD** | `svc-ticket` (Annex A) | Compute | Named wedge component. Ticketing is the connective layer between conversations, SLAs and the Resolution Ledger; Connect charges $0.12 per case created, which at BPO volume is a tax on the object our billing depends on. | Total | Never (irreversible) |
| Ticketing (incumbent) | **INTEGRATE** at Enterprise | Zendesk, Freshdesk, Jira Service Management | $0 to us | An enterprise with 400 Zendesk agents buys our voice, AI and WFM long before it migrates its ticket history. | 10–15 engineer-days per adapter | First Enterprise deal with an incumbent desk |
| Knowledge base | **BUILD** authoring, **INTEGRATE** ingestion | `svc-knowledge` + connectors for Confluence, Notion, SharePoint, Zendesk Guide, public sites | Compute | Per-language variants and gap detection are language-tier-aware (§0.9) and no external KB models a T4 language; the *content* usually already lives somewhere else. | Core high; connectors low | Per connector |

### Plane 5 — AI

| Subsystem | Verdict | Chosen vendor / technology | Indicative cost | Reasoning | Switching cost | Review trigger |
|---|---|---|---|---|---|---|
| LLM inference | **BUY**, multi-sourced, with an in-cell self-hosted tier | Gemini 3.1 Flash-Lite ($0.25/$1.50 per 1M), GPT-5.6-luna ($0.10/$0.60), Claude Sonnet 5 ($2/$10) for hard reasoning; self-hosted open weights in hard-localisation cells | $0.00053–$0.00132 per voice minute (Part XX §20.2.1) | Frontier inference is the clearest commodity in the stack and the price falls quarterly; a 7.65× change of model moves a Twilio-routed Nigerian minute by 3.2%. | Low by design — `gw-llm` is the port; 3–5 engineer-days per provider | Monthly price review; immediate on any deprecation notice |
| LLM gateway | **BUILD** | `gw-llm` (Python) | Compute; p95 routing overhead < 40 ms | Jurisdiction pinning, per-tenant budgets and Resolution-Ledger-grade token attribution are policy we must own; see §14.3.4. | Total | Never |
| Agent orchestration framework | **BUILD** — explicitly *not* LangChain/LangGraph | `svc-ai-orchestrator` on plain provider SDKs + Pydantic v2 | Compute | §0.4. Deterministic, auditable, typed tool contracts with step-level provenance; see §14.3.4 for what we lose. | Total | Never (irreversible) |
| Realtime speech-to-speech | **BUY selectively, never on the critical path** | Gemini Live (~$0.0225/min derived); OpenAI gpt-realtime-2.1 ($0.144/min derived) rejected on price | $0 at MVP | S2S is 2.1–3.0× the cascaded stack (Config B $0.00745 / Config D $0.01047) and forfeits the Speech Router's per-language provider choice entirely. | Low — it is an option, not a foundation | T1-language premium tier request; or S2S price parity with cascaded |
| STT | **BUY** multi-vendor + **BUILD** models for unsupported languages | Azure (sole source for `en-NG`/`en-KE`/`en-ZA`/`en-GH`), Google Chirp (11 indigenous languages), AssemblyAI $0.0025/min (generic English), self-hosted faster-whisper at $0.001457/min | $0.00080–$0.00919 per voice minute | D2. No single vendor covers this market; see §14.3.3. | Router: total. Per provider: 5–8 engineer-days | Quarterly capability probe in `svc-aiops`; Azure commercial review |
| TTS | **BUY** where a voice exists + **BUILD** where none does | Deepgram Aura-1 ($15/1M), Google Standard ($4/1M), Polly Generative `en-ZA` *Ayanda* ($30/1M), ElevenLabs Flash ($50/1M, ~75 ms TTFB); self-hosted XTTS-v2 / Piper | $0.00017–$0.01418 per voice minute | **Ten languages have no commercial synthesis at any price**; five are voice-blocked solely by that absence. | Same as STT | Same as STT |
| Speech router | **BUILD** | `svc-speech` | Compute + GPU | This is the moat. See §14.3.3. | Total | Never (irreversible) |
| Self-hosted speech model programme | **BUILD**, staged per language | Fine-tuned Whisper-large-v3 / MMS / W2v-BERT (STT); MMS-TTS / XTTS-v2 / Piper (TTS) | $850/mo per L40S-class GPU **[ASSUMPTION A-15]**; programme $8,000–12,000/mo amortised (Part XXI) | Nobody sells Swahili, isiZulu, Amharic, Somali or isiXhosa synthesis; 50–400 hours of data beats commercial APIs on these languages. | Not switchable — there is nothing to switch to | Per language, on tenant demand — never on linguistic interest |
| Translation | **BUY** via `gw-llm`, **SELF-HOST OSS** at V2 | Gemini 3.1 Flash-Lite as the translation engine (≈$0.0007 per 400-token exchange, derived); NLLB-200 self-hosted at V2 | Negligible | LLM translation at Flash-Lite rates undercuts every dedicated MT API in the research file and reuses a gateway we already own; Lelapa Vulavula ($0.003–$0.005/call) is retained as a specialist second source for SA languages. | Low | T3 back-translation quality complaint |
| Embedding models | **BUY** then **SELF-HOST OSS** | Fireworks embeddings (≤150M params $0.008/1M tokens; 150–350M $0.016) → bge-m3 / multilingual-e5 on the GPU we already run | < $50/mo | Embeddings of customer content are *processing* under Zambia s.70(1), so a hard-localisation cell must embed locally; the GPU exists for speech anyway. | Low, but re-embedding a corpus is a batch job with a real clock | First hard-localisation cell |
| Vector store | **SELF-HOST OSS** | pgvector in the same Postgres → Qdrant self-hosted at V2 | $0 marginal at MVP | Starting in Postgres avoids a second system, a second backup story and a second residency surface; Pinecone and friends have no African region and publish nothing fetchable. | Low — the `VectorStore` port makes this a contained swap | Recall degradation, or index size beyond one node |
| RAG pipeline | **BUILD** | `svc-rag` | Compute | Citation validity of 100% is an SLO (§0.11) and §0.10.4 makes unsourced factual claims a blocked event, not a discouraged one — no framework enforces that. | Total | Never |
| Guardrails / PII / PAN detection | **BUILD** the policy engine, **SELF-HOST OSS** the detectors | `svc-guardrail` + Presidio (MIT) + a small in-cell classifier | $0.00042 per voice minute (two passes per turn, Part XX) | Retell charges **+$0.01/min for PII removal**; at the 1,000-customer streaming volume of 69.3M minutes/month that single add-on would be **$693,000/month** — and it fails closed inside our loop, so it cannot be a remote call. | Total | Never (irreversible — it is the PCI descoping boundary) |
| Agent assist | **BUILD** | `svc-agent-assist` | Compute | Compare Zendesk Copilot at $50/agent/month and Twilio Flex Agent Copilot at $0.035/voice-min: at a 1,000-seat BPO that is $50,000/month for a feature that must be inside our own conversation state to work. | High | V1 gate |
| AI governance / prompt registry / evals | **BUILD** | `svc-aiops` | Compute | Named wedge component; §0.10.8 forbids prompt strings in application code and requires a promotion gate, which makes prompt governance a first-class domain, not a vendor's schema. | Total | Never |
| LLM observability | **SELF-HOST OSS** | Langfuse | ~$0 marginal (rides existing nodes) | Langfuse Cloud is $29–$2,499/month plus $8/100k units, and LangSmith would put customer conversation content in a US processor — a direct D4 conflict (§0.4). | Low — 5 engineer-days; the OTel spans are ours | 100-customer trace volume review |

### Plane 6 — Workforce & Quality

| Subsystem | Verdict | Chosen technology | Indicative cost | Reasoning | Switching cost | Review trigger |
|---|---|---|---|---|---|---|
| WFM forecasting (Erlang C/A, patience fitting, shrinkage, occupancy) | **BUILD** | `svc-wfm` (Python: `statsmodels`, `scipy`, prophet-class) | Compute | §0.2.7 now names AI-native workforce planning as wedge; Connect's published comparator is **$27/agent/month** and the data foundation is 60–70% of the work regardless. | Total | Never |
| Schedule optimisation solver | **SELF-HOST OSS** (the brief called this BUY) | OR-Tools CP-SAT (Apache-2.0) at V2, warm-started from our heuristic | $0 licence | Do not write a solver. OR-Tools is a library under a permissive licence that we run ourselves — under §14.1.2's definitions that is SELF-HOST OSS, not BUY; there is no vendor and no invoice. | Low — the heuristic is retained forever as fallback and warm start | V2, on the first schedule-*quality* complaint rather than a feasibility failure |
| Labour-law and entitlement content | **BUY the content, BUILD the engine** | Per-country legal review under version control | **[ESTIMATE]** $2,000–5,000 per country initial, $500–1,000/yr maintenance — reasoning: a day or two of local employment-law counsel per jurisdiction | Writing employment law from memory is the highest-risk activity available in this module. | Nil — content is data | Per country, before first sale in it |
| Payroll / HRIS / time-and-attendance of record | **INTEGRATE** | Customer's existing system | $0 | Deep, out of scope, locally fragmented. | Nil | Per customer |
| Incumbent WFM interoperability | **INTEGRATE** at Enterprise | Bidirectional adapter for CommunityWFM, NICE, Verint, Alvaria | 10–15 engineer-days per adapter | Removes "we already own WFM" from every enterprise deal instead of forcing a displacement fight — the same conclusion Smartz Solutions reached commercially. | Nil | First Enterprise deal with incumbent WFM |
| QA scoring | **BUILD** | `svc-qa`, with bought LLM inference for AI-assisted scoring | Compute + inference | Connect charges **$12/agent evaluated/month**; Cohen's κ > 0.7 per question per language is only verifiable if we own the scorecard, the sampling and the calibration. | Total | V1 gate |
| Gamification | **BUILD** | `svc-gamification` | Compute | Thin, and the guardrails against perverse incentives are a product position we will not outsource; a points ledger that reconciles to 100% is 6–8 weeks, not a purchase. | Medium | V1 gate |

### Plane 7 — Analytics

| Subsystem | Verdict | Chosen technology | Indicative cost | Reasoning | Switching cost | Review trigger |
|---|---|---|---|---|---|---|
| OLAP engine | **SELF-HOST OSS** | ClickHouse, single node → cluster | 1–2 × OVH RISE-L, **$177–$354/mo** | See §14.3.6. No African region exists on ClickHouse Cloud, so this is a residency decision as much as a cost one. | High — 30–45 engineer-days of query and ingestion rework | 100 customers (mandatory SigNoz separation); first cluster split |
| Ingestion | **BUILD** | `job-ingest` | Compute | Event→queryable p95 < 6 s with zero loss and an audited restatement path beyond 24 h is not a vendor product. | Total | V1 gate |
| Metric registry, report builder, drill-through, scheduled exports | **BUILD** | `svc-analytics` | Compute | Zero reconciliation variance against OLTP *and* the Resolution Ledger (§0.11) is only achievable if one system owns the metric definitions; Metabase or Superset would own them instead. | High | V1 gate |
| Embedded analytics for BPO end-clients | **BUILD** | Scoped embed tokens per organisation | Compute | A BPO's twelve end-clients must each see their own SLA definitions in their own branding without inferring the other eleven exist — no embedded-BI vendor models `organization_id`. | High | V1 gate |
| Business intelligence for our own operations | **SELF-HOST OSS** | Metabase (AGPL) against a read replica | ~$0 marginal | Our internal reporting is not a product surface and should not consume product engineering. | Nil | Never |

### Plane 8 — Platform

| Subsystem | Verdict | Chosen technology | Indicative cost | Reasoning | Switching cost | Review trigger |
|---|---|---|---|---|---|---|
| Identity / SSO / SCIM | **SELF-HOST OSS** | Keycloak, hybrid realm strategy (§0.3), fronted by `svc-identity` | Compute share of one RISE-M, **$118/mo** node shared | Per-MAU and per-connection pricing breaks at BPO scale; see §14.3.5. | High — 25–35 engineer-days plus a user-migration and password-reset event | V1 gate; **and a hard review at 200 realms** (see §14.8) |
| Authorisation | **BUILD** | RBAC + scoped permissions in `svc-identity`; Postgres RLS on `tenant_id` **and** an organisation *set* | Compute | The BPO model requires a supervisor spanning several organisations while an end-client user sees exactly one — a single-valued organisation variable cannot express both, so this is our schema. | Total for the model; OpenFGA (Apache-2.0) is the deferred escape hatch | First customer requiring per-record sharing rules |
| Secrets | **SELF-HOST OSS** | SOPS + age + External Secrets Operator (MVP) → OpenBao (V1) | $0 licence | OpenBao is the Apache-2.0 Vault fork; HashiCorp's BSL relicensing is exactly the licence risk this verdict exists to avoid. | Low — 8 engineer-days | V1 gate |
| Event bus | **SELF-HOST OSS** | NATS JetStream | Compute share | Single binary, no JVM, native multi-tenancy. Confluent Cloud's Standard floor is ~**$385/month** plus $0.035–0.050/GB and **has no African region**; WarpStream is cheaper ($100/mo control plane + $0.01/GiB) but is still a hosted control plane outside a localisation cell. | Medium — the `EventBus` port allows adding Redpanda/Kafka as an analytics log at V2 without removing NATS | V2 analytics volume; JetStream retention or replay insufficiency |
| OLTP database | **SELF-HOST OSS** | PostgreSQL 17 via CloudNativePG, one physically separate cluster per jurisdiction cell | 2 × OVH RISE-M, **$236/mo** | Neon at $0.106–$0.222/CU-hr + $0.35/GB-month and Supabase at $25/mo + compute add-ons to $3,730 are both viable *and* both foreclose hard localisation; a logical database in a shared cluster shares WAL, backups and superuser across jurisdictions and fails Rwanda Art. 50. | Very high — 40+ engineer-days and a migration window per cell | Never for the engine; per-cell topology at each new cell |
| CDC | **BUILD** | Transactional outbox + publisher worker | Compute | Debezium would drag Kafka in purely for CDC. | Low | V2 |
| Cache / ephemeral state | **SELF-HOST OSS** | Valkey 8 (BSD), AOF + replication at MVP | Compute share | Valkey not Redis, for licence certainty; at MVP it also holds durable obligation state, which is why `svc-sla` has a reconciliation sweep. | Low — Redis-compatible by construction | V1 (Temporal restores Valkey to a genuinely ephemeral role) |
| Durable workflow | **SELF-HOST OSS** | BullMQ + `taskiq` on Valkey (MVP) → Temporal on Postgres (V1) | Compute | Temporal Cloud's per-action pricing is not in the research file and is a per-unit fee on our own orchestration — the exact C5 disqualifier. | Medium — 15–20 engineer-days | V1 gate |
| Object storage | **BUY** primary, **SELF-HOST/local S3** where mandated | Cloudflare R2 (zero egress) + per-jurisdiction S3-compatible | ~$0.015/GB-mo **[A-12]** | Recording retrieval and QA playback are egress-heavy; R2's zero egress is decisive. Hard-localisation cells cannot use R2 and use a local provider. | Low — S3 API compatibility | Per cell |
| Search | **SELF-HOST OSS** | Postgres FTS (MVP) → Typesense (V1), one collection per owning domain service | Compute share | Typo-tolerant agent-facing search is a commodity; Algolia and Elastic Cloud price per record or per node with no African region. | Low | V1 gate |
| Feature flags | **SELF-HOST OSS** | OpenFeature + Unleash | $0 licence | Flags are how vertical packs and per-tenant capability gating ship, so every SKU depends on them — LaunchDarkly's per-seat model would tax our own entitlement system. | Low — 5 engineer-days | Never |
| Observability / APM | **SELF-HOST OSS** | OpenTelemetry → SigNoz on the ClickHouse we already run | ~$0 marginal until the 100-customer separation trigger | Datadog at $15–23/host plus **$1.70 per million indexed log events** is 1–2 orders of magnitude too expensive at contact-centre volume, and its LLM-observability pricing is not even public. | Medium — OTel is the port, so 10–15 engineer-days | **100 customers — mandatory separation from the analytics cluster** |
| Error tracking | **SELF-HOST OSS** | GlitchTip | ~$0 marginal | Sentry's self-hosted deployment is materially heavier to operate for equivalent value at our scale. | Very low — 3 engineer-days | GlitchTip SDK compatibility becoming limiting |
| CI/CD | **BUY** + **SELF-HOST OSS** | GitHub Actions → ArgoCD | **[ESTIMATE]** $200–600/mo at 5–8 engineers, reasoning: standard per-minute runner billing at trunk-based cadence | Nobody should run their own CI control plane at this size; the deployment half (ArgoCD) is ours because it must reach into every cell. | Low — Actions workflows are portable to GitLab/Forgejo in ~10 engineer-days | Runner spend exceeding $1,000/mo |
| IaC | **SELF-HOST OSS** | **OpenTofu** (MPL-2.0, Linux Foundation) per §0.3 v1.3 / ADR-010 — Terraform rejected on BUSL-1.1, consistent with Valkey-not-Redis and OpenBao-not-Vault | $0 | Every environment reproducible from git. | Low — OpenTofu is a drop-in at current provider versions | Immediate — this is a licence decision, not a technical one |
| Kubernetes | **SELF-HOST OSS** | k3s, self-managed, one cluster per cell | Included in node cost | One substrate everywhere, including in cells where no managed Kubernetes exists. | Very high | Never |
| Compute substrate | **BUY** | OVH bare metal RISE (**$77–$354/mo**), AWS `af-south-1` for `za-1` (+~15%), local providers for hard-localisation cells (×1.4–1.8 **[A-19]**) | $2,282/mo per shared cell (Part XX) | Hetzner's June 2026 repricing (dedicated-CPU cloud up ~170%) removed its historic advantage; OVH is the only bootstrapper option with fully published prices. | Low per provider — k3s + OpenTofu makes the substrate fungible | Annual; or any provider price rise above 20% |
| Audit log | **BUILD** | `svc-audit`, append-only, hash-chained, fail-closed for the blocking class | Compute | 99.99% availability and tamper-evidence; a bought log store cannot implement the blocking/spooling split in §0.11. | Total | Never |
| Configuration registry | **BUILD** | `svc-config` | Compute | Configuration over code (§0.2.1) is the first design principle; the registry *is* the mechanism. | Total | Never |
| Usage metering + Resolution Ledger | **BUILD** | `svc-billing` | Compute | The ledger is the invoice and buyers will contest it; see §14.3.10. | Total | Never (irreversible) |
| Rating, price books, entitlements | **BUILD** | `svc-billing`, multi-currency (ZAR, KES, NGN, EGP, MAD, GHS) | Compute | Entitlements drive feature flags, residency SKUs and the credit-risk degradation ladder in Part XXI §21.7.5 — a vendor's subscription object cannot express "degrade to Contained-only at 30 days past due". | Total | Never |
| Invoicing, dunning, payment collection | **BUY** | Stripe (international card, invoicing), Paystack / Flutterwave (NG, GH), M-Pesa Daraja (KE), debit order / Ozow / PayFast (ZA) | Blended processing **1.8%–3.5%** of revenue by segment (Part XXI §21.7.4) | Nobody should build payment rails or dunning in six currencies; the interesting object is upstream of the invoice, not the invoice. | Low — 8–12 engineer-days per PSP | Per market, on first customer |
| Tax calculation and filing | **BUY** | Stripe Tax or equivalent | **[ESTIMATE]** ~0.4–0.5% of transaction value — reasoning: standard transaction-percentage model for embedded tax engines; **not in the research file, verify before contracting** | VAT rates, reverse charge, place-of-supply and digital-services rules change monthly across seven jurisdictions; see §14.3.10. | Low | Annual; or entry into a jurisdiction the vendor does not cover |
| Notification routing | **BUILD** | `svc-notify` | Compute | Per-user preference and quiet hours across email/SMS/push/in-app/webhook is thin and must respect the same consent objects as the customer channel. | Medium | V1 gate |
| Integration hub | **BUILD** | `svc-integration` — connector registry, credential brokerage, signed replayable webhooks, field mapping | Compute | This is the surface every INTEGRATE verdict in this document lands on; buying an iPaaS would put customer credentials in a third-party processor. | Total | Never |
| Compliance engine | **BUILD** | `svc-compliance` — jurisdiction policy, retention matrix, DSAR, breach clocks, SCC/TIA generation, AI-disclosure ledger | Compute | D7. Breach clocks differ by jurisdiction (Zimbabwe 24 h, Rwanda 48 h then 72 h, Nigeria and Egypt 72 h, Uganda "immediately") — this cannot be a runbook, it has to be code. | Total | Never (irreversible) |

### Cross-cutting and go-to-market

| Subsystem | Verdict | Chosen technology | Indicative cost | Reasoning | Switching cost | Review trigger |
|---|---|---|---|---|---|---|
| Contracts + codegen | **BUILD** | `packages/contracts`, OpenAPI 3.1 + JSON Schema → TS and Python clients | Compute | §0.2.2 makes this the single source of truth; it is the mechanism by which 37 services stay coherent under a small team. | Total | Never |
| Data import / migration tooling | **BUILD** | Importers for Zendesk, Freshdesk, Genesys and CSV exports | Compute | This is a sales weapon, not plumbing: it is what converts "we already have Zendesk" into a migration date. | Medium | Before the first competitive displacement deal |
| Survey / CSAT collection | **BUILD** on `gw-channel` | Ours | Compute | Because we own the channel layer, a post-interaction survey rides the connector we already have; Delighted or SurveyMonkey would put response data in a foreign processor and break the D4 story for a two-question form. | Low | V1 gate |
| Status page | **SELF-HOST OSS** | Static site on Cloudflare Pages, deliberately hosted outside the cells it reports on | ~$0 | A status page inside the failing cell is not a status page. Atlassian Statuspage is inexpensive but is one more US processor and one more thing to be down. | Very low | Never |
| Documentation site | **SELF-HOST OSS** | Docusaurus (MIT) on Cloudflare Pages | ~$0 | Docs-as-code in the monorepo, versioned with the contracts they describe; Mintlify-class vendors charge per seat for markdown hosting. | Very low | Never |
| Support desk for our own customers | **BUILD — by dogfooding** | AKILI itself, from the first sprint the ticket service exists; a shared mailbox before that | $0 | Our own support desk is the highest-frequency eval suite we will ever have, and a founder answering tickets in `web-agent` finds defects no test does. | Nil | If dogfooding ever blocks a customer response, buy a stopgap for one quarter |
| CRM for our own sales | **BUY cheap** | A single low-tier CRM seat set | **[ESTIMATE]** $50–150/mo total at Y1 headcount — reasoning: entry tiers observed at $7–29/seat in the research (HubSpot Starter $7, Intercom Essential $29) | Eleven Year-1 customers do not need a CRM programme. | Nil | 50 customers |
| PDF and document rendering | **SELF-HOST OSS** | Headless Chromium via Playwright, or WeasyPrint for invoices and SCC/TIA artefacts | ~$0 | See §14.4. | Very low | Never |
| Voice-agent prototyping (pre-MVP only) | **BUY, then discard** | Vapi ($0.05/min, BYO keys, $10 starter credit) | < $100 total | It proves the loop in a day and answers "does an accented-English Nigerian call work at all" before we build anything; it is explicitly not the production runtime (§0.4). | Nil — it is thrown away | The moment `gw-voice` handles a real call |

---

## 14.3 Deep-dive justifications — the ten decisions that matter

Ten decisions carry the company. Each is presented as options with real prices, the analysis, the decision, the cost at scale, the risk accepted, and the exit path.

### 14.3.1 Channel layer — BUILD

**The options.**

| Option | Price | What it gives | What it costs us |
|---|---|---|---|
| Rent an omnichannel layer (Zendesk Sunshine Conversations, as Faroflow does per its own subprocessor page) | Per-message; Amazon Connect's published $0.010/message is the closest observable proxy | Day-one WhatsApp, Messenger, Instagram, web chat, delivery receipts, a vendor's compliance posture | Channel coverage capped at the vendor's roadmap; residency fixed at USA/Canada for that component; gross margin sliced per message |
| Buy a CPaaS omnichannel API (Twilio Conversations, Infobip) | Twilio WhatsApp $0.005/message on top of Meta; Infobip not published | One API, one invoice | 75% markup on Meta's own Nigerian utility rate; no USSD; no local aggregators |
| **BUILD `gw-channel` + Connector SDK** | Compute only — fits inside an existing OVH RISE-L at **$177/month** | Every channel we choose, on our schedule, in our cell | 5 engineer-months for the gateway and SDK, plus 12–18 engineer-days per connector |

**The analysis.** Two arithmetic facts settle it.

*Margin.* D6 fixes the digital resolution band at **$0.06–$0.15**. A conversation averages eight messages (Part XX A-06 basis). At a rented layer's $0.010/message, the channel alone costs **$0.08 per resolution** — **53% of the top of our own published band and 133% of the bottom of it.** At the bottom of the band a rented channel layer is loss-making before a single token is spent. The owned path at Nigeria's blended Meta rate of $0.003585/message (Part XX §20.3) costs **$0.0287 per resolution — 19%** at $0.15. That is a **34-percentage-point gross-margin swing on the digital SKU**, which is the SKU with the highest volume and the lowest price.

At a single mid-sized BPO tenant's **1,000,000 digital messages per month**, the rented layer is **$10,000/month of pure COGS**; the owned path is one 360dialog number at €49, Meta pass-through of roughly $3,585, and compute already paid for — **about $3,634**. The rented layer costs more per month than the entire compute substrate of a jurisdiction cell.

*Residency.* Sunshine Conversations processes in the USA and Canada. A tenant in Rwanda, Zambia or Ethiopia therefore cannot be served at all — Zambia's s.70(1) covers *processing*, not merely storage. Renting the channel layer does not degrade D4; it deletes it, along with the hard-localisation SKU priced in Part XXI and the in-country residency line item. The rented layer also forecloses **USSD**, which is the single most-used interactive channel in much of West and East Africa, carries `concurrency_cost` 1.0 against a network-enforced 60–180 s session timeout, and appears on no Western vendor's roadmap.

**The decision.** BUILD. This is the single biggest architectural divergence from the closest observable competitor, and it is deliberate.

**Cost at scale.** At 100 customers the channel layer's marginal cost is compute inside existing nodes; at 1,000 customers Part XX shows Meta Cloud API direct against Twilio's $0.005/message saving **$821,500/month** on 164.3M WhatsApp messages — more than Meta's own fees.

**Risk accepted.** We carry every connector's breakage. Meta throttles a WABA and there is no BSP account manager to escalate through — which is precisely why 360dialog is retained as a paid second source for tenants needing pre-verification and a <4 h SLA. We also carry the WhatsApp policy risk in §14.5, which no engineering mitigates.

**Exit path.** The Connector SDK's normalisation contract means a rented layer could be added as *one more connector* if a channel proves genuinely unbuildable — Apple Messages for Business, for instance, which requires an approved intermediary. That is the escape hatch, and it costs about 10 engineer-days per rented channel.

### 14.3.2 Telephony — BUILD the abstraction, BUY the carriers, negotiate directly at scale

**The options, with real rates.**

| Route | Carrier rate $/min | Delivered AI voice minute (Part XX) | Telephony share |
|---|---|---|---|
| Nigeria mobile out — Africa's Talking (MTN) | **0.014835** | **$0.02598** | 59.7% |
| Nigeria mobile out — Twilio Programmable Voice | **0.2349** | **$0.24549** | **95.7%** |
| Nigeria inbound — Amazon Chime SDK PSTN | **0.003000** | **$0.01357** | 22.9% |
| Kenya mobile out — Africa's Talking | **0.019305** | **$0.03157** | 66.8% |
| Kenya mobile out — Twilio | **0.3933** | **$0.40537** | **97.4%** |
| South Africa mobile out — Twilio **ZA POP** | 0.0459 | $0.05677 | 81.6% |
| South Africa mobile out — Twilio standard route (mis-routed) | **0.3709** | **$0.38177** | 97.3% |
| BPO client-delivered SIP trunk | **0.0000** | **$0.00745** | 0.0% |

**The analysis.** Nigeria mobile outbound is **$0.2349 on Twilio against ~$0.0148 on Africa's Talking — a 15.9× spread.** Kenya is **$0.3933 against ~$0.0193 — 20.4×.** Delivered end-to-end, the Nigerian minute differs by **9.45×** between those two routes and the cheapest-to-dearest Nigerian spread in the table is **18.1×**.

Set that against model choice. Part XX §20.2.4 shows a **7.65× change of LLM model moves the total cost of a Twilio-routed Nigerian minute by 3.2%**. Switching that same call from Twilio to Africa's Talking moves it by **89%**. Any hour spent optimising the model before the termination is fixed is misallocated, and D1 says so.

South Africa contains the trap that proves the abstraction's value: **route 13 costs 6.73× route 11 for the same carrier**, and the only difference is whether the call is pinned to the Twilio-ZA PoP. An easy, expensive, silent misconfiguration. A least-cost-routing engine that treats PoP selection as a first-class routing attribute prevents a class of error that a single-CPaaS architecture cannot even express.

**Why not buy the abstraction.** There is nothing to buy. CPaaS aggregators *are* the retail layer whose margin we are removing; a routing engine sold by a carrier optimises for that carrier. The abstraction is 5 engineer-months and it is the mechanism of D1.

**Why still BUY the carriers.** We will not become a licensed operator in seven countries. Number provisioning alone requires, per country: Nigerian business registration plus a Nigerian business address plus an executed Letter of Authorisation; Kenyan address inside the prefix locality with PO boxes refused; South African proof of local address with a business obliged to hold a South African one. Africa's Talking, Chime SDK and Twilio have already done that work. We buy termination and origination; we own selection.

**Negotiate directly at scale.** Africa's Talking Voice is live in **only Kenya, Uganda and Nigeria** per its own coverage page, despite publishing rates for seven countries. Wholesale SIP sits between CPaaS retail and domestic interconnect at $0.05–0.16/min for Nigeria and $0.07–0.18/min for Kenya (aggregator-sourced, directional only). The sequence is therefore: domestic aggregator where one exists → direct interconnect negotiation once a country's monthly minutes justify a commercial minimum → wholesale SIP as the third source → CPaaS retail as the fallback of last resort, priced into every comparison.

**Cost at scale.** At 1,000 customers, routing African traffic domestically rather than through Twilio retail is the single largest cost item in the entire model — Part XX puts the total identified saving from carrier and BSP decisions at roughly **$1.39M/month against a $3.35M base (41%)**, the difference between a 65% and an 80% gross margin.

**Risk accepted.** Domestic aggregators are single-country, thinly capitalised relative to Twilio, and their quality is not contractually guaranteed at Twilio's level. We therefore run at least two sources per revenue-material country, and `svc-telephony` carries per-tenant monthly cost ceilings as a survival feature, not a billing feature.

**Exit path.** Every carrier is an adapter behind one interface. Losing any single carrier is a routing-table change plus a number-porting programme — days of engineering, weeks of regulatory paperwork. That asymmetry is why regulatory document tracking per country is in `svc-telephony`'s scope from V1.

### 14.3.3 Speech — BUY multi-vendor, BUILD the router, BUILD the models nobody sells

This is the moat, so the analysis is done properly.

**The coverage facts that eliminate the obvious answers.**

| Vendor | Price | African coverage | Verdict |
|---|---|---|---|
| Deepgram Nova-3 | $0.0048/min streaming | **Exactly one African language (Afrikaans). No African-accented English at all.** | The default choice for voice AI is unusable here |
| AssemblyAI Universal-Streaming | **$0.0025/min — cheapest credible streaming** | No African languages; no accented English | Non-African traffic only |
| Speechmatics | $0.0040/min standard | Swahili only; accent-agnostic single pack | Marginal |
| Google Chirp / Chirp2 / Chirp3 | $0.016/min entry → **$0.004/min above 2M min/mo**; batch $0.003 | **11 of 12 indigenous languages** — but **no `en-NG`, `en-KE`, `en-ZA`, `en-GH`** | Indispensable for indigenous languages |
| **Azure AI Speech** | **Not published anywhere public** | **The only vendor with `en-NG`, `en-KE`, `en-ZA`, `en-GH`** | Indispensable and unpriceable |
| Commercial TTS, indigenous languages | — | **Google: one Afrikaans Standard voice. Polly: one `en-ZA` voice (*Ayanda*). Otherwise nothing at any price.** | Ten languages have no synthesis |

**The analysis, in three parts.**

*First, no single-vendor strategy exists.* The cheapest vendors support almost nothing here; the broadest vendor cannot recognise Lagos English; the only vendor that can recognise Lagos English publishes no prices. A platform that supports isiZulu but mis-transcribes Lagos English has solved the wrong problem, because urban African contact-centre traffic is predominantly accented English. The router is therefore not an optimisation — it is the only architecture that works.

*Second, the accent tax is quantified and it is the largest procurement risk in the model.* Moving from AssemblyAI generic English to Azure accented English raises the non-telephony stack from **$0.00745 to $0.01526 at PAYG (2.05×)** and to **$0.01047 at committed rates (1.41×)**. Sole supplier, unpublished pricing, a 41–105% premium, on the single most commercially important locale set. That combination is not a negotiating position; it is an exposure.

*Third, the self-hosted crossover arrives early and the arithmetic is not close.* Using Part XX's GPU assumptions — an L40S-class 48 GB box at **$850/month [A-15]**, faster-whisper large-v3 int8 at 30 concurrent streams, 45% utilisation:

| Workload | Self-hosted $/min | Comparator | Comparator $/min | Break-even/GPU/month | **With N+1** |
|---|---|---|---|---|---|
| Streaming STT | **0.001457** | Azure committed | 0.0080 | 106,250 min | **212,500 min** |
| Streaming STT | 0.001457 | AssemblyAI | 0.0025 | 340,000 min | 680,000 min |
| Batch STT | **0.000615** | Azure / AWS batch | 0.0060 | 141,667 min | **283,334 min** |
| TTS — XTTS-v2 | **0.001093** | Deepgram Aura-1 | 0.00425 | 200,000 min | 400,000 min |
| TTS — Piper on CPU | **0.000172** | Deepgram Aura-1 | 0.00425 | 41,647 min | 83,294 min |
| TTS — indigenous | 0.001093 | **no product exists** | — | **1 minute** | 1 minute |

The crossover against Azure is reached at roughly **13–18 customers on batch transcription and 20–25 on streaming STT** — between the 10- and 50-customer scale points, not at some distant future volume. And Config E (indigenous language, fully self-hosted) totals **$0.00279/min excluding telephony — 3.75× cheaper than Config D and 2.1× cheaper than the generic-English quality reference.** The language moat pays for itself on unit cost alone, before any consideration of the languages nobody sells.

**The decision.** BUY multi-vendor STT and TTS behind a router we own. BUILD self-hosted models, sequenced by tenant demand: first the five languages voice-blocked *solely* by absent synthesis — Swahili, isiZulu, Amharic, Somali, isiXhosa, all of which already have T1/T2 recognition — because closing synthesis alone converts five languages from voice-unusable to T2. Then fine-tuned STT for Yoruba, Hausa and Igbo, where reported WER falls from ~40–52% to 18.1–23.7%.

**Cost at scale.** At 1,000 customers, Part XX's full build-versus-rent verdict: batch STT saves **$407,664/month** (60 GPUs at $51,000 against $458,664 rented); TTS on Piper saves **$281,460/month**; streaming STT saves **$446,178/month** subject to a quality caveat that must be honoured — a self-hosted streaming model that fails the WER-within-15%-of-baseline SLO is not a saving, it is a churn event.

**Risk accepted.** Three, stated plainly. Data acquisition is a strategic partnership programme with BPOs for consented, de-identified audio, not an engineering task — if it fails, the language moat does not exist. The programme costs **$8,000–12,000/month amortised** and breaks even at 24–28 tenant-language subscriptions, so it runs at a loss in years one and two, funded from the Compliance Pack's margin. And Azure remains a sole source with unpublished prices for accented English until self-hosted `en-NG`/`en-KE` models pass eval — which is the strongest single argument for the programme's urgency.

**Exit path.** Every provider is a plug-in behind `svc-speech`'s selection policy, and the quarterly capability probe in `svc-aiops` re-validates the tier registry automatically. If self-hosting fails on quality we fall back to Azure plus Google Chirp at a known, higher cost — a margin event, not an outage. Accented English stays **free** in the pricing model regardless, because it is the dominant traffic and gating it would gate the product.

### 14.3.4 LLM — BUY inference, BUILD the gateway, use no framework

**The options for inference.**

| Provider / model | Input / output per 1M | Per voice minute (4 turns, Part XX) |
|---|---|---|
| **Gemini 3.1 Flash-Lite** | $0.25 / $1.50 | **$0.00132** |
| **GPT-5.6-luna** | $0.10 / $0.60 | **$0.00053** |
| Claude Sonnet 5 | $2.00 / $10.00 | ~$0.0090 (derived on the same basis) |
| DeepSeek V4-Flash | $0.14 / $0.28, cache hit $0.0028 | cheapest on paper |
| Groq Llama 3.1 8B | $0.05 / $0.08 | effectively free |

Inference is a commodity with quarterly deflation, four credible suppliers, and prompt caching worth a 10× discount on repeated context. BUY is not a close call. The only nuance is jurisdictional: §0.10.10 forbids a Zambian or Ethiopian tenant routing inference to a US endpoint, so a hard-localisation cell runs open weights in-cell or hands to a human. DeepSeek is priced attractively and is excluded from tenants whose jurisdiction policy cannot accommodate it — a policy decision expressed in configuration, not a code path.

**The gateway: BUILD.** `gw-llm` carries five obligations no proxy product offers together: per-tenant, per-jurisdiction model allow-lists with **zero** violations as an SLO; token, cost and latency attribution on every call at the granularity the Resolution Ledger needs; prompt-version pinning resolved from `svc-aiops`; per-tenant monthly budgets that degrade to a cheaper tier rather than failing; and a fallback chain with >99.9% success at <40 ms p95 routing overhead.

*The option considered and rejected:* LiteLLM (MIT) self-hosted. It genuinely provides provider routing, fallbacks, budgets and key management out of the box, and adopting it would save perhaps 2 engineer-months. It is rejected because it would become the owner of the budget and key schema that `svc-billing` and `svc-compliance` must both read, its abstraction lags new provider features (prompt caching semantics differ per provider and are cost-material at 10×), and jurisdiction pinning is not a concept it models. We use plain provider SDKs plus Pydantic v2, and we vendor nothing that owns policy.

**The framework: BUILD, not LangChain/LangGraph.**

*What we are refusing.* LangGraph is a competent state machine for agent loops with checkpointing, human-in-the-loop interrupts, streaming and a large ecosystem of pre-built tool integrations. Faroflow's subprocessor list shows LangChain in use, implying that orchestration stack. This is a considered divergence.

*The argument.* Our differentiator is deterministic, auditable, regulated workflows. Concretely, §0.10 requires: a hard compliance interrupt evaluated **before** response generation, not as a post-hoc filter; tool risk tiers 0–4 with Tier 4 prohibited to AI under any configuration; confidence with a declared basis on every turn; provenance on every factual claim, enforced by a guardrail that blocks rather than warns; and prompts as versioned artefacts with a promotion gate, never strings in code. Each of those is a constraint on the loop's *control flow*. Implementing them inside a framework means either fighting its abstractions or forking it — and it makes prompt and version governance someone else's schema at precisely the point where an EU AI Act Art. 50 audit asks us to produce the exact disclosure text and timestamp for a specific conversation.

*What we honestly lose.* Four things. **Speed** — roughly 1.5–2 engineer-months on the first orchestrator, and a slower path to each new pattern (multi-agent hand-off, reflection loops) that the framework ships for free. **Ecosystem** — hundreds of pre-built tool integrations we will write ourselves against `packages/tool-sdk`. **Hiring** — a candidate with two years of LangGraph experience is not immediately productive on our loop, and there are more of those candidates than there are of the alternative. **Community debugging** — when our loop misbehaves, there is no Stack Overflow answer. We accept all four, and we mitigate the first by keeping the orchestrator deliberately small: a typed state machine, a tool dispatcher, a memory adapter and a hand-over decision function. It is not a framework; it is four files' worth of control flow with tests.

**Cost at scale.** Inference is 5–18% of a delivered voice minute on local routes and less on digital. The gateway's own cost is compute. The framework decision has no cash cost and a large calendar cost, which is the correct way round for a decision that touches every AI surface.

**Exit path.** Providers swap in 3–5 engineer-days each. The framework decision has no exit path and is listed as irreversible in §14.8 — a 40-service codebase does not migrate its agent runtime.

### 14.3.5 Identity — SELF-HOST Keycloak

**The options at BPO scale.** The decisive scenario: one BPO tenant with **5,000 agent accounts**, twelve end-client organisations, several of which want their own SSO connection.

| Option | Pricing model | One 5,000-agent BPO tenant | 100 customers, ~60,000 accounts, ~300 SSO connections |
|---|---|---|---|
| **Keycloak self-hosted** | None | **$0 marginal** — shares one OVH RISE-M at **$118/month** with Valkey, NATS and Typesense | **$0 marginal** |
| Auth0 | Per-MAU, tiered, enterprise SSO extra | **[ESTIMATE]** ~$175–350/mo at Professional-tier per-MAU rates | **[ESTIMATE]** ~$2,100+/mo plus enterprise add-ons |
| Clerk | Base + per-MAU beyond a free allowance | **[ESTIMATE]** ~$25–100/mo | **[ESTIMATE]** ~$1,000–1,200/mo |
| WorkOS | **Per SSO connection per month** | **[ESTIMATE]** 12 end-client IdPs × ~$125 = **~$1,500/mo for one tenant** | **[ESTIMATE]** ~$37,500/mo |

**These four estimate rows are not in `vendor_pricing_research.md`** — no identity vendor was fetched — and are labelled accordingly. They are reasoned from each vendor's published *model* rather than its current rate card, and the conclusion is robust to being wrong by a factor of two, for the reasons below.

**The analysis.** Three arguments, in the tie-break order of §14.1.3.

*Residency (C6) kills the managed options outright.* Agent names, e-mail addresses and authentication events are personal data. No managed identity vendor offers an African region. A Rwandan, Zambian or Ethiopian cell cannot use one — Zambia s.70(1) covers processing. POPIA s.72 would require documenting a transfer basis for the authentication of every South African agent. Self-hosting is not the cheap option here; it is the only compliant one for the cells that carry the residency SKU.

*Margin (C5) kills them at BPO scale.* The unit of BPO growth is the agent account, and the unit of BPO complexity is the end-client SSO connection. Both are exactly what per-MAU and per-connection vendors meter. WorkOS's model is the sharpest illustration: **a single BPO tenant with twelve end-client IdPs costs more per month in identity fees than the entire compute substrate of a jurisdiction cell.** Against a $15–45/seat envelope where a 5,000-seat tenant pays perhaps $29/seat, an identity bill scaling with accounts *and* connections is a direct tax on the customer segment we most want.

*Capability (C1) is neutral, which matters.* Keycloak gives OIDC, SAML, SCIM, realm-per-tenant isolation, MFA and brute-force protection out of the box. There is no differentiation to win here, and none to lose.

**The decision.** SELF-HOST Keycloak, fronted by `svc-identity` so that tenants, organisations, teams, roles, permissions and API keys remain our schema and Keycloak remains an authentication implementation detail.

**Cost at scale.** $0 marginal against an estimated $1,000–37,500/month depending on vendor and model, plus the ability to serve three jurisdictions that would otherwise be unserviceable.

**Risk accepted, and it is real.** Keycloak self-hosting costs an estimated **1.5 engineer-months** to production HA and roughly **0.5 engineer-months per year** in upgrades, and `svc-identity` carries a **99.99%** availability SLO with token introspection at p95 < 50 ms — the most demanding availability commitment in §0.11 outside `gw-voice` and `svc-audit`. Meeting it requires HA Keycloak against an HA Postgres, warm caches for introspection, and a rehearsed restore.

**The specific scaling risk, flagged.** §0.3 specifies **realm-per-tenant**. Keycloak's realm model is documented to degrade at high realm counts — memory and start-up time grow with realms, and the practical comfortable ceiling is in the low hundreds, not thousands. At 100 customers this is fine. At 1,000 it is not. The mitigation is a hybrid: realm-per-tenant only for tenants requiring SSO or SCIM isolation, and a shared realm with organisation-scoped groups for self-serve tenants that authenticate with a password and TOTP. This is recorded here as a **proposed ADR against §0.3**, with a hard review at **200 realms**.

**Exit path.** 25–35 engineer-days plus a user-migration and password-reset event, because password hashes do not always port cleanly. That is a genuinely painful exit, which is why the decision belongs in the irreversible-adjacent tier in §14.8.

### 14.3.6 Analytics — SELF-HOST ClickHouse

**The options.**

| Option | Published price | African region | Verdict |
|---|---|---|---|
| **ClickHouse self-hosted** | 1–2 × OVH RISE-L, **$177–$354/month** | Anywhere we put a node | **Chosen** |
| ClickHouse Cloud | Basic from **$66.52/mo**; Scale from **$499.38/mo**; example 2×8 GiB always-on **$436.95/mo** + 1 TB storage **≈$50.60/mo**; billed per minute in 8 GB RAM increments | **None listed** | Rejected |
| Tinybird | Developer **$49/mo** (0.5 vCPU shared); storage **$0.058/GB**; compute overage **$0.0002/vCPU-second**; egress $0.01–0.10/GB | Not listed | Rejected |
| BigQuery | **Not in the research file** — excluded from the arithmetic | Johannesburg region exists (GCP `africa-south1`, launched 2025) | Rejected on model, not price |
| Snowflake | **Not in the research file** — excluded from the arithmetic | No African region | Rejected |

**The analysis.**

*This is a residency decision first.* §0.3 states it and the research confirms it: **no African region exists on ClickHouse Cloud, Confluent or Snowflake.** A Rwandan, Zambian or Ethiopian cell needs an OLAP engine inside the country. There is no managed option, at any price, in any of the three jurisdictions with hard localisation. Self-hosting is therefore not a cost optimisation that happens to also help compliance; it is the only architecture that satisfies D4, and the cost saving is a by-product.

*The cost case is nevertheless decisive.* A contact-centre real-time dashboard workload is not a 2 vCPU shared instance. Sizing ClickHouse Cloud honestly for the 100-customer workload — Part XX puts that at 8.43M batch transcription minutes and 4.61M streaming minutes per month, with interaction, message, `ai_turn`, `routing_decision` and `adherence_record` facts behind them — lands at roughly **4 × 32 GiB replicas plus a few terabytes of storage**, which on ClickHouse Cloud's published 8-GB-increment billing is on the order of **$1,700–2,000/month [DERIVED from the published increment model]**. Self-hosted, the same workload is **one to two OVH RISE-L boxes at $177–354/month** — a **5–10× difference**, and that is before egress.

*The second-order saving is larger than the first.* §0.3 makes ClickHouse the backend for **SigNoz** as well, so one engine serves analytics, metrics, traces and logs. The comparator is Datadog at $15–23/host/month plus **$1.70 per million indexed log events**. At a conservative 5 billion log and span events per month across 37 services and 100 customers, indexing alone is **$8,500/month**, plus $0.10/GB ingest, plus per-host fees across every node in every cell — and Datadog's LLM-observability pricing is not public, so the true figure is unknowable at procurement time. Running one ClickHouse we already own reduces this to compute we have already bought.

**The decision.** SELF-HOST ClickHouse, single node to cluster, with the **mandatory separation trigger at 100 customers** already fixed in §0.3: beyond that point SigNoz moves to its own cluster, because a log flood during an incident must not breach a customer's dashboard-freshness SLO at precisely the worst moment.

**Cost at scale.** $177–354/month against an estimated $1,700–2,000 managed at 100 customers, plus $8,500+/month avoided on observability, plus three jurisdictions made serviceable.

**Risk accepted.** ClickHouse operations are a genuine specialism: merge storms, mutation backlogs, `ReplacingMergeTree` semantics under late arrivals, and schema evolution under a zero-reconciliation-variance SLO. `svc-analytics` commits to **99.95% on the real-time operational seed path** and **zero reconciliation variance** against both OLTP and the Resolution Ledger. A single-node ClickHouse cannot deliver 99.95% — this is flagged as an inconsistency in §14.8 and resolved by requiring a replica before the V1 gate, not by softening the SLO.

**Exit path.** 30–45 engineer-days. ClickHouse Cloud accepts the same SQL and the same table engines, so a non-localised business could migrate the analytics plane in weeks — which is exactly the §0.3 fallback path, and taking it means abandoning D4 rather than merely paying more.

### 14.3.7 Voice runtime — SELF-HOST LiveKit, do not buy Vapi / Retell / Bland

**The options.**

| Platform | Price | What it includes |
|---|---|---|
| **Vapi** | **$0.05/min** platform, prorated to the second; STT/TTS/LLM/telephony at cost with your own keys; numbers $2/mo | Orchestration only |
| **Retell AI** | **$0.07–$0.31/min** all-in; voice infra $0.055/min; PII removal **+$0.01/min**; concurrency $8/call/mo | Unbundled, add-on priced |
| **Bland AI** | **$0.14/min** (Start) / $0.12 (Build, $299/mo) / $0.11 (Scale, $499/mo), fully bundled | Everything, opaque |
| **LiveKit Cloud** | Agent minutes **$0.01/min** after allowance; Ship from $50/mo, Scale from $500/mo; SIP $0.003–0.004/min | Managed media + agents |
| **LiveKit self-hosted** | **$0.00002/min** media (Part XX), Cloudflare TURN at $0.0000176/min with 1,000 GB free | Everything, ours |

**The analysis.** Take the streaming AI voice volumes from Part XX §20.7.3.

| Scale | AI voice min/month | Vapi platform fee @ $0.05 | LiveKit Cloud agent min @ $0.01 | Self-hosted media |
|---|---|---|---|---|
| 10 customers | 62,200 | **$3,110** | $622 | ~$1 |
| 100 customers | 4,610,000 | **$230,500** | $46,100 | ~$92 |
| 1,000 customers | 69,266,000 | **$3,463,300** | $692,660 | ~$1,385 |

The platform fee becomes intolerable far earlier than those headline numbers suggest. A shared jurisdiction cell costs **$2,282/month** and serves 3,000–5,000 seats. **Vapi's platform fee alone equals the entire cell at 45,640 minutes per month** — the AI voice volume of roughly three mid-sized tenants. Before we have ten customers, an orchestration vendor would be charging us more than our whole production estate.

Now set it against the revenue line. D6 prices a voice resolution at **$0.22–$0.35**. A voice resolution of five AI minutes at Vapi's $0.05/min is **$0.25 of platform fee against a $0.22–0.35 price** — the orchestration vendor takes the entire revenue. Bland's floor of **$0.11/min all-in is 4.2× our full delivered Nigerian minute of $0.02598**, and Bland's bundle almost certainly does not include African PSTN legs at those rates. Retell's **+$0.01/min PII removal** — which §0.10 makes non-optional and default-on, not an add-on — is on its own **38% of our delivered Nigerian minute**.

There is also a capability argument that price alone would obscure: **none of these platforms solves African language coverage.** They route to the same Deepgram, ElevenLabs and OpenAI endpoints whose coverage tables in §14.3.3 show one African language and no accented English. Buying the runtime would not merely cost margin; it would make the moat unbuildable, because there is no seam at which to insert a self-hosted Yoruba model.

**The concession, stated properly.** Vapi, Retell and Bland are *correct* for the pre-MVP spike, and §0.4 already says so. For under $100 and a week of one engineer's time, Vapi with BYO keys answers the questions that actually gate the business: does an accented-English Nigerian call survive a real 4G connection; what does TTFAB look like from Lagos to a European endpoint; does barge-in behave; do our chosen STT and TTS vendors sound acceptable to a Nigerian listener. Those answers are worth more than the $100 and are unavailable from a spreadsheet. Build the throwaway. Then throw it away.

**The decision.** SELF-HOST LiveKit as the SFU and agent runtime, Kamailio as the SBC, Cloudflare Realtime for TURN, and no orchestration platform in the production path.

**Cost at scale.** Self-hosted media is ~$1,385/month at the 1,000-customer volume where Vapi's fee alone would be $3.46M/month. Cloudflare's 1,000 GB free tier covers roughly **46,000 audio call-hours**, which removes relay cost from the model entirely at MVP scale.

**Risk accepted.** We own media-plane operations: SFU capacity planning, jitter and packet-loss behaviour on African mobile networks, ICE failures behind carrier NAT, codec negotiation, and the 99.99% `gw-voice` availability commitment. Self-hosted SFU is only cheaper above roughly **500–1,000 concurrent calls**; below that the fixed $177/month plus SRE attention dominates, and we are paying it from day one for a benefit that arrives later. That is a deliberate early-cost acceptance in exchange for never having to migrate the media plane.

**Exit path.** LiveKit Cloud is the same software, so a capacity emergency can be absorbed by pointing at Cloud for a bounded period — days of work, not months. Migrating to mediasoup or Janus is 25–40 engineer-days. Migrating to Vapi is not an exit; it is a different company.

### 14.3.8 CCaaS foundation — do not build on Amazon Connect or Twilio Flex

This is the most tempting shortcut in the whole plan, and it deserves the most honest treatment.

**The temptation, priced.** Amazon Connect is **the real price floor, not Genesys.** At **$0.038/voice-minute** plus telephony at cost, with no seat licence, a 200-call-per-day operation pays tens of dollars a month. It ships a mature ACD, IVR, task routing, recording, chat, email, cases, Contact Lens analytics, forecasting, scheduling and evaluations. It is available in `af-south-1`. It would remove an estimated **60–80 engineer-months** from §14.6's build list. Twilio Flex offers a similar bargain from the other direction — **from $1.00/active user hour, or $150/named user/month, or $35/monthly active user plus usage**, with 5,000 complimentary active user hours to start, on top of the deepest telephony coverage in the industry.

**The analysis, with numbers.**

*Connect's platform fee exceeds our entire delivered voice minute.* Our Nigerian AI voice minute on Africa's Talking termination is **$0.02598 all-in** (Part XX route 1). Connect's platform fee alone is **$0.038 — 1.46× our complete delivered cost, before AWS charges a cent of telephony.** Against D6's voice resolution band of $0.22–$0.35 and a five-minute resolution, Connect's platform fee is **$0.19 of a $0.22 floor price**. There is no business inside that.

*Connect's add-ons exceed our entire list price.* Forecasting and scheduling is **$27/agent/month**; performance evaluations **$12/agent/month**. For a 1,000-seat BPO that is **$39,000/month for WFM and QA alone** — against a whole-platform fee of $29,000/month at $29/seat. Add cases at $0.12 each, chat at $0.010/message, email at $0.080 each, conversational analytics at $0.015/min, screen recording at $0.006/min. Every object our Resolution Ledger counts, Connect meters. We would be reselling a metered platform under an outcome price band we do not control.

*Connect forecloses the two things that are actually ours.* Its African DID coverage is **South Africa only from `af-south-1`**, with no cross-region calling — so Nigeria, Kenya and Ghana, which are the market, are unreachable through Connect's telephony, and the 15.9×/20.4× carrier arbitrage (D1) is not available to us at all. And building on Connect means customer data, recordings and transcripts live in an AWS region — which serves `za-1` and `eu-1` and serves **nothing** in Rwanda, Zambia or Ethiopia. Some generative AI features are unavailable in `af-south-1` regardless. Connect deletes both D1 and D4 simultaneously.

*Flex is worse on the numbers.* At a 1,000-seat BPO working 160 hours a month, the active-user-hour model is **$160,000/month in platform fees alone**. The named-user price of $150/month is **23–33% of a South African agent's own fully-loaded cost of $450–$650/month**, which is precisely why incumbent penetration outside enterprise South Africa is thin. And Flex sits on Twilio's African termination — the very rates D1 exists to avoid.

**What we honestly give up by refusing it.** This must be said plainly, because it is substantial.

| What we forfeit | Consequence |
|---|---|
| 60–80 engineer-months of ACD, IVR, recording, task routing, chat and case maturity | The single largest cause of the schedule problem in §14.6 |
| A decade of edge-case handling in call control | We will ship call-control bugs that Connect fixed in 2019 |
| Inherited compliance posture — AWS's SOC 2, PCI and ISO scope | Part XII's certification roadmap is ours to fund and pass |
| The AWS procurement channel and Marketplace listing | Enterprise buyers with AWS committed spend cannot buy us with it |
| A hiring pool that already knows the platform | Every hire learns our routing engine from scratch |
| Carrier relationships in 200+ destinations | We negotiate, KYC and paper each country ourselves |
| Someone else's on-call for the ACD | Our 99.99% `gw-voice` commitment is genuinely ours |

**The decision.** Benchmark against Connect in Part XX; do not build on it. Refuse Flex outright. The refusal is not an aesthetic preference — it is the direct consequence of the two facts that define the company: telephony arbitrage is the margin, and residency is the SKU. A platform that can serve neither is not a foundation, however cheap its voice minute looks.

**Exit path.** None, and none is wanted. The honest mitigation is different: `svc-telephony` retains a **CPaaS fallback adapter** (Twilio, Chime SDK) so that an operational failure of our own carrier stack degrades to expensive-but-working rather than down. We buy Twilio as an insurance policy, not as a foundation.

### 14.3.9 WFM — BUILD the forecasting and AI-native planning, adopt the solver, INTEGRATE at Enterprise

**The options.** Part IX §9.16 sets these out and reaches the same conclusion from the module's side; this section states the classification.

| Component | Verdict | Reasoning |
|---|---|---|
| Data foundation: interval actuals, agent-state series, queue topology, containment data | **BUILD** | Unavoidable. Any external WFM needs an export at exactly this grain, and building that export is **60–70% of building the foundation itself** — plus no external WFM has a field for containment data |
| Erlang C and Erlang A, patience fitting, shrinkage, occupancy, adherence | **BUILD** | Weeks of work on data we already hold, against a **published $27/agent/month** comparator |
| Forecasting: baseline → ETS → SARIMAX/GBM, with African calendar handling | **BUILD**, staged | §0.3 already mandates the Python forecasting stack; the calendar work is small, high-value and specific to us. SLO: **WAPE < 15%** at interval grain |
| AI-native planning: containment per intent per language, residual-AHT inflation, containment as an intraday lever, LLM budget as a constrained resource | **BUILD — this is the wedge** | Unbuyable. It exists only because the same platform owns the bot, the router and the plan |
| Schedule optimisation solver | **SELF-HOST OSS** — OR-Tools CP-SAT (Apache-2.0) at V2, warm-started from our heuristic | **Do not write a solver.** The brief called this BUY; there is no vendor and no invoice, so under §14.1.2 it is SELF-HOST OSS. Apache-2.0 matches §0.3's licence stance behind Valkey and OpenBao |
| Labour-law and entitlement content | **BUY the content, BUILD the engine** | The engine is generic effective-dated parameter evaluation; the content is legal advice per country under version control. Writing employment law from memory is the highest-risk activity in the module |
| Payroll, HRIS, time-and-attendance of record | **INTEGRATE** | Deep, out of scope, locally fragmented |
| Incumbent WFM interoperability | **INTEGRATE** at Enterprise | A bidirectional adapter for CommunityWFM, NICE, Verint and Alvaria removes "we already own WFM" from every enterprise deal instead of forcing a displacement fight |

**Why not an exact solver first.** The problem is NP-hard and a realistic 500-agent multi-skill fortnight runs to hundreds of thousands of binaries. Attempted first it fails in four specific ways: slow to *first feasible* solution, which is exactly what a planner needs; returns "infeasible" without naming the binding constraint; cannot be interrupted mid-solve to answer an intraday question; and modelling errors in a large MILP are far harder to localise than bugs in a move operator. The heuristic also produces the constraint checkers, feasibility explainers and coverage evaluators that CP-SAT needs anyway. Ship the heuristic, keep it forever as fallback and warm start, add CP-SAT when schedule *quality* rather than feasibility becomes the complaint.

**The commercial case.** Connect prices forecasting and scheduling at $27/agent/month and evaluations at $12; Zendesk's WEM bundle is $50/agent/month; Kore.ai charges $30/agent/month for WFM. Against a $15–45/seat envelope, a WFM module delivered at **$5–9/agent/month** is both a large discount to the comparator and a defensible seat-priced line. The retention argument is what makes it worth more than a dialler: the benchmark data says teams targeting **78% occupancy retain agents roughly 20% longer** than those targeting 85%, in a market running 30%+ annual attrition where CCI Global alone is investing $355.3m in African talent.

**Risk accepted.** WAPE < 15% at interval grain is a real forecasting commitment on tenants with thin history and irregular African holiday calendars, and a wrong forecast is visible to a planner every single day. Labour-law content is a recurring legal cost in six-plus jurisdictions. And §0.2.7's wedge list had to be extended to include AI-native workforce planning — Part 0 v1.2 has done so, which supersedes Part IX §9.16's request for an ADR; Part IX's framing that "WFM is not on that list" is now stale and should be updated.

**Exit path.** The data foundation is ours regardless of every other decision, so the exit is graceful by construction: if forecasting proves harder than modelled, we ship the export adapters early and sell alongside CommunityWFM or NICE rather than against them. That is a positioning change, not a rewrite.

### 14.3.10 Billing — BUILD the ledger and metering, BUY invoicing and tax

**The split, and why it falls exactly there.**

| Component | Verdict | Reasoning |
|---|---|---|
| Usage metering across voice minutes, messages, AI turns, tokens, storage, seats | **BUILD** (`svc-billing`) | Zero metering loss is an SLO. The meter reads events from our own bus in our own cell; there is no vendor that can see a NATS subject inside a Zambian cluster |
| **Resolution Ledger** | **BUILD** | See below. This is the invoice |
| Rating, multi-currency price books, entitlements | **BUILD** | Entitlements gate features, SKUs, residency cells and the credit degradation ladder; six local-currency price lists (ZAR, KES, NGN, EGP, MAD, GHS) are a differentiator, not a config |
| Invoice document generation, dunning, payment collection | **BUY** | Stripe plus local PSPs; blended processing cost **1.8–3.5%** by segment (Part XXI §21.7.4) |
| Tax determination, VAT rates, place of supply, filing | **BUY** | Nobody should build this — see below |

**Why the ledger cannot be a vendor's black box.** D6 makes the Resolution Ledger **a first-class, auditable, exportable domain object** for one reason: *it is the invoice and buyers will contest it.* The contest is not hypothetical. Zendesk's own construct splits Verified, Contained and Assisted resolutions; Lorikeet goes further and gives the customer a veto over what counts as resolved. Part XXI commits to publishing `our_cost_usd` on every ledger row, to labelling the real-time counter **provisional** and non-billable, to finalising a claim only at **T+7 days** after case closure so that a reopen voids it, and to **immediately suspending challenged lines from collection**.

Every one of those commitments is a property of the *ledger's schema and state machine*. A metering vendor's usage record cannot express "provisional pending a seven-day reopen window", cannot carry our cost basis, cannot void itself on an `akili.ticket.ticket.reopened` event, and cannot vary its verification basis by language tier — which §0.14 requires, because at T3 an LLM entailment check is *not* a valid verification basis and the ledger must instead demand a deterministic outcome signal. Nor can it satisfy §0.11's requirement that **every write to the Resolution Ledger is in the blocking audit class**: if the audit store is unavailable, the write is refused. A vendor's meter that keeps counting while our audit log is down would produce an invoice we cannot defend.

The option considered was Lago self-hosted (open-source metering and billing). It is credible and it is rejected: it would become a second store per cell with its own residency surface and its own backup story, and the ledger's semantics — provisional versus final, tier-dependent verification, challenge suspension, cost transparency — would have to be modelled *on top of* it anyway. The saving is perhaps 1.5 engineer-months against permanently owning the most contested object in the commercial model through someone else's schema.

**Why nobody should build tax calculation.** VAT and sales-tax determination requires: current rates per jurisdiction, reverse-charge and place-of-supply rules for cross-border B2B digital services, registration-threshold tracking, invoice-format requirements that differ by country, and filing. Concretely in our footprint: Nigeria at 7.5%, Kenya at 16%, Tanzania at 18%, Ghana at 15%, plus South African VAT, Egyptian rules under a licensing regime with an October 2026 deadline, plus EU digital-services rules on any EU-facing engagement. These change without notice and a mistake is a tax liability rather than a bug. The engineering content is nil and the liability is unbounded — the textbook BUY. Expect roughly **0.4–0.5% of transaction value [ESTIMATE — not in the research file; verify at contract]**, which against a 63% gross margin is immaterial.

**Cost at scale.** Payment processing at 1.8–3.5% and tax at ~0.5% are real COGS lines that Part XXI already models; omitting them would overstate gross margin by 2–3 points. The metering and ledger cost is compute.

**Risk accepted.** The ledger is 6 engineer-months of the most schema-sensitive work in the platform, it must reconcile to 100% against both OLTP and ClickHouse, and a single reconciliation variance is a commercial incident rather than an engineering one. We accept that because the alternative is worse: contesting an invoice we cannot explain.

**Exit path.** The PSP and tax layers swap in 8–12 engineer-days each. The ledger has no exit path and is listed as irreversible in §14.8.

---

## 14.4 The anti-patterns we are refusing

Every item below has been proposed, somewhere, by somebody, as "we could just write that". Each would be a defensible engineering exercise and an indefensible use of the only resource we cannot buy back.

| Tempting shortcut | Why it is refused | The sensible alternative |
|---|---|---|
| **Our own database** | Durability, MVCC, replication, PITR, query planning and crash recovery are decades of work, and a data-loss bug in a contact centre destroys the compliance story that is the product's premium SKU. | **PostgreSQL 17** self-hosted via CloudNativePG, one cluster per jurisdiction cell; **ClickHouse** for OLAP. Both mature, both self-hostable in any country. |
| **Our own message broker** | Exactly-once semantics, consumer groups, retention and replay are a specialism; a lost `akili.billing.resolution.recorded` event is a revenue-recognition incident. | **NATS JetStream** self-hosted, with the `EventBus` port allowing Redpanda or Kafka to be added as an analytics log at V2. |
| **Our own auth** | Password hashing, token lifetimes, PKCE, SAML assertion validation, SCIM semantics and brute-force protection are a decade of CVEs we would be repeating. | **Keycloak** self-hosted behind `svc-identity`. We own the tenancy model; we do not own the protocol implementations. |
| **Our own foundation model** | Frontier pre-training is capital we do not have, and inference prices are falling quarterly — GPT-5.6-luna is $0.10/$0.60 per 1M tokens. | **Buy inference** from four suppliers behind `gw-llm`; **fine-tune open weights** only where no vendor sells the capability at all, which is precisely the ten TTS-blocked languages and the accented-English locales. |
| **Our own SFU from scratch** | SRTP, ICE, DTLS, simulcast, bandwidth estimation and congestion control on African mobile networks is a year of work with zero differentiation — §0.3 says so explicitly. | **LiveKit** self-hosted, with LiveKit SIP unifying PSTN and WebRTC into one media plane; **Kamailio** as the SBC. |
| **Our own PDF renderer** | Font embedding, pagination, CJK and Arabic shaping, PDF/A conformance. Our PDFs are invoices, SCC and TIA artefacts and QA reports — documents where a layout defect is a legal document defect. | **Headless Chromium via Playwright** for HTML-derived documents; **WeasyPrint** where determinism matters more than fidelity. |
| **Our own charting library** | Axis scaling, tick selection, accessibility, responsive layout and a rendering path fast enough for a wallboard refreshing every ten seconds. | **Recharts** (MIT) via shadcn charts, with **ECharts** (Apache-2.0) for dense supervisor surfaces. Build only the *metric semantics*, which is where reconciliation errors actually come from. |
| **Our own tax engine** | Rates, place-of-supply rules, reverse charge, registration thresholds and filing formats across seven-plus jurisdictions, changing without notice, where an error is a tax liability rather than a defect. | **Buy it** (Stripe Tax or equivalent) at an estimated 0.4–0.5% of transaction value. See §14.3.10. |
| **Our own email deliverability** | Sender reputation, IP warming, feedback loops, DKIM/SPF/DMARC alignment and per-provider inbox heuristics cannot be engineered at our volume — they are earned over years by a dedicated operator. | **Buy egress** (SES, Postmark) behind `svc-email`; **build** the MIME parsing, thread reconstruction and bounce classification, which are ours and are genuinely hard. |
| **Our own fraud scoring from zero** | A statistical fraud model needs labelled fraud at volume we will not have for two years, and a false positive blocks a legitimate customer's call. | **Rules first, in `svc-telephony`**: per-tenant cost ceilings, destination allow-lists, velocity limits, premium-rate-range blocks, concurrency caps. These are deterministic, explainable and effective against toll fraud, which is the actual threat. Statistical scoring is BUILD LATER, triggered by the first fraud loss above $5,000. |
| **A bespoke frontend framework** | An in-house router, state manager and component model is the most expensive form of self-expression available to an engineering team, and it makes every hire a six-week onboarding. | **React 19 + Vite + TanStack Router/Query + Tailwind 4 + shadcn/ui + Zustand** (§0.3). Fast, boring, hireable in Nairobi, Lagos and Cape Town. |
| **Our own observability backend** | Cardinality management, tail sampling and trace storage at contact-centre volume is a product in its own right. | **OpenTelemetry → SigNoz** on the ClickHouse we already operate, with the mandatory separation trigger at 100 customers. |
| **Our own solver** | NP-hard combinatorial optimisation with an optimality bound. | **OR-Tools CP-SAT** (Apache-2.0), warm-started from our heuristic. See §14.3.9. |
| **Our own CI runners** | Maintaining build infrastructure is pure toil at this size. | **GitHub Actions** for CI; **ArgoCD** for delivery, because delivery must reach inside every cell and CI need not. |

**The pattern.** In every row, the refused thing is *infrastructure with a mature commons*, and the retained thing is *the semantics on top of it*. We do not build the database; we build the tenancy model. We do not build the charting library; we build the metric registry. We do not build the SFU; we build the carrier abstraction. That is the line, and it is the same line §0.2.7 draws.

---

## 14.5 Vendor concentration and exit risk

Exposure is stated at the **100-customer** scale point. Engineer-days are to a working alternative in production, not to a proof of concept.

| Vendor | What it does for us | If it fails, triples price, or is acquired | Exposure ($/mo) | Switch cost (engineer-days) | Mitigation | Second source? |
|---|---|---|---|---|---|---|
| **Azure AI Speech** | **Sole supplier** of `en-NG`, `en-KE`, `en-ZA`, `en-GH` recognition — the dominant real traffic | Accented-English quality falls to Google (no accented locales) or self-hosted models not yet trained. A price rise is unmeasurable in advance because **no price is published** | Accent tax: $0.00919/min PAYG vs $0.00440 committed, on the majority of African voice minutes | 30–45 to a production self-hosted `en-NG`/`en-KE` model at acceptable WER | Self-hosted fine-tuning programme prioritised on accented English; committed-tier negotiation; quarterly capability probe | **NO — flagged single point of failure** |
| **Meta / WhatsApp** | The dominant consumer channel in NG, KE, ZA, GH, EG. No African deal is winnable without it | A WABA ban, a policy change, or a rate rise is unappealable. **This is a policy risk no engineering mitigates** | Meta pass-through, ~$0.0036/msg blended NG | Nil to switch BSP; **infinite to replace the channel** | Hard policy guard in `gw-channel`; dual BSP (Cloud API + 360dialog); SMS, USSD and voice as compliant alternatives per §14.5.1 | **NO for the channel — flagged single point of failure**. Yes for the BSP |
| **Cloudflare** | CDN, WAF, DDoS, R2 object storage, Realtime TURN, Pages (status page and docs) | Four functions fail together. A price change on R2 egress would be material to QA playback economics | ~$150 | 20–30 (R2 → S3-compatible is easy; TURN → coturn is easy; WAF and DNS are a day; doing all four at once under pressure is not) | S3 API compatibility keeps R2 fungible; coturn documented as the TURN fallback; per-jurisdiction S3 already required for localisation cells | **Partial — flagged concentration risk** |
| **OVH** | The entire `eu-1` compute substrate and the bootstrapper baseline price | A repricing of the kind **Hetzner executed in June 2026 (dedicated-CPU cloud up ~170%)** would move the fixed cost base directly | $2,282 per shared cell | 15–25 per cell (k3s + OpenTofu make the substrate fungible; data movement is the slow part) | k3s and OpenTofu everywhere; no OVH-specific managed service used; annual price review; Hetzner and local providers priced as alternatives | **Yes — substrate is deliberately commodity** |
| **Africa's Talking** | Kenyan, Ugandan and Nigerian termination and origination — the entire D1 arbitrage | Loss of the 15.9×/20.4× advantage; fallback to Chime SDK (NG inbound $0.003/min) or wholesale SIP at 2–5× | Usage; the largest single COGS line on African voice | 5–10 per carrier adapter, plus weeks of number porting and regulatory paperwork | Chime SDK as a second Nigerian inbound source; wholesale SIP as a third; Twilio retail as insurance; two sources per revenue-material country | **Yes** |
| **Twilio** | Insurance-grade fallback termination; South African ZA-PoP routing; small-tenant WhatsApp BSP | A price rise is affordable because we route minimal volume through it; an outage is absorbed by primary carriers | Small by design | 0 — already an adapter | Used deliberately as the expensive-but-reliable path; **never** as the primary | **Yes** |
| **360dialog** | WhatsApp BSP for tenants needing pre-verification and a <4 h SLA | Fall back to Meta Cloud API direct at $0 platform fee, losing the SLA | €49–249 per number where used | 5 | Cloud API direct is the default anyway | **Yes** |
| **Google Cloud (Chirp STT, TTS, Gemini)** | Broad indigenous-language recognition (11 of 12); Gemini 3.1 Flash-Lite as the primary LLM; the only Afrikaans commercial voice | Recognition falls back to Azure where locales exist and self-hosted where they do not; LLM falls back to OpenAI or Anthropic in one config change | ~$0.0013–0.016/min STT, LLM negligible | 3–5 per model swap; 30+ to replace indigenous-language recognition | Multi-vendor router by construction; the self-hosted tier is the real hedge | **Yes for LLM; partial for indigenous STT** |
| **OpenAI / Anthropic** | Second and third LLM sources; Claude Sonnet 5 for hard reasoning | Fallback chain in `gw-llm` handles it within a request | Negligible per unit | 3–5 | Four suppliers behind one gateway; prompts are versioned artefacts, so re-qualification is an eval run | **Yes** |
| **Amazon (Bedrock, Chime SDK, `af-south-1`)** | Nigerian inbound at $0.003/min; the `za-1` residency cell; occasional model access | **The live example: Amazon Nova Sonic is listed as deprecating September 2026** after roughly eighteen months — see §14.5.2 | `za-1` cell ~$3,500; Chime usage small | 15–25 for the cell; 5 for the carrier adapter | Never build on an Amazon-only capability; `za-1` runs the same k3s stack as every other cell | **Yes** |
| **Deepgram / ElevenLabs / AWS Polly** | TTS for languages where a voice exists; Polly `en-ZA` *Ayanda* is the best African-accent voice available anywhere | Price rises are absorbable because self-hosted Piper is $0.000172/min and XTTS $0.001093/min | $0.00113–0.01418/min depending on voice | 3–5 per vendor | Self-hosted tier is already the cost floor; the vendors compete against our own GPUs | **Yes** |
| **GitHub** | Source of truth, CI, and the release pipeline | An extended outage stops deployment, not production. An acquisition or a price change is survivable | Est. $200–600 | 10–15 to GitLab or Forgejo | Everything reproducible from git; ArgoCD pulls from git, so a CI outage does not stop a rollback | **Yes** |
| **Stripe + local PSPs (Paystack, Flutterwave, M-Pesa)** | Payment collection and invoicing in six currencies | Loss of a local PSP blocks collection in one market until an alternative is integrated | 1.8–3.5% of revenue | 8–12 per PSP | Multiple PSPs per region by design; debit-order and wire fallbacks; Nigerian and Ghanaian accounts prepay anyway per Part XXI | **Yes** |
| **Open-source projects we self-host** (Postgres, ClickHouse, NATS, Keycloak, LiveKit, Valkey, Kamailio, Temporal, Typesense, Unleash, SigNoz, Langfuse, GlitchTip, OR-Tools, Presidio, Envoy) | The majority of the platform's infrastructure | **A relicensing event is the risk, not a failure** — we hold a running copy either way. Redis and HashiCorp Vault both relicensed, which is why §0.3 chose Valkey and OpenBao | Compute only | Varies, 3–45 | Licence reviewed at adoption and annually; forks exist for the BSL-exposed cases; version pinning and reproducible builds mean an upstream vanishing is not an outage | **Structurally, yes** |

### 14.5.1 The single points of failure, stated explicitly

Three, and no more, because the rest are dual-sourced by construction.

| SPOF | Nature | What we do about it |
|---|---|---|
| **Azure AI Speech for accented English** | Commercial. Sole supplier of the locales carrying most of our voice traffic, with **no published price**, so we cannot even model a rate rise | The self-hosted `en-NG`/`en-KE` programme is not a nice-to-have; it is the mitigation for the largest procurement exposure in the plan, and it should be sequenced ahead of indigenous-language STT on that basis alone |
| **Meta for WhatsApp** | Regulatory and policy. Not substitutable | Dual BSP, hard policy guards, and a product that does not *require* WhatsApp — voice, SMS and USSD are first-class channels precisely so a WABA suspension is a degradation rather than an outage |
| **Cloudflare for four concurrent functions** | Operational concentration | S3-compatible storage and coturn keep two of the four fungible; the status page and docs site are static and re-hostable in an afternoon; the WAF and DNS are the genuinely concentrated pair and are reviewed annually |

### 14.5.2 Model supply-chain risk — the observed example

**Amazon Nova Sonic is listed as deprecating in September 2026**, roughly eighteen months after becoming available, and AWS's own Bedrock and Nova pricing pages do not render its rates — the only obtainable figures are third-party. A speech-to-speech runtime built on it in early 2026 would now be facing a forced migration on a vendor's timetable, with no published successor pricing.

The lesson is architectural, not commercial. Three rules follow, and they are already encoded in §0.3 and §0.4:

1. **No model is a foundation.** `gw-llm` and `svc-speech` are the foundations; models are configuration behind them. A deprecation must be a config change plus an eval run, never a refactor.
2. **Prompts are versioned artefacts with eval suites** (§0.10.8), so re-qualifying a replacement model is a measured procedure with a pass/fail gate rather than a judgement call under deadline pressure.
3. **A model with unpublished pricing is a model we do not depend on exclusively.** Nova Sonic and Azure AI Speech share that property. One we avoided; the other we cannot, which is exactly why it is a flagged SPOF.

### 14.5.3 Policy risk that no engineering mitigates

**Meta's WhatsApp Real Money Gambling policy** is the canonical example. Per Meta's business policy: RMG messaging is permitted only in Australia, India (with state carve-outs), Japan, Colombia, Mexico and Peru. **No African country is on the permitted list.** Even an approved business may not promote or transact RMG services — only support, transactional messages, onboarding and compliant informational content. An application form plus explicit written approval is required before any gambling-related messaging.

No architecture changes this. There is no fallback provider, no self-hosted alternative, no negotiation. The only available responses are product responses, and §0.4 already fixes them: WhatsApp is supported as a **service** channel on an approved WABA only, with a **hard policy guard in `gw-channel`** that blocks marketing templates on gambling-vertical tenants; and the iGaming vertical's acquisition and re-engagement motion is re-based onto **voice, SMS and USSD**, which are compliant. A marketing template sent once on a gambling WABA is a banned WABA, which for a tenant is a channel outage and for us is a reference-destroying incident.

The generalisable rule: **for any channel owned by a platform rather than a carrier, policy risk is unhedgeable and must be handled in product scope, not in architecture.** That is a second, independent argument for owning the channel layer — because owning it is what makes a policy guard possible at all.

---

## 14.6 Total build cost estimate

### 14.6.1 Method and basis

One **engineer-month (EM)** is one engineer for one calendar month at roughly seventeen productive days. Every figure below **includes the Definition of Done in §0.13** — contracts committed and clients regenerated, unit coverage ≥80% on changed services, integration tests against real Postgres, NATS, Valkey and ClickHouse, a mandatory non-waivable tenant-isolation test per new table, forward-only tested migrations, OTel traces and SLO alerts, authz at the service boundary, retention classes assigned, a README and a runbook for the top three failure modes. That is why the numbers look high relative to a casual estimate: §0.13 roughly doubles the cost of "it works".

These are **[ESTIMATES]**. The reasoning shown is the scope in §0.5 plus the SLO in §0.11 plus the DoD in §0.13. They are not calibrated against this team's observed velocity because this team has no observed velocity yet, which is itself the largest source of error and the reason §14.6.5 exists.

### 14.6.2 Engineer-months per BUILD subsystem

| Plane 1 — Edge & Experience | EM | Plane 2 — Communication | EM |
|---|---|---|---|
| `api-gateway` (Envoy control plane, tenant resolution, rate limits, audit tap) | 3.0 | `gw-channel` + Connector SDK | 5.0 |
| `svc-realtime` (multiplexed transport, offer-delivery class) | 2.5 | 8 channel connectors @ ~0.75 each | 6.0 |
| `web-agent` (omnichannel workspace — the largest single app) | 9.0 | `gw-voice` (signalling, leg lifecycle, DTMF, transfer, recording capture) | 5.0 |
| `web-admin` (configuration console for everything in §0.2.1) | 6.0 | `svc-telephony` (CAL, LCR, CDR, fraud rules, regulatory tracking) | 5.0 |
| `web-supervisor` (wallboards, intraday) | 4.0 | `svc-conversation` | 3.0 |
| `web-portal` | 2.0 | `svc-email` (MIME, threading, DMARC, bounce) | 3.0 |
| `widget-web` (< 60 KB, Shadow DOM, WebRTC) | 3.0 | `svc-recording` (masking windows, redaction, retention, playback authz) | 4.0 |
| `packages/ui` design system on shadcn | 2.0 | `svc-transcript` (streaming + batch, diarisation, redaction propagation) | 2.5 |
| | | `svc-campaign` (pacing, dialler modes, AMD, consent gating) | 5.0 |
| **Subtotal** | **31.5** | **Subtotal** | **38.5** |

| Plane 3 — Work Distribution | EM | Plane 4 — Customer & Case | EM |
|---|---|---|---|
| `svc-routing` (work item, routing engine, overflow, failover, callback) | 6.0 | `svc-customer` (identity resolution, consent, federation) | 4.0 |
| `svc-presence` (state, capacity, contiguous timeline) | 2.0 | `svc-ticket` (Annex A: lifecycle, custom schemas, merge/split, timeline) | 7.0 |
| `svc-workflow` (versioned tenant definitions, Temporal workers) | 4.5 | `svc-knowledge` (authoring, versioning, ingestion, per-language variants) | 4.5 |
| `svc-sla` (timers, breach prediction, reconciliation sweep) | 3.0 | | |
| **Subtotal** | **15.5** | **Subtotal** | **15.5** |

| Plane 5 — AI | EM | Plane 6 — Workforce & Quality | EM |
|---|---|---|---|
| `gw-llm` (routing, jurisdiction pinning, budgets, caching, accounting) | 3.5 | `svc-wfm` (Erlang C/A, forecasting, heuristic scheduler, adherence, AI-native planning) | 9.0 |
| `svc-ai-orchestrator` (typed tools, tiers, interrupts, handover) | 6.0 | `svc-qa` (scorecards, sampling, AI + human evaluation, calibration, appeals) | 4.5 |
| `svc-rag` (chunking, hybrid retrieval, reranking, citation binding) | 3.5 | `svc-gamification` (points ledger, badges, anti-gaming guardrails) | 2.0 |
| `svc-speech` (router + self-hosted model serving) | 5.0 | **Subtotal** | **15.5** |
| `svc-language` (detection, translation routing, glossaries, tier registry) | 2.5 | **Plane 7 — Analytics** | **EM** |
| `svc-guardrail` (PII/PAN, injection defence, compliance signals, fail-closed) | 4.0 | `svc-analytics` (metric registry, report builder, drill-through, embedded, exports) | 7.0 |
| `svc-agent-assist` | 3.0 | `job-ingest` (late arrivals, schema evolution, restatement, archival) | 3.0 |
| `svc-aiops` (prompt registry, evals, golden sets, promotion gates) | 4.0 | **Subtotal** | **10.0** |
| Self-hosted speech model programme (pipeline, eval harness, first 5 languages) | 8.0 | | |
| **Subtotal** | **39.5** | | |

| Plane 8 — Platform | EM | Cross-cutting | EM |
|---|---|---|---|
| `svc-identity` (tenants, orgs, roles, API keys, SSO/SCIM, fronts Keycloak) | 4.0 | `packages/contracts` + TS/Python codegen | 2.0 |
| `svc-config` (versioned definitions registry) | 3.5 | `packages/tool-sdk` | 1.5 |
| `svc-audit` (append-only, hash-chained, blocking/spooling split) | 2.5 | Platform: OpenTofu per cell, Helm, ArgoCD, k3s, CloudNativePG, ClickHouse, NATS, Valkey, Keycloak, SigNoz, Langfuse, GlitchTip, Unleash, OpenBao, cert-manager | 8.0 |
| `svc-billing` (metering, **Resolution Ledger**, rating, entitlements, price books) | 6.0 | CI/CD, Testcontainers harness, RLS isolation test generator, load-test rig | 4.0 |
| `svc-notify` | 2.0 | Data import / migration tooling (Zendesk, Freshdesk, Genesys, CSV) | 3.0 |
| `svc-integration` (connector registry, credential brokerage, signed webhooks) | 4.0 | Status page, docs site, Environment Readiness Check, dogfood support setup | 2.0 |
| `svc-compliance` (jurisdiction policy, retention matrix, DSAR, breach clocks, SCC/TIA, disclosure ledger) | 5.5 | | |
| **Subtotal** | **27.5** | **Subtotal** | **20.5** |

### 14.6.3 Aggregate

| Line | EM |
|---|---|
| Plane 1 — Edge & Experience | 31.5 |
| Plane 2 — Communication | 38.5 |
| Plane 3 — Work Distribution | 15.5 |
| Plane 4 — Customer & Case | 15.5 |
| Plane 5 — AI | 39.5 |
| Plane 6 — Workforce & Quality | 15.5 |
| Plane 7 — Analytics | 10.0 |
| Plane 8 — Platform | 27.5 |
| Cross-cutting | 20.5 |
| **Raw total** | **214.0** |
| Integration, hardening, security review, compliance evidence and rework contingency at **+15%** | 32.1 |
| **TOTAL BUILD ESTIMATE** | **≈ 246 engineer-months** |

At the Part XX loaded rate of **$3,500/month per engineer [A-27]**, 246 EM is roughly **$861,000 of engineering payroll** — which is consistent with Part XXI's cumulative three-year EBITDA of **−$1.18m** and is, notably, *not* the binding constraint. Calendar is.

### 14.6.4 Elapsed time at three team sizes

A **delivery factor of 0.8** is applied: 20% of an engineer's month goes to incidents, support escalations, sales engineering, interviewing and code review of others' work. On a bootstrapped team with production customers this is optimistic, not conservative.

| Team | Effective EM/month | Months to 246 EM | Elapsed |
|---|---|---|---|
| **3 engineers** | 2.4 | **102** | **8.5 years** |
| **5 engineers** | 4.0 | **62** | **5.1 years** |
| **8 engineers** | 6.4 | **38** | **3.2 years** |

### 14.6.5 Cross-check against the roadmap — and the honest answer

**A note on numbering.** The source brief refers to the roadmap as Part XVI. §0.5 names **Part XV** for the MVP subset and **Part XVII** for the sprint in which each service is created; neither exists yet, and no Part XVI is defined anywhere in Part 0. This cross-check is therefore made against the timeline and headcount in **Part XXI §21.14**, which is the only committed schedule in the blueprint: **MVP live month 4; V1 (WFM, QA, Compliance Pack, `ke-1`/`ng-1` satellites) month 10; V2 month 22**, with end-of-year headcount of **7 / 13 / 24**. The numbering discrepancy is recorded in §14.8.

Of that headcount, a realistic engineering share is **4–5 in Year 1, 8–9 in Year 2, ~15 in Year 3** — the balance being founders on commercial work, a CSM, and later a TAM and NOC coverage.

**Cumulative delivery capacity at 0.8:**

| Milestone | Engineers | Capacity to that date (EM) |
|---|---|---|
| Month 4 — MVP per Part XXI | 4 | **12.8** |
| Month 10 — V1 per Part XXI | 4 | **32.0** |
| Month 22 — V2 per Part XXI | 4 to m12, 8 thereafter | **≈ 102** |
| Month 36 | ramp to 15 | **≈ 259** |

**Scope required at each milestone**, taking only the subsystems that must exist for the milestone to mean what it claims:

| Milestone | What it must contain | Required EM |
|---|---|---|
| **Wedge demo** (not sellable to a BPO) | Contracts, minimal platform, one app, WhatsApp connector, `svc-conversation`, `gw-llm`, a thin orchestrator, one report | **≈ 18** |
| **Sellable MVP** | The above plus voice (`gw-voice`, `svc-telephony`, `svc-recording`), routing, presence, SLA, ticket, customer, knowledge, RAG, guardrail, speech router, identity, config, audit, billing with the Resolution Ledger, minimal compliance, analytics and ingest, admin and supervisor consoles | **≈ 54** |
| **V1 as scoped in Part XXI** | The above plus WFM, QA, campaign, agent assist, AIOps, full compliance pack, `ke-1`/`ng-1` satellites, Temporal, Typesense | **≈ 97** |
| **Everything** | All 37 services | **246** |

**The verdict, stated without softening: the BUILD list cannot be delivered by the available team in the available time.** Specifically:

- **Month 4 buys 12.8 EM.** That is the wedge demo, not an MVP. A month-4 "MVP live" claim is only true if MVP means a single-channel AI agent with no voice, no ticketing SLAs, no billing ledger and no compliance automation — which is not sellable to a BPO and not sellable at all in a regulated vertical.
- **The sellable MVP at ≈54 EM lands at month 13–14 with 4 engineers, or month 11 with 5.** This is the single most important number in this section.
- **V1 at ≈97 EM lands at approximately month 21** on the modelled ramp (38.4 EM by month 12, then 6.4 EM/month) — **eleven months later than Part XXI's month 10.**
- **The full 246 EM lands at approximately month 35**, and only if the Year 2 and Year 3 hiring actually happens, which in a bootstrapped plan is contingent on revenue that is itself contingent on the product.

**Three ways to close the gap. Only two are available.**

| Option | Effect | Assessment |
|---|---|---|
| **A — Re-base the dates** | Sellable MVP month 12, V1 month 21, V2 month 33 | **Recommended.** It costs nothing but candour and it makes every downstream commitment — SLOs, satellite dates, pilot conversions — honest |
| **B — Cut V1 scope into BUILD LATER** | Move ~43 EM out of V1 (campaign, gamification, agent assist, CP-SAT, embedded analytics, portal, Typesense, Temporal, two connectors, five of the ten languages) → V1 at ~54 EM, reachable by month 13–14 | **Recommended, jointly with A.** §14.7 is that register |
| **C — Hire ahead of revenue** | 8 engineers from month 1 reaches 246 EM at month 38 and the sellable MVP at month 9 | **Not available.** It requires roughly $250k of additional Year-1 payroll against Part XXI's stated bootstrapped posture and no priced round |

**What must move to BUILD LATER as a consequence** is listed in §14.7. The load-bearing point is that **nothing on the wedge list moves**: channel ownership, carrier abstraction, the speech router, the routing engine, the ticket/SLA engine and the Resolution Ledger all stay in the sellable MVP, because a platform without them is a chatbot with a queue and competes against Freshdesk at $19/seat. What moves is everything that is defensible-but-deferrable: outbound campaigns, gamification, agent assist, the deep optimiser, and eight of the thirteen self-hosted languages.

---

## 14.7 The BUILD LATER register

Every entry has an **observable** trigger. "When we have time" is not a trigger and does not appear.

| # | Deferred item | Promotion trigger | Interim workaround | Cost of the workaround |
|---|---|---|---|---|
| 1 | `svc-campaign` — dialler modes, pacing, AMD, consent and quiet-hour gating | First signed customer with a contracted outbound programme, **or** the second lost deal citing outbound | Manual list export plus click-to-dial from `web-agent`; scheduled proactive messages via `svc-notify` | Agent productivity loss on outbound; no predictive pacing; the Connect comparator is $0.045/min + $0.005/attempt, so the revenue forgone is visible |
| 2 | `svc-gamification` | 500 seats live on one tenant, **or** a BPO naming it in a tender | Leaderboards as saved reports in `svc-analytics` | No points ledger, no badges; leaderboards are static and gameable — which is exactly what §0.5's anti-perverse-incentive guardrails exist to prevent |
| 3 | `svc-agent-assist` real-time copilot | 200 human seats live, **or** the first AHT-reduction clause in a contract | Post-call AI summaries and KB search in the desktop; no live suggestions | Forgoes the "AHT falls 20–35% with AI assist" ROI number, which is the strongest BPO pitch we have |
| 4 | OR-Tools CP-SAT optimiser | First complaint about schedule *quality* rather than feasibility, **or** a site cluster above ~2,000 agents | Heuristic scheduler with constraint checkers and feasibility explainers (retained forever as fallback and warm start) | Schedules are feasible but not optimal; no optimality bound to show a sceptical planner |
| 5 | Temporal migration from BullMQ/`taskiq` | V1 gate — this is a scheduled decision, not a discovered one | Dual-queue MVP with the `svc-sla` per-minute reconciliation sweep | ±5 s timer accuracy is demanding on BullMQ; a missed wake-up degrades to a *late* notification, never a lost obligation. Late notifications budgeted at <0.05% |
| 6 | Qdrant vector store | Recall degradation on the eval suite, **or** index size exceeding one Postgres node | pgvector in the same Postgres | Lower recall ceiling on large multilingual corpora; no separate residency surface, which is a benefit |
| 7 | Typesense search | V1 gate, **or** the first "search is too slow" complaint from a supervisor | Postgres FTS | No typo tolerance; ranking is cruder; cross-domain federated search in the BFF is slower |
| 8 | Self-hosted models for languages 6–13 (Somali, isiXhosa beyond STT, Yoruba, Hausa, Igbo, Shona, Wolof, isiNdebele) | **Per language, on tenant demand only — never on linguistic interest.** Named trigger: a signed Language Pack subscription | T4 enforcement: acknowledge from a curated human-authored phrase bank and route to a human with `required_language` set | Those languages are human-only on voice. Honest, enforced, and priced — but it is a capability gap a competitor could claim first |
| 9 | Embedded analytics for BPO end-clients | First BPO tenant with ≥3 end-clients requiring client-facing dashboards | Per-organisation scheduled PDF and CSV exports | Manual, T+1, no self-service — the exact objection a pan-African BPO will raise |
| 10 | `web-portal` customer self-service | First customer requiring end-customer ticket visibility | E-mail-based status updates from `svc-ticket` | Higher inbound contact volume on "where is my ticket" |
| 11 | Tauri desktop wrapper and React Native supervisor app | V2, **or** a BPO requiring device-level softphone control or screen recording | Browser-based softphone; the Environment Readiness Check pre-qualifies the fleet | No screen recording (a QA gap), no OS-level device control; Chrome ≤109 fleets remain unsupported |
| 12 | Statistical fraud scoring | First toll-fraud loss above **$5,000**, or the second above $1,000 | Deterministic rules in `svc-telephony`: per-tenant cost ceilings, destination allow-lists, velocity limits, premium-range blocks, concurrency caps | Rules miss novel patterns; they are explainable and effective against the actual threat, which is toll fraud |
| 13 | OpenFGA relationship-based authorisation | First customer requiring per-record sharing rules that RBAC plus the organisation set cannot express | RBAC + RLS on `tenant_id` and an organisation *set* | Coarser sharing; some enterprise access patterns require a custom permission rather than a rule |
| 14 | Kafka/Redpanda as an analytics ingestion log | V2 analytics volume, **or** demonstrated JetStream retention or replay insufficiency | NATS JetStream with the `EventBus` port | Bounded replay window; large backfills are slower |
| 15 | Hard-localisation cells (`xx-1`: Rwanda, Zambia, Ethiopia) | **Contract-triggered only**, priced as a dedicated SKU | No service in those jurisdictions. §0.6: a jurisdiction with hard localisation gets a full cell or gets no service — there is no partial compliance | Revenue forgone; the cell-loss RTO in such a cell is 4–24 hours and must be disclosed contractually |
| 16 | Second and third carriers in non-core countries | First revenue-material month in that country | Single carrier plus Twilio retail as insurance | Single-carrier outage exposure; no least-cost competition in that country |
| 17 | `svc-transcript` batch pipeline at scale | 500,000 batch minutes/month | Streaming transcripts only, batch on demand | QA sampling coverage is lower; post-call analytics is thinner |

**The rule that governs this register.** An item may be promoted early by its trigger, never by enthusiasm, and never by a sales commitment made before the trigger fires. Part XXI already forbids sales committing a TTFAB SLO in a jurisdiction without a footprint; the same discipline applies here.

---

## 14.8 Decision review cadence

### 14.8.1 What is reviewed at which gate

Gate names map to Part XVIII §18.13: Gate 3 — V1 Release Candidate, Gate 4 — Pilot Entry, Gate 5 — Production Entry, Gate 6 — Enterprise Readiness. Where this document says "V1 gate" it means Gate 3; "MVP gate" means Gate 4 (Pilot Entry, the first real customer on real traffic); "Enterprise gate" means Gate 6, which has **zero waivable items**.

| Gate / trigger | Decisions reviewed |
|---|---|
| **MVP gate — Gate 4, Pilot Entry** | BSP choice per tenant (the 9,800 msg/number crossover); STT and TTS provider selection per language; LLM model mix and prompt-cache policy; carrier selection per country; substrate provider pricing; — the Terraform-versus-OpenTofu licence decision is already settled in favour of OpenTofu (ADR-010) |
| **V1 gate — Gate 3, V1 Release Candidate** | The ADR-001 self-host-versus-managed trade in the round, conditional on the SRE hire having happened; Temporal migration; Typesense adoption; OpenBao migration; Keycloak realm strategy; SBC fallback readiness (Jambonz path); satellite footprint for `ke-1` and `ng-1`; the WFM solver decision; every BUILD LATER trigger's current status |
| **100 customers** | **Mandatory** SigNoz separation from the analytics ClickHouse — not discretionary, per §0.3; ClickHouse cluster topology; Langfuse trace volume; observability spend |
| **Enterprise gate — Gate 6, Enterprise Readiness** | Incumbent WFM, ticketing and CRM integration adapters; dedicated-cell topology; 24×7 coverage model (two hires versus an outsourced Nairobi or Cape Town NOC at $1.5–3k/month per follow-the-sun seat); the 99.99% voice commitment, which is not signed before that coverage exists |
| **V2 planning review** (no Part XVIII gate exists beyond Gate 6) | Kafka/Redpanda as an analytics log; Qdrant; CP-SAT; desktop and mobile wrappers; self-hosted translation (NLLB-200); speech-to-speech for T1 languages |
| **Quarterly, continuous** | Language capability probe in `svc-aiops` re-validating the §0.9 tier registry; LLM price review; carrier rate review; GPU crossover position against actual volumes; open-source licence review across all self-hosted components |
| **Event-driven, immediate** | Any model deprecation notice; any vendor acquisition; any price rise above 20%; any relicensing announcement; any toll-fraud loss above $1,000; any Meta policy change affecting a live WABA |

### 14.8.2 The decisions that are effectively irreversible

These must be right first time. Each one is either the product's core schema or a compliance boundary that cannot be retrofitted.

| Decision | Why it cannot be undone | What makes it safe |
|---|---|---|
| **`tenant_id` + `organization_id` on every domain row, with RLS on both** | §0.6 states it plainly: non-negotiable and cannot be retrofitted. Adding `organization_id` to a live BPO tenant's history is not a migration, it is an archaeology project | A generated isolation test for every new table on every migration, mandatory and non-waivable (§0.13.3) |
| **Own the channel layer (D3)** | Every connector, the message envelope, the degradation ladder and the policy guards assume it. Renting it later means rewriting `gw-channel`, `svc-conversation` and every connector | Quantified in §14.3.1: a 34-point gross-margin swing plus the entire residency story |
| **The Universal Work Item (§0.8)** | `svc-routing`, `svc-presence`, `svc-sla`, `svc-wfm`, `svc-qa` and `svc-analytics` all key off it. Changing its shape changes six services and every historical fact | It is deliberately small, and `ussd` being its own type with `concurrency_cost` 1.0 shows the abstraction was pressure-tested against a real African channel |
| **Build the agent runtime rather than adopt a framework** | A 40-service codebase does not migrate its orchestration loop. §14.3.4 states what we lose | Keep the orchestrator small: a typed state machine, a tool dispatcher, a memory adapter, a handover function |
| **The Resolution Ledger's schema and state machine** | It is the invoice. Restating historical billable units is a commercial event, and Part XXI already commits to an audited restatement path precisely because it is painful | Provisional-versus-final semantics, T+7 finalisation, challenge suspension and `our_cost_usd` transparency all designed in from the first migration |
| **Recording and redaction inside the PCI descoping boundary** | The SAQ D (329 controls) versus SAQ A (22 controls) delta depends on card data never entering the environment. A bought recorder, retrofitted, cannot be descoped | Native DTMF masking with comfort tones plus channel separation, never agent-triggered pause-and-resume; 100% redaction coverage on masked windows as an SLO |
| **Cell-per-jurisdiction with physically separate Postgres clusters** | A logical database in a shared cluster shares WAL, backups, host and superuser across jurisdictions and fails Rwanda Art. 50, Zambia s.70(1) and Ethiopia 1321/2024. Splitting later means migrating live tenants across clusters | Promotion from shared schema → dedicated database → dedicated cell must require **zero application code change**, and that property is tested |
| **`svc-guardrail` and `svc-audit` fail closed** | Every other service's behaviour is designed around the asymmetry, and the blocking-versus-spooling split is what lets a customer always reach a human while a supervisor cannot silently grant themselves a permission | §0.11 records the split as binding and warns it must not be "optimised" away under incident pressure |

Everything else in §14.2 has a stated switching cost measured in engineer-days. That is the design intent: **eight irreversible decisions, and every other decision an adapter away from reversal.**

### 14.8.3 Inconsistencies and proposed ADRs arising from this analysis

Recorded here rather than silently reconciled, per §0's change-control rule.

| # | Issue | Recommendation |
|---|---|---|
| 1 | **§0.3 previously selected Terraform while rejecting Redis and HashiCorp Vault on licence grounds.** Terraform has been BUSL-1.1 since August 2023. The stack's stated licence-certainty posture (Valkey not Redis, OpenBao not Vault) is not applied to its own IaC tool | **Closed.** Part 0 v1.3 selects OpenTofu (MPL-2.0, Linux Foundation) on exactly this reasoning — ADR-010. Drop-in at current provider versions |
| 2 | **§0.3 specifies ClickHouse "single node → cluster" while §0.11 commits `svc-analytics` to 99.95% on the real-time operational seed path.** A single node cannot deliver 99.95% | Require a replica before the V1 gate. Do not soften the SLO — `web-supervisor`, WFM intraday and live ticket views all depend on it |
| 3 | **§0.3 previously specified realm-per-tenant (v1.3 now mandates the hybrid strategy, ADR-011) in Keycloak.** Keycloak degrades at high realm counts; the practical ceiling is in the low hundreds | Hybrid: realm-per-tenant only where SSO or SCIM isolation is required; shared realm with organisation-scoped groups for self-serve tenants. **Hard review at 200 realms.** Proposed ADR against §0.3 |
| 4 | **§0.2.8 requires every service to carry a cost-per-unit budget, but §0.9 makes Azure — which publishes no prices — the sole source for the most commercially important locales** (`en-NG`, `en-KE`, `en-GH`) | Not resolvable by architecture. Treat it as the flagged SPOF in §14.5.1 and sequence self-hosted accented-English models ahead of indigenous-language STT on procurement-risk grounds |
| 5 | **Satellite cost — now resolved.** §0.6 v1.2 states a satellite is 20–30% of a full cell (≈$1,200/month), the GPU being most of the difference. Part XX §20.5 and Part XXI §21.8.1 have been re-based to $1,200 accordingly, and §0.6 now distinguishes a *satellite* (with GPU, satisfies D5) from a *media relay* (without, does not) | Closed |
| 6 | **Part IX §9.16 states that WFM "is not on" the §0.2.7 wedge list and requests an ADR.** Part 0 v1.2 has already added AI-native workforce planning to the wedge | Part IX's framing is stale and should be updated; the ADR it requested has effectively been granted |
| 7 | **Roadmap numbering.** The source brief refers to Part XVI as the roadmap; §0.5 names Part XV (MVP subset) and Part XVII (sprint plan). No Part XVI is defined | Fix the numbering in one place. This document cross-checks against Part XXI §21.14 |
| 8 | **Part XXI §21.8.1 states "Part XX does not yet exist"** and derives its cost basis independently, but Part XX now exists | Reconcile Part XXI's derived unit costs against Part XX §20.2, which is the authoritative table |



