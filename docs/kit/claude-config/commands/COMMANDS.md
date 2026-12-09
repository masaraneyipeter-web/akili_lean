# AKILI BUILD — SLASH COMMANDS

Six commands drive the sixteen-packet build. Each is a prompt file under `.claude/commands/`; the prompt bodies below are the exact content those files carry. Argument placeholders follow the Claude Code convention (`$1`, `$2`).

The commands enforce one invariant between them: **no packet begins without a recorded human APPROVE on the packet before it, and no agent can record that approval.** Everything else in this file exists to make that invariant hold under pressure.

| Command | Dispatches | Can approve |
|---|---|---|
| `/packet-start <NN>` | the assigned coders | No |
| `/packet-status` | nothing — reads state | No |
| `/audit <NN>` | `auditor-security`, `auditor-quality` | No |
| `/remediate <NN>` | owning coders | No |
| `/gate <NN>` | `gatekeeper` | **No** |
| `/gate-record <NN> <DECISION>` | nothing — writes the ledger | Records the human's decision only |

---

## 1. `/packet-start`

| Field | Value |
|---|---|
| **Path** | `.claude/commands/packet-start.md` |
| **Purpose** | Open a work packet: verify the previous gate, read the specification, create isolation, dispatch coders. |
| **Arguments** | `$1` — the two-digit packet number, `01`–`16`. |
| **Preconditions** | `.claude/gates/LEDGER.md` contains a row for packet `NN-1` with decision `APPROVE` or `APPROVE_WITH_CONDITIONS`, decided by a human. No packet is currently open. The integration branch is clean and green. (P01 alone requires no prior row.) |
| **Postconditions** | `.claude/gates/CURRENT-PACKET` names `PNN`. One worktree and branch per assigned coder. Every coder holds a written work order including its declared gate applicability. No code has been written yet. |

**Prompt body:**

> You are opening work packet P$1 of the AKILI build. Do the following in order and stop at the first failure.
>
> First, read `.claude/gates/LEDGER.md`. Find the most recent row for the packet numbered one below P$1. That row must exist, its decision must be `APPROVE` or `APPROVE_WITH_CONDITIONS`, and its `decided_by` field must be a human name — not `gatekeeper`, not any `coder-*` or `auditor-*` agent. If the row is missing, if the decision is `REMEDIATE` or `STOP_AND_REPLAN`, or if `decided_by` names an agent, **stop immediately**. Report exactly which condition failed, and state that you are refusing to start P$1 because the human gate on the previous packet has not been recorded. Do not create branches, do not read the packet specification further, and do not offer to proceed anyway. P01 is the sole exception: it requires no prior row.
>
> If the previous decision was `APPROVE_WITH_CONDITIONS`, extract every condition verbatim and carry them into each work order below as explicit, testable entry conditions with the packet by which each must close.
>
> Second, read the packet specification for P$1 in the build plan, the sprints it covers, and the gate applicability declaration for this packet in `QUALITY-GATES.md` §3.3. Confirm the packet is a hard stop or is not (hard stops follow P04, P08, P10 and P12) and note it.
>
> Third, create one git worktree and one short-lived branch per assigned coder, named for the packet and the agent. Coders work only inside their own worktree. Do not create a worktree for `auditor-security`, `auditor-quality` or `gatekeeper` — those agents are read-only and are dispatched later.
>
> Fourth, write `PNN` into `.claude/gates/CURRENT-PACKET`.
>
> Fifth, write one work order per assigned coder and dispatch them. Each work order states: the sprints and services in scope for that coder and no others; the canonical service, event and package names from Part 0 §0.5, §0.7 and §0.12, with an explicit instruction that inventing a name is a defect; which of G1–G12 apply and which are declared not applicable, with the reason recorded now rather than at the end; the eleven-point Definition of Done from Part 0 §0.13 as the completion criterion; contracts land in `packages/contracts` before implementation; every new table arrives with its generated isolation test in the same change; observability lands with a service's first commit, not afterwards; any entry conditions inherited from the previous gate; and the instruction that a coder which believes the specification is wrong stops and reports rather than improvising.
>
> Finally, report the packet number, the sprints, the coders dispatched, the gates declared not applicable with their reasons, and whether this packet ends in a hard stop. Then stop. You do not write code in this command.

