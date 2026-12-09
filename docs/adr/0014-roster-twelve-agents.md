# ADR-014 — Roster expanded from 9 to 12 agents at week 4

**Status:** Accepted · **Date:** 2026-08-22 · **Decided by:** Peter

## Context

Nine agents (6 coders, 2 auditors, 1 gatekeeper) have sufficient raw capacity for the re-cut MVP but leave two critical-path concentrations and no owner for continuous integration.

## Decision

Three additions from week 4, giving **8 coders + 2 auditors + 1 gatekeeper + 1 integrator**.

| Agent | Split from | Rationale |
|---|---|---|
| `coder-case` | `coder-workcase` | Ticketing plus the SLA clock is 24 pod-weeks on the critical path. One agent owning routing, presence, realtime, customer *and* ticketing *and* the clock is the second most likely way the plan slips. |
| `coder-ai-agent` | `coder-ai` (now `coder-ai-platform`) | S31's turn loop is single-owner work and must not share an agent with the platform layer it is waiting on — that layer is its blocking dependency. |
| `integrator` | new | Eight coders pipelining continuously makes merge and CI triage the bottleneck. Coders must not do it, and the orchestrator must not resolve conflicts it does not own. |

## Consequences

- Utilisation lands at ~90% (≈103 agent-weeks of work against ≈114 available).
- Ownership boundaries were re-cut: `coder-workcase` no longer owns `svc-ticket`, `svc-sla` or `svc-workflow`, and `coder-ai-platform` no longer owns `svc-ai-orchestrator`, `packages/tool-sdk` or `evals/`. The `PreToolUse` hook enforces this.
- `coder-ai-platform` carries a **hard week-12 obligation**: publish the citation and grounding contract so the turn loop can be built against a stub. This is the plan's principal mitigation for its largest risk.
- At 9 agents the same scope takes 18–20 weeks.
