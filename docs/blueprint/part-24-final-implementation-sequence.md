# PART XXIV — FINAL IMPLEMENTATION SEQUENCE

**Status:** Actionable closing document. Subordinate to Part 0 v1.3 (binding). Phases, gates and the calendar are Part XVI's; sprint-level acceptance criteria are Part XVII's; gate mechanics are Part XVIII's. Where a sprint code appears below it maps to Part XVI's phase — **D** Discovery (P01), **A** Architecture (P02), **F1–F6** Foundation (P03–P05), and thereafter the phase code itself.
**Roles:** CEO commercial · CTO engineering · PLT platform/SRE · PDE product engineer · AIE AI engineer · VOE voice engineer · CE customer engineer · EXT external.

---

## 24.1 The first ten days

Ten working days. Every item has an owner and an output. **Items 1–7 are long-lead external processes whose defining property is that effort does not shorten them** — they are calendar, not work, and they gate everything in Stage 4. They start on day one or they are late.

| # | Day | Action | Owner | Output |
|---|---|---|---|---|
| **1** | 1 | **Company entity, bank account and business address confirmed in writing.** Africa's Talking KYC, Meta business verification and every DID application require them; nothing else on this list can start without them. | CEO | Entity certificate, bank details, address proof, all filed in one shared folder |
| **2** | 1 | **Apply for Nigerian DIDs.** Business-only. Requires a Certificate of Incorporation, a proof of business address **inside Nigeria** and an executed Letter of Authorisation. Twilio's own Nigerian pages contradict each other — treat this as "apply and hope" and record the reference number. **Lead time 4–10 weeks, uncertain.** | CEO | Application reference + day-0 entry on the long-lead sheet |
| **3** | 1 | **Apply for Kenyan DIDs.** Requires a local address **inside the prefix locality**; PO boxes are refused. **Lead time 3–8 weeks.** In parallel, apply for South African numbers if the beachhead may be SA (2–4 weeks). | CEO | Application references |
| **4** | 1 | **Open Africa's Talking accounts (Kenya and Nigeria), complete KYC, fund the prepaid float.** Setup KES 5,000 + 16% VAT; NGN up to 6,000 + 7.5% VAT. Confirm in writing that Voice is live in the target country — the pricing page lists seven countries, the coverage page lists Voice in only Kenya, Uganda and Nigeria. **2–4 weeks.** | CTO | Live accounts, funded float, written coverage confirmation |
| **5** | 1 | **Open the Azure AI Speech commercial conversation.** Azure is the **sole** vendor with `en-NG`, `en-KE`, `en-ZA` and `en-GH`, and it **publishes no prices anywhere public** — the pricing pages render placeholders and the retail price API is robots-disallowed. This is a procurement exercise, not a signup. Ask explicitly for a written quote against the **2,000 / 10,000 / 50,000-hour commitment tiers**. **4–12 weeks.** | CTO | Named Microsoft contact, opportunity reference, requested quote in writing |
| **6** | 1 | **Open both WhatsApp BSP accounts** — Meta Cloud API direct (default, $0 platform fee) and 360dialog (€49/number, pre-verification, <4 h SLA) — and start business verification and display-name review. Declare the vertical honestly: **no African country is on Meta's permitted Real Money Gambling list.** **2–6 weeks.** | CEO | Two accounts in verification, elapsed-day counters started |
| **7** | 1 | **Order the OVH bare metal:** one RISE-L for development, one RISE-M for staging, one RISE-S for observability and CI. **Lead time 1–3 weeks, occasionally longer**, and it gates every integration test that Part 0 §0.13.2 requires against real Postgres, NATS, Valkey and ClickHouse. | PLT | Order references and expected delivery dates |
| **8** | 1–2 | **File the regulatory registrations that are already running against us.** South Africa: Information Officer registration with the Information Regulator (a live obligation). Kenya: ODPC registration — note that **gaming and betting is a mandatory sector regardless of size**, KES 4,000–40,000, certificates valid 24 months. Nigeria: NDPC controller/processor registration and a DPO meeting GAID 2025 credential criteria. Ghana: DPC registration is **mandatory before any processing**, with 2026 declared a year of enforcement. | CEO | Filed or scheduled, with reference numbers |
| **9** | 2 | **Commission the AKILI trademark clearance search** in South Africa, Kenya, Nigeria and the EU, classes 9 and 42. 6–16 weeks per registry. It gates public launch, not the pilot. | CEO | Counsel instructed |
| **10** | 2 | **Make the SRE offer.** ADR-001 — and therefore D4, the hard-localisation cells and the residency SKU — is explicitly conditional on this person being in post from Sprint F1. This is a **product-scope decision disguised as a hiring problem**, and it is hire number one. | CTO | Signed offer, or three named qualified candidates with dates |
| **11** | 2–3 | **Create the repository and CI.** Single git repository per Part 0 §0.12; pnpm workspaces + Turborepo for TypeScript, `uv` workspaces for Python; GitHub Actions; trunk-based with short-lived branches; Conventional Commits. Nothing else, and specifically no services. | PLT | Green CI on an empty monorepo |
| **12** | 3–5 | **Stand up `packages/contracts` and the codegen pipeline** — OpenAPI 3.1 plus JSON Schema as the single source, generating TypeScript and Python clients, plus the contract-test harness and **the CI check that fails the build on two event types with an identical normalised token multiset**. | PDE | Generated client packages published to the workspace |
| **13** | 3–10 | **Open the design-partner pipeline against the five profiles**, not against opportunistic introductions: pan-African BPO, South African mid-market insurer/lender, Kenyan bank or telco, Nigerian tier-2 bank or fintech, small regulated digital operator. Target **ten qualified conversations to land four partners**. Every conversation asks for two things: a data-access clause and a paid pilot at list. | CEO | Named pipeline with stage and next action per name |
| **14** | 4–10 | **Run the four de-risking spikes**, each of which can invalidate a Part 0 decision: (a) blind accented-English WER bake-off — Azure vs Google Chirp vs Deepgram vs AssemblyAI on ≥ 4 hours of real Nigerian, Kenyan and South African contact-centre audio; (b) 500 real test calls per local route measuring ASR, ACD, MOS and **billed versus quoted** rate; (c) Kamailio + LiveKit SIP hello-world; (d) a **throwaway** Vapi voice prototype, purely to calibrate latency expectations, permitted by §0.4 and deleted at G0. | AIE, CTO, PLT | Four written findings, each with a Part 0 implication stated |
| **15** | 5–10 | **Draft the five core contracts for review:** work item, conversation, message, ticket, event envelope. **CTO review is the serial bottleneck and the highest-leverage hour in the project** — do not delegate it. | PDE → CTO | Reviewed drafts in `packages/contracts` |
| **16** | 8–10 | **Create the long-lead tracking sheet and put it on the wall.** One row per external process, with a reference number and an **elapsed-day counter**. Named triggers: **no Nigerian DID by day 60, no written Azure quote by day 75.** Silence is the failure mode, and "in progress" is what silence calls itself. | CEO | The sheet, reviewed every Monday |
| **17** | 8–10 | **Write and accept ADR-001 (self-hosting) and ADR-002 (dual-queue MVP)**, and open `docs/adr/` with the waiver directory structure. | CTO | Two accepted ADRs |
| **18** | 10 | **Book the two external clocks nobody schedules:** a penetration-test slot (4–6 weeks to a slot, a zero-waiver Pilot Entry criterion) and an initial native-speaker language panel conversation (2–3 weeks per round, a zero-waiver Gate 3 criterion). Booking now costs nothing; booking later blocks a gate. | PLT / CTO | Provisional bookings |