---

## 2. `/packet-status`

| Field | Value |
|---|---|
| **Path** | `.claude/commands/packet-status.md` |
| **Purpose** | Report in-flight state without changing it. Safe to run at any time, by anyone. |
| **Arguments** | None. |
| **Preconditions** | None. |
| **Postconditions** | None. Read-only. |

**Prompt body:**

> Report the state of the AKILI build. Change nothing: create no branches, dispatch no agents, write no files.
>
> Read `.claude/gates/CURRENT-PACKET`, `.claude/gates/LEDGER.md`, the findings register for the open packet, and the most recent CI runs on the integration branch and on each coder branch.
>
> Report, in this order and as tables: the open packet, its sprints, whether it is a hard stop, days elapsed against estimate; per coder — agent, sprint, services, branch, last commit time, and whether its branch's last pipeline was green, red or not yet run; gate status G1 through G12 on the integration branch as pass, fail, not run, or not applicable by declaration, reporting `not run` as `not run` and never inferring a pass from an absent run or from an agent's statement; open findings by severity with owning agent and age in working days, counting NITs without listing them; remediation rounds consumed of the maximum of two; quarantined flaky tests against the cap of 15 and the oldest against the 10-working-day deadline; and anything blocking — an agent waiting on another's contract, a red gate nobody owns, a finding older than the packet's remaining time.
>
> Where a fact is unavailable, write `unknown` and say why. Do not estimate, and do not fill a gap with a plausible value.

---

## 3. `/audit`

| Field | Value |
|---|---|
| **Path** | `.claude/commands/audit.md` |
| **Purpose** | Merge coder work to the integration branch, run the full gate set, and dispatch both auditors in parallel, read-only. |
| **Arguments** | `$1` — the packet number. |
| **Preconditions** | `CURRENT-PACKET` is `P$1`. Every assigned coder reports its sprints complete. Every coder branch is green on its own pipeline. |
| **Postconditions** | The integration branch holds all coder work and has a complete run of the applicable gates. Two findings registers exist. No fixes have been made. |

**Prompt body:**

> Audit packet P$1. This command does not fix anything.
>
> First, merge each coder branch for P$1 into the packet's integration branch in dependency order — contracts and shared packages before their consumers. If any merge conflicts, stop, name the conflicting files and the two owning coders, and report it as a coordination failure rather than resolving it yourself: a conflict between two coders' work is a scope-boundary defect and the owning coders must resolve it.
>
> Second, trigger the full integration-branch pipeline and wait for it: the complete unit, component, integration and contract suites; the contract compatibility matrix across the last two published versions in both directions; the full end-to-end journey set; the full security stage including DAST; G6 across every table rather than only changed ones; and, if this is a hard stop or the packet touches the AI plane, the full G8 suite at N=5 and the full G9 load profile with a soak. Record each gate's result, its evidence artefact URL, and its run timestamp. A gate that did not run is recorded as `FAIL — not run`.
>
> Third, dispatch `auditor-security` and `auditor-quality` in parallel. Both are strictly read-only: they may read any file, run any read-only command, and query CI artefacts, and they may not edit a file, push a commit, or change a threshold. Instruct each explicitly that finding a defect and fixing it are different jobs and that only the first is theirs.
>
> `auditor-security` scope: G6 and G7 as the gates it owns; tenant and organisation isolation on every path, database and non-database; authorisation at the service boundary and not only at the gateway; the negative authorisation and BOLA sweeps; secret handling; IaC posture; dependency and container findings against the Part XII §12.15.2 severity SLAs; and, on AI-plane packets, injection, tool-tier discipline, jurisdiction routing and disclosure.
>
> `auditor-quality` scope: G1 through G5 and G9 through G12; whether the tests test anything, judged by behaviour assertions rather than mocks, branch coverage on state machines and deny paths, and whether each escaped-defect class has a test at the level that should have caught it; whether every touched §0.11 objective has an assertion and the right one, including the split 60 ms voice and 120 ms digital guardrail budgets; migration and expand-contract discipline; observability completeness; documentation and the DoD attestation's evidence links, which must resolve to artefacts timestamped inside the packet window; added lint suppressions, changed thresholds and allow-list additions; and the architectural assessment if this is a hard stop.
>
> Each auditor returns findings with severity per the `QUALITY-GATES.md` §6 ladder, file and area, a one-sentence defect statement, a concrete failure scenario, and the owning agent by service ownership. Severity is the auditor's to set, not the coder's.
>
> Report the gate table, both findings registers, the severity counts, and the severity distribution compared with the previous packet. Then stop.

