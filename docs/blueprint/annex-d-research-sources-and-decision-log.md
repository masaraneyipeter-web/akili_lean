# ANNEX D — RESEARCH, SOURCES AND DECISION LOG

This annex holds the evidence base, the change history of the binding decisions, and the register of open items. It exists so that every number in the blueprint is traceable and every decision is revisable on evidence rather than on argument.

---

## D.1 Research method

All market, vendor, pricing, capability and regulatory research was conducted on **20 August 2026** against primary sources — vendor pricing pages, vendor documentation, regulator publications, statutes, and company legal filings — with third-party sources used only where a primary source was unavailable and labelled as such.

Three disciplines were applied throughout and are worth stating because they change how the numbers should be read:

1. **"Not published" is recorded as a finding, not filled with an estimate.** A striking number of vendors publish no prices at all: Azure AI Speech (every rate, on every locale page), Vonage, Plivo, Infobip, Sinch and Bird African voice rates, Telnyx African per-minute rates, Amazon Connect per-country telephony, and the per-resolution rates of Sierra, Decagon, Ada, Forethought and Maven AGI. Where a figure could not be obtained, the blueprint says so rather than inventing one.
2. **Third-party and stale figures are flagged.** Several load-bearing numbers were only obtainable from aggregators or were labelled by the vendor as time-limited. These carry an explicit warning at point of use.
3. **Internal contradictions in vendor material are surfaced rather than resolved silently.** Five were found and are listed in §D.4, because each one is a commercial question to settle before contracting.

The two research reports are included in full:

| File | Contents |
|---|---|
| `research/vendor_pricing_research.md` | Telephony per African country, WhatsApp per market, STT, TTS, realtime voice APIs, LLM token pricing, WebRTC media, cloud and bare metal, managed data services, observability. Every row carries its source URL. |
| `research/ccaas_market_research.md` | Incumbent and challenger CCaaS pricing, the AI pricing-model taxonomy, African market sizing and salary benchmarks, BPO buyer analysis, data-protection law by country, voice-AI latency and contact-centre operational benchmarks, iGaming and financial-services compliance touchpoints. Every row carries its source URL. |

---

## D.2 The findings that shaped the architecture

Twelve research findings did the most work. Each is stated with its consequence, so that if a finding is later shown to be wrong the affected decision can be found immediately.

