# AKILI

AKILI is a hybrid AI-and-human contact-centre platform for African markets. It covers web chat, WhatsApp and email.

This repository holds the whole product on the **lean footprint** (`docs/adr/0017-lean-single-deployable.md`):

- one backend service, `services/platform`, with one Postgres;
- three staff apps (Agent Desktop, Supervisor, Admin Console) and the embeddable chat widget;
- Docker Compose deployment on one small server, with TLS by Caddy and nightly encrypted backups to Cloudflare R2.

The apps run in two modes:

- **Live mode** (`VITE_AKILI_API` set): sign in, real tenants, real conversations. This is what the deployment serves.
- **Demo mode** (no `VITE_AKILI_API`): every screen runs in the browser on fictional data, for sales demos.

The product is specified in `docs/blueprint/`; decisions are in `docs/adr/`; operating it is in `docs/runbooks/`.

## What is here

| Part | Path | For |
| --- | --- | --- |
| Platform | `services/platform` | The API, WebSocket hub, AI orchestration, channels, routing, tickets and SLA, billing ledger, background jobs |
| Agent Desktop | `apps/web-agent` | Agents: inbox, handover context, customer profile, knowledge, tickets |
| Supervisor | `apps/web-supervisor` | Supervisors: live floor, agents, queues, live conversations, reports |
| Admin Console | `apps/web-admin` | Admins: versioned configuration, users and invitations, audit log, Resolution Ledger |
| Chat widget | `apps/widget-web/src/widget.ts` | The production widget, one script tag on the customer's site |
| Customer chat (demo) | `apps/widget-web/demo` | The demo chat surface (ADR-016). **Not shippable.** |
| Contracts | `packages/contracts` | API request schemas and the event registry (Part 0 §0.7) |
| Deployment | `infra/` | Compose stack, Dockerfiles, Caddy, backups, the Cloudflare email worker |

## Deploy it

See [docs/runbooks/deploy.md](docs/runbooks/deploy.md). It covers the server, the secret file, the first start, onboarding a paying customer with `provision`, updates, and the security checklist. Channels are in [channels.md](docs/runbooks/channels.md) and backups in [backups.md](docs/runbooks/backups.md).

## Develop

You need Node 22 or later, pnpm 10 and Docker.

```bash
pnpm install
```

Tests run against a real Postgres 17 with pgvector. Start one, then run the suites; each run creates and drops its own database:

```bash
docker run -d --name akili-pg -p 55432:5432 -e POSTGRES_USER=akili_owner -e POSTGRES_PASSWORD=ownerpw pgvector/pgvector:pg17
```

```bash
pnpm test && pnpm typecheck
```

`TEST_PG_URL` points the tests at another server. The `akili_app` role is shared by every database on a server and the tests set its password: to `AKILI_APP_PASSWORD` if it is set, otherwise to `test-app-pw`. If your local dev platform uses the same Postgres, run the tests with the same `AKILI_APP_PASSWORD` it uses, or give the tests their own server.

To run the platform locally, start a Postgres (`pgvector/pgvector:pg17`) and set the variables listed in `infra/.env.example` (with `DATABASE_URL` and `OWNER_DATABASE_URL` pointing at it). Then migrate, load the demo tenant, and start the platform:

```bash
pnpm --filter @akili/platform migrate && SEED_PASSWORD=choose-one pnpm --filter @akili/platform seed && pnpm --filter @akili/platform dev
```

Start an app in live mode against it (Vite proxies `/v1` to port 4000):

```bash
VITE_AKILI_API=/ pnpm dev:agent
```

`pnpm dev:supervisor` and `pnpm dev:admin` work the same way. Without `VITE_AKILI_API` the dev server runs in demo mode.

A production build never falls back to demo data: `pnpm build` stops with an error unless `VITE_AKILI_API` is set (`VITE_AKILI_API=/ pnpm build` when the platform is on the same domain, as in `infra/docker/web.Dockerfile`). The fixture demo has its own build, `pnpm build:demo`.

## The front-end demo

The full demo builds every app in demo mode (`pnpm build:demo`), assembles them under one origin, and serves them at http://localhost:4300:

```bash
pnpm demo
```

The single origin matters. In demo mode the customer → AI → agent journey passes between browser tabs over a local stand-in for the realtime service (BroadcastChannel plus localStorage). Tabs only share that channel when they are on the same origin.

## Demo script (about five minutes)

Open http://localhost:4300. The hub links every app and has a **Reset the demo** button. Put the customer chat and the Agent Desktop side by side.

1. **Customer chat.** Open the chat. The AI says it is an AI first.
2. Tap *A payment I don't recognise* and enter any 6-digit code. The AI verifies you, then looks up the transaction. This lookup is read-only.
3. Agree to freeze the card. This is a reversible action with a side effect, and the agent is told about it.
4. Ask for your money back. A refund is a Tier 3 action, so the AI hands over to a person with a full context package.
5. **Agent Desktop.** The offer arrives with a countdown.
   - Accept it with `Ctrl+Shift+A`.
   - Read the layered summary.
   - Click *Draft a reply from this*, then send with `Ctrl+Enter`.
   - The reply appears in the customer's chat.
6. Create a ticket from the conversation. Pending statuses pause the SLA clock, and each pause records a reason.
7. Wrap up with `Ctrl+Shift+W`. The AI proposes the disposition and you accept it with one keystroke. The customer is then asked for feedback.
8. **Supervisor.** Show the live wallboard, the occupancy alarm at 85%, live AI conversations and the approvals queue.
9. **Admin Console.** Show queues, SLA policies, the AI agent and its tools, and language tiers, all versioned.
10. Show yesterday's reconciled numbers in the reports and the Resolution Ledger.

More to show in the Agent Desktop:

- Press `?` for the keyboard scheme and `Ctrl+K` for the command palette.
- Type `/` in the composer for canned responses.
- Switch to *Internal note*. The composer turns amber.
- João's WhatsApp conversation is outside the 24-hour window, so only templates can be sent.
- Fatima writes in Arabic, shown right-to-left.
- Reveal a masked phone number. It asks for a reason and a PIN, lasts 60 seconds, and is audited.
- Use the status-bar Demo menu to drop the connection and walk the degradation ladder.

## Conventions worth knowing

- Demo data lives in `packages/testing/src/fixtures.ts`. Times there are relative to page load, so SLA timers are always live.
- The domain types in `packages/testing/src/domain.ts` are the apps' view model. In live mode each app's `live.ts` adapts the API's responses into them.
- Masking happens on the server. In demo mode the reveal flow is simulated. A card number is never revealable.
- The AI suggests and never autocompletes. Internal notes and public replies always look different.
