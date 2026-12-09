# PART VIII — HUMAN AGENT ARCHITECTURE

**Scope:** `web-agent`, `web-supervisor`, `svc-realtime`, `svc-presence`, `svc-agent-assist`, and the AI-to-human handover contract owned jointly by `svc-ai-orchestrator` and `svc-routing`.
**Conforms to:** Part 0 (binding). Service names, event names, stack choices, tiers and SLOs below are those of Part 0 §0.3, §0.5, §0.7, §0.9, §0.10 and §0.11.

---

## 8.1 Design thesis

The Agent Desktop is where the platform's value is realised or lost. Every other part of this blueprint — carrier abstraction, the Speech Router, the routing engine, the Resolution Ledger — is invisible to the person who actually resolves the contact. The buyer evaluates us on telephony economics and residency; the *user* evaluates us on whether the screen in front of them makes a hard shift survivable. Renewal is decided by the second group.

Three hard requirements. They are not goals; they are acceptance criteria, and each one kills a class of designs.

**R1 — An agent must never switch systems to resolve a contact.** No second tab for the CRM, no separate softphone application, no separate ticket tool, no separate knowledge portal, no spreadsheet for dispositions. Every fact needed to resolve the contact, and every action needed to close it, is reachable inside `web-agent`. Where the fact lives in a customer's core banking, billing, policy admin or player-account system, it arrives through `svc-integration` and is rendered in the Customer Context Pane — the agent does not know or care which system it came from.

*Derivation:* this forces (a) an embedded softphone rather than a companion app, so voice controls live in the same DOM as the case; (b) a federated read model in `svc-customer` rather than a nightly sync, because a stale balance is worse than no balance; (c) an extension surface — panels, actions, context providers — declared as tenant configuration in `svc-config`, because no vertical's system-of-record list is knowable in advance (Part 0 §0.2 principle 1); (d) ticketing as a *connective layer* inside the same workspace, per the Universal Work Item (§0.8), not a separate application with its own inbox.

**R2 — On handover the customer must never repeat their story.** If a customer spends four minutes with the AI establishing who they are, which transaction is disputed and what they have already tried, and the human agent opens with "how can I help you today?", the AI layer has *destroyed* value rather than created it: it has added four minutes to a contact that a human would have handled in six. Repetition is the single most reliable driver of CSAT collapse in AI-fronted service, and it is the failure mode buyers have already been burned by.

*Derivation:* handover is a **typed, versioned, contract-tested payload** — the Handover Context Package (§8.5.2) — not a note field. Its completeness is asserted in CI (§8.14). It is rendered for absorption in under ten seconds, which is a UI budget with a measurement method, not a slogan. And because §0.10 rule 6 makes escalation unconditional, the package must be constructible *at any point in the AI turn*, including mid-sentence, from state that is already durable. Nothing in the package may require an extra LLM call on the critical path that is not already speculatively warm.

**R3 — It must work on a low-spec BPO desktop over an unreliable African connection.** The reference machine is a five-year-old Windows box with 4 GB RAM, an integrated GPU, a 1366×768 panel and Chrome kept a few versions behind by a locked-down IT policy, sharing a contended site link, sometimes on LTE failover. A desktop that needs 8 GB and a stable 5 Mbps link is unsellable to exactly the BPO segment that represents our largest seat counts.

*Derivation:* this is the constraint that most shapes the code. It forces a hard initial-payload budget, virtualised lists everywhere, a single multiplexed real-time transport rather than per-feature sockets, server-side rendering of expensive aggregates into pre-shaped read models, an explicit and *tested* degradation ladder, and a documented order in which features are sacrificed as bandwidth falls. It also forces us to reject the comfortable pattern of a rich client that holds all conversation state in memory: with twenty open conversations that pattern exceeds the memory budget on its own.

A fourth requirement is implied by Part 0 §0.10 and stated here for completeness: **R4 — the desktop is an audit surface.** Disclosure delivery, authentication method, masked-field reveals, tool-call side effects, monitor/barge sessions and suggestion acceptance are all recorded. The desktop is not just where work happens; it is where the evidence that the work was done lawfully is produced.

---

## 8.2 Performance and environment constraints

### 8.2.1 Reference environments

| Class | Spec | Population | Support level |
|---|---|---|---|
| **Floor (P0 target)** | 4 GB RAM, dual-core, 1366×768, Chrome 111–120, contended 2 Mbps site link, 80–200 ms RTT to cell | Large BPO floors, tier-2 city sites | Full function. All budgets below are stated against this machine. |
| Typical | 8 GB, quad-core, 1920×1080, current Chrome/Edge, 10 Mbps+ | In-house banking/telco/insurance teams | Full function plus optional panels |
| Constrained | 4 GB, LTE/tethered, 200–500 ms RTT, packet loss > 2% | Remote/home agents, WAH programmes | Degraded ladder §8.2.4 |
| **Unsupported** | Chrome ≤ 109, Windows 7, < 3 GB RAM, < 1280 px width | — | Blocked at login with a specific, actionable message |

The Chrome ≤ 109 exclusion is load-bearing and must be sold, not discovered. Windows 7 machines cannot exceed Chrome 109, and the Part 0 §0.3 frontend stack (Tailwind 4) requires modern CSS features that ship from Chrome 111. This is flagged as an inconsistency in the covering note. The pre-sales site survey must include browser and OS inventory; a `web-agent` **Environment Readiness Check** — a static page requiring no authentication that reports RAM, browser version, resolution, WebRTC capability, jitter, loss and RTT to the nearest media edge — is a V1 deliverable and a sales tool.

### 8.2.2 Budgets

| Budget | Floor target | Hard fail | Measurement |
|---|---|---|---|
| Initial JS + CSS transfer (login → ready-for-work) | ≤ 450 KB gzip | 700 KB | CI bundle gate on every PR |
| Time to interactive shell, cold cache, 2 Mbps | ≤ 4.0 s | 6.0 s | Lighthouse + WebPageTest profile `bpo-floor` |
| Time to interactive shell, warm cache | ≤ 1.2 s | 2.0 s | same |
| Time to ready-for-work (presence attached, socket up, queues subscribed) | ≤ 6.0 s cold | 9.0 s | synthetic agent in CI |
| Screen-pop: work item offered → context rendered | p95 ≤ 1.0 s | 2.0 s | RUM, per tenant |
| Handover Context Package render (critical fields) | p95 ≤ 1.5 s | 2.5 s | RUM |
| Steady-state JS heap, 1 active + 20 open conversations | ≤ 350 MB | 500 MB | nightly soak, headless Chrome, 4 GB cgroup |
| Steady-state bandwidth, digital only, per agent | ≤ 12 kbps mean, ≤ 60 kbps peak | 100 kbps | socket accounting on `svc-realtime` |
| Steady-state bandwidth, one Opus voice leg | 24–40 kbps per direction (Opus 24 kbps target, DTX on) | 64 kbps | LiveKit stats |
| Interaction latency, local UI action (tab switch, canned response insert) | ≤ 100 ms | 200 ms | RUM long-task budget |
| Long tasks blocking the main thread | none > 200 ms | 500 ms | RUM |
| Full-page reload frequency in an 8 h shift | 0 | — | session telemetry |

The memory budget is the one that dictates architecture. Twenty open conversations at full fidelity — complete message history, attachments, transcript segments, assist suggestions, customer profile — will not fit. The rules:

- Only the **active** conversation holds a full hydrated model. Background conversations hold a *header projection*: identity, channel, unread count, SLA state, last-message preview, sentiment, compliance flags. That is a bounded object of a few hundred bytes.
- Message history is windowed. The last 50 messages are held; older history is fetched on scroll and evicted behind the window. Virtualised list rendering throughout — inbox, timeline, transcript, ticket list, knowledge results.
- Transcript segments for a live voice call are held for the current call only, capped at a rolling 15-minute window in memory with the remainder available from `svc-transcript` on demand.
- Attachments and recordings are never buffered in the page; they stream from R2 via short-lived signed URLs issued by `svc-recording` (playback authorisation is that service's responsibility, not the desktop's).
- A conversation backgrounded for more than 10 minutes is dehydrated to its header projection and re-hydrated on activation. The re-hydration must be indistinguishable from a tab switch at the budget above, which means the projection is served from a pre-shaped read model, not assembled from six API calls.

### 8.2.3 Transport

One multiplexed WebSocket per agent session to `svc-realtime`, carrying every subscription the desktop needs: presence, work-item offers, message arrival, transcript partials, assist suggestions, SLA ticks, supervisor directives, config invalidations. Per-feature sockets are prohibited — on a contended link each additional socket adds handshake cost, head-of-line risk and a separate reconnect storm.

| Property | Decision |
|---|---|
| Protocol | WebSocket, binary frames, per-message deflate; SSE fallback for read-only streams where a corporate proxy blocks upgrade |
| Framing | Envelope with `subscription`, `seq`, `type`, `payload`; server-assigned monotonic `seq` per subscription |
| Reconnect | Exponential backoff with jitter, 0.5 s → 30 s cap; resume by `(session_id, last_seq)` against a Valkey-backed replay buffer holding 120 s per subscription |
| Gap handling | If replay is impossible (buffer expired), the client is told to resynchronise the affected subscription only — never a page reload |
| Heartbeat | Client ping every 15 s; server declares the session stale at 45 s and notifies `svc-presence` |
| Coalescing | Server-side coalescing on high-frequency subjects: SLA ticks at 1 Hz, queue statistics at 2 s, wallboard aggregates at 5 s, transcript partials at 200 ms or on word boundary |
| Backpressure | Per-subscription drop policy declared in the contract: SLA ticks and queue stats are *lossy latest-wins*; message arrival and work-item offers are *lossless* and will block rather than drop |
| Fan-out ceiling | 3,000 concurrent agent sessions per `svc-realtime` pod at the floor profile (§8.12) |

Work-item *offers* deserve a specific note. An offer delivered late or not at all is an abandoned call. Offers therefore travel over the lossless class **and** are re-asserted by `svc-routing` on a 2 s cadence until acknowledged or the offer timer expires, and the desktop's offer acknowledgement is idempotent. If the socket is down at offer time, `svc-presence` has already marked the agent unreachable and `svc-routing` will not have selected them — the socket state *is* the routability signal, not a separate reachability probe.

### 8.2.4 Degradation ladder — what is sacrificed, in order

Degradation is driven by a client-side network quality estimator (RTT, jitter, loss, socket send-queue depth, and for voice the LiveKit connection score) and is announced to the agent in the global status bar with a plain-language reason. The order is fixed and is a product decision, not an emergent behaviour.

| Level | Trigger | Sacrificed | Preserved |
|---|---|---|---|
| **L0 Normal** | Loss < 1%, RTT < 150 ms | — | Everything |
| **L1 Trim** | Loss 1–3% or RTT 150–300 ms | Avatars and images downgraded to initials; presence animations off; wallboard sparklines off; typing indicators throttled to 2 s; transcript partials coalesced to 500 ms | All function |
| **L2 Assist-lean** | Loss 3–6% or RTT 300–600 ms | Live transcript display drops to final segments only; proactive knowledge surfacing off (on-demand search retained); sentiment resolution drops from per-turn to per-minute; auto-summary deferred to end of interaction | Voice quality, message delivery, suggestions on explicit request |
| **L3 Voice-priority** | Voice call active and connection score degrading | Digital concurrency reduced to zero (no new digital offers); all assist streams paused; customer context pane stops background refresh; screen recording (if enabled) suspended | The call, its controls, disposition capture, and the Handover Context Package already delivered |
| **L4 Survival** | Socket down or loss > 10% | Real-time subscriptions suspended; no new offers; UI enters read-only-plus-queue mode | Local draft persistence, disposition capture, notes, wrap-up — all queued to IndexedDB with an idempotency key and flushed on recovery |
| **L5 Offline** | No connectivity | Everything network-dependent | The page stays loaded and usable for note-taking and disposition of the interaction in hand; a visible banner states what is queued and what is lost |

The rule that governs the whole ladder: **voice media outranks everything, and agent-authored work outranks everything else.** An agent must never lose typed notes, a drafted email or a disposition to a network event. All three are written to IndexedDB on a debounce and replayed with idempotency keys. Conversely, the desktop never operates as an offline-first application in the general sense: routing decisions, authentication state and tool calls require the server, and pretending otherwise would produce split-brain assignment. Offline mode is a *containment* mode, not a *working* mode.

