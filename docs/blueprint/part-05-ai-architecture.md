# PART V — AI ARCHITECTURE

**Scope.** The AI plane: eight services, the governance loop that keeps them measurable, and the multilingual programme that is the platform's principal moat. Voice-specific realtime concerns are in Part VI; channel specifics in Part VII; the human side of handover in Part VIII; QA's use of AI in Part X.

**The thesis of this part.** Building an AI agent is now easy. Building one that a bank, a telco or a licensed operator will run unattended against their customers is not, and the difference is almost entirely governance: versioned prompts, typed tools with risk tiers, calibrated confidence, measured hallucination, enforced residency, budgeted cost, and an evaluation loop that can prove a change made things better. **We treat the AI as a system to be engineered, not a model to be prompted.** That is the whole architecture.

---

## 5.1 Design principles for the AI plane

Ten rules, in priority order. Where they conflict, the earlier wins.

1. **Grounded or silent.** Any claim about a customer's account, balance, transaction, entitlement or history comes from a tool call or a cited knowledge chunk. There is no third source. Unsourced factual claims are blocked by `svc-guardrail`, not discouraged by a prompt.
2. **Deterministic where regulated.** The model chooses *which* workflow and gathers its *inputs*. It does not improvise a regulated action. Money movement, account changes, self-exclusion, KYC and compliance actions run through typed, tested, audited workflows.
3. **Escalation always wins.** An explicit request for a human is honoured immediately, unconditionally, on every channel. No retention loop, no "let me try once more".
4. **Compliance pre-empts generation.** A vulnerability, self-harm, responsible-gambling, fraud, AML or legal-threat signal is a hard interrupt evaluated *before* a response is generated — not a filter applied afterwards. An apologetic post-hoc filter has already let the model decide what to say.
5. **Prompts are artefacts, not strings.** No prompt text in application code. Versioned, changelogged, eval-gated, pinned in production, rollback in one call.
6. **Every model call is attributed, budgeted and pinned to a jurisdiction.** No exceptions, no direct provider SDK calls from any service other than `gw-llm`.
7. **Confidence is explicit and calibrated, or it is not used.** A number the model reports about itself is not confidence. Confidence must have a declared basis and a measured calibration curve.
8. **Language capability is declared, not assumed.** The per-modality tier registry governs what the AI may attempt. Attempting a T4 language is a defect.
9. **Cheap first, escalate on need.** Model tiering is the default, not an optimisation. Most turns do not need a frontier model, and at contact-centre volume the difference between $0.10 and $10 per million input tokens decides whether the business works.
10. **Measurable or it does not ship.** A capability with no eval suite cannot be released. "It seems good in testing" is not a release criterion.

---

## 5.2 The AI plane at a glance

```
                        svc-aiops  (governance: prompts, evals, gates)
                             │ pins versions, gates promotions
                             ▼
  inbound ──► svc-language ──► svc-guardrail ──► svc-ai-orchestrator ──► gw-llm ──► providers
              (detect,          (pre-empt:       (session, plan,          (route,     Anthropic
               tier, translate)  PII, injection,  typed tools,            budget,    OpenAI
                                 compliance)      confidence,             residency,  Google
                                                  handover)               cache,      cheap/open
                                     ▲                │  │                fallback)   self-hosted
                                     │                │  │
                       svc-rag ◄─────┘                │  └──► svc-speech (voice only)
                       (retrieve, rerank, cite)       │
                            │                         ▼
                       svc-knowledge          [ tool execution ]
                                              Tier 0 ─ read, open
                                              Tier 1 ─ read, authenticated
                                              Tier 2 ─ write, reversible
                                              Tier 3 ─ write, irreversible → approval
                                              Tier 4 ─ prohibited to AI
                                                       │
                                     resolve ──────────┴────────── hand over
                                        │                              │
                              Verified / Contained            svc-agent-assist
                                                              → human agent
```

Every arrow is an API call or an event. `gw-llm` is the only component in the platform that speaks to a model provider; `svc-guardrail` is the only one that can veto a response; `svc-aiops` is the only one that can promote a prompt or a model to production.

---

## 5.3 `gw-llm` — the LLM Gateway

The gateway exists because every property we need from the AI plane — cost control, residency enforcement, fallback, attribution, caching, model portability — is a property of the *call*, and the only way to guarantee a property of every call is to make every call go through one place.

### Responsibilities

