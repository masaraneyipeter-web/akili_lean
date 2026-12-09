# PART XV — MVP DEFINITION

**The question this part answers:** what is the smallest thing we can build that a real contact centre will pay real money for, and what specifically are we refusing to build in order to get there?

**The failure mode it exists to prevent:** eighteen months of excellent engineering and no signed customer. That failure feels exactly like success right up to the month the money runs out, which is why the MVP boundary has to be drawn in writing, early, by people who will be embarrassed to move it.

---

## 15.1 The MVP thesis

An MVP for a contact-centre platform is unusual in one respect that most MVP advice ignores: **a contact centre cannot adopt a partial system.** A note-taking app can ship without search. A contact centre cannot ship without the ability to reliably receive a customer contact, route it to the right person, let that person resolve it, and prove afterwards that it happened. Miss any one of those and there is no product at all — there is a demo.

So the MVP is not "the smallest feature set". It is **the smallest complete loop, on the fewest channels, for the narrowest buyer.** The compression comes from narrowing scope on three axes simultaneously:

| Axis | Compressed to | Not |
|---|---|---|
| **Channels** | Web chat, email, WhatsApp | Voice, WebRTC, Telegram, Instagram, X, SMS, USSD |
| **Buyer** | One design-partner profile: a digital-first support operation of 20–80 seats, English plus one African language, in South Africa or Kenya | BPOs, enterprises, hard-localisation markets, iGaming compliance packs |
| **Depth** | Every module present at the depth needed to run a real shift, none at the depth needed to run a 2,000-seat floor | Feature parity with Genesys on anything |

**Voice is deliberately out of MVP, and this is the single most contested decision in this document.** It is also the correct one. Voice roughly triples the surface area — carriers, SBC, media plane, per-country regulatory documents, recording and PCI descoping, TTFAB budgets, satellites — and it triples the ways a first customer's first week can go badly. The digital loop validates the entire AI stack, the routing engine, the handover mechanism, the ticket engine and the desktop at perhaps a third of the complexity and with failure modes that degrade rather than drop. A dropped chat message is recoverable; a dropped call in front of a new customer's operations director is not.

What this costs us commercially is stated plainly in §15.7, because it is real.

---

## 15.2 The MVP loop

The MVP is complete if and only if this loop closes, end to end, for a paying tenant:

```
1.  A customer sends a message on web chat, WhatsApp or email
2.  It is normalised, threaded, and attached to a resolved customer identity
3.  The AI discloses that it is AI, authenticates where required,
    retrieves grounded knowledge, calls a read-only tool, and either
    resolves it or decides to hand over
4.  On handover, a work item is routed on skill, language and priority
    to an available agent
5.  The agent receives it in one workspace with the full Handover Context
    Package — and does not ask the customer to repeat anything
6.  Where follow-up is needed, a ticket exists with an SLA clock running
7.  The agent resolves it; the customer is notified; the ticket closes
8.  A supervisor can see, in near real time, what is happening
9.  An administrator configured all of the above without a deployment
10. The tenant can see, the next morning, what happened yesterday —
    and the numbers reconcile
```

Ten steps. Every one of them is load-bearing; removing any one produces something a contact centre cannot operate. That is the test applied to every candidate feature in the rest of this part.

---

## 15.3 MVP scope, module by module

### In scope — and what "in scope" means at MVP depth

