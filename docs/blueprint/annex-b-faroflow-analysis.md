# ANNEX B — FAROFLOW ANALYSIS

**Research conducted:** 20 August 2026
**Method:** public sources only — marketing site, legal document set, app-store listings, domain registration records, trade press, company directories, and competitor comparison articles. No proprietary code, no private documents, no non-public information.
**Epistemic discipline:** this annex separates what is **directly observable**, what is **reasonable inference**, and what **cannot be verified**. Inferences are labelled with a confidence level and the evidence they rest on. Nothing here claims knowledge of Faroflow's private architecture, and nothing here should be read as such.

---

## B.1 Why analyse Faroflow at all

Faroflow is the closest observable analogue to part of what we intend to build: an AI-agent platform for customer conversations, sold to a regulated vertical, in a market adjacent to ours. It is worth studying not because it is a threat — on the public evidence it is very early and has no discoverable customers — but because **its subprocessor disclosure is the single most architecturally revealing public document available for any competitor in this space**, and it lets us reason concretely about a set of build-versus-rent decisions we are also facing.

The useful output of this exercise is not a competitive teardown. It is three things:

1. A **confirmation, from an independent party's revealed preferences**, of which subsystems a small AI-CX team chooses to rent.
2. A set of **specific architectural constraints those rentals impose**, which we can then decide to accept or reject deliberately rather than by default.
3. A **legal-pack gap analysis** that tells us what a vertical-specialist competitor has not yet done, and therefore where a differentiator is cheap.

We should also be honest about the limits: Faroflow's product has never been publicly described. Its marketing site is a client-rendered single-page application whose non-legal routes return only a JavaScript shell, so no product page, pricing page, feature list, documentation site or customer logo is retrievable. **We are reasoning from a legal pack, an app-store listing and a domain record.** That is enough for a genuine architectural inference and not nearly enough for a product comparison. Any conclusion drawn beyond that is speculation and is marked as such.

---

## B.2 What is directly observable

### B.2.1 Corporate structure

| Fact | Source |
|---|---|
| **Faroflow AI Ltd.**, incorporated in Israel, company registration **517343885**. Owns the IP and is the counterparty on the Customer Terms and API Terms. Governing law Israel; disputes in Tel Aviv-Jaffa. | Customer Terms of Use; API Terms of Use |
| **Farodale LTD**, Gibraltar, company no. **124250**, Finsbury House, 32 Line Wall Road, Gibraltar GX11 1AA. Named as the privacy-policy controller and holds the mobile app's copyright. | Privacy Policy; App Store listing |
| Domain `faroflow.com` registered **15 July 2025**, last changed 12 June 2026, expiry 2029, registrar GoDaddy. | Verisign RDAP |
| Sole published contact channel: `info@faroflow.com`. No DPO named. No support URL. | Privacy Policy; App Store listing |

### B.2.2 The subprocessor list — the load-bearing document

Faroflow's public subprocessor page, updated 1 August 2026, names exactly five third parties:

| Vendor | Stated purpose | Stated location |
|---|---|---|
| **Amazon AWS** | Hosting | USA, Canada, Europe |
| **Anthropic** | Artificial intelligence models | USA |
| **OpenAI** | Artificial intelligence models | USA |
| **LangChain** | Logging | USA, Europe |
| **Zendesk (Sunshine Conversations)** | **External Messaging Consolidation** | USA, Canada |

Categories conspicuously **absent**: no telephony or CPaaS vendor, no speech-to-text vendor, no text-to-speech vendor, no realtime voice platform, no vector database, no search provider, no dedicated analytics vendor, no payment processor, no fine-tuning or model-hosting vendor.

### B.2.3 Commercial model

| Fact | Source |
|---|---|
| Billing unit is **"Automated Resolutions"**, "counted and billed as per your Order Form". The term is **never defined** anywhere in the legal pack. | Customer Terms |
| Standard **12-month committed term**, auto-renewing, 30 days' notice for non-renewal. Invoices net 30. Order-Form-based pricing. | Customer Terms |
| **No published rate.** No pricing page is retrievable. | — |
| Liability capped at **fees paid in the preceding six months**. | Customer Terms |
| **No SLA anywhere in the legal pack.** No uptime commitment, no support response times, no service credits. | Customer Terms; Service-Specific Terms |

