# PART VI — VOICE & WEBRTC ARCHITECTURE

**Status:** Conforms to Part 0 (canonical decisions). Where this document appears to diverge, Part 0 wins and this document is defective.
**Owner:** Voice platform team, Enexus Services Limited
**Scope:** `gw-voice`, `svc-telephony`, `svc-recording`, `svc-transcript`, and the voice path of `svc-speech`. Text/digital channels are Part VII; routing internals are Part VIII; AI orchestration internals are Part X.

---

## 6.1 Voice architecture overview

### 6.1.1 The invariants

Seven rules constrain every signal path below. They are derived from D1, D4, D5 and §0.10 of Part 0.

| # | Invariant | Consequence |
|---|---|---|
| V1 | Media never leaves the jurisdiction cell that owns the tenant | One SFU cluster, one SIP edge and one media-worker pool per cell; no cross-cell media relay, ever |
| V2 | Signalling and media are separate planes with separate failure domains | Kamailio can fail without dropping established RTP; LiveKit nodes can fail without losing SIP registration state |
| V3 | Every call is anchored unless a tenant explicitly buys direct-media | Recording, AI, supervisor monitoring, DTMF masking and analytics all require anchoring. Direct media is an Enterprise opt-out, not a default |
| V4 | A call becomes a `work_item` the instant it needs a human or a queue decision | `svc-routing` never learns SIP. It sees `type: voice_inbound \| voice_outbound \| voice_webrtc \| callback` |
| V5 | Carrier selection is a runtime decision made per attempt, not per number | `svc-telephony` is consulted on every origination and re-consulted on every failover |
| V6 | The AI agent is a call leg, not a special mode | Same leg lifecycle, same recording, same transfer semantics as a human softphone leg |
| V7 | Degrade to human, never fail closed (§0.2 principle 6) | Every AI or speech dependency has a defined path ending in a queued work item |

### 6.1.2 Plane map

```
                        ┌───────────────────────── CELL (e.g. ng-1, Lagos) ─────────────────────────┐
  PSTN / Carriers       │                                                                          │
  ┌──────────────┐      │  SIGNALLING PLANE            CONTROL PLANE           MEDIA PLANE          │
  │ Africa's     │ SIP  │  ┌──────────────┐            ┌──────────────┐       ┌─────────────────┐   │
  │ Talking KE/  ├──TLS─┼─▶│  Kamailio    │◀──HTTP────▶│   gw-voice   │◀─gRPC▶│  LiveKit SIP    │   │
  │ UG/NG        │      │  │  (SBC/       │            │  (TS control │       │  (B2BUA/media   │   │
  ├──────────────┤      │  │  registrar/  │            │   plane)     │       │   bridge)       │   │
  │ Local SIP ZA │──────┼─▶│  fraud/      │            └──────┬───────┘       └────────┬────────┘   │
  ├──────────────┤      │  │  topology    │                   │                        │            │
  │ Wholesale SIP│──────┼─▶│  hiding)     │            ┌──────▼───────┐       ┌────────▼────────┐   │
  ├──────────────┤      │  └──────────────┘            │svc-telephony │       │  LiveKit SFU    │   │
  │ Twilio (FB)  │──────┼─▶       ▲                    │ (CAL: LCR,   │       │  (rooms, mixing)│   │
  ├──────────────┤      │         │                    │  numbers,    │       └────┬───────┬────┘   │
  │ Chime SDK NG │──────┼─────────┘                    │  CDR, fraud) │            │       │        │
  └──────────────┘      │                              └──────────────┘   ┌────────▼──┐ ┌──▼──────┐ │
                        │                                                 │ media-    │ │ AI agent│ │
  Browsers / Apps       │  ┌──────────────┐            ┌──────────────┐   │ worker    │ │ worker  │ │
  ┌──────────────┐ WSS  │  │ svc-realtime │◀──────────▶│ svc-routing  │   │ (rec tap, │ │(LiveKit │ │
  │ widget-web   ├──────┼─▶│ (signalling  │            │   (ACD)      │   │ DTMF, MOH,│ │ Agents, │ │
  │ web-agent    ├──────┼─▶│  for WebRTC) │            └──────────────┘   │ analytics)│ │ Python) │ │
  └──────────────┘      │  └──────────────┘                               └─────┬─────┘ └────┬────┘ │
        │               │                                                       │            │      │
        │ ICE/TURN      │                              ┌──────────────┐   ┌─────▼─────┐ ┌────▼────┐ │
        └───────────────┼─────── Cloudflare ──────────▶│svc-recording │   │svc-        │ │svc-     │ │
                          Realtime TURN (relay)        │  (R2, PCI)   │   │transcript │ │speech   │ │
                        │                              └──────────────┘   └───────────┘ └─────────┘ │
                        └──────────────────────────────────────────────────────────────────────────┘
```

### 6.1.3 Path 1 — inbound PSTN

```
Caller (MTN NG mobile)
  │ 1. dials +234 DID
  ▼
Carrier (Africa's Talking NG)  ── SIP INVITE over TLS ──▶ Kamailio (ng-1 edge)
                                                            │ 2. ACL/IP+cert auth, rate limit,
                                                            │    topology hiding, fraud rules
                                                            │ 3. HTTP: "who owns +234...?"
                                                            ▼
                                                        svc-telephony  ── number → tenant/org/
                                                            │             entry_point, jurisdiction
                                                            ▼
                                                        gw-voice  4. create call{state=created}
                                                            │     5. screening: CLI, DNC, blocklist,
                                                            │        velocity, spend cap
                                                            │     6. emit akili.voice.call.offered
                                                            ▼
Kamailio ── INVITE ──▶ LiveKit SIP  7. 183/200 + SDP, anchor media, join room call:<id>
                                        │
                          ┌─────────────┴──────────────┐
                          ▼                            ▼
                    media-worker                 8. treatment decision
                    (rec tap, DTMF,                 ├─ business hours? → after-hours treatment
                     MOH, analytics)                ├─ AI-eligible? → AI agent leg (§6.5)
                                                    └─ else → svc-routing work_item
                                                                 │
                                                     9. akili.routing.work_item.enqueued
                                                        queue treatment (§6.11)
                                                                 │
                                                    10. akili.routing.work_item.assigned
                                                                 ▼
                                              gw-voice creates agent_softphone leg
                                                                 │
                                              11. WebRTC offer → web-agent via svc-realtime
                                              12. leg answered → bridge in room
                                              13. akili.voice.call.answered (stop ASA clock)
```

### 6.1.4 Path 2 — outbound PSTN (agent-initiated and campaign)

```
Trigger: agent click-to-dial | campaign pacing engine | workflow action | callback due
  │
  ▼
gw-voice  POST /v1/calls {to, from_hint, purpose, campaign_id?}
  │ 1. compliance pre-flight → svc-compliance
  │    (consent record, DNC/DND list, calling window, per-country rules)
  │ 2. akili.voice.call.initiated
  ▼
svc-telephony  GET /v1/routes:select
  │ 3. LCR + quality scoring + spend cap + CLI selection (local presence)
  │ 4. returns ordered route list [carrier, trunk, cli, egress_pop]
  ▼
LiveKit SIP ── INVITE ──▶ Kamailio ── egress trunk ──▶ Carrier ──▶ Callee
  │                                        │
  │  5. PDD watchdog (SLO p95 < 2 s)       │ 183 SDP / 180 Ringing
  │  6. on 4xx/5xx/timeout → next route    │
  │     akili.voice.carrier.failed_over    ▼ 200 OK
  │                                    7. AMD (campaign only) → human | machine | fax | SIT
  ▼
Agent leg pre-bridged (progressive/preview) OR bridged on answer (predictive)
  │ 8. AI-disclosure primitive fires if the answering leg is an AI agent (§0.10.1)
  │ 9. akili.voice.call.answered
```

### 6.1.5 Path 3 — website WebRTC call

```
Browser (widget-web, Preact, Shadow DOM, < 60 KB gzip)
  │ 1. user taps "Call us"
  │ 2. widget requests capability probe (UDP/TURN reachability, mic presence)
  │ 3. POST /v1/webrtc/tokens  ──▶ gw-voice ──▶ mint scoped LiveKit JWT
  │                                  (tenant, org, room, grants, TTL 120 s)
  │ 4. getUserMedia({audio}) → OS permission prompt
  ▼
LiveKit client SDK ── ICE gathering ──▶ Cloudflare Realtime TURN (relay candidates)
  │                                     STUN host/srflx candidates
  │ 5. DTLS-SRTP to LiveKit SFU (self-hosted, in-cell)
  ▼
Room webrtc:<session_id>
  │ 6. gw-voice creates call{state=created}, leg{role=customer_webrtc}
  │ 7. svc-routing work_item{type: voice_webrtc}   ← identical ACD path as PSTN
  │ 8. queue treatment played into the room by media-worker
  │ 9. agent_softphone leg joins the same room; no transcoding (Opus↔Opus)
  ▼
Degradation ladder (§6.8.5): bitrate step-down → mono 16 kHz → TURN-only →
  reconnect (ICE restart) → session resume → callback offer (work_item{type: callback})
```

### 6.1.6 Path 4 — agent softphone leg

The agent leg is always WebRTC into the in-cell LiveKit SFU. We do not ship a SIP softphone as the primary path, and we do not register agent endpoints to Kamailio at MVP.

| Property | Decision | Rationale |
|---|---|---|
| Transport | WebRTC (DTLS-SRTP) over the same SFU as customer WebRTC | One media plane, one codec (Opus), no transcoding on the agent leg |
| Signalling | `svc-realtime` WebSocket carrying LiveKit room tokens + `gw-voice` control events | Reuses the desktop's existing socket; no second connection to keep alive |
| Device control | Browser `MediaDevices` at MVP; Tauri 2 wrapper at V2 for headset hook/HID and multi-device selection | Part 0 §0.3 |
| Deskphone / physical SIP handset | Kamailio registrar with per-agent credentials, TLS+SRTP mandatory — V2, BPO-driven | Some banking floors mandate physical handsets |
| Failover | Two SFU regions inside the cell where the cell has two AZs (`za-1`: Cape Town + Johannesburg); otherwise node-level failover within one cluster | V1 |

### 6.1.7 Path 5 — AI-agent leg

```
gw-voice decides "AI handles this"
  │ 1. dispatch job on NATS → ai-agent-worker pool (LiveKit Agents, Python)
  │ 2. worker joins room call:<id> as leg{role=ai_agent, concurrency_cost=0}
  │ 3. svc-ai-orchestrator opens session; akili.ai.session.started
  │ 4. MANDATORY AI disclosure from svc-compliance approved set;
  │       akili.ai.disclosure.delivered (immutable record, exact text + timestamp)
  ▼
Realtime loop (§6.5): VAD → EOT → STT → guardrail → plan → tools → TTS → RTP
  │ 5. every TTS frame carries the synthetic-audio marking (§0.10.2)
  │ 6. akili.ai.turn.completed per turn with confidence + basis
  ▼
Exit conditions
  ├─ resolved            → akili.ai.resolution.claimed → wrap → svc-billing (Verified Resolution)
  ├─ customer asks human → immediate, unconditional (§0.10.6) → work_item{type: voice_inbound}
  ├─ confidence low      → akili.ai.confidence.below_threshold → handover
  ├─ compliance signal   → hard interrupt, protocol, qualified human queue
  ├─ T4 language         → acknowledge from phrase bank, route (never attempt resolution)
  └─ speech/LLM outage   → degrade-to-human ladder (§6.12)
```

The AI leg carries `concurrency_cost = 0` so it never consumes agent capacity, but it is still a leg: it appears in the CDR, it is recorded on its own channel, it can be barged by a supervisor, and it can be transferred exactly like a human leg.

### 6.1.8 Path 6 — warm, cold and consult transfer

```
COLD (blind) transfer — no consultation
  A(customer) ──bridged── B(agent1)
  B invokes transfer(target)
    │ 1. call.state → transferring
    │ 2. new leg C created (agent2 | queue | external PSTN)
    │ 3. on C answered: unbridge B, bridge A↔C, release B
    │ 4. akili.voice.call.transferred {mode: cold}
    │ 5. B enters wrapping immediately; disposition owed by B
  A ──bridged── C

WARM (consult / attended) transfer
  A ──bridged── B
  B invokes consult(target)
    │ 1. A moved to hold: MOH from media-worker, A hears no consult audio
    │ 2. leg C created; B↔C bridged in a private sub-mix (consult room)
    │ 3. B may: complete → A↔C bridged, B released
    │            cancel  → C released, A un-held, B↔A resumed
    │            conference → A, B, C all in one mix (§6.1.9)
    │ 4. events: akili.voice.consult.started, then .completed | .cancelled
  Note: hold-time on A is measured and surfaced; consult audio is recorded on
  its own channel and is redaction-eligible independently of the customer channel.

SUPERVISED (transfer to queue with context)
  Same as cold, but step 2 creates a work_item carrying routing_context
  {ai_summary, sentiment, prior_agent_id, transfer_reason} so the receiving
  agent gets a screen pop before answering. This is the default for
  AI→human handover: never a naked bridge.
```

### 6.1.9 Path 7 — conference

```
Room call:<id> is already a mixing domain. Conference = ≥3 active legs.

  legs: customer_pstn, agent_softphone, external_transfer(specialist),
        supervisor_monitor(barge), ai_agent(silent transcriber)

  ┌────────────────── LiveKit room call:<id> ───────────────────┐
  │  mix_customer   ← agent + specialist + supervisor(if barge) │
  │  mix_agent      ← customer + specialist + supervisor(all)   │
  │  mix_whisper    ← supervisor only → agent leg               │
  │  tap_dual       ← per-leg discrete streams → svc-recording  │
  └─────────────────────────────────────────────────────────────┘

Per-leg audio policy matrix (who hears whom) is a table on the leg, not code:
  leg.audio_policy = { hears: [leg_role...], heard_by: [leg_role...] }

Monitor  : supervisor hears all, heard by none
Whisper  : supervisor hears all, heard by agent only
Barge    : supervisor hears all, heard by all
Takeover : agent leg released, supervisor becomes the agent leg (role change,
           same call_id, CDR retains both agent identities)
```

Conference is capped per tenant (`max_conference_legs`, default 8) because mixing cost is linear in legs and the media-worker budget in Part XX assumes ≤3 legs on 95% of calls.

---

## 6.2 Carrier Abstraction Layer — `svc-telephony`

This is decision D1. It is the single largest cost lever in the platform and it is a V1 requirement, not a V2 optimisation.

### 6.2.1 The arbitrage, with numbers

All figures below are the vendors' own published rates as at 20 August 2026 (see `research/vendor_pricing_research.md`). FX: USD/NGN 1,348.12, USD/KES 129.50, USD/ZAR 16.179.

| Country | Twilio Programmable Voice, outbound mobile $/min | Africa's Talking outbound $/min | Spread | Twilio inbound $/min | AT inbound |
|---|---|---|---|---|---|
| **Nigeria** | **0.2349** | **0.0148** (MTN, NGN 20) / 0.0111 (other, NGN 15) | **15.9×** | no voice-enabled local DID | NGN 5.00 |
| **Kenya** | **0.3933** | **0.0193** (KES 2.50) | **20.4×** | 0.0239 | KES 0.50 |
| **South Africa** | 0.0499 | 0.0284 (ZAR 0.46) | 1.76× | 0.0107 | ZAR 0.0017 🚩 |
| Ghana | 0.5318 | GHS 0.20 (FX unverified) | — | 0.1355 (mobile DID) | GHS 0.009 |
| Uganda | 0.6365 | UGX 290 (FX unverified) | — | no local DID | UGX 45 |
| Tanzania | 0.5722 | TZS 60 (FX unverified) | — | no local DID | TZS 17 |
| Egypt | 0.2090 | not offered | — | no local DID | — |

Two derived facts drive the whole design:

1. **At Twilio Nigerian rates, telephony is ~94% of a voice-AI minute.** A self-assembled call — LiveKit agent $0.010/min + AssemblyAI Universal-Streaming STT $0.0025/min + a Gemini-Live-class speech-to-speech leg at ~$0.0225/min (or Gemini Flash-Lite LLM ~$0.001 + Deepgram Aura-1 TTS ~$0.003) + Africa's Talking NG termination $0.0148 — lands at roughly **$0.03/min, of which about half is telephony**. The same call on Twilio NG termination is **$0.2349 + ~$0.016 ≈ $0.25/min, 8× more**. Optimising model choice before fixing termination is misallocated effort.
2. **South Africa is a POP-configuration trap, not a rate problem.** Twilio Elastic SIP Trunking terminates ZA at **$0.0322/min fixed and $0.0459/min mobile from the Twilio-ZA POP**, versus **$0.4685 fixed / $0.3709 mobile** on the standard route — a **14.5× / 8.1× penalty for not pinning egress to the local POP**. This is an easy, silent and expensive misconfiguration. `svc-telephony` therefore treats `egress_pop` as a first-class, asserted, monitored attribute of every trunk, and a route whose observed cost per minute deviates from its rate-card cost by >20% for an hour raises a P2.

### 6.2.2 The three-tier price structure

| Tier | Example | KE/NG $/min | Carries | When it wins |
|---|---|---|---|---|
| Domestic in-country aggregator | Africa's Talking (KE, UG, NG only) | 0.011–0.029 | On-net domestic termination, local DIDs, local KYC | Default for KE/UG/NG. An order of magnitude below the alternatives |
| Wholesale SIP interconnect | VoiceBuy-class aggregators 🚩 (directional, "subject to frequent market adjustments") | NG 0.050–0.160 premium CLI / 0.050–0.095 standard; KE 0.110–0.180 / 0.070–0.110; ZA 0.015–0.045 / 0.008–0.020; EG 0.070–0.120 / 0.040–0.075; GH 0.180–0.260 / 0.120–0.170; ET 0.220–0.320 / 0.160–0.220 | Interconnect, LCR, fraud and quality risk; commercial minimums | Countries where no domestic aggregator exists (ZA outside a local interconnect, EG, GH, ET) and for overflow capacity |
| CPaaS retail | Twilio | NG 0.2349, KE 0.3933, ZA 0.0499 | One API, zero carrier relationships, best-in-class reliability | Fallback only, and as the ZA POP route. Priced as an availability insurance premium |

**Structural conclusion:** in Africa, domestic interconnect beats international wholesale beats CPaaS retail. The winning architecture is per-country local termination with CPaaS fallback, never a single global CPaaS.

### 6.2.3 Carrier adapter interface (conceptual)

Every adapter implements the same port. No adapter-specific logic appears anywhere outside `services/svc-telephony/adapters/*`. Adapters are declarative where possible: a pure-SIP carrier is described by configuration, not code.

