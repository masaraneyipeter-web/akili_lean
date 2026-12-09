# PART XXI — COMMERCIAL MODEL

**Status:** Binding on pricing, packaging and contract structure. Conforms to Part 0 v1.1, decisions **D6** (pricing architecture and the Resolution Ledger) and **D7** (margin sits in compliance and language SKUs), and to the Verified / Contained / Assisted definitions in §0.14.
**Cost basis:** Part XX (Infrastructure Cost Model) did not exist at the time of writing. Every cost figure in §8 and §13 is therefore derived from `research/vendor_pricing_research.md` with assumptions stated in §8.1. When Part XX lands, §8 is the document that must be re-checked, and any divergence is an ADR.
**Currency convention:** all prices are USD list unless a local-currency table says otherwise. FX rates used are stated in §7.

---

## 21.1 The pricing problem, stated honestly

### 21.1.1 The central arithmetic

Everything in this document follows from one calculation, which the market research states plainly and which Part 0 D6 adopts as binding.

| Input | Value | Source |
|---|---|---|
| South African contact-centre agent, experienced (1–3 yr) | **R8,500–R12,000 / month** basic | ShiftMate 2026, via research §3.3 |
| USD/ZAR | 16.179 (20 Aug 2026) | vendor research FX note |
| Basic salary in USD | R8,500 ÷ 16.179 = **$525**; R12,000 ÷ 16.179 = **$742** | derived |
| Fully-loaded multiplier (employer taxes, benefits, night allowance +10–25%, shrinkage-adjusted supervision, facilities) | ×0.85 to ×1.1 on basic for the *loaded but shrinkage-unadjusted* figure used in D6 | D6 states $450–$650/month fully unloaded; we adopt it |
| Contacts handled per agent per month | **~1,000** | D6, research §2 implications |
| **Implied human cost per contact** | $450 ÷ 1,000 = **$0.45**; $650 ÷ 1,000 = **$0.65** | derived; D6 states **$0.50–$0.70** and we use that band |

Now place the Western AI-outcome price list against that number.

| Vendor | Published or reported per-resolution price | Multiple of a Johannesburg human contact at $0.60 | Published by vendor? |
|---|---|---|---|
| **Crescendo** | **$2.99** | **4.98×** | Yes — vendor page |
| **Salesforce Agentforce** | **$2.00 / conversation** (outcome-agnostic) | 3.33× | Yes — vendor page + press release |
| **Sierra** | ~**$1.50** | 2.50× | No — third-party |
| **Zendesk Automated Resolutions** | **$1.20 committed / $1.50 overage** | 2.00× / 2.50× | **No — third-party contract analysis.** Zendesk does not publish an AR rate |
| **Lorikeet** | **$0.80–0.95** text, **$1.20–1.50** voice | 1.33–1.58× / 2.00–2.50× | Yes — vendor article |
| **Intercom Fin** | **$0.99 / outcome** | 1.65× | Yes — vendor page |
| **Yellow.ai** | **$0.99** | 1.65× | Third-party |
| **Ada** | **$1.00–3.50** | 1.67–5.83× | No — third-party |
| **Freshworks Freddy AI Agent** | **$0.49 / session** ($49 per 100 after 500 free) | 0.82× | Yes — vendor page |
| **HubSpot Breeze** | **$0.45 effective** (50 credits × $9.00/1,000) | 0.75× | Yes — derivable from vendor page |
| **Forethought** | ~**$0.12 / deflection** | 0.20× | No — third-party |

Six of the eleven AI-outcome prices in the market are **more expensive than employing a human being in Nairobi or Johannesburg to do the same work.** That is not a marketing problem or a positioning problem. It is an arithmetic wall. A Kenyan bank's procurement team can run this calculation on the back of an envelope in the first meeting, and it will.

### 21.1.2 The other half of the wall: seat prices

| Vendor / tier | List / seat / mo | As % of a $525 SA agent basic | As % of a $650 fully-loaded agent |
|---|---|---|---|
| Zendesk Suite Team | $55 | 10.5% | 8.5% |
| Genesys Cloud CX 1 | $75 | 14.3% | 11.5% |
| Genesys Cloud CX 2 / Zendesk Suite Pro | $115 | 21.9% | 17.7% |
| Genesys Cloud CX 3 | $155 | 29.5% | 23.8% |
| Five9 Core (per *concurrent* seat) | $159 | 30.3% | 24.5% |
| Talkdesk Industry Experience Clouds | $225 | 42.9% | 34.6% |
| Genesys Cloud CX 4 | $240 | 45.7% | 36.9% |
| NICE Ultimate Suite *(3P)* | $249 | 47.4% | 38.3% |
| Zendesk fully loaded (Suite Pro + Copilot + WEM + Contact Center) | $298 | 56.8% | 45.8% |
| Salesforce Agentforce 1 Service | $550 | 104.8% | 84.6% |

An operator whose largest line item is a $525-basic agent will not spend a further $240 on the software that agent uses. In a US contact centre at $18–25/hour (~$3,100–4,300/month fully loaded) Genesys CX 4 at $240 is **5.6–7.7%** of the agent — an easy signature. The identical product in Johannesburg is **37–46%**. **The incumbent price list is not expensive in Africa because of greed; it was constructed against a labour cost five to eight times higher.** That is why Genesys and NICE penetration outside enterprise South African financial services is thin, and it is the gap a challenger occupies.

### 21.1.3 What can actually clear

Take the seat side first. If the platform fee must sit at **3–8% of agent cost** — the ratio a Western buyer implicitly accepts — then:

| Agent fully-loaded cost | 3% | 5% | 8% |
|---|---|---|---|
| $450 (SA entry / Kenya senior) | $13.50 | $22.50 | $36.00 |
| $550 (SA experienced) | $16.50 | $27.50 | $44.00 |
| $650 (SA specialist) | $19.50 | $32.50 | $52.00 |

That derivation produces the **$15–$45/seat/month** envelope the research states and Part 0 adopts, and it is the reason our Core Platform tiers land at **$19 / $29 / $45**. Note what the band excludes: at $45 we are already at 8% of a well-paid South African agent and above 8% of a Kenyan one. There is no room above $45 for the *platform*.

Now the outcome side. If a human contact costs $0.50–0.70 and a buyer needs a visible saving rather than a wash, the AI price must clear at a **discount deep enough to survive a procurement challenge**. A 50% saving is arguable; a 25% saving is not worth the implementation risk to a CFO who has never bought AI before. At $0.60 human cost:

| Discount to human | Implied resolution price | Verdict |
|---|---|---|
| 25% | $0.45 | Too thin. The buyer prices in change risk and refuses. |
| 50% | $0.30 | Defensible for **voice**, where AI genuinely substitutes a 4–7 minute call. |
| 65% | $0.21 | Comfortable. |
| **75%** | **$0.15** | **The digital headline.** "Four times cheaper than a human" survives any meeting. |
| 85% | $0.09 | Below our own cost floor at low volume (§8). |

This is the origin of D6's **$0.10–$0.35** band, and §21.3 and §21.4 place digital at the bottom of it and voice at the top, for reasons that are cost-driven, not marketing-driven.

### 21.1.4 The value proposition is not labour arbitrage — say so out loud

**So the pitch is not "cheaper than your agents."** It is five things that money cannot buy from a hiring manager in Nairobi:

| Value driver | Why it is not labour arbitrage | Quantified anchor |
|---|---|---|
| **Capacity on demand** | Peak handling without hiring, training or the 30%+ annual attrition that follows over-hiring. Erlang C punishes under-staffing convexly; AI is the only elastic tier. | Occupancy above 85% "reliably triggers CSAT decline and a spike in agent attrition within 90 days" (research §5.2); teams at 78% retain agents ~20% longer |
| **24×7 coverage** | A night shift in South Africa costs +10–25% of base (R500–R2,500/month) *and* has a transport-window feasibility problem (Part IX §9.5.3). An AI night shift has neither. | Night allowance R500–R2,500/agent/month is a hard, published cost |
| **Language coverage** | You cannot hire a Yoruba-speaking, Hausa-speaking, Swahili-speaking, French-speaking night shift in one building. Nine of eleven SA official languages are low-resource; commercial systems translate to English rather than reasoning natively. | Drop-off "significantly higher when customers encounter robotic or foreign accents" (Untapped AI, research §3.4) |
| **Compliance and consistency** | An AI agent that has never once failed to deliver the AI disclosure, never once read a PAN into a recording, and never once up-sold a self-excluded player is worth more to a licensed operator than the labour it replaces. | PCI **SAQ D = 329 controls vs SAQ A = 22**; EU AI Act Art. 50 penalties to **€15m / 3% turnover**, live since 2 Aug 2026 |
| **Auditability** | Every AI turn carries a confidence score, a pinned prompt version, a provenance chain and a disclosure record. No human floor produces that evidence. | §0.10 AI behaviour contract; MGA Art. 19 two-year interaction audit trail |

**The commercial consequence, stated once so it is not re-litigated:** we do not lead with cost per resolution. We lead with capacity, coverage, language and compliance, and we *close* on cost per resolution because it happens also to be cheaper. Reversing that order turns every deal into a price negotiation we do not need to have.

---

## 21.2 Competitive price landscape

### 21.2.1 Seat-priced platforms — the full list

Vendor-published prices in **bold**; third-party-reported prices marked *(3P)*; quote-only marked **not published**.

| Vendor | List / user / month (vendor-published in **bold**; *(3P)* = third-party) | Model note |
|---|---|---|
| **Genesys Cloud CX** | CX 1 **$75** · CX 2 **$115** · CX 3 **$155** · CX 4 **$240** | annual commit; CX 4 adds +30 named / +39 concurrent AI tokens per agent/mo |
| **NICE CXone Mpower** | Digital $71 · Voice $94 · Omnichannel $110 · Essential $135 · Core $169 · Complete $209 · Ultimate $249 — all *(3P)* | AI bundled at Ultimate; per-copilot/autopilot session rates **not published** |
| **Five9** | Digital **$119** · Core **$159**, per **concurrent** seat; Plus/Pro/Enterprise **not published** | Concurrent-seat pricing is a hidden 1.4–1.8× uplift on real headcount. 3,000 AI min per bundled seat, overage **not published** |
| **Talkdesk** | Digital Essentials **$85** · Voice Essentials **$105** · Elite **$165** · Industry Experience Clouds **$225** | AI add-on rates **not published** |
| **Cisco Webex CC** | **not published** | historic $150/agent + $150/IVR port + ~$12 PSTN + $75k onboarding *(3P)* |
| **8x8 Contact Center** | **not published** | quote-only |
| **RingCentral RingCX** | $65 *(3P)* | annual |
| **Zoom Contact Center** | Essentials $69 · Premium $99 · Elite $149 — *(3P)* | annual |
| **Twilio Flex** | **$1.00 / active user hour** · **$150 / named user** · **$35 / monthly active user** + metered usage | 5,000 complimentary active user hours, one-time. The $35 model is the only sub-$40 seat in the Western market, and it is not really a seat |
| **Salesforce Service Cloud** | Starter **$25** · Pro **$100** · Enterprise **$175** · Unlimited **$350** · Agentforce 1 Service **$550** | |
| **Zendesk** | Suite Team **$55** · Suite Professional **$115** · Suite Enterprise **not published**; **+$50** Copilot, **+$50** WEM, **+$83** Contact Center | Suite Pro + all three add-ons = **$298/agent/month** before a single Automated Resolution is billed — **57% of a South African agent's basic salary for software alone.** Quote this number to any buyer who mentions Zendesk |
| **Freshdesk** | Growth **$19** · Pro **$55** · Enterprise **$89** | annual; Freddy Copilot **+$29/agent** |
| **Intercom** | Essential **$29** · Advanced **$85** · Expert **$132** | Fin billed separately per outcome |
| **HubSpot Service Hub** | Starter **$7** (annual) · Pro **$90** · Enterprise **$150** | |
| **Pylon** | Starter **$59** · Professional **$89** · Enterprise **$139** | 3–7 seat minimums; AI Assistants **+$50/seat** |
| **Infobip AgentOS** | **from $530/month incl. 30 seats** + AI credits = **$17.67/seat** | **The only incumbent already inside our band**, from a vendor with real African CPaaS presence. Its weakness is the **$0.07456/interaction** outbound processing fee — at 1,000 contacts/agent/month that is a further **$74.56/agent/month** if outbound-heavy. The competitor to beat on outcome alignment |
| **Kore.ai** | **$29/mo ≤30 agents** · **$79/mo unlimited agents**; WFM **$30/agent/mo** | $0.10/session on Advanced tiers |
| **Sprinklr Service** | **not published** | ~$50k+/yr enterprise entry *(3P)* |
| **Verint / Puzzel / Bright Pattern** | **not published** | quote-only |
| **Sinch Contact Pro** | **not published** | priced on *distinct users accessing per month*, not named seats |

### 21.2.2 Consumption-priced platforms

**Amazon Connect** is the real price floor and every seat price we quote must survive a comparison to it.

| Item | Rate | Per 1,000 contacts/agent/month |
|---|---|---|
| Voice | **$0.038 / min** | at 4.5 min AHT, 400 voice contacts = 1,800 min = **$68.40** |
| Chat | **$0.010 / message** | at 12 msg/conversation, 600 chats = 7,200 msg = **$72.00** |
| SMS / 3P messaging | **$0.014 / message** | |
| Email | **$0.080 / email** | |
| Conversational analytics (voice) | **$0.015/min** to 5M min; $0.0125 above | 1,800 min = **$27.00** |
| Screen recording | **$0.006 / min** | |
| Cases | **$0.12 / case created** | |
| Customer Profiles | **$0.005 / profile utilised daily** | |
| Performance evaluations | **$12.00 / agent evaluated / month** | **$12.00** |
| Forecasting & scheduling | **$27 / agent forecasted or scheduled / month** | **$27.00** |
| Outbound campaigns | **$0.045/min** + **$0.005/attempt** | |
| External voice connector | **$100/connector/day**; $0.032/min external voice | **$3,000/month per connector** |

### 21.2.3 AI unit-of-charge landscape

| Vendor | AI unit | Rate | Published? |
|---|---|---|---|
| **Genesys AI Experience** | **tokens** | 250 named / 350 concurrent tokens per org/month included; CX 4 adds +30/+39 per agent. Voice bots **1 token per 17 minutes**; digital bots 1 per 51 sessions; virtual agent 2 per session; messaging 1 per 400 messages; AI scoring 1 per 20 evaluations; ~**$1.00 per additional token** *(3P)* | Structure vendor-published; the per-feature table and $1.00 rate are **third-party** |
| **NICE Mpower** | copilot / autopilot session | **not published** | No |
| **Five9** | AI minutes | 3,000 per bundled seat; overage **not published** | No |
| **Talkdesk** | folded into tiers | **not published** | No |
| **Twilio Flex Agent Copilot** | voice minute / digital message | **$0.035 / voice min**; **$0.005 / digital message** | **Yes** |
| **Salesforce Agentforce** | conversation **or** action | **$2.00 / conversation**, or Flex Credits **$500 per 100,000**; **1 action = 20 credits = $0.10/action** | **Yes** |
| **Zendesk** | Automated Resolution | **$1.20 committed / $1.50 overage** *(3P)*; allowances 5/10/15 AR per agent/month on Team/Pro/Enterprise; hard annual cap **10,000 Verified Resolutions**. **Three tiers since May 2026: Verified (billed), Contained (free), Assisted (free)** | Structure yes; **rate no** |
| **Intercom Fin** | outcome | **from $0.99 per outcome** | **Yes** |
| **Freshworks Freddy** | session | 500 free, then **$49 per 100 = $0.49/session**; Copilot **$29/agent/mo**; day passes $2/$7/$12 | **Yes** |
| **HubSpot Breeze** | resolution | **50 credits per resolution**, credits **$9.00/1,000** ⇒ **$0.45/resolution**; 500/3,000/5,000 credits/month included | **Yes** (derivable) |
| **Infobip AgentOS** | interaction | **$0.07456 / interaction**, outbound only; inbound free | **Yes** |
| **Kore.ai** | session | **$0.10 / session** on Advanced | **Yes** |
| **Amazon Connect** | per min / msg / case / evaluation | see §21.2.2 | **Yes** |
| **Sierra** | resolution | ~**$1.50**; contracts from ~**$150k/yr**; implementation $50k–$200k | **No** *(3P)* |
| **Decagon** | conversation **or** resolution (customer chooses) | ~$50k/yr platform + ~$0.99/conversation; median ACV ~$386k *(3P)* | **No** |
| **Crescendo** | resolution | **from $2.99**, fully managed incl. 24×7 human backstop, KB management and QA; "Total Outcome Guarantee" | **Yes** |
| **Lorikeet** | resolution, **customer holds the veto**; escalations never charged | **$0.80–0.95** chat/email/SMS; **$1.20–1.50** voice; Coach QA **$0.25–0.30/ticket** | **Yes** |
| **Ada** | resolution | ~$30k entry, **$1.00–3.50/resolution**, median ACV ~$70k *(3P)* | **No** |
| **Forethought** | deflection | ~**$0.12/deflection** + platform; median ACV ~$59.5k *(3P)* | **No** |
| **Maven AGI** | resolution | est. $1.00–2.00 *(3P)* | **No** |
| **Yellow.ai** | resolution | **$0.99** above 500 free sessions | *(3P)* |
| **Quickchat** | resolution | **$0.50** | *(3P)* |
| **PolyAI** | voice minute | quote-only; ~$150k/yr contracts *(3P)* | **No** |
| **Parloa** | minute | **not published** | **No** |
| **Cognigy** | — | **not published**; acquired by NICE for **$955M** | **No** |

### 21.2.4 Voice-AI infrastructure — the floor under our voice SKU

| Vendor | Rate | What it includes |
|---|---|---|
| **Vapi** | **$0.05/min** platform | STT/LLM/TTS at cost, **$0 if BYO key**; 10 free concurrent lines then $10/line/mo; HIPAA $2,000/mo; ZDR $1,000/mo |
| **Bland AI** | **$0.14 / $0.12 + $299 / $0.11 + $499** per min | **Fully bundled** — no token charges, no provider pass-through. Enterprise offers dedicated infra and **on-premises** |
| **Retell AI** | **$0.07–0.31/min** | unbundled: voice infra $0.055, TTS $0.015–0.040, telephony $0.015, LLM $0.003–0.16; PII removal **+$0.01/min** |
| **Ultravox** | **$0.05/min** | SIP $0.005/min; Pro $100/mo unlimited concurrency |
| **LiveKit Agents** | **$0.01/min** agent session | Ship from $50/mo; SIP $0.003–0.004/min |
| **Pipecat Cloud** | **$0.01–0.03/min** agent hosting | Daily WebRTC voice 1:1 **free**; PSTN $0.018/min |
| **Twilio ConversationRelay** | **$0.07/min** | plus Conversation Intelligence, Orchestrator, Memory charges |
| **AssemblyAI Voice Agent API** | **$0.075/min** | managed orchestration + hosting |
| **ElevenLabs Agents** | **$0.08/min** | Speech Engine |
| **Cartesia** | **$0.06/min** + telephony $0.014 | |

Bland's **$0.11/min all-in is cheaper than Twilio's Nigerian termination alone ($0.2349/min)** — which tells you the bundle cannot include African PSTN. The relevant comparison for us is not the platform fee but the total: our derived self-assembled African voice cost in §8.1 is **$0.019/min platform + $0.004–0.030/min local termination**, against **$0.05–0.31/min platform + telephony** for every vendor above. That is the D1 dividend and it is what makes a voice resolution priced at $0.30 profitable.

### 21.2.5 Who publishes, who hides — and why publishing is itself the product

| Category | Publishes a headline rate | Hides behind "contact sales" |
|---|---|---|
| **Seat prices** | Genesys, Talkdesk, Five9 (partial), Zendesk (partial), Freshdesk, Intercom, HubSpot, Salesforce, Pylon, Kore.ai, Infobip, Twilio Flex | Cisco Webex CC, 8x8, Sprinklr, Verint, Puzzel, Bright Pattern, Sinch, NICE (all tiers third-party) |
| **AI outcome rates** | **Crescendo ($2.99), Intercom ($0.99), HubSpot ($0.45), Lorikeet ($0.80–1.50), Freshworks ($0.49), Kore.ai ($0.10), Infobip ($0.07456), Salesforce ($2.00 / $0.10 action), Twilio ($0.035/min)** | **Sierra, Decagon, Ada, Forethought, Maven AGI, Zendesk, NICE, Five9, Talkdesk, Parloa, PolyAI** |
| **African voice termination** | Twilio (11 countries), Africa's Talking (7 listed, 3 confirmed live), Chime SDK (NG inbound $0.003) | Vonage, Plivo, Infobip, Sinch, Bird, Bandwidth, Telnyx (gated PDF), Amazon Connect per-country |
| **Speech** | AssemblyAI, Deepgram, Google, AWS, OpenAI, ElevenLabs, Speechmatics, Gladia | **Azure — the only vendor with `en-NG`/`en-KE`/`en-ZA`/`en-GH`, and it publishes nothing** |

