---
description: Report in-flight state without changing it. Safe to run at any time, by anyone.
argument-hint: None.
---

<!-- AKILI build command. Preconditions: None. -->
<!-- Postconditions: None. Read-only. -->

Report the state of the AKILI build. Change nothing: create no branches, dispatch no agents, write no files.

Read `.claude/gates/CURRENT-PACKET`, `.claude/gates/LEDGER.md`, the findings register for the open packet, and the most recent CI runs on the integration branch and on each coder branch.

Report, in this order and as tables: the open packet, its sprints, whether it is a hard stop, days elapsed against estimate; per coder — agent, sprint, services, branch, last commit time, and whether its branch's last pipeline was green, red or not yet run; gate status G1 through G12 on the integration branch as pass, fail, not run, or not applicable by declaration, reporting `not run` as `not run` and never inferring a pass from an absent run or from an agent's statement; open findings by severity with owning agent and age in working days, counting NITs without listing them; remediation rounds consumed of the maximum of two; quarantined flaky tests against the cap of 15 and the oldest against the 10-working-day deadline; and anything blocking — an agent waiting on another's contract, a red gate nobody owns, a finding older than the packet's remaining time.

Where a fact is unavailable, write `unknown` and say why. Do not estimate, and do not fill a gap with a plausible value.