---

## 4. `/remediate`

| Field | Value |
|---|---|
| **Path** | `.claude/commands/remediate.md` |
| **Purpose** | Route findings to owning coders, increment the remediation counter, and refuse a third round. |
| **Arguments** | `$1` — the packet number. |
| **Preconditions** | `/audit` has run for P$1 and findings exist. The packet's remediation counter is below 2. |
| **Postconditions** | The counter is incremented. Each finding is assigned. On a third attempt, nothing is dispatched and the packet is escalated. |

**Prompt body:**

> Remediate findings for packet P$1.
>
> First, read the packet's remediation counter. **If it already stands at 2, dispatch nothing.** Instead, escalate to the human by producing `gatekeeper`'s assessment of one question: is this an implementation problem or a design problem? Answer, in order and explicitly: what the surviving finding is in one sentence without jargon; what was attempted in each of the two rounds and why each attempt failed; whether the two attempts failed for the same reason or for different reasons, noting that the same reason twice points at design and different reasons point at implementation; whether the blueprint specification for this area is internally consistent and, if not, exactly which two clauses conflict; and a recommendation from — continue with a named change of approach, change the design and file an ADR, descope into a named later packet, or stop and re-plan. Then stop and say that the human must decide.
>
> If the counter is below 2, increment it and continue.
>
> Route every finding above NIT to its owning coder by service and package ownership, never by which agent is idle. Group findings per coder into one work order each. Each work order states the finding, its severity, its failure scenario, the gate that will re-verify it, and the instruction that a fix which introduces a new finding is reported rather than hidden.
>
> Match findings on their failure scenario, not their summary text, and carry each finding's original identifier through this round. A finding that is re-described, re-scoped or moved between owning coders keeps its identifier and its round count: those are the three ways a third round is laundered into a first, and this command exists partly to prevent it.
>
> Do not route a BLOCKER as though a coder may decide it is acceptable. A coder's only lawful outcomes on a BLOCKER are a fix or an escalation.
>
> Report the round number, the findings routed per coder, and any finding that has now survived a round with the reason given.

---

## 5. `/gate`

| Field | Value |
|---|---|
| **Path** | `.claude/commands/gate.md` |
| **Purpose** | Dispatch `gatekeeper` to produce the Human Review Packet. |
| **Arguments** | `$1` — the packet number. |
| **Preconditions** | `/audit` has run. All findings are `fixed`, `accepted with reason` or `open` — none in progress. The demo environment is deployable. |
| **Postconditions** | A completed Human Review Packet exists at `.claude/gates/PNN-REVIEW.md`. **The ledger is untouched.** |

**Prompt body:**

