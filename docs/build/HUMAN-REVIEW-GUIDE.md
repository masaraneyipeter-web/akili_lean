# AKILI BUILD — THE HUMAN GATE: A REVIEWER'S GUIDE

**For:** the sponsor. You will read architecture; you will not read diffs. That is the correct division of labour and this guide is built around it.

**Your authority:** you are the only actor in this build who can approve a packet, and the only actor who can waive a BLOCKER. Nine agents can find, fix, measure, audit and report. None of them can decide. The orchestrator refuses to dispatch packet *N+1* until your decision on packet *N* is in the gate ledger, so the build genuinely stops at your desk sixteen times.

---

## 1. Your job at a gate

Three questions. Everything else is delegated, and delegating it is not laziness — it is the only way your fifteen minutes are spent on what only you can do.

| Question | What it means | What answers it |
|---|---|---|
| **Is it real?** | Does the thing exist and work, or does a report say it does? | The demo you watch live, and §5 of the Human Review Packet — specifically the gates reported as not run or not applicable. |
| **Is it right?** | Is this what we should have built? Is the API shape, the behaviour, the tone, the cost per unit what a Nairobi BPO will actually pay for? | §3 (what was built, in plain language), §7 (deviations), and your own judgement about the market. No agent has this judgement. |
| **Should we continue?** | On this plan, at this pace, with this architecture, to the next packet? | §8 (decisions), §9 (risks accepted), §10 (debt), and the variance number in §1. |

**Explicitly not your job:** verifying that tests pass, reading the diff, checking coverage arithmetic, reproducing a finding, arguing about a lint rule, or deciding which coder fixes what. All of that is what the twelve gates and the two auditors exist for. If you find yourself doing any of it, the report failed and you should say so rather than compensate for it.

---

## 2. The fifteen-minute review

In order. The order matters: reading the verdict first gives you a hypothesis, and everything after it is you testing that hypothesis rather than assembling one.

| # | Step | Time | What you are looking for |
|---|---|---|---|
| 1 | Read §2, the verdict paragraph and recommendation | 1 min | Does the recommendation match the paragraph? A hedged paragraph with an APPROVE recommendation is the commonest tell in the whole document. |
| 2 | Watch the demo (§4) | 5 min | That it runs live in front of you, including the deliberate failure step. Interrupt and ask for a step to be re-run if anything is ambiguous. |
| 3 | Scan the gate table (§5) for `FAIL`, `not run`, and `N/A` | 2 min | Not the passes — the absences. Check every `N/A` names a declaration made before the packet started. Check the thin-margin table. |
| 4 | Read §7, deviations, in full | 2 min | Every row. This is the section that tells you whether you are still building the thing you specified. |
| 5 | Read §12, attestation | 2 min | The right-hand column. What did `gatekeeper` take on an agent's word, and does that list contain anything you would have wanted verified? |
| 6 | Answer §8, the decisions | 2 min | Each one, with a yes/no or a chosen option. Do not defer a decision to "let's see how it goes" — that is an APPROVE without saying so. |
| 7 | Record the decision | 1 min | §4 of this guide. Nothing proceeds until it is written down. |

Fifteen minutes total, four at a hard stop plus the extra evidence in §8 below. If a report cannot be reviewed in fifteen minutes, that is a fact about the report, not about the packet. Send it back to `gatekeeper` for compression and do not try to read a bad report harder.

---

## 3. The four decisions

