# AKILI BUILD KIT — NINE AGENTS, SIXTEEN GATES

Everything needed to start building the AKILI MVP in Claude Code with six coder agents, two auditor agents and one gatekeeper, where nothing proceeds past a packet without your written approval.

**This is drop-in configuration, not a proposal.** Copy it into the repository, fill in two fields, and run one command.

---

> ### ⚠ PLAN UPDATED — 22 August 2026
>
> A customer and investor commitment now requires MVP delivery in **15 weeks**. The build runs **eight blocks over fifteen weeks, pipelined from week 4, with twelve agents** — not sixteen packets over 139 weeks with nine.
>
> **Read [DELIVERY-15-WEEKS.md](DELIVERY-15-WEEKS.md) first.** It carries the feasibility arithmetic, the re-cut scope, the deferred list, and the two MVP acceptance criteria that cannot be met by week 15 at any level of resourcing — which is the thing to settle with the customer this week rather than in week fourteen.
>
> Then **[AGENT-TASKS-15-WEEKS.md](AGENT-TASKS-15-WEEKS.md)** for the week-by-week per-agent plan.
>
> `BUILD-OPERATING-MODEL.md` remains authoritative on the roster, ownership rules, gate mechanics and the hook. Its §5 calendar is superseded.

---

## Start here

| Read this | If you want |
|---|---|
| **[DELIVERY-15-WEEKS.md](DELIVERY-15-WEEKS.md)** | **The 15-week plan: what lands, what does not, and what has to be true. Read this first.** |
| **[AGENT-TASKS-15-WEEKS.md](AGENT-TASKS-15-WEEKS.md)** | Week-by-week tasks for all twelve agents, the critical path, and the eight gate demos |
| **[BUILD-OPERATING-MODEL.md](BUILD-OPERATING-MODEL.md)** | The system itself: the agents, the wave workflow, how the human gate is enforced, and where it will strain |
| **[HUMAN-REVIEW-GUIDE.md](HUMAN-REVIEW-GUIDE.md)** | Your job at a gate — the fifteen-minute procedure, the four decisions, and the specific signs that a gate is being gamed |
| **[WORK-PACKETS-A.md](WORK-PACKETS-A.md)** | Packets P01–P08 in detail, plus the conventions, the width analysis and the bench queue. Full work orders for P01–P03. |
| **[WORK-PACKETS-B.md](WORK-PACKETS-B.md)** | Packets P09–P16 in detail, the progress ledger template, and the MVP completion checklist |
| **[QUALITY-GATES.md](QUALITY-GATES.md)** | What "clean code, no errors" means as twelve enforced checks — and, honestly, what they cannot catch |
| **[CLAUDE.md](CLAUDE.md)** | Standing instructions every agent reads on every invocation |
| **[GATEKEEPER-REPORT-TEMPLATE.md](GATEKEEPER-REPORT-TEMPLATE.md)** | The report you will read sixteen times |

---

## What is in the box

```
build-kit/
├── README.md                         ← you are here
├── BUILD-OPERATING-MODEL.md          the system
├── CLAUDE.md                         → goes to the repository ROOT
├── PROGRESS.md                       → goes to the repository root; the live ledger
├── QUALITY-GATES.md                  the twelve gates
├── WORK-PACKETS-A.md                 P01–P08 + conventions + bench queue
├── WORK-PACKETS-B.md                 P09–P16 + MVP checklist
├── GATEKEEPER-REPORT-TEMPLATE.md     the gate report format
├── HUMAN-REVIEW-GUIDE.md             your reviewer's guide
└── claude/                           → goes to .claude/ in the repository
    ├── agents/                       the nine agent definitions
    │   ├── coder-platform.md         contracts, tenancy, identity, config, audit, gateway
    │   ├── coder-infra.md            CI/CD, cells, observability, ClickHouse, billing
    │   ├── coder-channels.md         gw-channel, connectors, widget, conversation, email
    │   ├── coder-workcase.md         routing, presence, realtime, SLA, workflow, ticket, customer
    │   ├── coder-ai.md               the whole AI plane
    │   ├── coder-frontend.md         agent desktop, admin, supervisor, portal, UI
    │   ├── auditor-security.md       read-only; security and compliance
    │   ├── auditor-quality.md        read-only; performance, style, conformance
    │   └── gatekeeper.md             read-only; writes the review packet; cannot approve
    ├── commands/                     six slash commands
    │   ├── packet-start.md  packet-status.md  audit.md
    │   ├── remediate.md     gate.md           gate-record.md
    │   └── COMMANDS.md               reference: full specs, ledger format, the hook
    └── gates/
        └── LEDGER.md                 the authority for the human gate
```