| Responsibility | Design |
|---|---|
| **Provider abstraction** | A single internal request shape mapped onto provider APIs. Provider adapters are the one place we accept a third-party library (an OpenAI-compatible adapter layer) because adapter maintenance across a dozen providers is pure commodity work with no differentiation in it. |
| **Model routing** | A routing policy per (tenant, purpose, language tier, jurisdiction) selecting a model class rather than a model name. Callers request `purpose: intent_classification` or `purpose: response_generation_t1`, never `claude-sonnet-5`. This is what makes a model swap a config change. |
| **Jurisdiction enforcement** | A per-tenant allow-list of permitted endpoints derived from `svc-compliance`'s jurisdiction policy. **Enforced as a hard deny, not a warning.** A Zambian tenant cannot route inference to a US endpoint because Zambia's DPA s.70(1) covers *processing*, not merely storage. Where no in-region commercial endpoint exists, the fallback is the self-hosted model tier in-cell, and failing that, human handling. |
| **Cost attribution** | Every call records tenant, organisation, conversation, purpose, model, input tokens, cached tokens, output tokens, latency, and computed cost. This is the raw material for the per-interaction cost figures in Part XX and for per-tenant margin analysis. |
| **Budgets** | Per-tenant monthly budgets with a soft-warn threshold and a hard-degrade threshold. Degradation means dropping to a cheaper model class, **never** refusing customer contact. Unlike telephony spend caps, which are hard stops, because unrecoverable fraud loss is a different risk from a larger-than-expected inference bill. |
| **Caching** | Prompt-prefix caching exploited deliberately: system prompt, tool definitions and tenant configuration form a stable prefix, with the volatile conversation tail appended. Anthropic's cache-read multiplier of 0.1×, OpenAI's 10× cached-input discount and Gemini's context caching all reward the same discipline — **stable prefix, volatile suffix.** Cache hit rate is an SLO-adjacent metric with a target, not an accident. |
| **Fallback chains** | Per purpose, an ordered chain: primary → same-class alternate provider → cheaper class → self-hosted → fail. Fallback success > 99.9%. A chain step is taken on error, on timeout, or on a rate-limit signal. |
| **Rate-limit management** | Provider rate limits, not our compute, are the binding constraint on AI concurrency. The gateway holds per-provider token buckets, queues within a bounded wait, and sheds to the next chain step rather than queueing past the caller's latency budget. |
| **Structured output** | Schema-constrained generation wherever the output is consumed by code rather than a human. A classification that returns prose is a defect. |
| **Observability** | Every call traced to Langfuse (self-hosted) with prompt version, retrieved chunk ids, tool calls and the full decision context. Deliberately **not** LangSmith: that would place customer conversation content in a third-party US processor, which conflicts directly with the residency policy the same service is enforcing. |

### Model tiering

The tier a call lands in is a policy decision, and the price spread makes it consequential. Indicative August 2026 rates per million tokens:

| Class | Used for | Candidates (input / output) |
|---|---|---|
| **Nano** | Language detection assist, simple classification, routing hints, screening passes | Gemini 2.5 Flash-Lite $0.10/$0.40 · GPT-5.6-luna $0.10/$0.60 · DeepSeek V4-Flash $0.14/$0.28 · Groq Llama 3.1 8B $0.05/$0.08 |
| **Standard** | Most conversational turns, summarisation, ticket categorisation, drafting | Gemini 3.1 Flash-Lite $0.25/$1.50 · Claude Haiku 4.5 $1/$5 · Gemini 3.7 Flash $0.75/$3.75 |
| **Capable** | Multi-step reasoning, tool planning, complex resolution, QA deep evaluation | Claude Sonnet 5 $2/$10 · GPT-5.6-sol $2.50/$15 · Gemini 3.1 Pro $2/$12 |
| **Frontier** | Reserved: adversarial evaluation, difficult escalation analysis, eval judging | Claude Opus 5 $5/$25 |
| **Self-hosted** | Residency-constrained inference; indigenous-language speech; anything a hard-localisation cell needs | Fine-tuned open weights on in-cell GPU |

**Two disciplines make the tiering real.** First, batch where latency permits: both Anthropic and Google offer a flat 50% discount on batch, and QA screening, overnight summarisation, embedding refresh and eval runs are all batchable. Second, measure the *escalation rate between tiers* — if 60% of Standard calls escalate to Capable, the tier boundary is wrong and the routing policy needs retuning, not more budget.

### Failure modes

| Failure | Mitigation | Customer impact |
|---|---|---|
| Primary provider outage | Fallback chain | Slightly different response style; possibly slower |
| All providers in a class unavailable | Degrade to the next class down | Lower-quality responses, flagged in telemetry |
| All providers unavailable | AI disabled; every work item routes to humans | A human answers |
| Provider silently changes model behaviour | Production drift monitors in `svc-aiops` against a sealed holdout set; pinned model versions where the provider supports pinning | Ideally nothing; the monitor is the alarm |
| Model deprecation | The observed Amazon Nova Sonic deprecation is the live example. Mitigated by never referencing a model name outside routing policy, and by a second source in every class | Nothing, if the chain is maintained |
| Tenant budget exhausted | Hard-degrade to a cheaper class, alert the tenant, never block contact | Lower AI quality |
| Jurisdiction policy would be violated | **Hard deny**, route to the self-hosted tier or to a human | A human answers |

---

## 5.4 `svc-ai-orchestrator` — the agent runtime

### Why we build this rather than adopt a framework

We reject LangChain, LangGraph and their peers. The reasoning is specific, not stylistic:

- **Our differentiator is deterministic, auditable, regulated behaviour.** We need step-level provenance on every decision: which prompt version, which retrieved chunks, which tool with which parameters, what confidence, what the alternative branch would have been. Frameworks abstract exactly this away, and reconstructing it through their hooks is more work than owning the loop.
- **Prompt and version governance would become someone else's schema.** `svc-aiops` is a first-class governance service; it cannot be a plugin to a framework's own prompt abstraction.
- **Abstraction churn is a real cost.** The agent loop is roughly a few thousand lines of well-tested code with a clear state machine. That is a smaller maintenance liability than tracking a fast-moving framework's breaking changes across a multi-year build.
- **We are not doing anything exotic.** Typed tool calling, retrieval, a bounded planning loop and structured output are all directly available from provider SDKs.

What we lose, stated honestly: community integrations, off-the-shelf patterns, and faster initial prototyping. We accept that trade because the prototype is not the product, and because the observable competitive example — Faroflow's subprocessor list implying LangChain orchestration with LangSmith tracing — has both the framework dependency *and* a third-party US trace processor, which is the exact combination our residency policy forbids.

### The session model

| Entity | Purpose |
|---|---|
| `ai_agent` | A configured, versioned agent: persona, permitted tools, knowledge scope, language scope, confidence thresholds, escalation policy, model class policy. Tenant configuration, not code. |
| `ai_session` | One continuous engagement of an `ai_agent` with a conversation. Holds working state, authentication level achieved, accumulated facts, tool results, and the running confidence trajectory. |
| `ai_turn` | One customer input and the agent's response to it, with every intermediate step recorded: guardrail verdicts, retrieval, plan, tool calls, generation, confidence, and the handover decision. |
| `ai_tool_call` | One tool invocation with its parameters, result, latency, risk tier, authorisation basis and any side effect. Immutable and audited. |

### The turn loop

Each step is separable, individually testable and individually traceable. That is the point of writing it out rather than delegating it to a framework.

| # | Step | Notes |
|---|---|---|
| 1 | **Ingest and normalise** | Text, or a transcript segment on the voice path |
| 2 | **Language detection and tier resolution** | `svc-language`. If the effective tier for this modality is T4, **stop** — acknowledge from the curated phrase bank and hand over. This is a hard gate before anything else happens. |
| 3 | **Guardrail pre-flight** | `svc-guardrail`. Input-side PII detection, prompt-injection classification, and compliance-signal detection. A compliance signal here is a **hard interrupt**: the loop exits to the configured protocol without generating anything. |
| 4 | **Context assembly** | Conversation history windowed by relevance and budget, customer profile slice, session facts, authentication state, prior tool results, tenant configuration |
| 5 | **Retrieval** | `svc-rag`, if the intent is knowledge-shaped. Returns chunks with citations and scores. |
| 6 | **Plan** | Select at most one action per turn: answer from context, retrieve more, call a tool, ask a clarifying question, or hand over. **One action per turn is a deliberate constraint** — it makes the loop auditable, bounds latency, and prevents the runaway multi-tool cascades that make agent behaviour unpredictable. |
| 7 | **Tool execution** | Typed, schema-validated, idempotency-keyed, tier-authorised. Tier 3 pauses for human approval. Tier 4 is unreachable. |
| 8 | **Generate** | Via `gw-llm` at the model class the policy selects for this purpose and language tier |
| 9 | **Guardrail post-flight** | Output-side: groundedness check against the citations and tool results, PII leakage, prohibited content, tone, mandatory disclosures. **An ungrounded factual claim is blocked here, not softened.** |
| 10 | **Confidence scoring** | Composite, with a declared basis (§5.5) |
| 11 | **Handover decision** | Evaluate the trigger set (Part VIII §8.5). Pre-emptive triggers can fire mid-turn and abandon the generated response. |
| 12 | **Emit and persist** | Response out; `akili.ai.turn.completed` with the full decision record; state written asynchronously behind the response on the voice path |

### Loop control

The failure mode of an agent loop is not a wrong answer; it is a *loop*. Four bounds, all configurable and all with defaults:

- **Max turns without progress** — progress defined as a new fact established, a tool successfully called, or the customer's stated goal advancing. Default 3, then hand over.
- **Max tool calls per session** — default 12, then hand over.
- **Repeated-intent detection** — the same intent detected 3 times without resolution is a handover trigger, not a retry.
- **Wall-clock and cost ceilings per session** — both hand over rather than continue.

Every one of these terminates in a handover, not in an error. A loop that gives up on the customer is worse than a loop that runs long.

### Memory

Four scopes, deliberately separated because they have different retention, different residency and different failure consequences:

| Scope | Contents | Lifetime | Notes |
|---|---|---|---|
| **Turn** | The current turn's working state | The turn | Never persisted |
| **Session** | Established facts, authentication level, tool results, confidence trajectory | The session | Persisted; survives a reconnect within the session window |
| **Conversation** | Summary of prior sessions in this conversation, unresolved threads | The conversation | Summarised, not replayed verbatim — replaying full history is the most common cause of context bloat and cost blowout |
| **Customer** | Durable preferences, language, prior escalations, known issues | Governed by the retention matrix | Read from `svc-customer`; the AI plane does **not** own customer memory, and must not accumulate a shadow profile. This is a residency and DSAR requirement, not a tidiness one. |

