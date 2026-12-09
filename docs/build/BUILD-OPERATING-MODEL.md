# AKILI BUILD — OPERATING MODEL FOR NINE AGENTS

**Sponsor:** Peter, Enexus Services Limited
**Scope:** MVP only — sprints S01–S42, grouped into 16 human-gated work packets P01–P16
**Substrate:** Claude Code on the sponsor's machine, one git repository, git worktrees for agent isolation
**Binding upstream document:** `blueprint/part-00-canonical-decisions.md` v1.4. Where this operating model and Part 0 disagree, Part 0 wins.

---

## 1. What this document is

The sponsor's instruction was specific: nine agents, split six coders / two auditors / one gatekeeper, producing clean code with no errors, proceeding to the next part only after human approval delivered through the Gatekeeper.

This document turns that instruction into a working system. It defines who the nine agents are, what each may and may not touch, how work flows between them, how the human gate is *enforced* rather than merely requested, and where this operating model will strain. It is deliberately opinionated: an agent roster without hard boundaries produces six agents editing the same file, and a human gate without a mechanical block becomes a rubber stamp by packet four.

Three things are stated up front because they are the parts most likely to be argued with later.

**One. Six coders cannot always work six-wide, and pretending otherwise damages the build.** Part XVII names three pieces of work — the tenancy model and its isolation generator (S05), the SLA clock (S23), and the AI orchestrator turn loop (S31) — where a second engineer is *net negative*: two people produce two conventions, and calendar arithmetic split across two minds is how daylight-saving bugs are born. The roster runs at the width the dependency graph allows, and spare coders draw from a bench queue of real, non-blocking work. Section 6 covers this.

**Two. Gating every packet costs roughly half again on the calendar.** Measured on the S11–S20 chain, the packet structure takes 26 pod-weeks of work to 40 — a 54% premium — because each gate serialises what would otherwise overlap. That is the price of control and it may well be worth paying. But it should be paid knowingly, and Section 5.4 offers a variant that recovers most of it without weakening the gate.

**Three. Green pipelines do not mean correct software.** Twelve mechanical gates catch build errors, lint violations, missing tests, contract breaches, isolation failures and security regressions. They cannot catch a perfect implementation of a wrong requirement, a bad API that will force a rewrite eight packets later, or an AI that is technically correct and commercially wrong. That gap is exactly why two auditors and a human reviewer exist. A green pipeline is a licence to review, not a substitute for reviewing.

---

## 2. The nine agents

### 2.1 Why this particular split

The six coders are divided by **bounded context**, not by task type. This matters more than it looks. A roster split by task ("one agent does APIs, one does tests, one does migrations") produces six agents in every file and a merge conflict on every packet. A roster split by ownership produces six agents who each own a directory, whose branches rarely touch, and each of whom accumulates deep context in one domain across the whole build.

The split follows the eight planes of Part 0 §0.5, consolidated to six owners:

| # | Agent | Plane coverage | Owns (exclusive write access) |
|---|---|---|---|
| 1 | **`coder-platform`** | Platform | `packages/contracts`, `packages/tenancy`, `packages/auth`, `packages/testing`, `svc-identity`, `svc-config`, `svc-audit`, `svc-compliance`, `api-gateway` |
| 2 | **`coder-infra`** | Infrastructure + Analytics | `infra/`, `tools/`, `.github/`, `packages/telemetry`, ClickHouse, `job-ingest`, `svc-analytics`, `svc-billing` |
| 3 | **`coder-channels`** | Communication | `gw-channel`, `packages/connector-sdk`, all connectors, `widget-web`, `svc-conversation`, `svc-email`, `svc-notify` |
| 4 | **`coder-workcase`** | Work Distribution + Customer & Case | `svc-routing`, `svc-presence`, `svc-realtime`, `svc-sla`, `svc-workflow`, `svc-ticket`, `svc-customer` |
| 5 | **`coder-ai`** | AI | `gw-llm`, `svc-aiops`, `svc-guardrail`, `svc-rag`, `svc-knowledge`, `svc-language`, `svc-ai-orchestrator`, `packages/tool-sdk`, `svc-agent-assist`, `evals/` |
| 6 | **`coder-frontend`** | Edge & Experience | `web-agent`, `web-admin`, `web-supervisor`, `web-portal`, `packages/ui` |
| 7 | **`auditor-security`** | — | Nothing. Read-only. |
| 8 | **`auditor-quality`** | — | Nothing. Read-only. |
| 9 | **`gatekeeper`** | — | Nothing except `.claude/gates/` reports. Cannot approve. |