### 8.2.5 The softphone question

Three candidate designs were considered.

| Option | Verdict | Reasoning |
|---|---|---|
| **In-browser WebRTC into the LiveKit SFU** | **Chosen for MVP and V1** | Zero install and zero desktop-support burden — decisive for BPOs with locked-down images and for a bootstrapped team with no Windows packaging expertise. It also means one media plane for PSTN and WebRTC (Part 0 §0.3: Kamailio + LiveKit SIP), so a call and a widget call are the same object. Opus with DTX at 24 kbps survives the floor link. Cloudflare Realtime TURN handles symmetric-NAT and proxy-hostile networks (§0.3). |
| Third-party desktop softphone (Zoiper, Bria, MicroSIP) with CTI screen-pop | Rejected | Violates R1 outright: two applications, two states, a CTI bridge to keep in sync, and a permanent class of "the call is up but the screen didn't pop" tickets. Also forfeits DTMF masking control and recording-boundary control, which is where the PCI SAQ-A lever lives (Part 0 D7). |
| **Tauri 2 wrapper (Part 0 §0.3, V2)** | **Adopted at V2, for specific capabilities only** | Not adopted for the softphone itself — the wrapper hosts the *same* web application and the *same* WebRTC stack. It exists for what a browser cannot do: USB headset device selection and hook-switch/mute-button control (HID), enforced device pinning, screen recording for QA, a hardened kiosk mode with no address bar, local crash and network diagnostics, single-sign-on via OS credentials, and auto-update. Tauri over Electron on the 4 GB constraint (§0.3). |

Consequences of the in-browser choice that must be engineered rather than hoped for:

- **Device management is weak in the browser.** Headset selection is possible; hook-switch and mute-button events largely are not. Until V2, mute is a UI action and a hardware mute is invisible to us — which means the "customer cannot hear you" failure must be detected by a local audio-level meter and surfaced as a persistent warning, not left to the agent.
- **Chrome autoplay and permission policy** requires a one-time gesture per session to arm audio output; the desktop performs this during the ready-for-work handshake so it never happens on an inbound call.
- **Media quality telemetry is mandatory.** Per-call MOS estimate, jitter, loss and connection score stream to `svc-analytics` and are attached to the interaction. Voice quality complaints are otherwise unarbitrable, and on African links they will be frequent and often not ours.
- **Tab discipline.** A single-tab lock (BroadcastChannel plus a server-side session claim) prevents two tabs racing for the same agent session; a second tab is demoted to read-only with a clear message. Two tabs both holding a media session on a 4 GB machine is the most common cause of desktop-side call failure in this class of product.
- **Battery and thermals** on low-end laptops: audio processing pinned to a worker, no animation during an active call, and a documented CPU ceiling of 35% of one core for the media path.

---

## 8.3 Information architecture

### 8.3.1 Workspace layout

