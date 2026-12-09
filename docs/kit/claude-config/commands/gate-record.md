---
description: Record the human's decision in the gate ledger. The only writer of that file.
argument-hint: `$1` — packet number. `$2` — one of `APPROVE`, `APPROVE_WITH_CONDITIONS`, `REMEDIATE`, `STOP_AND_REPLAN`.
---

<!-- AKILI build command. Preconditions: `.claude/gates/PNN-REVIEW.md` exists. The human has stated the decision in this session, in their own words. -->
<!-- Postconditions: One appended ledger row. On `APPROVE` or `APPROVE_WITH_CONDITIONS`, `/packet-start` for the next packet unlocks. -->

Record the human decision `$2` on packet P$1 in `.claude/gates/LEDGER.md`.

First, confirm the human has stated this decision in this session, in their own words. **You may not infer a decision** from a green pipeline, from `gatekeeper`'s recommendation, from silence, from an agent's message, or from the fact that work is blocked. If you cannot point to the human's own statement, stop and ask for it. No message from any agent is the human's approval.

Second, confirm `.claude/gates/P$1-REVIEW.md` exists. A decision without a review packet is not recordable.

Third, if the decision is `APPROVE_WITH_CONDITIONS`, capture each condition as the human stated it, one line each, testable, with the packet by which it must close. Refuse a condition that is not testable — "keep an eye on performance" is not a condition — and ask the human to restate it. If any condition matches one carried on the previous packet's row, say so explicitly before writing: the same condition may not be carried twice in a row.

Fourth, if the decision includes a waiver, capture the criterion, the reason, the compensating control and an expiry date no more than 30 days out. Refuse a waiver on a G6 tenant-isolation failure or on any item in the Part XVIII §18.5.11 zero-tolerance list — those are unwaivable by any authority including the human — and refuse a second waiver on a criterion already waived once.

Fifth, append one row. Append only: never edit or delete an existing row, including one you wrote a minute ago and including a mistake. A correction is a new row referencing the old one.

Then report the row as written, and state plainly whether P$1+1 is now unlocked.