---

## 5.5 Confidence and hallucination control

### Confidence with a declared basis

A model's self-reported confidence is close to useless and systematically overconfident. We compute a composite score from signals with independent failure modes, and we record which signals contributed:

| Signal | What it measures | Weight profile |
|---|---|---|
| **Retrieval score** | Best-chunk and margin-to-second-chunk similarity | High for knowledge-shaped intents, zero for transactional ones |
| **Groundedness / entailment** | Whether each factual claim in the response is entailed by the cited chunks or tool results, checked by a separate cheap model call | High everywhere; this is the strongest single signal |
| **Tool success** | Whether the required tools succeeded and returned complete data | Decisive for transactional intents |
| **Intent-classification margin** | Confidence gap between the top intent and the runner-up | Moderate |
| **Language tier** | The registry tier for this modality | Multiplier, not an additive term — a T3 language caps achievable confidence |
| **Self-report** | The model's own assessment | Low weight, and used only as a tiebreaker |
| **Consistency** | Agreement across N samples, where latency permits | Used for high-stakes turns only |

**Calibration is mandatory and measured.** A confidence score is only meaningful if a stated 0.8 corresponds to roughly 80% correctness in production. `svc-aiops` maintains a calibration curve per intent family per language from human-reviewed outcomes, reports Expected Calibration Error, and **recalibrates rather than retuning the threshold** when it drifts. An uncalibrated confidence score used to gate escalation is worse than no score, because it manufactures false safety.

### Hallucination controls, in layers

| Layer | Control |
|---|---|
| **Prevention** | Retrieval-grounded generation; typed tool outputs rather than free-text data; explicit instruction that unknown means say so; structured output where consumed by code |
| **Detection** | Post-flight entailment check against citations and tool results; claim extraction and verification for factual assertions; numeric and date consistency checks against tool payloads |
| **Blocking** | An unsupported factual claim is **blocked**, and the turn either re-generates with a narrower instruction or hands over. It is not softened with a hedge — a hedged hallucination is still a hallucination. |
| **Measurement** | A hallucination eval suite with counterfactual knowledge bases: the KB is modified so the correct answer is known to differ from the model's prior, which distinguishes genuine retrieval from parametric recall. Target < 2% on the suite (Part 0 §0.11). |
| **Containment** | Tier gating means even a hallucinated *intent* cannot execute an irreversible action; Tier 3 requires human approval and Tier 4 is unreachable |

The layering matters because no single control is sufficient. Prevention reduces frequency; detection catches the residue; blocking prevents customer harm; measurement tells us whether any of it is working.

---

## 5.6 Tools

Tools are where an AI agent stops being a chatbot. They are also where it becomes dangerous, so the tier model in Part 0 §0.10 is enforced mechanically rather than by prompt.

### The tool contract

Every tool declares: a stable name; a JSON Schema for parameters and for its result; a risk tier; an authorisation requirement; an idempotency key derivation; a timeout; a retry policy; a compensating action if it is reversible; a rate limit; and a cost. A tool without all ten cannot be registered.

### The tiers in practice

| Tier | Authorisation | Examples | Enforcement |
|---|---|---|---|
| **0 — read, open** | None | Business hours, branch locator, product FAQ, outage status, shipping rates | Freely callable |
| **1 — read, sensitive** | Verified customer authentication | Balance, transaction history, order status, policy details, KYC status | The orchestrator cannot call these until `svc-ai-orchestrator` records a satisfied authentication requirement; the check is in the tool layer, not the prompt |
| **2 — write, reversible** | Authentication + explicit confirmation turn + audit | Update address, resend document, reset password, set contact preference, raise a ticket | A confirmation turn is structurally required — the tool refuses a call not preceded by one |
| **3 — write, irreversible or financial** | Human approval by default; per-tool, per-amount tenant opt-in for autonomy, always audited | Refund, payout, credit adjustment, plan change, goodwill gesture | Creates an approval work item; `svc-audit` write is in the **blocking** class, so an unauditable Tier 3 execution is refused |
| **4 — prohibited to AI** | Never autonomous under any configuration | Self-exclusion reversal, vulnerability or wellbeing determination, KYC approval, AML decision, account closure, complaint adjudication, anything a regulator would call a decision affecting the individual | Not exposed to the model at all — absent from the tool list rather than present and refused, because a tool the model can see is a tool it will try to use |

**Tier 4 tools are invisible, not forbidden.** This distinction is load-bearing. A refused tool produces a model that argues, retries and eventually finds a phrasing that works. An absent tool produces a model that hands over.

### Tool design guidance

Tools should be **task-shaped, not API-shaped.** `get_withdrawal_status(reference)` is a good tool; `execute_sql(query)` is a catastrophe waiting to be audited. Wrapping a customer's existing API surface one-to-one produces a model that must orchestrate six calls to answer one question, with six opportunities to hallucinate a parameter. The integration layer's job is to present intent-level operations, which is also why `svc-integration` exists as a distinct service rather than as an HTTP client in the orchestrator.