---

## 24.2 The first 90 days

Thirteen weeks: Stage 0 in full and Foundation to roughly its midpoint. Each week states the engineering focus, the external focus, and — where one exists — the decision the week produces evidence for.

| Week | Engineering | External / commercial | Decision or evidence produced |
|---|---|---|---|
| **1** | Repo, CI, contract skeleton begun. Spikes (c) and (d) started. | Items 1–10 above, all in flight. | The long-lead sheet exists with day-0 entries |
| **2** | Codegen producing TS and Python clients. Core contract drafting. Spike (a) audio corpus assembled. | Design-partner outreach; DID applications acknowledged; BSP verification submitted. | Whether real accented-English audio is obtainable at all — if a design partner will not share four hours of audio, the WER spike is running on the wrong data |
| **3** | Spike (a) WER bake-off running. Spike (b) call tests placed. Contract review. | Azure conversation opened; hardware delivery tracked. | **First hard evidence on D2's technical half** |
| **4** | Spikes closed with written findings. ADR-001/002 accepted. Isolation-test generator designed. | **Beachhead decision taken and written down**, on pipeline weighted by seat count and time-to-signature, call-test results, regulatory friction and language-tier exposure — not on preference. | **G0 evidence assembled.** A spike that contradicts Part 0 is a *success*: it is cheaper here than in month twelve |
| **5** | **G0 — Architecture Baseline.** Then Foundation F1 opens: `packages/tenancy`, the RLS pattern, the isolation-test generator. Cell bootstrap begins on delivered hardware. | Design partners qualified; DID and BSP elapsed days reviewed. | Proceed / Remediate / **Re-scope** — re-scoping here is the cheapest re-scope available in the whole project |
| **6** | Keycloak in HA behind `svc-identity`; NATS JetStream with the subject hierarchy; the outbox publisher. | **Checkpoint: has a design partner signed with a data-access clause?** If not, note it. **If none has signed by week 10 the plan is speculative and the pilot date is re-forecast, not defended.** | The single strongest accelerator in the plan (−2 to −3 months) either exists or does not |
| **7** | `svc-config` with a < 30 ms cached read. Postgres via CloudNativePG with a synchronous standby. OpenTofu/OpenTofu per-cell modules and Helm charts. | Azure quote chased weekly, in writing. Design-partner data exports requested. | — |
| **8** | `svc-audit` append-only with the **blocking/spooling split** implemented and tested. ArgoCD app-of-apps. SOPS + age + External Secrets. | Environment Readiness Check run manually on 20 machines of a design partner's fleet — **Tailwind 4 requires Chrome 111+, so Windows 7 fleets capped at Chrome 109 are unsupported**. | Whether the partner's fleet is supportable. Discovering this after go-live is unrecoverable |
| **9** | ClickHouse single node; `job-ingest` consuming JetStream with idempotency on event `id`, late arrivals to 24 h and R2 archival. SigNoz and Langfuse live. | Payment-flow walkthrough with the partner's compliance lead: **is card data in scope, and where?** SAQ D is 329 controls against SAQ A's 22. | Whether the recording architecture changes — this is an architecture answer, not a setting |
| **10** | **Event-to-queryable p95 measured at < 6 s.** The **OLTP↔ClickHouse reconciliation job** running nightly at zero variance. First ten metrics registered. | **Day-60 trigger: is a Nigerian DID in hand?** If not, re-plan the beachhead rather than hoping. Two weeks of the partner's ACD and ticketing exports received. | Contact mix by channel, language and intent — which sets T1–T4 exposure, the containment forecast and the pilot's success criteria |
| **11** | Cell bootstrap executed from zero to serving traffic **twice, the second time by someone who did not write it**, with wall-clock time recorded. Postgres failover demonstrated. | End-client list with counterparty jurisdictions: **is anyone EU- or UK-facing?** No African country holds EU adequacy, and Art. 50 has been enforceable since 2 August 2026. | **The ADR-001 falsification test.** If the second bootstrap needs its author, the assumption is failing |
| **12** | Shared packages published: `tenancy`, `auth`, `telemetry`, `testing`. The `t-bpo` multi-organisation fixture exists. **The generated isolation test runs against every table and fails the build on omission.** | **Day-75 trigger: is there a written Azure quote with a named commitment tier?** If not, decide: Chirp as primary with accented English as a named product limitation, or the self-hosted programme moves onto the critical path. | **The D2 commercial answer.** This is the decision most likely to be deferred and least affordable to defer |
| **13** | Foundation close-out. Latency SLOs for `svc-identity`, `svc-config` and `svc-audit` met and evidenced. | Beachhead confirmed; pilot-candidate shortlist; **fourth hire (frontend-leaning PDE) in offer.** | **G1 — Foundation Ready.** Waivers permitted **except** on tenant isolation and observability. Re-scope if the SRE hire has not happened — and that means invoking ADR-001's fallback explicitly, jointly and on the record |

