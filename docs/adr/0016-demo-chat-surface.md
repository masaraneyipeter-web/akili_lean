# ADR-016 — Split the widget: demo surface week 11, production widget week 16

**Status:** Accepted · **Date:** 2026-08-22 · **Decided by:** Peter

## Context

`widget-web` was deferred to week 16, leaving the connector harness client as the customer-facing surface at gates B6 (week 12) and B8 (week 15). Those are the two commercially decisive gates, with a customer and investor watching. At those moments the demo *is* the deliverable.

## Decision

Split the work.

| | Scope | Week |
|---|---|---|
| **Demo chat surface** | An embeddable chat panel that looks and behaves like a product: message list, composer, typing indicator, agent identity, file attach, the AI disclosure rendered properly. No Shadow DOM isolation, no offline queueing, no 60 KB budget, no cross-browser matrix. | **11** |
| **Production `widget-web`** | Shadow DOM isolation, ≤ 60 KB gzip, offline queueing across reconnects, 3G time-to-interactive, the full browser matrix including iOS Safari | 16 |

## Consequences

- Costs roughly one agent-week from a ~10% headroom. Accepted: arriving at the delivery gate with a working AI loop and a demo that looks like a test harness is a bad trade against one agent-week.
- The demo surface is **explicitly not shippable** and is labelled as such in the repository, so nobody builds on it in week 16.
- `coder-frontend`'s week-11 work order carries both the scope and the non-shippable constraint.
