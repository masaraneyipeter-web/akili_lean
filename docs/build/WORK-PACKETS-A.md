# AKILI BUILD — WORK PACKETS, PART ONE: P01–P08

> ### ⚠ SUPERSEDED — retained as sprint-detail reference only
>
> This document describes the **16-packet / 139-week** cadence. On 22 August 2026 the build moved to **eight blocks over fifteen weeks with twelve agents** (ADR-013, ADR-014). The authoritative plan is **`DELIVERY-15-WEEKS.md`** and **`AGENT-TASKS-15-WEEKS.md`**.
>
> **Do not take the packet numbering, the widths, the gate placement or the calendar from this file** — the P-numbers here do not map one-to-one onto the B-numbers in the live plan. What remains genuinely useful is the per-sprint detail: the contract changes, the database work, the audit focus, the acceptance criteria and the bench queue. Read it for that and nothing else.



**Status:** Build instruction, binding on the nine-agent roster. Subordinate to **Part 0**, **Part XV** and **Part XVII**; where this file appears to contradict Part 0, Part 0 wins (§0.15 R5). Gates are referenced by ID only — `QUALITY-GATES.md` defines them. The human gate is defined in `HUMAN-REVIEW-GUIDE.md`.

**Scope:** the first eight of sixteen packets, covering **S01–S20** — empty repository to a complete digital contact centre with no AI in it, operable by an administrator through a console. P09–P16 are Part Two.

---

## Section 1 — How to read a packet

### 1.1 The unit of work

A **packet** is one dispatch of the roster against a contiguous group of Part XVII sprints, ending in one human decision. A sprint is a scope boundary; a packet is a **review boundary**.

**No packet begins until the previous packet's gate ledger row records a human `APPROVE` or `APPROVE_WITH_CONDITIONS`.** P01 alone needs no prior row. An agent's report that the previous packet went well is not a ledger row and unlocks nothing. `REMEDIATE` leaves the packet open; `STOP_AND_REPLAN` halts the build, which is a normal outcome.

### 1.2 Field definitions

| Field | Meaning |
|---|---|
| **Calendar** | Elapsed weeks for the packet's serialised chain at the assigned width, with Part XVII §17.7.1's **+25% honesty correction already applied**, plus three days for a normal gate or five for a hard stop. Remediation is unbudgeted. |
| **Entry** | Checkable statements that must be merged and true before dispatch — not aspirations. |
| **Assignment** | Agent, sprint(s), scope, worktree branch (`pkt/PNN/<agent-short>/<sprint>`), single-owner flag. |
| **Contracts** | OpenAPI documents and event types added to `packages/contracts`. Event names valid only under §0.7's four-segment rule. |
| **Data** | Entities, relationships, migrations, RLS, partitioning. **Never DDL.** |
| **Gates** | G-IDs that must pass. G6 non-waivable wherever it applies. **G8 applies to no Part One packet.** |
| **Demo** | A scripted sequence a human watches live. The most important field. A recording, screenshot or narration is not a demo and the packet is refused. |
| **Acceptance** | Falsifiable, tied to Part XV §15.6 where applicable. |

### 1.3 Width notation

**Width** is the number of agents holding **independent, mergeable slices simultaneously** without contending for the same files or waiting on each other inside the packet — not the number dispatched. `W1` = single-owner: one design, one implementer. `W2 (3)` = two independent slices plus a supporting slice that adds no width. Assigning above the width loses a week and gains a merge conflict; an agent above the width goes to the bench.

### 1.4 The bench-work convention

An unassigned agent is **never** dispatched to speculative feature work or into another agent's slice; it draws the highest-priority unclaimed §4 item it owns. Bench work lands on `bench/<agent-short>/<item-slug>`, never a `pkt/` branch, and merges to integration independently of the packet gate — neither waiting for it nor blocking it. It is subject to G1, G2, G3 and G12 and is not packet gate evidence. Items are claimed by name in the dispatch record so no fixture is built twice. **Every §4 item is a Part XVII testing or tooling requirement with a named consuming packet; none is invented to look busy.**

### 1.5 Standing conventions

1. Contracts land in `packages/contracts` and clients regenerate **before** implementation.
2. No new table without `tenant_id`, `organization_id`, RLS on both, and a generated isolation test in the same change. Non-waivable.
3. No event emitted outside the transactional outbox.
4. Observability lands with a service's first commit.
5. **No invented names.** A sprint detail referencing something absent from Part 0 is flagged as a gap, registered under the §0.7 four-segment rule, and accompanied by an ADR proposal in the same pull request (§17.7.5 item 9).
6. §0.13's eleven points are the completion criterion for every packet and are not restated per packet.

### 1.6 Reconciliation note

`QUALITY-GATES.md` §3.3 carries an earlier sprint-to-packet mapping differing from §2 for P01–P05. **The §2 map is binding**; §3.3's mapping table is to be corrected. Its gate applicability columns remain correct.

---

## Section 2 — Packet index (P01–P08)

| Packet | Sprints | Theme | Cal. | Width | Lead | Participating | Gate | Demo in one line |
|---|---|---|---|---|---|---|---|---|
| **P01** | S01–S03 | Repository, contracts, observability spine | 5 w | `W3` | `coder-infra` | `coder-platform`, `coder-frontend` | normal | A generated service builds, deploys and traces, and CI rejects a near-miss event name. |
| **P02** | S04, S05 | The first cell and the tenancy spine | 9 w | `W2` (S05 `W1`) | `coder-infra` | `coder-platform` | normal | A cell is built from git, a Postgres primary is killed and promoted, and a cross-organisation read in `t-bpo` returns nothing. |
| **P03** | S06–S08 | Events, identity and configuration | 15 w | `W2` (3) | `coder-platform` | `coder-infra` | normal | A role grant is refused with audit down while a delivery record spools and later replays with an intact hash chain. |
| **P04** | S09, S10 | The gateway and the analytics spine | 5 w | `W2` | `coder-platform` | `coder-infra` | **HARD STOP** (Stage 0) | A rate limit published in config takes effect at the edge with no redeploy; 100,000 events reconcile to zero variance. |
| **P05** | S11, S12 | Customer and conversation | 5 w | `W2` (3) | `coder-channels` | `coder-workcase`, `coder-infra` | normal | One phone number becomes two customers in two BPO organisations; a merge reverses to a zero diff; a duplicate message becomes one row. |
| **P06** | S13–S15 | Work items, routing, an agent who can handle one | 18 w | `W2` (4) | `coder-workcase` | `coder-frontend`, `coder-platform`, `coder-infra` | normal | An agent goes available, receives a real offer inside 150 ms over the real transport, works it and dispositions it. |
| **P07** | S16–S18 | Channels: chat, widget, WhatsApp | 12 w | `W2` (3) | `coder-channels` | `coder-frontend`, `coder-infra` | normal | Three messages typed offline on a throttled 3G phone arrive once and in order; a gambling promotional template is refused centrally. |
| **P08** | S19, S20 | Omnichannel workspace and admin consoles | 12 w | `W2` (5) | `coder-frontend` | `coder-workcase`, `coder-channels`, `coder-platform`, `coder-infra` | **HARD STOP** (Stage 1+2a) | An administrator provisions and configures a tenant entirely in `web-admin`; an agent then works chat and WhatsApp side by side in it. |

**Total calendar for P01–P08: 81 weeks (≈ 18–19 months elapsed).**

**Sprint coverage verification.** S01,S02,S03→P01 · S04,S05→P02 · S06,S07,S08→P03 · S09,S10→P04 · S11,S12→P05 · S13,S14,S15→P06 · S16,S17,S18→P07 · S19,S20→P08. **20 sprints, 8 packets, every sprint S01–S20 present exactly once, none duplicated, none omitted.** Verified by enumeration.

---

## Section 3 — Critical path and width analysis

**P01–P04 are narrow, and saying so is the point.** §17.4.1 names S01→S02→S05→S06→S07→S08→S09 as 24 pod-weeks that no headcount parallelises: each sprint consumes an artefact the previous produces, and in places the constraint is contract review, which §16.5.3 calls negative and irreducible. Six of nine agents are benched for most of the first four packets; the correct response is §4 work, not invented slices against a load-bearing wall.

| Packet | Width | Reasoning |
|---|---|---|
| P01 | `W3` | §17.4.2's `(S01→S02) ‖ S03`, plus S01's frontend template slice touching no file the others need. Width appears after S01's first week; the third agent pays for itself immediately. |
| P02 | `W2`; **S05 `W1`** | §17.4.3 names **S05, tenancy and the isolation generator, as single-owner work**: "one design, one implementer. Two people produce two conventions and the generator has to encode both." A second agent inside S05 is a defect, not capacity. |
| P03 | `W2` (3) | S06→S07→S08 is a 12-pod-week serial chain owned end to end by `coder-platform`: outbox before identity emits, identity before config has a principal to audit. `coder-infra` holds a real second slice. Longest narrow packet in Part One. |
| P04 | `W2` | S09 needs S07/S08, S10 needs S04/S06; §17.4.2 lists `S10 ‖ S07/S08`. Two clean slices, no third — the xDS control plane is one design, the ingest pipeline another. |
| P05 | `W2` (3) | §17.4.2: customer and conversation are independent. `coder-infra`'s ClickHouse landing work is real but downstream of both and widens nothing. |
| P06 | `W2` (4) | S13 and S14 are both `coder-workcase`'s by roster — a 12-pod-week single-agent chain. The genuine second slice is `coder-frontend` on `packages/ui` and the shell against the fake presence and offer ports from `packages/testing`, Part XVII's own declared substitution for S13. **Longest packet in Part One; there is no honest way to make it 4.** |
| P07 | `W2` (3) | §17.4.2 parallelises S17‖S18‖S19 after S16, but the roster gives `gw-channel`, the SDK, the connectors **and `widget-web`** to `coder-channels` — all three sprints. `coder-channels` owns S16 then S18; `coder-frontend` is **lent** to S17's Preact layer, states, RTL and host-page fixtures, with `coder-channels` owner of record for the bundle and its 60 KB budget. |
| P08 | `W2` (5) | `coder-frontend` owns all four surfaces, so S19→S20 is a 10-pod-week serial chain and **the frontend agent is the binding constraint**. Four backend agents hold real supporting slices; width stays 2. Part XVI's warning that the desktop is where a small team's velocity assumption breaks applies precisely here. |

**The cost the packet structure imposes.** Part XVII permits overlaps that packet gating forbids: `S03 ‖ S04 ‖ (S01→S02)` (≈ 4 w lost, S04 waits for P01), S16 starting when S13 completes (≈ 6 w), and `S20 ‖ S21–S23` (≈ 4 w, S20 following S19 on one agent). The unconstrained S11–S20 chain is **26 pod-weeks; under packet gating it is 40 — a 54% premium.** The trade is the human's to make: sixteen review boundaries buy a build where a tenancy defect is found at P02 rather than P12, at roughly fourteen forfeited pod-weeks. If that price is too high the lever is **fewer, wider packets** — never a lighter review at the same boundaries, and never merging the hard stops after P04 and P08 into anything.

**What must not be attempted.** A second agent inside S05 (two conventions, a generator encoding both). Splitting contract review in S02 (removes the property that makes later packets parallelise at all). A domain service before P03 clears (every write path re-plumbed when the outbox lands). Any table before P02 clears (rewrites every query, projection, ClickHouse table and RLS policy). Splitting P08's frontend across two agents (`packages/ui` is one design system; two produce two).

---

## Section 4 — The bench queue

Priority-ordered; an idle coder draws the highest unclaimed item it owns. **This is the work that otherwise arrives late and half-built inside the packet that needs it.**

| # | Item | Owner | Scope | By |
|---|---|---|---|---|
| 1 | Contract-test fixture corpus | `coder-platform` | Illegal event names — three-segment, plural entity, present-tense action, unknown domain, the near-miss pair — plus a legal/illegal schema-diff set. | P01 |
| 2 | Testcontainers dependency harness | `coder-infra` | Real Postgres 17, NATS JetStream, Valkey 8, ClickHouse, MinIO behaving as the suite expects. ClickHouse is not optional (§0.13.2). | P02 |
| 3 | Seeded multi-tenant fixture with `t-bpo` | `coder-platform` | Three organisations; users with organisation sets of one, two and all three (§18.4.4). Every isolation assertion is written against it. | P02 |
| 4 | Generated RLS isolation harness + exemption ADR route | `coder-platform` | The §18.4.2 matrix emitted per table from the migration catalogue, plus the ADR-gated route for a lawfully non-tenant-scoped table. | P02 |
| 5 | Migration rehearsal harness | `coder-platform` | Forward-only migrations replayed on a copy of the seeded fixture with the compensating migration exercised (§0.13.4). | P02 |
| 6 | Per-service load-test harnesses | `coder-infra` | One per §0.11 latency row at the §18.9 profile, emitting a retainable report rather than a console figure. | P03 |
| 7 | Negative-authorisation sweep generator | `coder-platform` | The §18.4.5 suite over every existing endpoint, growing as contracts land, runnable through and bypassing the gateway. | P03 |
| 8 | Synthetic data generators | `coder-infra` | Deterministic seeded contact, conversation, work-item and event generators under `tools/`, sized to the 100,000-event and 12-month scenarios. | P04 |
| 9 | Analytics-to-OLTP reconciliation job | `coder-infra` | Nightly variance per metric with an injectable divergence, so detection is itself tested. A wrong number is a commercial incident. | P04 |
| 10 | Baseline historical-import corpus | `coder-infra` | Twelve months of synthetic pre-AI history in import format, enough for a certifiable baseline. Eight-week commercial lead time. | P04 |
| 11 | Environment Readiness Check tool | `coder-frontend` | Browser, RAM, resolution, audio devices, network quality against Part VIII §8.2. A pre-sales and onboarding tool. | P06 |
| 12 | Visual baselines + host-page conflict fixtures | `coder-frontend` | Host pages in React, Angular, Vue, Bootstrap and a bare reset; snapshots on genuine contracts only (§18.2.3). | P07 |
| 13 | Connector conformance suite scaffold | `coder-channels` | The suite any connector must pass, standing before the first connector exists so it is a contract, not a retrofit. | P07 |
| 14 | Throttled 3G profile in CI | `coder-infra` | Reproducible network and CPU throttle for widget TTI and bundle assertions across the §0.5 matrix including iOS Safari. | P07 |
| 15 | Headless-Chrome agent fleet harness | `coder-frontend` | A fleet at reference concurrency asserting heap, bandwidth and tab-switch latency as tests, not observations. | P08 |
| 16 | SLA clock test corpus | `coder-workcase` | Business hours, holidays, split shifts, timezones, **DST in both directions**, every pause/resume path. §17.4.3: splitting the clock is how DST bugs are born. | P09 |
| 17 | Top-three-failure-mode runbooks | owning coder | Per §0.13.9, written from injections actually performed. | every G12 |
| 18 | AI eval golden datasets | `coder-ai` | Versioned datasets under `evals/`; dataset changes as separate PRs (§18.2.3). | P11 |
| 19 | Prompt-injection corpus | `coder-ai` | The adversarial corpus `svc-guardrail` is measured against, plus red-team fixtures. | P11 |
| 20 | Native-speaker panel commissioning | `coder-ai` | Commission the panel and the phrase-bank review workflow. A **0× multiplier** activity, two-to-three week turnaround (§17.4.5). | P10 |