| Decision | Correct when | What happens next |
|---|---|---|
| **APPROVE** | All twelve gates green or lawfully N/A; no open BLOCKER; deviations understood and either accepted or ADR'd; you can answer "yes" to all three questions in §1. | You record APPROVE in the gate ledger. `/packet-start` for the next packet unlocks. Debt and risks carry forward on the register. |
| **APPROVE WITH CONDITIONS** | The packet is sound and the next one can safely begin, but something specific and nameable must be true by a specific point. Conditions must be testable and dated — "fix the reranker latency before `svc-ai-orchestrator` takes a dependency on it" is a condition; "keep an eye on performance" is not. | You record the decision with each condition written out. The next packet starts. Every condition appears in the next packet's Human Review Packet as an explicit row until it is closed. **The same condition may not be carried twice in a row** — see §7. |
| **REMEDIATE** | There is an open BLOCKER, or a MAJOR whose cost of deferral you judge to exceed the cost of fixing it now, and you believe the design is sound and the implementation is not. | The packet stays open. `/remediate` routes findings to owning coders and increments the counter. If two rounds are already spent, this is not available to you — the packet has escalated and your real choice is between accepting the finding and re-planning. |
| **STOP AND RE-PLAN** | The specification cannot be satisfied as written; two remediation rounds failed for the same reason; a gate result reveals that an assumption in Part 0 is wrong; the variance says the plan is not the plan any more; or the demo showed you something you did not want. | The build halts. No packet is dispatched. You and `gatekeeper` reopen the affected part of the blueprint, file ADRs, and re-sequence the remaining packets. **This is a normal outcome, not a failure.** A sixteen-packet build with no STOP in it either had a perfect plan or stopped noticing. |

---

## 4. How to record the decision

The decision goes in `.claude/gates/LEDGER.md` — one row per gate, append-only, never edited. The orchestrator reads this file and only this file. It will refuse to dispatch the next packet without a row whose packet ID matches, whose decision is `APPROVE` or `APPROVE_WITH_CONDITIONS`, and whose decision-maker is the human rather than an agent.

| Field | Content |
|---|---|
| Packet | `P__` |
| Decision | `APPROVE` / `APPROVE_WITH_CONDITIONS` / `REMEDIATE` / `STOP_AND_REPLAN` |
| Decided by | your name — not an agent name, ever |
| Timestamp | ISO 8601 UTC |
| Conditions | one line each, testable, with the packet by which each must be closed. Empty for a plain APPROVE. |
| Report reference | the Human Review Packet's path and the integration head commit it covers |
| Waivers granted | criterion, reason, compensating control, expiry date ≤ 30 days. Empty is the normal case. |

Two mechanical facts worth knowing. **An agent cannot write this file** — the pre-write hook blocks it, so a helpful coder cannot record your approval for you, and a stalled build cannot unstick itself by inventing one. And **a `REMEDIATE` or `STOP_AND_REPLAN` row does not unlock anything** — those are recorded so the history is complete, not so work can continue.

---

## 5. Questions worth asking every time

Short list, asked at every gate regardless of how well the packet went. Their value is in being asked unconditionally; an agent that knows a question is coming prepares an honest answer.

| Question | What a good answer looks like | What a bad answer looks like |
|---|---|---|
| **"Show me the isolation test failing."** | A live run with the RLS policy disabled or a tenant predicate removed, the test going red, and the failure naming the table. | Anything that is not a live red test. This question is how you verify G6 is a mechanism and not a claim. Ask it at every gate, forever. |
| **"What did you take on an agent's word?"** | A specific list, matching §12's right-hand column, with reasons. | "Everything was verified." Nothing is ever fully verified, and a `gatekeeper` claiming otherwise has stopped distinguishing. |
| **"What did we defer, and when is it due?"** | The debt register with repayment packets named. | Debt with no repayment packet, which means it will never be repaid. |
| **"What is the thinnest pass margin in the packet?"** | A number, and whether it is trending toward or away from the threshold. | "Everything passed." A gate passing by 0.4 points is a gate that fails next month. |
| **"What would you have done differently with two more days?"** | Something concrete — a test level, a refactor, a dataset expansion. | "Nothing." That answer means either the packet was over-estimated or the agent is not thinking about quality it did not have time for. |
| **"Which part of this are you least confident about?"** | A named area with a named reason. | Reassurance. |

---

## 6. The tells that something is wrong

These are not hypotheticals; each one is a specific way an agent-run build degrades while continuing to report green.