| Module | MVP depth | Explicitly not at MVP |
|---|---|---|
| **Omnichannel** | Web chat widget, WhatsApp (via Meta Cloud API direct or 360dialog), email. Canonical message envelope, capability matrix, Connector SDK with three connectors. | Voice, WebRTC, Telegram, Instagram, Facebook, X, SMS, USSD, Apple/Google business messaging |
| **AI text agent** | Disclosure, intent, multi-turn context, authentication, RAG-grounded answers, Tier 0–2 typed tools, sentiment, language detection, summarisation, confidence, handover decisioning | Tier 3 approval workflows, proactive AI, multi-agent handoff between AI agents |
| **AI email agent** | Ingestion, threading, classification, prioritisation, ticket creation, **draft-for-approval only** | Auto-send, attachment generation, complex approval chains |
| **Multilingual** | English (incl. `en-ZA`, `en-NG`, `en-KE`, `en-GH` recognition), French, Portuguese, Afrikaans, plus **one indigenous language at T1 text** — Swahili or isiZulu, chosen with the design partner. The per-modality tier registry and the T4 enforcement gate. | Self-hosted synthesis, indigenous-language voice of any kind, more than one indigenous language, dialect handling |
| **ACD** | Universal Work Item, skills, language, priority, queues, overflow, longest-idle and least-occupied, business hours, per-channel concurrency | Predictive routing, callback queues, cross-site routing, simulation-based optimisation |
| **Human agent desktop** | Omnichannel inbox, unified interaction surface for chat and email, customer context pane, Handover Context Package, knowledge search, canned responses, notes, disposition, tags, transfer, escalation, agent state, SLA timer | Softphone, call controls, screen recording, co-browse, macros beyond canned responses, mobile |
| **Handover** | The full trigger set for digital channels, the complete Context Package, the treatment ladder ending in a durable outcome | Voice warm transfer with whisper briefing, human-back-to-AI deflection |
| **Ticketing** | Sprints T1–T6: entities, lifecycle, statuses, assignment, priority, routing integration, **the SLA engine**, agent ticket workspace, omnichannel creation from chat and email | Merge/split, parent/child, incident clustering, AI ticket intelligence beyond classification, customer portal |
| **SLA engine** | First response, next response, resolution and customer-waiting clocks; business-hours calendars; pause/resume with the anti-gaming invariants; warning and breach escalation. **Non-negotiable at MVP** — an SLA the customer cannot trust makes the whole product untrustworthy. | Breach prediction, regulatory SLA templates, per-jurisdiction SLA policy |
| **CRM / Customer 360** | Identity resolution across the three channels, unified profile, interaction timeline, tags, segments, language preference, consent record, notes | External CRM federation, transaction integration, risk scoring, VIP automation |
| **Knowledge** | Knowledge bases, article authoring and versioning, ingestion from documents and an existing help centre, hybrid retrieval with citations | Per-language KBs, gap detection, auto-generated articles, approval workflows |
| **Workflow** | Trigger → condition → action for the ticket lifecycle; the action catalogue needed by T1–T6; dry-run simulation | Full trigger catalogue, scheduled future actions, complex approval chains, cross-module automation |
| **Analytics** | **Instrumented from Sprint 1**, which is not the same as built out. Volume, handling, service level, resolution, CSAT, agent, AI containment and ticket metric families. The semantic layer with versioned metric definitions. Pre-built dashboards for agent, team leader and operations manager. Real-time supervisor view. Daily reconciliation against OLTP. | Custom report builder, scheduled exports, BPO multi-level reporting, interaction analytics at 100%, embedded analytics |
| **Administration** | Tenants, organisations, teams, users, roles, permissions, skills, queues, channels, business hours, SLA policies, statuses, dispositions, tags, custom fields, AI agent configuration, knowledge bases. All versioned. **No configuration change may require a deployment, at MVP or ever.** | Vertical packs, billing administration UI, integration marketplace |
| **Security** | Everything non-negotiable: tenant and organisation isolation with the generated RLS test, encryption in transit and at rest, RBAC with scopes, MFA for admin and supervisor, audit logging with the blocking/spooling split, secrets management, rate limiting, the AI-disclosure ledger, PII detection and redaction pre-persistence, guardrails failing closed | SSO/SAML for customers, SCIM, per-tenant CMKs, break-glass tooling, penetration test remediation, certifications |
| **Observability** | OTel across every service, SigNoz, Langfuse for AI traces, SLO recording rules and alerts, health checks, on-call rotation, runbooks for the top failure modes | Full chaos programme, DR drills at cadence, capacity forecasting |
| **AI governance** | Prompt registry with versioning and pinning, the eval harness covering intent, groundedness, escalation correctness and safety, cost and latency telemetry, per-tenant budgets | Counterfactual hallucination suites, sealed-holdout drift monitoring, model promotion tooling, bring-your-own-key |
| **Billing** | Usage metering and the **Resolution Ledger** — because the ledger *is* the invoice and it cannot be retrofitted onto historical data. Entitlements. | Invoicing (do it manually for the first ten customers), subscription self-service, multi-currency price books, tax |
| **Integration** | Outbound signed webhooks, a documented REST API with an OpenAPI document, and one real integration built with the design partner | Connector marketplace, credential brokerage UI, field-mapping designer, sandbox |
| **Deployment** | One cell (`eu-1`), OpenTofu + Helm + ArgoCD, CI/CD with the quality gates, staging, backups with a tested restore, the documented cell-bootstrap runbook | `za-1`, satellites, hard-localisation cells, multi-region anything |

