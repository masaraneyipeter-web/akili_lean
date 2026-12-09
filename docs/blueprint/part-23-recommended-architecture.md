# PART XXIII — RECOMMENDED ARCHITECTURE

**Status:** Synthesis. Conforms to Part 0 v1.3 (binding). Where this document states a number it is taken from Part XIV, Part XX or Part XXI; where it states a decision it is taken from Part 0. This part invents nothing.
**Purpose:** the recommendation, stated once, as a whole, so that a reader who reads only this part and Part XXIV holds the correct mental model and the correct sequence.
**Codename:** AKILI. Internal only; trademark clearance is a separate workstream (Part XXII S-05).

---

## 23.1 The recommendation in one page

### The recommendation, as a single paragraph

Build a contract-first, event-driven, multi-tenant contact-centre platform of **37 services and 5 applications grouped into 8 planes**, deployed as **independently jurisdiction-pinned cells** on self-managed k3s, in which four things are owned outright and everything else is bought, integrated or self-hosted from open source: **the channel layer** (`gw-channel` plus a Connector SDK, because renting it caps channel coverage, residency and gross margin simultaneously), **the carrier abstraction layer** (`svc-telephony`, because Nigerian termination is 15.9× cheaper domestically than on CPaaS retail and Kenyan is 20.4×, and that arbitrage is the margin), **the speech router with a self-hosted model tier** (`svc-speech`, because Azure is the only vendor that recognises `en-NG`/`en-KE`/`en-GH` and nobody at any price sells synthesis for Swahili, isiZulu, Amharic, Somali or isiXhosa), and **the AI orchestration loop** (`svc-ai-orchestrator` on plain provider SDKs, because the differentiator is deterministic, auditable, tier-gated tool execution and a framework would own that control flow). Everything routable — a call, a WhatsApp message, a USSD session, an email, a ticket follow-up, a QA review, an approval — is one **Universal Work Item**, so a new channel is a connector and an enum value rather than a redesign. Every domain row carries **`tenant_id` and `organization_id`** with forced row-level security on both, because the primary named channel is the BPO and that key cannot be retrofitted. Two services — `svc-guardrail` and `svc-audit` — **fail closed**; every other service degrades open, and a customer can always reach a human. The commercial object at the centre is the **Resolution Ledger**: an append-only, per-line-provenanced, customer-exportable record that *is* the invoice. Ship digital before voice, human-served before AI, and AI before workforce management. The result delivers a blended cost of **$0.087–0.100 per verified resolution** and **$40.88 per seat per month** against a published envelope of **$15–45/seat plus $0.06–0.15 digital and $0.22–0.35 voice per resolution**, at roughly **65% gross margin** — numbers that no architecture built on Amazon Connect, Twilio Flex or a rented channel layer can reach in this market.

### The recommendation, as a diagram

```
┌──────────────────────────────────────────────────────────────────────────────┐
│  CELL  — jurisdiction-pinned, independently deployed, never replicating out   │
│         (eu-1 · za-1 · ke-1/ng-1 satellites · eg-1 · xx-1 on contract)        │
│                                                                              │
│   OWNED (the wedge)                    BOUGHT / SELF-HOSTED (the commons)     │
│   ─────────────────────                ──────────────────────────────────     │
│   gw-channel + Connector SDK   ◀────▶  Meta Cloud API · 360dialog · SES       │
│   svc-telephony (CAL + LCR)    ◀────▶  Africa's Talking · Chime SDK · Twilio  │
│   svc-speech (router)          ◀────▶  Azure · Google Chirp · Polly · Piper   │
│   svc-ai-orchestrator          ◀────▶  Gemini · GPT · Claude  (via gw-llm)    │
│   svc-routing (Universal Work Item)                                          │
│   svc-ticket + svc-sla                 Postgres 17 · ClickHouse · NATS        │
│   svc-billing (Resolution Ledger)      Valkey · Keycloak · LiveKit · Kamailio │
│   svc-compliance (jurisdiction)        SigNoz · Langfuse · Envoy · Typesense   │
│   svc-wfm (AI-native planning)         k3s · OpenTofu · Helm · ArgoCD          │
│                                                                              │
│   INVARIANTS: tenant_id + organization_id + RLS on every row · one work-item  │
│   abstraction · guardrail & audit fail closed · media and inference in-cell   │
│   · no SLO published for a jurisdiction without a footprint                   │
└──────────────────────────────────────────────────────────────────────────────┘
```

### The ten decisions that define it

| # | Decision | Binding source | Consequence if reversed |
|---|---|---|---|
| **1** | **Own the channel layer.** `gw-channel` normalises every channel to one message envelope; connectors are ours, built on a published SDK. | D3, §14.3.1 | A 34-percentage-point gross-margin swing on the highest-volume SKU, loss of USSD, and residency fixed in North America for that component |
| **2** | **Own the carrier abstraction; buy the carriers.** `svc-telephony` performs per-attempt least-cost routing across domestic aggregators, wholesale SIP, client-delivered trunks and CPaaS insurance. | D1, §14.3.2 | Voice becomes unsellable in Nigeria and Kenya at any price inside the D6 envelope |
| **3** | **Multi-vendor speech router with a self-hosted model tier.** No single vendor covers this market; language capability is a per-modality tiered registry, never an assumption. | D2, §0.9, §14.3.3 | Either accented English mis-transcribes or the ten synthesis-blocked languages never ship. Both are the moat |
| **4** | **Jurisdiction cells are a product feature, priced.** Physically separate Kubernetes cluster, Postgres, ClickHouse, object store, media plane and model endpoints per cell. | D4, §0.6 | Rwanda, Zambia and Ethiopia become unserviceable; the residency SKU disappears; the latency SLO becomes undeliverable |
| **5** | **Build the orchestration loop; adopt no agent framework.** Plain provider SDKs plus Pydantic, behind `gw-llm`. | §0.4, §14.3.4 | Prompt governance, tool risk tiering and the pre-generation compliance interrupt become someone else's schema at the moment an Art. 50 audit asks for them |
| **6** | **One Universal Work Item for everything routable**, with `ussd` a first-class type at `concurrency_cost` 1.0. | §0.8 | Six services and every historical fact change shape; "add a channel without redesigning the core" stops being true |
| **7** | **Two tenancy keys on every row, RLS forced on both, isolation tests generated.** | §0.6, §0.13.3 | Non-retrofittable. Adding `organization_id` to a live BPO tenant's history is archaeology, not migration |
| **8** | **Self-host the infrastructure (ADR-001).** Postgres, ClickHouse, NATS, Keycloak, LiveKit, SigNoz, Langfuse — one SRE-capable engineer from Sprint F1. | §0.3, §14.1.2 | $14,000–19,000/month at 100 customers, and the managed fallback forfeits D4 entirely because no African region exists on ClickHouse Cloud, Confluent or any managed identity vendor |
| **9** | **The Resolution Ledger is a first-class, append-only, exportable domain object with `our_cost_usd` on every line.** | D6, §14.3.10, Part XXI §21.5 | The invoice becomes indefensible in the first dispute, which D6 states is a certainty rather than a risk |
| **10** | **`svc-guardrail` and `svc-audit` fail closed; everything else degrades open**, split into blocking and spooling audit classes. | §0.11 | Either a customer cannot reach a human during an incident, or a supervisor can silently grant themselves a permission. The split is what makes both properties hold at once |

**If you read nothing else:** four owned subsystems, eight planes, cells as the deployment boundary, one work-item abstraction, two tenancy keys, two fail-closed services, one auditable ledger. Digital before voice. Everything else is procurement.

---

## 23.2 The architecture as a whole

### The full system

```
 CUSTOMER
 ┌───────────────────────────────────────────────────────────────────────────────────┐
 │ PSTN call · WebRTC "Call us" · WhatsApp · web chat · email · SMS · USSD · social   │
 └───┬──────────┬─────────────────────────────────────────────────────────┬──────────┘
     │ SIP/TLS  │ WSS/ICE                                    HTTPS/webhook │
 ════╪══════════╪══════════════════ PLANE 1 — EDGE & EXPERIENCE ═══════════╪══════════
     │          │  api-gateway (Envoy + Node xDS control plane)            │
     │          │      · TLS · JWT introspection · tenant resolution       │
     │          │      · rate limits · WAF hooks · audit tap               │
     │          └─▶ widget-web (≤60 KB, Shadow DOM)                        │
     │             svc-realtime  ──▶ web-agent · web-supervisor            │
     │             (offer-delivery class: 99.99%, p95 <150 ms)             │
     │                                          web-admin · web-portal     │
 ════╪═════════════════════════ PLANE 2 — COMMUNICATION ═══════════════════╪══════════
     │  gw-voice ◀──▶ Kamailio (SBC, registrar, fraud, topology hiding)    │
     │      │    ◀──▶ LiveKit SIP ──▶ LiveKit SFU ──▶ media workers        │
     │      ▼                                                              ▼
     │  svc-telephony  ── carrier adapters ── LCR ── CDR ── fraud     gw-channel
     │      (Africa's Talking · Chime SDK · wholesale SIP ·           + Connector SDK
     │       client SIP · Twilio as insurance)                        (one envelope
     │                                                                for every channel)
     │  svc-recording (DTMF masking windows, PCI redaction)                │
     │  svc-transcript (streaming + batch, redaction propagation)          │
     │  svc-email (MIME, threading, DMARC)   svc-campaign (V1)             │
     │                                                                     │
     └────────────────────▶ svc-conversation  ◀───────────────────────────┘
                            (system of record: conversation, message, state)
                                          │
 ═════════════════════════ PLANE 5 — AI ═══╪═══════════════════════════════════════════
   svc-language ──▶ tier registry (tier_effective_text | tier_effective_voice)
        │                    │  T4 ⇒ AI must not attempt resolution
        ▼                    ▼
   svc-guardrail (FAIL CLOSED, p95 <60 ms voice / <120 ms digital)
        │  PII/PAN · injection · compliance-signal HARD INTERRUPT before generation
        ▼
   svc-ai-orchestrator ──▶ gw-llm ──▶ jurisdiction-pinned model allow-list
        │  typed tools, tiers 0–4     (Gemini · GPT · Claude · in-cell open weights)
        ├──▶ svc-rag ──▶ pgvector (→ Qdrant at V2) · citation binding
        ├──▶ svc-speech ──▶ Azure (en-NG/KE/GH) · Chirp · Polly · self-hosted GPU tier
        ├──▶ svc-aiops (prompt registry, evals, golden sets, promotion gates)
        └──▶ svc-agent-assist (human copilot; never blocks the agent)
                                          │
 ═══════════════════ PLANE 3 — WORK DISTRIBUTION ══════════════════════════════════════
   svc-routing  ◀── UNIVERSAL WORK ITEM ──▶ svc-presence (contiguous state timeline)
   (99.99%, enqueue→offer p95 <1 s)          svc-sla (±5 s, reconciliation sweep)
   overflow · failover · callback            svc-workflow (versioned tenant definitions)
                                          │
 ═════════════════ PLANE 4 — CUSTOMER & CASE ══════════════════════════════════════════
   svc-customer (identity resolution scoped to (tenant_id, organization_id); consent)
   svc-ticket (lifecycle, custom schemas, merge/split, timeline)  ── INTEGRATE: CRM,
   svc-knowledge (per-language variants, gap detection)              incumbent desks
                                          │
 ══════════ PLANE 6 — WORKFORCE & QUALITY ══════════════════════════════════════════════
   svc-wfm (Erlang C + A, WAPE <15%, containment-aware planning · schedules CACHED
            into routing/presence so a 99.5% service never sits in a 99.99% path)
   svc-qa (κ >0.7 per question per language; advisory only at T3)   svc-gamification
                                          │
 ═══════════════════ PLANE 7 — ANALYTICS ═══════════════════════════════════════════════
   outbox ──▶ NATS JetStream ──▶ job-ingest ──▶ ClickHouse ──▶ svc-analytics
   (event→queryable p95 <6 s)                (metric registry; ZERO reconciliation
                                              variance vs OLTP and vs the Ledger)
                                          │
 ═══════════════════ PLANE 8 — PLATFORM ════════════════════════════════════════════════
   svc-identity (fronts Keycloak) · svc-config (definitions) · svc-audit (FAIL CLOSED,
   blocking|spooling) · svc-billing (metering + RESOLUTION LEDGER + rating) ·
   svc-notify · svc-integration · svc-compliance (jurisdiction policy, retention,
   DSAR, breach clocks, SCC/TIA, AI-disclosure ledger)
```