### B.2.4 Scope restrictions written into the terms

These are the most technically informative clauses in the pack, because a vendor only prohibits what its architecture cannot safely handle:

| Restriction | Source |
|---|---|
| Special categories of personal data **prohibited**. | Customer Terms; DPA |
| **Payment card data prohibited.** | Customer Terms; DPA |
| **Media uploads prohibited.** | Customer Terms |
| Privacy policy states they do **not** collect uploaded media, or detailed device/browser/IP logs. | Privacy Policy |
| DPA data categories: "**Text interactions** and business contact details; no biometric, payment card, or health data". | DPA |
| Security described only as "appropriate technical and organizational measures". **No encryption specifics, no named controls, no certifications — no SOC 2 or ISO 27001 claim appears anywhere on the site.** Breach notification is "without undue delay" with no deadline. | DPA |

### B.2.5 The API

| Fact | Source |
|---|---|
| A first-party platform API exists and was changing week-to-week: the admin app's v1.1 release note (17 November 2025) reads "**Updated with changes to the latest platform API**". | App Store listing |
| Auth described as "valid API credentials (**keys, tokens, or OAuth**)" — three possibilities, none mandated. | API Terms |
| Rate limits asserted to exist; **no numbers published**. Client guidance: exponential backoff. | API Terms |
| Versioning: "We may update or modify the APIs at any time… We will try to avoid breaking changes but cannot guarantee full backward compatibility." **No version scheme, no deprecation window.** | API Terms |
| **No named endpoints, no base URL, no SDK languages, no webhook mechanism, no OpenAPI reference, no sandbox** anywhere in the document, and no documentation site exists (`docs.faroflow.com` does not resolve). | API Terms |

### B.2.6 The mobile app

"**Faroflow AI Admin**" — an admin dashboard app, published under an **individual Apple developer account** rather than a company account, copyright "© Farodale LTD". v1.0 released 13 November 2025, v1.1 on 17 November 2025, **no updates since**. No ratings. Builds target iPhone, iPad, Mac and Apple Vision — the signature of an unmodified cross-platform build with default platform targets rather than deliberate visionOS support. The same developer account ships an unrelated personal utility app.

### B.2.7 The public footprint, in full

This is worth stating plainly because it bounds every other conclusion. Faroflow's entire discoverable public presence is: one meta description, seven static legal HTML files, and one unmaintained admin app. There is **no** retrievable product page, pricing page, documentation, blog, careers page, case study, named customer, claimed metric, supported-language count, integration list, press coverage in any iGaming trade outlet (SBC News, iGaming Business, Gambling Insider, Yogonet, CasinoBeats, NEXT.io all checked), B2B supplier-directory listing, Crunchbase profile, PitchBook profile, Tracxn profile, or job posting. Faroflow is absent from all three independent competitor-landscape articles reviewed.

---

## B.3 Reasonable inference

Each labelled with confidence and the evidence it rests on. These are our readings, not Faroflow's statements.

### B.3.1 The architecture, read off the subprocessor list — **moderate-high confidence**

The subprocessor list is the only architecture-bearing public document, and it supports a specific reading:

| Inference | Evidence | Confidence |
|---|---|---|
| **Zendesk Sunshine Conversations is the omnichannel ingestion layer.** Channels — web chat, WhatsApp, Facebook, Instagram, Apple and Google business messaging — arrive through Sunshine rather than through first-party connectors. | Sunshine's stated purpose is literally "External Messaging Consolidation"; no other channel vendor appears; the product is a conversational agent and must receive conversations from somewhere. | High |
| **Text-only. No voice channel.** | No telephony, CPaaS, SIP, STT, TTS or realtime-voice vendor appears anywhere in the list; the DPA describes the data as "text interactions"; media uploads are contractually prohibited. Voice cannot be delivered without at least one of these. | High |
| **Dual-model routing across Anthropic and OpenAI, with no proprietary model and no fine-tuning.** | Both named as "artificial intelligence models"; no model-hosting, GPU, fine-tuning or training vendor appears. | High |
| **LangChain/LangGraph orchestration with LangSmith tracing.** | LangChain named for "Logging" — LangSmith is LangChain's observability product and is used almost exclusively with LangChain-family orchestration. | Moderate |
| **Retrieval implemented inside AWS** (pgvector, OpenSearch or Bedrock Knowledge Bases) rather than via a third-party vector database. | No vector-database or search vendor appears, yet a knowledge-grounded support agent requires retrieval. | Moderate |
| **No dedicated analytics vendor**, so reporting is built on the AWS data stack. | No analytics or BI vendor appears. | Moderate |
| **Cannot handle KYC document review** — a core iGaming support workload. | Media uploads prohibited in the terms *and* stated as not collected in the privacy policy; DPA data categories exclude biometric data. | Moderate-high |
| **Deliberately descoped from PCI.** | Payment card data contractually prohibited. This is a sensible small-company choice, not an oversight. | High |

### B.3.2 Stage of company — **high confidence**

Domain registered July 2025; admin app shipped November 2025 and untouched for nine months; the entire legal pack dated 1 August 2026 in what looks like a single bulk drafting event; no press, no directory listing, no funding record, no job posting, no customer, no metric, and no Open Graph tags — meaning nobody has yet needed the site to preview well when shared. This is a pre-launch or very-early-stage operation, not an established vendor.

### B.3.3 Assurance posture — **high confidence**

No SOC 2, no ISO 27001, no security page, no named technical or organisational measures, no encryption detail, no breach deadline, no SLA, no uptime figure, liability capped at six months of fees, and an `info@` mailbox as the sole contact. This is consistent with selling to small and mid-sized operators, and inconsistent with passing a tier-1 regulated buyer's vendor review.

### B.3.4 The vertical-compliance gap — **high confidence on the fact, our interpretation on the significance**

Faroflow positions exclusively at iGaming. Its Acceptable Use Policy and Service-Specific Terms contain **no responsible-gambling clause, no self-exclusion handling, no KYC or AML provision, and no mandatory-human-escalation requirement**. By contrast, a direct competitor (Tugi Tark) makes responsible-gaming escalation "a platform-level requirement, not a configurable option" and says so publicly.

For a vendor whose only market is one where an AI agent up-selling a self-excluded player is a licence-threatening event, the absence of any such clause is the single most exposed point in the public record.

---

## B.4 What cannot be verified

Recorded explicitly so that no reader mistakes absence of evidence for evidence of absence:

- **The entire product.** No feature list, module name, supported-language count, integration list, claimed automation or containment rate, customer logo, or pricing tier is retrievable. Whatever Faroflow's product actually is, it has never been publicly described.
- Whether a LinkedIn company page exists (robots-blocked).
- Any API endpoint, SDK language or webhook mechanism.
- Headcount, funding, investors, or founding-team composition.
- Israeli registry detail for company 517343885.
- Whether either entity holds any gambling-adjacent supplier licence.
- Whether the individual named on the App Store developer account is the person of the same name associated with two other AI ventures. The name is uncommon and the circumstantial fit is close, but **no public source connects that person to Faroflow**, and we treat the identification as unconfirmed. It is not material to any architectural conclusion.

---

## B.5 Ideas worth adopting

Studied honestly, three of Faroflow's revealed choices are correct and we adopt them.

