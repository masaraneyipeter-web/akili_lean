# AKILI — 15-WEEK DELIVERY: FEASIBILITY, SCOPE AND THE DECISIONS THAT MAKE IT POSSIBLE

**For:** Peter, Enexus Services Limited
**Trigger:** a commitment to a customer and prospective investor to deliver the MVP within 15 weeks
**Status:** supersedes the 16-packet / 139-week cadence in `BUILD-OPERATING-MODEL.md` §5. That document's agent roster, ownership rules and gate mechanics still stand; its calendar does not.

---

## 1. The direct answer

**Pipelined. Strict makes 15 weeks arithmetically impossible, and it is not a close call.**

**The full MVP as defined in Part XV cannot be delivered in 15 weeks.** A re-cut MVP — the same architecture, the same quality gates, a narrower feature surface — can be, at 12 agents rather than 9, with zero slack and three specific ways it fails.

Two of the fourteen MVP acceptance criteria **cannot be met by week 15 at any level of resourcing**, because they are constrained by elapsed real-world time rather than effort. That is the single most important sentence in this document, and §5 explains it.

---

## 2. Why working 24 hours a day does not fix this

You are right that it changes the arithmetic, and I have used the full 168-hour week rather than a 40-hour one throughout. Continuous working removes **labour** as the binding constraint. It does not remove three others.

| Constraint | Why 24/7 does not help |
|---|---|
| **Serial dependency** | `packages/contracts` → tenancy → events → identity → config → gateway. Each link needs the previous one merged and verified. Twelve agents cannot make a chain shorter — they can only make each link faster, and each link has a floor. |
| **Single-owner work** | Three items are single-owner on Part XVII's own analysis: the tenancy model and its isolation generator, the SLA clock, and the AI orchestrator turn loop. Splitting them produces two conventions, DST bugs, and inconsistent state handling. A second agent on the SLA clock makes it later, not earlier. |
| **Your review bandwidth** | Eight gates need eight decisions from you, and pipelining means findings arrive continuously rather than in tidy batches. You are the only agent in this system that cannot be duplicated. |
| **Elapsed-time criteria** | Four consecutive weeks of real customer traffic is four weeks. Thirty consecutive days of green reconciliation is thirty days. An external pen test has a booking lead time. No amount of compute compresses a calendar. |

This is Amdahl's law with a human in it. The measured critical path is **63.9 agent-weeks of strictly dependent work**, and the plan compresses it into 15 calendar weeks by overlapping at a factor of about 2.5×. That is achievable. It is not comfortable.

---

## 3. Strict versus pipelined — the numbers

Both variants preserve the thing you actually asked for: **nothing reaches `main` without your recorded approval.** They differ only in whether agents may *prepare* independent work on their own branches while a gate is pending.

| | **Strict** | **Pipelined** |
|---|---|---|
| Rule | No work on the next block until the current gate is approved | Work not dependent on the pending block may proceed on branches; nothing merges to `main` |
| Calendar premium | **+54%** (measured on the S11–S20 chain: 26 pod-weeks becomes 40) | ~+8%, from integration overhead only |
| Effort needed for the re-cut scope | ~270 agent-week-equivalents | ~175–190 |
| Capacity available (12 agents, 15 weeks) | ~114 agent-weeks | ~114 agent-weeks |
| **Verdict** | **Misses by roughly 8 weeks.** Delivers about two-thirds of the scope. | **Lands week 14–15 with no slack** |
| Your approval still required | Yes, at all eight gates | Yes, at all eight gates |
| Risk if you send a block back | None — nothing downstream was started | Prepared work on the rejected block's dependants is discarded. Typically a few agent-days. |

### The recommendation

**Pipelined from week 4, strict through week 3.**