### The walk-through

**A customer arrives** at one of two gateways. A PSTN call reaches **Kamailio**, which terminates carrier TLS, applies fraud controls and hides topology, then hands media to **LiveKit SIP**, which bridges PSTN and WebRTC into one media plane so a browser call and a mobile call are the same object thereafter. A digital contact reaches **`gw-channel`**, which normalises it to one canonical envelope whether it came from Meta's Cloud API, a local SMS aggregator, a USSD gateway or our own 60 KB widget. This is the most consequential commitment in the system: because the envelope is ours, every downstream service is channel-blind, and adding a channel is a connector plus an enum value. `svc-conversation` is then the system of record for conversations and messages and `gw-voice` for the call and leg lifecycle, both writing to their own tables and emitting CloudEvents through the **transactional outbox** — never from application code — so an event cannot exist without the state change that justified it and cannot be lost on rollback.

**Language is resolved before anything else decides anything.** `svc-language` detects the language and reads the **per-modality tier registry**. This is where the architecture earns its complexity: a Swahili chat is `tier_effective_text` T1 and fully AI-serviceable; a Swahili call is `tier_effective_voice` T4 and human-only, because no commercial synthesis exists. A single per-language tier would collapse both into a wrong answer. At **T4** the AI does not attempt resolution — it acknowledges from `svc-language`'s curated, human-authored phrase bank (recorded audio for voice) and creates a work item with `required_language` set. Attempting T4 resolution is a defect, not a degradation.

**The guardrail runs before the model, not after it.** `svc-guardrail` is inline and **fails closed**: an unavailable guardrail blocks AI generation and escalates to a human. Its latency budget is split — p95 under 60 ms on voice, 120 ms on digital — because a single 120 ms target would consume the entire pre-generation allowance in the TTFAB budget and breach the voice SLO while passing its own. Its compliance-signal check is a **hard interrupt evaluated before response generation**: a vulnerability, self-harm, responsible-gambling, fraud, AML or regulator-complaint signal stops resolution and routes to a qualified human, and no configuration disables it.

**The AI decides which workflow, not what to do.** `svc-ai-orchestrator` is a typed state machine with a tool dispatcher, a memory adapter and a handover function. Tools are JSON-Schema'd and tiered: Tier 0 free, Tier 1 authenticated, Tier 2 write-reversible with a confirmation turn and an audit record, Tier 3 write-irreversible requiring human approval by default, **Tier 4 prohibited under any configuration** — self-exclusion reversal, vulnerability determinations, KYC approval, AML decisions, account closure. Every model call goes through **`gw-llm`**, which enforces per-tenant, per-jurisdiction model allow-lists at zero tolerance, pins the prompt version from `svc-aiops`, attributes tokens and cost at ledger granularity, and degrades to a cheaper tier rather than failing when a budget is exhausted. Factual claims about an account come from a tool call or a cited chunk retrieved through `svc-rag`, or they are blocked — grounded or silent. `svc-speech` selects STT and TTS per language, dialect, accent and live confidence, and re-selects mid-call: Azure for `en-NG`/`en-KE`/`en-GH` because no other vendor has those locales, Chirp for indigenous recognition, Polly's `en-ZA` *Ayanda* as the nearest accent voice, self-hosted models where nothing is sold at any price. Media and inference stay inside the tenant's cell — in a satellite that is the entire justification for the GPU.

**Escalation is where the architecture is judged.** Every AI path ends, on failure or on request, at the **Universal Work Item**. `svc-routing` knows nothing about channels: it sees a `type`, a `queue_id`, `required_skills`, `required_language`, a computed `priority` and a `concurrency_cost`. A voice call and a USSD session both cost 1.0 of capacity, because USSD is synchronous and blocking against a network-enforced 60–180 second timeout; a fractional cost would hand one agent five sessions, four of which the network kills first. `svc-presence` maintains a **100% contiguous agent-state timeline** because WFM adherence later depends on it. The offer is delivered over `svc-realtime`'s separately classed 99.99% subscription through a 99.99% gateway listener, because a 99.99% router delivering through a 99.9% transport is bounded at 99.9%.

**The human works in one place.** `web-agent` carries the conversation, customer context, the AI's summary and reason code, suggestions from `svc-agent-assist` — which never blocks and degrades silently — and the disposition surface. `svc-ticket` provides the case when one is warranted, and the decision is recorded as `akili.conversation.ticket_decision.recorded` **including when the decision is that no ticket is needed**, so "deliberately no ticket" and "a missed ticket" are distinguishable in analytics. `svc-sla` runs three clocks — acknowledgement, substantive response, human response — because an automated acknowledgement never satisfies a first-response SLA, and if it did, every tenant's first-response metric would stop measuring anything the day AI was enabled. External systems are integrated rather than displaced: `svc-customer` federates to Salesforce, Zoho, Dynamics or HubSpot behind an 800 ms timeout with a cached fallback, and the CRM stays the system of record for commercial data while we stay the system of record for consent, which is a compliance object.

**Everything becomes a number exactly once, and money is never analytics.** The outbox publishes to NATS JetStream; `job-ingest` projects into ClickHouse with idempotency on event `id`, late arrivals to 24 hours and an audited restatement path beyond, at event-to-queryable p95 under 6 seconds — tighter than the 10-second dashboard budget because the two compose serially. `svc-analytics` owns the metric registry, so AHT on the wallboard, in the monthly report and on the QA scorecard is one arithmetic, with **zero** reconciliation variance against OLTP and against the ledger. Separately, `svc-billing` meters from the bus and writes the **Resolution Ledger**: provisional at claim, finalised at T+7 so a reopen voids it, with verified/contained/assisted classification, dispute and adjustment states, per-line provenance and our own cost. Every ledger write is in the **blocking** audit class — if `svc-audit` is unavailable the write is refused — while contact establishment, message delivery, AI turns and routing decisions **spool** and replay. That split is why a customer can always reach a human during an audit outage while a supervisor still cannot silently grant themselves a permission.

**The whole thing is one cell, and there are several.** A cell has its own cluster, its own physically separate Postgres, its own ClickHouse, its own object storage, its own media plane and its own model endpoints. Cells share only the global tenant-to-cell registry and the delivery pipeline, and never replicate customer data across jurisdictions. `svc-compliance` evaluates jurisdiction policy at runtime — retention matrices, quiet hours, consent bases, per-country breach clocks, SCC and TIA generation, the AI-disclosure ledger — because clocks of 24 hours in Zimbabwe, 48-then-72 in Rwanda, 72 in Nigeria and Egypt and "immediately" in Uganda cannot be a runbook.

---

## 23.3 The five decisions that define this architecture

These five are the ones that would be hardest to reverse. Each is presented identically: the decision, the evidence, what it buys, what it costs, what would have to be true for it to be wrong, and the reversal cost.

### 23.3.1 Own the channel layer

**The decision.** `gw-channel` plus a published Connector SDK is a BUILD. Every inbound and outbound digital channel normalises to one canonical message envelope that we define. We rent no omnichannel ingestion layer.

**The evidence.** A conversation averages eight messages. At a rented layer's per-message rate — Connect's published $0.010/message is the closest observable proxy, and Sunshine Conversations is what the nearest comparable competitor actually uses per its own subprocessor page — the channel alone costs **$0.08 per digital resolution: 53% of the top of our published $0.06–0.15 band and 133% of its floor.** The owned path at Nigeria's blended Meta rate of $0.003585/message costs **$0.0287, or 19% at $0.15** — a **34-percentage-point gross-margin swing on the highest-volume, lowest-priced SKU**, and at one mid-sized BPO's 1,000,000 monthly messages, $10,000/month of pure COGS against roughly $3,634. Separately, Sunshine Conversations processes in the USA and Canada, so a Rwandan, Zambian or Ethiopian tenant cannot be served at all — Zambia's s.70(1) covers *processing*, not merely storage. And no Western vendor has USSD on its roadmap, which is the most-used interactive channel in much of West and East Africa.

**What it buys.** Every channel on our schedule and in our cell. USSD as a first-class type. A **hard policy guard in the gateway rather than in a connector** — the mechanism that stops a marketing template being sent on a gambling-vertical WABA, which is a banned WABA and a reference-destroying incident. A message envelope that makes `svc-routing`, `svc-conversation`, `svc-sla` and `svc-analytics` channel-blind. And a BSP that is an economic decision rather than a dependency: Meta Cloud API direct at zero platform fee by default, 360dialog at €49/number where pre-verification and a four-hour SLA are worth paying for, with the 9,800-message crossover computed and displayed in `web-admin`.

**What it costs.** Five engineer-months for the gateway and SDK, 12–18 engineer-days per connector, and permanent ownership of every connector's breakage. When Meta throttles a WABA there is no account manager to escalate through — which is why the second BSP is retained. It does not touch the underlying policy risk: no African country is on Meta's permitted Real Money Gambling list, and no architecture changes that.