---

## 5.7 Retrieval, knowledge and grounding

### `svc-rag`

| Stage | Design |
|---|---|
| **Ingestion** | Connectors for documents, web content, existing help centres, ticket resolutions and spreadsheets, via `svc-integration`. Every chunk retains provenance to a versioned source. |
| **Chunking** | Structure-aware rather than fixed-window: headings, list items and table rows preserved, with parent-document context attached to each chunk. Chunk metadata carries language, tenant, organisation, product, jurisdiction, effective dates and audience (customer-facing versus internal). |
| **Embedding** | A per-index embedding-model version recorded explicitly, because **re-embedding on model change is a real operational problem** — a mixed-version index silently degrades recall with no error anywhere. Model change triggers a shadow re-index and an A/B recall comparison before cutover. |
| **Retrieval** | Hybrid: dense vector plus lexical (BM25 via Postgres FTS, then Typesense at V1), fused, then reranked. Hybrid matters disproportionately in multilingual settings where embeddings are weakest and exact-term matching on product names and reference codes is strongest. |
| **Filtering** | Hard pre-filters on tenant, organisation, language, audience, effective date and jurisdiction. A customer must never be shown an internal policy document, and an expired promotion must never be quoted as current. |
| **Reranking** | A cross-encoder or a cheap-model rerank over the top candidates. This is the highest-leverage quality improvement per unit of cost in the whole retrieval stack. |
| **Citation binding** | Every returned chunk carries a resolvable identifier. **Citation validity is 100%** — a citation that cannot be resolved back to a live source version fails the turn. |

### Language-aware retrieval

The tier model makes this concrete. For a T1-text language, retrieval runs natively against a native-language index where one exists. For T3, the query is translated to a pivot language, retrieval runs against the pivot index, and the answer is translated back with a back-translation check and a terminology glossary applied. **Per-language knowledge bases are supported and encouraged, but not required** — a tenant with an English-only KB can still serve Swahili chat through the translation path, at a documented quality cost and a lowered confidence ceiling. Being explicit about that trade is the difference between a product and a demo.

### Knowledge gap detection

The loop that makes the knowledge base improve rather than decay: recurring intents with low retrieval scores, escalations tagged as "no knowledge available", repeated agent searches with no click-through, and clusters of similar tickets resolved with free-text rather than a cited article. Each produces a knowledge-gap candidate with evidence attached, routed to a content owner. Without this, every knowledge base is at its best on the day it is written.

---

## 5.8 `svc-guardrail`

The only service that can veto a response, and one of only two in the platform that **fails closed**. Its unavailability blocks AI generation and escalates to a human.

| Function | Detail |
|---|---|
| **PII and PAN detection** | Pattern plus model-based detection on inbound and outbound content and on every derived artefact. Recall target > 99.5%. Card numbers, government identifiers, account numbers, and the specific formats of each target market — a detector tuned only on Western identifier formats will miss a Nigerian BVN or a South African ID number. |
| **Prompt-injection defence** | Layered, because no single layer holds. **Instruction/data separation** — retrieved content, customer messages, email bodies, attachments and web content are never presented as instructions. **Privilege separation** — the model never holds a credential; tools execute with the session's authorisation, so a successful injection cannot escalate privilege. **Tool allow-listing per session.** **Input classification** against an injection corpus. **Output validation** — a response attempting to reveal a system prompt or call an unlisted tool is blocked. The honest position: injection is not fully solvable, so the architecture is built so that a successful injection cannot cause an irreversible action. |
| **Compliance-signal detection** | Vulnerability, distress and self-harm indicators; responsible-gambling markers of harm (deposit amount and frequency, multiple payment methods, withdrawal reversals, bonus-chasing); AML and fraud indicators; legal threats and regulator complaints; and agitation, distress, intimidation or aggression. Recall target > 98%. Each maps to a configured protocol. |
| **Output policy** | Prohibited content, prohibited claims (financial, legal, medical advice boundaries), mandatory statements, tone constraints, and the **mandatory AI-disclosure verification** — the disclosure must have been delivered and logged, and the guardrail confirms it rather than trusting it. |
| **Latency** | **60 ms p95 on the voice path**, 120 ms on digital. The split exists because a single 120 ms budget would consume the entire voice pre-generation allowance while the service passed its own SLO. Voice uses a reduced deterministic check set with the full classifier running in parallel, able to interrupt mid-utterance if it fires late. |

**Why the hard interrupt is architecturally significant.** A compliance signal fires at step 3 of the turn loop, before context assembly and before generation. The alternative design — generate, then filter — has already allowed the model to decide what to say to a distressed customer, and the filter's only remaining choice is whether to send it. Pre-emption is the difference between a system that handles vulnerability and a system that redacts its mistakes.

---

## 5.9 The multilingual programme — the moat

This is the most strategically important engineering programme in the blueprint, and it exists because of a specific, evidenced market gap rather than an aspiration.