| # | Finding | Consequence in the blueprint |
|---|---|---|
| 1 | **Nigerian mobile termination: $0.2349/min on Twilio versus roughly $0.0148/min on Africa's Talking — a 15.9× spread. Kenya is 20.4×.** At Twilio retail rates telephony is ~94% of a voice-AI minute. | Decision **D1**. `svc-telephony` as a Carrier Abstraction Layer with per-country local termination is a V1 requirement, not an optimisation. Part VI, Part XX. |
| 2 | **Twilio in South Africa is 14.5× (fixed) and 8.1× (mobile) more expensive if not pinned to the Twilio-ZA POP** — an easy and very expensive misconfiguration. | Carrier configuration validation is a product feature, not an operational note. Part VI. |
| 3 | **Deepgram supports exactly one African language (Afrikaans) and zero African-accented English variants. Google Chirp recognises eleven indigenous languages but has no `en-NG`/`en-KE`/`en-ZA`/`en-GH`. Azure is the only vendor with those accented-English locales — and publishes no prices anywhere.** | Decision **D2**. Multi-vendor `svc-speech` router; Azure flagged as a single point of failure with no pricing transparency; accented English prioritised over indigenous languages commercially. Part 0 §0.9, Part V §5.9, Part XIV. |
| 4 | **Seventeen African languages have no commercial text-to-speech at any price. Five of them — Swahili, isiZulu, Amharic, Somali, isiXhosa — have T1/T2 recognition and are voice-blocked *solely* by the missing synthesis.** Commercial coverage is one Afrikaans voice and one South African English voice. | The self-hosted synthesis programme is the platform's principal moat and its highest-leverage engineering project. Part V §5.9. |
| 5 | **Fine-tuning materially closes the recognition gap:** reported WER improvements from ~40%→18.1% (Hausa), ~48%→23.7% (Yoruba), ~52%→22.4% (Igbo); academic benchmarks show 50–400 hours suffices to beat commercial APIs on several languages. | The self-hosted recognition track is credible with a bounded data programme rather than a research effort. Part V §5.9. |
| 6 | **Hard data-localisation exists in Rwanda (Law 058/2021 Art. 50), Zambia (DPA 2021 s.70(1), covering *processing* not just storage) and Ethiopia (Proclamation 1321/2024). Kenya's DPA s.50 permits activation by ministerial instrument. Ghana's pending 2025 Bill would add it.** | Decision **D4**. Jurisdiction cells as a product feature; `gw-llm` enforcing per-tenant model allow-lists as a hard deny. Part 0 §0.6, Part XII, Part XIX. |
| 7 | **Acceptable conversational voice latency is 300–800 ms TTFAB; the optimised component budget totals 670–1,450 ms; industry median p50 is already 1.4–1.7 s. A South African operator reports that under 300 ms sounds "abrasive" and over 700 ms the customer notices.** Network alone is 100–300 ms. | Decision **D5**. In-region media and inference; the satellite model; TTFAB as a published per-country SLO; the guardrail voice-path budget split. Part 0 §0.11, Part VI. |
| 8 | **A South African agent at R8,500–R12,000/month handling ~1,000 contacts implies $0.50–0.70 per contact. Sierra at ~$1.50, Lorikeet at $0.80–1.50 and Intercom Fin at $0.99 per resolution are therefore more expensive than a human in Nairobi or Johannesburg. Incumbent seats at $55–250 are 10–47% of the agent's own salary.** | Decision **D6**. The $15–45 seat band; per-resolution pricing banded by channel (digital $0.06–0.15, voice $0.22–0.35); local-currency price lists. Part XXI. |
| 9 | **PCI-DSS SAQ D requires 329 controls; SAQ A requires 22. Agent-triggered pause-and-resume achieves only 80–95% compliance, meaning 5–20% of recordings are contaminated, and auditors now attack it.** | Decision **D7**. DTMF masking with comfort tones plus channel separation as first-class capability; event-driven pause/resume with a tamper-evident log; agent-triggered pause explicitly not offered as a compliance mechanism. Part VI, Part XII. |
| 10 | **EU AI Act Article 50 transparency obligations became enforceable 2 August 2026, with penalties to €15m or 3% of worldwide turnover, and a 2 December 2026 deadline for marking and detection on already-deployed generative systems. No African country holds EU adequacy.** Most African BPO work is UK/EU/US-facing (South Africa: UK 55%, US 33%). | The non-disableable AI-disclosure primitive with an immutable ledger; watermarked synthetic audio with a verification endpoint; SCC templates and a TIA generator shipped as product. Part 0 §0.10, Part XII. |
| 11 | **NICE launched a South-Africa-resident CXone Mpower instance on 10 December 2025. Genesys has only a *satellite media* region in Cape Town, not a core region, and its December 2025 expansion added no sub-Saharan Africa.** | The defensible white space is the rest of the continent plus hard-localisation markets, not South Africa alone. Part II. |
| 12 | **The African BPO buyer is funded and procurement-ready:** one pan-African group is deploying ~$144m of a $378m investment specifically on AI, automation and CX technology across seven countries; another runs 18,000 agents in 19 countries already using conversational AI. No incumbent offers multi-tenant-within-tenant with per-country residency. | Tenant → organisation as a mandatory two-level tenancy model that cannot be retrofitted; the BPO commercial construct. Part 0 §0.6, Part XXI. |

Two further findings shaped scope by exclusion:

- **WhatsApp is closed to real-money gambling in Africa.** No African country appears on Meta's permitted list, and even approved businesses may not promote or transact. Consequence: a non-disableable policy guard in `gw-channel`, and any gambling-vertical plan re-based on voice and SMS.
- **Occupancy above 85% reliably triggers CSAT decline and an attrition spike within 90 days; teams targeting 78% retain agents roughly 20% longer.** Consequence: 78% target with a non-disableable 85% alarm, and the argument that a WFM module which lowers attrition is worth more per seat than a dialler.

---

## D.3 Primary source categories

Per-claim URLs are in the two research files. The categories, so the evidence base can be re-audited:

