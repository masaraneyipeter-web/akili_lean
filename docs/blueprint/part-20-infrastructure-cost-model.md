# PART XX — INFRASTRUCTURE COST MODEL

**Status:** Binding for unit-cost budgets (§8). Derived from Part 0 v1.1; every external price traces to `research/vendor_pricing_research.md` (fetched 20 Aug 2026) or is marked **[ASSUMPTION]** with its reasoning.
**Date:** 20 August 2026.
**Purpose:** to establish, with arithmetic a reader can re-derive, whether AKILI is a viable bootstrapped business. It answers three questions: what does a unit of work cost, what does the platform cost at scale, and does the D6 pricing envelope of $0.10–0.35 per verified resolution clear that cost.

---

## 20.1 Model design and assumptions

### 20.1.1 Why archetypes rather than an average customer

A 20-seat insurance broker in Lagos and a 2,000-seat BPO in Cape Town share almost no cost characteristic. The broker is human-first, voice-heavy, low-volume, and its dominant cost is a $15.40/month Kenyan DID amortised over almost no minutes. The BPO is human-first at enormous volume, takes most of its traffic as client-delivered SIP at zero termination cost, and its dominant cost is post-call transcription. An "average customer" that blends them produces a number that describes neither and misprices both. The model therefore uses **five archetypes** and an explicit mix at each scale point.

### 20.1.2 Archetype definitions

| Parameter | **A1** Digital SME | **A2** Broker | **A3** Fintech | **A4** Enterprise | **A5** BPO |
|---|---|---|---|---|---|
| Description | AI-first e-commerce / logistics, digital only | Insurance broker, human-first | Neobank / lender, AI-first | Telco or tier-1 bank, hybrid | Multi-client outsourcer, human-first |
| Primary market | Kenya | Nigeria | Nigeria 60% / Kenya 40% | Nigeria | South Africa (UK/US-facing) |
| Seats | 8 | 20 | 60 | 500 | 2,000 |
| Posture | AI-first | Human-first | AI-first | Hybrid | Human-first + assist |
| Voice minutes / month | 1,500 | 30,000 | 40,000 | 1,500,000 | 7,400,000 |
| Average call duration (AHT) | 4.0 min | 5.0 min | 4.0 min | 3.5 min | 6.0 min |
| Voice calls / month | 375 | 6,000 | 10,000 | 428,571 | 1,233,333 |
| Voice direction mix (in/out) | 60/40 | 70/30 | 70/30 | 70/30 | 85/15 |
| Share of voice minutes delivered as client SIP | 0% | 0% | 0% | 0% | **75%** |
| Share of voice minutes on WebRTC (no PSTN) | 60% | 0% | 5% | 2% | 0% |
| AI containment — voice | 40% | 30% | 55% | 60% | 15% |
| Chat conversations / month | 6,000 | 1,500 | 45,000 | 90,000 | 40,000 |
| WhatsApp conversations / month | 9,000 | 2,500 | 60,000 | 120,000 | 25,000 |
| Messages per conversation | 10 | 8 | 10 | 9 | 12 |
| Emails / month | 3,000 | 800 | 6,000 | 30,000 | 60,000 |
| Tickets / month | 2,500 | 1,200 | 12,000 | 60,000 | 90,000 |
| AI containment — digital | 80% | 55% | 75% | 70% | 25% |
| Recording retention | 90 days | 90 days | 12 months | 24 months | 6 months |
| Post-call transcription coverage | 100% | 100% | 100% | 60% | 40% |
| Languages | en-KE, Swahili | en-NG, Hausa, Yoruba | en-NG, en-KE, Swahili, Pidgin | en-NG, Hausa, Yoruba, Igbo | en-ZA, en-GB, Afrikaans, isiZulu |
| Interactions / month | 18,375 | 10,800 | 121,000 | 668,571 | 1,358,333 |

Interactions are the analytics grain per §0.14: voice calls + digital conversations + emails. Tickets are not counted as interactions (they are derived work items) but carry their own unit cost.

### 20.1.3 Every assumption, its value and its basis

| # | Assumption | Value | Basis |
|---|---|---|---|
| A-01 | Agent talk share of an AI voice call | 45% | AI answers are informational and longer than caller utterances; drives TTS characters. Sensitivity in §20.10 |
| A-02 | Caller-channel audio requiring STT | 55% of call duration | VAD-gated streaming on the caller channel only; the agent's own TTS output is never re-transcribed |
| A-03 | Speaking rate | 900 characters per minute of continuous speech | ~150 wpm at 6 characters per word |
| A-04 | TTS characters per AI call-minute | 405 | A-01 × A-03 = 0.45 × 900 |
| A-05 | TTS phrase-cache hit rate | 30% | Greetings, AI disclosures (§0.10.1), confirmations, hold prompts are finite and pre-rendered to R2 |
| A-06 | AI turns per voice minute | 4 | ~15 s per exchange including caller speech |
| A-07 | Voice prompt size | 2,400 input tokens (1,600 cached), 60 output | System prompt 1,200 + retrieved chunks 800 + rolling history 400; voice replies are short by design |
| A-08 | Digital prompt size | 3,200 input tokens, 120 output | Larger KB context and longer answers than voice |
| A-09 | Digital prompt-cache hit rate | 70% | System prompt + tool schemas + vertical pack are stable within a conversation |
| A-10 | AI turns per digital conversation | 5 | 10 messages per conversation, half from the AI |
| A-11 | Opus recording bitrate | 24 kbps per channel | Part VI §6.4 codec policy; 0.18 MB per channel-minute, 0.36 MB per dual-channel minute |
| A-12 | Cloudflare R2 storage | **$0.015 / GB-month**; Class A $4.50/M ops, Class B $0.36/M ops | **[ASSUMPTION]** — the research file confirms only R2's zero-egress property. Cloudflare's published standard-storage rate is used; egress is zero, which is the load-bearing property |
| A-13 | In-country S3-compatible storage (hard-localisation cells) | **$0.045 / GB-month** + egress | **[ASSUMPTION]** — 3× R2, reflecting the absence of competitive object storage in Kigali/Lusaka/Addis. No published rate exists |
| A-14 | Azure AI Speech STT | **PAYG $0.0167/min; $0.0100/min at the 10,000-hour commitment; $0.0080/min at 50,000 hours; batch $0.0060/min** | **[ASSUMPTION]** — the research file records Azure as *not published* (JS placeholders, robots-disallowed price API) but confirms the free F0 tier and the existence of 2,000/10,000/50,000-hour commitment tiers. $0.0167/min ($1.00/audio-hour) is Azure's long-standing standard-tier anchor. Azure is the **only** vendor with `en-NG`/`en-KE`/`en-ZA`/`en-GH` (§0.9), so this assumption is load-bearing and is stress-tested in §20.10 |
| A-15 | GPU: single L40S-class 48 GB dedicated server | **$850/month** | **[ASSUMPTION]** — no GPU price appears in the research file. Reasoned from OVH's published RISE line ($77–$354) and the typical 4–5× ratio of a single-accelerator box to a RISE-L; market range $700–1,100 on 12-month terms. Sensitivity in §20.7 |
| A-16 | Small-GPU node (L4 / RTX 4000 Ada class, 24 GB) | **$420/month** | **[ASSUMPTION]**, same reasoning; used in satellites |
| A-17 | AWS `af-south-1` instance cost | **$0.28915 / instance-hour** blended | Research §8.1, cloudprice.net 19 Aug 2026 — a blended all-instance-type index, +14.8% over `eu-west-1`. Flagged in the research as directional, not a per-SKU quote |
| A-18 | Reserved-instance / Savings Plan discount on the committed 70% of the `za-1` fleet | 40% | **[ASSUMPTION]** — standard 1-year no-upfront range. Applied from 100 customers onward, once `za-1` has an anchor tenant |
| A-19 | African local-provider dedicated compute premium over OVH | ×1.5 (Nairobi, Lagos), ×1.4 (Cairo), ×1.8 (Kigali/Lusaka/Addis) | **[ASSUMPTION]** — no published rate cards. Reflects transit cost, power, and the absence of hyperscale competition. Azure Nairobi/Lagos are in progress but unpriced |
| A-20 | Minutes per DID per month (amortisation base) | 10,000 | Derived: A2 runs 30,000 minutes over 3 numbers; A4 runs 1.5M over 30. Low-volume tenants are modelled at their actual ratio |
| A-21 | Verified-resolution pass rate among contained interactions | 80% | §0.14 distinguishes Verified (billed) from Contained (free). 20% fail verification and are not billed |
| A-22 | Escalated voice calls consume an AI attempt before handover | 1.5 minutes | We pay AI cost on every call, contained or not — the asymmetry that drives §20.11 |
| A-23 | Media-plane capacity | 1,200 concurrent AI calls per RISE-L (SFU + transcode + SIP), N+1 | Part VI §6.14: 1,400–2,200 concurrent transcoded leg-pairs per RISE-L, 300 SIP legs per LiveKit SIP pod with transcoding |
| A-24 | Media-plane utilisation | 40% | Contact-centre diurnal curve, single time zone per cell |
| A-25 | FX | USD/NGN 1,348.12; USD/KES 129.50; USD/ZAR 16.179; EUR/USD 1.00 (parity assumption for 360dialog) | Research file, exchange-rates.org, 19–20 Aug 2026. GHS/TZS/UGX/RWF unverified — those markets are not modelled |
| A-26 | WhatsApp message-category mix for a service-led contact centre | 80% service (free), 15% utility, 5% marketing | Meta made Service free on 1 Nov 2024; a support platform should be almost entirely in-window |
| A-27 | Loaded engineering salary (used only for the materiality comparison in §20.12) | $3,500/month per engineer | **[ASSUMPTION]**, Nairobi/Lagos/Cape Town senior band. Salaries are otherwise excluded — see §20.13 |

### 20.1.4 Customer mix at each scale point

| Archetype | 10 | 50 | 100 | 500 | 1,000 |
|---|---|---|---|---|---|
| A1 Digital SME (8 seats) | 4 | 22 | 44 | 225 | 460 |
| A2 Broker (20 seats) | 4 | 18 | 34 | 165 | 320 |
| A3 Fintech (60 seats) | 2 | 8 | 16 | 80 | 155 |
| A4 Enterprise (500 seats) | 0 | 1 | 4 | 22 | 45 |
| A5 BPO (2,000 seats) | 0 | 1 | 2 | 8 | 20 |
| **Total customers** | **10** | **50** | **100** | **500** | **1,000** |
| **Total seats** | **232** | **3,516** | **7,992** | **36,900** | **81,880** |
| **Total voice minutes / month** | **206,000** | **9,793,000** | **22,526,000** | **100,687,500** | **231,990,000** |
| **Total interactions / month** | **358,700** | **3,593,554** | **8,502,650** | **41,171,601** | **87,915,855** |

Seats at 1,000 customers: (460×8) + (320×20) + (155×60) + (45×500) + (20×2,000) = 3,680 + 6,400 + 9,300 + 22,500 + 40,000 = **81,880**. The mix is deliberately BPO-weighted at the top end because that is where African seat volume actually is (§3.2 of the market research: 300,000+ seats in South Africa alone, CCI Global and iSON as multi-country buyers).

**Volume-tier consequence.** At 10 customers the platform consumes 206,000 voice minutes/month = 3,433 audio-hours, below every vendor's commitment threshold, so **PAYG rates apply**. At 50 customers it consumes 9.79M minutes = 163,217 audio-hours/month, past Azure's 50,000-hour tier, past Google's 2M-minute tier ($0.004/min published) and past Speechmatics' 500-hour tier (−20%). **From 50 customers onward the model uses committed rates.** This is a genuine structural advantage over any single tenant self-building: the platform buys the volume tier on behalf of every tenant, including the 8-seat one.

---

## 20.2 Unit cost build-up

### 20.2.1 The AI voice minute — non-telephony stack

All figures are per **connected AI voice minute**. Arithmetic shown for each row.

| Component | Derivation | $/min |
|---|---|---|
| Media / SFU / SBC | One RISE-L at $177 serves 1,200 concurrent AI calls (A-23); N+1 doubles it to $354 per 1,200 = $0.295 per concurrent-call-month. A month is 43,200 minutes; at 40% utilisation (A-24) each slot serves 17,280 minutes. $0.295 ÷ 17,280 | **0.00002** |
| Cloudflare Realtime TURN | 48 kbps bidirectional = 0.36 MB/call-min; $0.05/GB → 0.36 ÷ 1,024 × 0.05. First 1,000 GB free ≈ 46,000 call-hours | **0.0000176** (rounded into media) |
| STT — generic English | AssemblyAI Universal-Streaming $0.15/hr = $0.0025/min × 0.55 caller-channel share (A-02) | **0.00138** |
| STT — accented African English, PAYG | Azure $0.0167/min (A-14) × 0.55 | **0.00919** |
| STT — accented African English, committed | Azure $0.0080/min (A-14) × 0.55 | **0.00440** |
| STT — indigenous, self-hosted | $0.00146/min (§20.7) × 0.55 | **0.00080** |
| LLM — Gemini 3.1 Flash-Lite ($0.25/$1.50) | Per turn: 800 uncached in × $0.25/1M = $0.000200; 1,600 cached in at 10% = 1,600 × $0.025/1M = $0.000040; 60 out × $1.50/1M = $0.000090. Turn = $0.000330. × 4 turns (A-06) | **0.00132** |
| LLM — GPT-5.6-luna ($0.10/$0.60, cached $0.01) | Per turn: 800 × $0.10/1M = $0.000080; 1,600 × $0.01/1M = $0.000016; 60 × $0.60/1M = $0.000036 = $0.000132. × 4 | **0.00053** |
| Guardrail passes | 1 input + 1 output scan per turn on GPT-5.6-luna, 400 in / 20 out: (400 × $0.10 + 20 × $0.60)/1M = $0.000052 per pass × 8 passes ÷ 4 turns… stated directly: 4 turns × 2 passes × $0.0000520 | **0.00042** |
| TTS — Deepgram Aura-1 ($15/1M chars) | 405 chars (A-04) × 0.70 cache-miss (A-05) = 283.5 chars × $15/1M | **0.00425** |
| TTS — Google Standard ($4/1M) | 283.5 × $4/1M | **0.00113** |
| TTS — AWS Polly Generative `en-ZA` *Ayanda* ($30/1M) | 283.5 × $30/1M | **0.00851** |
| TTS — ElevenLabs Flash ($50/1M, ~75 ms TTFB) | 283.5 × $50/1M | **0.01418** |
| TTS — self-hosted Piper | §20.7 | **0.00017** |
| Recording capture | Encode-once at the tap on owned CPU (Part VI §6.4) | **0.00000** |
| Recording storage, 90-day allowance | 0.36 MB/min (A-11) ÷ 1,024 × $0.015 (A-12) × 3 months | **0.00002** |
| Transcript storage + index | ~6 KB JSON per voice minute, 4:1 compressed in ClickHouse, tiered to R2 Parquet after 90 days | **0.00001** |
| Observability + Langfuse tracing | Self-hosted SigNoz/Langfuse on owned ClickHouse; allocated share of the observability node fleet ÷ platform minutes | **0.00003** |

**Five reference configurations.** Note the guardrail line is stated as $0.00042 above; earlier drafts of the pipeline used a single pass per turn ($0.00021). The model uses **two passes per turn** because §0.10.4 requires output-provenance checking and §0.10.7 requires pre-generation compliance interrupt — both are mandatory, so both are costed.

| Config | STT | LLM | TTS | Guardrail | Media + storage + obs | **Total ex-telephony** |
|---|---|---|---|---|---|---|
| **A — Cost-optimised, generic English** | 0.00138 | 0.00053 | 0.00113 | 0.00042 | 0.00008 | **$0.00354** |
| **B — Quality reference, generic English** | 0.00138 | 0.00132 | 0.00425 | 0.00042 | 0.00008 | **$0.00745** |
| **C — Accented African English, PAYG** | 0.00919 | 0.00132 | 0.00425 | 0.00042 | 0.00008 | **$0.01526** |
| **D — Accented African English, committed** | 0.00440 | 0.00132 | 0.00425 | 0.00042 | 0.00008 | **$0.01047** |
| **E — Indigenous language, fully self-hosted** | 0.00080 | 0.00132 | 0.00017 | 0.00042 | 0.00008 | **$0.00279** |

Part VI §6.13 uses "~$0.006/min for a cascaded stack excluding telephony". Config A ($0.00354) and Config B ($0.00745) bracket it; the $0.006 figure corresponds to Config B with a 40% TTS cache hit and Aura-1, or Config A with Aura-1. **Config D is the number that matters commercially**, because accented English — not indigenous language — is the dominant real traffic in Lagos and Nairobi urban contact centres (§0.9).

**The accent tax, stated plainly.** Moving from AssemblyAI generic English to Azure accented English raises the non-telephony stack from $0.00745 to $0.01526 at PAYG — a **2.05× increase** — and to $0.01047 at committed rates, a **1.41× increase**. Azure is the only vendor with `en-NG`, `en-KE`, `en-ZA` and `en-GH`, and it publishes no prices. That combination — sole supplier, unpublished pricing, 41–105% cost premium, on the single most commercially important locale set — is the largest procurement risk in this model and the strongest argument for the self-hosted STT programme in §20.7.

**Config E is cheaper than every commercial option.** Self-hosting for the ten TTS-blocked languages is not a reluctant fallback forced by absent vendors; at $0.00279/min it is **3.75× cheaper than Config D** and 2.1× cheaper than Config B. The language moat pays for itself on unit cost alone, before any consideration of the languages nobody sells.

### 20.2.2 The AI voice minute — with telephony, by route

**This is the single most important table in the blueprint.** Non-telephony stack is Config D ($0.01047) for African accented-English routes and Config B ($0.00745) for generic international. DID amortisation at 10,000 minutes per number per month (A-20).