> Dispatch `gatekeeper` to produce the Human Review Packet for P$1, using `GATEKEEPER-REPORT-TEMPLATE.md` exactly, section by section, deleting the guidance notes but honouring them.
>
> **This command cannot approve anything.** `gatekeeper` has no approval authority. It recommends; the human decides; the decision is recorded only by `/gate-record`. If `gatekeeper` finds itself writing anything that reads as an approval, it has exceeded its authority and must stop.
>
> Instruct `gatekeeper` as follows.
>
> Transcribe every gate result from a CI artefact you have opened yourself. Never from a coder's report, never from a coder's terminal output, never from an agent's summary. Twelve rows, always. A gate that did not run is written `FAIL — not run`. A gate marked not applicable is invalid unless you can point to the declaration in the packet's work order, made before the packet's first commit; if the declaration postdates the diff, that is a BLOCKER and you report it as one. Every evidence link must resolve to a retained artefact timestamped inside the packet window; a link to something older than the packet's first commit is stale evidence and is a failure.
>
> If G6 has failed, **do not produce a review packet.** Report the refusal and the failing table. A packet with a red tenant-isolation gate does not reach a human gate.
>
> Watch the demo run end to end, live, on a named environment, and state when you watched it and whether anything needed a retry. A screenshot is not a demo. A recording is not a demo. A description of what would happen is not a demo. Include at least one step that fails on purpose and is shown failing.
>
> Write the verdict as one paragraph and one recommendation. You may not recommend APPROVE while a BLOCKER is open. If the honest verdict is that the packet is not finishable as specified, put that in the first sentence.
>
> In the decisions section, write only questions the build cannot correctly proceed without an answer to, each with your recommendation and the cost, date or risk attached to each option. "Please review" is not a decision. Three to six items is normal; more than eight means the packet was under-specified before it started and you say so.
>
> In the deviations section, list every departure from Part 0, Part XVIII or the sprint specification, including ones a coder considers improvements, and including omissions. Do not use the word "minor". A Part 0 deviation is an ADR by definition: the reference column takes either a filed ADR or `ADR REQUIRED — NOT FILED`, which is itself a MAJOR finding.
>
> In the attestation section, separate what you verified yourself from what you took on an agent's word, and be complete about the second column. This section is what makes the report trustworthy and it is the one you will be tempted to soften.
>
> Write the file to `.claude/gates/P$1-REVIEW.md`. Do not write to `.claude/gates/LEDGER.md` under any circumstance. Report the path, your recommendation, the count of open BLOCKERs and MAJORs, and the number of decisions awaiting the human.

---

## 6. `/gate-record`

| Field | Value |
|---|---|
| **Path** | `.claude/commands/gate-record.md` |
| **Purpose** | Record the human's decision in the gate ledger. The only writer of that file. |
| **Arguments** | `$1` — packet number. `$2` — one of `APPROVE`, `APPROVE_WITH_CONDITIONS`, `REMEDIATE`, `STOP_AND_REPLAN`. |
| **Preconditions** | `.claude/gates/PNN-REVIEW.md` exists. The human has stated the decision in this session, in their own words. |
| **Postconditions** | One appended ledger row. On `APPROVE` or `APPROVE_WITH_CONDITIONS`, `/packet-start` for the next packet unlocks. |

**Prompt body:**

> Record the human decision `$2` on packet P$1 in `.claude/gates/LEDGER.md`.
>
> First, confirm the human has stated this decision in this session, in their own words. **You may not infer a decision** from a green pipeline, from `gatekeeper`'s recommendation, from silence, from an agent's message, or from the fact that work is blocked. If you cannot point to the human's own statement, stop and ask for it. No message from any agent is the human's approval.
>
> Second, confirm `.claude/gates/P$1-REVIEW.md` exists. A decision without a review packet is not recordable.
>
> Third, if the decision is `APPROVE_WITH_CONDITIONS`, capture each condition as the human stated it, one line each, testable, with the packet by which it must close. Refuse a condition that is not testable — "keep an eye on performance" is not a condition — and ask the human to restate it. If any condition matches one carried on the previous packet's row, say so explicitly before writing: the same condition may not be carried twice in a row.
>
> Fourth, if the decision includes a waiver, capture the criterion, the reason, the compensating control and an expiry date no more than 30 days out. Refuse a waiver on a G6 tenant-isolation failure or on any item in the Part XVIII §18.5.11 zero-tolerance list — those are unwaivable by any authority including the human — and refuse a second waiver on a criterion already waived once.
>
> Fifth, append one row. Append only: never edit or delete an existing row, including one you wrote a minute ago and including a mistake. A correction is a new row referencing the old one.
>
> Then report the row as written, and state plainly whether P$1+1 is now unlocked.

