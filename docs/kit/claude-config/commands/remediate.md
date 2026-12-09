---
description: Route findings to owning coders, increment the remediation counter, and refuse a third round.
argument-hint: `$1` — the packet number.
---

<!-- AKILI build command. Preconditions: `/audit` has run for P$1 and findings exist. The packet's remediation counter is below 2. -->
<!-- Postconditions: The counter is incremented. Each finding is assigned. On a third attempt, nothing is dispatched and the packet is escalated. -->

Remediate findings for packet P$1.

First, read the packet's remediation counter. **If it already stands at 2, dispatch nothing.** Instead, escalate to the human by producing `gatekeeper`'s assessment of one question: is this an implementation problem or a design problem? Answer, in order and explicitly: what the surviving finding is in one sentence without jargon; what was attempted in each of the two rounds and why each attempt failed; whether the two attempts failed for the same reason or for different reasons, noting that the same reason twice points at design and different reasons point at implementation; whether the blueprint specification for this area is internally consistent and, if not, exactly which two clauses conflict; and a recommendation from — continue with a named change of approach, change the design and file an ADR, descope into a named later packet, or stop and re-plan. Then stop and say that the human must decide.

If the counter is below 2, increment it and continue.

Route every finding above NIT to its owning coder by service and package ownership, never by which agent is idle. Group findings per coder into one work order each. Each work order states the finding, its severity, its failure scenario, the gate that will re-verify it, and the instruction that a fix which introduces a new finding is reported rather than hidden.

Match findings on their failure scenario, not their summary text, and carry each finding's original identifier through this round. A finding that is re-described, re-scoped or moved between owning coders keeps its identifier and its round count: those are the three ways a third round is laundered into a first, and this command exists partly to prevent it.

Do not route a BLOCKER as though a coder may decide it is acceptable. A coder's only lawful outcomes on a BLOCKER are a fix or an escalation.

Report the round number, the findings routed per coder, and any finding that has now survived a round with the reason given.