| Idea | Why it is right | How we implement it |
|---|---|---|
| **Outcome-based billing on an "Automated Resolution" unit.** | It aligns price with delivered value, is intelligible to a buyer, and is where the whole market is converging — Zendesk, Intercom Fin at $0.99, HubSpot Breeze at an effective $0.45, Crescendo at $2.99, Lorikeet at $0.80–1.50. Faroflow adopting the same primitive is a third-party confirmation of the trend. | Adopted, with two material improvements: our unit is **defined** (Part 0 §0.14, three-way Verified / Contained / Assisted split, with only Verified billed), and the **Resolution Ledger is a first-class auditable, exportable, disputable domain object** (Part XXI). See §B.6 for why the definitional gap matters. |
| **Multi-provider model strategy from day one.** | Two frontier providers is the correct hedge against outage, price change, policy change and deprecation. The observed Amazon Nova Sonic deprecation shows why. | Adopted and extended: `gw-llm` routes across Anthropic, OpenAI, Google and cheap/open tiers with fallback chains, per-tenant budgets and jurisdiction-pinned allow-lists (Part V). |
| **Deliberate contractual descoping of card data and special-category data.** | Refusing PCI and special-category scope is a legitimate and disciplined way for a small team to avoid a 329-control audit burden. Faroflow chose the cheap correct answer. | **Partially adopted, and deliberately diverged.** We accept the logic but reject the outcome: card data arriving by voice is unavoidable in a contact centre, so instead of prohibiting it we descope *architecturally* — DTMF masking with comfort tones, channel separation, event-driven pause/resume — targeting SAQ A's 22 controls rather than SAQ D's 329 (Part XII). Prohibiting card data would exclude us from banking and telco entirely, which is half our ICP. |
| **A published, minimal, honest legal pack early.** | Seven documents including a DPA, an AUP, API terms and a subprocessor page, before there is a public product. Most startups do this two years late and lose an enterprise deal over it. | Adopted, and extended with the things they omitted: a published SLA, named technical and organisational measures, a breach deadline, and a certification roadmap. |

---

## B.6 Ideas to avoid, and what each teaches us

| Observed choice | Why we reject it | What we do instead |
|---|---|---|
| **Renting the entire channel layer** (Sunshine Conversations). | This is the decision with the widest consequences and it is the reason canonical decision **D3** exists. Renting the channel layer caps channel coverage at the vendor's roadmap; caps data residency at the vendor's regions — Sunshine's stated locations are **USA and Canada only**, which is disqualifying for POPIA-conscious buyers and outright impossible for Rwanda, Zambia or Ethiopia; puts per-message economics on someone else's price list; and hands the conversation data — the raw material of every downstream product, from QA to WFM to the language models — to a company that also sells the end product. Zendesk sells an iGaming-and-betting CX vertical of its own. | `gw-channel` with a first-party Connector SDK is a BUILD (Part VII). It is the largest single divergence from the closest observable competitor and the most defensible one. |
| **Text-only, no voice.** | Voice is not a later channel in these markets; it is the dominant one. Ignoring it forfeits the majority of contact-centre volume, the entire telco and banking IVR-replacement opportunity, and — critically — the language moat, since the African language gap is far worse in speech than in text. | Voice is a first-class channel with a carrier abstraction layer, and the speech router is the moat (Parts VI, V). |
| **An undefined billing unit.** | "Automated Resolutions… counted and billed as per your Order Form", with the term defined nowhere and no published rate, on a 12-month commitment. The invoice is therefore uninterrogable by the buyer. For an African or emerging-market buyer with no procurement muscle, that is a reason not to sign. | The unit is defined in the contract, the rate is published, escalations are never billed, a shadow count is exposed by webhook, and disputes have a defined SLA (Part XXI). Making the invoice interrogable is a feature, not a concession. |
| **No SLA, no uptime commitment, no certification, six-month liability cap.** | Enterprise-style commitment (12-month lock-in, net-30, Order Form) without enterprise-style assurance. A buyer is asked to take all the risk. | Published SLOs (Part 0 §0.11), contractual availability commitments by tier, service credits, and a sequenced certification roadmap (Part XII). This is cheap to do and it is a differentiator precisely because almost nobody does it. |
| **LangChain-family orchestration with third-party trace logging.** | Two problems. Framework abstraction churn is a direct threat to deterministic, auditable, regulated workflows with typed tool contracts and step-level provenance — which is our core requirement. And LangSmith puts AI trace data, including customer conversation content, in a third-party US processor, which conflicts directly with D4. | We build `svc-ai-orchestrator` on plain provider SDKs with typed Pydantic tool contracts, and self-host **Langfuse** for AI observability (Part 0 §0.4, Part V). |
| **No vertical-compliance floor in the legal pack.** | Selling only into gambling with no responsible-gambling, self-exclusion, KYC or mandatory-escalation clause is the one gap that could end a customer's licence rather than merely disappoint them. | Vertical compliance packs with **non-configurable floors**: RG markers-of-harm detection, self-exclusion propagation across every channel the AI touches, mandatory human handoff on strong indicators of harm, and a two-year immutable interaction audit trail (Part XII §12.14). |
| **Media uploads prohibited.** | It descopes a real workload — document verification, proof-of-payment, damage photos, claim evidence — which is central to banking, insurance and iGaming KYC alike. | Attachments are first-class, with pre-persistence PII and PAN detection, malware scanning, and retention governed by the jurisdiction matrix (Part XIII). |
| **An unmaintained admin app on a personal developer account.** | Not an architectural issue, but a signal about operational maturity that a procurement reviewer will notice. | Mobile is deliberately deferred to V2 rather than shipped and abandoned. Nothing customer-facing ships without an owner and a maintenance commitment. |