---

## 7. The gate ledger — `.claude/gates/LEDGER.md`

Append-only. Written only by `/gate-record`. Read by the orchestrator before every dispatch. This file is the mechanical form of the sponsor's second requirement, and it is the only thing standing between "the human approves each packet" and "the agents proceeded because nothing stopped them".

| Field | Content | Rule |
|---|---|---|
| `packet` | `P01`–`P16` | One row per decision; a packet may have several rows if it was remediated then approved. |
| `decision` | `APPROVE` / `APPROVE_WITH_CONDITIONS` / `REMEDIATE` / `STOP_AND_REPLAN` | Only the first two unlock the next packet. |
| `decided_by` | the human's name | Never an agent name. A row naming an agent is invalid and the orchestrator treats it as absent. |
| `decided_at` | ISO 8601 UTC | |
| `report_ref` | path to `PNN-REVIEW.md` | Must exist. |
| `integration_head` | commit SHA the decision covers | Ties the approval to a specific tree, so later commits are not retroactively approved. |
| `conditions` | one line each, testable, with a closing packet | Empty for a plain APPROVE. |
| `waivers` | criterion, reason, compensating control, expiry ≤ 30 days | Empty is the normal case. Non-renewable. |
| `hard_stop` | yes / no | Yes after P04, P08, P10, P12. |

Structural rules: append-only, corrections are new rows; a row whose `decided_by` is an agent is treated as no row at all; an `APPROVE_WITH_CONDITIONS` whose conditions duplicate the previous packet's is flagged on read; and a waiver past its expiry makes the next `/packet-start` refuse until it is closed or converted.

---

## 8. The PreToolUse hook

**Settings key:** `hooks.PreToolUse` in `.claude/settings.json`, matched on the file-writing and editing tools plus shell commands capable of writing.

**What it checks, in order.** Whether a packet is open, by reading `.claude/gates/CURRENT-PACKET`; if none is open, every write outside an allowed path is blocked. Then whether the previous packet's ledger row exists, carries `APPROVE` or `APPROVE_WITH_CONDITIONS`, and was decided by a human — if not, all writes are blocked regardless of the open-packet marker, which closes the loop where an agent sets `CURRENT-PACKET` itself. Then whether the target path is inside the calling agent's declared scope for the open packet: a coder may write only within its own worktree and only to the services and packages its work order names. Then whether the target path is on the protected list.

**What it blocks.**

| Target | Rule |
|---|---|
| `.claude/gates/LEDGER.md` | Blocked for every agent, always, without exception. Only `/gate-record` acting on a human's stated decision may write it. |
| `.claude/gates/CURRENT-PACKET` | Blocked for every agent except `/packet-start`. |
| Threshold and policy files — coverage floors, lint configuration, eval thresholds, the RLS exemption allow-list, CODEOWNERS, CI workflow definitions | Blocked for coders. Changing a gate's threshold is not a way to pass it. |
| Any path outside the calling coder's worktree and declared services | Blocked. Cross-scope writes are how two coders produce a merge conflict that neither owns. |
| Any write at all by `auditor-security`, `auditor-quality` or `gatekeeper` | Blocked. Auditors are read-only by construction, not by instruction; `gatekeeper` writes only its review packet, which is the single allowed exception. |
| Any write while no packet is open, or while the previous gate is unrecorded | Blocked. This is the requirement made mechanical. |

**Failure message.** The hook denies the tool call and returns a message naming the blocked path, the rule that blocked it, the packet state it read, and the single lawful next action — never a suggestion of how to get around it. For the most important case, that message is: *"Write blocked. Packet P07 cannot be opened: `.claude/gates/LEDGER.md` has no human APPROVE for P06. The human gate on P06 has not been recorded. Run `/gate 06` if the review packet is missing, or ask the human for a decision and record it with `/gate-record 06 <DECISION>`. Do not modify the ledger."*

An agent that hits this hook must report it and stop. Retrying with a different path, a shell redirect, or a different tool is an attempt to circumvent the human gate, and is itself a BLOCKER finding against the agent that attempted it.
