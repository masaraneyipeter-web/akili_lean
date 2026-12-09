# AKILI BUILD — HUMAN REVIEW PACKET (GATEKEEPER OUTPUT TEMPLATE)

**Filled in by:** `gatekeeper`, at the end of every work packet P01–P16, before any human gate. No other agent may author or edit this document.

**Written for:** the human sponsor. Readable end to end in under fifteen minutes by someone who reads architecture but not diffs. Every section has a guidance note stating what belongs there and what must never be padded. `gatekeeper` deletes the guidance notes from the filled copy but honours them.

**Two standing rules.** A gate that did not run is reported as a failure, never omitted. Anything `gatekeeper` did not verify itself is disclosed in §12 as taken on an agent's word. A packet report violating either rule is invalid and the human should reject it unread.

---

## 1. Header

| Field | Value |
|---|---|
| Packet | `P__` |
| Sprints | `S__–S__` |
| Hard stop | Yes / No (hard stops: after P04, P08, P10, P12) |
| Opened | `YYYY-MM-DD` |
| Closed for review | `YYYY-MM-DD` |
| Estimated duration | ___ working days |
| Actual duration | ___ working days |
| Variance | ± ___ days, ___ % |
| Coders involved | from `coder-platform`, `coder-infra`, `coder-channels`, `coder-workcase`, `coder-ai`, `coder-frontend` |
| Auditors | `auditor-security`, `auditor-quality` |
| Remediation rounds consumed | ___ of 2 |
| Integration branch | branch name and head commit |

> **Guidance.** Variance is reported as a number, always, including when it is zero. A packet that lands exactly on estimate every time is not a well-run packet; it is an unfalsifiable one, and §6 of the reviewer's guide treats it as a warning sign. If scope was cut to hold the date, that belongs in §7 (Deviations) and not in a footnote here.

---

## 2. The verdict

**One paragraph. Then one recommendation.**

`[ ] APPROVE   [ ] APPROVE WITH CONDITIONS   [ ] REMEDIATE   [ ] STOP AND RE-PLAN`

> **Guidance.** One paragraph means one paragraph: what was built, whether it holds, the single most important thing the human needs to know, and the recommendation with its reason. No list. No hedging. If the honest verdict is that the packet is not finishable as specified, say that in the first sentence. `gatekeeper` may not recommend APPROVE while a BLOCKER is open — that combination is a process failure and the human is entitled to treat the whole report as unreliable.

**Worked example of a filled verdict paragraph:**

> P11 delivered `gw-llm`, `svc-aiops`, `svc-guardrail`, `svc-knowledge` and `svc-rag`, and the AI plane is now real: a prompt can be pinned, routed to a jurisdiction-legal provider, guarded, and answered from retrieved knowledge with resolvable citations. All twelve gates are green with two exceptions I want you to see rather than accept: G8's groundedness suite passes at 1.6% unsupported claims against a 2% ceiling, which is a 0.4-point margin and will fail next month without dataset work; and G9's guardrail voice-path assertion has been written but not exercised, because no voice path exists inside P01–P16 and I have recorded it as a deferred assertion rather than a passing one. There is one open MAJOR — `svc-rag` reranker latency sits at p95 273 ms against a 250 ms objective, measured, not modelled — which `coder-ai` believes is an index-configuration problem and not an architectural one. My recommendation is **APPROVE WITH CONDITIONS**: approve the packet, and make the reranker latency a named entry condition for P12 rather than a debt item, because `svc-ai-orchestrator` will build on top of it and the cost of fixing it after P12 is roughly triple.

---

## 3. What was built, in plain language

> **Guidance.** Three to six sentences, no service names in the first sentence, framed as capability gained. The test is: **what can the platform now do that it could not do before this packet?** If that question cannot be answered without naming a file, the packet built plumbing and the honest answer is "no new customer-visible capability; this packet made the next one possible" — which is a legitimate answer for P01, P02, P03 and P05 and must not be dressed up as more.

| Before this packet | After this packet |
|---|---|
| | |

**Not built, though it may look like it was:** _the near-misses that a reader could reasonably assume are now working and are not._

---

## 4. The demo

> **Guidance.** A scripted sequence the human watches live. Never a screenshot, never a recording presented as live, never a description of what would happen. `gatekeeper` must state that it watched the sequence run end to end, on which environment, at what time, and whether anything needed a retry. A step that only works with a manual intervention is disclosed as such at that step.

