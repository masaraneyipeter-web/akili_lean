# ADR-013 — Pipelined gating from week 4, strict through week 3

**Status:** Accepted · **Date:** 2026-08-22 · **Decided by:** Peter

## Context

A customer and prospective investor commitment requires MVP delivery within 15 weeks. The build's original cadence was strict gating: no work on the next unit until the current gate is approved.

Strict gating was measured at a **+54% calendar premium** on the S11–S20 chain — 26 pod-weeks of work becoming 40 — because each gate serialises what would otherwise overlap. Against the re-cut scope that puts delivery roughly eight weeks past the commitment.

## Decision

**Pipelined from week 4. Strict through week 3.**

While a gate is pending, agents not involved in the pending block may prepare work on their own branches, provided that work has no dependency on the pending block's output. **Nothing merges to `main` without a human APPROVE recorded in `.claude/gates/LEDGER.md`.**

Weeks 1–3 remain strict, covering `packages/contracts` and `packages/tenancy` — the two artefacts every service generates from and every table depends on.

## Consequences

- The sponsor's requirement is preserved: no unapproved work reaches `main`, and no dependent work proceeds on an unapproved foundation.
- If a block is sent back, prepared work on its dependants is discarded. Expected cost: a few agent-days.
- The `PreToolUse` hook and the gate ledger are unchanged. Pipelining is a dispatch policy, not a relaxation of the gate.

## Alternatives rejected

**Strict throughout** — misses the commitment by ~8 weeks. **Fully pipelined from week 1** — risks building the entire platform against an unapproved tenancy model, the one failure that costs weeks rather than days.