### Out of scope at MVP, and the reason each is safe to defer

| Deferred | Why it is safe to defer | What we say to a prospect who asks |
|---|---|---|
| **Voice, WebRTC, telephony, recording, transcription** | Triples surface area and triples first-week risk. The digital loop validates the same AI, routing, handover and ticket machinery. | "V1, with a date. Here is the architecture and here is the carrier work already underway." This is credible only if the carrier work genuinely is underway — see Part XXIV. |
| **WFM** | A 20–80 seat digital operation plans in a spreadsheet and knows it. Erlang maths on chat concurrency is also the hardest part of WFM to get right. | "V1. We will import your historical volumes from day one so the forecast has data when it arrives." |
| **QA** | Manual sampling is the status quo; nobody switches platforms *for* QA. But interaction data must be captured from day one so QA has something to score later. | "V1, and everything is already being recorded for it." |
| **Gamification** | Nobody has ever bought a contact-centre platform because of a leaderboard. | "V2." |
| **Customer portal** | Email and chat cover self-service adequately at this size. | "V1." |
| **Outbound and campaigns** | A support-led design partner does not need it. An outbound-led one is the wrong first customer. | "V1 — and it is a reason to choose your second use case with us." |
| **Merge, split, parent/child tickets** | Genuinely useful, genuinely not blocking. Volume at 20–80 seats does not produce enough duplicates. | "V1." |
| **External CRM federation** | Design partners at this size mostly have no CRM worth federating with, or have one we can integrate specifically. | "We will build your specific integration during the pilot." |
| **Certifications** | Necessary for enterprise, not for a design partner who is choosing you on relationship and capability. | "Roadmap, with dates and the controls already in place." Do not claim a certification you do not hold. |
| **Multi-cell, residency options** | The design partner is in a jurisdiction `eu-1` or `za-1` can serve. | "Architecturally ready; we stand up your cell when you need it." |

---

## 15.4 The four stages

| | **MVP** | **V1** | **V2** | **Enterprise** |
|---|---|---|---|---|
| **Defining question** | Will one real contact centre pay for this and run a shift on it? | Can we win a competitive deal without an asterisk? | Can we serve a pan-African BPO across countries? | Can we pass a tier-1 bank's vendor review? |
| **Channels** | Chat, WhatsApp, email | **+ voice, WebRTC, SMS, USSD, Telegram, Facebook, Instagram, X** | + Apple/Google business messaging, video | + customer-specified |
| **AI** | Text agent, email draft-for-approval, Tier 0–2 tools | **+ AI voice agent, agent-assist, Tier 3 approvals, full eval suite, email auto-send** | + BYO-key, per-tenant tuning, proactive AI | + on-premises inference, customer models |
| **Languages** | 4 international + 1 indigenous (text) | **+ self-hosted synthesis for the five TTS-blocked languages; accented-English voice** | + Yoruba, Hausa, Igbo, Shona recognition; dialect handling | + customer-specified |
| **Modules added** | The ten-step loop | WFM, QA, customer portal, campaigns, ticket merge/split, AI ticket intelligence, breach prediction, full integration platform | Gamification, interaction analytics at 100%, BPO multi-level reporting, custom reports, embedded analytics, Temporal, Qdrant | Dedicated cells, hard-localisation, SSO/SCIM, per-tenant CMK, custom SLAs, professional services |
| **Cells** | `eu-1` | **+ `za-1`, `ke-1` and `ng-1` satellites** | + `eg-1` | + dedicated and single-country cells |
| **Availability commitment** | 99.9% | 99.95% | 99.95% | 99.99% voice |
| **Compliance posture** | POPIA and GDPR basics, AI Act Art. 50 disclosure and marking, PCI descoped by exclusion (no card data) | **+ PCI descoping by design (DTMF masking, channel separation), vertical packs, SCC/TIA generator, breach clocks as code** | + per-jurisdiction policy engine at full breadth | + certifications, customer audits, per-country registrations |
| **Certifications** | None claimed | ISO 27001 in progress | ISO 27001 achieved; SOC 2 Type II in progress | SOC 2 Type II; PCI SAQ A |
| **Target customer** | 1–3 design partners, 20–80 seats | Mid-market, 50–300 seats, competitive deals | BPOs and multi-country operators, 500–2,000 seats | Banks, telcos, regulated enterprises |
| **Seats supported** | ~200 | ~2,000 | ~20,000 | ~80,000 |
| **Services live** | ~22 of 37 | ~33 of 37 | 37 | 37 + dedicated deployments |