**What must be true at day 90.** A monorepo with generated contracts; a jurisdiction cell bootstrapped twice from git; forced RLS on both tenancy keys with a generated, non-waivable isolation test; the audit blocking/spooling split; NATS with the outbox; ClickHouse with `job-ingest` and a nightly reconciliation reporting zero variance; a beachhead chosen on evidence; every external clock running with an elapsed-day counter; and — the item most likely to be missing — **at least one signed design partner with a data-access clause.**

---

## 24.3 The implementation sequence as a single ordered list

The master checklist. Strict order; the dependency is stated because that is what makes the order non-negotiable. Items marked **∥** may run in parallel with the item above them.

| # | Workstream | Depends on |
|---|---|---|
| 1 | Entity, bank account, business address | — |
| 2 | Every long-lead external process started with a reference number | 1 |
| 3 | Regulatory registrations filed or scheduled | 1 |
| 4 | SRE offer signed | — |
| 5 | Monorepo and CI green | — |
| 6 | `packages/contracts` + TS/Python codegen + event-collision CI check | 5 |
| 7 | Four de-risking spikes closed with written findings | 2 ∥ 6 |
| 8 | The five core contracts drafted and CTO-reviewed | 6 |
| 9 | Beachhead chosen and written down | 7 |
| 10 | **G0 — Architecture Baseline** | 6, 7, 8, 9 |
| 11 | `packages/tenancy`: RLS pattern on `tenant_id` + organisation set | 10 |
| 12 | The **generated isolation-test harness** — before the tenth table exists, not after | 11 |
| 13 | `svc-identity` fronting Keycloak (hybrid realm strategy) | 11 |
| 14 | Transactional outbox + NATS JetStream subject hierarchy | 11 |
| 15 | `svc-config` versioned definitions registry | 13, 14 |
| 16 | `svc-audit` with the blocking/spooling split | 14 |
| 17 | ∥ Cell bootstrap: k3s, CloudNativePG, OpenTofu, Helm, ArgoCD, secrets — executed twice | 10 |
| 18 | ∥ ClickHouse + `job-ingest` + metric registry + **the OLTP↔ClickHouse reconciliation harness** | 14, 17 |
| 19 | ∥ SigNoz, Langfuse, GlitchTip, Unleash | 17 |
| 20 | **G1 — Foundation Ready** | 12, 13, 15, 16, 17, 18, 19 |
| 21 | `svc-conversation` — the message system of record | 20 |
| 22 | `api-gateway` (Envoy + xDS from `svc-config`) | 15, 20 |
| 23 | `svc-realtime` with the separately classed offer-delivery subscription | 22 |
| 24 | `svc-customer` — identity resolution scoped to `(tenant_id, organization_id)`, consent, reversible merges | 21 |
| 25 | `gw-channel` + Connector SDK + canonical message envelope | 21 |
| 26 | ∥ `widget-web` under 60 KB gzip, Shadow DOM, verified on a throttled 3G profile | 25 |
| 27 | WhatsApp connector **with the iGaming policy guard in the gateway, not the connector** | 25, BSP verified |
| 28 | Universal Work Item + `svc-routing` (skills, priority, overflow, callback) | 15, 21 |
| 29 | ∥ `svc-presence` with 100% agent-state timeline contiguity | 28 |
| 30 | `web-agent`: offer, accept, reject, reply, transfer, wrap, disposition | 23, 28, 29 |
| 31 | ∥ minimal `web-supervisor` wallboard and `web-admin` config surfaces | 18, 30 |
| 32 | ∥ **Environment Readiness Check shipped as a pre-sales tool** | 30 |
| 33 | `svc-ticket` (lifecycle, custom schemas, merge/split, timeline) | 21, 28 |
| 34 | `svc-sla` with the per-minute reconciliation sweep | 33 |
| 35 | **The S7 proof: kill Valkey mid-flight; zero lost obligations, late notifications < 0.05%.** No second consumer may treat the clock as authoritative until this passes | 34 |
| 36 | **Human handover proven on every enabled channel**, with context and reason code, and journey tests proving no retention loop exists | 30, 33 |
| 37 | Curated T4 phrase bank in `svc-language`, text and recorded audio, native-speaker approved | 36 |
| 38 | **G2 — Digital Core Feature Complete** | 27, 30, 33, 35, 36, 37 |
| 39 | `gw-llm` — provider routing, **jurisdiction pinning at zero violations**, fallback chains, prompt caching, per-tenant budgets | 38 |
| 40 | `svc-guardrail` — PII/PAN recall > 99.5%, compliance-signal recall > 98%, **failing closed**, split voice/digital latency budget | 39 |
| 41 | ∥ `svc-knowledge` + `svc-rag` with 100% citation validity | 39 |
| 42 | ∥ `svc-aiops` — prompt registry, golden datasets, sealed sets, promotion gates | 39 |
| 43 | ∥ `svc-language` tier registry enforced, including the T4 prohibition | 37, 39 |
| 44 | `svc-ai-orchestrator` — typed tiered tools, calibrated confidence, the **pre-generation** guardrail interrupt, handover decisioning. **Single owner; do not split this** | 40, 41, 42, 43 |
| 45 | The AI disclosure primitive: non-disableable, immutably logged | 44 |
| 46 | **Resolution Ledger in `svc-billing`** — verified/contained/assisted, per-line provenance, `our_cost_usd`, T+7 finalisation, every write in the blocking audit class | 18, 44 |
| 47 | ∥ `svc-email` — MIME, threading, DMARC, bounce classification (absorbs a spare engineer; nothing depends on it in this stage) | 25 |
| 48 | ∥ Security: external pen test **completed four weeks before Pilot Entry**, negative authorisation sweep returning zero successes, secrets rotation executed, DTMF-masking and channel-separation design evidenced, SCC/TIA/data-flow generation live, jurisdiction breach-clock pipeline tested | 38 |
| 49 | ∥ Gate evidence: full load test, 24-hour soak with p99 drift ≤ 10%, the chaos catalogue, sealed-set evals within 3 points of gate sets, **native-speaker review with zero "wrong meaning" or "offensive" findings**, a cell rebuilt from git plus backups at RPO ≤ 5 min / RTO ≤ 60 min, migration rehearsal on a production-shaped copy | 46 |
| 50 | Pilot onboarding: signed scope, **certified pre-AI baseline frozen ≥ 8 weeks earlier**, ERC report, data-migration rehearsal completed | 49 |
| 51 | **G3 — Pilot Entry. Zero waivable items.** | 45, 46, 48, 49, 50 |
| 52 | Pilot: 10% → 25% → 50% → 75% traffic, weekly on evidence, incumbent fully operational throughout; **first invoice raised** | 51 |
| 53 | ∥ Voice: Kamailio SBC with TLS, registrar and fraud controls | 51, carrier contracts executed, VOE in post |
| 54 | ∥ `svc-telephony` — adapters, least-cost routing, 100% CDR completeness, per-country regulatory document tracking, fraud rules on 100% of outbound | 53 |
| 55 | ∥ `gw-voice` + LiveKit SIP and SFU unifying PSTN and WebRTC | 53 |
| 56 | ∥ `svc-recording` — DTMF masking windows, 100% redaction coverage, zero unredacted PAN persisted | 55 |
| 57 | ∥ `svc-transcript` streaming within 500 ms of audio; `svc-speech` on the voice path | 55 |
| 58 | **G3x — Pilot Exit:** criteria met and a signed 12-month contract, or a full refund and a written post-mortem naming the failed assumption | 52 |
| 59 | `ke-1` / `ng-1` media-and-inference satellites, **each with at least one GPU** | 54, 57 |
| 60 | **TTFAB p50 < 800 ms / p95 < 1,500 ms measured per country where a footprint exists** — and published nowhere else | 59 |
| 61 | `za-1` cell on AWS `af-south-1`, all three AZs | 58 |
| 62 | ClickHouse replica (mandatory), Temporal migration, Typesense, OpenBao | 58 |
| 63 | 14 consecutive days of clean analytics↔OLTP reconciliation and 100% ledger reconciliation; DR drill in the **production** cell; on-call rota tested with an unannounced page | 61, 62 |
| 64 | **G4 — Production Entry. Zero waivable items.** GA. | 60, 63 |
| 65 | First self-hosted TTS languages promoted out of T4 (Swahili, isiZulu, Amharic, Somali, isiXhosa) | 59 |
| 66 | `svc-wfm`, then `svc-qa`, then `svc-gamification` and `svc-campaign` — each on its own commercial trigger | 64 |
| 67 | **G5 — Enterprise Readiness. Zero waivable items.** Required before any 99.99% voice commitment, dedicated cell, hard-localisation SKU or BPO above 200 seats. | 66, 24×7 staffed |