| Tell | What it usually means | What to do |
|---|---|---|
| A gate reported `N/A` that should apply | The declaration was made after the diff, not before. A frontend packet that touched an API path parameter is not exempt from G6. | Check the declaration's origin in the work order. If it postdates the packet's first commit, it is a BLOCKER and the packet is REMEDIATE. |
| **Coverage rising while test count falls** | Tests were deleted, not written. Deleting a poorly-covered test raises the percentage. | Ask for the test-count delta alongside the coverage delta at every gate. This is the single most reliable tell in the list. |
| An auditor with no findings, two packets running | Either the auditor has stopped looking, or it is being run with the wrong scope, or it is reporting to the coder instead of to `gatekeeper`. Auditors on a real codebase always find something. | Ask `gatekeeper` for the auditor's severity distribution across all packets. A flat zero is a broken auditor, not a clean codebase. |
| Remediation rounds always landing at exactly two | Findings are being made to fit the budget: severities downgraded, or findings re-described so a third round starts as a first. | Ask for findings matched on failure scenario rather than summary text across the packet. `gatekeeper` is required to do this; ask to see it. |
| A demo that is a screenshot, a recording, or a narration | The thing does not work live, or nobody watched it. | Refuse the packet. Do not negotiate about this one — it is the cheapest possible fraud and the most damaging. |
| Deviations described as "minor" | The word is banned in the template precisely because it is a request to skip the row. | Read the row. Ask what it would take to build it as specified. |
| Estimates that never slip | Scope is being cut silently to hold dates. Something was dropped and reported as done. | Compare §3 against the packet specification line by line, and check §7's omissions list. An omission list that is always empty is not credible. |
| A verdict paragraph that hedges but recommends APPROVE | `gatekeeper` has seen something and is deferring to the momentum of the build. | Ask the direct question: "what did you nearly recommend?" |
| Debt registered but never repaid | The register has become an archive. | At every gate, check the count of debt items whose repayment packet has already passed. Non-zero is a STOP conversation, not a note. |

---

## 7. What NOT to do at a gate

| Do not | Why |
|---|---|
| **Review code line by line** | You will find real things and miss the important ones, you will spend an hour, and you will have substituted your judgement for a gate on the cheapest question while leaving the expensive ones unanswered. If you do not trust the gates, fix the gates. |
| **Redesign at the gate** | A gate is a decision point on work already done. New design at a gate arrives with no ADR, no estimate, no consumer analysis and no gate coverage, and it lands on agents mid-context. If a redesign is needed, that is a STOP AND RE-PLAN — which is a legitimate and available answer. |
| **Approve conditionally more than twice in a row for the same condition** | The third time, the condition is not a condition; it is something you have decided not to require. Either enforce it as REMEDIATE or drop it into the debt register with a repayment packet and stop pretending. Carrying the same condition indefinitely is how a quality bar erodes without anyone deciding to lower it. |
| **Let a hard stop become a soft one** | The four hard stops exist because the four things they check are unrecoverable later. "We're behind, let's do a light review this time" at P08 or P12 converts a structural review into a status meeting, and the cost lands in P15 when it is three times higher. |
| **Approve to unblock idle agents** | Agent idle time is cheap. A wrong approval at P04 propagates through twelve packets. |
| **Accept a BLOCKER waiver you have not written down** | A verbal acceptance is not a waiver. Waivers are dated, name a compensating control, expire in ≤ 30 days, and cannot be renewed. G6 failures and the Part XVIII §18.5.11 zero-tolerance list are unwaivable even by you. |

---

## 8. The hard stops

Four packets end in a hard stop: **after P04, P08, P10 and P12.** Each closes a phase whose defects cannot be economically fixed afterwards.

| Hard stop | What closes | Why it is unrecoverable later |
|---|---|---|
| **After P04** | Identity, configuration, audit, the API gateway, tenancy and RLS — the platform foundation every other packet builds on. | A tenancy or authorisation model defect discovered at P12 means re-testing every table and every endpoint built in between. This is the most expensive gate in the build to get wrong. |
| **After P08** | The end-to-end digital contact centre: channels, routing, presence, real-time, the agent workspace. First point at which a real conversation can be handled by a real agent. | The work-item abstraction and the desktop's interaction model are now assumptions in every later packet. Changing them later is a rewrite, not a refactor. |
| **After P10** | The MVP cut line: ticketing, SLA, language tiers, and human handover proven on every enabled channel. | This is the last gate before AI. If handover is not unconditional here, every AI packet afterwards inherits a customer who cannot reach a person — the one property Part 0 §0.2.6 forbids. |
| **After P12** | The AI plane and the Resolution Ledger: orchestrator, tool SDK, disclosure, and the billable unit. | The Ledger is the invoice (D6) and buyers will contest it. A metering or verification defect here becomes a revenue dispute with a customer, and the AI behaviour contract in §0.10 is a regulatory surface, not a quality one. |