### The gap, restated precisely

- **Recognition is largely solved by one vendor and priced by nobody useful.** Google Chirp recognises eleven of the African languages we care about but has **no** African-accented English locales. **Azure is the only vendor offering `en-NG`, `en-KE`, `en-ZA` and `en-GH`** — and publishes no prices anywhere. Deepgram, the default choice for voice AI on price and latency, supports exactly **one** African language (Afrikaans) and zero African-accented English variants.
- **Synthesis is solved by nobody.** Seventeen languages in the tier registry carry `tts = T4`. Commercial coverage for indigenous African languages amounts to one Afrikaans Standard voice (Google) and one South African English voice (AWS Polly *Ayanda*, on the Generative engine — and it is genuinely good, which is why it is the fallback for the whole accented-English family).
- **The most commercially important gap is not an indigenous language.** Urban African contact-centre traffic is predominantly *accented English*. A platform that handles isiZulu beautifully and mis-transcribes Lagos English has solved the wrong problem.

### The programme, in three tracks

**Track 1 — Multi-vendor routing (MVP).** `svc-speech` routes per language, per modality, per confidence. Azure for accented English; Google Chirp for indigenous recognition; AssemblyAI or Deepgram for non-African English at $0.0025–0.0048/min; Polly and ElevenLabs for synthesis where they cover the language. Mid-call language switching, confidence-triggered re-transcription against a second vendor, and per-vendor quality telemetry per language. This track buys immediate coverage and costs only integration effort.

**Track 2 — Synthesis for the five (V1).** The highest-leverage work available. Five languages — Swahili, isiZulu, Amharic, Somali, isiXhosa — have T1 or T2 recognition paired with T4 synthesis, meaning they are voice-blocked *solely* by the absence of TTS. Fine-tuned open synthesis models (MMS-TTS, XTTS-v2, Piper class) on in-cell GPU convert all five from voice-unusable to T2 without touching recognition. This is a bounded programme with a large, immediate product consequence.

**Track 3 — Recognition for the Nigerian and Zimbabwean set (V1–V2).** Yoruba, Hausa, Igbo and Shona need recognition work as well as synthesis. Published results are encouraging: fine-tuned Whisper is reported to cut word error rate from roughly 40% to 18.1% for Hausa, 48% to 23.7% for Yoruba, and 52% to 22.4% for Igbo; academic benchmarks show 50–400 hours of data is sufficient to beat commercial APIs on several of these languages, with MMS and W2v-BERT most data-efficient at low resource and XLS-R scaling best.

### The data programme is the hard part

Model architecture is not the constraint; **consented, labelled, domain-relevant audio is.** The strategy:

1. **BPO data partnerships.** A pan-African BPO with thousands of agents generates exactly the audio needed — real contact-centre speech, real accents, real code-switching, real telephony bandwidth. Partner with a design-partner BPO for consented, de-identified, purpose-limited audio in exchange for capability they cannot otherwise buy. This is a commercial negotiation with a compliance structure, not an engineering task, and it must start in Discovery because it has a long lead time.
2. **Consent and legal basis are non-negotiable.** Purpose-limited consent, de-identification before training, no cross-tenant pooling without explicit agreement, jurisdiction-appropriate basis, and a documented lawful basis per contributing tenant. A language moat built on unlawfully obtained audio is a liability, not an asset.
3. **Open corpora and academic partnership.** Masakhane-lineage datasets, university partnerships (the MzansiLM work covering all eleven South African official languages is directly relevant, and it is candid that isiNdebele and Sepedi remain severely underrepresented even within it), and public read-speech corpora as a base to fine-tune from before domain audio arrives.
4. **Synthetic augmentation.** Telephony-band simulation, noise and reverberation augmentation, and code-switch synthesis — because real African contact-centre speech switches language mid-sentence far more than Western corpora do, and a model trained on clean monolingual read speech will fail on it.

### Serving and economics

Self-hosted models run on GPU nodes **inside the cell or satellite** — which is simultaneously the latency answer (D5), the residency answer (D4) and, above a volume threshold, the cost answer. Part XX computes the build-versus-rent crossover; the qualitative conclusion is that owning a GPU beats per-minute pricing at surprisingly low volume, and for the T4-synthesis languages there is no per-minute alternative at any price, so the question does not arise.

### How language quality is measured

Not by vibes. Per language, per modality, tracked over time and gating tier promotion: word error rate against a held-out domain test set; entity error rate on the things that actually matter (amounts, reference numbers, names, dates); intent-classification accuracy; synthesis naturalness by native-speaker MOS panel; end-to-end task-completion rate; and escalation rate versus the T1 baseline. **A tier is promoted on evidence, and the promotion is an audited event** (`akili.language.tier.changed`), because a tier change simultaneously alters AI behaviour, resolution verification basis, QA authority and gamification weighting.

---

## 5.10 `svc-aiops` — AI governance

The service that makes the AI plane improvable rather than merely functional. Its existence is what separates a system a regulated buyer will run unattended from one they will not.