**The ownership rule is absolute:** a coder may read any file in the repository and may write only inside its own list. A change needed in another agent's territory is requested, not made. This is enforced by the `PreToolUse` hook (§4.3) and it is the single most important mechanical property of the roster — without it, the six agents converge into one badly-coordinated agent.

Two deliberate consequences worth noting. `svc-compliance` sits with `coder-platform` rather than getting its own owner, because it is a policy engine sitting alongside identity, config and audit and shares their conventions. And `svc-analytics` sits with `coder-infra` rather than a data specialist, because at MVP it is 90% ClickHouse operations and ingestion, which is infrastructure work.

### 2.2 The two auditors

Split so that neither can hide behind the other, and so that "security, performance and style" all have a named owner.

**`auditor-security`** — tenant and organisation isolation (the non-waivable G6), authorisation at the service boundary rather than only at the gateway, secrets handling, PII and PAN detection with redaction fan-out, audit-log completeness and the blocking/spooling split, jurisdiction enforcement in `gw-llm`, AI security (prompt injection, instruction/data separation, privilege separation, tool allow-listing), guardrail fail-closed behaviour, and conformance to Part XII.

**`auditor-quality`** — performance against the Part 0 §0.11 SLO budgets asserted as tests, N+1 and query pathologies, contract conformance (no invented service or event names, four-segment event rule, near-miss collision check), test adequacy beyond coverage percentage, code style and convention conformance, complexity and dead code, dependency hygiene, and conformance to Part 0 and the sprint specification.

Both run **read-only, on the integration branch, in parallel, after the coders have finished.** Neither may fix what it finds; findings route back to the owning coder. An auditor that patches its own findings has stopped being an auditor.

### 2.3 The gatekeeper

The most misunderstood role, so its boundaries are stated as prohibitions:

- It **cannot write code.** Not a fix, not a test, not a config line.
- It **cannot approve.** Only the human approves. The Gatekeeper produces a *recommendation*.
- It **cannot accept an agent's word for a gate result.** It reads the CI artefact or the gate is reported as not run — and a gate not run is reported as a failure, never omitted.
- It **must watch the demo actually execute** and say so, or record that it did not.

Its output is one artefact: the **Human Review Packet** (template in `GATEKEEPER-REPORT-TEMPLATE.md`), which must be readable by a non-engineer sponsor in fifteen minutes and must end with a numbered list of specific decisions the human has to make — never "please review".

The Gatekeeper's most valuable section is the **attestation**: an explicit statement of what it verified itself versus what it took on trust. A Gatekeeper that attests to everything is not doing its job; the honest report says "I watched the demo, I read the CI artefacts for G1–G7, I could not independently verify the load-test result and took `coder-infra`'s summary."

### 2.4 Model and effort assignment

| Agent | Model | Reasoning effort | Why |
|---|---|---|---|
| `coder-platform` | Opus | High | Conventions set here propagate everywhere; getting tenancy wrong is unrecoverable |
| `coder-ai` | Opus | High | The orchestrator loop, guardrails and eval design are the hardest reasoning in the build |
| `coder-workcase` | Opus | High | The SLA clock and the routing engine are subtle; both have expensive failure modes |
| `coder-channels` | Sonnet | Medium | Connector work is patterned and repetitive once the SDK exists |
| `coder-frontend` | Sonnet | Medium | Component work; high volume, moderate difficulty |
| `coder-infra` | Sonnet | Medium | Declarative and patterned, but escalate to Opus for the cell bootstrap |
| `auditor-security` | Opus | High | Adversarial reasoning; a cheap auditor finds cheap problems |
| `auditor-quality` | Opus | High | Same |
| `gatekeeper` | Opus | Medium | Synthesis and honest scepticism, not deep reasoning |

