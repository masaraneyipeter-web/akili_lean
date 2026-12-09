# PART X — QUALITY ASSURANCE, COACHING & GAMIFICATION

**Status:** Conforms to Part 0. Where this document and Part 0 disagree, Part 0 wins.
**Services specified:** `svc-qa`, `svc-gamification` (both Plane 6 — Workforce & Quality).

> **Section-numbering note.** This part is internally numbered **§A.1–§A.15** (Quality Assurance) and **§B.16–§B.23** (Gamification). Those A-series numbers are *local to Part X* and are unrelated to **Annex A**'s §A.1–§A.21, which cover ticketing. When citing this document from elsewhere, always write "Part X §A.n" — never a bare "§A.n" — and read "Annex A §A.n" as ticketing. This collision is noted rather than renumbered because eleven cross-references in Parts XI, XII, XVIII and XXI already point at the A-series here.

---

# SECTION A — QUALITY ASSURANCE (`svc-qa`)

## A.1 Thesis

Traditional QA samples 1–2% of interactions manually. At a 200-seat BPO handling 1,000 contacts per agent per month, a 2% sample is 4,000 evaluations against 200,000 interactions — statistically useless at agent grain and worse at queue, language or intent grain. The sample is also biased, because evaluators pick calls that are convenient or already flagged.

`svc-qa` inverts this. **Every interaction is analysed automatically. Humans review exceptions, calibrate the analyser, and own the consequential decisions.** Three constraints are binding.

| Constraint | Statement | Enforcement |
|---|---|---|
| **C1 — No sole-basis automation** | An AI-generated score is never the sole basis for a consequential decision about a person's employment, pay, incentive eligibility, rating or discipline. Every such decision rests on a human-authored or human-confirmed evaluation attributed to a named evaluator. | Every evaluation carries `authority` ∈ {`ai_advisory`, `ai_confirmed`, `human`}. Only the latter two are exportable to a performance or incentive context. `svc-gamification` rejects points sourced from `ai_advisory`. |
| **C2 — Structural human oversight** | Oversight must be structurally possible, not merely permitted. A policy that says "a human may review" while generating 40,000 reviewable items a month against two evaluators is not oversight. | Exception budget per evaluator FTE is tenant configuration; surfacing is throttled to scheduled review capacity from `svc-wfm`, and suppressed exceptions are counted and reported, never silently dropped. Oversight backlog is an SLO-bearing metric. |
| **C3 — Evidence or nothing** | Every answer, AI or human, cites an exact transcript span, message id, screen event or tool call. An answer without evidence cannot be submitted. | Server-side validation on submit. |

This is a product position as much as an ethics one. Part 0 D7 puts the margin in compliance and language SKUs; an AI-scored QA system whose scores can be contested on evidence is sellable to a bank, a licensed operator and a BPO works council. One whose scores cannot be contested is not.

