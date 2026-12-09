# AKILI BUILD — GATE LEDGER

**This file is the authority for the human gate.** No packet may be opened unless the previous packet has a row here recording `APPROVE` or `APPROVE_WITH_CONDITIONS`, decided by a human.

## Rules

1. **Append-only.** Corrections are new rows, never edits. The history is the point.
2. **No agent may write to this file.** Not a coder, not an auditor, not the gatekeeper. The `PreToolUse` hook blocks it unconditionally. Only `/gate-record`, acting on a decision the human has stated, may append.
3. **A row whose `decided_by` names an agent is treated as no row at all.** The orchestrator will refuse to open the next packet.
4. **`integration_head` ties the approval to a specific tree.** Commits made after that SHA are not retroactively approved.
5. **Only `APPROVE` and `APPROVE_WITH_CONDITIONS` unlock the next packet.** `REMEDIATE` and `STOP_AND_REPLAN` do not.
6. **Conditions are testable and carry a closing packet.** An `APPROVE_WITH_CONDITIONS` whose conditions duplicate the previous packet's is flagged on read — twice in a row for the same condition means the condition is not being taken seriously, and the correct decision is `REMEDIATE`.
7. **Waivers expire in 30 days or fewer and are non-renewable.** A waiver past expiry makes the next `/packet-start` refuse until it is closed or converted into a fix. G6 (tenant isolation) cannot be waived by any authority, including the sponsor.
8. **Hard stops are B2, B4, B6 and B8.** These have zero waivable items. B8 is the delivery gate — the one the customer commitment rests on.
9. **Pipelining does not weaken this file.** From week 4, agents may prepare work on branches while a gate is pending. Nothing merges to `main` without a row here. If you send a block back, the prepared work on its dependants is discarded — typically a few agent-days.

---

## Ledger

| block | decision | decided_by | decided_at | report_ref | integration_head | conditions | waivers | hard_stop |
|---|---|---|---|---|---|---|---|---|
| B00 | APPROVE | Peter | 2026-08-22T07:43:38Z | n/a — bootstrap | n/a | 15-week delivery plan adopted: pipelined from week 4, strict through week 3, 12 agents, scope per `DELIVERY-15-WEEKS.md` §4 | none | no |

---

## The bootstrap row

The `B00` row above exists for one reason: the `PreToolUse` hook checks that the previous block is approved before allowing any write, so B1 needs something to find. It is the only row in this file that does not correspond to reviewed work, and it records Peter's authorisation for the build to begin.

**Adjust the timestamp if you want it to read as the moment you actually signed off** — it currently records the moment the 15-week plan was adopted.

## Block numbering

This ledger uses the **15-week block structure** (B1–B8, eight gates) from `DELIVERY-15-WEEKS.md`, not the earlier 16-packet structure. The mapping is in `AGENT-TASKS-15-WEEKS.md` §1. Four of the eight are hard stops: **B2, B4, B6, B8** — B8 being the delivery gate.

The slash commands still take a two-digit argument: `/packet-start 01` opens B1, `/gate 08` gates B8.

---

## Decision reference

| Decision | Meaning | What happens next |
|---|---|---|
| `APPROVE` | All applicable gates passed with evidence, no open BLOCKER, the demo ran, deviations documented and defensible | `integration/PNN` merges to `main` and is tagged; the next packet may open |
| `APPROVE_WITH_CONDITIONS` | The packet works, but something must be discharged by a named later packet | As above, plus each condition becomes an entry condition on the packet named |
| `REMEDIATE` | An open BLOCKER, a gate with no evidence, or a demo that did not run | The packet stays open; findings route to owning coders; the packet returns to `/gate` |
| `STOP_AND_REPLAN` | Two remediation rounds consumed and the finding persists, or the packet revealed that the specification is wrong rather than the implementation | The build pauses. The blueprint, the packet map, or both are revised before any further dispatch. This is a legitimate outcome, not a failure. |