Both auditors run on the strongest model available. This is the least defensible place to economise: an auditor that misses a tenant-isolation defect costs more than the entire model spend of the packet it was auditing.

---

## 3. The wave: how a packet is executed

Every packet runs the same nine steps. The sponsor sees steps 7 and 8.

```
  ┌─ 1. DISPATCH ─────────────────────────────────────────────────┐
  │  Orchestrator verifies the previous gate is APPROVED,         │
  │  reads the packet spec, creates worktrees, issues work orders  │
  └────────────────────────────┬──────────────────────────────────┘
                               ▼
  ┌─ 2. BUILD (parallel, at the width the packet supports) ───────┐
  │  Each coder works in its own worktree on its own branch,      │
  │  writing only inside its owned paths                          │
  └────────────────────────────┬──────────────────────────────────┘
                               ▼
  ┌─ 3. SELF-VERIFY ──────────────────────────────────────────────┐
  │  Each coder runs the local gate suite and may not declare      │
  │  done until it is green. A red suite is not a hand-off.        │
  └────────────────────────────┬──────────────────────────────────┘
                               ▼
  ┌─ 4. INTEGRATE ────────────────────────────────────────────────┐
  │  Orchestrator merges branches into `integration/PNN`.          │
  │  Full CI runs. Merge conflicts are resolved by the owning      │
  │  coder, never by the orchestrator.                             │
  └────────────────────────────┬──────────────────────────────────┘
                               ▼
  ┌─ 5. AUDIT (both auditors in parallel, read-only) ─────────────┐
  │  auditor-security and auditor-quality on integration/PNN       │
  └────────────────────────────┬──────────────────────────────────┘
                               ▼
  ┌─ 6. REMEDIATE (max 2 rounds) ─────────────────────────────────┐
  │  Findings route to owning coders. Re-audit. A third round      │
  │  escalates to the human — because by then the problem is       │
  │  probably the design, not the implementation.                  │
  └────────────────────────────┬──────────────────────────────────┘
                               ▼
  ┌─ 7. GATE ─────────────────────────────────────────────────────┐
  │  Gatekeeper verifies evidence, watches the demo, writes the    │
  │  Human Review Packet with a recommendation                     │
  └────────────────────────────┬──────────────────────────────────┘
                               ▼
  ┌─ 8. HUMAN DECISION ───────────────────────────────────────────┐
  │  APPROVE / APPROVE WITH CONDITIONS / REMEDIATE / STOP          │
  │  Recorded in .claude/gates/LEDGER.md. Nothing proceeds without │
  └────────────────────────────┬──────────────────────────────────┘
                               ▼
  ┌─ 9. PROMOTE ──────────────────────────────────────────────────┐
  │  integration/PNN merges to main, tagged pNN. Worktrees torn    │
  │  down. Debt and conditions registered. Next packet dispatches.  │
  └───────────────────────────────────────────────────────────────┘
```

### 3.1 Who runs the wave

The sponsor's own Claude Code session is the **orchestrator**. It does not write application code. It dispatches subagents, merges branches, maintains the progress ledger, and runs the slash commands in `.claude/commands/`. This is the only session the sponsor interacts with directly.

Practically: `/packet-start 01`, then the orchestrator does steps 1–3; `/audit 01` does steps 4–5; `/remediate 01` if needed; `/gate 01` produces the review packet; the sponsor reads it and runs `/gate-record 01 APPROVE`.

### 3.2 Why worktrees

