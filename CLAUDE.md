# CLAUDE.md — AKILI (lean footprint)

Standing instructions for anyone, human or agent, working in this repository.

AKILI is a multi-tenant hybrid AI + human contact-centre platform for African markets. This repository runs the **lean footprint** decided in `docs/adr/0017-lean-single-deployable.md`: one backend deployable (`services/platform`), one Postgres, Docker Compose on one host, for the first paying digital-first customers (web chat, WhatsApp, email; no voice).

The full architecture is in `docs/blueprint/`. **`docs/blueprint/part-00-canonical-decisions.md` is binding** except where ADR-017 substitutes a component, and ADR-017 lists every substitution. The original kit instructions, agent roster and gates are archived in `docs/kit/` for reference and are not active.

## Rules that are never relaxed

1. **Canonical names only.** Modules are named after services in Part 0 §0.5 and live in `services/platform/src/modules/<name>/`. Event types come from Part 0 §0.7. A name you need that does not exist is a gap: report it, do not invent it.
2. **Event types have exactly four segments**, `akili.<domain>.<entity>.<action>`, past tense. The contract test rejects anything else and any near-miss collision.
3. **Module boundaries hold.** A module reads and writes only its own tables. Another module's data is reached through that module's exported functions, or through events.
4. **Contracts first.** Request, response and event schemas go in `packages/contracts` before the implementation.
5. **Every domain table carries `tenant_id` and `organization_id` with RLS forced on both**, and is covered by the isolation test (`services/platform/test/isolation.test.ts`), which fails for any table it has no seeded rows for. Non-waivable.
6. **Tenant context is set inside the transaction**, never on the connection: use `withTenant()`; never `SET` a session variable.
7. **No prompt text in application code.** Prompts are versioned rows owned by the `svc-aiops` module. Only the `gw-llm` module calls a model provider.
8. **No secrets in code, config files, logs, prompts, events or fixtures.** Secrets come from environment variables populated from the host's secret file, never committed.
9. **Never log PII, message content, prompts, tokens or secrets.** Logs are structured JSON with `tenant_id`, `organization_id`, `trace_id`.
10. **A red test suite is not done.** Run `pnpm test` and `pnpm typecheck` before declaring anything finished, and say plainly what is not done.

## Stack (lean)

| Layer | Choice |
|---|---|
| Backend | TypeScript, Node 22, Fastify 5, `pg`, `zod` |
| Database | PostgreSQL 17 + pgvector, shared schema `app`, forced RLS |
| Events and jobs | Transactional outbox and job table in Postgres, in-process dispatcher |
| Realtime | WebSocket hub in the `svc-realtime` module |
| Frontend | React 19, Vite, TanStack Router + Query, Tailwind 4, Zustand (`apps/`) |
| Deploy | Docker Compose, Caddy (TLS), backups to Cloudflare R2 |
| Tests | Vitest against a real Postgres 17 (Docker) |

## Layout

```
apps/                 web-agent, web-supervisor, web-admin, widget-web
services/platform/    the single backend deployable
  src/modules/<svc>/  one folder per canonical service
  migrations/         forward-only SQL migrations
  test/               integration tests (real Postgres)
packages/contracts/   API and event schemas (zod), event registry
packages/ui/          design system
packages/testing/     demo fixtures and the in-browser demo bus
infra/                compose, Caddy, backup scripts
docs/                 blueprint, ADRs, runbooks, kit archive
```

## Conventions

- **Git:** Conventional Commits. Work on a branch; `main` changes only by Peter's approval.
- **Migrations:** forward-only, numbered SQL in `services/platform/migrations/`. Never edit an applied migration; add a compensating one.
- **APIs:** REST under `/v1`. Mutations accept `Idempotency-Key`. Lists paginate with a cursor. Errors are `{ error: { code, message } }`.
- **Events:** written to `app.outbox` in the same transaction as the state change. Consumers are idempotent on event id.
- **Demo mode stays working:** the front-end apps run on fixtures when no API URL is configured.