**What would have to be true for it to be wrong.** That per-message channel fees fell by an order of magnitude, or that the digital resolution price rose until an $0.08 channel cost was immaterial, or that USSD and the hard-localisation markets proved commercially irrelevant. None is plausible: the digital SKU is the volume SKU and its price band is set by a human contact costing $0.50–0.70.

**Reversal cost.** Effectively total for the gateway, and that is the design intent. The mitigation is asymmetric and deliberate: the SDK's normalisation contract means a *rented* layer can be added as **one more connector** for a channel that is genuinely unbuildable — Apple Messages for Business, which requires an approved intermediary — at roughly 10 engineer-days per rented channel. Renting the layer wholesale later means rewriting `gw-channel`, `svc-conversation` and every connector.

### 23.3.2 Own the carrier abstraction; buy the carriers

**The decision.** `svc-telephony` is a Carrier Abstraction Layer: number inventory, pluggable carrier adapters, per-attempt least-cost and quality-based routing, complete CDRs, deterministic fraud controls, and per-country regulatory document tracking. Carriers themselves are bought and multi-sourced; we never become a licensed operator.

**The evidence.** Nigeria mobile outbound is **$0.2349/min on Twilio against ~$0.014835 on Africa's Talking — 15.9×.** Kenya is **$0.3933 against ~$0.019305 — 20.4×.** Delivered end-to-end the Nigerian AI voice minute is **$0.02598 locally against $0.24549 on Twilio retail**, telephony falling from 95.7% of the minute to 59.7%. Against model choice: a **7.65× change of LLM model moves a Twilio-routed Nigerian minute by 3.2%; switching the carrier moves it by 89%.** And South Africa contains the trap that proves the abstraction rather than the arbitrage — the same carrier costs **6.73× more** if the call is not pinned to the Twilio-ZA PoP, and a mis-routed South African tenant at 85% containment costs **$2.4051 per resolution**, so one trunk misconfiguration destroys the margin of roughly forty correctly routed tenants.

**What it buys.** The single largest cost lever in the business: at 1,000 customers, domestic routing rather than CPaaS retail is worth roughly **$1.39M/month against a $3.35M base — 41%**, the difference between a 65% and an 80% gross margin. It also buys a routing engine that can *express* PoP selection as a first-class attribute, which a single-CPaaS architecture cannot, and survival features that are not billing features: per-tenant cost ceilings and 100% fraud-rule evaluation on outbound attempts, against a demonstrated exposure of roughly **$90,000/month from one abused or mis-routed tenant**.

**What it costs.** Five engineer-months, plus per-country regulatory paperwork that effort does not shorten — a Certificate of Incorporation, an in-Nigeria business address and an executed Letter of Authorisation for Nigeria; a local address inside the prefix locality with PO boxes refused for Kenya. And it means depending on domestic aggregators that are single-country and thinly capitalised relative to Twilio, with quality not contractually guaranteed: hence two sources per revenue-material country and Twilio retained as expensive insurance rather than as a foundation.

**What would have to be true for it to be wrong.** That the arbitrage does not survive contact with reality — DIDs unobtainable, billed rates diverging materially from quoted, or MOS unacceptable on the local route. Testable in Discovery for under $500 (Part XXII Assumption 1). If falsified, the beachhead moves to South Africa where the spread is 1.76× and the voice SKU is re-priced or deferred.

**Reversal cost.** Total for the abstraction, near-zero per carrier — which is the point. Losing a carrier is a routing-table change plus a porting programme: days of engineering, weeks of paperwork. That asymmetry is why regulatory document tracking sits inside the service from V1 rather than in a spreadsheet.

### 23.3.3 The multi-vendor speech router with a self-hosted model tier

**The decision.** `svc-speech` is a first-class router that selects STT and TTS per language, dialect, accent and live confidence, and it serves self-hosted models for languages nobody sells. Language capability is a **per-modality registry** with `tier_text`, `tier_stt`, `tier_tts` and two derived effective tiers, read by `gw-llm`, `svc-qa` and `svc-gamification` and displayed in the consoles.

**The evidence.** Deepgram — the default choice for voice AI — supports **exactly one** African language (Afrikaans) and **no** African-accented English. AssemblyAI, the cheapest credible streaming vendor at $0.0025/min, supports none. Google Chirp covers **11 of 12** indigenous languages but has **no `en-NG`, `en-KE`, `en-ZA` or `en-GH`**. **Azure is the only vendor with those locales, and it publishes no prices anywhere public.** On synthesis, continental commercial coverage is effectively one Afrikaans voice and one South African English voice: **seventeen registry rows carry `tts = T4`**, and **five — Swahili, isiZulu, Amharic, Somali, isiXhosa — are voice-blocked solely by that absence** despite T1 or T2 recognition. Recognition is largely solved; **synthesis is solved by nobody.** Self-hosted crossover arrives early: streaming STT at $0.001457/min against Azure committed $0.0080 breaks even at 106,250 minutes per GPU per month — **13–18 customers on batch transcription, 20–25 on streaming.** A fully self-hosted indigenous-language configuration totals **$0.00279/min excluding telephony: 3.75× cheaper than the accented-English commercial configuration and 2.1× cheaper than the generic-English quality reference.**

**What it buys.** The moat, and it pays for itself on unit cost before any consideration of the languages nobody sells: at 1,000 customers, batch STT **−$407,664/month**, TTS on Piper **−$281,460/month**, streaming STT **−$446,178/month**. It also buys a machine-readable product statement instead of a demo disappointment — a tenant is told, in the console and in the contract, that Swahili chat is AI-serviceable and Swahili voice is not, and `svc-routing` enforces it.

**What it costs.** Five engineer-months for the router plus eight for the model programme and its first five languages, a GPU per satellite and per cell, and a **data-acquisition programme that is a partnership exercise rather than an engineering task** — consented, de-identified BPO audio, 50–400 hours per language. The programme runs at **$8,000–12,000/month amortised** and breaks even at **24–28 tenant-language subscriptions**, so it loses money in years one and two, funded from the Compliance Pack's ~92% margin. And it leaves Azure a flagged single point of failure with an unpublished price on the most commercially important locale set.

**What would have to be true for it to be wrong.** That accented-English recognition is already adequate from a cheaper multi-locale vendor, making the Azure dependency and therefore the router redundant; or that African-language voice demand never materialises, making synthesis a linguistics hobby. The first is testable in Discovery weeks 1–5 by blind WER bake-off on four hours of real Nigerian, Kenyan and South African audio. The second is answered by the register's own trigger rule: **a language is built on a signed Language Pack subscription, never on linguistic interest.**

**Reversal cost.** Total for the router; 3–8 engineer-days per provider behind it; 30–45 engineer-days to a production self-hosted `en-NG`/`en-KE` model at acceptable WER. If self-hosting fails on quality we fall back to Azure plus Chirp at a known higher cost — a margin event, not an outage. Accented English stays free in the price list regardless, because it is the dominant traffic and gating it would gate the product.

### 23.3.4 Jurisdiction cells as a product feature

**The decision.** The platform deploys as an isolated, single-jurisdiction cell: its own Kubernetes cluster, its own **physically separate** Postgres, its own ClickHouse, its own object storage, its own media plane and its own model endpoints. Cells share only the global tenant-to-cell registry and the delivery pipeline. Residency is a priced SKU. A jurisdiction with hard localisation gets a full cell or gets no service.

**The evidence.** **Rwanda** Law 058/2021 Art. 50, **Zambia** DPA 2021 s.70(1) — which covers processing, not merely storage — and **Ethiopia** Proclamation 1321/2024 impose hard in-country requirements today; **Kenya's** DPA s.50 lets the Cabinet Secretary switch localisation on by instrument and **Ghana's** pending 2025 Bill would add it. No managed component we would otherwise buy has an African region: not ClickHouse Cloud, not Confluent, not any identity vendor. The latency argument arrives independently at the same place: the optimised TTFAB budget is **670–1,450 ms against a 300–800 ms acceptable window**, network alone is 100–300 ms of it, and routing Lagos audio to a European endpoint adds the transcontinental hop **twice**, pushing p95 to roughly 1,700–2,000 ms. And a logical database in a shared cluster shares WAL, backups, host and superuser across jurisdictions, failing all three statutes.

**What it buys.** Three otherwise unserviceable jurisdictions, priced **from $8,400/month plus $8,000–25,000 establishment** with a 400-seat or 36-month minimum, at no less than 2.0× measured run cost. A publishable per-country TTFAB SLO wherever a footprint exists. A data-flow map that is short and truthful, which is what an EU brand's vendor reviewer actually wants when no African country holds adequacy. And a blast radius bounded by construction: a breach in one cell cannot be a breach in another.

**What it costs.** Real money and real operations. A full shared cell is roughly **$4,700/month**, a media-and-inference satellite roughly **$1,200/month** — 20–30% of a full cell, driven by the accelerator, and a GPU-less satellite is not a satellite but a media relay that satisfies nothing. Each cell is another Postgres to back up, another ClickHouse to operate, another restore drill. It also forces an honest limitation into the contract: a hard-localisation cell has **no lawful second location**, so its cell-loss RTO is 4–24 hours and is disclosed rather than papered over with the in-cell RPO 5 min / RTO 60 min figure.

**What would have to be true for it to be wrong.** That nobody in the hard-localisation jurisdictions will pay a dedicated-cell price and no latency-sensitive Nigerian or Kenyan voice deal materialises — in which case one multi-tenant region with logical separation would be cheaper and sufficient. Cells are contract-triggered by design, so the cost of being wrong is bounded: we never fund one speculatively, and the architecture is identical either way.

**Reversal cost.** The cell *model* is not reversible: the promotion path from shared schema to dedicated database to dedicated cell with **zero application code change** must be designed in and tested, and retrofitting it means migrating live tenants across clusters. Individual cells are 15–25 engineer-days each because they run the same k3s, charts and ArgoCD app-of-apps. The reversibility is at the cell level and the irreversibility at the model level, which is the correct way round.

### 23.3.5 Build the orchestrator; adopt no framework

**The decision.** `svc-ai-orchestrator` is written on plain provider SDKs plus Pydantic v2 — a typed state machine, a tool dispatcher, a memory adapter and a handover decision function. Not LangChain, not LangGraph, and `gw-llm` is ours rather than LiteLLM.