---

## Section 5 — P01 through P08 in detail

---

### P01 — Repository, contracts and the observability spine

**S01, S02, S03 · 5 weeks · `W3` · lead `coder-infra` · normal gate**

**Objective.** The repository becomes the specification: one command yields a working build, test runner and local dependency stack; a generated service passes the pipeline unmodified and traces to a running backend; and no contract violating §0.7 can be added, because CI rejects it. Nothing user-visible ships; everything that makes the next fifteen packets parallelisable does.

**Entry.** GitHub organisation and registry exist; OVH order in flight; CTO available for contract review, a serial dependency that cannot be delegated. No prior ledger row required.

| Agent | Sprint | Scope | Branch | Single-owner |
|---|---|---|---|---|
| `coder-infra` | S01 | Repo per §0.12; both workspace toolchains; shared configs; Conventional Commits; `tools/new-service`; local Compose/k3d stack; PR pipeline; branch protection; ADR-0001/0002 skeletons | `pkt/P01/infra/S01` | Yes |
| `coder-infra` | S03 | `packages/telemetry` (TS + Python twin); OTel Collector with tail sampling; SigNoz, Langfuse, GlitchTip; the SLO recording-rule generator over §0.11 | `pkt/P01/infra/S03` | Yes |
| `coder-platform` | S02 | `packages/contracts`, `sdk-ts`, `sdk-py`; the taxonomy linter with token-multiset collision detection; the CloudEvents envelope; contract-test harness; additive-only checker; six draft contracts | `pkt/P01/platform/S02` | Yes |
| `coder-frontend` | S01 | The `apps/` Vite + React 19 + Tailwind 4 + shadcn/ui template building green to a health page; the §0.5 browser baseline in build target and browserslist | `pkt/P01/frontend/S01` | No |

**Bench.** `coder-platform` → 1. `coder-channels` → 13. `coder-workcase` → 16. `coder-ai` → 18, 19. `coder-infra` after S03 → 2.

**Contracts.** All additive: `packages/contracts` is created here. The shared `/healthz`, `/readyz` path item every service inherits, plus six **draft** documents reviewed but unimplemented — the Universal Work Item per §0.8 with every `type`, `concurrency_cost` and the `ussd` type; conversation; message as an entity within conversation; ticket; customer; the envelope. No event is emitted: the registry and its rules are the deliverable. Schema-only registrations, all canonical — `akili.conversation.conversation.created`, `akili.conversation.message.received`, `akili.conversation.message.sent`, `akili.conversation.conversation.closed`, `akili.routing.work_item.enqueued`, `akili.ticket.ticket.created`, `akili.customer.profile.merged`.

**Data.** **None, deliberately** — no schema may precede `packages/tenancy` (P02); a table now violates §0.13.3 irreversibly. SigNoz's ClickHouse tables are operator-managed, not domain schema. Two obligations become alerts rather than memories: SigNoz separates from the analytics ClickHouse at 100 customers; the ClickHouse replica is dated against Pilot Entry.

**Gates.** G1, G2, G3, G4 (full, always — defined here), G12; G5 at integration-smoke level. G6, G9, G10, G11 declared N/A before the first commit: no table, no latency-bearing service, no migration, no service to instrument beyond the generated example.

**Audit focus.** `auditor-security`: secret scanning pre-commit **and** in CI; least-privilege Actions tokens; redaction in the package rather than the caller, with body-derived trace attributes **allow-listed**; observability backends authenticated and not internet-exposed. `auditor-quality`: every required check enforced by branch protection rather than convention; generator output passing with **zero** manual edits; the linter rejecting every illegal fixture including the collision pair; threshold files CODEOWNERS-protected.

**The demo.**

1. `gatekeeper` clones the integration head on a machine that has never seen the repository, timer visible, and runs the single bootstrap command. The human watches Postgres, NATS, Valkey, ClickHouse and MinIO come up and the timer stop under ten minutes.
2. `coder-infra` runs `tools/new-service svc-example` and opens a PR without editing a line. The human watches install, lint, typecheck, unit, build, container build, dependency scan and secret scan go green, then opens the preview URL and sees `/healthz` and `/readyz` answer.
3. `coder-platform` adds `akili.ticket.status.changed` beside the existing `akili.ticket.ticket.status_changed`. CI fails; the human reads the message and confirms it **names both colliding types**.
4. Same branch: remove a required response field → breaking-change failure. Add an optional field → pass. Hand-edit one line of `sdk-ts` → drift failure.
5. Publish an event missing `jurisdiction` → the envelope validator rejects it. Register a three-segment type → the linter rejects it at build time.
6. `coder-infra` commits a fake AWS key → rejected. A non-conventional commit message → rejected. A unit test opening a TCP socket → the network guard fails it.
7. Traffic hits the unmodified `svc-example`. The human queries SigNoz by `trace_id` and reads the end-to-end span tree. A log line carrying a seeded card number and email is emitted; the human reads the arrived line and confirms both redacted.
8. `coder-infra` kills the collector. The human issues a request and watches it succeed — observability degrades open.
9. `coder-infra` prints the SLO generator's output: 37 service rules plus 5 app rules, all firing "no data". The human confirms this is the intended honest state.
10. `svc-example` is deleted; the pipeline stays green.

**Acceptance.**

| # | Criterion | Evidence |
|---|---|---|
| 1 | Clone → one command → all workspaces build and all checks pass under 10 min, run twice, the second by the agent that did not write it | Two timed records |
| 2 | Generator output passes the pipeline unmodified and serves `/healthz`, `/readyz` | Pipeline URL |
| 3 | The near-miss pair fails CI with a message naming both types | CI log |
| 4 | Breaking change fails; additive passes; client drift fails | Three CI logs |
| 5 | Envelope rejects an event missing `tenantid`, `organizationid` or `jurisdiction`; a `dataschema` URI resolves to the exact version used | Contract suite |
| 6 | Fake credential, bad commit message and socket-opening test each rejected | Three CI logs |
| 7 | A generated service traces end to end; a seeded PAN and email arrive redacted; collector loss does not fail a request | Trace, log, chaos records. **Partial evidence toward Part XV criterion 8** |
| 8 | 42 SLO recording rules generated from §0.11 | Generator output |

**Risks.** Contract review is a serial CTO activity — mitigated by overlap with S03, which needs none (§17.4.5). Collision detection is easy to under-implement, so bench item 1 precedes the linter rather than deriving from it. The generator is inherited by 37 services, so its defects multiply. OVH slipping makes P02's calendar slip visibly rather than P02 quietly starting on the local stack.

**P02 blocked without.** The workspace layout and CI pipeline into which the isolation check inserts; the schema conventions from which S05 generates per-table tests; the collector topology S04 deploys; `packages/telemetry`.

---

### P02 — The first cell and the tenancy spine

**S04, S05 · 9 weeks · `W2` (S05 is `W1`) · lead `coder-infra` · normal gate**

**Objective.** An environment becomes reproducible from git and deployment becomes boring, and the load-bearing wall stands: every domain row carries `tenant_id` **and** `organization_id`, RLS forced on both, the organisation predicate accepting a **set** because a BPO supervisor legitimately spans end-clients while an end-client's own user sees exactly one, and a generated isolation test existing per table with the build failing when one arrives without it. Nothing here is retrofittable.

**Entry.** P01 approved by a human. OVH hardware delivered. The SRE-capable engineer in post — ADR-001 is conditional on this person existing. Schema conventions merged; `packages/telemetry` importable.

| Agent | Sprint | Scope | Branch | Single-owner |
|---|---|---|---|---|
| `coder-infra` | S04 | OpenTofu per cell; Helm plus umbrella; ArgoCD app-of-apps; CloudNativePG with synchronous standby; JetStream; Valkey 8 with AOF; ClickHouse single node with a dated replica path; MinIO and R2; SOPS/age/External Secrets; cert-manager; Unleash; PR previews; backup **and an executed restore** | `pkt/P02/infra/S04` | Yes |
| `coder-platform` | S05 | `packages/tenancy` (context type, transaction-scoped setter, query-refusing repository base, migration helper); `packages/testing` (per-test factories, isolation generator, seeded `t-bpo` fixture); the `tenant.database_url` promotion indirection | `pkt/P02/platform/S05` | **Yes — named single-owner work by §17.4.3** |

**Bench.** `coder-platform` draws 3, 4, 5 as S05's own surface; `coder-infra` draws 2 inside S04. `coder-channels` → 13. `coder-frontend` → 11. `coder-workcase` → 16. `coder-ai` → 18, 19.

**Contracts.** None — `packages/tenancy` is a library and registry writes are `svc-identity`'s in P03. **Gap flagged:** §0.7 names "cell provisioned" among the facts the `platform` domain exists to carry but publishes only `akili.platform.failover.executed`, so S04's provisioning and DR-drill facts have no canonical type. Per §17.7.5 item 9, `coder-infra` registers what it needs under the four-segment rule **and raises an ADR proposal against §0.7 in the same pull request**.

**Data.** `tenant` (residency region, plan, entitlements, jurisdiction policy reference, `database_url`) is the **one declared exception** — not tenant-scoped, being the registry itself, ADR-documented with its own access control so the generator need not guess. `organization` is its child and the second isolation key. `business_unit` and `team` are **documented explicitly as not isolation boundaries**. RLS forced on both keys and `FORCE`d so the owner is constrained too. Retention classes and PII classifications on every element; `pg_partman` conventions for the sixteen tables §0.3 names. Postgres is **physically separate per jurisdiction cell**; the pooler runs in transaction mode and the context must be set **inside** the transaction, making pooler configuration part of the isolation test surface.