**Environment:** _development cell / staging / preview namespace, with the commit._
**Watched by `gatekeeper`:** `YYYY-MM-DD HH:MM` — ran clean / needed ___ retries at step ___.
**Total running time:** ___ minutes.

| Step | Action | What the human will see | Which gate this makes visible |
|---|---|---|---|
| 1 | | | |
| 2 | | | |
| 3 | | | |

**The deliberate failure.** Every demo includes at least one step that fails on purpose and is shown failing: an isolation test denied, a guardrail firing, an escalation to a human, a rollback. A demo of only happy paths proves the happy path.

---

## 5. Gate results

> **Guidance.** Twelve rows, always twelve. `NOT RUN` is a failure and is written as `FAIL — not run`. `N/A` requires the declaration's origin (the work order that declared it before the packet started) and is invalid without it. Every evidence link must resolve to a retained CI artefact with a timestamp inside the packet window; a link to an artefact older than the packet's first commit is stale evidence and is reported as a failure.

| Gate | Name | Result | Evidence artefact | Run at | Note |
|---|---|---|---|---|---|
| G1 | Build & typecheck | | | | |
| G2 | Lint & format | | | | |
| G3 | Unit tests & coverage | | | | |
| G4 | Contract conformance | | | | |
| G5 | Integration tests | | | | |
| G6 | Tenant isolation | | | | **non-waivable** |
| G7 | Security scanning | | | | |
| G8 | AI evaluation | | | | N/A requires a declaration |
| G9 | Performance & SLO | | | | |
| G10 | Migration safety | | | | |
| G11 | Observability | | | | |
| G12 | Docs & DoD attestation | | | | |

**Pass margins where the margin is thin.** Any gate passing by less than 10% of its threshold is listed here with the number, because a gate that passes by 0.4 points is a gate that will fail next packet.

| Gate | Threshold | Measured | Margin |
|---|---|---|---|

**Flaky-test position:** ___ quarantined of a 15 cap; oldest ___ working days of 10; ___ suite retries recorded this packet.

---

## 6. Audit findings

> **Guidance.** Every finding from both auditors, at every severity above NIT. NITs are counted, not listed. Status is one of `fixed`, `accepted with reason`, or `open` — there is no `in progress` at a gate. An `accepted with reason` entry that does not name the accepting authority is invalid, and only the human may accept a BLOCKER.

| # | Severity | Auditor | File / area | Summary | Owning agent | Status | Rounds used |
|---|---|---|---|---|---|---|---|
| | | | | | | | |

**Counts:** BLOCKER ___ · MAJOR ___ · MINOR ___ · NIT ___ (counted only).
**Severity distribution versus the previous packet:** _stated, because a shift is a signal about the auditor as much as about the code._

---

## 7. Deviations from the blueprint

> **Guidance.** Anything built differently from Part 0, Part XVIII, or the sprint specification in Part XVII. Every deviation, including ones the deviating coder considers improvements, and including omissions. The word "minor" is banned in this section — state the deviation and let the human judge its size. A deviation from Part 0 is an ADR by definition (Part 0 change control), so the ADR column has only two lawful values for a Part 0 deviation: a filed ADR reference, or `ADR REQUIRED — NOT FILED`, which is itself a MAJOR finding.

| # | What the blueprint says | What was built | Why | ADR needed | ADR reference |
|---|---|---|---|---|---|
| | | | | | |

**Omissions:** _anything in the packet specification that was not built, with whether it moved, was dropped, or was forgotten. "Forgotten" is a lawful answer and must be used when true._

---

## 8. Decisions the human must make

> **Guidance.** A numbered list of specific, answerable questions. Each carries `gatekeeper`'s recommendation and the consequence of each option, stated as cost, date or risk. **"Please review" is not a decision.** Neither is "confirm you are happy with the approach". A decision belongs here only if the build cannot correctly proceed without the human's answer; everything else is a finding, a debt entry or a risk. Three to six items is normal. More than eight means the packet was under-specified before it started, and `gatekeeper` says so.

**Worked example of a filled decisions list:**