---

## 24.4 What to build first, and why it is not what people expect

**The first three sprints build contracts, tenancy and observability. Not a demo.** This is the least intuitive decision in the plan and the one most often overridden, so the argument is made properly.

**Contracts first, because parallelism is the only way three people build 37 services.** Two engineers can build `svc-routing` and `web-agent` at the same time only if the work-item contract is settled first. A team that starts with a service and back-fills its contract has chosen serial development and will discover that fact in month five, when the schedule is already lost. Part 0 makes contract commitment a condition of every sprint's completion for exactly this reason, and `packages/contracts` with codegen for both languages is roughly 2 engineer-months that returns multiples of itself.

**Tenancy second, because it is the one thing that cannot be added later.** `tenant_id` **and** `organization_id` on every row with forced RLS on both is declared non-retrofittable. A schema shipped without the organisation key does not need a migration — it needs a rewrite of every query, every projection, every ClickHouse table and every RLS policy, and the information required to populate the column retrospectively does not exist. The BPO is the primary named commercial channel, so this is not a hypothetical tenant shape. And the isolation-test *generator* must exist before the tenth table does: building it afterwards means retro-fitting ten tests and trusting them.

**Observability third, because it is an exit criterion rather than a phase.** At V1 there are 37 services, and a team of six cannot debug an emergent latency problem across uninstrumented ones. But the commercially decisive reason is different and is the one founders miss: **analytics is on the critical path to first revenue because of the baseline freeze, not because of dashboards.** A pilot requires a certified pre-AI baseline frozen **at least eight weeks before day one**. If the ingestion path for a customer's historical contact data is not working two months before the pilot starts, the pilot either runs without a baseline — making the ROI arguable and the invoice disputable — or slips a quarter. ClickHouse can only aggregate events that were emitted, so every un-instrumented month is a permanent hole in the customer's trend line and in our own SLO evidence.

### The pressure to show something impressive early

It will arrive in week three, from a design partner, an adviser or the founders themselves. The wrong answers are to pull the AI phase forward — which violates the rule that no AI surface ships before human handover works on that channel, and produces an AI whose only failure mode is to apologise and end the conversation — or to build a throwaway demo on mock infrastructure, which costs six weeks and teaches nothing.

There are three right answers, in order of what to reach for first.

**1. The evidence pack, available in month one, and more persuasive than a demo.** Four spike findings: a blind WER table across four vendors on the buyer's own kind of audio; a real Lagos or Nairobi call with a measured TTFAB; the billed-versus-quoted rate on 500 local test calls; and a per-minute cost comparison against Twilio retail. A head of customer service who has been shown three chatbot demos this quarter has never been shown a number they can check. This costs under $1,500 and it is already in the plan.

**2. The labelled throwaway.** A Vapi bring-your-own-keys prototype is explicitly sanctioned for pre-MVP validation. It may be shown, **provided it is labelled as a prototype on someone else's runtime and is never described as the product**, and it is deleted at G0. Presenting it as the platform is how a buyer's expectation of the delivery date is set nine months early.

**3. The wedge demo, from G2+2 weeks (≈ month 10), specified here so it cannot expand.** It runs on the **real** spine — real RLS, real events, real audit, the real staging cell — because a demo on mocks is a second codebase.