Six agents editing one checkout produces file-level races that are hard to detect and harder to debug. Each coder gets its own git worktree on its own branch (`pkt/P03/platform/S07`), so concurrent work is physically isolated and integration happens once, deliberately, under CI. The cost is disk and a slightly longer setup; the benefit is that a packet either integrates cleanly or fails loudly at a known point.

---

## 4. The human gate, made real

### 4.1 The problem with "ask the human"

An instruction to wait for approval, held only in a prompt, degrades. By packet four an agent under time pressure interprets "the sponsor said continue" generously, or the orchestrator loses the context that a gate was ever required. The gate has to be a **file the agents cannot write and the tooling checks.**

### 4.2 The gate ledger

`.claude/gates/LEDGER.md` is append-only and is the sole record of authority. One row per gate decision:

| Field | Rule |
|---|---|
| Packet | `P01`–`P16` |
| Decision | `APPROVE` / `APPROVE-WITH-CONDITIONS` / `REMEDIATE` / `STOP` |
| Decided by | **A human name.** A row naming an agent as decision-maker is treated as absent. |
| Timestamp | Local time, recorded by the human |
| Conditions | Free text; mandatory if the decision is `APPROVE-WITH-CONDITIONS`, with a packet by which each must be discharged |
| Review packet | Path to the Gatekeeper report the decision was made against |

No agent may write to this file. The `/gate-record` command exists so the sponsor writes it in one line rather than by hand, but the sponsor is the author.

### 4.3 The hook

A `PreToolUse` hook on write-class tools (`Write`, `Edit`, and `Bash` invocations that mutate the tree) checks two things before allowing the write:

1. **Is a packet open?** There must be an in-flight packet declared in the progress ledger. A write outside any open packet is blocked.
2. **Is the previous packet approved?** For packet *N*, the ledger must contain an `APPROVE` or `APPROVE-WITH-CONDITIONS` row for packet *N−1*, decided by a human. If not, every write is blocked with a message naming the missing gate.

It additionally enforces path ownership: a write by `coder-channels` to `svc-routing/` is blocked with the name of the owning agent. This is what makes §2.1's ownership rule real rather than advisory.

The hook is the load-bearing control in this entire operating model. It should be the first thing built in P01 and the first thing tested — including a deliberate attempt to violate it, recorded as evidence at the P01 gate.

### 4.4 What the human is actually deciding

Three questions, and only three. Everything else is delegated:

- **Is it real?** Did the demo run, or was I shown a description of a demo?
- **Is it right?** Do the deviations, findings and accepted risks look acceptable, and is the thing that was built the thing that was asked for?
- **Should we continue?** Given what this packet revealed, is the next packet still the right next packet?

`HUMAN-REVIEW-GUIDE.md` covers the fifteen-minute procedure, the four decisions, and the specific warning signs that a gate is being gamed.

---

## 5. Cadence, calendar and the pipelining choice

### 5.1 Sixteen gates

| Gate type | Packets | Review depth |
|---|---|---|
| Normal | P01, P02, P03, P05, P06, P07, P09, P11, P13, P14, P15 | Fifteen-minute review: verdict, demo, gate table, deviations, decisions |
| **Hard stop** | **P04** (Stage 0 complete), **P08** (the human contact centre works end to end), **P10** (deferred-work loop and language gating), **P12** (the MVP loop closes) | Full Part XVIII phase-gate review with the evidence pack. **Zero waivable items.** |
| Final | P16 | Pilot readiness: the 14 MVP acceptance criteria, evidenced |

### 5.2 The calendar, honestly

| Segment | Estimate |
|---|---|
| P01–P08 | ~81 weeks |
| P09–P16 | ~58 weeks |
| **Total to P16** | **~139 weeks (~32 months)** |

This is materially longer than Part XVII's month-20 estimate for first revenue, and the reason is the operating model itself, not the work. Part XVII assumed continuous pod flow. Sixteen gates serialise the pipeline: measured on the S11–S20 chain, the same work goes from 26 pod-weeks to 40 — **a 54% premium.** Gate reviews are included in the figure above; remediation rounds are not.