**The evidence.** Everything §0.10 requires is a constraint on the loop's *control flow*, not on its content: a compliance hard interrupt evaluated **before** generation rather than as a post-hoc filter; tool tiers 0–4 with Tier 4 prohibited under any configuration; confidence with a declared basis on every turn; provenance on every factual claim, enforced by a guardrail that blocks rather than warns; and prompts as versioned artefacts with a promotion gate and **100% of production traffic pinned**. Implementing those inside a framework means either fighting its abstractions or forking it, and it makes prompt and version governance someone else's schema at precisely the moment an Art. 50 audit asks for the exact disclosure text and timestamp on a named conversation. The comparator is instructive: the nearest observable competitor's subprocessor list shows LangChain in use, implying that stack — this is a considered divergence, not an oversight. LiteLLM was evaluated separately and rejected because it would own the budget and key schema that `svc-billing` and `svc-compliance` must both read, its abstraction lags provider-specific prompt-caching semantics that are cost-material at 10×, and jurisdiction pinning is not a concept it models.

**What it buys.** Determinism where it is regulated: the LLM chooses which typed workflow to run and gathers inputs, and does not improvise the action. Step-level provenance, per-tool authorisation evaluated server-side, an interrupt that cannot be reordered, and a prompt registry whose promotion gate is ours. It also buys supply-chain independence — **Amazon Nova Sonic is listed as deprecating in September 2026** after roughly eighteen months, and a deprecation must be a config change plus an eval run, never a refactor.

**What it costs.** Four things. **Speed:** roughly 1.5–2 engineer-months on the first orchestrator, and a slower path to each new pattern the framework ships free. **Ecosystem:** hundreds of pre-built tool integrations written ourselves against `packages/tool-sdk`. **Hiring:** a candidate with two years of LangGraph is not immediately productive on our loop, and there are more of them than of the alternative. **Community debugging:** when the loop misbehaves there is no Stack Overflow answer. The mitigation is to keep the orchestrator deliberately small — four files' worth of control flow with tests, not a framework of our own.

**What would have to be true for it to be wrong.** That a framework grew first-class, auditable primitives for pre-generation interrupts, tiered tool authorisation and jurisdiction-pinned routing, *and* stopped being a churn risk. Even then the correct response is not to migrate; it is to stop writing new patterns ourselves.

**Reversal cost.** None, and this is listed among the eight irreversible decisions. A 40-service codebase does not migrate its agent runtime. Providers behind the gateway swap in 3–5 engineer-days each; the loop itself does not swap.

---

## 23.4 Why this architecture and not the obvious alternatives

Six alternatives were considered seriously. Each is stated with what it does better, its cost, and the reason it was rejected. Anyone who has not understood the appeal of the alternative has not understood the decision.

### 23.4.1 Build on Amazon Connect

**What it does better than us, honestly.** Almost everything, on day one. Connect is **the real price floor, not Genesys**: $0.038 per voice minute plus telephony at cost, no seat licence. It ships a mature ACD, IVR, task routing, recording, chat, email, cases, Contact Lens analytics, forecasting, scheduling and evaluations, and it is available in `af-south-1`. It carries AWS's inherited SOC 2, PCI and ISO scope, a decade of call-control edge cases we will re-discover, carrier relationships in 200+ destinations, a hiring pool that already knows it, the AWS Marketplace procurement channel for buyers with committed spend, and somebody else's on-call for the ACD. It would remove an estimated **60–80 engineer-months** from the build list — the single largest cause of our schedule problem.

**The cost.** Connect's **platform fee alone is $0.038/min, 1.46× our entire delivered Nigerian voice minute of $0.02598.** Against D6's $0.22 voice floor and a five-minute resolution that is **$0.19 of a $0.22 price.** Its add-ons then exceed our whole list price: forecasting and scheduling at **$27/agent/month** and evaluations at **$12**, so a 1,000-seat BPO pays **$39,000/month for WFM and QA alone** against a whole-platform fee of $29,000 at $29/seat — plus $0.12 per case, $0.010 per chat message, $0.080 per email, $0.015/min analytics and $0.006/min screen recording. Every object our Resolution Ledger counts, Connect meters.

**Why it is rejected.** Not on aesthetics — on the two facts that define the company. Connect's African DID coverage is **South Africa only from `af-south-1`** with no cross-region calling, so Nigeria, Kenya and Ghana are unreachable through its telephony and the 15.9×/20.4× arbitrage is unavailable to us entirely. And building on it puts customer data, recordings and transcripts in an AWS region, which serves `za-1` and `eu-1` and **nothing** in Rwanda, Zambia or Ethiopia. Connect deletes **D1 and D4 simultaneously** — the margin and the SKU. We benchmark against it in Part XX; we do not build on it. The residual mitigation is different in kind: `svc-telephony` keeps a CPaaS fallback adapter so a failure of our own carrier stack degrades to expensive-but-working. Twilio and Chime are insurance, not a foundation.

### 23.4.2 Build on Twilio Flex

**What it does better.** The deepest telephony coverage in the industry, a genuinely programmable agent surface, 5,000 complimentary active-user hours to start, and a commercial model that scales down gracefully for small deployments — $1.00 per active user hour, or $150 per named user per month, or $35 per monthly active user plus usage.

**The cost.** At a 1,000-seat BPO working 160 hours a month the active-user-hour model is **$160,000/month in platform fees alone.** The named-user price of $150 is **23–33% of a South African agent's own fully-loaded cost of $450–650/month**, which is precisely why incumbent penetration outside enterprise South Africa is thin. Flex Agent Copilot at $0.035/voice-minute is a further per-minute tax on a capability that must live inside our own conversation state to work.

**Why it is rejected.** Worse than Connect on the numbers and identically fatal on strategy: Flex sits on **Twilio's African termination**, the very rate card that D1 exists to avoid, and it offers no answer at all on residency or on African language coverage. Refused outright.

### 23.4.3 Rent the channel layer and the voice runtime — the Faroflow-shaped architecture

**What it does better, and it is more than it looks.** This is the architecture of the closest observable competitor, and it is rational. Renting omnichannel ingestion from Zendesk Sunshine Conversations gives day-one WhatsApp, Messenger, Instagram, web chat, delivery receipts and a vendor's compliance posture. Renting the voice runtime from Vapi, Retell or Bland gives a working AI voice loop in a week — Vapi at $0.05/min with bring-your-own keys, Retell at $0.07–0.31/min, Bland bundled at $0.11–0.14/min. LangGraph on top gives checkpointing, human-in-the-loop interrupts and hundreds of tool integrations. Together these remove perhaps **20–25 engineer-months** and reach a demo in weeks. For a company whose market is English-speaking, latency-tolerant and residency-indifferent, this is the right architecture.

**The cost.** Three fees stacked on a price we have already published. Channel: **$0.08 per digital resolution against a $0.06–0.15 band.** Voice runtime: a five-minute resolution at Vapi's $0.05/min is **$0.25 of platform fee against a $0.22–0.35 price** — the vendor takes the entire revenue line. Bland's $0.11/min floor is **4.2× our full delivered Nigerian minute.** Retell's **+$0.01/min for PII removal**, which §0.10 makes non-optional and default-on rather than an add-on, is alone **38% of that minute**. Structurally, Vapi's platform fee equals **an entire jurisdiction cell at 45,640 minutes per month** — the AI voice volume of roughly three mid-sized tenants. Before ten customers, an orchestration vendor would bill more than our whole production estate.

**Why it is rejected.** Because it is not merely expensive, it is **moat-destroying**. These platforms route to the same Deepgram, ElevenLabs and OpenAI endpoints whose coverage tables show one African language and no accented English, and there is no seam at which to insert a self-hosted Yoruba model or an Azure `en-NG` decision. Renting the channel layer forfeits USSD, forfeits the gateway-level policy guard, and fixes residency for that component in North America — deleting D4 rather than degrading it. The concession is real and is honoured: **Vapi with bring-your-own keys is correct for the pre-MVP spike.** For under $100 and a week it answers whether an accented-English Nigerian call survives a real 4G connection, what TTFAB from Lagos looks like, whether barge-in behaves, and whether our chosen voices sound acceptable to a Nigerian listener. Build the throwaway. Then throw it away.

### 23.4.4 Fully managed everything — Neon, ClickHouse Cloud, Auth0, Datadog, Confluent

**What it does better.** It removes the single largest operational risk in the plan: no 03:00 page for a Postgres failover, no ClickHouse merge storm, no Keycloak realm migration, no NATS retention tuning. It converts an unpredictable pager into a predictable invoice and removes the hiring dependency ADR-001 rests on — which Part XXII scores as H-impact in two places at once (T-03 and O-01). For a team of three that is not a small thing, and anyone who dismisses it has not been on call.

**The cost.** Roughly **$17,000–22,000/month at 100 customers against $3,300 self-hosted — $14,000–19,000/month forgone**, four to five engineers' salary. Component by component: WorkOS's per-connection model makes **one BPO tenant with twelve end-client IdPs cost roughly $1,500/month — more than the entire compute substrate of a jurisdiction cell** — and ~$37,500/month at 100 customers; Auth0 lands around $2,100+ at ~60,000 accounts. Datadog at $15–23/host plus **$1.70 per million indexed log events** is **$8,500/month on indexing alone** at a conservative 5 billion events, before per-host fees across every node in every cell, and its LLM-observability pricing is not even public. ClickHouse Cloud sized honestly for the 100-customer workload is **$1,700–2,000/month against $177–354 — 5–10×**. Confluent's Standard floor is ~$385/month plus $0.035–0.050/GB.

**Why it is rejected — read this precisely, because it is the most misread decision in the blueprint.** The fallback is **not like-for-like.** **Neither ClickHouse Cloud nor Confluent offers an African region, and no managed identity vendor does either.** The managed path therefore forfeits **D4 entirely**: no hard-localisation cells, no Rwanda, Zambia or Ethiopia, no residency SKU, and — because agent names, addresses and authentication events are personal data — no lawful identity story inside a Zambian cell where s.70(1) covers processing. Taking it is a decision to **abandon a differentiator and a revenue line**, not merely to accept a higher run rate. It remains legitimate. It must be taken explicitly and jointly at the V1 gate, recorded as a superseding ADR, and never arrived at by drift. The middle path is the right contingency: selectively promote the two heaviest components to managed while keeping **Postgres and ClickHouse in-cell**, so D4 survives.

### 23.4.5 A monolith rather than 37 services

**What it does better, and this is the strongest of the six alternatives.** A single deployable removes distributed tracing as a prerequisite, removes contract codegen from the critical path, removes eventual consistency from every read path, makes refactoring a compiler problem rather than a negotiation, and lets three engineers change a cross-cutting behaviour in one commit. Most companies of this size that build 37 services regret it, and the honest counter-argument is that a well-modularised monolith with the same bounded contexts would ship the sellable MVP faster than 54 engineer-months.

