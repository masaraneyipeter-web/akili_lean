---
description: Open a work packet: verify the previous gate, read the specification, create isolation, dispatch coders.
argument-hint: `$1` — the two-digit packet number, `01`–`16`.
---

<!-- AKILI build command. Preconditions: `.claude/gates/LEDGER.md` contains a row for packet `NN-1` with decision `APPROVE` or `APPROVE_WITH_CONDITIONS`, decided by a human. No packet is currently open. The integration branch is clean and green. (P01 alone requires no prior row.) -->
<!-- Postconditions: `.claude/gates/CURRENT-PACKET` names `PNN`. One worktree and branch per assigned coder. Every coder holds a written work order including its declared gate applicability. No code has been written yet. -->

You are opening work packet P$1 of the AKILI build. Do the following in order and stop at the first failure.

First, read `.claude/gates/LEDGER.md`. Find the most recent row for the packet numbered one below P$1. That row must exist, its decision must be `APPROVE` or `APPROVE_WITH_CONDITIONS`, and its `decided_by` field must be a human name — not `gatekeeper`, not any `coder-*` or `auditor-*` agent. If the row is missing, if the decision is `REMEDIATE` or `STOP_AND_REPLAN`, or if `decided_by` names an agent, **stop immediately**. Report exactly which condition failed, and state that you are refusing to start P$1 because the human gate on the previous packet has not been recorded. Do not create branches, do not read the packet specification further, and do not offer to proceed anyway. P01 is the sole exception: it requires no prior row.

If the previous decision was `APPROVE_WITH_CONDITIONS`, extract every condition verbatim and carry them into each work order below as explicit, testable entry conditions with the packet by which each must close.

Second, read the packet specification for P$1 in the build plan, the sprints it covers, and the gate applicability declaration for this packet in `QUALITY-GATES.md` §3.3. Confirm the packet is a hard stop or is not (hard stops follow P04, P08, P10 and P12) and note it.

Third, create one git worktree and one short-lived branch per assigned coder, named for the packet and the agent. Coders work only inside their own worktree. Do not create a worktree for `auditor-security`, `auditor-quality` or `gatekeeper` — those agents are read-only and are dispatched later.

Fourth, write `PNN` into `.claude/gates/CURRENT-PACKET`.

Fifth, write one work order per assigned coder and dispatch them. Each work order states: the sprints and services in scope for that coder and no others; the canonical service, event and package names from Part 0 §0.5, §0.7 and §0.12, with an explicit instruction that inventing a name is a defect; which of G1–G12 apply and which are declared not applicable, with the reason recorded now rather than at the end; the eleven-point Definition of Done from Part 0 §0.13 as the completion criterion; contracts land in `packages/contracts` before implementation; every new table arrives with its generated isolation test in the same change; observability lands with a service's first commit, not afterwards; any entry conditions inherited from the previous gate; and the instruction that a coder which believes the specification is wrong stops and reports rather than improvising.

Finally, report the packet number, the sprints, the coders dispatched, the gates declared not applicable with their reasons, and whether this packet ends in a hard stop. Then stop. You do not write code in this command.