That premium buys something real — sixteen points at which a wrong direction costs one packet instead of a stage. Whether it is worth 12 additional months is a sponsor decision, not an engineering one, which is why it is surfaced here rather than buried.

### 5.3 Where the time actually goes

Worth knowing before optimising the wrong thing:

- **P03 (15w) and P06 (18w)** are the two long packets, and both are long because of *single ownership*, not gating. P03 gives events, identity, config and audit largely to `coder-platform` in sequence. P06 gives the work item, routing, presence, realtime and the desktop shell to two agents.
- **P01–P04 are structurally narrow.** Contracts, tenancy and the cell cannot be parallelised six ways. This is the price of a coherent foundation and it is worth paying.
- **The width opens up from P07.** Channels, frontend, ticketing and AI genuinely fan out.

### 5.4 The pipelining variant — recommended for consideration

The sponsor's instruction, read strictly, is that no work on packet *N+1* begins until packet *N* is approved. That is the default configured here, and it is the safest reading.

There is a weaker-but-still-strong variant that recovers most of the 54% premium:

> **The gate blocks promotion and dependent dispatch — not preparation.**
>
> While packet *N* awaits human review, coders **not** involved in packet *N* may begin packet *N+1* work that has **no dependency on packet *N*'s output**, on their own branches. Nothing merges to `main`. If the human sends packet *N* back for remediation, the prepared work is either still valid (because it was independent) or discarded.

This preserves every property the sponsor asked for — nothing reaches `main` without approval, and no dependent work proceeds on unapproved foundations — while letting the bench and the non-dependent coders keep moving. The estimated saving is roughly 25–35 weeks across the build.

**Recommendation: adopt the pipelining variant from P05 onward**, keeping the strict rule through P01–P04 where almost everything is dependent anyway and the foundation must not be built on shifting ground.

> ### DECIDED — 22 August 2026
>
> **Pipelined, from week 4. Strict through week 3.** Adopted by Peter alongside a customer and investor commitment to deliver the MVP within 15 weeks.
>
> Strict gating was assessed and rejected for this timeline: its 54% premium puts even the re-cut scope roughly eight weeks past the commitment. Strict is retained only through week 3, covering `packages/contracts` and `packages/tenancy` — the two artefacts everything downstream generates from, and the one place where preparing work against an unapproved foundation could cost weeks rather than days.
>
> **The sixteen-packet cadence and the 139-week calendar in this section are superseded.** The build now runs eight blocks (B1–B8) over fifteen weeks with four hard stops at B2, B4, B6 and B8. The roster expands from 9 agents to 12 from week 4. Ownership rules, gate mechanics, the ledger, the hook and the Definition of Done are unchanged.
>
> See **`DELIVERY-15-WEEKS.md`** for the feasibility arithmetic, the re-cut scope and the two acceptance criteria that cannot be met by week 15 at any resource level, and **`AGENT-TASKS-15-WEEKS.md`** for the week-by-week per-agent plan.

---

## 6. Parallelism policy: flexing the width

### 6.1 The rule

Each packet declares an **achievable width** — the number of coders that can work on it concurrently without producing merge conflicts or incoherent design. Coders beyond that width are not idled and are not force-fitted onto the critical path. They draw from the bench queue.

Three pieces of work are explicitly **single-owner** on Part XVII's own analysis, and no scheduling pressure changes this:

| Sprint | Work | Why one owner |
|---|---|---|
| **S05** | `packages/tenancy`, RLS, the isolation generator | Two implementers produce two conventions, and the generator then has to encode both |
| **S23** | `svc-sla`, the SLA clock | Calendar arithmetic across business hours, holidays and DST is one coherent model. Splitting it is how DST bugs are born. |
| **S31** | The `svc-ai-orchestrator` turn loop | A second engineer *inside* the loop produces merge conflicts and inconsistent state handling. A second engineer *beside* it on `packages/tool-sdk` and the eval suites is positive. |

### 6.2 The bench queue is real work