---

## Setting it up

Ten steps. Nothing here is application code.

1. Create the repository and initialise git with a `main` branch.
2. Copy the blueprint's 30 documents into `docs/blueprint/`. Every agent reads the architecture from there, so it must travel with the code.
3. Copy `CLAUDE.md` and `PROGRESS.md` to the repository root.
4. Copy `claude/` to `.claude/` in the repository.
5. Copy the four planning documents into `docs/build/` so the agents can read the packet specs and the gate definitions.
6. Configure the `PreToolUse` hook per `claude/commands/COMMANDS.md` §8.
7. **Test the hook by deliberately attempting a blocked write.** Record the block. This is the first evidence artefact of the build, and the control the whole operating model rests on.
8. Open `.claude/gates/LEDGER.md` and replace the two placeholders in the `P00` row with your name and the current UTC timestamp. Until you do, the hook will block every write — which is correct, and a useful second test.
9. Confirm the four decisions in "What I need from you" below.
10. Run `/packet-start 01`.

---

## How a packet runs

```
/packet-start 01   →  gate checked, worktrees created, coders dispatched
                      coders build, self-verify, hand off
/audit 01          →  branches merged to integration/P01
                      auditor-security and auditor-quality run in parallel, read-only
/remediate 01      →  findings route to owning coders (max 2 rounds)
/gate 01           →  gatekeeper verifies evidence, watches the demo,
                      writes docs/gates/P01-REVIEW.md
       ↓
   YOU READ IT     →  fifteen minutes: verdict, demo, gate table, deviations, decisions
       ↓
/gate-record 01 APPROVE
                   →  merged to main, tagged, P02 may open
```

You interact with one session — the orchestrator. It does not write application code.

---

## The four things I need from you

| # | Decision | Default if you say nothing |
|---|---|---|
| 1 | **Confirm the packet map** — P01–P16 as grouped, with hard stops after P04, P08, P10, P12 and at P16 | Proceeds as grouped. Changing it later re-plans every packet, because the hard stops land on this grouping. |
| 2 | **Strict or pipelined** (`BUILD-OPERATING-MODEL.md` §5.4) — may coders not involved in the open packet prepare independent work on their own branches while a gate is pending? Nothing reaches `main` either way. | **Strict.** Worth roughly 25–35 weeks if relaxed. My recommendation is strict through P04, pipelined from P05. |
| 3 | **Where the repository lives** | `Desktop\akili` |
| 4 | **Your name for the gate ledger** | Blocked until supplied — the ledger treats an agent-signed row as absent |

---

## Three things worth knowing before you start

**The calendar is longer than the blueprint assumed.** ~139 weeks to P16 against Part XVII's month 20 for first revenue, and about two-thirds of the difference is the gating cadence you asked for. Measured on one ten-sprint chain, gating takes 26 pod-weeks of work to 40 — a 54% premium. That premium buys sixteen points at which a wrong direction costs one packet instead of a stage. It is a legitimate trade; it should just be made with the number visible. §5.4 offers a variant that recovers most of it.

**Six coders will not always be busy, and that is correct.** P01–P04 are structurally narrow: contracts, tenancy and the first cell cannot be parallelised six ways, and three specific pieces of work — the tenancy model, the SLA clock, the AI orchestrator turn loop — are explicitly single-owner, because two implementers produce two conventions and calendar arithmetic split across two minds is how DST bugs are born. Spare coders draw from a bench queue of real work: fixtures, the isolation-test generator, eval datasets, load harnesses, runbooks. **If you ever see six coders active on P02, something has gone wrong** — most likely someone has split the tenancy model.

**Green pipelines are a licence to review, not a substitute for reviewing.** The twelve gates catch build errors, lint violations, missing tests, contract breaches, isolation failures and security regressions. They cannot catch a perfect implementation of a wrong requirement, an API that will force a rewrite eight packets later, or an AI that is technically correct and commercially wrong. That is what the two auditors and your fifteen minutes are for. `QUALITY-GATES.md` §8 lists exactly what the gates miss, including the two things that cannot be made mechanical at all — African-language quality below T2, which needs a native-speaker panel, and schedule integrity, because a packet that holds its date by quietly descoping passes all twelve gates.

---

## The one rule that matters most

`docs/blueprint/part-00-canonical-decisions.md` is binding. Where an agent's reasoning, this kit, or the code contradicts it, Part 0 wins — and the divergence is raised as an ADR, never resolved silently. That single rule is what keeps a 139-week build from drifting into something nobody designed.