| Dimension | The wedge demo, exactly |
|---|---|
| Tenant | One sandbox tenant, one organisation, reset weekly, **no customer PII, ever** |
| Channels | **Web chat only.** Not WhatsApp — the Meta clock must not be able to block a demo |
| Queue / language | One named queue; one T1 language |
| Intents | **Five**, taken from the design partner's own top-intent export, each with a documented resolution path |
| Tools | **Tier 0 only.** No Tier 1 reads, no Tier 2 writes, no Tier 3 anything |
| Must show | The AI disclosure delivered and logged; a grounded answer with a visible citation; a **guardrail interrupt** routing to a human; a **real handover** to a real agent in `web-agent` with full context; one Resolution Ledger row with per-line provenance and `our_cost_usd`; and containment on the canonical automation-eligible denominator |
| Must not show | Voice. WhatsApp. Reporting beyond that one metric. Anything on the BUILD LATER register |
| Cost | ≈ **2 engineer-weeks** on top of planned Stage 2 and early P12 work, because it reuses the real spine rather than duplicating it |
| Rule | The demo may be narrowed to fit the calendar. It may never be widened to fit a conversation |

**And the structural answer that matters more than any demo: publish the price list on the website in month 6, before the product is finished.** In a market where every enterprise vendor hides behind "contact sales", a published price is itself a trust artefact — and it forces the pricing conversation while there is still time to respond to the answer. An unpublished list means the first deal *is* the list price, forever.

---

## 24.5 The decision log to maintain

Decisions this blueprint deliberately leaves open. Each has a **date by which it must be resolved**, the information required, and one owner. A decision past its date without a dated entry is itself a governance defect.

| # | Open decision | Resolve by | Information needed | Owner |
|---|---|---|---|---|
| 1 | **Beachhead jurisdiction** — and therefore which cell is `eu-1` versus first satellite | End of week 4 | Design-partner pipeline weighted by seat count and time-to-signature; call-test results; regulatory friction encountered versus expected | CEO |
| 2 | **Azure commitment tier, and whether accented English stays free in the base platform** | **Day 75** | A written quote against the 2,000/10,000/50,000-hour tiers, plus the WER delta over Chirp | CTO |
| 3 | **Whether the self-hosted accented-English STT programme moves from V1 onto the MVP critical path** | Day 75, contingent on #2 | The Azure quote against the Part XX voice unit cost; the 50–400-hour data-acquisition position | CTO |
| 4 | **Primary and second carrier per revenue-material country** | Month 3 | 500 test calls per route; billed versus quoted rates; written Voice coverage confirmation | CTO |
| 5 | **BSP per tenant** — Cloud API direct or 360dialog | Month 3, then per tenant | Message volume against the 9,800/number/month crossover; whether pre-verification and a <4 h SLA are needed | CEO |
| 6 | **Ticket status event name.** Part 0 says `akili.ticket.ticket.status_changed`; Annex A §A.21.4 still says `akili.ticket.ticket.status_changed` | **Sprint A2, before any consumer exists** | None. **Part 0 wins per R5**; Annex A is corrected and the CI collision check lands with it | CTO |
| 7 | **The ticket-versus-billing domain boundary for resolution events** | Before P12 | Which events the ledger's dispute workflow actually needs to subscribe to. Recommendation: ticket emits claim and outcome signals; billing owns classification, finalisation, dispute and adjustment | CTO |
| 8 | **Phrase-bank storage, approval workflow and audio format** in `svc-language` | Before P11 | Native-speaker reviewer availability per language; R2 object layout; per-locale approval states | CTO |
| 9 | **T4 detection test surface** — the Nguni- and Sotho-family confusion matrices | Before P12 | Labelled samples per language pair; the false-negative budget under the >95% recall SLO | AIE |
| 10 | **Keycloak realm strategy confirmation** — hybrid, with a hard review at 200 realms | G1 | Count of tenants requiring their own SSO/SCIM isolation; measured start-up and memory behaviour at realm count | PLT |
| 11 | **ClickHouse replica procurement** — mandatory before Pilot Entry, because a single node cannot deliver 99.95% on the real-time seed path. **Do not soften the SLO to keep the single node** | G1 (procurement), live before G3 | Node price and delivery lead time | PLT |
| 12 | **Pricing structure for the containment paradox:** containment-banded per-resolution rates, or a fixed AI-attempt fee plus a lower resolution rate | Before the first contract | Measured cost per contained minute against per human minute (currently 2.71×). Part XX recommends the fixed attempt fee as cleaner | CEO |
| 13 | **Pilot customer selection**, against all six criteria with no exceptions | Month 9 | Named executive sponsor with budget authority; 3,000–30,000 digital contacts/month; primary language T1/T2 effective text; a jurisdiction with a footprint; a fleet passing the ERC; **twelve weeks of exportable history — no baseline, no pilot** | CEO |
| 14 | **Whether the M13–M15 pilot-and-voice overlap proceeds** | **G2** | Signed offers for the CE and VOE hires. If neither is signed, **move the voice start from M13 to M16 deliberately** rather than discovering it at M15 | CTO |
| 15 | **Satellite funding for `ke-1` / `ng-1`** at ≈$1,200/month each | M13 | A Nigerian or Kenyan voice deal in contract, and the GPU lead time. A GPU-less satellite is not a satellite | Founders |
| 16 | **The 24×7 model** — two additional engineers at $6–10k/month fully loaded, or an outsourced first-line NOC in Nairobi or Cape Town at ~$1.5–3k/month per follow-the-sun seat | Before Gate 6 | Runbook coverage executed by non-authors; P1 frequency; enterprise pipeline value. The NOC is the intended path, and it works only because the runbooks are written for someone who did not build the system | PLT |
| 17 | **AKILI trademark: proceed, rename, or trade under a local mark** | Before public launch, not before the pilot | Clearance results by jurisdiction and class. **Do not launch publicly on an uncleared name to save a fortnight** | CEO |
| 18 | **ADR-001 in the round** — self-hosted, managed, or the middle path keeping Postgres and ClickHouse in-cell | **V1 gate** | Unplanned platform hours as a share of PLT time; incident count; restore-drill times; whether the residency SKU has revenue attached | Founders |

---

## 24.6 Parallel non-engineering workstreams

Five tracks run alongside the build. None is shortened by more engineers, and three of them gate engineering rather than the reverse.