**The cost of the recommended path.** Real: 37 sets of health checks, SLOs, runbooks and charts; a contract package to maintain; projections instead of joins; and the standing risk of building a distributed monolith with worse latency — which is exactly why microservice-per-entity is refused and the count is 37 in 8 planes rather than 90.

**Why the monolith is rejected.** Four reasons, none of them taste. **First, the SLO spread is 99.0% to 99.99%** — `svc-routing`, `gw-voice`, `svc-identity` and `svc-audit` at 99.99% against `svc-gamification` at 99.0% and `svc-wfm` at 99.5% — and a monolith is bounded by its worst component's deployment risk. Part 0 already forbids `svc-wfm` from sitting synchronously inside a 99.99% path; in a monolith it does so by construction. **Second, the fail-closed asymmetry is unimplementable in one process:** `svc-guardrail` and `svc-audit` must block while everything around them degrades open, and one process cannot hold two opposite failure postures. **Third, the language split is forced, not chosen** — ten services are Python because the model SDKs, forecasting, audio and eval ecosystems are Python and the media path is LiveKit Agents, which is Python-first; a monolith would have to be two monoliths, the worst of both. **Fourth, the promotion path requires it:** shared schema → dedicated database → dedicated cell with zero application code change, plus per-jurisdiction model endpoints and media planes, are properties of independently deployable units. The mitigation is that boundaries follow domain ownership rather than entity count, and that one monorepo with one contract package, one CI and one delivery pipeline recovers much of the monolith's ergonomics.

### 23.4.6 Buy an existing CCaaS codebase or white-label

**What it does better.** It is the only option that compresses the calendar rather than the cost. A mature open-core or acquirable codebase brings years of call-control edge cases, an ACD, an agent desktop and possibly carrier integrations; white-labelling would allow revenue in months rather than quarters. For a bootstrapped company, revenue timing dominates everything.

**The cost.** You inherit someone else's schema, and the decisions that cannot be retrofitted are precisely the ones any existing codebase will have made differently. **No CCaaS codebase carries `organization_id` on every row**, because the BPO-with-end-clients model is not how Western CCaaS is sold — so the primary named channel is unreachable. None models **USSD as a first-class routable type at concurrency cost 1.0**. None has a **per-modality language tier registry**, so the T4 prohibition cannot be enforced. None has a **carrier abstraction with per-attempt least-cost routing**, so D1 is unavailable. None has a **Resolution Ledger with provisional/final semantics and tier-dependent verification**, so the commercial model has no invoice. White-labelling adds a per-seat or per-minute fee on top — the C5 disqualifier — and forecloses residency because the platform is not ours to deploy.

**Why it is rejected.** The calendar saving lands in the wrong place: a purchased codebase gives away the ACD and the desktop (15.5 and 31.5 engineer-months) while foreclosing the entire wedge. And the modification cost is not additive — retrofitting two tenancy keys, a work-item abstraction and a ledger state machine into a foreign codebase costs more than building them and produces a fork nobody upstream will maintain. The one place this logic does *not* apply is at the edges, and there it is applied aggressively: shadcn/ui vendored into `packages/ui` rather than imported, OR-Tools CP-SAT adopted rather than a solver written, Presidio adopted for detection, Kamailio and LiveKit adopted for the media plane, and every incumbent CRM, ticketing system and WFM integrated rather than displaced.

---

## 23.5 The cost and margin consequence of the recommendation

### The headline numbers this architecture produces

| Metric | 10 customers | 100 customers | 1,000 customers |
|---|---|---|---|
| Total monthly infrastructure cost | $12,415 | **$327,651** | $3,347,628 |
| Cost per customer / month | $1,242 | $3,277 | $3,348 |
| Cost per seat / month | $53.51 | **$41.00** | **$40.88** |
| Cost per interaction | $0.0346 | $0.0385 | $0.0381 |
| **Delivered cost per verified resolution (blended)** | $0.0612 | **$0.0943** | $0.0923 |
| Fixed infrastructure as % of total | 17.4% | 5.8% | **4.3%** |
| Pre-revenue monthly burn (infrastructure only) | **$643** | — | — |

### The cost stack, and which architectural choice moves each line

| Line | Share at 1,000 customers | The architectural choice that determines it |
|---|---|---|
| Telephony termination | **35.5%** ($1,189,070/mo) | The **carrier abstraction** (D1). Domestic routing rather than CPaaS retail is the single largest identified saving in the model: roughly **$1.39M/month against a $3.35M base — 41%** |
| Speech-to-text | **22.8%** ($763,434/mo) | The **speech router plus self-hosted tier** (D2). Batch STT self-hosted saves $407,664/mo; streaming $446,178/mo |
| WhatsApp / Meta message fees | 17.6% ($589,233/mo) | **Owning the channel layer** (D3). Meta Cloud API direct against Twilio's $0.005/message saves **$821,500/month** on 164.3M messages — more than Meta's own fees |
| LLM inference | 9.8% ($326,418/mo) | `gw-llm` model routing and prompt caching. Note the order: **inference is the fifth-largest line, never above 12% at any scale point** |
| Text-to-speech | 8.8% ($295,765/mo) | Self-hosted Piper at $0.000172/min against Deepgram Aura's $0.00425 — **$281,460/month** at scale |
| Fixed compute | 4.3% ($144,690/mo) | **ADR-001** self-hosting. Worth a few margin points and, decisively, the hard-localisation capability |
| Storage | 0.4% | R2 zero egress. Recording retention is a compliance question, not a cost question |

**Telephony plus speech is 67.1% of total cost at 1,000 customers.** Carriers and speech vendors, not model providers, are the counterparties that decide whether this business works. Every instinct trained on Western AI-product economics points at the LLM bill; here it is fifth.

### The two uncomfortable facts

**Cost per interaction is flat at roughly $0.038 from 50 customers onward.** There is no unit-level economy of scale, because 96% of cost is variable and the variable cost is third-party per-unit fees that do not fall with our size beyond volume tiers already captured at 50 customers. Scale buys exactly three things: amortisation of fixed cost (from $9.31 to $1.77 per seat), commitment tiers, and negotiating position on carrier interconnect. Anyone modelling this business on unit-cost decline with scale is wrong.

**$0.0381 per interaction is, to two decimal places, Amazon Connect's price for one voice minute.** Our entire cost of serving one complete customer interaction — voice, chat, email, whatever — equals Connect's charge for sixty seconds of voice, before its telephony, analytics, cases, WFM or evaluation charges. That coincidence is the commercial thesis of the platform, and it exists because of D1, D2 and D3 rather than in spite of them.

### What the architecture allows us to charge

| Component | List | Why the architecture supports it |
|---|---|---|
| Core Platform | **$19 / $29 / $45** per seat, BPO band **$16–24** | Delivered cost is $40.88/seat, so at $29 the resolution and add-on SKUs carry the seat — deliberate, per D7 |
| AI Agent — digital, per Verified Resolution | **$0.15** → $0.06 at volume | Owned channel: web chat $0.0090, email $0.0056, Kenyan WhatsApp $0.0381 per resolution — 62–94% margin |
| AI Voice Agent, per Verified Resolution | **$0.35** → $0.22 at volume | Local termination: $0.1259 in Nigeria at 70% containment. On Twilio retail the same resolution costs **$1.23–2.58** |
| Contained and Assisted resolutions | **Free, forever, every tier** | Marginal cost of an escalated attempt is $0.0085 digital / $0.038 voice, already amortised into the verified rate — and it removes the largest class of invoice dispute |
| WFM / QA / bundle | **$7 / $7 / $12** per seat | Against Connect's combined **$39/agent/month** — a 3.25× undercut, funded by owning the data foundation anyway |
| Compliance Pack / Language Pack | **$250–3,500** per jurisdiction (~92% margin) / **$450** per language | D7. `svc-compliance` generates the artefacts and the self-hosted tier has no vendor cost to pass through, so marginal cost per engagement is near zero once built |
| Telephony pass-through | **carrier cost × 1.35**, min $0.006/min; CPaaS fallback × 1.15; BYOC $0.002/min | A published multiple on a published per-route card is auditable and cannot lose money on route mix. A blended rate is a bet we lose the first time a carrier fails over |
| Dedicated / hard-localisation cell | **from $4,500 / from $8,400** per month + establishment | The cell model, priced at no less than 2.0× measured run cost |

### The margin verdict, without softening

**$0.20 blended is the price the model actually supports:** 50–57% gross margin on resolution revenue alone, **65% including the platform fee and telephony pass-through**. Three conditions attach, and they are commitments rather than observations. **First, local termination always** — per-resolution pricing is offered only where `svc-telephony` has a local route at or below $0.03/min; elsewhere voice is priced per minute with carrier cost passed through. **Second, price rises with the containment tier, not falls** — a contained minute costs 2.71× a human minute, so an 85%-containment tenant costs us more per interaction than a 40% one; the recommendation is a fixed AI-attempt fee on every interaction plus a lower resolution rate. **Third, voice and digital are separate SKUs** — a blended price hides a cost difference of 5.4× blended, and up to 14× between a Nigerian voice resolution and a web-chat resolution, and either over-prices digital out of the market or under-prices voice into a loss. Two negatives follow directly: **do not sell $0.10 voice resolutions anywhere**, and **do not sell a low-containment BPO on a per-resolution basis at all** — a South African BPO at 15% containment costs $0.5317 per resolution and should be priced on seats, WFM, QA and a transcription SKU.

---

## 23.6 What this architecture explicitly does not solve

Every one of these is a real limitation, named here so that nobody discovers it in a customer meeting.