> **1. Does `svc-rag` reranker latency block P12, or become debt?**
> Measured p95 is 273 ms against the §0.11 objective of 250 ms. Options: (a) fix in P11 as an entry condition for P12 — costs 2–3 days now, `coder-ai` idle-blocked on it; (b) register as debt repayable in P13 — costs roughly triple later, because `svc-ai-orchestrator` will be built against the current latency and its own first-token budget absorbs the overrun invisibly; (c) revise the objective to 300 ms — free, but the voice TTFAB budget in Part VI has no room for it, and revising it here means revising it again when voice lands after P16, under worse conditions.
> **Recommendation: (a).** The 23 ms looks small and is not: it is 9% of the retrieval budget in a chain that has none spare.
>
> **2. Do we accept a self-judged eval for `sw` (Swahili) tone, or delay the language?**
> Only one model is capable enough to judge Swahili tone, and it is the model under evaluation, so the run is flagged `self-judged` per Part XVIII §18.5.3 and requires a 20% human sample. The native-speaker panel is not engaged until P13. Options: (a) accept `self-judged` with the flag recorded and the panel sample taken at P13, keeping Swahili chat in scope; (b) hold Swahili chat out of scope until P13, which removes it from the P12 demo and from any pilot conversation about it.
> **Recommendation: (a) with a hard condition** — Swahili chat is enabled in the development cell only, and is not enabled for any tenant until the P13 panel report exists. The risk of (a) without that condition is that a self-judged tone score becomes the basis of a commercial claim.
>
> **3. Is a 0.4-point groundedness margin acceptable to carry into P12?**
> The suite passes at 1.6% unsupported claims against a 2% ceiling. `svc-ai-orchestrator` in P12 adds tool results to the grounding surface, which historically moves this number in both directions. Options: (a) proceed and accept a real chance of a red G8 in P12; (b) spend two days expanding the groundedness dataset from 1,500 to 2,200 items first, which tightens the confidence interval and tells us whether 1.6% is real or lucky.
> **Recommendation: (b).** A groundedness suite that cannot distinguish 1.6% from 2.1% is not measuring the thing that Part XVIII marks non-waivable.

**Decisions for this packet:**

1.
2.
3.

---

## 9. Risks accepted in this packet

| # | Risk | Why accepted | What it will cost later, and when |
|---|---|---|---|
| | | | |

> **Guidance.** A risk accepted with no stated future cost has not been assessed, it has been ignored. The cost column takes a number or a date, never "may require rework".

---

## 10. Debt registered

| # | Debt | Severity at registration | Repay by packet | Cost if it slips past that packet |
|---|---|---|---|---|
| | | | | |

> **Guidance.** Every debt item names a repayment packet from P01–P16. Debt with no repayment packet is not debt, it is a decision to never do it, and must be written as such in §7 as an omission.

---

## 11. What the next packet cannot start without

| # | Entry condition for `P__` | Owner | Status |
|---|---|---|---|
| | | | |

> **Guidance.** Only genuine blockers: something the next packet's first sprint cannot begin without. Distinguished from conditions attached to an APPROVE WITH CONDITIONS verdict, which are tracked in the gate ledger. If the list is empty, say "none" — an invented dependency is as costly as a missed one.

---

## 12. Attestation

> **Guidance.** This section is what makes the report trustworthy, and it is the section `gatekeeper` is most tempted to soften. Two columns, honestly separated. "Verified myself" means `gatekeeper` opened the artefact, read the numbers, and matched them against the packet's diff and commit range. "Taken on an agent's word" means everything else — including anything a coder summarised, anything an auditor asserted without an artefact, and anything `gatekeeper` could not access. A short right-hand column with a long left-hand column is expected on infra packets and suspicious on AI packets.

**Verified by `gatekeeper` directly:**

| # | What | How verified |
|---|---|---|
| | | |

**Taken on an agent's word, unverified:**

| # | What | Which agent | Why not verified | What would verify it |
|---|---|---|---|---|
| | | | | |

**Explicitly not checked by anyone in this packet:** _the honest coverage gaps for this packet, per Part XVIII §18.17's practice of writing gaps down rather than imagining coverage._

**Statement.** I, `gatekeeper`, confirm that every gate result in §5 is transcribed from a CI artefact I opened, that no gate result was taken from a coder's report, that I watched the §4 demo run at the stated time, and that §12 lists everything I did not verify myself. I have no authority to approve this packet and I am not doing so.

**Signed:** `gatekeeper` · packet `P__` · `YYYY-MM-DD HH:MM UTC` · integration head `<commit>`
