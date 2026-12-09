# AKILI BUILD — PROGRESS LEDGER (15-WEEK DELIVERY)

Maintained by the `integrator` from week 4, by the orchestrator before that. Updated at every state change. This is the live view; `.claude/gates/LEDGER.md` is the authoritative decision history.

**Plan:** 15-week delivery to a pilot-ready platform. Scope per `docs/build/DELIVERY-15-WEEKS.md` §4.
**Cadence:** strict through week 3, **pipelined from week 4**. Nothing merges to `main` without Peter's recorded APPROVE.
**Roster:** 6 coders weeks 1–3 → 8 coders + integrator from week 4, plus 2 auditors and the gatekeeper. 12 agents.
**Authorised:** Peter, 2026-08-22 (`.claude/gates/LEDGER.md`, row B00)

**Current block:** none — week 0
**Decision status:** CONFIRMED 22 Aug 2026 — 12 agents, 15 weeks, pipelined from week 4 (ADR-013, ADR-014)
**Delivery gate:** B8, end of week 15

---

## Block status

Status values: `not-started` · `in-flight` · `auditing` · `remediating` · `awaiting-human` · `approved` · `blocked`

| Block | Sprints | Gate wk | Type | Status | Started | Gate date | Remediation | Open BLOCKERs |
|---|---|---|---|---|---|---|---|---|
| B1 Foundation | S01–S03 | 2 | fast | not-started | — | — | 0 / 2 | — |
| **B2** Cell & tenancy | S04, S05 | 4 | **HARD** | not-started | — | — | 0 / 2 | — |
| B3 Events, identity, config, audit | S06–S08 | 6 | fast | not-started | — | — | 0 / 2 | — |
| **B4** Gateway & analytics spine | S09, S10 | 8 | **HARD** | not-started | — | — | 0 / 2 | — |
| B5 Customer, conversation, routing, desktop shell | S11–S15 | 10 | fast | not-started | — | — | 0 / 2 | — |
| **B6** Web chat, workspace, admin, email, notify | S16, S19, S20, S35, S38 | 12 | **HARD** | not-started | — | — | 0 / 2 | — |
| B7 Ticketing, SLA clock, language, handover | S21–S27 | 13 | fast | not-started | — | — | 0 / 2 | — |
| **B8** AI platform and the agent loop | S28–S31 | **15** | **HARD — DELIVERY** | not-started | — | — | 0 / 2 | — |

**Single-owner, non-negotiable:** S05 (tenancy + isolation generator), S23 (the SLA clock), S31 (the orchestrator turn loop).

**Resequenced ahead of their block:** S26 (`svc-language`) into weeks 7–9 because S28 depends on it · S21 (ticket domain) from week 7, parallel to B5 · S28–S30 from weeks 9–10, overlapping B7.

---

## Agent state

| Agent | Active from | Current task | Sprint | Branch | On critical path | Last pipeline |
|---|---|---|---|---|---|---|
| `coder-platform` | wk 1 | — | — | — | — | — |
| `coder-infra` | wk 1 | — | — | — | — | — |
| `coder-channels` | wk 1 | — | — | — | — | — |
| `coder-workcase` | wk 1 | — | — | — | — | — |
| `coder-ai-platform` | wk 1 | — | — | — | — | — |
| `coder-frontend` | wk 1 | — | — | — | — | — |
| `coder-case` | **wk 4** | — | — | — | — | — |
| `coder-ai-agent` | **wk 4** | — | — | — | — | — |
| `integrator` | **wk 4** | — | n/a | n/a | n/a | — |
| `auditor-security` | wk 2 | — | n/a | read-only | n/a | n/a |
| `auditor-quality` | wk 2 | — | n/a | read-only | n/a | n/a |
| `gatekeeper` | wk 2 | — | n/a | read-only | n/a | n/a |

---

## The three named failure risks

Tracked weekly. These are the ways this plan fails, from `DELIVERY-15-WEEKS.md` §7.

| Risk | Watch from | Leading indicator | Status |
|---|---|---|---|
| **S31 turn loop** — 6.9 agent-weeks single-owner, last dependency lands wk 14, gate wk 15, no recovery week | wk 10 | Loop skeleton and tool contracts not started against a stubbed retrieval layer by end of wk 10 | not started |
| **S08 `svc-config` + `svc-audit`** — 5.2 agent-weeks inside a 19-agent-week chain with 8 calendar weeks. Fails earlier and more quietly than S31. | wk 5 | Any of the four capacity lends into `coder-platform` failing to land in wk 5–7 | not started |
| **Peter's availability** — 8 gates plus continuous decisions across a window containing an investor process | wk 1 | Any blocking decision waiting more than 24 hours | — |