| Category | Sources used |
|---|---|
| **Telephony** | Twilio per-country voice, SIP trunking and regulatory-guideline pages; Africa's Talking voice pricing and coverage; Amazon Chime SDK and Amazon Connect pricing; Telnyx numbers; wholesale route aggregators (flagged as indicative) |
| **Messaging** | Meta WhatsApp developer pricing documentation and Business Policy; Twilio WhatsApp pricing; 360dialog pricing; corroborating regional press for South African rates |
| **Speech** | Deepgram, AssemblyAI, Google Cloud STT/TTS, AWS Transcribe/Polly, OpenAI, ElevenLabs, Speechmatics, Gladia pricing and supported-language documentation; Azure language-support documentation (prices unobtainable); Lelapa Vulavula; academic ASR benchmarks |
| **LLM and realtime** | Anthropic, OpenAI, Google Vertex/AI Studio, DeepSeek, Together, Groq, Fireworks, AWS Bedrock pricing; OpenAI Realtime, Gemini Live, Nova Sonic; Vapi, Retell, Bland, Ultravox, LiveKit, Pipecat, ElevenLabs Agents, Twilio ConversationRelay |
| **Infrastructure** | OVH bare-metal price list; Hetzner (June 2026 repricing notice); Cloudflare Realtime; LiveKit; Daily; Neon; Supabase; TigerData; Confluent; WarpStream; ClickHouse Cloud; Tinybird; AWS regional indices |
| **Observability** | Grafana Cloud, Datadog, Better Stack, SigNoz, Langfuse, LangSmith, Braintrust, Helicone pricing |
| **CCaaS market** | Genesys, Five9, Talkdesk, Salesforce, Zendesk, Freshworks, Intercom, HubSpot, Infobip, Kore.ai, Amazon Connect, Twilio Flex, RingCentral, Zoom, Pylon official pricing; CX Today and CloudTalk for vendors who publish nothing |
| **AI-native challengers** | Sierra, Decagon, Parloa, Cognigy, Ada, Forethought, Crescendo, Lorikeet, Maven AGI, PolyAI, Yellow.ai — funding, valuation and pricing from company sources, TechCrunch, Sacra, SaaStr and vendor-authored comparisons (framing noted) |
| **African market** | BPESA quarterly reports; Site Selection Group; ITWeb; Outsource Accelerator; CCI Global and iSON Xperiences company sources; PayScale; ShiftMate salary data; Kenya National BPO Policy coverage; Egypt ITIDA |
| **Regulation** | Statutes and regulator publications for POPIA, Nigeria NDPA/GAID, Kenya DPA and ODPC guidance, Ghana Act 843 and the 2025 Bill, Egypt PDPL and its Executive Regulations, Morocco CNDP, Rwanda Law 058/2021 (RwandaLII), Zimbabwe CDPA and SI 155/2024, Tanzania PDPA, Uganda DPPA, Zambia DPA 2021 (ZambiaLII), Ethiopia Proclamation 1321/2024; EU adequacy decisions; EU AI Act Art. 50 with Commission guidance and practitioner analysis; UKGC LCCP SR 3.4.3; MGA Directive 2 of 2018; PCI-DSS contact-centre guidance |
| **Benchmarks** | Contact-centre operational benchmarks via Lorikeet, Natterbox, CallForce and Dimension Data as cited; voice-AI latency via Hamming AI and Telnyx; Erlang C and Erlang A via WFM Labs, Call Centre Helper and the Robbins & Harrison academic comparisons |
| **Competitive (Faroflow)** | faroflow.com legal document set (seven documents), asset manifest, App Store listings, Verisign RDAP; Tugi Tark, Cevro AI, Fast Track, Symphony Solutions company sources and trade press. Annex B. |

---

## D.4 Unresolved vendor contradictions

Five internal contradictions in vendor material that must be settled commercially before contracting. Each is a live procurement question, not a documentation defect.