The exception matters. Weeks 1–3 build `packages/contracts` and `packages/tenancy` — the contract taxonomy every service generates from, and the row-level-security model every table depends on. Everything downstream is built on those two artefacts. Preparing work against an unapproved tenancy model is the one place where pipelining could cost weeks rather than days, so those two gates stay strict. From week 4, when the foundation is fixed, pipelining costs almost nothing and buys the eight weeks that make 15 possible.

---

## 4. The re-cut scope

Same architecture, same twelve quality gates, same Definition of Done. Narrower surface.

### What lands at the week-15 delivery gate

| Capability | Detail |
|---|---|
| **The full ten-step AI loop** | Customer message → AI disclosure → identity resolution → authentication → grounded retrieval with citations → typed tool call → resolution *or* handover with the complete Context Package |
| **Channels** | **Web chat and email.** Both fully working, both feeding the same work queue. |
| **The human contact centre** | Agent desktop with the omnichannel inbox, unified interaction surface, customer context pane, knowledge search, disposition, transfer, escalation, agent state |
| **Routing** | Universal Work Item, skills, language, priority, queues, overflow, presence, real-time offer delivery |
| **Ticketing** | Ticket domain, lifecycle, assignment, routing, and **a working SLA clock** with correct pause/resume, business hours and DST behaviour |
| **Customer 360** | Identity resolution across both channels, unified profile, interaction timeline, consent record |
| **Language tiering** | The per-modality registry, detection, the T4 refusal path, and one indigenous language at T1 text |
| **AI governance** | `gw-llm` with jurisdiction-pinned routing and per-tenant budgets, versioned prompts in `svc-aiops`, guardrails failing closed, the eval harness |
| **The security floor — non-negotiable** | Tenant *and* organisation isolation with the generated RLS test, encryption, RBAC at the service boundary, audit with the blocking/spooling split, PII redaction with fan-out, the AI-disclosure ledger |
| **Administration** | Queues, skills, SLA policies, business hours, statuses and AI agent configuration, all changeable without a deployment |
| **Observability** | OpenTelemetry to SigNoz, Langfuse for AI traces, SLO alerts on every service |

### What does not land by week 15, and when it does

| Deferred | Lands | Why deferred |
|---|---|---|
| **WhatsApp connector** | wk 16–17 | Meta business verification and WABA onboarding is an external lead time measured in weeks, not an engineering task. **See §8 — this is the one item that must start in the next 72 hours if you want it at all.** |
| **The embeddable widget** | wk 16 | Web chat works at G6 and G8 through the connector harness client, which is functional but unbranded. You will be demoing chat without a polished widget — decide now whether that is acceptable in front of this customer. |
| **The Resolution Ledger and billing metering** | wk 18 | Consequence stated plainly: **you cannot produce an interrogable invoice until week 18.** Pilot usage is metered but not billable-grade. |
| Workflow automation engine | wk 17 | |
| AI ticket intelligence (auto-categorisation, duplicate detection) | wk 17 | |
| Escalation chains, ticket merge and split | wk 18 | |
| Ticket analytics and the report engine | wk 19 | |
| Agent-assist copilot | wk 19 | |
| **External penetration test** | booked wk 12, executes wk 16, reports wk 17 | Security *hardening* is continuous and in scope; the third-party test is not compressible |
| Supervisor console (beyond a thin view) | wk 19 | |
| Customer portal, WFM, QA, gamification, campaigns, all voice | V1 | Already out of the Part XV MVP |

---

## 5. The two criteria that cannot be met at any resource level

This is what needs saying to the customer and the investor now, in week zero, rather than being discovered in week fourteen.

| MVP acceptance criterion (Part XV §15.6) | Requirement | Why week 15 is impossible |
|---|---|---|
| **#3** — the AI resolves ≥40% of automation-eligible contacts, measured over **four consecutive weeks of real traffic** | Four weeks of a real customer sending real volume | The AI loop closes at the week-15 gate. Four weeks of traffic after that is **week 19 at the earliest**, and only if the customer is live on day one of week 16. |
| **#9** — yesterday's numbers reconcile to zero variance, **thirty consecutive days** | Thirty days of green reconciliation | The analytics spine lands week 8. Thirty clean days from week 8 is week 12 — *achievable*, but only if nothing in the ingestion path changes after week 8, which it will. Realistically **week 17–18**. |