**Rule:** every SKU in §21.4 is published on the website with its unit, its rate and its inclusions. The only unpublished numbers in this commercial model are the *floors* in §21.11, which are internal.

---

## 21.3 The pricing-model decision

### 21.3.1 The seven criteria

| # | Criterion | What it means | Why it matters here |
|---|---|---|---|
| C1 | **Buyer comprehensibility** | Can a CFO with no AI experience predict next month's invoice within ±15%? | Our buyer has no procurement function and no comparable. Unpredictability kills deals before features do. |
| C2 | **Alignment with value** | Does our revenue rise only when the customer's outcome improves? | The AHT-falls-20–35% finding means seat pricing is anti-aligned: we would be paid most when we help least. |
| C3 | **Margin protection** | Does the unit price stay above unit cost across the plausible cost range? | Our cost is dominated by telephony (D1) and speech (D2), both volatile and partly unpublished (Azure). |
| C4 | **Risk transfer** | Who bears containment risk, ASR-accuracy risk and language-tier risk? | African accents and T3/T4 languages mean containment is genuinely uncertain. A pure outcome model puts all of that on us. |
| C5 | **Gameability** | Can either side manipulate the meter? | Per-conversation invites conversation splitting; per-resolution invites resolution inflation; per-minute invites stalling. |
| C6 | **Billing complexity** | What does `svc-billing` have to build, and what can it be sued over? | Every metered unit is a dispute surface and a reconciliation obligation. |
| C7 | **Incentivised behaviour** | What does the model make us build, and the customer do? | The model is a product roadmap in disguise. |

### 21.3.2 Scoring the seven candidate models

Scores: ✅ strong, ◐ mixed, ❌ weak.

| Model | C1 Comprehensible | C2 Value-aligned | C3 Margin | C4 Risk transfer | C5 Gameable | C6 Billing | C7 Behaviour | Verdict |
|---|---|---|---|---|---|---|---|---|
| **Seat** | ✅ Perfect. One number × headcount. | ❌ Inverted — AI success destroys the base | ✅ Fixed revenue, variable cost is small | ✅ All risk on buyer | ✅ Hard to game (concurrent-seat gaming aside) | ✅ Trivial | ❌ Punishes us for automating; makes WFM a revenue liability | **Necessary but insufficient** |
| **Per interaction** | ✅ Good | ◐ Rises with volume, not with success | ◐ Voice and digital have 7× different costs under one unit | ◐ | ◐ Splitting/merging conversations | ✅ Simple | ❌ We are paid for *failed* AI attempts too — indefensible | **Reject** |
| **Per minute** | ◐ Buyer cannot forecast minutes | ◐ | ✅ Tracks the actual cost driver | ✅ Buyer bears containment risk | ❌ Rewards a slow, chatty bot | ✅ Simple, carrier-grade precedent | ❌ Incentivises latency, the exact opposite of D5 | **Reject as headline; keep as fallback** |
| **Per resolution (outcome)** | ◐ Needs a definition the buyer trusts | ✅ Best in class | ◐ Only if the definition excludes failures | ❌ All containment, ASR and language risk on us | ❌ High — this is the dispute surface | ❌ Heaviest: ledger, verification, disputes, reversals | **Adopt, with the free tiers as the risk valve** |
| **Consumption / token** | ❌ Genesys tokens are the market's cautionary tale: 1 token = 17 voice minutes = 51 digital sessions = 400 messages | ❌ | ✅ | ✅ | ◐ | ◐ | ❌ Buyer cannot plan; sales cannot quote | **Reject** |
| **Platform subscription (flat, seat-agnostic)** | ✅ Excellent | ❌ | ❌ Unbounded usage on a fixed fee | ❌ All risk on us | ✅ | ✅ | ◐ Infobip's model; works only with hard usage caps | **Reject as primary; use for tenant-level SKUs** |
| **Hybrid (low seat + outcome + pass-through + add-ons)** | ◐ Three meters, but each individually clear | ✅ | ✅ | ◐ Shared | ◐ Contained by the ledger | ❌ Most to build | ✅ Rewards automation, coverage and compliance | **RECOMMENDED** |

### 21.3.3 The trend evidence, with numbers

The market is moving to outcome pricing, and this is not a vibe — three hard data points:

1. **HubSpot moved from $1.00 per conversation to $0.50 per resolution in April 2026.** A named vendor converting an outcome-agnostic unit into an outcome unit, and halving the headline number in the process. (Effective rate today is $0.45 via 50 credits at $9.00/1,000.)
2. **Zendesk split Automated Resolutions into three tiers in May 2026** — **Verified Resolution** (billed), **Contained Resolution** (free), **Assisted Escalation** (free). This is the single most defensible construct in the market because it gives the buyer two visible free categories and bills only the case where the AI demonstrably finished the job without a human. Part 0 §0.14 adopts these definitions verbatim, and §21.4 adopts the free tiers.
3. **Lorikeet gives the customer the veto** on what counts as resolved, and never charges for escalations. That is outcome pricing taken to its logical conclusion: the buyer defines the outcome.

And the reason model choice dominates everything else:

> At **10,000 monthly conversations** with a **75% resolution rate**, monthly cost ranges from **$3,750 to $15,000** depending purely on the pricing model — **a 4× spread on identical usage.** An independent 18-vendor benchmark reaches the same conclusion: *"The pricing model, not the AI, drives most of that gap."*

Let us verify that spread against real rates, because it is the argument we will make to buyers:

| Model applied to 10,000 conversations, 7,500 resolutions | Vendor rate used | Monthly cost |
|---|---|---|
| Per resolution at Crescendo | $2.99 × 7,500 | $22,425 |
| Per conversation at Salesforce Agentforce | $2.00 × 10,000 | $20,000 |
| Per resolution at Zendesk overage *(3P)* | $1.50 × 7,500 | $11,250 |
| Per resolution at Intercom Fin | $0.99 × 7,500 | $7,425 |
| Per conversation at Decagon *(3P)* | $0.99 × 10,000 | $9,900 |
| Per session at Freshworks Freddy | $0.49 × 9,500 (500 free) | $4,655 |
| Per resolution at HubSpot Breeze | $0.45 × 7,500 | $3,375 |
| Per session at Kore.ai | $0.10 × 10,000 | $1,000 |
| Per interaction at Infobip | $0.07456 × 10,000 | $746 |
| **Per Verified Resolution at AKILI digital list** | **$0.15 × 7,500** | **$1,125** |

### 21.3.4 The recommendation, and its defence

**Recommended: a four-component hybrid.**

1. **Platform fee per named seat** — low, $19–$45, inside the 3–8%-of-agent-cost envelope.
2. **Per Verified Resolution** — $0.15 digital / $0.35 voice at list, volume-tiered down, with **Contained and Assisted free**.
3. **Consumption pass-through at published multiples** — telephony minutes, WhatsApp messages, premium speech.
4. **Priced add-on SKUs** — WFM, QA, Analytics, Agent Assist, Compliance Pack, Language Pack, Integration, Portal, dedicated cell.

**Defence against the four strongest objections:**

| Objection | Answer |
|---|---|
| *"Three meters is too complex for this buyer."* | It is three meters only if presented as three. One subtotal per component, one grand total; the resolution meter has free tiers that read as a discount, not a charge; and the pass-through is presented as a carrier bill we handle on the customer's behalf, which is what it is. Compare Genesys, where the buyer must know that a voice bot consumes **1 token per 17 minutes** and a digital bot **1 per 51 sessions**, that the org gets 250 tokens and each CX 4 agent adds 30. **Our model is simpler than the incumbent's.** |
| *"Pure seat pricing would be easier and we could charge $65."* | For eighteen months. Then Part IX's containment-sensitivity module — which we are shipping — proves to the customer that their seat count should fall 22 FTE, and we are selling a product that destroys our own revenue. Part IX §9.13: *"a WFM module that proves the seat count falling is a sales asset under D6 and a revenue liability under pure seat pricing."* §21.13 shows the resolution arithmetically: a 25% AI-driven seat reduction moves gross profit **+0.4%**, not −25% |
| *"Pure outcome pricing would be cleaner and more differentiated."* | It would also put 100% of containment, ASR-accuracy and language-tier risk on a bootstrapped company in markets where Deepgram supports **one** African language and Azure — the only vendor with accented-English locales — publishes **no prices**. A pure outcome model on a T3 Yoruba conversation running a self-hosted model is us underwriting a research problem. The seat fee is the floor that lets us survive being wrong about containment |
| *"Why not consumption, like Amazon Connect?"* | Because Connect's own maths (§21.2.2) is **$206/agent/month** at real contact volumes — 32–46% of a South African agent. Consumption pricing is cheap only when volume is low, and our buyers have high volume and low budgets: the worst combination for a consumption model |

---

## 21.4 The recommended model — the complete price list

### 21.4.1 Component 1 — Core Platform, per named seat per month

| Tier | Price / seat / mo (annual) | Monthly-term price | Seat minimum | As % of $550 agent |
|---|---|---|---|---|
| **Starter** | **$19** | $23 (+20%) | 3 | 3.5% |
| **Growth** | **$29** | $35 (+20%) | 10 | 5.3% |
| **Enterprise** | **$45** | $54 (+20%) | 100 | 8.2% |
| **BPO** (seat-band, §21.9) | **$16–$24** | annual/multi-year only | 500 committed | 2.9–4.4% |