The workspace is a fixed five-region shell. Regions do not move; density does. At 1366×768 the layout is exact, not "responsive best effort" — this resolution is the design target, and wider screens gain width, not new regions.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ GLOBAL BAR   AKILI │ org ▾ │ ⏱ 07:12 SLA │ 😐 −0.2 │ ⚑ PCI  RG │ ● Available ▾ │
├──────────┬───────────────────────────────────────────────┬───────────────────┤
│ WORK     │  ACTIVE INTERACTION                            │ CONTEXT / ASSIST  │
│ LIST     │  ┌──────────────────────────────────────────┐  │ ┌───────────────┐ │
│          │  │ ▸ HANDOVER SUMMARY  (AI → you, 14:02)    │  │ │ Amina Okoye   │ │
│ ▸ Offered│  │   Wants: dispute 12,500 NGN debit        │  │ │ VIP ▮ Verified │ │
│  (1) 08s │  │   Established: identity (OTP), txn ref   │  │ │ en-NG · Lagos  │ │
│ ─────────│  │   Attempted: 2 KB articles, txn lookup   │  │ ├───────────────┤ │
│ ▸ Active │  │   Failed: refund tool = Tier 3, blocked  │  │ │ Balance  ▮▮▮  │ │
│  💬 Amina│  │   Outstanding: refund decision + reason  │  │ │ Open tickets 2│ │
│  ☎ +234… │  ├──────────────────────────────────────────┤  │ │ Last contact  │ │
│  ✉ 4 new │  │  TRANSCRIPT / MESSAGE STREAM              │  │ │  3d ago chat  │ │
│ ─────────│  │  🤖 AI  14:00  I can see the debit of …   │  │ ├───────────────┤ │
│ ▸ Parked │  │  👤 Cust 14:01  I want a person.          │  │ │ TIMELINE      │ │
│  🎫 #4471│  │  ⟶ handover: explicit request             │  │ │ ▪ chat 3d     │ │
│ ─────────│  │                                           │  │ │ ▪ call 11d    │ │
│ ▸ My     │  ├──────────────────────────────────────────┤  │ ├───────────────┤ │
│   tickets│  │  COMPOSER / CALL CONTROLS                 │  │ │ ASSIST        │ │
│   (12)   │  │  [ suggestion ▾ ]  [ canned ]  [ KB ]     │  │ │ NBA: offer    │ │
│          │  │  ┌──────────────────────────────────┐     │  │ │  provisional  │ │
│          │  │  │                                  │ Send│  │ │  credit ▸     │ │
│          │  │  └──────────────────────────────────┘     │  │ │ KB: Disputes  │ │
│          │  └──────────────────────────────────────────┘  │ │  §4 [cite]    │ │
├──────────┴───────────────────────────────────────────────┴─┴───────────────┴─┤
│ STATUS BAR  ⬤ connected 74ms │ L0 │ audio ok │ occupancy 76% │ AHT 5:12 │ ⌨ ? │
└──────────────────────────────────────────────────────────────────────────────┘
```

| Region | Contents | Width at 1366 | Collapsible |
|---|---|---|---|
| **Global bar** | Tenant/organization selector, always-visible interaction facts (§8.3.4), agent state control, notification bell, search, help | full, 48 px high | No |
| **Work list** | Grouped list: Offered (with countdown), Active, Parked, Follow-ups due, My tickets, My approvals. Filter and sort per group. Virtualised. | 220 px | Yes → 56 px icon rail |
| **Active interaction pane** | Handover summary (collapsible, expanded by default on a handed-over interaction), message/transcript stream, composer or call controls, disposition drawer | flex, min 560 px | No |
| **Context / Assist pane** | Tabbed: Customer 360, Timeline, Tickets, Knowledge, Assist, Notes, Compliance | 340 px | Yes → overlay drawer |
| **Status bar** | Connection quality and degradation level, audio device health, occupancy, rolling AHT, shortcut help | full, 28 px | No |

At widths below 1280 px the Context pane becomes an overlay drawer rather than a column, and below 1024 px (tablet, supervisor walking the floor) the work list becomes a sheet. `web-agent` is not designed for phones; the mobile surface is `web-supervisor` at V2 (React Native, §0.3).

### 8.3.2 Screen-pop behaviour

Screen-pop is the moment the product is judged. The contract:

| Phase | Timing | Behaviour |
|---|---|---|
| **Pre-pop (speculative)** | On `akili.routing.work_item.offered` for *any* eligible agent in the selection set, before assignment | `svc-routing` includes a `context_digest` in the offer. The desktop pre-fetches the customer header projection and the Handover Context Package summary into an inactive buffer. Cost is bounded: at most 3 candidate offers pre-warmed. |
| **Offer** | Immediately | Offer card appears in the work list and, if configured, as a modal with a countdown; audible alert; for voice, ringtone through the selected output device. Auto-answer is a per-queue configuration in `svc-config` (BPO floors overwhelmingly use auto-answer for voice). |
| **Pop** | On accept, or on auto-answer at t=0 | The interaction becomes active. **Critical fields render first**: customer identity, verification state, channel, SLA timer, reason for arrival, handover summary heading, compliance flags. Budget p95 ≤ 1.0 s. |
| **Hydration** | Progressive, after pop | Full history, timeline, external system reads, knowledge pre-fetch, entitlements. Each panel renders its own skeleton and its own error state; no panel can block the pop. |
| **Failure** | Any panel timing out at 3 s | The panel shows a retry affordance and the reason ("core banking read timed out"). The interaction remains fully workable. A screen-pop is never blocked by an integration. |

Auto-answer with a *zero-delay* pop is dangerous on a slow machine: the agent is talking before they can see. The rule is a configurable **pop-lead** of 0–3 s (default 1.5 s on voice) during which the agent hears a whisper announcement or a tone and the critical fields are already on screen. This is also the window in which the AI whisper briefing (§8.5.4) is played.

### 8.3.3 Multi-interaction handling — stack, not tabs

Browser-style tabs across the top were rejected. At the floor resolution, ten tabs are unreadable, and tabs imply equal weight between a live voice call and an email draft, which is false. The model is a **single active interaction plus a prioritised stack**, expressed in the work list:

- Exactly one interaction is *active* (hydrated, in the centre pane). Voice, when present, is always active and cannot be backgrounded while connected — a call is not a tab.
- All other assigned interactions are *stacked*: header projections in the work list, sorted by a computed urgency (SLA remaining, customer waiting-for-reply duration, priority, VIP), with an unmistakable indicator when a customer is waiting on the agent.
- **Parked** is a distinct state (Part 0 §0.8 `parked`), used for interactions awaiting a third party. Parked items do not consume concurrency and do not accrue "customer waiting" time; they carry a required follow-up timestamp.
- Switching is keyboard-driven: `Alt+1..9` to a stack slot, `Ctrl+]` / `Ctrl+[` to cycle, `Ctrl+K` to a command palette that also searches customers, tickets and knowledge.
- A hard cap on stack size is enforced by `svc-presence` concurrency (§8.9), not by the UI. The UI's job is to make an oversubscribed agent visible to their supervisor, which it does by turning the occupancy indicator in the status bar amber at 85% (§8.9.3).

### 8.3.4 Always visible, regardless of channel

These seven facts are rendered in the global bar or the active pane header for every interaction type. They do not move, do not collapse, and do not depend on the channel.

| Fact | Source | Rendering rule |
|---|---|---|
| **Customer identity** | `svc-customer` | Name + segment badge + preferred language + a *masked* primary identifier. "Unknown caller" is an explicit, differently-styled state, never a blank. |
| **Verification state** | `svc-customer` / `svc-ai-orchestrator` | Three states only: Verified (with method and time), Partially verified (with what is missing), Unverified. Colour plus icon plus text — never colour alone (§8.11). |
| **SLA timer** | `svc-sla` | Counts down, not up. Amber at 25% remaining, red at breach-imminent, distinct style post-breach. Paused state is visually explicit with the pause reason. |
| **Sentiment** | `svc-agent-assist` | Current value **and** direction of travel over the interaction. A snapshot is close to useless; the trajectory is the actionable signal. |
| **AI summary** | `svc-ai-orchestrator` | Present on every AI-touched interaction. Collapsed to one line after the agent has expanded it once; expansion state is per-interaction, not global. |
| **Compliance flags** | `svc-guardrail` / `svc-compliance` | Pinned chips: PCI window active, recording state, RG/vulnerability signal, AML flag, legal-threat flag, consent restriction, jurisdiction. Non-dismissible while active. |
| **Channel and queue** | `svc-routing` | Channel icon, queue name, and for BPO tenants the **organization** (end-client) name and branding — an agent handling three end-clients must never mis-brand a reply. |

---

## 8.4 The unified interaction surface

One component tree renders every interaction type. Divergence between channels lives in data, not in code branches: `gw-channel` and `gw-voice` publish a **channel capability descriptor**, and the interaction surface is a function of that descriptor plus the work-item type. Adding a channel adds a connector and a descriptor (Part 0 §0.8) — it does not add a screen.

### 8.4.1 Channel capability matrix

`Y` = supported, `—` = not applicable, `P` = partial/provider-dependent, `V2` = deferred.

| Capability | Voice (PSTN) | Voice (WebRTC) | Web chat | WhatsApp | SMS | Email | Social DM | Ticket |
|---|---|---|---|---|---|---|---|---|
| Real-time turn stream | Y | Y | Y | Y | Y | — | Y | — |
| Typing indicator | — | — | Y | P | — | — | P | — |
| Read receipts | — | — | Y | Y | P | — | P | — |
| Rich media out | — | — | Y | Y | P | Y | P | Y |
| Attachments in | — | — | Y | Y | — | Y | Y | Y |
| Structured replies (buttons/lists) | — | — | Y | Y | — | — | P | — |
| Templated/pre-approved messages required | — | — | — | **Y** (outside window) | — | — | P | — |
| Session window constraint | — | — | — | **24 h** | — | — | P | — |
| Hold | Y | Y | — | — | — | — | — | — |
| Mute | Y | Y | — | — | — | — | — | — |
| Blind transfer | Y | Y | Y | Y | Y | Y | Y | Y |
| Warm/consult transfer | Y | Y | Y | P | — | — | P | Y |
| Conference | Y | Y | V2 | — | — | — | — | — |
| DTMF send | Y | Y | — | — | — | — | — | — |
| DTMF masking window | **Y** | **Y** | — | — | — | — | — | — |
| Recording pause/resume | Y | Y | — | — | — | — | — | — |
| Live transcript | Y | Y | — | — | — | — | — | — |
| Co-browse / screen share | V2 | V2 | V2 | — | — | — | — | — |
| Send-later | — | — | — | P | Y | Y | P | Y |
| Approval-before-send | V2 | V2 | Y | Y | Y | Y | Y | Y |
| Threading/quoting | — | — | — | P | — | Y | — | Y |
| Concurrency cost (default) | 1.0 | 1.0 | 0.25 | 0.25 | 0.2 | 0.15 | 0.25 | 0.1 |

The descriptor drives control rendering, validation, and the composer's affordances. A WhatsApp conversation outside its 24-hour window shows a template picker rather than a free-text box, with the reason stated — the agent is never allowed to type a message that will be rejected by the provider and silently lost. Gambling-vertical tenants have WhatsApp constrained to service-only by a hard policy guard in `gw-channel` (Part 0 §0.4); the desktop renders that constraint rather than re-implementing it.

### 8.4.2 Per-channel control sets

**Voice call controls.** Answer / reject (with reason code); hold with hold-music and a visible hold timer plus an escalating reminder at 45 s and 90 s; mute with a local audio-level meter so a muted agent talking is detected; **transfer** in three forms — blind (to queue, agent, external number, or IVR node), warm/consult (consult leg with the customer on hold, then complete or cancel back), and conference (add a third leg, per-leg mute and drop); DTMF keypad with a **masked-entry mode** that suppresses both recording and transcript for the window and emits `akili.voice.dtmf.masked`; recording pause/resume with a mandatory reason where tenant policy requires one, and a persistent recording-state indicator; hangup with a confirmation only when a disposition is outstanding; **disposition** capture (mandatory or optional per queue) with a searchable disposition tree from `svc-config` and an AI-proposed default (§8.6); after-call work timer with a per-queue cap and a visible countdown; callback scheduling; number-to-clipboard and click-to-dial on any rendered number.

**Chat controls.** Composer with markdown-lite, emoji and file attach; **canned responses** with `/` trigger, per-tenant and per-organization scoping, placeholder substitution from the customer profile, and a hard rule that a canned response with unfilled placeholders cannot be sent; assist suggestion insert (§8.6); typing indicator emitted on real keystrokes only (never synthesised while the agent is idle — customers learn to distrust it); read receipts; transfer to queue/agent with a context note; **customer-visible transition message** on transfer, from an approved set; end-chat with a configurable post-chat survey trigger; transcript email to the customer; co-browse and screen share at V2 (LiveKit data channel plus a DOM-diff renderer, with a mandatory customer consent gesture and field-level masking).

**Email controls.** Reply / reply-all / forward with correct header handling; quoting with a collapse-quoted-history control and a configurable quote style per organization; rich-text composer constrained to a tenant-approved subset (inline CSS is generated server-side by `svc-email`, never authored by the agent); attachments with size and type policy enforced client-side *and* server-side; templates and signatures resolved per organization and per language; **send-later** with the tenant's business-hours calendar applied; **submit for approval**, which routes an `approval` work item (Part 0 §0.8) to a supervisor queue and shows the draft as pending with the approver and elapsed time; save-draft with autosave to IndexedDB and server-side draft persistence; thread merge and split; original-source view (raw MIME headers) for the small number of agents who need it; **bounce and DMARC state** shown inline on the message, because a silently bounced reply is indistinguishable from an ignored customer.

**Ticket controls.** Status transition constrained to the tenant's configured state machine from `svc-config` with the reason field required where declared; assignment to agent/team/queue; priority with a justification when overridden; custom fields rendered from the tenant schema with client-side validation generated from the same JSON Schema the API enforces; linked tickets (parent/child, duplicate, related); merge and split with an explicit preview of what moves; internal comment versus public reply as a *visually unmistakable* toggle — this is the single most common and most damaging agent error in ticketing products, and the composer changes colour and label, not merely a checkbox; watchers; attachments; time logging; SLA panel showing every applicable policy, its timer and its next escalation; task checklists from a vertical pack.

**Universal controls** present on every channel: hold-the-work (park with reason and follow-up time), transfer, escalate to supervisor, add tag, add note (internal), link to ticket, create ticket, request approval, flag for QA, mark compliance signal, invoke a Tier-2/3 tool (with the approval path where required), and end/close with disposition.

---

## 8.5 AI-to-human handover

This is the mechanism that makes or breaks the hybrid proposition. Everything else in this part supports it.

### 8.5.1 Trigger taxonomy

Handover is decided by `svc-ai-orchestrator` (Part 0 §0.5) on a fixed evaluation order. **Pre-emptive** triggers stop the AI mid-turn: generation is aborted, any partial TTS is cut at the next frame boundary, and no further tool calls are made. **End-of-turn** triggers allow the current utterance to complete before transfer. Order matters: guardrail and explicit-request evaluation precede response generation (Part 0 §0.10 rules 6 and 7).

| # | Trigger | Signal source | Default threshold | Configurable | Timing | Notes |
|---|---|---|---|---|---|---|
| 1 | **Guardrail hard interrupt** | `svc-guardrail` → `akili.ai.guardrail.triggered` | Any detection: self-harm, vulnerability, RG, AML, fraud, legal threat, regulator complaint | Detector sensitivity per tenant; **the interrupt itself is not disableable** | **Pre-emptive**, evaluated before generation | Routes to a *qualified* skill, not the general queue. Protocol script from the vertical pack. §0.10 rule 7. |
| 2 | **Explicit customer request** | `svc-ai-orchestrator` intent classifier + phrase bank per language, plus channel affordance (IVR `0`, chat "talk to human" button) | Single unambiguous request | **Not configurable — no retention loop, no "let me try once more"** | **Pre-emptive**, immediate | §0.10 rule 6. Detection must work in every supported language including the T4 phrase bank. A missed request is a P1 defect. |
| 3 | **Tier 4 tool required** | `tool-sdk` risk tier | Any Tier 4 intent (self-exclusion reversal, KYC/AML decision, vulnerability determination, account closure) | Tool→tier mapping is fixed; tenant may add tools at Tier 4, never remove | **Pre-emptive** | AI must not even collect inputs where collection itself implies a decision. |
| 4 | **Tier 3 tool without autonomous grant** | `tool-sdk` + tenant tool policy | Any Tier 3 call where autonomous execution is not granted, or amount > ceiling | Per tool, per amount ceiling, per organization | End-of-turn (AI may state that it is bringing in a colleague) | Produces either a handover or an `approval` work item, depending on tenant policy. |
| 5 | **Confidence below threshold** | `svc-ai-orchestrator` calibrated confidence with declared basis (§0.10 rule 3) | 0.62 for a resolution-bearing turn; 0.75 where a Tier-1/2 tool is involved | Per tenant, per intent, per language, per channel | End-of-turn | Emits `akili.ai.confidence.below_threshold`. Thresholds are *lowered* automatically for T3 languages (§0.9). |
| 6 | **Language tier T4 or detected-language mismatch** | `svc-language` | Tier = T4, or detected language ≠ session language with confidence > 0.8 | Tier registry is platform-owned; per-tenant overrides require an ADR | **Pre-emptive** | §0.9 enforcement rule: AI acknowledges from a curated phrase bank and routes with `required_language` set. Attempting resolution is a defect, not a degradation. |
| 7 | **Sentiment / frustration trajectory** | `svc-agent-assist` sentiment series + `svc-ai-orchestrator` | Sentiment < −0.4 **and** falling across 3 consecutive customer turns; or any single turn < −0.7; or voice prosody anger score > 0.75 sustained 4 s | Per tenant, per queue | End-of-turn, except the single-turn case which is pre-emptive | Trajectory, not snapshot. A customer who starts angry and is calming should not be escalated. |
| 8 | **Repeated AI failure / loop detection** | `svc-ai-orchestrator` turn state | Same intent classified 3 times consecutively; or 2 failed tool attempts on the same tool; or semantic similarity > 0.9 between the AI's last 3 responses; or customer restates the same request twice | Counts per tenant | End-of-turn on count, pre-emptive on the similarity detector | The similarity detector is the one that catches the "I'm sorry, could you rephrase" death spiral. |
| 9 | **Sensitive transaction context** | `svc-guardrail` PAN/PII detection, or intent class flagged sensitive | Any PAN, full account number, or credential spoken/typed in a non-masked window | Per tenant, per vertical | **Pre-emptive** | The DTMF-masking path (§0.10, D7) is preferred over handover where the tool supports it. |
| 10 | **Compliance / regulatory trigger** | `svc-compliance` jurisdiction policy | Jurisdiction requires human handling for the intent (e.g. complaint intake under a regulator's rules; credit decisioning) | Per jurisdiction, per intent — platform-maintained matrix, tenant-extensible | **Pre-emptive** | Distinct from #1: this is *rule-based*, not detector-based. |
| 11 | **VIP / segment rule** | `svc-customer` segment + tenant policy | Segment in tenant's `human_first` list | Per segment, per organization, per channel, per time-of-day | Pre-emptive at session start (AI may still greet and disclose) | Some tenants want VIPs never to meet the AI; some want AI triage then human. Both are configurations. |
| 12 | **Skill requirement beyond AI scope** | Intent → skill map in `svc-config` | Intent's required skill not in the AI agent's declared capability set | Per AI agent version | End-of-turn | The AI agent's capability set is a versioned artefact in `svc-aiops`. |
| 13 | **Tenant policy / business rule** | `svc-workflow` | Any rule expressible in the workflow engine (time of day, campaign, channel, product, contract clause) | Fully | Configurable per rule | Escape hatch for the long tail. |
| 14 | **Agent- or supervisor-requested pull-back** | `web-agent` / `web-supervisor` | Manual | Permission-gated | **Pre-emptive** | A supervisor watching a live AI conversation can seize it. Emits `akili.ai.handover.requested` with `reason=pull_back`. |
| 15 | **Timeout / stall** | `svc-ai-orchestrator` | No progress toward resolution in 6 turns or 4 min (chat) / 3 min (voice); or AI response latency breach > 3× SLO twice | Per channel | End-of-turn | Prevents an indefinite AI hold on a contact. |
| 16 | **Upstream AI dependency failure** | `gw-llm` / `svc-speech` fallback chain exhausted | Fallback chain exhausted, or budget hard-stop reached (§0.10 rule 9) | Budgets per tenant | **Pre-emptive** | §0.2 principle 6: every AI dependency's fallback ends in "route to human". |

Every trigger emits `akili.ai.handover.requested` carrying `reason_code`, `trigger_id`, `pre_emptive`, `confidence`, `required_skills`, `required_language`, `priority_adjustment` and the Handover Context Package reference. `svc-routing` consumes it and creates or re-prioritises the work item. Trigger firing rates, per reason code, per tenant, are a first-class `svc-aiops` metric: a tenant whose escalations are 60% loop-detection has a knowledge gap, and that is a report we sell.

### 8.5.2 The Handover Context Package

The payload the human receives. It is a versioned contract in `packages/contracts`, produced by `svc-ai-orchestrator`, persisted against the conversation by `svc-conversation`, and referenced by the work item's `routing_context` (Part 0 §0.8). It is constructible from durable state at any instant — no field may require an LLM call that has not already been produced or speculatively warmed.

| # | Field group | Contents | Source | Required | Latency class |
|---|---|---|---|---|---|
| 1 | **Conversation history** | Complete ordered turn list with speaker role (`customer`, `ai_agent`, `human_agent`, `system`), timestamps, channel, and **AI turns explicitly marked** with model, prompt version and confidence | `svc-conversation` | Yes | Progressive (last 20 turns critical) |
| 2 | **Structured AI summary** | Five named slots, never free prose: **Wants** (customer's goal in their terms), **Established** (facts confirmed, each with provenance), **Attempted** (actions taken), **Failed** (what did not work and why), **Outstanding** (what remains) | `svc-ai-orchestrator`, maintained incrementally each turn | **Yes** | Critical — must be pre-computed |
| 3 | **Intents** | Primary and secondary intents with confidence and classifier version; intent history if it changed mid-conversation | `svc-ai-orchestrator` | Yes | Critical |
| 4 | **Sentiment trajectory** | Time series of per-turn sentiment with the interpolated trend line and inflection points annotated with the turn that caused them; for voice, prosody-derived arousal series | `svc-agent-assist` | Yes | Critical (sparkline) |
| 5 | **Customer profile** | Identity, segment, VIP, tenure, preferred language and dialect, consent state, contactability restrictions, accessibility needs | `svc-customer` | Yes | Critical |
| 6 | **Customer 360 slice** | Only the entities relevant to the detected intent — the disputed transaction, the open policy, the failing service line — not the whole record | `svc-customer` + `svc-integration` | Yes | Progressive |
| 7 | **Authentication state** | Level achieved, **method used** (OTP to which masked destination, KBA questions passed/failed, device trust, voice biometric score), timestamp, expiry, and what step-up remains for the pending action | `svc-customer` / `svc-ai-orchestrator` | **Yes** | Critical |
| 8 | **Tool call ledger** | Every call: tool name, risk tier, parameters (redacted per policy), result, latency, success/failure, **and any side effect** — with an explicit `side_effect_occurred` boolean so the agent knows whether an action already landed | `svc-ai-orchestrator` → `akili.ai.tool_call.executed` | **Yes** | Critical |
| 9 | **Knowledge offered** | Articles and chunks surfaced to the customer, with versions and citation anchors, and whether the customer indicated they had already tried them | `svc-rag` / `svc-knowledge` | Yes | Progressive |
| 10 | **Escalation reason, in plain language** | One or two sentences a human reads, generated from the reason code and context, plus the machine `reason_code` | `svc-ai-orchestrator` | **Yes** | Critical |
| 11 | **Recommended next action** | The AI's proposal for what the human should do, with its basis and its confidence, explicitly labelled as a suggestion | `svc-agent-assist` | Yes | Critical |
| 12 | **Compliance flags** | Active guardrail signals, disclosure record reference, recording state, PCI window history, jurisdiction, retention class, consent limitations, RG/vulnerability markers with the protocol to follow | `svc-guardrail` / `svc-compliance` | **Yes** | Critical |
| 13 | **SLA state** | Applicable policies, elapsed, remaining, pause history with reasons, next escalation and its time | `svc-sla` | Yes | Critical |
| 14 | **Language and dialect** | Detected language, dialect/accent, capability tier (§0.9), whether translation was in the loop and in which direction, glossary applied | `svc-language` | Yes | Critical |
| 15 | **Prior escalations and outcomes** | Previous handovers for this customer: when, why, to whom, outcome, and whether the same intent recurs — a repeat escalation on the same intent is itself a signal | `svc-conversation` / `svc-ticket` | Yes | Progressive |
| 16 | **Media references** | Recording reference and offset of the handover point; live transcript stream id; attachments | `svc-recording` / `svc-transcript` | Where applicable | Progressive |
| 17 | **Provenance and integrity** | Package version, generated-at, generator prompt version, hash, and a completeness score against the required-field set | `svc-ai-orchestrator` | Yes | Critical |

**Completeness is enforced, not encouraged.** Fields marked *Required* must be present and non-null (or carry an explicit `unavailable` with a reason) or the package fails validation. A failing package does not block the handover — R2 loses to §0.2 principle 6 — but it degrades the work item's `routing_context` with a visible "partial context" banner, emits `akili.ai.handover.context_incomplete`, and increments an SLO-tracked counter. Contract tests assert completeness across a corpus of recorded escalations (§8.14).

### 8.5.3 Rendering for ten-second absorption

**The design goal, stated explicitly: a competent agent must be able to take over the conversation ten seconds after the pop without asking the customer a single question they have already answered.** Ten seconds is roughly the length of the greeting plus one breath. That budget is the whole reason the package is structured rather than prose.

| Layer | Time budget | Content | Form |
|---|---|---|---|
| 1 — Glance | 0–2 s | Who, verified or not, what they want (one line), why the AI stopped (one line), any red flag | Fixed positions, high contrast, ≤ 12 words per line, no scrolling |
| 2 — Scan | 2–6 s | The five summary slots (Wants / Established / Attempted / Failed / Outstanding), sentiment sparkline, recommended next action | Five labelled rows, consistent order every time, each ≤ 20 words; sparkline 120×24 px |
| 3 — Drill | 6–10 s | Tool ledger with side-effect markers, knowledge already offered, SLA remaining, prior escalations | Collapsed rows, expand in place, no navigation away |
| 4 — Forensic | on demand | Full transcript with AI turns marked and confidence per turn, raw tool parameters, prompt versions, citations | Separate scrollable panel |

Rendering rules that make the budget achievable, all of which are enforced in review:

- **Fixed slot order, always.** Agents learn positions, not labels. Reordering by "relevance" destroys the muscle memory that produces the ten seconds.
- **No prose paragraph anywhere in layers 1–3.** Prose forces linear reading. Slots permit parallel scanning.
- **Negative information is explicit.** "Refund tool: blocked, Tier 3, needs your approval" and "Identity: verified by OTP at 14:01" are both stated. An absent field is ambiguous; an explicit negative is not.
- **Side effects are unmissable.** If the AI already reissued a statement, moved money or changed a record, that line is styled as a warning, not a fact. The most expensive handover error is a human repeating an action the AI already performed.
- **Marked AI turns.** In the transcript, AI turns carry a distinct glyph and background; low-confidence turns carry the score. Agents need to know which prior statement to distrust.
- **Read acknowledgement.** Expanding layer 3 or dismissing the summary records `akili.ai.handover.context_reviewed` with dwell time. Median dwell is a QA metric and an onboarding metric; it is also how we validate that ten seconds is real rather than aspirational.
- **Amount of text is capped by contract, not by CSS.** The summary generator is prompt-constrained to the word limits and the output is validated; truncation in the UI is a bug, not a mitigation.

### 8.5.4 Handover mechanics per channel

**Chat / messaging — seamless, mid-conversation.**

The conversation object does not change; only the participant set does (`svc-conversation` owns participants, §0.5). Sequence: trigger fires → AI emits a **customer-visible transition message** from an approved, localised set ("I'm bringing in a colleague who can authorise this. One moment — they can see everything we've discussed.") → typing indicator suppressed → work item enqueued with the package → offer → accept → the human's first message is attributed to a named human with a distinct avatar treatment. The customer's messages during the gap are queued and delivered to the human, never dropped and never answered by the AI. If the wait exceeds a configured threshold (default 30 s) the AI sends **one** position/EWT update and then stays silent; repeated reassurance messages read as stalling. On the agent's side, the composer is disabled for the first 800 ms after pop with the summary in focus — a deliberate friction that stops an agent typing "hello, how can I help" reflexively.

**Voice — warm transfer with a machine briefing.**

The strong path: the AI stays on the leg while `svc-routing` selects an agent; on offer, `gw-voice` bridges the agent in a **consult sub-leg** with the customer on hold or on hold-music, and the agent receives a briefing in one of two forms, per tenant configuration:

| Briefing mode | Delivery | Duration | When chosen |
|---|---|---|---|
| **On-screen only** | Handover Context Package rendered during the pop-lead (1.5–3 s) | 0 s audio | Default. Fastest, no audio ambiguity, works for experienced agents. |
| **Whisper** | TTS summary played to the agent only, generated from summary slots 2 and 10, hard-capped at 8 s | ≤ 8 s | Voice-heavy floors, low-literacy or high-noise environments, new agents. Text is *also* on screen. |
| **Tone + on-screen** | Distinct tone marking a handed-over call | 0.4 s | Minimal-latency floors |

The customer hears, in order: the AI's transition line in the AI's own voice ("I'm connecting you to a colleague now — they'll have everything we've discussed"), then configured hold treatment (music, or silence with periodic reassurance, or an EWT announcement), then the human. The AI's leg is dropped only after the human's leg is confirmed answered — this is a *warm* transfer, and the AI is the transferring party. `akili.voice.call.transferred` carries `transfer_type=ai_warm`.

Fallback ladder when the warm path is unavailable:

1. **Consult unavailable** (no agent within the offer window) → the AI keeps the customer, applies the wait treatment, and continues to attempt only *safe* actions (Tier 0/1), never re-attempting the failed one.
2. **Cold transfer** → the AI announces the transfer, `gw-voice` performs a blind transfer to queue, and the package travels with the work item. The customer hears queue treatment. This is the degraded path and is counted as such.
3. **AI leg failure mid-transfer** (media or LLM path collapses) → `gw-voice` performs an unconditional blind transfer to the configured **safety queue** with whatever package exists. A dropped call at handover is the worst outcome in this document; the safety queue exists so that it cannot happen through inaction.
4. **No capacity at all** → §8.5.5.

Barge-in during the AI's transition line is honoured: if the customer speaks, the line is cut and the transfer proceeds. Nothing the AI says at handover is important enough to talk over a customer.

**Email — draft handoff with approval.**

Email handover is not real-time, so the AI's product is a **draft**, not a conversation. The AI produces a reply draft plus the package; the work item type is `email` with `routing_context.ai_draft_id` set. The human sees the draft in the composer, pre-loaded but **visibly marked as AI-drafted and unsent**, with citations attached and every factual claim linked to its tool result or knowledge chunk (§0.10 rule 4). Send requires an explicit action. Where tenant policy requires approval, the send routes an `approval` work item to a supervisor. Edit-distance between the AI draft and the sent message is captured and fed to `svc-aiops` — it is the cleanest available quality signal for generative drafting, and it is the metric that tells a tenant whether to raise the autonomy threshold.

**Reverse path — human back to AI.**

Under-specified in most products and worth real design, because it is how AHT falls without CSAT falling.

| Reverse mode | Mechanism | Use case | Guard |
|---|---|---|---|
| **Deflect-to-AI** | Human hands the residual task back: "our assistant will take your new address and confirm it by SMS" → conversation participant switches back with a *human-authored* handback note added to the AI's context | Simple residual data capture after a complex resolution | Only Tier 0–2 tools; blocked if any compliance flag is active; blocked for T4 languages |
| **AI follow-up** | Scheduled AI-initiated outbound (message or call) with a bounded objective and a hard escalation path | Confirmation, satisfaction check, document chase, appointment reminder | Consent and quiet-hours checked via `svc-notify`; disclosure re-delivered; attempt cap |
| **AI wrap-up assist** | AI drafts disposition, notes, ticket summary and customer-facing recap; human confirms | Every interaction | §8.6; human confirmation mandatory |
| **AI monitoring** | AI observes a human-handled interaction and offers assistance without taking control | Default state of `svc-agent-assist` | Suggest, never act |

Rule: handing back to the AI requires the human's explicit action and always re-delivers the AI disclosure (§0.10 rule 1). A customer who asked for a human is never silently returned to a machine — an automatic handback after a human has taken over is prohibited regardless of tenant configuration.

### 8.5.5 Handover failure modes and the treatment ladder

**Stated as a hard product rule: handover failure must never dead-end the customer.** Every branch below terminates in a commitment with an owner and a clock. "We are unable to help you right now" without a follow-up commitment is a defect (§0.2 principle 6).

| Failure | Detection | Treatment ladder |
|---|---|---|
| **No agent available now** | `svc-routing` finds no eligible agent | 1. Queue with EWT announcement (voice) or position (chat). 2. At the EWT threshold, offer callback (voice) or "we'll reply here" (async conversion). 3. At the abandonment-risk threshold from `svc-wfm`, offer callback proactively. 4. Create a ticket with an SLA and tell the customer the reference and the promise time. |
| **All agents at capacity** | `svc-presence` reports every eligible agent at concurrency limit | Overflow rules in `svc-routing`: relax the skill requirement in declared steps, then widen to a secondary queue, then cross-organization if the BPO contract permits, then the ladder above. Every relaxation is logged with the step that fired. |
| **Out of hours** | `svc-config` business-hours calendar per organization and queue | Voice: announce hours, offer callback in the next window, offer voicemail (transcribed by `svc-transcript` into a ticket). Chat: convert to async with a stated response time. Email: acknowledge with SLA. Never an unbounded "we'll be in touch". |
| **Language unavailable** | `required_language` unmatched by any available agent | 1. Wait, bounded. 2. Offer an agent in a fallback language the customer has indicated they accept. 3. Offer human-in-the-loop machine translation, **disclosed** as such, with a quality caveat. 4. Callback scheduled for a shift with the language covered. 5. Ticket with the language as a routing skill. T4 languages must have coverage in the tenant's staffing plan; `svc-wfm` alerts when a T4 language has no scheduled coverage. |
| **Compliance-qualified skill unavailable** (RG, vulnerability, AML) | No agent with the required certification skill | Never falls back to an unqualified agent. Escalates to the supervisor queue, then to a named on-call role from the tenant's escalation matrix. This queue has its own staffing SLO. |
| **Customer abandons during handover** | Voice hangup or chat idle timeout with the package present | The package is preserved, a ticket is created, and — where consent allows — an outbound follow-up is scheduled. The AI's work is not thrown away because the customer's line dropped. |
| **Package construction fails** | Validation failure or timeout | Handover proceeds with a partial package and a visible banner; `akili.ai.handover.context_incomplete` emitted; the interaction is auto-flagged for QA. |
| **Agent rejects the offer** | `akili.routing.work_item.rejected` | Re-offer to the next agent with the reject reason recorded against the agent (rejection rate is a coaching metric). Repeated rejections on the same item raise priority and alert the supervisor. |
| **Handover loop** (human → AI → human) | `svc-conversation` participant history | Hard stop at two AI↔human cycles per conversation; thereafter human-only, sticky agent, supervisor notified. |

`akili.ai.handover.failed` carries the failure class and the treatment applied, and the ratio of failed to requested handovers per tenant is a published operational metric — it is the number that tells a buyer whether their staffing model supports their automation target.

---

## 8.6 Agent-assist (`svc-agent-assist`)

Real-time copilot for a human agent. The governing principle is **suggest, never autocomplete**: `svc-agent-assist` never sends a message, never commits a disposition, never executes a tool. Every output requires a human action, and every insertion is editable in place. Rationale is not squeamishness — it is liability allocation and it is the only defensible position under §0.10 rules 4 and 5.

| Capability | Function | Latency target | Trigger | Notes |
|---|---|---|---|---|
| **Live transcript** | Streaming diarised transcript of the voice leg with the customer's words highlighted | Partial p95 < 300 ms (inherits `svc-speech` SLO, §0.11); render < 100 ms after receipt | Continuous on voice | Accented-English locales per §0.9. Degrades to final-only at L2. |
| **Next-best-action** | Ranked actions with basis and confidence, drawn from the tool registry and the tenant's playbooks | p95 < 1.2 s after the customer's turn ends | Turn boundary, intent change, tool result | Actions are *offered*, executed by the agent. Tier 3/4 actions render the approval path, not a button that pretends to work. |
| **Response suggestions** | 1–3 candidate replies, grounded and cited, in the customer's language and the organization's tone | p95 < 1.5 s (chat), < 1.0 s (voice cue) | Customer turn end | One-click insert into the composer **as editable text**. Never auto-sent. Insert without edit is permitted but tracked separately. |
| **Knowledge surfacing** | Retrieved articles/chunks with citation anchors and freshness | p95 < 900 ms | Intent detection, keyword salience, explicit search | Citation is mandatory (§0.10 rule 4). Stale articles are marked with their age; `svc-knowledge` gap detection is fed by "surfaced but not used". |
| **Live summarisation** | Rolling summary of the interaction, same five-slot structure as the handover package | Regenerated every 60 s or 6 turns | Continuous | Reused verbatim if the human escalates onward — the human→human handover uses the same contract. |
| **Sentiment and RG/vulnerability nudges** | Trajectory display plus a coaching nudge when the trend turns | < 2 s from turn | Continuous | Nudges are advisory. A guardrail *detection* is not a nudge — it is a mandated protocol with a checklist the agent must acknowledge. |
| **Compliance prompts** | Disclosure reminders, mandatory-statement checklists, prohibited-phrase warnings, PCI window reminders | < 500 ms for phrase warnings | Phrase detection, script stage, jurisdiction rule | Prohibited-phrase warnings fire on the *agent's* stream (typed or spoken) and must be pre-send on chat/email. On voice they are post-hoc and coaching-only — stated plainly, because a post-hoc warning cannot prevent the utterance. |
| **Auto wrap-up** | Drafted disposition (pre-selected in the tree), internal notes, ticket summary, customer-facing recap | < 3 s from interaction end | Interaction end | **Agent confirms.** Confirmation is one keystroke where the draft is accepted unchanged, and the diff is recorded. This is the largest single AHT lever after handover quality. |
| **Translation** | Bidirectional turn translation for cross-language handling, glossary-aware | < 800 ms per turn | Language mismatch | Both original and translation shown to the agent. Customer-facing translated output is disclosed. Routed by `svc-language`; T3 languages carry a visible quality caveat. |
| **After-call work automation** | Tag proposal, ticket creation/linking, follow-up task scheduling, knowledge-gap flag, QA self-flag | < 3 s | Interaction end | Each item individually accept/reject, never bulk-applied. |
| **Coaching in the moment** | Short, specific prompts derived from the tenant's QA scorecard | < 2 s | Scorecard-linked behaviour detected/missing | Rate-limited to 2 per interaction. More than that is noise and agents learn to ignore the pane. |

**The latency principle.** A suggestion is useful only if it lands inside the agent's own thinking time. On chat that window is roughly 1.5–2 s after the customer's message; on voice it is under 1 s from the customer's turn end, because after that the agent has already begun speaking. A late suggestion is worse than none: it arrives as an interruption and trains the agent to stop looking. Consequently `svc-agent-assist` will **cancel and discard** a generation that misses its window rather than render it, and the miss is counted. Suggestions are produced by streaming, speculative generation started at the customer's first words and cancelled on turn revision.

**Measuring acceptance.** Every suggestion emits `akili.ai.suggestion.offered` with a stable id and a snapshot of its inputs. Outcomes emit `akili.ai.suggestion.accepted` (with edit distance, time-to-accept, and whether it was edited before send), `akili.ai.suggestion.rejected` (explicit dismissal), or expire silently as `ignored`. Derived metrics — acceptance rate, edit-distance distribution, time-to-accept, and downstream correlation with CSAT, FCR and AHT — flow to `svc-aiops` where they gate prompt promotion (§0.10 rule 8). The signal we actually care about is **accepted-and-lightly-edited**: high raw acceptance with near-zero edit distance on a floor with poor CSAT means agents are rubber-stamping, which is a different pathology from low acceptance, and the two require opposite interventions. Acceptance rate is reported per agent, per queue, per prompt version, and per language tier, because a T3-language suggestion accepted at the same rate as a T1 one is a red flag, not a success.

Assist is also the mechanism through which the 20–35% AHT reduction from AI assist is realised and *proved*: `svc-analytics` maintains a matched-cohort comparison of assisted versus unassisted handling on the same intent, queue and language, so the reduction is a measured tenant-specific figure rather than a borrowed benchmark. That figure is the ROI number in the renewal conversation.

---

## 8.7 Customer context pane

The pane is a projection, not a portal. It answers "who is this and what has happened to them", and it must do so without an agent leaving the workspace (R1).

| Tab | Contents | Fetch class |
|---|---|---|
| **360** | Identity, aliases, contact points (masked), segment, VIP tier, tenure, lifetime value band, preferred language and dialect, accessibility needs, consent and contactability, risk indicators, do-not-contact and RG/self-exclusion status | Header **sync**; remainder async |
| **Timeline** | Unified chronological interactions across every channel with outcome, disposition, handling agent or AI agent version, duration, sentiment, and recording/transcript links | First 20 async, paged |
| **Tickets** | Open tickets with SLA state; recent closed tickets; linked and duplicate tickets | Open **sync** (count and worst SLA), detail async |
| **Transactions / entitlements** | Federated reads from the tenant's systems via `svc-integration`: recent transactions, balances (masked per policy), policies, subscriptions, devices, service lines, player balances and limits | Async, per-panel, per-connector timeout |
| **Notes** | Internal notes (agent-only) and customer-visible notes as **two visually distinct streams with separate composers**; author, timestamp, and organization scoping | Async |
| **Compliance** | Consent records, disclosure history, DSAR status, retention class, legal hold, jurisdiction, prior compliance signals | Async; flags themselves are sync via the global bar |
| **Escalations** | Prior escalations: AI→human, human→supervisor, formal complaints, regulator references, with outcome and whether the intent recurs | Async |

**Synchronous on screen-pop (must be inside the 1.0 s budget):** customer identity and display name, verification state, segment/VIP badge, preferred language and tier, open-ticket count with worst SLA state, active compliance flags, do-not-contact and RG state, and the Handover Context Package critical fields. Everything on that list changes what the agent *says in their first sentence*; nothing else does.

**Asynchronous, per-panel, with independent skeletons and error states:** timeline, ticket detail, all external system reads, knowledge pre-fetch, notes, entitlements, transaction history, prior escalations.

Lazy-loading rules: each panel declares its own timeout (default 3 s, per-connector override), renders a specific failure message naming the upstream ("policy admin unavailable — retry"), and caches per session with an explicit staleness indicator and a manual refresh. Data whose staleness is dangerous — balances, limits, self-exclusion status, holds — is **never** served from cache without an age stamp, and beyond a per-field maximum age it is not served at all; the panel shows "must refresh". A stale balance read aloud to a customer is worse than no balance. Panels are collapsed by default per tenant configuration and per agent preference, and a collapsed panel does not fetch — on the floor machine, fetch discipline is the difference between a 1 s pop and a 4 s one.

Identity resolution deserves a note: `svc-customer` returns a **confidence** on the customer match. An unconfirmed match renders as "probable match — verify" with the matching basis shown (inbound ANI, email address, chat cookie), never as a confirmed identity. Agents greeting the wrong person by name is a recurring and avoidable embarrassment.

---

## 8.8 Authentication and verification in the desktop

| Element | Behaviour |
|---|---|
| **State display** | Three states only, in a fixed global-bar position: **Verified** (method, time, expiry), **Partial** (what has been satisfied, what is missing), **Unverified**. Rendered as icon + text + colour. The state is asserted by `svc-customer`; the desktop never computes it. |
| **Requirement display** | Each available action shows its authentication requirement inline. A Tier-1 tool on an unverified customer renders disabled with "requires verification", not enabled-then-failing. Requirements come from the tool registry (§0.10 rule 5). |
| **Step-up flow** | Agent invokes step-up; the desktop presents the tenant's configured ladder in order (device trust → OTP → KBA → voice biometric → documentary). The flow is server-driven — `svc-customer` returns the next challenge; the desktop renders it. No verification logic lives in the client. |
| **Knowledge-based verification** | Questions are generated server-side and delivered **with the expected answer hidden**. The agent marks pass/fail per question; the platform decides sufficiency. An agent must never see the answer they are checking against — that is how KBA is defeated from the inside. Question selection avoids recently used questions and anything visible elsewhere in the desktop. |
| **OTP dispatch** | One click sends via `svc-notify` to a **masked** destination the agent can confirm but not read in full (`+234 ••• ••• 1847`). Rate-limited, with attempt count and cooldown visible. The agent cannot change the destination — changing a contact point is itself a Tier-2 action requiring prior verification, and OTP-to-a-new-number is a standard account-takeover vector. |
| **Voice biometric (V2/Enterprise)** | Passive enrolment and verification score surfaced as a band (high/medium/low), never a raw score to be over-trusted, and never sufficient alone for a Tier-3 action. |
| **AI-achieved authentication** | Where the AI verified the customer before handover, the method and time carry into the package (field group 7) and the state persists. The human does **not** re-verify unless the pending action requires a higher level or the state has expired. Re-verifying an already-verified customer is precisely the R2 violation we are engineered to prevent. |
| **Expiry** | Verification has a TTL per tenant (default 30 min, or end of session, whichever is sooner). Expiry is announced before it happens, not after an action fails. |
| **Audit record** | Every verification attempt, success, failure, step-up, OTP dispatch, KBA question shown and pass/fail decision is an `svc-audit` record with agent id, method, timestamp, outcome, work item and trace id. Immutable, exportable, retained per the jurisdiction matrix. |

**Masking.** The desktop never receives what it must not show. Masking is applied at the service boundary by `svc-guardrail` and the field-classification layer, and the client renders what it is given — the client is not trusted to mask, because a client-side mask is one DevTools panel away from a breach and one screenshot away from a PCI finding.

| Field class | Agent sees | Reveal path |
|---|---|---|
| PAN | Last 4 only | **Never.** Full PAN is not returned to `web-agent` under any role. Card entry uses DTMF masking (§8.4.2) or a hosted-field flow. |
| CVV / PIN / credentials | Nothing | Never. Not stored, not transmitted, not renderable. |
| Bank account / IBAN | Last 4 | Role-gated partial reveal, audited, per jurisdiction |
| National ID / SSN | Last 4 | Role-gated, audited, reason required |
| DOB | Year, or match/no-match against an agent-entered value | Match-only by default |
| Full address | Partial (city, first line masked) | Role-gated, audited |
| Phone / email | Masked with enough visible to confirm | Role-gated, audited |
| Balance / transaction amounts | Per tenant policy — some verticals mask until verified | Verification-gated |

Every reveal is a discrete user action producing an audit event with a reason code. Bulk reveal is impossible: reveals are per-field, per-record, rate-limited, and anomalous reveal rates alert `svc-compliance`. Copy of a revealed sensitive field is blocked where the tenant requires it. Screenshot prevention is not attempted in the browser — it is dishonest to claim it; at V2 the Tauri wrapper provides a real capture-blocking and screen-recording control, and until then the compensating control is watermarking plus audit.

---

## 8.9 Agent state, presence and capacity

`svc-presence` owns agent state, capacity and occupancy. It is the authority; `web-agent` renders and requests, `svc-routing` reads.

### 8.9.1 State machine

| State | Routable | Occupancy-productive | Paid-time | Adherence category | Notes |
|---|---|---|---|---|---|
| `offline` | No | No | No | Out | No session |
| `available` | **Yes** | No (this is idle) | Yes | Available | Waiting for work |
| `on_interaction` | Partially (per concurrency) | **Yes** | Yes | Available | At least one active work item |
| `wrap_up` | Per queue config | **Yes** | Yes | Available | After-call work; capped per queue |
| `break` | No | No | Yes | Break | Reason code required; paid-break shrinkage |
| `lunch` | No | No | Per contract | Lunch | Distinct from break for shrinkage accounting |
| `meeting` | No | No | Yes | Internal shrinkage | |
| `training` | No | No | Yes | Internal shrinkage | |
| `coaching` | No | No | Yes | Internal shrinkage | Set by supervisor on coaching launch |
| `admin` | No | No | Yes | Internal shrinkage | Back-office/non-contact work |
| `offline_forced` | No | No | Depends | Out / exception | Set by system or supervisor; carries a reason |

Transitions:

| From | To | Who may initiate | Conditions |
|---|---|---|---|
| `offline` | `available` | Agent | Login, ready-for-work handshake complete, socket up, audio armed |
| `available` | `on_interaction` | System | Offer accepted or auto-answer |
| `on_interaction` | `wrap_up` | System | Last active work item ends and the queue defines ACW |
| `on_interaction` | `on_interaction` | System | Additional work item within concurrency |
| `wrap_up` | `available` | Agent or System | Agent completes, or ACW cap expires (emits an exception) |
| `available` / `wrap_up` | `break` / `lunch` / `meeting` / `training` / `admin` | Agent | Reason code required; may be **deferred** if the agent holds active work — the request is queued and applied on completion |
| any | `coaching` | Supervisor | Immediate if idle; deferred if active |
| any | `offline_forced` | Supervisor, or System | Supervisor with permission; System on socket loss > 90 s, session expiry, licence revocation, or security event |
| `offline_forced` | `available` | Agent (if system-forced and recovered) or Supervisor | Reason recorded |
| any | `offline` | Agent (logout) or System (session end) | Active work must be reassigned first — logout with active work is refused with a specific message |

Rules: an agent may always *request* a state; the system may *defer* it but never silently ignore it. Pending state changes are visible in the global bar with a countdown. A supervisor may force any transition except forcing an agent into `available` while they hold a compliance-flagged interaction. Every change emits `akili.agent.state.changed` with previous state, new state, reason code, initiator and whether it was deferred; forced changes additionally emit `akili.agent.presence.forced`. `svc-wfm` consumes the stream for real-time adherence, comparing actual state category to the scheduled activity, and emits `akili.wfm.adherence.breached` past the tenant's tolerance. Reason-code taxonomies are tenant configuration in `svc-config`, with the *category* (available / break / lunch / internal / external / out) platform-fixed so that shrinkage arithmetic is comparable across tenants.

### 8.9.2 Concurrency

Capacity is a numeric budget, not a count of conversations. Each agent has a `capacity_units` value (default 1.0) and each work item a `concurrency_cost` (Part 0 §0.8, defaults in §8.4.1). An offer is admissible only if the sum of active costs plus the offered cost is ≤ capacity, **and** the per-channel sub-limits hold.

| Rule | Default | Rationale |
|---|---|---|
| Voice cost | 1.0 | A voice call is exclusive by nature |
| Digital sub-limit | ≤ 3 concurrent chats, ≤ 4 messaging conversations | Beyond that, response quality collapses before capacity does |
| Blended rule — voice arrives while digital active | Digital conversations are **parked with an auto-notice** to the customer, not abandoned; no new digital offers while voice is active | Voice outranks digital (§8.2.4 L3) |
| Blended rule — digital arrives while voice active | Refused unless the tenant opts in to `voice_plus_email` (asynchronous only, cost 0.15) | Typing an email while on a call is a measurable AHT and QA regression |
| Wrap-up | Consumes capacity for its duration | Otherwise ACW becomes invisible unpaid work |
| Parked | Consumes 0 | Waiting on a third party is not handling |
| Escalated-to-supervisor | Retains cost until reassigned | Prevents ownership gaps |
| Sticky assignment | A returning customer within the stickiness window (default 4 h) is preferentially routed to the last handling agent, over-admitting capacity by up to 0.25 | Continuity beats perfect load balance for CSAT, and it is the second-order defence of R2 |

Limits are per tenant, per organization, per queue, per skill and per agent, with the most specific winning. `akili.agent.capacity.exhausted` fires when an agent transitions to fully loaded, and is an input to `svc-routing` overflow decisions and to the supervisor wallboard.

### 8.9.3 Occupancy

Occupancy is computed by `svc-presence` on a rolling window (default 30 min, configurable) and materialised in ClickHouse for historical reporting:

> **Occupancy = (talk + hold + wrap-up + digital handling time) ÷ (total time in a routable state)**

Routable states are `available`, `on_interaction` and `wrap_up`. Break, lunch, meeting, training, coaching, admin and offline are excluded from the denominator — they are shrinkage, and conflating shrinkage with occupancy is the most common way this metric is quietly falsified. Digital handling time is counted as *active* handling only: an open chat with no activity for the idle threshold (default 90 s) does not accrue handling time, which prevents the "twelve open chats, 100% occupancy, nothing resolved" artefact.

Thresholds, taken from the benchmark research and hard-coded as *defaults*, not as limits:

| Band | Value | Behaviour |
|---|---|---|
| Under-utilised | < 70% | Informational on the supervisor wallboard; capacity is being wasted |
| **Target** | **78%** | Green. The default `svc-wfm` staffing target. |
| Elevated | 78–85% | Amber in the agent status bar and on the wallboard |
| **Hard-cap warning** | **≥ 85%** | Red. Supervisor alert. `akili.agent.occupancy.threshold_breached` emitted. Sustained ≥ 85% for the configured window (default 60 min) suppresses non-urgent digital offers to that agent and surfaces a staffing alert in `web-supervisor`. |

The 85% line is not arbitrary: above it, CSAT decline and an attrition spike within 90 days are the documented consequence, and teams targeting 78% retain agents roughly 20% longer. Occupancy is therefore treated as a *safety* metric with an alarm, in the same class as an SLA breach — not as a productivity dial. It remains a warning, not an enforcement: the platform does not refuse to route work, but the warning is not tenant-disableable, only its notification routing is.

---

## 8.10 Supervisor and team-leader experience (`web-supervisor`)

Same shell, same components, different composition. Team leaders on African BPO floors typically run spans of 12–20 agents and are themselves part-time handlers, so `web-supervisor` and `web-agent` must be usable side by side, and a supervisor with the right permissions can handle work in `web-agent` without a second login.

| Surface | Contents | Refresh |
|---|---|---|
| **Wallboard** | Configurable tiles: offered/handled/abandoned, ASA, longest wait, service level, occupancy distribution, AHT, FCR, CSAT, AI containment and handover rates, active AI conversations. Per queue, team, organization, channel. Full-screen mode for floor displays with a large-type theme. | 5 s aggregate, 1 s for longest-wait |
| **Queue monitor** | Per-queue depth, wait distribution, SLA risk, work items at risk with the reason, overflow activity, callbacks outstanding | 2 s |
| **Agent monitor** | Grid of agents: state with duration, current interactions, occupancy, adherence delta, today's handled count, live sentiment on active interactions, connection quality (so "my internet is bad" is verifiable) | 2 s |
| **Live interaction observation** | Live transcript of any voice or digital interaction, including AI-led ones, with sentiment and assist activity visible | Streamed |
| **Silent monitor / whisper / barge** | Monitor (listen only, customer and agent unaware where lawful), whisper (audible to agent only), barge (join as a full participant), takeover (agent released). Each permission-gated, each emitting `akili.agent.monitor.started` / `.ended` with mode, and each subject to the jurisdiction's notification rules — where notification is mandatory, the platform plays it and the supervisor cannot suppress it. | Real time |
| **Intraday adherence** | Scheduled versus actual by activity, adherence and conformance percentages, exception list with one-click reason coding, real-time versus forecast volume with a re-forecast trigger | 30 s |
| **Approval queues** | AI drafts pending approval, refunds and Tier-3 tool requests, discretionary credits, escalation approvals. Each shows the requester, the context, the AI's reasoning if any, the amount and the elapsed SLA. Approve/deny with a mandatory reason on denial. Approvals are `approval` work items and are therefore routed, SLA'd and reportable like any other work. | Push |
| **Escalation inbox** | Interactions escalated to the supervisor, compliance-flagged interactions, failed handovers, breached SLAs, repeat contacts, and complaints, ranked by risk | Push |
| **Coaching launch** | Start a coaching session from an interaction: pulls the recording, transcript, QA scorecard and assist history; sets the agent to `coaching`; creates a coaching plan item in `svc-qa` | On demand |
| **Alert configuration** | Threshold, trend and anomaly alerts on any metric in the registry, with channel routing via `svc-notify`, quiet hours, escalation chains and suppression windows. Alert fatigue is designed against: per-alert rate limits and a mandatory review of any alert firing more than N times per shift. | Config |

Monitor, whisper and barge on a WebRTC media plane are cheap (an extra subscriber on the LiveKit room) and on PSTN legs require an explicit conference bridge in `gw-voice` — a capability difference that must be surfaced, because a supervisor cannot be told "monitoring works, except on the carrier you actually use".

---

## 8.11 Accessibility, localisation and usability

**Target: WCAG 2.2 Level AA** for `web-agent`, `web-supervisor` and `web-portal`; AA is also a procurement requirement in public-sector and telco tenders in several of our markets, so it is commercial, not only ethical.

| Concern | Requirement |
|---|---|
| Contrast | 4.5:1 body, 3:1 large text and UI components. Verified in CI on the token set, not by inspection. |
| Colour independence | No state conveyed by colour alone. SLA, sentiment, verification and compliance states carry icon and text. A red timer and an amber timer are also differently shaped. |
| Focus | Visible focus indicator meeting 2.2 focus-appearance; logical order; focus trapped in modals and restored on close; **focus is never stolen by an arriving interaction** — a new offer announces itself, it does not move the caret out of a composer mid-sentence. This is both an accessibility rule and the single most-hated behaviour in incumbent desktops. |
| Target size | 24×24 px minimum (2.2 SC 2.5.8); call controls 44×44 px because they are hit under pressure |
| Screen readers | NVDA + Chrome as the reference pair (JAWS licensing is unrealistic for our buyers). Live regions for arriving messages, transcript and state changes, with `polite` for transcript and `assertive` reserved for offers and compliance interrupts. Verbosity is configurable — an unthrottled live transcript in a screen reader is unusable. |
| Keyboard | Full operation without a mouse (§8.11.1). Every action reachable; no hover-only affordance; a visible shortcut cheat-sheet on `?`. |
| Reduced motion | `prefers-reduced-motion` honoured; all transitions ≤ 150 ms; no auto-scrolling content; blinking prohibited. Also a performance win on the floor machine. |
| Zoom / reflow | Usable at 200% zoom and at 320 px reflow width without loss of function |
| RTL | Full mirroring for Arabic: logical CSS properties throughout, mirrored icons where directional, correct bidi isolation of mixed Latin/Arabic strings, RTL-correct number and date formatting. Arabic is a first-class locale (Egypt, Morocco, Sudan — Part 0 §0.9), not a translation afterthought. |
| Localisation set | **MVP:** English (en-GB), French, Arabic, Portuguese. **V1:** Swahili, Afrikaans, Amharic. **V2:** Zulu, Hausa, Yoruba, Igbo. ICU message format, no concatenated strings, pluralisation rules per locale, locale-aware dates/numbers/currency, and per-organization terminology overrides (a "player" in iGaming, a "policyholder" in insurance, a "subscriber" in telco — a vertical-pack concern, §0.14). |
| Language tier display | The desktop displays the language capability tier (§0.9) wherever a language is shown, so an agent knows when they are reading machine translation from a T3 source. |
| Cognitive load | Consistent slot positions, no more than two colour-coded urgency levels visible at once, and a hard rule that no more than one modal may exist. Interruption budget: at most one non-critical notification per 30 s. |

### 8.11.1 Core keyboard scheme

Agents are keyboard-driven; a mouse-first desktop costs seconds per contact and those seconds are the product. Shortcuts are remappable per tenant and per agent, and the defaults avoid Chrome-reserved combinations.

| Shortcut | Action | Shortcut | Action |
|---|---|---|---|
| `Ctrl+K` | Command palette (actions, customers, tickets, knowledge) | `Ctrl+Enter` | Send message / send email |
| `Ctrl+Shift+A` | Accept offered work item | `Ctrl+Shift+R` | Reject offer (prompts for reason) |
| `Alt+1..9` | Jump to stack slot 1–9 | `Ctrl+]` / `Ctrl+[` | Next / previous interaction |
| `F1` | Answer call | `F2` | Hold / retrieve |
| `F3` | Mute / unmute | `F4` | Transfer (opens picker) |
| `F5` | Consult / warm transfer | `F6` | Conference |
| `F7` | DTMF keypad | `F8` | Hang up (confirm if disposition outstanding) |
| `F9` | Recording pause / resume | `F10` | Toggle masked DTMF window |
| `Ctrl+Shift+D` | Disposition picker | `Ctrl+Shift+N` | Internal note |
| `Ctrl+Shift+K` | Knowledge search | `Ctrl+Shift+S` | Insert top assist suggestion (editable) |
| `Ctrl+Shift+H` | Expand / collapse handover summary | `Ctrl+Shift+C` | Copy customer reference |
| `/` in composer | Canned response picker | `Ctrl+Shift+E` | Escalate to supervisor |
| `Ctrl+Shift+P` | Park work item (prompts for follow-up) | `Ctrl+Shift+W` | Complete wrap-up |
| `Ctrl+Shift+B` | Set break (reason picker) | `Ctrl+Shift+V` | Step-up verification |
| `Esc` | Close overlay / cancel current picker | `?` | Shortcut cheat-sheet |

Hard rule: no destructive action (hang up, end chat, delete draft, close ticket) is bound to a single unmodified key, and every one is either confirmed or undoable for 5 s.

---

## 8.12 Component reference

### `web-agent`

| Aspect | Detail |
|---|---|
| Purpose | Omnichannel human agent workspace; the surface on which every human-handled contact is resolved |
| Language / stack | React 19, TS, Vite, TanStack Router + Query, Tailwind 4, shadcn/ui, Zustand (§0.3) |
| Inputs | `svc-realtime` socket (offers, messages, transcript, assist, presence, SLA, directives); REST via `api-gateway` to `svc-conversation`, `svc-customer`, `svc-ticket`, `svc-knowledge`, `svc-presence`, `svc-routing`, `svc-config`, `svc-recording`, `svc-email`; LiveKit media; Keycloak OIDC |
| Outputs | Messages, dispositions, notes, tickets, transfers, tool invocations, state changes, RUM telemetry, audit taps |
| Dependencies | `api-gateway`, `svc-realtime`, `svc-presence`, `svc-routing`, `svc-conversation`, `svc-customer`, `svc-agent-assist`, `gw-voice`/LiveKit, `svc-config`, `svc-identity` |
| Key APIs consumed | `POST /v1/work-items/{id}/accept` accept offer · `POST /v1/work-items/{id}/reject` reject with reason · `POST /v1/work-items/{id}/park` park with follow-up · `POST /v1/work-items/{id}/complete` disposition and close · `GET /v1/conversations/{id}/handover-context` fetch the package · `POST /v1/conversations/{id}/messages` send · `POST /v1/calls/{id}/hold|mute|transfer|dtmf|record-pause` call control · `GET /v1/customers/{id}/summary` sync pop slice · `GET /v1/customers/{id}/timeline` async timeline · `POST /v1/customers/{id}/verify/step-up` begin step-up · `POST /v1/agents/me/state` request state change · `GET /v1/config/workspace` layout, dispositions, canned responses, shortcuts |
| Data stored | Client-side only: IndexedDB drafts, queued dispositions/notes with idempotency keys, layout and shortcut preferences, canned-response cache, config ETags. **No customer data persisted beyond the session**; IndexedDB is purged on logout and on session expiry. |
| Events consumed | `akili.routing.work_item.assigned`, `akili.conversation.message.received`, `akili.ai.handover.requested`, `akili.sla.breach.imminent`, `akili.agent.state.changed`, `akili.ai.guardrail.triggered`, `akili.ai.suggestion.offered`, `akili.voice.call.*` |
| Events emitted (via services) | `akili.agent.state.changed`, `akili.ai.handover.context_reviewed`, `akili.ai.suggestion.accepted|rejected`, `akili.ticket.ticket.created`, `akili.conversation.message.sent` |
| Failure modes | Socket loss → L4 survival with queued work; media failure → visible audio-health warning and one-click renegotiate; integration panel timeout → per-panel error, pop unaffected; two-tab conflict → second tab read-only; memory pressure → aggressive dehydration of background conversations with a status-bar notice; stale config → served from cache with an age indicator |
| Scaling | Static assets on Cloudflare CDN; no server-side state. Practical limits: 20 open conversations, 5,000 work-list rows virtualised, 10,000 transcript segments windowed |

### `web-supervisor`

| Aspect | Detail |
|---|---|
| Purpose | Real-time operations: wallboards, queue and agent monitoring, monitor/whisper/barge, intraday adherence, approvals, escalations, coaching, alerts |
| Inputs | `svc-realtime` aggregate subscriptions; `svc-analytics` for near-real-time metrics; `svc-wfm` adherence; `svc-qa` scorecards; `gw-voice`/LiveKit for monitor legs |
| Outputs | Forced state changes, monitor/whisper/barge sessions, approval decisions, coaching sessions, alert configuration, re-forecast requests |
| Dependencies | `svc-realtime`, `svc-analytics`, `svc-presence`, `svc-routing`, `svc-wfm`, `svc-qa`, `gw-voice`, `svc-notify`, `svc-identity` |
| Key APIs | `GET /v1/queues/live` live queue state · `GET /v1/agents/live` agent grid · `POST /v1/agents/{id}/state` force state with reason · `POST /v1/interactions/{id}/monitor` start monitor/whisper/barge (mode in body) · `GET /v1/approvals` approval queue · `POST /v1/approvals/{id}/decide` approve/deny with reason · `GET /v1/adherence/intraday` scheduled vs actual · `POST /v1/coaching/sessions` launch coaching · `PUT /v1/alerts/{id}` alert definition |
| Data stored | Wallboard layouts, alert definitions and saved views (server-side in `svc-config`); client caches only |
| Events consumed | `akili.agent.state.changed`, `akili.agent.capacity.exhausted`, `akili.agent.occupancy.threshold_breached`, `akili.routing.queue.overflowed`, `akili.sla.breach.imminent|occurred`, `akili.ai.handover.failed`, `akili.compliance.signal.detected`, `akili.wfm.adherence.breached` |
| Events emitted | `akili.agent.monitor.started|ended`, `akili.agent.presence.forced`, `akili.workflow.approval.granted|denied` |
| Failure modes | Aggregate lag → tiles show data age rather than stale-as-fresh; monitor unavailable on PSTN without a bridge → capability stated per channel; approval queue unreachable → approvals block and alert, never auto-approve |
| Scaling | Aggregates are pre-computed in ClickHouse and pushed; a wallboard never issues a raw analytical query. 200 concurrent supervisors per cell at MVP |

### `svc-realtime`

| Aspect | Detail |
|---|---|
| Purpose | Single WebSocket/SSE fan-out hub for agent desktops, supervisor dashboards and live transcripts (§0.5) |
| Language | TypeScript, Node 22, NestJS 11 |
| Inputs | NATS JetStream subjects (all `akili.*` relevant to a subscription), Valkey session registry, JWT introspection from `api-gateway` |
| Outputs | Multiplexed client frames; presence liveness signals to `svc-presence`; delivery metrics |
| Dependencies | NATS JetStream, Valkey 8, `svc-identity` (token validation), `svc-config` (subscription authorisation) |
| Key APIs | `GET /v1/stream` WebSocket upgrade, auth by short-lived ticket · `GET /v1/stream/sse` SSE fallback · `POST /v1/stream/subscribe` add subscription · `POST /v1/stream/resume` resume by `(session_id, last_seq)` · `POST /v1/stream/publish` internal-only server-push (mTLS, service tokens) · `GET /healthz`, `GET /readyz` |
| Data stored | Valkey only: session registry, subscription set, per-subscription replay buffer (120 s), last-seq cursors. No durable customer data. |
| Events consumed | Everything a client may subscribe to; authorisation filters per tenant, organization, team, agent and permission — **the filter is server-side and never a client-supplied predicate** |
| Events emitted | `akili.agent.session.connected|disconnected`, plus delivery-failure telemetry |
| Failure modes | Pod loss → clients reconnect with resume; buffer expiry → targeted resubscribe, never a page reload; slow consumer → per-subscription drop policy (§8.2.3); NATS partition → readiness fails, load balancer removes the pod; authorisation service down → new connections refused, existing sessions continue to their token expiry (fail-static, not fail-open) |
| Scaling | Horizontal, stateless apart from Valkey. **3,000 concurrent sessions per pod** at the floor profile (mean 12 kbps/session ≈ 36 Mbps/pod, ~1.2 GB RSS). Sticky routing by `session_id` at the edge; resume makes stickiness an optimisation, not a requirement. Ceiling per cell at V1: 50,000 concurrent sessions. |
| SLO | 99.9% availability, event→client p95 < 300 ms (§0.11). **See the covering note: 99.9% here caps the effective availability of the 99.99% voice and routing paths it delivers; this part proposes raising `svc-realtime` to 99.99% for the offer-delivery subscription class.** |

### `svc-presence`

| Aspect | Detail |
|---|---|
| Purpose | Agent state, capacity, per-channel concurrency limits, real-time occupancy (§0.5) |
| Language | TypeScript |
| Inputs | State-change requests from `web-agent`/`web-supervisor`; work-item lifecycle events from `svc-routing`; session liveness from `svc-realtime`; limits and reason codes from `svc-config`; schedules from `svc-wfm` |
| Outputs | Authoritative agent state, routability, remaining capacity, occupancy; state history to ClickHouse via `job-ingest` |
| Dependencies | Valkey (hot state), Postgres (history, config projection), NATS, `svc-config`, `svc-identity` |
| Key APIs | `GET /v1/agents/{id}/presence` current state and capacity · `POST /v1/agents/{id}/state` request/force change with reason · `GET /v1/agents/routable` router query, filtered by skill, language, queue, capacity · `GET /v1/agents/{id}/occupancy` rolling occupancy · `GET /v1/teams/{id}/presence` team roll-up · `PUT /v1/agents/{id}/capacity` per-agent capacity override |
| Data stored | Hot state in Valkey (state, since, capacity, active items, session liveness); durable state-interval history in Postgres, partitioned by time; occupancy aggregates in ClickHouse |
| Events emitted | `akili.agent.state.changed`, `akili.agent.capacity.exhausted`, `akili.agent.occupancy.threshold_breached` |
| Events consumed | `akili.routing.work_item.assigned|rejected`, `akili.conversation.conversation.closed`, `akili.voice.call.ended`, `akili.agent.session.connected|disconnected`, `akili.wfm.forecast.published` |
| Failure modes | Valkey loss → rebuild from the event log; conflicting concurrent state writes → optimistic concurrency on a version, last-write-wins with both attempts audited; socket-loss false positives on flaky links → 90 s grace before `offline_forced`, tunable per site because a 2 Mbps contended link produces genuine 60 s stalls; clock skew → server time authoritative for all intervals |
| Scaling | Read-heavy; the router's `GET /v1/agents/routable` is the hot path and is served entirely from Valkey with a p95 < 15 ms budget. 50,000 agents per cell. |
| SLO (proposed — absent from §0.11) | 99.99% availability (it gates routing, which is 99.99%); state write→routable-read visibility p95 < 200 ms; occupancy freshness < 30 s |

### `svc-agent-assist`

| Aspect | Detail |
|---|---|
| Purpose | Real-time human copilot: suggestions, next-best-action, live summaries, knowledge surfacing, compliance nudges (§0.5) |
| Language | Python 3.12, FastAPI, Pydantic v2 |
| Inputs | Live transcript from `svc-transcript`; messages from `svc-conversation`; retrieval from `svc-rag`; customer slice from `svc-customer`; tool registry from `svc-ai-orchestrator`; guardrail signals from `svc-guardrail`; prompts from `svc-aiops`; inference via `gw-llm` |
| Outputs | Streamed suggestions, NBA, summaries, citations, nudges, wrap-up drafts, translations — all via `svc-realtime` |
| Dependencies | `gw-llm`, `svc-rag`, `svc-transcript`, `svc-conversation`, `svc-guardrail`, `svc-aiops`, `svc-language`, `svc-realtime`, Valkey |
| Key APIs | `POST /v1/assist/sessions` open an assist session for a work item · `GET /v1/assist/sessions/{id}/stream` server-side stream (fan-out via `svc-realtime`) · `POST /v1/assist/suggest` on-demand suggestion · `POST /v1/assist/knowledge` on-demand retrieval with citations · `POST /v1/assist/summarise` current five-slot summary · `POST /v1/assist/wrap-up` disposition/notes/recap draft · `POST /v1/assist/translate` turn translation · `POST /v1/assist/feedback` accept/reject/edit-distance outcome |
| Data stored | Assist session state and suggestion ledger in Postgres (suggestion id, inputs hash, prompt version, model, latency, outcome, edit distance); no separate copy of conversation content — it references `svc-conversation` |
| Events emitted | `akili.ai.suggestion.offered|accepted|rejected`, `akili.ai.summary.generated`, `akili.ai.wrapup.drafted` |
| Events consumed | `akili.conversation.message.received`, `akili.ai.guardrail.triggered`, `akili.routing.work_item.assigned`, `akili.ai.handover.requested` |
| Failure modes | Inference latency miss → **cancel and discard**, count the miss, never render late; `gw-llm` budget hard-stop → degrade to retrieval-only assist (knowledge and canned responses still work); retrieval failure → suppress suggestions rather than emit ungrounded text (§0.10 rule 4); transcript gap → summarise from the available window with a visible coverage indicator; T3/T4 language → suppress generative suggestions, retain retrieval and translation with a quality caveat |
| Scaling | Stateless workers, horizontally scaled; per-tenant concurrency caps and a token-bucket per agent session. Cost budget is the binding constraint, not CPU — assist is invoked on every turn of every human interaction, so per-turn cost is capped and enforced by `gw-llm` (§0.10 rule 9) |
| SLO (proposed — absent from §0.11) | 99.9% availability; suggestion p95 < 1.5 s (chat) / < 1.0 s (voice); missed-window rate < 5%; zero ungrounded factual suggestions |

---

## 8.13 MVP / V1 / V2 / Enterprise split

| Capability | MVP | V1 | V2 | Enterprise |
|---|---|---|---|---|
| Workspace shell, work list, active pane, context pane | ● | | | |
| Voice via in-browser WebRTC, full call controls | ● | | | |
| Chat and WhatsApp handling | ● | | | |
| Email handling (reply, quote, attachments, templates) | | ● | | |
| Social DM channels | | ● | | |
| Multi-interaction stack, park, sticky assignment | ● | | | |
| Screen-pop with sync/async split | ● | | | |
| Handover Context Package — required fields | ● | | | |
| Handover Context Package — full field set incl. prior escalations, media refs | | ● | | |
| Handover triggers 1, 2, 3, 5, 6, 16 (guardrail, explicit, Tier 4, confidence, language, dependency failure) | ● | | | |
| Handover triggers 4, 7, 8, 10, 11, 12, 15 | | ● | | |
| Handover triggers 9, 13, 14 (tenant workflow rules, supervisor pull-back) | | | ● | |
| Chat seamless handover with transition message | ● | | | |
| Voice warm transfer with on-screen briefing | ● | | | |
| Voice whisper briefing (TTS) | | ● | | |
| Email AI-draft handoff with approval | | ● | | |
| Human → AI deflect and scheduled AI follow-up | | | ● | |
| Failure treatment ladder: queue, EWT, ticket | ● | | | |
| Failure ladder: callback, voicemail-to-ticket, async conversion | | ● | | |
| Failure ladder: HITL machine translation | | | ● | |
| Assist: live transcript, knowledge surfacing with citation | ● | | | |
| Assist: response suggestions, NBA, live summary | | ● | | |
| Assist: auto wrap-up (disposition + notes) | | ● | | |
| Assist: compliance prompts and prohibited-phrase warnings | | ● | | |
| Assist: translation, in-the-moment coaching | | | ● | |
| Assist: acceptance analytics to `svc-aiops`, matched-cohort AHT proof | | ● | | |
| Customer 360 native fields, timeline, tickets | ● | | | |
| Federated external-system panels via `svc-integration` | | ● | | |
| Field masking, role-gated reveal, reveal audit | ● | | | |
| Step-up verification, OTP dispatch, KBA | | ● | | |
| Voice biometric verification | | | | ● |
| Agent state machine, reason codes, forced states | ● | | | |
| Concurrency budget, per-channel limits, blended rules | ● | | | |
| Occupancy computation, 78% target, 85% alarm | | ● | | |
| Supervisor wallboard, queue and agent monitor | ● | | | |
| Silent monitor / whisper / barge (WebRTC legs) | | ● | | |
| Monitor / barge on PSTN legs via conference bridge | | ● | | |
| Intraday adherence, exception coding | | ● | | |
| Approval queues (AI drafts, refunds, Tier-3) | | ● | | |
| Escalation inbox, coaching launch, alert configuration | | ● | | |
| Mobile supervisor (React Native) | | | ● | |
| Tauri 2 desktop wrapper: device control, screen recording, kiosk, capture blocking | | | ● | |
| Co-browse and screen share | | | ● | |
| WCAG 2.2 AA, keyboard scheme, reduced motion | ● | | | |
| RTL (Arabic), MVP locale set (en/fr/ar/pt) | ● | | | |
| V1 locale set (sw/af/am), per-organization terminology | | ● | | |
| V2 locale set (zu/ha/yo/ig) | | | ● | |
| Environment Readiness Check | | ● | | |
| Custom panel/action SDK for tenant extensions | | | ● | |
| Dedicated `svc-realtime` capacity, custom shortcut schemes, white-label theming | | | | ● |
| On-premise/dedicated-cell desktop distribution with signed wrapper | | | | ● |

---

## 8.14 Testing approach

| Layer | Method | Gate |
|---|---|---|
| **Component** | Vitest + Testing Library for every interactive component; interaction-surface components tested against the full channel capability matrix (§8.4.1) as a table-driven fixture, so a new channel descriptor cannot ship without control coverage | ≥ 80% line coverage on changed code (§0.13 item 2) |
| **Visual regression** | Playwright screenshots at 1366×768, 1920×1080 and 320 px reflow, in light and dark, LTR and RTL, for every workspace state: offer, pop, handover, masked field, degraded L2/L3, error panels. Deterministic clock and seeded fixtures. | Zero unreviewed diffs |
| **Handover-context completeness** | A dedicated suite runs a corpus of ≥ 200 recorded escalation scenarios (one per trigger, per channel, per language tier) through `svc-ai-orchestrator` and asserts: every *Required* field present or explicitly `unavailable` with a reason; side-effect flags correct against the tool ledger; summary slots within word limits; the package renders with no empty layer-1 or layer-2 slot; package hash stable. **A missing required field fails the build.** | Non-waivable |
| **Ten-second absorption** | Instrumented usability protocol: an agent is shown a cold handover and must state the customer's goal, the verification state and the outstanding action. Pass threshold: ≥ 90% of agents correct within 10 s across the scenario corpus. Run at each release candidate with ≥ 12 agents. | Release gate at V1 |
| **End-to-end journeys** | Playwright against a seeded cell with synthetic carriers and a stubbed LLM: inbound call → AI → guardrail interrupt → warm transfer → agent resolves → disposition → ticket; chat → confidence handover → transfer to a second agent → escalation to supervisor; email AI draft → approval → send; handover failure → callback offer → callback delivered; T4 language → immediate route; supervisor barge; agent goes offline mid-interaction → reassignment | Full suite green per §0.13 item 11 |
| **Latency under simulated 3G** | Every budget in §8.2.2 asserted under Chrome DevTools throttling profiles `2Mbps/150ms`, `1Mbps/300ms/2% loss` and `LTE-failover`, plus a 4 GB / 2-core cgroup. Budgets are CI assertions with numeric thresholds, not dashboards. | Fail the build on regression > 10% |
| **Degradation ladder** | Deterministic network-fault injection (toxiproxy) driving each level L1–L5, asserting the *exact* sacrifice set per level, that voice survives L3, and that queued agent-authored work replays exactly once after L4/L5 | Non-waivable |
| **Memory soak** | 8 h headless session: 20 open conversations, 200 interactions handled, dehydration cycles. Assert heap ≤ 350 MB at the end, no monotonic growth, no detached-node leak, zero full-page reloads | Nightly |
| **`svc-realtime` load** | k6/Artillery with synthetic agent clients: **3,000 sessions per pod** at floor profile, then 5,000 to find the knee. Assert event→client p95 < 300 ms, offer delivery 100% within 2 s, resume-after-kill correctness with zero lossless-class message loss, and graceful shed behaviour beyond the knee. Also a 50,000-session cell-level test at V1. | Per-release |
| **Presence and concurrency** | Property-based tests over the state machine: no illegal transition reachable, capacity never exceeded under concurrent offers, occupancy arithmetic exact against a reference implementation, deferred state changes always eventually applied | Non-waivable |
| **Accessibility automation** | axe-core on every route and every workspace state in CI; keyboard-only traversal test asserting every action in §8.11.1 is reachable and that focus is never stolen by an arriving offer; contrast verified on the token set | Zero violations of AA rules |
| **Screen-reader** | Manual NVDA + Chrome pass per release against a scripted scenario set; live-region verbosity verified as usable, not merely present | Release gate |
| **Localisation** | Pseudo-localisation (+40% string expansion) across every screen; RTL layout snapshot suite; ICU plural coverage per locale; missing-key detection fails the build | Per-release |
| **Usability with real agents on real hardware** | Quarterly on-site sessions at a partner BPO on *their* machines and *their* network: 8–12 agents, live traffic where permissible, measuring time-to-first-response after pop, handover absorption, wrap-up time, error rate on internal-vs-public reply, and reveal-flow friction. Findings are backlog items with owners, not a report. | Quarterly; V1 gate |
| **Compliance and audit** | Assert that no full PAN, CVV or credential is ever present in any `web-agent` network response (automated response-body scanning in E2E); every reveal, verification and monitor action produces the expected `svc-audit` record; disclosure re-delivery on AI handback | Non-waivable |

Two positions are stated explicitly because they are commonly skipped. **The floor machine is a first-class CI target**: a 4 GB / 2-core / throttled profile runs on every pull request touching `web-agent`, because regressions on the reference hardware are invisible on a developer's laptop and are discovered by the customer. And **handover completeness is a build gate, not a monitoring metric** — a regression that silently drops the tool ledger from the package would degrade CSAT for weeks before anyone attributed it correctly.
