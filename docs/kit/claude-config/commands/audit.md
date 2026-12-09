---
description: Merge coder work to the integration branch, run the full gate set, and dispatch both auditors in parallel, read-only.
argument-hint: `$1` — the packet number.
---

<!-- AKILI build command. Preconditions: `CURRENT-PACKET` is `P$1`. Every assigned coder reports its sprints complete. Every coder branch is green on its own pipeline. -->
<!-- Postconditions: The integration branch holds all coder work and has a complete run of the applicable gates. Two findings registers exist. No fixes have been made. -->

Audit packet P$1. This command does not fix anything.

First, merge each coder branch for P$1 into the packet's integration branch in dependency order — contracts and shared packages before their consumers. If any merge conflicts, stop, name the conflicting files and the two owning coders, and report it as a coordination failure rather than resolving it yourself: a conflict between two coders' work is a scope-boundary defect and the owning coders must resolve it.

Second, trigger the full integration-branch pipeline and wait for it: the complete unit, component, integration and contract suites; the contract compatibility matrix across the last two published versions in both directions; the full end-to-end journey set; the full security stage including DAST; G6 across every table rather than only changed ones; and, if this is a hard stop or the packet touches the AI plane, the full G8 suite at N=5 and the full G9 load profile with a soak. Record each gate's result, its evidence artefact URL, and its run timestamp. A gate that did not run is recorded as `FAIL — not run`.

Third, dispatch `auditor-security` and `auditor-quality` in parallel. Both are strictly read-only: they may read any file, run any read-only command, and query CI artefacts, and they may not edit a file, push a commit, or change a threshold. Instruct each explicitly that finding a defect and fixing it are different jobs and that only the first is theirs.

`auditor-security` scope: G6 and G7 as the gates it owns; tenant and organisation isolation on every path, database and non-database; authorisation at the service boundary and not only at the gateway; the negative authorisation and BOLA sweeps; secret handling; IaC posture; dependency and container findings against the Part XII §12.15.2 severity SLAs; and, on AI-plane packets, injection, tool-tier discipline, jurisdiction routing and disclosure.

`auditor-quality` scope: G1 through G5 and G9 through G12; whether the tests test anything, judged by behaviour assertions rather than mocks, branch coverage on state machines and deny paths, and whether each escaped-defect class has a test at the level that should have caught it; whether every touched §0.11 objective has an assertion and the right one, including the split 60 ms voice and 120 ms digital guardrail budgets; migration and expand-contract discipline; observability completeness; documentation and the DoD attestation's evidence links, which must resolve to artefacts timestamped inside the packet window; added lint suppressions, changed thresholds and allow-list additions; and the architectural assessment if this is a hard stop.

Each auditor returns findings with severity per the `QUALITY-GATES.md` §6 ladder, file and area, a one-sentence defect statement, a concrete failure scenario, and the owning agent by service ownership. Severity is the auditor's to set, not the coder's.

Report the gate table, both findings registers, the severity counts, and the severity distribution compared with the previous packet. Then stop.