| # | It does not solve | The precise limitation | What is done instead |
|---|---|---|---|
| **1** | **The Azure single point of failure on African-accented English** | Azure is the **sole** supplier of `en-NG`, `en-KE`, `en-ZA` and `en-GH` recognition — the locales carrying most of our real voice traffic — and it **publishes no price anywhere public**, so we cannot even model a rate rise. The accent tax is quantified: moving from generic English to accented English raises the non-telephony stack from $0.00745 to $0.01526 at PAYG (2.05×) or $0.01047 committed (1.41×) | The multi-vendor router bounds the blast radius but does not remove the dependency. The only real mitigation is the self-hosted `en-NG`/`en-KE` fine-tuning programme, **sequenced ahead of indigenous-language STT on procurement-risk grounds alone**, at 30–45 engineer-days to a production model. Until it passes eval, this is an accepted exposure |
| **2** | **T4 languages before the synthesis programme lands** | **Seventeen registry rows have no commercial synthesis at any price.** Ten languages have no voice at all; isiNdebele and the six-language Sepedi/Tswana/Sotho/Venda/Tsonga/Swati group have nothing in any modality. At MVP there is **no GPU**, so the self-hosted tier cannot exist before V1 | The tier registry makes this a machine-readable product statement rather than a demo disappointment: a T4 voice contact is acknowledged from a curated human-authored phrase bank with recorded audio and routed to a human with `required_language` set. It is honest, enforced and priced — and it is a capability gap a competitor could claim first |
| **3** | **The operational burden that ADR-001 accepts** | Self-hosting Postgres, ClickHouse, NATS, Keycloak, LiveKit, SigNoz and Langfuse converts a predictable invoice into an unpredictable 03:00 page. It requires that someone can restore a Postgres cluster from PITR under pressure, upgrade Keycloak across a breaking realm migration, and diagnose a ClickHouse merge storm. **It is conditional on one genuinely SRE-capable engineer from Sprint F1** | k3s, Helm, ArgoCD and OpenTofu make every environment reproducible from git; CloudNativePG rather than hand-rolled Postgres; one OLAP engine serving analytics, metrics, traces and logs rather than three systems. The residual is a hiring dependency, reviewed at the V1 gate, and the honest contingency is a commercial Postgres or ClickHouse **incident-response retainer** rather than a full managed migration |
| **4** | **A hard-localisation market without a cell** | **There is no partial compliance.** A Rwandan, Zambian or Ethiopian customer gets a full cell or gets no service, and that is not negotiable at sales' request. A hard-localisation cell also has no lawful second location, so its cell-loss RTO is **4–24 hours**, not the 60 minutes committed in-cell | Cells are contract-triggered and priced as a dedicated SKU. The 4–24 hour RTO is **disclosed in the contract** rather than discovered in an incident. The alternative — serving those jurisdictions from `eu-1` — is unlawful, and pretending otherwise is worse than declining the revenue |
| **5** | **A three-person team is not a six-person team** | The build estimate is **246 engineer-months** — 8.5 years at three engineers on a 0.8 delivery factor, 5.1 at five, 3.2 at eight. Cumulative capacity by month 10 on the modelled ramp is **32 engineer-months** against a **≈54 EM sellable MVP** and a **≈97 EM V1**. Claude Code buys roughly the *breadth* of a 10–12 person team on patterned work (1.6–3.0× on scaffolding, tests, migrations, runbooks) and **nothing** on SIP interop, GPU tuning, native-speaker validation, incident judgement or external clocks | The plan is re-based rather than defended: sellable MVP month 12–14, V1 month 21–24, with the BUILD LATER register moving ~43 EM out of V1 on **observable** triggers. **Nothing on the wedge list moves.** What moves is campaign, gamification, agent assist, the deep optimiser, the portal, Typesense, embedded analytics and eight of the thirteen self-hosted languages |
| **6** | **Meta's WhatsApp policy risk** | **No African country is on Meta's permitted Real Money Gambling list**, and even an approved business may not promote or transact. One marketing template on a gambling WABA is a banned WABA. No fallback provider, no self-hosted alternative, no negotiation | A hard policy guard in `gw-channel` rather than in a connector, dual BSP, and a product that does not *require* WhatsApp — voice, SMS and USSD are first-class precisely so a suspension is a degradation rather than an outage. **For any channel owned by a platform rather than a carrier, policy risk is unhedgeable and belongs in product scope, not architecture** |
| **7** | **24×7 operations** | A three-person team cannot run follow-the-sun on-call, and any claim otherwise will be tested at 03:00 and found false. 99.9% monthly allows 43 minutes; one unattended 03:00 failure with a 60-minute response consumes the month's budget in a single event | Commitments staged to what the rota delivers, with the night covered by automation that is itself a chaos experiment: SLO-burn rollback, Postgres and carrier and provider failover, media-node ejection with work-item re-queue, survival modes ending in "answer and capture a callback", admission control, per-tenant budget hard-stops. **The 99.99% voice commitment is not signed before 24×7 is genuinely staffed** |
| **8** | **Containment, the residual-AHT trap, and the external clocks** | Architecture cannot make containment land at 45% rather than 20%, cannot stop aggregate AHT rising when AI removes the short contacts, and cannot shorten a Nigerian DID application, a Meta policy review, an Azure procurement cycle, a pen-test slot or a native-speaker panel | The canonical automation-eligible denominator makes containment falsifiable; per-intent mix-adjusted AHT against a baseline frozen ≥ 8 weeks before launch makes the mix shift provable *in advance*; every external clock starts in Discovery week 1 with an elapsed-day counter, because that is the only mitigation available |

---

## 23.7 The gaps still open

Tracing eight end-to-end journeys through the architecture (Annex C) surfaced fourteen places where the blueprint did not specify something a journey needed. **Part 0 v1.3's standing rulings, ownership rulings, SLO revisions and event-registry additions close all fourteen at the level of the binding decision.** What remains is not open architecture — it is **downstream correction and specification work**, and it must be tracked as such rather than assumed done.

| # | Gap | Status after Part 0 v1.3 | What closed it | Residual work, owner, due |
|---|---|---|---|---|
| **G1** | `svc-campaign` vs `svc-workflow` ownership of outbound | **Closed** | §0.5 ownership ruling; §0.7 states `campaign` is distinct from `workflow` | Correct Part VI §6.7.2, which still assigns campaign definition and pacing to `svc-workflow`. **CTO, before any outbound sprint** |
| **G2** | Ticket status event-name collision | **Closed** | §0.7 fixes the canonical form as `akili.ticket.ticket.status_changed` and makes the contract build fail on normalised-token collisions | Annex A §A.21.4 still publishes `akili.ticket.ticket.status_changed` and must be corrected — Part 0 wins per R5, **not** Annex C's contrary recommendation. Implement the CI near-miss check. **PDE, Sprint A2** |
| **G3** | T4 language-detection accuracy unspecified | **Closed** | §0.11 adds **T4 detection recall > 95%** as non-negotiable, with low-confidence detection resolving **to T4** | Specify the Nguni- and Sotho-family confusion matrices as a named eval test surface. **AIE, before P12** |
| **G4** | Guardrail latency budget collision on the voice path | **Closed** | §0.11 splits the SLO: **p95 < 60 ms on voice**, < 120 ms digital, deterministic checks inline with the full classifier in parallel, interrupting mid-utterance | Confirm Part VI §6.5.6's combined 40/110 ms guardrail-plus-pre-flight allocation is satisfiable and re-cut the row if not; observed headroom was **2 ms**. **AIE + VOE, before P17** |
| **G5** | Curated phrase bank had no owning service | **Closed** | §0.5 assigns phrase banks — text **and recorded audio** — to **`svc-language`**, overriding Annex C's `svc-knowledge` recommendation | Specify the R2 audio object layout, the per-locale approval state machine and the native-speaker review workflow. **CTO, before P11 — T4 handling is an MVP requirement** |
| **G6** | No event for "required skill or language has no coverage" | **Closed** | §0.7 adds **`akili.routing.coverage.unavailable`**, in `routing` rather than `wfm` | Define the WFM and desktop consumption contract: skill, language, queue, shift, horizon. **PDE, with P08** |
| **G7** | Customer-facing transactional sends had no MVP owner | **Closed** | §0.5 splits by cardinality: **`svc-notify`** owns single transactional sends (OTP, resolution notice, acknowledgement) via `gw-channel` under the same consent and quiet-hour gates; `svc-campaign` (V1) owns bulk | Align `svc-notify`'s charter text and OpenAPI with the widened scope. **PDE, with P06** |
| **G8** | Cross-organization identity inside one BPO tenant | **Closed** | **R1**: a `customer` is scoped to `(tenant_id, organization_id)`; one human contacting two end-clients is **two records, deliberately**; any tenant-level link is opt-in, consent-gated, separately permissioned, off by default, never inferred | Every Part VII resolution rule must carry the organisation predicate — omitting it is a **security defect** — and the merge queue must never surface cross-organization candidates. **PDE, with P06** |
| **G9** | Resolution Ledger lifecycle had no canonical events | **Closed** | §0.7 adds `akili.billing.resolution.provisional`, `.finalised`, `.disputed`, `.adjusted` | **State the domain boundary:** Annex A's `akili.ticket.resolution.*` overlaps `billing`. Ticket emits claim and outcome signals; billing owns classification, finalisation, dispute, adjustment. Correct Annex A. **CTO, before P12** |
| **G10** | §0.8 lacked `sms` and `ussd` work-item types | **Closed** | The enum carries both, `ussd` at `concurrency_cost` 1.0 against a 60–180 s network timeout | None. Retire the ADR request in Part VII §7.9.3 |
| **G11** | No event recorded the conversation↔ticket decision | **Closed** | §0.7 adds **`akili.conversation.ticket_decision.recorded`**, emitted *including when the decision is no ticket* | Carry the matched predicate (or none) and the rule-set version, and register a metric on it — without that, containment stays quietly inflatable. **PDE + AIE, with P12** |
| **G12** | Quiet-hours asymmetry between voice and messaging | **Closed** | **R2**: one **jurisdiction policy** in `svc-compliance` — 08:00–20:00 recipient-local Mon–Fri, 09:00–17:00 Sat, no Sunday; channels may not carry their own windows; unknown timezone ⇒ **defer, not send** | Correct Part VII §7.11.1 gate 5 to consume the single calendar. **PDE, before any outbound** |
| **G13** | SLA clock behaviour under AI handling | **Closed** | **R3**: three clocks — acknowledgement, substantive (SLA-bearing), human. An automated acknowledgement **never** satisfies a first-response SLA | Register all three in the metric registry; state them in Annex A §A.11. **PDE, with P10** |
| **G14** | `svc-gamification`'s relationship to the AI path | **Closed** | **R4**: AI never on human leaderboards; full credit normalised for residual difficulty; **no rule may reference containment, deflection or escalation rate** | Update Part X with the attribution rules. **PDE, with P20** |

**The honest summary.** **Zero of the fourteen gaps still require an architectural decision.** Fourteen require a downstream document correction or a specification detail, of which **five are on the MVP critical path** and must be closed before the sprint that needs them: G2 (contract skeleton), G5 (T4 handling at P11), G7 (OTP at P06), G8 (identity at P06) and G12 (before outbound). Two — G2 and G9 — are live contradictions between Part 0 and Annex A, and per **R5 Part 0 wins and Annex A is corrected**, not the reverse. Anyone who resolves those two the other way has introduced a silent consumer miss and an unprovable invoice in the same week.

---

## 23.8 The architecture's evolution path

### What changes at each stage