| # | Contradiction | How to resolve |
|---|---|---|
| 1 | Twilio's Nigeria SIP-trunking page states there are no voice-enabled numbers in the locale, while its Nigeria regulatory-guidelines page describes how to buy Nigerian mobile numbers. | Treat Nigerian inbound on Twilio as "apply and hope", not a self-serve product. Confirm in writing before relying on it. |
| 2 | Africa's Talking publishes voice rates for seven countries; its own coverage page lists Voice as live in only three (Kenya, Uganda, Nigeria). | Contract only against the three confirmed. Treat the rest as unconfirmed. |
| 3 | Africa's Talking South Africa inbound at ZAR 0.0017/min is implausible as a per-minute figure and is probably per-second or a page error. | Verify directly. Do not model on it. |
| 4 | WhatsApp aggregators present Meta's post-July-2025 **per-message** rates under **per-conversation** labels. | Model as per message, per Meta's own documentation. |
| 5 | Bedrock's Claude 3.5 Sonnet at $6/$30 is 3× Anthropic's first-party Sonnet 5 at $2/$10. | Compare first-party against Bedrock explicitly per model before routing. `gw-llm`'s routing policy makes this a config decision. |

One further caveat with wide consequences: **Azure AI Speech publishes no prices anywhere** — its pricing tables render placeholders on every locale page and its retail price API is robots-disallowed — yet it is the sole source for `en-NG`, `en-KE`, `en-ZA` and `en-GH`. This is recorded as the platform's primary vendor single point of failure and as a Day-1 commercial action in Part XXIV.

---

## D.5 Part 0 version history

Part 0 is the binding document; everything else conforms to it. Its corrections are recorded here because a downstream document written against an earlier version may still carry a stale statement.

| Version | Change | Origin |
|---|---|---|
| **1.0** | Initial: 7 decisions, 10 principles, stack, service inventory, event taxonomy, work item, language tiers, AI behaviour contract, SLOs, DoD | Authored from the research |
| **1.1** | Service and app counts corrected to 5 + 37; `svc-campaign` added; tenancy model restated as two levels plus one deployment boundary plus two operational groupings; event taxonomy corrected to strict four-segment form with `message` removed as a domain; `sms` and `ussd` added to the work-item type enum with reasoning; language tiers made **per-modality**; SLO table completed for all services; BullMQ's Node-only constraint resolved for the ten Python services; `svc-realtime` offer-delivery class raised to 99.99%; browser support baseline declared with the Environment Readiness Check; WFM added to the wedge; satellite-versus-full-cell model introduced to resolve the D5/§0.6 tension | The six domain deep-dives (Parts VI–X, Annex A) |
| **1.2** | D6 banded by channel after the 5.4× cost ratio emerged; Postgres corrected to one physical cluster per cell; `pg_partman` table list expanded from 5 to 16; Valkey's durable-state role at MVP acknowledged with AOF and replication; Typesense ownership assigned per domain service rather than to a new service; SigNoz separation trigger set at 100 customers; Envoy and GlitchTip decided rather than left as either/or; ADR-001's saving corrected to $14–19k/month with the explicit warning that the managed fallback forfeits D4 entirely; queue/skill ownership split; RLS extended to an organisation *set*; `za-1` "Johannesburg AZ" corrected (no such AZ exists); satellite cost corrected from 8–12% to 20–30% with the GPU requirement made explicit; `svc-guardrail` stale clause removed; `svc-audit` raised to 99.99% with the blocking/spooling split; `api-gateway` WebSocket path raised to 99.99%; `job-ingest` tightened to 6 s so the two freshness SLOs stop composing into a breach; `svc-analytics` correctness stated; RPO/RTO qualified per scenario; TTFAB footprint carve-out added; automation-eligible denominator defined; T3 verification basis defined; ClickHouse added to the mandatory Testcontainers set | Parts XI–XIV, XVI, XVIII–XXII |
| **1.3** | Four contested-ownership rulings (consent, customer-facing sends, phrase banks, queues/skills); `language`, `survey` and `platform` added as canonical domains; near-miss event collision check mandated in CI; nine events added including the Resolution Ledger lifecycle, the ticket-decision record and coverage-unavailable; T4 language-detection recall SLO added at >95% (the T4 rule was otherwise unfalsifiable); guardrail voice-path budget split to 60 ms; `tier_target` made per-modality with an absolute date; TTS-blocked language count corrected from 8 to 17-with-5-solely-blocked; OpenTofu replacing Terraform on licence-consistency grounds; ClickHouse replica mandated before Pilot Entry; Keycloak realm strategy made hybrid with a 200-realm review; front-end application SLOs added; **§0.15 standing rulings** — BPO customer identity scoped to organisation, unified quiet hours, SLA first-response semantics under AI, and gamification's relationship to the AI path | Annex C's eight journey traces, which found 14 gaps |