The bench is not busywork, and the distinction matters for morale and for quality. Every item is something the build genuinely needs, has a named owner, and has a packet by which it must exist. In priority order, the standing top ten:

| # | Item | Owner | Needed by |
|---|---|---|---|
| 1 | The seeded multi-tenant fixture, including a multi-organisation BPO tenant | `coder-platform` | P02 |
| 2 | The generated RLS isolation test harness | `coder-platform` | P02 |
| 3 | Contract-test fixtures and the near-miss event-collision check | `coder-platform` | P01 |
| 4 | The SLA clock test corpus, including DST and business-hours edges | `coder-workcase` | P09 |
| 5 | AI eval golden datasets per capability | `coder-ai` | P11 |
| 6 | The prompt-injection and jailbreak corpus | `coder-ai` | P11 |
| 7 | Per-service load-test harnesses with the SLO assertions | `coder-infra` | P04 |
| 8 | The analytics-to-OLTP reconciliation job | `coder-infra` | P04 |
| 9 | The Environment Readiness Check tool | `coder-frontend` | P08 |
| 10 | Runbooks for the top three failure modes of every shipped service | owning coder | rolling |

The full queue is in `WORK-PACKETS-A.md` §4.

### 6.3 What the sponsor should expect to see

P01 through P04 will look under-parallelised, because they are. Six agents will not be visibly busy on the foundation, and that is correct. If the progress ledger shows six coders active on P02, something has gone wrong — most likely someone has split the tenancy model.

---

## 7. Remediation and escalation

| Round | What happens |
|---|---|
| 1 | Findings route to owning coders with severity. BLOCKER and MAJOR must be fixed; MINOR may be deferred with a registered debt item; NIT is discretionary. Re-audit follows. |
| 2 | Remaining findings re-route. This is the last round. |
| 3 | **Does not happen.** Escalates to the human, with the Gatekeeper's assessment of whether the problem is the implementation or the design. Two failed remediation rounds on the same finding usually means the specification is wrong, and continuing to patch is the expensive mistake. |

**BLOCKER is never waivable by an agent.** Only the human, at a gate, in the ledger, with a reason. And G6 (tenant isolation) is not waivable even then — the isolation test passes or the packet does not ship.

---

## 8. Context and continuity across a long build

A 30-month build cannot live in one conversation, and this is the practical problem most multi-agent plans ignore.

| Mechanism | Purpose |
|---|---|
| `CLAUDE.md` at the repo root | Standing instructions every agent reads on every invocation: the stack, the conventions, the prohibitions, the DoD, where to find Part 0 |
| Per-agent definitions in `.claude/agents/` | Each agent's durable identity, scope and prohibitions — independent of any conversation |
| The packet spec | The unit of work is written down, so a fresh session can pick it up |
| `.claude/gates/LEDGER.md` | The decision history |
| `PROGRESS.md` | The live ledger: packet status, remediation rounds, open blockers, debt register |
| `docs/adr/` | Every decision that diverged from the blueprint, with its reasoning |
| The blueprint itself, in-repo under `docs/blueprint/` | The 30 documents travel with the code, so no agent has to be told what the architecture is |

**The rule that keeps this working:** an agent starting fresh reads `CLAUDE.md`, its own definition, the current packet spec, and Part 0 — in that order — before touching anything. Nothing depends on remembering a previous conversation.

---

## 9. Where this operating model will strain

Stated now so the failure is recognised rather than discovered.