**Gates.** G1, G2, G3, G5, **G6 (the packet's centre of gravity, non-waivable)**, G7, G9 (cluster capacity), G10, G11, G12. G4 consumer-side only.

**Audit focus.** `auditor-security`: **context unset → connection rejected** and **context set outside the transaction under transaction-mode pooling → rejected**; §18.4.3's cache keys, object-storage prefixes, NATS subjects and search collections carrying the discriminator and tested; a cross-organisation probe returning **404, not 403**, since 403 confirms existence; one SOPS rotation executed rather than documented. `auditor-quality`: the suite **generated from the migration catalogue**, because discipline does not scale to 37 services; a table without the column pair failing CI **naming the table**; the exemption route an ADR, never a code comment; the restore executed with a measured RPO.

**The demo.**

1. `coder-infra` provisions and syncs from a clean account and empty state. The human watches a health endpoint answer over TLS with no step outside the documented checklist, and reads the recorded time from the second from-zero build — the one done by the agent that did not write it.
2. The Postgres primary is killed. The human watches the standby promote and the application reconnect, and reads the **measured RTO**.
3. A restore runs into a clean namespace; the human reads the **measured RPO**.
4. A SOPS secret is rotated; the human watches it reach a running pod with no manual restart.
5. A PR opens; the human visits the preview. The PR closes; the human confirms it is destroyed.
6. `coder-platform` connects as the table owner and attempts a cross-tenant read → **zero rows**, and the attempt is recorded.
7. Inside `t-bpo`: the same query as a single-organisation user → zero rows elsewhere; as the two-organisation supervisor → rows for **exactly those two**, zero for the third. The human counts organisations on screen.
8. A connection with **no tenancy context** issues a query → rejected, not silently permitted.
9. The pooler test runs: two sequential requests on one physical connection, the first carrying tenant A's context. The human confirms request two does not inherit it.
10. Three PRs in sequence: a table with no column pair → CI fails naming the table; columns but no RLS policy → fails; created through the migration helper → the generated isolation test appears in the diff and passes.
11. A cluster node is killed; the human watches recovery.

**Acceptance.**

| # | Criterion | Evidence |
|---|---|---|
| 1 | Provision plus sync serves a health endpoint over TLS from a clean account, twice, second by the other agent | Two timed records |
| 2 | Primary killed → standby promoted → app reconnects, RTO measured | Chaos record with the number |
| 3 | Restore executed into a clean environment, RPO measured | Restore drill record. **Part XV criterion 12** |
| 4 | A rotated secret propagates to a running pod without a restart | Run record |
| 5 | A PR opens a preview environment; closing destroys it | Two records |
| 6 | Cross-tenant read returns zero rows with RLS active; the attempt is recorded | Isolation suite |
| 7 | In `t-bpo`: zero rows cross-organisation for a single-organisation user; exactly two organisations for the two-organisation supervisor | Isolation suite. **Criterion 6** |
| 8 | A connection with no tenancy context is rejected | Test output |
| 9 | Transaction-mode pooling leaks no context between sequential requests on one connection | Test output |
| 10 | A table added without a generated test fails the build with a message naming it | CI log |
| 11 | Integration tests green against the real dependency set including ClickHouse | G5 artefact |

**Risks.** S05 is the most expensive thing in the build to get wrong and it is one agent's work — hence `HUMAN-REVIEW-GUIDE.md` §9's one-day external review of tenancy, RLS, the realm strategy and the authorisation model before P04 clears; book it during P02. Pressure to add a second agent to S05 is forbidden by name; the lever is finishing S04 sooner. ClickHouse runs single-node, so the replica is a **dated obligation against Pilot Entry** and the SLO is not softened to fit it. If the SRE is not in post, that is a STOP conversation at this gate.

**P03 blocked without.** Real Postgres with the pooler asserted; JetStream; the tenancy context and migration helper through which every later table is created; the isolation generator; the `t-bpo` fixture; the scope levels defined **as data** so S07's roles bind to them rather than inventing a parallel model.

---

### P03 — Events, identity and configuration

**S06, S07, S08 · 15 weeks · `W2` (3) · lead `coder-platform` · normal gate**

**Objective.** A state change and its event become atomic, every consumer idempotent, the RLS predicate gains an authenticated principal, and the two registries every later packet writes to exist: the versioned configuration registry that makes "configuration over code" literally true, and the tamper-evident audit log whose blocking/spooling split reconciles fail-closed auditing with the rule that a customer can always reach a human.

**Entry.** P02 approved. Tenancy context, migration helper, isolation generator and `t-bpo` fixture merged. JetStream serving. The external tenancy and authorisation review complete or booked before P04's gate.

| Agent | Sprint | Scope | Branch | Single-owner |
|---|---|---|---|---|
| `coder-platform` | S06 | The outbox library (TS + Python) with per-aggregate ordering, poison handling, dead-letter; the envelope builder populating the six context extensions **automatically**, never from the caller; the idempotent-consumer library on event `id`; the `EventBus` port | `pkt/P03/platform/S06` | Yes |
| `coder-platform` | S07 | `svc-identity` fronting Keycloak on the **hybrid realm strategy**; `packages/auth`; cached introspection; API keys; the permission model bound to S05's scope levels; break-glass and impersonation as blocking-class operations; SSO and SCIM | `pkt/P03/platform/S07` | Yes |
| `coder-platform` | S08 | `svc-config` (versioned definitions, draft/publish, effective-dating, diff, rollback, cached reads) and `svc-audit` (hash-chained append-only store, the two classes, durable spool with replay, legal hold, signed export) | `pkt/P03/platform/S08` | Yes |
| `coder-infra` | S06–S08 | Stream, retention and consumer topology from the §0.7 domain list; publisher worker with its own SLO and lag alert; the bounded replay tool; Keycloak HA with a **rehearsed restore**; a realm-count alert below 200; config cache over JetStream KV with measured propagation; audit spool storage; three load harnesses | `pkt/P03/infra/S08` | Yes within slice |

**Bench.** `coder-platform` → 7 inside S07; `coder-infra` → 6. `coder-channels` → 13, then 12. `coder-frontend` → 11, 15. `coder-workcase` → 16, now buildable against S08's business-hours calendar. `coder-ai` → **20 first**: a 0× multiplier activity with a two-to-three week turnaround that P10 needs.

**Contracts.** `svc-identity` — tenant provisioning, organisation creation, user create/patch/deactivate, `/v1/me`, API-key issue and revoke, introspection, role read and define, per-tenant IdP configuration, SCIM Users and Groups. `svc-config` — namespace read, version list, draft create, publish, rollback, queue **definitions**, skill definitions, business-hours resolution, vertical-pack install. `svc-audit` — class-declaring event write, filtered query, signed export, legal-hold place and release, chain verification over a range. **Gap flagged twice:** §0.7 lists `identity` and `config` as canonical domains but publishes **no types for either**, and both sprints need them; per §17.7.5 item 9 the types are registered under the four-segment rule with an **ADR proposal against §0.7 in the same pull request**, both reported as open ADRs. Third gap: the outbox library has no canonical §0.12 package name — same treatment.

**Data.** Outbox: `outbox_event` and a consumer dedup table, both time-partitioned and generator-covered, retention short and **independent of the domain data they describe**. `svc-identity`: `user`, `team`, `team_membership`, `role`, `permission`, `role_permission`, `user_role`, `api_key`, `idp_connection`, `scim_sync_state` — users carry an organisation **association set**, not one organisation, because a BPO supervisor spans end-clients; `api_key` stores **only a hash**, destroyed on revocation with the destruction audited; Keycloak's schema is **never queried**. `svc-config`: namespace, definition, version, publication, business-hours calendar, holiday, queue and skill definitions, custom fields, dispositions, statuses, vertical packs and installations — **versioned rows, never mutated in place**, consumers pinning a version, with a CI check failing if `svc-routing`'s migrations ever contain a queue-definition table. `svc-audit`: `audit_event` (time-partitioned, hash-chain columns), `audit_spool`, `legal_hold`, `audit_export` — append-only proven by a test attempting an update **and** a delete.

**Gates.** G1, G2, G3, G4, G5, **G6 (non-waivable)**, G7, G9 (introspection p95 < 50 ms; config read p95 < 30 ms; audit write p95 < 100 ms), G10, G11, G12.

**Audit focus.** `auditor-security`: the **blocking class genuinely refusing** when audit is unavailable and the **spooling class genuinely proceeding**, by injection not inspection; a supervisor unable to grant themselves a permission; the actor always a resolved principal; the **hybrid** realm strategy implemented and not realm-per-tenant (Part XVI P03 contradicts §0.3 and Part 0 wins, §17.7.5 item 1); the spool's chain surviving a mid-flight kill. `auditor-quality`: no event emittable outside the outbox — searched for, not asserted; rollback publishing nothing and a duplicate producing one effect; the envelope builder populating all six extensions so a caller **cannot** get them wrong; the queue-definition CI check failing when it should.

**The demo.**

1. `coder-platform` provisions `t-bpo`: tenant, three organisations, three users with organisation sets of one, two and all three. The human calls `/v1/me` as each and confirms **exactly** the expected set, three times.
2. A standard tenant authenticates through the shared realm. An SSO-requiring tenant is configured, receives a **dedicated realm**, and authenticates. The human confirms both work and that the standard tenant did **not** get a realm.
3. The introspection load report is read: p95 under 50 ms. `coder-infra` restarts Keycloak under load; the human watches cached introspection continue to serve, then recover.
4. An API key is issued and shown once, then revoked. The human calls with it a second later → refused, then reads the audit record of the **key destruction**.
5. A queue definition is published. The human watches a consumer observe it within five seconds, then confirms a version-pinned consumer still sees the previous definition. A rollback restores the prior definition exactly; both operations appear in audit with author, timestamp and diff.
6. `coder-infra` takes `svc-audit` offline. The human attempts a **role grant** → refused with a clear message. The human triggers a **message-delivery record** → it spools and the operation proceeds. Audit returns; the spool replays; chain verification over the range → valid.
7. `coder-infra` corrupts one audit record in storage. Verification runs again → the corruption is **detected and located**.
8. `coder-platform` attempts an `UPDATE` then a `DELETE` on an `audit_event` row. The database refuses both.
9. A failure is injected after a domain write and before commit → **nothing** on the stream. The same write commits → the event appears.
10. The publisher is crashed after send and before acknowledgement. The human watches redelivery, then counts the consumer's effect: **one**.
11. A one-hour window is replayed to a single consumer; other consumers observe no duplicates.
12. A three-segment type is registered → the linter rejects it at build time. A runtime event with a missing extension → the validator rejects it **at publish, not at consume**.

**Acceptance.**

| # | Criterion | Evidence |
|---|---|---|
| 1 | `t-bpo` provisioned with three organisations and three users of differing sets; each `/v1/me` exact | API transcript |
| 2 | A tenant-A token cannot introspect to tenant B; the attempt is recorded | Negative test |
| 3 | Introspection p95 < 50 ms; config read p95 < 30 ms; audit write p95 < 100 ms | Three load reports |
| 4 | An SSO-requiring tenant gets a dedicated realm, a standard tenant does not, both authenticate | Run record plus realm count |
| 5 | Key revocation takes effect within one second and the destruction is audited | Run record |
| 6 | Publish visible within 5 s; prior version resolvable; pinned consumers unaffected; rollback exact; both audited | Integration output |
| 7 | With audit unavailable, a role change is refused and a delivery record spools then replays with an intact chain | Injection record |
| 8 | Update and delete on `audit_event` both fail at the database; verification detects a corrupted record | Two outputs |
| 9 | Failure before commit publishes nothing; publisher crash yields redelivery with one idempotent effect | Two injection records |
| 10 | A one-hour replay reaches one consumer without others seeing duplicates | Run record |
| 11 | A §0.7-violating type is rejected at build time and a missing-extension event at publish time | Two logs |

**Risks.** Fifteen weeks is the longest narrow stretch with six agents benched; the bench queue is the mitigation, and item 20 removes a 0× multiplier from P10's critical path. S07 writes blocking-class records before `svc-audit` exists — deliberate: a hash-chained local spool, with S08 wiring the real path and `auditor-security` verifying the spool is chained rather than merely buffered. S08's six pod-weeks cover two services, two stores and two SLOs; a miss extends the sprint and is never partially accepted. Both open §0.7 ADR proposals must resolve before P04's hard stop clears.

**P04 blocked without.** Introspection for edge authentication; `svc-config` as the gateway's xDS policy source; the audit tap; the outbox through which every later event is emitted; the envelope `job-ingest` consumes; the permission model every service boundary authorises against.

---

### P04 — The gateway and the analytics spine · **HARD STOP (Stage 0)**

**S09, S10 · 5 weeks · `W2` · lead `coder-platform`**

**Objective.** A single policy-driven edge stands in front of everything, with tenant resolution and introspection performed once and the WebSocket upgrade path isolated as a separately classed, separately alerted listener; and the measurement spine exists before there is anything to measure, because history cannot be recreated, the event contract shape is decided by the analytics grain, and the certified pre-AI baseline has an eight-week lead time. This closes Stage 0, and its hard stop is **the most expensive gate in the build to get wrong**: a tenancy or authorisation defect found at P12 means re-testing every table and endpoint built in between.

**Entry.** P03 approved. Both §0.7 ADR proposals resolved. The external tenancy, RLS, realm-strategy and authorisation review **complete**, findings closed or on the register. Introspection, config policy source and audit tap live.

| Agent | Sprint | Scope | Branch | Single-owner |
|---|---|---|---|---|
| `coder-platform` | S09 | Envoy data plane with a Node **xDS control plane** rendering routing, rate-limit and WAF policy from `svc-config` with **no gateway redeploy**; cached introspection; tenant and organisation-set resolution as trusted internal headers; per-tenant and per-route limits; the audit tap; dedicated listeners with independent headroom for the upgrade and offer paths; the standard error envelope; edge validation generated from contracts | `pkt/P04/platform/S09` | Yes |
| `coder-infra` | S10 | `job-ingest` (idempotent on event `id`, schema evolution, late-arrival re-aggregation to 24 h, an **audited restatement path beyond 24 h**, R2/S3 archival); `svc-analytics` registry-only with its first ten metric definitions; the **OLTP↔ClickHouse reconciliation harness** nightly; the historical baseline-import path | `pkt/P04/infra/S10` | Yes |

**Bench.** `coder-infra` draws 8, 9, 10 inside S10. `coder-frontend` → 11, 15. `coder-channels` → 13, 14. `coder-workcase` → 16. `coder-ai` → 20, 18, 19. **At a hard stop the bench does not empty into the packet**: idle agent time is cheap, a wrong approval here propagates through twelve packets.

**Contracts.** `api-gateway` exposes **no domain API** — an operational contract only: route registration, policy schema, the **trusted-header contract** downstream services rely on, health, an effective-route-table read for operator diagnosis, and a diagnostic policy resync (the normal path is push). `svc-analytics`/`job-ingest`: metric list, register/version, metric query with dimensions, filters and range, ingest health, restatement request for a closed period, historical baseline import. Events: `akili.analytics.restatement.published`, `akili.analytics.backfill.completed` — canonical, no new domain.

**Data.** The gateway owns **nothing** and is stateless; rate-limit counters live in Valkey under tenant-scoped keys, an isolation surface tested as one. ClickHouse: raw landing tables per domain partitioned by date and ordered for the dominant query shapes; slowly-changing dimension tables for taxonomy, queue and organisation so a later rename does not alter last quarter's figures; aggregates for the first ten metrics. **ClickHouse has no RLS** — both keys are part of every sort key and every query predicate, enforced by a **mandatory query builder** and asserted by test (§18.4.3). Postgres: `usage_record` conventions reserved and time-partitioned for P12's Resolution Ledger. Raw events archive to R2 under per-cell keys; PII is masked at ingestion where the retention class requires.

**Gates.** G1, G2, G3, G4, G5, **G6 (non-waivable, extended to the warehouse and Valkey key shapes)**, G7, G9 (gateway overhead p95 < 120 ms; event→queryable p95 < 6 s), G10, G11, G12. **Hard-stop additions:** an open-waiver sweep since the last hard stop, and a debt reckoning in which every item whose repayment packet has passed is repaid or escalated.

**Audit focus.** `auditor-security`: a client **unable to spoof** `tenant_id` — the trusted-header contract is trusted only because the edge strips those headers from client input, which needs its own test; the §18.4.5 sweep running **through the gateway and with it bypassed**, because §0.13.6 requires authz at the service boundary and not only at the edge; the audit tap recording principal and route and **not the body**; cross-tenant warehouse aggregation impossible rather than merely unusual. `auditor-quality`: a policy change taking effect **with no redeploy**, measured — the stated reason Envoy was chosen over Kong, and if it fails the choice is void; the data plane surviving control-plane loss on the last good configuration; a 23-hour late arrival re-aggregating and a 25-hour one requiring a restatement; the harness detecting a **deliberately introduced** variance rather than only reporting zero.

**The demo.**

1. A rate limit is published in `svc-config`. The human watches it take effect at the edge within the propagation budget with **no gateway restart**, and reads the measured time.
2. A request carrying `x-tenant-id` for another tenant is sent. The human reads the trace and confirms the header was **stripped** and the introspected value used.
3. `coder-infra` saturates the general listener to its limit; the human watches WebSocket upgrade latency stay inside its own SLO. The xDS control plane is then killed; the data plane keeps serving the last good configuration.
4. An unauthenticated call to a protected route → the standard error envelope with **no internal detail**.
5. `auditor-security` runs the negative-authorisation sweep twice — through the gateway, then bypassing it. Both green on screen.
6. The gateway overhead load report is read: p95 under 120 ms, asserted as a test rather than observed.
7. 100,000 synthetic events are published. The human watches event→queryable p95 stay under 6 s and reads the final count: **zero loss, zero duplication**. One event is deliberately re-delivered; the human counts rows: one.
8. A late arrival at 23 hours → re-aggregated. At 25 hours → **refused and routed to the audited restatement path**; the human reads the restatement record.
9. A 0.1% divergence is seeded and the nightly reconciliation runs. The human reads the **variance report naming the affected metric**, then reruns after correction and reads zero.
10. A ClickHouse query with no tenancy predicate → rejected at the query builder, on screen.
11. The synthetic 12-month historical import runs; the human reads the certifiable baseline summary.
12. **Stage 0 close-out.** `gatekeeper` walks the SLO rule table with the human: every Stage 0 service instrumented, **no rule left firing "no data"**, every alert routed. Then the open-waiver sweep and the debt register, item by item.

**Acceptance.**

| # | Criterion | Evidence |
|---|---|---|
| 1 | A config-published rate limit is enforced within the propagation budget with no gateway restart | Timed record |
| 2 | A client-supplied `x-tenant-id` is stripped and the resolved value used | Trace plus test |
| 3 | Saturating the general listener does not push upgrade latency past its own SLO | Two-listener load report |
| 4 | Gateway overhead p95 < 120 ms | Load report |
| 5 | An unauthenticated call returns the standard envelope with no internal detail | API transcript |
| 6 | The negative-authz sweep is green through the gateway **and** bypassing it | Two artefacts |
| 7 | 100,000 events all queryable, p95 < 6 s, zero loss, zero duplication; a deliberate duplicate yields one row | Ingest report |
| 8 | A seeded 0.1% divergence is detected and reported by the nightly job | Variance report. **Criterion 9 mechanism proven** |
| 9 | A cross-tenant warehouse query is rejected at the query builder | Test output. **Criterion 6 beyond Postgres** |
| 10 | A synthetic 12-month import produces a certifiable baseline summary | Import record |
| 11 | Every Stage 0 service has a live SLO rule and alert; none reports "no data" | Rule table plus dashboard. **Criterion 11 mechanism proven** |

**Risks.** Softening the hard stop because the build feels behind is forbidden: it costs three times as much at P15. If xDS policy rendering does not avoid a redeploy, the correct outcome is `STOP_AND_REPLAN` on the edge design, not a documented workaround. Deferring analytics as "not customer-visible" is forbidden by §16.2 S9 — the reconciliation requirement is absolute and the baseline freeze has an eight-week lead time. ClickHouse's single node is reviewed here against its dated replica obligation, and softening the SLO to fit the node is prohibited.

**P05 blocked without.** The edge through which every app and external caller enters; tenant and organisation-set resolution as trusted headers; the isolated upgrade path P06's transport depends on; the ingestion path into which P05's six events must land within 6 s; the metric registry P08's wallboard reads.

---

### P05 — Customer and conversation

**S11, S12 · 5 weeks · `W2` (3) · lead `coder-channels` · normal gate**

**Objective.** The platform owns the customer record and the message system of record: identity resolution with the organisation predicate in **every** match rule, a merge fully reversible under crash injection, a consent record with mechanism and evidence, and a conversation and message model with a guarded state machine that a connector, a human agent, an AI agent and an analytics projection all read the same way.

**Entry.** P04 approved with hard-stop evidence complete. The edge resolving tenant and organisation set. Config available for custom fields, consent types and channel definitions. Audit live. `job-ingest` consuming, so the six events are provably queryable.

| Agent | Sprint | Scope | Branch | Single-owner |
|---|---|---|---|---|
| `coder-workcase` | S11 | `svc-customer`: identity resolution (exact contact-point match, then scored candidates behind a **human confirmation gate**), a non-destructive reversible merge/unmerge engine, the consent record store, preferences, segment evaluator, risk indicators, a federation adapter port with a hard 800 ms timeout and a cached fallback carrying a staleness marker | `pkt/P05/workcase/S11` | Yes |
| `coder-channels` | S12 | `svc-conversation`: the canonical conversation and message model, the guarded state machine, participants covering human agent, AI agent, customer and system, the session model, receipts, attachment references, Postgres FTS with `packages/search` conventions so the V1 Typesense swap stays contained | `pkt/P05/channels/S12` | Yes |
| `coder-infra` | S11/S12 | ClickHouse landing and dimension tables for the `customer` and `conversation` domains; the six events wired through `job-ingest`; reconciliation extended to the first conversation metrics; two load profiles | `pkt/P05/infra/S12` | Yes within slice |

**Bench.** `coder-platform` → 7 (extend the sweep over new endpoints), 5. `coder-frontend` → 11, 15. `coder-ai` → 20, 18, 19.

**Contracts.** `svc-customer` — create, profile read, resolve-to-customer-or-scored-candidates, add/verify contact point, merge, reverse a merge, consent read, consent record with mechanism and evidence, federated profile read with timeout and cache semantics **declared in the response**, cross-domain timeline from projections. `svc-conversation` — open a conversation for a customer or an unresolved contact point, read with participants, state and session history, idempotent message append, paged history with redaction state applied, participant add/remove, guarded state transition, receipt recording, search by customer, channel, state, queue and time. Events: `akili.customer.profile.merged`, `akili.customer.consent.changed`, `akili.conversation.conversation.created`, `akili.conversation.message.received`, `akili.conversation.message.sent`, `akili.conversation.conversation.closed` — all through the outbox. `akili.conversation.ticket_decision.recorded` is **registered and reserved** for P10's rules engine, which emits it including when it decides no ticket is needed. There is **no `message` domain**.

**Data.** `svc-customer`: `customer` scoped to `(tenant_id, organization_id)`, `contact_point` with verification state, `customer_identity_link`, `consent_record`, `customer_preference`, `customer_segment_membership`, `risk_indicator`, `merge_operation` with a full pre-merge snapshot, `federation_cache`. **One human contacting two end-clients of the same BPO is two customer records, deliberately** (§0.15 R1). `customer_identity_link` is opt-in, consent-gated, separately permissioned, **off by default and never inferred**. `consent_record` carries permission, grant/withdrawal, mechanism, evidence reference, timestamp and the jurisdiction at capture. PII classification per attribute; retention classes per **field group**, not per row. `svc-conversation`: `conversation`, `message` (**time-partitioned**), `conversation_participant`, `conversation_session`, `message_receipt`, `attachment_ref`, with idempotency keys on inbound writes so a connector retry cannot duplicate. Message content is the platform's highest-value PII with a retention class **distinct from** conversation metadata; attachment prefixes carry the tenancy discriminator and are tested as an isolation surface.

**Gates.** G1, G2, G3 (**100% branch coverage of conversation state-machine transitions**), G4, G5, **G6 (non-waivable; the cross-organisation case is the primary customer risk)**, G7, G9 (profile read p95 < 250 ms with federation deliberately slow; conversation write p95 < 150 ms, read p95 < 200 ms), G10, G11, G12.

**Audit focus.** `auditor-security`: the cross-organisation probe returning **404, not 403** — for customers a 403 confirms that a person is a customer of another end-client; P3 fields masked by default with reveal a blocking-class audited operation **refused when audit is unavailable**; the consent record staying a record and not acquiring interpreting policy, which is `svc-compliance`'s (§0.5 — ambiguity here is a compliance defect, with POPIA exposure reaching R10m). `auditor-quality`: the **organisation predicate in every resolution query**, by static check as well as test; merge/unmerge restoring bit-for-bit with crash injection leaving no hybrid state; probabilistic matching a deterministic scoring function with a human gate, **not** a model call; §0.14's conversation/session/interaction distinctions holding, since conflating them corrupts every downstream metric.

**The demo.**

1. The **same phone number** is registered as a contact point in two `t-bpo` organisations. The human sees two customer records, then queries each from the other's context → **404 both ways**, not 403.
2. Two records inside one organisation are merged. The human reads survivor selection and the pre-merge snapshot, reverses the merge, and runs the diff → **zero**.
3. The process is killed at an injected point mid-merge. The human inspects the state: pre-merge or post-merge, **never hybrid**.
4. Federation is stubbed to 5 seconds. The profile read returns inside 250 ms with an **"as of" staleness marker** in the response body.
5. `svc-audit` is stopped. A masked P3 reveal is attempted → **refused**.
6. A conversation is opened for an **unresolved contact point** — a valid state — then linked to a customer afterwards. The human watches both steps.
7. The same message is appended twice with one idempotency key. The human counts: **one row, one event**.
8. An illegal state transition is attempted → rejected with a contract-conformant error, no stack trace, no internal detail.
9. A 200-message conversation is read; the human reads p95 under 200 ms and write p95 under 150 ms on the load report.
10. The six events are shown **queryable in ClickHouse within 6 seconds** of emission. Message rows land in the correct monthly partition; an old partition is dropped for one tenant and the human confirms others unaffected.
11. `auditor-security` runs the extended negative-authz sweep over both services' new endpoints, green on screen.

**Acceptance.**

| # | Criterion | Evidence |
|---|---|---|
| 1 | One phone number in two `t-bpo` organisations produces two customers, neither visible from the other, 404 rather than 403 | Test output. **Criterion 6** |
| 2 | Merge then reverse diffs to zero | Diff output |
| 3 | Process killed mid-merge leaves pre- or post-merge state, never hybrid | Injection record |
| 4 | With federation at 5 s, profile read returns inside 250 ms with a staleness marker | Load report plus body |
| 5 | A masked P3 reveal is refused when audit is unavailable | Injection record |
| 6 | The same message appended twice with one key yields one row and one event | Test output |
| 7 | Illegal transitions rejected contract-conformantly; transition branch coverage 100% | G3 artefact |
| 8 | Conversation write p95 < 150 ms, read p95 < 200 ms at the §18.9 profile | Load report |
| 9 | Six events queryable within 6 s; rows in the correct partition; a partition drop affects no other tenant | Ingest and partition evidence |
| 10 | Consent is answerable without calling `svc-compliance`, every record carrying mechanism and evidence | API transcript |

**Risks.** §0.15 R1 is counter-intuitive and an agent may "improve" matching by dropping the organisation predicate — it is a static check as well as a test and `auditor-quality`'s first inspection, because dropping it is a data-isolation breach, not a matching improvement. `svc-search` must not be invented: there is none in Part 0, and `packages/search` — in §0.3 but absent from §0.12 (§17.7.5 item 8) — arrives in S58, so S12 applies its **conventions** without the package existing and the gap is recorded. Real CRM federation is deliberately absent: one stub adapter and a contract, tracked on the debt register.

**P06 blocked without.** The conversation reference that becomes the work item's `source_ref`; customer segment and VIP flags for routing context; the resolution path an inbound message triggers; the message write path P07's connectors write to and nowhere else.

---

### P06 — Work items, routing, and an agent who can handle one

**S13, S14, S15 · 18 weeks · `W2` (4) · lead `coder-workcase` · normal gate**

**Objective.** The abstraction that makes "add a channel without redesigning the core" true exists and is proven: `svc-routing` knows only work items, the router has real capacity from a presence service whose agent-state timeline is contiguous with no gaps and no overlaps, offers arrive over a real multiplexed transport on a separately classed subscription, and an agent logs into a real desktop, goes available, receives a real offer, accepts, works and dispositions it. **AI cannot be built until there is somewhere to hand over to**, and this is that place.

**Entry.** P05 approved. Conversation available as `source_ref`. Queue and skill definitions published and readable as a cached projection. The isolated WebSocket listener live with reserved headroom. Fake presence and offer ports available in `packages/testing`.

| Agent | Sprint | Scope | Branch | Single-owner |
|---|---|---|---|---|
| `coder-workcase` | S13 | `svc-routing`: the work item exactly per §0.8 with every `type` and `concurrency_cost`; **deterministic priority computation with recorded inputs**; the engine restricted to the **MVP predicate set of queue, skill, language, priority and overflow and nothing else**; runtime state in Valkey with Postgres as durable record; the offer state machine; overflow, failover, callback; the read-only cached projection of definitions | `pkt/P06/workcase/S13` | Yes |
| `coder-workcase` | S14 | `svc-presence`: agent state machine, reason codes from config, capacity consuming `concurrency_cost`, per-channel limits, occupancy, and the **contiguous append-only timeline enforced in the write path** rather than repaired by a job. `svc-realtime`: Valkey subscription registry, multiplexed protocol, backpressure, resume-after-reconnect losing nothing, and the separately classed, separately alerted **offer-delivery subscription** | `pkt/P06/workcase/S14` | Yes |
| `coder-frontend` | S15 | `apps/web-agent` on the §0.3 stack; `packages/ui` as the owned component layer whose tokens and primitives every later app reuses; the real-time client with reconnection, resume and the degradation ladder's first rungs; the Environment Readiness Check route | `pkt/P06/frontend/S15` | Yes |
| `coder-platform` | S15 | The BFF read-aggregation contract: one screen-pop payload assembling work item, customer header and conversation summary so the desktop makes **one** call, not four, on the critical pop path. Thin by design — GraphQL is rejected by §0.4 | `pkt/P06/platform/S15` | Yes within slice |
| `coder-infra` | S13–S15 | Valkey AOF for durable obligation state; offer traffic pinned to the dedicated listener with reserved, separately alerted headroom; sticky-session-free deployment; RUM so the §0.11 app SLOs are measured not asserted; the feature-flag client; the headless-Chrome fleet and three load profiles | `pkt/P06/infra/S14` | Yes within slice |

**Bench.** `coder-frontend` draws 11 inside S15 and 15 as its harness. `coder-channels` → 13, 14, then envelope design notes on a bench branch touching no packet file. `coder-ai` → 20, 18, 19.

**Contracts.** `svc-routing` — create and enqueue any type, read with state, queue, priority and the decision trail, cancel with reason, requeue with reason and priority recomputation, offer accept, offer reject with reason, queue runtime state, queue pull with anti-cherry-picking, callback creation, and **`/explain`** returning the full priority and routing explanation for one item. `svc-presence` — set state with reason code, current state and occupancy, eligible-and-available agents for a queue and skill set, contiguous timeline for a period, per-channel limits from config. `svc-realtime` — a short-lived subscription token scoped to tenant, organisation and subscription classes; the multiplexed stream; health with per-class delivery latency and backpressure. Plus the BFF screen-pop payload. Events: `akili.routing.work_item.enqueued`, `akili.routing.work_item.assigned`, `akili.routing.work_item.rejected`, `akili.routing.queue.overflowed`, `akili.routing.coverage.unavailable`, `akili.agent.state.changed`, `akili.agent.capacity.exhausted`. `routing.coverage.unavailable` fires when a required skill or language has no scheduled coverage; without it a T4-language contact routes into a queue nobody staffs and simply waits. Two shapes are **fixed here so P12 cannot renegotiate them**: `required_language` on the work item, and `routing_context` carrying the AI summary and compliance flags.

**Data.** `svc-routing`: `work_item` (**time-partitioned**, every §0.8 field — type, `source_ref`, customer, channel, queue, priority, required skills and language, SLA policy reference, state, concurrency cost, routing context, five timestamps); `routing_decision` (**time-partitioned** — inputs, rule matched, candidate set, outcome), which exists because an unexplainable assignment is a support incident and `/explain` must reconstruct one made 24 hours earlier; `queue_runtime_state`; `offer`; `callback_request`; `overflow_event`. **No queue-definition table** — P03's CI check enforces it. `svc-presence`: `agent_state` and adherence-precursor interval rows (**both time-partitioned**), `agent_capability` projected from config and identity, `channel_concurrency_limit`, `presence_session`. The **contiguity invariant** — intervals abut exactly, never overlap — is enforced by exclusion constraint **plus** application logic in the write path; WFM adherence in Part Two is built on it and cannot be repaired later. `svc-realtime` owns **no durable table**. `web-agent` owns no data; drafts persist to browser storage under a **tenancy-scoped key** and clear on logout.

**Gates.** G1, G2, G3 (**100% of `work_item` and offer transitions; contiguity as a property test over generated sequences**), G4, G5, **G6 (non-waivable; includes the realtime subscription probe and Valkey key shapes)**, G7, G9 (enqueue→offer p95 < 1 s; offer delivery p95 < 150 ms with general traffic saturated; event→client p95 < 300 ms; bandwidth < 12 kbps per agent; payload ≤ 450 KB; screen-pop p95 < 1.0 s), G10, G11, G12. Axe gates at **zero critical findings**.

**Audit focus.** `auditor-security`: a BPO agent unable to enumerate another organisation's queues, with cross-organisation access returning 404; subscription tokens short-lived, class-scoped and not reusable across tenants, verified by an **active cross-tenant probe**; origin checks, message size limits and per-connection rate limits; OIDC code flow with PKCE, CSP with no inline script, no PII beyond the working set; the UI hiding an action **never** being the control — the API refuses it too. `auditor-quality`: the engine **not becoming a rules language**, this being the sprint where that happens and extension requiring an ADR; priority computed from recorded inputs, never taken raw; `/explain` reconstructing a day-old assignment; the 60-second invariant asserted **under starvation**; contiguity holding under concurrent changes and clock skew; Valkey loss stranding no item and duplicating no assignment; degradation rungs named and visible rather than a generic error.

**The demo.**

1. Work items of **all fourteen §0.8 types** are created. The human reads `routing_decision` rows and confirms each routed or overflowed **with a recorded decision** — none silently pending.
2. A USSD work item is created; the human confirms `concurrency_cost` 1.0 and that its holder receives **no second offer**.
3. The starvation scenario runs. The human watches the counter and confirms **no item exceeds 60 seconds** without an overflow event.
4. `/explain` is called on an item assigned the previous day; the human reads the priority inputs, the rule matched and the candidate set.
5. Valkey is killed and restarted. Every pending item is recoverable and **no assignment is duplicated**.
6. A synthetic agent runs 500 state changes over a simulated day. The human reads the timeline report: **zero gaps, zero overlaps**.
7. Two agents in **different `t-bpo` organisations** log into `web-agent`. Each sees only their own queues and work items; the human checks both screens side by side.
8. Agent one sets available with a reason code; a skill-and-language-routed item is enqueued. The human watches the offer toast appear, reads delivery latency **under 150 ms while general traffic is held at saturation**, then watches accept, work, disposition, and capacity released exactly on wrap completion.
9. Agent one rejects the next offer; the human watches it re-offer to agent two.
10. Agent one is force-disconnected mid-offer. The human watches the degradation banner appear with its **named rung**, then reconnection, and confirms the offer is present and **not double-delivered**.
11. The Environment Readiness Check route reports browser, RAM, resolution, audio devices and network quality against Part VIII §8.2.
12. The CI report shows payload ≤ 450 KB, screen-pop p95 < 1.0 s, axe **zero critical**, and RUM reporting real screen-pop times.

**Acceptance.**

| # | Criterion | Evidence |
|---|---|---|
| 1 | All fourteen §0.8 types create; each routes or overflows with a recorded decision | Decision-trail export |
| 2 | A USSD item consumes a full capacity unit and blocks a second offer | Test output |
| 3 | Under starvation no item exceeds 60 s without an overflow event | Load report |
| 4 | `/explain` reconstructs the priority inputs for an item assigned 24 h earlier | API transcript |
| 5 | Valkey killed and restarted: every pending item recoverable, no duplicate assignment | Chaos record |
| 6 | 500 state changes over a simulated day yield a timeline with zero gaps and zero overlaps | Property test plus timeline |
| 7 | An agent at capacity gets no further offers; capacity releases exactly on wrap completion | Test output |
| 8 | Offer delivery p95 < 150 ms with general traffic saturated; enqueue→offer p95 < 1 s | Two load reports |
| 9 | Force-disconnect mid-offer: on reconnect the offer is present and not double-delivered | Chaos record |
| 10 | Two agents in different `t-bpo` organisations see only their own queues and items | Test output. **Criterion 6** |
| 11 | Payload ≤ 450 KB; screen-pop p95 < 1.0 s; heap and bandwidth in budget; axe zero critical | CI report |
| 12 | A cross-tenant subscription attempt is refused and recorded | Probe output |

**Risks.** Eighteen weeks at width 2 invites constant pressure to widen; S13→S14 is one agent's coherent chain by roster and design, and the available lever — `coder-frontend` on `packages/ui` against the fake ports — is already assigned. The engine becoming a tenant-authored DSL is the classic failure: configuration over code means tenant-authored **predicates**, the MVP set is fixed, extension requires an ADR. Contiguity as a nightly repair job is forbidden; a violation is a P1 because adherence data becomes unusable. A 99.99% router delivering through a 99.9% transport is bounded at 99.9%, which is why the offer subscription is separately deployed, alerted, headroom-reserved and measured under saturation.

**P07 blocked without.** Work-item creation on inbound, which `gw-channel` calls; the offer and capacity model the composer respects; the real-time client and `packages/ui`, which P07's widget states and P08's workspace extend; the degradation ladder's first rungs.

---

### P07 — Channels: chat, widget, WhatsApp

**S16, S17, S18 · 12 weeks · `W2` (3) · lead `coder-channels` · normal gate**

**Objective.** The platform **owns the channel layer** — the single biggest divergence from the closest observable competitor. Every digital channel normalises to one canonical envelope; the Connector SDK is proven by the connector with no external dependency, so a Meta delay cannot block the phase; the widget loads on a 3G connection, conflicts with no host page and loses no message across a reconnect; and WhatsApp — the channel the commercial wedge is priced on — is a connector that required **no special case in `gw-channel`**.

**Entry.** P06 approved. Conversation and message write path live. Work-item creation on inbound available. Channel definitions publishable. Provider credentials in the secret store. A verified WABA and live BSP account — **the item most likely to be late**; if late, S18 slips and the web chat connector carries the phase, the designed mitigation rather than an improvisation.

| Agent | Sprint | Scope | Branch | Single-owner |
|---|---|---|---|---|
| `coder-channels` | S16 | `gw-channel`: envelope normalisation both directions; inbound ingest with acknowledgement and **durable buffering**; outbound dispatch with retry to 24 h and dead-lettering; provider-reference correlation; per-provider rate-limit and window handling; attachment handling with a virus-scanning hook; and the **policy guard layer enforced in `gw-channel`, never in a connector** — including the §0.4 hard iGaming guard and the quiet-hour and consent hooks. `packages/connector-sdk`: contract, conformance suite, local harness. The **web chat connector** as reference implementation | `pkt/P07/channels/S16` | Yes |
| `coder-channels` | S18 | The WhatsApp connector on the SDK contract: signature-verified webhook, media re-hosting, sticker/location/contact normalisation, template rendering with parameter validation, window-state tracking, capability declaration. Template registry surfaced through `svc-config` | `pkt/P07/channels/S18` | Yes |
| `coder-frontend` | S17 | **Lent to `coder-channels`, which stays owner of record for `widget-web`.** `apps/widget-web` on vanilla TypeScript plus Preact inside a **Shadow DOM** with its own reset; the sub-2 KB loader; the eleven states; the durable local queue with exactly-once replay; on-demand locales; RTL for Arabic; reduced-motion and screen-reader support; the **reserved AI-disclosure slot** | `pkt/P07/frontend/S17` | No — co-owned |
| `coder-infra` | S16–S18 | Durable inbound buffering so an ack is never given for a message that could be lost; outbound retry on BullMQ over Valkey; per-provider circuit breakers; media re-hosting with retention classes; CDN delivery with immutable hashing and a documented invalidation path; the throttled 3G profile; the §0.5 browser matrix; the ingest load profile | `pkt/P07/infra/S16` | Yes within slice |

**Bench.** `coder-channels` draws 13 inside S16; `coder-frontend` draws 12 inside S17; `coder-infra` draws 14. `coder-workcase` → 16, which P09 needs next. `coder-platform` → 7 extension. `coder-ai` → 20, 18, 19.

**Contracts.** `gw-channel` — register a channel instance, read declared capabilities (attachments, templates, typing, receipts, windows), send outbound subject to policy guards, read dispatch state and provider reference, the signature-verified idempotent webhook path, connector health with provider window state and backlog depth, and **`/v1/policy/preview`** so the composer can show an agent *why* a send is blocked rather than failing at submit. WhatsApp adds template list, template submission for provider approval, and window state per contact point. `widget-web`'s public surface, minimal and separately rate-limited at the edge: session establishment returning a scoped token, config read, idempotent message send keyed by a client id, an SSE stream, pre-signed attachment upload. Events: **gap flagged.** §0.7 has no domain for channel transport facts — message facts belong to `conversation` and are emitted by `svc-conversation`, the system of record. A policy refusal, a dead-lettered dispatch and a window expiry have **no canonical type**; per §17.7.5 item 9 they are registered under the four-segment rule with an ADR proposal in the same pull request. `gw-channel` does **not** reuse a `conversation` type for a transport fact.

**Data.** `gw-channel`: `channel_instance` (tenant, organisation, provider, credentials reference, capability set, status); `inbound_buffer` and `outbound_dispatch` (**both time-partitioned** — attempts, provider references, terminal states); `policy_decision` recording every guard evaluation and outcome, because a refused send must be explainable. **Message bodies are not duplicated here** — `svc-conversation` is the system of record and `gw-channel` holds transport state only, which is "one domain, one owner, one store" applied where it is most often broken. WhatsApp connector: `channel_template` (definition, approval state, language variants, parameter schema) and `channel_window_state` per contact point; media is re-hosted with its own retention class and a media URL is **never** a bearer token. `widget-web` owns no durable table — session identity is a signed short-lived token from `gw-channel`.

**Gates.** G1, G2, G3, G4 (**the conformance suite is itself the contract test for any connector**), G5, **G6 (non-waivable; new tables, object-storage prefixes, Valkey key shapes)**, G7, G9 (ingest→ack p95 < 500 ms; bundle ≤ 60 KB gzip failing the build at 60.1 KB; widget TTI p95 < 1.5 s on throttled 3G), G10, G11, G12.

**Audit focus.** `auditor-security`: webhook signature verification, replay windows and payload limits with rejection cases tested; provider credentials from the secret store and **never** a config row; attachments scanned with content-type enforced and media access authorised rather than URL-guarded; per-channel-instance flood controls; the widget rendering **nothing internal** — no queue names, no agent identity beyond a display name, no internal notes; and **the §0.4 iGaming guard as a compliance control with a test, not a documented intention**. `auditor-quality`: **zero message loss proven under three distinct failure injections**, not one; **no WhatsApp special case in `gw-channel`** — if the connector needed a core change, the SDK is wrong and that is the finding; a connector unable to bypass the central guard, proven by a test attempting exactly that; retry to 24 h reaching a terminal dead-letter with an explanation rather than a silent drop; the offline queue replaying **exactly once and in order on a real mobile browser**; the disclosure slot existing now, because retrofitting a legally mandatory element into a size-budgeted bundle later is how it gets dropped.

**The demo.**

1. The widget is loaded into five host pages built with React, Angular, Vue, Bootstrap and a bare CSS reset. The human inspects each for style bleed and global collisions in both directions → **none**. A change taking the bundle to 60.1 KB gzip is pushed; the build **fails**, on screen.
2. On the throttled 3G profile the human opens the widget and reads TTI under 1.5 s, disables the network, types **three** messages, re-enables, and confirms all three arrive **once each, in order**.
3. The Arabic locale is loaded on iOS Safari; right-to-left rendering is confirmed.
4. An inbound web chat message becomes a conversation, then a work item; an agent in `web-agent` replies; the human sees the reply arrive in the widget.
5. 10,000 inbound messages are pushed during a rolling connector restart. The human reads the `svc-conversation` count: **exactly 10,000, exactly once each**.
6. An outbound send is pointed at a provider returning 500 for a simulated two hours. The human watches the retry schedule, then the terminal dead-letter **with an explanation**, and confirms nothing was silently dropped.
7. An inbound WhatsApp image arrives; the human confirms a **re-hosted, access-controlled** attachment, then tries the raw media URL unauthorised → refused.
8. With the 24-hour window expired, a free-form outbound is attempted → **refused with a policy reason**, the template path offered in the same response. The template then sends successfully.
9. The same webhook is delivered twice. The human counts: **one message**.
10. A gambling-vertical tenant attempts a promotional template. The **central guard in `gw-channel`** refuses with a policy reason; the human reads the audit record. The same send is then attempted from inside the connector, bypassing the guard → also refused.
11. A connector deliberately failing one conformance case is registered → **refused**.
12. The ingest→ack load report is read: p95 under 500 ms.

**Acceptance.**

| # | Criterion | Evidence |
|---|---|---|
| 1 | 10,000 inbound messages during a rolling restart appear exactly once in `svc-conversation` | Count plus record |
| 2 | A provider returning 500 for two hours yields retry then delivery or dead-letter with an explanation | Dispatch trail |
| 3 | A gambling promotional template is refused centrally, audited, and cannot be sent by bypassing the guard from a connector | Two outputs plus audit record |
| 4 | A connector failing one conformance case cannot be registered | Run record |
| 5 | Ingest→ack p95 < 500 ms | Load report |
| 6 | Bundle ≤ 60 KB gzip with the build failing at 60.1 KB; TTI p95 < 1.5 s on throttled 3G | CI reports |
| 7 | Three messages typed offline arrive once, in order, on a real mobile browser | E2E journey |
| 8 | No style or global-scope conflict across five differently-built host pages | Fixture output |
| 9 | Arabic renders right-to-left correctly on iOS Safari | Matrix record |
| 10 | An inbound image becomes a message with a re-hosted access-controlled attachment; a duplicate webhook yields one message; free-form outside the window is refused with the template path offered | Three outputs |
| 11 | "Web chat inbound → work item → agent reply → customer receives" and "WhatsApp inbound → work item → human reply → resolved" both green | Two E2E journeys. **Criterion 2, two of three channels** |
| 12 | `gw-channel` contains no connector-specific branch for WhatsApp | Diff review finding, recorded either way |

**Risks.** WABA verification, display-name approval and template review are **external clocks**; S17 absorbs the agent and web chat carries the phase, and more agents do not shorten a Meta policy review. The roster giving all three sprints to `coder-channels` is stated openly in §3, with `coder-frontend` lent to S17 as the only widening available without splitting a bundle budget across two owners. The compliance hooks call `svc-compliance`, which arrives in P15, so they are **stubbed to permissive-with-audit**, declared and tracked on the debt register with P15 named as repayment. Meeting the 60 KB budget by dropping the disclosure slot is forbidden.

**P08 blocked without.** The canonical envelope and outbound dispatch the composer sends through; the channel-capability contract driving what the composer offers; `/v1/policy/preview` so refusals are explained rather than thrown; the window and template state the WhatsApp composer reads.

---

### P08 — The omnichannel workspace and the admin consoles · **HARD STOP (Stage 1+2a)**

**S19, S20 · 12 weeks · `W2` (5) · lead `coder-frontend`**

**Objective.** The platform becomes **a complete digital contact centre with no AI in it** — independently sellable and operable by the customer rather than by us: an agent works chat and WhatsApp side by side all day with the degradation ladder engaging before any interaction is lost, an administrator configures queues, skills, business hours, dispositions, users and roles through a console with every write versioned and audited, and a supervisor watches a live wallboard. The hard stop exists because the work-item abstraction and the desktop's interaction model become assumptions in every remaining packet, and changing them afterwards is a rewrite, not a refactor.

**Entry.** P07 approved. Shell, `packages/ui` and the real-time client merged. Envelope, outbound dispatch and capability contract live. Config and audit serving. Metric queries and the real-time seed path available, with the documented fallback to a polled read. Presence tiles available.

| Agent | Sprint | Scope | Branch | Single-owner |
|---|---|---|---|---|
| `coder-frontend` | S19 | The `web-agent` workspace: a tab model bounded by concurrency limits; the composer driven by the capability contract with refusals explained through policy preview; customer context pane; conversation history; transfer and consult; wrap and disposition; federated search; saved views; notification centre; and **the full Part VIII degradation ladder with named, visible rungs** | `pkt/P08/frontend/S19` | Yes |
| `coder-frontend` | S20 | `apps/web-admin` and `apps/web-supervisor` on `packages/ui`; the **generic configuration editor driven by `svc-config`'s definition schemas**, so a new namespace later needs no new screen; the real-time tile framework | `pkt/P08/frontend/S20` | Yes |
| `coder-workcase` | S19/S20 | Transfer and consult flows in `svc-routing`; the wallboard subscription class in `svc-realtime` declared **separately from the offer class** so a wallboard flood cannot degrade offer delivery; drill-through reads | `pkt/P08/workcase/S19` | Yes within slice |
| `coder-channels` | S19 | The composer's capability and window surface in `gw-channel`; policy-preview responses shaped for display rather than logs | `pkt/P08/channels/S19` | Yes within slice |
| `coder-platform` | S19/S20 | BFF additions: workspace bootstrap; federated search with per-domain typing and latency budgets; a capped bulk-disposition operation with a mandatory reason; one read-aggregation payload per console, the wallboard's sized so first paint can meet 2.0 s. Saved views and per-agent preferences in `svc-config`'s **user-scoped namespace**, not a new table. The negative-authz sweep extended over every admin operation | `pkt/P08/platform/S20` | Yes within slice |
| `coder-infra` | S19/S20 | RUM assertions on screen-pop, tab switch and composer latency; the continuous synthetic browser probe running accept-and-reply in staging; the headless-Chrome fleet at reference concurrency; CDN for both consoles; the wallboard load profile | `pkt/P08/infra/S19` | Yes within slice |

**Bench.** `coder-frontend` draws 15 inside S19. `coder-ai` → **20 must complete here**: P10 needs a commissioned native-speaker panel with a two-to-three week turnaround. `coder-workcase` → **16 must complete here**: P09 opens with `svc-ticket` and the SLA clock corpus is its entry condition.

**Contracts.** **No new domain endpoints.** Both consoles consume `svc-identity`, `svc-config`, `svc-routing`, `svc-presence` and `svc-analytics` as they stand. BFF additions only: workspace bootstrap, federated search with per-domain typing and budgets, capped bulk disposition with a mandatory reason, one read-aggregation payload per console. Federated search is a **federated query, never a shared index** (§0.3) — and there is no `svc-search`. Events: **none.** Configuration writes emit the `config`-domain events registered in P03 and are audited as blocking class. A frontend packet adding no event type is the correct outcome, and `auditor-quality` should confirm none was added speculatively.

**Data.** **None owned by either application.** Saved views and per-agent UI preferences go through `svc-config`'s user-scoped namespace, keeping configuration in one place rather than creating a preferences table nobody governs. G10 is declared N/A for the frontend slices before the first commit — overridden if the diff contains any migration, ORM schema declaration or `pg_partman` configuration.

**Gates.** G1 (**including the bundle-size assertion**), G2, G3, G4 (consumer side), G5, **G6 (non-waivable; API and realtime paths, with field-level read filtering asserted on the response body rather than the UI)**, G7, G9 (wallboard first paint p95 < 2.0 s; tile update p95 < 1.0 s; page interactive p95 < 2.5 s; heap < 350 MB at 20 open conversations; bandwidth < 12 kbps), G11, G12. Axe at **zero critical**. **Hard-stop additions:** an open-waiver sweep since P04, and a debt reckoning in which every item whose repayment packet has passed is repaid before the stop clears or escalated to a `STOP_AND_REPLAN` conversation.

**Audit focus.** `auditor-security`: field-level read filtering asserted on the **API response body**, not on what the UI renders; masked fields masked by default with reveal a blocking-class audited action refused when audit is unavailable; an agent switching organisations meeting a hard boundary, and **cross-organisation search returning nothing rather than an error confirming existence**; administrative permissions separate from operational ones, with a supervisor unable to edit roles; an organisation-scoped administrator unable to see or edit tenant-level configuration. `auditor-quality`: the configuration editor genuinely **schema-driven**, so a new namespace needs no screen — this is what makes "a new queue never requires a deployment" true on the admin side, and a hand-built screen per namespace is the finding; all six standard states on **every** screen, not just happy paths; each chaos injection engaging a **named** rung and losing no typed draft; heap and bandwidth measured at 20 open conversations rather than estimated; the wallboard's subscription class separate from the offer class in fact and not only in a design note.

**The demo.**

1. **Part XV criterion 1, timed.** An administrator, working only in `web-admin` with no engineer present and no deployment, provisions a tenant, creates an organisation, defines a role and a team, invites a user, creates a queue and a skill, builds a business-hours calendar including **a holiday and a split shift across a timezone**, defines a disposition set and a custom field, and installs a vertical pack. The human watches the clock.
2. A work item is enqueued. The human watches it route **by the queue and skill just created**, within the propagation budget, with no deployment.
3. The configuration change history is opened: diff, author, timestamp. A rollback runs; the prior definition returns exactly. Both operations audited.
4. `svc-audit` is stopped. A configuration write is attempted → **refused with a clear message**, not a silent failure and not a stack trace.
5. An organisation-scoped administrator in `t-bpo` opens the queue list. Another organisation's queues are **absent**, and a direct request for one returns 404.
6. An agent logs into `web-agent` and works **a web chat and a WhatsApp conversation side by side**, then a third and fourth. Capacity is respected and no offer arrives beyond the limit. On WhatsApp the human watches the composer refuse a free-form send outside the window **with the reason shown from policy preview**, then offer the template path.
7. Twenty conversations are opened. The human reads the profiler: **heap under 350 MB, steady-state bandwidth under 12 kbps**.
8. The agent types a draft; the transport is cut for 60 seconds. The human watches the degradation banner name its rung, then restoration, then the **draft sending intact**. Repeated with `svc-customer` slow and with `svc-conversation` unavailable — each engages a different named rung, each loses nothing.
9. A masked field is revealed with a reason; the human reads the audit record. Audit is stopped; the reveal is refused.
10. A federated search runs. Typed results arrive from `svc-conversation` and `svc-customer` inside their per-domain budgets, and **cross-organisation results are absent** rather than errored.
11. A supervisor opens the wallboard. First paint p95 under 2.0 s, tile update p95 under 1.0 s at reference tile count; drill-through to a work item — while `coder-infra` floods the wallboard subscription and the human confirms **offer-delivery latency is unaffected**.
12. The axe scan shows zero critical findings, and the workspace is walked keyboard-only against the documented shortcut map.
13. **Stage 1+2a close-out.** `gatekeeper` and the human walk the hard-stop additions: the open-waiver sweep since P04, the debt register with every repayment packet named, the thinnest pass margin in the packet as a number with its trend, and the omissions list.

**Acceptance.**

| # | Criterion | Evidence |
|---|---|---|
| 1 | A tenant is provisioned, configured and serving traffic entirely through `web-admin`, no engineering involvement, no deployment | Timed recorded run. **Part XV criterion 1** |
| 2 | An administrator-created queue and skill route a work item within the propagation budget, no deployment | Run record |
| 3 | A configuration change shows diff, author and timestamp and rolls back cleanly, both audited | Audit export |
| 4 | With audit unavailable, a configuration write is refused with a clear message | Injection record |
| 5 | An organisation-scoped admin in `t-bpo` cannot see or reach another organisation's queues | Test output. **Criterion 6** |
| 6 | One agent works four concurrent conversations across two channels; capacity respected; no offer beyond the limit | E2E journey |
| 7 | With 20 conversations open, heap < 350 MB and bandwidth < 12 kbps | Profiler report |
| 8 | A typed draft survives a 60-second outage and sends on recovery; all three injections engage a named rung and lose nothing | Three chaos records |
| 9 | A masked-field reveal is audited, and refused when audit is unavailable | Two records |
| 10 | Federated search returns typed results from both domains in budget, cross-organisation results absent | Load report plus test |
| 11 | Wallboard first paint p95 < 2.0 s and tile update p95 < 1.0 s at reference load, offer delivery unaffected under a wallboard flood | Two load reports |
| 12 | Axe zero critical; the workspace is keyboard-complete against a documented shortcut map | CI report plus walkthrough |
| 13 | An agent quick reference and an administrator guide exist, written to be handed to a pilot customer | Documents (G12) |

**Risks.** One frontend agent owns all four surfaces and is the binding constraint; the levers are the four backend supporting slices and the harnesses benched since P02 — splitting `packages/ui` is not a lever, it is a second design system. Part XVI names the desktop as where a small team's velocity assumption most often breaks, which is why the hard stop sits here. Shipping the degradation ladder as a generic error banner is a reportable finding — rungs must be named and each injection must engage a different one, because "agent reports a lost message" is weekly triage. If WhatsApp is late the workspace ships chat-only under its declared soft dependency and the gate records the omission rather than the packet claiming it. Approving to unblock idle agents is forbidden: agent idle time is cheap and a wrong approval propagates through eight remaining packets.

**P09 blocked without.** The workspace into which P09's ticketing surfaces are added; the administered taxonomy, custom fields and dispositions the ticket domain reads; the composer and handover surface P10 proves handover in; the shortcut map and six standard states every later screen inherits.

---

## Section 6 — Full work orders for P01, P02 and P03

Each order is the whole instruction to one agent for one packet. Prohibitions bind as firmly as deliverables.

---

### 6.1 P01 · `coder-infra` — S01 and S03

**Branches.** `pkt/P01/infra/S01`, then `pkt/P01/infra/S03`.

**Owns.** Repository root and tooling configuration; `tools/` in full including `tools/new-service`; generator-emitted `infra/helm/` stubs; CI workflows and branch protection; the local Compose/k3d stack; `packages/telemetry/` in full, TypeScript and Python twin; observability Helm releases and the collector topology; `docs/adr/0001` and `0002` skeletons; the telemetry runbook; root README and `CONTRIBUTING`.

**Deliverables.** The `akili/` repository exactly per §0.12, all directories present and empty where nothing exists. pnpm workspaces plus Turborepo for TypeScript, `uv` workspaces for Python, shared lint, format and typing configs in both languages, Conventional Commits enforcement. `tools/new-service` emitting a NestJS or FastAPI skeleton with health endpoints, OTel bootstrap, Dockerfile, Helm stub and README stub, whose output passes the pipeline with **zero manual edits**. The local stack: Postgres 17, NATS JetStream, Valkey 8, ClickHouse, MinIO. The PR pipeline — install with cache, lint, typecheck, unit, build all workspaces, container build for changed services, dependency scan, secret scan — enforced by branch protection, with remote cache. `packages/telemetry`: OTel bootstrap, automatic HTTP/DB/NATS instrumentation, a structured logger that **always** emits `tenant_id`, `organization_id`, `trace_id` and `service` and **never** PII, RED helpers, the health contract, the SLO recording-rule template. Self-hosted SigNoz, Langfuse and GlitchTip; the collector as DaemonSet plus gateway with tail sampling; retention sized against Part XX; RED dashboards. The SLO generator reading §0.11 and emitting one recording rule and one burn-rate alert per service, so no service can be added without declaring its SLO. ADR-0001 and ADR-0002 recorded in the repository with `docs/adr/README.md` defining the supersession process. `CONTRIBUTING` stating §17.1.4's eight rules **verbatim**, because the implementing agent reads the repository more often than the sprint plan.

**Conventions.** Trunk-based development, Conventional Commits, signed commits, least-privilege Actions tokens, no long-lived cloud credential in the repository. Redaction is a property of the package, never the caller. Body-derived trace attributes are **allow-listed**. Two obligations are alerts, not notes: SigNoz separating at 100 customers, the ClickHouse replica dated against Pilot Entry.

**Tests.** S01: unit only — generator output asserted to build, lint and pass its own smoke test. Install the **test-runner network guard** and the **literal-`sleep` lint rule** now, so §18.2.3 is enforced from the first test written. S03: integration — a test service emits a trace, a metric and a log, all asserted queryable in SigNoz **within a bounded deadline by polling, never sleeping**; a negative test asserts a seeded PII value is redacted before export; a chaos test asserts collector loss does not fail a request.

**Evidence.** Two timed bootstrap records from clean machines, the second by the other agent. The pipeline URL for the unmodified generated service. CI logs for the rejected credential, commit message and socket-opening test. A trace export showing an end-to-end span tree. A log export showing PAN and email redacted. The collector-loss chaos record. Generator output listing 37 service rules plus 5 app rules.

**Prohibitions.** No schema, ORM entity or migration — `packages/tenancy` does not exist and a table now violates §0.13.3 irreversibly. No `packages/contracts` content, taxonomy linter or envelope; those are S02's, and two authors produce two conventions. No GPU node pools. No required check treated as advisory: a check not enforced by branch protection has not been delivered. No deferring the network guard, `sleep` rule or secret scanner until "there is something to check" — they exist to constrain the first commit, not the hundredth. No invented service, package or event name; if the generator appears to need one, stop and report.

---

### 6.2 P01 · `coder-platform` — S02

**Branch.** `pkt/P01/platform/S02`.

**Owns.** `packages/contracts/` in full, with OpenAPI per service and JSON Schema per event type organised by the §0.7 domain list; `packages/sdk-ts/` and `packages/sdk-py/` as committed, drift-checked generated output; the event-taxonomy linter; the CloudEvents envelope schema; the contract-test harness; the additive-only evolution checker; `packages/contracts/README`.

**Deliverables.** `packages/contracts` as single source of truth with its layout established and documented. Generated TypeScript and Python clients, committed, with a CI drift check failing on a hand edit. The **event-taxonomy linter**: exactly four segments; `akili.<domain>.<entity>.<action>`; a domain from the twenty-five canonical §0.7 domains; past-tense action; entity named in full; and **normalised token-multiset collision detection**, the most dangerous contract defect in the system and one that must be caught by CI rather than review. The **CloudEvents 1.0 envelope** with required attributes and the eight extensions of §0.7 — `tenantid`, `organizationid`, `traceid`, `correlationid`, `causationid`, `schemaversion`, `jurisdiction`, and `dataschema` versioning. The contract-test harness as a first-class suite always run in full and never subsetted, targeting under 90 seconds. The additive-only checker against a curated legal/illegal diff set. Six **draft** contracts reviewed and signed off by the CTO: the Universal Work Item per §0.8 with every field including `concurrency_cost` and the `ussd` type; conversation; message as an entity within conversation; ticket; customer; the envelope — each draft until the sprint that implements it. A CI job publishing the generated schema registry **addressable by the `dataschema` URI**, so an event's schema resolves at runtime. A README stating naming rules, the evolution policy (additive within a major version; a breaking change means a new `schemaversion` and a parallel run), the review process, and a worked example adding one endpoint and one event end to end.

**Conventions.** Contracts before implementation, without exception. Every request and response schema carries explicit validation constraints — types, formats, lengths, enums — so edge validation is generated rather than hand-written. A standardised error envelope so no internal detail leaks. Every operation declares its authorisation scope, which P04's gateway and every service boundary later enforce. There is **no `message` domain**.

**Tests.** Unit tests for the linter over deliberately illegal names — three-segment, plural entity, present-tense action, unknown domain, the near-miss pair — plus the legal set it must accept. Unit tests for the additive-only checker over the curated corpus. Contract tests asserting the envelope rejects an event missing `tenantid`, `organizationid` or `jurisdiction`. A resolution test proving a `dataschema` URI resolves to the exact schema version used. A throwaway consumer importing both generated clients, proving they are usable rather than merely compiling.

**Evidence.** The CI log for the collision pair naming both types. CI logs for breaking change rejected, additive accepted, hand-edited client rejected on drift. Contract-suite output for the three envelope rejections. The resolution test output. The CTO's recorded sign-off on the six drafts.

**Prohibitions.** No endpoint implementation — this packet produces contracts, a linter, a harness and clients, no service. No table, schema or migration. No event name absent from §0.7; if a draft appears to need one, register it, raise the ADR in the same pull request, and report it as a gap. No `message` domain, however natural it feels. Collision detection must not be a review convention rather than a CI failure. Contract review must not be delegated or parallelised — it is the irreducible bottleneck and the highest-leverage hour in the project. Generated clients are not editable; a drift check that can be bypassed is not a check.

---

### 6.3 P01 · `coder-frontend` — S01 frontend slice

**Branch.** `pkt/P01/frontend/S01`.

**Owns.** The `apps/` application template and its build configuration; the browserslist configuration; the frontend portion of the shared lint and format configuration; the `packages/ui` directory placeholder and its README.

**Deliverables.** A Vite + React 19 + TypeScript + Tailwind 4 + shadcn/ui template under `apps/` building green in the pipeline and rendering only a health page. The §0.5 baseline — Chrome/Edge 111+, Safari last two majors, Firefox ESR current — encoded in **both** the build target and a browserslist configuration, so an unsupported target **fails the build rather than a user's machine**. A `packages/ui` README stating that it is the owned component layer, created in P06, and that no application may fork its primitives.

**Conventions.** Tailwind 4 requires Chrome 111+, so Chrome ≤ 109 — the Windows 7 ceiling — is unsupported, a deliberate trade rather than an oversight. The Environment Readiness Check exists to make an unsupported fleet discoverable during onboarding rather than after go-live; it is not built here, but the baseline it checks against is fixed here.

**Tests.** A build-level assertion that an unsupported browser target fails the build. A smoke test that the template renders its health page.

**Evidence.** The pipeline run showing the template green. The failing-build record for an unsupported target.

**Prohibitions.** No screen, route or state beyond the health page — `web-agent` begins in P06, and building it now means building against contracts that do not exist. No `packages/ui` components: the design system is one design delivered in P06 by this agent, and a scaffold now becomes a second one. No widening of the browser baseline for an anticipated customer fleet; that is an ADR against §0.5, not a build configuration change. No state-management, data-fetching or routing dependency beyond the §0.3 stack.

---

### 6.4 P02 · `coder-infra` — S04

**Branch.** `pkt/P02/infra/S04`.

**Owns.** `infra/opentofu/` per cell; `infra/helm/` per service plus umbrella; `infra/argocd/` app-of-apps per cell; secret management (SOPS, age, External Secrets Operator); cert-manager and Unleash configuration; backup and restore configuration; `infra/README`; runbooks for node loss, Postgres failover, certificate expiry and secret rotation; the OVH/AWS split ADR; the Testcontainers harness.

**Deliverables.** OpenTofu modules per cell covering network, hosts, k3s, storage, DNS and TLS. A Helm chart per service plus umbrella, and ArgoCD app-of-apps per cell, so a deploy is a git commit. CloudNativePG with a **synchronous standby**; a NATS JetStream cluster; **Valkey 8 with AOF persistence and replication**, required from the start because at MVP Valkey holds durable obligation state; ClickHouse single node with the replica path documented and **dated against Pilot Entry**; MinIO for local S3 semantics and Cloudflare R2 as the real object store. SOPS + age + External Secrets with **no plaintext secret in git** and **one key rotation actually executed**. cert-manager and Unleash. The full Part XIX bootstrap sequence executed **twice**, the second time by the agent that did not write it, with elapsed time recorded. Per-PR preview environments created on open and destroyed on close, plus the heavy PR pipeline compensating for staging sharing hardware with development. Backup and restore for Postgres, ClickHouse and object storage with a **restore actually executed** and its RPO measured, and a Postgres failover demonstrated with its RTO measured. The Testcontainers harness proving the real dependency set reachable and behaving as the suite expects, unblocking §0.13.2; a migration-rehearsal stub; a chaos smoke test killing a node and asserting recovery. The connection pooler in **transaction mode**, with the ruling recorded that the tenancy context must be set **inside** the transaction, and the pooler configuration declared part of the isolation test surface from S05 onwards. Cost tagging per Part XX; per-cell key separation; nothing but the gateway's future listener internet-exposed; a break-glass procedure **written and tested**.

**Conventions.** One physically separate Postgres cluster **per jurisdiction cell**, not a logical database in a shared cluster. Every environment reproducible from git; a manual step outside the documented checklist is a defect. Cluster access audited. Retention sized against Part XX rather than chosen.

**Tests.** The Testcontainers harness itself. The node-loss chaos smoke test. A test asserting the pooler is in transaction mode, because it is asserted rather than assumed. The restore and failover drills as recorded procedures with measured numbers.

**Evidence.** Two from-zero build records with elapsed times, the second by the other agent. The failover record with measured RTO. The restore record with measured RPO. Preview-environment create and destroy records. The secret-rotation propagation record. The G5 artefact showing integration tests green against the real dependency set.

**Prohibitions.** No application schema — cluster provisioning only, and no table precedes `packages/tenancy`. No GPU node pools; there is no GPU at MVP and a GPU-less satellite is a media relay, not a satellite. No logical database substituted for a physically separate per-jurisdiction cluster. The restore and key rotation must not be marked complete on the basis of configuration — both must have been executed, with numbers. The pooler must not run in session mode to make an early test pass; that defers a defect into every service in the build. Must not touch `packages/tenancy` or `packages/testing` — S05 is single-owner work by name.

---

### 6.5 P02 · `coder-platform` — S05 · **SINGLE-OWNER**

**Branch.** `pkt/P02/platform/S05`.

**Owns.** `packages/tenancy/` in full; `packages/testing/` in full; `infra/migrations/` conventions and the tenancy registry's own migrations; the CI job running the generated isolation suite; `packages/tenancy/README`; the runbook for a missing RLS policy in production; the ADR for the one declared non-tenant-scoped table.

**Ownership note.** `packages/testing` is created here and is **absent from the binding roster's ownership columns**. It is assigned by adjacency — it holds the isolation generator and the tenancy fixture, both tenancy artefacts — and the omission is flagged as a roster gap rather than resolved by invention.

**Deliverables.** `packages/tenancy`: the tenancy context type (`tenant_id`, organisation **set**, principal, jurisdiction); the transaction-scoped setter; a repository base that **refuses to issue a query outside a tenancy context**; the migration helper emitting the standard column pair, its indexes and its RLS policies for any new table. `packages/testing`: factories creating a tenant and organisation **per test**, never a shared mutable fixture (§18.2.3); the **isolation test generator** reading the migration catalogue and emitting the §18.4.2 matrix per table; the seeded fixture including the **`t-bpo` multi-organisation tenant** of §18.4.4, with at least three organisations and users whose sets are one, two and all three. The registry entities: `tenant` with residency region, plan, entitlements, jurisdiction policy reference and `database_url`; `organization` as its child; `business_unit` and `team` as operational groupings **documented explicitly as not isolation boundaries**. RLS forced on both keys and `FORCE`d so the owner is constrained too. The **one** deliberately non-tenant-scoped table — the registry itself — declared as an ADR-documented exception with its own access control, so the generator need not guess. The `tenant.database_url` promotion indirection, so a tenant moving to a dedicated cluster needs **zero application code change**. The authorisation scope levels — own, team, organisation, tenant — defined here **as data**, so P03's roles bind to them rather than inventing a parallel model. Retention classes and PII classifications on every element, and `pg_partman` conventions for the sixteen tables §0.3 names. A CI job running the generated suite against a **real** Postgres for every table in the catalogue and **failing the build when a migration adds a table with no corresponding test**, naming the table. The migration-rehearsal harness proper.

**Conventions.** No new table without both keys, RLS on both and a generated test in the same change — non-waivable. Cross-organisation probes return **404, not 403**, because 403 confirms existence and leaks information. §0.15 R1 stated prominently in the README: a customer is scoped to `(tenant_id, organization_id)`. The exception process for a non-tenant-scoped table is an **ADR, never a code comment**. The pooler configuration is asserted by test, not assumed.

**Tests.** The behavioural matrix in full: same tenant same organisation (allow); same tenant other organisation (deny); other tenant (deny); an organisation set spanning two within one tenant (allow both, deny a third); **context deliberately unset → connection rejected**; **context set outside the transaction under transaction-mode pooling → rejected**. §18.4.3 beyond-the-database coverage: cache keys, object-storage prefixes, NATS subjects and search collections each carrying the discriminator, each tested. Property tests for the migration helper. Three negative CI cases: no column pair; columns but no RLS policy; both but no generated test.

**Evidence.** The generated suite green over every existing table. The three negative CI logs, each naming the table. The `t-bpo` fixture listing with organisation-set cardinalities. The pooler leakage test output. The cross-organisation 404 assertion. The threat-model delta.

**Prohibitions.** No second author inside this sprint — §17.4.3 names S05 as single-owner work because two people produce two conventions and the generator has to encode both. No HTTP surface; registry writes belong to `svc-identity` in P03. No second non-tenant-scoped table — one exception, one ADR, its own access control. No hand-written isolation test: §18.4.1 is explicit that this is generation, not discipline, because discipline does not scale to 37 services. No 403 on a cross-organisation probe. No deferring the beyond-the-database surfaces to "when we have a cache" — retrofitting a discriminator into a live key space is a migration of every key. `business_unit` and `team` must not be treated as isolation boundaries, now or by implication in a helper.

---

### 6.6 P03 · `coder-platform` — S06, S07 and S08

**Branches.** `pkt/P03/platform/S06`, then `/S07`, then `/S08`.

**Owns.** The outbox and idempotent-consumer libraries for TypeScript and Python; the envelope builder; the `EventBus` port; `services/svc-identity/`; `packages/auth/`; `services/svc-config/`; `services/svc-audit/`; their migrations, OpenAPI documents and event schemas; their READMEs and runbooks; the ADRs for outbox-over-Debezium, the rejection of hosted identity on BPO unit economics, and the queue-definition ownership ruling.

**Deliverables.** The outbox library: an `outbox_event` write **enlisted in the caller's transaction**, a publisher worker with at-least-once delivery to JetStream, per-aggregate ordering, poison handling and a dead-letter path. The envelope builder populating every required attribute and extension **automatically from the tenancy and telemetry contexts**, so the six context extensions are never passed by a caller; it carries a redaction hook exercised by test even though no redactor exists until P11. The idempotent-consumer library keyed on event `id` with a durable dedup store, and the `EventBus` port §0.3 requires as the Kafka/Redpanda escape hatch. `svc-identity` fronting Keycloak on the **hybrid realm strategy, binding**: a dedicated realm **only** where a tenant requires its own SSO/SCIM/IdP isolation, all others sharing a realm with tenant scoping in the token claim enforced by RLS, and a hard architectural review scheduled at 200 realms. Token introspection with a warm cache meeting p95 < 50 ms; API-key issue, scope and rotation with only a hash stored; the permission model bound to S05's scope levels; break-glass and impersonation audited as **blocking class**; SSO and SCIM for the realm-per-tenant case. `packages/auth` as the shared client for principal resolution and boundary authorisation, so authz is enforced at the service boundary and not only at the edge. `svc-config`: a versioned registry with draft/publish, effective-dating, diff, rollback, and a cached read path meeting p95 < 30 ms with cross-service version consistency inside 5 s; vertical packs as installable bundles; the §0.5 **ownership ruling enforced from the first commit**. `svc-audit`: an append-only hash-chained store; the **blocking class** (permission grants, role changes, configuration changes, retention and jurisdiction policy changes, masked-field reveals, exports, impersonation, break-glass, any Tier 3 tool execution, key destruction, consent changes, every Resolution Ledger write) and the **spooling class** (contact establishment, message delivery, AI turn completion, routing decisions, agent state changes); a durable local spool with hash chaining and replay; legal hold, retention and signed export. A CI check failing if `svc-routing`'s future migration set contains a queue-definition table — the ownership ruling made mechanical, because it will be re-litigated in P06. Two registered event-type sets with **ADR proposals against §0.7 in the same pull requests** for the `identity` and `config` domains, plus a third for the outbox library's missing §0.12 package name.

**Conventions.** Every table created through the S05 migration helper and covered by the generator. Every event through the outbox; there is no permitted alternative. Definitions are versioned rows, never mutated in place; consumers pin a version. Keycloak is **fronted, never queried**. Prompts are **not** configuration: they live in `svc-aiops` from P11, and `svc-config` must not acquire a prompt namespace. Audit records are immutable, independently verifiable, and their actor is always a resolved principal. S07's blocking-class records go to the hash-chained local spool until S08 wires the real path; that sequencing is deliberate and must be recorded.

**Tests.** Integration: outbox write with rollback proving **no event published**; commit proving delivery; JetStream redelivery semantics; consumer dedup under deliberate duplicates; per-aggregate ordering under concurrent writers. Contract: every registered event validates, and an event missing an extension is rejected **at publish, not at consume**. API level with real auth through Keycloak; the RLS predicate populated from a real token and asserted against the S05 matrix; the §18.4.5 **negative authorisation sweep** as a generated suite over every existing endpoint. Config: publish → measured cache propagation; version pinning honoured across a publish; rollback restoring exactly. Audit: append-only proven by attempted update and delete; the chain verified; **spool-and-replay proven by killing the audit store mid-flight and asserting zero lost records**; a blocking-class operation **refused** when audit is unavailable and a spooling-class operation **proceeding**. Load: the three latency assertions. Chaos: Keycloak restarted under load with cached introspection continuing to serve.

**Evidence.** The `t-bpo` provisioning transcript with three `/v1/me` results. The cross-tenant introspection refusal. Three load reports. The realm record showing one dedicated and one shared. The key revocation and destruction audit record. The config publish, pin, rollback and propagation-time record. The audit-unavailable injection record showing refusal and spooling in one run. Chain verification output including detection of a corrupted record. The two database refusals on `audit_event`. The pre-commit-failure and publisher-crash injection records. The replay record. The linter and validator rejection logs.

**Prohibitions.** No event emitted from application code as a side effect; if a path cannot use the outbox, stop and report rather than adding a direct publish. No realm-per-tenant — Part XVI P03's exit criterion contradicts §0.3 and **Part 0 wins**; the hybrid strategy is binding and the 200-realm review is scheduled, not assumed. No service queries Keycloak's schema. No prompt namespace in `svc-config`. No queue-definition table outside `svc-config`, and `svc-routing` must not write a definition. No blocking-class operation proceeds when audit is unavailable, for any reason, including a demo. No `identity` or `config` event name coined and used silently — register it, raise the ADR in the same pull request, report both as open gaps. S07 must not merge without the local hash-chained spool: a buffered write without a chain is not the specified behaviour. S08 must not be accepted partially — two services, two contracts, two stores and two SLOs; a miss extends the sprint.

---

### 6.7 P03 · `coder-infra` — S06, S07 and S08 infrastructure slice

**Branch.** `pkt/P03/infra/S08`.

**Owns.** JetStream stream, retention and consumer topology; the publisher worker deployment with its SLO and lag alert; the bounded replay tool under `tools/`; the Keycloak HA deployment and its restore procedure; the realm-count metric and alert; config cache distribution over JetStream KV and the version-skew alert; audit spool storage and the signed export path; the three load harnesses; runbooks for publisher lag, dead-letter drain, replay, audit store unavailable, config cache skew, a bad publication requiring rollback, Keycloak down, realm limit approaching and a compromised API key.

**Deliverables.** JetStream streams per domain with declared retention and replica counts mapped from the §0.7 domain list, and the per-tenant-accounts evaluation **decision recorded**, since native multi-tenancy via accounts is one of the reasons NATS was chosen. The publisher worker deployment with its own SLO recording rule and lag alert, plus a stream and consumer topology document **generated from the registry** rather than hand-maintained. A replay tool able to re-deliver a bounded window to a **single** consumer without disturbing others. Keycloak in HA against an HA Postgres with warm introspection caches and a **rehearsed restore** — both §0.11's 99.99% target and Part XIV's stated risk require it — with realm provisioning automated through OpenTofu or the admin API, **never by hand**, and a realm-count metric alerting well below 200. Config cache distribution over JetStream KV with a **measured** propagation time and an alert on version skew above 5 s. The audit write path sized for 99.99% with the spool on local durable storage, and export to object storage **with signing**. Three load harnesses producing retainable reports: introspection, config read and audit write, each at reference concurrency. The runbook set above, each written from a failure injection actually performed — including the audit-store-unavailable runbook with the blocking/spooling table reproduced in it.

**Conventions.** Subject names carry the tenancy discriminator and a consumer cannot subscribe across tenants. The audit tap subscribes to the same backbone rather than being a parallel path. Observability lands with the deployment, not after it. A number in a runbook comes from a measurement, not an estimate.

**Tests.** A test asserting a consumer cannot subscribe across tenants. The propagation-time measurement as an assertion, not an observation. A chaos test restarting Keycloak under load. The mid-flight kill of the audit store from the infrastructure side, asserting zero lost records after replay.

**Evidence.** Three load reports. The measured propagation time and the skew alert definition. The Keycloak restore rehearsal record. The realm-count metric and threshold. The replay record showing no duplicates observed by other consumers. The publisher lag rule and alert. The nine runbooks with their injection records.

**Prohibitions.** Must not touch `services/svc-identity`, `services/svc-config`, `services/svc-audit` or the outbox library source — the slice is topology, deployment, measurement and runbooks. No realm provisioned by hand, even once, even for a demo: a hand-provisioned realm is untracked and the 200-realm review depends on the count being true. The Keycloak restore must not be declared complete on the basis of configuration. The audit path must not be sized on an estimate — 99.99% with a spool is a measured claim. No replay tool able to disturb consumers other than the target; that is a data-integrity hazard disguised as an operational convenience. No runbook for a failure mode that has not been injected.

---

**End of Part One. Packets P09–P16 are specified in Part Two.**