---

## B.7 Where the competitive set actually is

Faroflow is not the benchmark. Two vertical-native competitors are further along and publish more, and they are the more useful comparison.

| Competitor | Public claims | What we learn |
|---|---|---|
| **Tugi Tark** (Tallinn; emerged from stealth 24 June 2025; founded by a former outsourcing-arm CEO) | 80% of player tickets handled by AI; 65–66% lower cost per ticket; trained on 10 million real support tickets; 249+ languages for translation with 21 supported; named modules including an agent workplace and a responsible-gaming module; integrations with Salesforce, Zendesk, Intercom and LiveChat; **RG escalation as a platform-level requirement, not configurable**. | The **10-million-ticket training corpus** is the interesting claim: a domain-data moat, not a model moat. It tells us that in a vertical, proprietary interaction data is the defensible asset — which is exactly the argument for our consented-audio programme for African-language models. Their RG posture is the bar to match. |
| **Cevro AI** | 90% of tickets resolved autonomously; 60–80% resolution; 3× cost reduction; +10% player LTV; CSAT 4.8/5; 50+ geographies and 100+ languages; **names actual customers**; explicit KYC handling and RG guardrails; publishes thought leadership. | Doing publicly what Faroflow has not: named logos, quantified claims, content marketing. Confirms that in this category **published proof beats published capability**. |
| **Horizontal AI-support players moving in** | Lorikeet ($0.80–0.95 text / $1.20–1.50 voice per resolution, deterministic KYC and withdrawal workflows, adversarial pre-launch simulations); Intercom Fin ($0.99); Sierra (~$1.50, $15.8bn valuation, ~$200m ARR); Decagon ($4.5bn, ~$100m annualised); Ada; Salesforce Agentforce; Zendesk AI | These set the **price ceiling** and prove the outcome-pricing consensus. They also prove D6: every one of these rates is at or above the cost of a human agent in Nairobi or Johannesburg, which is why we cannot simply import their pricing. |

**The consolidation vector matters more than any single competitor.** NICE acquired Cognigy for $955m (roughly 15× forward revenue on 2024 revenue of $37m). Genesys, NICE and Salesforce are all absorbing agentic capability. A standalone challenger's realistic outcomes are regional category ownership or acquisition by an incumbent needing African presence — both of which argue for an architecture that is cleanly separable and API-first, which ours is.

---

## B.8 What we should build that nobody in this set has

Synthesising the whole competitive picture, seven differentiators are available and defensible. Ranked by durability rather than demo appeal.