A **named seat** is a user account that logged into `web-agent`, `web-supervisor` or `web-admin` at least once in the billing month. Not concurrent (Five9's concurrent-seat model is a hidden 1.4–1.8× uplift on real headcount and we will not replicate it). Supervisor and admin accounts count as seats; **API-only service accounts and the customer-facing portal do not.** Seats are billed on the **peak count in the month**, prorated for mid-month additions, never prorated for removals within the term (removals take effect at the next anniversary — standard, and disclosed).

**What every tier includes — and this list is deliberately generous, because the base platform is not where the margin is (D7):**

| Included at every tier, including Starter | Why |
|---|---|
| Omnichannel Agent Desktop (`web-agent`) — voice, chat, email, WhatsApp, SMS, USSD, social | Channel ownership is the wedge (D3); crippling channels would forfeit it |
| Routing / ACD with skills, priority, overflow, callback (`svc-routing`) | The universal work item (§0.8) makes per-channel gating meaningless |
| Conversation and message system of record, unlimited history | |
| Ticketing — lifecycle, custom fields, SLA timers, merge/split, timeline | Base ticketing included; Ticketing Pro (§21.4.5) adds the advanced surface |
| Knowledge base with versioning and per-language variants | |
| Admin and supervisor consoles, real-time wallboards, standard report library | |
| **The entire never-gated safety, isolation, audit, disclosure and portability baseline of §21.6.3** | Fourteen items — recording with automatic DTMF masking and channel separation, PII/PAN redaction on every derived artefact, RLS tenant + organization isolation, encryption, tamper-evident audit log, the AI disclosure primitive and ledger, watermarked TTS, guardrails, unconditional human escalation, MFA/RBAC/SSO, DSAR and full data-portability export, the Resolution Ledger and its dispute workflow, and the public status page. **None of these is ever an upgrade** (§21.6.3) |
| 90-day recording/transcript retention (Starter 30-day) | Longer retention is a priced SKU because it is a real storage cost |

### 21.4.2 Component 2 — AI Agent, per Verified Resolution

The billable unit is a **Verified Resolution** exactly as defined in Part 0 §0.14: an AI-completed resolution that passed post-hoc verification and was not escalated. **Contained Resolutions** (AI handled it, verification inconclusive) and **Assisted Escalations** (AI gathered context then handed to a human) are **free, forever, at every tier.**

| SKU | Unit | List | Volume tiers (per tenant per month) |
|---|---|---|---|
| **AI Agent — Digital** (web chat, WhatsApp, SMS, email, USSD, social, in-app) | Verified Resolution | **$0.15** | 0–5,000: **$0.15** · 5,001–25,000: **$0.12** · 25,001–100,000: **$0.09** · 100,001+: **$0.06** |
| **AI Voice Agent** | Verified Resolution | **$0.35** | 0–5,000: **$0.35** · 5,001–20,000: **$0.30** · 20,001–50,000: **$0.26** · 50,001+: **$0.22** |
| **Free allowance, every tier** | Verified Resolutions | **500 digital / 150 voice per tenant per month** | Not per seat. A deliberate divergence from Zendesk's per-agent allowance, which penalises exactly the AI-heavy, low-headcount customer we want |
| **Committed vs overage** | | Committed volume at the tier rate; **overage at tier rate + 25%** | Mirrors Zendesk's committed/overage structure ($1.20/$1.50 = +25%) at one-tenth the price |

**Why digital and voice have different prices, and why this splits D6's single band.** D6 states a single **$0.10–$0.35** band. The cost derivation in §21.8.1 shows the cost of a verified *digital* resolution is **~$0.025** and of a verified *voice* resolution **~$0.133** — a **5.3× difference**, driven by STT, TTS and media-plane cost per minute. A single channel-agnostic price inside D6's band would either price digital at 5× its defensible level or price voice below cost at the bottom of the band. Digital therefore occupies **$0.06–0.15** (bottom half of the band and below it at volume) and voice occupies **$0.22–0.35** (top of the band). Both remain inside or below D6's envelope; the band is honoured, but it must be read as channel-specific. **This is recorded as a proposed clarification to D6 and flagged in §21.15.**

**Why we bundle Contained and Assisted free, spelled out.** Zendesk does it, and it is the best commercial idea in the market for four reasons. (1) It converts the buyer's biggest fear — "you'll bill me for the bot failing" — into a printed guarantee. (2) It removes the single largest class of invoice dispute, because the disputes we would otherwise face are precisely about interactions where the AI *nearly* worked. (3) It costs us little: from §21.8.1, the marginal cost of an escalated AI attempt is **$0.0085 digital / $0.038 voice**, and those costs are already amortised into the verified rate. (4) It makes the Resolution Ledger a *trust artefact* rather than a bill of complaint — the buyer opens it and sees two free columns before the paid one. A buyer who trusts the ledger stops auditing it, and the account renews.

**Hard rules on what can never be a Verified Resolution** (these are contractual, not internal):

| Rule | Basis |
|---|---|
| Timing out a customer's silence into a closure never counts | Annex A §A.12.6 rule 7 |
| A conversation that escalated to a human at any point never counts, regardless of how much the AI did | §0.14 Assisted Escalation |
| A conversation in a language whose effective tier for that channel is **T4** never counts — the AI must not have attempted resolution at all (§0.9) | §0.9 enforcement rule |
| A conversation where `svc-guardrail` fired a compliance-signal interrupt never counts | §0.10.7 |
| A reopened case voids the original claim and is re-evaluated as a new cycle | Annex A §A.12.6 rule 5 |
| Merged cases: source claims are voided; only the survivor may produce a billable resolution | Annex A merge rules — prevents merge-driven double billing |
| A **T3** (translation-mediated) resolution requires a **non-AI verification basis** — customer confirmation, tool-call success evidence or human QA — because §0.9 makes AI evaluation advisory only at T3 | §0.9; flagged in §21.15 as a needed §0.14 clarification |

### 21.4.3 Component 3 — Consumption pass-through at published multiples

The principle: **we publish our multiple, not a blended rate.** A blended per-minute rate is a bet on route mix that we lose the first time a carrier fails over (§21.8.6). A published multiple on a published per-route rate card is auditable, defensible, and impossible to lose money on.

| Consumption class | Charge | Notes |
|---|---|---|
| **Telephony — inbound and outbound, per route** | **carrier cost × 1.35**, minimum $0.006/min | Per-route rate card published monthly per country per carrier. Volume steps: ×1.30 above 500k min/mo, ×1.25 above 2m, ×1.22 above 5m |
| **Telephony — CPaaS fallback route** | **carrier cost × 1.15**, disclosed as a *fallback surcharge line* | Lower multiple, far higher absolute cost. The customer sees the failover on the invoice, which is the point |
| **BYOC (customer's own carrier / SIP interconnect)** | **$0.002 / min** platform fee, no carrier markup | Mandatory option at Enterprise and BPO. See §21.8.5 — this is margin-neutral for us and materially de-risking |
| **DID / number rental** | **carrier cost × 1.25** + **$1.00/number/mo** provisioning and regulatory-document handling | Nigeria/Kenya/South Africa number provisioning carries real KYC work (business address in-country, Letter of Authorization, prefix-locality proof) — the $1.00 pays for it |
| **WhatsApp — Marketing / Utility / Authentication templates** | **Meta rate × 1.20** | Service messages **free**, matching Meta. No per-message platform fee — Twilio's $0.005/message is **75% of Meta's own Nigerian utility rate of $0.0067**, and we will not replicate that |
| **SMS** | **carrier cost × 1.30** | |
| **USSD sessions** | **carrier cost × 1.30** | First-class channel (§0.8); KES 0.25 to NGN 12 per session on Africa's Talking |
| **Premium speech — accented-English STT (Azure `en-NG`/`en-KE`/`en-ZA`/`en-GH`)** | **$0.012 / AI voice minute** above a fair-use allowance of 500 min/seat/mo | Azure publishes **no prices** (§21.8.1) — this is a stated commercial dependency, repriced if Azure's rate proves higher, with 60 days' notice |
| **Premium speech — generative TTS (Polly `en-ZA` Ayanda Generative, ElevenLabs)** | **$0.010 / AI voice minute** above fair use | The best commercial African-accent voice available anywhere; buyers ask for it by name |
| **Self-hosted speech tier (indigenous languages)** | **included in the Language Pack** | Per D2 there is no commercial TTS for Swahili, Zulu, Yoruba, Hausa, Amharic — so there is no vendor cost to pass through, only our own GPU |
| **100% voice transcription for analytics** | **$0.004 / min** | Below every commercial rate (AssemblyAI $0.0025 is streaming-only at scale; AWS Transcribe $0.010; Google $0.016) because it runs on self-hosted Whisper at a derived **$0.0004/min** (§21.8.1) |
| **Extended retention** | **$0.35 / seat / month per additional 90 days** beyond the tier default, to a maximum of 7 years | R2 at $0.015/GB-mo against ~2 GB/agent/month of new Opus recordings (§21.8.1) |

### 21.4.4 Component 4 — the add-on SKUs, in full

| SKU | Unit | Price | What is included |
|---|---|---|---|
| **WFM** | seat / mo | **$7** | Erlang C + Erlang A forecasting, staffing requirements, shift scheduling, breaks, leave, adherence, shrinkage, intraday re-forecast, containment-sensitivity planning, multi-site follow-the-sun allocation. Undercuts Amazon Connect's **$27** by 3.9× and Kore.ai's **$30** by 4.3× |
| **QA** | seat / mo | **$7** | Scorecards, sampling, AI-assisted evaluation on 100% of interactions, calibration, appeals, coaching plans, AI-agent evaluation on the same machinery. Undercuts Connect's **$12/agent evaluated** by 1.7× and Lorikeet Coach at $0.25–0.30/ticket (= $250–300 per 1,000 contacts) by **36–43×** |
| **WFM + QA bundle** | seat / mo | **$12** | Both. Against Connect's combined **$39**, a **3.25×** undercut, and against Zendesk's WEM bundle at **$50**, a **4.2×** undercut |
| **Analytics Pro** | seat / mo | **$6** (Enterprise $5, BPO $4) | Custom report builder, metric registry, cohort and journey analysis, interaction analytics, scheduled exports, ClickHouse-backed ad-hoc query, per-organization report packs. Connect charges **$0.015/min** for conversational analytics = **$27/agent/month** at 1,800 voice min |
| **Agent Assist (human copilot)** | seat / mo | **$9** (Enterprise $8, BPO $6) | Real-time suggestions, next-best-action, live summaries, knowledge surfacing, compliance nudges, RG/vulnerability signal prompts, auto-wrap and disposition. Against Zendesk Copilot **$50**, Freshworks Copilot **$29**, Pylon AI Assistants **$50**, Cresta/Observe.AI ~**$69** *(3P)* — a **3.2–7.7×** undercut, and the single easiest SKU to sell because the agent asks for it |
| **Ticketing Pro** | seat / mo | **$5** | Custom ticket schemas per organization, approval workflows, linked-case hierarchies, external requester portal integration, CSAT/CES surveys, bulk operations, SLA policy matrices. Base ticketing is included free |
| **Integration Platform** | tenant / mo | **$400** (Enterprise $900, BPO $1,800) | Connector registry, credential brokerage, signed outbound webhooks with 7-day replay, field mapping, sync scheduling, CRM/core-banking/PAS federation, Connector SDK access. **No per-connector charge** — per-connector pricing punishes the integrated customer, who is the retained one |
| **Customer Portal** | tenant / mo | **$250** (Enterprise $600) | `web-portal`: self-service ticket submission and tracking, KB search, unlimited end-users, per-organization branding. **Never priced per end-user** — that meter would tax the customer's own customers |
| **Compliance Pack — per jurisdiction** | tenant / mo, banded by seats | **≤50 seats $250** · 51–250 **$750** · 251–1,000 **$1,800** · 1,001+ **$3,500**. Multi-jurisdiction: first pack at band, each additional at **50%** | Per-jurisdiction policy engine; retention-matrix enforcement; DSAR automation; consent registry; **breach-clock automation parameterised per jurisdiction** (Zimbabwe 24 h, Rwanda 48 h→72 h, Nigeria/Egypt 72 h, Uganda "immediately", POPIA "as soon as reasonably possible"); **SCC pack + TIA generator + data-flow map** (mandatory on every EU-facing engagement — no African country has EU adequacy); **PCI descoping evidence pack** (masking attestation, channel-separation topology, tamper-evident masking-window log, SAQ A control mapping); **EU AI Act Art. 50 pack** (disclosure-ledger export, watermarked TTS verification endpoint); regulator registration artefacts (ODPC, NDPC, DPC Ghana, PDPC Egypt, CNDP, POTRAZ, Information Regulator) and annual audit-return support |
| **Language Pack — indigenous** | tenant / mo per language | **$450** (Enterprise $400, BPO $350) | Full T1/T2/T3 capability for one indigenous language across STT, TTS, LLM reasoning, RAG, KB variants and QA scoring, including the self-hosted model tier where no vendor sells one. Swahili, isiZulu, Yoruba, Hausa, Igbo, Amharic, Xhosa, Afrikaans, Somali, Shona, Wolof, `ar-EG`, Darija. **Accented English (`en-NG`/`en-KE`/`en-ZA`/`en-GH`) is NOT a Language Pack — it is in the base platform**, because it is the dominant real traffic (§0.9) |
| **Dedicated database** | tenant / mo | **$600** | Promotion from shared-schema RLS to a dedicated Postgres cluster. Zero application change (§0.6) |
| **Dedicated cell / data residency** | tenant / mo | **from $4,500** (dedicated cell in a shared region) / **from $8,400** (hard-localisation single-country cell: Rwanda, Zambia, Ethiopia) + **$8,000–$25,000** establishment | Fully isolated jurisdiction-pinned stack — own cluster, Postgres, ClickHouse, object storage, media plane, model endpoints. **Minimum 400 committed seats** or 36 months (§21.8.5). Includes the per-country TTFAB SLO where a cell or satellite exists |
| **Professional services** | | Implementation **$6,000** (≤50 seats) / **$18,000** (51–250) / **$45,000** (251–1,000) / quoted above · migration from incumbent **from $12,000** · custom connector **from $9,000** · day rate **$850** · admin training **$1,200**/cohort of 12 · agent training **$450**/cohort of 20 · annual compliance-artefact review **$3,500** | Sierra's implementation is **$50,000–$200,000**; ours is deliberately an order of magnitude lower, because implementation friction is the main reason a 100-seat African operator does not buy AI at all. Priced at **cost-recovery + 30%, never as a profit centre** — a services-heavy mix is how a bootstrapped SaaS company accidentally becomes an agency |

### 21.4.5 The invoice, as the customer sees it

A 100-seat Kenyan mid-market tenant's monthly statement, in the order it prints:

| Line | Qty | Unit | Amount |
|---|---|---|---|
| Core Platform — Growth | 100 seats | $29.00 | $2,900.00 |
| WFM + QA bundle | 100 seats | $12.00 | $1,200.00 |
| Analytics Pro | 100 seats | $6.00 | $600.00 |
| Agent Assist | 100 seats | $9.00 | $900.00 |
| Compliance Pack — Kenya (ODPC) | 1 | $750.00 | $750.00 |
| Language Pack — Swahili | 1 | $450.00 | $450.00 |
| **AI Agent — Digital: Verified Resolutions** | 19,200 | $0.12 | $2,304.00 |
| *AI Agent — Digital: Contained Resolutions* | *4,800* | *free* | *$0.00* |
| *AI Agent — Digital: Assisted Escalations* | *16,000* | *free* | *$0.00* |
| **AI Voice Agent: Verified Resolutions** | 10,530 | $0.30 | $3,159.00 |
| *AI Voice Agent: Contained Resolutions* | *2,970* | *free* | *$0.00* |
| *AI Voice Agent: Assisted Escalations* | *16,500* | *free* | *$0.00* |
| Telephony — Kenya, local termination (carrier cost $1,400.00 × 1.35) | 200,000 min | $0.00945 | $1,890.00 |
| WhatsApp — Utility templates (Meta $120.00 × 1.20) | 30,000 msg | $0.0048 | $144.00 |
| *WhatsApp — Service messages* | *46,000* | *free* | *$0.00* |
| **Total** | | | **$14,297.00** |

---

## 21.5 The Resolution Ledger as a commercial artefact

The resolution count *is* the invoice. Annex A §A.1 states the consequence bluntly: bolt the verification state on later and *"the first quarter's invoices are unprovable, which is the single most dangerous commercial failure mode in the D6 pricing model."* This section specifies what the customer must be able to see and do.

### 21.5.1 What every billable line must carry

| Field | Content | Why the customer needs it |
|---|---|---|
| `resolution_id` | ULID, immutable | The dispute reference |
| `conversation_id`, `ticket_id`, `call_id` | Deep links into `web-admin` | "Show me this one" must be one click, not a support request |
| `tenant_id`, `organization_id` | Both, always (§0.6) | A BPO must be able to split the ledger by end-client without our help |
| `channel`, `direction`, `language_bcp47`, `language_tier_effective` | | A T3 resolution is challengeable on different grounds than a T1 one |
| `classification` | `verified` \| `contained` \| `assisted` | The three-tier split, on every row |
| `verification_basis` | Enumerated, one of: `customer_confirmed` · `tool_call_evidence` · `no_reopen_window_elapsed_plus_entailment` · `csat_above_threshold` · `human_qa_agreement` | The single most contested field. It must be a closed enumeration, not free text, so disputes are about *facts* not *interpretation* |
| `verifier_version` | Pinned prompt + eval-suite version from `svc-aiops` | "You changed the verifier and my bill went up" is the objection this pre-empts |
| `ai_agent_id`, `ai_agent_version`, `prompt_version` | | Ties the charge to a governed artefact |
| `models_used[]` | Provider, model, tokens in/out/cached, latency | Full transparency on what we actually ran |
| `our_cost_usd` | **Our own COGS for this resolution** | Radical, and correct. See §21.5.6 |
| `rate_applied`, `currency`, `price_book_version`, `tier_band` | Stamped at resolution time | The anti-re-rating guarantee (§21.5.5) |
| `claimed_at`, `finalised_at`, `invoice_line_id` | | Provisional vs final (§21.5.4) |
| `dispute_state` | `none` \| `challenged` \| `upheld` \| `credited` \| `vetoed` | |

### 21.5.2 What the customer must be able to do

| Capability | Specification |
|---|---|
| **Browse** | Filter and sort the full ledger in `web-admin` by date, channel, language, organization, queue, AI agent, verification basis, dispute state. No row is hidden from the customer, ever |
| **Export** | CSV **and** Parquet via UI and API; a signed PDF statement for the finance function; a per-organization extract for BPO rebilling. Export is unmetered and included at every tier |
| **Reconcile** | A **monthly reconciliation report** showing: opening claim count, verified/contained/assisted counts, value at each tier band, free-allowance consumption, disputes raised/upheld/credited, reversals, and **reconciliation variance, whose target is exactly zero** (§0.11 `svc-billing`: *"resolution ledger reconciles to 100%"*) |
| **Challenge** | Per-line and bulk challenge from the ledger UI, with a free-text reason and an optional reason code. One click from the row |
| **Veto** | The bounded no-questions-asked veto in §21.5.3 |
| **Subscribe** | Webhook on `akili.billing.resolution.recorded` so the customer's own finance system can shadow-count in real time. A customer who can shadow-count never has to trust us, which is why they will |
| **Cap** | A tenant-set monthly hard ceiling on resolution spend, above which the AI degrades to Contained-only (still free) or hands to humans. Nobody gets a surprise invoice |

### 21.5.3 The customer veto — evaluate and decide

Lorikeet gives the customer the veto on what counts as resolved. Should we match it?

| | Unconditional veto (Lorikeet) | No veto (Zendesk, Intercom) | **Bounded veto (recommended)** |
|---|---|---|---|
| Buyer trust | Highest | Lowest | High |
| Revenue predictability | Poor — revenue is a customer decision | Good | Good |
| Dispute volume | Near zero | Highest | Low |
| Abuse exposure | Structural | None | Capped |
| Works at $1.50/resolution? | Yes — 80%+ gross margin absorbs it | | |
| Works at **$0.15**/resolution? | **No** | | **Yes** |

**Recommendation: a bounded veto, contractually specified.**

1. **Hard veto, no questions asked, up to 3% of the month's billed Verified Resolutions.** The customer ticks rows, we credit them, no evidence required, no discussion, credited on the same statement.
2. **Above 3%: evidence-based determination** under the dispute SLA in §21.5.4, with the transcript, the verification basis and the tool-call record attached to the determination.
3. **The 3% cap is itself a published quality commitment.** If a customer routinely needs more than 3%, we have a product defect, not a billing disagreement — and the contract says so: **three consecutive months in which a customer's evidence-based disputes are upheld above 3% of billed resolutions gives the customer a right to terminate for cause with a pro-rata refund.** That converts our own quality risk into the customer's protection, which is a far stronger sales asset than an unconditional veto, because it is *our* commitment rather than *their* discretion.
4. **The veto is per-tenant, not per-organization**, so a BPO cannot pass an unbounded veto through to its end-clients at our expense.

### 21.5.4 The dispute mechanism, with SLAs

| Stage | Commitment |
|---|---|
| **Statement issued** | Within 3 business days of period end |
| **Challenge window** | **15 calendar days** from statement issue. Lines not challenged in the window are final |
| **Effect of challenge** | Challenged lines are **immediately suspended from collection**. We do not debit a disputed amount and argue afterwards |
| **First response SLA** | **5 business days**, with the transcript, verification basis, verifier version, model record and tool-call evidence attached |
| **Determination SLA** | **10 business days** from challenge |
| **Escalation** | Unresolved at 10 days → escalates to the CEO with a further 5-day determination SLA. Above $5,000 in dispute → independent review by a named third-party auditor at our cost |
| **Remedy mechanics** | Credit issued as an explicit **reversal entry** with its own ledger row referencing the original. **There is no administrative path to editing or deleting a ledger row** — the same standard Part X applies to the gamification ledger and §0.11 applies to `svc-audit` |
| **Bulk challenge** | A customer may challenge a whole verification basis, a whole language, a whole queue or a whole AI-agent version in one action. If we broke something systematically, the customer should not have to click 4,000 times to say so |

**Provisional versus final.** The real-time counter in `web-admin` is labelled **provisional** and is not billable. A claim finalises at **T+7 days** after case closure — the reopen window — and only finalised claims invoice. A case reopened inside the window voids the claim (Annex A rule 5). This costs us a week of revenue recognition timing and buys us the elimination of the most common dispute in outcome billing: "you billed me and then the customer came back."

### 21.5.5 No retroactive re-rating — the hard rule

**The rate is stamped on the row at the moment of resolution, from the pinned `price_book_version`. It is never recomputed.**

Consequences we accept in order to hold this line:

| Situation | What we do NOT do | What we do |
|---|---|---|
| Customer crosses into a cheaper volume tier mid-month | Re-rate the month's earlier rows | Apply the cheaper tier **prospectively from the crossing point**. The tier table publishes marginal, not retrospective, rates — and says so |
| We raise prices | Re-rate anything | New rates apply from the next billing period after **30 days' written notice**, and never inside a committed term |
| We discover a metering bug that under-billed us | Issue a catch-up invoice | Absorb it. Fix forward. A retroactive invoice is worth less than the trust it destroys |
| We discover a metering bug that over-billed | Wait for the customer to notice | **Self-report within 5 business days, credit automatically, publish an incident note.** This is the single highest-leverage trust action available to us |
| Customer disputes a closed period | Reopen the period | Periods close at the end of the 15-day window. Later claims are handled as a goodwill credit against the current period, not a reopening |

A month, once closed, is closed. Any billing system that can rewrite history will eventually be accused of having done so, and the accusation is unanswerable.

### 21.5.6 Why we publish our own cost per resolution on the ledger

`our_cost_usd` on every row is unusual and deliberate. **It pre-empts the margin conversation** — a buyer who can see we make $0.125 on a $0.15 resolution stops probing for a 60% discount, because they can see it does not exist. **It is the strongest argument against the incumbents** — a Sierra resolution at ~$1.50 or a Zendesk AR at a reported $1.20 carries a cost the buyer cannot see and therefore assumes is enormous. **And it disciplines us:** a cost column visible to the customer is one engineering cannot let drift. The risk — a competitor learns our cost structure — is accepted, because the advantage is architectural (D1 carrier abstraction, D2 self-hosted speech, self-hosted everything per §0.3). Knowing we run a voice minute at $0.019 does not build the Carrier Abstraction Layer or the Speech Router.

### 21.5.7 Why buyers will contest this, and why contesting must be easy

The buyer's position is entirely rational. They are asked to pay for a *judgement* — "the AI resolved it" — made by the vendor's own software, about a conversation they did not witness, possibly in a language their compliance team cannot read, using a model they did not choose. Every incentive we have points towards counting generously, and they know it. **A disputed invoice that cannot be interrogated loses the account** — not at the dispute, but at the renewal nine months later, when the CFO remembers being unable to answer a question.

So: **contesting is a first-class user journey with its own UI, its own SLA and its own metric.** We instrument dispute rate, upheld rate and time-to-determination, report them to the customer quarterly, and treat a rising upheld rate as a **P1 product defect on the verification pipeline**, not a billing-operations problem. The goal is not zero disputes — it is that every dispute is resolved on evidence inside ten days, and that the customer's finance function never has to take our word for anything.

---

## 21.6 Packaging and tiers

### 21.6.1 The four tiers

| | **Starter** | **Growth** | **Enterprise** | **BPO** |
|---|---|---|---|---|
| **Price / seat / mo** | **$19** | **$29** | **$45** | **$16–24** (band, §21.9) |
| **Seat minimum** | 3 | 10 | 100 | **500 committed** |
| **Commitment term** | Monthly, cancel any time | 12-month annual, or monthly at +20% | 12-month minimum; 24/36 for discount | **24-month minimum**, 36 preferred |
| **Payment** | Card / mobile money, monthly in advance | Card / bank transfer / mobile money; annual prepay −8% | Annual or quarterly invoice, bank transfer | Quarterly or monthly invoice, bank transfer |
| **Motion** | **Pure self-serve.** No human contact required, no human contact offered pre-sale | Self-serve or sales-assisted | Sales-led with a solution engineer | Sales-led with SE + compliance lead |
| **Channels** | Web chat, email, WhatsApp, SMS + **inbound voice on shared numbers** | All channels incl. USSD, social, dedicated DIDs, outbound voice | All + campaign/dialler + BYOC | All + BYOC mandatory option |
| **Free resolution allowance** | 500 digital / 150 voice per month | 500 digital / 150 voice | 500 digital / 150 voice | negotiated into the commitment |
| **Retention default** | 30 days | 90 days | Configurable to 7 years, per data class, per jurisdiction | Configurable, per organization |
| **WFM / QA / Analytics / Agent Assist / Ticketing Pro** | Not available | Purchasable | Purchasable at Enterprise rates | Purchasable at BPO rates |
| **Compliance Pack** | Purchasable (≤50-seat band) | Purchasable | Purchasable, multi-jurisdiction | Multi-jurisdiction, mandatory on any EU-facing engagement |
| **Language Pack** | Purchasable, max 1 | Purchasable | Unlimited | Unlimited |
| **Dedicated database / cell** | No | Dedicated DB purchasable | Both purchasable | Both; hard-localisation cells purchasable |
| **Organizations (BPO sub-tenancy)** | 1 | 1 | 3 | **Unlimited**, with per-organization reporting, branding, SLA and billing |
| **White-labelling** | No | No | Logo + colours + custom domain | **Full white-label**, "powered by" removed |
| **SSO / SCIM** | SSO (OIDC/SAML) included | Included | Included + SCIM provisioning | Included + SCIM + realm-per-organization |
| **Support** | Docs, community, email, 48h first response, business hours GMT+2 | 12×5, 8h first response, chat + email | **24×7**, 1h P1 / 4h P2, phone + Slack Connect, named CSM ≥250 seats | 24×7, 30-min P1, named TAM, quarterly business review, shared incident channel |
| **Platform SLA** | 99.5%, no credits | **99.9%** with credits | **99.95%** with credits; **99.99% voice** available | 99.95% with credits; 99.99% voice; per-organization SLA definitions |
| **TTFAB SLO** | Not published | Published where a cell or satellite exists | Published per country where a cell or satellite exists | Published per country, per organization |
| **Onboarding** | Self-serve wizard + Environment Readiness Check | Guided, 2 sessions included | Full implementation (priced) | Full implementation + migration programme (§21.9.6) |
| **Uptime/incident transparency** | Public status page | Public status page + RCA on P1 | + post-incident review call | + shared incident channel and RCA within 5 business days |

### 21.6.2 Tier design rationale

**Why four and not three.** Three tiers would force the BPO into Enterprise, and a BPO is not a bigger enterprise — it is structurally different (multi-tenancy-within-tenancy, per-organization billing pass-through, white-label, seat-band economics, multi-jurisdiction residency). Five tiers is one more than a two-person sales team can hold in its head.

**Why Starter exists at $19** despite Part X framing the seat band as $25–$45: Part X and Part IX reason about the *sales-led* band, where a seat carries a CSM allocation and an implementation. Starter carries neither, and exists for one reason — **to make the wedge in §21.10 self-serve.** A 6-seat iGaming operator in Lagos must be able to buy a WhatsApp AI agent with a card at 23:00 without meeting us. (See §21.16 item 5.)

**Why the Enterprise seat is $45 and not $65.** Because 8% of a $550 agent is $44. Every dollar above $45 argues with the arithmetic in §21.1, and the arguments we want are about Compliance Packs and dedicated cells, where the customer's alternative is a consulting project costing ten times more.

### 21.6.3 What is deliberately NOT gated — and never will be

This list is a commitment, published on the pricing page, and any proposal to move an item from this list into a paid tier is an ADR requiring CEO and CTO sign-off with written rationale.

| Never gated | Why |
|---|---|
| **Tenant and organization isolation (Postgres RLS)** | Isolation is not a feature; it is the definition of multi-tenancy. §0.13.3 makes the cross-tenant test mandatory and non-waivable |
| **Encryption in transit and at rest** | |
| **Append-only tamper-evident audit log with export** | A customer who cannot audit us cannot be sold to a regulator |
| **AI disclosure and the immutable disclosure ledger** | Art. 50 is a legal duty carrying a €15m / 3% penalty. Selling compliance with the law as an upgrade would, for a customer serving UK/EU end-users (SA: UK 55%, US 33%), be selling them a fine |
| **Watermarked synthetic audio and the verification endpoint** | Same reason. Art. 50 marking duty extends to 2 Dec 2026 |
| **PII / PAN detection and redaction on every derived artefact** | Retell charges **+$0.01/min for PII removal**. Pricing this as an add-on means shipping a default-insecure product |
| **DTMF masking with comfort tones and channel separation** | The SAQ D (329) → SAQ A (22) control delta is the largest compliance-cost lever a buyer has. Gating it would leave the un-upgraded customer's recordings contaminated |
| **Guardrails, compliance-signal interrupt, prompt-injection defence** | A "guardrails included" tier implies a "guardrails excluded" tier, which cannot exist |
| **Unconditional escalation to a human, on every channel** | §0.10.6. A customer must always be able to reach a person |
| **MFA and RBAC** | |
| **SSO (OIDC/SAML)** | Keycloak has no per-MAU cost. Charging for SSO is the canonical example of security-as-upsell |
| **DSAR fulfilment and full data-portability export** | A statutory right cannot be a SKU. *(The Compliance Pack sells DSAR **automation and workflow at scale**, not the ability to comply.)* |
| **The Resolution Ledger, its export, and the dispute workflow** | It is the invoice |
| **Public status page and P1 root-cause analysis** | |

### 21.6.4 Self-serve versus sales-led — where the line falls

| Seat count | Motion | Rationale |
|---|---|---|
| **1–25** | **Pure self-serve.** No AE contact. Onboarding wizard, Environment Readiness Check, docs, community, in-product guides | §21.8.3 shows a sales-touched 8-seat account produces ~$362/month of gross profit against a ~$4,000 loaded CAC — an 11-month payback on an account with a 2.5%/month churn hazard. Sales contact at this size is value-destroying |
| **26–150** | **Sales-assisted.** Self-serve remains open; an AE engages on inbound signal (pricing-page dwell, Compliance Pack view, >5,000 resolutions in trial, multi-country signup) | The Compliance Pack and Language Pack rarely sell themselves. This is where a 30-minute call adds $1,200/month of MRR |
| **151–500** | **Sales-led**, AE + solution engineer, 6–12 week cycle, paid pilot | Security questionnaire, DPA negotiation and integration scoping all require a human |
| **500+ / any BPO / any hard-localisation jurisdiction / any regulated vertical requiring a dedicated cell** | **Sales-led with SE + compliance lead + founder involvement** | 4–9 month cycle. Rwanda/Zambia/Ethiopia deals are contract-triggered cell builds and cannot be sold by a script |

---

## 21.7 Local currency and payment

This is not a footnote. In these markets it is a weapon, and it is currently being used against the incumbents by a local competitor.

### 21.7.1 The competitive fact

**Smartz Solutions**, a South African omnichannel CCaaS builder, **explicitly markets ZAR-denominated pricing as protection against rand volatility** and has placed the argument in the trade press ("Currency chaos: why embracing a ZAR-based contact centre solution could be a game changer", ITWeb). The research is unambiguous: *"SA operators explicitly cite rand volatility as a purchasing objection and a local competitor markets ZAR pricing as its differentiator."*

Read the position carefully, because it shows how to beat it. Smartz's argument is not "ZAR is cheaper" — it is *"your software bill should not move when the rand moves."* That is a **budget-certainty** argument aimed at a finance director who was embarrassed in a board meeting when a USD line item rose 14% on no change in usage. It is an excellent argument and every USD-billing global vendor is defenceless against it. Our answer must therefore be stronger than "we also quote in ZAR": **a local-currency price list, a contractual re-base collar, and a published reference rate.** Smartz offers currency; we offer currency *with a documented rule about when it changes*, which is what the finance director actually wants.

### 21.7.2 The price lists

FX rates used, with provenance stated because three of the six are unverified:

| Pair | Rate used | Provenance |
|---|---|---|
| USD/ZAR | **16.179** | Vendor research, 20 Aug 2026 — **verified** |
| USD/KES | **129.50** | Vendor research, 19 Aug 2026 — **verified** |
| USD/NGN | **1,348.12** | Vendor research, 20 Aug 2026 — **verified** |
| USD/EGP | **48.50** | 🚩 **Not verified in the research.** Planning assumption; must be confirmed before publication |
| USD/MAD | **9.60** | 🚩 **Not verified.** Planning assumption |
| USD/GHS | **12.40** | 🚩 **Not verified.** Planning assumption |

FX buffer applied per currency, reflecting realised volatility rather than a single global number:

| Currency | Buffer | Rationale |
|---|---|---|
| ZAR | **+6%** | Liquid, floating, deep forward market |
| KES | **+6%** | Managed float, moderate volatility |
| NGN | **+10%** | Post-liberalisation volatility and repatriation friction |
| EGP | **+8%** | Devaluation history; PDPL licensing regime adds administrative delay to collection |
| MAD | **+5%** | Managed basket peg — the least volatile of the six |
| GHS | **+10%** | High historical volatility |

**Core Platform price list** (rounded to locally natural price points, not literal conversions):

| Tier | USD | ZAR | KES | NGN | EGP 🚩 | MAD 🚩 | GHS 🚩 |
|---|---|---|---|---|---|---|---|
| Starter | $19 | **R329** | **KSh 2,599** | **₦28,500** | **E£999** | **DH 189** | **GH₵259** |
| Growth | $29 | **R499** | **KSh 3,999** | **₦42,900** | **E£1,519** | **DH 289** | **GH₵395** |
| Enterprise | $45 | **R779** | **KSh 6,199** | **₦66,900** | **E£2,359** | **DH 449** | **GH₵615** |

**Resolution and add-on price list:**

| SKU | USD | ZAR | KES | NGN | EGP 🚩 | MAD 🚩 | GHS 🚩 |
|---|---|---|---|---|---|---|---|
| Verified Resolution — digital (list) | $0.15 | **R2.57** | **KSh 20.60** | **₦222** | **E£7.86** | **DH 1.51** | **GH₵2.05** |
| Verified Resolution — voice (list) | $0.35 | **R6.00** | **KSh 48.05** | **₦519** | **E£18.33** | **DH 3.53** | **GH₵4.78** |
| WFM + QA bundle | $12 | **R206** | **KSh 1,649** | **₦17,800** | **E£629** | **DH 121** | **GH₵164** |
| Agent Assist | $9 | **R155** | **KSh 1,239** | **₦13,350** | **E£471** | **DH 91** | **GH₵123** |
| Compliance Pack (51–250 seats) | $750 | **R12,860** | **KSh 102,900** | **₦1,112,000** | **E£39,300** | **DH 7,560** | **GH₵10,230** |
| Language Pack (per language) | $450 | **R7,716** | **KSh 61,740** | **₦667,300** | **E£23,580** | **DH 4,536** | **GH₵6,138** |

**Consumption is always billed in the currency of the underlying carrier, converted at the published monthly reference rate.** Africa's Talking bills KES, NGN, GHS, TZS, UGX, RWF; Meta bills USD; Twilio bills USD. Passing through a currency conversion we did not make is how a pass-through line becomes a dispute.

### 21.7.3 FX risk management

| Mechanism | Specification |
|---|---|
| **Published reference rate** | A single monthly reference rate per pair, published on the pricing page on the first business day of the month, sourced from a named public source, used for every conversion that month. **No intra-month re-rating.** Consistent with §21.5.5 |
| **Quarterly re-base window** | Local price lists are reviewed on 1 Feb / 1 May / 1 Aug / 1 Nov. A re-base takes effect 30 days later |
| **Re-base collar — the contractual commitment** | A local-currency price is **frozen for the term** unless the pair moves **more than ±12% cumulatively** from the rate at contract signature. Inside ±12% we absorb it. Beyond ±12% we may re-base, **once per 12-month period, capped at the actual move minus 12%**, with 30 days' notice. If the currency moves in the customer's favour beyond ±12%, **the customer may require a re-base in their favour on the same terms** — symmetry is what makes the clause credible rather than a one-way ratchet |
| **Natural hedge** | Our own costs are substantially local-currency too: Africa's Talking termination in KES/NGN/GHS, local carrier interconnect, African engineering payroll. We deliberately match currency of revenue to currency of cost per market rather than hedging financially — a bootstrapped company should not be running an FX book |
| **Financial hedging** | None at this stage. Forwards on ZAR are available and cheap but require a credit line we do not have; NGN forwards are expensive and illiquid. Revisit above $3m ARR |
| **USD election** | Any customer may elect USD billing instead, and multinationals will. A USD election **waives the collar** — that trade is stated in the order form |
| **Hard rule** | We never quote a local-currency price we cannot hold for at least four quarters inside the collar. A price list that moves every month is worse than a USD price list, because it destroys the only thing the local currency was bought for |

### 21.7.4 Payment methods, by market

| Market | Primary | Secondary | Notes and friction |
|---|---|---|---|
| **South Africa** | **EFT / bank transfer** (enterprise), **local card acquiring in ZAR** (SME) | Debit order (mandate-based recurring) | The most mature market. Local ZAR card acquiring avoids the 2.5–3% cross-border fee an international gateway adds. Debit order is the SME default and materially reduces DSO |
| **Kenya** | **M-Pesa (mobile money)** for SME, **bank transfer** for enterprise | Card | M-Pesa paybill for recurring collection is the single highest-conversion SME payment rail in the market. Transaction fees are borne by us and modelled at ~1.5% |
| **Nigeria** | **Bank transfer / NIBSS direct debit** | Card (local acquiring), USSD-initiated payment | FX repatriation is the real problem, not collection. Naira collected locally must be converted and repatriated, with delay and spread. Model 2–4% of NGN revenue as repatriation cost and hold a naira working-capital balance rather than converting on every receipt |
| **Egypt** | **Bank transfer** | Fawry, local card | The PDPL licensing regime (§4.5 of the research: licences required to be a processor, to process sensitive data and to transfer abroad, deadline **October 2026**) means an Egyptian engagement has an administrative lead time before the first invoice is even legitimate. Price the delay into the deal, do not discover it |
| **Morocco** | **Bank transfer** | Local card | CNDP prior authorisation for transfers is a gate on the *service*, which gates the invoice |
| **Ghana** | **Mobile money (MTN MoMo)**, bank transfer | Card | DPC registration is mandatory **before any processing** and 2026 is a declared "year of enforcement" — the customer must be registered before we can start, and we should check |
| **Multinational / BPO** | **USD wire**, sometimes to a non-African group treasury | | A pan-African BPO frequently pays from Mauritius, Dubai or London. Invoice the paying entity, but keep the *service* jurisdiction pinned per §0.6 — those two facts diverge and the contract must say so |

**Payment-cost assumption used in §21.8:** blended processing cost of **3.5%** for SME (card/mobile money), **3.0%** mid-market, **2.5%** enterprise (bank transfer with some card), **1.8%** BPO (wire). This is a real COGS line in Africa and omitting it overstates gross margin by 2–3 points.

### 21.7.5 Invoicing, collection and credit risk

| Market | Realistic DSO | Credit posture | Mitigations |
|---|---|---|---|
| South Africa | 30–45 days enterprise; 0 days SME (card/debit order) | Moderate | Debit-order mandate for all sub-100-seat accounts; credit check on any account above $3,000/month |
| Kenya | 30–60 days enterprise; 0 days SME (M-Pesa) | Moderate | Mobile-money recurring for SME; deposit for new mid-market |
| Nigeria | **60–120 days**, and this is normal, not delinquent | **Elevated** | **Quarterly prepayment for all Nigerian accounts below 250 seats**; 1-month deposit above; hard usage cap enforced by `svc-billing` entitlements rather than by dunning |
| Egypt | 60–90 days | Elevated | Prepayment; licensing status verified before service start |
| Morocco | 45–75 days | Moderate | |
| Ghana | 45–90 days | **Elevated** | Prepayment below 100 seats |
| Multinational BPO | 45–75 days, contractual, generally reliable | Low but **concentrated** | The risk is not non-payment, it is that one account is 30–40% of revenue (§21.14.4) |

**Credit-risk rules, non-negotiable:**

1. **No account is ever in arrears silently.** `svc-billing` enforces entitlements. At 30 days past due the AI resolution meter degrades to Contained-only (still free, still working, revenue stops accruing); at 60 days new outbound campaigns are blocked; at 90 days the tenant is suspended with 14 days' notice and a **full data export made available first** (§21.12.7). We never hold a customer's data hostage over an invoice — partly because it is wrong, mostly because in these markets word travels and it would end our BPO pipeline.
2. **Consumption pass-through is prepaid above a threshold.** Telephony is a real cash outflow to a carrier before we collect. Any account whose monthly telephony exceeds **$2,000** funds a rolling prepaid balance, or brings its own carrier (BYOC). We do not finance a customer's carrier bill on our own balance sheet — that is how bootstrapped platforms die solvent-on-paper.
3. **A hard per-tenant monthly cost ceiling exists in `svc-telephony`** and is not a billing feature but a survival feature (§21.8.6).
4. **Bad-debt provision: 3% of non-prepaid African revenue**, and it is a real line in §21.14, not an optimistic omission.

---

## 21.8 Gross margin analysis

### 21.8.1 Cost basis — derived, because Part XX does not yet exist

**Every number in this subsection is derived from `research/vendor_pricing_research.md`. Assumptions are stated so they can be re-run. When Part XX lands, this table is the thing to reconcile.**

**A. Shared jurisdiction cell — fixed monthly cost (`eu-1`, the default)**

| Component | Spec | $/mo |
|---|---|---|
| Kubernetes workers (37 services, 8 planes) | 3 × OVH RISE-L (16c/32t, 128 GB) @ $177 | 531 |
| Postgres primary + replica (CloudNativePG) | 2 × OVH RISE-M (12c/24t, 64 GB) @ $118 | 236 |
| ClickHouse (analytics + SigNoz backend) | 1 × OVH RISE-L @ $177 | 177 |
| Media plane — Kamailio SBC + LiveKit SFU/SIP | 2 × OVH RISE-M @ $118 | 236 |
| Batch / AI workers — WFM optimiser, self-hosted speech, QA pipeline | 1 × OVH RISE-XL (EPYC 9455, 48c/96t) @ $354 | 354 |
| Valkey + NATS JetStream + Keycloak + Typesense | 1 × OVH RISE-M @ $118 | 118 |
| GPU tier for self-hosted STT/TTS (V1, indigenous languages) | 1 × rented L4-class | 400 |
| Cloudflare — R2 storage, Realtime TURN/SFU egress, CDN, WAF | usage; **1,000 GB free tier ≈ 46,000 free audio call-hours** | 150 |
| Off-site backup and PITR archive | R2 + cross-provider copy | 80 |
| Observability (SigNoz + Langfuse, self-hosted on the above) | marginal | 0 |
| **Total, shared cell** | **capacity ≈ 3,000–5,000 seats; ≈ 1,400–2,200 concurrent transcoded voice legs** (Part VI §6.6) | **$2,282** |

Derived: **$0.46–$0.76 per seat per month at 3,000–5,000 seats.** We model **$1.30/seat/month** to allow for running at 35–50% of theoretical capacity, which is what a real deployment does.

Other footprints, derived on the same basis:

| Footprint | Basis | $/mo |
|---|---|---|
| `ke-1` / `ng-1` **media + inference satellite** | 20–30% of a full cell (§0.6 v1.2, GPU included) | **$1,200** each |
| `za-1` cell on AWS `af-south-1` | ~+15% regional premium, reduced service availability, managed components where self-hosting is not viable | **$3,500** |
| `ng-1` / `rw-1` full cell on a local provider | ~1.8× `eu-1` — local bare metal is dearer and thinner | **$4,200** |
| Dedicated single-tenant cell (Enterprise SKU) | as above + isolation overhead | **$4,200–5,200** |

**B. Per-unit variable cost — AI digital conversation**

Assumptions: 8 turns per conversation; ~1,500 input tokens per turn (system prompt + retrieved context + history) with **70% prompt-cache hit at 0.1× read cost**; ~150 output tokens per turn. Model mix **75% Gemini 3.1 Flash-Lite ($0.25 in / $1.50 out per 1M) + 25% Claude Sonnet 5 ($2.00 / $10.00)** → blended **$0.6875 in / $3.625 out per 1M**.

| Line | Arithmetic | $ |
|---|---|---|
| LLM input | 8 × 1,500 = 12,000 tok × (0.30 + 0.70 × 0.1) = 4,440 effective tok × $0.6875/1M | 0.00305 |
| LLM output | 8 × 150 = 1,200 tok × $3.625/1M | 0.00435 |
| RAG — embedding + hybrid retrieval + rerank | pgvector self-hosted; embedding at ≤$0.016/1M params-class | 0.00050 |
| Guardrail passes (16 in+out checks, GPT-5.6-luna $0.10/$0.60) | 6,400 in × $0.10/1M + 1,600 out × $0.60/1M | 0.00160 |
| Verification pass (Gemini 3.7 Flash $0.75/$3.75) | 2,500 in × $0.75/1M + 250 out × $3.75/1M | 0.00281 |
| Compute, storage, event ingest, Langfuse trace | allocated | 0.00200 |
| **Total — fully-run AI digital conversation** | | **$0.01431 → use $0.014** |
| **Escalated AI digital conversation** (shorter, no verification pass) | ~60% of the above | **$0.0085** |

**C. Per-unit variable cost — AI voice minute**

| Line | Arithmetic | $ / min |
|---|---|---|
| STT | blended: Azure accented English (price **not published** — assumed $0.008/min against AWS Transcribe's $0.010) and AssemblyAI Universal-Streaming $0.0025 | 0.0060 |
| LLM | 3 turns/min × (600 cached-effective in + 120 out) at blended $0.6875/$3.625 | 0.0025 |
| TTS | agent speaks ~40% of the minute ≈ 320 chars; blended $25/1M chars (Polly Generative $30, Aura-1 $15) | 0.0080 |
| Media — LiveKit self-hosted SFU + Cloudflare Realtime egress | derived $0.00025/min compute + $0.0000176/min egress | 0.0015 |
| Guardrail + PII/PAN redaction inline | | 0.0008 |
| **Total — shared cell** | | **$0.0188 → use $0.019** |
| **At scale, self-hosted speech tier** | STT → ~$0.0004/min, TTS → ~$0.002/min | **$0.012–0.014** |

**D. Derived cost per Verified Resolution — the number the whole model rests on**

*Digital*, at 60% containment and 80% verification of contained:

| Step | Arithmetic |
|---|---|
| Per 1,000 AI-handled conversations | 600 contained × $0.014 = $8.40; 400 escalated × $0.0085 = $3.40 → **$11.80** |
| Verified Resolutions produced | 600 × 0.80 = **480** |
| **Cost per Verified Resolution (digital)** | $11.80 ÷ 480 = **$0.0246** |
| Gross contribution at $0.15 list | ($0.15 − $0.0246) ÷ $0.15 = **83.6%** |
| Gross contribution at $0.06 (100k+ tier) | ($0.06 − $0.0246) ÷ $0.06 = **59.0%** — but at that volume unit cost falls to ~$0.020, giving **66.7%** |

*Voice*, at 45% containment, 78% verification, 3.0 min contained / 2.0 min escalated:

| Step | Arithmetic |
|---|---|
| Per 1,000 AI-handled calls | 450 × 3.0 = 1,350 min; 550 × 2.0 = 1,100 min → 2,450 min × $0.019 = **$46.55** |
| Verified Resolutions produced | 450 × 0.78 = **351** |
| **Cost per Verified Resolution (voice)** | $46.55 ÷ 351 = **$0.1326** |
| Gross contribution at $0.35 list | ($0.35 − $0.1326) ÷ $0.35 = **62.1%** |
| Gross contribution at $0.22 (50k+ tier) | with self-hosted speech at $0.013/min → cost $0.0907 → **58.8%** |

**This 5.4× cost ratio ($0.1326 ÷ $0.0246) is the entire justification for splitting D6's band by channel.** A single price at the bottom of D6's band ($0.10) would be **loss-making on voice** at −33% contribution. A single price at the top ($0.35) would be absurd on digital at 93% contribution and would fail the §21.1 clearing test.

**E. Other per-unit costs**

| Line | Derivation | Cost |
|---|---|---|
| Recording storage | Opus 64 kbps ≈ 0.48 MB/min; 1,000 contacts × 4 min = ~2 GB/agent/month new; 90-day steady state ≈ 6 GB; R2 at $0.015/GB-mo, **zero egress** | **$0.09 / seat / mo** |
| QA — AI evaluation on 100% of interactions | Part X §A.14 tiered pipeline at 1,000 contacts/agent/month (naive all-frontier is $36) | **$3.30 / seat / mo**; $2.60 at 500-seat scale; $2.20 at 2,000-seat scale |
| WFM — forecast + optimiser compute | batch on an existing RISE-XL, amortised | **$0.30 / seat / mo** |
| Agent Assist — real-time copilot per human-handled interaction | ~4 suggestion calls + summary at luna/Flash-Lite rates | **$0.004 / interaction**; $0.003 at scale |
| 100% voice transcription for analytics | self-hosted Whisper-large-v3 on the L4 tier: ~40× realtime × 400 GPU-hr/mo = ~960,000 audio-min/mo ÷ $400 | **$0.0004 / min** |
| Language Pack — GPU share per language per tenant | amortised across tenants on the pack | **$200/mo** at 1 tenant, **$40/mo** at 10, **$15/mo** at 30 |
| Support — pooled tier 1 | | **$60 / account / mo** |
| Support — named CSM | 0.15 FTE at $2,500/mo loaded (Nairobi/Cape Town) | **$375 / account / mo** |
| Support — named TAM (Enterprise) | 0.5 FTE at $8,000/mo loaded | **$4,000 / account / mo** |
| Payment processing | §21.7.4 | **1.8–3.5% of revenue** |

**Gross-margin convention used throughout:** COGS includes hosting, all third-party AI/speech/LLM usage, carrier pass-through cost, storage, payment processing and **customer-support cost**. It excludes sales, marketing, R&D and G&A. Support is included because a support organisation is a genuine cost of serving revenue and excluding it produces the flattering 85% "SaaS gross margin" that has never once described a contact-centre platform.

### 21.8.2 Archetype 1 — 20-seat SME (South African insurance broker, POPIA, ZAR-billed)

**Profile:** 20 seats, 20,000 contacts/month (60% digital, 40% voice), Growth tier, WFM+QA, one Compliance Pack, no Language Pack, shared `za-1` cell, ZAR billing, debit order.

**Revenue build**

| Line | Arithmetic | $/mo |
|---|---|---|
| Core Platform — Growth | 20 × $29 | 580 |
| WFM + QA bundle | 20 × $12 | 240 |
| Compliance Pack — POPIA + PCI (≤50-seat band) | 1 × $250 | 250 |
| AI Digital — Verified Resolutions | 12,000 digital × 55% contained = 6,600; × 80% verified = **5,280** × $0.15 (0–5k at $0.15, 5,001–5,280 at $0.12 → blended $0.1498) | 791 |
| AI Voice — Verified Resolutions | 8,000 voice × 50% AI-first = 4,000; × 40% contained = 1,600; × 75% verified = **1,200** × $0.35 | 420 |
| Telephony pass-through | 36,000 min; blended carrier cost $0.012/min (inbound-heavy ZA) = $432 × 1.35 | 583 |
| WhatsApp templates | 4,000 utility × $0.0076 = $30.40 × 1.20 | 36 |
| **Total MRR** | | **$2,900** |
| ARPU per seat | $2,900 ÷ 20 | **$145** |

**Direct cost build**

| Line | Arithmetic | $/mo |
|---|---|---|
| Infrastructure allocation | 20 × $1.30 | 26 |
| Recording storage | 20 × $0.09 | 2 |
| AI digital compute | 6,600 × $0.014 + 5,400 × $0.0085 | 138 |
| AI voice compute | (1,600 × 3.0) + (2,400 × 2.0) = 9,600 min × $0.019 | 182 |
| QA pipeline | 20 × $3.30 | 66 |
| WFM compute | 20 × $0.30 | 6 |
| Telephony carrier cost | 36,000 × $0.012 | 432 |
| WhatsApp — Meta cost | | 30 |
| Payment processing | 3.5% × $2,900 | 102 |
| Support — pooled tier 1 | | 60 |
| **Total COGS** | | **$1,044** |

**Result**

| Metric | Value |
|---|---|
| Revenue | **$2,900** |
| COGS | **$1,044** |
| **Gross profit** | **$1,856** |
| **Gross margin** | **64.0%** |
| **Gross profit per seat** | **$92.80** |
| Gross margin **excluding telephony pass-through** | ($2,317 − $612) ÷ $2,317 = **73.6%** |
| Annualised gross profit | **$22,272** |

### 21.8.3 Archetype 1b — the 8-seat self-serve account, for contrast

| Line | $/mo |
|---|---|
| Core Platform — Growth, 8 × $29 | 232 |
| AI Digital Verified Resolutions: 4,800 digital × 55% × 80% = 2,112, less 500 free = 1,612 × $0.15 | 242 |
| AI Voice Verified: 3,200 × 50% × 40% × 75% = 480, less 150 free = 330 × $0.35 | 116 |
| Telephony (14,400 min × $0.012 × 1.35) | 233 |
| **Revenue** | **$823** |
| COGS: infra $10 + AI digital $56 + AI voice $73 + telephony $173 + payments $29 + support $60 | **$401** |
| **Gross profit / margin** | **$422 / 51.3%** |

### 21.8.4 Archetype 2 — 100-seat mid-market (Kenyan bank/telco, ODPC, KES-billed)

**Profile:** 100 seats, 100,000 contacts/month (50/50 digital/voice), Growth tier, full add-on stack, one Compliance Pack, Swahili Language Pack, `ke-1` satellite + `eu-1` cell, M-Pesa/bank transfer.

**Revenue build**

| Line | Arithmetic | $/mo |
|---|---|---|
| Core Platform — Growth | 100 × $29 | 2,900 |
| WFM + QA bundle | 100 × $12 | 1,200 |
| Analytics Pro | 100 × $6 | 600 |
| Agent Assist | 100 × $9 | 900 |
| Compliance Pack — Kenya ODPC + PCI (51–250 band) | 1 × $750 | 750 |
| Language Pack — Swahili | 1 × $450 | 450 |
| AI Digital — Verified Resolutions | 50,000 digital × 80% AI-first = 40,000; × 60% contained = 24,000; × 80% verified = **19,200** × $0.12 | 2,304 |
| AI Voice — Verified Resolutions | 50,000 voice × 60% AI-first = 30,000; × 45% contained = 13,500; × 78% verified = **10,530** × $0.30 | 3,159 |
| Telephony pass-through | 200,000 min; Kenya blended carrier $0.0070/min (80% inbound at KES 0.50 ≈ $0.0039, 20% outbound at $0.0193) = $1,400 × 1.35 | 1,890 |
| WhatsApp templates | 30,000 utility × $0.0040 = $120 × 1.20 | 144 |
| **Total MRR** | | **$14,297** |
| ARPU per seat | | **$143** |

**Direct cost build**

| Line | Arithmetic | $/mo |
|---|---|---|
| Infrastructure allocation (incl. `ke-1` satellite share) | 100 × $1.30 + satellite share $9 | 139 |
| Recording storage | 100 × $0.09 | 9 |
| AI digital compute | 24,000 × $0.014 + 16,000 × $0.0085 | 472 |
| AI voice compute | (13,500 × 3.0) + (16,500 × 2.0) = 73,500 min × $0.019 | 1,397 |
| QA pipeline | 100 × $3.30 | 330 |
| WFM compute | 100 × $0.30 | 30 |
| Agent Assist | ~65,000 human-handled interactions × $0.004 | 260 |
| Language Pack GPU share (Swahili, ~10 tenants on the pack) | | 200 |
| Telephony carrier cost | | 1,400 |
| WhatsApp — Meta cost | | 120 |
| Payment processing | 3.0% × $14,297 | 429 |
| Support — named CSM (0.15 FTE) + pooled | | 525 |
| **Total COGS** | | **$5,311** |

**Result**

| Metric | Value |
|---|---|
| Revenue | **$14,297** |
| COGS | **$5,311** |
| **Gross profit** | **$8,986** |
| **Gross margin** | **62.9%** |
| **Gross profit per seat** | **$89.86** |
| GM excluding telephony pass-through | ($12,407 − $3,911) ÷ $12,407 = **68.5%** |
| Annualised gross profit | **$107,832** |
| Annual contract value | **$171,564** |

---
### 21.8.5 Archetype 3 — 500-seat enterprise (Nigerian tier-1 bank, NDPA, dedicated `ng-1` cell)

**Profile:** 500 seats, 500,000 contacts/month (40% digital, 60% voice), Enterprise tier, full add-ons, dedicated cell, three Language Packs, Integration Platform, USD-billed with quarterly prepay.

**Revenue build**

| Line | Arithmetic | $/mo |
|---|---|---|
| Core Platform — Enterprise | 500 × $45 | 22,500 |
| WFM + QA bundle (Enterprise rate) | 500 × $10 | 5,000 |
| Analytics Pro (Enterprise) | 500 × $5 | 2,500 |
| Agent Assist (Enterprise) | 500 × $8 | 4,000 |
| Ticketing Pro | 500 × $5 | 2,500 |
| Compliance Pack — Nigeria NDPA/GAID + PCI + CBN (251–1,000 band) | 1 × $1,800 | 1,800 |
| Language Packs — Hausa, Yoruba, Igbo (Enterprise $400) | 3 × $400 | 1,200 |
| Integration Platform (Enterprise) | | 900 |
| Dedicated cell — `ng-1`, priced at 2.0× run cost | | 8,400 |
| AI Digital — Verified Resolutions | 200,000 × 85% = 170,000 AI-first; × 62% = 105,400 contained; × 82% = **86,428** verified; blended tier rate $0.090 | 7,779 |
| AI Voice — Verified Resolutions | 300,000 × 55% = 165,000 AI-first; × 45% = 74,250 contained; × 78% = **57,915** verified × $0.24 | 13,900 |
| Telephony pass-through | 1,200,000 min; Nigeria blended carrier $0.0054/min (85% inbound at NGN 5 ≈ $0.0037, 15% outbound at $0.0148) = $6,480 × 1.30 | 8,424 |
| WhatsApp templates | 200,000 utility × $0.0067 = $1,340 × 1.15 | 1,541 |
| **Total MRR** | | **$80,444** |
| ARPU per seat | | **$161** |
| **ACV** | | **$965,328** |

**Direct cost build**

| Line | Arithmetic | $/mo |
|---|---|---|
| Dedicated `ng-1` full cell | local bare metal ≈ 1.8 × `eu-1` | 4,200 |
| Recording storage (500 × $0.09) + extended retention | | 60 |
| AI digital compute | 105,400 × $0.012 + 64,600 × $0.0075 (scale rates) | 1,750 |
| AI voice compute | (74,250 × 3.0) + (90,750 × 2.0) = 404,250 min × $0.014 (self-hosted speech) | 5,660 |
| QA pipeline (scale) | 500 × $2.60 | 1,300 |
| WFM compute | 500 × $0.30 | 150 |
| Agent Assist | ~320,000 human-handled × $0.004 | 1,280 |
| Language Packs GPU (3 × $200) | | 600 |
| Telephony carrier cost | | 6,480 |
| WhatsApp — Meta cost | | 1,340 |
| Payment processing | 2.5% × $80,444 | 2,011 |
| Support — named TAM (0.5 FTE) + on-call premium | | 5,000 |
| **Total COGS** | | **$29,831** |

**Result**

| Metric | Value |
|---|---|
| Revenue | **$80,444** |
| COGS | **$29,831** |
| **Gross profit** | **$50,613** |
| **Gross margin** | **62.9%** |
| **Gross profit per seat** | **$101.23** |
| GM excluding telephony and WhatsApp pass-through | ($70,479 − $22,011) ÷ $70,479 = **68.8%** |
| Annualised gross profit | **$607,356** |

### 21.8.6 Archetype 4 — 2,000-seat BPO (pan-African, 6 end-client organizations, 4 jurisdictions)

**Profile:** 2,000 committed seats, 2.2m contacts/month (45% digital, 55% voice), BPO band $21, per-organization isolation and rebilling, full white-label, four Compliance Packs, four Language Packs, one hard-localisation cell (`rw-1`), USD wire.

**Revenue build**

| Line | Arithmetic | $/mo |
|---|---|---|
| Core Platform — BPO band (1,000–2,499) | 2,000 × $21 | 42,000 |
| WFM + QA bundle (BPO rate) | 2,000 × $8 | 16,000 |
| Analytics Pro + per-organization report packs (BPO) | 2,000 × $4 | 8,000 |
| Agent Assist (BPO) | 2,000 × $6 | 12,000 |
| White-label module + per-organization fee | $2,500 + (6 × $350) | 4,600 |
| Integration Platform (BPO) | | 1,800 |
| Compliance Packs — ZA, KE, RW, EG (first at 1,001+ band $3,500, each additional at 50%) | $3,500 + 3 × $1,750 | 8,750 |
| Language Packs — Swahili, isiZulu, Amharic, Darija (BPO $350) | 4 × $350 | 1,400 |
| Dedicated hard-localisation cell — `rw-1` (Rwanda Art. 50) | | 6,000 |
| AI Digital — Verified Resolutions | 990,000 × 70% = 693,000 AI-first; × 58% = 401,940 contained; × 80% = **321,552** verified × $0.06 | 19,293 |
| AI Voice — Verified Resolutions | 1,210,000 × 40% = 484,000 AI-first; × 42% = 203,280 contained; × 78% = **158,558** verified × $0.18 (negotiated below the $0.22 band, at the floor) | 28,540 |
| Telephony pass-through | 5,082,000 min; multi-country blended carrier $0.008/min = $40,656 × 1.22 | 49,600 |
| WhatsApp templates | 800,000 mixed × $0.006 avg = $4,800 × 1.12 | 5,376 |
| **Total MRR** | | **$203,359** |
| ARPU per seat | | **$102** |
| **ACV** | | **$2,440,308** |

**Direct cost build**

| Line | Arithmetic | $/mo |
|---|---|---|
| Infrastructure — dedicated cluster in `za-1`, `rw-1` full cell, `ke-1`/`ng-1` satellites, GPU tier | | 9,500 |
| Recording storage (2,000 × $0.09) + per-organization retention variants | | 220 |
| AI digital compute | 401,940 × $0.011 + 291,060 × $0.007 | 6,458 |
| AI voice compute | (203,280 × 3.0) + (280,720 × 2.0) = 1,171,280 min × $0.012 | 14,055 |
| QA pipeline (2,000-seat scale) | 2,000 × $2.20 | 4,400 |
| WFM compute | 2,000 × $0.25 | 500 |
| Agent Assist | ~1,670,000 human-handled × $0.003 | 5,010 |
| Language Packs GPU (4, amortised) | | 900 |
| Telephony carrier cost | | 40,656 |
| WhatsApp — Meta cost | | 4,800 |
| Payment processing (USD wire) | 1.8% × $203,359 | 3,660 |
| Support — 1.0 named TAM + 0.5 solution engineer + shared incident channel | | 12,000 |
| **Total COGS** | | **$102,159** |

**Result**

| Metric | Value |
|---|---|
| Revenue | **$203,359** |
| COGS | **$102,159** |
| **Gross profit** | **$101,200** |
| **Gross margin** | **49.8%** |
| **Gross profit per seat** | **$50.60** |
| GM excluding telephony and WhatsApp pass-through | ($148,383 − $56,703) ÷ $148,383 = **61.8%** |
| Annualised gross profit | **$1,214,400** |

**Read — the most important margin finding here.** The BPO is simultaneously the **largest gross profit** ($1.21m/yr) and the **worst gross margin** (49.8%), and the entire gap is telephony: $49,600 of revenue on $40,656 of cost is an **18.0% margin line consuming 24% of revenue**. Two fixes, both worth pursuing:

| Fix | Mechanics | Result |
|---|---|---|
| **BYOC** (customer's own carrier at $0.002/min) | telephony revenue $49,600 → $10,164; telephony cost $40,656 → $0; payments −$710 | Revenue **$163,923**, COGS **$60,793**, **GM 62.9%**, gross profit **$103,130 — up $1,930 on 19% less revenue.** Margin- *and* profit-accretive, and it removes a $40,656/month carrier payable from our working capital |
| **Own the interconnect** (direct in-country SIP, blended carrier $0.008 → $0.005/min) | cost $40,656 → $25,410; customer rate unchanged | Telephony-line margin 18.0% → **48.8%**; blended **GM 57.3%**; gross profit **$116,446 (+15%)**. This is the D1 dividend collected commercially, and the strongest argument for treating the Carrier Abstraction Layer as a Sprint V1 requirement |

**Read — and this is the most important margin finding in the document.** The BPO is simultaneously the **largest gross profit** ($1.21m/year, more than double the 500-seat enterprise) and the **worst gross margin** (49.8%). The entire gap is telephony: $49,600 of revenue on $40,656 of cost is an **18.0% margin line consuming 24% of revenue**. Strip it and the account runs at 61.8% — in line with everything else.

**Two fixes, and both should be pursued:**

### 21.8.7 Comparison, and the verdict

| | **20-seat SME** | **100-seat mid-market** | **500-seat enterprise** | **2,000-seat BPO** |
|---|---|---|---|---|
| Revenue / month | $2,900 | $14,297 | $80,444 | $203,359 |
| COGS / month | $1,044 | $5,311 | $29,831 | $102,159 |
| **Gross profit / month** | **$1,856** | **$8,986** | **$50,613** | **$101,200** |
| **Gross margin** | **64.0%** | **62.9%** | **62.9%** | **49.8%** |
| GM ex-pass-through | 73.6% | 68.5% | 68.8% | 61.8% |
| **Gross profit / seat** | **$92.80** | **$89.86** | **$101.23** | **$50.60** |
| ARPU / seat | $145 | $143 | $161 | $102 |
| Pass-through % of revenue | 21.3% | 14.2% | 12.4% | 27.0% |
| Fixed SKUs (platform + add-ons + compliance + language) as % of revenue | 36.9% | 41.4% | 50.9% | 48.3% |
| High-margin SKU revenue (Compliance + Language) | $250 (8.6%) | $1,200 (8.4%) | $3,000 (3.7%) | $10,150 (5.0%) |
| Estimated loaded CAC | $350 self-serve / $4,000 sales-led | $9,000 | $45,000 | $110,000 |
| **CAC payback (months)** | **0.2 / 2.2** | **1.0** | **0.9** | **1.1** |
| Realistic annual gross churn | 18% | 9% | 5% | 4% (but concentration risk) |
| Sales cycle | days | 6–10 weeks | 4–7 months | 6–12 months |

**Verdict.** **Most profitable: the 100-seat mid-market operator with the full add-on stack** — not the highest margin (the SME is) but the only archetype combining 62.9% GM, a 1.0-month CAC payback, 9% churn, a 6–10 week cycle, **no dedicated cell, no white-label build, no per-organization billing build**, and full penetration of the two 83%-margin SKUs. Ten of them produce $1.08m of annual gross profit for ~$90k of CAC and one CSM. **Largest absolute profit: the BPO** ($1.21m/yr from one logo) — see §21.14.4 on what that concentration does to a bootstrapped company. **Best SKU mix:** Core Platform + WFM/QA + Agent Assist + **Compliance Pack + Language Pack**, telephony on BYOC — in the mid-market archetype that mix is $6,200 of revenue on $1,290 of cost = **79.2% margin**, and every commercial motion should be aimed at it.

**The negative-margin scenarios, honestly.**

| Scenario | The loss | What fixes it |
|---|---|---|
| **A. Carrier failover on a fixed quoted rate.** We quote Nigeria at a blended $0.030/min all-in; the Africa's Talking route fails for 72 h and traffic falls back to Twilio at **$0.2349/min mobile** | On 200,000 minutes: cost $46,980 against revenue $6,000 — **a $40,980 loss from one incident**, larger than the SME archetype's entire annual gross profit | All three, together: (1) **never quote a fixed blended per-minute rate** — always carrier cost × published multiple, so a failover reprices automatically and visibly; (2) the **fallback surcharge line is contractual and disclosed at signature**; (3) a **hard per-tenant monthly telephony cost ceiling in `svc-telephony`**, above which routing degrades to callback-and-digital. This is a survival control in the service, not a runbook item |
| **B. Language Pack below programme breakeven.** $450 revenue against $200 GPU looks like 56% margin, but the self-hosted model programme (data acquisition, fine-tuning, evaluation, quarterly capability re-probes) is realistically **$8,000–12,000/month amortised** | At 6 tenant-language subscriptions the programme loses ~$7,300/month. Breakeven is **24–28 subscriptions**, after which each increment is ~90% margin | Fund it from the Compliance Pack's margin in years 1–2; sequence languages by tenant demand, not linguistic interest; state the breakeven internally so nobody mistakes an investment for a loss. (Accented English stays **free** — it is the dominant traffic and gating it would gate the product) |
| **C. The high-containment, low-seat tenant.** 400,000 verified digital resolutions/month at $0.06 = $24,000 on ~$8,000 cost (66.7%), but only 30 seats, so platform revenue is $870 | Not negative, but structurally fragile: the whole relationship is one usage line with no fixed floor, and a competitor at $0.04 takes it | Volume tiers below **$0.09 require a 12-month committed minimum**, converting a usage relationship into a contract |
| **D. Under-priced dedicated cells.** A 200-seat dedicated-cell deal at 1.0× run cost | GM **40.1%** and it consumes a full TAM and a whole cell | 400-seat minimum, 36-month term, **2.0× measured run cost floor**, no exceptions. At 2.0× and 200 seats the deal is 51.9% GM — signable but not attractive |
| **E. Professional-services-led deals** | A $45,000 implementation at cost+30% is $10,400 of margin for six weeks of the only two engineers who can ship the 63%-margin product | Cap services at **15% of new ACV**; refuse deals needing more; productise the top three requests |
| **F. The sales-touched sub-15-seat account** | $422/month gross profit against a $4,000 sales-led CAC and a 2.5%/month churn hazard, with the same support and dispute load as a 100-seat account | **Never let a human touch it** — self-serve only below 25 seats (§21.6.4). At a $350 self-serve CAC the payback is 0.8 months and the account is excellent |

**The traps, named:**

| Trap | Why | Fix |
|---|---|---|
| **The sales-touched sub-15-seat account** | $422/month gross profit against a $4,000 sales-led CAC and 2.5%/month churn hazard; identical support load to a 100-seat account | **Never let a human touch it.** Self-serve only below 25 seats; hard rule in §21.6.4 |
| **Under-priced dedicated cells** | At 1.0× run cost a 200-seat dedicated-cell deal is 40.1% GM and consumes a full TAM | 400-seat minimum, 36-month term, **2.0× run cost floor**, no exceptions |
| **Telephony-heavy accounts on a fixed blended minute rate** | See below — this is the only genuinely negative-margin scenario in the model | Published multiple on a per-route card, never a blended rate; hard cost ceiling in `svc-telephony` |
| **Professional-services-led deals** | A $45,000 implementation at cost-plus-30% is $10,400 of margin for six weeks of the only two engineers who can do it, and it delays the product that earns 63% forever | Cap services at **15% of new ACV**; refuse deals that need more; productise the top three requests instead |
| **Language Packs at low tenant count** | See below | Treat as an investment with a named breakeven, not a SKU with a margin |

**The negative-margin scenarios, honestly.**

---
## 21.9 The BPO commercial motion

### 21.9.1 Why the BPO is the primary named channel

| Fact | Commercial reading |
|---|---|
| **CCI Global** announced a **$378m investment** over two years, **94% ($355.3m) to Africa**, allocated ~50% talent, **~38% ($144m) to AI, automation and CX technologies**, ~10% infrastructure. Target markets: **South Africa, Kenya, Rwanda, Ethiopia, Ghana, Botswana, Egypt.** ~15,000 employees, projecting 15–20% annual workforce growth, 80+ global enterprise clients | **$144m of committed, budgeted, board-approved AI and CX technology spend across seven African countries.** Three of those seven — Rwanda, Ethiopia and (latently) Kenya — have hard or switchable data-localisation mandates. This is a buyer with money already allocated and a requirement no incumbent can meet |
| **iSON Xperiences**: 18,000 employees, 19 countries, 37 delivery centres, 500m+ customers served, **already deploying conversational AI, RPA, dynamic IVR, speech and text analytics** | Not an AI-education sale. A displacement sale against tools they already run, judged on residency, language and per-country economics |
| **iQor New Cairo, 5,000 seats** (2026, largest single global contact-centre expansion of the year); **Afrizone Cape Town, 1,100 seats**; June 2026 was Africa's largest single-month expansion month of 2026 | Greenfield sites choose a platform once. Being on the shortlist for a 5,000-seat build is worth more than fifty SME wins |
| **NICE** launched a dedicated in-South-Africa CXone Mpower instance (10 Dec 2025) with Cape Town + Johannesburg DCs and in-Africa voice paths. **Genesys treats Cape Town as a *media satellite only*, not a core deployment region**, and its Dec 2025 expansion announcement added Singapore and Mexico with **no sub-Saharan Africa region** | NICE owns the South African residency high ground. **Neither can serve Rwanda, Zambia or Ethiopia at all**, and neither offers multi-tenant-within-tenant with per-country residency toggles. A pan-African BPO with delivery centres in seven countries cannot be served by either without seven separate contracts and no unified reporting |
| No incumbent offers **`organization_id` as a first-class isolation key on every row**, per-organization residency, per-organization SLA, per-organization branding and per-organization billing extracts | §0.6 makes this structural and states it *"cannot be retrofitted."* It is the single clearest product-level competitive moat in the BPO segment |

### 21.9.2 Seat-band pricing with committed minimums

| Committed seats | Price / seat / mo | Annual committed platform value |
|---|---|---|
| 500–999 | **$24** | $144,000 – $287,712 |
| 1,000–2,499 | **$21** | $252,000 – $629,748 |
| 2,500–4,999 | **$18** | $540,000 – $1,079,784 |
| 5,000+ | **$16** | $960,000+ |

Mechanics:

- Billed monthly on **max(committed seats, actual peak seats)**. The commitment is a floor, not a cap.
- **Burst allowance: 15% of committed seats** may be added seasonally at **1.25× the band rate**, with no commitment and no minimum duration. African BPO demand is genuinely seasonal (retail peaks, telco campaigns, iGaming around fixtures), and a vendor who cannot flex is unusable.
- **Band protection:** crossing into a higher-volume band takes effect immediately and prospectively (per §21.5.5, never retroactively). Falling below a band **does not** re-price the band upward for the remainder of the term. This matters enormously and is covered in §21.9.5.
- **Minimum term 24 months**, 36 preferred, with the migration incentive in §21.9.6 conditional on 36.

### 21.9.3 Per-organization reporting and billing pass-through

This is the product feature that closes BPO deals, and it exists because §0.6 put `organization_id` on every domain row from the first migration.

| Capability | Specification | Why the BPO needs it |
|---|---|---|
| **Per-organization data isolation** | RLS on `tenant_id` **and** `organization_id`; an agent staffed to Organization A cannot see Organization B's conversations, customers, tickets or recordings | The BPO's contracts with its end-clients require it, and a breach loses them the client and us the BPO |
| **Per-organization residency** | An organization may be pinned to a different cell from its siblings — a Rwandan end-client in `rw-1` while the same BPO's UK-facing work sits in `eu-1` | Rwanda Art. 50, Zambia s.70(1), Ethiopia 1321/2024. **Nobody else offers this** |
| **Per-organization reporting** | Full report suite scoped to one organization, with its own branding, its own SLA definitions and its own KPI targets; schedulable and deliverable directly to the end-client | The BPO's monthly client review pack, generated rather than assembled in Excel by an analyst |
| **Per-organization Resolution Ledger extract** | A complete, signed, exportable ledger scoped to one organization, in the BPO's branding, with our rate columns **suppressible** | This is the rebilling artefact. The BPO puts its own margin on top and invoices its client |
| **Per-organization usage statement** | Seats, minutes, messages, resolutions, storage, per organization, per month, API-retrievable | Feeds the BPO's own billing system |
| **Rebill markup** | **The BPO's markup is the BPO's business. We take no share of it and we do not want visibility into it** | Stated explicitly in the contract. A vendor who asks to see the end-client rate is a vendor who might one day compete for the end-client |
| **White-label** | Custom domain, logo, colour system, sender identity, agent-desktop chrome, portal branding, email templates, **"powered by" removed** | $2,500/month + $350/organization/month |
| **Per-organization SLA** | Distinct SLA policies, business hours, escalation chains and credit regimes per organization | The BPO's end-client contracts differ; a single tenant-wide SLA is unusable |

### 21.9.4 Revenue share versus licence

**Licence, not revenue share.** Three reasons: (1) a revenue share requires visibility into the BPO's end-client contract, which we cannot audit and should not ask to see — asking converts a partner into an adversary at the first quarter-end; (2) it caps our price to a percentage of a rate we do not control, so a BPO discounting to win a client cuts our revenue for a decision we could not influence; (3) revenue shares between a platform and a reseller are the most litigated structure in enterprise software, and a bootstrapped company cannot afford the argument.

**The single exception — co-sell.** Where the BPO actively sells our AI SKU into its own client base as a separately-identified line on the end-client's invoice, it is performing a sales function and should be paid: **20% of that end-client's AI resolution revenue for 24 months from that organization's go-live**, self-reported against the per-organization ledger extract. No audit rights are needed because the ledger is the shared source of truth. That is a referral fee with a clean measurement basis, not a revenue share.

### 21.9.5 The seat-cannibalisation problem — the central BPO commercial risk

**The problem.** Our WFM module exists partly to prove AI reduces the human requirement — AI-assisted interactions run **20–35% lower AHT**, and containment removes volume outright. For a BPO, fewer seats means fewer billable hours to its own clients unless its contracts are outcome-based. A seat-priced platform fee therefore punishes the BPO for adopting AI *and* punishes us when it does, and a structure that makes both parties worse off for doing the right thing is not adopted — the AI programme dies in pilot. First, the arithmetic, because the intuition is wrong:

**First, the arithmetic — because the intuition is wrong.**

| | Base case | AI succeeds: seats −25% |
|---|---|---|
| Seats | 2,000 | 1,500 |
| Platform + add-on revenue (at $21 + $18 of add-ons = $39/seat) | $78,000 | $58,500 |
| Contacts (unchanged — the customer's customers still call) | 2.2m | 2.2m |
| Digital AI-first coverage | 70% | 90% |
| Digital Verified Resolutions | 321,552 | 413,424 |
| Voice AI-first coverage | 40% | 60% |
| Voice Verified Resolutions | 158,558 | 237,837 |
| Resolution revenue at $0.06 / $0.18 | $47,833 | $67,616 |
| **Platform + resolution total** | **$125,833** | **$126,116** |

**A 25% seat reduction driven by AI success is revenue-neutral — very slightly accretive.** The reason is structural: one retired agent was handling ~1,100 contacts/month, which at $0.06 digital / $0.18 voice generates **$66–$198 of resolution revenue against $21 of lost platform fee — a 3.1–9.4× replacement ratio. AI adoption is our best revenue event, not our worst**, and that belongs on the first slide of every BPO conversation. What actually needs protecting is the *commitment floor* when seats fall for reasons other than AI — an end-client lost, a campaign ended, a site closed. Four terms handle it:

**What actually needs protecting is not revenue — it is the commitment floor when seats fall for reasons other than AI** (the BPO loses an end-client, a campaign ends, a site closes). Four terms handle it:

| Term | Specification | Purpose |
|---|---|---|
| **1. Committed spend, not committed seats** | The BPO commits to a **total annual platform + AI spend** (e.g. $1.5m/year), not a seat count. Seats may fall to zero against the commitment and resolutions substitute freely. **This is the single most important term in the BPO contract** | Removes any disincentive to automate. The BPO's cost falls as it automates because it stops paying for seats it does not use, while our floor is intact |
| **2. Seat-to-resolution conversion right** | Every seat retired inside the term converts to a **resolution credit of 250 verified digital resolutions per month** for the remainder of the term. Derivation: $21 seat ÷ $0.09 mid-band digital rate = 233; we publish 250, deliberately generous and easy to remember | Makes term 1 concrete and auditable. Protects the *accounting* floor even in the pathological case where seats fall and volume falls together |
| **3. Band protection** | Falling below the committed seat band **because of AI adoption** does not re-price the band upward for the remainder of the term. Falling below because of end-client loss triggers a good-faith re-band at the next anniversary, not immediately | Removes the "if I automate, my unit price goes up" objection, which is otherwise fatal |
| **4. Gainshare option** (elective) | For BPOs on outcome contracts with their own clients: we take **12–18% of the documented cost saving** in place of per-resolution fees, **capped at 1.6×** what the resolution fees would have been, audited against the Resolution Ledger and the BPO's own certified pre-AI baseline | Aligns us with the BPO's own commercial model where it has one. The cap is essential — an uncapped gainshare on a 90%-containment account produces a number the BPO will refuse to pay and we will not be able to collect |

### 21.9.6 The migration incentive

| Component | Specification |
|---|---|
| **Implementation fee waived** | Value $45,000–$150,000 depending on scale. Conditional on 36-month term |
| **Migration credit** | The lesser of **3 months of the incumbent's documented remaining contract value** or **$60,000**, drawn down against platform fees over the first 12 months (not paid in cash). Requires the incumbent invoice as evidence |
| **Dual-running period** | **90 days** with the incumbent and AKILI in parallel at **50% of AKILI platform fees** and full resolution fees. Resolution fees are not discounted, because during dual-running the AI is doing real work and this is the period in which the ROI case is proven |
| **Per-organization phased cutover** | Migrate one end-client organization at a time, each with its own go/no-go gate and rollback. A BPO cannot risk 19 countries on one cutover weekend, and the organization model makes phasing native rather than heroic |
| **Data migration** | Historical conversations, tickets, recordings, transcripts and KB imported at no charge up to 2 TB; above that at $0.02/GB. Refusing to import history is how vendors lose migration deals |
| **Environment Readiness Check** | Run free, pre-contract, across the BPO's desktop fleet (§0.5: Chrome ≤109 on Windows 7 is unsupported). Discovering an unsupported fleet during onboarding is recoverable; discovering it after go-live is not, and a BPO with 3,000 legacy desktops needs to know before signing |
| **Reference commitment in exchange** | A named public case study, four reference calls per year, and one joint conference appearance. This is the *consideration* for the incentive and must be in the contract, not a handshake |
| **Clawback** | If the BPO terminates for convenience before month 24, the migration credit and waived implementation fee become repayable pro-rata. Without a clawback the incentive is a gift |

**Baseline requirement (a product dependency, not a contract term).** Any saving-linked or gainshare term is unprovable without a certified pre-AI baseline. Part IX §9.12 mandates freezing a certified pre-AI forecast and per-intent AHT distribution **≥8 weeks before launch**, *"without which no ROI claim is provable and the customer will dispute the invoice."* Every such contract must reference that frozen baseline by ID.

---

## 21.10 Land and expand

### 21.10.1 The wedge — the single SKU that gets the first "yes"

**Primary wedge: the AI Agent (digital) on WhatsApp and web chat, bought self-serve, priced per Verified Resolution, with a $0 platform fee for the first 90 days and a 60-day exit.**

Why this and not the platform:

| Property | Why it wins the first yes |
|---|---|
| **It does not require ripping anything out.** It sits *in front of* the existing Genesys/NICE/Zendesk/on-prem estate | The single largest objection to a new contact-centre platform is the migration. The wedge has no migration |
| **It is buyable without a committee.** $0 platform fee, pay per outcome, cancel in 60 days | A head of customer service can approve it without procurement, legal or the CIO |
| **Its value is visible in two weeks** | A WhatsApp AI agent handling 3,000 conversations a month produces a Resolution Ledger the buyer can read on day 14 |
| **It exercises the whole differentiated stack** | Channel ownership (D3), language routing (D2), guardrails, disclosure, the ledger. If the wedge works, the platform sale is a formality |
| **WhatsApp is the right channel for this market** | Service messages are **free** on Meta's rate card since Nov 2024, so the customer's marginal channel cost on inbound service traffic is zero |
| **It is priced where no one else is** | $0.15 against Intercom Fin's $0.99, Zendesk's reported $1.20 and Sierra's ~$1.50 |

**One hard constraint from D2/§0.9:** the wedge works only at **T1/T2 effective-text tier**. A Swahili *chat* is fully AI-serviceable (T1 text); a Swahili *call* is human-only (T4 voice) until synthesis exists. The wedge is digital-first by architectural necessity — which is also the cheaper and faster sale.

**Secondary wedge, for regulated enterprises where the AI sale is too early: PCI descoping.** Sell DTMF masking and channel separation on the payment IVR alone, as a bounded project, priced as Core Platform seats for the payment queue plus a Compliance Pack. The buyer's alternative is an audit programme moving them from **SAQ D (329 controls) to SAQ A (22 controls)** by other means, at many times our cost. This wedge lands us inside a bank's CDE boundary with a compliance-team sponsor — the hardest door in the market to open and the best one to be inside.

### 21.10.2 The expansion path

| Stage | SKU added | Trigger | Incremental MRR at 100 seats | Typical elapsed |
|---|---|---|---|---|
| **0. Land** | AI Agent digital (WhatsApp + web) | Self-serve or a 30-minute call | ~$1,500 (at 12,500 verified) | Day 0 |
| **1. Channel expand** | Email + SMS + social onto the same AI agent | Ledger shows containment holding above 50% | +$600 | Week 6 |
| **2. Platform** | Core Platform seats for the human team | The buyer wants one desktop instead of two; usually coincides with the incumbent's renewal notice date | +$2,900 | Month 3–9 |
| **3. Copilot** | Agent Assist | Agents ask for it. This is the only SKU with genuine bottom-up pull | +$900 | Month 4–10 |
| **4. Voice AI** | AI Voice Agent on one queue | Digital containment proven; a T1/T2 voice language available | +$3,159 | Month 6–14 |
| **5. Workforce** | WFM + QA bundle | First capacity-planning crisis, or first QA audit finding | +$1,200 | Month 8–16 |
| **6. Compliance** | Compliance Pack | An EU/UK end-client vendor review, a regulator registration deadline, or a PCI audit | +$750 | Month 6–18 (often earlier — this is frequently pulled forward by an external event) |
| **7. Language** | Language Pack | A market entry, or a CSAT gap on a non-English segment | +$450 | Month 10–20 |
| **8. Analytics + Integration** | Analytics Pro, Integration Platform, Ticketing Pro | Data team engagement; CRM/core-banking federation | +$1,500 | Month 12–24 |
| **9. Residency** | Dedicated DB → dedicated cell | Enterprise security review, or entry into Rwanda/Zambia/Ethiopia | +$600 → +$4,500 | Month 18–36 |
| **Steady state** | | | **~$14,300** from a ~$1,500 land | 18–30 months |

**A ~9.5× expansion from land to steady state on one logo.** That ratio, not new-logo count, is what makes a bootstrapped plan work — and it is why the free Contained/Assisted tiers and the ungated security baseline matter commercially: every one of the nine steps is a conversation with a customer who already trusts the invoice.

### 21.10.3 Pricing mechanics that make expansion frictionless

| Mechanic | Specification | Friction removed |
|---|---|---|
| **Self-serve SKU activation** | Every per-seat add-on (WFM, QA, Analytics Pro, Agent Assist, Ticketing Pro) is activated in `web-admin` by a tenant admin, prorated to the day, no order form, no AE | The three-week purchase-order loop that kills a $900/month upsell |
| **14-day free trial on every add-on, self-activated, auto-reverting** | Enable it, use it, it switches off unless confirmed. No sales contact, no negative opt-out | Removes the "I'd have to justify it" objection entirely |
| **Co-terminus by default** | Every add-on aligns to the parent term's anniversary, prorated at purchase | Removes 11 renewal dates from a customer's calendar |
| **No re-quote on tier crossing** | Volume tiers apply automatically and prospectively (§21.5.5). Nobody has to ask us for a better rate | Removes the annual "can we get a discount" ritual, which is a churn risk disguised as a negotiation |
| **Seat additions self-serve and instant; removals at anniversary** | Stated at signature | |
| **One invoice, one currency, one payment method, all SKUs** | | A second invoice is a second chance to not get paid |
| **Published price list, no hidden rates** | Every rate in §21.4 is on the website | The buyer can build their own expansion business case without us — and they will, which is the point |
| **Entitlement-based, not deploy-based** | Every SKU is a feature flag (`OpenFeature`/Unleash per §0.3) and every promotion path (schema → database → cell) requires **zero application code change** (§0.6) | An upsell is never blocked on an engineering ticket |

### 21.10.4 Metrics and targets — bootstrapped, not venture-scale

| Metric | Definition used | **Target (bootstrapped)** | Venture-scale comparator | Why ours is lower |
|---|---|---|---|---|
| **Gross revenue retention** | Revenue retained excluding upsell, logo churn included | **≥ 90%** (SME segment ≥ 82%) | 95%+ | An SME-inclusive mix in emerging markets carries real business-failure churn that has nothing to do with our product |
| **Net revenue retention** | Including expansion, excluding new logos | **115–125%** | 130–150% | 9.5× land-to-steady-state expansion (§21.10.2) makes 120% achievable without heroics; claiming 140% on a 40-customer base is noise, not a metric |
| **Expansion rate** | Expansion MRR ÷ opening MRR, annualised | **25–35%** | 40%+ | |
| **Logo retention** | | **≥ 88%** annual | 90%+ | |
| **CAC payback** | Loaded CAC ÷ new-customer monthly gross profit | **Self-serve ≤ 3 months; sales-assisted ≤ 8; sales-led ≤ 14; blended ≤ 9** | 12–18 blended | A bootstrapped company cannot fund a 24-month payback. **Payback discipline is the binding constraint, not growth rate** |
| **LTV / CAC** | Gross-profit LTV | **≥ 3.5×** | 3× | Higher target because we have no capital buffer for a miss |
| **Magic number** | Net new ARR ÷ prior-period S&M spend | **≥ 0.7** | 1.0–1.5 | Below 0.7, stop hiring sales and fix the funnel |
| **Blended gross margin** | Per the §21.8.1 convention, support included | **≥ 60%**, and **≥ 70% ex-pass-through** | 75–80% | Telephony pass-through structurally caps this. Report both numbers always — a single blended figure misleads in both directions |
| **Revenue per employee** | | **Year 1 $33k → Year 3 $132k** | $150k+ | |
| **Months of runway** | | **≥ 9 at all times**; below 6 triggers a spend freeze | 18–24 | The only metric that can kill the company |
| **New-logo CAC by channel** | | Self-serve **$350** · inbound/content **$2,200** · outbound mid-market **$9,000** · enterprise **$45,000** · BPO **$110,000** · BPO-referred end-client **$3,500** | | The BPO-referred number is the reason §21.9.4 keeps a co-sell exception |
| **Rule of 40** | | **Not tracked until Year 3.** Meaningless below $2m ARR | | |
| **Resolution dispute rate** | Disputed ÷ billed Verified Resolutions | **< 1.5%**, upheld **< 0.5%** | — | A commercial metric, not a support metric. Above 3% for three months triggers the §21.5.3 termination right, so it is monitored as a P1 signal |

---
## 21.11 Discounting and deal governance

### 21.11.1 Approval thresholds

| Discount to list (on the total contract, weighted) | Approver | Required artefact |
|---|---|---|
| **0–10%** | Account executive, unilateral | Note in CRM |
| **10–20%** | Head of Sales (or CEO while the role is unfilled) | Written justification: competitor named, alternative quantified |
| **20–30%** | **CEO** | Deal desk sheet showing gross margin at the discounted price, CAC payback, and the reference/logo value being obtained in exchange |
| **>30%** | **CEO + CTO jointly**, logged in a standing discount register reviewed monthly | As above, plus an explicit statement of what precedent this sets and which future deals it will be quoted in |
| **Any discount on the Compliance Pack beyond 15%** | **CEO, always, regardless of size** | The Compliance Pack is the margin (D7). Discounting it discounts the company |
| **Any discount below a floor in §21.11.2** | **Refused. Not escalatable.** | — |

### 21.11.2 Floor prices — below which the deal is refused

These are internal and are the only unpublished numbers in this commercial model.

| SKU | List | **Floor** | Gross margin at floor | Rationale |
|---|---|---|---|---|
| Core Platform — Starter | $19 | **$15** | ~62% | Below $15 the seat is not worth metering |
| Core Platform — Growth | $29 | **$22** | ~59% | $22 is the bottom of D6's envelope |
| Core Platform — Enterprise | $45 | **$34** | ~61% | |
| Core Platform — BPO band | $16–24 | **$14** | ~55% | Only at 5,000+ committed seats |
| Verified Resolution — digital | $0.15 | **$0.055** | ~55% at scale unit cost of $0.020–0.025 | Below $0.055 we are underwriting containment risk for free |
| Verified Resolution — voice | $0.35 | **$0.17** | ~24% at $0.129 unit cost; ~30% at self-hosted $0.121 | **Thin, and deliberately so — voice has almost no discount room.** An AE who does not understand this will destroy a deal's economics believing they are matching digital |
| WFM + QA bundle | $12 | **$8** | ~59% | $8 still undercuts Connect's $39 by 4.9× |
| Agent Assist | $9 | **$6** | ~55% | |
| Analytics Pro | $6 | **$4** | | |
| Compliance Pack | banded | **85% of band** | ~92% | See above |
| Language Pack | $350–450 | **$300** | negative below ~24 subscriptions (§21.8.7 Scenario B) | Never discount a pack that has not reached programme breakeven |
| Telephony multiple | ×1.35 | **×1.15** | 13% | Below ×1.15 a single failover event is unrecoverable (§21.8.7 Scenario A) |
| Dedicated cell | from $4,500 | **2.0 × measured run cost**, never lower | 50% | Hard rule |
| Professional services | $850/day | **$650/day** | ~25% | Below $650 we are subsidising an agency |

**One rule overrides all of the above: never discount to a $0 platform fee on a seat SKU.** If free seats are needed, grant *a stated number with a stated expiry in the contract*, so the list price survives and the concession ends. A discounted rate is permanent; a free-seat grant is temporary — a distinction worth more over three years than any single negotiation.

### 21.11.3 Multi-year and prepayment discounts

| Structure | Discount | Applies to |
|---|---|---|
| Annual term, monthly payment | list | |
| Annual term, **annual prepayment** | **−8%** | Platform + add-ons only, never consumption |
| **24-month term**, annual prepayment | **−12%** | |
| **36-month term**, annual prepayment | **−18%** | Maximum standard structural discount |
| **36-month term, full prepayment** | **−22%** | Requires CEO approval; the cash is worth more than the margin to a bootstrapped company, which is why this exists at all |
| Monthly term (no commitment) | **+20%** | The uplift is the product, not a penalty — it prices the optionality the customer is buying |
| Committed resolution volume | tier rate; **overage +25%** | |
| Multi-jurisdiction Compliance Packs | additional packs at **50%** | Structural, published, not a discount |
| Non-profit / public health / education | **−25%**, CEO approval, capped at 3 concurrent accounts | Reputational, bounded |

**Discounts never apply to consumption pass-through** — the multiple is the multiple, because a discounted telephony multiple is a bet on route mix (§21.8.7 Scenario A) and we do not take it at any term length. **And uplift is the counterparty to the multi-year discount:** a 36-month deal at −18% with no uplift clause is a three-year price freeze in a market where the rand can move 20%, so §21.12.1's uplift and this table are negotiated as a pair.

### 21.11.4 Pilot and POC pricing, with a defined conversion mechanism

**Pilots are never free.** A free pilot has no sponsor, no deadline and no consequence for failure, and it will consume a founder's month. Every observable data point supports charging: Sierra charges $50k–$200k for implementation, Crescendo sells a managed outcome from day one, and Freshworks and Yellow.ai give a free *allowance inside a paid product*, not a free project.

| Element | Specification |
|---|---|
| **Duration** | **60 days**, extendable once by 30 days at the same rate with CEO approval |
| **Price** | **List price for everything consumed**, capped at **$4,000** total for mid-market and **$15,000** for enterprise/BPO multi-country |
| **Scope** | Written and signed *before* start: channels, intents, languages, target containment, target CSAT, integration list, and the specific queues in scope |
| **Success criteria** | Numeric, agreed in writing, and *achievable* — a pilot with a 90% containment target on a T3 language is a pilot designed to fail. Typical: digital containment ≥ 45%, verified-resolution rate ≥ 70% of contained, CSAT no worse than the incumbent baseline, TTFAB P95 within SLO in a satellite/cell jurisdiction |
| **Baseline** | A certified pre-AI baseline is frozen before day 1 (Part IX §9.12). No baseline, no pilot — because without it the ROI is arguable and the invoice is disputable |
| **Conversion mechanism** | **100% of pilot fees credit against year-1 platform fees** if a contract is signed within **30 days of pilot end**. After 30 days the credit lapses. This is the entire mechanism: the customer has paid, the money is recoverable, and the recovery has a deadline |
| **Auto-conversion** | The pilot **auto-converts to a 12-month annual contract at list on the pilot's scope** unless the customer gives written notice before the end date. Opt-out, not opt-in. Stated prominently at signature, never buried |
| **Failure handling** | If the written success criteria are not met, the pilot fees are **refunded in full** and there is no contract. This is what makes charging for the pilot acceptable to the buyer, and it forces us to write honest criteria |
| **Hard limits** | Maximum **3 concurrent pilots** company-wide in years 1–2. No custom development inside a pilot — ever. No pilot without a named executive sponsor on the customer side |

### 21.11.5 The first-reference-customer anchoring danger

**The mechanism of the damage.** A founder signs the first 100-seat South African operator at **$12/seat** with resolutions at **$0.05** — ~59% off list. Then: that customer's procurement contact moves to another operator and quotes the number; it circulates at a BPESA event, because South African contact-centre operations is a small, extremely well-connected community of 1,200+ operations and one industry body; a pan-African BPO's procurement team opens with "we understand your price is $12"; and our own AE, having seen $12 approved once, treats $29 as an aspiration. **The first deal does not set a price — it sets the market's belief about our price, and beliefs are more durable than contracts.**

This deserves its own subsection because it is the most likely commercial self-inflicted wound in the plan.

**The rule: the first ten customers are discounted on *structure*, never on *rate*.**

| Instead of discounting the rate | Give |
|---|---|
| | **Free seats with a stated count and expiry** — "40 seats free until 31 March 2027, then billed at $29" |
| | **An extended free resolution allowance** — 5,000/month instead of 500, for 12 months, stated as a design-partner allowance |
| | **Implementation and migration at no charge** ($6,000–45,000 of real value, zero list-price contamination) |
| | **Two Compliance Packs for the price of one, for 12 months** |
| | **A price freeze — no uplift for 36 months**, which is worth 9–15% cumulatively and costs nothing today |
| | **Founder access, roadmap influence, a design-partner advisory seat.** Genuinely valuable to a customer, and free |
| **Maximum rate discount for a first reference: 25%, stepping back to list over 24 months, with the step-up written into the original contract** | Never an open-ended rate |

The consideration must be real and contractual — a named public case study within 90 days of go-live, four reference calls a year, a quoted metric we may publish, and logo rights. A discount given for a reference that is not contractually committed is simply a discount. **And publish the list price on the website before the first customer signs:** a published list that a discount is measured against is defensible; an unpublished one means the first deal *is* the list price, forever.

---

## 21.12 Contract structure

### 21.12.1 Term, renewal, notice and uplift

| Term | Standard | Notes |
|---|---|---|
| **Initial term** | Starter monthly; Growth 12 months; Enterprise 12 months minimum; BPO 24 months minimum | Multi-year priced per §21.11.3 |
| **Auto-renewal** | Yes, for successive 12-month terms | Renewal is disclosed at signature in bold, in the order form, not only in the terms |
| **Notice to terminate** | Starter **any time, effective end of month**; Growth **30 days**; Enterprise **60 days**; BPO **90 days** | We deliberately do **not** use the 90-day-notice-on-a-12-month-term trap that makes cancellation practically impossible. A short notice period is a competitive feature and a forcing function on our own retention |
| **Renewal notification** | Automated notice at **90, 60 and 30 days** before renewal, stating the renewal price and the notice deadline | An auto-renewal the customer did not see coming is a dispute and a bad review |
| **Uplift at renewal** | **CPI of the billing currency + 3%, capped at 8% per annum**, applied to platform and add-on fees only | Never to consumption. Capped, published, symmetrical with §21.7.3's collar |
| **Uplift waiver** | Available as a negotiation currency on multi-year and first-reference deals (§21.11.5) | Costs nothing today, worth 9–15% over 36 months |
| **Price-change protection** | List price increases never apply inside a committed term (§21.5.5) | |

### 21.12.2 Minimum commitments and overage

| Element | Specification |
|---|---|
| Seat commitment | Billed on **max(committed, peak actual)**; additions prorated to the day; removals at anniversary |
| Resolution commitment | Optional; required below the $0.09 digital tier and below the $0.26 voice tier |
| **Overage** | Committed tier rate **+25%** — the same structure Zendesk uses ($1.20 → $1.50), at one-tenth the absolute rate |
| **Carry-forward** | Unused committed resolutions carry forward **one quarter, capped at 25% of the quarterly commitment**. Beyond that they expire | Some carry-forward is necessary because containment ramps unevenly; unlimited carry-forward makes the commitment meaningless |
| **True-up** | Annual, at anniversary, prospective only |
| **Downward flex** | At each anniversary, the seat commitment may be reduced by up to **15%** without penalty, and by more where the reduction is attributable to AI adoption evidenced in the Resolution Ledger (§21.9.5) |
| **Spend cap** | Tenant-set hard ceiling on resolution and consumption spend, enforced by `svc-billing` entitlements. **Nobody gets a surprise invoice** |

### 21.12.3 Service levels and credits — where a published SLA is the differentiator

The closest observable competitor, **Faroflow, publishes no SLA, no uptime commitment and no SOC 2 or ISO claim anywhere, and caps liability at 6 months of fees** (per the competitor teardown that also produced D3's subprocessor finding). That is the norm among small AI-CX vendors, and it is precisely why a bank or a licensed operator will not sign them. **A published, credit-backed SLA is therefore a differentiator, and we publish one.**

**A published, credit-backed SLA is therefore a differentiator, and we publish one.**

| Commitment | Starter | Growth | Enterprise | BPO |
|---|---|---|---|---|
| Platform availability | 99.5% (no credits) | **99.9%** | **99.95%** | **99.95%** |
| Voice availability | — | 99.9% | **99.95%**, with **99.99% available** as a priced Enterprise commitment | 99.95% / 99.99% option |
| **TTFAB SLO** (P50 < 800 ms, P95 < 1,500 ms) | — | Published per country **where a cell or satellite exists** | Same, contractual | Same, per organization |
| RPO / RTO | best effort | 15 min / 4 h | **5 min / 60 min** | 5 min / 60 min |
| P1 response | 48 h | 8 h | **1 h** | **30 min** |
| Credit rate | none | **5% of the monthly platform fee per 0.1% below target**, capped at **30%** | Same, capped at **50%** | Same, capped at 50% |
| **Termination for chronic breach** | — | 3 consecutive months below 99.5% → terminate for cause, pro-rata refund | Same | Same, plus per-organization |
| **Resolution-quality right** | — | — | 3 consecutive months of upheld disputes above 3% of billed resolutions → terminate for cause (§21.5.3) | Same |

**Honesty constraints we impose on ourselves, because an SLA we breach is worse than no SLA:**

- The **contractual** availability figure is deliberately below the **engineering** SLOs in §0.11 (which target 99.95–99.99% per service at V1 maturity). 99.9% at MVP and 99.95% at V1 are the numbers we publish.
- **99.99% voice is an Enterprise-tier commitment only**, because it requires the multi-carrier, multi-AZ media topology in Part VI. Selling it below Enterprise would be selling a topology we have not deployed.
- **A per-country TTFAB SLO is published only where a cell or satellite exists.** At MVP that is `eu-1` and `za-1`; Kenya and Nigeria get theirs at V1 when the satellites land. Publishing a Lagos latency SLO while terminating in Gravelines would be a commitment breached on day one, and §0.6 says so explicitly. **Sales may not commit a TTFAB SLO in a jurisdiction without a footprint, at any price.**
- Credits are the **sole financial remedy** for availability breach (standard, and necessary), but they are **not** the sole remedy overall — the termination rights above are real and are the reason the credit cap is acceptable.
- **Certification honesty:** until SOC 2 Type II and ISO 27001 are actually achieved, we state the target date and publish the control set and evidence pack instead. Claiming a certification we do not hold is the one commercial error from which there is no recovery in a regulated market.

### 21.12.4 Liability — deliberately more generous than the market

| Head of liability | Cap | Comparison |
|---|---|---|
| General | **12 months of fees paid** | Faroflow: 6 months |
| **Data-protection or security breach caused by us** | **24 months of fees paid** | Faroflow: 6 months, all heads |
| Regulatory fines directly attributable to our failure to deliver a contracted compliance control (e.g. the AI disclosure primitive failing) | Within the 24-month cap, and **explicitly not excluded** | Universally excluded by competitors |
| IP indemnity (including AI-output infringement claims) | **Uncapped, we defend** | |
| Wilful misconduct, fraud, death or personal injury | **Uncapped** | Non-excludable anyway |
| Indirect and consequential loss | Excluded | Standard, and we hold this line |

A 24-month data-protection cap is a real exposure taken deliberately: it is the cheapest possible way to win a bank's vendor review against a vendor offering six months, and it costs nothing unless we deserve it.

### 21.12.5 Data-processing terms

| Term | Commitment |
|---|---|
| Roles | Customer is controller; we are processor. Where a BPO is itself a processor for its end-client, we are sub-processor and the chain is documented per organization |
| **Sub-processor list** | **Published**, with **30 days' notice of any change and a right to object**. This is not optional given D3 — a competitor renting its channel layer from Zendesk Sunshine Conversations has a sub-processor surface it cannot fully disclose. Ours is short and ours to publish |
| Cross-border transfers | SCCs where relevant; **a completed TIA supplied as an artefact, not a promise**; per-jurisdiction transfer-basis documentation (POPIA s.72 basis recorded; Nigeria NDPC approval status for SCCs; Kenya ss.48–50; Egypt PDPC licence status; Morocco CNDP authorisation) |
| **Residency guarantee** | Contractual, per tenant and per organization: control plane, data plane, recordings, transcripts, embeddings **and vector indexes** pinned to the named jurisdiction (§0.6). **A jurisdiction with hard localisation gets a full cell or gets no service.** There is no partial compliance and sales cannot negotiate one |
| **Model-routing guarantee** | Contractual: no inference egress outside the tenant's permitted region set. Zambia's s.70(1) covers *processing*, so this is a hard commitment, not a best-effort one (§0.10.10). Zero jurisdiction-policy violations is an SLO (§0.11 `gw-llm`) |
| Breach notification | **To the customer within 24 hours** of our detection — tighter than every statutory clock we face, so the customer can meet Zimbabwe's 24-hour POTRAZ obligation |
| Retention and deletion | Per-tenant, per-jurisdiction, per-data-class matrix, enforced by the storage layer, evidenced in the audit log |
| Audit rights | Annual customer audit or an independent report; **BPO tenants get audit rights per organization**; regulator access facilitated on request |
| DSAR and legal hold | Automated fulfilment; legal hold overrides retention with an audit record |
| Training | **We do not train models on customer content**, and this is a contractual warranty, not a policy page |

### 21.12.6 AI-specific terms and disclaimers

| Term | Commitment |
|---|---|
| Nature of output | AI output is generated content, not professional, legal, financial or medical advice. The customer determines automation scope |
| **Tool-tier warranties** | Contractual reproduction of §0.10.5: Tier 3 (irreversible/financial) requires human approval unless the customer opts in per tool with a stated amount ceiling; **Tier 4 is prohibited to AI under any configuration** — self-exclusion reversal, vulnerability determinations, KYC approval, AML decisions, account closure. This is a *warranty to the customer*, which is why it is in the contract and not only in the docs |
| **Disclosure** | AI disclosure is delivered on every AI-led conversation and cannot be disabled by the customer; only the wording is configurable from an approved set. Contractual, because it protects both parties from Art. 50 exposure |
| Accuracy | No warranty of factual accuracy beyond the thresholds in the **AI Quality Annex** — a contractual annex stating the eval-suite hallucination threshold (< 2%), correct-escalation rate (> 95%), per-language WER tolerance (within 15% of declared baseline) and AI/human QA agreement (Cohen's κ > 0.7). A vendor who publishes no quality numbers is asking to be trusted; we publish thresholds and are measured against them |
| **Remedy for quality failure** | Service credits and the §21.5.3 termination right, not damages. But **a Verified Resolution later shown to be wrong is credited automatically**, without a dispute |
| Model changes | Material model or prompt changes affecting containment or quality are notified **14 days in advance** with eval-delta evidence; the customer may pin the prior version for 30 days |
| Language tiers | The tier registry (§0.9) is a contractual annex. **A T4-voice language is documented as human-only** and the AI will not attempt it — this is a disclosed limitation, not a defect, and disclosing it in the contract is what keeps it from becoming one |
| Human fallback | Guaranteed on every channel, unconditionally, per §0.10.6 |

### 21.12.7 Exit and data portability

**The commitment: leaving is a product feature, not a professional service.**

| Element | Commitment |
|---|---|
| Export scope | Conversations, messages, transcripts, recordings, tickets and full timelines, customer profiles, knowledge base, configuration (queues, skills, SLA policies, workflows, scorecards, prompts), audit log, and the **complete Resolution Ledger** |
| Formats | Documented open formats — JSON/CSV/Parquet for data, standard codecs for media, OpenAPI-described endpoints. Published schema |
| Availability | **Self-serve, at any time, during the term. Not gated behind termination** |
| Post-termination window | **90 days** of read and export access, at no charge, including during a payment dispute (§21.7.5) |
| Cost | **Zero.** No exit fee, no per-GB export charge, no "migration assistance" invoice |
| Deletion | Certified deletion within 30 days of the window closing, with a signed certificate; legal holds honoured and disclosed |
| Assistance | 8 hours of engineering assistance included at Enterprise and BPO tiers, at no charge, to help the customer's next vendor ingest the export |

The last row is counter-intuitive and deliberate. A vendor who helps a departing customer leave cleanly gets referenced by that customer anyway — and in a market of 1,200 South African operations and a handful of pan-African BPOs, reputation compounds faster than any lock-in.

---
## 21.13 Revenue model sensitivity

Base case throughout: the **100-seat mid-market** archetype of §21.8.4 — MRR **$14,297**, COGS **$5,311**, gross profit **$8,986**, GM **62.9%**. One variable moves at a time; arithmetic shown for the first case so the method is reproducible.

**Worked example (containment ×0.70).** Digital 60% → 42%: verified = 40,000 × 0.42 × 0.80 = 13,440 × $0.12 = $1,613 (−$691). Voice 45% → 31.5%: verified = 30,000 × 0.315 × 0.78 = 7,371 × $0.30 = $2,211 (−$948). Revenue $12,658. COGS barely moves, because *every* conversation is still attempted: digital 16,800 × $0.014 + 23,200 × $0.0085 = $432 (−$40); voice (9,450 × 3.0) + (20,550 × 2.0) = 69,450 min × $0.019 = $1,320 (−$77); payments −$49 → COGS $5,145. GM 59.4%, gross profit $7,513 (−16.4%).

| Driver | Case | Revenue | COGS | Gross profit | GM % | Δ GP |
|---|---|---|---|---|---|---|
| **Containment rate** | ×0.70 (digital 42%, voice 31.5%) | $12,658 | $5,145 | $7,513 | 59.4% | **−16.4%** |
| | ×0.85 | $13,478 | $5,228 | $8,250 | 61.2% | −8.2% |
| | **base (60% / 45%)** | **$14,297** | **$5,311** | **$8,986** | **62.9%** | — |
| | ×1.15 | $15,117 | $5,394 | $9,723 | 64.3% | +8.2% |
| | ×1.30 (digital 78%, voice 58.5%) | $15,936 | $5,477 | $10,459 | 65.6% | **+16.4%** |
| **AI adoption pace** (share of volume routed AI-first) | halved (digital 40%, voice 30%) — note verified volume falls below the tier boundary so **unit price reverts upward** to $0.15 / $0.35 | $12,117 | $4,213 | $7,904 | 65.2% | **−12.0%** |
| | base (digital 80%, voice 60%) | $14,297 | $5,311 | $8,986 | 62.9% | — |
| | full (digital 100%, voice 85%) | $16,930 | $6,606 | $10,324 | 61.0% | +14.9% |
| **Price per resolution** | −20% ($0.096 / $0.24) | $13,204 | $5,278 | $7,926 | 60.0% | **−11.8%** |
| | −10% | $13,750 | $5,295 | $8,455 | 61.5% | −5.9% |
| | +10% | $14,843 | $5,327 | $9,516 | 64.1% | +5.9% |
| | +20% | $15,390 | $5,344 | $10,046 | 65.3% | +11.8% |
| **Seat attrition — AI succeeds** (seats −25%, volume unchanged, verified +20%) | 75 seats | $13,990 | $4,967 | $9,023 | 64.5% | **+0.4%** |
| **Seat attrition — client loss** (seats −25%, volume −25%, containment unchanged) | 75 seats | $12,190 | $4,502 | $7,688 | 63.1% | **−14.4%** |
| **Currency** — local-currency lists, USD costs, 20% local depreciation, collar not yet triggered | revenue −16.7% in USD | $11,910 | $5,053 | $6,857 | 57.6% | **−23.7%** |
| — same, with the ±12% collar re-base applied | revenue −12% | $12,581 | $5,073 | $7,508 | 59.7% | **−16.4%** |
| **Telephony carrier cost** +50% (route degradation, published multiple holds) | | $14,997 | $6,032 | $8,965 | 59.8% | −0.2% |
| **Telephony on BYOC** | telephony revenue → $400; cost → $0 | $12,807 | $3,867 | $8,940 | **69.8%** | −0.5% |
| **Compliance + Language attach** lost (customer declines both) | | $13,097 | $5,075 | $8,022 | 61.3% | **−10.7%** |

### 21.13.1 The four things this table says

**1. The structural tension resolves in our favour, and this is the single most important row.** Seats falling 25% *because the AI works* moves gross profit **+0.4%** — effectively neutral, slightly positive. Seats falling 25% *because the customer lost a client* moves it **−14.4%**. The hybrid model has therefore isolated the risk we cannot control (customer demand) from the outcome we are actively engineering (automation). Under pure seat pricing both cases would be −25%. This is what protects revenue when the product works, and it is the answer to the objection Part IX §9.13 raises against seat pricing.

**2. Price per resolution is the *weakest* lever, and the volume tiers are a natural hedge.** A 20% price cut costs 11.8% of gross profit — meaningful but survivable, and it means we can discount to the §21.11.2 floors in a competitive deal without destroying the account. More interestingly, slow AI adoption is partly self-hedging: lower volume falls back into a *higher* unit tier, so halving adoption costs 12.0% of gross profit rather than the ~38% a flat rate would imply, and margin percentage actually *rises*.

**3. Currency is the largest single risk, and the collar earns its keep.** A 20% local depreciation costs **23.7%** of gross profit unhedged — worse than any operational variable in the table. The ±12% re-base collar cuts that to **16.4%**. The natural hedge matters too: the more of our cost base sits in KES/NGN/ZAR (local carriers, African payroll), the smaller this row becomes, which is a further commercial argument for the D1 carrier strategy.

**4. The attach rate of the two high-margin SKUs matters more than the AI price.** Losing the Compliance Pack and Language Pack costs **10.7%** of gross profit on **8.4%** of revenue. D7 is not a slogan; it is a 92%-margin line item, and the commercial organisation should be measured on attach rate at least as hard as on new logos.

---

## 21.14 Three-year indicative plan

### 21.14.1 Assumptions, stated

| Assumption | Value | Basis |
|---|---|---|
| Bootstrapped | Founder capital plus a services-revenue bridge. **No priced equity round modelled** | The company's stated posture |
| Fiscal years | Y1 = Sep 2026–Aug 2027, Y2 = Sep 2027–Aug 2028, Y3 = Sep 2028–Aug 2029 | |
| MVP live | **Month 18** (first paid pilot revenue); V1 with voice and the `ke-1`/`ng-1` satellites **month 23**; V2 month 32. **This is a re-base.** An earlier draft of this section modelled month 4 / 10 / 22, citing Part XVII — but Part XVII§17.7 gives month 20 for first revenue by two independent methods, and Part XV §15.8 reconciles the three estimates and directs planning against month 18. The ramp below is therefore shifted right by 14 months against that earlier draft, and the resulting funding requirement is correspondingly larger. | Part XV §15.8; Part XVII §17.7 |
| Customer mix Y1 | Self-serve SME and sales-assisted mid-market only. **No enterprise, no BPO** — neither will buy a pre-V1 platform, and pretending otherwise is how plans become fiction | |
| AI adoption maturity | Realised ARPU as a share of the §21.8 steady-state archetype ARPU: **Y1 48%, Y2 62%, Y3 71%** | Adoption ramps over 18–30 months (§21.10.2); a plan assuming steady-state ARPU on day one is a hockey stick |
| Gross-margin convention | Includes support, payment processing and all pass-through (§21.8.1) | |
| Churn | SME 18%/yr, mid-market 9%/yr, enterprise 5%/yr | §21.8.7 |
| Bad debt | **3% of non-prepaid African revenue** | §21.7.5 |
| Professional services | Priced at cost + 30%, capped at 15% of new ACV | §21.4.4 |
| Salaries | African-market engineering (Nairobi/Cape Town/Lagos), founders on a minimal draw in Y1–Y2 | |
| FX | Held at the §21.7.2 rates; collar assumed to hold | |

### 21.14.2 The plan

| | **Year 1** | **Year 2** | **Year 3** |
|---|---|---|---|
| **Customers (end of year)** | **11** | **31** | **58** |
| — self-serve SME (≤25 seats) | 7 | 19 | 34 |
| — mid-market (26–250 seats) | 4 | 11 | 21 |
| — enterprise (251–1,000) | 0 | 1 | 2 |
| — BPO (500+ committed) | 0 | 0 | **1** |
| **Seats (end of year)** | **380** | **1,420** | **4,300** |
| Average seats per customer | 35 | 46 | 74 |
| Steady-state ARPU/seat for the mix | $130 | $136 | $137 |
| Adoption maturity factor | 48% | 62% | 71% |
| **Realised blended ARPU / seat / month** | **$62** | **$84** | **$97** |
| **Exit ARR (platform + AI + consumption)** | **$283k** | **$1,431k** | **$5,005k** |
| Recognised platform revenue in year | $146k | $780k | $2,940k |
| Professional services revenue | $85k | $160k | $240k |
| **Total revenue** | **$231k** | **$940k** | **$3,180k** |
| Direct cost — hosting and infrastructure | $46k | $128k | $402k |
| Direct cost — AI, speech, LLM | $18k | $96k | $358k |
| Direct cost — carrier and WhatsApp pass-through | $31k | $178k | $721k |
| Direct cost — payments, storage, bad debt | $12k | $47k | $154k |
| Direct cost — support | $8k | $60k | $205k |
| Direct cost — services delivery | $48k | $92k | $140k |
| **Total direct cost** | **$163k** | **$601k** | **$1,980k** |
| **Gross profit** | **$68k** | **$339k** | **$1,200k** |
| **Gross margin (all-in)** | **29.4%** | **36.1%** | **37.7%** |
| **Gross margin, platform only (ex-services)** | **53.4%** | **58.4%** | **60.2%** |
| **Gross margin, platform ex-pass-through** | **65.8%** | **69.1%** | **70.4%** |
| Headcount (end of year) | 7 | 13 | 24 |
| Cash operating expense | $310k | $760k | $1,720k |
| **EBITDA** | **−$242k** | **−$421k** | **−$520k** |
| **Cumulative EBITDA** | −$242k | −$663k | −$1,183k |
| Revenue per employee | $33k | $72k | $133k |
| NRR | n/a | 118% | 122% |
| Magic number | n/a | 0.71 | 0.94 |
| Infrastructure as % of revenue | 19.9% | 13.6% | 12.6% |

### 21.14.3 Reading the plan honestly

**It is not profitable in three years, and the plan says so.** Cumulative EBITDA of **−$1.18m** is the funding requirement, met from founder capital, retained services margin, revenue-based finance or a small round. A plan showing Y3 breakeven would need either 90 customers (a sales team we cannot fund) or a Y1 headcount of 4 (which cannot ship 37 services). **A bootstrapped contact-centre platform with a real compliance and residency surface is a three-to-four-year build.**

**Why the all-in gross margin looks low.** Services at cost+30% drag 20+ points in Y1; carrier pass-through reaches 23% of revenue by Y3 at an 18–26% margin; and support sits inside COGS by convention. The number to manage is **platform GM ex-pass-through (65.8% → 70.4%)**; the number for a lender is **platform-only (53.4% → 60.2%)**. A single blended figure misleads both audiences, so we publish three.

**Why Y3 accelerates without being a hockey stick.** Y3 adds 27 logos and 2,880 seats, of which **2,000 seats — 47% of the closing base — is one BPO.** Excluding it: 57 customers, 2,300 seats, exit ARR **$2.68m**, i.e. 1.9× Y2 rather than 3.5×. Both numbers are shown deliberately. Y1→Y2 growth of 5.1× on a $283k base is arithmetic on a tiny denominator, not a claim about market pull.

### 21.14.4 The three things about this plan a founder must actually defend

| | Defence |
|---|---|
| **Concentration.** One BPO is 41% of Y3 exit ARR and its loss removes $2.32m of ARR and roughly $940k of gross profit | Mitigations: 24-month minimum term with a clawback; committed spend rather than committed seats (§21.9.5); per-organization structure means losing one end-client is not losing the account; and a hard internal rule that **no single customer may exceed 35% of revenue at the point of contracting** — if a deal breaches it, we cap the committed volume rather than the relationship. This is uncomfortable and correct |
| **The 11-customer Year 1.** Eleven logos looks unambitious | It is deliberate. Eleven customers is what two founders plus a self-serve funnel can onboard, support, and *learn from* while shipping MVP→V1. Twenty-five Y1 customers with a half-built compliance surface produces 25 reference-destroying implementations. The constraint is onboarding capacity, not demand |
| **The services line.** $85k of Y1 services on $146k of platform revenue is 37% of revenue from services | Uncomfortable, necessary, and capped. It is the bridge that funds Y1 and it must fall to **<8% of revenue by Y3** (it reaches 7.5%). If it does not, we have become an agency and the plan is void — this is a tripwire, monitored quarterly |

---

## 21.15 What would make this model fail

Four assumptions, most likely to be wrong first.

### Assumption 1 — that this buyer will accept a metered outcome unit at all

**The bet.** African and emerging-market buyers will pay a variable per-Verified-Resolution fee, understand the Verified/Contained/Assisted distinction, and trust our verification.

**Why it might be wrong.** These buyers have low budget certainty, weak procurement, and finance functions that punish variance. A CFO who cannot forecast a line item to ±10% may reject a variable meter *regardless of how cheap it is*. Zendesk, Intercom and HubSpot sell outcome pricing to buyers with FP&A teams; a 60-seat insurer in Nairobi does not have one. It is entirely possible that "$45/seat, AI included, one number" beats "$29/seat plus $0.15 per verified resolution" in this market even when the second is 30% cheaper.

**Leading indicators (monitored monthly).** More than **30% of pilots** ending with an explicit request for an all-in fixed monthly price. Resolution dispute rate above **3%** (§21.10.4). Customers setting spend caps materially below their actual usage — a direct signal of budget anxiety. Sales-cycle length correlating with the size of the variable component.

**The pivot.** Launch an **"AI Included" bundle** — $65–85/seat/month with a fair-use allowance of ~600 digital and ~120 voice Verified Resolutions per seat per month, overage at list. Keep the Resolution Ledger unchanged: it becomes an internal costing and fair-use-enforcement instrument and a dispute-defence artefact rather than the invoice. **This pivot is cheap because the ledger is already built** — which is the strongest argument for building it as a first-class domain object per D6 even if we end up not billing from it.

### Assumption 2 — that our unit cost stays well below the $0.10–$0.35 band

**The bet.** A verified digital resolution costs **~$0.025** and a verified voice resolution **~$0.133** (§21.8.1), leaving 62–84% contribution.

**Why it might be wrong.** Three specific exposures. **Azure publishes no prices** and is the only vendor with `en-NG`/`en-KE`/`en-ZA`/`en-GH` — a rate 3× our $0.008/min assumption adds $0.016/min, taking voice cost to $0.149 and voice contribution at the $0.22 tier to 32%. **The self-hosted TTS programme may not land**, in which case eight T4-voice languages stay human-only and the Language Pack has no product. **Containment may be structurally lower on African-accented English and code-switched speech than our 45%/60% assumptions**, which raises cost per verified resolution mechanically — every failed attempt is paid for and not billed.

**Leading indicators.** Cost per verified digital resolution above **$0.05** sustained for two months. Voice above **$0.15**. Realised containment more than 8 points below plan on any T1/T2 language. Azure's actual invoiced rate on first contract.

**The pivot.** **Withdraw the voice Verified Resolution SKU and reprice voice per AI-minute** at ~$0.045/min plus telephony pass-through. That transfers containment risk back to the buyer, is directly comparable to Vapi ($0.05/min), Bland ($0.11–0.14) and Parloa's per-minute model, and remains far below every one of them. Digital stays on outcome pricing, where the cost base is safe. The commercial cost of this pivot is real — we lose the cleanest part of the differentiation on the highest-value channel — so it is a genuine fallback, not a plan B we would be happy with.

### Assumption 3 — that local-currency pricing wins deals rather than merely costing us FX

**The bet.** ZAR/KES/NGN/EGP/MAD/GHS price lists with a ±12% collar are a competitive weapon worth the FX exposure, because Smartz Solutions is already winning South African deals with the argument.

**Why it might be wrong.** The objection may be **rhetorical rather than decisive** — cited in a meeting, not scored in an evaluation. Enterprises and BPOs frequently *prefer* USD because their own revenue is USD (SA: UK 55%, US 33% of GBS headcount). If so we would be absorbing a live FX exposure — up to **23.7% of gross profit** on a 20% depreciation (§21.13) — to neutralise an objection that was never going to lose us a deal, while adding six price lists, a quarterly re-base process and a collar clause to every negotiation.

**Leading indicators.** Win-rate delta between locally-quoted and USD-quoted deals below **8 percentage points** over 20+ deals. Fewer than 40% of eligible customers electing local billing when offered. Realised FX loss exceeding **3% of revenue** in any quarter. Collar re-base triggering in more than one currency per year.

**The pivot.** **Quote in local currency, contract in USD-indexed local currency with a ±10% collar** — the customer sees rands, the contract references dollars, and the collar caps their exposure and ours symmetrically. This retains the entire marketing benefit while transferring the tail risk. It is weaker than a true local price list and Smartz would rightly attack it, which is why it is the pivot and not the plan.

### Assumption 4 — that the BPO channel converts inside 18 months

**The bet.** CCI Global's **$144m** allocated to AI/automation/CX technology across seven African countries, plus iSON's 18,000 agents in 19 countries, plus per-country residency toggles no incumbent offers, converts to at least one signed multi-country BPO by month 30. **41% of Y3 exit ARR depends on it.**

**Why it might be wrong.** Large BPOs procure slowly, prefer incumbents for defensibility with their own clients ("we run NICE" is a sales asset to a UK bank), and may spend that $144m on in-house build, on their existing vendors, or on Cognigy-inside-NICE now that the consolidation has happened. A 15,000-employee BPO may also simply refuse to bet client-facing operations on a company with 11 customers — a completely rational position that no amount of product quality overcomes.

**Leading indicators.** No BPO past a **paid multi-country pilot by month 15**. Procurement cycles exceeding 9 months with no signed commitment. A BPO evaluating us for a *single* country only — that is a courtesy evaluation, not a platform decision. Any BPO announcing an in-house AI build.

**The pivot.** **Go around them: sell direct to the BPO's end-clients** in banking, telco, insurance and iGaming, and re-cast the BPO as an *implementation partner on a referral fee* rather than a licensee. The end-client buyer is smaller, faster, less concentrated, and per §21.8.7 the 100-seat mid-market is already our most profitable archetype — so the pivot moves us towards our best economics, not away from them. It costs growth rate, not viability. **Y3 exits at $2.68m instead of $5.0m** (§21.14.3 shows both), and the funding requirement rises by roughly $200k.

### And the tail risk

**That we cannot secure local interconnect in Nigeria and Kenya, and are forced onto CPaaS retail.** Africa's Talking confirms Voice live in only **Kenya, Uganda and Nigeria**, and the Nigerian and Kenyan arbitrage against Twilio is **15.9×** and **20.4×** respectively. If we cannot sign a direct interconnect or a local aggregator in those markets within nine months, voice economics collapse to Twilio retail, at which point telephony is ~94% of a voice-AI minute and the voice resolution SKU is unsellable at any price inside D6's band. *Indicator:* no signed carrier or aggregator agreement in NG/KE by month 9. *Pivot:* make **BYOC mandatory** in those markets — the customer brings the carrier, we charge $0.002/min, and per §21.8.5 this is gross-profit-neutral — and sell voice as agent-assist plus digital AI until interconnect lands.

---

## 21.16 Open inconsistencies referred back to Part 0

Recorded here as proposed ADRs rather than resolved unilaterally, since Part 0 wins on conflict.

| # | Issue | Proposed resolution |
|---|---|---|
| **1** | **D6 states a single channel-agnostic band of $0.10–$0.35 per Verified Resolution.** §21.8.1 derives costs of **$0.0246 digital** and **$0.1326 voice** — a **5.4×** ratio. A single price at $0.10 is loss-making on voice (−33% contribution); a single price at $0.35 fails the §21.1 clearing test on digital | Read D6's band as **channel-specific**: digital **$0.06–0.15**, voice **$0.22–0.35**. Both sit inside or below the stated envelope, so the decision is honoured, but the band must be annotated as split by channel |
| **2** | **§0.14 defines Verified Resolution without reference to language tier**, while §0.9 makes AI evaluation *advisory only* at **T3**. A T3 resolution therefore cannot be verified on an AI entailment check, yet §0.14 permits it | Add to §0.14: a **T3** resolution requires a **non-AI verification basis** (customer confirmation, tool-call evidence, or human QA agreement). Already implemented as a contractual rule in §21.4.2 |
| **3** | **D7 asserts the margin is in the compliance and language SKUs**, but §21.8.7 Scenario B shows the **Language Pack is negative-margin below ~24–28 tenant-language subscriptions** because of the self-hosted model programme in §0.9 | Not a contradiction, but D7 should be annotated: **the Compliance Pack carries D7 in years 1–2 and funds the language programme**; the Language Pack becomes a margin SKU only after programme breakeven, which should be a named milestone |
| **4** | **§0.11's platform-level commitments state 99.9% at MVP without the §0.6 footprint carve-out.** A customer could read a contractual TTFAB SLO into a jurisdiction with no cell or satellite | Add the §0.6 rule to §0.11's contractual paragraph explicitly: **per-country TTFAB SLOs are published only where a cell or satellite exists.** Implemented as a hard sales prohibition in §21.12.3 |
| **5** | *(Downstream, not Part 0.)* **Part X §A.1 frames the seat band as "$25–$45"**, while D6 and Part IX state **$15–$45**, and this document introduces Starter at **$19** | The two describe different motions, not different prices: **$25–$45 is the sales-led band; $15–$24 is the self-serve band.** Recommend annotating Part X rather than changing any price |

---

**End of Part XXI.**