Both are **pilot-exit** criteria, not delivery criteria. The distinction is real and defensible: what you hand over in week 15 is a system **entering** pilot, not a system that has **completed** one.

### Language I would use with the customer

> "In fifteen weeks we deliver a working platform your agents can run a shift on: AI-first web chat and email, seamless handover to your people with full context, ticketing with live SLAs, and the full security and audit floor. It goes into pilot with your team in week 16. Two of our acceptance measures — the AI resolution rate and thirty days of clean reconciliation — are measured *on your traffic*, so they complete during the pilot in weeks 19 to 20. WhatsApp follows in week 17, subject to Meta's onboarding, which we start this week."

That is a commitment you can keep. "MVP complete in 15 weeks", unqualified, is not — and the gap would surface in the worst possible week.

---

## 6. Is 6 + 2 + 1 adequate?

**For capacity, yes. For the critical path, no — in two specific places.** My recommendation is **12 agents**, and the additions are targeted rather than general.

| Change | Why |
|---|---|
| **Split `coder-workcase` → add `coder-case`** (`svc-ticket`, `svc-sla`, `svc-workflow`) | Ticketing plus the SLA clock is 24 pod-weeks on the critical path. One agent owning routing, presence, realtime, customer *and* ticketing *and* the SLA clock is the second most likely way this slips. |
| **Split `coder-ai` → `coder-ai-platform` + `coder-ai-agent`** | The AI plane is 30 pod-weeks across the last two blocks. S31's turn loop is single-owner and must not share an agent with the platform layer beneath it — the platform layer is exactly what the loop is waiting on. |
| **Add `integrator`** | With eight coders pipelining continuously, merge and CI triage becomes the bottleneck. You do not want a coder doing it, and you do not want the orchestrator resolving conflicts it does not own. |
| Keep 2 auditors on the strongest model | The least defensible place to economise. An auditor that misses a tenant-isolation defect costs more than the entire model spend of the block it audited. |
| Keep 1 gatekeeper, **with a new weekly obligation** | Eight gates is fine. But with pipelining and 24/7 agents you cannot wait for a gate to learn something is wrong, so the gatekeeper now also produces a one-page Friday status between gates. |

**Utilisation at 12 agents:** roughly 103 agent-weeks of work against 114 available — **90%**. That is the right side of the line but not by much, and it hides a shape problem: about 15 agent-weeks sit idle in weeks 1–6 (the foundation is narrow and cannot absorb them) against a 7 agent-week shortfall in weeks 7–15. The plan closes that by having the idle front-half capacity **pre-build** the test fixtures, eval datasets, injection corpus, load harnesses and demo harness that weeks 7–15 would otherwise have to stop and build.

**If you hold the roster at 9:** the honest estimate is **18–20 weeks** for the same re-cut scope. Nine agents is not a failure — it is a different date.

---

## 7. The three ways this fails

Named so they are recognised in week six rather than week fourteen.

**1. S31 — the orchestrator turn loop.** 6.9 agent-weeks of single-owner, non-splittable control flow, and its last hard dependency (grounding and citations from S30) lands in **week 14 with the delivery gate in week 15 and no recovery week.** This is the highest-probability failure in the plan.
*Mitigation:* `coder-ai-agent` starts the loop's skeleton, tool contracts and eval harness in week 10 against a stubbed retrieval layer, so week 14 integrates rather than builds. `coder-ai-platform` delivers S30's citation contract in week 12 even if its implementation lands week 14.

**2. S08 — `svc-config` plus `svc-audit`.** 5.2 agent-weeks inside `coder-platform`'s 19-agent-week chain, which has only 8 calendar weeks. This one fails *earlier and more quietly* than S31: if it slips, G4 slips, and everything downstream slips with it.
*Mitigation:* four capacity lends into that chain in weeks 5–7. If any one of them fails to land, escalate at G3 rather than discovering it at G4.

