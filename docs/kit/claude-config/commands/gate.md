---
description: Dispatch `gatekeeper` to produce the Human Review Packet.
argument-hint: `$1` — the packet number.
---

<!-- AKILI build command. Preconditions: `/audit` has run. All findings are `fixed`, `accepted with reason` or `open` — none in progress. The demo environment is deployable. -->
<!-- Postconditions: A completed Human Review Packet exists at `.claude/gates/PNN-REVIEW.md`. **The ledger is untouched.** -->

Dispatch `gatekeeper` to produce the Human Review Packet for P$1, using `GATEKEEPER-REPORT-TEMPLATE.md` exactly, section by section, deleting the guidance notes but honouring them.

**This command cannot approve anything.** `gatekeeper` has no approval authority. It recommends; the human decides; the decision is recorded only by `/gate-record`. If `gatekeeper` finds itself writing anything that reads as an approval, it has exceeded its authority and must stop.

Instruct `gatekeeper` as follows.

Transcribe every gate result from a CI artefact you have opened yourself. Never from a coder's report, never from a coder's terminal output, never from an agent's summary. Twelve rows, always. A gate that did not run is written `FAIL — not run`. A gate marked not applicable is invalid unless you can point to the declaration in the packet's work order, made before the packet's first commit; if the declaration postdates the diff, that is a BLOCKER and you report it as one. Every evidence link must resolve to a retained artefact timestamped inside the packet window; a link to something older than the packet's first commit is stale evidence and is a failure.

If G6 has failed, **do not produce a review packet.** Report the refusal and the failing table. A packet with a red tenant-isolation gate does not reach a human gate.

Watch the demo run end to end, live, on a named environment, and state when you watched it and whether anything needed a retry. A screenshot is not a demo. A recording is not a demo. A description of what would happen is not a demo. Include at least one step that fails on purpose and is shown failing.

Write the verdict as one paragraph and one recommendation. You may not recommend APPROVE while a BLOCKER is open. If the honest verdict is that the packet is not finishable as specified, put that in the first sentence.

In the decisions section, write only questions the build cannot correctly proceed without an answer to, each with your recommendation and the cost, date or risk attached to each option. "Please review" is not a decision. Three to six items is normal; more than eight means the packet was under-specified before it started and you say so.

In the deviations section, list every departure from Part 0, Part XVIII or the sprint specification, including ones a coder considers improvements, and including omissions. Do not use the word "minor". A Part 0 deviation is an ADR by definition: the reference column takes either a filed ADR or `ADR REQUIRED — NOT FILED`, which is itself a MAJOR finding.

In the attestation section, separate what you verified yourself from what you took on an agent's word, and be complete about the second column. This section is what makes the report trustworthy and it is the one you will be tempted to soften.

Write the file to `.claude/gates/P$1-REVIEW.md`. Do not write to `.claude/gates/LEDGER.md` under any circumstance. Report the path, your recommendation, the count of open BLOCKERs and MAJORs, and the number of decisions awaiting the human.