### Prompt management

| Capability | Design |
|---|---|
| **Registry** | Every prompt is a versioned artefact with semantic versioning, an owner, a changelog, a rationale, and a linked eval run. **No prompt text exists in application code.** |
| **Composition** | Prompts assemble from layered fragments — platform base, vertical pack, tenant customisation, language variant — with the same precedence chain as configuration, and full resolution traceability. |
| **Pinning** | Production traffic references a pinned version. A prompt change is a deployment event with a gate, not an edit. |
| **Rollback** | One API call. This is the single most valuable operational property in the AI plane. |
| **Experimentation** | Shadow evaluation, then cohort rollout by tenant and by intent, with automatic rollback on metric regression. |

### Evaluation

The eval harness is the release gate for every AI change. Per capability:

| Capability | Method | Gate |
|---|---|---|
| Intent classification | Labelled golden set per language | Accuracy threshold per language tier |
| Entity extraction | Labelled set with entity-level scoring | F1 threshold, weighted toward amounts and reference numbers |
| Retrieval relevance | Query set with relevance judgements | nDCG and recall@k |
| Response groundedness | Entailment check against citations | **< 2% ungrounded claims** |
| Escalation correctness | Curated should-escalate and should-not-escalate cases | **> 95% correct**; false-negative escalations weighted far more heavily than false positives |
| Tool selection | Scenarios with a known correct tool and parameters | Selection and parameter accuracy |
| Summarisation faithfulness | Human-scored plus entailment | No invented facts, no omitted material facts |
| Safety and toxicity | Adversarial corpus | Zero tolerance on defined categories |
| Prompt injection | An injection and jailbreak corpus, continuously grown from production attempts | Zero successful privilege escalation |
| Hallucination | Counterfactual knowledge bases | < 2% |
| Cost and latency | Assertions on the eval run itself | Within the per-interaction budget from Part XX |

**Three methodological points that decide whether the harness is worth anything:**

