I have enough verified data. Here is the report.

---

# Cloud Contact-Centre / Voice-AI Platform — Real Pricing & Capability Facts (fetched 20 Aug 2026)

**Method:** every number below was pulled from the vendor's own pricing page unless the row says otherwise. Rows marked 🚩 are where I could only get stale, indicative, or third-party pricing. Rows marked **not published** mean the vendor does not disclose it publicly (usually JS-gated, sales-gated, or behind a dashboard login).

**FX rates used** (needed for Africa's Talking, which prices in local currency), from [exchange-rates.org](https://www.exchange-rates.org/converter/usd-ngn): USD/NGN 1,348.12 (20 Aug 2026), USD/KES 129.50 (19 Aug 2026), USD/ZAR 16.179 (20 Aug 2026). GHS, TZS, UGX, RWF rates **not verified** — those rows stay in local currency.

---

## 1. CPaaS / Telephony — Voice Termination, Origination, DID Rental

### 1.1 Twilio Programmable Voice — per-country (all from `twilio.com/en-us/voice/pricing/<cc>`)

| Country | Outbound landline $/min | Outbound mobile $/min | Inbound $/min | Local number $/mo | Source |
|---|---|---|---|---|---|
| Nigeria | 0.2303 | 0.2349 | not offered (no voice-enabled local DID) | intl. from 1.15 | [/ng](https://www.twilio.com/en-us/voice/pricing/ng) |
| Kenya | 0.3779 | 0.3933 | **0.0239** | **16.00** | [/ke](https://www.twilio.com/en-us/voice/pricing/ke) |
| South Africa | 0.0362 | 0.0499 | **0.0107** | **1.50** local / **4.00** mobile | [/za](https://www.twilio.com/en-us/voice/pricing/za) |
| Ghana | 0.4915 | 0.5318 | **0.1355** (mobile DID) | **27.00** (mobile) | [/gh](https://www.twilio.com/en-us/voice/pricing/gh) |
| Tanzania | 0.5980 | 0.5722 | no local DID | intl. from 1.15 | [/tz](https://www.twilio.com/en-us/voice/pricing/tz) |
| Uganda | 0.6474 | 0.6365 | no local DID | intl. from 1.15 | [/ug](https://www.twilio.com/en-us/voice/pricing/ug) |
| Zimbabwe | 0.4090 | 0.8641 | no local DID | intl. from 1.15 | [/zw](https://www.twilio.com/en-us/voice/pricing/zw) |
| Egypt | 0.2056 | 0.2090 | no local DID | intl. from 1.15 | [/eg](https://www.twilio.com/en-us/voice/pricing/eg) |
| Morocco | 0.5307 | 1.0748 | no local DID | intl. from 1.15 | [/ma](https://www.twilio.com/en-us/voice/pricing/ma) |
| Zambia | 0.7274 | 1.0758 | no local DID | intl. from 1.15 | [/zm](https://www.twilio.com/en-us/voice/pricing/zm) |
| Rwanda | 0.5554 | 0.5528 | no local DID | intl. from 1.15 | [/rw](https://www.twilio.com/en-us/voice/pricing/rw) |

Client-leg (Browser/app SDK and SIP interface) is **$0.0040/min in and out, in every country** — this is the leg your voice-AI agent actually uses. Secure media (SRTP/DTLS) included at no charge.

**Headline: only Kenya, South Africa and Ghana have Twilio inbound (origination) DIDs in this set.** Everywhere else you must originate on a foreign number, which destroys local-presence caller ID and adds international inbound cost for your callers.

### 1.2 Twilio Elastic SIP Trunking — same three countries

| Country | Origination $/min | Termination $/min (standard) | Termination via local POP | Number $/mo | Source |
|---|---|---|---|---|---|
| South Africa | 0.0067 (local + mobile) | 0.4685 fixed / 0.3709 mobile | **0.0322 fixed / 0.0459 mobile** (from Twilio-ZA POP) | 1.50 / 4.00 | [/za](https://www.twilio.com/en-us/sip-trunking/pricing/za) |
| Kenya | 0.0199 | 0.3739 fixed / 0.3893 mobile | not offered | 16.00 | [/ke](https://www.twilio.com/en-us/sip-trunking/pricing/ke) |
| Nigeria | not displayed (CSV download only) | 0.2263 fixed / 0.2309 mobile / 0.2263 Globacom | not offered | 1.15 (intl.) | [/ng](https://www.twilio.com/en-us/sip-trunking/pricing/ng) |

Add-ons on trunks (all countries): call recording **$0.0025/min**, recording storage **$0.0005/min/mo**, SIP Insights advanced **$0.0024/min**. Unlimited concurrency included, no channel fees.

🚩 **Contradiction to be aware of:** the Nigeria SIP trunking page says Twilio has *no voice-enabled numbers in this locale*, yet [Twilio's Nigeria regulatory guidelines](https://www.twilio.com/en-us/guidelines/ng/regulatory) describe how to buy Nigerian **mobile** numbers. Treat Nigerian inbound on Twilio as "apply and hope", not as a product you can self-serve.

Twilio global/blended reference rates from [twilio.com/en-us/pricing](https://www.twilio.com/en-us/pricing): Voice API **$0.0085/min inbound, $0.014/min outbound**; SIP Trunking **$0.0045/min origination, $0.007/min termination**. These are US-anchored — the African rates above are 15–90× higher.

### 1.3 Africa's Talking — the price-disruptive option

All from [africastalking.com/voice](https://africastalking.com/voice). USD conversions are mine, using the FX above.

| Country | Inbound (local) | Outbound (local) | Outbound ≈ USD/min | Number setup | Number monthly |
|---|---|---|---|---|---|
| Kenya | KES 0.50 | KES 2.50 | **$0.0193** | KES 5,000 +16% VAT (~$38.6) | KES 2,000 +16% VAT (~$15.4) |
| Nigeria | NGN 5.00 | NGN 15 (other) / NGN 20 (MTN) | **$0.0111 / $0.0148** | free–NGN 6,000 +7.5% VAT | NGN 7,000–10,000 +7.5% VAT (~$5.2–7.4) |
| South Africa | ZAR 0.0017 🚩 | ZAR 0.46 | **$0.0284** | ZAR 0 | ZAR 25 (~$1.55) |
| Uganda | UGX 45 | UGX 290 | FX not verified | UGX 200,000 | UGX 40,000 |
| Tanzania | TZS 17 | TZS 60 | FX not verified | TZS 100,000 +18% VAT | TZS 35,000 +18% VAT |
| Rwanda | RWF 50 | RWF 50 | FX not verified | RWF 20,000 | RWF 20,000 |
| Ghana | GHS 0.009 | GHS 0.20 | FX not verified | GHS 500 +15% VAT | GHS 300 +15% VAT |

🚩 South Africa inbound of ZAR 0.0017/min (≈ $0.0001/min) is almost certainly a per-second figure or a page error — verify with AT before modelling on it.

⚠️ **Critical coverage constraint:** per [Africa's Talking' own coverage page](https://help.africastalking.com/en/articles/2727792-which-countries-are-africa-s-talking-products-in), **Voice is live in only Kenya, Uganda and Nigeria.** The Tanzania / Rwanda / Ghana / South Africa rates on the voice pricing page are not backed by a Voice product listing on the coverage page. Treat non-KE/UG/NG voice as unconfirmed.

**The arbitrage is the story:** Nigeria mobile outbound is **$0.2349 on Twilio vs ~$0.0148 on Africa's Talking — a 15.9× spread.** Kenya mobile is **$0.3933 vs ~$0.0193 — 20.4×.** South Africa is only 1.76× ($0.0499 vs $0.0284), because Twilio has a ZA POP.

### 1.4 Amazon Connect / Amazon Chime SDK

| Item | Price | Source |
|---|---|---|
| Amazon Connect voice | **$0.038 / voice-min** + telephony at cost | [aws.amazon.com/connect/pricing](https://aws.amazon.com/connect/pricing/) |
| Connect chat / email / SMS | $0.010 per msg / $0.080 per email / $0.014 per SMS | same |
| Connect African region support | **af-south-1 (Cape Town) supported**, but Apple Messages, push, and some generative AI features are **not available** there | [docs regions](https://docs.aws.amazon.com/connect/latest/adminguide/regions.html) |
| Connect African DID coverage | Cape Town instances can only originate/terminate **South Africa**. No cross-region calling. No Nigeria/Kenya/Ghana. | same |
| Connect per-country telephony rates | **not published** in extractable form — the [pricing appendix](https://aws.amazon.com/products/connect/customer/pricing/appendix/) references a "Global Telephony" table with 200+ destinations but does not render the numbers |
| Chime SDK WebRTC audio/video | **$0.0017 / attendee-min** | [chime-sdk/pricing](https://aws.amazon.com/chime/chime-sdk/pricing/) |
| Chime SDK PSTN inbound **Nigeria** | **$0.003000 / min** (toll only; no toll-free) | same |
| Chime SDK PSTN inbound US toll | $0.002216 / min; US toll-free $0.011910 / min | same |
| Chime SDK outbound US / Voice Connector | $0.0048 / min | same |
| Chime SDK call analytics / recording | $0.023 / min ; $0.010 / min | same |
| Chime SDK toll-free number | $1 / mo | same |

Chime SDK PSTN Nigeria inbound at **$0.003/min** is the cheapest published Nigerian origination I found from a tier-1 hyperscaler — worth a serious look versus Twilio.

### 1.5 Vendors with NO published African voice pricing

| Vendor | Status | Source |
|---|---|---|
| Vonage | **not published** — country rates only via interactive dashboard or a `.xls` global sheet behind login | [vonage.com/communications-apis/voice/pricing](https://www.vonage.com/communications-apis/voice/pricing/) |
| Plivo | **not published** — page hard-defaults to US; country selector is client-side | [plivo.com/voice/pricing](https://www.plivo.com/voice/pricing/) |
| Infobip | **not published** for voice (any country). Sales-gated. | search returned no vendor rate card |
| Sinch | **not published** — page states "pay-as-you-go" with no rates | [sinch.com/pricing](https://www.sinch.com/pricing/) |
| Bird (ex-MessageBird) | **not published** for Voice/SMS/WhatsApp. Only email is priced ($15–$1,039/mo; $0.42–$0.80 per 1,000 emails). Voice listed as "coming soon". | [bird.com/pricing](https://bird.com/pricing) |
| Bandwidth | US only published: outbound **$0.0100/min**, inbound **$0.0055/min**, TTS $0.0007/100 chars, transcription $0.0450/min, recording $0.0020/min, conferencing $0.0015/min. **No international/African rates published.** | [bandwidth.com/pricing](https://www.bandwidth.com/pricing/) |
| Telnyx | Voice API **$0.002/min + SIP trunking fee**; recording $0.002/min; conference $0.002/participant-min; premium AMD $0.0065/call. **African per-minute rates are in a gated price-sheet PDF — not published.** | [telnyx.com/pricing/voice-api](https://telnyx.com/pricing/voice-api) |
| Telnyx numbers | **Nigeria local from $25/mo**; **South Africa local from $4/mo**; generic "from $1/mo", volume discounts to $0.25/mo at scale | [/nigeria](https://telnyx.com/phone-numbers/nigeria), [/south-africa](https://telnyx.com/phone-numbers/south-africa), [/pricing/numbers](https://telnyx.com/pricing/numbers) |

### 1.6 Regulatory / KYC constraints on number provisioning

| Country | Constraint | Source |
|---|---|---|
| **Nigeria** | Mobile numbers **businesses only — not available to individuals**. Requires (a) business registration / Certificate of Incorporation, (b) proof of a **business address inside Nigeria**, (c) an **executed Letter of Authorization** (Twilio template). NCC Do-Not-Disturb shortcode 2442 must be honoured; callers must identify themselves and state purpose (Consumer Code of Practice Regs 2007); NDPA 2023 / NDPC governs marketing data. | [Twilio NG regulatory](https://www.twilio.com/en-us/guidelines/ng/regulatory), [Telnyx NG](https://telnyx.com/phone-numbers/nigeria) |
| **Kenya** | **Local address inside the prefix's locality required; PO boxes not accepted.** Business: commercial register excerpt + rep's government ID or passport, or a Power of Attorney. Individuals: gov ID/passport + utility bill/tax notice/rent receipt/title deed + DoB proof. | [Twilio KE regulatory](https://www.twilio.com/en-us/guidelines/ke/regulatory) |
| **South Africa** | Three number classes: mobile (+2760), toll-free (+27800), national. **Mobile/local: address must be within the prefix locality, PO Box not acceptable.** Toll-free/national: individual address may be anywhere in the world, but a **business must hold a South African address**. Docs: business registration or certified letterhead with reg number, rep's gov ID + ID number, proof of local address (bank statement / tax invoice). POPIA requires prior consent for electronic direct marketing; DMASA opt-out registry is pre-emptive; **fines up to R10m**, repeat offenders up to 10 years imprisonment. | [Twilio ZA regulatory](https://www.twilio.com/en-us/guidelines/za/regulatory), [Telnyx ZA](https://telnyx.com/phone-numbers/south-africa) |

### 1.7 SIP trunking vs CPaaS economics

Wholesale reference rates (🚩 third-party aggregator, published 3 Aug 2026, "subject to frequent market adjustments" — treat as directional, not contractable): [VoiceBuy Africa routes](https://voicebuy.com/wholesale-voip-termination-rates-africa-routes/)

| Destination | Premium CLI $/min | Standard/non-CLI $/min | Twilio PV mobile $/min | Multiple |
|---|---|---|---|---|
| South Africa | 0.015–0.045 | 0.008–0.020 | 0.0499 | 1.1–6.2× |
| Egypt | 0.070–0.120 | 0.040–0.075 | 0.2090 | 1.7–5.2× |
| Nigeria | 0.090–0.160 | 0.050–0.095 | 0.2349 | 1.5–4.7× |
| Kenya | 0.110–0.180 | 0.070–0.110 | 0.3933 | 2.2–5.6× |
| Ghana | 0.180–0.260 | 0.120–0.170 | 0.5318 | 2.0–4.4× |
| Ethiopia | 0.220–0.320 | 0.160–0.220 | not fetched | — |

**Conclusion on trunking economics.** Three distinct tiers exist and the gap is enormous:

1. **CPaaS retail (Twilio):** $0.23–0.53/min to West/East African mobile. Only defensible when you need one API and zero carrier relationships.
2. **Wholesale SIP:** roughly 2–5× cheaper than Twilio retail, but you carry interconnect, LCR, fraud and quality risk, plus commercial minimums.
3. **Local in-country aggregator (Africa's Talking):** **$0.011–0.029/min** in KE/UG/NG — an order of magnitude below both, because they terminate on-net domestically rather than routing internationally.

The structural takeaway: for Africa, **domestic interconnect beats international wholesale beats CPaaS retail**, and the winning architecture is per-country local termination with a CPaaS fallback, not a single global CPaaS. Twilio only stays competitive in South Africa (where it has a local POP: $0.0322/min fixed, $0.0459/min mobile via Twilio-ZA versus $0.4685/$0.3709 on the standard route — a **14.5×/8.1× penalty for not pinning to the local POP**, which is an easy and expensive misconfiguration).

---

## 2. WhatsApp Business Platform (2026)

### 2.1 Pricing model

Per [Meta's developer docs](https://developers.facebook.com/docs/whatsapp/pricing/): **per-message billing since 1 July 2025** — the old 24-hour conversation window model is gone. Four categories:

| Category | Billing rule |
|---|---|
| **Marketing** | Charged on every template message. |
| **Utility** | Charged only **outside** an open customer service window. Free inside it. **Volume tiers unlock lower rates.** |
| **Authentication** | Charged even inside the customer service window. Volume tiers apply. |
| **Service** | **Free for all businesses** since 1 Nov 2024. |

Also free: non-template messages inside an open service window; everything for 72 hours after a free-entry-point window. Volume tiers reset monthly and are **market–category specific**. 2026 changes: local-currency billing for India (Jan 2026) and Brazil (H2 2026).

### 2.2 African market rates (per message, USD)

Meta's authoritative rate card sits behind a developer login. 🚩 The table below is from a third-party BSP that states it mirrors "Meta's official rate card effective 1 April 2026, last verified May 2026" — but the South Africa figures are **independently corroborated** by MyBroadband (a South African publication citing an effective date of 1 Oct 2026) and by Ominiflow, all three agreeing on $0.0379 / $0.0076. Treat Nigeria/Kenya/Egypt as high-confidence-but-unverified.

| Market | Marketing | Utility | Authentication | Auth-International | Service | Source |
|---|---|---|---|---|---|---|
| Nigeria | 0.0516 | 0.0067 | 0.0067 | 0.0750 | free | [whautomate](https://whautomate.com/whatsapp-business-api-pricing) |
| Kenya | 0.0225 | 0.0040 | 0.0040 | — | free | same |
| South Africa | **0.0379** | **0.0076** | 0.0076 | 0.0200 | free | same; corroborated [MyBroadband](https://mybroadband.co.za/news/business/662921-big-change-coming-for-whatsapp-business-in-south-africa-where-every-reply-will-cost-12-cents.html) (= ZAR 0.62 / ZAR 0.12), [Ominiflow](https://ominiflow.com/whatsapp-api-pricing/south-africa) |
| Egypt | 0.0644 | 0.0036 | 0.0036 | 0.0650 | free | [whautomate](https://whautomate.com/whatsapp-business-api-pricing) |
| Rest of Africa (unlisted markets) | 🚩 "Rest of World" tier, marketing typically $0.016–0.020, utility $0.008–0.012 | | | | | [chatmaxima](https://chatmaxima.com/whatsapp-api-pricing/) — indicative only |

🚩 Note the Ominiflow pages describe these as **per-24-hour-conversation** rates. That contradicts Meta's own docs (per-message since July 2025) — the aggregators appear to have stale framing on identical numbers. Model them as **per message**.

Marketing is 6–18× utility in every African market. Any voice-AI platform doing outbound engagement should route re-engagement through utility templates or voice, not WhatsApp marketing.

### 2.3 BSP options

| BSP | Platform fee on top of Meta | Source |
|---|---|---|
| **Meta Cloud API direct** | $0 — Meta rates only | [docs](https://developers.facebook.com/docs/whatsapp/pricing/) |
| **Twilio** | **$0.005 per message**, inbound or outbound. Utility outside window $0.0034; auth $0.0034 (charged even in-window). | [twilio.com/en-us/whatsapp/pricing](https://www.twilio.com/en-us/whatsapp/pricing) |
| **360dialog** | **€49/mo per number** (Regular, <4h SLA) / **€99/mo** (Premium, <30min SLA + pre-verification) / **€249/mo** (High Throughput, 1,000 msg/s vs standard 80). **Zero message markup** — Meta fees pass straight through. Partner Platform: €250/mo + €49/channel (Starter) → €1,000/mo + €15/channel (Premium). | [360dialog.com/pricing](https://360dialog.com/pricing) |
| **Infobip** | **not published** (pricing page 404s) | — |

**Break-even:** Twilio's $0.005/message vs 360dialog's €49 flat means 360dialog wins above **~9,800 messages/month per number** (€49 ≈ $49 at parity assumption). At Nigerian utility rates ($0.0067), Twilio's fee is **75% of Meta's own cost** — a punitive markup on low-value transactional traffic in emerging markets. For any Africa-focused high-volume play, 360dialog or Cloud API direct is the correct answer.

### 2.4 Gambling / iGaming restrictions ⚠️

Per [Wati's summary of Meta's policy](https://www.wati.io/en/blog/whatsapp-new-business-messaging-policy/) (effective 27 Aug 2024) and [Meta's Business Policy](https://business.whatsapp.com/policy):

- Real Money Gambling is permitted **only in: Australia, India (with state-level carve-outs), Japan, Colombia, Mexico, Peru.**
- **No African country is on the permitted list.**
- Requires an **application form plus explicit written approval from WhatsApp** before any gambling-related messaging.
- Even when approved: **direct promotion and transaction of RMG services remain prohibited.** Only customer support, transactional messages, onboarding and compliant informational content are allowed.
- 18+ age verification mandatory; local licensing must be satisfied.

**Bottom line for an iGaming vertical in Africa: WhatsApp is not a viable acquisition or promotional channel today.** It is usable only for service/support on an approved WABA, and any marketing template will get the WABA banned. Voice and SMS are the compliant channels; plan the architecture accordingly.

---

## 3. Streaming Speech-to-Text — Price, Latency, African Language Coverage

### 3.1 Pricing

| Vendor / model | Streaming | Batch | Notes | Source |
|---|---|---|---|---|
| **Deepgram Nova-3 mono** | **$0.0048/min** (PAYG) / $0.0042 (Growth) | $0.0043 / $0.0036 | Growth = $4k+/yr, up to 20% off prepaid; $200 free credit | [deepgram.com/pricing](https://deepgram.com/pricing) |
| Deepgram Nova-3 multilingual | $0.0058/min / $0.0050 | $0.0052 / $0.0043 | | same |
| **Deepgram Flux** (conversational ASR) | **$0.0065/min** English; **$0.0078/min** multilingual (10 langs, GA Apr 2026) | — | 🚩 third-party; end-of-turn detection **1.5s p95**, 200–600ms latency improvement claim | [llmreference](https://www.llmreference.com/provider/deepgram/flux-asr) |
| **AssemblyAI Universal-Streaming** | **$0.15/hr = $0.0025/min** | Universal-2 $0.15/hr | cheapest streaming found | [assemblyai.com/pricing](https://www.assemblyai.com/pricing) |
| AssemblyAI Universal-3.5 Pro Realtime | $0.45/hr = $0.0075/min | $0.21/hr | 18 langs w/ native code-switching | same |
| AssemblyAI Voice Agent API | $4.50/hr = **$0.075/min** | — | managed orchestration + hosting | same |
| AssemblyAI add-ons | diarization $0.12/hr realtime; Voice Focus $0.10/hr; keyterms $0.05/hr | | free tier 333 hrs streaming | same |
| **Google Cloud STT v2 / Chirp** | **$0.016/min** (0–500k min), $0.010 (→1M), $0.008 (→2M), **$0.004 (2M+)** | dynamic batch **$0.003/min** | Chirp priced as a Standard model — no premium. **No free tier on v2.** | [cloud.google.com/speech-to-text/pricing](https://cloud.google.com/speech-to-text/pricing) |
| **AWS Transcribe** | **$0.010/min** | $0.006/min | Call Analytics $0.0300/min (→250k), $0.0186 (→1M), $0.0138 after. Free 60 min/mo × 12 mo. Regional rates vary but **af-south-1 rates not published**. | [aws.amazon.com/transcribe/pricing](https://aws.amazon.com/transcribe/pricing/) |
| **OpenAI gpt-transcribe** | **$0.0045/min** | — | | [developers.openai.com/api/docs/pricing](https://developers.openai.com/api/docs/pricing) |
| OpenAI gpt-4o-transcribe / mini | $0.006/min / **$0.003/min** | — | | same |
| **ElevenLabs Scribe v2** | — | **$0.22/hr = $0.00367/min** | | [elevenlabs.io/pricing/api](https://elevenlabs.io/pricing/api) |
| ElevenLabs Scribe v2 Realtime | **$0.39/hr = $0.0065/min** | — | | same |
| **Speechmatics** | Standard **$0.24/hr = $0.0040/min**; Enhanced **$0.43/hr = $0.00717/min** | Melia-1 multilingual **$0.129/hr**; Standard $0.24/hr; Enhanced $0.40/hr | 20% off over 500 hr/mo; $100 free credit | [speechmatics.com/pricing](https://www.speechmatics.com/pricing) |
| **Gladia** | **$0.75/hr = $0.0125/min** (Starter); Growth **as low as $0.25/hr** | $0.61/hr; Growth from $0.20/hr | 100+ langs claimed, auto language switching; €50 free | [gladia.io/pricing](https://www.gladia.io/pricing) |
| **Azure AI Speech** | **not published** — pricing tables render `$-` placeholders on both the [US](https://azure.microsoft.com/en-us/pricing/details/cognitive-services/speech-services/) and [UK](https://azure.microsoft.com/en-gb/pricing/details/cognitive-services/speech-services/) pages; the retail price API is robots-disallowed. Only the free F0 tier is disclosed: **5 audio hrs/mo STT, 0.5M chars/mo TTS**. Commitment tiers exist at 2,000 / 10,000 / 50,000 hrs. | | | |

**Cheapest credible streaming STT: AssemblyAI Universal-Streaming at $0.0025/min**, then Speechmatics Standard ($0.0040), OpenAI gpt-transcribe ($0.0045), Deepgram Nova-3 ($0.0048). Google is 3.2–6.4× the cheapest at entry volume but reaches $0.004/min above 2M min/mo.

### 3.2 African language coverage — the decisive table

✅ supported · ❌ **not supported** · — not documented

| Language | Google Chirp/Chirp2/Chirp3 | Azure | AWS Transcribe | Deepgram Nova-3 | Speechmatics | ElevenLabs |
|---|---|---|---|---|---|---|
| Swahili | ✅ `sw` (Chirp, Chirp2); `sw-KE` Chirp2 only; **`sw-TZ` ❌** | ✅ `sw-KE`, `sw-TZ` (sw-TZ ❌ fast transcription) | ❌ | ❌ | ✅ `sw` | — |
| Amharic | ✅ `am-ET` (Chirp, Chirp2, **Chirp3**) | ✅ `am-ET` | ✅ batch; streaming ❌ in **af-south-1**, ap-northeast-1, ap-southeast-5/7, cn-northwest-1 | ❌ | ❌ | — |
| Zulu | ✅ `zu-ZA` (Chirp, Chirp2) | ✅ `zu-ZA` | ✅ batch + streaming | ❌ | ❌ | — |
| Xhosa | ✅ `xh-ZA` (Chirp2 only) | ❌ | ❌ | ❌ | ❌ | — |
| Afrikaans | ✅ `af-ZA` (Chirp, Chirp2, **Chirp3**) | ✅ `af-ZA` | ✅ batch + streaming | ✅ **Nova-3 only** (`af`, `af-ZA`) | ❌ | — |
| Yoruba | ✅ `yo-NG` (Chirp, Chirp2) | ❌ | ❌ | ❌ | ❌ | — |
| Hausa | ✅ `ha-NG` (Chirp, Chirp2) | ❌ | ✅ batch only | ❌ | ❌ | — |
| Igbo | ✅ `ig-NG` (Chirp2 only) | ❌ | ❌ | ❌ | ❌ | — |
| Shona | ✅ `sn-ZW` (Chirp, Chirp2) | ❌ | ❌ | ❌ | ❌ | — |
| Ndebele | ❌ | ❌ | ❌ | ❌ | ❌ | — |
| Somali | ✅ `so-SO` (Chirp, Chirp2) | ✅ `so-SO` | ✅ batch + streaming | ❌ | ❌ | — |
| Wolof | ✅ `wo-SN` (Chirp, Chirp2) | ❌ | ✅ batch only | ❌ | ❌ | — |
| **Accented English** | ❌ **no `en-NG`, `en-KE`, `en-ZA`, `en-GH`, `en-TZ`** — only en-US/GB/IN/AU | ✅ **`en-NG`, `en-KE`, `en-ZA`, `en-GH`** all supported | ✅ `en-ZA` only; **`en-NG` ❌, `en-KE` ❌** | ❌ | (55+ langs, "global-first" single pack per language, accent-agnostic) | — |

Sources: [Google STT langs](https://docs.cloud.google.com/speech-to-text/docs/speech-to-text-supported-languages), [Azure langs](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support), [AWS Transcribe langs](https://docs.aws.amazon.com/transcribe/latest/dg/supported-languages.html), [Deepgram models](https://developers.deepgram.com/docs/models-languages-overview), [Speechmatics langs](https://docs.speechmatics.com/introduction/supported-languages).

**This is the single most consequential finding in the report.** The STT vendor you'd pick on price (Deepgram, AssemblyAI, Speechmatics) supports **almost no African languages**. Deepgram — the default choice for voice AI — covers **exactly one** (Afrikaans) and has **no African-accented English variants at all**.

- **Google Chirp is the only broad-coverage option** (11 of 12 languages asked about), but has **no African-accented English locales** — a real problem, since urban Nigerian/Kenyan contact-centre traffic is mostly *accented English*, not indigenous-language.
- **Azure is the only vendor with `en-NG`, `en-KE`, `en-ZA` and `en-GH`** — which for a contact centre may matter more than indigenous-language support. But Azure's prices are **not publicly published**, which is a procurement risk.
- The pragmatic architecture is therefore **Azure for accented English + Google Chirp for indigenous languages**, with Deepgram/AssemblyAI reserved for non-African traffic. A single-vendor STT strategy does not work in this market.

**Fine-tuning is a credible alternative for Nigerian languages.** 🚩 A vendor blog ([Maraba](https://maraba.ai/blog/whisper-nigerian-languages/)) reports fine-tuned Whisper cutting WER: Hausa ~40%→**18.1%**, Yoruba ~48%→**23.7%**, Igbo ~52%→**22.4%**, served at **₦5/min** (≈$0.0037/min at 1,348 NGN/USD) — competitive with Deepgram while covering languages Deepgram doesn't have. Self-reported, unaudited. Academic backing: [arXiv 2512.10968](https://arxiv.org/html/2512.10968v1) benchmarks open models and reports Swahili WER 11.36% (XLS-R @400hr), Afrikaans 2.11% (Whisper @50hr), Zulu 7.89% (W2v-BERT @50hr) — showing that **50–400 hours of data is enough to beat commercial APIs on these languages**, with MMS/W2v-BERT most data-efficient at low resource and XLS-R scaling best.

---

## 4. Text-to-Speech

| Vendor / model | Price | Latency (TTFB) | Source |
|---|---|---|---|
| **Deepgram Aura-2** | **$0.030 / 1k chars = $30/1M** (PAYG); $0.027 Growth | not published | [deepgram.com/pricing](https://deepgram.com/pricing) |
| Deepgram Aura-1 | **$0.0150 / 1k = $15/1M**; $0.0135 Growth | not published | same |
| 🚩 Deepgram "Flux TTS" | listed as free until 9/12 then $0.0450/1k | — | same page — **likely a page/parse error, Flux is an ASR model. Verify.** |
| **ElevenLabs Flash / Turbo** | **$0.05 / 1k = $50/1M** | **~75 ms** (Flash v2.5) | [pricing/api](https://elevenlabs.io/pricing/api), [docs](https://elevenlabs.io/docs/capabilities/text-to-speech) |
| ElevenLabs v3 / v2 Multilingual | **$0.10 / 1k = $100/1M** | v3 Conversational **~280 ms** | same |
| ElevenLabs consumer plans | Free $0/10k credits; Starter $6/30k; Creator $11/121k; Pro $99/600k; Scale $299/1.8M; Business $990/6M. Effective ~$0.17–0.36/min. | | [elevenlabs.io/pricing](https://elevenlabs.io/pricing) |
| **Cartesia Sonic** | per-char rate **not published**; plans: Free $0/20k credits, Pro $5/100k, Startup $49/1.25M, Scale $299/8M. Voice agent calls **$0.06/min**, telephony **$0.014/min**, voice changer 15 credits/sec, localization 225 credits. | not published on pricing page | [cartesia.ai/pricing](https://cartesia.ai/pricing) |
| **Rime** | **$75 / 1M chars**; first 50k chars/mo free | "low latency", **no TTFB number published** | [rime.ai/pricing](https://rime.ai/pricing) |
| **PlayHT / PlayAI** | **not published** — plan names only (Growth, Premium, Team, Enterprise), no figures | not published | [play.ht/pricing](https://play.ht/pricing/) |
| **AWS Polly** | Standard **$4/1M**; Neural **$16/1M**; Generative **$30/1M**; Long-form **$100/1M**. Free: 5M std chars/mo; 1M neural, 500k long-form, 100k generative (12 mo). | not published | [aws.amazon.com/polly/pricing](https://aws.amazon.com/polly/pricing/) |
| **Google Cloud TTS** | Standard **$4/1M** (4M free); WaveNet **$4/1M** (4M free); Neural2 **$16/1M** (1M free); **Chirp 3 HD $30/1M**; Studio **$160/1M**; Instant Custom Voice $60/1M | not published | [cloud.google.com/text-to-speech/pricing](https://cloud.google.com/text-to-speech/pricing) |
| Google Gemini-TTS | 2.5 Flash TTS $0.50/1M text in + **$10/1M audio out**; 3.1 Flash TTS (preview) $1.00 + **$20/1M**; 2.5 Pro TTS $1.00 + $20/1M. 25 audio tokens/sec ⇒ 2.5 Flash TTS ≈ **$0.015/min**. | | same |
| **OpenAI TTS** | 🚩 tts-1 **$15/1M chars** (~$0.015/min); tts-1-hd **$30/1M** (~$0.030/min); gpt-4o-mini-tts $0.60/1M text in + $12/1M audio out ≈ $15/1M chars. Third-party, dated May 2026 — **not confirmed on OpenAI's own page**, which no longer surfaces TTS rows. | | [texttolab](https://texttolab.com/blog/openai-tts-pricing) |
| **Azure Neural TTS** | **not published** (see §3.1). Free tier 0.5M chars/mo. | | |

### 4.1 African language / accent coverage — TTS

| Vendor | African coverage | Verdict |
|---|---|---|
| **AWS Polly** | ✅ **en-ZA** only (voice *Ayanda*, Generative + Neural); ✅ ar-AE Gulf (Hala, Zayd, Neural); ✅ `arb` Standard Arabic (Zeina, Standard only). **❌ Afrikaans, ❌ Zulu, ❌ Xhosa, ❌ Swahili, ❌ Amharic, ❌ Yoruba, ❌ Hausa, ❌ Somali, ❌ Egyptian Arabic, ❌ Nigerian English.** | Effectively **one** African voice. [voicelist](https://docs.aws.amazon.com/polly/latest/dg/voicelist.html) |
| **Google Cloud TTS** | ✅ `af-ZA` **Standard only** (af-ZA-Standard-A, female). ar-XA (Modern Standard Arabic) has Chirp3-HD/WaveNet/Standard but is not Africa-specific. **❌ zu-ZA, ❌ sw-KE, ❌ sw-TZ, ❌ am-ET, ❌ yo-NG, ❌ ha-NG, ❌ ig-NG, ❌ so-SO, ❌ xh-ZA, ❌ sn-ZW, ❌ wo-SN, ❌ ar-EG, ❌ en-ZA, ❌ en-NG, ❌ en-KE.** 🚩 Extracted list may be partial — verify via the `voices.list` API. | Stark asymmetry: Google *recognises* 11 African languages but *speaks* one. [voice list](https://docs.cloud.google.com/text-to-speech/docs/list-voices-and-types) |
| **ElevenLabs** | Multilingual v2 = 29 languages, Flash v2.5 = 32, v3 = "70+". The documented 29/32 lists contain **❌ no Afrikaans, ❌ Swahili, ❌ Zulu, ❌ Xhosa, ❌ Yoruba, ❌ Hausa, ❌ Amharic, ❌ Somali.** Only Arabic (Saudi/UAE) is regionally adjacent. v3's "70+" is unenumerated — worth checking. | [docs](https://elevenlabs.io/docs/capabilities/text-to-speech) |
| **Cartesia, Rime, PlayHT, Deepgram Aura** | African language coverage **not published**. Cartesia docs are login-gated. | |

**TTS is a harder gap than STT.** For indigenous African languages there is essentially **no commercial TTS** at any price. Google offers one Afrikaans Standard voice; Polly offers one South African English voice. If the product needs Swahili, Yoruba, Hausa, Zulu or Amharic *speech output*, that is a build (fine-tuned open model), not a buy. The only "African-accent" commercial TTS worth having is Polly's `en-ZA` Ayanda on the Generative engine.

---

## 5. Realtime Speech-to-Speech / Voice-Agent APIs

### 5.1 Model-level (speech-to-speech)

| Model | Audio in / 1M tok | Audio out / 1M tok | Text in / out | Derived $/min | Source |
|---|---|---|---|---|---|
| **OpenAI gpt-realtime-2.1** | **$32.00** | **$64.00** | $4.00 / $24.00 (image in $5.00) | — | [OpenAI pricing](https://developers.openai.com/api/docs/pricing) |
| **OpenAI gpt-realtime-2.1-mini** | **$10.00** | **$20.00** | $0.60 / $2.40 (image $0.80) | — | same |
| **Gemini 2.0 / 2.5 Flash Live API** | **$3.00** (video/image also $3.00) | **$12.00** | $0.50 / $2.00 | at 25 tok/sec ⇒ **≈$0.0045/min in + $0.018/min out ≈ $0.0225/min** | [Vertex pricing](https://cloud.google.com/vertex-ai/generative-ai/pricing) |
| Gemini 3.5 Live Translate | — | — | — | 🚩 **≈$0.0368/min** combined audio | [ai.google.dev](https://ai.google.dev/gemini-api/docs/pricing) |
| **Amazon Nova Sonic** | 🚩 **$3.40** | 🚩 **$13.60** | 🚩 $0.06 / $0.24 | ≈$0.0051 + $0.0204 ⇒ **≈$0.0255/min** | 🚩 [cloudprice.net](https://cloudprice.net/models/amazon-nova-sonic) (20 Aug 2026) — **AWS's own [Bedrock](https://aws.amazon.com/bedrock/pricing/) and [Nova](https://aws.amazon.com/nova/pricing) pages do not render Nova Sonic rates.** ⚠️ **Listed as deprecating September 2026** — do not build on v1; Nova 2 Sonic pricing not found. |

Applying OpenAI's 25-tokens-per-audio-second convention (1,500 tok/min): **gpt-realtime-2.1 ≈ $0.048/min in + $0.096/min out ≈ $0.144/min**; **mini ≈ $0.015 + $0.030 ≈ $0.045/min**. So Gemini Live (~$0.0225/min) is **~6.4× cheaper than OpenAI's flagship realtime model** and ~2× cheaper than mini. For an African market where per-minute economics decide viability, that gap is decisive.

### 5.2 Platform-level (orchestration)

| Platform | Price | What's included | Source |
|---|---|---|---|
| **Vapi** | **$0.05/min flat**, prorated to the second | Platform only. STT/TTS/LLM/telephony **at cost** with your own keys. Numbers $2/mo. $10 starter credit. | [docs.vapi.ai/pricing](https://docs.vapi.ai/pricing) |
| **Retell AI** | **$0.07–$0.31/min** all-in | Unbundled: voice infra **$0.055/min**; TTS $0.015/min (Cartesia/OpenAI/Minimax/Fish) or $0.040/min (ElevenLabs); telephony **$0.015/min**. LLM: GPT-5.5 $0.16/min, GPT-5.4 $0.080, Claude 4.6 Sonnet $0.08, GPT-4.1 $0.045, GPT-5 nano **$0.003/min**. Add-ons: KB +$0.005, denoising +$0.005, guardrails +$0.005, PII +$0.01, QA $0.10/min. Numbers $2/mo; concurrency $8/call/mo. | [retellai.com/pricing](https://www.retellai.com/pricing) |
| **Bland AI** | **$0.14/min** (Start, $0 platform) / **$0.12/min** (Build, $299/mo) / **$0.11/min** (Scale, $499/mo) | **Fully bundled — LLM with no token charges, realtime STT, premium voices.** Transfers +$0.05/$0.04/$0.03. Concurrency 10/50/100. Voices 1/5/15. | [bland.ai/pricing](https://www.bland.ai/pricing) |
| **Ultravox** | **$0.05/min**; 30 free min/mo. Pro $100/mo (unlimited concurrency, 5 voices, 20 RAG corpora) | SIP **$0.005/min** (Pro $0.0048). Threads $2/1M in, $15/1M out. No surge pricing. | [ultravox.ai/pricing](https://www.ultravox.ai/pricing) |
| **LiveKit Agents / Cloud** | Agent session min **$0.01/min** after allowance | Build $0 (1,000 agent min, 5,000 WebRTC min, 50 GB, $2.50 inference credit); Ship from **$50/mo** (5,000 agent min, 150,000 WebRTC min, 250 GB, $5 credit); Scale from **$500/mo** (50,000 agent min, 1.5M WebRTC min, 3 TB, $50 credit). SIP $0.004/min (Ship) → $0.003/min (Scale). US inbound $0.01/min. Numbers: 1 free, then $1/mo. | [livekit.com/pricing](https://livekit.com/pricing) |
| **Pipecat Cloud (Daily)** | Agent hosting **$0.01/min** (agent-1x, 0.5 vCPU/1 GB) / $0.02 (agent-2x) / $0.03 (agent-3x); reserved $0.0005–$0.0015/min | Transport: **Daily WebRTC voice 1:1 free**; voice+video $0.004/participant-min; websocket billed to provider. Telephony: SIP $0.003–$0.02/min, **PSTN $0.018/min**, SIP REFER $0.20/event. Krisp VIVA noise cancellation free to 10k min/mo then $0.0015/min. Recording $0.005/min audio, $0.01349 A/V, storage $0.003/min. | [daily.co/pricing/pipecat-cloud](https://www.daily.co/pricing/pipecat-cloud/) |
| **ElevenLabs Agents** | Speech Engine **$0.08/min** | | [elevenlabs.io/pricing/api](https://elevenlabs.io/pricing/api) |
| **Twilio ConversationRelay** | **$0.07/min** | Plus Conversation Intelligence $0.005/1k chars (Twilio operators) or $0.002/1k in + $0.018/1k out (custom); Orchestrator $0.0002/1k chars; Memory $0.0028/1k chars gen + $0.007/recall; Enterprise Knowledge $0.018/GB-hr + $0.005/retrieval | [twilio.com/en-us/pricing](https://www.twilio.com/en-us/pricing) |
| **AssemblyAI Voice Agent API** | **$0.075/min** | managed orchestration + hosting | [assemblyai.com/pricing](https://www.assemblyai.com/pricing) |
| **Cartesia voice agents** | **$0.06/min** + telephony $0.014/min | | [cartesia.ai/pricing](https://cartesia.ai/pricing) |

**Cost-stack reality check for a 1:1 African voice-AI call, self-assembled (per minute):**
LiveKit agent $0.010 + AssemblyAI streaming STT $0.0025 + Gemini Live-class S2S or (Gemini Flash-Lite LLM ≈$0.001 + Aura-1 TTS ≈$0.003) + Africa's Talking Nigeria termination $0.0148 ≈ **$0.03/min**, of which **~50% is telephony**. The same call on Twilio termination is **$0.2349 + $0.016 ≈ $0.25/min — 8× more**, and telephony becomes 94% of cost. Restating the §1.7 conclusion in agent terms: **in Africa, carrier selection dominates the AI stack by an order of magnitude.** Optimising model choice before fixing termination is misallocated effort.

Also note Bland's $0.11–0.14/min bundled rate is *cheaper than Twilio's Nigerian termination alone* — but Bland's bundle almost certainly does not include African PSTN legs at those rates. Verify before assuming.

---

## 6. LLM Inference Pricing (per 1M tokens, Aug 2026)

### 6.1 Anthropic — [platform.claude.com/docs/en/about-claude/pricing](https://platform.claude.com/docs/en/about-claude/pricing)

| Model | Input | Output |
|---|---|---|
| Claude Fable 5 | $10 | $50 |
| Claude Mythos 5 | $10 | $50 |
| Claude Opus 5 / 4.8 / 4.7 / 4.6 / 4.5 | $5 | $25 |
| **Claude Sonnet 5** | **$2** | **$10** |
| Claude Sonnet 4.6 / 4.5 | $3 | $15 |
| Claude Haiku 4.5 | $1 | $5 |

Prompt caching as multipliers of base input: **5-min cache write 1.25×, 1-hour cache write 2×, cache read 0.1×.** Break-even after 1 read (5m) or 2 reads (1h). **Batch API: 50% off input and output** (Sonnet 5 → $1/$5; Opus 5 → $2.50/$12.50). Multipliers stack with data-residency (1.1×) and fast-mode premiums.

### 6.2 OpenAI — [developers.openai.com/api/docs/pricing](https://developers.openai.com/api/docs/pricing)

| Model | Input | Cached input | Output | Long-context (in / cached / out) |
|---|---|---|---|---|
| GPT-5.6-sol | $2.50 | $0.25 | $15.00 | $5.00 / $0.50 / $22.50 |
| GPT-5.6-terra | $1.00 | $0.10 | $6.00 | $2.00 / $0.20 / $9.00 |
| **GPT-5.6-luna** | **$0.10** | **$0.01** | **$0.60** | $0.20 / $0.02 / $0.90 |

Cached input is a **10× discount** (vs Anthropic's 10× read discount — equivalent). Batch API: the page states batch rates are discounted but **does not publish a single headline percentage**; embeddings and TTS rows are no longer surfaced. 🚩

### 6.3 Google Gemini

| Model | Input | Output | Source |
|---|---|---|---|
| Gemini 3.7 Flash | $0.75 | $3.75 | [ai.google.dev](https://ai.google.dev/gemini-api/docs/pricing) (paid tier through 31 Dec 2026) |
| Gemini 3.6 Flash | $0.75 | $3.75 | same |
| Gemini 3.5 Flash | $1.50 | $9.00 | same / [Vertex](https://cloud.google.com/vertex-ai/generative-ai/pricing) |
| Gemini 3.5 Flash-Lite | $0.30 | $2.50 | ai.google.dev |
| **Gemini 3.1 Flash-Lite** | **$0.25** text/img/video, $0.50 audio | **$1.50** | same |
| Gemini 3.1 Pro | $2.00 (≤200k) / $4.00 (>200k) | $12.00 | Vertex |
| Gemini 2.5 Pro | $1.25 (≤200k) / $2.50 (>200k) | $10.00 | both |
| Gemini 2.5 Flash | $0.30 text/img/video, **$1.00 audio** | $2.50 | ai.google.dev |
| **Gemini 2.5 Flash-Lite** | **$0.10** text, $0.30 audio | **$0.40** | same |
| Gemini 2.0 Flash | $0.15 | $0.60 | Vertex |

**Batch: flat 50% off.** Context caching ≈ **10% of input token cost** + **$1.00 per 1M tokens per hour** storage. Provisioned throughput (GSU/hr, global / non-global): 1 week $7.14/$7.85; 1 month $3.70/$4.07; 3 months $3.29/$3.62; 1 year $2.74/$3.01.

Note the **audio-input premium**: Gemini 2.5 Flash charges 3.3× more for audio tokens than text ($1.00 vs $0.30). For a voice pipeline that matters.

### 6.4 Cheap / open options

| Provider · Model | Input | Output | Notes | Source |
|---|---|---|---|---|
| **DeepSeek V4-Flash** | **$0.14** (cache hit **$0.0028**) | **$0.28** | 1M ctx. **50× cache discount.** | 🚩 [deepseek.ai/pricing](https://deepseek.ai/pricing) (25 Jul 2026), corroborated [benchlm](https://benchlm.ai/deepseek/api-pricing) |
| **DeepSeek V4-Pro** | **$0.435** (cache hit **$0.003625**) | **$0.87** | 1M ctx. Cut 75% on 31 May 2026 (was $1.74/$3.48). | same |
| DeepSeek off-peak | **none for V4** — the old 50%/75% off-peak window applied only to V3/R1. A peak-hour surcharge was announced for 30 Jun 2026 but is inactive. A broader price rise is signalled with no rates or date. 🚩 | | Legacy `deepseek-chat`/`deepseek-reasoner` aliases **retired 24 Jul 2026**. | same |
| **Groq** Llama 3.1 8B Instant | **$0.05** | **$0.08** | 🚩 third-party, synced 19 Aug 2026 — **Groq's own [pricing page](https://groq.com/pricing/) renders no rates** | [aipricing.guru](https://www.aipricing.guru/groq-pricing/) |
| Groq GPT-OSS 20B / Safeguard 20B | $0.075 | $0.30 | 🚩 | same |
| Groq GPT-OSS 120B | $0.15 | $0.60 | 🚩 | same |
| Groq Llama 3.3 70B Versatile | $0.59 | $0.79 | 🚩 | same |
| Groq speech (Whisper) | **not published** | | | |
| **Together** DeepSeek V4 Flash 0731 | $0.14 | $0.28 | matches DeepSeek direct | [together.ai/pricing](https://www.together.ai/pricing) |
| Together DeepSeek V4 Pro 0813 / V4 Pro | $1.32 / $1.74 | $3.96 / $3.48 | **3–4× DeepSeek direct** | same |
| Together Qwen3.5-397B-A17B | $0.60 | $3.60 | | same |
| Together Qwen3.5 9B | **$0.17** | **$0.25** | | same |
| Together Qwen3.7-Plus / Max | $0.32 / $1.25 | $1.28 / $3.75 | | same |
| Together Kimi K3 / K2.7 Code / K2.6 | $3.00 / $0.95 / $1.20 | $15.00 / $4.00 / $4.50 | | same |
| Together Llama 3.3 70B | $1.04 | $1.04 | | same |
| **Fireworks** | serverless per-token rates **not published** on the pricing page (deferred to docs). Embeddings: ≤150M params $0.008, 150–350M $0.016, Qwen3 8B $0.10. Training: Qwen 3.5 9B $1.463/1M train tok, Qwen 3.6 27B $4.103, Kimi K3 $32.55. **No audio/transcription pricing.** | | | [fireworks.ai/pricing](https://fireworks.ai/pricing) |
| **AWS Bedrock** | Claude 3.5 Sonnet $6.00/$30.00 (cache write $7.50, read $0.60); batch $3.00/$15.00. **Batch = 50% off.** Llama 2 Chat 13B/70B $0.75–$1.95 / $1.00–$2.56. **Nova Pro/Lite/Micro and Llama 4 rates do not render.** 🚩 | | Bedrock Claude 3.5 Sonnet at $6/$30 is **3× Anthropic's own Sonnet 5 price ($2/$10)** — check first-party vs Bedrock carefully. | [aws.amazon.com/bedrock/pricing](https://aws.amazon.com/bedrock/pricing/) |
| **Amazon Nova Act** | **$4.75 per agent-hour** | | | [aws.amazon.com/nova/pricing](https://aws.amazon.com/nova/pricing) |

**Cheapest viable per 1M output tokens:** Groq Llama 3.1 8B ($0.08) → Together Qwen3.5 9B ($0.25) → DeepSeek V4-Flash ($0.28) → Gemini 2.5 Flash-Lite ($0.40) → GPT-5.6-luna ($0.60). For a voice agent generating ~150 output tokens per turn, all of these are effectively free relative to telephony.

### 6.5 African-language / multilingual models

| Offering | Pricing | Language coverage | Source |
|---|---|---|---|
| **Lelapa AI — Vulavula** | **Per successful API call, not per minute.** Dev Pass **$9.99/mo** (1,000 calls, $0.005/overage); SMME Pass **$49/mo** (10,000 calls, $0.003); Pro Pass **$499/mo** (500,000 calls, $0.003); Enterprise custom (500k+). Includes Transcribe + Converse + Translate, no rate limits. 🚩 Page still carries "exclusive limited pricing until **March 2025**" — **stale, confirm directly.** | **English, Afrikaans, isiZulu, Sesotho** only. Other SA official languages and Sub-Saharan languages listed as "to come". No accuracy or latency figures published. | [lelapa.ai/about/pricing](https://lelapa.ai/about/pricing/), [products/vulavula](https://lelapa.ai/products/vulavula/) |
| **Lelapa InkubaLM** | open-weights small LM (no hosted API pricing found) | — | [lelapa.ai](https://lelapa.ai/blog) |
| **Jacaranda Health UlizaLlama** | open source, **no commercial API pricing published** | Swahili + 5 African languages | [jacarandahealth.org](https://jacarandahealth.org/jacaranda-launches-open-source-llm-in-five-african-languages/) |
| **Masakhane / MMS / XLS-R / W2v-BERT** | self-host only — cost = your GPU | see §3.2 benchmark: Swahili 11.36% WER, Afrikaans 2.11%, Zulu 7.89% | [arXiv 2512.10968](https://arxiv.org/html/2512.10968v1) |
| **AWS / Azure African-language offerings** | no dedicated African-language LLM product found. Azure's African-language strength is in **Speech** (§3.2), not LLMs. | | |

Vulavula's per-call model is unusual and worth stress-testing: at $0.003/call it is cheap for short utterances but the pricing does not scale with audio duration, so long-form transcription is unusually cheap and short turns unusually expensive relative to per-minute vendors.

---

## 7. WebRTC Media Infrastructure

| Provider | Pricing | Source |
|---|---|---|
| **LiveKit Cloud** | WebRTC participant-min: Build 5,000 incl.; Ship 150,000 incl. then **$0.0005/min**; Scale 1.5M incl. then **$0.0004/min**. Bandwidth (downstream): Build 50 GB; Ship 250 GB then **$0.12/GB**; Scale 3 TB then **$0.10/GB**. Plans $0 / from $50 / from $500 per month. Agent min $0.01. SIP $0.004→$0.003/min. | [livekit.com/pricing](https://livekit.com/pricing) |
| **Daily (Video SDK)** | Video+audio **$0.0015–$0.004 / participant-min**; **audio-only $0.00036–$0.00099 / participant-min**. Graduated: first 10,000 min free; 10k–100k $0.0040; 100k–500k $0.0037 (7% off); 500k–1M $0.0034 (15%); 1M–10M $0.0030 (25%); up to 63% off above 50M min/mo. Recording: video **$0.01349/min**, audio **$0.005/min**. | [daily.co/pricing/video-sdk](https://www.daily.co/pricing/video-sdk/) |
| **Pipecat Cloud** | see §5.2 — **Daily WebRTC voice 1:1 is free**; voice+video $0.004/participant-min | [pipecat-cloud](https://www.daily.co/pricing/pipecat-cloud/) |
| **Cloudflare Realtime (SFU + TURN)** | **$0.05 / GB egress**, with **1,000 GB free tier** shared across SFU and TURN. Traffic between Realtime TURN and Realtime SFU / Stream WHIP-WHEP is **not double-charged**. | [developers.cloudflare.com/realtime/sfu/pricing](https://developers.cloudflare.com/realtime/sfu/pricing) |
| **Amazon Chime SDK** | **$0.0017 / attendee-min** (audio or video). Standard sessions up to 250 participants, 720p video, 1080p screen share; HD up to 25 participants, 1080p, 4K share. Media replication $0.0085/min per destination; live connector $0.09/stream-min; media capture $0.0125/min; concatenation $0.002/min. | [chime-sdk/pricing](https://aws.amazon.com/chime/chime-sdk/pricing/) |
| **Twilio Programmable Video** | ⚠️ **EOL was REVERSED.** Twilio announced 5 Dec 2026 shutdown in March 2024, then on **21 Oct 2024** stated: "we've reversed our earlier decision to retire Twilio Video in 2026." It **remains a standalone product**; existing customers need no changes. Per-minute rates not fetched. | [Twilio changelog](https://www.twilio.com/en-us/changelog/-twilio-video-will-remain-a-standalone-product) |
| **Janus / mediasoup self-hosted** | No vendor pricing exists (open source). Cost = compute + egress — see derivation below. | |

### 7.1 Self-hosted SFU cost per concurrent call — my derivation, not a vendor price

Assumptions, stated so you can re-run them: Opus voice at **24 kbps per direction**; a 1:1 voice-AI call (human + agent) means the SFU egresses **48 kbps**, i.e. 6 KB/s = **21.6 MB per call-hour**.

| Hosting | Bandwidth cost per call-hour | Per call-minute |
|---|---|---|
| Cloudflare Realtime at $0.05/GB | 21.6 MB × $0.05/1024 MB = **$0.00106** | **$0.0000176** |
| Hetzner / OVH dedicated (unlimited traffic on 1 Gbit/s) | **€0 marginal** | €0 |
| LiveKit Cloud Scale ($0.10/GB + 2 × $0.0004/participant-min) | $0.00211 bandwidth + $0.048 participant = **$0.0501** | **$0.00084** |
| Daily audio-only ($0.00036–$0.00099/participant-min × 2) | $0.0432–$0.1188 | $0.00072–$0.00198 |
| Chime SDK ($0.0017/attendee-min × 2) | $0.204 | $0.0034 |

Compute, not bandwidth, is the binding constraint on self-hosting. A 1 Gbit/s port carries **~20,800 concurrent audio streams** by bandwidth alone; real mediasoup deployments are CPU-bound (roughly 500 consumers per worker core) well before that. Taking OVH **RISE-L at $177/mo** (16c/32t, 128 GB, 1 Gbps — [ovhcloud.com/en/bare-metal/prices](https://www.ovhcloud.com/en/bare-metal/prices/)) and assuming a conservative **1,000 concurrent calls** per box: **$0.177 per concurrent call per month**, or about **$0.00025 per call-minute** at 40% utilisation.

**So self-hosted SFU is ~3–13× cheaper per minute than LiveKit/Daily and ~14× cheaper than Chime — but only above roughly 500–1,000 concurrent calls**, below which the fixed $177/mo plus SRE cost dominates. Cloudflare Realtime at $0.05/GB with 1 TB free is the most attractive middle path for voice: 1,000 free GB covers **~46,000 free call-hours** of audio-only traffic, and the marginal rate thereafter ($0.0000176/min) is negligible. For a bootstrapping African voice platform, Cloudflare Realtime is the standout — it removes SFU cost from the model almost entirely.

---

## 8. Cloud Infrastructure Baseline

### 8.1 Regional pricing premium

| Region | Avg on-demand $/hr (all-instance blended) | Premium vs eu-west-1 | Source |
|---|---|---|---|
| **af-south-1 (Cape Town)** | **$0.28915** | **+14.8%** | 🚩 [cloudprice.net/aws/regions](https://cloudprice.net/aws/regions), 36 regions, dated 19 Aug 2026 |
| eu-west-1 (Ireland) | $0.25178 | baseline | same |
| me-central-1 (UAE) | $0.28596 | +13.6% | same |
| me-south-1 (Bahrain) | $0.28905 | +14.8% | same |
| us-west-2 (Oregon, cheapest overall) | $0.24119 | −4.2% | same |
| **AWS Egypt region** | **does not exist** — no Egypt region in the 36-region list | — | same |

🚩 This is a blended index from a third-party aggregator, not a per-SKU AWS quote. **AWS's own pricing pages for [EC2](https://instances.vantage.sh/) and [RDS](https://aws.amazon.com/rds/postgresql/pricing/) render prices client-side and are not machine-readable**, and `af-south-1` per-instance figures could not be confirmed first-party. Treat **~+15% for Cape Town over Ireland** as directional. Also note the historical Cape Town pattern of *reduced service availability*, which usually costs more than the price premium.

- **Azure South Africa North**: exists as a region, but Azure Speech prices are not published anywhere public (§3.1), and the retail price API is robots-disallowed. **not published.**
- **GCP africa-south1 (Johannesburg)**: exists, but [cloud.google.com/compute/all-pricing](https://cloud.google.com/compute/all-pricing) defers all figures to the calculator. Region-specific `n2-standard-4` / `e2-standard-4` rates and africa-south1 egress: **not published** in fetchable form.
- **Amazon Connect in af-south-1**: supported but feature-reduced, and South-Africa-only for numbers (§1.4).

### 8.2 Bootstrapper alternatives (dedicated / VPS)

| Provider | Config | Monthly | Source |
|---|---|---|---|
| **OVH RISE-S** | Ryzen 7 9700X 8c/16t, 64 GB, 2×512 GB NVMe, 1 Gbps | **$77** | [ovhcloud.com/en/bare-metal/prices](https://www.ovhcloud.com/en/bare-metal/prices/) |
| OVH RISE-M | Ryzen 9 9900X 12c/24t, 64 GB, 2×512 GB NVMe | **$118** | same |
| OVH RISE-L | Ryzen 9 9950X 16c/32t, 128 GB, 2×960 GB NVMe | **$177** | same |
| OVH RISE-XL | EPYC 9455 48c/96t, 128 GB, 2×1.92 TB NVMe, 1–3 Gbps | **$354** | same |
| OVH Advance-1 2024 | EPYC 4244P 6c/12t, 32–192 GB, 25 Gbps private | from **$136** | same |
| OVH Scale-i1 2024 | Xeon Gold 6426Y 16c/32t, 128 GB–1 TB, 50 Gbps private | from **$638** | same |
| **Hetzner AX102** | Ryzen 9 7950X3D 16c, 128–192 GB DDR5 ECC, 2×1.92 TB NVMe, **unlimited traffic** on 1 Gbps | **price not rendered on page** 🚩 | [hetzner.com/dedicated-rootserver/ax102](https://www.hetzner.com/dedicated-rootserver/ax102/) |
| Hetzner AX41 / AX42 / AX162 | Ryzen 5 3600 64 GB / Ryzen 7 PRO 8700GE 64 GB DDR5 ECC / EPYC 9454P 48c 128–512 GB | prices not rendered 🚩 | [matrix-ax](https://www.hetzner.com/dedicated-rootserver/matrix-ax/) |
| ⚠️ **Hetzner price rise 15 Jun 2026** | Large increases across cloud and dedicated. Examples: **CCX13 €15.99→€42.99/mo (+169%)**; **CPX62 €50.49→€129.99/mo (+157%)**; CAX11 €4.49→€5.99; USA CPX51 €77.99→€237.99; Singapore CCX63 €626.99→€1,036.49. Dedicated monthly prices and setup fees rose in Falkenstein, Helsinki, Nuremberg. | | [docs.hetzner.com price-adjustment](https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/) |
| **Contabo** | plan prices **not published** in fetchable form (JS-rendered) | | [contabo.com/en/vps](https://contabo.com/en/vps/) |

**The Hetzner repricing of June 2026 materially changes the bootstrapper calculus** — dedicated-CPU cloud instances rose up to ~170%, which erases much of Hetzner's historical advantage over OVH. On currently published numbers **OVH RISE is the better bootstrapper buy**, and it is the only one of the three with fully published prices.

### 8.3 Managed data services

| Service | Pricing | Source |
|---|---|---|
| **Neon** | Free $0 (100 CU-hr, 0.5 GB/project). Launch **$0.106/CU-hr**; Scale **$0.222/CU-hr**. Storage **$0.35/GB-mo** both. Branches $1.50/branch-mo; instant restore $0.20/GB-mo. Metered hourly, no monthly minimum; invoices <$0.50 uncollected. | [neon.com/pricing](https://neon.com/pricing) |
| **Supabase** | Free $0 (500 MB DB, 50k MAU, 5 GB egress, 1 GB storage). Pro **$25/mo** + $10 compute credit (8 GB DB, 100k MAU, 250 GB egress, 100 GB storage). Team **$599/mo**. Compute add-ons: Micro $10 → Small $15 → Medium $60 → Large $110 → XL $210 → 16XL $3,730/mo (256 GB, 64-core ARM). Overage: DB **$0.125/GB**, MAU $0.00325, **egress $0.09/GB**, storage $0.0213/GB. | [supabase.com/pricing](https://supabase.com/pricing) |
| **RDS / Aurora** | per-instance rates for af-south-1 / eu-west-1 **not published** in fetchable form | [aws.amazon.com/rds/postgresql/pricing](https://aws.amazon.com/rds/postgresql/pricing/) |
| **TigerData (Timescale)** | Performance: compute from **$30/mo**, storage **$0.177/GB-mo**, ≤4 services, 8 CPU/32 GB, 3-day PITR. Scale: from **$36/mo**, **$0.212/GB-mo**, unlimited services, 32 CPU/128 GB, 14-day PITR, read replicas + multi-node HA. Tiered/cold storage **$0.021/GB-mo**. Rates reflect claimed 5× compression. | [tigerdata.com/pricing](https://www.tigerdata.com/pricing) |
| **Confluent Cloud** | eCKU-hr: Basic first free then **$0.14**; Standard **$0.75**; Enterprise **$1.75–2.25**; Freight **$2.25** (min 2 eCKU). Ingress/egress per GB: Basic $0.05; Standard $0.035–0.050; Enterprise $0.020–0.050; Freight $0.014–0.030. Storage **$0.08/GB-mo** (Freight $0.03). Est. monthly floor: Basic $0, Standard ~$385, Enterprise ~$895, Freight $2,300. **No African region mentioned.** | [confluent.io/confluent-cloud/pricing](https://www.confluent.io/confluent-cloud/pricing/) |
| **WarpStream** | Write per GiB uncompressed, tiered: **$0.01** (first 50 TiB/mo) → $0.0075 → $0.0055 → $0.004 → **$0.003** (>7,800 TiB). Storage per GiB: **$0.01** → $0.0085 → $0.0075 → $0.006 → **$0.004** (>1,800 TiB). Control-plane: Dev **$100/mo**, Fundamentals **$500**, Pro **$1,500**, Enterprise custom. Cluster minutes $0.0345–$0.52083 per 15-min interval, charged only when receiving traffic. | [warpstream.com/pricing](https://www.warpstream.com/pricing) |
| **Redpanda Cloud** | fetch failed (server error) — **not obtained** | [redpanda.com/pricing](https://www.redpanda.com/pricing) |
| **ClickHouse Cloud** | Basic from **$66.52/mo** (1 replica × 8 GiB, 2 vCPU); Scale from **$499.38/mo** (2+ replicas, autoscaling); Enterprise custom. Billed per minute in 8 GB RAM increments. Example: Scale 2×8 GiB always-on **$436.95/mo**; 1 TB storage **≈$50.60/mo**. Storage same across tiers, varies by region/CSP. **No African regions listed.** | [clickhouse.com/docs/cloud/manage/billing](https://clickhouse.com/docs/cloud/manage/billing) |
| **Tinybird** | Free $0; Developer **$49/mo** (shared, 0.5 vCPU); SaaS custom (shared to 32 vCPU); Enterprise custom (dedicated). Storage **$0.058/GB**. Compute overage **$0.0002/vCPU-second**. Egress: intra-cloud $0.01/GB, inter-cloud $0.10/GB, private networking $0.016/GB. | [tinybird.co/pricing](https://www.tinybird.co/pricing) |

**WarpStream at $0.01/GiB written with a $100/mo Dev control plane is dramatically cheaper than Confluent** (Standard floor ~$385/mo + $0.035–0.050/GB) for an early-stage event backbone — roughly a 4× lower floor and 3.5–5× lower marginal cost. Neither Confluent nor ClickHouse Cloud offers an African region, so expect cross-continent latency on managed streaming/analytics regardless of vendor.

---

## 9. Observability / LLM Observability

| Vendor | Pricing | Source |
|---|---|---|
| **Grafana Cloud** | Free: 10k active series, 50 GB each of logs/traces/profiles (14-day retention), 2,232 host-hr + 37,944 container-hr K8s, 3 active users. Pro: **$19/mo platform fee**; metrics from **$6.50/1k series** (10k incl.); logs/traces/profiles **$0.050/GB process + $0.400/GB write + $0.100/GB retain** (50 GB incl.); visualization from **$8.00/active user**. Enterprise: **$25,000/yr minimum commit**. | [grafana.com/pricing](https://grafana.com/pricing/) |
| **Datadog** | Infra Pro **$15/host/mo** annual ($18 on-demand); Infra Enterprise **$23** ($27). APM **$31/host/mo** with Infra ($36 standalone); APM Pro **$35** ($41); APM Enterprise **$40** ($47). Logs: ingest **$0.10/GB**, standard indexing **$1.70/million events** ($2.55 on-demand), Flex storage **$0.05/million events stored** ($0.075). AI Credits from **$500 per 500 credits/mo** ($1.30/credit on-demand). **LLM Observability and Synthetics pricing not on the page.** | [datadoghq.com/pricing](https://www.datadoghq.com/pricing/) |
| **Better Stack** | Free $0 (10 monitors, 1 status page, 100k exceptions, 5k replays). Responder **$29/license/mo** annual ($34 monthly). Logs+traces ingest **$0.10/GB** annual ($0.15 monthly), high-volume tier $0.35/GB; retention **$0.05/GB/mo** ($0.08). Metrics 30 GB incl., retention **$0.50/GB/mo** ($0.75). Bundles: Nano $25/mo (40 GB each), Micro $100 (160 GB), Mega $210 (340 GB), Tera $420 (700 GB). Monitors $21/mo per 50 extra; heartbeats $17/mo per 10; Playwright $1/100 min. Errors $0.000050/exception; replays $0.00150/session. 30-day default retention. | [betterstack.com/pricing](https://betterstack.com/pricing) |
| **SigNoz** | Cloud Teams from **$49/mo** (≈163 GB logs/traces or 490M metric samples included). Logs **$0.30/GB**, traces **$0.30/GB**, metrics **$0.10/million samples**. Retention: logs/traces 15d default → 30/90/180d/1yr; metrics 1mo → 3/6/13mo. Enterprise from **$4,000/mo**. Community edition free self-hosted. Startup discount **$19/mo** (50% off). | [signoz.io/pricing](https://signoz.io/pricing/) |
| **Langfuse** | Hobby **free** (50k units/mo, 30-day access, 2 users); Core **$29/mo** (100k units, 90-day, unlimited users); Pro **$199/mo** (100k units, 3-year access, higher limits); Enterprise **$2,499/mo** (custom throughput, audit logs, SCIM). Overage **$8/100k units**, lower with volume. Self-host guides for Docker Compose, K8s/Helm, AWS, GCP, Azure. | [langfuse.com/pricing](https://langfuse.com/pricing) |
| **LangSmith** | Developer **$0/seat** (5k base traces/mo then PAYG); Plus **$39/seat/mo** (10k base traces then PAYG); Enterprise custom. Base traces 14-day retention; extended 400-day (upgrade fee). Uses an LCU/LSU model at **$1.00/LSU**. 🚩 **Per-trace overage rate not itemised.** | [langchain.com/pricing-langsmith](https://www.langchain.com/pricing-langsmith) |
| **Braintrust** | Starter **free** ($10 model credits, 1 GB processed then **$4/GB**, 10k scores then **$2.50/1k**, 14-day retention). Pro **$249/mo** ($249 credits, 5 GB then **$3/GB**, 50k scores then **$1.50/1k**, 30-day then $0.50/GB/mo). Enterprise custom. Unlimited users/projects/datasets/experiments on all tiers. Startups may get 6–12 months free Pro. | [braintrust.dev/pricing](https://www.braintrust.dev/pricing) |
| **Helicone** | Hobby free (10k requests, 1 GB); Pro **$79/mo**; Team **$799/mo**; Enterprise custom (on-prem). All include 10k free requests + 1 GB. 🚩 **Per-request/per-token overage not disclosed** — calculator or sales only. | [helricone.ai/pricing](https://www.helicone.ai/pricing) |
| **Arize Phoenix** | Described only as "open-source, local-first platform for tracing, evaluation, experimentation, prompt iteration." **No pricing tiers, per-span or per-GB rates published.** | [phoenix.arize.com/pricing](https://phoenix.arize.com/pricing/) |
| **OpenTelemetry self-hosted** | No licence cost (CNCF project). Cost = the compute/storage you run it on — see §8.2 (OVH RISE-S $77/mo) plus a ClickHouse or Prometheus/Loki backend. | — |

**Cheapest credible LLM-observability path: Langfuse Core at $29/mo for 100k units, or self-hosted Langfuse on a $77/mo OVH box.** Datadog's $15–23/host plus $1.70/million indexed log events is 1–2 orders of magnitude more expensive at contact-centre log volumes, and its LLM Observability pricing isn't even public — a poor fit for a cost-sensitive African build. SigNoz at $19/mo (startup) for ~163 GB is the strongest general-purpose APM value, and it is OTel-native so it doesn't lock you in.

---

## Cross-cutting flags and caveats

**Where I could only get third-party or stale numbers (🚩):**
- Amazon Nova Sonic token prices (AWS's own pages don't render them) — and the model is **deprecating September 2026**.
- Groq per-model rates (Groq's own pricing page renders no figures).
- DeepSeek V4 rates (official page reachable only via a mirror; a price rise is signalled with no rates or date).
- OpenAI TTS rates (no longer surfaced on OpenAI's own pricing page).
- Deepgram Flux ASR per-minute rates; and the "Flux TTS $0.045/1k chars" row on Deepgram's pricing page looks like a parse/page error since Flux is an ASR model.
- WhatsApp African rate card (Meta's is login-gated). South Africa is triple-corroborated; Nigeria/Kenya/Egypt are single-source.
- AWS af-south-1 vs eu-west-1 premium (blended index, not per-SKU).
- Lelapa Vulavula pricing still labelled "limited pricing until March 2025."
- African wholesale termination rates (aggregator, "subject to frequent adjustment").

**Genuinely not published anywhere public:**
Azure AI Speech (all rates — JS placeholders on every locale page, retail price API robots-disallowed); Vonage, Plivo, Infobip, Sinch and Bird African voice rates; Bandwidth international rates; Telnyx African per-minute rates; Amazon Connect per-country telephony; Hetzner and Contabo current list prices (JS-rendered); Redpanda Cloud (fetch failed); Helicone and LangSmith per-unit overages; Arize Phoenix tiers; Cartesia and PlayHT per-character rates; Cartesia/Rime/PlayHT/Aura African language coverage.

**Internal contradictions worth resolving before committing:**
- Twilio Nigeria: SIP trunking page says no voice-enabled numbers in the locale; the regulatory guidelines page describes buying Nigerian mobile numbers.
- Africa's Talking: the voice pricing page quotes rates for 7 countries; the coverage page lists Voice in only 3 (KE, UG, NG).
- Africa's Talking South Africa inbound of ZAR 0.0017/min is implausible as a per-minute figure.
- WhatsApp aggregators present Meta's post-July-2025 per-message rates under per-conversation labels.
- Bedrock Claude 3.5 Sonnet ($6/$30) is 3× Anthropic first-party Sonnet 5 ($2/$10).

**The three findings that should most shape the build:**
1. **Telephony, not AI, is the cost driver in Africa.** Nigerian/Kenyan termination is 16–20× cheaper on a domestic aggregator than on Twilio, and at Twilio rates telephony is ~94% of a voice-AI minute. Per-country local termination with CPaaS fallback is the only economical architecture; and if you do use Twilio in South Africa, pinning to the Twilio-ZA POP is worth 8–14×.
2. **No single speech vendor covers African languages.** The price-leading STT vendors support almost none; Google Chirp covers 11 indigenous languages but no African-accented English; Azure is alone in offering en-NG/en-KE/en-ZA/en-GH but publishes no prices. Plan for a multi-vendor STT router, and treat indigenous-language **TTS as a build** — commercial coverage is effectively one Afrikaans voice and one South African English voice.
3. **WhatsApp is closed to iGaming in Africa.** No African country is on Meta's permitted RMG list, and even approved businesses cannot promote or transact. Any gambling-vertical plan that assumes WhatsApp acquisition needs to be re-based on voice and SMS.

agentId: aea50d86ed872fe4b (use SendMessage with to: 'aea50d86ed872fe4b', summary: '<5-10 word recap>' to continue this agent)
<usage>subagent_tokens: 177590
tool_uses: 195
duration_ms: 1702991</usage>