**3. Your availability.** Eight gates plus continuous decisions, against a fifteen-week window that includes at least one investor process. If a blocking decision waits three days, the plan loses three days it does not have.
*Mitigation:* a 12-hour response commitment on blocking decisions, a named alternate for non-hard-stop gates, and the gatekeeper's Friday page so nothing surprises you at a gate.

---

## 8. What must happen in the next 72 hours

None of this is agent work, and all of it gates agent work.

| # | Action | Why 72 hours |
|---|---|---|
| 1 | **Start Meta/WhatsApp BSP onboarding** — business verification, WABA, display name | Weeks of external lead time. Start now and it lands week 17; start in week 6 and it does not land at all. |
| 2 | **Get the design partner's knowledge base and 200–500 historical tickets** | Needed in week 1 for the containment feasibility test, and by week 10 for the AI to demo on *their* content rather than fixtures. Without it, G8 demos on synthetic data and convinces nobody. |
| 3 | **Run the containment test before Sprint 1** | Point an off-the-shelf model at their real tickets and knowledge base and measure the resolution rate. Two engineer-days. If it comes back at 15% rather than 40%, you need to know in week 1 — that is a scope conversation, not a build problem. |
| 4 | **Book the penetration test for week 16** | Lead time on a competent vendor is 3–4 weeks. |
| 5 | **Write your name in the gate ledger** | Done — `.claude/gates/LEDGER.md` now records Peter on the P00 bootstrap row. Until it did, the hook blocked every write, which is the control working as intended. |
| 6 | **Confirm the deferred list in §4 with the customer** | Particularly WhatsApp, the widget and the two pilot-exit criteria. A week-zero conversation is a scope agreement; a week-fourteen one is a broken commitment. |

---

## 9. The recommendation, stated plainly

Go. Pipelined from week 4, twelve agents, the scope in §4, and the six actions in §8 starting today.

Tell the customer fifteen weeks to a pilot-ready platform on chat and email, WhatsApp at seventeen, and the two traffic-dependent measures completing during the pilot at nineteen to twenty. That is a commitment the plan supports with about 10% headroom, which is thin but real.

What I would not do is hold the full Part XV scope, keep nine agents, and hope. The arithmetic does not close, and the way that failure presents is not a graceful slip — it is week fourteen with the AI loop half-integrated and a demo that cannot be given.

**The one thing that would most improve the odds is not an engineering decision.** It is getting that customer's real tickets and knowledge base into the build in week one. Everything about G8 — whether the AI actually resolves their contacts, whether 40% is the right number, whether the demo lands — turns on content we do not yet have.

---

## 10. CONFIRMED — 12 agents, 15 weeks

Adopted by Peter, 22 August 2026. Recorded as ADR-013 (pipelined from week 4) and ADR-014 (roster 9 → 12). The kit is configured accordingly: 12 agent definitions, eight blocks, four hard stops, and the ledger signed.

Two open items from the plan are now ruled on, because both would otherwise be discovered late and one of them is the investor-facing demo.

### 10.1 Ruling — the AI-disclosure ledger has a home from week 1

**The problem.** EU AI Act Art. 50 requires an immutable record of every AI disclosure delivered, and penalties reach €15m or 3% of turnover. The natural owner is `svc-compliance`, which is deferred to week 17. Until this ruling, the disclosure record had no owning service inside the 15 weeks — and the B8 delivery demo opens with it.

**The ruling.** `svc-audit` carries the disclosure record as a **typed immutable record class** from week 6, owned by `coder-platform`. It sits in the audit store's **blocking class**: if the disclosure record cannot be written, the AI turn does not proceed. It migrates to `svc-compliance` at week 17 with no change to the record's shape or its history.