| Dimension | **MVP** | **V1** | **V2** | **Enterprise** |
|---|---|---|---|---|
| Cells | `eu-1` only, **3 machines** | `eu-1` (20 machines) + `za-1` + `ke-1`/`ng-1` **satellites with GPUs** | `eg-1`; second full cell where contracts justify | Dedicated cells; `xx-1` hard-localisation on contract |
| Postgres | 2 instances, sync standby, RPO 0 in-cell | 3 instances | 3 + delayed replica for logical-corruption recovery | Dedicated clusters per large tenant |
| ClickHouse | 1 node, shared box | **2 nodes replicated — mandatory before Pilot Entry** | Sharded; **SigNoz separated at 100 customers** | Sharded per cell |
| Media | 1 node, ~300–600 concurrent legs | 3+1 nodes, 5,000 concurrent | 6+ nodes, multi-site | Multi-site, multi-carrier, per-country satellites |
| GPU / self-hosted speech | **None** — T4-voice languages simply not offered | 1 GPU node; first self-hosted TTS languages promoted out of T4 | 2+ nodes, full self-hosted tier | Per cell |
| Durable orchestration | BullMQ + `taskiq` on one Valkey | **Temporal on Postgres** | Temporal, multi-namespace | Temporal per cell |
| Vector | pgvector in the same Postgres | pgvector | **Qdrant self-hosted** | Per cell |
| Event backbone | NATS JetStream | NATS JetStream | **NATS + a Kafka-class log for analytics ingestion** | Same |
| Secrets / search | SOPS + age; Postgres FTS | **OpenBao**; **Typesense** per owning domain | Rotation automated; Typesense clustered | Customer-managed keys where contracted |
| Availability commitment | **99.9% platform** | **99.95%**; RPO 5 min / RTO 60 min in-cell | 99.95%, improved DR | **99.99% voice, only after 90 days demonstrated** |
| On-call | Business hours, best-effort out of hours | 06:00–22:00 rota, 30-min P1 | Extended rota | 24×7, NOC-assisted |
| `eu-1` run rate | ~$600–800/mo | ~$3,100–3,900/mo | ~$5,500–7,000/mo | Per contract |

**The property that makes this a path rather than a series of rewrites:** every architectural boundary that matters later is already real at MVP — three Kubernetes nodes rather than Docker Compose, a genuine Postgres replica rather than a single instance, real RLS, real NATS, real Kamailio and LiveKit, the same charts and the same ArgoCD. What is missing at MVP is redundancy, GPU capacity, a separate staging environment and out-of-hours humans, **all of which are purchases and replica-count changes, not architecture changes.**

### The three step-changes, and their triggers

These three are qualitatively different from a replica count, because each adds a system with its own operational surface. Each has an **observable** trigger; none may be promoted by enthusiasm.

| Step-change | What it replaces | Trigger | Why the trigger is set there | Cost |
|---|---|---|---|---|
| **Temporal replaces the dual queue** | BullMQ (TypeScript) + `taskiq` (Python) on one Valkey, which at MVP holds durable obligation state it was not classified to hold | **Scheduled at the V1 gate** — this is a planned decision, not a discovered one. **Pull forward** if the late-notification rate exceeds the 0.05% budget twice in a quarter | Two queue technologies exist at MVP only because BullMQ is Node-only and ten services are Python; Temporal has first-class SDKs for both and unifies them. It removes an entire class of home-grown timer defects and restores Valkey to a genuinely ephemeral role, which matters because the `svc-sla` ±5 s objective is demanding on BullMQ and the fan-out from the clock is large: workflow triggers, breach prediction, QA sampling, WFM adherence, the ledger's reopen window and every contractual response-time commitment | 15–20 engineer-days. Interim protection is the **per-minute deadline reconciliation sweep**, which converts a missed wake-up into a *late* notification rather than a lost obligation, plus the S7 Valkey-kill soak proving zero lost obligations before any second consumer treats the clock as authoritative |
| **Qdrant replaces pgvector** | pgvector in the same Postgres cluster | **Recall degradation on the eval suite**, or index size exceeding one Postgres node | Starting in Postgres avoids a second system, a second backup story and — decisively — a **second residency surface**, which in a hard-localisation cell is a compliance object rather than an inconvenience. Embeddings of customer content are *processing* under Zambia s.70(1), so the promotion must be to a self-hosted store, never to a managed vector vendor with no African region | Low, by design: the **`VectorStore` port** makes this a contained swap. The real cost is the clock on re-embedding a corpus, which is a batch job with a measurable duration and must be planned rather than discovered |
| **A Kafka-class log joins NATS for analytics** | Nothing — this is **additive**. NATS JetStream remains the domain event backbone | **Demonstrated JetStream retention or replay insufficiency**, or V2 analytics volume | The word is *joins*, not *replaces*, and the distinction is the whole decision. NATS was chosen for a bootstrapped team: single binary, no JVM, native multi-tenancy via accounts, subject hierarchies that map onto `akili.<domain>.<entity>.<action>`, built-in KV and object store. What it is not built for is a very long retention window and large historical backfills, which is an analytics ingestion problem rather than a domain-event problem. Adding Redpanda or Kafka **behind the `EventBus` port, for the ingestion path only**, keeps the operational weight out of the domain services entirely | Medium. Confluent Cloud is explicitly not the answer — ~$385/month floor plus $0.035–0.050/GB and **no African region**, which forecloses D4 for the analytics plane. WarpStream is cheaper but is still a hosted control plane outside a localisation cell |

---

## 23.9 Conformance rules

These are the invariants. They are written for an engineer who has never read the blueprint and will be held to them anyway. Each states the rule, the reason in one sentence, and **how a violation is caught** — because a rule whose breach is invisible is decoration.

| # | Invariant | Why | How a violation is caught |
|---|---|---|---|
| **C1** | **Every domain row carries `tenant_id` and `organization_id`, both NOT NULL, both in a `FORCE`d RLS predicate.** The connection context sets a tenant identifier and an **organisation set** — a set, because a BPO supervisor legitimately spans several end-clients while an end-client's own user must see exactly one. | Non-retrofittable: adding `organization_id` to a live BPO tenant's history is archaeology, because the information needed to populate it no longer exists. | A **generated** cross-tenant and cross-organization isolation test for every table, on every migration, failing the build if a table is added without one. **Non-waivable at every sprint exit.** The connection-pooler configuration is part of the isolation test surface. |
| **C2** | **No service reads or writes another service's tables.** Cross-domain reads go through a published API or a locally owned projection built from events. | The first cross-service `SELECT` freezes the owning schema permanently; the second makes every migration a negotiation. This is how a microservice estate becomes a distributed monolith with worse latency. | Three ways, not one: a per-service Postgres role granted only on its own tables; a CI check on connection strings; an automated test asserting each role is denied on a foreign table. |
| **C3** | **Every event type is exactly `akili.<domain>.<entity>.<action>` — four segments, entity named in full, past-tense verb.** Events are immutable facts, never commands. | `akili.ticket.ticket.status_changed` and `akili.ticket.ticket.status_changed` are both legal, mean the same thing and have different subjects: a consumer subscribed to one silently misses every event published as the other, with no error anywhere. | The contract build **fails on any two event types whose normalised token multiset is identical.** Caught by CI, never by review. |
| **C4** | **Events are emitted only through the transactional outbox**, never from application code. | An event emitted outside the transaction is lost on rollback, and a lost `akili.billing.resolution.recorded` is a revenue-recognition incident. | The outbox publisher is the only process holding publish credentials; a publisher client in a service's direct dependencies fails review. |
| **C5** | **Everything routable is a `work_item`.** Adding a channel means adding a connector and a `type` — never touching `svc-routing`. `ussd` is its own type at `concurrency_cost` 1.0. | This abstraction is what makes "add a channel without redesigning the core" true, and why six services can key off one shape. A fractional USSD cost would hand one agent five sessions the network kills first. | Any pull request touching `svc-routing` for a channel reason is a design defect and is refused. Journey tests cover every `type`. |
| **C6** | **Nothing reads a bare language "tier."** Digital reads `tier_effective_text`; voice reads `tier_effective_voice`, the **worst of** text, STT and TTS. At **T4 the AI must not attempt resolution** — acknowledge from the curated phrase bank and create a work item with `required_language` set. | A language with T1 text and no synthesis is T4 for voice: a Swahili chat is AI-serviceable, a Swahili call is not. Attempting T4 resolution is a **defect, not a degradation**. | T4 detection recall SLO > 95%, with low-confidence detection resolving **to T4** — the safe direction. A T4 resolution in the Resolution Ledger is a P1. |
| **C7** | **A customer can always reach a human.** An explicit request is honoured immediately and unconditionally on every channel. No retention loop, under any tenant configuration. | Every AI dependency has a fallback ending in "route to human"; this is the property the whole degradation design protects. | Per-channel journey tests proving no retention loop exists, as a **zero-waiver Pilot Entry criterion**. |
| **C8** | **`svc-guardrail` and `svc-audit` fail closed. Every other service degrades open.** Audit unavailability **refuses** the blocking class — permission grants, config changes, retention and jurisdiction policy changes, masked-field reveals, exports, impersonation, break-glass, **any Tier 3 tool execution**, key destruction, consent changes and **every ledger write** — and **spools** the rest. | This asymmetry is what lets a customer always reach a human while a supervisor cannot silently grant themselves a permission. Both hold only because the classes are separated. | The class list is enumerated in code, not inferred. Fail-closed behaviour is verified **in production during a declared window** before Pilot Entry. **It must not be "optimised" away under incident pressure.** |
| **C9** | **No prompt string in application code.** Prompts are versioned artefacts in `svc-aiops` with changelogs, eval results and a promotion gate; **100% of production traffic runs pinned**; rollback is one API call. | An Art. 50 audit asks for the exact disclosure text and timestamp on a named conversation, and a prompt baked into a deployment cannot answer. | `svc-aiops` reports pinned-traffic share as an SLO; a literal prompt in a service repository fails lint. |
| **C10** | **`gw-llm` enforces per-tenant, per-jurisdiction model allow-lists at zero tolerated violations.** A Zambian or Ethiopian tenant cannot route inference to a US endpoint; where no in-region commercial endpoint exists the fallback is an in-cell model or human handling. | Zambia s.70(1) covers *processing*, so the inference call is itself the regulated act. | A jurisdiction violation is an SLO breach at zero, reported per call. The data-flow and trace-egress audit is a Pilot Entry criterion. |
| **C11** | **Media and inference stay inside the cell that owns the tenant.** One SFU cluster, one SIP edge, one media-worker pool per cell. **No cross-cell media relay, ever.** Calls are anchored unless a tenant explicitly buys direct media. | D4 and D5 converge here: a transcontinental hop appears twice and consumes the entire optimised LLM allowance. Recording, AI, monitoring, DTMF masking and analytics all require anchoring. | Per-country synthetic call probes from real mobile networks every 15 minutes, plus a monthly deliberately out-of-region run that re-proves the argument rather than asserting it. |
| **C12** | **No latency or residency SLO is published for a jurisdiction without a footprint.** Hard localisation gets a full cell or no service; a latency commitment gets at least a satellite **with a GPU**. Neither rule is negotiable at sales' request. | Publishing a Lagos TTFAB SLO while terminating in Gravelines is a commitment breached on day one. A GPU-less satellite is a media relay. | The cell inventory is matched **exactly** against the published SLO list as a zero-waiver gate criterion. No contract may assert otherwise. |
| **C13** | **Ledgers are append-only; corrections are new entries referencing the original.** `resolution_record`, `usage_record`, `points_ledger`, `audit_event`, `sla_pause_ledger` and `outbox_event` are insert-only. **No retroactive re-rating, ever.** | The ledger is the invoice and buyers will contest it. A mutable invoice line is not evidence. | Enforced by grant and by nightly 100% reconciliation against OLTP; 14 consecutive clean days is a zero-waiver Production Entry criterion. |
| **C14** | **A new queue, skill, ticket status, disposition, custom field, SLA policy, business-hours calendar, workflow, scorecard, prompt, retention rule, language policy or vertical pack must never require a deployment.** All of it is versioned tenant data with an effective window, and operational records pin the version they were evaluated under. | Configuration over code is the first design principle and the mechanism by which single-customer demands become configuration rather than a code path gated on one tenant. Without version pinning, editing an SLA policy silently rewrites two years of historical compliance. | A pull request adding a tenant-conditional branch without a flag, an owner and a removal date is refused. Reverting a pilot's AI traffic to 0% must be a `svc-config` change with **no deployment**. |
| **C15** | **A service is not done until its contract, generated isolation test, traces, RED metrics, PII-free structured logs, `/healthz`, `/readyz`, SLO rule and alert, runbook for its top three failure modes, retention classes and measured unit cost all exist.** "It works" is not a completion criterion, and cost is a budget rather than an observation. | At V1 there are 37 services and a team of six cannot debug an emergent latency problem across uninstrumented ones. A commitment we have not measured is not made. A feature that cannot be delivered inside its unit-cost budget is redesigned, not shipped. | Part 0 §0.13, at every sprint exit, with tenant isolation and observability **explicitly non-waivable**. Promotion from shared schema to dedicated database to dedicated cell must require **zero application code change**, and that property is tested rather than asserted. |