| # | Differentiator | Why nobody in this set has it | Durability |
|---|---|---|---|
| 1 | **Indigenous-language speech synthesis.** Seventeen African languages have no commercial TTS at any price; five are voice-blocked *solely* by that absence despite having good recognition. | It requires data acquisition and model work, not integration. No vendor in this competitive set has any speech capability at all, and no global speech vendor has commercial incentive to build it. | Very high — data and model assets compound |
| 2 | **Jurisdiction cells as a product feature.** Rwanda, Zambia and Ethiopia impose hard in-country requirements; Zambia's extends to *processing*, not just storage. | Faroflow's channel layer alone is USA/Canada-pinned. NICE has taken South Africa only. Genesys has a satellite media region in Cape Town, not a core region. No managed analytics vendor offers an African region at all. | High — a competitor must re-architect, not configure |
| 3 | **Owning the channel layer.** | It is the thing a small team most naturally rents, and Faroflow's subprocessor list shows exactly that choice being made. | High — the switching cost runs the other way |
| 4 | **Carrier abstraction with local termination.** Nigerian mobile termination at a 15.9× spread and Kenyan at 20.4× between CPaaS retail and domestic aggregation. | Every global vendor routes internationally. This is unglamorous commercial and integration work that nobody outside the region is motivated to do. | High — carrier relationships take years |
| 5 | **BPO multi-level tenancy.** Tenant → organisation isolation with per-end-client SLAs, branding, reporting and residency. | No incumbent offers it, and the buyers exist and are funded: one pan-African BPO group is deploying roughly $144m specifically on AI, automation and CX technology across seven countries; another already runs 18,000 agents in 19 countries with conversational AI in production. | Medium-high — copyable but requires a data-model change nobody retrofits cheaply |
| 6 | **Compliance shipped as product, not promise.** AI-disclosure primitive with an immutable ledger, watermarked synthetic audio with a verification endpoint, an SCC template and TIA generator, breach clocks as code, PCI descoping by design, RG and AML floors. | The EU AI Act Art. 50 duty became enforceable on 2 August 2026 with penalties to €15m or 3% of turnover, and no African country holds EU adequacy — yet Faroflow's pack has no AI-disclosure mechanism and no certification, and Tugi Tark's RG module is the only vertical floor visible anywhere. | Medium — high value now, will commoditise |
| 7 | **Published pricing and published SLAs.** | In a market where Sierra, Decagon, Ada, Maven, NICE, Five9, Talkdesk, 8x8, Verint, Sprinklr and Faroflow all hide behind "contact sales", a published rate is a trust artefact — especially for a buyer with no procurement leverage. | Low — trivially copyable, but valuable while it lasts |

Note the uncomfortable pattern in that table, because it should shape sequencing: **the most durable differentiators are the least demonstrable, and the most saleable are the least durable.** The compliance pack and the published price list win the first deals. The language models and the carrier relationships are what make the company hard to displace three years later. Both programmes have to run at once, and the temptation will be to fund only the first.

---

## B.9 Conclusions

1. **Faroflow is not a competitive threat on current evidence.** It has no discoverable product description, customer, metric, funding, press coverage or directory listing, and its only shipped artefact has been unmaintained for nine months. It should be monitored, not chased.
2. **Its subprocessor list is genuinely valuable intelligence**, and it validates decision D3 by negative example: a small AI-CX team's natural instinct is to rent the channel layer, and doing so caps residency, channel roadmap and margin simultaneously. We reject that trade deliberately, having seen its shape.
3. **The billing-unit convergence is real and we should join it** — but with a defined unit, a published rate, free escalations and an interrogable ledger. The gap between Faroflow's approach and ours is not the pricing model; it is whether the buyer can audit the invoice.
4. **Text-only is a strategic error in our market**, not a phased roadmap. Voice is where the volume, the regulation and the language moat all are.
5. **The absence of vertical-compliance floors in a vertical specialist's own legal pack** is the clearest available evidence that compliance-as-product is an underserved axis, and it is cheap for us to lead on.
6. **Nothing in this analysis relies on non-public information**, and nothing in the platform we build should replicate any Faroflow implementation. The architecture in this blueprint was derived from our own requirements, the market research in Annex D, and the constraints of the African market. Faroflow served as a reference point for validating build-versus-rent reasoning — which is the only legitimate use of a competitor's public disclosures.