| Capability | Contract | Notes |
|---|---|---|
| `describe()` | Static capability descriptor: countries served, number types, protocols (SIP/TLS, HTTP API), codecs offered, DTMF modes, max concurrent channels, CLI-manipulation support, SIP REFER support, early-media behaviour, STIR/SHAKEN support | Read at boot and cached in NATS KV; drives route eligibility |
| `rate_card()` | Destination prefix → rate, in the carrier's billing currency, with billing increment (1/1, 60/60, 60/1) and minimum duration | Rate cards are versioned tenant-invisible artefacts with an effective-from date; a rate change is an event, not a config edit |
| `originate(intent)` | Place an outbound leg. Input: E.164 destination, CLI, codec preference, timeout, DTMF mode, headers. Output: carrier call reference + provisional SDP or trunk selection | For SIP carriers this is a trunk selection consumed by LiveKit SIP; for HTTP-API carriers (Africa's Talking) it is an API call plus a callback correlation |
| `accept(offer)` | Validate and admit an inbound INVITE: source authentication mode (IP ACL, digest, mTLS), expected headers, DID ownership assertion | Kamailio enforces; the adapter supplies the policy |
| `hangup(ref, cause)` | Terminate, mapping our internal cause to the carrier's | Cause mapping table is per-adapter and is the source of the normalised `hangup_cause` on the CDR |
| `dtmf(ref, digits, mode)` | Send digits out-of-band | Mode negotiated at answer, not assumed |
| `refer(ref, target)` | Carrier-side transfer where supported | Reduces anchored-media minutes; only used when recording is not required for the remaining call |
| `capabilities_probe()` | Synthetic test call on a schedule; measures PDD, ASR, MOS proxy, DTMF round-trip | Feeds quality-based routing (§6.2.5) |
| `number_search(criteria)` / `number_provision(order)` / `number_release(id)` | Inventory lifecycle | Some carriers are manual/ticketed; the adapter models that as an async order with states |
| `regulatory_requirements(country, number_type)` | The document checklist (§6.2.7) | Drives the admin console's provisioning wizard |
| `cdr_pull(window)` | Reconciliation feed | Mandatory: we reconcile our own CDRs against the carrier's daily and alert on >0.5% minute variance |

### 6.2.4 The adapter set at V1

| Adapter | Countries | Protocol | Role | Key rates (vendor-published) |
|---|---|---|---|---|
| `africas-talking` | KE, UG, NG (voice confirmed live in these three only, per Africa's Talking' own coverage page — the KE/UG/NG restriction is a hard constraint, not a preference) | HTTP API + SIP | **Primary domestic** for KE/UG/NG | NG out $0.0111–0.0148, in NGN 5.00; KE out $0.0193, in KES 0.50. Numbers: KE KES 5,000 +16% VAT setup (~$38.6) and KES 2,000 +16% VAT/mo (~$15.4); NG free–NGN 6,000 +7.5% VAT setup, NGN 7,000–10,000 +7.5% VAT/mo (~$5.2–7.4) |
| `sip-local-za` | ZA | SIP/TLS + SRTP, direct interconnect | **Primary domestic** for ZA; media anchored in `za-1` | Commercially negotiated; benchmark is wholesale ZA $0.008–0.045/min and Twilio-ZA POP $0.0322/$0.0459 |
| `sip-wholesale` | Multi (EG, GH, ET, ZW, ZM, MA, francophone WA) | SIP/TLS | Cost tier 2; premium-CLI and standard-CLI variants modelled as **separate routes** | See §6.2.2 table 🚩 directional |
| `twilio` | Global | Elastic SIP Trunking (preferred) + Programmable Voice | **Fallback and quality backstop.** ZA route must pin `egress_pop = twilio-za` | ZA POP $0.0322 fixed / $0.0459 mobile; KE in $0.0239, number $16.00/mo; ZA number $1.50 local / $4.00 mobile; client leg $0.0040/min both directions in every country; recording $0.0025/min, recording storage $0.0005/min/mo, SIP Insights advanced $0.0024/min |
| `chime-sdk-voice` | **NG inbound**, US, global Voice Connector | SIP (Voice Connector) | **Nigerian origination.** Amazon Chime SDK PSTN inbound Nigeria at **$0.003000/min** (toll only, no toll-free) is the cheapest published Nigerian origination from a tier-1 hyperscaler, against Twilio's "apply and hope" Nigerian DID position | NG inbound $0.003/min; outbound/Voice Connector $0.0048/min; toll-free number $1/mo. We do **not** use Chime's call analytics ($0.023/min) or recording ($0.010/min) — those are ours |
| `telnyx` | NG, ZA numbers; per-minute rates gated | SIP | Number-inventory diversification only | NG local numbers from $25/mo; ZA local from $4/mo; generic from $1/mo with volume discounts to $0.25/mo |

Two adapter-set notes. First, using Amazon Chime SDK Voice Connector for Nigerian origination is **not** a violation of Part 0 §0.4's rejection of managed CCaaS: we are buying a carrier interconnect, not a contact-centre platform. Amazon Connect remains a benchmark ($0.038/voice-min) and not a substrate. Second, Africa's Talking' own pricing page quotes voice rates for seven countries while its coverage page lists voice in only three; the adapter's `describe()` returns KE/UG/NG only, and adding a country requires a signed confirmation from the carrier recorded as an ADR.

### 6.2.5 Least-cost and quality-based routing

Route selection is a scored ordering, not a price sort. `GET /v1/routes:select` returns an ordered list; `gw-voice` walks it on failure.

**Inputs to the score:**

| Input | Source | Effect |
|---|---|---|
| Rate for the destination prefix | Adapter `rate_card()`, versioned | Base cost per minute at the billing increment |
| Billing increment and minimum duration | Rate card | A 60/60 carrier at $0.010 beats a 1/1 carrier at $0.012 only above ~50 s expected duration; expected duration comes from the campaign or queue's historical AHT |
| Number-type detection | Prefix + HLR/MNP lookup cache (7-day TTL) | Nigerian mobile vs fixed rates differ; MNP ported numbers mis-rate without lookup |
| Carrier ASR (Answer-Seizure Ratio) | Rolling 15-min and 24-h windows per carrier × destination prefix | Below `asr_floor` (default 45%, per-country configurable) the route is demoted; below 25% it is suspended and drained |
| ACD (Average Call Duration) | Same windows | A collapsing ACD with steady ASR indicates false-answer supervision or audio failure — the classic wholesale fraud/quality signature. Demote hard |
| PDD (Post-Dial Delay) | Measured per attempt | Part 0 SLO: PDD p95 < 2 s. Routes breaching for 15 min are demoted |
| MOS proxy | Media-worker RTCP: jitter, loss, burst loss density, R-factor estimate | Below 3.6 estimated MOS the route is demoted; below 3.0 suspended |
| DTMF round-trip success | `capabilities_probe()` | A carrier that mangles RFC 2833 is unusable for IVR/PCI flows regardless of price |
| CLI integrity | Probe call to an owned DID reading back the received CLI | Carriers that strip or rewrite CLI break local presence and NCC identification duties; they are premium-CLI-ineligible |
| Concurrency headroom | Live channel count vs contracted capacity | Prevents 503 storms at campaign ramp |
| Tenant spend cap and remaining budget | `svc-billing` | Hard-stop, not soft-warn, on voice |
| Jurisdiction policy | `svc-compliance` | A route whose media would leave the cell is ineligible, whatever the price |
| Tenant route policy | `svc-config` | `cheapest \| balanced \| quality_first \| carrier_allowlist`. A bank on `quality_first` may forbid standard-CLI wholesale entirely |

**Scoring rule.** `score = normalised_cost × w_cost + (1 − quality_index) × w_quality + concurrency_penalty`, with `w_cost`/`w_quality` from the tenant's route policy (`cheapest` = 0.85/0.15, `balanced` = 0.5/0.5, `quality_first` = 0.15/0.85). `quality_index` is a weighted blend of ASR, ACD stability, PDD and MOS proxy over the trailing 24 h with a 15-min recency bias. Ties break to the carrier with the lower 30-day dispute rate. Every selection writes the score inputs onto the CDR so that a routing decision is reconstructable months later — this is a support and a commercial-dispute requirement, not telemetry.

**Failover.** Automatic, bounded and observable.

| Trigger | Action | Bound |
|---|---|---|
| SIP 503, 504, 408, no 100 Trying within 1,500 ms | Advance to next route immediately | Max 3 route attempts per call, then fail with a normalised cause |
| SIP 486 (busy), 480, 603 | **Do not** failover — the callee state is real | — |
| SIP 403, 401, 407 | Failover **and** raise a P2: this is credential or ACL drift, not congestion | Route suspended after 5 in 60 s |
| Early media with no RTP for 4 s | Treat as failed answer, failover, flag route for false-answer review | Counts against the 3-attempt bound |
| Carrier-wide ASR collapse (>50% relative drop, 5-min window, ≥30 attempts) | Drain carrier: existing calls unaffected, new selections exclude it, `akili.voice.carrier.failed_over` at carrier scope | Auto-recovery requires 20 successful probe calls |
| Cell-level SIP edge loss | Carrier-side failover to the secondary Kamailio VIP; DNS SRV weights plus per-carrier secondary IP in their ACL | Pre-provisioned with every carrier at contract time — a carrier that will not accept two signalling IPs is not onboarded |

Failover on outbound is safe. **Failover on inbound is the carrier's job**, which is why every carrier contract must carry two signalling targets, and why we hold at least two origination carriers in every country where the traffic justifies it — the exception being Nigeria, where Chime SDK Voice Connector at $0.003/min inbound plus Africa's Talking is exactly that pair.

### 6.2.6 Number inventory

`svc-telephony` owns the number as a first-class entity with lifecycle, not a config string.

| Field group | Contents |
|---|---|
| Identity | `e164`, `country`, `number_type` (mobile / geographic / national / toll-free / short-code), `prefix_locality`, `carrier_id`, `carrier_ref` |
| Assignment | `tenant_id`, `organization_id`, `entry_point_id`, `campaign_id?`, `cli_pool_id?` |
| Commercial | `setup_cost`, `monthly_cost`, `currency`, `contract_ref`, `renewal_date`, `utilisation_30d` (minutes and unique callers) |
| Regulatory | `kyc_state` (`not_started \| documents_pending \| submitted \| approved \| rejected \| expired`), `document_set[]`, `evidence_uri[]` (encrypted, in-cell), `authority`, `expiry`, `attestation_history[]` |
| Operational | `capabilities` (voice / SMS / fax), `dtmf_mode`, `codecs`, `max_concurrent`, `status` (`provisioning \| active \| suspended \| porting_out \| released`) |

Unassigned numbers with zero minutes for 60 days raise a cost-recovery task — at Twilio Kenya's $16.00/mo and Telnyx Nigeria's $25/mo, idle DID inventory is a real line item, and a BPO tenant with 200 stale numbers is spending $3,000–5,000/month on nothing.

### 6.2.7 Regulatory KYC per country

Number provisioning is a compliance workflow with a document state machine, surfaced in `web-admin` as a per-country checklist. `svc-telephony` will not submit an order until the document set validates, and `svc-compliance` holds the evidence.

| Country | Hard constraints | Required documents | Platform enforcement |
|---|---|---|---|
| **Nigeria** | Mobile numbers are **businesses only — not available to individuals**. Proof of a **business address inside Nigeria**. An **executed Letter of Authorization** is mandatory. NCC **Do-Not-Disturb shortcode 2442** must be honoured. Callers must identify themselves and state purpose (Consumer Code of Practice Regulations 2007). NDPA 2023 / NDPC governs marketing data | (a) Certificate of Incorporation / business registration; (b) proof of Nigerian business address; (c) signed Letter of Authorization on the carrier's template | Individual-entity tenants are blocked from NG mobile orders at the API. LoA is generated from a template with the tenant's registered details, countersigned, hashed and stored. Outbound to any number on the 2442-derived DND list is refused by the compliance pre-flight, not merely warned |
| **Kenya** | **Local address inside the prefix's locality is required; PO boxes are not accepted** | Business: commercial register excerpt + representative's government ID or passport, **or** a Power of Attorney. Individual: government ID/passport + utility bill / tax notice / rent receipt / title deed + proof of date of birth | Address is validated against the prefix locality registry before submission. A PO-box-shaped address string is rejected at input |
| **South Africa** | Three classes: mobile (+2760), toll-free (+27800), national. **Mobile and local: the address must be within the prefix locality; PO Box not acceptable.** Toll-free/national: an individual's address may be anywhere in the world, but a **business must hold a South African address**. POPIA requires **prior consent for electronic direct marketing**; the DMASA opt-out registry is pre-emptive; fines to **R10m**, repeat offenders up to **10 years' imprisonment** | Business registration or certified letterhead bearing the registration number; representative's government ID + ID number; proof of local address (bank statement or tax invoice) | Prefix-locality validation as Kenya. POPIA consent state is checked per destination on every outbound marketing attempt; DMASA suppression list is a mandatory, non-disableable list on ZA campaigns |

The same machinery generalises: `regulatory_requirements(country, number_type)` returns a typed checklist, the console renders it, `svc-compliance` stores the evidence with retention and expiry, and a document approaching expiry raises a task 45 days out. A number whose KYC state goes `expired` is suspended for outbound and retained for inbound until the carrier forces otherwise — losing inbound service on a published bank hotline is worse than the compliance exposure of a stale utility bill, and that trade-off is recorded per tenant.

### 6.2.8 Toll-fraud controls

Voice fraud is the fastest way to lose a bootstrapped company's cash. Controls are layered: Kamailio blocks cheaply at the edge, `svc-telephony` blocks with context, `svc-billing` blocks with money.

| Threat | Signature | Control | Layer |
|---|---|---|---|
| **IRSF** (International Revenue Share Fraud) | Sudden traffic to high-cost premium ranges — satellite (+882, +883), Cuba, Somalia, Latvia mobile, Ethiopia premium ranges; long ACD, high ASR, off-hours | **Destination allowlist per tenant**, default-deny outside the tenant's declared operating countries. Explicit blocklist of known IRSF ranges refreshed weekly. Per-destination-country spend caps | Kamailio dial-plan + `svc-telephony` |
| **Wangiri** (one-ring-and-cut, inbound) | Burst of short inbound calls from a common prefix designed to provoke expensive callbacks | Inbound velocity limit per source prefix; automatic suppression of callback offers to flagged prefixes; a "do not return this call" flag propagated to `svc-routing` so no callback work item is created | Kamailio + `gw-voice` |
| **Registration hijack / credential stuffing** (V2 deskphones) | Failed REGISTER bursts, registrations from unexpected geographies | TLS-only registration, per-account failed-auth thresholds, geo-fencing per tenant, `pike` rate limiting, automatic `htable` ban for 3,600 s | Kamailio |
| **Dial-plan abuse via transfer/REFER** | Agent or compromised session transferring to a premium number | Transfer targets pass the **same** allowlist and spend checks as originations. No exception for "internal" transfers. Carrier-side REFER only permitted to numbers that have already passed the check | `gw-voice` + `svc-telephony` |
| **Traffic pumping / artificially inflated traffic** on inbound revenue-share DIDs | Inbound minutes spike with no queue or AI engagement, abnormal duration distribution | Inbound minute anomaly detection per DID against a 28-day baseline; automatic DID-level throttle | `svc-telephony` |
| **Compromised campaign** | Campaign list replaced or extended with premium destinations | Campaign lists are hashed at approval; any list mutation requires re-approval; destination-country histogram diff at launch | `svc-workflow` + `svc-telephony` |
| **Insider misuse** | Unusual click-to-dial volume from one agent, off-shift calling | Per-agent per-hour attempt velocity limits; off-shift origination requires supervisor approval; every origination attributed on the CDR | `gw-voice` |

**Velocity and spend limits** (all per-tenant configurable, all with platform-level ceilings a tenant cannot exceed):

| Limit | Default | Enforcement |
|---|---|---|
| Concurrent outbound channels per tenant | 2 × licensed seats, min 10 | Reject with 503 + alert |
| Outbound attempts per agent per hour | 120 | Reject + supervisor notification |
| Attempts per destination number per 24 h | 3 (compliance-driven, see §6.7.2) | Suppress and mark the record |
| New-destination-country first-use | Requires explicit enablement | Hard block |
| Per-tenant hourly voice spend cap | 3 × trailing 7-day hourly p95 | **Hard stop**, all new originations refused, `akili.voice.fraud.blocked` emitted, on-call paged |
| Per-tenant monthly voice spend cap | Contracted | Hard stop at 100%, warn at 80%/95% |
| Platform hourly spend circuit breaker | Absolute, cell-wide | Kill switch; inbound and in-progress calls unaffected |

Two design commitments. First, spend caps are **hard stops on voice**, unlike LLM budgets which degrade to a cheaper model tier (§0.10.9) — you cannot degrade a PSTN minute, and an uncapped dialler is an unbounded liability. Second, the hourly cap is derived from the tenant's own trailing behaviour rather than a fixed number, because a Nigerian bank at 4,000 concurrent calls and a 12-seat insurance brokerage cannot share a constant.

---

## 6.3 SIP edge

### 6.3.1 Kamailio's role and its boundary

Kamailio is the carrier-facing SBC. It is deliberately stateless with respect to *calls* and stateful only with respect to *registrations, rate-limit counters and ban tables*. It never touches media.

| Function | Detail |
|---|---|
| Registrar (V2) | Per-agent SIP credentials for physical handsets, TLS-only, `usrloc` in Valkey-backed shared storage so any Kamailio node can serve any registration |
| Transport security | SIP over TLS 1.3 mandatory towards every carrier that supports it; UDP 5060 accepted only from explicitly ACL'd carrier IPs and never for agent traffic. SRTP/DTLS-SRTP mandatory on the LiveKit side; carriers that offer only RTP terminate at the edge and are re-encrypted inward |
| Topology hiding | Full `topos` module: carriers never see internal IPs, room identifiers, LiveKit node addresses or `Via`/`Record-Route` chains. Internal renumbering is invisible to carriers |
| Authentication | Per-carrier: IP ACL + optional digest + optional mTLS. Inbound INVITEs failing source authentication are dropped silently (no 403) to avoid confirming the endpoint's existence |
| Rate limiting | `pike` for per-source-IP request rates; `ratelimit` for global CPS caps per carrier; `htable` for automatic bans with TTL. Defaults: 50 CPS per carrier, 500 CPS cell-wide, tunable per contract |
| Fraud rules at the edge | Dial-plan allowlist/blocklist evaluated in `dialplan` before any downstream hop, so an IRSF burst costs us nothing. Prefix-based hard blocks (+882, +883, known premium ranges) are compiled into the edge, not just the service layer |
| Header normalisation | Diversion/History-Info, P-Asserted-Identity, PRACK, 100rel, session timers, `Remote-Party-ID`, DTMF mode advertisement — all normalised to one internal shape before `gw-voice` ever sees them. This is where carrier idiosyncrasy is absorbed |
| Load distribution | `dispatcher` to the LiveKit SIP pool with health probing; on node loss, new INVITEs route away within one probe interval (2 s) |
| Options ping | OPTIONS keepalive to every carrier trunk at 30 s; three consecutive failures drain the trunk |
| Observability | Every transaction emits a structured log with `correlationid`; HEP/`siptrace` capture to a cell-local store with 7-day retention for carrier disputes |

**What Kamailio does not do:** IVR, queueing, recording, transcoding, business logic, or any decision requiring tenant configuration. It asks `gw-voice` over HTTP (with a 200 ms budget and a fail-safe default) and enforces the answer.

**Fallback path.** Part 0 §0.3 records Jambonz as the documented alternative. If Kamailio + LiveKit SIP proves operationally untenable in a cell, Jambonz replaces both as a unit behind the same `gw-voice` control API. That is a two-week swap because `gw-voice` speaks to the media plane through a port, not through Kamailio-specific semantics.

### 6.3.2 LiveKit SIP as media bridge

LiveKit SIP is the B2BUA that turns a SIP leg into a room participant. This is the decision that unifies PSTN and WebRTC into one media plane, and it is the reason an AI agent, a browser caller, a PSTN caller and a supervisor can share one mixing domain without a gateway between them.

| Concern | Design |
|---|---|
| Inbound | Kamailio dispatches the INVITE; LiveKit SIP answers, creates or joins room `call:<call_id>`, publishes the caller's audio track, subscribes to the mix |
| Outbound | `gw-voice` requests a SIP participant with a chosen trunk (carrying `egress_pop`); LiveKit SIP issues the INVITE through Kamailio |
| Early media | Supported and used: ringback, pre-answer announcements and the AI's first token can all be delivered as early media where the carrier honours 183 + SDP. Where it does not, we answer and absorb the minute |
| DTMF | Bridged bidirectionally between RFC 4733 telephone-event on the SIP side and LiveKit's data channel / SIP DTMF on the room side |
| Failure isolation | A LiveKit SIP node loss drops only the legs it anchored; `gw-voice` detects via participant-left events and attempts re-invite for legs younger than 5 s, otherwise marks the leg failed and re-routes the work item |
| Scaling | Horizontal, stateless per leg. Sizing target: 300 concurrent SIP legs per 4 vCPU pod with G.711↔Opus transcoding, 900 without |

### 6.3.3 Codec strategy

| Leg | Preferred | Fallback | Transcoding |
|---|---|---|---|
| Carrier PSTN (Africa) | **G.711 A-law (PCMA)** — the ITU default outside North America and Japan, and what African interconnects actually offer | G.711 µ-law (PCMU) where a carrier insists; G.729 refused (licensing plus quality cost for no benefit) | Required to Opus at the bridge |
| Carrier SIP where Opus is offered | **Opus** 16 kHz mono, 24 kbps | G.722, then PCMA | None — this is the goal state and we ask for it in every carrier negotiation |
| Browser (widget, agent desktop) | **Opus** 48 kHz capture, encoded 16 kHz / 24 kbps mono for voice | Opus 8 kHz narrowband under severe loss | None on browser-to-browser |
| AI agent leg | **Opus** into the room; PCM 16 kHz mono to `svc-speech` | — | One decode to PCM for STT; TTS output encoded once to Opus |
| Recording tap | PCM 16 kHz per channel → Opus 24 kbps or FLAC for archive | — | Encode once at the tap |

**Transcoding cost, stated with a number.** G.711↔Opus at 16 kHz costs roughly 1.5–3 ms algorithmic delay and, empirically, about 0.7–1.1% of a modern x86 core per concurrent leg pair. On an OVH RISE-L (16c/32t, 128 GB, $177/month, per OVHcloud's published price list) that is of the order of 1,400–2,200 concurrent transcoded legs before CPU saturation, against roughly 3× that number if the carrier gives us Opus. The commercial consequence: **moving a carrier from G.711 to Opus is worth about two-thirds of the media-worker fleet for that traffic**, which is why Opus support is a scored attribute in carrier selection and a line item in every interconnect negotiation. It also improves MOS on lossy African mobile paths, where Opus in-band FEC and PLC materially outperform G.711's silence substitution.

We do not transcode twice. A PSTN caller talking to an AI agent decodes G.711 → PCM once, and the TTS response encodes PCM → G.711 once. The recording tap consumes the PCM, never a re-decode.

### 6.3.4 NAT traversal

| Path | Mechanism |
|---|---|
| Carrier SIP | No NAT: carriers are reached over public IPs or private interconnect. `nathelper` is enabled defensively for carriers behind their own NAT, with `rtpengine`-style latching disabled since media does not traverse Kamailio |
| Browser (widget and agent) | Full ICE. Host, server-reflexive (STUN) and relay (TURN) candidates. **Cloudflare Realtime TURN** provides relay; the self-hosted LiveKit SFU provides the media endpoint |
| Mobile networks | Carrier-grade NAT is the norm across African mobile data. Relay candidates are the *expected* path, not the exception — we size and budget for TURN relay on roughly 30–40% of mobile WebRTC sessions rather than treating it as a failure |
| Restricted enterprise networks | TCP/TLS TURN on 443 as the last resort. If UDP is blocked entirely, TURN-over-TLS on 443 is attempted before the callback fallback (§6.8.6) |
| Symmetric-NAT / UDP-blocked detection | The widget's pre-flight capability probe measures UDP reachability and relay latency before the user is offered a call button, so a hopeless network offers callback up front rather than failing mid-connect |

TURN economics are effectively nil at our scale: Cloudflare Realtime is **$0.05/GB egress with 1,000 GB free**, and Opus voice at 24 kbps per direction is 21.6 MB per call-hour for a 1:1 call, so the free tier alone covers roughly **46,000 audio call-hours** and the marginal rate thereafter is about **$0.0000176 per call-minute**. TURN is not a cost line; it is a reliability line.

### 6.3.5 Media anchoring versus direct media

| Mode | When | Trade-off |
|---|---|---|
| **Anchored (default, V3 invariant)** | Any call requiring recording, AI participation, DTMF masking, supervisor monitoring, real-time transcript, or voice analytics — i.e. essentially all customer traffic | One extra media hop inside the cell (sub-millisecond, same rack/AZ). Full capability |
| Direct media, agent-to-agent | Internal consultation between two agents in the same cell where the tenant has disabled internal-call recording | Saves mixing cost on a low-volume flow. Enterprise opt-in only |
| Carrier-side REFER | Cold transfer to an external PSTN number when recording of the post-transfer segment is not required and the tenant accepts losing the CDR tail | Releases our anchored minutes entirely. Refused when PCI or QA scope applies, or when the transfer target has not passed the fraud allowlist |

Anchoring is not negotiable for anything a QA scorecard, a regulator or a resolution ledger will later reference. A call we did not anchor is a call we cannot bill as a Verified Resolution and cannot defend in a dispute.

### 6.3.6 Where the media plane physically sits

Per D5 and §0.6, media and inference are co-located per cell. There is no cross-cell media.

| Cell | Media plane location | SIP edge | Serves | TTFAB posture |
|---|---|---|---|---|
| `eu-1` | OVH Gravelines / Frankfurt (bare metal, RISE line) | Dual Kamailio VIPs, two sites | EU-facing BPO work, global default, non-localised African markets | Meets SLO for EU-terminated traffic; **does not** meet the per-country African SLO — African traffic served from `eu-1` is explicitly out of SLO and must be labelled as such in the contract |
| `za-1` | AWS `af-south-1` Cape Town + Johannesburg AZ | Dual, one per AZ | South Africa (POPIA), SADC | In-region. Accepts the ~+15% `af-south-1` premium over `eu-west-1` and its reduced service availability |
| `ke-1` | Nairobi | Dual within the facility | Kenya (ODPC, latent s.50), East Africa | In-region |
| `ng-1` | Lagos | Dual within the facility | Nigeria (NDPA/GAID) | In-region |
| `eg-1` | Cairo | Dual within the facility | Egypt (PDPL 151/2020) | In-region |
| `xx-1` | Rwanda / Zambia / Ethiopia | Single-country | Hard localisation | In-country by law, priced as a dedicated SKU |

**The gap that must be stated rather than glossed.** Part 0 §0.6 makes `ke-1`, `ng-1` and `eg-1` contract-triggered, while D5 commits to a published, monitored per-country TTFAB SLO of p50 < 800 ms / p95 < 1,500 ms with the media plane in Cape Town, Johannesburg, Nairobi, Lagos and Cairo. Until `ke-1` and `ng-1` exist, Kenyan and Nigerian voice traffic anchors in `eu-1`, and the network component alone — 100–300 ms typical, 50–150 ms optimised, per the component budget — consumes the entire optimised LLM allowance of 200–400 ms twice over. Our position: **`ng-1` and `ke-1` media planes are pulled forward to the V1 gate as media-and-inference satellites even without a full data-plane cell**, anchoring media and running speech/LLM inference locally while the control plane and system of record remain in `eu-1`. That is a lawful configuration everywhere except the hard-localisation jurisdictions, and it is the only way the published SLO is honest.

---

## 6.4 `gw-voice` design

### 6.4.1 Call leg model

Two entities. `call` is the customer-facing session and the CDR root. `call_leg` is one media participant with one lifecycle. Everything else — transfer, conference, monitoring, AI, announcements — is expressed as legs and bridges, so there are no special-case code paths.

**`call` fields:**

| Field | Notes |
|---|---|
| `id`, `tenant_id`, `organization_id`, `jurisdiction` | ULID; jurisdiction is denormalised for retention enforcement |
| `direction` | `inbound \| outbound \| internal \| webrtc_inbound` |
| `state` | See §6.4.2 |
| `entry_point_id`, `dnis`, `ani`, `ani_privacy` | `ani_privacy` records whether CLI was withheld — affects identity resolution and callback eligibility |
| `work_item_id?` | Present once the call needs a queue or a human |
| `conversation_id` | Always: a call is a conversation in `svc-conversation` with voice-typed messages (transcript segments, disposition, summary) |
| `customer_id?` | From `svc-customer` identity resolution on ANI, or verified in-call |
| `carrier_id`, `route_score_inputs`, `hangup_cause`, `hangup_party` | Routing and dispute reconstruction |
| `recording_id?`, `transcript_id?` | Set on first tap |
| `timings` | `created_at, screened_at, treated_at, enqueued_at, alerting_at, answered_at, ended_at, wrapped_at`, plus `pdd_ms`, `ring_ms`, `talk_ms`, `hold_ms_total`, `wrap_ms` |
| `flags` | `is_ai_led`, `disclosure_delivered`, `pci_window_count`, `barged`, `transferred_count`, `amd_result?` |

**`call_leg` fields:**

| Field | Notes |
|---|---|
| `id`, `call_id`, `role` | `role` ∈ `customer_pstn \| customer_webrtc \| agent_softphone \| agent_pstn \| ai_agent \| supervisor \| external_transfer \| announcement \| conference_mixer` |
| `state` | See §6.4.3 |
| `party_ref` | `user_id` for agents, `ai_agent_id` + version for AI, E.164 for PSTN |
| `media` | `codec_in`, `codec_out`, `transcoded`, `sfu_node`, `track_ids`, `dtmf_mode` |
| `audio_policy` | `{ hears: [role...], heard_by: [role...] }` — the whisper/monitor/barge matrix as data |
| `quality` | Rolling RTCP: jitter, loss, burst density, estimated MOS, MTU/ICE path type |
| `recording_channel` | Which discrete channel this leg occupies in the dual/multi-channel recording |
| `timings` | `created_at, dialling_at, ringing_at, answered_at, bridged_at, released_at`, `hold_windows[]` |

### 6.4.2 `call` state machine

| From | Event | To | Side effects |
|---|---|---|---|
| — | inbound INVITE accepted / outbound requested | `created` | `akili.voice.call.initiated`; CDR row opened |
| `created` | screening passes (CLI, DNC/DND, blocklist, velocity, spend cap, jurisdiction) | `screening` → `treating` | `akili.voice.call.offered` |
| `created` | screening fails | `failed` | `akili.voice.fraud.blocked` or normalised reject cause; no billable media |
| `treating` | announcement / IVR / AI pre-queue running | `treating` | Early media where available |
| `treating` | AI agent handles end-to-end | `connected` | AI leg bridged; disclosure fires |
| `treating` | needs human or queue decision | `queued` | `work_item` created; `akili.routing.work_item.enqueued` |
| `queued` | work item assigned | `alerting` | Agent leg created; screen pop fires before answer |
| `queued` | callback accepted / queue abandoned / after-hours | `ended` | `abandoned` or `deflected_callback` disposition |
| `alerting` | destination leg answers | `connected` | `akili.voice.call.answered`; ASA clock stops; recording starts unless suppressed |
| `alerting` | no answer, busy, RONA | `queued` | Re-queue with priority preserved; agent marked RONA in `svc-presence` |
| `connected` | hold | `held` | MOH starts; hold window opened; SLA hold rules apply |
| `held` | resume | `connected` | Hold window closed |
| `connected` | consult started | `transferring` | Customer held; consult sub-mix created |
| `transferring` | complete / cancel | `connected` | `akili.voice.call.transferred` or consult cancelled |
| `connected` | third leg bridged | `conferenced` | `akili.voice.conference.started` |
| `conferenced` | legs drop to two | `connected` | — |
| `connected \| held \| conferenced \| transferring` | last customer leg releases | `wrapping` | Media torn down; `akili.voice.call.ended`; recording finalised; wrap timer starts |
| `wrapping` | disposition captured or wrap timeout | `ended` | `akili.voice.disposition.captured`; CDR sealed; `akili.billing.usage.metered` |
| any | cell-level catastrophic failure | `failed` | Reconciliation job seals the CDR from carrier CDR pull |

`ended` and `failed` are terminal. A sealed CDR is immutable; corrections are compensating records, never updates.

### 6.4.3 `call_leg` state machine

| From | Event | To |
|---|---|---|
| — | created | `pending` |
| `pending` | INVITE sent / WebRTC offer sent / AI worker dispatched | `dialling` |
| `dialling` | 180/183 received, or client ringing | `ringing` |
| `ringing` | 200 OK / client accept / worker joined | `answered` |
| `answered` | bridged into the mix | `bridged` |
| `bridged` | hold applied to this leg | `held` |
| `held` | resume | `bridged` |
| `bridged` | unbridged but kept (consult, park) | `answered` |
| `dialling \| ringing` | 486 / 480 / 600 / 603 | `busy` \| `rejected` |
| `dialling \| ringing` | timeout | `no_answer` |
| `dialling` | 4xx/5xx transport or auth failure | `failed` (triggers carrier failover, §6.2.5) |
| `pending \| dialling \| ringing` | cancelled by us | `cancelled` |
| any active | BYE / track unpublished / worker crash | `released` |

Leg-level events (`akili.voice.leg.created`, `.answered`, `.bridged`, `.released`) are emitted at every transition and are the raw material for `svc-analytics`. The call-level events in the Part 0 taxonomy remain the coarse-grained public contract.

### 6.4.4 Signalling and control surface

`gw-voice` exposes a REST control API and consumes/emits events. It holds no long-lived per-call state in memory: authoritative call state is in Postgres with an in-flight projection in Valkey keyed by `call_id`, so any pod can service any control request and a pod restart loses nothing.

| Concern | Design |
|---|---|
| Idempotency | Every mutating call-control request requires an `Idempotency-Key`; keys live 24 h in Valkey. A double-click on "transfer" is a no-op, not a second transfer |
| Ordering | Control operations on one call serialise on a Valkey per-call lock with a 3 s lease; conflicting operations return 409 with the current state rather than queueing |
| Reconciliation | A 30 s sweeper compares Postgres call state to LiveKit room participants and carrier state; divergence emits `akili.voice.call.reconciled` and heals in favour of the media plane |
| Agent desktop transport | `svc-realtime` WebSocket. Call-control commands travel as REST (so they are idempotent and auditable), state changes arrive as events (so they are ordered and replayable) |

### 6.4.5 DTMF

| Mode | Priority | Handling |
|---|---|---|
| **RFC 2833 / RFC 4733** `telephone-event` | Preferred, negotiated in SDP | Passed through LiveKit SIP; digits surfaced as discrete events with start/stop timestamps and duration |
| **SIP INFO** (`application/dtmf-relay`) | Second | Some African interconnects offer only this. Kamailio normalises INFO into the internal digit event; we never expose the distinction upward |
| **Inband** | Last resort | Goertzel-filter detection in the media-worker on the PCM tap. Detected digits are marked `confidence: inband` and are **not** accepted for PCI-masked entry or for any Tier 1+ tool authorisation, because inband detection cannot be reliably suppressed from the recording |

Digit collection is a service: `gw-voice` runs collectors with `min_digits`, `max_digits`, `terminator`, `inter_digit_timeout` (default 3 s), `total_timeout` (default 15 s), and a `mask` flag. When `mask` is set, the masking pipeline in §6.9.4 engages before the first digit is admitted, not after. A carrier whose DTMF round-trip probe fails is ineligible for any route serving a masked-entry flow, irrespective of price.

### 6.4.6 Hold, resume, mute, park

| Operation | Semantics | Notes |
|---|---|---|
| Hold | Customer leg's subscription to the agent mix is cut; MOH published to the customer; agent hears nothing from the customer | Hold windows are recorded and reported. `svc-sla` may pause or continue depending on policy. Recording continues by default and captures MOH on the customer channel — a tenant may opt to suppress MOH from the recording to save storage |
| Resume | Subscriptions restored; hold window closed | Resume is idempotent |
| Mute (agent) | Agent's published track muted at the SFU, not at the browser | Muting at the SFU is verifiable and auditable; browser-side mute is not. The recording marks a muted span so QA does not score silence against the agent |
| Mute (customer, supervisor-initiated) | Rare, conference-management only | Requires supervisor role and is audited |
| Park | Customer leg moved to a park room with MOH; agent released to take other work; a `parked` work item retains ownership with a configurable reclaim timer | Park is how we avoid holding an agent hostage during a long back-office lookup. Timeout re-queues at elevated priority |

### 6.4.7 Transfer semantics

| Mode | Customer experience | Recording | Disposition owner | Failure behaviour |
|---|---|---|---|---|
| **Blind / cold** | MOH then new agent | Continuous, new channel for the new leg | Original agent owes a disposition; new agent owes their own | If the target does not answer within the timeout, the customer returns to the original agent if still present, else re-queues at elevated priority. We never drop a transferred customer to dead air — that is a P1 defect class |
| **Warm / consult** | MOH during consult, then introduced | Consult segment on its own channel, redactable independently | Both agents; the consult segment is attributed to the consulting agent | Cancel returns to the original agent with hold time reported |
| **Consult-to-conference** | Three-way | All channels discrete | Initiating agent | Standard conference rules |
| **Transfer to queue** | MOH, screen pop carries `routing_context` | Continuous | Transferring agent | Re-queue with `transfer_reason`; counted separately from primary abandonment |
| **Transfer to external PSTN** | Ringback then connected | Continuous if anchored; truncated if carrier REFER used | Transferring agent | Target passes the fraud allowlist and spend check first. REFER only when recording scope permits |
| **Transfer to AI agent** | Disclosure fires again for the new AI leg | Continuous | AI session; resolution attribution follows Part XXI rules | If the AI leg cannot start, the customer stays with the human |

Transfer counts, transfer reasons and re-transfer chains are reported: a call transferred three times is a routing defect and `svc-analytics` surfaces it as such.

### 6.4.8 Supervisor barge, whisper, monitor and takeover

All four are the same mechanism — a `supervisor` leg with a different `audio_policy` — and all four are audited without exception.

| Mode | `audio_policy` | Customer notified | Audit |
|---|---|---|---|
| Monitor (silent) | hears all; heard by none | Per-tenant, per-jurisdiction: some jurisdictions and some tenant policies require an audible or announced notification | `akili.voice.monitor.started` with supervisor identity, reason code, and whether notification was played |
| Whisper (coach) | hears all; heard by agent only | No | `akili.voice.whisper.started` |
| Barge (join) | hears all; heard by all | Announcement optional, default on | `akili.voice.barge.started` |
| Takeover | supervisor replaces the agent leg | Yes, announced | `akili.voice.takeover.executed`; CDR retains both agent identities and the handover timestamp |

Supervisors can only monitor agents inside their own `organization_id` and team scope; the permission is enforced in `gw-voice` at the service boundary, not only at the gateway (§0.13.6). Monitoring an AI-led call is permitted and is one of the primary QA workflows during an AI agent's supervised-launch period.

### 6.4.9 Disposition capture and wrap-up

| Element | Design |
|---|---|
| Disposition schema | Tenant configuration in `svc-config`: a tree of codes with optional sub-codes, per-queue applicability, required/optional flag, and a "requires note" flag |
| Timing | `wrapping` state starts the moment media tears down. Wrap time is measured and forms part of AHT |
| Enforcement | `wrap_required` per queue. If required and the wrap timer expires, the work item closes with `disposition: not_provided`, the agent is flagged, and `akili.agent.state.changed` records forced availability. We never block an agent from taking the next call indefinitely — that converts a data-quality problem into a service-level problem |
| AI assistance | `svc-agent-assist` proposes a disposition, a summary and a ticket-field set from the live transcript; the agent confirms or overrides. Override rates are a QA signal about the AI, not about the agent |
| AI-led calls | The AI proposes its own disposition and summary; a Verified Resolution requires it (Part XXI) |
| Events | `akili.voice.disposition.captured`; the disposition also lands on the conversation timeline and the ticket if one exists |

---

## 6.5 AI Voice Agent pipeline

### 6.5.1 The two architectures

| | **(a) Cascaded** STT → LLM → TTS | **(b) Native speech-to-speech** |
|---|---|---|
| Components | `svc-speech` STT → `svc-guardrail` → `svc-ai-orchestrator` → `gw-llm` → `svc-speech` TTS | One realtime model consuming and emitting audio, orchestrated by `svc-ai-orchestrator` |
| Latency floor | ~460–690 ms p50 achievable in-region (§6.5.6) | ~400–500 ms p50; the model does its own turn detection |
| Language control | Full: any STT vendor, any TTS vendor, any tier logic from §0.9 | Whatever the single vendor supports — which for African languages is close to nothing |
| Auditability | Every stage produces a durable artefact: transcript, prompt version, tool calls, TTS text | Audio-in/audio-out; the "transcript" is a by-product and is not the thing the model reasoned over |
| Guardrails | Text interception is possible **before** audio is emitted | Interception is post-hoc or vendor-provided; blocking an in-flight audio stream is coarse |
| Cost (vendor-published) | AssemblyAI Universal-Streaming STT $0.0025/min + a cheap LLM (Gemini 3.1 Flash-Lite $0.25/$1.50 per 1M tokens; ~150 output tokens/turn is negligible) + Deepgram Aura-1 TTS $0.0150/1k chars ≈ $0.003/min → **≈ $0.006–0.010/min** | Gemini Live-class ≈ **$0.0225/min** ($3.00/1M audio-in, $12.00/1M audio-out at 25 tokens/audio-second); OpenAI gpt-realtime-2.1 ≈ **$0.144/min** ($32/$64 per 1M); gpt-realtime-2.1-mini ≈ **$0.045/min** ($10/$20) |
| Prosody / naturalness | Good with a strong TTS; loses paralinguistic input (the model never hears tone) | Best available; retains emotion, hesitation, overlap |
| Interruption handling | Ours to build (§6.5.4) | Vendor's, largely opaque |
| Residency | Fully controllable, including self-hosted in-cell | Constrained to the vendor's regions; Gemini Live and OpenAI realtime have **no African region**, which makes native S2S unusable in `ke-1`, `ng-1`, `xx-1` under D4/D5 |

### 6.5.2 Decision rule

Cascaded is the default. Native speech-to-speech is an opt-in per AI agent, per language, gated by four tests that must **all** pass.

| Test | Requirement |
|---|---|
| Residency | A vendor endpoint exists inside the tenant's jurisdiction cell, or the tenant's `jurisdiction_policy` permits egress to the vendor's nearest region **and** the resulting network component keeps TTFAB p95 inside 1,500 ms |
| Language | The language is T1 in `svc-language`'s registry **for that vendor**, not merely T1 overall. Native S2S does not exist for Swahili, Yoruba, Hausa, Igbo, Zulu, Xhosa, Amharic or Somali, and it does not offer `en-NG`/`en-KE`/`en-GH` accent-specific handling — Azure is the only vendor with those STT locales at all |
| Risk tier | The agent's tool set contains no Tier 2 or Tier 3 tools. Money movement and account changes require the cascaded path because §0.10.4 ("grounded or silent") and §0.10.5 tool tiering need a text artefact to gate on |
| Cost | The interaction's blended cost stays inside its Part XX unit-cost budget. At $0.144/min, OpenAI's flagship realtime model costs **more per minute than Twilio's Nigerian termination**, and roughly 5× a whole cascaded African voice-AI minute. `gpt-realtime-2.1-mini` at $0.045/min and Gemini Live at $0.0225/min are the only candidates that survive |

Where native S2S is used, we retain a **parallel cheap STT stream on the customer channel purely for the durable transcript, QA, analytics and redaction** — at AssemblyAI's $0.0025/min this is 11% of a Gemini Live minute and it buys back the auditability that S2S gives away. It is not optional.

Amazon Nova Sonic is excluded: AWS's own pages do not render its rates and it is listed as deprecating September 2026. We do not build a production path on a model with a published end-of-life inside the V1 window.

### 6.5.3 The realtime loop (cascaded)

```
 RTP in (Opus/G.711) ──▶ jitter buffer ──▶ decode to PCM 16 kHz mono
                                             │
                    ┌────────────────────────┼────────────────────────┐
                    ▼                        ▼                        ▼
              recording tap            VAD (frame-level)       streaming STT
              (svc-recording)          Silero-class, 20 ms      (svc-speech →
                                       frames, 30 ms hop        chosen vendor)
                                             │                        │
                                             ▼                        ▼
                                     end-of-turn detector  ◀── partials (p95 < 300 ms
                                     (semantic + silence)       per Part 0 SLO)
                                             │
                                    turn boundary declared
                                             │
                                             ▼
                              ┌──── svc-guardrail (pre-generation) ────┐
                              │ PII/PAN detect, prompt-injection scan, │
                              │ compliance-signal HARD INTERRUPT       │
                              └────────────────┬───────────────────────┘
                                               ▼
                                    svc-ai-orchestrator
                                    ├─ retrieve (svc-rag) if needed
                                    ├─ plan
                                    ├─ tool calls (typed, tiered)
                                    └─ gw-llm streaming generation
                                               │
                            first sentence boundary reached (~15–25 tokens)
                                               ▼
                              ┌──── svc-guardrail (pre-emission) ─────┐
                              │ grounding check, output policy,       │
                              │ toxicity, disclosure enforcement      │
                              └────────────────┬──────────────────────┘
                                               ▼
                                    streaming TTS (svc-speech)
                                    chunked by clause, 2 chunks
                                    pre-buffered, then just-in-time
                                               │
                                    synthetic-audio marking applied
                                               ▼
                              encode Opus ──▶ publish to room ──▶ RTP out
```

### 6.5.4 Turn-taking: VAD, end-of-turn, barge-in

**VAD is not end-of-turn detection.** VAD tells us whether the current 20 ms frame contains speech. End-of-turn (EOT) tells us whether the caller has finished their thought. Conflating them is the single most common cause of a voice agent that "keeps interrupting" or "doesn't understand when I'm done talking."

| Layer | Mechanism | Configuration |
|---|---|---|
| Frame VAD | Silero-class neural VAD on 20 ms frames, 30 ms hop, running in the media-worker (not in the STT vendor), so behaviour is identical across STT vendors | `speech_threshold`, `min_speech_ms` (default 120), `min_silence_ms` (default 180) |
| Silence-based EOT | Trailing silence exceeds `eot_silence_ms` | Default 320 ms for `en-*`, 420 ms for T2/T3 languages where STT partials arrive later and speakers pause mid-utterance more often. Never below 180 ms |
| **Semantic EOT** | A small classifier over the running STT partial predicts "is this a complete conversational turn?" — trained on transcript pairs, run every partial update, cost negligible | When semantic confidence > 0.8 the silence requirement drops to `eot_silence_ms_fast` (default 140 ms). When semantic confidence < 0.35 (trailing conjunction, mid-number, mid-list) the silence requirement extends to `eot_silence_ms_patient` (default 900 ms) |
| Contextual EOT overrides | The orchestrator declares an expectation: after "please read me your account number" we require a digit-count-complete signal or 1,200 ms of silence, not 320 ms | Per-prompt, from `svc-aiops` |
| Vendor EOT | Deepgram Flux publishes conversational end-of-turn detection at **1.5 s p95** with a claimed 200–600 ms latency improvement, at $0.0065/min English / $0.0078/min multilingual | We evaluate it but do not depend on it: a 1.5 s p95 turn-detection figure does not fit inside a 1,500 ms p95 TTFAB budget. Our own EOT stays in the media-worker where we control it |

**Barge-in.** Handled in the media-worker, not the model, because it must be sub-frame-fast and must work identically for cascaded and S2S.

| Step | Behaviour |
|---|---|
| Detection | Frame VAD fires on the customer channel while agent audio is playing out |
| Confirmation | Require `barge_min_speech_ms` (default 160 ms) of continuous speech to avoid cutting off on a cough, a "mm-hm" or line noise. Echo-cancelled reference of our own playout is subtracted so we never barge on our own audio bleeding back through a speakerphone |
| Action | Stop TTS playout immediately; flush the outbound audio buffer; cancel the in-flight TTS request; **truncate the LLM context to what the caller actually heard** (tracked by played-out byte count, not generated text) — otherwise the agent believes it said things the caller never heard, and the conversation desynchronises. This is the defect that most often makes a voice agent seem to have "not listened" |
| Classification | Backchannel ("uh-huh", "yeah", "okay", "eish", "sawa") versus genuine interruption. Backchannels do not stop playout; they are logged as engagement signals. The backchannel lexicon is per-language and is tenant-extensible configuration, not code |
| Resume | Never resume mid-sentence. The orchestrator re-plans from the truncated state |
| Metric | `barge_in_false_positive_rate` and `barge_in_response_ms` are first-class SLO-adjacent metrics with a regression suite (§6.15.5) |

**The 300 ms floor is a product requirement, not an accident.** The component budget below can produce responses faster than a human turn-taking gap (200–300 ms, reported as hardwired across cultures). A South African operator's finding is explicit: under 300 ms the bot "sounds abrasive"; over 700 ms "the customer realises they are talking to a machine that cannot keep up." We therefore ship a **configurable deliberate response delay** with a default floor of 280 ms and a target band of 300–700 ms, enforced as a minimum-hold on first audio emission. Being too fast is a defect we can create and must therefore be able to suppress. Industry median TTFAB is already p50 1.4–1.7 s, p95 4.3–5.4 s — most deployed voice AI sits entirely outside the acceptable window, which is why publishing the SLO is a competitive act.

### 6.5.5 Filler, backchannel and latency masking

| Technique | Trigger | Implementation | Risk control |
|---|---|---|---|
| Acknowledgement filler | EOT declared and expected first-audio > 700 ms | Play a short pre-synthesised, per-language, per-voice acknowledgement ("Let me check that for you", "Ngiyabona, ake ngibheke") from a warm cache in the media-worker. Zero synthesis latency because it is pre-rendered at agent-publish time | Maximum one filler per turn; never two in succession; never before a tool call known to be fast (<400 ms p50) |
| Tool-call masking | A Tier 0/1 tool call whose p50 latency exceeds 600 ms | Emit a filler, then a progress phrase at 3 s, then an apology-and-offer-callback at 8 s. Tool latency percentiles are measured per tool and drive which phrase set is used | The masking budget is per tool in `svc-aiops`; a tool that regularly needs an 8 s phrase is a design defect escalated to the integration owner |
| Backchanneling by the agent | Customer utterance exceeds 6 s with continuous speech | Emit a low-volume, non-interrupting "mm-hm" on a separate mix at −18 dB. Off by default; enabled per language after human evaluation, because backchannel norms are strongly culture-specific and a mistimed one reads as rude | Disabled entirely on regulated scripted flows |
| Streaming TTS chunking | Always | First chunk at the first clause boundary (comma, colon, conjunction) or 25 tokens, whichever comes first; subsequent chunks at sentence boundaries. Two chunks pre-buffered, then just-in-time to keep the barge-in truncation window small | Chunk boundaries never split a number, a currency amount, a reference code or a name; the chunker is boundary-aware because "four hundred and… twenty-three rand" is worse than waiting |
| Prompt and cache warmth | Session start | Prompt caching on `gw-llm` (Anthropic 5-min cache write 1.25×, read 0.1×; OpenAI cached input at a 10× discount; Gemini context caching ≈10% of input plus $1.00/1M tokens/hour storage) — the system prompt, tool schemas and KB preamble are cached per AI agent version, not per session | Cache key includes prompt version so a promotion invalidates cleanly |

### 6.5.6 Component latency budget

Measured against Part 0's `gw-voice` SLO: **TTFAB p50 < 800 ms, p95 < 1,500 ms**, where TTFAB is caller-stops-speaking → first audible agent audio. Baselines are the published component budget (typical 200–400 ms STT, 300–1,000 ms LLM, 150–500 ms TTS TTFB, 100–300 ms network; optimised 100–200 / 200–400 / 100–250 / 50–150; optimised total 670–1,450 ms).

**Cascaded, in-cell (e.g. Lagos caller on `ng-1`, in-cell inference):**

| Stage | p50 ms | p95 ms | Basis |
|---|---|---|---|
| RTP ingress: jitter buffer + decode + intra-cell hop to media-worker | 25 | 60 | Same-rack; jitter buffer 20–40 ms adaptive |
| End-of-turn decision (semantic EOT, silence floor 180 ms) | 150 | 320 | §6.5.4; the dominant controllable term |
| STT final flush (partials already delivered; p95 < 300 ms per Part 0 SLO) | 90 | 180 | Optimised STT band 100–200 ms |
| Guardrail pre-generation + orchestrator pre-flight (policy, retrieval decision) | 40 | 110 | Cached policy; retrieval only when needed |
| LLM first token, in-region endpoint | 220 | 430 | Optimised LLM band 200–400 ms |
| TTS TTFB (ElevenLabs Flash v2.5 vendor-published ~75 ms) + marking + encode | 110 | 230 | Part 0 SLO: TTS TTFB p95 < 250 ms |
| Egress packetisation + RTP transit to caller | 55 | 140 | Optimised network band 50–150 ms |
| **Deliberate response delay (floor enforcement)** | applied to reach ≥ 280 ms total | — | §6.5.4; a floor, not an addition to the worst case |
| **Total TTFAB** | **690** | **1,470** | **Inside the 800 / 1,500 SLO with 110 ms and 30 ms of headroom** |

**Native S2S, in-region (where residency permits):**

| Stage | p50 ms | p95 ms |
|---|---|---|
| RTP ingress | 25 | 60 |
| Model-internal turn detection | 120 | 260 |
| Model first audio token | 260 | 520 |
| Egress | 55 | 140 |
| **Total** | **460** | **980** |

**Cross-region penalty, and why in-region inference is mandatory.** The p95 budget has 30 ms of slack. A transcontinental hop appears **twice** — once carrying customer audio to the inference region and once carrying synthesised audio back — and the network component alone is 100–300 ms typical, versus the 50–150 ms optimised figure that the table above assumes. Routing Lagos or Nairobi audio to a European or US endpoint therefore adds on the order of 200–500 ms to both p50 and p95, which consumes the entire optimised LLM allowance (200–400 ms) and pushes p95 to roughly 1,700–2,000 ms. That is outside the SLO, and it sits in the range where the operator finding says the customer concludes the machine "cannot keep up." ITU-T G.114's 150 ms one-way transmission reference is a useful sanity check on how little room a single intercontinental leg leaves. The legal argument in D4 and the latency argument in D5 converge on the same architecture: **media and inference in-cell, per country, or no SLO.**

---

## 6.6 Speech provider routing on the voice path

`svc-speech` is the Speech Router (D2). On the voice path it makes three decisions per session — STT provider, TTS provider, and what to do when the language is not fully supported — and it re-makes them mid-call.

### 6.6.1 Selection inputs

| Input | Source | Effect |
|---|---|---|
| Declared or detected language + dialect + accent | `svc-language`; entry point default; customer profile preference; live detection on the first 2–4 s of audio | Primary key into the capability matrix |
| Language tier (T1–T4) | `svc-language` tier registry (§0.9) | Determines the whole strategy, including whether AI may attempt resolution at all |
| Jurisdiction policy | `svc-compliance` | Eliminates providers with no in-region endpoint for hard-localisation tenants; a Zambian or Ethiopian tenant cannot route audio to a US endpoint because s.70(1) covers *processing*, not just storage |
| Vendor capability matrix | `svc-aiops` quarterly automated capability probe | The matrix is data, refreshed on a schedule, never a hard-coded constant |
| Cost per minute | Vendor rate cards | Tie-break inside a quality band |
| Live health | Rolling error rate, TTFB, streaming stall rate per provider per language | Demote and fail over |

### 6.6.2 Voice-path provider policy by language tier

| Tier | STT choice | TTS choice | AI behaviour |
|---|---|---|---|
| **T1 generic English, French, Portuguese** | AssemblyAI Universal-Streaming **$0.0025/min** (cheapest credible streaming), then Speechmatics Standard $0.0040/min, then Deepgram Nova-3 $0.0048/min | ElevenLabs Flash v2.5 **$0.05/1k chars** at ~75 ms TTFB for latency-critical; Deepgram Aura-1 **$0.0150/1k** or AWS Polly Neural **$16/1M chars** for cost-critical | Full autonomy inside the tool tiering |
| **T1 accented English `en-NG` / `en-KE` / `en-ZA` / `en-GH`** | **Azure AI Speech — the only vendor with these locales.** Google Chirp has none of them; AWS Transcribe has `en-ZA` only. This is the dominant real traffic in NG/KE urban contact centres | **AWS Polly `en-ZA` Ayanda (Generative, $30/1M chars)** — the best commercial African-accent voice available; ElevenLabs as an alternative | Full autonomy. Azure publishes **no prices** (JS placeholders on every locale page, retail price API robots-disallowed), which is a live procurement risk: it is tracked as a commercial dependency with a self-hosted fine-tuned fallback |
| **T1 Afrikaans** | Google Chirp/Chirp3 `af-ZA`, Deepgram Nova-3 `af`/`af-ZA`, AWS Transcribe | Google `af-ZA` **Standard only** ($4/1M chars) | Full autonomy; TTS quality is the weak link and is flagged to the tenant |
| **T2 Swahili, Zulu, Amharic, Somali** | Google Chirp `sw`/`sw-KE`/`zu-ZA`/`am-ET`/`so-SO` ($0.016/min at entry volume, falling to $0.004/min above 2M min/month), Azure `sw-KE`/`sw-TZ`/`zu-ZA`/`am-ET`/`so-SO`, Speechmatics for `sw` | **No commercial TTS exists → self-hosted MMS-TTS / XTTS-v2 / Piper in-cell.** Until the self-hosted voice passes its quality gate, either reply text-only on a digital channel or pivot to the nearest T1 voice with an explicit spoken language notice | Autonomy with a lower confidence threshold; escalate sooner. `sw-TZ` is unsupported on Google, so Tanzanian Swahili routes to Azure |
| **T3 Xhosa, Yoruba, Hausa, Igbo, Shona, Wolof** | Google Chirp2 where it is the only option (`xh-ZA`, `ig-NG`); **self-hosted fine-tuned Whisper** where it beats the API — reported WER improvements of Hausa ~40%→18.1%, Yoruba ~48%→23.7%, Igbo ~52%→22.4%, served at ₦5/min ≈ $0.0037/min (vendor self-reported, unaudited) | Self-hosted only. Pivot English TTS with a notice where no voice exists | Translation-mediated (detect → pivot English → reason → translate back, with glossary and back-translation check). Confidence thresholds lowered; escalation earlier |
| **T4 Ndebele, Sepedi, Tswana, Sotho, Venda, Tsonga, Swati** | **None.** No vendor supports Ndebele anywhere | **None** | See §6.6.5. Attempting resolution is a defect, not a degradation |

Deepgram — the default choice for voice AI elsewhere — supports **exactly one** African language (Afrikaans) and **zero** African-accented English variants. Any single-vendor STT strategy fails in this market, which is precisely why the router is the moat and not a convenience.

### 6.6.3 Mid-call language switching

Code-switching between English and an indigenous language mid-sentence is normal in Lagos, Nairobi and Johannesburg, not an edge case.

| Step | Behaviour |
|---|---|
| Detection | A language-identification head runs continuously on the customer channel over a 3 s sliding window, independent of the STT vendor. A switch requires two consecutive windows above 0.7 confidence to avoid flapping on a single loanword |
| STT switch | If the current provider supports the new language, switch the session's language hint without tearing down the stream. If not, open a **second** STT stream in parallel, run both for 4 s, then cut over to whichever produces the higher mean segment confidence. The overlap costs a few cents per hour and removes a class of mid-call failure |
| TTS switch | Voice identity changes are jarring, so we prefer a multilingual voice for the session where one exists. Where the new language has no voice at all, the agent says one sentence in the new language from the curated phrase bank acknowledging the switch, then continues in the pivot language |
| Transcript | Segments carry `language` per segment; the transcript is mixed-language and diarised, and `svc-analytics` reports code-switch density as a queue-level metric |
| Routing consequence | If the new language is T4, the AI stops immediately (§6.6.5) and `required_language` on the work item is rewritten before assignment |
| Event | `akili.speech.language.switched` with from/to, confidence, and the provider decision |

### 6.6.4 Confidence-based re-transcription

| Signal | Response |
|---|---|
| Segment confidence below `retry_floor` (default 0.55) on a **decision-bearing** utterance (an account number, an amount, a name, a yes/no on a Tier 2+ action) | Re-run the buffered audio for that segment through a second provider synchronously. Budget: 400 ms. If the second provider agrees within an edit-distance tolerance, proceed; if not, the agent asks the customer to repeat or confirm — never guesses |
| Segment confidence below floor on a **non-decision** utterance | Proceed; mark the segment low-confidence for QA and analytics |
| Sustained low mean confidence (rolling 30 s below 0.5) | Treat as an acoustic or accent mismatch: switch STT provider once, and if it does not improve, hand to a human with the reason `asr_quality`. Persisting with an ASR that cannot hear the customer is worse than escalating |
| Digit strings specifically | Always confirmed back to the customer verbatim before use, regardless of confidence, on any Tier 1+ tool. This is cheap and it is the difference between a wrong balance lookup and a correct one |
| Cost note | Dual-provider re-transcription of ~5% of segments at $0.0025–0.016/min is immaterial against telephony; it is bounded per session (`max_retranscribe_per_session`, default 12) purely to stop pathological loops |

### 6.6.5 T4 languages on the voice path

Part 0 §0.9 is explicit: attempting T4 resolution is a defect. The voice path implements that as follows.

| Step | Behaviour |
|---|---|
| 1 | Language detected as T4 with ≥0.7 confidence over two windows, or the entry point/customer profile declares it |
| 2 | The AI stops attempting resolution immediately. No retrieval, no tool calls, no generated speech |
| 3 | It plays a **curated, human-recorded phrase-bank acknowledgement in that language** — recorded, not synthesised, because no TTS exists. Content: acknowledgement, a statement that a person who speaks the language will assist, and expected wait |
| 4 | A work item is created with `required_language` set as a hard routing skill and `routing_context.language_evidence` attached (the audio window and the detector score) so the assignment is auditable |
| 5 | If no agent with that language skill is on shift, the queue's T4 overflow policy applies: offer a callback for a time when a speaker is scheduled (from `svc-wfm`), or route to a named human-interpreter partner queue at Enterprise tier |
| 6 | The interaction is tagged `t4_language_encounter` and feeds a demand signal that prioritises the self-hosted-model data-acquisition programme. A T4 language generating meaningful volume is a build ticket, not a permanent limitation |
| 7 | `akili.speech.language.unsupported` and `akili.ai.handover.requested` are emitted; the interaction is never billed as a Verified Resolution |

---

## 6.7 Inbound and outbound AI call flows

### 6.7.1 Inbound AI call flow, step by step

| # | Step | Owner | Notes and failure behaviour |
|---|---|---|---|
| 1 | INVITE authenticated, DID resolved to tenant / organization / entry point | Kamailio → `svc-telephony` | Unknown DID → 404 and an alert; a DID receiving traffic we do not own is either a porting error or an attack |
| 2 | Screening: CLI validity, Wangiri prefix check, inbound velocity per source prefix, tenant inbound concurrency | `gw-voice` | Fail → reject with a normalised cause, no media, no charge |
| 3 | Identity resolution on ANI | `svc-customer` | Returns `customer_id`, segment, VIP, open tickets, consent state, language preference, risk indicators. Miss is normal and not an error |
| 4 | Media anchored, room created, recording tap opened, dual-channel established | LiveKit SIP + media-worker + `svc-recording` | Recording start is asynchronous and never blocks answer; a tap failure downgrades to mixed-channel and raises a P2, it does not fail the call |
| 5 | Business-hours and holiday-calendar evaluation | `svc-config` | Out of hours → after-hours treatment (§6.11.7) |
| 6 | AI eligibility decision: entry point config × language tier × AI agent availability × tenant entitlement × compliance flags on the customer | `gw-voice` + `svc-ai-orchestrator` | Ineligible → straight to queue treatment. A customer with an active vulnerability or self-exclusion flag is never AI-handled |
| 7 | Language detection on the first 2–4 s (or entry-point default, or customer preference) | `svc-language` | T4 → §6.6.5 |
| 8 | AI agent leg dispatched; session opened; `akili.ai.session.started` | ai-agent-worker | Worker pool has a 1.5 s dispatch SLO; exceeding it plays a greeting from the media-worker so the caller never hears dead air |
| 9 | **AI disclosure delivered** from the tenant's approved wording set, in the detected language; `akili.ai.disclosure.delivered` with exact text and timestamp | `svc-compliance` | Not tenant-disableable (§0.10.1). If the disclosure cannot be recorded, the AI does not speak — it hands to the queue. EU AI Act Art. 50 has been enforceable since 2 August 2026 with penalties to €15m/3% turnover, and much African BPO work is EU/UK-facing |
| 10 | Realtime loop (§6.5.3) with the synthetic-audio marking on every TTS frame | `svc-speech` + `gw-llm` | Guardrail hard interrupt evaluated **before** generation on every turn |
| 11 | Authentication when a Tier 1+ tool is needed: knowledge-based, OTP-to-registered-number, or masked DTMF entry | `svc-ai-orchestrator` + `gw-voice` | Failure → offer the same journey with a human; never widen access to compensate |
| 12 | Tool execution with typed contracts, idempotency keys and per-tier authorisation | `tool-sdk` | Tier 3 requires human approval by default; Tier 4 is never autonomous |
| 13 | Resolution, or handover | `svc-ai-orchestrator` | Handover always carries `routing_context` (summary, intent, entities gathered, sentiment, confidence, compliance flags). A naked bridge is a defect |
| 14 | Wrap: disposition, summary, ticket creation or update, resolution claim | `svc-agent-assist` / AI | `akili.ai.resolution.claimed` → Part XXI verification decides billability |
| 15 | Recording finalised, transcript assembled, redactions propagated, analytics emitted | `svc-recording`, `svc-transcript`, `svc-analytics` | Playback available < 60 s after call end per Part 0 SLO |

### 6.7.2 Outbound AI call flow and campaign specifics

| # | Step | Owner | Notes |
|---|---|---|---|
| 1 | Campaign defined: list, purpose, script/AI agent version, pacing mode, calling windows, retry rules, abandonment target, per-country compliance profile | `svc-workflow` + `web-admin` | List hashed at approval; any mutation requires re-approval and a destination-country histogram diff |
| 2 | **Compliance gate per record, evaluated at dial time, not at list build time** | `svc-compliance` | See §6.7.3. Consent state can change between build and dial; evaluating at build time is a defect |
| 3 | Pacing engine issues attempts | `svc-workflow` + `svc-presence` | See §6.7.4 |
| 4 | Route selection and CLI selection (local presence: a Lagos DID for a Lagos callee) | `svc-telephony` | CLI must be a number we own and whose KYC is valid; spoofed or borrowed CLI is prohibited platform-wide |
| 5 | Origination with PDD watchdog and bounded failover | `gw-voice` | PDD p95 < 2 s SLO |
| 6 | **Answering-machine detection** | media-worker | See §6.7.5 |
| 7 | On human answer: AI leg bridged (or agent leg for blended campaigns) | `gw-voice` | Bridge latency from answer to first audio is measured separately from TTFAB and must stay under 500 ms p95, or the callee hears silence and hangs up |
| 8 | **AI disclosure as the opening utterance**, before any purpose statement | `svc-compliance` | See §6.7.6 |
| 9 | Realtime loop, consent-aware: an in-call opt-out request is honoured immediately, written to the suppression list synchronously, and confirmed to the callee before the call ends | `svc-ai-orchestrator` | Opt-out is a Tier 0 tool that must never fail; if the write fails the AI says so and a manual task is raised |
| 10 | Outcome classification, retry scheduling, suppression updates, CDR seal | `svc-workflow` | Outcomes: `human_engaged`, `machine`, `no_answer`, `busy`, `invalid`, `opted_out`, `abandoned_by_platform`, `fax_sit` |

### 6.7.3 Outbound compliance rules

| Control | Rule | Enforcement point |
|---|---|---|
| Consent | A dialable record requires an affirmative, timestamped, sourced consent record for the campaign's purpose class. No consent, no dial — including for "service" calls where the tenant's own policy demands it | Hard block in `svc-compliance`; the pacing engine cannot bypass it |
| **Nigeria — NCC Do-Not-Disturb (shortcode 2442)** | Numbers registered on the NCC DND service are suppressed from all marketing campaigns. The Consumer Code of Practice Regulations 2007 additionally require the caller to **identify themselves and state the purpose of the call** — so the AI's opening turn must contain identity plus purpose plus AI disclosure, in that order. NDPA 2023 / NDPC governs the marketing data itself | DND list ingested and refreshed as a suppression list; a dial attempt to a suppressed number is refused at the API, not warned |
| **South Africa — POPIA** | Prior consent is required for electronic direct marketing; the DMASA opt-out registry is pre-emptive and is a mandatory, non-disableable suppression list on ZA campaigns. Penalties reach **R10m**, with repeat offenders facing up to **10 years' imprisonment** | Same hard-block mechanism; ZA campaigns cannot be launched without a DMASA list attached and fresh |
| **Kenya** | ODPC consent and purpose-limitation rules; number provisioning already requires a local address in the prefix locality with no PO boxes, so local presence is genuine rather than nominal | Consent gate plus CLI ownership assertion |
| Calling windows | Per country, per tenant, evaluated in the **callee's** local time from the number's prefix locality, never the tenant's. Defaults: 08:00–20:00 weekdays, 09:00–17:00 Saturday, no Sunday, no public holidays from the country calendar | Pacing engine will not issue an attempt outside the window; an in-progress call is never cut off at the boundary |
| Attempt limits | Default 3 attempts per number per 24 h, 6 per 7 days, minimum 4 h between attempts, exponential back-off after `no_answer`. Wangiri-flagged prefixes: zero | `svc-telephony` velocity limits |
| Abandonment | See §6.7.4 |
| Recording notice | Where the jurisdiction or tenant policy requires it, the recording notice precedes the disclosure and both are logged | `svc-compliance` |
| Opt-out honouring | Immediate, cross-channel, cross-campaign, cross-organization within the tenant unless the tenant's organizations are legally separate controllers — which is a per-organization configuration with a documented basis | `svc-customer` consent store |

### 6.7.4 Pacing and abandonment

| Mode | Behaviour | When to use |
|---|---|---|
| Preview | Agent sees the record and initiates | Complex, high-value, collections |
| Progressive | One attempt per available agent; agent leg pre-bridged so there is zero connect delay and structurally zero abandonment | The default for human campaigns and the only mode we enable by default in new tenants |
| Predictive | Over-dial by a computed ratio against forecast agent availability | Requires ≥8 agents on the campaign and 2,000 historical attempts before it may be enabled |
| AI-led | Over-dial is bounded by AI worker concurrency and carrier channel headroom, not human availability, so the pacing ratio is close to 1.0 and abandonment is near-zero by construction | AI outbound. This is a structural advantage of AI outbound worth stating: the abandonment problem is largely an artefact of human answer-capacity uncertainty |

Predictive pacing uses an Erlang-A-informed controller (`svc-wfm` supplies average patience per queue from the tenant's own abandonment-versus-wait curve, not a global constant) with a hard abandonment ceiling.

| Guard | Default | Behaviour on breach |
|---|---|---|
| Abandonment rate ceiling (platform-enforced) | **3.0%** measured on a rolling 1,000 attempts and a rolling 60 min, whichever is stricter | Pacing ratio steps down 20% per interval until compliant; breach is logged and reported to the tenant |
| Abandonment hard stop | **5.0%** | Campaign paused automatically; supervisor must acknowledge before resume. Industry-healthy abandonment is 2–5% with >8% treated as an alert threshold, so a 5% hard stop is deliberately conservative |
| Time-to-connect on answer | 2 s | Exceeding it counts as an abandoned call whether or not the callee hung up — this is the honest definition and we use it |
| Silent-call suppression | If no agent or AI leg is available at answer, play an identifying apology message and log an `abandoned_by_platform` outcome. Never hang up silently | Silent hang-ups are what regulators actually punish |
| Concurrency ceiling | Per campaign, per tenant, per carrier channel headroom | Reject rather than queue |

### 6.7.5 Answering-machine detection

| Aspect | Design |
|---|---|
| Signals | Ring-to-answer timing, greeting length distribution, beep detection (dual-tone and single-tone), speech-cadence classification on the first 2.5 s, carrier SIP cause and `P-Answer-State` hints where offered, and STT of the first utterance ("please leave a message", "the number you have dialled") |
| Classifier | A small model over the combined feature vector, per country and per language, because voicemail greetings differ materially between MTN Nigeria, Safaricom and Vodacom. Trained on labelled outcomes from our own campaigns; false-positive rate is the metric that matters, because a false positive means hanging up on a real customer |
| Latency budget | Decision within **1,800 ms** of answer at p95. Beyond that the human says "hello?" twice and disengages |
| Actions | `human` → bridge; `machine` → per-campaign policy (drop silently is prohibited; either leave a compliant pre-recorded message including AI disclosure and identity, or terminate with an outcome of `machine`); `fax`/`SIT` → terminate and mark the number for validation review |
| Honesty about accuracy | AMD is probabilistic. Progressive and AI-led modes with agent-or-AI-first bridging avoid needing AMD at all, and that is the recommended configuration. Where AMD is required, the tenant is shown its measured false-positive rate on their own traffic, monthly. Telnyx publishes premium AMD at **$0.0065 per call** as a reference for the cost of buying rather than building this; we build it because it must run on the anchored media we already have |

### 6.7.6 The AI's opening disclosure on outbound

The opening turn is a single composed utterance with a mandatory element order, assembled by `svc-compliance` from approved fragments. Wording is configurable from an approved set; presence and order are not.

| Order | Element | Example shape |
|---|---|---|
| 1 | Recording notice, where required by jurisdiction or tenant policy | "This call is recorded for quality and security." |
| 2 | Identity: the organisation on whose behalf the call is made | "I'm calling from <Organization>." |
| 3 | **AI disclosure** | "I'm an automated assistant, not a person." |
| 4 | Purpose (required in Nigeria by the Consumer Code of Practice Regulations 2007, and good practice everywhere) | "I'm calling about your policy renewal." |
| 5 | Opt-out affordance | "Say 'stop' at any time and I'll remove this number." |
| 6 | Human affordance | "Say 'agent' and I'll pass you to a person." |

Elements 3, 5 and 6 are non-removable. The composed text and its delivery timestamp are written to the AI-disclosure ledger before the audio is emitted, and a failure to write means the call is terminated with an apology rather than proceeding undisclosed. All TTS output additionally carries the machine-readable synthetic-audio marking with a verification endpoint (§0.10.2; Art. 50's marking obligation extends to 2 December 2026 for already-deployed generative systems).

---

## 6.8 WebRTC website calling

### 6.8.1 Why this channel matters commercially

A WebRTC call has **no termination cost**. Against Twilio's Nigerian mobile termination at $0.2349/min or Kenyan at $0.3933/min, a browser call costs the Cloudflare Realtime relay bytes — about **$0.0000176 per call-minute** beyond the 1,000 GB free tier, or nothing at all inside it (roughly 46,000 audio call-hours free). Twilio's own equivalent, the client leg, is $0.0040/min in every country. Every PSTN call deflected to the widget is a margin event, and in markets where the customer is paying for the call themselves it is also a customer-cost event. This is why `widget-web` carries a hard budget of **< 60 KB gzip** and must load on a 3G Lagos connection: the channel only converts if the widget loads.

### 6.8.2 Widget call flow end to end

| # | Step | Detail |
|---|---|---|
| 1 | Widget boot | Preact in a Shadow DOM so host-page CSS and framework cannot interfere. Config fetched from the edge (Cloudflare) and cached; the call button renders only if the tenant's voice entitlement and business hours permit |
| 2 | **Capability pre-flight** | Before showing the call button: `navigator.mediaDevices` present, secure context (HTTPS), `RTCPeerConnection` constructible, a 400 ms UDP/TURN reachability probe against Cloudflare Realtime, and a Permissions API query for `microphone` state. Result drives whether the primary CTA is "Call us" or "Request a callback" — we never present an affordance we know will fail |
| 3 | User intent | Tap "Call us". A pre-call sheet states: recording notice, AI disclosure if the call will be AI-answered, expected wait from `svc-routing`, and a "we'll need your microphone" primer. The primer materially raises permission grant rates and it is also the honest thing to do |
| 4 | **Token minting** | `POST /v1/webrtc/tokens` on `gw-voice`. Returns a scoped LiveKit JWT: room `webrtc:<session_id>`, publish-audio grant only, no subscribe-to-others beyond the mix, TTL **120 s**, single-use, bound to tenant, organization, entry point and (where available) the widget's signed visitor identity. Tokens are never minted client-side and never carry admin grants |
| 5 | `getUserMedia({ audio: {...} })` | Constraints in §6.8.4. This is the first point at which the OS permission prompt appears, and it appears **after** the user's explicit tap, inside the same gesture where the platform allows it |
| 6 | ICE gathering | Host and server-reflexive candidates plus **Cloudflare Realtime TURN** relay candidates. `iceTransportPolicy: all` normally; `relay` when the pre-flight showed UDP was blocked, which saves several seconds of futile gathering |
| 7 | Connect to the self-hosted **LiveKit SFU** in-cell | DTLS-SRTP. Publish one Opus audio track |
| 8 | Signalling | LiveKit's own signalling for media negotiation; `svc-realtime` for application state (queue position, EWT, agent identity, transcript if the tenant enables live captions) |
| 9 | Call object created | `gw-voice` creates `call{direction: webrtc_inbound}` and `leg{role: customer_webrtc}`; recording tap opens; identity resolution runs against any known visitor/customer context passed by the host page and verified server-side |
| 10 | **Work item** | `svc-routing` receives `work_item{type: voice_webrtc}` with the same queue, skills, priority, language and SLA machinery as PSTN. This is the point of §6.8.7 |
| 11 | Queue treatment | Announcements, position, EWT, MOH — published into the room by the media-worker, identical assets and identical logic as PSTN (§6.11) |
| 12 | Agent or AI leg joins the same room | Opus↔Opus, no transcoding. An AI answer fires the disclosure primitive as on any other channel |
| 13 | In-call affordances | Mute, DTMF keypad (as data-channel digits, masked when a PCI window is open), "send me a transcript", escalate-to-human, and a network-quality indicator driven by real RTCP |
| 14 | Teardown | `pagehide`/`visibilitychange` on mobile, `beforeunload` on desktop, plus a server-side 12 s track-timeout so an abrupt tab kill still seals the CDR correctly |

### 6.8.3 Network degradation handling

| Condition | Detection | Response |
|---|---|---|
| Rising packet loss (1–5%) | RTCP receiver reports, `packetsLost` delta per 2 s | Opus in-band FEC on, DTX on, target bitrate 24 → 20 kbps. Voice quality holds well to about 5% loss with FEC |
| High loss (5–15%) | Same | Bitrate 16 kbps, mono, narrowband if needed, redundancy (RED) enabled where the SFU supports it. Warn the user with a subtle indicator, never a modal |
| Severe loss (>15%) or jitter > 120 ms | Same | Offer, in-call, either "switch to a phone call" (callback) or "continue by chat with your transcript preserved". The conversation object survives the channel change |
| Bandwidth starvation | `availableOutgoingBitrate` trend | Step down before quality collapses rather than after; the ladder is 24 → 20 → 16 → 12 kbps and never below |
| ICE disconnect | `iceConnectionState: disconnected` | Wait 2 s (transient), then ICE restart with fresh credentials. Media is expected to resume without user action |
| ICE failed | `iceConnectionState: failed` | Full renegotiation with `iceTransportPolicy: relay`. If that fails, session resume (§6.8.6) |
| SFU node loss | LiveKit reconnection signalling | Client reconnects to another node in the cell; `gw-voice` re-bridges the legs into a room on the surviving node. Target: audible gap < 3 s. The agent leg is told to hold, not to hang up |
| Mobile network handover (Wi-Fi ↔ cellular) | `connectionchange`, ICE candidate churn | Continuous ICE gathering is kept alive for the session's life so a handover produces new candidates without a restart. Handover is the single most common cause of a "dropped" mobile browser call in African cities and must be treated as expected behaviour, not an error |
| Long backgrounding on mobile | `visibilitychange` + track-mute events | Keep the session alive for `background_grace_ms` (default 30 s), then offer callback and end cleanly with an explanatory message rather than dying silently |
| Device change | `devicechange` (unreliable on Safari) | Poll device list every 3 s while in-call on WebKit; re-acquire the track on a Bluetooth connect/disconnect, which otherwise silently kills capture on iOS |

### 6.8.4 Mobile browser compatibility matrix

| Browser / platform | Status | Critical quirks and our handling |
|---|---|---|
| **iOS Safari (and every iOS browser — all are WebKit)** | Supported, highest-risk | **Autoplay:** remote audio will not play without a user-gesture-initiated `play()`. We create and unlock the `AudioContext` and the sink `<audio>` element **inside the tap handler** that starts the call, before any async work, and we resume the context on every `visibilitychange`. Doing this after an `await` is the classic silent-call bug. **getUserMedia:** requires a secure context; a second `getUserMedia` call can steal and kill the first track, so we acquire exactly once per session and reuse the track. **AudioContext** starts `suspended`. **Background tabs:** capture is suspended and timers throttled when backgrounded or on a locked screen; we detect and apply the grace-then-callback path. **Bluetooth/AirPods:** connect/disconnect silently swaps or kills the input; we poll devices and re-acquire. **`devicechange`** fires unreliably. **`beforeunload`** is unreliable; use `pagehide`. **Echo cancellation** is forced on and `sampleRate` is fixed to the hardware rate — we do not fight either. **Low Power Mode** throttles timers, so no timing-critical logic on `setInterval`. **PiP / call interruption:** an incoming cellular call mutes the track without ending the session; we resume on return |
| **Android Chrome** | Supported, primary target | Well-behaved. Aggressive tab discarding under memory pressure on low-end devices (very common in the target market): we keep the widget's memory footprint minimal and use session resume. `getUserMedia` constraints honoured. Hardware AEC quality varies wildly across cheap devices — we leave browser AEC on and add server-side noise handling rather than shipping our own AEC |
| **Android Firefox** | Supported | Minor SDP differences absorbed by the LiveKit SDK; device enumeration slower |
| **Samsung Internet** | Supported | Chromium-based; treated as Android Chrome with an extra device-enumeration delay allowance |
| **Opera Mini** | **Not supported** | No WebRTC in extreme-saving mode. Detected in pre-flight; callback offered. Non-trivial share in parts of West Africa, so this must be a graceful path, not a broken button |
| **UC Browser** | **Not supported** | Same treatment |
| **Desktop Chrome / Edge / Firefox** | Supported | Baseline |
| **Desktop Safari** | Supported | Same autoplay and AudioContext discipline as iOS |
| **In-app webviews (Facebook, Instagram, WhatsApp browsers)** | **Partially supported, treated as unsupported by default** | Microphone permission is frequently unavailable or silently denied inside social in-app browsers, and this is a very common entry path from paid social in the target market. Pre-flight detects the webview via user-agent plus a permission probe and offers "Open in browser" or callback. Never a permission prompt that cannot succeed |

The matrix is a tested artefact: `web-agent` and `widget-web` run a real-device WebRTC suite (§6.15) covering iOS Safari on two iOS versions, Android Chrome on a low-end device, and one social in-app webview, on every release.

### 6.8.5 Degradation ladder, in order

```
1. Full quality        Opus 24 kbps, direct or srflx path
2. FEC + DTX           loss 1–5%
3. Bitrate step-down   24 → 20 → 16 → 12 kbps, mono
4. TURN relay only     UDP path degraded or blocked
5. TURN over TLS/443   UDP blocked entirely (enterprise, some corporate Wi-Fi)
6. ICE restart         transient disconnect, ≤2 s wait
7. Session resume      new PeerConnection, same call_id, same work_item,
                       same agent — the agent's screen never loses the customer
8. Channel switch      offer chat continuation with the transcript preserved
9. Callback            work_item{type: callback}, position in queue preserved
```

Steps 7, 8 and 9 all preserve the `conversation_id`, so from the customer's and the agent's point of view it is one interaction that changed shape, not three separate contacts. That also keeps the analytics honest: a WebRTC failure that becomes a callback is reported as a WebRTC failure, not as a successful callback.

### 6.8.6 Fallback to callback when WebRTC fails

| Trigger | Behaviour |
|---|---|
| Pre-flight failure (no `getUserMedia`, unsupported browser, in-app webview, UDP and TCP TURN both unreachable) | The call button is replaced by "Request a call back". No broken affordance is ever shown |
| Microphone permission denied or dismissed | Immediate callback offer with a one-line explanation of what was needed, plus instructions to re-enable. Denial is remembered per visitor so we do not re-prompt on every visit |
| Connection failure after queueing | Callback offered **with the queue position preserved** — the customer does not go to the back of the line for our network's failure. This is a `callback` work item carrying `routing_context.priority_reason: webrtc_failure` |
| Callback capture | Number, preferred window, language, and the conversation context. The number is validated for the country and checked against DND/DMASA suppression before the callback is scheduled, because an outbound callback is still an outbound call |
| Execution | `svc-routing` schedules against `svc-wfm` capacity; the outbound leg uses the local-presence CLI for the callee's locality; if the customer does not answer, standard attempt limits apply (3 per 24 h) |

### 6.8.7 How a WebRTC call becomes an ordinary work item

This is the whole point of Part 0 §0.8 and it is worth stating flatly. `svc-routing` has no WebRTC code. It receives:

| `work_item` field | WebRTC value | PSTN inbound value |
|---|---|---|
| `type` | `voice_webrtc` | `voice_inbound` |
| `source_ref` | `{ conversation_id, call_id }` | `{ conversation_id, call_id }` |
| `queue_id`, `priority`, `required_skills`, `required_language`, `sla_policy_id` | From the entry point config and routing rules | Identical |
| `concurrency_cost` | 1.0 (voice is exclusive) | 1.0 |
| `routing_context` | Page URL, referrer, cart value, logged-in customer id, prior chat transcript, browser/network quality, AI pre-qualification summary | ANI, IVR selections, AI pre-qualification summary |
| `customer_id` | From authenticated host-page context or in-call verification | From ANI resolution |

Consequences: the same queue serves both channels; the same agent handles both without a mode switch; the same SLA policy, the same wallboard, the same AHT and abandonment metrics, the same QA scorecards, the same recording and PCI treatment. The differences are confined to `gw-voice` (how the leg is established) and `routing_context` (what extra signals the channel affords). Adding a channel means adding a connector and a `type`, not touching the router — and WebRTC is the proof of that claim rather than an exception to it.

---

## 6.9 Recording and transcription pipeline

### 6.9.1 Capture points

The tap sits in the media-worker attached to the LiveKit room, taking **discrete per-leg PCM streams before mixing**. It does not tap the mix, it does not tap the carrier, and it does not depend on the agent's browser.

| Capture point | Used for | Rejected alternative |
|---|---|---|
| Per-leg discrete PCM in the media-worker | Dual/multi-channel recording, streaming STT, DTMF masking, voice analytics, real-time agent assist | Carrier-side recording (Twilio charges $0.0025/min plus $0.0005/min/month storage, and it puts the recording in the vendor's jurisdiction, breaking D4) |
| Same point, mixed derivative | Playback convenience, low-bandwidth QA review | Mix-only capture — destroys diarisation quality and makes crosstalk and talk-ratio analysis impossible |
| Screen capture (V2, Tauri) | Desktop QA, compliance replay | Browser-based screen capture at MVP (permission friction, unreliable on constrained BPO desktops) |

### 6.9.2 Why dual-channel is non-negotiable

| Benefit | Explanation |
|---|---|
| Diarisation becomes trivial and near-perfect | Channel identity *is* speaker identity. Algorithmic diarisation on a mixed African-accented multi-party call is materially worse than the vendors' English benchmarks, and AssemblyAI charges $0.12/hr for realtime diarisation we simply do not need to buy on a dual-channel call |
| Talk/listen ratio, silence and **crosstalk** are directly measurable | On a mixed channel, simultaneous speech is a single loud region; on discrete channels it is two overlapping energy envelopes, so crosstalk becomes a real metric rather than an estimate |
| QA scoring is attributable | "Who said the compliance statement" is answerable without inference. AI/human score agreement (Cohen's κ > 0.7 per Part 0) is far easier to reach when attribution is not itself a source of error |
| PCI channel separation is possible at all | Masking the customer channel while retaining the agent channel requires them to be separate. On a mixed recording, masking a DTMF burst also destroys the agent's speech underneath it |
| Redaction is surgical | A PAN spoken by the customer can be removed from the customer channel without touching the agent's simultaneous speech |
| AI evaluation is cleaner | The AI agent leg is its own channel, so what the bot said is separable from what the caller said even during barge-in |

Storage cost of discrete channels is roughly linear in legs, which at Opus 24 kbps is about 10.8 MB per channel-hour. On Cloudflare R2 with zero egress — which is the decisive property, because QA playback and recording retrieval are egress-heavy — this is not a reason to compromise the data model.

### 6.9.3 Streaming versus post-call transcription

| | Streaming | Post-call batch |
|---|---|---|
| Purpose | AI agent turns, live agent assist, live supervisor view, real-time compliance detection, live captions in the widget | The durable transcript of record, higher accuracy, punctuation/formatting, full diarisation, redaction pass |
| Provider | Per §6.6.2 by language | Cheaper batch tiers: AssemblyAI Universal-2 $0.15/hr, Google dynamic batch $0.003/min, AWS Transcribe $0.006/min, ElevenLabs Scribe v2 $0.22/hr |
| Latency | Partials p95 < 300 ms (Part 0 SLO) | Minutes; must land inside the < 60 s playback SLO for the recording itself and within 5 min for the transcript |
| Cost posture | Paid on every AI-handled minute; on human-handled calls, streaming is enabled only where agent assist or live compliance is entitled | Paid on the sampled or fully-transcribed population per tenant policy |
| Reconciliation | The batch transcript supersedes the streaming transcript as the record; the streaming version is retained only as evidence of what the AI actually reasoned over, which matters for disputes and for `svc-aiops` regression | — |

`svc-transcript` assembles both into one segment model (`start_ms`, `end_ms`, `channel`, `speaker_ref`, `language`, `text`, `confidence`, `redaction_spans[]`, `source: streaming|batch`), partitioned by time in Postgres (`pg_partman` on `transcript_segment` per Part 0) and projected into ClickHouse for analytics.

### 6.9.4 PCI descoping design

This is D7's largest single lever. The delta is **SAQ D at 329 controls versus SAQ A at 22 controls**. That is not a marginal saving; it is the difference between an annual audit programme and a questionnaire, and it is a line item a Nigerian bank or an iGaming operator will pay for directly.

**Design principle: card data never enters the contact-centre environment.** Not "is removed afterwards" — never enters.

| Mechanism | Implementation | Why |
|---|---|---|
| **DTMF masking with comfort tones** | When a payment window opens, the media-worker intercepts the customer channel's `telephone-event` stream **before** it reaches the agent leg, the recorder, the STT stream, and the mix. Digits are extracted, held in a separate memory-only path, and forwarded directly to the payment processor's tokenisation endpoint. The agent and the recording receive a **substituted comfort tone** of identical duration and cadence, so the agent can hear that entry is progressing without hearing what was entered. The digits are never written to disk, never logged, never in a trace, never in an event payload | Card data never enters the CDE. This is the mechanism that moves the buyer from SAQ D to SAQ A |
| **Channel separation** | The payment sub-flow is a distinct audio path with its own room policy: the customer's channel during the window is not published to the recorder or to STT at all, only to the DTMF collector. The agent channel continues to record normally | Even a masking bug cannot leak, because the audio is not routed to the recorder in the first place |
| **Automatic, event-driven pause/resume** | The window opens and closes on **system events** — the agent's CRM/payment page reaching the card-entry step, the payment tool being invoked by the AI, an IVR node entering a `collect_pan` state — never on an agent's manual action. Windows have a maximum duration (default 180 s) and auto-close on timeout, on tool completion, on hangup and on transfer | Manual pause-and-resume is *technically permitted but operationally weak*: agent compliance rates typically run **80–95%**, meaning **5–20% of recordings still capture payment information**, and auditors increasingly attack these implementations precisely because of that unreliability. A control that fails one call in ten is not a control |
| **Tamper-evident window log** | Every window writes an append-only record to `svc-audit`: `call_id`, `leg_id`, opening trigger and its source event id, `opened_at`, `closed_at`, closing reason, digit count (not digits), byte ranges suppressed on each channel, operator identity, and a hash chained to the previous record. `akili.voice.dtmf.masked` is emitted per window | An auditor's first question is "prove the masking happened on this call". The answer must be a record, not a policy document |
| **Inband DTMF exclusion** | A carrier or route whose DTMF is inband-only is ineligible for masked-entry flows, because inband tones cannot be reliably removed from the audio stream (§6.4.5) | Silent failure is the worst outcome; we refuse the flow instead |
| **Agent-assisted payment** | The agent enters the amount; the customer keys the card; the agent never sees or hears the digits and cannot read them back | Removes the insider-risk surface as well as the recording surface |
| **Verification** | A continuous synthetic test dials a masked flow on every carrier route hourly, keys a test PAN, and asserts that the recording, the transcript, the event log, the trace and the LLM context all contain no digits. Failure is a P1 that suspends masked flows on that route | The only acceptable evidence is a passing test, running now |

**Why agent-triggered pause-and-resume is unacceptable, stated plainly.** A recording that contains a spoken or keyed PAN is stored cardholder data, which drags Requirement 3 encryption and key management over the whole recording estate and keeps the platform in SAQ D. Relying on 80–95% human compliance means accepting that 5–20% of recordings are contaminated and that remediation of the archive — encrypt, scrub or delete — is a permanent operating cost. We therefore ship agent-triggered pause as a **secondary, audited convenience only**, never as the compliance mechanism, and the admin console states in the configuration UI that enabling it does not achieve descoping.

**Adjacent PCI requirements we inherit.** Requirement 10 logging demands at least one year of log retention with three months immediately searchable across in-scope systems — which sets the floor for the masking-window audit log and drives the ClickHouse/R2 tiering in Part XIX. Requirement 12 annual security-awareness training applies to every person touching the CDE, which for a BPO tenant means the training-record integration in `svc-wfm` is in PCI scope too.

### 6.9.5 Redaction propagation

A PAN in a transcript is stored cardholder data exactly as much as a PAN in audio. So is a PAN in an AI summary, a QA sample, a ticket note or a vector embedding. Redaction is therefore a **fan-out obligation on every derived artefact**, run **pre-persistence**, not a cleanup job.

| Artefact | Redaction point | Mechanism |
|---|---|---|
| Audio (per channel) | At the tap | Masked window byte ranges suppressed and replaced with comfort tone or silence; the original is never written |
| Streaming transcript | Before the segment is persisted or sent to the LLM | `svc-guardrail` PAN/CVV/PIN detection (Luhn-validated, context-aware) on every partial; detected spans replaced with typed placeholders (`<PAN_REDACTED>`) before the text reaches `gw-llm`, `svc-transcript` or any event payload |
| Batch transcript | Before persistence | Same detector, plus a second pass with the masked-window byte ranges as ground truth |
| LLM context and prompt cache | Pre-call to `gw-llm` | Redacted text only. A cached prompt containing a PAN would be a persistent breach; the cache key is computed on redacted content |
| AI summaries, next-best-action, agent-assist suggestions | On generation | Generated from redacted transcripts, so they cannot contain what was never present. Output re-scanned as defence in depth |
| Ticket fields, notes, custom fields | On write | `svc-guardrail` inline validation on write paths, not just on AI paths — an agent pasting a card number into a ticket note is the most common real-world leak |
| Embeddings and vector index | Before embedding | Embeddings are computed on redacted text. Retro-redaction of an embedding is not possible in any meaningful sense, so the only workable rule is that unredacted text is never embedded |
| QA samples and calibration sets | On sample creation | Samples reference the redacted artefacts by id; QA never gets a privileged unredacted view |
| Analytics (ClickHouse) | On ingestion | `job-ingest` drops or hashes sensitive fields per the retention/classification matrix |
| Exports, webhooks, integrations | On egress | `svc-integration` applies the same detector on outbound payloads; a tenant cannot configure an integration that exfiltrates unredacted content |
| Retro-redaction | On demand | A DSAR, a discovered leak or a legal hold release triggers a propagation job that walks the artefact graph from a recording to every derivative — transcript, summary, ticket, QA sample, embedding, analytics row, export log — and applies the redaction, emitting `akili.compliance.retention.enforced` per artefact. The artefact graph must therefore be materialised at write time; you cannot reconstruct it later |

Part 0's `svc-recording` SLO is **100% redaction coverage on masked windows and zero unredacted PAN persisted**. That is a correctness SLO, not a latency one, and it is measured by the hourly synthetic test plus a nightly scan of a sampled population.

### 6.9.6 Storage, encryption and retention

| Concern | Design |
|---|---|
| At rest | Cloudflare R2 as primary (zero egress — decisive for QA playback), per-jurisdiction S3-compatible storage where localisation is mandated. Objects encrypted with per-tenant data keys, keys in OpenBao (SOPS+age at MVP), key rotation without re-encryption via envelope encryption |
| In transit | TLS everywhere; SRTP on all media legs; internal media-worker → object storage over mTLS |
| Path convention | `cell/tenant/organization/yyyy/mm/dd/call_id/leg_id.channel.opus` — jurisdiction is in the path, so a residency audit is a prefix listing |
| Playback authorisation | Every playback is a signed, short-lived, single-use URL issued by `svc-recording` after a permission check on tenant, organization, team scope and purpose; every issuance is audited with the requester, the reason code and the artefact id. Playback of a call containing a masked window is permitted; playback of the suppressed range is impossible because it does not exist |
| Retention | Per-tenant, per-jurisdiction, per-data-class matrix enforced by the storage layer, not by a cron job's good intentions. PCI Requirement 10 wants ≥1 year of logs with 3 months searchable; some gaming regulators want ≥2 years of interaction audit trail; POPIA and GDPR want minimisation. These conflict, so the matrix is the only workable answer and deletion is a verified, audited event |
| Legal hold | Overrides deletion, is time-bounded, requires a documented basis, and is itself audited |
| Immutability | Object-lock on the recording bucket for the compliance retention period; the CDR and the masking-window log are append-only with hash chaining |

---

## 6.10 Voice analytics

All analytics run on the discrete-channel audio and the transcript, in-cell, and land in ClickHouse via `job-ingest`. Nothing here calls a third-party analytics API: Amazon Chime SDK's call analytics at $0.023/min and AWS Transcribe Call Analytics at $0.0300/min (falling to $0.0138/min above 1M minutes) are the make-versus-buy benchmarks, and at contact-centre volumes on an already-anchored, already-transcribed call they are not competitive with our own pipeline.

| Metric | Derivation | Consumers and use |
|---|---|---|
| **Sentiment** (customer, per turn and trajectory) | Text sentiment on the transcript plus acoustic arousal/valence features (pitch variance, energy, speech rate) on the customer channel. Trajectory (start → end delta) is more actionable than a single score | Live: `svc-agent-assist` nudges and supervisor alerting on a negative trajectory. Post: `svc-qa` sampling bias toward negative-trajectory calls; `svc-analytics` queue-level trends; `svc-routing` priority uplift on repeat negative contacts |
| **Talk/listen ratio** | Per-channel voiced-time over talk time. Only meaningful on discrete channels | QA scorecard item; coaching signal. Interpreted per queue, since a collections call and a technical-support call have legitimately different healthy ratios |
| **Silence** | Total, longest, and count of gaps > 3 s, excluding hold and MOH spans | Dead-air detection (system slowness, agent unpreparedness, AI latency). Cross-referenced with tool-call latency to distinguish "the agent was lost" from "our integration was slow" |
| **Crosstalk / overtalk** | Simultaneous voiced regions across channels, with duration distribution | Interruption behaviour, agent aggression, and — for AI-led calls — the single best proxy for barge-in tuning quality. A rising crosstalk rate on an AI agent means the EOT thresholds are wrong |
| **Script adherence** | Required-phrase and required-element detection with fuzzy and semantic matching, per script version, per language, with element ordering rules (e.g. disclosure before purpose) | Compliance: recording notice, AI disclosure, identity statement, RG message, Nigerian purpose statement. Fed to `svc-qa` as auto-scored items and to `svc-compliance` as coverage evidence |
| **Keyword and phrase spotting** | Tenant-configured term sets with per-term severity, matched on transcript with per-language stemming and a transliteration pass for code-switched terms | Competitor mentions, cancellation intent, regulator/legal threats, chargeback language, gambling-harm indicators. Triggers `akili.compliance.signal.detected` where configured |
| **Emotion** | A small acoustic classifier (anger, frustration, distress, calm) on the customer channel, plus lexical cues. Reported as a band with a confidence, never as a hard label | Escalation triggers, vulnerability detection support (**never** a vulnerability *determination* — that is Tier 4, prohibited to AI). Distress signals route to a qualified human |
| **Speaking rate and clarity** | Words per minute per channel; STT confidence as a proxy for intelligibility | Coaching; also a signal that the ASR/accent pairing is wrong (§6.6.4) |
| **Hold and transfer behaviour** | Hold count and duration, transfer count and chain depth, park usage | AHT decomposition; routing-quality diagnosis |
| **AI-specific** | TTFAB percentiles per call, barge-in count and false-positive rate, filler usage, tool latency, confidence distribution, handover reason, containment | `svc-aiops` regression gates; Part XXI resolution verification; the tenant-facing AI quality report |

Every one of these is a metric definition registered in `svc-analytics`'s metric registry, so a scorecard, a dashboard, a routing rule and an export all reference the same definition. Analytics results attach to the interaction and the conversation, and the redaction rules of §6.9.5 apply to any excerpt they surface.

---

## 6.11 Queue management and call treatment

Queue behaviour is `svc-routing` policy; the *audio* of queue behaviour is `gw-voice` and the media-worker. Everything below is tenant configuration in `svc-config`, versioned and auditable, and it applies identically to PSTN and WebRTC callers.

### 6.11.1 Treatment programme model

A queue's treatment is an ordered, looping programme of steps, not a hard-coded IVR.

| Step type | Parameters | Notes |
|---|---|---|
| `announcement` | asset id or TTS text, language, interruptible (yes/no), play-once or every-N-seconds | TTS-generated announcements are cached per language and per version so they cost nothing per call |
| `music_on_hold` | playlist id, loop, level normalisation, per-organization branding | Assets in R2, streamed by the media-worker; licensing is the tenant's declared responsibility and is recorded |
| `position` | "You are number N in the queue" | Suppressed above `position_max_announce` (default 10) because "you are number 34" causes abandonment |
| `ewt` | Estimated wait time, rounded and banded | Suppressed when the estimate's confidence is low — an inaccurate EWT is worse than none |
| `callback_offer` | Offer threshold, capture flow, confirmation | §6.11.4 |
| `self_service_offer` | Deflect to AI, portal link by SMS, or WhatsApp service thread | Counts as a deflection, not an abandonment, only if the customer accepts |
| `wait` | Duration | — |
| `overflow` | Target queue, condition | `akili.routing.queue.overflowed` |
| `exit` | Voicemail, callback, after-hours message, hangup with apology | Never a silent hangup |

### 6.11.2 Position and EWT announcements

EWT is computed by `svc-routing` from the queue's live state and `svc-wfm`'s short-interval forecast: offered load, staffed agents, average patience, current longest wait and trailing AHT. It is published as a band ("about five minutes") rather than a point estimate, and it is withheld when the model's confidence is below threshold or when the queue is empty of staffed agents. Announcing an EWT we then miss is a measurable driver of both abandonment and CSAT damage, so the platform's default is to under-promise: the announced band's lower bound is the p60 of the estimate, not the p50.

### 6.11.3 Music on hold

| Concern | Design |
|---|---|
| Source | Per-tenant and per-organization playlists in R2; a default neutral playlist ships with the platform |
| Encoding | Pre-encoded to Opus and to G.711 A-law so no transcoding happens per call — MOH is otherwise a surprisingly large media-worker CPU line item at scale |
| Level | Normalised to −18 dBFS so MOH is not louder than speech, which is the most common complaint |
| Recording | MOH is captured on the customer channel by default with a per-tenant option to suppress it and store silence, saving storage and making QA playback less painful |
| Interruptions | Announcements duck MOH rather than stopping it |

### 6.11.4 Callback offer and virtual queue

| Aspect | Design |
|---|---|
| Offer trigger | Position or EWT above a threshold, queue-level policy, VIP segment, or repeat-contact detection |
| Capture | Number (defaulted from ANI, always confirmed), preferred window, language, and the reason for the call if already gathered by the AI |
| **Virtual queue (place-holding)** | The customer's position is **retained**. When their turn arrives, the platform dials them and only then reserves an agent. This is the honest implementation: the alternative — reserving an agent then dialling — wastes agent time on no-answers, and the alternative of losing position is a customer-hostile design |
| No-answer handling | Two retries at 5 and 15 minutes, then a scheduled callback in the customer's preferred window, then an SMS with a portal link. Attempt limits from §6.7.3 apply because a callback is still an outbound call |
| Compliance | The callback number is checked against DND/DMASA suppression before dialling. A customer who requested a callback has given consent for that call and only that call, recorded as such |
| Metrics | Callback offer rate, acceptance rate, fulfilment rate, fulfilment latency, and abandonment-avoided — reported separately from primary abandonment so a tenant cannot flatter their abandonment figure by aggressive deflection |

### 6.11.5 Priority and preemption

| Mechanism | Behaviour |
|---|---|
| Computed priority | 0–100, computed by `svc-routing` from segment, VIP, SLA proximity, sentiment, repeat contact, compliance flags and wait time. Never raw user input (Part 0 §0.8) |
| Wait-time escalation | Priority increases with wait on a configurable curve, which prevents starvation of low-priority items — the classic failure of static-priority ACDs |
| **Preemption** | A higher-priority item may preempt an *offer* that has not yet been answered (the offered agent is re-offered the higher-priority item). It may **never** preempt an active interaction. There is no configuration that allows dropping a connected customer for a better one |
| Compliance preemption | An item carrying a vulnerability, self-harm, RG or regulator-complaint signal jumps to the front of a qualified-human queue and bypasses AI entirely. This is a hard interrupt, not a priority score |
| Interruptibility | Voice work items are `concurrency_cost` 1.0 and are never interrupted by digital work; an agent on a call receives no chat offers |

### 6.11.6 Overflow and failover treatment

| Condition | Treatment |
|---|---|
| Queue depth or wait above threshold | Overflow to a secondary queue, a broader skill set, or a partner/BPO queue; `akili.routing.queue.overflowed` |
| No staffed agents with the required skill | Offer callback scheduled against the next interval in which `svc-wfm` shows the skill staffed; state that explicitly rather than queueing into a void |
| T4 language, no speaker on shift | §6.6.5 step 5 |
| Platform-side failure (see §6.12) | Treatment degrades in a defined order: full treatment → announcement + MOH only → announcement only → carrier-side "please call back" with an apology. The last resort is still a spoken message, never a silent drop |

### 6.11.7 After-hours and holiday treatment

| Element | Design |
|---|---|
| Calendar | Business hours per queue, per organization, per country, with holiday calendars maintained as tenant configuration and seeded per country. Evaluated in the **queue's** timezone, and cross-checked against the callee's timezone for outbound |
| Treatment options | AI agent with a reduced tool set (Tier 0 and Tier 1 only, by default); voicemail with transcription and automatic ticket creation; callback scheduling for the next open interval; SMS/WhatsApp deflection to self-service; emergency-only routing to an on-call rota |
| Emergency override | A supervisor may open a queue outside hours; the action is audited and time-boxed |
| Boundary behaviour | A call already in queue at closing time is served, not dropped. Announcements switch to a closing message for new arrivals only. Getting this wrong — dropping a queued caller at 17:00:00 — is a P1 defect class |

---

## 6.12 Failure modes

"Degrade to human" is meaningless unless it is specified per component. Below, it is specified per component. Every row's automatic mitigation is implemented and tested (§6.15.6); every runbook trigger exists in `docs/runbooks`.

| # | Component | Failure mode | Detection | Blast radius | Automatic mitigation | Manual runbook trigger | Customer-visible impact |
|---|---|---|---|---|---|---|---|
| F1 | **Carrier — single route** | 5xx/408 on origination; ASR collapse; PDD blowout | Per-attempt result codes; rolling 15-min ASR/ACD/PDD/MOS windows | Outbound attempts on that route only | Advance to next scored route (max 3 attempts); demote route; `akili.voice.carrier.failed_over` | Route suspended >15 min, or two routes for one country down | None on outbound (retry is invisible). Slightly higher PDD |
| F2 | **Carrier — total outage in a country** | All routes for a country failing; inbound INVITEs stop | Inbound-volume anomaly against 28-day baseline (alert at −60% for 5 min); OPTIONS keepalive failures | All voice in that country for all tenants | Outbound: fail over to the fallback CPaaS route (Twilio) even at 15.9× cost — availability beats margin for the duration of an incident, with a spend-cap override that is logged and time-boxed. Inbound: nothing we can do platform-side except the pre-provisioned secondary signalling IP | Immediate P1; carrier NOC engagement; customer comms within 15 min | Inbound: callers get carrier-side failure. Outbound: unaffected but expensive. Digital channels unaffected and are surfaced as the deflection path |
| F3 | **Kamailio node loss** | Process/host death | `dispatcher`/OPTIONS health, `/healthz`, missed keepalives | New signalling on that node; **established RTP is unaffected** because media does not traverse Kamailio (invariant V2) | Carrier ACLs hold two signalling IPs; DNS SRV weights shift; secondary VIP takes new INVITEs within one probe interval (2 s). Registrations survive via shared `usrloc` in Valkey | Both nodes unhealthy, or registration state loss | Calls in progress continue. New calls during the 2 s window may retry at the carrier |
| F4 | **LiveKit SIP node loss** | Process/host death | Participant-left events; pod health | Legs anchored on that node | Legs younger than 5 s are re-invited; older legs marked failed and their work items re-queued at elevated priority with `routing_context.reason: media_node_loss` | >1 node in 10 min, or re-queue volume above threshold | Affected callers dropped and must be called back or re-queue. This is the honest worst case for anchored media and is why node count is sized for n+2 |
| F5 | **LiveKit SFU node loss** | Process/host death, AZ loss | Client reconnect signalling; RTCP silence | Rooms on that node | Clients reconnect to a surviving node; `gw-voice` re-bridges legs into a new room; target audible gap < 3 s. In `za-1`, the Johannesburg AZ absorbs a Cape Town AZ loss | Gap > 10 s, or >20% of rooms affected | 1–3 s audio interruption; agents are instructed by an on-screen banner to hold, not hang up |
| F6 | **Media-worker loss** (recording tap, DTMF, MOH, analytics) | Process death, CPU saturation | Tap heartbeat; missing RTCP; queue depth on the analytics pipeline | Recording/masking/MOH on affected calls | Recording downgrades to a mixed-channel capture from the SFU; **masked-entry flows are refused, not degraded** — if masking cannot be guaranteed the payment step does not happen; MOH falls back to a silence-with-periodic-announcement pattern | Any masking-refusal event; sustained tap loss | Payment by phone unavailable on affected calls (agent offers a payment link instead); recording quality reduced |
| F7 | **STT provider outage or degradation** | 5xx, stream stalls, TTFB blowout, WER collapse (detected by confidence distribution shift) | Per-provider rolling health per language | AI-led calls and live agent assist in that language | Fail over to the next provider for that language tier (§6.6.2); if the language has only one provider (e.g. `en-NG` on Azure, `xh-ZA` on Google Chirp2), fail over to the self-hosted model where one exists, else **degrade to human**: the AI apologises, the call is queued with full context, and `akili.ai.handover.requested` fires | All providers for a language down; self-hosted tier saturated | AI-led calls become human-handled with a short apology and a queue wait. No call is dropped |
| F8 | **TTS provider outage** | 5xx, TTFB blowout, malformed audio | Same | AI speech output | Fail over provider; then fall back to a **pre-rendered phrase-bank** covering greeting, hold, apology and handover, which is sufficient to reach a human gracefully; then **degrade to human** | Phrase-bank fallback engaged | The AI becomes terse then hands over. The customer never hears silence |
| F9 | **LLM provider outage** | `gw-llm` fallback chain exhausted | `gw-llm` health and fallback-success metric (SLO: fallback success > 99.9%) | AI reasoning on all channels in the cell | `gw-llm` walks its fallback chain (provider → cheaper model → in-cell self-hosted model). If exhausted: the AI stops attempting resolution, delivers a scripted apology, and hands over with everything gathered so far. Deterministic workflows (§0.2 principle 5) continue to run because they do not need the LLM | Fallback chain exhausted, or budget hard-stop reached tenant-wide | AI containment drops to zero; human queues absorb the volume; wait times rise. `svc-wfm` is notified so supervisors can open overflow |
| F10 | **`svc-speech` self-hosted model tier saturated** | GPU queue depth, inference latency | Queue depth and p95 latency per model | T2/T3 languages relying on self-hosted models | Shed to the commercial provider where one exists (accepting worse WER, logged as a quality event); else degrade to human for that language | Sustained saturation | Reduced quality or human handling for specific languages, reported to the tenant |
| F11 | **`svc-routing` unavailable** | 5xx, health failure | `/readyz`, enqueue latency (SLO: enqueue→offer p95 < 1 s) | All work distribution in the cell | `gw-voice` enters **survival treatment**: inbound calls are answered, told honestly that there is a delay, offered a callback captured into a durable local queue in Valkey with a disk-backed journal, and drained when routing returns. We answer and capture rather than reject, because a rejected inbound call is an invisible lost customer | Any survival-treatment activation | Callers cannot reach an agent immediately but are captured and called back |
| F12 | **`svc-recording` / R2 unavailable** | Write errors, auth failure | Write error rate; object-count reconciliation | Recording durability | The media-worker buffers to local disk (sized for 90 minutes of full load) and drains on recovery. **If recording is contractually mandatory for the tenant (banking, iGaming), new calls are refused with an explanatory message rather than recorded-not** — recording-optional and recording-mandatory tenants have genuinely different failure semantics and the tenant chooses at contract time | Buffer above 60%; any refusal event | Either nothing visible, or (mandatory-recording tenants) an inability to place calls, which is the choice the tenant made |
| F13 | **`svc-transcript` backlog** | Consumer lag on NATS | Stream lag metric | Post-call transcripts, QA, analytics freshness | Streaming path is independent and keeps serving the AI and agent assist; batch assembly backs up and drains. Analytics freshness SLO (< 10 s) breaches and is reported | Lag > 15 min | Transcripts and QA appear late. Live calls unaffected |
| F14 | **`svc-telephony` unavailable** | 5xx | `/readyz`; Kamailio's fallback-decision counter | Number resolution, route selection, fraud checks | Kamailio holds a NATS-KV-cached DID→tenant map (5-min TTL) and a last-known route table, so **inbound keeps working**. Outbound is **refused**, not guessed — an origination without a spend check and fraud check is an unbounded liability | Any outbound refusal window | Inbound normal; outbound and campaigns stop |
| F15 | **`svc-compliance` unavailable** | 5xx | `/readyz` | Disclosure ledger, consent checks | AI-led calls **do not start** (disclosure cannot be recorded, §0.10.1) and route to humans. Outbound campaigns **pause** (consent cannot be verified). Inbound human service continues | Any pause | Reduced automation; campaigns stopped. This is a deliberate fail-closed choice on the *automation*, while customer contact itself stays open |
| F16 | **`svc-realtime` unavailable** | WS disconnects | Connection count and reconnect storm detection | Agent desktop state, WebRTC application signalling | Agent desktops reconnect with exponential backoff and jitter; call control falls back to polling the REST API at 2 s; **established media is unaffected** because LiveKit signalling is separate | Reconnect storm; polling sustained > 5 min | Agents see stale queue data; calls continue |
| F17 | **Cloudflare Realtime TURN degradation** | Relay allocation failures, relay RTT spike | Widget pre-flight probe failure rate; per-session ICE stats | WebRTC callers behind NAT — i.e. most mobile callers | Fall back to a self-hosted coturn instance in-cell (kept warm precisely for this, cheap at $0.05/GB-equivalent volumes); then TURN-over-TLS/443; then callback | Fallback engaged | Some browser calls become callbacks |
| F18 | **Cell / region loss** | Facility, network or provider-level failure | Synthetic external probes from three continents; cell health rollup | Every tenant in the cell | Voice is **not** cross-cell failover-able for hard-localisation tenants: their data may not leave. For non-localised tenants pinned to a cell for latency, DNS and carrier secondary signalling targets shift to a designated buddy cell, media re-anchors there, and TTFAB SLO is explicitly suspended for the duration with the tenant notified. Inbound DIDs move only where the carrier supports a secondary target — which is why two signalling targets is a contract requirement (§6.2.5) | Immediate P1 and incident command; RPO 5 min / RTO 60 min per Part 0 | Localised tenants: outage, with status-page comms and a stated legal reason. Others: degraded latency, service continues |
| F19 | **Toll-fraud event in progress** | Spend velocity, destination-mix anomaly | Hourly spend cap; destination histogram diff | One tenant, or the platform if the circuit breaker trips | Hard stop on new originations for the tenant; `akili.voice.fraud.blocked`; on-call paged; in-progress calls unaffected; platform-wide breaker available | Any hard stop | The tenant cannot make outbound calls until reviewed. This is the correct trade |
| F20 | **Barge-in / EOT regression after a deploy** | Crosstalk rate, barge-in false-positive rate, AI handover-rate shift | Automated post-deploy comparison against the pre-deploy 24-h baseline | AI-led calls | Automatic rollback of the prompt or agent version via `svc-aiops` (rollback is one API call); the AI agent version pins back | Rollback executed, or crosstalk +50% | Brief period of interrupt-prone AI conversations |

**What "degrade to human" concretely means, in one place.** In every AI-dependency failure (F7–F10, F15, F20) the sequence is identical and is implemented once: (1) stop attempting resolution; (2) speak a short, honest apology from the pre-rendered phrase bank in the customer's language — never synthesised at that moment, because the synthesiser may be the thing that is broken; (3) create or update the `work_item` with everything gathered so far in `routing_context`; (4) place it at elevated priority in the correct skill-and-language queue; (5) emit `akili.ai.handover.requested` with the failure reason; (6) do **not** claim a resolution and do **not** bill one; (7) if no human is available, offer a callback with position retained. A customer must always be able to reach a person (§0.2 principle 6), and a broken AI must never be the reason they cannot.

---

## 6.13 Component reference

### 6.13.1 `gw-voice`

| Aspect | Detail |
|---|---|
| Purpose | SIP/WebRTC call control: call and leg lifecycle, media session control, DTMF, hold/transfer/conference, supervisor modes, recording orchestration, disposition and wrap, CDR authorship |
| Language | TypeScript (NestJS) control plane; Kamailio + LiveKit SIP as the data plane it commands |
| Inputs | Kamailio HTTP callbacks; LiveKit webhooks and gRPC; REST from `web-agent`/`web-supervisor`/`widget-web` via `api-gateway`; NATS events from `svc-routing`, `svc-ai-orchestrator`, `svc-workflow`, `svc-compliance` |
| Outputs | LiveKit room and participant commands; Kamailio dial-plan decisions; NATS events; CDRs; work items to `svc-routing` |
| Dependencies | `svc-telephony` (routing, numbers, fraud), `svc-routing` (ACD), `svc-conversation` (system of record), `svc-recording`, `svc-speech` (via the AI worker), `svc-compliance` (disclosure, consent), `svc-presence`, `svc-realtime`, `svc-config`, Valkey, Postgres, NATS |
| Key APIs | `POST /v1/calls` · `GET /v1/calls/{id}` · `DELETE /v1/calls/{id}` (hangup) · `POST /v1/calls/{id}/legs` · `DELETE /v1/calls/{id}/legs/{legId}` · `POST /v1/calls/{id}/answer` · `POST /v1/calls/{id}/hold` · `POST /v1/calls/{id}/resume` · `POST /v1/calls/{id}/mute` · `POST /v1/calls/{id}/park` · `POST /v1/calls/{id}/dtmf` · `POST /v1/calls/{id}/collect` · `POST /v1/calls/{id}/transfer` · `POST /v1/calls/{id}/consult` · `POST /v1/calls/{id}/consult:complete` · `POST /v1/calls/{id}/conference` · `POST /v1/calls/{id}/monitor` · `POST /v1/calls/{id}/whisper` · `POST /v1/calls/{id}/barge` · `POST /v1/calls/{id}/takeover` · `POST /v1/calls/{id}/disposition` · `POST /v1/calls/{id}/mask:open` · `POST /v1/calls/{id}/mask:close` · `POST /v1/calls/{id}/treatment` · `POST /v1/webrtc/tokens` · `GET /v1/calls/{id}/quality` · `GET /healthz` · `GET /readyz` |
| Data stored | `call`, `call_leg`, `call_event` (append-only transition log), `cdr`, `hold_window`, `mask_window` (mirrored to `svc-audit`), `disposition`. Postgres with RLS; `call_event` time-partitioned |
| Events emitted | `akili.voice.call.initiated` · `.offered` · `.answered` · `.transferred` · `.ended` · `akili.voice.leg.created` · `.answered` · `.bridged` · `.released` · `akili.voice.call.held` · `.resumed` · `akili.voice.consult.started` · `.completed` · `.cancelled` · `akili.voice.conference.started` · `.ended` · `akili.voice.monitor.started` · `akili.voice.whisper.started` · `akili.voice.barge.started` · `akili.voice.takeover.executed` · `akili.voice.dtmf.masked` · `akili.voice.disposition.captured` · `akili.voice.quality.degraded` · `akili.voice.call.reconciled` |
| Events consumed | `akili.routing.work_item.assigned` · `.rejected` · `akili.agent.state.changed` · `akili.ai.handover.requested` · `akili.ai.disclosure.delivered` · `akili.compliance.signal.detected` · `akili.voice.carrier.failed_over` |
| Failure modes | F3, F4, F5, F6, F11 (as consumer), F16 |
| Scaling | Stateless pods; horizontal on control-request rate and events/s. Authoritative state in Postgres, in-flight projection in Valkey. Per-call serialisation via short-lease locks |
| Scaling limits | Control plane: ~2,000 call-control ops/s per pod. Practical cell ceiling is set by the media plane, not the control plane: ~300 concurrent SIP legs per LiveKit SIP pod with transcoding (900 without), and a media-worker CPU ceiling of roughly 1,400–2,200 concurrent transcoded leg-pairs per OVH RISE-L class box. Postgres write rate on `call_event` is the next constraint at roughly 25,000 concurrent calls per cell |
| SLO | 99.99% availability; call setup p95 < 800 ms; **TTFAB p50 < 800 ms, p95 < 1,500 ms**; PDD p95 < 2 s; call failure rate < 0.5% |

### 6.13.2 `svc-telephony`

| Aspect | Detail |
|---|---|
| Purpose | Carrier Abstraction Layer: number inventory, carrier adapters, least-cost and quality-based routing, CDR rating and reconciliation, fraud controls, per-country regulatory document tracking |
| Language | TypeScript (NestJS) |
| Inputs | Carrier rate cards and CDR feeds; carrier APIs and SIP trunk telemetry; probe results; `svc-billing` budget state; `svc-compliance` jurisdiction and suppression lists; `svc-config` tenant route policy; route-selection requests from `gw-voice` and DID-resolution requests from Kamailio |
| Outputs | Ordered route lists; DID→tenant resolutions; rated CDRs; fraud verdicts; regulatory checklists and document states; carrier health and cost telemetry |
| Dependencies | Carrier adapters (Africa's Talking, local SIP ZA, wholesale SIP, Twilio, Amazon Chime SDK Voice Connector, Telnyx), Postgres, NATS, NATS KV (edge cache), Valkey (velocity counters), `svc-billing`, `svc-compliance`, `svc-audit` |
| Key APIs | `GET /v1/routes:select` · `POST /v1/routes:report` (attempt outcome) · `GET /v1/numbers` · `POST /v1/numbers:search` · `POST /v1/numbers:provision` · `GET /v1/numbers/{e164}` · `POST /v1/numbers/{e164}:assign` · `DELETE /v1/numbers/{e164}` · `GET /v1/numbers:resolve` (DID→tenant, edge-cached) · `GET /v1/carriers` · `GET /v1/carriers/{id}/health` · `POST /v1/carriers/{id}:drain` · `POST /v1/carriers/{id}:restore` · `GET /v1/rate-cards/{carrierId}` · `GET /v1/cdrs` · `POST /v1/cdrs:reconcile` · `GET /v1/regulatory/requirements/{country}` · `POST /v1/regulatory/documents` · `GET /v1/regulatory/documents/{id}` · `GET /v1/fraud/rules` · `POST /v1/fraud/rules` · `GET /v1/spend/caps` · `PUT /v1/spend/caps` · `GET /healthz` · `GET /readyz` |
| Data stored | `carrier`, `trunk`, `rate_card` (versioned, effective-dated), `route_policy`, `number`, `number_order`, `regulatory_document` (evidence encrypted, in-cell), `cdr`, `cdr_reconciliation`, `carrier_health_window`, `fraud_rule`, `velocity_counter` (Valkey), `spend_cap` |
| Events emitted | `akili.voice.carrier.failed_over` · `akili.voice.carrier.drained` · `akili.voice.route.selected` (sampled) · `akili.voice.fraud.blocked` · `akili.voice.number.provisioned` · `akili.voice.number.suspended` · `akili.voice.regulatory.document_expiring` · `akili.billing.usage.metered` · `akili.voice.cdr.reconciled` |
| Events consumed | `akili.voice.call.ended` (rating) · `akili.billing.usage.metered` (budget state) · `akili.compliance.signal.detected` · `akili.config.setting.published` |
| Failure modes | F1, F2, F14, F19 |
| Scaling | Stateless; route selection is a cached, in-memory scoring pass (target p95 < 15 ms) over a rate-card and health snapshot refreshed every 15 s. Velocity counters in Valkey. CDR rating is a batch worker |
| Scaling limits | Route selection: ~5,000 selections/s per pod. Rate-card size (millions of prefixes across carriers) is the memory constraint — prefix tries are shared per pod and refreshed atomically. CDR rating throughput is the real ceiling and is horizontally partitioned by `tenant_id` |
| SLO | 99.99% availability (inbound DID resolution is on the critical path); route selection p95 < 15 ms; **zero unmetered voice minutes**; carrier CDR variance < 0.5% |

### 6.13.3 `svc-recording`

| Aspect | Detail |
|---|---|
| Purpose | Recording pipeline: capture orchestration, dual/multi-channel assembly, DTMF masking windows, PCI/PII redaction, encryption, retention enforcement, playback authorisation |
| Language | TypeScript (control) + Python (audio processing) |
| Inputs | Per-leg PCM from media-workers; mask-window commands from `gw-voice`; redaction spans from `svc-guardrail`; retention matrix from `svc-compliance`; playback requests from `web-agent`/`web-supervisor`/`svc-qa` |
| Outputs | Encrypted recording objects in R2 (or per-jurisdiction S3-compatible storage); signed short-lived playback URLs; masking-window audit records; redaction manifests |
| Dependencies | media-worker fleet, R2/S3, OpenBao (keys), `svc-guardrail`, `svc-compliance`, `svc-audit`, `svc-transcript`, Postgres, NATS |
| Key APIs | `GET /v1/recordings` · `GET /v1/recordings/{id}` · `POST /v1/recordings/{id}/playback-url` · `GET /v1/recordings/{id}/channels` · `POST /v1/recordings/{id}/redactions` · `GET /v1/recordings/{id}/mask-windows` · `POST /v1/recordings/{id}:export` · `DELETE /v1/recordings/{id}` · `POST /v1/recordings/{id}:legal-hold` · `DELETE /v1/recordings/{id}:legal-hold` · `POST /v1/retention:enforce` · `GET /healthz` · `GET /readyz` |
| Data stored | `recording`, `recording_channel`, `mask_window`, `redaction_span`, `playback_grant` (audited), `retention_assignment`, `legal_hold`. Audio objects in R2 with object-lock |
| Events emitted | `akili.voice.recording.started` · `.paused` · `.resumed` · `.available` · `.deleted` · `akili.voice.dtmf.masked` · `akili.compliance.retention.enforced` · `akili.voice.recording.redacted` |
| Events consumed | `akili.voice.call.ended` · `akili.voice.leg.released` · `akili.ai.guardrail.triggered` · `akili.compliance.retention.enforced` |
| Failure modes | F6, F12 |
| Scaling | Audio processing is embarrassingly parallel per leg; workers scale on tap throughput. Encode-once discipline means CPU is roughly linear in concurrent legs |
| Scaling limits | Object-store write throughput and local buffer capacity (sized for 90 minutes of full-load buffering per media-worker). Redaction re-processing of an archive is a batch job with an explicit rate limit so it cannot starve live capture |
| SLO | 99.9% availability; available for playback < 60 s after call end; **100% redaction coverage on masked windows; zero unredacted PAN persisted** |

### 6.13.4 `svc-transcript`

| Aspect | Detail |
|---|---|
| Purpose | Streaming and batch transcript assembly, diarisation, segment indexing, language tagging, redaction propagation |
| Language | Python (FastAPI, Pydantic v2) |
| Inputs | Streaming STT results from `svc-speech`; recording channel objects for batch; mask-window ranges; redaction spans from `svc-guardrail`; leg→speaker mapping from `gw-voice` |
| Outputs | Transcript segments (Postgres, time-partitioned) and their ClickHouse projection; live transcript stream to `svc-realtime`; redacted text to `svc-rag`, `svc-qa`, `svc-analytics`, `svc-agent-assist` |
| Dependencies | `svc-speech`, `svc-recording`, `svc-guardrail`, `svc-language`, Postgres, ClickHouse, NATS, R2 |
| Key APIs | `GET /v1/transcripts/{id}` · `GET /v1/transcripts/{id}/segments` · `GET /v1/transcripts/{id}/stream` (SSE/WS) · `POST /v1/transcripts:assemble` · `POST /v1/transcripts/{id}/redactions:propagate` · `GET /v1/transcripts:search` · `POST /v1/transcripts/{id}:reprocess` · `GET /healthz` · `GET /readyz` |
| Data stored | `transcript`, `transcript_segment` (`pg_partman` time-partitioned per Part 0), `speaker_map`, `redaction_span`, `assembly_job` |
| Events emitted | `akili.speech.transcript.partial` (high-volume, not persisted to JetStream long-term) · `akili.speech.transcript.finalised` · `akili.speech.diarisation.completed` · `akili.speech.language.switched` · `akili.speech.transcript.redacted` |
| Events consumed | `akili.voice.recording.available` · `akili.voice.call.ended` · `akili.ai.guardrail.triggered` · `akili.voice.dtmf.masked` |
| Failure modes | F13; degradation of upstream F7 |
| Scaling | Streaming path is per-session and scales with concurrent AI/assisted calls; batch path is a queue-driven worker pool scaling on backlog |
| Scaling limits | Postgres write throughput on `transcript_segment` at high concurrency — mitigated by partitioning and by batching segment writes at 500 ms granularity rather than per partial. Full-population batch transcription is bounded by vendor rate limits and by cost policy, not by our compute |
| SLO | Inherits `svc-speech` partial latency (p95 < 300 ms); batch transcript available < 5 min after call end; segment loss zero |

### 6.13.5 `svc-speech` (voice path only)

| Aspect | Detail |
|---|---|
| Purpose | Speech Router on the realtime path: STT and TTS provider selection by language/dialect/accent/confidence/jurisdiction/cost, mid-call switching, confidence-based re-transcription, self-hosted model serving for languages nobody sells, synthetic-audio marking |
| Language | Python (FastAPI); self-hosted models served in-cell |
| Inputs | PCM audio frames from the AI worker and media-worker; text to synthesise; language and tier from `svc-language`; jurisdiction policy from `svc-compliance`; capability matrix from `svc-aiops`; provider health telemetry |
| Outputs | Streaming STT partials and finals with per-segment confidence and language; streaming TTS audio chunks with the machine-readable synthetic marking; provider-decision records |
| Dependencies | Azure AI Speech (`en-NG`/`en-KE`/`en-ZA`/`en-GH`, `sw-KE`/`sw-TZ`, `zu-ZA`, `am-ET`, `so-SO`, `af-ZA`), Google STT v2/Chirp family (indigenous-language breadth), AssemblyAI (cheapest generic streaming), Speechmatics, Deepgram (Afrikaans and non-African traffic), AWS Polly (`en-ZA` Ayanda Generative), ElevenLabs (Flash v2.5 for latency), self-hosted fine-tuned Whisper / MMS / W2v-BERT for STT and MMS-TTS / XTTS-v2 / Piper for TTS, `svc-language`, `svc-aiops`, NATS, Valkey (phrase-bank and TTS cache), GPU nodes in-cell |
| Key APIs | `POST /v1/stt/sessions` · `DELETE /v1/stt/sessions/{id}` · `POST /v1/stt/sessions/{id}:switch-language` · `POST /v1/stt:retranscribe` · `POST /v1/tts:synthesize` · `POST /v1/tts:stream` · `GET /v1/tts/phrase-bank` · `POST /v1/tts/phrase-bank:render` · `GET /v1/capabilities` · `POST /v1/route:select` · `GET /v1/marking:verify` · `GET /healthz` · `GET /readyz` |
| Data stored | `provider_capability` (refreshed by probe), `provider_health_window`, `routing_decision` (sampled, for audit and cost attribution), `phrase_bank_asset` (rendered audio in R2), `tts_cache` (Valkey + R2), `model_registry` for self-hosted models. **No customer audio is persisted by `svc-speech`** — persistence belongs to `svc-recording` |
| Events emitted | `akili.speech.provider.selected` (sampled) · `akili.speech.provider.failed_over` · `akili.speech.language.switched` · `akili.speech.language.unsupported` · `akili.speech.confidence.below_threshold` · `akili.speech.retranscription.performed` · `akili.speech.marking.applied` |
| Events consumed | `akili.config.setting.published` · `akili.compliance.signal.detected` · `akili.ai.session.started` · `akili.ai.session.ended` |
| Failure modes | F7, F8, F10 |
| Scaling | Streaming sessions are 1:1 with active AI legs and scale horizontally; TTS is cache-first (phrase bank, repeated prompts, announcements); self-hosted STT/TTS is GPU-bound and scales in fixed increments per model per cell |
| Scaling limits | Vendor concurrency quotas per region are the binding constraint on commercial providers and must be contracted ahead of campaign peaks. Self-hosted tier is GPU-count-bound with a hard admission-control queue: exceeding it sheds to commercial providers or degrades to human (F10) rather than queueing audio, because queued realtime audio is worthless |
| SLO | 99.95% availability; **STT partial p95 < 300 ms; TTS TTFB p95 < 250 ms**; WER within 15% of the declared per-language baseline |

---

## 6.14 MVP / V1 / V2 / Enterprise split

MVP proves the wedge (D1 + D2 on one channel). V1 makes it sellable to a bank or a BPO. V2 adds scale and workforce surface. Enterprise is the compliance and dedicated-cell SKU.

### 6.14.1 Carrier abstraction and telephony

| Capability | MVP | V1 | V2 | Enterprise |
|---|---|---|---|---|
| Carrier adapter framework | ✅ | | | |
| Africa's Talking adapter (KE, UG, NG) | ✅ | | | |
| Twilio adapter (fallback, ZA POP pinning) | ✅ | | | |
| Amazon Chime SDK Voice Connector (NG inbound $0.003/min) | | ✅ | | |
| Local SIP interconnect ZA | | ✅ | | |
| Wholesale SIP adapter (EG, GH, ET, ZW, francophone WA) | | ✅ | | |
| Telnyx adapter (number diversification) | | | ✅ | |
| Least-cost routing (rate cards, increments, MNP/HLR lookup) | ✅ (rate + increment) | ✅ (full, with MNP) | | |
| Quality-based routing (ASR/ACD/PDD/MOS scoring) | Monitoring only | ✅ Enforcing | | |
| Automatic carrier failover, bounded | ✅ | | | |
| Carrier drain/restore, synthetic probes | | ✅ | | |
| Number inventory with lifecycle | ✅ | | | |
| Regulatory document tracking (NG/KE/ZA checklists, expiry) | Manual checklist | ✅ Workflow + evidence store | ✅ All countries served | |
| Toll-fraud: dial-plan allowlists, prefix blocks, velocity limits | ✅ | | | |
| Per-tenant spend caps (hard stop) | ✅ | | | |
| Destination-mix anomaly detection, Wangiri suppression, traffic-pumping detection | | ✅ | | |
| CDR reconciliation against carrier feeds | | ✅ | | |
| Tenant-selectable route policy (`cheapest`/`balanced`/`quality_first`/allowlist) | | ✅ | | |
| BYO-carrier (tenant's own interconnect and rate card) | | | | ✅ |

### 6.14.2 SIP edge and media plane

| Capability | MVP | V1 | V2 | Enterprise |
|---|---|---|---|---|
| Kamailio SBC: TLS, ACL, topology hiding, rate limiting, dial-plan | ✅ | | | |
| LiveKit SIP media bridge, anchored media | ✅ | | | |
| Opus preferred / G.711 A-law fallback, encode-once discipline | ✅ | | | |
| Dual Kamailio VIPs + carrier secondary signalling target | | ✅ | | |
| Kamailio SIP registrar for physical handsets | | | ✅ | |
| Multi-AZ SFU within a cell (`za-1`) | | ✅ | | |
| Direct media (non-anchored) for internal agent-to-agent | | | | ✅ |
| Carrier-side REFER for external cold transfer | | | ✅ | |
| Cell media plane: `eu-1` | ✅ | | | |
| Cell media plane: `za-1` | | ✅ | | |
| Media-and-inference satellites: `ng-1`, `ke-1` | | ✅ (pulled forward, §6.3.6) | | |
| Cell media plane: `eg-1` | | | ✅ | |
| Single-jurisdiction cells (`xx-1`: RW/ZM/ET) | | | | ✅ |

### 6.14.3 Call control (`gw-voice`)

| Capability | MVP | V1 | V2 | Enterprise |
|---|---|---|---|---|
| Inbound/outbound PSTN, call + leg state machines, CDR | ✅ | | | |
| Agent softphone (WebRTC) with hold, mute, DTMF | ✅ | | | |
| Blind transfer, transfer to queue | ✅ | | | |
| Warm/consult transfer, consult-to-conference | | ✅ | | |
| Conference (≤8 legs), per-leg audio policy | | ✅ | | |
| Park with reclaim timer | | ✅ | | |
| Monitor / whisper / barge | | ✅ | | |
| Takeover | | | ✅ | |
| Disposition capture with configurable trees, wrap enforcement | ✅ | | | |
| AI-proposed disposition and summary | | ✅ | | |
| Click-to-dial, local-presence CLI selection | ✅ | | | |
| Preview and progressive dialling | | ✅ | | |
| Predictive dialling with abandonment governor | | | ✅ | |
| Answering-machine detection | | | ✅ | |
| Multi-leg conference bridge with named participants and dial-out | | | | ✅ |

### 6.14.4 AI voice

| Capability | MVP | V1 | V2 | Enterprise |
|---|---|---|---|---|
| Cascaded STT→LLM→TTS realtime loop | ✅ | | | |
| Frame VAD + silence-based EOT | ✅ | | | |
| Semantic end-of-turn detection | | ✅ | | |
| Barge-in with context truncation to played-out audio | ✅ | | | |
| Backchannel classification (non-interrupting) | | ✅ | | |
| Deliberate response-delay floor (300 ms) and interruption-sensitivity config | ✅ | | | |
| Filler-while-thinking, tool-latency masking phrases | | ✅ | | |
| Agent-emitted backchanneling | | | ✅ | |
| Streaming TTS boundary-aware chunking | ✅ | | | |
| AI disclosure primitive + immutable ledger | ✅ | | | |
| Synthetic-audio marking + verification endpoint | ✅ | | | |
| Native speech-to-speech (gated by §6.5.2, with parallel cheap STT for the record) | | | ✅ | |
| Per-country published TTFAB dashboard | | ✅ | | |
| Whisper/coach for AI agents (supervisor injecting guidance mid-AI-call) | | | | ✅ |

### 6.14.5 Speech routing

| Capability | MVP | V1 | V2 | Enterprise |
|---|---|---|---|---|
| Multi-vendor STT routing by language (Azure accented English, Google indigenous, AssemblyAI generic) | ✅ | | | |
| Multi-vendor TTS routing (Polly `en-ZA` Ayanda, ElevenLabs Flash, Google `af-ZA`) | ✅ | | | |
| Language tier registry enforcement (T1–T4), T4 phrase-bank routing | ✅ | | | |
| Provider health failover | ✅ | | | |
| Mid-call language switching with dual-stream cutover | | ✅ | | |
| Confidence-based re-transcription (second provider) | | ✅ | | |
| Self-hosted STT tier (fine-tuned Whisper: Yoruba, Hausa, Igbo) | | ✅ | | |
| Self-hosted TTS tier (MMS-TTS / XTTS-v2 / Piper: Swahili, Zulu, Amharic, Somali) | | | ✅ | |
| Quarterly automated capability probe driving the matrix | | ✅ | | |
| Tenant-specific fine-tuned acoustic model on their own consented audio | | | | ✅ |

### 6.14.6 WebRTC website calling

| Capability | MVP | V1 | V2 | Enterprise |
|---|---|---|---|---|
| Widget voice call, token minting, LiveKit SFU, Cloudflare TURN | ✅ | | | |
| Capability pre-flight and permission primer | ✅ | | | |
| Queue treatment in-room (announcements, MOH, position, EWT) | ✅ | | | |
| Degradation ladder to step 6 (ICE restart) | ✅ | | | |
| Session resume (steps 7–9), callback with position preserved | | ✅ | | |
| Chat-continuation channel switch with transcript preserved | | ✅ | | |
| Real-device compatibility suite (iOS Safari, low-end Android, in-app webview) | ✅ | | | |
| Live captions in the widget | | | ✅ | |
| Video and screen share | | | | ✅ |
| Widget SDK for native mobile apps | | | ✅ | |

### 6.14.7 Recording, transcription and PCI

| Capability | MVP | V1 | V2 | Enterprise |
|---|---|---|---|---|
| Dual/multi-channel recording, encrypted, R2, retention matrix | ✅ | | | |
| Playback authorisation with audited signed URLs | ✅ | | | |
| Streaming transcription on AI-led calls | ✅ | | | |
| Batch transcript of record with diarisation | ✅ | | | |
| PAN/CVV detection and pre-persistence redaction on every derived artefact | ✅ | | | |
| **DTMF masking with comfort tones + channel separation** | | ✅ | | |
| Event-driven automatic pause/resume with tamper-evident log | | ✅ | | |
| Hourly synthetic masking verification per route | | ✅ | | |
| Retro-redaction propagation across the artefact graph | | ✅ | | |
| SAQ A evidence pack (control mapping, logs, attestations) | | | ✅ | ✅ |
| Screen recording (Tauri desktop) | | | ✅ | |
| Tenant-managed encryption keys (BYOK) | | | | ✅ |
| Recording-mandatory failure semantics (refuse call rather than record-not) | | ✅ | | |

### 6.14.8 Voice analytics and queue treatment

| Capability | MVP | V1 | V2 | Enterprise |
|---|---|---|---|---|
| Talk/listen ratio, silence, crosstalk, hold/transfer behaviour | ✅ | | | |
| Text sentiment and trajectory | ✅ | | | |
| Keyword/phrase spotting with severity | | ✅ | | |
| Script adherence with element ordering | | ✅ | | |
| Acoustic emotion classifier | | | ✅ | |
| Announcements, MOH, position, EWT | ✅ | | | |
| Callback offer | ✅ | | | |
| Virtual queue with position retention | | ✅ | | |
| Priority preemption of unanswered offers; compliance preemption | | ✅ | | |
| After-hours and holiday treatment, emergency override | ✅ | | | |
| Voicemail with transcription and auto-ticket | | ✅ | | |
| Custom treatment programme builder in `web-admin` | | | ✅ | |

---

## 6.15 How this module is tested

Voice defects are invisible in unit tests and catastrophic in production. The suite below is part of the Definition of Done for every sprint that touches this part, and it runs against real media, not mocks.

### 6.15.1 Latency testing methodology

| Test | Method | Gate |
|---|---|---|
| TTFAB measurement harness | A synthetic caller plays a prompt from a fixture corpus with a known, sample-accurate speech-offset marker, then measures the wall-clock delta to the first non-silent outbound RTP payload. Measured on the wire, at the far end of the carrier leg, not inside our own process — anything else measures the wrong thing | p50 < 800 ms, p95 < 1,500 ms per language per cell |
| Per-stage attribution | Every stage emits an OTel span with a shared `correlationid`: ingress, EOT, STT final, guardrail, LLM first token, TTS TTFB, egress. Regression triage starts from the span waterfall, never from a guess | No single stage may exceed its §6.5.6 p95 allocation by more than 20% |
| Per-country continuous probing | Synthetic calls from real mobile networks in Lagos, Nairobi, Johannesburg and Cairo (device farm plus SIM-based probes) every 15 minutes per entry point | Published per-country TTFAB dashboard; SLO burn alerts |
| Cross-region penalty measurement | The same harness with inference deliberately pinned out-of-region, run monthly | Documents and re-proves the in-region argument in D5 rather than asserting it |
| Deliberate-delay floor verification | Assert no first-audio emission earlier than 280 ms | Being too fast is a test failure, not a win |
| Tool-latency masking | Inject synthetic tool latency at 400 ms / 1 s / 3 s / 8 s and assert the correct filler/progress/apology phrase fires at the right moment with no dead air | Zero dead-air windows > 1.2 s |

### 6.15.2 Load testing concurrent calls

| Dimension | Target at V1 | Method |
|---|---|---|
| Concurrent PSTN calls per cell | 5,000 | SIPp scenario fleet against a staging Kamailio + LiveKit SIP, with real G.711 A-law media playback (not silence — silent media hides transcoding and jitter-buffer cost entirely) |
| Concurrent WebRTC sessions per cell | 5,000 | Headless Chrome fleet publishing real Opus from fixture audio, plus a synthetic LiveKit client harness for higher counts |
| Concurrent AI legs per cell | 1,000 | Full pipeline with real STT/TTS against vendor sandboxes and the self-hosted tier; asserts vendor concurrency quotas are contracted, not discovered in production |
| Call setup rate | 200 CPS sustained, 500 CPS burst for 30 s | SIPp ramp; asserts Kamailio rate limits engage cleanly rather than collapsing |
| Campaign ramp | 0 → 2,000 concurrent in 60 s | Asserts pacing governor, carrier concurrency headroom and 503 handling |
| Soak | 8 hours at 70% of target | Catches media-worker memory growth, jitter-buffer drift, file-handle and socket leaks, and Postgres partition pressure — none of which appear in a 10-minute run |
| Breaking-point characterisation | Ramp to failure, deliberately | Records the actual ceiling and the first component to fail, which is the number that goes in the capacity model. A ceiling we have not measured is a ceiling we do not have |

### 6.15.3 SIPp and synthetic call generation

| Scenario class | Coverage |
|---|---|
| Basic call flows | INVITE/200/ACK/BYE, re-INVITE, hold/resume, CANCEL races, 486/480/503/408 handling, session timers, PRACK/100rel |
| Carrier idiosyncrasy replay | Recorded (anonymised) SIP traces from each production carrier replayed as SIPp scenarios, including their specific header quirks, early-media behaviour and DTMF mode. **Every new carrier onboarding adds a scenario to the permanent suite** — this is how carrier-specific regressions stop recurring |
| DTMF matrix | RFC 4733, SIP INFO and inband, each at 4 digit-durations and 3 inter-digit gaps, asserted end-to-end including masking |
| Failover | Route 1 returns 503 mid-ramp; assert failover within bound and no duplicate call records |
| Fraud | IRSF destination bursts, Wangiri inbound patterns, registration floods; assert edge blocks and zero downstream cost |
| Malformed and hostile | Fuzzed SIP (oversized headers, malformed SDP, header injection, CSeq attacks) as part of the security suite; assert no crash, no leak, no unauthenticated call |
| Reconciliation | Kill a LiveKit SIP pod mid-call and assert the sweeper heals state and seals the CDR correctly |

### 6.15.4 Audio quality

| Test | Method | Gate |
|---|---|---|
| Objective quality | POLQA (ITU-T P.863) where a licence is available, PESQ and ViSQOL as the routinely-run open proxies, on a fixture corpus through each codec path and each carrier route | MOS-LQO ≥ 4.0 on Opus end-to-end; ≥ 3.6 on G.711 with a carrier leg; regression gate at −0.15 versus the previous release |
| Impairment matrix | Network emulation across 0/1/3/5/10/15% loss, 20/60/120/300 ms jitter, 100/300/600 ms RTT, and burst-loss patterns modelled on real African mobile traces | Intelligibility maintained (WER delta < 15%) to 5% loss; graceful degradation, never collapse, beyond |
| Echo and double-talk | Loopback rigs with speakerphone-style coupling; asserts our own playout is not transcribed back as customer speech (the most common cause of a bot arguing with itself) | Zero self-transcription events |
| Level and normalisation | MOH, announcements, comfort tones and TTS asserted within ±2 dB of the −18 dBFS target | Fail on any asset out of band |
| Codec path integrity | Assert exactly one decode and one encode per direction; a second transcode is a build failure | Automated span assertion |

### 6.15.5 Barge-in and turn-taking regression

| Test | Fixture | Gate |
|---|---|---|
| True interruption | Corpus of recordings where the caller interrupts at 0.3 s, 1 s and 3 s into agent speech, across 6 languages and 4 accents | Playout stops within 200 ms of confirmed speech; context truncated to played-out audio; no resumed sentence |
| Backchannel non-interruption | Per-language backchannel corpus ("mm-hm", "yeah", "sawa", "eish", "ehen") over agent speech | Zero playout stops |
| Cough, noise and crosstalk | Market noise, generator hum, traffic, another speaker in the room, radio | False-positive barge rate < 2% |
| EOT accuracy | Labelled corpus of complete versus incomplete turns, including mid-number and mid-list pauses and code-switched utterances | Premature-cut rate < 1.5%; median EOT latency within the configured band |
| Context desynchronisation | Assert the LLM context after a barge-in contains only what was played out, byte-verified | Zero mismatches — this is a hard gate, because a desynchronised context is invisible in production until a customer complains |
| Post-deploy comparison | Crosstalk rate, barge-in false-positive rate and handover rate compared against the pre-deploy 24-hour production baseline | Automatic rollback on a >50% adverse shift (F20) |

### 6.15.6 Multilingual voice testing

| Test | Coverage |
|---|---|
| Per-language golden corpus | Held-out, consented audio per supported language and accent, with reference transcripts, stored in `evals/`. WER is measured per release per provider and compared against the declared baseline (SLO: within 15%) |
| Accent-specific suites | `en-NG`, `en-KE`, `en-ZA`, `en-GH` treated as first-class test targets, not as English. This is where a competitor using Deepgram or AssemblyAI alone fails, and it must be a measured advantage rather than a claim |
| Code-switching | Utterances that switch language mid-sentence; asserts detection, dual-stream cutover and per-segment language tagging |
| T4 enforcement | A T4-language call must produce zero AI resolution attempts, a phrase-bank acknowledgement in that language, and a work item with `required_language` set. Any generated speech in a T4 language is a test failure |
| TTS quality | Human MOS panels per language per voice at each release (small panels, 12–15 listeners, native speakers), plus automated pronunciation checks on numbers, currencies, dates and named entities |
| Self-hosted model gating | A self-hosted model may not be promoted until it beats the commercial alternative (or, where none exists, clears an absolute WER/MOS floor) on the golden corpus, with `svc-aiops` recording the promotion gate |
| Phrase-bank completeness | Every language with any traffic must have a complete recorded phrase bank for greeting, hold, apology, handover and T4 acknowledgement. A missing phrase is a release blocker, because it is the fallback that F7–F9 depend on |

### 6.15.7 Chaos tests

Run continuously in staging and on a monthly schedule in production during a declared window, with automatic abort on customer-visible impact.

| Experiment | Hypothesis being tested | Success criterion |
|---|---|---|
| Kill a Kamailio node during a 200 CPS ramp | Established media unaffected; new calls shift within one probe interval | Zero dropped established calls; new-call failure window < 3 s |
| Kill a LiveKit SIP pod with 300 anchored legs | Young legs re-invite; older legs re-queue with context | Zero silent drops; every affected work item re-queued with `reason: media_node_loss` |
| Kill an SFU node with 500 WebRTC sessions | Clients reconnect and re-bridge | Audible gap < 3 s at p95; zero lost conversations |
| Blackhole the primary carrier for one country | Outbound fails over to CPaaS at higher cost; inbound alerts fire within 5 min | Failover < 2 s per attempt; spend-override logged and time-boxed |
| Inject 400 ms of latency and 8% loss on the STT vendor path | Provider failover, then degrade-to-human | No AI call proceeds with unusable ASR; all affected calls reach a human |
| Return 500s from the TTS provider | Phrase-bank fallback then handover | Zero silence longer than 1.2 s |
| Exhaust `gw-llm`'s fallback chain | Scripted apology and handover with full context | Zero abandoned AI sessions; zero resolution claims |
| Make `svc-routing` unavailable | Survival treatment engages | 100% of inbound calls answered and captured as callbacks; zero rejects |
| Make `svc-compliance` unavailable | AI does not start; campaigns pause | Zero undisclosed AI conversations; zero unconsented outbound attempts |
| Fill the recording buffer | Buffering then, for recording-mandatory tenants, call refusal | Zero unrecorded calls for mandatory-recording tenants |
| Simulate a toll-fraud burst | Hourly spend cap hard-stops the tenant | Blocked within 60 s of cap breach; in-progress calls unaffected |
| Simulate a cell loss | Buddy-cell failover for non-localised tenants; honest outage for localised tenants | RTO < 60 min; zero cross-border data movement for localised tenants — verified by object-prefix audit, not by assertion |
| Clock skew and NTP drift on media hosts | Recording alignment and CDR timing survive | Channel drift < 40 ms per hour; CDR timestamps monotonic |

### 6.15.8 Event and contract testing

Every event in §6.13 has a JSON Schema in `packages/contracts/events` and a consumer contract test. The voice suite additionally asserts: event ordering per `call_id` under concurrent control operations; idempotent consumption of every event replayed twice; that no event payload contains unredacted PAN, CVV, PIN or raw DTMF digits (a scanning test over a generated corpus, run in CI); and that every state transition in §6.4.2 and §6.4.3 emits exactly one event, with an exhaustive transition-coverage report failing the build on any untested transition.