**Commercial.** Design-partner recruitment by profile against ten qualified conversations, weeks 1–10 → **at least one signed partner with a data-access clause by week 6** → the published price list live in **month 6, before the product is finished** → pilot LOI negotiation from month 7 → pilot scope drafted month 9 → **baseline freeze data collection begins month 9, an eight-week lead** → pilot contract signed month 11 → **first invoice month 13–15** → conversion or refund at pilot exit. Dependencies on engineering: the ERC (month 8) to qualify a fleet; the wedge demo (month 10) to shorten a conversation; the ledger (month 12) to invoice. **The counter that goes on the wall is days since the last new signed commercial commitment.**

**Regulatory and compliance.** Registrations filed in days 1–2, then a rolling calendar: Nigeria's compliance audit within 15 months of commencing operations and annually thereafter; Kenyan certificates valid 24 months; Ghana's renewal requiring a compliance gap analysis. Two are deadlines rather than tasks and both fall inside the first four months: **Egypt's PDPL licensing deadline of October 2026** — separate licences to act as controller or processor, to process sensitive data, to transfer abroad and to do direct e-marketing — and the **EU AI Act's 2 December 2026 marking-and-detection deadline for already-deployed generative systems**, on top of Art. 50 transparency duties enforceable since 2 August 2026 with penalties to €15m or 3% of worldwide turnover. The second is the more important because it is unavoidable: most African BPO work is UK/EU/US-facing. It is the reason the disclosure primitive and watermarked TTS are Part 0 obligations rather than roadmap features. Dependency on engineering: `svc-compliance` must generate SCC, TIA and data-flow artefacts before the first EU-facing engagement, and the disclosure ledger must be at 100% coverage before Pilot Entry.

**Carrier and vendor.** DID applications and KYC from day one → Africa's Talking float funded → 500 test calls per route by week 4 → carrier contracts executed by M13, which is the **hard entry condition on the voice phase** → direct interconnect negotiation only once a country's monthly minutes justify a commercial minimum, deferred past 100 customers because a Nigerian MNO interconnect deposit is working capital we do not have. Two sources per revenue-material country before that country is revenue-material. Twilio retained as insurance at 15.9–20.4× the price, because availability at a bad price beats no availability. Running in parallel: the Azure procurement cycle (4–12 weeks), and a quarterly carrier rate review thereafter.

**Hiring.** PLT, PDE-1 and AIE at day zero, in that priority order — **the SRE is hire number one because ADR-001 and therefore D4 depend on them**, and the AI engineer is hired at day zero despite the AI phase being eight months away because they own the analytics spine in Stage 1 and an AI engineer with no ingestion pipeline in months 2–4 is an idle AI engineer. Then: frontend-leaning PDE-2 at **M5** (earlier is idle, later delays the critical path); VOE at **M10–M11**, because hiring at M13 when the phase starts loses three months of ramp; **CE at M10–M12, before the pilot, because this hire exists so the pilot does not stop engineering**; data engineer at M14–M16; and a **fractional or contract** speech specialist at M15–M18, deliberately not full-time, because the binding constraint on the language programme is consented data acquisition and native-speaker validation, not modelling capacity.

**Partnerships and the language programme.** Two things that only exist through relationships. First, **consented, de-identified audio from BPOs** in exchange for a Language Pack discount — 50–400 hours per language, which is the entire constraint on the self-hosted tier and is why the programme is a partnership exercise rather than an engineering task. Second, the **native-speaker validation panels**, which have a 2–3 week turnaround per round, are a non-waivable Gate 3 criterion, and must be commissioned at the *start* of the AI phase rather than the end. An academic collaboration and a part-time specialist beat a full-time hire with no corpus.

---

## 24.7 The stop conditions

Findings that should cause the plan to stop and be re-thought rather than pressed on with. Each is uncomfortable on purpose.

| # | Stop condition | Why it is a stop rather than a slip |
|---|---|---|
| **1** | **Month 12 arrives with no signed commercial commitment of any kind.** | This is the ranked number-one risk and the most probable cause of death: a good plan executed in the wrong order by people enjoying the part they are good at. **Stop the roadmap and put both founders in front of customers full-time.** Sell the wedge on the incomplete platform — a WhatsApp AI agent handling 3,000 conversations a month is sellable long before a full CCaaS is. Accelerating the build is the intuitive response and the wrong one |
| **2** | **No Nigerian DID by day 60 and no written Azure quote by day 75.** | Both are external clocks that effort does not shorten, and together they are D1's and D2's commercial halves. Re-plan the beachhead on evidence rather than hoping it resolves. Do not sell an `en-NG` capability whose cost cannot be priced |
| **3** | **No SRE-capable engineer in post by G0 and no fractional alternative available.** | ADR-001 is conditional on this person. Proceeding to self-host Postgres, ClickHouse, NATS, Keycloak, LiveKit, SigNoz and Langfuse without them means arriving at month twelve with a platform nobody can operate. Invoke the fallback **explicitly and jointly and record it** — accepting that the hard-localisation cells and the residency SKU leave the product — or delay Stage 1. **Drift is the only unacceptable outcome** |
| **4** | **Fewer than two design partners will sign at list by month 6, or every conversation opens below the published floors** ($15/seat, $0.055 digital, $0.17 voice). | The price envelope has not cleared. That is data, and it is free. Stop building and re-test the commercial model: re-weight toward the Compliance Pack and Language Pack where the margin actually is, raise the platform fee and cut the resolution rate to buy predictability, or re-target upward |
| **5** | **Pilot containment below 25% of automation-eligible contacts for three consecutive days, after two documented intent-and-prompt iterations.** | The per-resolution SKU is the revenue. Hold traffic, narrow the intent set, and re-weight the commercial model toward seats, WFM, QA and the Compliance Pack **before** scaling. A 20%-containment business priced on containment does not fail gracefully; it fails at the unit level |
| **6** | **Gate-set to sealed-set eval divergence widening beyond 3 points for two consecutive weeks.** | The instrument is wrong, which disables every other AI mitigation in the plan. Freeze prompt promotion, commission a native-speaker panel round, expand human sampling until κ recovers. Tuning against a moving instrument is how six weeks disappear with no measurable delta |
| **7** | **Any cross-tenant or cross-organization data exposure in production.** | Immediate 0% traffic, breach clock started within one minute, forensic scope from the audit log. If the cause is architectural rather than a coding defect, **stop the roadmap** — a BPO tenant leaking one end-client's data to another ends the BPO channel, which is the primary named channel |
| **8** | **Two unconverted pilots running concurrently.** | Pilot support consumes 40–60% of a five-person team; two is the entire engineering capacity of the company spent on revenue that never arrives. Stop selling pilots. Invoke auto-conversion or refund on both. **A refunded pilot with a clear written finding is a better outcome than an unconverted pilot that drifts for six months** |
| **9** | **Non-recurring engineering above 25% of revenue for two consecutive quarters, or any code path gated on one tenant without a flag, an owner and a removal date.** | This is how a product company becomes an agency without ever deciding to. One custom integration is a maintenance obligation carried by five people for three years. Decide deliberately, in writing, or stop taking the work |
| **10** | **Unplanned platform work above 40% of PLT time for three consecutive weeks, or more than two unplanned platform incidents a month.** | ADR-001 is failing in operation rather than in hiring. Promote the two heaviest components to managed while keeping Postgres and ClickHouse in-cell so D4 survives, or hire a second PLT ahead of plan |
| **11** | **A single tenant generating more than $5,000 of unbudgeted carrier cost in a week.** | A mis-routed or abused tenant can reach roughly $90,000/month, which is a solvency event rather than a margin event and can happen over a weekend. Suspend that tenant's outbound, cap destination prefixes, and do not resume until the fraud rules and per-tenant hard-stops are proven |
| **12** | **Any Tier 3 tool executing without human approval, any AI-led conversation without a logged disclosure, or any unredacted PAN persisted.** | Each is a zero-tolerance item with a regulatory consequence attached — €15m or 3% of turnover for the disclosure failure, SAQ D for the PAN. Immediate 0% on the affected path, no negotiation, anyone may pull it |