| **1.4** | Corrections arising from a mechanical coherence audit of the full 555,000-word set: `infra/terraform/` renamed to `infra/opentofu/` for consistency with ADR-010; "seventeen rows" corrected to "seventeen languages" in §0.9; `Ndebele` normalised to `isiNdebele`. Set-wide, the same audit normalised the `akili.ticket.ticket.status_changed` near-miss collision across nine documents, corrected four non-conformant three-segment event types, replaced one non-existent service name, corrected the seat envelope from $19–45 to $15–45 in five places, split the guardrail quality gate to 60 ms voice / 120 ms digital, re-based Part XXI's three-year plan from month 4 to month 18 for MVP, corrected four singular "the only fail-closed service" claims, closed sixteen stale ADR proposals against decisions already made, and repaired five malformed tables and eleven dangling section references. | The final coherence audit |

**What this history demonstrates is the method, and it is worth naming.** The corrections were not found by re-reading Part 0. They were found by *writing the domain documents against it* and by *tracing real traffic through it*. Nine of the fourteen most consequential defects — including the unfalsifiable T4 rule, the guardrail latency collision, the ownerless phrase bank and the missing owner for a customer-facing OTP — were invisible until someone tried to use the architecture rather than admire it. That is an argument for doing the same at implementation time: **every sprint that cannot be traced end to end has found a gap, and the gap is more valuable than the sprint.**

---

## D.6 Decision register

### Recorded ADRs

| ID | Decision | Status | Review trigger |
|---|---|---|---|
| ADR-001 | Self-host the data and platform layer rather than buy managed equivalents; requires one SRE-capable engineer from Sprint F1 | Accepted | V1 gate, or the SRE hire failing |
| ADR-002 | Build the agent orchestrator; reject LangChain/LangGraph | Accepted | If orchestrator maintenance exceeds 15% of AI-plane engineering time |
| ADR-003 | Own the channel layer; reject rented omnichannel consolidation | Accepted | Effectively irreversible |
| ADR-004 | Carrier abstraction with per-country local termination; Twilio as fallback only | Accepted | Effectively irreversible |
| ADR-005 | Jurisdiction cells with a satellite tier | Accepted | Effectively irreversible |
| ADR-006 | Do not build on Amazon Connect or Twilio Flex | Accepted | If MVP slips beyond month 24 |
| ADR-007 | NATS JetStream now; Kafka-class log only if retention or replay proves insufficient | Accepted | V2 analytics volume |
| ADR-008 | pgvector now; Qdrant when recall or index size demands it | Accepted | Recall regression or index > 50M chunks |
| ADR-009 | Dual queue at MVP (BullMQ + taskiq); Temporal at V1 | Accepted | Any SLA timer defect reaching a customer |
| ADR-010 | OpenTofu rather than Terraform, for licence consistency | Accepted | — |
| ADR-011 | Hybrid Keycloak realm strategy rather than realm-per-tenant | Accepted | 200 realms |
| ADR-012 | Voice deferred out of MVP | Accepted | If fewer than 2 of 10 qualified prospects will sign a paid design-partner agreement on a digital-only proposition |

### Open items requiring a decision

| # | Item | Needed by | Information required |
|---|---|---|---|
| 1 | Azure AI Speech commercial terms | Week 4 | A written quote. Blocks the accented-English capability that Part II's differentiation rests on. |
| 2 | Which single indigenous language ships at MVP | Design-partner selection | The design partner's actual traffic mix |
| 3 | WhatsApp BSP: Meta Cloud API direct versus 360dialog | Week 6 | Projected message volume per number against the ~9,800/month break-even |
| 4 | Nigerian and Kenyan number provisioning route | Week 8 | KYC documentation outcome; whether Twilio Nigeria is genuinely available |
| 5 | First cell location: `eu-1` only, or `za-1` from the start | Before Sprint 4 | The design partner's jurisdiction and their POPIA posture |
| 6 | Whether the BPO data partnership for the language programme is achievable | Month 6 | A partner willing to contract on consented, de-identified audio |
| 7 | Platform naming and trademark clearance ("AKILI" is a working codename only) | Before any public launch | Trademark search in target jurisdictions |
| 8 | Whether to publish per-resolution rates or hold them for negotiation | Before the price list ships | Whether published pricing wins more than it costs in the first three deals |