**Why this way.** The disclosure record is append-only, tamper-evident and legally load-bearing — which is exactly what `svc-audit` already is. Building a second immutable store for one record type would be the worse outcome, and stubbing it would mean the delivery gate demonstrates a control that is not really there.

### 10.2 Ruling — the demo needs a real chat surface, not a harness client

**The problem.** With `widget-web` deferred to week 16, the plan's declared caveat was that the customer surface at G6 and G8 is the connector harness client — functional, unstyled, and not something to put in front of an investor. G6 and G8 are the two commercially decisive gates. The demo *is* the deliverable at those moments.

**The ruling.** Split the widget in two:

| | Scope | Owner | Week |
|---|---|---|---|
| **Demo chat surface** | An embeddable chat panel that looks and behaves like a product: message list, composer, typing indicator, agent identity, file attach, the AI disclosure rendered properly. No Shadow DOM isolation, no offline queueing, no 60 KB budget, no cross-browser matrix. | `coder-frontend` | **week 11** — in scope, ~1 agent-week |
| **Production `widget-web`** | The real thing: Shadow DOM isolation, ≤ 60 KB gzip, offline queueing across reconnects, 3G time-to-interactive, the full browser matrix including iOS Safari | `coder-frontend` | week 16 — unchanged |

**The cost.** Roughly one agent-week, taken out of the plan's ~10% headroom. That is a real cost and I am recommending it anyway: arriving at the delivery gate with a working AI loop and a demo that looks like a test harness is a bad trade against one agent-week.

**The constraint.** The demo surface is **explicitly not shippable** and must be labelled as such in the repository, so that nobody mistakes it for the widget in week 16 and builds on it. `coder-frontend`'s work order says so.

### 10.3 The 24/7 question — how agents actually run continuously

You said the agents work 24 hours a day, and the plan depends on that being literally true. It is worth being precise about what makes it true, because it is not automatic.

An agent runs when something dispatches it. Left alone, a Claude Code session does the work in front of it and then waits for a human. For continuous operation you need one of three things, and I would use the second:

| Option | How it works | Verdict |
|---|---|---|
| **A long-running orchestrator session** | One session stays open and keeps dispatching subagents as each returns | Simplest, but it dies with the terminal, the laptop or the network, and loses its place |
| **Scheduled dispatch (recommended)** | A scheduled task wakes the orchestrator on a fixed cadence — every 2–4 hours. It reads `PROGRESS.md` and the gate ledger, dispatches whatever is unblocked, and exits. State lives in files, not in a conversation. | Survives restarts, survives a closed laptop, and is auditable. Each wake leaves a trace in the integration report. |
| **Per-agent scheduled sessions** | Each of the twelve wakes on its own schedule | Maximum parallelism, but twelve independent sessions with no shared view produces exactly the co-ordination failure the roster is designed to avoid |

**The design consequence, and it is the reason this matters:** with scheduled dispatch, **no agent may depend on conversational memory.** Everything an agent needs must be in `CLAUDE.md`, its own definition, the work order, `PROGRESS.md` and the gate ledger. That is already how the kit is written — every agent definition says "nothing in this build depends on remembering a previous conversation" — but now it is load-bearing rather than good hygiene.

Two practical notes. **Batch size matters:** a wake that dispatches one agent and exits wastes the cycle, so each wake should dispatch everything currently unblocked. And **the human gate still holds** — a scheduled wake that finds no APPROVE for the previous block dispatches nothing, logs why, and exits. The hook enforces it whether a human is watching or not, which is precisely the point of putting it in a hook rather than a prompt.

### 10.4 Two things I still need

| # | Needed | By |
|---|---|---|
| 1 | **Confirm the demo-surface ruling** in §10.2 — it spends about one agent-week of a thin headroom. If you would rather demo on the harness client and keep the buffer, say so and I will revert it. | before week 10 |
| 2 | **The design partner's content** — knowledge base and 200–500 historical tickets | week 1. This is the single highest-leverage input available and nothing substitutes for it. |