---

## 24.8 First-customer readiness checklist

Everything that must be true before invoicing a customer. Part XVIII Gates 4 and 5 are the authority and carry **zero waivable items**; this is the operating list.

**Product**

- A customer message on web chat or WhatsApp reaches a human agent, is answered, ticketed and closed, with a full audit trail and correct analytics, in a demonstrated end-to-end journey test.
- Human handover works unconditionally on every enabled channel, with **no retention loop**, proven per channel.
- The AI disclosure is delivered and logged on **100%** of AI-led conversations, and is not tenant-disableable.
- The language tier registry is enforced, including the **T4 prohibition**, with the curated phrase bank in place.
- `svc-guardrail` PII/PAN recall > 99.5% and compliance-signal recall > 98%, **failing closed**, verified in production during a declared window.
- Hallucination < 2% on gate **and sealed** eval sets, with the sealed result within 3 points; correct-escalation rate > 95%; **native-speaker review complete for every offered language with zero "wrong meaning" or "offensive" findings**.
- Reverting AI traffic to 0% is a single `svc-config` change with **no deployment**, and it has been rehearsed.
- The Environment Readiness Check has been run on the customer's fleet, with any exception agreed in writing before go-live.

**Security**

- External penetration test complete with all critical and high findings remediated.
- The generated negative-authorisation sweep returns **zero successes** across every endpoint.
- Tenant isolation verified **in the production cell**, not only in CI, by a production isolation probe.
- Secrets clean of plaintext in git, per-cell key separation, one rotation executed.
- Authorisation enforced at the service boundary, not only at the gateway.
- Audit fail-closed behaviour verified in production for the blocking class, and spooling verified for the rest.

**Compliance**

- Residency correctness proven for the pilot tenant's jurisdiction, **including which model endpoints were used**, via a data-flow and trace-egress audit.
- Jurisdiction breach-clock pipeline live and tested against the actual per-country clocks.
- Retention matrix enforced; every persisted element carries a resolvable retention class and jurisdiction.
- DSAR fulfilment and full data-portability export demonstrated end to end.
- SCC template, TIA and data-flow map generated for any EU- or UK-facing end-client; sub-processor register published.
- DTMF masking and channel separation evidenced with a tamper-evident masking-window log; **zero unredacted PAN persisted**; SAQ A control mapping produced.
- Regulatory registration current in the operating jurisdiction; Information Officer or DPO appointed where required.

**Commercial**

- Published price list live on the website, with its change history.
- Signed pilot scope with **numeric success criteria agreed in advance**, and a named executive sponsor with budget authority.
- **Certified pre-AI baseline frozen ≥ 8 weeks before day one**, with a per-intent AHT distribution — no baseline, no pilot.
- Terms, DPA, SCC template and sub-processor list published.
- Resolution Ledger live with per-line provenance, `our_cost_usd`, the three visible tiers with two of them free, the hard non-billable rules, and the dispute workflow with published SLAs.
- **14 consecutive days of 100% ledger reconciliation and 14 of clean analytics↔OLTP reconciliation.**
- Billing, invoicing and the local-currency price list operational in the invoicing currency, with a test invoice raised in it.
- Reporting agreed: **per-intent mix-adjusted AHT primary, aggregate secondary** — decided now, not defended later.
- The commitment matrix — availability, RPO/RTO, residency, per-country latency, retention — **exactly matches measured capability**. A commitment we have not measured is not made.

**Operational**

- 28 consecutive days of SLO attainment, error-budget consumption under 50%, zero open P1s.
- Chaos experiments passed **in the production cell**, not in staging.
- DR drill executed with measured RPO ≤ 5 min and RTO ≤ 60 min in-cell; any hard-localisation cell's 4–24 hour cell-loss RTO **disclosed in the contract**.
- On-call rota published with named humans and **tested with an unannounced page**.
- Runbooks for the top ten failure modes exist and **each has been executed once by someone other than its author**.
- Per-tenant cost ceilings and `gw-llm` budget hard-stops live; daily per-tenant cost review running.
- Status page live, hosted **outside** the cell it reports on, with historical uptime visible.
- Escalation path agreed in writing: customer contact → customer sponsor → CE → CTO → CEO, with honest response windows stated before signature.
- Support model published with response targets the rota can actually deliver.
- Rollback authority explicit: the CTO may unilaterally reduce traffic, disable a channel, disable AI for a tenant or revert a deploy, **without seeking approval**.