**Economics.** Amazon Connect lists evaluations at **$12/agent/month** and WFM at **$27/agent/month**; Lorikeet prices Coach QA at **$0.25–$0.30/ticket** (= $250–300 per 1,000 tickets, against a South African agent's fully-loaded **$0.50–$0.70/contact** at R8,500–R12,000/month); Retell sells QA at **$0.10/min**. Our COGS target for 100% analysis is **< $0.005/interaction** (§A.13) — which is what makes an integrated WFM+QA module the defensible part of a $25–$45 seat rather than an add-on that prices us out.

---

## A.2 Scope of evaluation

Anything that produced a durable artefact with a participant is evaluable.

| Object | Artefacts | Grain | Note |
|---|---|---|---|
| Voice call | Recording, diarised transcript, mask windows, hold/transfer events, disposition | Call, legs joined | Masked PCI windows are un-evaluable by construction: N/A, never a failure |
| Chat (widget, WhatsApp, social) | Message stream, latency metadata | Conversation or session | Response-latency questions read session metadata |
| Email | Reconstructed MIME thread | Thread (default) or outbound message | |
| Social message | `gw-channel` envelope | Conversation | Distinct prohibited-phrase set: no PII in public replies |
| Ticket interaction | Timeline, comments, field changes, merges | Ticket, or per-agent ownership segment | Multi-agent tickets segmented; each agent scored on their own segment |
| **AI-agent conversation** | `ai_turn`, tool calls, confidence, guardrail and disclosure records | AI session | Evaluates the AI itself; closes the `svc-aiops` loop (§A.11) |
| Agent-assist usage | Impressions, acceptances, edits, rejections | Interaction | Scored as *appropriate* use, never acceptance rate (§B.18) |
| After-call work | ACW duration, disposition, notes, tags | Wrap segment | Note quality is high-yield, low-controversy LLM scoring |

Evaluating AI agents on the same machinery yields three things: comparable human-versus-AI quality on the same intent; a factual basis for the Verified Resolution determination feeding the Resolution Ledger (Part 0 §0.14); and production-derived regression cases for `svc-aiops`.

---

## A.3 Scorecard model

Part 0 §0.2 principle 1 names scorecards as versioned, auditable tenant data. No scorecard structure, question, weight or algorithm exists in application code.

| Level | Key attributes |
|---|---|
| Scorecard | Scope predicate (interaction type, channel, queue, language set), algorithm, pass threshold and bands, auto-fail policy, evaluator-role requirement, agent-visibility policy |
| Section | Weight, section gate (minimum score for overall pass), required/optional |
| Question | Type, weight, evidence requirement, auto-fail mode, N/A policy, AI-evaluable flag, per-language overrides, guidance, calibration anchors |
| Answer option | Label, value, requires-comment flag |

**Question types.** Binary (yes/no/N/A — full weight or zero); scale (ordinal 1–3/1–4/1–5, proportional); multi-choice single-select (option value × weight); multi-choice multi-select (additive, capped at weight); numeric (bounded, scored by distance from a target band); free text (unscored, for evaluator narrative).

**Auto-fail.** Two modes: `auto_fail_zero` (score forced to 0) and `auto_fail_flag` (score retained, evaluation marked failed). Compliance questions use `auto_fail_flag` — a floor of zeros destroys trend signal.

**N/A.** Three policies: `exclude_from_denominator` (default; weight removed from numerator and denominator), `count_as_pass`, `count_as_fail`. Only the first is permitted on compliance questions, and N/A there requires a comment. Masked PCI windows, calls dropped before the relevant stage and channel-inapplicable questions resolve to N/A from metadata, not evaluator judgement.

| Algorithm | Definition | Use |
|---|---|---|
| Weighted average | Σ(value × weight) ÷ Σ(applicable weight), as a percentage | Default; robust to N/A |
| Points | Absolute earned ÷ absolute available; N/A reduces available | "82 of 100" semantics |
| Percentage-of-perfect | Weighted average with no N/A exclusion | Legacy migration only |
| Section-gated | Any algorithm plus per-section minimums | Compliance-heavy verticals |
| Composite | Weighted combination of sub-scorecards (e.g. 60% quality / 40% compliance), reported jointly and separately | Tenants who must report compliance adherence independently |

Bands default to `fail < 70`, `developing 70–84`, `meets 85–94`, `exceeds ≥ 95`, aligned to the CSAT ≥ 85% benchmark so quality and outcome bands are not in visible contradiction.

**Variants.** Scorecard resolution order: interaction type → channel → queue → language tier → organization → tenant default. First match wins; the resolved `scorecard_version_id` is stamped on the assignment and never re-resolved.

| Change class | Version | Effect on history |
|---|---|---|
| Cosmetic (guidance, order, labels) | Minor | Trend series unbroken |
| Additive (new question at weight 0) | Minor | Comparable |
| Structural (weight, algorithm, threshold, question added/removed with weight) | **Major** | Trend series **broken at the boundary**; `svc-analytics` renders a version marker and refuses a single line across a major boundary unless the tenant explicitly opts into a normalised comparison |
| Compliance item added | Major + effective-from date | Never retrospective |

**Historical scores are never recomputed.** An evaluation is an immutable record of a judgement made under a specific instrument at a specific time; re-scoring history would invalidate every appeal outcome and coaching decision derived from it. Where like-for-like comparison is needed, `svc-qa` offers a *shadow re-score*: the new version run in advisory mode over a historical window, reported as a separately-labelled series that can never be attributed to an agent's record.

---

## A.4 Sampling and selection

Two concepts, conflated by most vendors, kept strictly separate.

| Concept | Definition | Coverage | Authority | Agent-visible |
|---|---|---|---|---|
| **Analysed** | Passed through automated analysis, producing quality signals, compliance checks and an advisory draft | **100%** of eligible | `ai_advisory` | Aggregate signals yes; advisory score only if the tenant enables self-view |
| **Scored** | A submitted evaluation with evaluator attribution | 2–8% plus all exceptions | `human` / `ai_confirmed` | Yes, on release |

Analysis is the measurement system; scoring is the decision system. Only scored evaluations reach performance records, incentive eligibility, coaching mandates and appeals. This separation is what makes C1 enforceable and the volume affordable.

| Method | Mechanism | Purpose |
|---|---|---|
| Random | Seeded, reproducible uniform draw | The only method whose scores are defensible as a population estimate |
| Stratified | Proportional or fixed allocation across agent, team, queue, channel, language, outcome, tenure band, shift, organization | Guarantees a floor per agent (4–8/month) and per language, so T2–T4 languages are not silently unmeasured |
| Targeted | Rule-triggered (below) | Directs attention where a defect is likely |
| Risk-based | Weighted risk score over compliance exposure, transaction value, vulnerability flags, tenure, recent failure rate, queue defect rate; top-N sampled | Concentrates finite review on regulatory and financial exposure |
| Exception | Any analysed interaction with a compliance failure, critical-item failure, low confidence on a critical item, or advisory score below a floor | The primary source of human review volume in steady state |

**Targeted triggers shipped as configuration:** low CSAT (< 3 of 5); AHT above queue P90 (queue baseline, not a global 4–7 min constant); escalated; reopened within 72 h; `akili.sla.breach.occurred`; compliance flag (`akili.compliance.signal.detected`, `akili.ai.guardrail.triggered` — mandatory human review); new hire (< 90 days, 8/month tapering to 4); post-coaching (focused scorecard on the coached items only); transfer chain ≥ 2; excess silence; short-call cluster below queue P5 with a resolved disposition; any T3/T4-language interaction (human-only evaluation, §A.5).

**Anti-bias rules.** No evaluator scores their own team where independence mode is on. Evaluator–agent pairings are equalised over time so one evaluator's idiosyncrasy cannot dominate one agent's record. Targeted volume per agent is capped as a share of their total sample (default 60%): an uncapped targeted plan produces a record composed exclusively of an agent's worst interactions, which is both demoralising and indefensible in an appeal.

---

## A.5 AI-assisted evaluation

| Stage | Owner | Output | Note |
|---|---|---|---|
| 1 Eligibility | `svc-qa` | Eligible / ineligible | Ineligible: consent withheld, jurisdiction prohibits, artefact missing, retention expired, T4 with no transcript |
| 2 Artefact assembly | `svc-qa` | Normalised bundle | `svc-qa` **never triggers STT**; it consumes transcripts produced once by `svc-transcript` (cost argument in §A.13) |
| 3 Redaction verification | `svc-guardrail` | Redacted bundle + attestation | PAN/CVV/PIN, national IDs, bank details. A bundle failing attestation never reaches `gw-llm`; derived QA artefacts are PCI surfaces exactly as transcripts are |
| 4 Evidence extraction | `svc-qa` (Python) | Candidate spans, deterministic detections | Deterministic first: phrase, regex and glossary matching for mandatory statements, prohibited phrases, disclosure and consent wording. Cheap, exact, auditable |
| 5 Screening inference | `gw-llm` cheap tier | Answer + span citation + confidence | 100% of eligible |
| 6 Deep inference | `gw-llm` expensive tier | Answer + citation + confidence + rationale | Exceptions and calibration items only |
| 7 Aggregation | `svc-qa` | Advisory score, band, failed items, exception class | Same algorithm for AI and human answers |
| 8 Exception surfacing | `svc-qa` | `qa_review` work items via `svc-routing` | Throttled to review capacity (C2) |
| 9 Human review | `svc-qa` + `web-supervisor` | Confirmed / adjusted / rejected | Authority upgraded to `ai_confirmed` or `human` |

Every AI answer carries value, an exact span citation (or an explicit "no evidence found"), a confidence with a declared basis per Part 0 §0.10.3, the `svc-aiops` prompt version, the model id, and the `gw-llm` token and cost record. **An AI answer with no citation and a non-neutral value is a defect, not a low-confidence answer.** SLO: **AI evaluation < 90 s per interaction** at 99.5% availability (Part 0 §0.11).

### Detections

| Class | Method |
|---|---|
| Script and disclosure adherence | Deterministic phrase match with LLM semantic-equivalence fallback (agents paraphrase); strict or semantic per tenant |
| Prohibited phrases | Deterministic, per-language lists: guarantees, medical/legal advice, promised outcomes, CSAT solicitation |
| Mandatory statements | Deterministic plus position constraint — order and timing are part of the requirement, not only presence |
| Empathy and tone | LLM against anchored scales, with anchors **authored** per language. Translated anchors produce systematic bias against non-English interactions |
| Active listening | Interruption count, silence handling, acknowledgement, and recap accuracy checked by entailment against earlier customer turns — a mechanical, high-agreement check |
| Knowledge accuracy | `svc-rag` retrieval plus entailment between agent statement and article; produces the knowledge-gap signal in §A.11 where no supporting article exists |
| Resolution confirmation | Explicit confirmation turn plus reopen outcome in window |
| AI-agent-specific | Grounding (every factual claim traced to a tool call or citation), disclosure delivered, escalation honoured on request, guardrail interrupts respected, tool-tier compliance, confidence calibration — one scorecard question per Part 0 §0.10 clause |

### Vertical compliance detections (vertical-pack configuration, never code)

| Detection | Anchor |
|---|---|
| Markers of harm in conversation: **amount and frequency of deposits and wagers, use of multiple payment methods, reversal of withdrawals pending processing, bonus requests** | **MGA Directive 2 of 2018 Art. 17A(1)** — the Directive's own enumerated list |
| Whether the response matched a permitted action: **staff interaction, notifying the player of available tools, imposing limits, or account exclusion** | **MGA Art. 17A(2)** |
| Recognition of **signs of agitation, distress, intimidation, aggression** and other behaviour indicative of problem gambling, and whether the agent acted | **MGA Art. 18(1)–(2)** — staff must be routinely trained and *able to recognise* these signs; a QA question is how that capability is evidenced across a 500-seat floor |
| Self-exclusion: request recognised, effected without persuasion, no marketing or bonus offered, timing per Art. 11(10)–(12) | MGA Art. 11 |
| Reality-check and tool-signposting behaviour | MGA Art. 18A, Art. 10/4(c) |
| The **identify–act–evaluate** cycle: risk identified, action timely, outcome evaluated and recorded | **UKGC LCCP SR code 3.4.3**, in force 31 October 2023. Note the post-consultation position: manual review of decisions affecting customer choice is required *where the customer contests them*, and screening all customers for all vulnerabilities is not required. **No fixed hour or monetary threshold is encoded** — the standard is "timely" and thresholds are the operator's own |
| AML/KYC: verification before sensitive disclosure, source-of-funds handled correctly (bank statements, pay slips, tax returns, financial statements), PEP/EDD escalation, no coaching on how to avoid a check | Market research §6.3. Tipping-off wording is deliberately **not** encoded — unverified in our sources, and requires a primary FATF or national-law citation before becoming a scorecard question |
| PCI: mask window opened before card entry; no PAN/CVV/PIN in transcript, notes, chat, summary or embedding; agent-initiated pause-and-resume not relied on as the control | PCI-DSS Req. 3. Manual pause-and-resume achieves only **80–95% agent compliance** (5–20% of recordings still capture card data), so the question tests *architecture use*, not agent diligence. SAQ D = **329 controls**, SAQ A = **22** |
| Complaint recognised and recorded as a complaint | Vertical pack |
| Financial-advice boundary: information not delivered as advice, no suitability language without a suitability record, no return projections | Vertical pack |
| Vulnerability: distress, self-harm, cognitive difficulty, third-party pressure, bereavement, coercion — detected by `svc-guardrail`; QA evaluates the **agent's response**, never the customer | Part 0 Tier 4 |

**Hard rule.** Vulnerability, wellbeing and self-exclusion *determinations* are Part 0 Tier 4 — prohibited to AI under any configuration. `svc-qa` never concludes that a customer was vulnerable; it concludes that a signal was present and evaluates whether the agent followed the configured protocol.

### Calibrating the AI evaluator

The evaluator is a governed model in `svc-aiops` with a prompt version, eval suite and promotion gate (Part 0 §0.10.8).

| Element | Method |
|---|---|
| Golden set | Per tenant, per scorecard version, per language: ≥ 150 interactions (T1), 100 (T2), 60 (T3), each scored blind by **three** qualified evaluators with disagreements resolved in a recorded adjudication. The adjudicated answer set, not any individual's, is the label |
| Composition | Stratified for failure, not the mode: ≥ 20% failing, ≥ 10% containing a compliance failure, ≥ 10% N/A-heavy, every in-scope channel represented. A golden set of typical calls certifies nothing |
| Agreement target | **Cohen's κ > 0.7** between AI and human, **per question, per language** — the `svc-qa` correctness SLO. Aggregate κ hides a single unusable question |
| Question gating | κ ≤ 0.7 automatically demotes the question to advisory, excluded from the advisory score and from exception triggering, until re-certified |
| Score-level | Mean absolute error ≤ 5 points and band agreement ≥ 85%. A passing κ with a systematic 6-point offset is still unusable for banding |
| Drift | Weekly rolling κ from a blind audit stream (random 1% of AI evaluations scored blind by humans), plus distributional drift on answer proportions, confidence and citation-found rate. A 0.05 absolute κ drop or a 10% fail-rate shift opens an investigation and freezes prompt promotion |
| Regression gate | Any prompt, model or rubric change re-runs the golden set; no question may regress by more than 0.03 κ |
| Per-language | κ, MAE and citation-found rate reported per language, never aggregated — T2–T4 transcripts carry higher WER and the evaluator inherits that error |

**Binding language rule.** For **T3 and T4** languages (Part 0 §0.9 — Xhosa, Shona, Wolof, currently-T3 Yoruba/Hausa/Igbo, and all T4 including Ndebele, which has no vendor STT support anywhere), **AI evaluation is advisory only**. It may surface an exception; it may never produce a released score, an `ai_confirmed` evaluation, an auto-fail, or an input to `svc-gamification`. For T4 with no reliable STT there is no transcript, and the only instrument is human evaluation of audio. Attempting T4 AI evaluation is a defect, not a degradation.

---

## A.6 Human QA workflow

The evaluator workspace is a `web-supervisor` mode (with a self-review mode in `web-agent`): media and transcript left with synchronised playback, scorecard right, evidence panel below.

| Capability | Requirement |
|---|---|
| Evidence playback | Waveform with utterance segmentation, click-to-seek from any span, variable rate, silence and overtalk markers, mask windows rendered as unplayable blocks |
| Transcript sync | Bidirectional; redaction rendered as redaction, never as missing text |
| Side-by-side scorecard | Guidance and anchors inline; AI draft answer, cited span and confidence shown adjacent to the human field, **not pre-filled** where the tenant has anchoring concerns (pre-fill raises throughput and lowers independence — the trade-off is the tenant's and is recorded) |
| Evidence capture | Span selection attaches an immutable snapshot: span text, offsets, transcript version, redaction state at capture. Later re-transcription or retention deletion cannot orphan or alter captured evidence — this is what makes evidence dispute-resistant |
| Screen/context replay (V2) | Correlated screen recording and CRM events for process-adherence questions |
| Keyboard-first | Evaluation throughput is the binding constraint on C2; a mouse-driven scorecard halves it |

| State | Meaning | Transitions |
|---|---|---|
| `pending` | Assignment unclaimed | `claimed`, `expired`, `cancelled` |
| `ai_drafted` | AI complete, awaiting human action | `claimed`, `auto_released` (advisory only), `cancelled` |
| `claimed` / `in_progress` | Held / partially answered, autosaved | `in_progress`, `submitted`, `pending`, `expired` |
| `submitted` | Complete, awaiting release policy | `released`, `returned`, `voided` |
| `released` | Visible to agent; appeal window open | `acknowledged`, `appealed`, `finalised` |
| `acknowledged` | Agent has seen it | `appealed`, `finalised` |
| `appealed` | Appeal open | `amended`, `upheld` |
| `amended` / `upheld` | Appeal changed / did not change the score | `finalised` |
| `finalised` | Immutable; exportable to performance context | terminal |
| `voided` | Withdrawn for cause with mandatory reason | terminal; excluded from statistics, retained in audit |

**An evaluation is never edited in place after release.** Corrections create a superseding evaluation linked to the original; both are retained. This is the only design that survives an appeal process.

**Batch review.** Steady-state human work is adjudicating AI drafts, grouped by shared characteristic (same failed question, queue, agent or detection). Three actions: **confirm** (AI answers accepted → `ai_confirmed`), **adjust** (answers overridden with per-answer reason → `ai_confirmed` with override record), **reject** (draft discarded → `human` or no evaluation). Every override and rejection is a labelled calibration signal. A question rejected above a configured rate (default 15%) raises `akili.qa.evaluator.drift_detected` against the **rubric**, not the evaluator.

**Evaluator productivity metrics** — for capacity and reliability, explicitly not an evaluator incentive scheme: evaluations per productive hour by mode; MHT per evaluation by channel and scorecard; confirm/adjust/reject mix (AI trust and rubric health); override rate per question; κ against calibration sets; score-distribution deviation from peer mean normalised for assigned mix; appeal overturn rate; evidence-completeness rate; and median interaction-close-to-release time — a score released 30 days late has no coaching value.

---

## A.7 Calibration

Calibration makes the number mean the same thing regardless of who or what produced it. It is scheduled work in `svc-wfm`, counted as internal shrinkage inside the **30–35%** band (32.5% default).

**Session mechanics.** 5–8 interactions per session, deliberately mixed: two clear pass, two clear fail, two genuinely ambiguous, one compliance-critical, one N/A-heavy; sets curated and never reused with the same participants. All participants — evaluators, team leaders, QA lead and **the AI evaluator running the same scorecard version** — score blind. Analysis identifies the questions and participants driving disagreement; discussion covers only the low-agreement questions, because discussing agreed questions wastes the session. Outputs: an adjudicated answer per question with rationale, guidance amendments (minor version) where the disagreement was caused by ambiguous wording, evaluator coaching actions, golden-set candidates, and an AI agreement data point.

| Statistic | Use | Threshold |
|---|---|---|
| Cohen's κ | Evaluator vs adjudicated; AI vs adjudicated; evaluator vs evaluator | **> 0.7** target; < 0.6 triggers mandatory evaluator coaching; **< 0.4 suspends release authority** |
| Krippendorff's α | Multi-rater agreement across the panel with ordinal and missing data — the correct statistic for > 2 raters | ≥ 0.7 panel, reported per question |
| Weighted κ | Ordinal scales, where 4-vs-5 ≠ 1-vs-5 | ≥ 0.75 |
| Score MAE / band agreement | Practical impact of disagreement | ≤ 5 points; ≥ 85% |

| Drift type | Signal | Response |
|---|---|---|
| Evaluator leniency/severity | Rolling mean score, normalised for assigned mix, vs panel mean | Alert at 1.5σ; mandatory calibration; evaluations in the window flagged for the appeal panel |
| Evaluator–evaluator | Pairwise κ trending down | Targeted calibration on the divergent questions |
| AI–human | Rolling κ from the 1% blind audit stream and sessions | Question demotion, prompt-version freeze, `svc-aiops` regression run |
| Rubric | Rising override or N/A rate on a question | Guidance amendment or question retirement |
| Population | Score distribution moves with no corresponding CSAT/FCR move | Investigate as measurement drift before treating it as performance change |

**Cadence (defaults; floors are not waivable).** Full session weekly for the first 8 weeks of a new scorecard version then fortnightly, floor monthly. Compliance-scorecard calibration monthly with a compliance owner present, non-waivable in regulated verticals. AI blind audit continuous at 1% (floor 0.5%). Golden-set re-run on every prompt/model/rubric change plus quarterly. New evaluator certification before release authority: κ ≥ 0.7 on two consecutive certification sets. Language-capability re-validation quarterly, aligned to the Part 0 §0.9 `svc-aiops` capability probe.

---

## A.8 Appeals

Appeals are load-bearing. Where a model produced the first draft of a judgement about a person's work, the appeal is what converts "the computer said so" into a defensible decision; it is what makes C1 true in practice rather than on paper, and its statistics are the cheapest available measure of evaluator and evaluator-model quality. A QA system without appeals does not develop a trust problem later — agents disengage from coaching immediately.

| State | Actor | SLA |
|---|---|---|
| `open` | Agent, within the appeal window (default 5 business days from release) | — |
| `triage` | QA lead | 1 day |
| `under_review` | Independent reviewer — never the original evaluator, the agent's line manager, or the agent | 3 days |
| `escalated` | Panel of 2 evaluators + compliance owner where applicable (compliance item, auto-fail, contested evidence, repeat appeal on the same question) | 5 days |
| `awaiting_agent` | Agent | 2 days, then auto-return to review |
| `decided` → `closed` | Reviewer / panel | **≤ 10 business days total** |

Escalation to the tenant's QA owner at day 7; automatic `upheld_in_agent_favour` on any appeal untouched at day 15. An appeal process that can be starved is not an appeal process.

**Evidence.** The agent supplies the contested question(s), a reason (evidence misread, wrong interaction, wrong agent, guidance misapplied, mitigating circumstance, system defect, N/A should apply) and a supporting reference where available. The reviewer supplies an independent re-answer with fresh citations, an explicit finding on whether the original evidence supported the original answer, and — where the original was `ai_confirmed` — an explicit finding on whether the AI citation was accurate.

| Outcome | Effect |
|---|---|
| `upheld` | Original stands, reason recorded |
| `amended_partial` / `amended_full` | Superseding evaluation issued; score recomputed under the **same** scorecard version |
| `voided` | Withdrawn (wrong agent, wrong interaction, defective artefact); excluded from statistics, retained in audit |
| `escalated_to_process` | The agent was right and the **scorecard or guidance** was wrong; amendment raised and all evaluations in the affected window reviewed |

`escalated_to_process` is the most valuable outcome and the one most systems cannot express: one agent's successful appeal against a badly-worded question is evidence that everyone scored on it was scored wrongly.

**Audit and downstream.** Every appeal writes an immutable `svc-audit` record: appellant, timestamped states and actors, evidence, reviewer identity and independence attestation, per-question decisions with rationale, before/after score, and the original evaluation's authority. Events: `akili.qa.appeal.raised`, `akili.qa.appeal.resolved`. Consequences are automatic — an amended evaluation reverses derived `svc-gamification` points by reversal entry; a voided evaluation leaves trend series and coaching triggers; overturn rate is attributed to the original evaluator and, for `ai_confirmed`, to the AI's quality metrics. **Overturn rate above 20% on `ai_confirmed` evaluations for any question demotes that question to advisory.**

---

## A.9 Coaching

The design bias throughout is measured behaviour change, not sessions delivered.

| Entity | Grain | Key attributes |
|---|---|---|
| Coaching plan | One agent, one focus, one time-box | Trigger source, target behaviours as scorecard question ids, **baseline**, **target**, planned sessions, linked content versions, owner, state, effectiveness outcome |
| Coaching session | One occurrence | `svc-wfm` slot, duration, agenda, evidence reviewed (interactions and spans), agreed actions, agent acknowledgement, coach notes, follow-up date |

A plan cannot be created without a baseline and a target measurement. This single constraint eliminates most coaching theatre.

| Trigger | Condition | Default plan |
|---|---|---|
| Score trend | 3-evaluation rolling mean below band floor, or a > 10-point decline against the agent's own 90-day baseline | Broad, 3 sessions / 4 weeks |
| Specific failed item | Same question failed in ≥ 2 of last 5 | Focused, 1 session + follow-up evaluation |
| Compliance auto-fail | Any | **Mandatory same-week session** with a compliance-qualified coach; non-deferrable |
| Customer complaint | Complaint linked to the interaction | Focused; evidence includes the complaint text |
| **AI-detected pattern** | A quality signal recurring across *analysed* (not necessarily scored) interactions — e.g. resolution confirmation missing across 40 analysed chats | Focused. The highest-value trigger, and only possible because analysis is 100% |
| New-hire curriculum | Weeks 1, 2, 4, 8, 12 | Curriculum plan |
| Post-incident | SLA breach, escalation or transfer cluster | Process plan |
| Peer-positive | Consistently strong on a question where the team is weak | Reverse plan: the agent delivers a team share, recorded as recognition (§B.17) |

**Scheduling against the coverage curve.** `svc-qa` does not book time; it requests it. It publishes a coaching demand (agent, duration, coach, urgency, deadline); `svc-wfm` returns intervals whose staffing surplus exceeds requirement at target service level, respecting the **78%** occupancy target and the **85%** hard-cap warning — above 85% CSAT decline and an attrition spike within 90 days are reliable, and coaching booked into an over-occupied interval makes both worse. `svc-qa` books, or escalates if no slot precedes the deadline. Mandatory compliance coaching **overrides** the coverage constraint and is booked regardless, with the impact surfaced to the intraday manager rather than hidden. Booked coaching becomes a `svc-wfm` scheduled activity inside the shrinkage model, so the forecast that produced the surplus already contained the coaching load. **Coaching that is not in the shrinkage model is coaching that will be cancelled** — the commonest failure of QA programmes on high-occupancy floors.

**Content, acknowledgement, follow-up.** Plans link to `svc-knowledge` articles **by version**, so the record shows what the agent was actually taught. Agent acknowledgement is captured with a timestamp; a plan cannot close without it, and a disagreement recorded at acknowledgement is a first-class field. Follow-up is a generated targeted sampling rule: N post-session interactions in scope, scored on a focused scorecard containing the coached questions, compared pre-baseline to post-measurement under the same scorecard version.

| Effectiveness metric | Definition |
|---|---|
| Item-level improvement | Post-coaching pass rate on the coached question(s) minus baseline, same scorecard version — the only direct measure |
| Sustained improvement | Same at 30 and 90 days; distinguishes coaching from an attention effect |
| Coach effectiveness | Mean item improvement across a coach's plans, normalised for baseline severity and agent tenure — identifies coaches who are effective versus merely busy |
| Content effectiveness | Improvement grouped by linked article; identifies articles that do not teach |
| Trigger precision | Share of plans from a trigger that produced improvement; retires triggers that generate work without effect |
| Time-to-coach | Interaction close → session held; coaching value decays fast |
| Coaching volume | Sessions delivered — reported **for capacity only**, never a coach performance metric and never an input to gamification |

---

## A.10 Compliance monitoring

A separate pipeline from quality scoring, running on 100% of eligible interactions, producing pass/fail/N-A checks against specific obligations rather than a graded score, with different retention, visibility, escalation and consumer (`svc-compliance` and the compliance function, not the line manager).

| Check | Verified | Anchor | Failure |
|---|---|---|---|
| AI disclosure | Delivered at conversation open, correct locale and channel form, exact text and timestamp reconciled against the immutable `svc-compliance` disclosure record | **EU AI Act Art. 50**, enforceable since **2 August 2026**, penalties to **€15m / 3% turnover**; Part 0 §0.10.1 makes it non-disableable | **P1 platform defect** — `svc-compliance` disclosure coverage SLO is 100% |
| Synthetic-audio marking | TTS output machine-readably marked and verifiable via the verification endpoint | Art. 50 marking duty, extending to **2 December 2026** for already-deployed generative systems | P1 platform defect |
| Consent capture | Recording, processing and purpose consent captured and current, reconciled against `svc-customer` state at interaction time | Per-jurisdiction | Recording quarantine; DSAR exposure |
| PCI handling | Mask window opened before card entry; no PAN/CVV/PIN in transcript, notes, summary, chat or embedding; pause-and-resume not the relied-on control | PCI Req. 3; SAQ D (329 controls) vs SAQ A (22) is the largest compliance-cost lever available to the buyer (Part 0 D7) | Any unredacted PAN is P1 with an immediate purge across recording, transcript, summary, QA artefact and vector index |
| RG intervention | Marker present; identified; action timely and of a permitted type; outcome evaluated and recorded — the full **identify–act–evaluate** cycle | **UKGC SR 3.4.3**; **MGA Art. 17A(1)–(2)**, **18(2)** | Compliance escalation, mandatory human review, never auto-closed by AI |
| Self-exclusion | Request recognised and effected; no marketing or bonus offered; no persuasion attempted | MGA Art. 11; Part 0 Tier 4 prohibits AI reversal under any configuration | P1 licence-risk event |
| AML/KYC | Verification preceded sensitive disclosure; escalation where required | §6.3 | Compliance escalation |
| Complaint recording | An expressed complaint was recorded as a complaint | Vertical pack | Compliance escalation |
| Advice boundary | Information not delivered as advice | Vertical pack | Compliance escalation |

**The immutable evidence trail.** **MGA Art. 19 requires a clear and detailed audit trail of player interactions retained at least two calendar years.** PCI Req. 10 independently requires ≥ 1 year of logs with 3 months immediately searchable. These collide with POPIA/GDPR minimisation and with hard localisation in Rwanda (Law 058/2021 Art. 50), Zambia (DPA 2021 s.70(1), covering *processing*) and Ethiopia (Proclamation 1321/2024). Part 0 D4 applies unchanged: retention is a per-tenant, per-jurisdiction, per-data-class matrix enforced by the storage layer, and a hard-localisation jurisdiction gets a cell or gets no service.

For `svc-qa`: compliance checks and evidence are written to `svc-audit`'s hash-chained append-only log, with the QA record referencing the audit entry rather than the reverse. Compliance checks carry the **regulatory** retention class of their vertical (≥ 2 calendar years for MGA-scoped player interactions) independently of the interaction's own class, so a recording may be deleted on schedule while the check and its evidence persist. Evidence is a **snapshot, not a pointer**, so shorter-retention deletion cannot orphan the compliance record. `svc-compliance` legal hold suspends deletion across the interaction and every derived artefact. Regulator-ready export produces the per-player interaction trail with timestamps, agent identity, markers detected, actions taken, disclosure records and evaluation outcomes. Every AI-authored answer retains model id, prompt version and cost record, so a regulator asking "who decided this" gets a complete answer.

---

## A.11 Trend analysis, dashboards and the feedback loops

Aggregation runs in ClickHouse via `svc-analytics`; `svc-qa` owns the metric semantics.

| Grain | Measures |
|---|---|
| Agent | Mean score, band distribution, per-question fail rate, auto-fails, appeal and overturn rate, coaching plans, item improvement |
| Team | The above plus **within-team dispersion** — a mean of 88 with σ 14 is a different management problem from σ 3 |
| Queue | Per-question fail rate, knowledge-gap rate, correlation with CSAT/FCR/AHT |
| Channel | Question applicability; fail-rate differences indicating a channel-inappropriate scorecard |
| Language | Score, κ, WER, citation-found rate — **always rendered with the tier and evaluator quality attached**; an unlabelled T1-vs-T3 score comparison is a misleading chart |
| Category | Detection and compliance-check trend, recurrence, agent concentration versus population-wide |
| Tenant / organization | Composite quality index, compliance pass rate, coverage (% analysed, % scored), oversight backlog |

**Root-cause linkage.** A failed question is a symptom, attributed to one of four causes with different destinations: **agent skill** (concentrated on one agent against a healthy team baseline) → coaching plan; **knowledge gap** (accuracy failures where `svc-rag` found no supporting or a stale article) → `svc-knowledge` gap detection with the failing interactions attached; **process defect** (population-wide on one queue, intent or workflow step) → process owner and `svc-workflow` change request; **instrument defect** (high override or N/A rate, low κ, or a successful `escalated_to_process` appeal) → scorecard amendment. **Population-wide failure is never coached** — coaching a whole queue for a process defect is the classic anti-pattern and the fastest way to lose agent trust.

**QA → training.** Failed items aggregate into training demand by question, queue and language. New-hire curricula are generated from the actual 90-day failure distribution rather than a static syllabus, and each module carries the item-level improvement it has historically produced, so ineffective modules are visible and retired.

**QA → `svc-aiops`.** This loop compounds; every AI-agent evaluation failure becomes a governance artefact.

| QA finding on an AI conversation | `svc-aiops` artefact |
|---|---|
| Ungrounded factual claim | Hallucination regression case tagged to intent and prompt version; feeds the `svc-ai-orchestrator` **< 2%** hallucination SLO |
| Missed or late escalation | Escalation regression case; feeds the **> 95%** correct-escalation SLO |
| Disclosure defect | Art. 50 regression case; blocking gate on prompt promotion |
| Guardrail bypass | `svc-guardrail` test case |
| Tool-tier violation (Tier 2/3 action without required confirmation or approval) | Tool-contract regression case; P1 |
| Confidence miscalibration (high confidence, wrong answer) | Calibration dataset entry; adjusts per-intent, per-language thresholds |
| Knowledge failure | `svc-rag` retrieval regression case plus a `svc-knowledge` gap |
| T3/T4 language failure | Language-capability probe input; may demote a tier |

Promotion of any prompt version or model is gated on the accumulated **production-derived** regression suite, not only the synthetic one.

---

## A.12 Data model

Conceptual entities; every table carries `tenant_id` and `organization_id` with RLS per Part 0 §0.6. Volumes for a reference tenant of 500 agents × 1,000 contacts/month = 500k interactions/month.

| Entity | Grain | Key fields | Volume / month | Retention |
|---|---|---|---|---|
| `qa_scorecard` | Instrument | Scope predicate, algorithm, thresholds, bands, owner, state, current version | tens | Config, indefinite |
| `scorecard_version` | Published version | semver, effective_from/to, change class, changelog, published_by | low hundreds | Config, indefinite |
| `scorecard_question` | Question in a version | Section, order, type, options, weight, auto-fail mode, N/A policy, ai_evaluable, per-language overrides, guidance, anchors | thousands | Config, indefinite |
| `qa_assignment` | Unit of evaluation work | Interaction ref, agent, scorecard version, sampling reason, evaluator, state, due_at, work_item ref | ~40k | Operational, 2 yr |
| `qa_evaluation` | One evaluation by one authority | Assignment, authority, evaluator or model id, prompt version, score, band, pass/fail, auto-fail set, state, released_at, finalised_at, supersedes | **500k advisory + ~40k consequential** | Consequential 2–7 yr; advisory 90–180 d |
| `qa_answer` | One answer | Evaluation, question, value, na, confidence, citation ref, override_of, override_reason | **~10m** | Follows parent; partitioned |
| `qa_evidence` | Captured span | Answer, artefact type and id, transcript version, offsets, snapshot text, redaction state, hash | ~12m | Follows parent; compliance evidence follows regulatory class |
| `qa_appeal` | One appeal | Evaluation, appellant, reason, states, reviewer, independence attestation, per-question decisions, outcome, audit ref | low hundreds | 7 yr |
| `calibration_session` | One session | Scorecard version, facilitator, participants, interaction set, window, agreement statistics, amendments raised | tens | 3 yr |
| `calibration_score` | Participant's answers in a session | Session, participant (human or model), answers, deviation from adjudicated | thousands | 3 yr |
| `coaching_plan` | Agent × focus × time-box | Trigger, target questions, baseline, target, owner, state, effectiveness, linked content versions | low thousands | 3 yr |
| `coaching_session` | Occurrence | Plan, WFM slot, held_at, duration, evidence refs, actions, acknowledgement, agent comment | low thousands | 3 yr |
| `compliance_check` | Obligation × interaction | Check type, result, evidence refs, severity, escalation state, regulatory class, audit ref | **~1.5m** | **≥ 2 calendar years** (MGA Art. 19); PCI ≥ 1 yr, 3 mo hot |
| `quality_signal` | Machine observation × interaction | Signal type, value, confidence, span refs, model/prompt version | ~5m | 180 d hot, then aggregate-only |
| `evaluator_profile` | Evaluator | Certifications, authorised scorecards, release authority, reliability history, drift state, capacity | tens | Indefinite |

`qa_evaluation`, `qa_answer`, `qa_evidence`, `quality_signal` and `compliance_check` are `pg_partman` time-partitioned and projected to ClickHouse by `job-ingest`. `quality_signal` at ~5m rows/month is the volume driver and the first candidate for ClickHouse-primary storage with Postgres holding only the exception subset — a V2 decision, contained because no other service reads these tables (Part 0 §0.2 principle 3).

| Role | Own evals | Team evals | All evals | Advisory scores | Appeals | Scorecard config | Compliance checks |
|---|---|---|---|---|---|---|---|
| Agent | read (released) | none | none | none by default | raise own | none | none |
| Team leader | — | read, evaluate | none | own team | review (not own team's own evaluations) | none | own team failures |
| QA evaluator | — | per authorisation | where authorised | read | review where independent | propose | read |
| QA lead | — | read | read | read | triage, panel | author, publish | read |
| Compliance owner | — | — | compliance dimensions only | read | compliance panel | compliance sections only | read all, attest |
| Tenant admin | — | — | aggregate; no answer-level read without an audited purpose | aggregate | — | author | aggregate |

**An agent must never read another agent's evaluations, answers, evidence or advisory scores** — enforced at the service boundary and by RLS, with a mandatory test (§A.15).

---

## A.13 Component reference — `svc-qa`

| Attribute | Detail |
|---|---|
| Purpose | Own the quality instrument, the analysis of 100% of interactions, human evaluation, calibration, appeals, coaching and continuous compliance monitoring |
| Language | TypeScript (NestJS) domain and API; Python (FastAPI) scoring pipeline — Part 0 §0.5 |
| Inputs | `svc-transcript`, `svc-recording`, `svc-conversation`, `svc-email`, `svc-ticket`, `svc-ai-orchestrator`, `svc-guardrail`, `svc-compliance`, `svc-agent-assist`, `svc-analytics` (CSAT, outcomes), `svc-wfm` (schedules, coverage), `svc-identity`, `svc-config` |
| Outputs | Evaluations, answers, evidence, advisory scores, compliance checks, quality signals, coaching plans and sessions, calibration statistics, appeal records; regression cases to `svc-aiops`; gaps to `svc-knowledge`; quality gates to `svc-gamification`; metrics to `svc-analytics`; audit to `svc-audit` |
| Hard dependencies | Postgres, NATS JetStream, Valkey, `gw-llm`, `svc-guardrail`, `svc-identity`, `svc-config`, `svc-audit` |
| Soft dependencies | `svc-wfm`, `svc-knowledge`, `svc-rag`, `svc-aiops`, `svc-analytics`, `svc-routing` |
| SLO | **99.5%** availability; **AI evaluation < 90 s/interaction**; **Cohen's κ > 0.7** AI/human agreement (Part 0 §0.11). Internal: exception surfacing < 5 min from analysis; release p95 < 200 ms; oversight backlog < 2× daily review capacity |
| Cost budget | ≤ **$0.005** per interaction analysed; ≤ **$0.05** per interaction deep-scored (Part 0 §0.2 principle 8) |

### Key APIs

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/scorecards` | Create a scorecard |
| POST | `/v1/scorecards/{id}/versions` | Draft a version; returns computed change class |
| POST | `/v1/scorecards/{id}/versions/{v}/publish` | Publish with effective-from; validates compliance-section rules |
| GET | `/v1/scorecards/resolve` | Resolve the applicable version for an interaction context |
| POST | `/v1/sampling-plans` | Create or update a sampling plan |
| POST | `/v1/sampling-plans/{id}/dry-run` | Project volume and per-agent/per-language coverage before activation |
| POST | `/v1/assignments` | Create assignments (manual or plan-driven) |
| POST | `/v1/assignments/{id}/claim` | Claim an assignment |
| POST | `/v1/evaluations` | Open an evaluation against an assignment |
| PATCH | `/v1/evaluations/{id}` | Autosave answers and evidence |
| POST | `/v1/evaluations/{id}/submit` | Submit; validates evidence completeness (C3) and N/A policy |
| POST | `/v1/evaluations/{id}/release` | Release to agent; opens the appeal window |
| GET | `/v1/evaluations/{id}` | Read evaluation with answers, evidence, authority |
| POST | `/v1/evaluations/{id}/void` | Void with mandatory reason |
| POST | `/v1/evaluations/batch-confirm` | Confirm, adjust or reject AI drafts in bulk |
| POST | `/v1/analysis/requests` | Force analysis (backfill, re-analysis after a redaction fix) |
| GET | `/v1/quality-signals` | Query machine observations |
| POST | `/v1/appeals` | Raise an appeal |
| POST | `/v1/appeals/{id}/assign` | Assign a reviewer; validates independence |
| POST | `/v1/appeals/{id}/decision` | Record per-question decisions and outcome |
| POST | `/v1/calibration-sessions` | Create a session with its interaction set |
| POST | `/v1/calibration-sessions/{id}/scores` | Submit blind answers |
| GET | `/v1/calibration-sessions/{id}/agreement` | κ, weighted κ, Krippendorff's α, dispersion, per question |
| POST | `/v1/calibration-sessions/{id}/adjudicate` | Record adjudicated answers and amendments |
| GET | `/v1/evaluators/{id}/reliability` | Reliability and drift history |
| POST | `/v1/golden-sets/{id}/runs` | Run the AI evaluator against a golden set; returns per-question κ, MAE, band agreement |
| GET | `/v1/agreement/summary` | Agreement by question, language, version; question demotion state |
| POST | `/v1/coaching-plans` | Create a plan (baseline and target required) |
| POST | `/v1/coaching-plans/{id}/sessions` | Request a session; negotiates a slot with `svc-wfm` |
| POST | `/v1/coaching-sessions/{id}/complete` | Record outcome, actions, evidence |
| POST | `/v1/coaching-sessions/{id}/acknowledge` | Agent acknowledgement with optional comment |
| GET | `/v1/coaching-plans/{id}/effectiveness` | Baseline vs post vs 30/90-day |
| GET | `/v1/compliance-checks` | Query by type, result, severity, window |
| POST | `/v1/compliance-checks/{id}/attest` | Compliance-owner attestation |
| GET | `/v1/compliance-checks/export` | Regulator-ready evidence export |
| GET | `/v1/analytics/trends` | Trend series with version-boundary markers |

### Events

Emitted (`akili.qa.evaluation.completed` and `akili.qa.appeal.raised` are canonical in Part 0 §0.7; the rest are extensions in the mandated `akili.<domain>.<entity>.<action>` form):

| Event | When | Consumers |
|---|---|---|
| `akili.qa.scorecard.published` | Version goes live | `svc-analytics`, `svc-config`, `web-admin` |
| `akili.qa.assignment.created` | Assignment created | `svc-routing` (creates a `qa_review` work item), `svc-notify` |
| `akili.qa.analysis.completed` | 100%-analysis pass done | `svc-analytics`, internal exception surfacing |
| `akili.qa.evaluation.completed` | Evaluation submitted | `svc-analytics`, `svc-gamification` (consequential only), `svc-wfm` |
| `akili.qa.evaluation.released` | Released to agent | `svc-notify`, `web-agent` |
| `akili.qa.evaluation.voided` | Voided | `svc-analytics`, `svc-gamification` (reversal) |
| `akili.qa.score.adjusted` | Superseding evaluation changes a score | `svc-gamification`, `svc-analytics` |
| `akili.qa.appeal.raised` / `akili.qa.appeal.resolved` | Appeal opened / decided | `svc-notify`, `svc-audit`, `svc-gamification`, `svc-analytics` |
| `akili.qa.calibration.completed` | Session adjudicated | `svc-aiops`, `svc-analytics` |
| `akili.qa.evaluator.drift_detected` | Evaluator, AI or rubric drift threshold crossed | `svc-notify`, `svc-aiops` |
| `akili.qa.coaching_plan.created` / `akili.qa.coaching_session.completed` | Plan created / session held | `svc-wfm`, `svc-notify`, `svc-qa` (follow-up sampling) |
| `akili.qa.compliance_check.failed` | Compliance check fails | `svc-compliance`, `svc-notify`, `svc-audit` |
| `akili.qa.quality_signal.detected` | Notable machine observation | `svc-analytics`, `svc-agent-assist` (V2 nudges) |
| `akili.qa.ai_evaluation.rejected` | Human rejects an AI draft | `svc-aiops` (label), drift metrics |

Consumed: `akili.conversation.conversation.closed`, `akili.voice.call.ended`, `akili.voice.recording.available`, `akili.voice.dtmf.masked`, `akili.speech.transcript.completed` (extension), `akili.email.thread.matched`, `akili.ticket.ticket.resolved`, `akili.ticket.ticket.escalated`, `akili.sla.breach.occurred`, `akili.ai.session.started`, `akili.ai.turn.completed`, `akili.ai.tool_call.executed`, `akili.ai.confidence.below_threshold`, `akili.ai.guardrail.triggered`, `akili.ai.disclosure.delivered`, `akili.ai.resolution.claimed`, `akili.compliance.signal.detected`, `akili.customer.consent.changed`, `akili.wfm.adherence.breached`.

### Failure modes

| Failure | Behaviour | Recovery |
|---|---|---|
| Transcript unavailable or partial | `analysis_deferred`, retried with backoff to 24 h, then `analysis_unavailable` with reason. **Never score against a partial transcript** | Backfill on `akili.speech.transcript.completed` |
| Redaction attestation fails | Bundle rejected, nothing sent to `gw-llm`, P1. **Fail closed** — an unredacted bundle reaching an LLM is a PCI and data-protection incident | Redaction fix, forced re-analysis |
| `gw-llm` unavailable or budget hard-stop | Analysis queues on a durable JetStream consumer; deterministic detections and phrase checks continue and are released alone; human sampling unaffected. QA degrades to deterministic + human, never to nothing | Drain on recovery; SLO breach recorded |
| Screening model κ drop | Affected questions auto-demoted to advisory; exception surfacing falls back to deterministic and metric triggers | Prompt/model rollback — one API call (Part 0 §0.10.8) |
| Exception volume exceeds review capacity | Surfacing throttled by risk score; suppressed exceptions counted and reported. **Compliance-severity exceptions are never throttled** | Capacity or threshold change, both audited |
| Calibration cadence missed | The miss is itself an alert; evaluations released in the uncalibrated window are flagged and become appealable without an evidentiary burden on the agent | Session plus retrospective review |
| Scorecard published with a defect | `escalated_to_process` appeal triggers review of all evaluations in the window | Amendment plus bulk void where warranted |
| Cross-tenant or cross-agent leak | CI blocks deploy; in production P1 and immediate revocation | Mandatory non-waivable test (Part 0 §0.13.3) |
| Retention conflict (deletion vs MGA Art. 19 / PCI Req. 10) | Regulatory retention wins on the compliance record; the interaction artefact deletes on its own schedule; both recorded | Explained in the DSAR response |

### Scaling and the compute profile of 100% analysis

Analysis is embarrassingly parallel and stateless apart from artefact fetch; workers scale on JetStream consumer lag. Postgres write volume (~10m answers, ~12m evidence rows/month/tenant) is the first structural limit, handled by partitioning and ClickHouse projection. The real constraint is model cost. **100% analysis with a frontier model is not affordable and must never be attempted.** A 6-minute voice call yields roughly 1,000–1,500 transcript tokens; at Aug 2026 published rates:

| Tier | Model and rate | Tokens in / out | Cost / interaction |
|---|---|---|---|
| Deterministic pre-pass | Phrase, regex, glossary, metadata | — | ~$0 |
| **Screening (100%)** | Gemini 2.5 Flash-Lite **$0.10/$0.40** per 1M; GPT-5.6-luna **$0.10/$0.60**; DeepSeek V4-Flash **$0.14/$0.28** | ~3,000 / ~400 | **~$0.00046** |
| Screening, rubric prompt-cached (**0.1×** input) and batched (**50% off**) | same | same | **~$0.00020** |
| **Deep scoring (exceptions)** | Claude Sonnet 5 **$2/$10** per 1M | ~8,000 / ~2,000 | **~$0.036** |
| Blended at an **8% exception rate** | — | — | **~$0.0033** |
| Naive all-frontier | Sonnet 5 on 100% | — | **$0.036** |

At 1,000 contacts/agent/month the tiered pipeline costs **~$3.30/agent/month**; the naive all-frontier pipeline costs **$36/agent/month** — three times Amazon Connect's entire $12/agent/month list price for evaluations, and enough to invert the gross margin of a $25–$45 seat. That ratio is why tiering is architecture, not optimisation.

| Cost rule | Rationale |
|---|---|
| `svc-qa` never triggers STT | At AssemblyAI's $0.0025/min, transcribing a 6-minute call for QA costs **$0.015** — ~33× the screening inference and the dominant line item. Transcripts are produced once by `svc-transcript` |
| Rubrics are prompt-cached | Cache read at 0.1× input (Anthropic) or a 10× discount (OpenAI); DeepSeek cache hits are 50× cheaper. The rubric is most of the screening input and is identical across thousands of interactions |
| Analysis runs on the batch path | 50% off; the 90 s SLO is per interaction once started, not end-to-end from call close |
| Deep tier is budget-capped per tenant per period | An exception storm (bad deploy, new compliance rule) must degrade to deterministic advisory output, not silently spend the budget |
| Exception rate is a monitored cost driver | Above 15% means the thresholds or rubric are wrong, not that quality collapsed |
| Language cost asymmetry is modelled | T2–T4 consume more tokens (translation-mediated pivots, Part 0 §0.9) and yield lower-confidence answers — higher unit cost, lower value, reinforcing the T3/T4 advisory-only rule |

---

## A.14 Delivery split

| Capability | MVP | V1 | V2 | Ent |
|---|---|---|---|---|
| Scorecard authoring, versioning, per-channel variants | ✅ | | | |
| Manual evaluation with evidence capture and transcript sync | ✅ | | | |
| Random and stratified sampling; evaluation states, release, agent view | ✅ | | | |
| Basic trend dashboards; permission model and RLS isolation | ✅ | | | |
| Appeals (full workflow, independence validation) | | ✅ | | |
| Calibration with κ and Krippendorff's α | | ✅ | | |
| AI-assisted evaluation with citations, confidence, golden-set certification | | ✅ | | |
| 100% analysis with tiered screening and exception surfacing | | ✅ | | |
| Compliance monitoring (disclosure, consent, PCI) | | ✅ | | |
| Coaching plans, `svc-wfm` slot negotiation, effectiveness measurement | | ✅ | | |
| AI-agent evaluation and the `svc-aiops` regression loop | | ✅ | | |
| Vertical compliance packs (iGaming RG/MGA, AML/KYC, advice boundaries) | | ✅ | | |
| Per-language evaluator quality; T3/T4 advisory enforcement | | ✅ | | |
| Automated question demotion on κ drift | | | ✅ | |
| Screen recording and process-adherence replay | | | ✅ | |
| Real-time compliance nudges via `svc-agent-assist` | | | ✅ | |
| Predictive quality for sampling efficiency; agent self-evaluation | | | ✅ | |
| Tenant-authored custom detections without deployment; shadow re-score | | | ✅ | |
| Cross-organization benchmarking within a BPO tenant | | | | ✅ |
| Regulator-ready export with attestation workflow | | | | ✅ |
| Bring-your-own in-cell evaluator model; dedicated-cell QA with in-jurisdiction inference only | | | | ✅ |

MVP deliberately ships QA **without** AI evaluation. A configurable scorecard, evidence-linked human evaluation and honest sampling already beats the spreadsheets most African BPO floors run on, and it produces the labelled data needed to certify the evaluator at V1. Shipping AI scoring before the golden sets and the appeal workflow exist would violate C1 on day one.

---

## A.15 Testing

| Test | Method | Pass criteria |
|---|---|---|
| Golden-set evaluation | Labelled adjudicated sets per scorecard version and language, run in `svc-aiops` | Per-question **κ > 0.7**; score MAE ≤ 5; band agreement ≥ 85%; citation-found ≥ 95% on non-neutral answers |
| Citation validity | Re-resolve every AI citation against the referenced transcript version | 100% resolvable; **zero fabricated offsets** — a fabricated citation is P1 |
| Inter-rater reliability | Synthetic panel with known disagreement structure | Exact agreement with reference implementations of κ, weighted κ and Krippendorff's α |
| Scorecard version migration | Publish minor and major versions against seeded history | Historical scores unchanged; trend broken at major boundaries; no evaluation re-resolves its version; shadow re-score never attributable to an agent |
| N/A and auto-fail semantics | Property tests over all algorithm × N/A policy × auto-fail combinations | Denominator arithmetic correct; auto-fail overrides arithmetic; N/A on a compliance question requires a comment |
| Per-language quality | Golden sets per tier plus adversarial high-WER transcripts | T1/T2 meet κ target; T3/T4 evaluations cannot be released, cannot auto-fail and cannot reach `svc-gamification` — asserted, not assumed |
| Redaction verification | Inject synthetic PANs, CVVs, national IDs and bank details into transcripts, notes, summaries and evidence; scan every derived artefact including the ClickHouse projection and embeddings | **Zero** unredacted PAN persisted anywhere; failing bundles never reach `gw-llm` |
| Permission isolation | Every cross-agent and cross-tenant route: API, export, dashboard drill-down, search, notification and event payloads | An agent cannot read another agent's evaluations, answers, evidence or advisory scores by any route; cross-tenant RLS test mandatory and non-waivable |
| Appeal independence | Attempt to assign the original evaluator, the line manager and the agent as reviewer | All rejected server-side |
| Appeal downstream | Amend and void evaluations carrying gamification points | Points reversed by reversal entries; trends recomputed; coaching triggers withdrawn |
| Oversight backlog | Synthetic exception storm | Throttling by risk score; compliance-severity never throttled; suppressed count reported |
| Cost regression | Replay a fixed 10k-interaction corpus | Blended ≤ **$0.005**/interaction; deep-tier share ≤ 10%; alert on any prompt change raising token count > 15% |
| Compliance recall | Curated corpus with known MGA Art. 17A markers, Art. 18(2) distress signals, PCI card reads and missing AI disclosures | Recall ≥ 95% at the configured operating point; precision reported, with the deliberate recall bias stated in the vertical pack |
| Retention conflict | DSAR deletion against an interaction with a live MGA Art. 19 record and a PCI Req. 10 obligation | Regulatory retention wins on the compliance record; artefact deleted on schedule; both outcomes explainable in the DSAR response |
| Contract tests | OpenAPI and event schemas from `packages/contracts`, TS and Python clients regenerated | Green per Part 0 §0.13.1 |

---

# SECTION B — GAMIFICATION (`svc-gamification`)

## B.16 Thesis and the central risk

Gamification is one of the cheapest features in a CCaaS platform to build and one of the most expensive to design badly. The engine is a rules table, an event consumer and a ledger — three weeks of work. The design is the hard part, because a points engine is an operational instruction set transmitted to every agent simultaneously, with more force than any training programme, and agents optimise it faithfully and immediately.

**Any metric that rewards speed or volume will produce short calls, premature closes, transfer-dumping, cherry-picking of easy contacts, disposition abuse, CSAT solicitation, and — in regulated verticals — missed responsible-gambling and vulnerability interventions.** This is not hypothetical; it is the predictable equilibrium. An agent 40 points from a reward with two hours of shift left, facing a caller showing MGA Art. 18(2) signs of distress, is being paid to end that call. That is a licence-threatening defect authored by the vendor, not the agent.

The consequences are asymmetric. A bad points engine costs a BPO some reward budget; it costs a licensed operator a regulatory finding, because the operator's incentive scheme forms part of its customer-interaction system under UKGC LCCP SR code 3.4.3 — and an incentive that suppresses *acting* is a control failure in an identify–act–evaluate regime. Occupancy teaches the same lesson operationally: sustained occupancy above **85%** reliably triggers CSAT decline and an attrition spike within 90 days, while a **78%** target retains agents ~20% longer. Pushing throughput with points has the same effect as pushing it with staffing, and costs more to unwind.

| Commitment | Enforcement |
|---|---|
| **G1** — No speed or volume reward exists without a quality gate on the same award | The rule engine refuses to author a rule whose triggers include a throughput metric and whose conditions include no quality condition |
| **G2** — Compliance-critical behaviour is outside the incentive system entirely | A protected-behaviour registry, seeded by vertical pack, that cannot be used as a trigger, condition, multiplier or objective — in either direction |
| **G3** — Every point is explainable and reversible | Append-only ledger with rule version, source event, raw inputs and normalisation factors on every entry; corrections are reversal entries |

Gamification is therefore specified as a **constrained** engine. The constraints are the product.

---

## B.17 Configurable engine

All of the following is versioned tenant configuration (Part 0 §0.2 principle 1).

### Points rules

| Element | Definition |
|---|---|
| Trigger | A consumed domain event (§B.21) or a derived metric threshold on a defined window and grain |
| Eligibility conditions | ANDed predicates: queue, channel, organization, tenure band, language tier, shift, scorecard band, CSAT threshold, compliance-clean status, adherence. Disjunction requires separate rules, so each stays separately explainable |
| Quality gate | Mandatory on any rule with a throughput trigger: a required quality state (no consequential evaluation below band floor in the period; no open compliance failure; CSAT above threshold where a response exists) |
| Award | Fixed, scaled over a bounded metric, or a capped multiplier on a base award; multipliers cannot compound past a ceiling |
| Normalisation | The §B.18 fairness factors, applied at award time and recorded on the entry |
| Caps | Per event, day, week, period, rule and participant. **An uncapped rule cannot be activated** |
| Provisionality | Whether the award is provisional pending lagging signals, and the settlement window |
| Cooling-off | Minimum interval between awards from the same rule to the same participant |
| Version | Immutable; recorded on every ledger entry it produces |

### Badges, levels, streaks

**Badges** — named recognition with criteria (rule, composite condition, or approved manual grant), rarity, visibility; one-time, repeatable or seasonal; subject to G1 and G2 identically to points rules. **Levels** — cumulative-points thresholds with optional entitlements (reward tiers, mentor eligibility, leave-bid priority where the tenant chooses). Levels never decay: a reversal dropping a participant below a threshold **retains the level and pauses progression**, because clawing back a level is disproportionate and destroys trust in the ledger. **Streaks** — the most dangerous construct in the engine, because they create escalating loss-aversion pressure precisely as the streak lengthens, which is when an agent is most likely to cut a call short to protect it. Rules: streaks may be built only on quality and compliance-clean conditions, never throughput; leave, sickness, training and coaching never break a streak; maximum length is capped so pressure cannot grow without bound; breakage is never publicised.

### Leaderboards

| Dimension | Options |
|---|---|
| Scope | Individual, team, site, cross-site, organization. **Cross-organization boards within a BPO tenant are off by default** — end-client segregation is contractual |
| Visibility | Full, cohort-only, top-N, personal-band ("top 40%"), private, off |
| Window | Rolling 7/14/30 days, calendar period, shift-pattern-aware period. Calendar-month boards on rotating shift patterns are structurally unfair and are flagged at authoring |
| Metric | **Composite only** — a board on a single raw metric cannot be created |
| Eligibility | Minimum volume for inclusion (stops a two-contact day topping a quality board), part-time proration, opt-out respected |
| Presentation | Bands rather than positions by default above 25 participants — rank 47 of 200 is demotivating information with no coaching value |

### Challenges and goals

Time-boxed objectives with entry conditions, a reward, and an engine-generated fairness statement describing what was normalised and how.

| Type | Note |
|---|---|
| Individual goal | Target relative to the agent's **own** baseline, not a population target — the fairest and least gameable construct, and the default |
| Team challenge | Shared objective with a contribution model; lowers individual pressure, raises free-riding risk; contribution transparency is configurable |
| Head-to-head | Team vs team. Never individual vs individual by default — pairwise individual competition on a support floor produces the worst behaviours in the engine |
| Improvement challenge | Objective as delta from baseline, structurally favouring the agents who most need improvement. The single most effective anti-perversity construct available |

### Rewards, fulfilment, recognition

Catalogue items carry points cost, **local-currency value** (ZAR, KES, NGN, EGP, MAD, GHS per Part 0 D6), stock, eligibility and fulfilment type. Fulfilment types: airtime and data bundles (the dominant practical reward across African markets), mobile-money credit, gift cards, time-based rewards (shift swap, early finish, preferred break — negotiated against the `svc-wfm` coverage curve exactly as coaching is), physical goods, charitable donation. Workflow: requested → approved (above a value threshold, as an `approval` work item per Part 0 §0.8) → fulfilled → confirmed, with failure and refund paths; a failed fulfilment refunds points via a ledger entry, never by editing history. **A participant with an open integrity flag cannot redeem** — blocking the *award* pre-judges, blocking the *redemption* protects the money while preserving the record.

Recognition sits deliberately outside the economy, because its value collapses if it becomes currency. Peer-to-peer is bounded per period (preventing reciprocal-inflation rings), free text, `svc-guardrail`-moderated. Supervisor recognition is unbounded but visible to the supervisor's own manager, which is enough to stop favouritism being invisible. Customer-sourced recognition comes from survey verbatims and interaction sentiment, released only after the same PII redaction as any other customer artefact, and is **never auto-converted to points** — that would reconstruct the CSAT-solicitation incentive by the back door.

---

## B.18 Anti-gaming and integrity design

Engine behaviour, not guidance.

### Composite metrics only

No rule, badge, level, challenge or leaderboard may be defined on a single raw operational metric. Every performance-linked construct combines at least one throughput or effort measure with at least one quality or outcome measure, and the quality measure is a **gate, not a weight**: a 30%-weighted quality term still lets a high-throughput low-quality agent win, whereas a gate makes the throughput points unreachable below the quality floor.

| Shipped composite | Definition | Gate |
|---|---|---|
| Effective resolution | Contacts resolved, where resolved = no reopen in 72 h and no post-ownership transfer | Consequential band ≥ meets; no open compliance failure |
| Quality-weighted productivity | Normalised contacts handled × quality band multiplier | ≥ 4 consequential evaluations in period; band ≥ meets |
| Customer outcome | CSAT combined with resolution confirmation | Survey response rate within the team's normal band — an anomalously high rate is flagged, not rewarded |
| Knowledge contribution | Articles authored or corrected **that were subsequently used and not superseded as inaccurate** | Editorial acceptance in `svc-knowledge` |
| Assist quality | Suggestions accepted **and** the interaction passed QA | Never acceptance rate alone |

### Lagging-quality gates and clawback

Quality signals arrive days later; the ledger is built for it. Awards are written **provisional** with a settlement deadline and the pending signals named (QA evaluation, CSAT, reopen window, compliance check). Provisional points are visible and labelled, and count towards reward-bearing leaderboards only if the tenant opts in (default off). At signal arrival or deadline the entry settles to `confirmed` or is reversed. **A reversal is a negative entry referencing the original with a reason code and the settling signal; the original is never deleted or edited, and balance is always recomputed from the ledger rather than stored as a mutable total.** Reversals cannot take a confirmed balance below a configured floor — excess is recorded as a deficit against future awards, not a debt. Every reversal generates an explainable notification naming the award, rule version, settling signal and appeal route (an appeal against the underlying `svc-qa` evaluation, not the arithmetic). `akili.qa.appeal.resolved` with an `amended` or `voided` outcome automatically reverses or reinstates derived points — an agent who wins a QA appeal must not have to chase their points.

### Protected behaviours (G2)

Seeded by vertical pack, extensible only by the tenant's compliance owner with an audited change. Protected behaviours cannot appear as a trigger, condition, multiplier, badge criterion, challenge objective or leaderboard metric, in either direction; the engine refuses the configuration.

| Protected | Reason |
|---|---|
| RG interventions, markers-of-harm identification, RG conversation outcomes | MGA Art. 17A/18(2), UKGC SR 3.4.3 — rewarding volume produces over-flagging, penalising it produces under-flagging; both are regulatory failures |
| Self-exclusion request handling | Part 0 Tier 4; MGA Art. 11 |
| Vulnerability and wellbeing identification and handling | Part 0 Tier 4 — prohibited to AI, and not to be incentivised for humans either |
| Complaint recognition, recording, handling | Complaints are a regulatory record; any incentive biases whether they get recorded |
| AML/KYC escalation, source-of-funds requests, PEP/EDD referrals | A legal obligation cannot have a price |
| Safeguarding and self-harm disclosures | Self-evident |
| Fraud reporting | Over- and under-reporting are both harmful |
| DSAR and data-rights requests | Statutory deadlines, not a performance opportunity |

### Prohibited metrics — explicit list

Hard-coded prohibitions on rule authoring. A tenant cannot enable these; a tenant can only ask us to change the product, which is the right place for that conversation.

| Prohibited as a reward or penalty metric | Predicted gaming behaviour |
|---|---|
| AHT, talk time or ACW alone | Rushing, premature close, skipping verification, cutting customers off |
| Contacts handled or per hour alone | Cherry-picking, volume dumping, avoiding complex queues |
| Hold time alone | Avoiding legitimate holds for verification or consultation |
| Transfer rate as a standalone penalty | Suppressing correct escalation, including compliance escalation |
| FCR defined only as "no reopen" | Discouraging customers from returning; closing tickets they cannot reopen |
| CSAT survey response rate | Solicitation; coaching customers on how to answer |
| CSAT with no volume floor or normalisation | Selective survey suppression |
| Count of RG interventions, vulnerability flags or safeguarding referrals | Over- or under-flagging a duty-of-care action |
| Complaints avoided, closed, or complaint rate | Suppression of a regulatory record |
| AML referrals raised or avoided | Corruption of a legal obligation |
| Speed of handling a self-exclusion request | Rushing a duty-of-care conversation |
| Refunds declined or "value retained" | Unfair outcomes; mis-sold retention |
| Sales conversion in a service queue with no suitability gate | Mis-selling to inbound service customers |
| Adherence at exactly 100% | Discourages legitimate real-time exceptions and honest exception logging |
| Customer sentiment score | Not agent-controllable; penalises the hardest queues |
| Agent-assist or AI-suggestion acceptance rate | Blind acceptance of AI output — directly undermines Part 0 §0.10 grounding |
| Login time, keystrokes, screen activity | Surveillance metrics with no quality relationship |
| Knowledge articles created, unqualified | Spam authoring |
| Recognitions given or received, converted to points | Reciprocal recognition rings |
| QA score alone at individual level with no volume floor | Sample gaming; correlates with the low-volume agent |

### Gaming-pattern detection

Scheduled jobs over ClickHouse projections plus real-time `svc-guardrail` signals. Each detector emits an `integrity_flag` with evidence, confidence and severity. **A flag is never an automatic sanction** — it holds redemption, opens a review and requires a human decision, on the same C1 logic as `svc-qa`.

| Pattern | Detection |
|---|---|
| Short-call clustering | Calls below queue P5 with a resolved disposition, clustered in time or against a points-threshold approach |
| Disposition abuse | Distribution deviating from the agent's own and the queue's history; resolved dispositions with no resolution evidence in transcript |
| Transfer dumping | Transfers to no-skill-overlap queues, immediately after answer, or concentrated near shift or period end |
| Reopen-after-close | Same-agent close/reopen; closes just before a reopen-window boundary |
| Cherry-picking | Rejection or slow acceptance of offers by language, intent, VIP or complaint attribute (`akili.routing.work_item.rejected` patterns, acceptance latency by attribute) |
| CSAT solicitation | `svc-guardrail`-detected language requesting a rating, explaining the scale in leading terms, or offering anything in exchange |
| Survey suppression | Anomalously low send rate or high response rate versus team norm |
| Hold abuse | Holds correlated with no consultation or system activity, pausing SLA/AHT clocks |
| Points-threshold clustering | Behaviour change concentrated in the hours before a threshold, cap or period boundary |
| Collusion | Graph analysis over reciprocal recognition, reciprocal transfers and coordinated challenge contribution |
| Wrap padding | ACW inflation with no note or ticket output |
| **Compliance-suppression correlation** | The strongest signal in the system: a significant negative correlation between proximity to a points threshold and the rate of compliance escalations, RG flags or complaint recordings |

The last detector runs at both agent and **rule** grain. A rule under which the population's compliance-escalation rate falls is a defective rule; the finding is against the rule, not the agents.

### Cooling-off and caps

| Control | Purpose |
|---|---|
| Per-event, per-day, per-period caps | Bound the benefit of any single behaviour; make grinding pointless |
| Rule cooling-off and diminishing returns | Minimum interval, plus configurable decay on repeat awards within a window |
| Threshold obscuring | Distance-to-threshold is hidden in the last configured portion of the period. Removing the countdown removes most threshold-clustering behaviour |
| Period-boundary smoothing | Rolling windows rather than hard calendar cut-offs on reward-bearing constructs, eliminating end-of-month surges |
| Compliance freeze | An open compliance failure, active integrity review or uncalibrated-QA window pauses reward-bearing accrual for the affected scope, visibly and with an explanation |
| Global kill switch | Per-tenant immediate suspension of the whole economy, ledger preserved, for incidents and regulatory enquiries |

### Fairness normalisation — mandatory, not disableable

| Factor | Method | Effect |
|---|---|---|
| Contact mix | Per-intent difficulty index from the tenant's own AHT and reopen distributions, not a shipped constant | A complaints agent is not compared to a balance-enquiry agent |
| Channel mix | Per-channel effort weighting from measured concurrency and handling time | Chat concurrency of three is not three times the credit |
| Language difficulty | **T1 ×1.00, T2 ×1.10, T3 ×1.25, T4 ×1.40**, tenant-adjustable upward only | T3/T4 agents work with weaker STT, weaker assist, translation-mediated tooling and no AI evaluation. Without this factor the engine systematically penalises exactly the agents whose language capability is scarcest and most commercially valuable |
| Tenure | Full normalisation for 90 days, tapering to zero by month six | New hires compete against their own ramp |
| Part-time / partial period | Proration by scheduled productive hours from `svc-wfm`, with leave, sickness, training and coaching excluded from the denominator | **Coaching attendance must never cost points**, or the QA and gamification programmes fight each other |
| Queue difficulty | Queue-level defect and escalation baseline | Removes the hard-queue penalty |
| Shift | Night and weekend traffic-mix differences | Removes the shift lottery |
| Assist availability | Whether assist and knowledge coverage existed for that language and intent | An agent working without tooling is not compared to one with it |

**Opt-out.** Any individual may opt out of the visible game — leaderboards, badges, streaks, public recognition — without losing reward-bearing accrual and without the opt-out being visible to peers. It is recorded, reversible, and reported only in aggregate; a rising opt-out rate is a design signal about the scheme and is surfaced as such. Where law or a works-council agreement requires opt-in, the mode is a tenant setting.

---

## B.19 Fairness and cultural considerations

| Consideration | Analysis | Position |
|---|---|---|
| Leaderboard visibility | Full public ranking motivates the top decile and demotivates the rest; the effect is strongest where ranking reads as public judgement, which varies sharply by culture and site. Across a multi-country African footprint one tenant will have several norms at once | Per-board, per-site configuration defaulting to **cohort band presentation**. Full public individual ranking is available, is not the default, and carries an in-product warning describing the observed effects |
| Team vs individual | Team constructs raise peer support and lower individual pressure, and travel better across sites where individual public comparison is uncomfortable; they introduce free-riding | Default **60% team / 40% individual**, adjustable. Individual constructs default to improvement-versus-own-baseline |
| Hard queues | Complaints, retentions, collections, fraud and RG queues have structurally worse metrics on every dimension | Queue-difficulty normalisation is mandatory, and reward-bearing boards are cohorted by queue family by default |
| T3/T4 languages | These agents are the scarcest and most strategically valuable resource in our market, operating with the weakest tooling: Xhosa is Chirp2-only, **Ndebele has no vendor support anywhere**, most have no commercial TTS, reasoning is translation-mediated, and by our own rule they get no AI QA evaluation | Language-tier weighting is mandatory and cannot be set below 1.00; a board mixing T1 and T3/T4 without weighting cannot be published. Where a T4 language has no AI support, quality gates use human evaluation only and the stratified sampling floor guarantees the evaluations exist, so those agents are not gated on evaluations that never arrive |
| Part-time and rotating shifts | Calendar-period constructs advantage whoever draws the favourable rotation | Proration mandatory; authoring rejects calendar-period reward constructs where patterns rotate across the period |
| New hires | Competing a week-two agent against a three-year agent teaches the new hire in week two that the game is not for them | Tenure normalisation plus a separate new-hire cohort for 90 days, tied to the ramp curriculum |
| Reward relevance | A gift card that cannot be spent locally is not a reward | Airtime, data and mobile money as first-class fulfilment adapters; value recorded in local currency |
| BPO end-client segregation | Agents may work across end-clients with different contracts and confidentiality terms | Cross-organization boards off by default; normalisation computed within organization by default |
| **Transparency** | An agent must be able to see exactly why they have the points they have | **Mandatory.** Every entry exposes in plain language: rule and version, source event and interaction, raw inputs, every normalisation factor and its value, caps or cooling-off applied, provisional/confirmed state, pending signals, and for reversals the settling signal and appeal route. A balance that cannot be decomposed to this level is a defect — and this is the practical defence when an agent alleges unfairness: the arithmetic is inspectable |
| Manager discretion | Manual grants are the commonest route to perceived favouritism | Reason required, capped per manager per period, visible to the manager's manager, and shown in the ledger **as manual grants** — never disguised as rule awards |

---

## B.20 Data model

Every table carries `tenant_id` and `organization_id`. Volumes for the same 500-agent reference tenant.

| Entity | Grain | Key fields | Volume / month |
|---|---|---|---|
| `gamification_rule` | Rule version | Triggers, eligibility, quality gate, award function, normalisation set, caps, cooling-off, provisionality and settlement window, effective window, state, version, author, simulation ref | tens |
| `points_ledger` | One entry — **append-only** | Participant, rule version, source event id, interaction ref, raw inputs, normalisation factors **and values**, points, state (`provisional`/`confirmed`/`reversed`), settlement deadline, pending signals, reverses ref, reason code, occurred_at, recorded_at | **~200k–500k** |
| `badge` / `badge_award` | Definition / award | Criteria, rarity, visibility, repeatable, season / participant, evidence refs, awarded_at, revoked_at and reason | tens / thousands |
| `level` / `participant_level` | Definition / history | Threshold, entitlements, order / attained_at, progression_paused_at | tens / thousands |
| `challenge` / `challenge_participant` | Challenge / enrolment | Scope, objective, entry conditions, window, reward, normalisation set, fairness statement, state / baseline, contribution, rank, outcome, opted_in | hundreds / tens of thousands |
| `leaderboard` | Definition | Scope, cohort definition, composite metric, window, visibility, minimum volume, eligibility | tens |
| `leaderboard_snapshot` | Board at a point in time | computed_at, ordered entries with values and normalisation factors, participant count — **immutable**, which is what makes a historical rank claim verifiable and a dispute resolvable | thousands |
| `reward` / `reward_redemption` | Catalogue item / redemption | Points cost, local-currency value, stock, eligibility, fulfilment type, market availability / points debited (ledger ref), state, approval ref, fulfilment ref, external transaction id, failure reason, refund entry ref | hundreds / thousands |
| `recognition` | One recognition | Source (peer/supervisor/customer), recipient, type, redacted text, visibility, interaction ref, moderated flag | thousands |
| `integrity_flag` | One detection | Participant **or rule**, detector, severity, confidence, evidence refs, state (`open`/`reviewing`/`substantiated`/`dismissed`), reviewer, decision and rationale, redemption-hold flag | hundreds |
| `normalisation_factor` | Factor × scope × period | Type, scope, period, value, derivation method, computed_at — retained, because an award's arithmetic must be reproducible after the factor has moved on | thousands |
| `participant_preference` | Participant | Opt-out state and scope, visibility and notification preferences, changed_at | thousands |

**Ledger invariants**, enforced by constraint and by daily reconciliation: no `UPDATE` and no `DELETE` on `points_ledger` — state transitions are new entries referencing the original; every entry references a rule version and a source event id, so orphans are impossible; every entry references factor **values**, so arithmetic is reproducible; confirmed balance = fold over confirmed entries minus reversals minus redemption debits, recomputed and reconciled daily; every redemption debit references exactly one entry and every refund exactly one debit; consumers are idempotent on source event id, so a JetStream redelivery cannot double-award.

---

## B.21 Component reference — `svc-gamification`

| Attribute | Detail |
|---|---|
| Purpose | Evaluate configured incentive rules against domain events, maintain an auditable append-only points ledger, run badges, levels, challenges and leaderboards, fulfil rewards, enforce integrity and fairness |
| Language | TypeScript (NestJS) per Part 0 §0.5; detection jobs query ClickHouse |
| Inputs | Domain events (below); consequential evaluations and appeal outcomes (`svc-qa`); CSAT and outcomes (`svc-analytics`); schedules, adherence and productive hours (`svc-wfm`); compliance and guardrail signals; identity, teams, organizations (`svc-identity`); rules and vertical packs (`svc-config`) |
| Outputs | Ledger entries, badge awards, level changes, leaderboard snapshots, challenge outcomes, redemptions and fulfilment instructions, integrity flags, explainability records; metrics to `svc-analytics`; audit to `svc-audit`; notifications via `svc-notify` |
| Hard dependencies | Postgres, NATS JetStream, Valkey, `svc-identity`, `svc-config`, `svc-audit` |
| Soft dependencies | `svc-qa`, `svc-wfm`, `svc-analytics`, `svc-integration` (fulfilment adapters), `svc-guardrail` |
| SLO | **99.5%** availability; rule evaluation within 60 s of the source event; leaderboard freshness < 5 min; **zero ledger loss and zero double-award**; daily reconciliation at zero variance; explainability query p95 < 500 ms. *Part 0 §0.11 has no `svc-gamification` row — see the inconsistency note* |
| Cost budget | Negligible compute; the material cost is the reward budget, reported per tenant per period in local currency with a configurable ceiling and hard stop |

### Key APIs

| Method | Path | Purpose |
|---|---|---|
| POST | `/v1/rules` | Author a rule version (draft) |
| POST | `/v1/rules/{id}/validate` | Static validation: G1 gate presence, G2 protected behaviours, prohibited metrics, cap presence |
| POST | `/v1/rules/{id}/simulate` | Replay against a historical window; projected awards, cost, cohort distribution, fairness deltas, gaming exposure |
| POST | `/v1/rules/{id}/activate` | Activate; refused without a passing validation and simulation |
| POST | `/v1/rules/{id}/deactivate` | Deactivate; provisional entries settle normally |
| GET | `/v1/participants/{id}/balance` | Confirmed, provisional and redeemable balances |
| GET | `/v1/participants/{id}/ledger` | Paged ledger with states and references |
| GET | `/v1/participants/{id}/ledger/{entryId}/explain` | Full plain-language decomposition of one entry |
| POST | `/v1/participants/{id}/preferences` | Opt-out and visibility preferences |
| POST | `/v1/adjustments` | Manual grant or reversal; reason required, manager caps enforced, always shown as manual |
| GET | `/v1/leaderboards/{id}` | Current standings, respecting visibility and opt-outs |
| GET | `/v1/leaderboards/{id}/snapshots/{at}` | Immutable historical standing |
| POST | `/v1/challenges` | Create a challenge; returns the generated fairness statement |
| POST | `/v1/challenges/{id}/join` | Join or enrol |
| POST | `/v1/rewards` | Create or update a catalogue item |
| POST | `/v1/rewards/{id}/redemptions` | Redeem; validates balance, eligibility, integrity hold, approval requirement |
| POST | `/v1/redemptions/{id}/fulfil` | Record fulfilment or failure; failure refunds via a ledger entry |
| POST | `/v1/recognitions` | Give recognition |
| GET | `/v1/integrity-flags` | Query by participant, rule, detector, state |
| POST | `/v1/integrity-flags/{id}/decision` | Human decision with rationale |
| GET | `/v1/normalisation/factors` | Current and historical factor values with derivation |
| POST | `/v1/reconciliation/runs` | Trigger a reconciliation run; variance report |
| POST | `/v1/economy/freeze` | Tenant-wide kill switch |

### Events

Emitted: `akili.gamification.rule.activated`, `akili.gamification.points.awarded`, `akili.gamification.points.settled`, `akili.gamification.points.reversed`, `akili.gamification.badge.awarded`, `akili.gamification.level.changed`, `akili.gamification.challenge.started`, `akili.gamification.challenge.completed`, `akili.gamification.leaderboard.published`, `akili.gamification.reward.redeemed`, `akili.gamification.reward.fulfilled`, `akili.gamification.recognition.given`, `akili.gamification.integrity.flagged`, `akili.gamification.integrity.decided`, `akili.gamification.participant.opted_out`, `akili.gamification.economy.frozen`.

Consumed: `akili.qa.evaluation.completed`, `akili.qa.score.adjusted`, `akili.qa.evaluation.voided`, `akili.qa.appeal.resolved`, `akili.qa.compliance_check.failed`, `akili.qa.coaching_session.completed`, `akili.conversation.conversation.closed`, `akili.voice.call.ended`, `akili.voice.call.transferred`, `akili.ticket.ticket.resolved`, `akili.ticket.ticket.status_changed`, `akili.ticket.ticket.escalated`, `akili.routing.work_item.assigned`, `akili.routing.work_item.rejected`, `akili.agent.state.changed`, `akili.sla.breach.occurred`, `akili.ai.guardrail.triggered`, `akili.compliance.signal.detected`, `akili.wfm.adherence.breached`, `akili.billing.resolution.recorded`.

**Consumption rule:** `svc-gamification` rejects any `akili.qa.evaluation.completed` whose authority is `ai_advisory`. This is the enforcement point for C1 on the incentive side.

### Failure modes

| Failure | Behaviour | Recovery |
|---|---|---|
| Duplicate event delivery | Idempotency key on source event id; second delivery is a no-op | None |
| Lost event | Reconciliation variance between event log and ledger flags the gap | Replay from JetStream by subject and time range; backfill uses the original `occurred_at` |
| Quality signal never arrives | Settles per the rule's default-on-timeout policy — **reverse** for reward-bearing rules, **confirm** for informational ones — and the choice is recorded on the entry | — |
| Rule misconfiguration reaching production | Live distribution monitored against the simulation projection; divergence beyond threshold auto-deactivates the rule and freezes its provisional entries | Correction; provisional entries settled by decision, never silently |
| Reward budget exhausted | Redemption suspended with a clear message; **accrual continues** so agents do not lose earned credit | Budget increase or catalogue change |
| Fulfilment provider failure | `fulfilment_failed`; points refunded by ledger entry; retried per adapter policy | Manual fulfilment path always available |
| Integrity false positive | Flag dismissed, hold released; the dismissal is a labelled negative for detector tuning | Threshold adjustment |
| Compliance-suppression correlation against a rule | Rule auto-deactivated, compliance owner notified, provisional entries frozen. Treated as a **P1 product defect**, not agent conduct | Rule redesign |
| Cross-organization leakage on a board | Rejected at authoring; in production immediate suppression and P1 | — |
| Ledger corruption | Economy freeze, no redemptions, forensic reconstruction from the event log | Ledger rebuild from events with a documented variance report |

### Scaling

Rule evaluation is per-event and stateless apart from cap and cooling-off counters (Valkey, with Postgres authoritative). Ledger writes at ~200k–500k rows/month/tenant are small relative to `svc-qa`. Leaderboards are scheduled ClickHouse aggregations materialised as snapshots and served from cache, never live queries over Postgres. Practical limits are **product** limits, not technical: active reward-bearing rules per tenant (soft 50 — beyond this the scheme is incomprehensible to agents and therefore useless as an incentive), leaderboards per tenant (soft 25), concurrent challenges per participant (soft 5).

**The ledger is money.** Rewards carry real value in ZAR, KES, NGN, EGP, MAD and GHS, are fulfilled by external providers, and will be audited by the tenant's finance function. The ledger is therefore held to the same standard as the Resolution Ledger in Part 0 D6: append-only, reconciling to 100%, exportable, reversible only by explicit reversal entry. **There is no administrative path to editing a balance.**

---

## B.22 Delivery split

**Gamification is not MVP.** It is not in the top ten reasons a Nairobi bank or a Cape Town BPO buys a contact-centre platform, and shipping it before `svc-qa` produces trustworthy consequential evaluations means shipping an incentive engine with nothing credible to gate on — precisely the configuration that produces the harms in §B.16. There is also a hard sequencing dependency: fairness normalisation needs the tenant's own historical distributions (intent difficulty, queue baselines, channel effort), which do not exist until the platform has run for a quarter.

| Capability | MVP | V1 | V2 |
|---|---|---|---|
| Anything in this section | ❌ | | |
| Recognition (peer, supervisor) with no points economy | | ✅ | |
| Points rule engine with mandatory quality gates and caps | | ✅ | |
| Append-only ledger, provisional/confirmed/reversed states, clawback | | ✅ | |
| Explainability API and agent-facing decomposition | | ✅ | |
| Fairness normalisation (contact mix, channel, language tier, tenure, proration) | | ✅ | |
| Protected-behaviour registry and prohibited-metric enforcement | | ✅ | |
| Badges, levels; team and individual-improvement challenges | | ✅ | |
| Cohort-banded leaderboards with immutable snapshots; opt-out | | ✅ | |
| Rule simulation against historical data as an activation gate | | ✅ | |
| Daily ledger reconciliation | | ✅ | |
| Rewards catalogue with airtime / data / mobile-money fulfilment | | | ✅ |
| Full gaming-pattern detection suite and integrity-flag workflow | | | ✅ |
| Compliance-suppression correlation detector at rule grain | | | ✅ |
| Head-to-head team challenges, seasons, streaks | | | ✅ |
| Time-based rewards negotiated against the `svc-wfm` coverage curve | | | ✅ |
| Cross-site and cross-organization boards (opt-in, contractually gated) | | | ✅ |

Note the deliberate split inside V1: the ledger, gates, normalisation, explainability and simulation gate ship **before** the rewards catalogue. An economy with no cash-out is a low-stakes environment in which to discover that a rule is defective.

---

## B.23 Testing

| Test | Method | Pass criteria |
|---|---|---|
| Rule-engine simulation | Replay every candidate rule against ≥ 90 days of the tenant's own historical events | Projected volume, cost and per-cohort distribution produced; **activation blocked without a run** — simulation is a gate, not a report |
| Simulation fidelity | Compare the first 14 live days against the projection | Within tolerance; divergence beyond it auto-deactivates the rule |
| Static rule validation | Attempt rules violating G1, G2, each §B.18 prohibited metric, and absent caps | All rejected at authoring with a specific reason; **each prohibited metric has its own negative test** |
| Clawback correctness | Provisional award → failing QA → reversal → appeal → amendment → reinstatement, in every ordering including out-of-order delivery | Final balance correct in all orderings; no entry mutated; reversal and reinstatement traceable to settling signals |
| Clawback boundaries | Reversal exceeding confirmed balance; after redemption; after level attainment; after a leaderboard snapshot | Balance floor respected with deficit recorded; redeemed value never retroactively withdrawn; level retained with progression paused; snapshot unchanged |
| Ledger reconciliation | Daily fold versus running reconciled balance, with injected gaps, duplicates and out-of-order deliveries | Zero variance clean; every injected fault detected and reported; none silently absorbed |
| Idempotency | Redeliver every consumed event class 3× | No double-award, duplicate badge or duplicate redemption |
| Anti-gaming detection | Synthetic abuse corpora per detector: short-call clusters against a threshold approach, disposition flipping, no-skill-overlap transfer dumping, boundary reopen-after-close, cherry-picking by language and intent, CSAT solicitation phrasing in five languages, hold abuse without tool activity, reciprocal recognition rings, wrap padding, and RG flags falling as a threshold approaches | Recall ≥ 90% per detector; false-positive rate reported; every flag carries reproducible evidence; **assert no detector auto-sanctions** — a flag only holds redemption and opens a review |
| Fairness normalisation | Matched agent pairs differing on exactly one factor (T1 vs T3 language, complaints vs enquiries queue, week-two vs three-year tenure, 20 h vs 40 h, chat vs voice) with equivalent underlying performance | Normalised outcomes within tolerance for every pair. **The T1-vs-T3 and hard-queue pairs are load-bearing and run on every release** |
| Normalisation reproducibility | Recompute a historical award from stored factor values after live factors have moved | Bit-identical |
| Coaching neutrality | Agent attends mandatory coaching and training for 12% of the period | No points penalty; coaching hours excluded from the proration denominator; no streak broken |
| Protected-behaviour non-influence | Statistical test on synthetic populations varying RG flag rate, complaint recording rate and AML referral rate with all else held constant | Points outcomes **invariant** to all three. This is the formal proof of G2 and is non-waivable |
| Leaderboard visibility | Every visibility × role × opt-out × cross-organization combination | No participant appears on a board they opted out of; no cross-organization exposure; no absolute rank leaked under band presentation |
| Redemption and fulfilment | Approval thresholds, integrity holds, stock exhaustion, provider timeout and failure, partial fulfilment, duplicate callback | Points debited exactly once; refunds are ledger entries; no path debits without a redemption record; duplicate callbacks idempotent |
| Explainability completeness | Large random sample of ledger entries | 100% of fields populated and the arithmetic reproduces the stored points value. An entry that cannot be explained is a defect |
| Tenant isolation | Cross-tenant and cross-organization reads on every entity (Part 0 §0.13.3) | Impossible via API, event payload, leaderboard, export or notification. Mandatory, non-waivable |
| Kill switch | Engage mid-flight with provisional entries and in-flight redemptions | Accrual and redemption stop; ledger intact; in-flight redemptions complete or refund cleanly; state fully recoverable |