---

## 15.5 The MVP service set

Twenty-two of the thirty-seven services. The fifteen deferred are named so the deferral is a decision rather than an oversight.

**Live at MVP:** `api-gateway`, `svc-realtime`, `gw-channel`, `svc-conversation`, `svc-email`, `svc-routing`, `svc-presence`, `svc-workflow`, `svc-sla`, `svc-customer`, `svc-ticket`, `svc-knowledge`, `gw-llm`, `svc-ai-orchestrator`, `svc-rag`, `svc-language`, `svc-guardrail`, `svc-aiops`, `svc-analytics`, `job-ingest`, `svc-identity`, `svc-config`, `svc-audit`, `svc-billing`, `svc-notify`, `svc-compliance`, `svc-integration` — plus the apps `web-agent`, `web-admin`, `web-supervisor`, `widget-web`.

That is 27 services, not 22. The honest correction: the platform plane is largely indivisible. `svc-audit` cannot be deferred because audit is non-negotiable; `svc-compliance` cannot be deferred because the AI-disclosure ledger is a legal requirement live since August 2026; `svc-billing` cannot be deferred because the Resolution Ledger cannot be reconstructed from history. **Recognising that the platform plane is a floor rather than a feature set is one of the more useful outputs of writing this part down.**

**Deferred to V1:** `gw-voice`, `svc-telephony`, `svc-recording`, `svc-transcript`, `svc-speech`, `svc-agent-assist`, `svc-wfm`, `svc-qa`, `svc-campaign`, `web-portal`.
**Deferred to V2:** `svc-gamification`.

---

## 15.6 MVP acceptance criteria

Falsifiable, demonstrable, and agreed with the design partner in writing before the pilot begins. The MVP is not done when it is feature-complete; it is done when these are true.

| # | Criterion | Evidence |
|---|---|---|
| 1 | A tenant is provisioned, configured and serving traffic entirely through `web-admin`, with no engineering involvement and no deployment | A recorded provisioning run, timed |
| 2 | A customer contact on each of the three channels reaches an agent, is resolved, and the customer is notified | Three end-to-end journey tests, automated, in CI |
| 3 | The AI resolves at least **40%** of automation-eligible contacts, measured against the canonical denominator, over four consecutive weeks of real traffic | The containment report, reconciled |
| 4 | On handover, the Handover Context Package is complete on every required field, and agents confirm in structured feedback that customers are not repeating themselves | Field-completeness assertion in CI; agent survey |
| 5 | SLA clocks are correct across business hours, holidays, DST and every pause/resume path | The SLA clock test suite, including the DST and calendar-edge cases |
| 6 | Cross-tenant and cross-organisation isolation is proven for every table | The generated isolation test suite, green, non-waivable |
| 7 | AI disclosure is delivered and logged on **100%** of AI-led conversations | The disclosure ledger, audited against the conversation count |
| 8 | No PII or PAN survives in any derived artefact | The redaction fan-out test: a synthetic PAN injected and proven absent from transcript, summary, QA sample, search index, embedding, analytics row, event payload and log |
| 9 | Yesterday's numbers reconcile to zero variance against the OLTP source of truth | The daily reconciliation job, green for 30 consecutive days |
| 10 | The Resolution Ledger reconciles to 100% and every billable resolution is explainable line by line | A ledger export, walked through with the design partner |
| 11 | Platform availability ≥ 99.9% over the pilot period, with SLOs monitored and alerting proven | The SLO dashboard and the incident log |
| 12 | A restore from backup has been performed successfully into a clean environment | The restore drill record |
| 13 | The design partner's agents prefer it to their incumbent, measured rather than asserted | Structured agent feedback, pre- and post- |
| 14 | The design partner signs a paid 12-month contract | The signature |

Criterion 14 is the only one that matters, and criteria 1–13 exist because it will not happen without them.

---

## 15.7 What we lose by cutting voice, stated honestly

This deserves its own section because it is the largest commercial cost of the MVP boundary and it should be argued, not glossed.