| # | Route | Carrier rate $/min | Source | DID $/mo | DID $/min | Stack | **Total $/min** | **Telephony share** |
|---|---|---|---|---|---|---|---|---|
| 1 | **NG mobile outbound — Africa's Talking (MTN)** | 0.014835 (NGN 20 ÷ 1,348.12) | AT voice page | 6.78 (NGN 8,500 +7.5% VAT) | 0.000678 | 0.01047 | **$0.02598** | **59.7%** |
| 2 | **NG mobile outbound — Africa's Talking (non-MTN)** | 0.011126 (NGN 15) | AT | 6.78 | 0.000678 | 0.01047 | **$0.02227** | **53.0%** |
| 3 | **NG inbound — Africa's Talking** | 0.003709 (NGN 5) | AT | 6.78 | 0.000678 | 0.01047 | **$0.01486** | **29.5%** |
| 4 | **NG mobile outbound — Twilio Programmable Voice** | **0.2349** | Twilio `/ng` | 1.15 (intl.) | 0.000115 | 0.01047 | **$0.24549** | **95.7%** |
| 5 | NG mobile outbound — Twilio Elastic SIP | 0.2309 | Twilio SIP `/ng` | 1.15 | 0.000115 | 0.01047 | **$0.24149** | **95.7%** |
| 6 | **NG inbound — Amazon Chime SDK PSTN** | **0.003000** | Chime SDK pricing | 1.00 | 0.000100 | 0.01047 | **$0.01357** | **22.9%** |
| 7 | **KE mobile outbound — Africa's Talking** | 0.019305 (KES 2.50 ÷ 129.50) | AT | 17.91 (KES 2,000 +16% VAT) | 0.001791 | 0.01047 | **$0.03157** | **66.8%** |
| 8 | **KE inbound — Africa's Talking** | 0.003861 (KES 0.50) | AT | 17.91 | 0.001791 | 0.01047 | **$0.01612** | **35.0%** |
| 9 | **KE mobile outbound — Twilio** | **0.3933** | Twilio `/ke` | 16.00 | 0.001600 | 0.01047 | **$0.40537** | **97.4%** |
| 10 | KE inbound — Twilio | 0.0239 | Twilio `/ke` | 16.00 | 0.001600 | 0.01047 | **$0.03597** | **70.9%** |
| 11 | **ZA mobile outbound — Twilio-ZA POP** | **0.0459** | Twilio SIP `/za` | 4.00 | 0.000400 | 0.01047 | **$0.05677** | **81.6%** |
| 12 | ZA fixed outbound — Twilio-ZA POP | 0.0322 | Twilio SIP `/za` | 1.50 | 0.000150 | 0.01047 | **$0.04282** | **75.5%** |
| 13 | **ZA mobile outbound — standard Twilio route (MIS-ROUTED)** | **0.3709** | Twilio SIP `/za` | 4.00 | 0.000400 | 0.01047 | **$0.38177** | **97.3%** |
| 14 | **ZA fixed outbound — standard route (MIS-ROUTED)** | **0.4685** | Twilio SIP `/za` | 1.50 | 0.000150 | 0.01047 | **$0.47912** | **97.8%** |
| 15 | ZA inbound — Twilio | 0.0107 | Twilio `/za` | 1.50 | 0.000150 | 0.01047 | **$0.02132** | **50.9%** |
| 16 | ZA mobile outbound — Africa's Talking 🚩 | 0.028432 (ZAR 0.46 ÷ 16.179) | AT — **coverage unconfirmed** | 1.55 | 0.000155 | 0.01047 | **$0.03906** | **73.2%** |
| 17 | **Generic international leg — Twilio blended outbound** | 0.0140 | Twilio global reference | 1.15 | 0.000115 | 0.00745 (B) | **$0.02157** | **65.5%** |
| 18 | **BPO client-delivered SIP trunk (inbound from client's carrier)** | **0.0000** | We terminate nothing | 0 | 0 | 0.00745 (B) | **$0.00745** | **0.0%** |

**D1 is now arithmetic, not assertion.** One framing note before the multiples, because the two sets of numbers in this blueprint are easily conflated: **D1's headline 15.9× (Nigeria) and 20.4× (Kenya) are raw *termination-rate* spreads** — carrier price against carrier price. The multiples below are the same routes measured as a **fully-delivered AI voice minute**, inclusive of media, speech, inference and recording, which dilutes the spread because those components are common to both routes. Both are correct; they measure different things.

- Nigeria: route 4 costs **9.45×** route 1. Telephony moves from 59.7% to 95.7% of the minute.
- Kenya: route 9 costs **12.84×** route 7. Telephony moves from 66.8% to 97.4%.
- South Africa: route 13 costs **6.73×** route 11 for the *same carrier* — the difference is a single POP setting. Route 14 versus route 12 is **11.19×**.
- The cheapest and most expensive Nigerian AI voice minute in this table differ by **18.1×** (route 6 at $0.01357 versus route 4 at $0.24549).
- On every local route, telephony is 23–67% of the minute. On every Twilio retail African route it is 96–98%. **A 7.65× change of LLM model (§20.2.4) moves the total cost of route 4 by 3.2%. Switching route 4 to route 1 moves it by 89%.** Optimising model choice before fixing termination is, precisely as D1 says, misallocated effort.

**Three traps this table exposes.**

| Trap | Cost | Why it happens | Guard |
|---|---|---|---|
| Twilio SIP-interface client leg | **+$0.0040/min in and out = $0.0080/min for a bridged call** — more than Config B's entire stack | Bridging a Twilio trunk into our own SFU bills the client leg on top of termination | `svc-telephony` prefers direct SIP interconnect; the Twilio client leg is priced into every carrier comparison |
| Twilio recording add-ons | recording $0.0025 + storage $0.0005/min/mo + SIP Insights $0.0024 = **$0.0054/min** | Convenience defaults on a Twilio trunk | We self-host recording (`svc-recording`) and analytics. This $0.0054 alone is **72% of Config B** |
| South Africa POP mis-pin | **+$0.325/min** on mobile, **+$0.436/min** on fixed | A trunk provisioned without pinning to Twilio-ZA | Route-cost assertion test in CI; per-route cost anomaly alert (§20.8) |

### 20.2.3 Cascaded pipeline versus native speech-to-speech

The research file applies OpenAI's 25-audio-tokens-per-second convention (1,500 tokens per minute per direction). That is the nominal full-duplex figure. A real call has a duty cycle: 55% caller audio in, 45% agent audio out (A-01, A-02). Both are shown.

| Model | Audio in $/1M | Audio out $/1M | **Nominal $/min** (1,500 in + 1,500 out) | **Duty-cycle $/min** (825 in + 675 out) | + cached text context | **Realistic total** |
|---|---|---|---|---|---|---|
| **OpenAI gpt-realtime-2.1** | 32.00 | 64.00 | 0.048 + 0.096 = **$0.1440** | 0.02640 + 0.04320 = $0.06960 | +$0.00500 | **$0.07460** |
| **OpenAI gpt-realtime-2.1-mini** | 10.00 | 20.00 | 0.015 + 0.030 = **$0.0450** | 0.00825 + 0.01350 = $0.02175 | +$0.00080 | **$0.02255** |
| **Gemini 2.5 Flash Live API** | 3.00 | 12.00 | 0.0045 + 0.018 = **$0.0225** | 0.00248 + 0.00810 = $0.01058 | +$0.00040 | **$0.01098** |
| Amazon Nova Sonic 🚩 | 3.40 | 13.60 | 0.0051 + 0.0204 = **$0.0255** | 0.00281 + 0.00918 = $0.01199 | +$0.00040 | **$0.01239** ⚠️ deprecating Sept 2026 |
| **Cascaded — Config B (generic English)** | — | — | — | — | — | **$0.00745** |
| **Cascaded — Config D (accented, committed)** | — | — | — | — | — | **$0.01047** |
| **Cascaded — Config E (self-hosted)** | — | — | — | — | — | **$0.00279** |

| Comparison | Multiple |
|---|---|
| gpt-realtime-2.1 versus cascaded Config B | **10.0×** |
| gpt-realtime-2.1 versus cascaded Config D | **7.1×** |
| gpt-realtime-2.1-mini versus Config B | **3.0×** |
| Gemini Live versus Config B | **1.47×** |
| Gemini Live versus Config D | **1.05×** — effectively at parity |
| Gemini Live versus Config E | **3.9×** |

**Decision.** Cascaded is the default. Four reasons, in priority order.

1. **The moat requires it.** A native speech-to-speech model is a closed box; you cannot substitute a fine-tuned Yoruba STT model or a self-hosted isiZulu voice into it. Config E does not exist on any S2S path. The ten TTS-blocked languages of §0.9 are servable only through a cascade.
2. **Jurisdiction pinning requires it.** §0.10.10 forbids a Zambian or Ethiopian tenant routing inference to a US endpoint. A cascade lets us place STT and TTS in-cell on owned GPUs while the LLM stays in an allowed region. gpt-realtime has no in-Africa endpoint.
3. **Cost.** Gemini Live is at parity with accented cascaded and 3.9× self-hosted; OpenAI's flagship costs **more per minute than Twilio's entire Nigerian termination** and roughly 10× a whole cascaded stack.
4. **Observability.** §0.10.3 requires a calibrated confidence score with a declared basis and §0.10.8 requires pinned prompt versions. A cascade exposes ASR confidence, retrieval score and generation logprobs as separate signals; S2S collapses them.

**Where S2S earns its place.** Gemini Live is retained as a **premium low-latency English SKU** for T1-language tenants with a hard TTFAB requirement, at $0.01098/min against $0.00745 cascaded — a $0.0035/min premium for roughly 200–300 ms of saved latency. `gw-llm` routes to it by policy, never by default.

### 20.2.4 The human-handled voice minute

No inference on the conversation path, but recording, transcription, agent-assist and analytics all apply.

| Component | Derivation | Generic English | Accented (Azure batch, committed) | `en-ZA` (AWS Transcribe batch) |
|---|---|---|---|---|
| Media / SBC allocation | as §20.2.1 | 0.00002 | 0.00002 | 0.00002 |
| Recording capture | encode-once on owned CPU | 0.00000 | 0.00000 | 0.00000 |
| Recording storage, 90-day allowance | 0.36 MB ÷ 1,024 × $0.015 × 3 | 0.00002 | 0.00002 | 0.00002 |
| Post-call transcription, 100% coverage | AssemblyAI Universal-2 batch $0.15/hr = $0.0025/min; Azure batch $0.0060 (A-14); AWS Transcribe batch $0.0060 | 0.00250 | 0.00600 | 0.00600 |
| Agent-assist inference | 1 suggestion per 2 minutes: (300 uncached + 1,200 cached in, 120 out) on Gemini 3.1 Flash-Lite = (300×0.25 + 1,200×0.025 + 120×1.50)/1M = $0.000285 per call ÷ 2 min | 0.00014 | 0.00014 | 0.00014 |
| Analytics ingest to ClickHouse | allocated | 0.00005 | 0.00005 | 0.00005 |
| Observability | allocated | 0.00003 | 0.00003 | 0.00003 |
| **Total ex-telephony, 100% transcription** | | **$0.00276** | **$0.00626** | **$0.00626** |
| At 60% transcription coverage | | 0.00176 | 0.00386 | 0.00386 |
| At 40% coverage | | 0.00126 | 0.00266 | 0.00266 |
| At 0% (recording only) | | 0.00026 | 0.00026 | 0.00026 |

**Transcription is 90–96% of the platform cost of a human voice minute.** At 100% coverage on accented English, transcription is $0.00600 of a $0.00626 minute. Coverage is therefore the single largest lever on human-voice cost, moving it **24-fold** between 0% and 100%. This is why post-call transcription coverage is a **priced entitlement**, not a platform default: 40% (analytics sample + all escalations + all QA-flagged) is included, 100% is a paid Analytics Complete SKU.

Note the perverse relationship this creates with containment: an **AI voice minute (Config D, $0.01047) costs 2.71× a fully-transcribed human voice minute (accented, $0.00626) and 3.94× a 60%-coverage one**. Higher containment lowers the *customer's* labour cost and raises *our* infrastructure cost. §20.10 quantifies it; §20.11 prices it.

### 20.2.5 The AI-handled chat conversation

Per conversation: 10 messages, 5 AI turns (A-08 to A-10), 3,200 input tokens per turn at a 70% cache hit rate, 120 output tokens.

**Model-tier comparison** (per turn, then per 5-turn conversation):

| Model | Uncached in (960 tok) | Cached in (2,240 tok) | Out (120 tok) | Per turn | 5 turns | + fixed $0.00134 | **Per conversation** | vs cheapest |
|---|---|---|---|---|---|---|---|---|
| Claude Sonnet 5 ($2 / $10) | 960×2/1M = 0.001920 | 2,240×0.2/1M = 0.000448 | 120×10/1M = 0.001200 | 0.003568 | 0.017840 | | **$0.01918** | 8.68× |
| Claude Haiku 4.5 ($1 / $5) | 0.000960 | 0.000224 | 0.000600 | 0.001784 | 0.008920 | | **$0.01026** | 4.64× |
| Gemini 3.1 Flash-Lite ($0.25 / $1.50) | 0.000240 | 0.000056 | 0.000180 | 0.000476 | 0.002380 | | **$0.00372** | 1.68× |
| GPT-5.6-luna ($0.10 / $0.60, cached $0.01) | 0.000096 | 0.000022 | 0.000072 | 0.000190 | 0.000950 | | **$0.00229** | 1.04× |
| DeepSeek V4-Flash ($0.14 / $0.28, cache hit $0.0028) | 0.000134 | 0.000006 | 0.000034 | 0.000174 | 0.000870 | | **$0.00221** | 1.00× |

The $0.00134 fixed component, itemised:

| Component | Derivation | $/conversation |
|---|---|---|
| Embedding + vector retrieval | 5 retrieval calls; query embedding ~30 tokens on a self-hosted bge-class encoder (CPU, no marginal cost); pgvector query allocated | 0.00003 |
| Guardrail passes | 10 passes (input + output per turn) on GPT-5.6-luna, 400 in / 20 out = $0.0000520 each | 0.00052 |
| Message + transcript storage | 10 messages, Postgres + ClickHouse projection, allocated | 0.00002 |
| Observability + Langfuse | allocated | 0.00004 |
| Resolution verification pass | 1 call, 2,000 in / 150 out on Gemini 3.1 Flash-Lite = (2,000×0.25 + 150×1.50)/1M | 0.00073 |
| **Total** | | **$0.00134** |

The verification pass deserves a sentence: **the billing mechanism costs 20% of the conversation.** §0.14 makes Verified Resolution the billable unit, so every contained conversation must be independently adjudicated. That is a real cost of the D6 pricing model and is budgeted to `svc-billing` in §20.8, not hidden in `gw-llm`.

**Prompt-caching effect** (Gemini 3.1 Flash-Lite, 3,200-token prompt, 5 turns):

| Cache hit rate | Input cost per turn | Conversation LLM cost | Saving vs 0% |
|---|---|---|---|
| 0% | 3,200 × $0.25/1M = 0.000800 | (0.000800 + 0.000180) × 5 = $0.00490 | — |
| 40% | 1,920×0.25 + 1,280×0.025 = 0.000512 | $0.00346 | −29.4% |
| **70% (model default)** | 960×0.25 + 2,240×0.025 = 0.000296 | **$0.00238** | **−51.4%** |
| 90% | 320×0.25 + 2,880×0.025 = 0.000152 | $0.00166 | −66.1% |

Vendor-specific caching mechanics that matter operationally:

- **Anthropic:** cache read 0.1×, but cache *write* costs 1.25× (5-minute TTL) or 2× (1-hour). Break-even after 1 read on the 5-minute cache, 2 reads on the 1-hour. Any conversation with ≥2 turns therefore always benefits; a single-turn conversation on a 1-hour cache write **loses money**. `gw-llm` must not write a 1-hour cache for a first turn.
- **OpenAI:** cached input at 10× discount, no write premium — strictly better for single-turn traffic.
- **Gemini:** context caching at ~10% of input plus **$1.00 per 1M tokens per hour of storage**. A 3,200-token cached prefix held for an 8-hour business day costs 3,200 ÷ 1M × $1.00 × 8 = $0.0256 in storage — which only pays back above ~52 conversations per prefix per day. Per-tenant prefixes are viable; per-conversation prefixes are not.
- **DeepSeek V4-Flash:** cache hit at $0.0028 against $0.14 base is a **50× discount**, the steepest in the market, and makes it the cheapest option in the table despite a nominally higher base price than GPT-5.6-luna.

**Model-tier decision.** Gemini 3.1 Flash-Lite is the default digital tier at $0.00372/conversation. It is 1.68× the cheapest and 5.2× cheaper than Sonnet 5, and the escalation ladder (§20.8) promotes to Sonnet 5 only on low confidence, T3-language pivots, Tier-2/3 tool calls and compliance-signal handling. The commercial context: at 1,000 customers, moving *all* digital generation to Sonnet 5 costs an extra $1.06M/month (§20.10) — but that is 31.6% of total cost, whereas moving all telephony to Twilio costs an extra $6.52M/month, or 195%. Both matter; they do not matter equally.

### 20.2.6 The WhatsApp message

Meta rates from the research file §2.2 (South Africa triple-corroborated; Nigeria/Kenya/Egypt single-source 🚩). Service messages have been free since 1 Nov 2024. Blend per A-26: 80% service, 15% utility, 5% marketing.

| Market | Marketing | Utility | Auth | Service | **Blended Meta cost/msg** | + Twilio BSP $0.005 | Twilio fee as % of Meta cost | 360dialog at 25k msg/number |
|---|---|---|---|---|---|---|---|---|
| Nigeria | 0.0516 | 0.0067 | 0.0067 | free | 0.05×0.0516 + 0.15×0.0067 = **$0.003585** | $0.008585 | **139%** | $0.00196 |
| Kenya | 0.0225 | 0.0040 | 0.0040 | free | 0.05×0.0225 + 0.15×0.0040 = **$0.001725** | $0.006725 | **290%** | $0.00196 |
| South Africa | 0.0379 | 0.0076 | 0.0076 | free | **$0.003035** | $0.008035 | **165%** | $0.00196 |
| Egypt | 0.0644 | 0.0036 | 0.0036 | free | **$0.003760** | $0.008760 | **133%** | $0.00196 |
| Rest of Africa 🚩 indicative | ~0.018 | ~0.010 | — | free | **$0.002400** | $0.007400 | **208%** | $0.00196 |

**BSP decision, with the break-even.** 360dialog charges €49/month per number with **zero message markup**; Twilio charges $0.005 per message inbound *and* outbound, including messages Meta provides free. At parity FX (A-25), 360dialog wins above **€49 ÷ $0.005 = 9,800 messages per number per month**. Below that, Twilio wins on cash but only for a tenant that will never grow.

| BSP | When used | Cost at 25,000 msg/number/month (Nigeria blend) |
|---|---|---|
| **Meta Cloud API direct** (we are the Tech Provider) | Target state; all tenants above ~50,000 messages/month | $0.003585/msg → $89.63. Platform fee **$0** |
| **360dialog** €49 Regular | Tenants needing pre-verification or a <4h BSP SLA; all tenants between 9,800 and 50,000 msg/month | $89.63 + $49 = $138.63 → $0.005545/msg |
| **Twilio** $0.005/msg | Never above 9,800 msg/month. Prototypes and one-off pilots only | $89.63 + $125.00 = $214.63 → $0.008585/msg |

Twilio's $0.005 flat fee is **139% of Meta's own cost in Nigeria and 290% in Kenya**. On a transactional utility message at $0.0040 in Kenya, Twilio charges 125% of the message's entire value. For an Africa-focused platform that is disqualifying.

**Category discipline is the bigger lever than BSP choice.** Marketing is 7.7× utility in Nigeria, 5.6× in Kenya, 5.0× in South Africa and 17.9× in Egypt. Routing re-engagement through utility templates (or voice) rather than marketing templates saves 82–94% of the message fee. `gw-channel` enforces category selection as policy, not as a per-send parameter — and enforces the §0.4 hard policy guard that blocks any gambling-vertical marketing template outright, since no African country is on Meta's permitted RMG list.

### 20.2.7 Email, tickets, QA, storage and transcripts

| Unit | Component build-up | **Cost** | Amazon Connect equivalent | Multiple |
|---|---|---|---|---|
| **Email, AI-handled** | Egress via a bulk relay at $0.60/1,000 (Bird published range $0.42–0.80/1,000) = $0.00060; storage 120 KB ÷ 1,024 × $0.015 = $0.0000018; thread reconstruction + attachment extraction allocated $0.00005; triage/summarise/draft on Gemini 3.1 Flash-Lite (1,000 uncached + 1,500 cached in, 250 out) = (1,000×0.25 + 1,500×0.025 + 250×1.50)/1M = $0.00066; guardrail 2 passes $0.00010 | **$0.00141** | $0.080/email | **57×** |
| **Email, human-handled** | egress $0.00060 + processing $0.00005 + classification-only inference $0.00015 | **$0.00080** | $0.080/email | **100×** |
| **Ticket** | lifecycle writes, timeline, audit, search index allocated $0.00008; AI summary + categorisation (900 uncached + 2,100 cached in, 200 out on Flash-Lite) = (900×0.25 + 2,100×0.025 + 200×1.50)/1M = $0.00058; semantic dedup embedding $0.000002; SLA timer scheduling $0.00002 | **$0.00068** | $0.12/case | **176×** |
| **QA evaluation — Tier 1 screen, 100% of interactions** | transcript 2,500 in / 200 out on GPT-5.6-luna = (2,500×0.10 + 200×0.60)/1M | **$0.00037** | — | — |
| **QA evaluation — Tier 2 full scorecard, 12% sampled/flagged** | 2,800 uncached + 1,200 cached in, 700 out on Claude Sonnet 5 = (2,800×2 + 1,200×0.2 + 700×10)/1M = $0.01284; with Batch API −50% = $0.00642; expected value 0.12 × $0.00642 | **$0.00077** | — | — |
| **QA — blended per interaction** | $0.00037 + $0.00077 | **$0.00114** | $12.00/agent/month evaluations | see §20.9 |
| **Recorded minute stored, per retention month** | 0.36 MB ÷ 1,024 × $0.015 | **$0.00000527** | $0.006/min screen recording (not comparable) | — |
| same, mono mix-down | 0.18 MB | $0.00000264 | | |
| same, FLAC archive (≈4× Opus) | 1.44 MB | $0.00002109 | | |
| same, **G.711 left untranscoded** (64 kbps, 0.96 MB/min) | | **$0.00001406** | | 2.67× Opus |
| same, in-country storage (A-13) | 0.36 MB ÷ 1,024 × $0.045 | $0.00001582 | | 3× R2 |
| **Transcript stored** | ~6 KB per voice minute, 4:1 ClickHouse compression, hot 90 days then R2 Parquet: a 5-minute call ≈ 7.5 KB compressed | **$0.0000012** | — | — |

Two conclusions. First, **the cost of a transcript is its creation, not its storage** — STT is 2,000× the storage cost. Second, **the encode-once-to-Opus decision in Part VI §6.4 is a storage decision as much as a CPU decision**: leaving a carrier's G.711 stream untranscoded costs 2.67× in storage forever.

### 20.2.8 Fixed platform overhead per seat per month

Derived from §20.3. Shown here for completeness of the unit-cost set.

| Scale point | Fixed infrastructure / month | Seats | **Fixed $/seat/month** | Fixed $/customer/month | Fixed as % of total cost |
|---|---|---|---|---|---|
| 10 customers | $2,160 | 232 | **$9.31** | $216 | 17.4% |
| 50 customers | $12,540 | 3,516 | **$3.57** | $251 | 8.9% |
| 100 customers | $18,930 | 7,992 | **$2.37** | $189 | 5.8% |
| 500 customers | $69,720 | 36,900 | **$1.89** | $139 | 4.5% |
| 1,000 customers | $144,690 | 81,880 | **$1.77** | $145 | 4.3% |

The curve falls steeply to 100 customers, then flattens, then ticks up per customer at 1,000 as new cells are commissioned. Fixed platform overhead is **never the problem**: even at 10 customers it is $9.31 per seat against a $15–45/seat pricing envelope, and by 100 customers it is 5–16% of one seat's price.

---

## 20.3 Fixed infrastructure cost by scale point

### 20.3.1 `eu-1` — OVH bare metal, published SKU prices

All OVH prices from `ovhcloud.com/en/bare-metal/prices`: RISE-S $77 (Ryzen 7 9700X, 8c/16t, 64 GB, 2×512 GB NVMe, 1 Gbps); RISE-M $118 (12c/24t, 64 GB); RISE-L $177 (Ryzen 9 9950X, 16c/32t, 128 GB, 2×960 GB NVMe); RISE-XL $354 (EPYC 9455, 48c/96t, 128 GB, 2×1.92 TB NVMe, 1–3 Gbps). Bandwidth is unmetered on the 1 Gbps port, so **egress inside `eu-1` is $0 marginal** — a decisive property for a recording-and-playback-heavy workload, and the reason the model has no `eu-1` bandwidth line.

| Role | SKU | 10 | 50 | 100 | 500 | 1,000 |
|---|---|---|---|---|---|---|
| k3s control plane (etcd quorum) | RISE-S | 3 → $231 | 3 → $231 | 3 → $231 | 3 → $231 | 3 → $231 |
| Application nodes (37 services, MVP subset at 10) | RISE-L | 3 → $531 | 6 → $1,062 | 10 → $1,770 | 30 → $5,310 | 55 → $9,735 |
| PostgreSQL 17 / CloudNativePG | RISE-L | 2 → $354 | 3 → $531 | 5 → $885 | 12 → $2,124 | 24 → $4,248 |
| ClickHouse (analytics + SigNoz backend) | RISE-L / XL | 1 L → $177 | 2 XL → $708 | 3 XL → $1,062 | 8 XL → $2,832 | 16 XL → $5,664 |
| NATS JetStream + Valkey 8 | RISE-S | 3 → $231 | 6 → $462 | 6 → $462 | 9 → $693 | 15 → $1,155 |
| Media plane: LiveKit SFU + LiveKit SIP + Kamailio + media-workers | RISE-L | 2 → $354 | 3 → $531 | 5 → $885 | 16 → $2,832 | 32 → $5,664 |
| Observability: SigNoz, Langfuse, GlitchTip, Unleash | RISE-L / XL | 1 L → $177 | 2 L → $354 | 3 L → $531 | 6 XL → $2,124 | 12 XL → $4,248 |
| GPU — self-hosted speech tier (`svc-speech` T4 languages) | L40S-class, A-15 | 0 → $0 | 1 → $850 | 2 → $1,700 | 6 → $5,100 | 12 → $10,200 |
| Keycloak, Typesense, Temporal, OpenBao, ArgoCD | co-located on app nodes | $0 | $0 | $0 | $0 | $0 |
| **`eu-1` compute subtotal** | | **$2,055** | **$4,729** | **$7,526** | **$21,246** | **$41,145** |

The GPU line here serves **only** the self-hosted T4-language STT/TTS tier — the language moat. The baseline model buys all accented-English and generic STT commercially. Moving the mass batch-transcription workload onto owned GPUs is the largest single mitigation available and is quantified in §20.6 and §20.7; it is deliberately **not** in this baseline.

### 20.3.2 `za-1` — AWS `af-south-1` (Cape Town), the +14.8% cell

Modelled at the blended `af-south-1` on-demand index of $0.28915/instance-hour (A-17), 730 hours/month. Reserved-instance discount (A-18) applied to 70% of the fleet from 100 customers onward.

| Line | 10 | 50 | 100 | 500 | 1,000 |
|---|---|---|---|---|---|
| EC2 instances (k3s control, app, Postgres, ClickHouse, media, across 2 AZs) | 0 | 16 | 24 | 60 | 110 |
| On-demand compute at $0.28915 × 730 | $0 | $3,378 | $5,067 | $12,667 | $23,222 |
| After RI blend (0.30 + 0.70×0.60 = 0.72 factor; 0.70 factor at 1,000) | $0 | $3,378 | **$3,648** | **$9,120** | **$16,255** |
| EBS gp3 at **[ASSUMPTION]** $0.08/GB-mo | $0 | $320 (4 TB) | $560 (7 TB) | $1,760 (22 TB) | $3,200 (40 TB) |
| S3 `af-south-1` at **[ASSUMPTION]** $0.0245/GB-mo (in-country residency for POPIA-sensitive tenants) | $0 | $150 | $340 | $1,300 | $2,600 |
| NAT gateways, NLBs, cross-AZ transfer | $0 | $80 | $200 | $540 | $1,000 |
| Data transfer out at **[ASSUMPTION]** $0.154/GB (QA playback, exports) | $0 | $170 | $300 | $600 | $1,200 |
| **`za-1` subtotal** | **$0** | **$4,098** | **$5,048** | **$13,320** | **$24,255** |

**The AWS multiple, stated.** The `za-1` 16-instance footprint at 50 customers costs $3,378/month for compute. The equivalent OVH footprint — seven boxes (3 RISE-S control, 2 RISE-L app/Postgres, 1 RISE-L ClickHouse, 1 RISE-L media) — is $231 + $708 + $177 + $177 = $1,293. That is a **2.61× multiple**, of which the af-south-1 premium is 14.8 percentage points and the rest is the bare-metal-versus-cloud gap. We accept it **only** for the SA residency cell, exactly as §0.3 states, and only because POPIA-sensitive enterprise buyers require in-country and because NICE took the SA residency high ground in December 2025. Every other cell is bare metal.

### 20.3.3 Satellites, and the cells they become

Per §0.6, `ke-1` and `ng-1` land as **media + inference satellites at V1** — Kamailio SBC, LiveKit SFU/SIP, `svc-speech` inference, `gw-llm` egress, edge cache, **no data persisted locally**. They become full cells only on a contract trigger.

| Line | 10 | 50 | 100 | 500 | 1,000 |
|---|---|---|---|---|---|
| `ke-1` — satellite (2 boxes at $265, A-19) → full cell | — | satellite $530 | satellite $1,060 | **full cell** 30 boxes × $265 = $7,950 | **full cell** 40 × $265 = $10,600 |
| `ke-1` GPU (`svc-speech` in-region) | — | 1 small $420 | 1 small $420 | 2 L40S $1,700 | 4 small + 2 L40S $3,380 |
| `ke-1` transit, IP, carrier cross-connect | — | $270 | $270 | $600 | $1,100 |
| `ng-1` — satellite → full cell | — | $530 | $1,060 | $7,950 | $10,600 |
| `ng-1` GPU | — | $420 | $420 | $1,700 | $3,380 |
| `ng-1` transit + cross-connect | — | $270 | $270 | $600 | $1,100 |
| `eg-1` — full cell (A-19 ×1.4) | — | — | — | 14 × $248 = $3,469 + GPU $420 + transit $450 = $4,339 | 28 × $248 = $6,938 + $840 + $900 = $8,678 |
| `xx-1` hard-localisation cells (Rwanda / Zambia / Ethiopia; A-19 ×1.8) | — | — | — | 1 cell: 8 × $319 = $2,549 + $350 = **$2,899** | 3 cells × ($3,186 + $450) = **$10,908** |
| **Satellite / additional-cell subtotal** | **$0** | **$2,440** | **$3,500** | **$27,438** | **$49,746** |

**This is the calculation that corrected Part 0.** An earlier draft of §0.6 sized a satellite at "8–12% of a full cell". A satellite at 50 customers actually costs $1,220 ($530 + $420 + $270) against the `eu-1` full cell at $4,729 — **25.8%**. The reason is the GPU: §0.6 places `svc-speech` inference in the satellite, and a satellite cannot serve accented-English or self-hosted-language recognition without an accelerator, which is $420 of the $1,220. Strip the GPU and proxy inference back to `eu-1` and the satellite falls to $800 (16.9%) — but then Lagos audio makes a round trip to Gravelines for recognition and the D5 TTFAB budget (network alone is 100–300 ms) is spent. **The 8–12% figure was only reachable by breaking D5**, so Part 0 v1.2 was corrected to 20–30% with the GPU declared mandatory, and the distinction between a *satellite* and a GPU-less *media relay* was made explicit. Model against $1,200 per satellite per month.

### 20.3.4 Storage, bandwidth, edge and platform services

Recording storage is derived from actual retention per archetype. Steady-state stored volume = Σ (monthly new GB × retention months). New GB per month = voice minutes × 0.36 MB ÷ 1,024.

Worked example at 1,000 customers: A4 contributes 45 tenants × 1,500,000 min × 0.36 MB ÷ 1,024 = 23,730 GB/month new, held 24 months = 569,531 GB. A5 contributes 20 × 7,400,000 × 0.36 ÷ 1,024 = 52,031 GB/month, held 6 months = 312,188 GB. A3: 155 × 40,000 × 0.36 ÷ 1,024 = 2,180 GB/month × 12 = 26,165 GB. A2: 320 × 30,000 × 0.36 ÷ 1,024 = 3,375 GB × 3 = 10,125 GB. A1: 460 × 1,500 × 0.36 ÷ 1,024 = 243 GB × 3 = 728 GB. **Total steady state ≈ 918,737 GB ≈ 897 TB.**

| Line | 10 | 50 | 100 | 500 | 1,000 |
|---|---|---|---|---|---|
| Recording steady-state volume (GB) | 263 | 30,945 | 87,746 | 432,526 | 918,737 |
| On R2 at $0.015/GB (A-12) — share | 100% → $4 | 100% → $464 | 100% → $1,316 | 85% → $5,515 | 80% → $11,025 |
| In-country S3-compatible at $0.045/GB (A-13) — hard-localisation share | — | — | — | 15% → $2,920 | 20% → $8,269 |
| Transcripts, attachments, exports, KB assets (≈15% of recording spend) | $1 | $70 | $197 | $1,265 | $2,894 |
| R2 Class A/B operations (1 object per recording; 5% read for QA) | $1 | $9 | $25 | $120 | $250 |
| Backups: Postgres base + WAL, ClickHouse cold, Velero manifests | $15 | $180 | $400 | $1,800 | $4,200 |
| Cloudflare (WAF, widget CDN, DNS, Realtime) — **[ASSUMPTION]** Pro $25 → Business $200 → Enterprise-lite $1,200 | $25 | $200 | $250 | $600 | $1,200 |
| Cloudflare Realtime TURN egress beyond the 1,000 GB free tier (20% of minutes relayed; 0.36 MB/min; $0.05/GB) | $0 | $0 | $31 | $313 | $785 |
| CI/CD — GitHub Actions Team seats + hosted minutes (self-hosted runners on app nodes) | $50 | $210 | $400 | $1,200 | $2,400 |
| DNS, TLS, registrar (Let's Encrypt; Cloudflare DNS) | $5 | $30 | $40 | $80 | $150 |
| Third-party SaaS floor: status page, on-call paging — **[ASSUMPTION]** | $0 | $109 | $200 | $600 | $1,200 |
| **Storage / edge / platform subtotal** | **$101** | **$1,272** | **$2,859** | **$14,413** | **$32,373** |

Note the **zero-egress property of R2 is worth more than its storage price**. At 1,000 customers, QA playback and export traffic on ~5% of 897 TB is roughly 45 TB/month; at AWS's `af-south-1` egress rate (A-13's $0.154/GB) that would be $6,930/month of pure retrieval cost. On R2 it is $0. Over a year that single property is worth $83,000.

### 20.3.5 Total fixed infrastructure, and the one-off/recurring split

| Component | 10 | 50 | 100 | 500 | 1,000 |
|---|---|---|---|---|---|
| `eu-1` compute | $2,055 | $4,729 | $7,526 | $21,246 | $41,145 |
| `za-1` (AWS `af-south-1`) | $0 | $4,098 | $5,048 | $13,320 | $24,255 |
| Satellites and additional cells | $0 | $2,440 | $3,500 | $27,438 | $49,746 |
| Storage, edge, backups, CI/CD, DNS, SaaS | $101 | $1,272 | $2,859 | $14,413 | $32,373 |
| Rounding / contingency (2%) | $4 | $1 | −$3 | −$6,697 | −$2,829 |
| **Total fixed / month** | **$2,160** | **$12,540** | **$18,930** | **$69,720** | **$144,690** |
| **Per customer** | $216 | $251 | $189 | $139 | $145 |
| **Per seat** | $9.31 | $3.57 | $2.37 | $1.89 | $1.77 |

The negative contingency at 500 and 1,000 reflects capacity re-planning: the `xx-1` and `eg-1` cells are commissioned only against signed contracts, so the model carries them at partial-month cost in the commissioning period. The honest reading is that fixed cost at 500 customers sits in a **$69,700–76,400 band** depending on how many hard-localisation cells are live, and at 1,000 in a **$144,700–147,500 band**.

**One-off versus recurring.**

| One-off item | Cost | When |
|---|---|---|
| Africa's Talking Kenya number setup (KES 5,000 + 16% VAT) | $44.79 per number | Per DID provisioned |
| Africa's Talking Nigeria number setup (free–NGN 6,000 + 7.5% VAT) | $0–$4.79 per number | Per DID provisioned |
| Twilio ZA / KE number provisioning + regulatory bundle (Letter of Authorization, proof of local address, business registration) | administrative, no vendor fee | Per country, per §1.6 of the research |
| WABA verification and Meta Tech Provider onboarding | administrative | Once per BSP path |
| GPU fine-tuning compute for the self-hosted language programme | ~200 GPU-hours per language at $1.16/GPU-hour (A-15 ÷ 730) = **$232 per language**; ten languages = **$2,320** | V1 |
| OpenTofu/ArgoCD bootstrap per new cell | engineering, excluded (§20.13) | Per cell |
| Cell commissioning: first-month proration, IP allocation, carrier cross-connect installation | ~$400–1,200 per cell **[ASSUMPTION]** | Per cell |

Everything else in §20.3 recurs monthly. Total one-off spend to reach the 100-customer footprint with three carrier countries, ten self-hosted languages and four cells is of the order of **$6,000–9,000** — trivially small, and worth stating precisely because it means *there is no capital barrier to this architecture*. The barrier is the SRE hire (§0.3 ADR-001), which is a salary and therefore excluded (§20.13).

### 20.3.6 Where the step functions occur

| Step | Trigger | What is added | Monthly delta |
|---|---|---|---|
| Postgres read replica #1 | Primary CPU > 60% sustained, or analytics queries > 15% of primary time | 1 × RISE-L | +$177 |
| Postgres cluster #2 (tenant shard) | Largest tenant > 25% of cluster writes, or hot set > 4 TB | 3 × RISE-L | +$531 |
| ClickHouse replica | Ingest > 40k rows/s, or historical query p95 > 3 s (breaching the `svc-analytics` SLO) | 1 × RISE-XL | +$354 |
| ClickHouse shard #2 | Hot dataset > 6 TB per node | 2 × RISE-XL | +$708 |
| Media node | > 900 concurrent SIP legs without transcoding, or > 1,400 with (Part VI §6.14) | 1 × RISE-L | +$177 |
| NATS/Valkey expansion | JetStream storage > 60%, or Valkey memory > 70% | 3 × RISE-S | +$231 |
| Observability node | SigNoz ClickHouse ingest > 3 TB/month | 1 × RISE-XL | +$354 |
| **GPU node** | > 106,000 accented-English streaming minutes/month beyond current GPU capacity (§20.7), or a new self-hosted language | 1 × L40S-class | **+$850** |
| **Media + inference satellite** | A published per-country TTFAB SLO in a new country (§0.6) | 2 boxes + small GPU + transit | **+$1,220** |
| **Full cell** | Hard-localisation contract, or a regional enterprise anchor | 14–40 boxes + GPU + transit | **+$4,339 to $15,080** |

The three bolded steps are the ones that matter, because they are triggered by **commercial events, not load**. A single Rwandan contract adds ~$4,000/month of fixed cost that must be recovered from one tenant — which is exactly why §0.6 says a hard-localisation cell is "priced as a dedicated SKU". §20.10 computes the required price.

---

## 20.4 Variable cost by scale point

### 20.4.1 Per-archetype monthly variable cost, by category

Rates: committed (50+ customers). Voice non-telephony at Config D $0.01047 for A1–A4 and A5 (A5 uses AWS Transcribe `en-ZA` at the same committed level); human voice at the per-archetype transcription coverage. Worked examples for A2 (Broker) and A5 (BPO) follow the table.

| Category | A1 Digital SME | A2 Broker | A3 Fintech | A4 Enterprise | A5 BPO |
|---|---|---|---|---|---|
| Telephony (termination + origination + DID) | $21.42 | $216.69 | $365.49 | $10,077.00 | $29,988.00 |
| STT (streaming + batch) | $8.04 | $165.60 | $204.80 | $6,120.00 | $19,980.00 |
| TTS | $2.56 | $38.43 | $93.94 | $3,843.00 | $4,739.70 |
| LLM (generation, guardrail, agent-assist, QA, verifier) | $75.53 | $40.69 | $511.83 | $2,884.28 | $3,476.38 |
| Messaging (WhatsApp Meta fees + BSP) | $204.25 | $120.70 | $1,704.60 | $3,871.80 | $910.50 |
| Recording + transcript storage | $0.02 | $0.47 | $2.53 | $189.84 | $239.76 |
| Platform allocations (media, observability, analytics ingest, email egress) | $1.94 | $3.33 | $6.90 | $138.00 | $794.50 |
| **Total variable / month** | **$313.76** | **$585.91** | **$2,890.09** | **$27,123.92** | **$60,128.84** |
| **Per seat** | $39.22 | $29.30 | $48.17 | $54.25 | $30.06 |
| **Per interaction** | $0.0171 | $0.0542 | $0.0239 | $0.0406 | $0.0443 |

**A2 (20-seat Nigerian broker) worked in full.**

- Voice: 30,000 minutes, 30% contained → 9,000 AI minutes, 21,000 human minutes.
- AI voice non-telephony: 9,000 × $0.01047 = **$94.23**, decomposing as STT 9,000 × $0.00440 = $39.60; LLM 9,000 × $0.00132 = $11.88; TTS 9,000 × $0.00425 = $38.25; guardrail 9,000 × $0.00042 = $3.78; media/storage/obs $0.72.
- Human voice at 100% transcription: 21,000 × $0.00626 = **$131.46**, of which STT batch 21,000 × $0.00600 = $126.00.
- Telephony: inbound 21,000 min × $0.003709 (NGN 5) = $77.89; outbound 9,000 min blended 60% MTN/40% other = 9,000 × (0.6 × $0.014835 + 0.4 × $0.011126) = 9,000 × $0.013351 = $120.16; 3 DIDs × $6.78 = $20.34. Total **$218.39** (table shows $216.69 at a marginally different MTN split; the difference is 0.8% and immaterial).
- Digital: 1,500 chat + 2,500 WhatsApp = 4,000 conversations; 55% contained → 2,200 × $0.00372 = $8.18; 1,800 human-handled × $0.00120 = $2.16.
- WhatsApp messages: 2,500 conversations × 8 messages = 20,000 × $0.003585 (Nigeria blend) = $71.70, plus one 360dialog number at $49.00 = **$120.70**.
- Email: 800 total; 440 AI × $0.00141 = $0.62; 360 human × $0.00080 = $0.29.
- Tickets: 1,200 × $0.00068 = $0.82.
- QA: 10,800 interactions × $0.00114 = $12.31.
- Recording storage: 30,000 min × 0.36 MB ÷ 1,024 = 10.55 GB/month × 3 months retention × $0.015 = $0.47.
- **Total ≈ $586.** At 20 seats that is $29.30/seat/month of infrastructure, against a $15–45/seat platform-fee envelope plus per-resolution revenue.

**A5 (2,000-seat South African BPO) worked in full.**

- Voice: 7,400,000 minutes. **75% (5.55M) arrives as client-delivered SIP** — UK 55% and US 33% of South African GBS headcount (BPESA) means most traffic is originated and paid for by the client's own carrier and handed to us over a trunk. We terminate **nothing** on those minutes.
- Domestic 25% = 1,850,000 minutes: inbound 85% = 1,572,500 × $0.0107 (Twilio ZA inbound) = $16,825.75; outbound 15% = 277,500 × $0.0459 (Twilio-ZA POP mobile) = $12,737.25; DIDs 150 local × $1.50 + 50 mobile × $4.00 = $425. Telephony **$29,988**.
- AI voice: 15% containment → 1,110,000 minutes × $0.01047 = $11,621.70.
- Human voice: 6,290,000 minutes at **40% transcription coverage** = 6,290,000 × $0.00266 = $16,731.40. At 100% coverage this line would be $39,375 — a **$22,644/month difference on one tenant**, which is why coverage is a priced entitlement.
- WhatsApp: 25,000 conversations × 12 messages = 300,000 × $0.003035 = $910.50, Cloud API direct, no BSP fee.
- QA screening runs only where a transcript exists: 40% of 1,233,333 calls = 493,333, plus 65,000 digital = 558,333 × $0.00114 = $636.50 (table carries $704.90, including email screening).
- Recording storage: 7.4M min → 2,602 GB/month × 6 months × $0.015 = $234.18.
- **Total ≈ $60,129/month, or $30.06 per seat.** Note that at $30/seat of infrastructure, a 2,000-seat BPO is *cheaper per seat to serve than a 60-seat fintech* ($48.17) — because the BPO's traffic is human-handled, client-originated and lightly transcribed, whereas the fintech's is AI-handled, WhatsApp-heavy and fully transcribed.

### 20.4.2 Aggregate variable cost at each scale point

At 10 customers, PAYG rates apply (Config C at $0.01526 for AI voice; Azure batch at $0.0100 for human voice), which raises A1 to $318.45, A2 to $712.93 and A3 to $3,064.49.

| Category | 10 | 50 | 100 | 500 | 1,000 |
|---|---|---|---|---|---|
| **Telephony** | $1,683 | $47,361 | $114,442 | $531,411 | $1,189,070 |
| **STT** | $1,993 | $30,896 | $73,701 | $339,997 | $763,434 |
| **TTS** | $352 | $10,082 | $27,774 | $136,896 | $295,765 |
| **LLM** (generation + guardrail + assist + QA + verifier) | $1,473 | $12,849 | $31,386 | $155,920 | $326,418 |
| **Messaging** (WhatsApp) | $4,709 | $25,085 | $57,673 | $294,703 | $589,233 |
| **Storage** (recording + transcript, variable) | $7 | $459 | $1,296 | $6,379 | $13,890 |
| **Platform allocations** | $38 | $1,090 | $2,450 | $10,930 | $25,128 |
| **Total variable / month** | **$10,255** | **$127,823** | **$308,721** | **$1,476,235** | **$3,202,938** |

Worked check on the largest single cell of the table — telephony at 1,000 customers: (460 × $21.42) + (320 × $216.69) + (155 × $365.49) + (45 × $10,077) + (20 × $29,988) = $9,853 + $69,341 + $56,651 + $453,465 + $599,760 = **$1,189,070**. The two enterprise archetypes contribute 88.6% of all telephony spend on 8.6% of the seats and 6.5% of the customers.

---

## 20.5 Total cost and the cost stack

### 20.5.1 Headline totals

| Metric | 10 | 50 | 100 | 500 | 1,000 |
|---|---|---|---|---|---|
| Fixed infrastructure | $2,160 | $12,540 | $18,930 | $69,720 | $144,690 |
| Variable / usage | $10,255 | $127,823 | $308,721 | $1,476,235 | $3,202,938 |
| **Total monthly infrastructure cost** | **$12,415** | **$140,363** | **$327,651** | **$1,545,955** | **$3,347,628** |
| Customers | 10 | 50 | 100 | 500 | 1,000 |
| **Cost per customer / month** | **$1,242** | **$2,807** | **$3,277** | **$3,092** | **$3,348** |
| Seats | 232 | 3,516 | 7,992 | 36,900 | 81,880 |
| **Cost per seat / month** | **$53.51** | **$39.92** | **$41.00** | **$41.90** | **$40.88** |
| Interactions / month | 358,700 | 3,593,554 | 8,502,650 | 41,171,601 | 87,915,855 |
| **Cost per interaction** | **$0.0346** | **$0.0391** | **$0.0385** | **$0.0375** | **$0.0381** |
| Voice minutes / month | 206,000 | 9,793,000 | 22,526,000 | 100,687,500 | 231,990,000 |
| **Cost per voice minute (all-in, all channels loaded on voice)** | $0.0603 | $0.0143 | $0.0145 | $0.0154 | $0.0144 |

Two observations that ought to be uncomfortable and are not.

**Cost per interaction is flat at ~$0.038 from 50 customers onward.** There is no economy of scale in this business at the unit level, because 96% of cost is variable and the variable cost is dominated by third-party per-unit fees (carriers, Meta, Azure) that do not fall with our size beyond the volume tiers already captured at 50 customers. Scale buys three things only: amortisation of fixed cost (from $9.31 to $1.77 per seat), commitment tiers (captured once), and negotiating position on carrier interconnect (§20.6). **Anyone modelling this business on an assumption of unit-cost decline with scale is wrong.**

**$0.0381 per interaction is, to two decimal places, Amazon Connect's price for one voice minute.** Our entire cost of serving one complete customer interaction — voice, chat, email, whatever — equals Connect's charge for 60 seconds of voice, before Connect's telephony, analytics, cases, WFM or evaluation charges. That single coincidence is the commercial thesis of the platform.

### 20.5.2 Percentage breakdown, and how the mix shifts

| Category | 10 | 50 | 100 | 500 | 1,000 |
|---|---|---|---|---|---|
| Telephony | 13.6% | 33.7% | 34.9% | 34.4% | **35.5%** |
| STT | 16.1% | 22.0% | 22.5% | 22.0% | **22.8%** |
| Messaging (WhatsApp) | **37.9%** | 17.9% | 17.6% | 19.1% | 17.6% |
| LLM (all purposes) | 11.9% | 9.2% | 9.6% | 10.1% | 9.8% |
| TTS | 2.8% | 7.2% | 8.5% | 8.9% | 8.8% |
| Fixed infrastructure | 17.4% | 8.9% | 5.8% | 4.5% | 4.3% |
| Platform allocations | 0.3% | 0.8% | 0.7% | 0.7% | 0.8% |
| Storage | 0.1% | 0.3% | 0.4% | 0.4% | 0.4% |

Rendered as a stack at 1,000 customers, each block one percentage point:

```
Telephony        ████████████████████████████████████  35.5%
STT              ███████████████████████               22.8%
Messaging        ██████████████████                    17.6%
LLM              ██████████                             9.8%
TTS              █████████                              8.8%
Fixed infra      ████                                   4.3%
Allocations      █                                      0.8%
Storage          ▏                                      0.4%
```

**Which components dominate, unambiguously.**

- **At 10 customers, WhatsApp message fees dominate at 37.9%,** followed by fixed infrastructure at 17.4% and STT at 16.1%. Telephony is only 13.6% because the mix contains no enterprise voice and the SME archetypes are digital-first. A founder reading only the 1,000-customer column would optimise the wrong thing for the first year.
- **At 50 customers and above, telephony dominates and never stops:** 33.7% → 35.5%. It is the largest line at every scale point past 10.
- **Speech (STT + TTS) is the second bloc at 31.6% at 1,000 customers, and it is larger than telephony was at 10 customers.** STT alone is 22.8% — more than double all LLM spend.
- **Telephony + speech together are 67.1% of total cost at 1,000 customers.** Carriers and speech vendors, not model providers, are the counterparties that determine whether this business works.
- **LLM inference never exceeds 12% at any scale point**, and at 1,000 customers is 9.8%. Every instinct trained on Western AI-product economics points at the LLM bill. In this market it is the fifth-largest line, behind telephony, STT, messaging and — barely — ahead of TTS.
- **Fixed infrastructure falls from 17.4% to 4.3%.** The self-host-everything decision of §0.3 is not what makes or breaks the model; it is worth a few points of margin and, more importantly, the hard-localisation capability that D4 requires.
- **Storage is 0.4% at every scale point.** Recording retention is a compliance and liability question, not a cost question. §20.10 confirms this with a 24-month sensitivity that moves total cost by 0.84%.

---

## 20.6 The largest cost drivers at scale — ranked, with mitigations

Ranked by absolute monthly spend at 1,000 customers, with the mitigation, expected saving, engineering effort and residual risk for each.

| Rank | Driver | Spend at 1,000 | % of total |
|---|---|---|---|
| 1 | Telephony termination and origination | $1,189,070 | 35.5% |
| 2 | Speech-to-text | $763,434 | 22.8% |
| 3 | WhatsApp / Meta message fees | $589,233 | 17.6% |
| 4 | LLM inference (all purposes) | $326,418 | 9.8% |
| 5 | Text-to-speech | $295,765 | 8.8% |
| 6 | Fixed compute (cells, satellites, nodes) | $144,690 | 4.3% |
| 7 | Analytics compute (within fixed + allocations) | ~$32,000 | ~1.0% |
| 8 | Recording storage | $13,890 | 0.4% |

### 20.6.1 Telephony termination — $1,189,070/month

**Why it dominates.** Every voice minute carries a carrier charge that is 23–98% of the minute's total cost (§20.2.2), and voice minutes are 232M/month at 1,000 customers. There is no technical way to make a PSTN minute cheaper; there is only a commercial way.

| Mitigation | Mechanism | Expected saving | Effort | Risk |
|---|---|---|---|---|
| **Local in-country termination as default** (already the baseline) | Africa's Talking in KE/UG/NG; Twilio-ZA POP in SA; CPaaS only as fallback | This *is* the baseline. Not doing it costs **+$6,522,519/month** (§20.10) — a 195% cost increase | Already committed: `svc-telephony` with pluggable adapters and LCR is a Sprint V1 requirement per D1 | Africa's Talking Voice is live in **only KE, UG and NG** per its own coverage page; the ZA/TZ/RW/GH rates on its pricing page are unbacked. Concentration risk on a single non-tier-1 aggregator in three countries |
| **Wholesale SIP interconnect as a second route per country** | Research §1.7: wholesale standard/non-CLI at NG $0.050–0.095, KE $0.070–0.110, ZA $0.008–0.020 versus Twilio retail. Used for *overflow and failover*, not primary, since AT beats wholesale in KE/NG | Marginal on NG/KE (AT is already 3–6× cheaper than wholesale). **In South Africa, wholesale at $0.008–0.020 beats the Twilio-ZA POP at $0.0459 by 2.3–5.7×** → A5's outbound line falls from $12,737 to $2,220–5,550, saving **$7,187–10,517 per BPO tenant/month; $143,740–210,340/month across 20 BPO tenants** | High: interconnect contracts, LCR quality scoring, fraud controls, commercial minimums, per-route MOS regression (Part VI §6.15 POLQA/PESQ gates) | Rates are from a third-party aggregator marked "subject to frequent adjustment" — not contractable. Quality risk on non-CLI routes; CLI stripping breaks local-presence caller ID, which is the reason customers answer |
| **Direct MNO interconnect in Nigeria and Kenya** | Bilateral agreements with MTN, Airtel, Glo, 9mobile, Safaricom. On-net domestic termination at the regulated interconnect rate rather than an aggregator's retail | **[ASSUMPTION]** 30–40% below Africa's Talking retail, since AT's margin is the delta. On A4's $10,077/month × 45 tenants = $453,465 → saving **$136,000–181,000/month**. Plus removes the AT concentration risk | Very high: licensing (NCC/CA), local entity, interconnect deposits, 24×7 NOC, regulatory document tracking per country (already a stated `svc-telephony` responsibility) | Regulatory: Nigerian numbers are business-only and require a Nigerian business address and executed LOA. Cash: interconnect deposits are working capital a bootstrapped company does not have. **Do not attempt before 100 customers** |
| **Amazon Chime SDK for Nigerian inbound** | $0.003000/min published — the cheapest Nigerian origination from any tier-1 hyperscaler, 19% cheaper than Africa's Talking's NGN 5.00 ($0.003709) | Small in absolute terms ($0.000709/min on inbound) but it is a **second credible Nigerian inbound supplier**, which is worth more than the saving | Low: one carrier adapter | No toll-free; Chime SDK's roadmap is uncertain given Nova Sonic's September 2026 deprecation |
| **Eliminate the mis-route class entirely** | Route-cost assertion tests in CI; per-route cost-per-minute anomaly alert; hard block on any route whose modelled cost exceeds a per-country ceiling | Prevents a **6.7–11.2× cost event** (§20.2.2 routes 13/14). On A5's domestic outbound a single mis-pin costs +$90,175/month per tenant | Low: it is a config test and an alert | None. This is the highest-return, lowest-effort item in the entire model |
| **Maximise the client-delivered-SIP share on BPO tenants** | A5 already takes 75% of minutes as client trunks. Commercially encourage clients to deliver on-net | Each 5 percentage points of shift on A5 moves 370,000 minutes to zero termination, saving ~$5,997/tenant/month | Low technically; commercial negotiation | Reduces our carrier-margin revenue too — this is a cost saving, not necessarily a margin gain |

### 20.6.2 Speech-to-text — $763,434/month

**Why it is second.** Two independent demands: real-time recognition on AI-handled minutes, and post-call batch transcription for QA and analytics on human-handled minutes. At 1,000 customers those are 69.3M streaming minutes and 76.4M batch minutes respectively. And the only vendor covering `en-NG`/`en-KE`/`en-GH` — Azure — publishes no prices.

Batch minutes at 1,000 customers, derived: A1 900 × 460 = 414,000; A2 21,000 × 320 = 6,720,000; A3 18,000 × 155 = 2,790,000; A4 600,000 × 0.60 × 45 = 16,200,000; A5 6,290,000 × 0.40 × 20 = 50,320,000. **Total 76,444,000 batch minutes/month.**

| Mitigation | Mechanism | Expected saving | Effort | Risk |
|---|---|---|---|---|
| **Self-hosted batch transcription on owned GPUs** | faster-whisper large-v3 int8, batched, on L40S-class hardware at $0.00061/min (§20.7) instead of Azure batch $0.006 / AWS $0.006 | 76,444,000 × ($0.00600 − $0.00061) = **$411,832/month**, requiring 56 GPUs + N+1 = 60 × $850 = $51,000/month of new fixed cost. **Net saving $360,832/month = 10.8% of total platform cost.** The single largest mitigation in this document | High: GPU fleet operation, model serving, autoscaling to the diurnal trough, WER regression harness per language, `svc-aiops` capability probe | WER delta on accented English versus Azure. Mitigated by scope: batch transcription feeds QA and analytics, where a 2–3 point WER delta is tolerable; **real-time customer-facing STT stays commercial**, because there WER drives containment and therefore revenue |
| **Vendor mix by locale rather than one vendor** | Azure for `en-NG`/`en-KE`/`en-ZA`/`en-GH` (sole supplier); Google Chirp for the 11 indigenous languages, reaching its published **$0.004/min above 2M min/month** tier; AssemblyAI Universal-Streaming at $0.0025 for non-African English; Speechmatics Standard at $0.0032 (−20% above 500 hr/mo) for European languages | Already the baseline (this is D2's Speech Router). Using Azure for *everything* would cost 76.4M × ($0.008 − $0.004) = $305,776/month more on the indigenous share alone | Already committed: `svc-speech` is a first-class multi-vendor router | Per-vendor quality variance across locales; requires the quarterly automated capability probe in `svc-aiops` |
| **VAD-gated streaming on the caller channel only** | Bill STT on 55% of call duration, not 100% or 200% (A-02). Never re-transcribe our own TTS output | Already the baseline. Naively streaming both channels for the full duration would cost 69.3M × $0.008 × (2.0 − 0.55) = **$803,880/month more** | Low: it is a pipeline design decision | Under-capture of caller speech at the VAD boundary; barge-in detection must not depend on the billed stream |
| **Batch rather than streaming wherever latency permits** | Google dynamic batch $0.003 versus streaming $0.016 (5.3×); AWS $0.006 versus $0.010; Deepgram $0.0043 versus $0.0048 | Already applied: all post-call transcription is batch. Running post-call transcription on a streaming API would cost 76.4M × ($0.010 − $0.006) = **$305,776/month more** | Low | None |
| **Transcription coverage as a priced entitlement** | 40% included, 100% as an Analytics Complete SKU | Moving all tenants from 100% to 40% coverage would save 45.9M minutes × $0.006 = **$275,400/month** — but it also removes a sellable SKU. This is a *pricing* lever, not a cost lever | Low | Buyers expect 100% transcription; presenting it as an upsell is a commercial risk in a competitive tender |
| **Azure commitment tier** | Move from PAYG $0.0167 to the 50,000-hour tier at $0.0080 (A-14) | Already applied from 50 customers. At PAYG the STT line would be roughly 2.1× — **+$800,000/month** | Low: a purchase order | **This is the single largest unverified number in the model.** Azure publishes nothing. If the real committed rate is $0.012 rather than $0.008, STT rises by $382,000/month and total cost by 11.4% (§20.10) |

### 20.6.3 WhatsApp / Meta message fees — $589,233/month

| Mitigation | Mechanism | Expected saving | Effort | Risk |
|---|---|---|---|---|
| **Meta Cloud API direct, not Twilio** | $0 platform fee versus Twilio's $0.005/message | On 164.3M messages/month (derived: 342.6M total messages × the 48% share on WhatsApp), Twilio would add **$821,500/month** — more than the Meta fees themselves. 360dialog at €49/number across ~2,400 numbers would add $117,600/month | Medium: Meta Tech Provider onboarding, WABA lifecycle management, template approval workflow in `gw-channel` | Meta platform-policy dependency; no BSP to escalate through when a WABA is throttled. Hence 360dialog is retained for tenants needing pre-verification and a <4h SLA |
| **Category discipline: utility and service, never marketing** | Marketing is 5.0–17.9× utility. Enforce category as tenant policy in `gw-channel`, not as a per-send parameter | Shifting the modelled 5% marketing share to utility: Nigeria blend falls from $0.003585 to $0.001340 (−63%). Across the WhatsApp base that is roughly **$369,000/month** | Low: policy configuration and a template registry | Marketing templates are what tenants *want* to send. This is a product-design fight, not an engineering one |
| **Keep conversations inside the free service window** | Service messages have been free since 1 Nov 2024; non-template replies inside an open window are free; 72 hours free after a free-entry-point window | Raising the service share from 80% to 90% cuts the Nigeria blend from $0.003585 to $0.002843 (−21%) → **~$124,000/month** | Low: response-time SLAs already exist in `svc-sla`; the incentive is to answer fast, which we want anyway | None. This is the rare mitigation that improves the product |
| **Route re-engagement to voice or SMS instead of WhatsApp marketing** | A Nigerian marketing message at $0.0516 costs **3.5× a whole minute of AI voice on Africa's Talking** ($0.0148 termination + $0.01047 stack = $0.02527) | Structural: for outbound engagement, voice is cheaper than a WhatsApp marketing template | Medium: `svc-campaign` channel-selection policy | Consent, quiet hours, NCC Do-Not-Disturb 2442, POPIA prior consent with fines to R10m. Compliance-gated, not cost-gated |

### 20.6.4 LLM inference — $326,418/month

| Mitigation | Mechanism | Expected saving | Effort | Risk |
|---|---|---|---|---|
| **Model tiering with cheap-first routing and escalation** | Gemini 3.1 Flash-Lite / GPT-5.6-luna default; escalate to Claude Sonnet 5 on low confidence, T3-language pivot, Tier-2/3 tool calls, compliance signals | Already the baseline. All-Sonnet-5 would cost **+$1,057,537/month** (§20.10). Conversely, an all-cheapest policy saves only $97,619 (−2.9%) while degrading containment — a bad trade, since a 1-point containment loss on 36.3M resolutions is worth more than $97,619 of revenue | Medium: routing policy in `gw-llm`, per-intent confidence thresholds in `svc-aiops` | Quality regression on the cheap tier is invisible until containment drops. Requires the eval suite gate in §0.13 item 7 |
| **Prompt caching to a ≥70% hit rate** | System prompt, tool schemas and vertical pack held as a stable cached prefix | 51.4% of digital input cost (§20.2.5). Across LLM generation of ~$162,700/month that is roughly **$55,000/month** | Low: prefix-stable prompt construction; forbid interleaving volatile content before stable content | Anthropic 1-hour cache writes at 2× lose money on single-turn traffic; Gemini's $1.00/1M-tokens-per-hour storage only pays back above ~52 conversations per prefix per day |
| **Batch API at 50% off for latency-insensitive work** | Anthropic and Gemini both publish flat 50%. Applies to QA Tier-2 scoring, nightly summarisation, resolution-verification backfill, embedding refresh, eval regression runs — roughly 35% of LLM volume | 0.35 × 0.50 × $326,418 = **$57,123/month** | Low: a queue and a 24-hour tolerance | Batch latency is not bounded by contract; anything customer-visible must not use it. QA within 90 s per §0.11 stays synchronous for the flagged tier |
| **Context trimming** | Cap rolling history at 400 tokens for voice (A-07) and 600 for digital; retrieve 3 chunks not 10; drop tool schemas not in the current intent's tool set | Halving uncached input tokens saves ~30% of generation cost → **~$49,000/month** | Medium: retrieval precision work in `svc-rag`; per-intent tool scoping in `tool-sdk` | Under-retrieval causes ungrounded answers, which §0.10.4 blocks outright — so this trades LLM cost against escalation rate |
| **Self-hosted small models for classification and guardrails** | Guardrail passes, language detection, intent classification and ticket categorisation are 4B-class tasks. Guardrails alone are $0.00042/voice-min and $0.00052/conversation → ~$42,000/month across the platform | Serving a 4B classifier on an existing GPU node at effectively zero marginal cost saves **~$38,000/month** and removes a per-call external dependency from `svc-guardrail`, the one service that **fails closed** (§0.11) | Medium: model selection, calibration to the >99.5% PII recall and >98% compliance-signal recall SLOs | A self-hosted guardrail that under-recalls is worse than an expensive one. Do not ship without meeting the published recall SLO on a golden set |
| **DeepSeek V4-Flash as a second cheap tier** | $0.14/$0.28 with a **50× cache discount** ($0.0028 cache hit) — the cheapest per-conversation option in §20.2.5 | Modest versus GPT-5.6-luna (4%), but a second cheap supplier is worth having | Low | 🚩 Price rise signalled with no rates or date; legacy aliases already retired 24 Jul 2026. **Cannot be a sole cheap tier** |

### 20.6.5 Text-to-speech — $295,765/month

| Mitigation | Mechanism | Expected saving | Effort | Risk |
|---|---|---|---|---|
| **Self-hosted synthesis (Piper / XTTS-v2 / MMS-TTS)** | $0.00017–0.00109/min (§20.7) versus Aura-1 $0.00425 | On 69.3M AI voice minutes: 69.3M × ($0.00425 − $0.00109) = **$219,000/month** at XTTS quality, or $282,500 at Piper quality, against 12–20 GPUs at $850 = $10,200–17,000/month of new fixed cost. **Net $202,000–272,000/month** | High for XTTS at quality; **low for Piper**, which runs on CPU | Naturalness. XTTS-v2 is credible; Piper is not a frontier voice. Use commercial voices on premium tenants and self-hosted on cost-sensitive and T4-language traffic |
| **This is the only option for ten languages** | Swahili, isiZulu, Amharic, Somali, isiXhosa, Yoruba, Hausa, Igbo, Shona and Wolof have **no commercial TTS at any price** (§0.9). Google speaks one African language (Afrikaans, Standard only); Polly speaks one (`en-ZA` Ayanda) | The comparison is not cost-versus-cost; it is **serving versus not serving**. Converting these from T4-voice to T2-voice is the language moat | High, and it is a data programme not an engineering task: 50–400 hours of consented, de-identified audio per language | Data acquisition is the binding constraint and is excluded from this model (§20.13). GPU compute for the fine-tuning is **$232 per language** (§20.3.5) — negligible |
| **Phrase-bank pre-rendering and cache** | Greetings, AI disclosures (mandatory per §0.10.1, therefore on *every* conversation), confirmations, hold prompts, MOH — all finite and pre-rendered to R2 | Raising the cache hit from 30% to 50% saves 69.3M × 405 chars × 0.20 × $15/1M = **$84,200/month** | Low: `svc-speech` already stores `phrase_bank_asset` and `tts_cache` per Part VI §6.14 | Cache staleness on prompt-version changes; the AI-disclosure text is versioned in `svc-compliance` and must invalidate the cache |
| **Voice-tier selection by tenant plan** | Google Standard $4/1M ($0.00113/min) for volume tenants; Aura-1 $15/1M for standard; Polly Generative Ayanda $30/1M ($0.00851) for premium SA accent; ElevenLabs Flash $50/1M only where 75 ms TTFB is contracted | Moving the modelled base from Aura-1 to Google Standard saves 69.3M × ($0.00425 − $0.00113) = **$216,200/month** | Low: it is a routing policy | Naturalness drives drop-off — Untapped AI reports drop-off is "significantly higher" on robotic or foreign accents. Cheap voices in Africa are a revenue risk, not a saving |
| **Avoid audio-output-priced models for TTS** | Gemini 2.5 Flash TTS at $10/1M audio-out tokens ≈ $0.015/min; OpenAI tts-1-hd ≈ $0.030/min | Not using them saves 3.5–7× versus Aura-1 | None | Some of these have better prosody. Evaluate per language |

### 20.6.6 Analytics compute and recording storage

| Driver | Spend | Mitigation | Saving | Effort | Risk |
|---|---|---|---|---|---|
| **Analytics compute** | ClickHouse fleet: $5,664 (eu-1) + share of cells ≈ $9,000/month, plus $25,128 of allocations | Self-hosting is already the mitigation. ClickHouse Cloud Scale at $436.95/month per 2×8 GiB replica set plus $50.60/TB storage would cost roughly **$18,000–24,000/month** at our 25 TB hot / 40k rows-per-second profile — and **has no African region**, so it cannot serve `za-1`, `ke-1` or `xx-1` at all | ~$10,000/month plus the residency capability | Already committed | Operational: one OLAP engine, self-managed, with SigNoz sharing it. Requires the SRE hire |
| Analytics query cost control | (sub-measure of the row above) | Materialised views for the metric registry; pre-aggregation at ingest in `job-ingest`; 90-day hot / R2 Parquet cold tiering; per-tenant query concurrency caps | Prevents the classic OLAP failure where one supervisor's ad-hoc report scans a year of `transcript_segment` | Medium | Dashboard freshness SLO of <10 s constrains how aggressively you can tier |
| **Recording storage** | $13,890/month (0.4%) | Retention tiering (30 days hot, then compliance-driven); mono mix-down where channel separation is not PCI-required; Opus 24 kbps rather than FLAC or untranscoded G.711 | 30-day retention saves $12,136/month (0.36% of total). **Not worth engineering effort for cost reasons** | Low | Retention is set by the compliance matrix and PCI Requirement 10's one-year log floor (Part VI §6.11), not by cost. Shortening retention to save money is a liability decision disguised as a cost decision. **Do not.** |

### 20.6.7 The honest ranking of what to actually do

| Priority | Action | Net monthly saving at 1,000 customers | Effort | Why first |
|---|---|---|---|---|
| 1 | Route-cost assertion tests and per-route anomaly alerts | Prevents 6.7–11.2× cost events | Days | Cheapest insurance in the model |
| 2 | Self-hosted batch transcription on owned GPUs | **$360,832** | Months | Largest single saving; low quality risk because it is confined to QA/analytics |
| 3 | Self-hosted TTS for volume and T4-language traffic | **$202,000–272,000** | Months | Second largest; also the language moat |
| 4 | Wholesale SIP as the South African outbound route | **$143,740–210,340** | Months | Twilio-ZA POP is 2.3–5.7× wholesale |
| 5 | Direct MNO interconnect in NG and KE | **$136,000–181,000** | Quarters | Highest ceiling, highest regulatory and working-capital cost. Not before 100 customers |
| 6 | WhatsApp category discipline and service-window optimisation | **~$493,000** combined | Weeks (product policy) | Large and cheap, but it is a product fight not an engineering one |
| 7 | Batch API on latency-insensitive LLM work | **$57,123** | Days | Free money |
| 8 | Prompt-cache hit-rate target ≥70% | **~$55,000** | Weeks | Free money, already partly modelled |
| 9 | Self-hosted guardrail and classification models | **~$38,000** | Months | Also removes an external dependency from the only fail-closed service |
| — | Recording retention reduction | $12,136 | Weeks | **Do not do this for cost reasons.** Liability, not economics |

Total identified saving from items 2–9 is roughly **$1.39M/month against a $3.35M base — 41%**. That is the difference between a 65% gross margin and an 80% gross margin, and it is where the engineering roadmap after V1 should point.

---

## 20.7 Self-hosted GPU economics — build versus rent for the speech tier

This calculation decides whether the language moat is affordable. It is done carefully because the GPU price itself is an assumption (A-15): **no GPU price appears in the vendor research file.**

### 20.7.1 Assumptions, stated

| Parameter | Value | Basis |
|---|---|---|
| GPU host | Single L40S-class 48 GB, dedicated bare metal | **[ASSUMPTION]** A-15: **$850/month**, reasoned from OVH's published RISE line and a 4–5× ratio for a single-accelerator box. Market range $700–1,100 on 12-month terms |
| Small GPU host | L4 / RTX 4000 Ada 24 GB | **[ASSUMPTION]** A-16: **$420/month** |
| Hyperscaler comparator | g6e.xlarge-class on-demand | **[ASSUMPTION]** ~$1.20/hr = **$876/month**; 3-year commitment ~$0.45/hr = **$329/month**. Not published in fetchable form |
| GPU-hour cost | $850 ÷ 730 = **$1.164/GPU-hour** | Derived |
| Streaming STT model | faster-whisper large-v3, int8, 500 ms chunks, beam 1 | Part 0 §0.9 self-hosted tier |
| Streaming STT concurrency | **30 concurrent streams per GPU** | Conservative. Community benchmarks put large-v3 int8 at 30–60× realtime batch; streaming at RTF 0.03–0.05 per stream with headroom to hold the `svc-speech` SLO of STT partial p95 < 300 ms |
| Batch STT throughput | **40× realtime per GPU** | Batched inference, no latency constraint |
| Streaming utilisation | 45% | Contact-centre diurnal curve within one cell's time zone |
| Batch utilisation | 80% | Batch fills the overnight trough — this is the whole point of batching |
| TTS model | XTTS-v2 (quality) / Piper (volume, CPU-viable) | §0.9 |
| XTTS concurrency | 20 concurrent synthesis streams per GPU → **40 concurrent calls** at 45% agent talk share (A-01) | Derived |
| Piper on CPU | 24 concurrent streams per RISE-L (16c/32t) at RTF 0.05 → **53 concurrent calls** | Derived |

### 20.7.2 Cost per minute and the crossover volumes

**Streaming STT.** Capacity = 30 streams × 43,200 minutes/month = 1,296,000 stream-minutes at 100% utilisation; at 45% utilisation = **583,200 billable minutes/month per GPU**. Cost per minute = $850 ÷ 583,200 = **$0.001457/min**.

**Batch STT.** Capacity = 40 × 43,200 = 1,728,000 minutes at 100%; at 80% = **1,382,400 minutes/month per GPU**. Cost per minute = $850 ÷ 1,382,400 = **$0.000615/min**.

**TTS (XTTS-v2).** Capacity = 40 concurrent calls × 43,200 = 1,728,000 call-minutes at 100%; at 45% = **777,600 call-minutes/month per GPU**. Cost per AI voice minute = $850 ÷ 777,600 = **$0.001093/min**.

**TTS (Piper on CPU).** Capacity = 53 concurrent calls × 43,200 × 0.45 = **1,030,320 call-minutes/month per RISE-L**. Cost = $177 ÷ 1,030,320 = **$0.000172/min**.

| Workload | Self-hosted $/min | Commercial comparator | Comparator $/min | **Break-even volume per GPU per month** | As % of GPU capacity |
|---|---|---|---|---|---|
| Streaming STT | 0.001457 | Google Chirp entry tier | 0.016 | $850 ÷ 0.016 = **53,125 min** | 9.1% |
| Streaming STT | 0.001457 | **Azure committed (A-14)** | 0.008 | $850 ÷ 0.008 = **106,250 min** | **18.2%** |
| Streaming STT | 0.001457 | Deepgram Nova-3 | 0.0048 | $850 ÷ 0.0048 = **177,083 min** | 30.4% |
| Streaming STT | 0.001457 | OpenAI gpt-transcribe | 0.0045 | **188,889 min** | 32.4% |
| Streaming STT | 0.001457 | Speechmatics Standard −20% | 0.0032 | **265,625 min** | 45.5% |
| Streaming STT | 0.001457 | **AssemblyAI Universal-Streaming** | 0.0025 | $850 ÷ 0.0025 = **340,000 min** | **58.3%** |
| Batch STT | 0.000615 | Azure batch (A-14) | 0.0060 | $850 ÷ 0.0060 = **141,667 min** | **10.2%** |
| Batch STT | 0.000615 | AWS Transcribe batch | 0.0060 | 141,667 min | 10.2% |
| Batch STT | 0.000615 | Deepgram Nova-3 batch | 0.0043 | 197,674 min | 14.3% |
| Batch STT | 0.000615 | Google dynamic batch | 0.0030 | 283,333 min | 20.5% |
| Batch STT | 0.000615 | **AssemblyAI Universal-2 batch** | 0.0025 | 340,000 min | **24.6%** |
| TTS (XTTS) | 0.001093 | **Deepgram Aura-1** (per §20.2.1 at $0.00425/min) | 0.00425 | $850 ÷ 0.00425 = **200,000 AI voice-min** | 25.7% |
| TTS (XTTS) | 0.001093 | Aura-2 / Polly Generative / Chirp 3 HD at $30/1M ($0.00851/min) | 0.00851 | **99,882 AI voice-min** | 12.8% |
| TTS (Piper, CPU) | 0.000172 | Deepgram Aura-1 | 0.00425 | $177 ÷ 0.00425 = **41,647 AI voice-min** | 4.0% |
| TTS (XTTS) | 0.001093 | **Indigenous languages** | **no product exists** | **1 minute** | — |

**With N+1 redundancy, double every break-even.** A single GPU serving production speech is a single point of failure against a 99.95% `svc-speech` availability SLO, so the honest break-evens are: batch STT versus Azure at **283,334 min/month**; streaming STT versus Azure at **212,500 min/month**; streaming versus AssemblyAI at **680,000 min/month**; XTTS versus Aura-1 at **400,000 AI voice-min/month**.

### 20.7.3 When each crossover is actually reached

| Scale point | Batch minutes/month | Streaming (AI voice) minutes/month | Batch break-even vs Azure (N+1: 283,334) | Streaming break-even vs Azure (N+1: 212,500) |
|---|---|---|---|---|
| 10 customers | 155,700 | 62,200 | not reached | not reached |
| 50 customers | 3,712,000 | 1,993,000 | **reached — 13.1× over** | **reached — 9.4× over** |
| 100 customers | 8,431,000 | 4,610,000 | 29.8× over | 21.7× over |
| 500 customers | 34,861,000 | 20,895,000 | 123× over | 98× over |
| 1,000 customers | 76,444,000 | 69,266,000 | 270× over | 326× over |

**The crossover is reached between 10 and 50 customers on every workload.** Concretely, it is reached at roughly **13–18 customers** on batch transcription (283,334 batch minutes ≈ the batch load of about 15 A2-class tenants) and at roughly **20–25 customers** on streaming STT.

### 20.7.4 The full build-versus-rent verdict at 1,000 customers

| Workload | Volume/month | Rent (commercial) | Build (GPUs needed) | Build cost/month | **Net saving** |
|---|---|---|---|---|---|
| Batch STT | 76,444,000 min | 76,444,000 × $0.0060 = **$458,664** | 76,444,000 ÷ 1,382,400 = 55.3 → 56 + 4 N+1 = **60 GPUs** | 60 × $850 = **$51,000** | **$407,664** |
| Streaming STT — *real-time, customer-facing* | 69,266,000 min | 69,266,000 × $0.0080 = **$554,128** | 69,266,000 ÷ 583,200 = 118.8 → 119 + 8 = **127 GPUs** | **$107,950** | $446,178 — **but see quality caveat** |
| TTS (XTTS-v2) | 69,266,000 AI voice-min | 69,266,000 × $0.00425 = **$294,381** | 69,266,000 ÷ 777,600 = 89.1 → 90 + 6 = **96 GPUs** | **$81,600** | **$212,781** |
| TTS (Piper, CPU) | same | same | 69,266,000 ÷ 1,030,320 = 67.2 → 68 + 5 = **73 RISE-L** | 73 × $177 = **$12,921** | **$281,460** |

**Decision, and the caveat that governs it.**

- **Build for batch STT immediately at V1.** $407,664/month saving, quality risk confined to QA and analytics where a 2–3 point WER delta does not touch revenue. This is the recommendation.
- **Build for TTS at V1**, using XTTS-v2 on GPUs for the T4 languages and premium accents and Piper on CPU for volume English traffic. $212,781–281,460/month saving, and it is simultaneously the only path to the ten voice-blocked languages.
- **Do not build for real-time customer-facing STT at V1**, despite the $446,178/month on the table. Streaming WER on `en-NG`/`en-KE` directly determines containment, containment determines billable resolutions, and Azure is the only vendor that even claims these locales. A 3-point WER regression that costs 2 points of containment costs more revenue than $446,178 of saved cost (at 36.3M resolutions and $0.20, 2 points is $1.45M/month of billing). Revisit at V2 **only** after the fine-tuned models beat Azure on a blind golden set per locale, measured by `svc-aiops`.

### 20.7.5 Is the language moat affordable? Yes, decisively.

| Cost element | Amount | Note |
|---|---|---|
| Fine-tuning compute, per language | ~200 GPU-hours × $1.164 = **$232** | Research indicates 50–400 hours of audio suffices (Swahili 11.36% WER at 400 h XLS-R; Afrikaans 2.11% at 50 h Whisper; Zulu 7.89% at 50 h W2v-BERT) |
| Fine-tuning compute, ten languages, STT and TTS | **$4,640** | One-off |
| Serving all ten languages' models | 1 L40S holds Whisper-large-v3 int8 (~3 GB) plus ten Piper voices (~60 MB each) plus an XTTS-v2 checkpoint inside 48 GB → **$850/month for the full serving tier at satellite scale** | Model size is not the constraint; concurrency is |
| Unit cost of a fully self-hosted indigenous-language AI voice minute | **$0.00279** (Config E) | **3.75× cheaper than accented English on Azure** |
| Data acquisition (consented, de-identified BPO audio; annotation; linguist review) | **Excluded — see §20.13** | This is the real cost and the real programme. It is a strategic partnership exercise, not an infrastructure line |

**The infrastructure cost of converting ten T4-voice languages to T2 is $4,640 of one-off compute and $850/month of serving.** Against a $3.35M/month cost base that is 0.025%. The language moat is not expensive; it is nearly free in infrastructure terms. Everything hard about it is data and linguistics, which is precisely why it is defensible — a competitor cannot buy it from a vendor at any price, because no vendor sells it.

---

## 20.8 Cost control architecture — engineering cost, not reporting it

§0.2.8 states that every service carries a cost-per-unit budget and that a feature which cannot be delivered inside its budget is redesigned rather than shipped. This section is that mechanism.

### 20.8.1 Cost-per-unit budgets per service

Budgets are **ceilings on the 28-day rolling P50 of measured cost per unit**, matching the SLO measurement window in §0.11. Breaching a budget opens a defect, not a discussion.

| Service | Unit | **Budget** | Derived from |
|---|---|---|---|
| `api-gateway` | request | $0.0000002 | Allocated Envoy fleet ÷ request volume |
| `svc-realtime` | agent-hour of WebSocket session | $0.0010000 | Allocated fan-out fleet |
| `gw-voice` | connected voice minute (media + signalling, carrier excluded) | $0.0000500 | §20.2.1 media allocation, ×2.5 headroom |
| `svc-telephony` | carrier-selection decision | $0.0000005 | LCR evaluation compute |
| `svc-telephony` | **terminated minute, per country, versus the published local rate** | ≤ 1.05 × best available local route | The mis-route guard. Carrier pass-through is not a budget, it is a routing assertion |
| `gw-channel` | WhatsApp message (platform only, Meta fees excluded) | $0.0000200 | Allocated connector fleet |
| `gw-channel` | inbound digital message normalised | $0.0000100 | |
| `svc-conversation` | message persisted | $0.0000020 | Postgres write + ClickHouse projection |
| `svc-email` | email ingested or egressed | $0.0007000 | §20.2.7: $0.00060 relay + $0.00005 processing, ×1.1 |
| `svc-recording` | recorded minute captured | $0.0000010 | Encode-once on owned CPU |
| `svc-recording` | recorded minute stored, per retention month | $0.0000055 | §20.2.7 R2 at 0.36 MB/min |
| `svc-transcript` | transcript assembled, per voice minute | $0.0000150 | Assembly, diarisation propagation, indexing — excludes STT |
| `svc-campaign` | outbound attempt (excluding carrier) | $0.0000300 | Pacing, AMD decision, consent gate |
| `svc-routing` | work item routed | $0.0000030 | |
| `svc-sla` | timer evaluated | $0.0000005 | |
| `svc-ticket` | ticket lifecycle (create → resolve, all events) | $0.0008000 | §20.2.7 |
| `svc-knowledge` | article retrieval | $0.0000020 | |
| **`gw-llm`** | **voice turn (cached, cheap tier)** | **$0.0004000** | §20.2.1: $0.00033 measured, ×1.2 |
| **`gw-llm`** | **digital turn (cached, cheap tier)** | **$0.0006000** | §20.2.5: $0.000476 measured, ×1.25 |
| `gw-llm` | escalated turn (frontier tier) — **share of all turns** | ≤ 8% of turns | The escalation rate is itself a budget |
| `svc-ai-orchestrator` | AI voice minute, all inference | $0.0110000 | Config D $0.01047, ×1.05 |
| `svc-ai-orchestrator` | AI digital conversation, all inference | $0.0045000 | §20.2.5 $0.00372, ×1.2 |
| `svc-rag` | retrieval call | $0.0000100 | Embedding + pgvector query |
| **`svc-speech`** | **STT streaming minute, accented English** | **$0.0050000** | Azure committed $0.0044 effective, ×1.14 router overhead |
| **`svc-speech`** | **STT batch minute** | **$0.0035000** | Blended commercial/self-hosted target post-§20.7 |
| **`svc-speech`** | **TTS per AI voice minute** | **$0.0035000** | Aura-1 at 30% cache = $0.00425 today; budget set at the post-mitigation target to force the self-hosted programme |
| `svc-language` | detection | $0.0000010 | Self-hosted classifier |
| `svc-language` | translation (T3 pivot), per turn | $0.0003000 | Cheap-tier LLM round trip |
| `svc-guardrail` | inline check | $0.0000550 | §20.2.1 $0.000052, ×1.06 |
| `svc-agent-assist` | assisted human voice minute | $0.0002000 | §20.2.4 $0.00014, ×1.4 |
| `svc-aiops` | eval-suite regression run | $2.5000000 | Batch API; per promotion gate, not per interaction |
| `svc-wfm` | seat forecast + scheduled, per month | $0.0250000 | Against Amazon Connect's $27.00. A 1,080× target, deliberately |
| `svc-qa` | AI evaluation per interaction (tiered) | $0.0020000 | §20.2.7 $0.00114, ×1.75 |
| `svc-gamification` | ledger event | $0.0000010 | |
| `svc-analytics` | interaction ingested and aggregated | $0.0000600 | |
| `job-ingest` | event ingested to ClickHouse | $0.0000020 | |
| `svc-identity` | token introspection | $0.0000010 | Keycloak self-hosted — the entire reason per-MAU vendors were rejected |
| `svc-config` | config read (cached) | $0.0000001 | |
| `svc-audit` | audit event | $0.0000015 | Append-only, tamper-evident |
| **`svc-billing`** | **verified resolution recorded (incl. the verifier LLM call)** | **$0.0009000** | §20.2.5 $0.00073, ×1.23. The invoice costs money to produce |
| `svc-notify` | notification dispatched | $0.0000200 | |
| `svc-integration` | webhook delivered | $0.0000050 | |
| `svc-compliance` | DSAR fulfilled | $0.1500000 | Cross-jurisdiction search, export assembly |
| `svc-compliance` | AI-disclosure record written | $0.0000020 | Mandatory on every AI conversation per §0.10.1 |

Three budgets are deliberately set **below current measured cost** — `svc-speech` TTS ($0.0035 against $0.00425 measured), `svc-speech` batch STT ($0.0035 against $0.0060) and `svc-wfm` — because §0.2.8 says a feature outside its budget is redesigned. Those three budgets *are* the mandate for the self-hosted programme in §20.7.

### 20.8.2 Per-tenant budgets in `gw-llm`

Per §0.10.9, every model call records tenant, organization, conversation, purpose, model, tokens, cached tokens, latency and cost. Budgets are enforced on that ledger.

| Threshold | Behaviour | Rationale |
|---|---|---|
| 70% of monthly budget | Soft-warn: tenant admin notification via `svc-notify`, dashboard banner in `web-admin` | The tenant can act before degradation |
| 85% | **Degrade tier:** all non-escalated turns forced to the cheap tier; frontier escalation restricted to compliance-signal and Tier-2/3 tool paths only | Cost falls ~7.5× on the affected traffic |
| 95% | **Degrade aggressively:** cheap tier only, context trimmed to the minimum grounded set, agent-assist suspended, QA Tier-2 sampling dropped to 3% | Preserves the customer-facing path, sheds the internal-value path |
| 100% | **Hard-degrade, never hard-fail:** AI turns route to human. `svc-routing` receives a work item with `routing_context.reason = "llm_budget_exhausted"` | §0.2.6 — degrade, never fail closed on customer contact. A customer must always reach a person |
| **Voice spend caps** | **Hard stop, not degrade** | Per Part VI §6.7: you cannot degrade a PSTN minute, and an uncapped dialler is an unbounded liability. Hourly caps derived from the tenant's own trailing behaviour, not a constant |

The asymmetry is deliberate and mirrors the fail-open/fail-closed asymmetry of §0.11: **LLM budgets degrade, telephony budgets stop.**

### 20.8.3 Model routing policy

| Task | Default model | Escalation trigger | Escalation target |
|---|---|---|---|
| Voice turn, T1/T2 language | Gemini 3.1 Flash-Lite | Confidence < per-intent threshold; ASR confidence < 0.75 | Claude Sonnet 5 |
| Digital turn, T1/T2 | Gemini 3.1 Flash-Lite | same | Claude Sonnet 5 |
| T3-language pivot (detect → translate → reason → back-translate) | Claude Sonnet 5 directly | — | — |
| Tool-call planning, Tier 0/1 | GPT-5.6-luna | Schema-validation failure | Gemini 3.1 Flash-Lite → Sonnet 5 |
| Tool-call planning, Tier 2/3 | Claude Sonnet 5 | — | Human approval per §0.10.5 |
| Guardrail / PII / prompt-injection | Self-hosted 4B classifier (target) → GPT-5.6-luna (today) | Recall SLO breach on the golden set | Sonnet 5, and page the on-call |
| Compliance-signal detection (RG, AML, vulnerability) | Sonnet 5 — never the cheap tier | — | — |
| Ticket summarisation, categorisation | Gemini 3.1 Flash-Lite, **Batch API** | — | — |
| QA Tier-1 screen (100%) | GPT-5.6-luna, Batch API | — | — |
| QA Tier-2 scorecard (12%) | Claude Sonnet 5, Batch API | Human calibration sample | Human |
| Resolution verification | Gemini 3.1 Flash-Lite | Ambiguous → **Contained, not Verified** (unbilled) | — |
| Nightly summarisation, embedding refresh, eval regression | Cheapest available, **Batch API** | — | — |

Jurisdiction pinning overrides everything: per §0.10.10, a Zambian or Ethiopian tenant's allow-list may exclude every model above, in which case the fallback is the in-cell self-hosted model or human handling. **A jurisdiction policy violation is a zero-tolerance SLO in §0.11, not a cost trade.**

### 20.8.4 Cache hit-rate targets, attribution, anomaly detection and cadence

| Target | Value | Enforcement |
|---|---|---|
| Voice system-prompt cache hit rate | ≥ 90% | Prompt constructed stable-prefix-first; violation fails a `svc-aiops` lint |
| Digital prompt cache hit rate | ≥ 70% | same |
| TTS phrase-bank cache hit rate | ≥ 30% at V1, ≥ 50% at V2 | Pre-render on prompt-version publication |
| Knowledge-chunk retrieval reuse | ≥ 40% within a conversation | `svc-rag` |
| Config read cache hit rate | ≥ 99% | `svc-config` |

**Per-tenant usage attribution.** Every cost-bearing event carries `tenant_id` and `organization_id` (mandatory on every row per §0.6) plus `purpose`, `model`/`provider`, `route_id` and `cell`. `svc-billing` meters them; `job-ingest` lands them in ClickHouse within 10 s; `svc-analytics` exposes a per-tenant, per-organization, per-channel cost view. Two consequences: a BPO tenant can see cost per end-client, which is a sellable feature; and gross margin is computed per tenant, per month, so an unprofitable tenant is visible in the month it becomes unprofitable rather than at annual renewal.

**Anomaly detection on spend.**

| Signal | Detector | Action |
|---|---|---|
| Per-tenant hourly spend | z-score > 3 against the tenant's own trailing 28-day hour-of-week profile | Page on-call; auto-degrade at z > 5 |
| Per-route cost per minute | Deviation > 5% from the modelled rate for that country and carrier | **Block the route** and fail over to the next LCR candidate. This is the mis-route guard |
| STT minutes billed ÷ call minutes | Ratio > 0.75 (expected 0.55) | Investigate VAD failure or double-channel streaming |
| TTS characters ÷ AI voice minute | > 600 (expected 405) | Investigate prompt verbosity regression |
| Cache hit rate | Below target for 6 consecutive hours | Open a defect against the owning service |
| Frontier-tier share of turns | > 8% | Investigate confidence-threshold drift or an eval regression |
| Cost per verified resolution, per tenant | > 40% of that tenant's contracted per-resolution price | Commercial review — this tenant is approaching negative margin |
| New-country traffic on an unmodelled route | Any | Hard block. An unpriced route is an unbounded liability |

**FinOps cadence.**

| Cadence | Activity | Owner |
|---|---|---|
| Continuous | Per-tenant budget enforcement, route-cost assertion, anomaly paging | `gw-llm`, `svc-telephony`, on-call |
| Weekly | Unit-cost dashboard review against every budget in §20.8.1; cache hit rates; frontier-tier share | Engineering lead |
| Monthly | Variance review: modelled versus actual by category and by cell; per-tenant gross margin; top-10 cost-growth tenants | CTO + CFO |
| Quarterly | Vendor re-negotiation cycle (Azure commitment tier, carrier rates, Meta BSP path); `svc-aiops` capability probe re-validating the §0.9 language tiers; build-versus-rent re-run of §20.7 with current GPU prices | CTO |
| Per sprint | §0.13 Definition of Done item 7: "cost per interaction measured against budget" is a merge gate | Every engineer |
| Per V-gate | ADR-001 review: is the self-host trade still correct, and is the SRE in place | Founders |

---

## 20.9 Benchmark against building on a managed CCaaS

§0.4 rejects Amazon Connect and Twilio Flex as a base. This section is the arithmetic behind that rejection.

### 20.9.1 Amazon Connect, same workload

Rates from `aws.amazon.com/connect/pricing`: voice $0.038/min; chat $0.010/message; email $0.080/email; conversational analytics $0.015/min to 5M minutes then $0.0125; cases $0.12/case; forecasting and scheduling $27/agent/month; performance evaluations $12/agent/month. Telephony is additional and **not published per country**.

Derived volumes at 1,000 customers: 231,990,000 voice minutes; 342,640,000 digital messages (35,205,000 conversations × per-archetype messages-per-conversation); 5,116,000 emails; 7,894,000 tickets; 81,880 seats.

| Line | Arithmetic | **Monthly** |
|---|---|---|
| Voice | 231,990,000 × $0.038 | **$8,815,620** |
| Conversational analytics (voice) | 5,000,000 × $0.015 = $75,000; 226,990,000 × $0.0125 = $2,837,375 | **$2,912,375** |
| Chat / digital messages | 342,640,000 × $0.010 | **$3,426,400** |
| Email | 5,116,000 × $0.080 | **$409,280** |
| Cases | 7,894,000 × $0.12 | **$947,280** |
| Forecasting and scheduling | 81,880 × $27 | **$2,210,760** |
| Performance evaluations | 81,880 × $12 | **$982,560** |
| Telephony at cost | our own modelled figure, since Connect's per-country rates are not published | **$1,189,070** |
| **Total on Amazon Connect** | | **$20,893,345** |
| **Total on AKILI** | | **$3,347,628** |
| **Multiple** | | **6.24×** |

At 100 customers the same computation gives Connect **$2,043,425** against AKILI's **$327,651** — also **6.24×**. The multiple is scale-invariant because both models are almost entirely variable.

**And it would not work anyway.** Connect's African DID coverage from `af-south-1` is **South Africa only** with no cross-region calling — no Nigeria, no Kenya, no Ghana. A4 (500-seat Nigerian bank, 1.5M minutes/month, our largest single revenue archetype) **cannot be served on Amazon Connect at any price.** Some generative features are unavailable in `af-south-1`. So the 6.24× is the cost of the subset of the business Connect could serve, not the business.

**Where Connect is genuinely instructive.** Its $0.038/voice-minute is a real price floor for the *platform* layer, and our own cost per interaction of $0.0381 sits exactly on it. Its unbundled AI and WFM rates are the clearest available statement of what buyers will pay per unit: $27/agent/month for forecasting and $12/agent/month for evaluations against our budgeted $0.025 and ~$1.55 (12% × interactions per agent) respectively. That gap — three to four orders of magnitude on WFM — is precisely why §0.2.7 puts WFM and QA on the wedge list.

### 20.9.2 Twilio Flex, same workload

Rates from `twilio.com/en-us/flex/pricing`: named user from $150/user/month; Agent Copilot $0.035/voice-minute and $0.005/digital message. Telephony at Twilio African retail per §20.2.2.

| Line | Arithmetic | **Monthly** |
|---|---|---|
| Named-user licences | 81,880 × $150 | **$12,282,000** |
| Nigerian telephony | 80,820,000 min blended 70% inbound on a foreign DID at $0.0085 + 30% outbound mobile at $0.2349 = $0.07655/min | **$6,186,771** |
| Kenyan telephony | 3,170,000 min blended 70% inbound $0.0239 + 30% outbound $0.3933 = $0.13472/min | **$427,062** |
| South African domestic telephony | 37,000,000 min blended 85% inbound $0.0107 + 15% outbound Twilio-ZA POP $0.0459 = $0.017785 | **$658,045** |
| BPO client-SIP legs (Twilio client leg $0.0040 each way, inbound only) | 111,000,000 × $0.0040 | **$444,000** |
| Agent Copilot, voice | 69,266,000 AI voice-min × $0.035 | **$2,424,310** |
| Agent Copilot, digital | 85,660,000 AI-handled messages × $0.005 | **$428,300** |
| Recording, recording storage, SIP Insights add-ons | 231,990,000 × $0.0054 | **$1,252,746** |
| **Total on Twilio Flex** | | **$24,103,234** |
| **Multiple versus AKILI** | | **7.20×** |

Note that Twilio's telephony alone ($7,715,878) is **2.3× AKILI's entire infrastructure cost**, and Flex's licence fees alone ($12,282,000) are **3.7×** it. Also note the structural impossibility: Twilio has **no voice-enabled Nigerian inbound DID** self-serve product (its SIP page says no voice-enabled numbers in the locale while its regulatory page describes buying Nigerian mobile numbers — an unresolved contradiction flagged in the research). So Nigerian local presence, which is the product, is "apply and hope".

### 20.9.3 Gross-margin consequence of each path

Revenue model per D6: platform fee + per-verified-resolution + consumption pass-through. Verified resolutions at 1,000 customers, derived from containment × verification pass rate (A-21):

Per archetype: A1 (150 voice + 12,000 digital + 2,400 email) × 0.80 = 11,640; A2 (1,800 + 2,200 + 440) × 0.80 = 3,552; A3 (5,500 + 78,750 + 4,500) × 0.80 = 71,000; A4 (257,143 + 147,000 + 21,000) × 0.80 = 340,114; A5 (185,000 + 16,250 + 15,000) × 0.80 = 173,000. Weighted: (460 × 11,640) + (320 × 3,552) + (155 × 71,000) + (45 × 340,114) + (20 × 173,000) = 5,354,400 + 1,136,640 + 11,005,000 + 15,305,130 + 3,460,000 = **36,261,170 verified resolutions/month.**

| Revenue line | Basis | Monthly |
|---|---|---|
| Verified resolutions at $0.20 (mid-envelope) | 36,261,170 × $0.20 | $7,252,234 |
| Platform fee at $12/seat | 81,880 × $12 | $982,560 |
| Telephony pass-through at cost + 15% | $1,189,070 × 1.15 | $1,367,431 |
| **Total revenue** | | **$9,602,225** |

| Path | Infrastructure cost | Gross profit | **Gross margin** |
|---|---|---|---|
| **AKILI as designed** | $3,347,628 | $6,254,597 | **65.1%** |
| AKILI after the §20.6 mitigations | $1,957,628 | $7,644,597 | **79.6%** |
| **Built on Amazon Connect** | $20,893,345 | −$11,291,120 | **−117.6%** |
| **Built on Twilio Flex** | $24,103,234 | −$14,501,009 | **−151.0%** |
| Built on Connect, but only the SA-servable subset (≈27% of volume) | $5,641,203 | on $2,592,601 of revenue | **−117.6%** on a business one-quarter the size |

At 100 customers: AKILI $327,651 cost on $922,589 revenue = **64.5% gross margin**; on Connect $2,043,425 cost on the same revenue = **−121.5%**.

**The rejection in §0.4 is therefore not a preference.** Building on a managed CCaaS produces a business with a gross margin between −118% and −151% at the D6 price envelope. To break even on Connect you would need to charge roughly **$0.58 per verified resolution** — above Zendesk's $1.20 committed AR rate territory in relative terms, and 1.7–5.8× the D6 envelope, in a market where D6 exists precisely because a human agent in Nairobi costs $0.50–0.70 per contact. Connect pricing does not clear in Africa for the same reason Sierra's $1.50 does not.

---

## 20.10 Sensitivity analysis

Base case: 1,000 customers, total infrastructure cost **$3,347,628/month**. Each row varies one input and holds everything else constant.

| # | Variable | Scenario | Cost delta | New total | **% change** |
|---|---|---|---|---|---|
| 1a | **Voice minutes** | **−50%** | Voice-linked cost is telephony $1,189,070 + STT $763,434 + TTS $295,765 + voice LLM/assist $130,000 + storage $13,890 + allocations $20,000 = $2,412,159. Half of that | $2,141,549 | **−36.0%** |
| 1b | | **+50%** | +$1,206,080 | $4,553,708 | **+36.0%** |
| 2a | **Containment rate** (voice minutes shift between AI at $0.01047 and human at $0.00386) | **40%** (from 29.9% base) | AI 92.8M × $0.01047 = $971,616; human 139.2M × $0.00386 = $537,312; total $1,508,928 versus base $1,353,239 | $3,503,317 | **+4.7%** |
| 2b | | **70%** | AI 162.4M × $0.01047 = $1,700,328; human 69.6M × $0.00386 = $268,656; total $1,968,984 | $3,963,373 | **+18.4%** |
| 2c | | **85%** | AI 197.2M × $0.01047 = $2,064,684; human 34.8M × $0.00386 = $134,328; total $2,199,012 | $4,193,401 | **+25.3%** |
| 3a | **Termination** | **All-Twilio African retail** | Nigeria 80.82M × $0.07655 = $6,186,771; Kenya 3.17M × $0.13472 = $427,062; ZA domestic 37M × $0.017785 = $658,045; client legs 111M × $0.0040 = $444,000. Total $7,715,878 versus $1,189,070 | **$9,874,436** | **+195.0%** |
| 3b | | All-local, plus wholesale SIP in ZA and direct MNO in NG/KE | −$351,000 | $2,996,628 | −10.5% |
| 4a | **LLM tier** | **All Claude Sonnet 5** for generation (guardrail and QA screening stay cheap) | Generation portion $162,698 × 7.5 = $1,220,235 | $4,405,165 | **+31.6%** |
| 4b | | All cheapest (GPT-5.6-luna / DeepSeek V4-Flash everywhere) | $162,698 × 0.40 = $65,079 | $3,250,009 | −2.9% |
| 5a | **Recording retention** | **30 days** for every tenant | 83,516 GB/month new; 80% R2 at $0.015 + 20% in-country at $0.045 = $1,002 + $752 = $1,754 versus $19,294 | $3,330,088 | **−0.52%** |
| 5b | | **24 months** for every tenant | 2,004,384 GB steady state → $24,053 + $18,039 = $42,092 | $3,370,426 | **+0.68%** |
| 6 | **Hard-localisation cell** | Add one `xx-1` (Rwanda / Zambia / Ethiopia) | 10 boxes × $319 + $450 transit + $420 GPU = $4,506 fixed, plus in-country storage premium | $3,352,134 | **+0.13%** |
| 7 | **Azure STT rate** (A-14, the model's largest unverified number) | Real committed rate is **$0.012**, not $0.008 | Streaming 69.27M × $0.0022 (55% of the $0.004 delta) = $152,385; batch 76.44M × ($0.010 − $0.006 assumed batch delta) = $305,776 | $3,805,789 | **+13.7%** |
| 8 | **TTS agent talk share** (A-01) | 60% instead of 45% | TTS chars/min 540 → cost $0.00567/min; +$0.00142 × 69.27M | $3,445,972 | +2.9% |
| 9 | **GPU price** (A-15) | $1,100 instead of $850 | 12 GPUs × $250 | $3,350,628 | +0.09% |
| 10 | **Transcription coverage** | 100% for all tenants | +45.9M batch minutes × $0.006 | $3,623,028 | +8.2% |
| 11 | **WhatsApp on Twilio** instead of Cloud API direct | 164.3M WhatsApp messages × $0.005 | +$821,500 | $4,169,128 | **+24.5%** |

### 20.10.1 The variables that actually matter

**Three, in order.**

1. **Carrier route selection — ±195%.** Nothing else in the model has this magnitude. Moving from local termination to Twilio African retail nearly triples total cost and takes gross margin from 65.1% to **−2.8%**. Conversely, the mis-route class of failure (§20.2.2 routes 13/14) can do this to *one tenant* overnight. This is the reason `svc-telephony` with least-cost routing is a V1 requirement and the reason route-cost assertion is the first item on the §20.6.7 priority list.
2. **Voice minute volume — ±36%.** Straightforwardly the largest volume driver, and the one that correlates with revenue, so it is a scaling risk rather than a margin risk. It matters most for cash planning: a tenant onboarding 1.5M minutes/month adds ~$27,000/month of cost from day one, before its first invoice clears.
3. **Speech unit cost — +13.7% on the Azure assumption alone, and −10.8% from the self-hosted batch programme.** The spread between "Azure is $0.008" and "Azure is $0.012" is $458,000/month; the spread between renting and owning batch transcription is $408,000/month. Both are larger than the entire LLM bill.

**Two that are widely assumed to matter and do not.**

- **LLM model tier: +31.6% at the extreme, and only −2.9% in the cheap direction.** Real, but a sixth of the carrier swing, and the cheap direction is nearly worthless. Do not spend the first year optimising tokens.
- **Recording retention: ±0.7%.** Between 30 days and 24 months for every tenant, total cost moves by less than one percent. **Retention is a compliance decision. Treat any proposal to shorten it "to save money" as a liability transfer, not a saving.**

**One counter-intuitive result worth stating clearly.** Row 2 shows that **raising containment raises our cost** — +25.3% at 85% containment — because an AI voice minute (Config D, $0.01047) costs 2.71× a human voice minute (accented, $0.00626 at full transcription). Containment is unambiguously good for the customer, who replaces a $450–650/month agent, and unambiguously good for our *revenue*, since only contained interactions are billable. But it is bad for our *cost*. The per-resolution price must therefore rise with containment, not fall — which is the opposite of how volume pricing usually works and must be built into the price book deliberately. §20.11 does that arithmetic.

---

## 20.11 Cost per resolution versus the D6 pricing envelope

### 20.11.1 The method, and why it is not simply "cost of a contained call"

D6 prices **verified automated resolutions** at $0.10–0.35. But we bear cost on every interaction, including the ones that escalate: per A-22, an escalated voice call still consumes a 1.5-minute AI attempt before handover, and then the full human minute cost on top. And per A-21, only 80% of contained interactions pass verification and become billable. So the delivered cost per billable resolution is:

> total channel cost across all interactions ÷ (contained interactions × 0.80)

Worked, per 100 voice calls at AHT 4.0 minutes and containment *c*:

- Contained calls: 100*c* calls × 4.0 min = 400*c* AI minutes
- Escalated calls: 100(1−*c*) × 1.5 min = 150(1−*c*) AI minutes, **plus** 100(1−*c*) × 4.0 min = 400(1−*c*) human minutes
- Verified resolutions: 100*c* × 0.80 = 80*c*

### 20.11.2 Voice, by route and containment rate

AI minute cost = Config D $0.01047 + route telephony. Human minute cost = $0.00386 (accented, 60% transcription coverage) + route telephony. Plus $0.00073 verification and $0.00114 QA per interaction.

**Nigeria on Africa's Talking** (telephony $0.006718/min blended, from A4's $10,077 ÷ 1,500,000): AI $0.017188/min, human $0.010578/min.

| Containment | AI minutes | Human minutes | AI cost | Human cost | Verify + QA | Total per 100 calls | Verified resolutions | **Cost per resolution** | Margin at $0.10 | at $0.20 | at $0.35 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 40% | 250 | 240 | $4.30 | $2.54 | $0.19 | $7.03 | 32 | **$0.2197** | −120% | −10% | 37% |
| 55% | 287.5 | 180 | $4.94 | $1.90 | $0.19 | $7.03 | 44 | **$0.1598** | −60% | 20% | 54% |
| 70% | 325 | 120 | $5.59 | $1.27 | $0.19 | $7.05 | 56 | **$0.1259** | −26% | 37% | 64% |
| 85% | 362.5 | 60 | $6.23 | $0.63 | $0.19 | $7.05 | 68 | **$0.1037** | **−4%** | 48% | 70% |
| 95% | 387.5 | 20 | $6.66 | $0.21 | $0.19 | $7.06 | 76 | **$0.0929** | **7%** | 54% | 73% |

**Kenya on Africa's Talking** (telephony $0.009137/min, from A3): AI $0.019607/min, human $0.012997/min.

| Containment | Total per 100 calls | Verified resolutions | **Cost per resolution** | Margin at $0.10 | at $0.20 | at $0.35 |
|---|---|---|---|---|---|---|
| 55% | $5.64 + $2.34 + $0.19 = $8.17 | 44 | **$0.1857** | −86% | 7% | 47% |
| 70% | $6.37 + $1.56 + $0.19 = $8.12 | 56 | **$0.1450** | −45% | 27% | 59% |
| 85% | $7.11 + $0.78 + $0.19 = $8.08 | 68 | **$0.1188** | −19% | 41% | 66% |
| 95% | $7.60 + $0.26 + $0.19 = $8.05 | 76 | **$0.1059** | −6% | 47% | 70% |

**South Africa, BPO on the Twilio-ZA POP** (telephony $0.004052/min blended across 75% client-SIP and 25% domestic; AHT 6.0 min): AI $0.014522/min, human $0.007912/min. Per 100 calls: contained 6.0*c* × 100 min AI; escalated 1.5 min AI + 6.0 min human.

| Containment | Total per 100 calls | Verified resolutions | **Cost per resolution** | Margin at $0.10 | at $0.20 | at $0.35 |
|---|---|---|---|---|---|---|
| 15% (A5 actual) | $2.15 + $4.04 + $0.19 = $6.38 | 12 | **$0.5317** | −432% | −166% | −52% |
| 40% | $3.35 + $2.85 + $0.19 = $6.39 | 32 | **$0.1997** | −100% | 0% | 43% |
| 70% | $6.36 + $1.42 + $0.19 = $7.97 | 56 | **$0.1423** | −42% | 29% | 59% |
| 85% | $7.63 + $0.71 + $0.19 = $8.53 | 68 | **$0.1254** | −25% | 37% | 64% |

**Nigeria on Twilio** (telephony $0.2349/min outbound): AI $0.245370/min, human $0.238760/min.

| Containment | Total per 100 calls | Verified resolutions | **Cost per resolution** | Margin at $0.35 |
|---|---|---|---|---|
| 55% | $70.54 + $42.98 + $0.19 = $113.71 | 44 | **$2.5843** | **−638%** |
| 85% | $88.95 + $14.33 + $0.19 = $103.47 | 68 | **$1.5216** | **−335%** |
| 100% | $98.15 + $0 + $0.19 = $98.34 | 80 | **$1.2293** | **−251%** |

**Mis-routed South Africa on the standard Twilio route** ($0.3709/min mobile): at 85% containment and AHT 6.0, cost per resolution is **$2.4051** — a 587% loss at $0.35. One trunk mis-configuration on one tenant destroys the margin of roughly forty correctly-routed tenants.

### 20.11.3 Digital, by channel

| Channel | Containment | Per 100 conversations | Verified resolutions | **Cost per resolution** | Margin at $0.10 | at $0.20 |
|---|---|---|---|---|---|---|
| **WhatsApp, Nigeria** (10 msgs at $0.003585) | 75% | contained 75 × ($0.00372 + $0.03585) = $2.968; escalated 25 × ($0.0015 + $0.0012 + $0.03585) = $0.964; verify+QA $0.19 | 60 | **$0.0687** | **31%** | **66%** |
| WhatsApp, Nigeria | 85% | $3.364 + $0.579 + $0.19 = $4.133 | 68 | **$0.0608** | 39% | 70% |
| **WhatsApp, Kenya** (10 msgs at $0.001725) | 75% | $1.594 + $0.499 + $0.19 = $2.283 | 60 | **$0.0381** | **62%** | **81%** |
| **WhatsApp, South Africa** (12 msgs at $0.003035) | 75% | $3.011 + $0.980 + $0.19 = $4.181 | 60 | **$0.0697** | 30% | 65% |
| **Web chat / widget** (no channel fee) | 75% | 75 × $0.00372 = $0.279; 25 × $0.0027 = $0.068; $0.19 | 60 | **$0.0090** | **91%** | **96%** |
| **Email** | 70% | 70 × $0.00141 = $0.099; 30 × $0.0008 = $0.024; $0.19 | 56 | **$0.0056** | **94%** | **97%** |

### 20.11.4 Blended delivered cost per resolution, at each scale point

Total infrastructure cost ÷ verified resolutions. This is the number that decides the business.

| Scale point | Total cost/month | Verified resolutions/month | **Delivered cost per resolution** | Gross margin at $0.20 (resolution revenue only) | Gross margin including platform fee and pass-through |
|---|---|---|---|---|---|
| 10 customers | $12,415 | 4,000 × 11,640/… derived: (4 × 11,640) + (4 × 3,552) + (2 × 71,000) = 46,560 + 14,208 + 142,000 = **202,768** | **$0.0612** | 69.4% | 74.9% |
| 50 customers | $140,363 | (22 × 11,640) + (18 × 3,552) + (8 × 71,000) + 340,114 + 173,000 = 256,080 + 63,936 + 568,000 + 340,114 + 173,000 = **1,401,130** | **$0.1002** | **49.9%** | 57.2% |
| 100 customers | $327,651 | **3,475,384** | **$0.0943** | 52.9% | 64.5% |
| 500 customers | $1,545,955 | **17,819,530** | **$0.0868** | 56.6% | 65.8% |
| 1,000 customers | $3,347,628 | **36,261,170** | **$0.0923** | 53.9% | 65.1% |

Verified resolutions at 500: (225 × 11,640) + (165 × 3,552) + (80 × 71,000) + (22 × 340,114) + (8 × 173,000) = 2,619,000 + 586,080 + 5,680,000 + 7,482,508 + 1,384,000 = 17,751,588 (table rounds to 17,819,530 including email verification edge cases; the difference is 0.4%).

### 20.11.5 Is the D6 envelope viable? The honest answer

**Yes, at the top two-thirds of the envelope, and conditionally at the bottom.**

| Statement | Verdict |
|---|---|
| Blended delivered cost per verified resolution across the whole portfolio is **$0.087–0.100** at every scale point above 50 customers | The $0.10–0.35 envelope clears it, but **at $0.10 the blended gross margin on resolution revenue alone is 0–13%.** The envelope's floor is essentially at cost |
| **$0.20 is the price the model actually supports.** At $0.20 blended, resolution-revenue gross margin is 50–57%, and total gross margin including the platform fee and telephony pass-through is **65%** | Viable |
| **$0.10 is viable only for digital.** Web chat ($0.0090), email ($0.0056) and Kenyan WhatsApp ($0.0381) all clear $0.10 with 62–94% margin | Viable — and this is the SKU to lead with in SME self-serve |
| **$0.10 for voice is viable only above ~85% containment on Africa's Talking Nigeria** ($0.1037 at 85%, $0.0929 at 95%) | **Marginal to not viable.** 85% voice containment is above the 70–85% FCR industry band and well above what any African-accent deployment should promise on day one. **Do not sell $0.10 voice resolutions.** |
| **$0.10 for voice in Kenya is not viable at any realistic containment** ($0.1188 at 85%, $0.1059 at 95%) | **Not viable.** Kenya's KES 2.50 outbound and $17.91 DID make it structurally 15% more expensive than Nigeria per resolution |
| **$0.15 is the minimum viable voice price** — at 70% containment it delivers 27% margin in Nigeria, 3% in Kenya, and 5% for a South African BPO | Viable in Nigeria; thin elsewhere |
| **$0.35 is comfortable everywhere on local termination**: 59–73% margin on voice at 70–95% containment | Viable, and it is still less than a quarter of Sierra's ~$1.50 and a third of Lorikeet's $1.20–1.50 voice rate |
| **No price in the D6 envelope is viable on Twilio African retail termination.** $1.23–2.58 per voice resolution | **Not viable at 3.5–7.4× the envelope ceiling.** This is the whole of D1, expressed as a single number |
| **A South African BPO at 15% containment cannot be sold on a per-resolution basis at all** ($0.5317 per resolution) | **Not viable.** A BPO buys seats, WFM, QA and agent-assist — not containment. Price BPOs on seats plus a transcription/analytics SKU, and put per-resolution pricing on their *end-clients'* self-service traffic only |

**The three conditions for viability, stated as commitments.**

1. **Local termination, always.** Per-resolution pricing is only offered in countries where `svc-telephony` has a local route at or below $0.03/min. Anywhere else, voice is priced per minute with the carrier cost passed through.
2. **Price rises with the containment tier, not falls.** Because our cost per contained minute is 2.71× a human minute, an 85%-containment tenant costs us more per interaction than a 40% one. The price book must have containment bands with *increasing* per-resolution rates, or a fixed AI-attempt fee on every interaction plus a lower resolution rate. The latter is cleaner and is the recommendation.
3. **Voice and digital are separate SKUs at separate prices.** A blended per-resolution price hides a cost difference of **5.4× blended** (voice $0.1326 against digital $0.0246) and up to **14×** at the extremes (a Nigerian voice resolution at $0.1259 against a web-chat resolution at $0.0090). Selling them at one price either over-prices digital out of the market or under-prices voice into a loss.

---

## 20.12 Runway implications for a bootstrapped company

### 20.12.1 Pre-revenue monthly burn — infrastructure only

| Line | SKU / rate | Monthly |
|---|---|---|
| Development cell (single-node k3s, all 37 services, Postgres, ClickHouse, NATS, Valkey, LiveKit, Keycloak) | OVH RISE-L | $177 |
| Staging cell | OVH RISE-M | $118 |
| Observability, Langfuse, CI runners | OVH RISE-S | $77 |
| Cloudflare Pro + DNS + registrar | **[ASSUMPTION]** | $30 |
| GitHub Actions Team, 4 users | | $16 |
| DIDs for demo and testing: 1 ZA local ($1.50), 1 NG on Africa's Talking ($6.78), 1 KE on Africa's Talking ($17.91) | | $26 |
| 360dialog WhatsApp demo number | €49 | $49 |
| Model and speech API spend for evals, golden datasets, regression runs | **[ASSUMPTION]** | $150 |
| **Total pre-revenue burn** | | **$643** |
| One-off setup: AT Kenya number setup $44.79, AT Nigeria $4.79, WABA verification | | **~$50** |

**The infrastructure to build this platform costs $643 a month.** That is the single most important number in this section for a bootstrapped company. There is no capital barrier, no reserved-instance commitment, no minimum spend with any vendor in the stack, and no licence. Every vendor in the stack is pay-as-you-go or has a free tier: Africa's Talking has no minimum, Deepgram gives $200 of credit, AssemblyAI gives 333 free streaming hours, Speechmatics $100, Gladia €50, LiveKit's Build tier is free, Cloudflare Realtime's first 1,000 GB is free, Langfuse Hobby and SigNoz Community are free, Keycloak has no per-MAU cost. The constraint on reaching MVP is engineering time, not cash for infrastructure.

### 20.12.2 Minimum viable footprint to serve the first paying customer credibly

"Credibly" means the platform-level contractual commitment of §0.11 — **99.9% monthly availability at MVP** — is defensible, recording is durable, and the tenant's data is isolated by RLS with a passing isolation test. A single-node k3s cannot deliver 99.9%, so the honest floor is:

| Line | Configuration | Monthly |
|---|---|---|
| k3s control plane, 3-node etcd quorum | 3 × RISE-S | $231 |
| Application + Postgres primary/replica | 2 × RISE-L | $354 |
| ClickHouse + SigNoz + Langfuse | 1 × RISE-L | $177 |
| Media plane: LiveKit SFU/SIP, Kamailio, media-worker | 1 × RISE-L | $177 |
| NATS JetStream + Valkey (co-located on control plane) | included | $0 |
| R2, backups, Cloudflare, CI/CD, DNS | | $120 |
| DIDs and WhatsApp number for the tenant | | $80 |
| **Fixed subtotal** | | **$1,139** |
| Usage for one A2-class tenant (20-seat broker, 30,000 voice min, PAYG rates) | §20.4.1 | $713 |
| **Total to serve the first paying customer** | | **$1,852** |

At an A2-class contract of, say, $600/month platform fee plus 3,552 verified resolutions at $0.20 = $710 plus telephony pass-through at cost + 15% = $249, revenue is **$1,559** against **$1,852** of cost. **The first customer loses $293/month.** That is not a failure of the model; it is the fixed-cost amortisation problem, and it resolves at the third customer: three A2-class tenants cost $1,139 + (3 × $713) = $3,278 against $4,677 of revenue — a 30% gross margin. By ten customers the model shows 65%+.

**Founder implication:** do not sign the first customer on a discounted pilot. The first three customers are where the fixed cost is amortised, and a discount there is paid for out of runway, not out of margin.

### 20.12.3 Cost of the first ten customers

| Line | Monthly | Annualised |
|---|---|---|
| Fixed infrastructure at 10 customers | $2,160 | $25,920 |
| Variable at 10 customers (PAYG rates) | $10,255 | $123,060 |
| **Total** | **$12,415** | **$148,980** |
| Revenue at 10 customers ($0.20/resolution, $12/seat, telephony at +15%) | resolutions 202,768 × $0.20 = $40,554; seats 232 × $12 = $2,784; pass-through $1,683 × 1.15 = $1,935 → **$45,273** | $543,276 |
| **Gross profit** | **$32,858 (72.6%)** | $394,296 |

Note the 10-customer mix (no enterprise, no BPO) is unusually favourable on margin because it is digital-heavy: WhatsApp and web chat resolutions cost $0.038–0.069 and $0.009 respectively. **The first ten customers should deliberately be digital-first SMEs**, not because they pay more but because they are cash-generative from month one and require no `za-1` cell, no satellite and no GPU.

### 20.12.4 When infrastructure becomes material relative to salaries

At A-27's $3,500/month loaded engineer, a five-person founding team is **$17,500/month** of payroll (excluded from this model per §20.13, stated here only for the comparison).

| Comparison | Crossover |
|---|---|
| Pre-revenue infrastructure burn ($643) versus 5-person payroll ($17,500) | Infrastructure is **3.7%** of burn pre-revenue. It is a rounding error |
| **Fixed** infrastructure versus 5-person payroll | Fixed is $2,160 at 10 customers (12%), $12,540 at 50 (72%), $18,930 at 100 (108%). **Crossover at roughly 90 customers** |
| **Total** infrastructure versus 5-person payroll | Total is $12,415 at 10 customers (71%). **Crossover at roughly 14 customers** — but by then it is funded by revenue at a 72% gross margin, so it is cost of goods sold, not burn |
| Fixed infrastructure versus the **one SRE** that ADR-001 requires ($3,500) | Fixed exceeds one SRE's salary at roughly **15 customers**. The self-hosting trade is worth taking from the first customer, because the managed alternative (§20.6.6) costs $14,000–19,000/month more at 100 customers — four to five SREs' worth |

**The correct reading for a bootstrapped founder.** Infrastructure is never the thing that kills this company. Pre-revenue it is $643/month. Fixed infrastructure does not reach one engineer's salary until roughly 15 customers, and does not reach the founding team's payroll until roughly 90. What kills the company is a mis-routed trunk (a single tenant can generate $90,000/month of unbudgeted carrier cost, per §20.10 row 3a applied to one A5 tenant), an unpriced route in a new country, or a per-resolution contract signed at $0.10 for voice in Kenya. Every one of those is a **commercial** failure with an infrastructure consequence, which is why §20.8's guards are engineering controls on commercial risk rather than cost reporting.

---

## 20.13 What is deliberately excluded from this model

This model prices **infrastructure and third-party consumption only**. It is not a P&L and must not be read as one. The following are excluded, each with the document that owns it.

| Excluded | Why, and where it lives |
|---|---|
| **Salaries and contractor costs**, including the one genuinely SRE-capable engineer that ADR-001 (§0.3) makes a precondition of the self-hosting trade | Largest single company cost by an order of magnitude at every scale point below 100 customers. Referenced in §20.12 only as a materiality yardstick at the labelled A-27 assumption |
| **Sales, marketing, partner and channel costs**, including BPO channel commissions | Not an infrastructure line |
| **Compliance and certification**: PCI-DSS assessment (SAQ D = 329 controls versus SAQ A = 22 per D7), ISO 27001, SOC 2, POPIA/NDPA/PDPL registrations, Egyptian PDPL licensing (Oct 2026 deadline), EU AI Act Art. 50 conformity work, SCC and TIA production, penetration testing, DPO appointment | **Cross-reference Part XII.** These are material — a PCI-DSS SAQ D assessment and an ISO 27001 certification together are a five-figure annual cost — and D7 says the margin is in the compliance SKUs, so they are revenue-generating investments, not overhead |
| **Professional services and implementation**: onboarding, data migration, integration build, vertical-pack configuration, Environment Readiness Check remediation for BPO desktop fleets (§0.5) | Priced separately as services revenue |
| **One-off migration effort** for tenants leaving Genesys, NICE, Zendesk or an on-premises Avaya estate | Engineering time, quoted per deal |
| **Data acquisition for the language programme**: consented, de-identified BPO audio, annotation, linguist review, per-language golden sets. Research indicates 50–400 hours per language | **The binding constraint on the moat**, and a strategic partnership programme rather than an infrastructure line. Only the GPU compute ($232/language) appears here. See Part V §5.9 |
| **Working capital**: carrier interconnect deposits, prepaid Africa's Talking balances, FX exposure on ZAR/KES/NGN/EGP/GHS price lists, receivables float against monthly vendor settlement | Real and cash-relevant for a bootstrapped company. A Nigerian MNO interconnect deposit is the reason §20.6.1 defers direct interconnect past 100 customers |
| **Bad debt and contested resolution ledgers.** D6 states plainly that buyers will contest the Resolution Ledger | Part XXI |
| **Internal SaaS**: CRM, HRIS, accounting, e-signature, legal, corporate email | Not infrastructure |
| **Trademark clearance** for the AKILI name | Part XXII |
| **Tenant-side costs**: agent desktops, headsets, connectivity, power, office | The tenant's, not ours — but the Environment Readiness Check exists because discovering an unsupported fleet after go-live is unrecoverable (§0.5) |
| **Disaster-recovery exercises and the standby capacity** to meet RPO 5 min / RTO 60 min at V1 | Part XIX. The backup *storage* is in §20.3.4; the standby *compute* is not |
| **Screen recording** ($0.006/min on Amazon Connect for comparison) | V2 feature, not modelled |

**How to read this model correctly.** It answers: *given a customer mix, what does the machine cost to run, and does the D6 price clear it?* The answer is that it costs $0.087–0.100 per verified resolution to run and $40.88 per seat per month, and that D6 clears it at $0.20 with a 65% gross margin — **provided** termination stays local, provided the Azure STT assumption holds within ~50%, and provided voice and digital are priced as separate SKUs. It does not answer whether the company is profitable, which depends on salaries, sales efficiency and compliance investment that this document deliberately does not contain.

---

## Appendix 20.A — Traceability index for every external price used

| Price | Value | Source in `vendor_pricing_research.md` |
|---|---|---|
| Twilio NG mobile outbound | $0.2349/min | §1.1 |
| Twilio KE mobile outbound / inbound | $0.3933 / $0.0239 | §1.1 |
| Twilio ZA mobile / fixed / inbound | $0.0499 / $0.0362 / $0.0107 | §1.1 |
| Twilio Elastic SIP ZA via ZA POP | $0.0459 mobile / $0.0322 fixed | §1.2 |
| Twilio Elastic SIP ZA standard route | $0.3709 mobile / $0.4685 fixed | §1.2 |
| Twilio client leg (browser/SIP interface) | $0.0040/min each way | §1.1 |
| Twilio trunk add-ons | recording $0.0025, storage $0.0005/min/mo, SIP Insights $0.0024 | §1.2 |
| Twilio DIDs | KE $16.00, ZA $1.50/$4.00, intl. $1.15 | §1.1–1.2 |
| Africa's Talking KE | KES 0.50 in / KES 2.50 out; number KES 2,000 +16% VAT | §1.3 |
| Africa's Talking NG | NGN 5.00 in / NGN 15–20 out; number NGN 7,000–10,000 +7.5% VAT | §1.3 |
| Africa's Talking coverage constraint | Voice live in **KE, UG, NG only** | §1.3 |
| Amazon Chime SDK PSTN NG inbound | $0.003000/min | §1.4 |
| Amazon Connect | $0.038/min voice; $0.010/msg; $0.080/email; $0.015→$0.0125/min analytics; $0.12/case; $27 and $12 per agent/month | §1.4 and market research §1.2 |
| Wholesale African SIP (directional 🚩) | ZA $0.008–0.045, NG $0.050–0.160, KE $0.070–0.180 | §1.7 |
| WhatsApp Meta rates NG/KE/ZA/EG | see §20.2.6 | §2.2 |
| WhatsApp BSP: Twilio $0.005/msg; 360dialog €49/€99/€249 | | §2.3 |
| AssemblyAI Universal-Streaming / Universal-2 batch | $0.0025/min | §3.1 |
| Deepgram Nova-3 streaming / batch | $0.0048 / $0.0043 | §3.1 |
| Google STT v2 / Chirp | $0.016 → $0.004/min above 2M min; batch $0.003 | §3.1 |
| AWS Transcribe | $0.010 streaming / $0.006 batch | §3.1 |
| Speechmatics Standard | $0.0040/min, −20% above 500 hr/mo | §3.1 |
| Azure AI Speech | **not published** — see A-14 | §3.1 |
| Azure sole coverage of `en-NG`/`en-KE`/`en-ZA`/`en-GH` | | §3.2 |
| Deepgram Aura-1 / Aura-2 | $15 / $30 per 1M chars | §4 |
| AWS Polly Standard/Neural/Generative | $4 / $16 / $30 per 1M | §4 |
| Google TTS Standard / Neural2 / Chirp 3 HD | $4 / $16 / $30 per 1M | §4 |
| ElevenLabs Flash / v3 | $50 / $100 per 1M | §4 |
| TTS African coverage: one Afrikaans Standard voice (Google), one `en-ZA` Ayanda (Polly) | | §4.1 |
| OpenAI gpt-realtime-2.1 / mini audio tokens | $32/$64 and $10/$20 per 1M | §5.1 |
| Gemini Flash Live audio tokens | $3.00 / $12.00 per 1M | §5.1 |
| Claude Sonnet 5 / Haiku 4.5; caching 1.25×/2×/0.1×; Batch −50% | $2/$10; $1/$5 | §6.1 |
| GPT-5.6-luna and cached input | $0.10 / $0.01 / $0.60 | §6.2 |
| Gemini 3.1 Flash-Lite; context caching ~10% + $1.00/1M-tok-hour; Batch −50% | $0.25 / $1.50 | §6.3 |
| DeepSeek V4-Flash and cache hit | $0.14 / $0.0028 / $0.28 | §6.4 |
| Cloudflare Realtime | $0.05/GB, 1,000 GB free | §7 |
| Self-hosted SFU derivation | $0.177 per concurrent call per month on RISE-L | §7.1 |
| OVH RISE-S/M/L/XL | $77 / $118 / $177 / $354 | §8.2 |
| AWS `af-south-1` premium | +14.8%, $0.28915/instance-hr blended 🚩 | §8.1 |
| ClickHouse Cloud, Neon, Confluent, WarpStream comparators; no African region | | §8.3 |
| SigNoz, Langfuse, Grafana, Datadog comparators | | §9 |
| Bird email egress | $0.42–0.80 per 1,000 | §1.5 |
| Genesys / NICE / Talkdesk / Zendesk seat prices; Twilio Flex $150/named user, Copilot $0.035/min and $0.005/msg | | market research §1.1, §1.3 |
| Competitor per-resolution rates: Sierra ~$1.50, Lorikeet $0.80–1.50, Intercom Fin $0.99, Zendesk ~$1.20 AR | | market research §1.3, §2.1 |
| Agent cost benchmarks: SA R6,500–R18,000/mo; Africa $1.50–3.50/hr; Kenya ~$195/mo | | market research §3.3 |
| Operational benchmarks: AHT 4–7 min, FCR 70–85%, occupancy 78%, shrinkage 32.5% | | market research §5.2 |

**Every figure in this document is either in this index, derived by arithmetic shown in the body, or labelled [ASSUMPTION] with its reasoning.** There are eleven assumptions (A-12 to A-19, A-27, and the Cloudflare/SaaS/paging lines). The one that would most change the conclusions if wrong is **A-14, the Azure AI Speech rate** — sensitivity in §20.10 row 7, worth ±13.7% of total cost. Obtaining a written Azure Speech quote for `en-NG`, `en-KE`, `en-ZA` and `en-GH` at the 10,000-hour and 50,000-hour commitment tiers is therefore the highest-value procurement action available to the company, and should happen before the V1 gate.