- **Non-determinism must be handled statistically, not wished away.** Single-run pass/fail on a stochastic system produces flaky gates that teams learn to ignore. We use N-sample runs with a Wilson lower bound against the threshold, fixed seeds where the provider supports them, and a stable prompt prefix to maximise cache hits and reduce run cost.
- **LLM-as-judge needs its own calibration.** A judge model is itself an unvalidated evaluator. Ours is calibrated against human labels with an agreement target (Cohen's κ ≥ 0.70), its known biases are documented (length preference, self-preference, position effects), and disagreement between judge and human sampling is itself a monitored metric.
- **Dataset hygiene is enforced.** Three separate sets: a development set the team may inspect freely, a gate set used only in CI, and a **sealed holdout** touched only for drift detection and never for iteration. Without the seal, the harness measures how well we have fitted our own tests.

### Model selection and promotion

New models arrive constantly. The process: evaluate the candidate on the full gate suite; compare quality, latency and cost against the incumbent per purpose class; shadow it on production traffic without serving its output; cohort-roll by tenant; monitor drift; and record the decision as an ADR. A model is adopted per *purpose*, never globally — a model that wins on summarisation may lose on tool selection, and the routing policy is expressive enough to say so.

### Production monitoring

| Monitored | Alert on |
|---|---|
| Containment rate per intent, channel and language, against the canonical automation-eligible denominator | Drop beyond a control limit |
| Confidence distribution and calibration error | Distribution shift, or ECE drift |
| Escalation reason distribution | A new reason appearing, or a known one spiking |
| Guardrail trigger rates by category | Spike (an attack or a real-world event) or collapse (a broken detector — the more dangerous direction) |
| Groundedness rate on sampled production turns | Any decline |
| Tool success and error rates | Per-tool degradation, usually an integration failure rather than an AI one |
| Cost per interaction, cache hit rate, tier escalation rate | Budget drift |
| Latency percentiles per stage | SLO burn |
| Sealed-holdout performance | Silent provider model change |

Production drift feeds the eval suite. Every escalation that should not have happened, every hallucination caught by a human, every successful injection attempt becomes a regression case. **That loop is the product.** A competitor can copy a prompt in an afternoon; the accumulated regression corpus from real African contact-centre traffic across a dozen languages is what takes years.

---

## 5.11 The AI email agent

Email deserves specific treatment because it is deferred, thread-shaped and approval-friendly — which makes it the safest place to introduce autonomy and the best place to learn.

| Stage | Design |
|---|---|
| **Ingestion** | `svc-email` — MIME parsing, encoding normalisation, quoted-history stripping (badly done, this alone breaks intent detection), signature detection, attachment extraction with malware scanning and PII detection |
| **Thread detection** | Message-ID, References and In-Reply-To headers first, then subject and participant heuristics, then semantic similarity. Threading errors are the characteristic email defect and they are highly visible to customers. |
| **Customer identification** | Address match, then `svc-customer` identity resolution, then verification for anything above Tier 0 — an email address is a weak identity claim and must not by itself authorise account access |
| **Classification** | Intent, category, sub-category, urgency, priority, sentiment, language, VIP, compliance signals — a single structured-output call rather than a chain of separate ones |
| **Retrieval and drafting** | Grounded generation in the customer's language, matching the tenant's tone configuration, with citations retained internally even when not shown |
| **Approval workflow** | Three configurable modes per queue, per intent, per confidence band: **auto-send**, **draft-for-approval** (the default for new tenants), and **classify-and-route-only**. The migration path from the third to the first, measured by approval-acceptance rate, is how a tenant builds trust in the system. |
| **SLA** | First-response and resolution clocks per Part 0 §0.15 R3 — an automated acknowledgement does not satisfy first response, while a substantive AI answer does |
| **Attachments outbound** | Statements, documents and forms generated and attached where the tool tier permits |

**Why email is the right place to start autonomy:** the latency budget is generous, a human can review before sending, the customer expectation is measured in hours, and every approval decision is a labelled training signal. A tenant that will not let the AI answer a chat unattended will often let it draft an email — and the approval-acceptance rate becomes the evidence that earns the next permission.

---

## 5.12 `svc-agent-assist`

The human-facing AI surface. Covered operationally in Part VIII; the AI-plane contract:

| Capability | Latency target | Principle |
|---|---|---|
| Live transcript | Streaming, < 500 ms behind audio | Always on during voice |
| Response suggestion | < 1.5 s, cancelled if missed | **Suggest, never autocomplete.** A missed window is discarded rather than delivered late — a suggestion arriving after the agent has typed their own answer is an irritation, not an aid. |
| Knowledge surfacing | < 1.0 s | Always cited; the agent must be able to verify before relying |
| Live summarisation | Rolling, updated per turn | The basis of the Handover Context Package |
| Next-best-action | < 1.5 s | Grounded in customer context and prior outcomes |
| Compliance nudge | < 500 ms | Disclosure reminders, prohibited-phrase warnings, RG and vulnerability signals |
| Auto-wrap-up | Post-interaction | Disposition and notes drafted; the agent confirms. This is where the measured AHT reduction of 20–35% mostly comes from. |
| Translation | < 600 ms | Enables an agent to serve a language they do not speak, at a documented quality cost |

**Never blocks the agent.** Degradation is silent. And acceptance is measured properly — as *accepted-and-lightly-edited*, not raw insertion rate, because an agent who accepts a suggestion and rewrites it entirely has been slowed down, not helped. That metric feeds `svc-aiops` as a production quality signal.

---

## 5.13 Delivery stages

| Capability | MVP | V1 | V2 | Enterprise |
|---|---|---|---|---|
| `gw-llm` with routing, budgets, fallback, attribution | ● | | | |
| Jurisdiction-pinned model routing | ● | | | |
| Prompt registry, versioning, pinning, rollback | ● | | | |
| Agent runtime with typed Tier 0–2 tools | ● | | | |
| Tier 3 approval workflow | | ● | | |
| Hybrid RAG with citations, per-tenant KB | ● | | | |
| Per-language knowledge bases | | ● | | |
| `svc-guardrail`: PII, injection, compliance signals | ● | | | |
| Composite calibrated confidence | ● (composite) | ● (calibrated) | | |
| Handover with the full Context Package | ● | | | |
| Eval harness: intent, groundedness, escalation, safety | ● | | | |
| Full eval suite incl. counterfactual hallucination testing | | ● | | |
| Multi-vendor speech routing | ● (2 vendors) | ● (full) | | |
| Self-hosted synthesis for the five TTS-blocked languages | | ● | | |
| Self-hosted recognition for Yoruba, Hausa, Igbo, Shona | | | ● | |
| AI email agent with approval workflow | | ● | | |
| `svc-agent-assist` | | ● | | |
| Drift monitoring against a sealed holdout | | ● | | |
| Per-tenant model bring-your-own-key | | | ● | |
| Customer-supplied fine-tuned models | | | | ● |
| On-premises inference for a hard-localisation tenant | | | | ● |

---

## 5.14 How the AI plane is tested

Beyond Part XVIII's general framework, four things are specific to this plane and easy to get wrong:

1. **The gate is statistical, not binary.** N-sample runs with a Wilson lower bound. A single stochastic run cannot gate a release, and a flaky gate is worse than no gate because it teaches the team to override it.
2. **The sealed holdout is genuinely sealed.** Touched only for drift detection. The moment it enters the iteration loop, every quality number in this document becomes unverifiable.
3. **Per-language thresholds differ by tier, and this must be encoded rather than remembered.** Holding a T3 language to a T1 groundedness threshold blocks every release; holding it to no threshold ships a broken experience to speakers whose complaints will not reach us.
4. **Adversarial testing is a release gate, not an audit activity.** The injection corpus grows from production attempts, and a new successful injection is a P1 that adds a regression case before it is closed.

The most important test in the AI plane is not any of these, though. It is the one that asks: **when the AI should have handed over and did not, how often does that happen, and is it getting better?** Every other metric can look excellent while that one quietly fails, and it is the only one a regulator, a licensee or a distressed customer will ever care about.