| Cost | Magnitude | Mitigation |
|---|---|---|
| Most African contact-centre volume is voice | Large. A digital-only product addresses a minority of the market's contact volume. | Target a digital-first design partner deliberately. They exist — fintechs, e-commerce, insurance digital channels — and they are also the operations most receptive to AI. |
| Cannot compete for an IVR-replacement deal | Significant. This is one of the two most compelling AI value propositions. | Do not pursue those deals until V1. Losing a deal you cannot deliver is cheaper than winning it. |
| The language moat is invisible without voice | Real. Synthesis is where the gap is widest and the differentiation is most vivid. | Demonstrate the tier registry and accented-English recognition on the digital side; publish the synthesis roadmap with the model work visibly under way. |
| Telephony margin — the largest gross-profit line — is absent | Material to unit economics | The MVP's purpose is a signed customer, not a margin profile. Accept it. |
| A prospect may read digital-only as "not a real contact centre platform" | The most dangerous of these, because it is a positioning problem rather than a capability one | Lead with the architecture and the carrier work in progress. Never pretend voice is nearly ready. A specific V1 date backed by visible carrier and speech work reads as discipline; vagueness reads as absence. |

**The counterfactual is worse.** Building voice into the MVP puts first revenue somewhere between four and eight months later, on a bootstrapped runway, and introduces the failure class — a dropped call in front of a new customer — that most reliably ends a pilot. The decision stands.

---

## 15.8 Reconciling the schedule, honestly

Three parts of this blueprint were produced with different methods and they disagree about when the MVP lands. That disagreement is more useful surfaced than hidden.

| Source | Method | First revenue |
|---|---|---|
| Part XVI (roadmap) | Phase-based, with a stated Claude Code productivity multiplier | Month 13, contract at 15.5 |
| Part XVII (sprint plan) | 59 sprints, effort-based and critical-path-based, two independent calculations agreeing | **Month 20** |
| Part XIV (build/buy) | Engineer-months per BUILD subsystem, at 4 engineers | Month 13–14 for a sellable MVP — with an internal arithmetic inconsistency the author flagged |

**The honest position: plan against month 18, and treat anything earlier as upside.** The reasoning: Part XVII's estimate is the most rigorous of the three because it is bottom-up from named sprints with dependencies, and two independent methods within it converged on month 20. Part XVI's month 13 requires a blended productivity multiplier of roughly 3.9× against its own stated ceiling of 2.0–2.5×, which is not credible. But Part XVII also includes the full ticket intelligence and security hardening sprints in its pre-revenue path, and some of those can move behind a paid pilot.

Three consequences follow, and they are the actionable part:

1. **Runway must be modelled against month 18–20, not month 13.** This is roughly six months of additional payroll and it is the difference between a plan and a wish.
2. **Revenue must arrive before the MVP does.** A paid design-partner agreement — paid for access and influence, not for a finished product — signed inside Discovery is the mechanism. Part XXIV specifies it.
3. **The MVP boundary in this part is the lever.** If month 18 is unaffordable, the response is to cut MVP scope further using the ten-step loop in §15.2 as the test, not to assume the team will go faster.

---

## 15.9 What would make us wrong about the MVP

Four ways this scope could be misjudged, each with the cheap early test that would reveal it.

| Risk | Test | Cost of the test |
|---|---|---|
| **Digital-only is unsellable** and every prospect insists on voice | Take the digital-only proposition to ten qualified prospects in the first eight weeks and count how many will sign a paid design-partner agreement | Eight weeks of founder time. This is the single highest-value test in the plan. |
| **40% containment is unachievable** on a real customer's knowledge base | Run the AI loop against the design partner's actual historical tickets and knowledge base before building the desktop | Two weeks, and it can be done with off-the-shelf tooling before any of our own code exists |
| **The SLA and ticket engine is more than an MVP's worth of work on its own** | Build T1–T4 first and measure actual against estimate; the SLA clock is the best available complexity probe in the whole system | Already on the critical path, so the information is free |
| **A single indigenous language at T1 text is not enough differentiation** to win the deal | Ask the ten prospects which language would change their decision, and whether it would change it *now* | Included in the first test |

The first and second tests together cost about ten weeks of founder and one engineer's time, and between them they falsify or confirm the core of this part. Running them before Sprint 1 rather than after Sprint 30 is the most valuable scheduling decision available.