---

## 24.9 How to use this blueprint

### Which document answers which question

| Question | Document |
|---|---|
| What are we allowed to decide, and what is already decided? | **Part 0** — binding. Read first, always |
| What are we building and why does anyone want it? | Part II (vision), Part III (module inventory) |
| How does voice work? Omnichannel? The agent desktop? | Parts VI, VII, VIII |
| WFM, QA and gamification? | Parts IX, X |
| Where do numbers come from, and how do they reconcile? | Part XI |
| What is the threat model, and what does compliance require? | Part XII |
| What is the schema, and how is a tenant isolated? | Part XIII |
| Should we build, buy, integrate or self-host this? | **Part XIV** — with the engineer-month arithmetic and the eight irreversible decisions |
| In what order, with what gates, on what calendar? | **Part XVI** — phases, gates, staffing, the honest calendar |
| How is quality proven, and what does each gate require? | Part XVIII |
| Where does it run? | Part XIX |
| What does it cost us? | **Part XX** — the authoritative unit-cost tables |
| What do we charge, and how is the invoice defended? | **Part XXI** — price list, Resolution Ledger, discount governance |
| What can kill us, and what is the leading indicator? | **Part XXII** — including the pre-mortem |
| What is the architecture, stated as a decision? | **Part XXIII** — including the conformance rules |
| What do I do on Monday? | **Part XXIV** — this document |
| Does it actually work end to end? | Annex C — eight traced journeys. Annex A for ticketing depth |

### The change-control rule

**Part 0 wins.** If a downstream document contradicts it, the downstream document is corrected — never the reverse. Where a downstream author has reasoned carefully to a different conclusion, that reasoning is an **ADR proposal raised explicitly against Part 0**, with a documented supersession if accepted, and every downstream document re-checked. It is not a silent divergence, and it is not a footnote. Two live examples are outstanding right now and both must be resolved Part 0's way: the ticket status event name and the ticket-versus-billing resolution event boundary. Resolving either the other way introduces a silent consumer miss and an unprovable invoice in the same week.

The corollary matters as much: **a change to Part 0 is not a document edit.** It is an ADR in `docs/adr/` with a supersession record, a re-check of every affected downstream part, and — where the change touches one of the eight irreversible decisions — a joint founders' decision rather than an engineering one.

### How to keep the set alive rather than stale

Five habits, and none of them is a documentation project.

**Review at gates, not on a calendar.** Every gate re-reads Part XIV's review table for the decisions that gate owns, re-scores the Part XXII register for any risk whose leading indicator has fired, and checks services created against the stage's planned set. **A risk whose indicator has fired and which has not been re-scored is itself a governance defect.**

**Keep a visible stale list.** Part XIV §14.8.3 already records eight inconsistencies and proposed ADRs; Part XXIII §23.7 records fourteen residual corrections from journey-tracing. Both lists belong in the repository as issues with owners, not in prose. A blueprint whose known defects are undated is a blueprint nobody trusts.

**Write the ADR when the decision is made, not when it is questioned.** Part 0 §0.13 makes an ADR a condition of sprint completion where a decision was taken. The cost of writing one is twenty minutes; the cost of reconstructing why a choice was made eighteen months later is a week and an argument.

**Let the numbers be corrected by measurement.** Part XX's assumptions are labelled and traceable, and several — the Azure rate, the GPU cost, the satellite cost — are estimates that reality will replace. Replace them in Part XX, then re-check Part XXI's margins. Do not let two documents carry two versions of the same number; that is exactly the drift Part XIV flagged when Part 0's satellite cost moved from $250 to $1,200 and two downstream parts did not follow.

**Dogfood the product on the documentation's own workflow.** From the first sprint `svc-ticket` exists, our own support desk runs on AKILI. A founder answering tickets in `web-agent` finds defects no test does, and it is the highest-frequency eval suite this company will ever have.

---

## 24.10 Closing statement

**What has been designed.** A hybrid contact-centre and CCaaS platform for Africa and comparable emerging markets: 37 services and 5 applications in 8 planes, deployed as jurisdiction-pinned cells, with four subsystems owned outright and everything else bought, integrated or self-hosted. It is priced at $15–45 per seat plus $0.06–0.15 digital and $0.22–0.35 voice per verified resolution, against a delivered cost of $0.087–0.100 per resolution and $40.88 per seat, at roughly 65% gross margin. It costs about 246 engineer-months to build in full, of which roughly 54 constitute a sellable MVP, and it is designed to be operated by three people growing to seven.

**Its principal strength** is that the wedge is made of the three things capital cannot buy quickly — local carrier relationships with a 15.9–20.4× termination arbitrage, per-modality African language capability including synthesis that no vendor sells at any price, and hard-localisation cells in jurisdictions where no managed component has a region — and that those three sit behind published contracts and named ports, so that everything *around* them is an adapter away from reversal. There are exactly eight irreversible decisions in the whole design, each written down with the reason it cannot be undone. That is an unusually honest structure, and it is what makes both realistic good outcomes reachable from here: independence, or acquisition on terms.

**Its principal weakness** is arithmetic and cannot be designed away. **246 engineer-months against roughly 32 of cumulative capacity by month 10** means the plan is scope-honest and calendar-optimistic, and the compression is concentrated in exactly the two stages — the AI phase and the voice phase — where a small team is thinnest. The team is one person deep in three specialisms: one SRE on whom D4 and an entire revenue line depend, one AI engineer who alone owns the orchestrator loop, one voice engineer who will be the only person who understands Kamailio. Every mitigation for that is real, and none of them changes the depth.

**The single most important thing to get right** is not in this architecture at all. It is to have sold something before finishing building it — a signed, paid design partner inside Discovery, a published price list in month 6, and paid pilots with numeric criteria and a refund clause. The failure mode that kills this company is not a wrong technology choice; it is eighteen months of excellent engineering, a genuinely better-architected platform than most funded competitors, and no signed customer. That failure feels exactly like success right up to the month the money ends. The counter that belongs on the wall is **days since the last new signed commercial commitment**, and if month 12 arrives with none, the correct action is to stop the roadmap rather than accelerate it.