| Strain | Symptom | Response |
|---|---|---|
| **Audit theatre** | An auditor returns no findings two packets running | Auditors are the wrong place to economise. Check the auditor's own reasoning; consider seeding a known defect to test it. |
| **Gate erosion** | Approvals arrive in under five minutes; conditions repeat across packets | The `HUMAN-REVIEW-GUIDE.md` tells list exists for this. Two identical conditions in a row is a stop, not an approve. |
| **The single-owner bottleneck** | `coder-platform` is on the critical path for P01–P04 and `coder-ai` for P11–P12 | Accept it. The alternative — splitting the spine — is worse. Use the bench to keep the others productive. |
| **Contract drift** | An agent invents a service or event name because the canonical one is inconvenient | G4 fails the build. This is why the near-miss collision check exists: the blueprint's own audit found nine documents carrying a colliding event name. |
| **Ownership leakage** | Two agents touch the same file; conflicts rise per packet | The hook blocks it. If conflicts still rise, the packet's assignment table is wrong, not the hook. |
| **Estimate integrity** | Packets always land exactly on their estimate | Almost certainly descoping. A packet that holds its date by quietly dropping scope passes all twelve gates. |
| **Token and cost drift** | Two Opus auditors plus three Opus coders across 139 weeks is the dominant spend | Budget per packet, report actual against it in the review packet, and tier the coders down where the work is patterned. |
| **The sponsor becomes the bottleneck** | Packets sit in `awaiting-human` for days | Sixteen gates over 30 months is roughly one every seven weeks — sustainable. If it is not, adopt §5.4 pipelining rather than skipping gates. |

---

## 10. Setting up

An ordered list. Nothing here is application code; it is all configuration, and the first packet's first task is to prove the controls work.

1. Create the repository at the intended location and initialise git with a `main` branch.
2. Copy the blueprint's 30 documents into `docs/blueprint/`, so every agent can read the architecture without being told it.
3. Place `CLAUDE.md` at the repository root.
4. Place the nine agent definitions in `.claude/agents/`.
5. Place the six slash commands in `.claude/commands/`.
6. Create `.claude/gates/LEDGER.md` with the header row and no decisions.
7. Create `PROGRESS.md` from the template in `WORK-PACKETS-B.md` §7.
8. Configure the `PreToolUse` hook per `COMMANDS.md`, and **test it by deliberately attempting a blocked write.** Record the block as the first evidence artefact in the build.
9. Seed `.claude/gates/LEDGER.md` with a `P00 APPROVE` row signed by the sponsor, authorising P01 to begin. This is the only bootstrap exception, and it exists so the hook's "previous packet approved" check has something to find.
10. Run `/packet-start 01`.

### 10.1 What I still need from you

Four things, in descending order of urgency:

| # | Needed | Why it blocks |
|---|---|---|
| 1 | **Confirm the packet map** (P01–P16 as grouped) and the gate cadence | The four hard stops land on this grouping. Changing it later re-plans every packet. |
| 2 | **Decide strict versus pipelined** (§5.4) | Worth roughly 25–35 weeks. Configured strict by default. |
| 3 | **Where the repository should live** on your machine | Desktop is granted; say the word and it goes elsewhere |
| 4 | **Your name as it should appear in the gate ledger** | The ledger treats an agent-signed row as absent, so the human name matters |

Two things I do **not** need yet, and should not have: any production credential, and any customer data. Neither belongs in this build until P15 at the earliest, and both are on the stop-condition list.

---

## 11. The honest assessment

This operating model is stronger than a single agent building alone, for three specific reasons: ownership boundaries prevent the convergence that makes multi-agent builds fail; two independent adversarial auditors on the strongest available model catch a class of defect that a builder reviewing its own work systematically misses; and sixteen enforced gates mean a wrong direction costs one packet rather than a stage.

It is also slower than the blueprint assumed — roughly 32 months to a pilot-ready MVP against Part XVII's 20 — and about two-thirds of that difference is the gating cadence the sponsor asked for. That is a legitimate trade and this document's job is to make sure it is made with the number visible.

The two things most likely to go wrong are not technical. The first is gate erosion: approvals becoming faster and less searching as the novelty wears off, which is why the tells list exists. The second is the one the blueprint itself named as the most likely failure mode of the whole venture — arriving at month 32 with excellent software and nobody's signature on anything. Nothing in this operating model addresses that, because it cannot. The commercial track in Part XXIV has to run alongside, and if a choice ever has to be made between a packet gate and a design-partner conversation, the conversation wins.
