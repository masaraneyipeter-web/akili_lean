# PART II — PRODUCT VISION

**Status:** Conforms to Part 0 v1.2. Where this document and Part 0 disagree, Part 0 wins.
**Scope:** What we are building, for whom, why now, and how we will know it worked.
**Audience:** Founding team, first ten hires, first ten customers, and anyone deciding whether to fund or join.

---

## 2.1 The problem, stated concretely

### 2.1.1 The market exists and is not served

There are, on the most defensible published figures, between **750,000 and 1.2 million** contact-centre and BPO workers on the African continent, and the workforce "could more than double by 2030" ([Site Selection Group](https://info.siteselectiongroup.com/blog/africa-call-center-industry-growth-importance-of-site-selection)). The country distribution is concentrated and knowable:

| Country | Agents / seats | Notes |
|---|---|---|
| South Africa | **300,000+** across **1,200+ operations** | GBS headcount alone went 65,000 (2019) → ~150,000 (2024), targeting 500,000 cumulative jobs by 2030 ([BPESA](https://www.bpesa.org.za/news/667-bpesa%E2%80%99s-new-value-proposition-aims-for-500k-jobs-and-global-bpo-expansion.html)) |
| Morocco | **120,000** | Francophone and Darija-facing |
| Egypt | **100,000** | Offshoring exports targeting $6bn in 2026 (ITIDA / Arab Finance) |
| Kenya | **50,000**, mostly Nairobi | 40,000 jobs attributed to BPO (Outsource Accelerator); National BPO Policy launched 17 July 2026 |
| Nigeria | **15,000–20,000** | Early stage, fastest structural growth |
| Rwanda | Emerging, target 5,000+ seats | Hard data-localisation jurisdiction |

South Africa's GBS sector grew export revenue from **$1.04bn (2019) to ~$2.91bn (2024)** — ~180% in five years — and in one quarter (Apr–Jun 2025) added **8,180 net new international jobs** on **R2.3bn ($131m)** of export revenue, 90% of hires under 35 ([ITWeb / BPESA](https://www.itweb.co.za/article/sa-success-story-gbs-sector-adds-over-8k-jobs/kYbe97XbpYaqAWpG)). June 2026 was the largest single month of African contact-centre expansion on record, including **iQor's 5,000-seat New Cairo build** and **Afrizone's 1,100 seats in Cape Town**.

This is not a frontier market. It is a large, growing, export-earning industry with published headcounts, a trade association, quarterly statistics and government targets.

### 2.1.2 It is served by software priced for a different economy

An experienced South African agent earns **R8,500–R12,000 per month** ([ShiftMate, 2026](https://shiftmate.co.za/resources/blog/call-centre-salary-in-south-africa-2026-basic-commission)); fully loaded that is roughly **$450–$650/month**. Continental English-speaking agent cost is **$1.50–$3.50/hour** against $18–$25/hour in the United States.

Against that, the incumbent seat price list:

| Vendor | Entry seat | Top seat | Top tier as % of a $550 agent |
|---|---|---|---|
| Genesys Cloud CX | $75 (CX 1) | **$240** (CX 4) | 43.6% |
| NICE CXone Mpower | $71 (Digital) | **$249** (Ultimate) | 45.3% |
| Talkdesk | $85 (Digital Essentials) | **$225** (Industry Clouds) | 40.9% |
| Five9 | $119 (Digital, **concurrent**) | $159+ (Core, concurrent) | 28.9%+ before the concurrency uplift |
| Zendesk Suite | $55 (Team) | $115 + $50 Copilot + $83 Contact Center add-on | 45.1% |

Sources: vendor pricing pages; NICE via [CX Today](https://www.cxtoday.com/contact-center/nice-mpower-whats-included-how-much-does-it-cost/).

**Western CCaaS costs 20–50% of the salary of the person using it.** No operations director in Johannesburg, Nairobi or Lagos signs that. The consequence is visible in the field: incumbent penetration outside South African enterprise financial services is thin, and the residual 250,000+ South African seats plus essentially all of Kenya, Nigeria, Ghana and Francophone West Africa run on on-premise PBX estates, spreadsheets, WhatsApp Business on a handset, or nothing at all.

### 2.1.3 The AI pricing on offer is more expensive than a human

A South African agent handling ~1,000 contacts a month at $450–650 fully loaded implies a human cost of roughly **$0.50–$0.70 per contact**. Now the published outcome prices:

| Vendor | Published / reported rate per resolution | Versus a Nairobi human |
|---|---|---|
| Crescendo | **$2.99** (published) | 4–6× more expensive |
| Sierra | ~$1.50 (third-party) | 2–3× more expensive |
| Zendesk Automated Resolutions | $1.20 committed / $1.50 overage (third-party contract analysis) | 2–3× more expensive |
| Intercom Fin | **$0.99** (published) | 1.4–2× more expensive |
| Lorikeet | $0.80–0.95 digital, $1.20–1.50 voice | At or above parity |
| HubSpot Breeze | $0.45 effective (50 credits at $9/1,000) | Just below parity |

Lorikeet benchmarks itself against human-handled tickets at **$1.25–$4.00**. That is a Western number. Transplanted to Africa the entire labour-arbitrage argument inverts: **at Western outcome prices, the AI is the expensive option.** Any vendor selling per-resolution AI into this market at $0.99 or above is asking a buyer to pay a premium for automation, and buyers do the arithmetic.

### 2.1.4 And the language capability that would actually matter does not exist

This is the part that cannot be fixed with a discount.

| Capability | State of the market |
|---|---|
| **Cheap streaming STT** | Deepgram Nova-3 — the default choice for voice AI — supports **exactly one** African language (Afrikaans) and **zero** African-accented English variants. AssemblyAI and Speechmatics are similar. |
| **Broad indigenous STT** | Google Chirp/Chirp2 recognises **eleven** African languages — and Google Cloud TTS **speaks one** of them (`af-ZA`, Standard engine, one female voice). It recognises eleven and speaks one. |
| **African-accented English STT** | **Azure alone** offers `en-NG`, `en-KE`, `en-ZA` and `en-GH`. Google offers none of them. AWS offers `en-ZA` only. Azure publishes **no prices at all** — every rate table on its Speech pages renders as a placeholder. |
| **African-accented English TTS** | **One voice on the market**: AWS Polly `en-ZA` *Ayanda* on the Generative engine. That is the entire commercial supply. |
| **Indigenous-language TTS** | For Swahili, isiZulu, isiXhosa, Yoruba, Hausa, Igbo, Amharic, Somali, Shona and Wolof there is **no commercial synthesis at any price from any vendor**. |
| **Indigenous-language LLM reasoning** | The state of the public art for all eleven South African official languages is **MzansiLM at 125m parameters** — "small by commercial standards" — and **nine of the eleven are low-resource**, with isiNdebele and Sepedi "severely underrepresented even within MzansiLM itself". Commercial systems translate to English rather than reasoning natively ([iAfrica / UCT](https://iafrica.com/south-african-voice-ai-stumbles-on-local-accents-latency-and-languages-uct-and-untapped-ai-push-for-local-solutions/)). |

The operational consequence is measured, not theoretical. Untapped AI reports that customer **drop-off is significantly higher when callers encounter robotic or foreign accents**. 1Stream's CEO describes a window in which a bot works at all: faster than **300 ms** and it "sounds abrasive"; slower than **700 ms** and "the customer realises they are talking to a machine that cannot keep up" (same source).

Meanwhile the latency arithmetic makes remote service structurally impossible. Acceptable TTFAB is **300–800 ms**; the *optimised* component budget is **670–1,450 ms**; network alone is **100–300 ms** of it (Hamming AI, Telnyx). Routing Lagos audio to us-east-1 consumes the entire LLM allowance before a token is generated. Industry median production P50 is already **1.4–1.7 s** — most deployed voice AI is outside the usable window before you add an ocean.

### 2.1.5 And the economics of the call itself are broken by default

Nigerian mobile termination is **$0.2349/min on Twilio** and roughly **$0.0148/min on Africa's Talking** — a **15.9×** spread. Kenya is **$0.3933 against $0.0193 — 20.4×**. On Twilio rates, telephony is about **94% of the cost of a voice-AI minute** ($0.25/min all-in); on domestic interconnect the same call is about **$0.03/min**, of which telephony is roughly half. Even inside a single vendor the penalty for getting it wrong is enormous: Twilio South African termination is $0.0322–$0.0459/min through the Twilio-ZA POP and $0.3709–$0.4685/min on the standard route — an **8.1–14.5× penalty for a misconfiguration**.

**Summary of the problem.** A large, growing, documented workforce is offered software priced at half its own salary, AI priced above its own labour cost, speech technology that cannot hear its accent or speak its language, latency that makes voice AI unusable at continental distance, and telephony that costs sixteen to twenty times what it should. Every one of those five facts has a citation and a number. That is the problem.

---

## 2.2 The wedge

### 2.2.1 What we are

**AKILI is a hybrid Contact Centre Management and CCaaS platform: an AI-first, omnichannel engagement layer with a full human contact-centre platform underneath it, deployable as an isolated single-jurisdiction stack, with African language and telephony capability built into the product rather than bought from a vendor that does not have it.**

Three clauses in that sentence are load-bearing and each maps to a Part 0 decision:

| Clause | Decision | What it means concretely |
|---|---|---|
| "AI-first with a full human platform underneath" | §0.8 universal work item, §0.2.6 degrade never fail closed | One routing engine, one desktop, one system of record. An AI session and a human assignment are the same routing decision on the same work item. Every AI path terminates in a human. |
| "isolated single-jurisdiction stack" | **D4** | The platform deploys as a cell — control plane, data plane, recordings, transcripts, embeddings and vector indexes all pinned. Region is a product feature, not a deployment detail. |
| "African language and telephony capability built into the product" | **D1**, **D2** | A Carrier Abstraction Layer with per-country local termination (`svc-telephony`), and a multi-vendor Speech Router with a self-hosted model tier for languages nobody sells (`svc-speech`). |

### 2.2.2 Who it is for

Horizontal ICP, five verticals treated as equals, vertical packs as configuration: **banking and fintech, telco, BPO/outsourcing, insurance, iGaming.** Government, utilities and Western mid-market follow. The BPO is the first named channel — see §2.8.

### 2.2.3 Why now — five dated facts, not a narrative

**1. A compliance requirement became enforceable three weeks ago that every competitor must meet and nobody has shipped an answer to.** EU AI Act **Article 50** took effect **2 August 2026**, penalties to **€15,000,000 or 3% of worldwide turnover**, explicitly covering chatbots, voice assistants and AI agents: disclosure that the user is interacting with AI, machine-readable marking of synthetic audio **and a detection mechanism**, with the extended deadline for already-deployed generative systems on **2 December 2026**. Most African BPO work is UK/EU/US-facing — South Africa is **55% UK, 33% US** — so this is the core use case, not an edge case. A platform whose disclosure primitive is unavoidable, whose TTS is watermarked with a public verification endpoint and whose disclosure ledger exports as evidence is compliant on day one. A platform where disclosure is a tenant toggle is a €15m liability wearing a feature flag.

**2. Three jurisdictions have hard in-country data requirements that no incumbent can serve.** **Rwanda** Law 058/2021 **Art. 50** ("the data controller or the data processor stores personal data in Rwanda"), **Zambia** DPA 2021 **s.70(1)** — covering *processing*, not merely storage, so sending audio to a US inference endpoint is itself the violation — and **Ethiopia** Proclamation **1321/2024**. Rwandan penalties reach **5% of annual turnover** (Art. 62) and **1–10 years' imprisonment** (Arts. 56–61). **Kenya** DPA **s.50** lets the Cabinet Secretary switch localisation on by instrument; Ghana's pending 2025 Bill would add it. Neither Genesys nor NICE nor Amazon Connect can lawfully serve these markets: none has infrastructure there and none deploys as a single-country stack.

**3. NICE took South Africa and only South Africa.** On **10 December 2025** NICE launched a local dedicated CXone Mpower instance in South Africa — core applications and customer data resident in-country, redundant data centres in **Cape Town and Johannesburg**, regional telecoms keeping voice within Africa, targeting financial institutions and regulated industries. The sharpest competitive fact in the market, cutting two ways: **we do not compete on "local hosting" in South Africa**, and **the other 450,000–900,000 African seats are untouched.** NICE's own expansion announcement of the same date added Singapore and Mexico, with AWS European Sovereign Cloud and Saudi Arabia planned — and no further sub-Saharan region.

**4. Genesys has a satellite, not a region.** Genesys Cloud lists **Africa (Cape Town) as a satellite region only** — Global Media Fabric media services to shorten call paths, explicitly **not** a core region where organisations are deployed. Genesys has independently concluded that African call-path latency requires local media — our D5 argument, made by the incumbent — and declined to put a control plane behind it.

**5. The buyers are already procuring, with published budgets.** **CCI Global** announced **$378m** over two years in December 2025, **94% ($355.3m) into Africa** across **South Africa, Kenya, Rwanda, Ethiopia, Ghana, Botswana and Egypt**, of which **~38%, about $144m, is allocated specifically to AI, automation and CX technologies**. **iSON Xperiences** runs **18,000 employees across 19 countries and 37 delivery centres**, serving 500m+ end customers, already deploying conversational AI, RPA, dynamic IVR and speech analytics. These are not prospects to be educated but multi-country, multi-currency, multi-jurisdiction buyers with a technology line item — and the platform they need (multi-tenant within a tenant, per-country residency toggles, per-organisation reporting and billing) is precisely what no incumbent offers.

### 2.2.4 The one-sentence wedge

**We sell an AI agent on WhatsApp and web chat, self-serve, at $0.15 per verified digital resolution against Intercom's $0.99 and Sierra's ~$1.50, in front of the customer's existing estate with no migration — and then expand into the platform, the copilot, voice, workforce management, the compliance pack and the residency cell.** The full land-and-expand path is Part XXI §21.10; the point here is that the first sale requires no rip-and-replace, no committee, and no procurement cycle.

---

## 2.3 The product in one page

What a customer gets, described for someone who does not write software.

**One inbox for every way a customer can reach you.** Voice, WhatsApp, web chat, SMS, USSD, email, Facebook, Instagram, in-app. All arriving in the same place, in the same format, with the same history attached. Adding a channel later rebuilds nothing, because internally every arriving thing — a call, a message, a ticket needing follow-up, a review task, an approval — is the same object: a **work item** (§0.8).

**AI answers first, and says that it is AI.** It handles the contact in the customer's language, on the customer's channel, grounded in your knowledge base and your systems. It does not invent facts: every claim about the customer's money, order or entitlement comes from a system call or a cited article, or it is not made. It opens with an AI disclosure in the right language for the channel, logged as evidence.

**When AI hands over, the customer does not repeat themselves.** The human receives the transcript, an AI summary, the customer's history, what was already verified, what was tried and why it stopped. Asking a customer to start again is the commonest failure of bolt-on AI and it is designed out. If the customer asks for a human they get one immediately — no retention loop, no "let me try once more", on every channel, unconditionally.

**One workspace for the human.** Calls, chats, emails and tickets in one screen with a softphone, full customer history, suggested replies, live translation, a knowledge panel, and after-call work drafted for the agent to correct rather than compose. It runs in a browser on a low-specification machine over an unreliable connection, because that is the actual equipment on an African floor.

**Ticketing is the connective layer, not a silo.** Anything unfinished becomes a case with an owner, a deadline, an SLA clock, a timeline and links back to every conversation that touched it. A case can span a WhatsApp thread, two calls and an email across three weeks and four agents, and still read as one story.

**Workforce management that knows AI exists.** Forecasting, Erlang C and Erlang A staffing, schedules, breaks, leave, adherence, shrinkage, intraday re-forecast — forecast **against a containment rate**, so if AI will absorb 45% of chat volume next Tuesday the schedule reflects it. No incumbent WFM module was designed for a workforce whose volume the same platform is actively removing.

**Quality assurance on everything, not on a 2% sample.** Every interaction scored against your scorecard, by AI where the language tier permits, with human calibration, appeals and coaching plans landing in the agent's schedule. The same machinery evaluates AI agents on the same scorecards, so AI and human quality are comparable numbers.

**Analytics that reconcile.** Real-time wallboards, historical reporting, custom report building, per-organisation report packs, interaction analytics and topic discovery. Every number drills through to the interactions that produced it and reconciles exactly with the operational system and the invoice. A wrong number is worse than a missing number.

**Compliance shipped as features, not promised in a contract.** Card data never enters the environment. PII and PAN redacted from recordings, transcripts, summaries, QA samples and embeddings before storage. Retention as a per-tenant, per-jurisdiction, per-data-class matrix enforced by the storage layer. Breach clocks starting automatically, parameterised per country. DSARs fulfilled from a workflow. SCCs, TIAs and a data-flow map generated as documents. AI disclosure logged. Synthetic audio watermarked with a verification endpoint. Data pinned to one country and provably staying there.

**And the price is on the website** — per seat, per verified resolution, per minute, per country, in ZAR, KES, NGN, EGP, MAD and GHS as well as USD, with the SLA next to it.

---

## 2.4 The three product modes

The same platform, the same code, the same deployment, sold and configured three ways.

| | **AI Contact Centre** | **Human Contact Centre** | **Hybrid** |
|---|---|---|---|
| **Who buys it** | Digital-first businesses, fintech and iGaming operators, growth-stage companies with no floor | Established operations, BPOs mid-contract, regulated queues where autonomy is not yet permitted | Everyone else, and eventually everyone |
| **What it looks like** | AI handles contact end-to-end; a small human escalation pool | Full ACD, desktop, WFM, QA, ticketing; AI present only as copilot and QA scorer | AI front-line with human escalation, per queue, per channel, per language |
| **Seat count** | Very low relative to volume | Conventional | Falling over time |
| **Dominant revenue line** | Verified Resolutions | Seats + add-ons | Both |

### 2.4.1 What configuration difference produces each

There is no code difference. The difference is entirely in tenant configuration held in `svc-config` and read by `svc-routing` and `svc-ai-orchestrator`:

| Configuration element | AI mode | Human mode | Hybrid |
|---|---|---|---|
| `queue.ai_agent_id` binding | Set on every queue | Null on every queue | Set on some queues |
| Channel AI-enablement flag | All channels enabled | All disabled | Per channel per queue |
| Confidence threshold for handover | Low (AI persists) | n/a | Per intent, per language |
| Tier-3 tool autonomy opt-in | Broad, with amount ceilings | None | Per tool |
| Human escalation pool size | Small, skills-broad | The whole workforce | Sized from the forecast containment rate |
| `svc-agent-assist` entitlement | Off or minimal | **On** — this is where AI value lands in human mode | On |
| Effective language tier gating (§0.9) | Determines which channels the AI may attempt at all | Irrelevant to routing, relevant to translation | Governs the split |

That is the whole difference: bindings, flags, thresholds and entitlements. Not a fork, not a SKU-specific build, not a separate product.

### 2.4.2 Why it must be one platform and not three products

**Because the transition between modes is the actual product.** Nobody starts at AI mode. A 100-seat Kenyan bank starts in human mode with a copilot, proves containment on one WhatsApp queue, moves that queue to hybrid, then moves four more. If the modes were separate products that journey would be a migration — the single largest objection in this market. Making it a configuration change is the commercial mechanism, not an engineering nicety (Part XXI §21.10.2: nine steps, land to steady state, ~9.5×).

**Because "degrade, never fail closed on customer contact" makes human capability mandatory in AI mode.** An AI-only contact centre with no human platform underneath cannot honour §0.10.6 — unconditional, immediate escalation to a person on every channel. Every AI-mode tenant therefore needs the full ACD, desktop, presence and routing stack whether it thinks so or not. Selling AI mode separately would mean selling something structurally unable to meet its own behaviour contract.

**Because language tiers force mode-mixing inside one tenant.** A Swahili *chat* is fully AI-serviceable (T1 effective text); a Swahili *call* is human-only (T4 effective voice, synthesis being absent). Same customer, same language, two modes, decided by channel modality at runtime from a machine-readable registry. No product boundary can be drawn there.

**Because AI reduces the seat count and the platform must survive it.** AI assist cuts AHT **20–35%** and containment removes contacts entirely. A purely per-seat vendor is structurally opposed to its own product working; a three-product vendor must sell the third product to deliver the benefit. One platform, hybrid pricing (D6) and mode-as-configuration is the only arrangement where our incentive and the customer's outcome point the same way.

---

## 2.5 Design philosophy

The ten principles of §0.2, restated for a product audience, each with what it looks like in practice.

| # | Principle | Concrete example |
|---|---|---|
| 1 | **Configuration over code** | A Nigerian bank wants claim tickets to carry a policy-number field, route to a claims queue, escalate to a team leader at 4 working hours and a manager at 8, and appear on a bespoke wallboard. All tenant data, versioned and auditable, applied by an administrator. Zero deployments. |
| 2 | **Contract-first** | A BPO's integration team builds against our OpenAPI 3.1 document and generated client before we have finished the service, compiling against the same contract our tests run against. No "check with the vendor what the field is called". |
| 3 | **One domain, one owner, one store** | The desktop needs a customer's name, their open tickets and their live queue position. Three services own those facts; the BFF fans out to three APIs. A change to ticket storage cannot break the customer profile. |
| 4 | **Events for facts, APIs for questions** | "The call ended" is a fact — `akili.voice.call.ended` — and eleven consumers react independently (billing, analytics, QA sampling, WFM adherence, ticket timeline, survey dispatch). "What is this customer's balance?" is a question, answered by a synchronous, authorised, audited call. |
| 5 | **Deterministic where regulated, probabilistic where helpful** | Asked to reverse a self-exclusion, the AI does not weigh it up: reversal is a **Tier 4** tool, prohibited under any configuration, so the AI acknowledges, follows the protocol and routes to a qualified human. A refund is Tier 3 — the tenant may opt into autonomous execution per tool, per amount ceiling, with a mandatory audit trail. |
| 6 | **Degrade, never fail closed on customer contact** | On an LLM provider outage `gw-llm` fails over down the chain; if the chain exhausts, the AI stops, apologises in-language and creates a work item. The customer reaches a person. The one thing that never happens is a dropped contact. |
| 7 | **Buy commodity, build the wedge** | We build channel ingestion, carrier abstraction, the Speech Router, the routing engine, the ticket/SLA engine, AI-native WFM and the governance loop. We buy the labour-law content around the Erlang solver, HRIS/payroll integration, identity (Keycloak) and every commodity provider behind `gw-llm` and `svc-speech`. Renting the channel layer would cap channel coverage, residency and gross margin at once (**D3**). |
| 8 | **Cost is a design constraint with a number attached** | A verified digital resolution must cost under ~$0.025 and a voice one under ~$0.133, because they sell at $0.15 and $0.35. A design that misses its unit cost is redesigned, not shipped with a hopeful margin — which is why self-hosted Whisper serves bulk transcription at a derived $0.0004/min instead of AWS Transcribe at $0.010. |
| 9 | **Multi-tenant by construction, siloed on demand** | A 2,000-seat BPO shares a schema with everyone else, isolated by RLS on **both** `tenant_id` and `organization_id`. When its Ethiopian end-client signs, that organisation is promoted to a single-country cell with **zero application code change** — a OpenTofu run and a global-registry entry. |
| 10 | **Observable before feature-complete** | A service without traces, RED metrics, structured logs, `/healthz`, `/readyz`, an SLO recording rule and an alert is not finished, whether or not it works. Enforced by the non-waivable Definition of Done (§0.13). |

### 2.5.1 Configuration-over-code, as a worked example

**16:10 on a Friday.** A South African insurer's operations manager discovers that complaints referencing the Financial Sector Conduct Authority must, from Monday, be escalated to a named compliance officer within two working hours, must never be handled by AI, must carry a mandatory "regulator reference" field, and must appear on a dedicated wallboard with a breach-risk countdown.

Here is what happens.

| Time | Action | Where |
|---|---|---|
| 16:12 | Creates a queue **FSCA Complaints**; sets business hours, an SLA policy of 2 working hours to first response, and an escalation chain: team leader at 60 minutes elapsed, compliance officer at 90, head of compliance on breach | `web-admin` → `svc-config` |
| 16:18 | Adds a required custom field `regulator_reference` to the complaint ticket schema, visible to agents and supervisors, redacted from AI prompts | `web-admin` → `svc-config` (`akili.config.ticket_schema.published`) |
| 16:24 | Adds a routing rule: work items whose classified intent is `complaint` **and** whose text or transcript matches an FSCA term list go to FSCA Complaints at priority 90 | `web-admin` → `svc-config`; read by `svc-routing` via cached projection |
| 16:29 | Sets the queue's `ai_agent_id` to null and marks the queue AI-excluded, which also removes its contacts from the automation-eligible denominator (§0.14) so containment metrics stay honest | `web-admin` → `svc-config` |
| 16:33 | Adds a workflow: on `akili.ticket.ticket.created` in this queue, notify the compliance officer, start a legal hold on the recording, and post to a Teams channel | `web-admin` → `svc-workflow` |
| 16:38 | Builds the wallboard from the metric registry — queue depth, oldest waiting, SLA breach-imminent count, breach count today | `web-supervisor` → `svc-analytics` |
| 16:41 | Publishes the configuration version. Every service picks it up within 5 seconds (`svc-config` SLO). An audit record names her, the timestamp, the diff and the previous version | `svc-config` → `svc-audit` |
| 16:42 | Tests it by sending herself a WhatsApp message containing an FSCA term and watching it land in the new queue with the new field and the timer running | |

**Elapsed: 32 minutes. Deployments: zero. Engineering tickets: zero. People contacted at our company: zero.** If she gets it wrong, she reverts to the previous configuration version in one action, and the audit log shows both changes.

The counterfactual is the market's normal experience: a support ticket, a scoping call, a professional-services quote, a six-week change window, and an operations manager who has already told the regulator she has a manual workaround. **The discipline that makes the 32-minute path possible is the refusal, throughout the build, to encode any tenant-specific behaviour in application code.** Routing rules, SLAs, workflows, statuses, scorecards, prompts, queues, dispositions, retention and language policy are all tenant data. Every time that discipline is broken, a Friday afternoon becomes a six-week project — and vertical packs (§0.14) stop being configuration bundles and start being forks.

---

## 2.6 What we deliberately are not

Boundaries matter because each one is a place where we would otherwise burn capital competing with someone better funded, or accrue a cost structure that breaks D6.

| We are not | What that means | Why the boundary matters |
|---|---|---|
| **A CPaaS** | We do not sell messaging or voice APIs as a product. `svc-telephony` and `gw-channel` serve the contact centre; telephony passes through at a **published multiple** (carrier cost × 1.35, or $0.002/min on BYOC), not a margin we defend. | Competing with Twilio, Africa's Talking or Infobip on API breadth is a capital war we lose, and it turns carriers into competitors. We need Africa's Talking, MTN and Safaricom to *want* our traffic. |
| **A general chatbot builder** | No flow canvas sold as the product, no "build any bot for any purpose". The AI runtime is specialised to contact-centre work: it routes, escalates, discloses, obeys tool risk tiers and hands over with context. | A general builder's value is expressiveness; ours is **constraint**. §0.10's ten binding rules are precisely what a general builder cannot impose, because its customers would route around them. Sell constraint to regulated buyers. |
| **An LLM wrapper** | The differentiated assets are not prompts. They are the Carrier Abstraction Layer, the Speech Router with a self-hosted tier, the routing engine, the ticket/SLA engine, the cell architecture, the Resolution Ledger and the governance loop. Providers are swappable behind `gw-llm`. | Every wrapper's moat evaporates with the next model release. Ours strengthens: a carrier interconnect, 400 hours of consented Swahili audio and a Rwandan cell are not obsoleted by GPT-6. Per §0.4 we also refuse LangChain/LangGraph — framework churn threatens auditable, versioned, deterministic behaviour. |
| **A Western CCaaS with a discount** | Not a cheaper Genesys. Per-country local termination instead of global CPaaS; multi-vendor speech with self-hosted models instead of one vendor; single-jurisdiction cells instead of multi-region; two tenancy levels instead of one; hybrid outcome pricing instead of seats. | A discounted Western product still cannot serve Rwanda, cannot transcribe `en-NG`, still pays $0.2349/min into Lagos and still routes Nairobi audio to Ireland. Price is a symptom of those choices. A discount an incumbent can match at will; an architecture it cannot. |
| **A BPO** | We do not operate contact centres, employ agents, or offer a managed human backstop as Crescendo does at $2.99 per resolution. | Our best channel is the BPO sector — CCI Global's ~$144m technology allocation, iSON's 18,000 agents. Selling services makes every one of them a competitor and converts gross margin from ~80% software to ~25% labour. Professional services are therefore priced at **cost-recovery + 30%, never as a profit centre**. |

Two further boundaries worth stating because they will be argued internally:

**We do not build on a managed CCaaS.** Amazon Connect at $0.038/voice-minute is the real price floor and it is tempting. But its African DID coverage is South-Africa-only from `af-south-1`, some generative features are unavailable there, and building on it forfeits both the carrier-abstraction margin (D1) and the residency story (D4) — the two things we are actually selling. We benchmark against Connect. We do not build on it.

**We do not use WhatsApp as an acquisition channel for gambling.** No African country appears on Meta's permitted Real Money Gambling list, and even approved businesses may not promote or transact. WhatsApp is supported as a *service* channel on an approved WABA, with a hard policy guard in `gw-channel`. Any iGaming plan predicated on WhatsApp acquisition is re-based on voice and SMS.

---

## 2.7 Differentiation, ranked and defended

Ranked by durability, not by how well it demonstrates.

### 2.7.1 African language capability, including the self-hosted synthesis programme

**What it is.** `svc-language` holds a per-modality capability registry: every language carries `tier_text`, `tier_stt`, `tier_tts`, and derived `tier_effective_text` and `tier_effective_voice` (the worst of the three). Consumers read the tier for their channel modality, never a bare tier. `svc-speech` routes to the right provider per language, dialect and accent — **Azure for `en-NG`/`en-KE`/`en-ZA`/`en-GH`, Google Chirp for indigenous recognition, cheap vendors for non-African traffic** — and serves **self-hosted fine-tuned models for the languages nobody sells**. At T4 the AI does not attempt resolution at all: it acknowledges from a curated human-authored phrase bank and routes with `required_language` set. Attempting a T4 resolution is a defect, not a degradation.

**Why it is hard to copy.** Four compounding reasons. (i) The gap is **synthesis, not recognition** — Google already recognises eleven African languages, so recognition is a routing problem, whereas TTS for Swahili, isiZulu, Amharic, Somali and isiXhosa exists nowhere commercially at any price; all five already have T1/T2 recognition, so **closing synthesis alone converts five languages from voice-unusable to T2**. (ii) It needs data, not code: **50–400 hours** of consented audio beats commercial APIs (Swahili 11.36% WER at 400h XLS-R, Afrikaans 2.11% at 50h Whisper, isiZulu 7.89% at 50h W2v-BERT), and acquiring that from BPO partners is a two-to-three-year commercial programme, not an engineering sprint. (iii) Retrofitting per-modality language gating touches the router, the orchestrator, the QA scorer, the desktop and the billing definition of a resolution. (iv) It is unglamorous — isiNdebele has no vendor support anywhere and building it earns no headline.

**How long the lead is.** 24–36 months against a Western incumbent, who has no commercial reason to fund isiXhosa synthesis. **6–18 months** against a funded local specialist — Intella raised **$12.5m** on this thesis and has shipped Swahili voice — but a specialist sells a capability, not a contact centre, and is a partner or acquisition rather than a competitor for the seat.

**What would erode it.** A frontier lab commoditising multilingual TTS across 40+ African languages — the single largest risk, and the reason the Language Pack is priced as an investment with a named breakeven (~24–28 tenant-language subscriptions) rather than a permanent margin line. Or Azure publishing accented-English prices and a competitor simply routing to it. Hence the registry, the enforcement rule and the QA/billing integration matter more than the models: models are replaceable, the machinery that makes tiering *safe* is not.

### 2.7.2 Carrier abstraction with local termination

**What it is.** `svc-telephony` owns number inventory, per-country carrier adapters, least-cost routing, CDR reconciliation, fraud controls and per-country regulatory document tracking. Local interconnect first, CPaaS as an explicitly-labelled fallback line on the invoice.

**Why it is hard to copy.** Not the software — adapters are a fortnight. It is the **carrier relationships, in-country KYC and regulatory paperwork**: a Nigerian mobile number requires a Certificate of Incorporation, proof of a **business address inside Nigeria** and an executed Letter of Authorization; Kenyan numbers require an address **inside the prefix's locality** with PO boxes refused; South African mobile numbers require locality proof plus a South African business address. That is a country-by-country legal and commercial programme — exactly the work a global vendor's procurement function is structurally bad at.

**How long the lead is.** 18–30 months, compounding, since each interconnect widens the gap. The prize is arithmetic: **15.9× in Nigeria, 20.4× in Kenya**, converting a $0.25/min voice-AI call into a $0.03/min one.

**What would erode it.** A hyperscaler extending real African DID coverage — Amazon Chime SDK already publishes Nigerian inbound at **$0.003/min**, the cheapest tier-one origination found anywhere, which is a warning shot. Or Africa's Talking launching a seat-priced CCaaS on its own interconnect; it publishes rates for seven countries, confirms Voice live in only Kenya, Uganda and Nigeria, and prices no agent product today. Mitigation: BYOC is first-class and margin-neutral — if we cannot beat a customer's carrier we charge $0.002/min and keep the seat.

### 2.7.3 Jurisdiction cells as a product feature

**What it is.** The platform deploys as an isolated single-jurisdiction cell — its own Kubernetes cluster, its own **physically separate** Postgres cluster, its own ClickHouse, object storage, media plane and model endpoints. Cells share only the global registry of which cell a tenant lives in, and the CI/CD pipeline. `gw-llm` enforces per-tenant, per-jurisdiction model allow-lists, so a Zambian tenant cannot route inference to a US endpoint. Promotion from shared schema → dedicated database → dedicated cell requires **zero application code change**.

**Why it is hard to copy.** It is an origin decision. Multi-region is not multi-cell: a logical database in a shared cluster shares WAL, backups, host and superuser across jurisdictions and fails Rwanda Art. 50, Zambia s.70(1) and Ethiopia 1321/2024. Retrofitting a genuine cell boundary into a single global control plane is a multi-year rewrite of everything assuming one identity store, one billing ledger and one analytics warehouse. It is also why the managed-service fallback is not like-for-like: **neither ClickHouse Cloud nor Confluent offers an African region**, so buying managed analytics is a decision to abandon D4 outright.

**How long the lead is.** 3–5 years against any incumbent, because the constraint is architecture, not investment. NICE has proven it will build in-country when a market justifies it — and has chosen exactly one African country.

**What would erode it.** Regulatory liberalisation would remove the legal driver but not the latency driver, which is independent and equally strong. Or a hyperscaler shipping a sovereign single-country stack incumbents can rent. The constraint on our own side is absolute: **a jurisdiction with hard localisation gets a full cell or gets no service.** No partial compliance, not negotiable at sales' request.

### 2.7.4 Owning the channel layer

**What it is.** `gw-channel` normalises every inbound and outbound digital channel to one canonical message envelope, and hosts channel connectors through a published Connector SDK. We own the queue, the envelope, the retry semantics, the delivery guarantees and the policy guards.

**Why it is hard to copy.** Not technically hard — *strategically* hard, because renting is faster and every competitor under funding pressure rents. The closest observable competitor rents its entire omnichannel ingestion from Zendesk Sunshine Conversations, per its own subprocessor page, capping its channel coverage, pinning that component's residency to the USA and Canada, and surrendering a permanent slice of gross margin. Unwinding that later means rebuilding the core of the product while serving customers on it.

**How long the lead is.** Permanent in effect, being a structural property rather than a feature. It is what makes USSD a first-class channel at `concurrency_cost` 1.0 (a network-enforced 60–180 second session cannot be handled at fractional cost), makes the WhatsApp gambling policy guard enforceable in our own code, and makes per-jurisdiction message residency possible at all.

**What would erode it.** Nothing external. It erodes only if we relent under delivery pressure and rent a channel to hit a date. That is the risk this section exists to name.

### 2.7.5 Compliance as a shipped feature rather than a promise

**What it is.** DTMF masking and channel separation moving the buyer from **PCI SAQ D (329 controls) to SAQ A (22 controls)**. PAN/PII detection and redaction **pre-persistence on every derived artefact** — recording, transcript, summary, QA sample, embedding — because a spoken PAN in a transcript is stored cardholder data exactly as in audio. A per-tenant, per-jurisdiction, per-data-class retention matrix enforced by the storage layer. Breach-clock automation parameterised per country (**Zimbabwe 24h, Rwanda 48h→72h, Nigeria and Egypt 72h, Uganda "immediately", POPIA "as soon as reasonably possible"**). SCC pack, TIA generator and data-flow map as generated documents, because **no African country has EU adequacy** and this is the most common blocker in an EU brand's review of an African supplier. An unavoidable AI-disclosure primitive with an immutable ledger, and watermarked TTS with a verification endpoint, for Art. 50. Responsible-gambling markers-of-harm detection across the MGA Art. 17A list, automated marketing and bonus suppression on strong indicators, self-exclusion propagated to every channel the AI touches, and a two-year immutable interaction audit trail.

**Why it is hard to copy.** Two reasons. It must be *inside* the pipeline: `svc-guardrail` **fails closed**, blocking AI response generation and escalating to a human rather than passing traffic through — an architectural stance most vendors will not take because it trades availability for correctness. And agent-triggered pause-and-resume, the industry norm, does not work: agent compliance runs **80–95%**, so **5–20% of recordings still contain card data**, which is exactly what auditors now attack. Replacing it means owning the media path.

**How long the lead is.** 12–24 months. Commercially the most *defensible* differentiator despite not being the most durable technically, because it is the one buyers pay a premium for immediately. Per D7 the margin is here, not in the base platform.

**What would erode it.** Incumbents already have PCI descoping and are adding Art. 50 disclosure; this is table stakes in Europe within two years. What does not commoditise quickly is the **per-African-jurisdiction** content: Rwandan registration certificates, Egyptian PDPC licences under an October 2026 deadline, Zimbabwean POTRAZ licensing, Kenyan ODPC registration (where **gaming and betting is mandatory regardless of turnover or headcount**), Ghanaian DPC renewal with gap analysis, CNDP prior authorisation in Morocco. That is a compliance-operations library, and libraries are slow to copy.

### 2.7.6 BPO multi-level tenancy

**What it is.** Two isolation levels on every domain row — `tenant_id` **and** `organization_id` — enforced by Postgres row-level security on both keys, with the connection middleware setting a tenant identifier and an **organisation set**, because a BPO supervisor legitimately spans several end-clients while an end-client's own user must see exactly one. Per-organisation reporting, branding, SLA definitions, ticket schemas, retention policy, residency and billing pass-through. Full white-label at the BPO tier, realm-per-organisation SSO, and unlimited organisations.

**Why it is hard to copy.** §0.6 states it plainly: non-negotiable and **cannot be retrofitted**. Adding a second isolation key to every table in a live platform, plus RLS predicates on both, plus a set-valued organisation context surviving transaction-mode pooling, is a migration nobody undertakes voluntarily. Incumbents address the BPO by selling it several tenants and letting it reconcile the reporting itself.

**How long the lead is.** Effectively permanent against anyone in market with a single-key schema. Value is concentrated: Part XXI's 2,000-seat BPO archetype is the largest single-logo gross profit in the model (~$1.21m/year).

**What would erode it.** Nothing architectural. The risk is commercial concentration — one BPO becoming too large a share of revenue — mitigated by a portfolio target, not a product change.

### 2.7.7 Published pricing and published SLAs

**What it is.** Every SKU on the website with its unit, its rate and its inclusions. Per-seat tiers at **$19/$29/$45** and a **$16–24** BPO band. Verified Resolutions at **$0.15 digital / $0.35 voice** with volume tiers to $0.06/$0.22, and **Contained Resolutions and Assisted Escalations free forever at every tier**. Telephony at a published multiple on a published per-route card, not a blended rate. Local-currency price lists in **ZAR, KES, NGN, EGP, MAD, GHS**. Availability and per-country TTFAB SLOs published — with the honest carve-out that a latency SLO is committed **only where a cell or a media-and-inference satellite exists**, which at MVP means `eu-1` and `za-1`, with Nigeria and Kenya at V1.

**Why it is hard to copy.** It is culturally, not technically, hard. Of the enterprise field, **only Crescendo ($2.99), Intercom ($0.99), HubSpot ($0.45 effective) and Lorikeet ($0.80–1.50)** publish an outcome rate at all. 8x8, Bright Pattern, Cisco, Sprinklr, Verint, Sinch and Puzzel publish no seat price. Azure publishes no speech price. An incumbent cannot match a published price without repricing every negotiated enterprise contract it holds — publishing is an act a market leader is structurally unable to copy. And for a buyer with no procurement muscle, a published rate is a trust artefact before it is a price.

**How long the lead is.** Until we stop. It is also the discipline that keeps the rest of the model honest, because a published price forces the unit cost to be real (§0.2.8).

**What would erode it.** Our own discretion. Every unpublished exception, every "contact sales", every negotiated rate that contradicts the list erodes it directly. The complementary rule from Part XXI applies: **never discount to a $0 platform fee on a seat SKU** — grant a stated number of free seats with a stated expiry instead, so the list price survives the negotiation.

### 2.7.8 The ranking, and what it is ranked on

| Rank | Differentiator | Durability | Time to copy | Sells the first deal? |
|---|---|---|---|---|
| 1 | Jurisdiction cells | Architectural | 3–5 yrs | Only to regulated enterprise |
| 2 | BPO multi-level tenancy | Architectural, un-retrofittable | Permanent in-market | To BPOs, decisively |
| 3 | Channel ownership | Structural | Permanent unless we relent | No — invisible to the buyer |
| 4 | Carrier abstraction | Relational + regulatory | 18–30 mo | Yes, on voice economics |
| 5 | African language capability | Data + programme | 24–36 mo (6–18 vs specialists) | Yes, emotionally and operationally |
| 6 | Compliance as shipped features | Content library | 12–24 mo | **Yes — fastest to a signature** |
| 7 | Published pricing and SLAs | Cultural | Until we stop | Yes, as a trust artefact |

Note the tension the table exposes: **the most durable differentiators are the least visible in a demo, and the most saleable are the least durable.** The commercial sequence therefore leads with compliance and price, lands the account, and depends on cells, tenancy and channel ownership to keep it.

---

## 2.8 Target customer segments

### 2.8.1 The segments

| Segment | ICP | Buying centre | Trigger | Primary objection | Wedge SKU |
|---|---|---|---|---|---|
| **African BPO / outsourcer** | 500–5,000 seats, 2+ countries, 3+ end-clients, UK/EU/US-facing | COO or Group CTO; compliance lead gatekeeps EU-facing accounts | An end-client vendor review demands SCCs and a TIA; an RFP sets containment targets; an incumbent renewal lands | "Our end-clients mandate the platform" — true for 30–60% of seats, never all | **BPO seat-band ($16–24) + multi-jurisdiction Compliance Pack**, landed on the end-clients that do not mandate |
| **Bank / fintech** | 100–1,000 seats, tier-1 or challenger, regulated card and payment flows | CX head sponsors; CISO and compliance hold the veto; formal procurement | A PCI audit finding; card data found in recordings; a complaint-handling requirement; a fraud spike | "You are not certified, not known, too small for our third-party risk process" | **PCI descoping** — masking and channel separation on the payment queue alone, priced as seats for that queue plus a Compliance Pack. SAQ D (329) → SAQ A (22) |
| **Telco** | 500–5,000 seats, high USSD and prepaid volume, multilingual | Customer Operations director; committee sourcing; entrenched incumbents | Cost-per-contact pressure; a churn programme; a national-language obligation; USSD queue collapse | "We have a global framework agreement" | **AI Agent digital on USSD and WhatsApp** for balance, bundle and top-up intents — highest volume, lowest risk, and USSD is a first-class channel here and an afterthought elsewhere |
| **Insurer** | 50–500 seats, claims and policy servicing, long-running document-heavy cases | Head of Operations or Claims; IT is a partner, not a blocker | A regulator complaint-handling requirement; a claims-cycle programme; broker-channel expansion | "Our claims process is unique and your ticketing will not fit" | **Ticketing Pro + Workflow** — custom claim schemas, approval chains, linked-case hierarchies and SLA matrices as configuration, built on their own claim type in one working session |
| **iGaming operator** | 5–200 agents, 24×7, MGA/UKGC/Curaçao/local licensing, high contact intensity | Head of CS or COO; fast, founder-adjacent, card-payable | An RG interaction licence condition; a self-exclusion incident; a support-cost spike | "Everything must be instant and 24×7, and volumes spike unpredictably" | **AI Agent digital, self-serve, card-payable at 23:00**, with the RG signal engine and self-exclusion propagation included. Kenya treats gaming and betting as mandatory ODPC registration regardless of size |
| **Government / utility** | 100–2,000 seats, citizen contact, multilingual mandate, in-country hosting | Programme office, tender-driven, slow | A digital-services mandate; a localisation instrument; a service charter | Procurement cycle length and local-content rules | **Dedicated cell / data residency**, tendered — the only segment where residency is the *entry*, not the expansion |
| **Western mid-market** (later) | 50–500 seats, EU/UK, cost-pressured, often already offshoring to Africa | Head of Support; buys on price and speed | An incumbent price increase; an offshore partner already running AKILI | "Why would we buy an African platform?" | **Published price plus Art. 50 compliance out of the box** — the disclosure ledger, watermarked TTS and verification endpoint their incumbent is still roadmapping |

### 2.8.2 Which is first, and why

**iGaming and digital-first mid-market are first for revenue; the BPO is first for strategy. Both are pursued from month one, deliberately.**

iGaming and digital-first mid-market lead commercially for four reasons: the decision sits with one or two people, it is card-payable without procurement, the volume is high and digital-dominant (so it lands entirely in T1/T2 effective-text territory where the AI genuinely works), and the value is legible from the Resolution Ledger in fourteen days. It also exercises the whole differentiated stack at once — channel ownership, language routing, guardrails, disclosure, RG signal detection, the ledger — making it the best available source of product evidence.

The BPO leads strategically because it is the only segment where one signature delivers multi-country, multi-jurisdiction, multi-organisation scale, and because the buyers are already spending. A BPO also solves the language programme's hardest input — consented, de-identified audio at volume — which no other segment can supply. And multi-level tenancy cannot be retrofitted (§0.6): if BPOs are ever to be customers, the schema must be right on day one whether or not one has signed.

Banks are third — not less valuable, but a 6–12 month cycle through a narrow entry point. The PCI descoping wedge lands us inside the CDE boundary with a compliance sponsor, the hardest door in the market to open and the best one to be inside, but it must be worked rather than closing itself. Government is last on the African list despite the residency SKU fitting it perfectly, because tender cycles consume a bootstrapped company's attention at exactly the wrong moment.

---

## 2.9 The global path

### 2.9.1 The constraints, and what each one forces

The argument is not that African constraints are character-building. It is that each one forces a specific engineering decision which, once made, is worth money in every market.

| Constraint | What it forces | Why that is globally valuable |
|---|---|---|
| **Unreliable connectivity** | Widget **< 60 KB gzip**, loading on a 3G Lagos connection. Delivery retried to 24 hours with zero loss. Session resumption assumed, not exceptional. Agent state survives a reconnect. | The same requirement as a rural Indian consumer, a Brazilian mobile user, a London commuter on a train. Every vendor claims mobile-first; almost none tests packet loss as a normal condition. |
| **Low-specification hardware** | Browser baseline Chrome/Edge 111+, plus an **Environment Readiness Check** shipped as a pre-sales and onboarding tool reporting browser, RAM, resolution, audio devices and network quality. Tauri deferred to V2 so the browser path stays first-class. | Every large BPO has an install base its vendor pretends does not exist. Finding an unsupported fleet at onboarding is recoverable; finding it after go-live is not — and no incumbent ships the tool that finds out. |
| **Multilingual, low-resource** | The per-modality tier registry, the rule that AI must not attempt T4, and a self-hosted tier for languages nobody sells. | Applies unchanged to Bahasa variants, Tagalog, Cebuano, Quechua, Amazigh, Sinhala, Nepali. **The registry, not the languages, is the exportable asset** — the only mechanism that makes "we do not reliably support this language on this channel" a machine-readable runtime fact rather than a sales conversation. |
| **Cost-sensitive** | Per-service unit-cost budgets with numbers attached; ClickHouse instead of a warehouse; self-hosted Whisper at $0.0004/min; R2 for zero-egress playback; self-hosting the data plane for **$14,000–19,000/month** saved at 100 customers. | A structurally lower cost base is a weapon in *every* market: we can enter Western mid-market at a price profitable for us and unprofitable for an incumbent to match — exactly how the incumbents entered against on-premise vendors. |
| **Heavily regulated, fragmented** | The jurisdiction cell, per-tenant per-jurisdiction model allow-lists, the per-data-class retention matrix, breach clocks as code rather than runbooks. | Global travel is toward more localisation, not less: EU sovereign cloud, India, Indonesia, Vietnam, Saudi Arabia, Brazil. A platform whose unit of deployment is a single jurisdiction enters those markets with a OpenTofu run; one whose unit is a global control plane enters with a rewrite. **The strongest global argument here.** |
| **Latency-hostile geography** | Media and inference in-region; the satellite pattern (SBC, SFU/SIP media, GPU-backed `svc-speech`, `gw-llm` egress, no data at rest) at **~20–30% of a full cell's cost**; a published per-country TTFAB SLO. | Most vendors solve latency by ignoring it — median P50 **1.4–1.7 s** against a 300–800 ms window. Publishing a per-country TTFAB SLO and adding footprint for ~$1,200/month is a globally deployable answer to the one voice-AI complaint every buyer has. |

### 2.9.2 Why this produces a global product rather than a provincial one

**The constraints are a superset, not a subset.** A platform that works on 3G, on old hardware, in eleven languages, under three localisation regimes, at $0.03 per voice minute, with sub-800 ms TTFAB from Lagos, trivially works in London on fibre with a new laptop in English. The reverse is false, and the reverse is the entire installed base of Western CCaaS.

**The differentiators are mechanisms, not content.** The Speech Router is not "African languages" — it is multi-vendor speech routing with a self-hosted tier for uncovered locales, and its next twenty languages are Southeast Asian. The Carrier Abstraction Layer is not "African carriers" — it is per-country least-cost termination with regulatory document tracking, and Brazil, Indonesia and India have identical structure. The cell model is not "Rwanda" — it is single-jurisdiction deployment. In each case the African instance is the first customer of a general mechanism.

**Provinciality is a choice we can refuse.** A platform becomes provincial when its differentiators are content-specific (a Swahili model, a Kenyan carrier) rather than mechanism-specific. The test applied to every design decision is mechanism-or-content, and content is required to live in configuration (§0.2.1): vertical packs, language registries, jurisdiction policies, carrier adapters and retention matrices are all **data**. That keeps the platform general while the go-to-market stays regional.

The honest counter-argument: **brand and trust do not transfer as cleanly as architecture.** A Western buyer's first question is "why would we buy an African platform?", and the answer must be a published price, an Art. 50 pack their incumbent has not shipped, a per-country latency SLO, and a reference from their own offshore partner. Hence Western mid-market is last in §2.8, and the intended route is a BPO already running AKILI recommending it upstream — not a direct sales motion.

---

## 2.10 Success definition

Falsifiable targets. Each has a stated failure condition, because a target that cannot fail is not a target.

### 2.10.1 At 12 months

| Dimension | Success | Fails if |
|---|---|---|
| **Product** | MVP live in `eu-1` and `za-1`: omnichannel ingestion (web chat, WhatsApp, email, SMS, inbound voice), AI text agent, ACD, agent desktop, ticketing with SLA, knowledge, admin, audit, billing with the Resolution Ledger. Every §0.13 criterion met on every shipped service. | Any service ships without RLS isolation tests, an SLO, a runbook or its event contract. |
| **Customers** | **12–20 paying tenants**, ≥3 in a second country, ≥1 BPO with ≥2 organisations configured, ≥1 iGaming operator acquired fully self-serve with no pre-sale human contact. | Fewer than 8 paying tenants, all in one country, or zero self-serve acquisitions — the last means the wedge does not work. |
| **Commercial** | **$25k–$45k MRR**. Price list live in USD, ZAR, KES, NGN. ≥3 Compliance Packs and ≥1 Language Pack sold. Zero unpublished exceptions. | Median discount above 15%, or any bespoke unpublished rate. |
| **Technical** | TTFAB **p50 < 800 ms, p95 < 1,500 ms** in `eu-1` and `za-1`, published and monitored. Digital resolution unit cost **≤ $0.025**. Zero cross-tenant incidents. Zero `gw-llm` jurisdiction violations. | Any cross-tenant read, any jurisdiction violation, or p95 TTFAB above 1,500 ms where we published the SLO. |
| **Language** | Accented-English STT (`en-NG`/`en-KE`/`en-ZA`/`en-GH`) in the base platform. Tier registry enforced, with T4 provably blocking AI resolution attempts. First **100 hours** of consented, de-identified audio under a signed BPO data agreement. | No signed data agreement — the leading indicator for the whole language programme; a 12-month miss is a 30-month delay. |
| **Carrier** | At least one signed local interconnect or aggregator agreement in **Kenya or Nigeria**. | Nothing signed by month 9 — the pre-declared trigger for mandatory BYOC in those markets, selling digital AI plus agent assist until interconnect lands. |

### 2.10.2 At 24 months

| Dimension | Success | Fails if |
|---|---|---|
| **Product** | V1 complete: AI voice agent in production, `svc-campaign` outbound with dialler modes and consent gating, WFM with Erlang C + Erlang A, QA with AI scoring, agent assist, Temporal replacing the dual MVP queues, Typesense search, `ke-1` and `ng-1` satellites live with published per-country TTFAB. | AI voice in production in any T4-effective-voice language, or a published latency SLO in a jurisdiction with no footprint. |
| **Customers** | **60–100 paying tenants** across ≥6 countries. **2+ BPO tenants above 500 seats.** ≥1 dedicated cell in production. Gross logo retention **> 90%**; NRR **> 115%** on cohorts older than 12 months. | NRR below 100% — the nine-step expansion path would be theory. |
| **Commercial** | **$180k–$300k MRR.** Blended gross margin **> 60%**. Compliance Pack attach **> 40%** above 50 seats. Ledger disputes **< 2%** of billed resolutions, median resolution inside the published SLA. | Compliance Pack attach below 25% — D7 falsified, and the margin thesis with it. |
| **Technical** | Voice resolution unit cost **≤ $0.133**. Local interconnect carrying **> 60%** of African voice minutes. 99.95% V1 availability commitment met. Error-budget policy enforced — at least one documented deployment freeze. | No deployment freeze ever triggered, meaning the error-budget policy is decorative. |
| **Language** | **Five languages converted from T4 voice to T2** by self-hosted synthesis — Swahili, isiZulu, Amharic, Somali, isiXhosa, each already T1/T2 in recognition and blocked solely by TTS. **400+ hours** of consented audio. Self-hosted STT beating the commercial baseline on ≥3 Nigerian languages. | Fewer than three languages converted. |
| **Organisation** | One SRE-capable engineer in post since Sprint F1 (the ADR-001 precondition). Team ≤ 18. | No SRE hire — per ADR-001 a decision to abandon D4, hard-localisation cells and the residency revenue line, not merely to accept a higher run rate. |

### 2.10.3 At 36 months

| Dimension | Success | Fails if |
|---|---|---|
| **Product** | V2 complete: Qdrant, Tauri desktop, React Native supervisor, portal at scale, full campaign suite, migration tooling proven on ≥5 incumbent migrations, business continuity console. At least one **hard-localisation cell** (Rwanda, Zambia or Ethiopia) in production. | Zero hard-localisation cells — D4 unproven after three years of building for it. |
| **Customers** | **250–400 paying tenants**, ≥10 countries, ≥5 BPO tenants, ≥3 dedicated cells. **25,000+ named seats**, **10m+ verified resolutions/year**. First 5 Western mid-market customers, ≥2 referred by an African BPO already running AKILI. | Zero Western customers — the global path would be an assertion, not a result. |
| **Commercial** | **$900k–$1.5m MRR** ($11m–$18m ARR). Gross margin **> 68%**. Default alive without external capital. Language Pack past programme breakeven (~24–28 tenant-language subscriptions) and margin-positive. | Not default alive, or the Language Pack still negative-margin — the latter means re-scoping the language investment, not expanding it. |
| **Market position** | Named in ≥3 African BPO RFP shortlists we did not initiate. Incumbent displaced in ≥5 competitive accounts. Recognised as the alternative to NICE outside South Africa. | Never shortlisted unprompted — we are selling, not being bought. |
| **Technical** | Per-country TTFAB SLO published and met in **≥5 countries**. 99.99% voice availability delivered where contracted. Zero regulatory findings on residency, disclosure or PCI scope across all cells. | Any residency or AI-disclosure finding. For a business whose central claim is compliance-as-a-feature, one finding costs more than a year of sales. |

### 2.10.4 The single number, and the single thing that would make us wrong

If one metric had to stand for all of the above: **verified resolutions delivered per month at or under budgeted unit cost, in a jurisdiction where we published the latency SLO and met it.** That number cannot be reached without the channel layer, the router, the language tiers, the carrier layer, the cell, the guardrails, the ledger and the governance loop all working simultaneously — which is precisely why it is the right number.

And the thing that would make the whole thesis wrong: **a frontier lab shipping high-quality, cheap, commodity speech recognition and synthesis for forty African languages, together with a hyperscaler shipping sovereign single-country stacks that incumbents can rent.** Both together would collapse differentiators 1 and 3 inside eighteen months. If that happens, what remains is the carrier layer, the BPO tenancy model, the compliance library and the price — a real business, but a smaller one. We should watch for it explicitly rather than discover it, and the quarterly automated capability probe in `svc-aiops` (§0.9) is the early-warning instrument.

---