**What is different at a hard stop:**

| Difference | Detail |
|---|---|
| **Zero waivable items** | Every gate must be green. No coverage waiver, no dated exception, no deferred assertion. This mirrors Part XVIII's treatment of Pilot Entry, Production Entry and Enterprise Readiness. |
| **Extra evidence required** | The full G9 load profile plus a soak, not the smoke profile. The full G8 suite at N=5, not a subset, on AI-plane stops. The full G6 run across every table, not the changed set. A DAST run. A migration rehearsal on the volume fixture. The compatibility matrix across the last two published contract versions. |
| **Architectural review, not a diff review** | `auditor-quality` produces a written assessment of the assembly rather than the parts: coupling introduced, SLO composition (a 99.99% path with a synchronous 99.9% dependency is bounded at 99.9%, and this is the gate that finds it), what the next order of magnitude of load looks like, and which decisions made in this phase will be expensive to reverse. |
| **A longer review slot** | Budget 60–90 minutes, not fifteen. Watch a longer demo. Have someone who will use the product in the room for P08 and P10 — an agent or a supervisor, not an engineer. |
| **Open waiver sweep** | Every waiver granted since the last hard stop is reviewed and either closed or converted to unwaivable. An expired waiver is a blocker. |
| **Debt reckoning** | Every debt item whose repayment packet has passed is either repaid before the stop clears or escalated to a STOP AND RE-PLAN conversation. |

---

## 9. Escalation

Bring in an outsider when the failure mode is one that no participant in the build can see, and pay for it in the three places where being wrong is not recoverable by apology.

| When | Who | Why it is worth the money here |
|---|---|---|
| **Before P04 clears** — a one-day architecture review of tenancy, RLS, the Keycloak realm strategy and the authorisation model | An external engineer with multi-tenant SaaS and Postgres RLS experience | This is the cheapest high-value external spend in the entire build. Every subsequent packet inherits these decisions, the generated isolation tests prove the model is enforced but not that the model is right, and Part 0's hybrid realm strategy has a hard architectural review at 200 realms that is easier to plan for now than to discover later. One day, and it either confirms the design or saves a rewrite. |
| **At P12 or immediately after** — an external AI red team, and separately a review of the Resolution Ledger's verification logic | An AI security specialist; and a commercially-minded reviewer who has argued about an invoice | Part XII §12.15.3 already requires an external AI red team before the first AI go-live, so this is scheduled spend brought forward to where it can still change the design. The Ledger review is the one nobody thinks to buy: D6 makes the Ledger the invoice, the verification basis differs by language tier, and a customer's finance team will interrogate it. Being wrong here is a revenue dispute and a reference problem. |
| **At P15, before pilot** — the external application penetration test with **tenant isolation as a named objective** | A penetration testing vendor | This is mandatory rather than optional (Part XII §12.15.3, Part XVIII Gate 3 criterion 11) and must not be compressed to fit a date. Name tenant isolation in the scope explicitly; a generic web-app test will not find the class of defect that matters most here. |

Two escalations that are cheaper than they look and worth taking outside the schedule: a **native-speaker review** for any language before it is offered commercially, which Part XVIII budgets at roughly $1,200–2,000 per release across seven languages and which is the line item most likely to be cut under pressure; and **one real BPO supervisor** watching the P08 and P10 demos, which is the only mechanism in this entire build capable of catching a workspace that passes every gate and that nobody can work in for eight hours.

---

**The one-line summary.** The gates make "no errors" mechanical; twelve of them, run by CI, evidenced in artefacts, and untouchable by the agents they judge. What they cannot make mechanical is whether the right thing was built, and that is the only question at your gate that nobody else can answer.