**Two meta-rules that govern the fifteen above.** First: **Part 0 wins.** Where a downstream document contradicts it, the downstream document is corrected — and where a downstream author has reasoned carefully to a different conclusion, that reasoning is an **ADR proposal raised explicitly**, never a silent divergence. Second: **there are exactly eight irreversible decisions** — the two tenancy keys, channel ownership, the Universal Work Item, the built orchestrator, the Resolution Ledger's schema and state machine, recording and redaction inside the PCI descoping boundary, cell-per-jurisdiction with physically separate Postgres clusters, and the fail-closed asymmetry. Every other decision in this architecture is an adapter away from reversal, with a switching cost measured in engineer-days and written down. That is the design intent, and it is what makes both available outcomes — independence and acquisition — reachable from here.

---

## 23.10 The final recommendation

**Build it. In this order. At this cost. With these three conditions attached.**

### What to build

A contact-centre and CCaaS platform of 37 services and 5 applications in 8 planes, deployed as jurisdiction-pinned cells, with four subsystems owned outright — the channel layer, the carrier abstraction, the speech router with a self-hosted model tier, and the AI orchestration loop — and everything else bought, integrated or self-hosted from open source. Two tenancy keys on every row. One work-item abstraction. Two fail-closed services. One append-only Resolution Ledger. Fifteen conformance rules that do not bend.

### In what order

| Stage | What lands | Gate | Realistic window |
|---|---|---|---|
| **0** | Discovery and Architecture: contracts, monorepo, four de-risking spikes, every external clock started, beachhead chosen | **G0** Architecture Baseline | M0–M2 |
| **1** | Foundation: tenancy, RLS and the generated isolation test; identity, config, audit with the blocking/spooling split; NATS and the outbox; the deployment spine; **the analytics spine and the reconciliation harness** | **G1** Foundation Ready | M2–M6 |
| **2** | A complete digital contact centre **with no AI in it**: conversation, channel layer, work item, routing, presence, agent desktop, ticketing, the proven SLA clock, handover on every channel | **G2** Digital Core Feature Complete | M6–M12 |
| **3** | The digital AI agent — gateway, orchestrator, guardrail, RAG, AIOps, disclosure, the Resolution Ledger — plus email, security and gate evidence, and a **paid** pilot | **G3** Pilot Entry (zero waivers) → **G3x** Pilot Exit | M12–M16 |
| **4** | Voice: `gw-voice`, `svc-telephony`, recording with DTMF masking, streaming transcript, the speech router on the voice path, `ke-1`/`ng-1` satellites with GPUs; then production entry | **G4** Production Entry (zero waivers) | M16–M24 |
| **5** | WFM, QA, gamification, campaign, hard-localisation cells — all contract-triggered | **G5** Enterprise Readiness (zero waivers) | M24+ |

**Digital before voice, human-served before AI, AI before workforce — unconditionally.** A digital AI conversation exercises the whole AI stack at a tenth of the complexity, the five commercially interesting indigenous languages are T1 for text and T4 for voice, there is no GPU at MVP, and the digital wedge is the fastest route to a signature. Building voice first spends the runway on the hardest engineering to reach the slowest sale.

### At what cost

| Line | Figure |
|---|---|
| Total build estimate, including the full Definition of Done | **≈ 246 engineer-months** ≈ $861,000 of loaded payroll |
| Sellable MVP / V1 scope | **≈ 54 EM** (month 12–14 at four to five engineers) / **≈ 97 EM** (month 21–24) |
| Loaded engineering cost to V1 | **$420,000–540,000** across 22–24 months at five to seven engineers |
| Pre-revenue infrastructure burn | **$643/month** — 3.7% of a five-person payroll |
| Infrastructure at 100 customers | **$327,651/month**, of which **4.3% is fixed** |

**The binding constraint is calendar, not cash.** 246 engineer-months at $3,500 loaded is cheap in money and ruinously expensive in months, so the plan is re-based rather than defended: first invoice **month 14–15**, first recurring contract **month 17–18**, V1 **month 22–24**. Plan runway against those, not against month 13.

### With what expected outcome

A platform delivering **$0.087–0.100 per verified resolution** and **$40.88 per seat per month**, sold at **$15–45/seat plus $0.06–0.15 digital and $0.22–0.35 voice** at roughly **65% gross margin** — against incumbents at $71–249/seat and Western AI-outcome vendors at $0.80–1.50 per resolution in a market where a human contact costs $0.50–0.70. Defensible on four things capital alone does not buy quickly: local carrier relationships with per-country KYC, per-modality African language capability including a self-hosted tier for what nobody sells, hard-localisation cells, and the BPO `organization` model. And **cleanly separable and API-first** by construction — contract-first services, no framework lock-in, published schemas, promotion paths requiring zero application code change — which is what keeps both realistic good outcomes, independence and acquisition, on the table.

### The three conditions under which this recommendation must be revisited

Each is falsifiable early and cheaply, and each is already a Part XXII assumption with a named test. Finding out in week six costs a fortnight; finding out in month fourteen costs the company.

| # | Condition | The test, and when | If it fails |
|---|---|---|---|
| **1** | **D1 is falsified — local termination is not obtainable, does not hold its price, or does not hold quality.** | Discovery weeks 1–4, under $500. Open Africa's Talking accounts in Kenya and Nigeria and apply for DIDs on **day one**; place **500 real test calls per route**; measure ASR, ACD, MOS and — critically — the **billed** rate against the quoted rate. **Failed if** no Nigerian DID is in hand by **day 60**, or billed rates exceed quoted by more than 25%, or MOS is unacceptable on the local route. | The carrier abstraction still stands as an architecture but stops being the margin. Move the beachhead to South Africa where the spread is 1.76×, re-price or defer the voice SKU, and re-weight the plan toward digital and the Compliance Pack. |
| **2** | **D2's commercial half is falsified — accented-English recognition cannot be obtained at a workable price.** | Discovery weeks 1–5, under $1,000. Blind WER bake-off on ≥ 4 hours of real Nigerian, Kenyan and South African contact-centre audio across Azure, Google Chirp, Deepgram and AssemblyAI; **in parallel, obtain a written Azure quote with a named commitment tier.** **Failed if** no written quote by **day 75**, or the quoted rate breaks the Part XX voice unit cost by more than 50%, or Azure's WER advantage over Chirp on accented English is not material. | Either Chirp becomes the primary router target and accented-English accuracy becomes a **named product limitation** in the contract, or the self-hosted fine-tuning programme moves from V1 onto the MVP critical path. The evidence supports the latter — Hausa 40%→18.1%, Yoruba 48%→23.7%, Igbo 52%→22.4% — but it moves a strategic programme onto the critical path and must be resourced, not hoped for. |
| **3** | **ADR-001 is falsified — no genuinely SRE-capable engineer is in post, or the operational burden exceeds the team.** | Two tests. A **signed offer before the G0 gate**; and by the end of month 3, a full cell bootstrapped from zero to serving traffic **twice, the second time by someone who did not write the automation**, with wall-clock time recorded. Then, before Pilot Entry, a 30-day soak with injected failures and a measured restore drill at RPO ≤ 5 min / RTO ≤ 60 min. **Failed if** no signed offer by week 6, or the second bootstrap needs its author, or unplanned platform work exceeds **40% of platform time for three consecutive weeks.** | Invoke the ADR-001 fallback **explicitly and jointly, and record it** — accepting that hard-localisation cells and the residency SKU leave the product. Or engage a fractional SRE at a premium for Foundation and Deployment specifically, which is expensive and correct. Or delay Stage 1 rather than build a platform nobody can run. **The one unacceptable outcome is drift:** arriving at month twelve with a platform nobody can operate and no decision ever having been taken. |

**A fourth condition sits in Part XXI rather than here, and it is not smaller for that.** If fewer than two design partners will sign at list by month 6 — or if every conversation opens with a demand below the published floors of $15/seat, $0.055 digital and $0.17 voice — the price envelope has not cleared, and the response is commercial re-weighting toward the Compliance Pack and Language Pack rather than an architectural change. The architecture is deliberately beachhead-agnostic and price-agnostic; the calendar is neither.

**Signed off as the recommended architecture.** It is buildable by the team described, in the order described, at the cost described, and it is honest about the five things it does not solve. The largest risk to it is not any decision in this document. It is building all of it beautifully and selling none of it — which is why Part XXIV opens on Monday morning rather than on a service diagram.