---

## Week-zero actions (not agent work, but they gate agent work)

| # | Action | Owner | Due | Status |
|---|---|---|---|---|
| 1 | Start Meta/WhatsApp BSP onboarding — business verification, WABA, display name | Peter | wk 0 | **not started** |
| 2 | Obtain the design partner's knowledge base and 200–500 historical tickets | Peter | wk 1 | **not started** |
| 3 | Run the containment feasibility test on their real content before Sprint 1 | `coder-ai-platform` | wk 1 | **not started** |
| 4 | Book the external penetration test for wk 16 | Peter | wk 2 | **not started** |
| 5 | Confirm the §4 deferred list with the customer — WhatsApp, the widget, the two pilot-exit criteria | Peter | wk 1 | **not started** |
| 6 | Write name in the gate ledger | Peter | wk 0 | **done** — Peter, B00 |
| 7 | Configure **scheduled dispatch** so the orchestrator wakes every 2–4 h, dispatches everything unblocked, and exits. State lives in files, never in a conversation. This is what makes "24/7" literally true. | `coder-infra` | wk 1 | **not started** |
| 8 | Test the `PreToolUse` hook by attempting a blocked write, and record the block as the build's first evidence artefact | `coder-infra` | wk 1 | **not started** |

---

## Debt register

Everything deferred, with the week it must be repaid. A debt item with no closing week is not registered — it is forgotten.

| ID | Registered | Description | Owner | Due | Status |
|---|---|---|---|---|---|
| D-001 | plan | **RESOLVED (ADR-016).** Widget split: a demo-grade chat surface lands wk 11 so B6 and B8 demo on something that looks like a product; production `widget-web` (Shadow DOM, ≤60 KB, offline queueing, browser matrix) at wk 16. Costs ~1 agent-week of the headroom. | `coder-frontend` | wk 11 / wk 16 | **resolved** |
| D-002 | plan | WhatsApp connector — subject to Meta onboarding | `coder-channels` | wk 17 | deferred by plan |
| D-003 | plan | Resolution Ledger and billing metering — **no interrogable invoice until this lands** | `coder-infra` | wk 18 | deferred by plan |
| D-004 | plan | `svc-compliance` absent; quiet-hour and consent policy runs on a declared §0.15 R2 stub | `coder-platform` | wk 17 | deferred by plan |
| D-005 | plan | **RESOLVED (ADR-015).** The AI-disclosure record lives in `svc-audit` as a typed immutable record class from wk 6, in the **blocking** class. Migrates to `svc-compliance` at wk 17 as a read-path change; history stays where written. | `coder-platform` | wk 6 | **resolved** |

---

## Open conditions

Conditions attached to an `APPROVE_WITH_CONDITIONS`. Each becomes an entry condition on the block named.

| From block | Condition | Must close by | Status |
|---|---|---|---|
| — | _none_ | — | — |

---

## Blueprint gaps found during the build

The blueprint absorbed 37 corrections before a line of code was written. The same behaviour during implementation is what keeps it honest.

| Found | Document | Gap | Resolution | ADR |
|---|---|---|---|---|
| plan | Part 0 §0.5 | No canonical owner for the AI-disclosure ledger before S40 | **closed** — `svc-audit`, blocking class, from wk 6 | ADR-015 |
| plan | Part 0 §0.5 | `svc-compliance` not assigned to an agent in the 15-week roster | assigned to `coder-platform`, deferred to wk 17 | — |
| plan | Part 0 §0.5 | With `widget-web` deferred, no Part 0 app provides the customer chat surface at B6/B8 | **closed** — demo-grade surface at wk 11, production widget wk 16 | ADR-016 |

---

## Quarantined tests

Cap is 15. Exceeding it blocks merges. Oldest must be fixed within 10 working days.

| Test | Quarantined | Owner | Reason | Deadline |
|---|---|---|---|---|
| — | — | — | _none_ | — |

---

## Calendar and utilisation

| | Plan | Actual | Variance |
|---|---|---|---|
| Critical path | 63.9 agent-weeks compressed into 15 calendar weeks (~2.5× overlap) | — | — |
| Effort | ~103 agent-weeks | — | — |
| Capacity | ~114 agent-weeks (12 agents) | — | — |
| **Utilisation** | **~91%** (90% plus ~1 agent-week for ADR-016's demo surface) | — | — |
| Delivery gate | end of week 15 | — | — |

**Zero-slack windows:** weeks 5–7, week 9, week 12, week 13, week 14. A slip inside any of these is a slip to the delivery date, not an absorbed delay.

**If the roster stays at 9 agents:** 18–20 weeks for the same scope. Nine agents is not a failure — it is a different date.
