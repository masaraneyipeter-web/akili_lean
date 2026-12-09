# ADR-015 — The AI-disclosure record lives in `svc-audit` until week 17

**Status:** Accepted · **Date:** 2026-08-22 · **Decided by:** Peter

## Context

EU AI Act Art. 50, enforceable since 2 August 2026 with penalties to €15m or 3% of turnover, requires an immutable record of every AI disclosure delivered. Part 0 §0.10 makes disclosure non-disableable and the B8 delivery demo opens with it.

The natural owner, `svc-compliance`, is deferred to week 17. Until this ADR the record had no owning service inside the 15 weeks.

## Decision

`svc-audit` carries the AI-disclosure record as a **typed immutable record class** from week 6, owned by `coder-platform`. It sits in the audit store's **blocking class**: if the record cannot be written, the AI turn does not proceed. It migrates to `svc-compliance` at week 17 with no change to the record's shape or its accumulated history.

## Consequences

- The delivery gate demonstrates a control that is genuinely present rather than stubbed.
- `svc-audit`'s blocking class grows by one operation. Its 99.99% target already accounts for fail-closed behaviour.
- The week-17 migration is a read-path change, not a data migration — history stays where it was written.

## Alternatives rejected

**A second immutable store** — building a parallel append-only store for one record type. **Stubbing it** — the gate would demonstrate a control that does not exist, which is worse than admitting the gap.
