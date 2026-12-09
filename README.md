# AKILI — front-end demo

AKILI is a hybrid AI-and-human contact-centre platform for African markets. It covers web chat, WhatsApp and email.

This repository is the **front-end-only demo build**. Every screen runs in the browser on **fictional data**. No services, tenancy, persistence or real AI are connected. The backend build has not started.

The product is specified in `docs/blueprint/` and the architecture decisions are in `docs/adr/`.

## What is here

| App | Path | Dev port | For |
| --- | --- | --- | --- |
| Agent Desktop | `apps/web-agent` | 5173 | Agents: one workspace with inbox, handover context, Customer 360, knowledge and tickets |
| Supervisor | `apps/web-supervisor` | 5174 | Supervisors: live wallboard, agents, queues, approvals, escalations, reports and alerts |
| Admin Console | `apps/web-admin` | 5175 | Administrators: tenant configuration, versioned and applied without a deployment |
| Customer chat (demo) | `apps/widget-web/demo` | 5176 | The demo chat surface (ADR-016). **Not shippable.** |

Shared packages:

- `packages/ui` (`@akili/ui`) — design tokens (light and dark), components, domain widgets such as SLA timers, language tiers and occupancy, charts, and the app shell.
- `packages/testing` (`@akili/testing`) — provisional domain types, fixtures, the simulated network and the cross-tab demo bus.

Stack: React 19, TypeScript, Vite 7, TanStack Router and Query, Tailwind 4, Radix primitives, Zustand, pnpm and Turborepo.

## Run it

You need Node 22 or later and pnpm 10.

```bash
pnpm install
```

The full demo builds every app, assembles them under one origin, and serves them at http://localhost:4300:

```bash
pnpm demo
```

The single origin matters. The live customer → AI → agent journey passes between browser tabs over a local stand-in for the realtime service (BroadcastChannel plus localStorage). Tabs only share that channel when they are on the same origin.

To work on one app with hot reload, run its dev script:

```bash
pnpm dev:agent
```

`pnpm dev:supervisor`, `pnpm dev:admin` and `pnpm dev:widget` work the same way.

In dev mode each app runs on its own port, so the cross-tab journey does not connect between apps. Use the **Demo** menu in the Agent Desktop status bar to simulate a handover instead.

To build everything and check types:

```bash
pnpm build && pnpm typecheck
```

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

- All data lives in `packages/testing/src/fixtures.ts`. Times there are relative to page load, so SLA timers are always live.
- The domain types in `packages/testing/src/domain.ts` are **provisional**. They follow the blueprint and will be replaced by the generated contract types when the backend exists.
- Masking happens on the server in the real system. The demo only simulates the reveal flow. A card number is never revealable.
- The AI suggests and never autocompletes. Internal notes and public replies always look different.