### Known stale cross-references

Documents written against an earlier Part 0 that carry a statement now superseded. Part 0 wins in every case (§0.15 R5). These are recorded rather than silently patched so that the reconciliation is auditable.

| Document | Stale statement | Correct position |
|---|---|---|
| Part IX §9.16 | Asserts WFM is not on the wedge list | v1.2 added AI-native workforce planning to the wedge |
| Part XVI | Refers to realm-per-tenant Keycloak | v1.3 mandates the hybrid realm strategy |
| Part XX §20.5, Part XXI §21.8.1 | Satellite cost at 8–12% and ~$250/month | v1.2 corrected it to 20–30% and ~$1,200/month, GPU included |
| Part XXI §21.8.1 | States Part XX does not yet exist | It does; its figures supersede the derived ones |
| Part XXI §21.4.2, §21.15 | Records the channel-banded resolution price and the T3 verification basis as proposals | Both are resolved in v1.2's D6 and §0.14 |
| Annex A §A.21.4 | Published `akili.ticket.status.changed` | **Corrected.** Normalised set-wide to `akili.ticket.ticket.status_changed` |
| Annex A Appendix A.1 | Items 1 and 2 report defects fixed in v1.1 | Fixed |
| Several parts | Reported "7 apps + 33 services" or "~30 services" | **Corrected** set-wide to 5 apps + 37 services |

**The reconciliation rule for implementation:** before starting any sprint, read Part 0 first and the domain part second. Where they differ, Part 0 governs and the divergence is raised as an ADR proposal. Do not resolve a conflict silently in code — that is how a blueprint becomes fiction.

---

## D.7 What we did not research and should

Honest gaps in the evidence base, with their consequence.

| Gap | Why it matters | How to close it |
|---|---|---|
| Contact-centre agent salary benchmarks for **Nigeria, Egypt, Morocco, Ghana, Rwanda and Zimbabwe** | The willingness-to-pay model rests on South African and Kenyan figures plus a continent-wide $1.50–3.50/hour band. Country-level pricing needs country-level cost data. | Local recruiter conversations during Discovery |
| **Azure AI Speech pricing** | The single most important unpriced dependency in the platform | A commercial conversation, week 4 |
| **Actual containment rates** achievable on real African contact-centre traffic | Every unit-economic and headcount projection is sensitive to it | Run the AI loop against a design partner's historical tickets before building — the cheapest high-value test available |
| **Real WER** on our own fine-tuned models for the target languages | The moat's magnitude is currently taken from published third-party results | Build and measure. Track 2 of the language programme. |
| **Native-speaker quality judgement** on synthesis for the five TTS-blocked languages | A technically adequate voice that sounds wrong to native speakers is worthless, and the research found operational evidence that foreign or robotic accents materially raise drop-off | A MOS panel per language, from the first model onward |
| Morocco CNDP adequate-country list; Tanzania cross-border permit requirements and fees; the MGA amendment effective date | Needed before serving those markets | Local counsel, per market, before entry |
| **Whether digital-only is sellable** | The MVP boundary rests on it | Ten qualified prospect conversations in the first eight weeks. Part XV §15.9. |

---

## D.8 Keeping this alive

A blueprint of this size decays in one of two ways: it is treated as scripture and diverges from the code, or it is ignored and the code diverges from itself. Four practices prevent both, and they cost very little:

1. **Part 0 is the only binding document.** Everything else is elaboration. When code and Part 0 disagree, one of them is a defect and someone must say which.
2. **Divergence is an ADR, never a silent change.** The register in §D.6 is the mechanism. A decision reversed without an entry is a decision nobody will be able to explain in a year.
3. **Re-validate the vendor research quarterly, mechanically.** Prices, language coverage and model availability all moved materially in the eighteen months before this was written — Hetzner repriced by up to 170%, a realtime speech model was deprecated, WhatsApp changed its billing model, and Meta's gambling policy shifted. `svc-aiops`'s automated capability probe covers language and model availability; pricing needs a human quarterly.
4. **Trace a journey whenever something feels wrong.** It found fourteen gaps here in one pass. It is the cheapest architectural review available, and unlike a design document it cannot be satisfied by plausible-sounding prose.
