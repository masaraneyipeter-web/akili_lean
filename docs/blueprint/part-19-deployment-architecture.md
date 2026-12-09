# PART XIX — DEPLOYMENT ARCHITECTURE

**Status:** Conforms to Part 0. Where this document and Part 0 disagree, Part 0 wins.
**Scope:** environments, cell topology, Kubernetes design, IaC, CI/CD to production, migrations, release management, secrets, production observability, HA, DR, capacity, cost governance in operations, and the runbook index. The test regime that gates every deployment is Part XVIII; the unit-cost model is Part XX.

**The organising claim.** §0.6 makes region a product feature and the cell an isolated, jurisdiction-pinned stack. That is only sellable if standing up a cell is a repeatable, documented, mostly-automated procedure rather than a heroic effort by the one person who knows how. Everything in this part is arranged around that: **the cell is the unit of deployment, the bootstrap runbook (§19.4.5) is the product feature, and no cell may depend on another cell to serve traffic.**

---

## 19.1 Environments

Six environments. Each exists for a reason that no other environment serves, and each has a data policy that is enforced technically rather than by convention (§18.14.1: production data never leaves production).

| Environment | Purpose | Data | Access | What runs | Provisioning | Cost/month | Lifecycle |
|---|---|---|---|---|---|---|---|
| **Local** | Inner loop. A developer must be able to run the services they are changing and the data tier they need, on a laptop, offline | Seeded synthetic fixture only | The developer | Docker Compose for Postgres, NATS, Valkey, ClickHouse, MinIO, Keycloak; the services under change run natively with hot reload; everything else is stubbed by `packages/testing` fakes or pointed at the development cluster | `tools/` script, one command, target < 8 minutes from clone to a running agent desktop | $0 | Ephemeral; reset freely |
| **CI ephemeral** | Test isolation. Every pipeline job gets its own data tier so tests cannot interfere | Generated per job from the seed | Pipeline only | Testcontainers per job; a shared pre-pulled image cache | GitHub Actions, self-hosted runners on spare OVH capacity | Included in CI budget (< $250) | Destroyed at job end |
| **Preview per PR** | Reviewable, clickable, and the target for API, authz-sweep and E2E-subset stages | Seeded fixture, per namespace | Team + a share link for a design or product review | Only the services affected by the PR, deployed into an ephemeral namespace in the development cluster, sharing the development data tier via per-namespace logical databases and NATS accounts | ArgoCD ApplicationSet triggered by the PR label | Marginal on existing hardware | TTL 72 h, or destroyed on PR close, whichever is first — enforced by a controller, not by intention |
| **Development** | Integration reality. Where the whole system runs together continuously and where trunk lands automatically | Seeded fixture, regenerated nightly | Whole team, write | All 37 services (those that exist), single replica, no HA, one Postgres, one ClickHouse, one NATS, one Valkey, one LiveKit, one Kamailio, no GPU | OpenTofu + ArgoCD, same charts as production with a `dev` values overlay | ~$180 (one OVH RISE-L, or a partition of the shared bootstrap box at MVP) | Long-lived; rebuilt from scratch quarterly to prove the bootstrap runbook still works |
| **Staging** | Pre-production verification, gate evidence, load, soak, chaos, migration rehearsal | Synthetic at production **shape** and volume; never production content | Team, read-write; customer demos read-only | The full stack in the production topology at reduced scale: 3 Postgres instances with real replication, 2 ClickHouse, 3 NATS, real Kamailio pair, real LiveKit, real Keycloak, real SigNoz, real Langfuse, one GPU node shared with development | Same OpenTofu modules and Helm charts as `eu-1`, `staging` overlay | ~$700–900 | Long-lived; data regenerated weekly |
| **Production** | Serving customers | Real customer data, jurisdiction-pinned | Nobody by default; break-glass only, audited (§19.8.3) | The cell topology in §19.2 | OpenTofu + ArgoCD per cell | §19.14 | Permanent |

### 19.1.1 How production-like can staging afford to be — the decision

The ideal is a full-scale replica of `eu-1` plus a replica of `za-1`, which at V1 reference scale is roughly $2,500–3,500/month of hardware doing nothing most of the time. For a bootstrapped company that is between a fifth and a third of total infrastructure spend, buying an environment whose only output is confidence.

**Decision.** Staging is **topologically identical and dimensionally reduced**, at roughly 15–20% of production capacity, plus a deliberate mechanism to obtain full-scale evidence when a gate needs it.

| Property | Staging | Rationale |
|---|---|---|
| Topology | Identical: same node roles, same operators, same replica counts for **quorum-bearing** components (3 Postgres, 3 NATS, 2 Kamailio), same networking model, same ingress, same secret flow, same charts | Topology is where the defects are. A two-node Postgres cannot exercise a quorum failover; a single Kamailio cannot exercise a VIP shift. Reducing replica counts on quorum components is the one saving we refuse |
| Scale | ~15–20%: fewer general workers, one media node instead of three, one ClickHouse shard instead of two, one GPU shared with development | Capacity behaviour is measured by extrapolation from per-unit resource profiles (§18.9.4), not by running production twice |
| Data | Production shape and volume in the tables where volume changes behaviour (`message`, `work_item`, `ai_turn`, `audit_event`, `transcript_segment` at production row counts and partition spread), thin elsewhere | Lock behaviour, index selection and partition routing depend on volume; user-table volume does not |
| Full-scale evidence | Obtained by a **burst**: for the V1 RC gate and for any Enterprise Readiness gate, staging is temporarily expanded with rented capacity (OVH Public Cloud or `af-south-1` on-demand) for 48–72 h, load and soak are run at full reference scale, and the capacity is released | Roughly $200–400 per gate event, against $2,000+/month for a permanent full replica. This is the correct trade and it is why the load harness must be able to target a scaled-out target from configuration |
| `za-1` staging | **None.** Staging exists only in `eu-1`. AWS-specific behaviour (IAM, ELB, EBS, AZ semantics) is validated in a small, permanently-running `za-1-staging` namespace inside the `za-1` cluster itself — three small instances, no media, no GPU | A second full staging cell on AWS is not affordable. The gap is that AWS-specific defects have a smaller safety net, and it is accepted and recorded |
| Satellites | A satellite staging profile runs on a single rented instance in the target region for 24 h before each satellite deployment | Satellites are small enough that a temporary real one is cheaper than a permanent fake one |

**The accepted risk, stated:** defects that appear only at full scale or only under AWS-specific behaviour will occasionally reach production. The compensations are the per-unit resource profiles from Part XVIII §18.9.4 (so scale extrapolation is arithmetic rather than guesswork), progressive delivery with automated SLO-burn rollback (§19.5.4), and the burst mechanism at gates. Reviewed at every V1 and Enterprise gate; the trigger to buy a permanent full-scale staging is a second scale-only production incident.

---

## 19.2 The cell topology in practice

### 19.2.1 `eu-1` — OVH bare metal, k3s

`eu-1` is the global default: EU-facing BPO work and non-localised African markets. It is bare metal on the OVH RISE line, two sites (Gravelines and Frankfurt) connected over OVH vRack.

```
                        Cloudflare (DNS, WAF, DDoS, R2, Realtime TURN, widget CDN)
                                            │
                          ┌─────────────────┴──────────────────┐
                          │                                     │
                 ┌────────▼─────────┐                  ┌────────▼─────────┐
                 │  GRAVELINES (A)   │◄── vRack ~7ms ──►│  FRANKFURT (B)   │
                 │  primary site     │   private L2      │  secondary site  │
                 ├───────────────────┤                  ├──────────────────┤
                 │ 3× cp   (k3s srv) │                  │ (no cp — quorum  │
                 │ 4× gen  (workers) │                  │  stays in A)     │
                 │ 3× data (PG/CH/   │                  │ 1× gen           │
                 │         NATS)     │                  │ 1× data (PG async│
                 │ 3× media (host    │                  │         replica) │
                 │         network)  │                  │ 1× media         │
                 │ 1× gpu  (speech)  │                  │ 1× sbc           │
                 │ 2× sbc  (Kamailio │                  │                  │
                 │         + VIP)    │                  │                  │
                 └───────────────────┘                  └──────────────────┘
                          │                                     │
                    carrier SIP trunks (dual-homed, per country)
```

| Node role | Count (V1) | Spec class | Runs | Notes |
|---|---|---|---|---|
| Control plane | 3 | 8c/16t, 32 GB, NVMe | k3s servers with embedded etcd, ArgoCD, cert-manager, External Secrets, KEDA, the operators' controllers | All three in Gravelines. A cross-site etcd quorum over a 7 ms link is a reliability downgrade, not an upgrade: it converts a site-link blip into a control-plane outage. Site B therefore has no control-plane member and, if site A is lost, site B is not self-governing — this is a deliberate simplification and the recovery path is the DR restore (§19.11), not an automatic promotion |
| General worker | 5 (4+1) | RISE-L: 16c/32t, 128 GB | All stateless TypeScript and Python services, `api-gateway` (Envoy), `svc-realtime`, web app static origins, batch and cron | N+1: one spare paid for, because OVH provisioning is not instant (§19.12.3) |
| Data | 4 (3+1) | 16c/32t, 256 GB, 2× NVMe | CloudNativePG (3 instances), ClickHouse (2 nodes), NATS JetStream (3, R3 streams), Valkey (primary + replica), Keycloak's and Temporal's Postgres, SigNoz's ClickHouse | Local NVMe only. No distributed block storage under a database — see §19.3.6 |
| Media | 4 (3+1) | 16c/32t, 128 GB, low-latency tuned | LiveKit SFU, LiveKit SIP, media workers, LiveKit Agents (AI legs), recording capture with local buffer | `hostNetwork`, dedicated node pool, tainted. CPU governor set to performance; no CPU limits |
| SBC | 3 | 8c/16t, 32 GB | Kamailio (signalling, registrar, TLS, fraud controls) | Dual VIP via OVH failover IPs, two per site. Signalling survives a node loss; anchored media does not (§19.10.1) |
| GPU | 1 (2 at V2) | 1× L4-class 24 GB | Self-hosted STT/TTS (`svc-speech` model tier): fine-tuned Whisper-large-v3, MMS, W2v-BERT, MMS-TTS/XTTS-v2/Piper | Cannot be burst (§19.12.4). Fallback when saturated is the commercial provider tier, which the Speech Router already supports — a useful property of D2's design |

Total `eu-1` at V1: 20 physical machines, roughly $3,100–3,900/month at published OVH RISE pricing plus the GPU box. At MVP it is three machines (§19.14).

**Workload placement rules.** Media never shares a node with a database (jitter). ClickHouse never shares a node with Postgres (page-cache competition, and ClickHouse merges will starve OLTP). `svc-guardrail` and `svc-audit` — the two fail-closed services — are spread across all general workers with anti-affinity and a PDB of one, because their unavailability blocks traffic by design. `job-ingest` runs on general workers but is the first workload evicted under pressure, since its SLO tolerates a queue. GPU workloads are tainted so nothing else lands there.

### 19.2.2 `za-1` — AWS `af-south-1`

`za-1` serves South Africa (POPIA) and SADC, and accepts the roughly +15% `af-south-1` premium over `eu-west-1` plus its reduced service availability. §0.3 binds us to k3s everywhere, so `za-1` is **self-managed k3s on EC2**, not EKS — one substrate, one set of charts, one operational model.

```
                     Cloudflare ──► NLB (TLS passthrough to Envoy)
                                        │
        ┌───────────────────────────────┼───────────────────────────────┐
        │ afs1-az1                      │ afs1-az2                      │ afs1-az3
        │ 1× cp                         │ 1× cp                         │ 1× cp
        │ 2× gen (m-class)              │ 2× gen                        │ 1× gen
        │ 1× data (r-class, gp3/io2)    │ 1× data                       │ 1× data
        │ 1× media (c-class, EIP)       │ 1× media                      │ —
        │ 1× sbc                        │ 1× sbc                        │ —
        └───────────────────────────────┴───────────────────────────────┘
                    │                                    │
        S3 af-south-1 (recordings, residency-pinned)   carrier SIP (local interconnect)
                    │
        Teraco JB1 edge site (optional, Enterprise): Kamailio + media only, no data
```

| Difference from bare metal | Consequence | Our handling |
|---|---|---|
| Real AZs with 1–2 ms inter-AZ latency | Synchronous Postgres replication across AZs is viable | Postgres runs one synchronous standby in a second AZ: **RPO 0 for AZ loss in `za-1`**, which `eu-1` cannot match across sites |
| Network load balancer available | No need for VIP management on the API path | NLB with TLS passthrough to Envoy; media still needs EIPs and direct addressing, because an NLB in front of RTP is neither useful nor cheap |
| EBS: volumes detach and reattach | A stateful pod can move nodes without data movement | Still not relied on for Postgres — replication is the HA mechanism in both cells so that one runbook covers both. EBS is used for ClickHouse (io2 for the hot partition, gp3 for the rest), where rebuild-from-events makes volume-level recovery acceptable |
| Snapshots, IAM roles for service accounts, KMS | Cheaper backups, cleaner secret access | pgBackRest still writes to R2 as the primary repository so that backup tooling and restore runbooks are identical across cells; S3 `af-south-1` is the secondary repository and satisfies the residency requirement for recordings |
| Instance provisioning in minutes | Real burst capacity | `za-1` is the burst target for `eu-1` overflow **only for stateless, non-residency-bound workloads** — never for POPIA-scoped data, never for media serving European callers |
| Reduced service availability in `af-south-1` | Some managed AI services and some instance families are absent | Irrelevant by design: we self-host the stack, and `gw-llm` handles provider availability as a routing concern. This is an under-appreciated benefit of ADR-001 |
| Cost | Roughly 2.2–2.8× `eu-1` for equivalent compute | `za-1` is deliberately smaller and is justified by residency revenue, not by capacity |

**The Johannesburg question, resolved.** §0.6 describes `za-1` as "AWS `af-south-1` (Cape Town) + Johannesburg AZ". `af-south-1`'s three availability zones are all in the Cape Town region; there is no Johannesburg AZ inside it and no announced Local Zone. Johannesburg matters nonetheless — it is where the carrier interconnect and the majority of South African enterprise traffic physically is. **Resolution:** `za-1` is a three-AZ Cape Town cell, and Johannesburg is an optional **edge site** (Kamailio SBC plus LiveKit media in a Teraco JB1-class facility, connected over a private circuit), carrying signalling and media only, persisting nothing. It is a satellite of `za-1` in every architectural sense, sold as part of the Enterprise voice topology. This is flagged as a Part 0 correction in the summary.

### 19.2.3 Satellites — `ke-1` (Nairobi) and `ng-1` (Lagos)

Media plus inference, no persistence. §0.6 sizes a satellite at 20–30% of a full cell (≈$1,200/month against `eu-1` at ≈$4,700), the GPU being most of the difference, and this is what that buys.

```
   Nairobi / Lagos satellite (2–3 nodes, local provider or colo)
   ┌───────────────────────────────────────────────────┐
   │ node 1: Kamailio SBC (VIP) + LiveKit SIP          │
   │ node 2: LiveKit SFU + media workers + Agents      │
   │ node 3 (opt/GPU): svc-speech inference + gw-llm    │
   │         egress + svc-config/svc-identity read cache│
   ├───────────────────────────────────────────────────┤
   │ NO Postgres · NO ClickHouse · NO object storage   │
   │ NO recordings at rest · nothing persisted locally  │
   └───────────────────────┬───────────────────────────┘
                           │ mTLS over the public internet
                           │ (WireGuard tunnel, ~90–140 ms to eu-1)
                           ▼
                 eu-1 control plane and system of record
```

| Property | Decision |
|---|---|
| Kubernetes | A k3s agent-only cluster with its own single control-plane node, managed by the same ArgoCD in `eu-1` via a registered cluster. It is a separate cluster, not a remote node pool of `eu-1` — a node whose kubelet talks to an API server 130 ms away across the public internet is not an operable node |
| What persists | Nothing. Recording buffers are memory and ephemeral disk, flushed to the parent cell's object storage continuously; the local buffer exists only for the 90-minute outage window, and if that window is exceeded for a recording-mandatory tenant, calls are refused rather than unrecorded |
| Control-plane dependency | Read-through caches for `svc-config`, `svc-identity` introspection and the language-tier registry, with a defined survival mode: an existing call continues, new calls are admitted against cached configuration for up to 15 minutes, then admission stops. A satellite that cannot reach its parent must degrade honestly, not invent policy |
| Data-in-transit | All signalling and media control over mTLS; media anchored locally; transcripts and CDRs shipped to the parent. **This is lawful in Kenya and Nigeria today and is not lawful in Rwanda, Zambia or Ethiopia** — s.70(1) covers processing, so a satellite there would be a violation, not a compromise |
| What it delivers | The published per-country TTFAB SLO (D5). Nothing else. It does not deliver residency (D4), and the blueprint must never let sales conflate the two |
| Cost | Roughly ≈$1,200/month per satellite, dominated by the GPU node if in-country self-hosted speech is required |
| Failure | Satellite loss falls back to `eu-1` anchoring: calls continue, the per-country TTFAB SLO is breached for the duration, and the breach is declared. It is a latency incident, not an outage |

### 19.2.4 Hard-localisation cells — `xx-1` (Rwanda / Zambia / Ethiopia)

Contract-triggered, priced as a dedicated SKU, single-country. §0.6's rule is absolute: a jurisdiction with hard localisation gets a full cell or gets no service; there is no partial compliance.

A single-country stack is a full cell in **capability** and deliberately reduced in **redundancy**, because the market cannot support 20 machines for one customer and honesty about that is better than a cell that is a full cell in name only.

| Component | Full `eu-1` | `xx-1` single-country | What is given up |
|---|---|---|---|
| Nodes | 20 | 5–7 | Everything below |
| Control plane | 3 | 3 (small) — kept, because a single-node control plane makes every maintenance action an outage | — |
| General workers | 5 | 2 | No N+1. A worker loss is a capacity event, not a transparent one |
| Postgres | 3 instances, sync + async | 2 instances, one synchronous standby | No third instance: a failover leaves the cell unreplicated until the failed instance returns. RPO 0 preserved; resilience-after-failover is not |
| ClickHouse | 2 nodes | 1 node | Analytics is single-node; on loss it is rebuilt from the event archive (hours). Analytics availability drops from 99.5% to best-effort and this is written into the SKU |
| NATS | 3 | 3 (co-located with other roles) — kept, because a JetStream quorum below three is not a quorum | — |
| Media | 3 nodes | 1–2 | Media node loss drops live calls. The single largest reduction and the one the customer must sign off |
| GPU | 1+ | 0–1 | Where no in-country commercial model endpoint exists and no GPU is funded, the language falls to human handling per §0.10.10. Sales must not sell AI in a language the cell cannot serve |
| Observability | Full SigNoz + Langfuse | SigNoz only, with a shorter retention; traces sampled harder | Langfuse AI traces are retained 7 days rather than 30 |
| Staging | Shared `eu-1` staging | **None in-country** | Changes are validated in `eu-1` staging and deployed to `xx-1` behind a longer canary. The residual risk is jurisdiction-specific configuration defects, mitigated by making jurisdiction policy pure configuration with its own test suite |
| Backups | R2 primary, second provider secondary | **In-country object storage primary**, and a second in-country location if one exists; if none does, backups stay single-location and that is a written contractual limitation | The most uncomfortable reduction. R2 is not usable as a backup target where the law covers processing |
| Cost | ~$3,500 | ~$900–1,400/month plus a first-year setup cost | Priced accordingly; the SKU has a floor below which we decline the business |

---

## 19.3 Kubernetes design

### 19.3.1 Namespaces

Namespace-per-plane, not per-service. Thirty-seven namespaces buys nothing and costs a NetworkPolicy matrix nobody maintains; one namespace buys nothing either.

| Namespace | Contents |
|---|---|
| `akili-edge` | `api-gateway`, `svc-realtime`, web app origins, widget origin |
| `akili-comm` | `gw-channel`, `gw-voice` control, `svc-telephony`, `svc-conversation`, `svc-email`, `svc-recording`, `svc-transcript`, `svc-campaign` |
| `akili-media` | LiveKit SFU/SIP, media workers, LiveKit Agents, Kamailio — separated from `akili-comm` because it is the only namespace with `hostNetwork` and privileged sysctls |
| `akili-work` | `svc-routing`, `svc-presence`, `svc-workflow`, `svc-sla` |
| `akili-case` | `svc-customer`, `svc-ticket`, `svc-knowledge` |
| `akili-ai` | `gw-llm`, `svc-ai-orchestrator`, `svc-rag`, `svc-speech`, `svc-language`, `svc-guardrail`, `svc-agent-assist`, `svc-aiops` |
| `akili-workforce` | `svc-wfm`, `svc-qa`, `svc-gamification` |
| `akili-analytics` | `svc-analytics`, `job-ingest` |
| `akili-platform` | `svc-identity`, `svc-config`, `svc-audit`, `svc-billing`, `svc-notify`, `svc-integration`, `svc-compliance` |
| `akili-data` | CloudNativePG clusters, ClickHouse, NATS, Valkey, Typesense |
| `akili-obs` | OTel collectors, SigNoz, Langfuse, GlitchTip |
| `akili-sys` | ArgoCD, cert-manager, External Secrets, KEDA, Argo Rollouts, the operators, Unleash, Keycloak |
| `akili-pr-<n>` | Preview environments (development cluster only) |

Default-deny NetworkPolicy in every namespace. Allowed flows are declared per service from its chart, derived from the dependency list in its README, which makes an undeclared dependency a deployment failure rather than a surprise. `akili-data` accepts connections only from the namespaces whose services own those stores — the enforcement mechanism behind §0.2 principle 3, alongside the CI check on connection strings.

### 19.3.2 Workload classes

| Class | Services | Controller | Networking | Scaling signal | PDB | Placement |
|---|---|---|---|---|---|---|
| **Stateless API** | Most `svc-*`, `api-gateway` | Deployment | ClusterIP; ingress via Envoy | HPA on CPU 60% **plus** KEDA on in-flight requests where the service is I/O-bound rather than CPU-bound | `maxUnavailable: 1`, min 2 available | General workers, spread across nodes and sites |
| **Fail-closed** | `svc-guardrail`, `svc-audit` | Deployment | ClusterIP | HPA on CPU 45% — deliberately lower, because saturation here blocks traffic rather than slowing it | min 3 available | Spread across all general workers, hard anti-affinity |
| **Queue consumer** | `job-ingest`, outbox publishers, `svc-notify` dispatch, `svc-integration` webhooks, `svc-qa` analysers, campaign workers | Deployment | None inbound | **KEDA on queue depth** (NATS JetStream pending, BullMQ list length, Temporal task-queue backlog at V1) with a target of pending-per-replica, plus a lag-based scaler for `job-ingest` | `maxUnavailable: 50%` | General workers; first to be evicted under pressure |
| **Realtime fan-out** | `svc-realtime` | Deployment (StatefulSet-like affinity via consistent hashing in Envoy) | ClusterIP + sticky WS routing | KEDA on **concurrent connections**, not request rate | min 3, `maxUnavailable: 1` | General workers; the offer-delivery subscription class runs on a separate deployment with its own replicas and its own alerting, per the §0.11 99.99% classification |
| **Media** | LiveKit SFU, LiveKit SIP, media workers | Deployment on a dedicated pool | **`hostNetwork`**, host ports for RTP ranges, `NET_ADMIN` where required | **No autoscaler.** Capacity is planned, node-count-driven, and reserved (§19.12) | `maxUnavailable: 0` — disruption is a drain operation, never an eviction | Media pool only, taint `workload=media:NoSchedule`, one media pod per node |
| **AI session worker** | LiveKit Agents, `svc-ai-orchestrator` voice workers | Deployment | Host networking not required; egress to providers | **KEDA on concurrent sessions** with a warm pool: `minReplicas` never below 2, and scale-up is pre-emptive on queue-of-offers rather than reactive on session count, because model and pipeline warm-up is 8–20 s and a cold start inside a live call is a customer-visible defect | min 2 | General workers, or GPU pool if self-hosted inference is in-process |
| **GPU inference** | `svc-speech` self-hosted models | Deployment | ClusterIP | KEDA on inference queue depth; **scale-to-zero prohibited** — model load is 20–60 s, so at least one warm replica per active model family | min 1 per model family | GPU pool, taint `accelerator=gpu:NoSchedule`, device plugin |
| **SIP edge** | Kamailio | DaemonSet on the SBC pool | `hostNetwork`, VIP attached by a keepalived-class sidecar | None — fixed | `maxUnavailable: 1` | SBC pool only |
| **Stateful data** | CloudNativePG, ClickHouse, NATS, Valkey, Typesense | Operator-managed StatefulSets | Headless services | **None.** Never autoscaled | `maxUnavailable: 1`, and for Postgres the operator's own switchover discipline | Data pool, one instance per node, anti-affinity across nodes and sites |
| **Batch / cron** | Retention jobs, reconciliation sweeps, nightly WFM refresh, capability probes, backup verification | CronJob (MVP) / Temporal workers (V1) | None inbound | Schedule | n/a | General workers, off-peak windows, with concurrency policy `Forbid` so a slow run never overlaps itself |

Autoscaling notes worth stating explicitly, because getting them wrong is the standard failure: **request-rate autoscaling is wrong for media** (a call occupies capacity for minutes regardless of request rate, and scaling up mid-call helps nobody while scaling down drops calls), and **wrong for queue consumers** (their inbound request rate is zero; the signal is backlog). Hence KEDA on queue depth and on concurrent sessions, and no autoscaler at all on media.

### 19.3.3 Resource requests and limits

| Rule | Detail |
|---|---|
| Requests | Set from measured p95 usage plus 20% headroom, taken from the load-test capacity records (§18.9.4). Every workload has requests; an unset request is a scheduling defect and is rejected by policy |
| CPU limits | **Not set** on latency-sensitive workloads (media, AI session workers, `api-gateway`, `svc-guardrail`, `svc-realtime`), because CFS throttling at the limit produces exactly the tail latency these services must not have. Set at 3× request on batch, analytics and queue consumers, where throttling is preferable to noisy-neighbour impact |
| Memory limits | Always set, and always **equal to the request** for media, data-tier and AI workloads (Guaranteed QoS class), so they are last to be evicted. Set at 1.5× request for stateless services (Burstable) |
| Overcommit | Target ≤ 1.5× CPU request-to-capacity on general workers, 1.0× on media and data pools (no overcommit at all). Bare metal has no hypervisor to hide behind and no autoscaler to rescue a bad estimate |
| Priority classes | `system` > `media` > `fail-closed` > `interactive` > `background`. `job-ingest`, analytics, batch and preview environments are `background` and are the eviction fodder that protects the customer-facing path |

### 19.3.4 Disruption, spread and drain

PodDisruptionBudgets as above. Topology spread constraints on `topology.kubernetes.io/zone` (AZs in `za-1`, sites in `eu-1`) with `whenUnsatisfiable: ScheduleAnyway` for stateless workloads and `DoNotSchedule` for quorum members, plus hostname-level spread for every service with more than one replica.

**Media drain is the operation that needs its own rule.** Cordoning a media node and evicting it drops live calls. The drain procedure is: mark the node ineligible for new sessions in LiveKit and Kamailio's dispatcher; wait for existing sessions to end naturally, capped at 60 minutes; for sessions still alive at the cap, trigger a re-INVITE to move them if the leg supports it, otherwise re-queue the work item with `reason: media_node_drain`; then evict. Planned maintenance on a media node therefore takes up to an hour and is scheduled into a low-traffic window. This is not a limitation to engineer away — a call in progress genuinely cannot be rescheduled.

### 19.3.5 Node pools and taints

| Pool | Taint | Label | Admits |
|---|---|---|---|
| `general` | none | `pool=general` | Everything without a nodeSelector |
| `data` | `workload=data:NoSchedule` | `pool=data` | Operator-managed stateful sets only |
| `media` | `workload=media:NoSchedule` | `pool=media` | Media class, one pod per node |
| `sbc` | `workload=sbc:NoSchedule` | `pool=sbc` | Kamailio DaemonSet |
| `gpu` | `accelerator=gpu:NoSchedule` | `pool=gpu`, `gpu=l4` | GPU inference |
| `burst` | `lifecycle=burst:NoSchedule` | `pool=burst` | Stateless, non-residency-bound workloads only, admitted by an explicit toleration so nothing lands on rented capacity by accident (§19.12.4) |

### 19.3.6 Operators, and one thing we refuse

| Operator | Role | Notes |
|---|---|---|
| **CloudNativePG** | Postgres clusters, failover, backups via pgBackRest, PITR, connection pooling, major-version upgrades | The single most important operator in the stack. Its backup and restore paths are exercised nightly (§19.11.5) |
| **ClickHouse operator** | ClickHouse installations, shards, replicas, schema rollout | Single node at MVP, 2-node replicated at V1 |
| **NATS operator / Helm** | JetStream cluster, accounts per tenant class, streams, R3 placement | NATS accounts are the multi-tenancy primitive here and their configuration is GitOps-managed |
| **cert-manager** | Internal PKI for mTLS, public certificates via Cloudflare DNS-01 | Expiry alerting at 21 and 7 days; a deliberately expired certificate is tested in staging (Part XVIII chaos 21) |
| **External Secrets Operator** | Materialises secrets into namespaces from the backing store | SOPS-sourced at MVP, OpenBao-sourced at V1 (§19.8) |
| **KEDA** | Queue-depth and session-count autoscaling | The reason HPA-on-CPU is not the whole story |
| **Argo Rollouts** | Canary and blue-green with analysis | §19.5.3 |
| **Reloader-class controller** | Restart on ConfigMap/Secret change | Only where a service cannot hot-reload; hot reload is preferred and is a service requirement for `svc-config` consumers |

**What we refuse:** distributed block storage (Ceph, Longhorn) underneath Postgres or ClickHouse on bare metal. The write amplification and latency variance are unacceptable under an OLTP workload with a 150 ms p95 write SLO, and the operational complexity of a storage cluster is a second full-time system for a team that does not have a first. Stateful workloads use node-local NVMe via a local-path provisioner with strict node affinity, and **availability comes from database-layer replication, not from storage-layer replication.** The consequence is that a stateful pod cannot move nodes without a rebuild, which is exactly why there are three Postgres instances and why `eu-1` keeps a spare data node.

---

## 19.4 Infrastructure as code

### 19.4.1 OpenTofu module structure

OpenTofu owns everything below Kubernetes plus the external services that a cell needs to exist. One state file per cell per environment, stored in R2 via the S3-compatible backend with native object-lock-based locking (DynamoDB is unavailable to us, and per-cell state files keep the blast radius of a corrupt lock to one cell).

| Module | Responsibility | Bare-metal variant | AWS variant |
|---|---|---|---|
| `cell-identity` | The cell's canonical name, jurisdiction, residency policy, registry entry | Shared | Shared |
| `cell-compute` | Machines, OS image, disk layout, SSH trust, kernel tuning profile per node role | OVH API: RISE orders, IP failover assignment, vRack membership | EC2 launch templates, ASGs (fixed size), placement groups, EIPs for media |
| `cell-network` | Private networking, firewall, VIPs, egress | OVH vRack, per-host nftables baseline, WireGuard mesh to satellites | VPC, subnets per AZ, security groups, NLB, NAT gateway |
| `cell-k3s` | Cluster bootstrap: server tokens, etcd, CNI, the first ArgoCD install | Shared, with a provider-specific node-join mechanism | Shared |
| `cell-storage` | Object storage buckets and lifecycle: recordings, transcripts, exports, backups, per-tenant prefixes, versioning, object lock | R2 buckets + lifecycle + second-provider replica | S3 `af-south-1` + lifecycle + Object Lock |
| `cell-dns-edge` | Cloudflare zone records, WAF rules, rate limits, TURN configuration, widget CDN behaviour | Shared | Shared |
| `cell-secrets` | age recipients per cell, OpenBao instance and policies at V1, break-glass custody records | Shared | Shared (KMS-backed unseal in `za-1`) |
| `cell-telephony` | Carrier accounts, SIP trunk definitions, number inventory registration, per-country regulatory document references | Shared, per-country sub-modules | Shared |
| `cell-observability` | Alert routing destinations, on-call integration, status-page components | Shared | Shared |

A new cell is a new directory with a `terraform.tfvars`-equivalent variable set and a profile selection (`full`, `satellite`, `single-country`). No new module code should be required; if it is, that is a finding recorded against the cell-as-a-product goal.

### 19.4.2 Helm chart structure

| Layer | Contents |
|---|---|
| `akili-service` library chart | Everything common to all 37 services: deployment shape, service, ServiceAccount, NetworkPolicy from a declared dependency list, PDB, HPA/KEDA scaler, ServiceMonitor and OTel wiring, `/healthz` and `/readyz` probes, security context, topology spread, priority class, resource block, External Secrets binding. A service chart that does not consume this library is rejected in review — this is how "every service has an SLO alert and a health probe" (§0.5) is made structural rather than aspirational |
| Per-service chart | Only the service's own specifics: image, ports, env, dependency declarations, scaler configuration, migration job |
| Data-tier charts | Operator custom resources for Postgres, ClickHouse, NATS, Valkey, Typesense per cell profile |
| Umbrella charts | Three: `cell-full`, `cell-satellite`, `cell-single-country`. Each pins the set of services a profile contains and the replica and resource shapes for that profile |
| Values layering | Chart defaults → profile values → cell values (`eu-1.yaml`, `za-1.yaml`, …) → environment overlay (`dev`, `staging`, `prod`). Four layers, no more; a fifth layer is where configuration becomes unreadable |

### 19.4.3 ArgoCD app-of-apps

One ArgoCD instance in `eu-1` manages every cell and satellite as a registered cluster; `za-1` runs a second, standby ArgoCD that is normally idle. That is a deliberate compromise: a single ArgoCD is a single point of failure for *deployment*, but not for *serving* — a cell whose ArgoCD is unreachable continues to serve traffic indefinitely, which keeps the cross-cell independence rule (§19.11.5) intact where it matters.

Sync waves per cell, in order:

| Wave | Contents | Gate to proceed |
|---|---|---|
| 0 | CRDs, namespaces, priority classes, default-deny NetworkPolicies | All CRDs established |
| 1 | cert-manager, External Secrets, KEDA, Argo Rollouts, metrics infrastructure | Operators healthy |
| 2 | Internal PKI issuance, public certificates | Certificates issued |
| 3 | Data-tier operators (CloudNativePG, ClickHouse, NATS) | Operators healthy |
| 4 | Data-tier instances; wait for primary readiness and replication established | Postgres primary + sync standby ready; NATS quorum; ClickHouse ready |
| 5 | Keycloak, Unleash, SigNoz, Langfuse, OTel collectors | Identity and observability up **before** application services, so the first application logs are captured |
| 6 | Migration jobs for platform services, then `svc-identity`, `svc-config`, `svc-audit`, `svc-compliance` | Migrations succeeded; `/readyz` green |
| 7 | All remaining domain services, in dependency order derived from the declared dependency lists | `/readyz` green |
| 8 | `akili-media` (Kamailio, LiveKit, media workers, Agents) | Media health checks; a test call placed |
| 9 | `api-gateway`, `svc-realtime`, web origins, then DNS cutover | Synthetic journey green |

Environment promotion is by git and nothing else: a version bump in `infra/argocd/<env>/<cell>` is the deployment. Development auto-merges the bump from CI; staging auto-merges on a green trunk pipeline; production requires a human approval on the bump PR. There is no `kubectl apply` path to production — direct cluster mutation is detected as drift and reverted.

### 19.4.4 Drift detection

ArgoCD runs with automated sync and self-heal enabled everywhere except the data tier, where self-heal is disabled and drift is alerted instead (an operator reconciling a Postgres cluster during a failover must not be fought by GitOps). OpenTofu drift is detected by a nightly plan against every cell, with any non-empty plan raising a P3 and any change to networking, firewall, IAM or storage-lifecycle raising a P2. Additionally: a weekly reconciliation compares the *inventory* — running services against the §0.5 service list, each with its eight required artefacts — and a weekly comparison of the cell's actual node inventory against the OpenTofu-declared inventory, which is how a manually-ordered machine or a forgotten test instance is found before it appears on an invoice.

### 19.4.5 Bootstrap sequence — zero to serving traffic

This is the runbook that makes cells a product feature. Target elapsed time: **satellite 2 working days; full cell 8–10 working days**, of which the majority is external lead time (hardware, carrier interconnect, regulatory documents) rather than engineering. The first cell took weeks; the second must not.

**Phase A — decision and prerequisites (before any provisioning)**

1. Record the cell decision as an ADR: jurisdiction, legal basis, profile (`full` / `satellite` / `single-country`), triggering contract, and the SKU price floor.
2. Confirm the legal position with counsel: whether processing may leave the country, whether a satellite is lawful, what documents the regulator requires, and what the data-subject notice must say.
3. Allocate the cell name from the registry (`eu-1`, `za-1`, `ke-1`, `ng-1`, `eg-1`, or a new `xx-1` identifier) and reserve DNS names.
4. Order hardware or reserve cloud capacity. **This is the long pole** — see §19.12.3. Order the N+1 spare in the same order.
5. Begin carrier onboarding in parallel: interconnect commercials, regulatory KYC per country, number-range application, test trunk. Carrier lead time frequently exceeds hardware lead time.
6. Create the cell's age keypair (and at V1 its OpenBao instance plan), record custody, and add the public recipient to the repository. Private-key custody is dual, with one copy offline.
7. Create the cell's object-storage buckets, lifecycle policies and versioning, in the jurisdiction the ADR requires.

**Phase B — infrastructure (OpenTofu)**

8. Apply `cell-identity` and `cell-network`: private networking, firewall baseline, VIP allocation, WireGuard to the parent cell for a satellite.
9. Apply `cell-compute`: machines provisioned, OS imaged, disks laid out, kernel tuning profile per node role applied, SSH trust established from the bastion.
10. Verify hardware before building on it: disk SMART, NVMe throughput and latency, memory test, NIC throughput between every node pair, and a 30-minute CPU soak. A bad disk found now is an afternoon; found in month three under a Postgres primary it is an incident.
11. Apply `cell-k3s`: control-plane nodes first, then agents joined by role with their pool labels and taints.
12. Apply `cell-storage`, `cell-dns-edge`, `cell-secrets`, `cell-observability`. Do not point production DNS at anything yet.
13. Register the cluster with ArgoCD and install the root application for the cell's profile.

**Phase C — platform (ArgoCD waves 0–5)**

14. Waves 0–2 sync: CRDs, namespaces, network policy, operators, PKI, certificates. Verify a certificate actually issued rather than assuming.
15. Wave 3–4: data-tier operators and instances. Verify Postgres primary plus synchronous standby, NATS quorum with R3 stream placement, ClickHouse readiness, Valkey primary/replica.
16. **Take a backup and restore it before any customer data exists.** A cell whose restore path has never been executed is not a cell. Record the measured restore time as this cell's baseline RTO.
17. Wave 5: Keycloak (realm bootstrap for the platform), Unleash, SigNoz, Langfuse, OTel collectors. Confirm traces, metrics and logs are arriving before application services start, so the first application error is observable.

**Phase D — services (ArgoCD waves 6–9)**

18. Wave 6: migrations for platform services, then `svc-identity`, `svc-config`, `svc-audit`, `svc-compliance`. Load the jurisdiction policy for this cell and assert it: attempt an inference call to a disallowed endpoint and confirm `gw-llm` refuses.
19. Wave 7: remaining domain services in dependency order. Confirm every service's `/readyz`, its OTel spans and its SLO recording rules exist — the inventory audit from §19.4.4 must pass for this cell.
20. Wave 8: media plane. Kamailio with VIPs, LiveKit SFU and SIP, media workers, Agents. Confirm the RTP port range is reachable end to end from outside.
21. Place a test call over the carrier's test trunk. Assert two-way audio, DTMF, recording, transcript, and a TTFAB measurement against the harness.
22. Wave 9: `api-gateway`, `svc-realtime`, web origins. Cloudflare configuration applied but DNS still pointing away from the cell.

**Phase E — verification (this is the gate, not a formality)**

23. Run the full E2E journey suite against the cell.
24. Run the tenant-isolation probe with two seeded tenants **in this cell** (Part XVIII gate 4, criterion 2).
25. Run the residency verification: object prefixes, database location, model endpoints used, egress audit from traces. Zero data outside the declared jurisdiction.
26. Run the load suite at the cell's contracted capacity plus 50%, and record the capacity baseline.
27. Run chaos experiments 13, 14, 16, 19, 25 and 26 in this cell.
28. Execute a full backup and restore drill and record RPO/RTO. Execute a deploy-and-rollback of a real service under synthetic load.
29. Fire a test page and confirm a human acknowledges it inside the declared window. Add the cell's components to the status page.
30. Complete the Pilot Entry gate checklist (Part XVIII §18.13.4) with evidence attached.

**Phase F — cutover and steady state**

31. Migrate or provision the first tenant into the cell; set `residency_region`; verify the global registry resolves the tenant to this cell.
32. Point DNS and carrier routes at the cell, with the previous path retained as a documented rollback for 72 hours (where lawful — for a hard-localisation cell there is no fallback path, and that must be understood before cutover, not during it).
33. Watch for 72 hours with heightened alert thresholds and no other deployments to this cell.
34. Add the cell to the nightly backup verification, the weekly drift plan, the monthly game day and the capacity review. Record its cost lines in the Part XX model.
35. Retrospective within one week: what in this runbook was wrong or missing, corrected in the same PR as the retrospective.

Steps 8–29 are automated to the degree that a single operator can drive them from a laptop in two working days for a satellite. Steps 1–7 and 31–35 are irreducibly human and are where the elapsed time actually goes.

---

## 19.5 CI/CD from commit to production

### 19.5.1 The pipeline

| # | Stage | Output | Gate |
|---|---|---|---|
| 1 | PR pipeline (Part XVIII §18.15.1) | A merge decision | Green in < 10 min p95 |
| 2 | Trunk pipeline | Full suite green | Blocking |
| 3 | Image build | Multi-arch where needed (amd64 only in practice; arm64 is not used, because our bare metal is x86 and a second architecture doubles the build matrix for nothing), reproducible, digest-pinned base, non-root, distroless or minimal base, no shell in production images where avoidable | Build failure blocks |
| 4 | Sign and attest | Keyless signature plus build provenance attestation, both pushed alongside the image | Unsigned images are rejected at cluster admission, so this cannot be skipped operationally |
| 5 | SBOM | Generated per image, signed, published, retained per release for the life of the release plus one year | Absent SBOM blocks publish |
| 6 | Vulnerability gate | Image scan against the §18.11 thresholds | Critical blocks; high blocks on base-layer findings |
| 7 | Chart publish | Service chart version bumped and published to the OCI registry | Version collision blocks |
| 8 | Environment bump | CI opens (development: auto-merges) a PR bumping the chart version in `infra/argocd/<env>/<cell>` | Production bumps require human approval |
| 9 | ArgoCD sync | Progressive delivery per service class (§19.5.3) | Analysis failure triggers automatic rollback |
| 10 | Post-deploy verification | Smoke journey against the deployed cell, SLO comparison against the pre-deploy 24-hour baseline, error-budget check | Adverse shift triggers rollback (§19.5.4) |

### 19.5.2 Order of operations

Deployments are ordered so that contract compatibility is never violated in the window between two services rolling: **providers before consumers for additive changes, consumers before providers for removals** (which is the second half of the expand-contract discipline in §19.6). ArgoCD sync waves encode the ordering; a release touching a contract and its consumers is deployed as one wave with the provider first, and the compatibility matrix from Part XVIII §18.3.2 is what proves the intermediate state is safe.

### 19.5.3 Progressive delivery per service class

| Service class | Strategy | Why | Analysis | Duration |
|---|---|---|---|---|
| Stateless domain services (`svc-ticket`, `svc-knowledge`, `svc-customer`, `svc-wfm`, `svc-gamification`, `svc-analytics`, …) | **Canary** 10% → 30% → 60% → 100% | Requests are short and independent; a bad canary affects a bounded fraction of requests and is cheap to abort | Error rate, p95 latency versus baseline, log-error rate | 20 min |
| Critical-path services (`api-gateway`, `svc-routing`, `svc-realtime`, `svc-identity`, `svc-config`, `svc-conversation`) | **Canary** with a longer, stricter analysis and a hard rule: no two critical services in the same deployment window | A regression here is platform-wide. Serialising them keeps attribution unambiguous, which matters more than deployment throughput for a team of four | Error rate, p95, plus service-specific SLI (offer-delivery p95 for `svc-realtime`, introspection p95 for `svc-identity`) | 45 min |
| Fail-closed services (`svc-guardrail`, `svc-audit`) | **Canary** at 5% first, with an additional assertion that the fail-closed behaviour still holds (a synthetic dependency failure against canary pods only) | These block traffic when they fail. A latency regression here is an availability incident, not a performance one | Error rate, p95 against the 120 ms / 100 ms SLOs, block-rate anomaly | 45 min |
| Queue consumers (`job-ingest`, notifiers, webhook dispatchers, analysers) | **Rolling**, with lag as the health signal | There is no request path to canary. What matters is whether backlog drains | Consumer lag trend, redelivery rate, DLQ rate | Until lag is flat |
| Media (`gw-voice` control, LiveKit SIP/SFU, media workers, Agents) | **Drain-and-replace** (a session-level blue-green): new pods are brought up and marked eligible for new sessions; old pods stop taking new sessions and drain per §19.3.4; rollback is reversing eligibility, not killing pods | A canary that fails drops live calls. Percentage-based traffic splitting is meaningless for a stateful media session. The unit of progressive delivery here is the *new session*, not the request | New-session success rate, TTFAB p95, MOS proxy, crosstalk and barge false-positive rate against the pre-deploy 24-hour baseline | Up to 60 min per node generation |
| Kamailio | **One node at a time**, VIP shifted first | Signalling must survive; established media is unaffected by a Kamailio restart if dialogs are persisted | Registration success, INVITE success, 503 rate | 15 min per node |
| GPU inference | **Blue-green** on model version, with the old model kept loaded until the new one is serving | Model load takes 20–60 s and a half-loaded model serving traffic is worse than no rollout | WER/latency canary against the golden corpus subset, then live traffic comparison | 30 min |
| AI prompt and model changes | **Shadow, then tenant-cohort canary** (§18.5.9): offline-scored shadow traffic for 24–72 h, then internal tenants, then one pilot cohort, then percentage | Quality regressions are not visible in error rates. They are visible in containment, escalation and CSAT, which take hours to days to show | Containment rate, escalation rate, guardrail trigger rate, confidence distribution, cost per resolution, all versus the pinned baseline | 24 h minimum at cohort stage |
| Stateful data tier (Postgres, ClickHouse, NATS, Valkey) | **Operator-driven rolling, replicas first, then a deliberate switchover**, never on the same day as an application release, never automated end-to-end | The failure modes are slow, correlated and hard to reverse. Separating data-tier days from application days makes attribution possible | Replication lag, quorum health, query latency, then a manual go/no-go before switchover | Scheduled, human-gated |
| Frontends (`web-*`, `widget-web`) | **Versioned immutable assets** on Cloudflare with an atomic pointer swap; cohort exposure via Unleash | Rollback is a pointer change measured in seconds, which is the strongest rollback story in the platform. Long-lived sessions keep their loaded version until reload, so the API must support the previous frontend version for at least one release | JS error rate, Core Web Vitals, widget load success, call-connect success from the widget | 10 min |

### 19.5.4 Automated rollback triggers

Rollback is automatic — no human decision in the loop — when any of the following fires during or within 30 minutes after a deployment:

| Trigger | Threshold |
|---|---|
| Error-budget burn rate | > 14.4× the sustainable rate for 5 minutes (2% of the 28-day budget in an hour) on any service in the release |
| 5xx rate | > 1% absolute, or > 3× the pre-deploy baseline, for 3 minutes |
| p95 latency | Above the §0.11 SLO for 10 minutes on the deployed service |
| Canary analysis | Any analysis metric failing its threshold |
| Voice | TTFAB p95 > 1,500 ms for 5 minutes, or call failure rate > 0.5%, or crosstalk/barge false-positive rate shifted adversely by > 50% versus the pre-deploy 24-hour baseline |
| Cross-tenant authorisation failure | **Any single occurrence.** Immediate rollback and a P1, no threshold, no window |
| Jurisdiction policy violation in `gw-llm` | **Any single occurrence** |
| Audit write failure rate | > 0.01% (because the operation it blocks is a customer-visible failure) |
| Guardrail block-rate anomaly | Block rate shifted by > 30% in either direction — a sudden *drop* is as alarming as a spike, and is the signal of a broken detector |
| Migration job failure | Immediate halt of the wave; the release does not proceed |

After an automatic rollback: the release is blocked from re-deployment until a human closes the loop with a written cause, and the triggering condition becomes a test if it was not already one.

### 19.5.5 Deployment freeze policy

| Condition | Freeze scope | Released by |
|---|---|---|
| Service error budget 100% consumed | That service: feature deployments blocked; reliability fixes still allowed and encouraged | Budget recovery on the rolling window, or a CTO override recorded as a waiver |
| Three or more services frozen simultaneously | Platform-wide feature freeze; the team works reliability until two are recovered | CTO |
| Active P1 | All production deployments except the fix | Incident closure |
| Friday after 14:00 UTC, and any day before a public holiday in the team's location | Production deployments (development and staging unaffected) | CTO, for a genuine urgency, with a named person available afterwards. This exists because a three-to-six person team has no weekend rota (§19.9.5), so a Friday-evening deploy is an unfunded bet |
| Declared customer peak (a tenant's month-end, a campaign window, a scheduled marketing event, an election or payday period for a bank) | The affected cell | Scheduled expiry, agreed with the customer |
| Cell within 72 hours of a first cutover | That cell | Schedule |

---

## 19.6 Database migrations in production

Migrations are the most common cause of a self-inflicted outage in a system with this shape: partitioned high-volume tables, a 150 ms write SLO, a fail-closed audit path, and no maintenance window.

### 19.6.1 The rules

| # | Rule | Detail |
|---|---|---|
| 1 | **Forward-only** | No `down` migrations exist. Reversal is a new forward migration (a compensating migration), written and **executed in test** at the time the original is written (§0.13.4, Part XVIII §18.12) |
| 2 | **Backward-compatible for one release** | Every schema state must be usable by both the current and the previous application version. This is what makes rolling deployment and rollback safe, and it is non-negotiable |
| 3 | **Expand–contract, always** | Add the new structure; dual-write; backfill; switch reads; stop writing the old; drop the old — with the drop in a **later release**, never the same one. A column dropped in the same release as its replacement lands makes rollback impossible |
| 4 | **No locking migrations on large tables** | `lock_timeout` set (2 s) with retry-with-backoff on every migration; indexes built `CONCURRENTLY`; constraints added `NOT VALID` then validated separately; no type changes in place on a large table (add a new column and migrate); no `NOT NULL` added directly (add a `CHECK ... NOT VALID`, validate, then promote). Part XVIII fails the build if any statement holds an `ACCESS EXCLUSIVE` lock on a table over 1 M rows for more than 2 seconds |
| 5 | **Partition awareness** | `message`, `ai_turn`, `audit_event`, `work_item` and `transcript_segment` are `pg_partman`-partitioned. DDL is applied to the parent with the partition-template updated so future partitions inherit it, and to existing partitions in batches, off-peak, one partition at a time. A migration that iterates 400 partitions in one transaction is an outage |
| 6 | **Every migration is tenant-safe** | A migration must not require knowledge of tenant count, must not iterate tenants in a single transaction, and must leave RLS policies in force at every intermediate point. New tables arrive with their RLS policies **in the same migration**, and the generated isolation test in the same PR |
| 7 | **Migrations are idempotent and resumable** | Each runs inside a job with a recorded state; a killed job resumes rather than restarts |
| 8 | **One migration-bearing PR at a time** | Merge-queue serialisation, so ordering is deterministic |

### 19.6.2 Ordering: migrate-before-deploy versus deploy-before-migrate

| Change type | Order | Reason |
|---|---|---|
| Additive: new table, new nullable column, new index, new enum value in a check-free column | **Migrate, then deploy** | The old code ignores what it does not know about. The migration is safe alone |
| New column that the new code writes and reads | **Migrate, then deploy** (column nullable or defaulted) | Same |
| New required data (a column the new code cannot function without) | **Migrate → backfill → deploy** | Deploying first produces null-pointer failures at customer-visible latency |
| Removing a column or table | **Deploy (code stops using it), wait one full release, then migrate** | The reverse order breaks the previous version and destroys rollback |
| Renaming | Never a rename. Add new, dual-write, backfill, switch reads, remove old across three releases | A rename is a removal and an addition pretending to be one atomic change |
| Type or semantics change | Add a parallel column with the new type, dual-write, backfill, verify equivalence, switch reads, remove | The verification step is the point: a silent conversion error found after the old column is gone is unrecoverable |
| Constraint tightening | Add `NOT VALID`, deploy code that satisfies it, backfill offenders, then `VALIDATE` | Validation scans but does not block writes |
| ClickHouse schema | Additive only; new columns with defaults; `job-ingest` writes both shapes during transition; materialised views versioned and swapped, never mutated | ClickHouse is rebuildable from the event archive, which is the safety net that lets us be slightly bolder here than in Postgres |

### 19.6.3 Backfills

Backfills are jobs, not migrations. Each has: a cursor (tenant, then primary key range), a batch size tuned so that a batch completes inside 200 ms, a rate limit expressed as batches per second, a pause condition tied to primary replication lag and to the write-latency SLO of the affected service, progress reporting, and resumability. Tenant-batched ordering is deliberate — it means a defective backfill is caught on a small tenant before it reaches the 1,200-seat bank, and it means a single tenant can be re-run in isolation. Backfills run off-peak per cell, and a backfill that would take more than seven days at its safe rate is a signal that the change needs a different design rather than more patience.

### 19.6.4 When a migration cannot be reversed

Three tiers, in order of preference:

1. **Compensating forward migration.** The default and the reason expand–contract exists. Because the old structure is still present for one release, the compensation is usually "switch reads back and stop dual-writing", which is a code rollback plus a flag flip.
2. **Restore of the affected data only.** For a destructive migration that has already dropped or corrupted something, restore that table (or that tenant's rows) from a pre-migration logical export taken as part of the migration job itself. Every migration classified as destructive takes a targeted export of the affected data before it runs, retained 30 days. This is cheap insurance and it is mandatory.
3. **Point-in-time recovery of the cluster.** The last resort, because it loses everything committed after the target timestamp — up to the full RPO of 5 minutes and in practice much more, since detection takes time. It requires an incident declaration, a customer communication, and a written decision by the CTO. A migration whose only rollback path is tier 3 does not pass review.

---

## 19.7 Release management

### 19.7.1 Versioning

| Artefact | Scheme | Notes |
|---|---|---|
| Service and image | SemVer, derived from Conventional Commits | Independent per service. `2.4.1` of `svc-ticket` has no relationship to `svc-routing`'s version |
| Contracts (`packages/contracts`) | SemVer with a hard rule: major bumps are exceptional, additive-only within a major (§0.12) | A major contract bump is an ADR and a migration plan, not a release note |
| Chart | SemVer, tracks its service; umbrella charts version independently | |
| Platform release | Calendar train, `YYYY.MM[.n]` (e.g. `2026.09`), which pins a set of chart versions and is what release notes, gate evidence and customer communication refer to | Customers cannot reason about 37 independent versions. Internally we deploy continuously; externally we communicate in trains |
| Prompts | Semantic version in `svc-aiops`, referenced by pinned version in production (§0.10.8) | Rollback is one API call |
| Database schema | Monotonic migration sequence per service | |

### 19.7.2 Cadence

| Environment | Cadence |
|---|---|
| Development | Every trunk merge, automatically |
| Staging | Every green trunk pipeline, automatically |
| Production, non-critical services | 2–5 times per week, business hours, human-approved bump |
| Production, critical-path and fail-closed services | Weekly, one at a time, in a declared window |
| Data tier | Scheduled, monthly at most, never with an application release |
| Platform train | Monthly, as a communication artefact rather than a deployment event |
| Hotfix | Any time, minimal diff, same gates, with the freeze policy overridable only by the CTO |

### 19.7.3 Deploying is not releasing

The two are separated by feature flags (OpenFeature + Unleash, §0.3), and the separation is what makes 2–5 production deploys a week safe for a small team: code arrives dark, and exposure is a configuration decision that can be reversed in seconds without a build.

| Flag type | Lifetime | Removal discipline |
|---|---|---|
| **Release** (hiding incomplete work) | Days to two sprints | Deleted within two sprints of full rollout. A nightly audit reports every release flag older than 60 days and every flag without an owner; a flag over 90 days old fails the audit and blocks the next release train until resolved |
| **Operational** (kill switches: disable a channel connector, disable a carrier route, disable AI on a queue, disable gamification accrual) | Permanent | Kept deliberately, documented in the runbook that uses it, and **tested** — a kill switch that has never been exercised is not a kill switch |
| **Entitlement / capability** (plan gating, vertical packs, per-tenant capability) | Permanent | Owned by `svc-config` and `svc-billing` entitlements rather than by Unleash where it is commercial; Unleash is used for the technical gate, entitlements for the commercial one, and the two must agree |
| **Experiment** | Weeks | Removed with the experiment's conclusion |

### 19.7.4 Per-tenant staged rollout

Order: internal tenant → friendly pilot tenant (contractually early-access) → 10% of tenants by cohort → 50% → all. Cohorts are constructed to be representative rather than convenient: each cohort contains at least one voice-heavy tenant, one digital-heavy tenant, one BPO with multiple organisations, one non-English-primary tenant, and one small tenant. A rollout that reaches 50% without a non-English tenant has proven nothing about the languages that differentiate the product.

Tenants may opt in to early access per capability, recorded in `svc-config` and surfaced in `web-admin`. Early access is a two-way commitment: they get features first and they accept a documented higher change rate, and they are the population from which the friendly-pilot cohort is drawn. Hard-localisation cells are never in the first cohort — their change surface is the least-tested (§19.2.4) and their customers are the most compliance-sensitive.

### 19.7.5 Communication, windows and status

| Artefact | Content | Audience |
|---|---|---|
| Release notes per train | Customer-visible changes, behaviour changes, deprecations with dates, known issues, and any change to a published SLO | All tenants, in `web-admin` and by `svc-notify` |
| Breaking-change notice | For any customer-facing API, webhook or export change: 90 days' notice minimum, with the old version supported throughout | Integration owners |
| Deprecation register | Every deprecated capability with its removal date | Public in the docs |
| Maintenance windows | **The goal is not to need them.** Stateless services, migrations and progressive delivery are all designed for zero-downtime change. Windows are declared only for data-tier major upgrades (a Postgres major version, a ClickHouse major version) and for media-node maintenance requiring drain: one 60-minute window per quarter per cell, announced 14 days ahead, scheduled by cell to the local low-traffic hour. Any window outside that budget requires a written explanation of the design failure that made it necessary | All tenants in the cell |
| Status page | Self-hosted static site on Cloudflare Pages, **deliberately hosted outside the cells it reports on**, with a component row per cell and per major capability (voice, digital channels, AI, analytics, admin), incident timeline, scheduled-maintenance entries, historical uptime, and email/webhook subscription. Updated from alerting automatically for hard-down conditions and manually with human prose for everything else, because an automated status page that says "operational" while customers cannot make calls destroys more trust than an outage | Public |
| Incident communication | First customer-facing post within 20 minutes of a P1 declaration for a customer-visible incident, updates every 30 minutes, a post-incident review published within 5 working days for any P1 | Public / affected tenants |

---

## 19.8 Secrets and configuration

### 19.8.1 The flow

**MVP:** a developer encrypts a value with the target cell's age public key (recipients committed to the repository); the SOPS-encrypted file lives in `infra/` under the cell and environment; ArgoCD's repo-server decrypts at manifest-render time using the cell's age private key, which was placed in the cluster by OpenTofu during bootstrap and exists nowhere else in the cluster; the rendered Secret lands in the target namespace; External Secrets Operator handles the credentials that originate in external systems (Cloudflare, R2, carriers, LLM providers) by pulling them from their own providers.

**V1:** OpenBao per cell replaces SOPS as the source of truth. External Secrets reads from OpenBao and materialises into namespaces; ArgoCD stops decrypting anything, which removes the private key from the deployment path entirely. SOPS is retained for exactly one purpose: the bootstrap seed a brand-new cell needs before OpenBao exists (the OpenBao unseal material, the R2 credentials for the OpenTofu backend, the initial cluster join token). That residual use is unavoidable — bootstrapping a secret store requires a secret — and it is minimised to three values.

| Property | Decision |
|---|---|
| Per-cell key separation | Every cell has its own age keypair and, at V1, its own OpenBao instance with its own unseal material. **No key is shared across cells.** A compromise of `eu-1` must not yield `za-1`, and a hard-localisation cell's keys must not exist outside its jurisdiction — which also means an `xx-1` cell's secrets cannot be recovered by us from outside it, and that is the correct trade for its legal position |
| Key custody | Dual custody: one copy in a password manager vault restricted to the CTO and the platform engineer, one copy offline in a sealed physical envelope in a different location. Both recorded in the DR key-custody register (§19.11.4) |
| Rotation | Quarterly for platform credentials; immediately on any team departure or suspected exposure; automatically for anything the provider supports rotating. Rotation is a runbook that has been executed at least once per cell before Production Entry |
| Break-glass | A separate, time-boxed credential set for emergency production access: retrieval requires a second person's approval, issues a 4-hour credential, notifies the whole team, and writes every subsequent action to `svc-audit`. Used and reviewed; an unused break-glass path is untrustworthy, so it is exercised once per quarter as a drill |
| In-cluster hygiene | No secret in an environment variable where a file mount is possible; no secret in a ConfigMap; no secret in a container image; no secret in a log, a trace attribute, an event payload or an error message — asserted by a CI scanner over generated corpora and by a runtime redaction filter in the OTel collector as defence in depth |

### 19.8.2 Tenant integration credentials

Tenant-owned credentials (a customer's CRM API key, their SMTP password, their carrier account, their webhook signing secret) are categorically different from platform secrets: there are thousands of them, they change without our involvement, and they belong to the customer. They never touch Kubernetes Secrets.

`svc-integration` brokers them: envelope encryption with a per-tenant data encryption key, the DEKs wrapped by a cell-level key encryption key held in OpenBao (a cell secret at MVP), ciphertext at rest in Postgres under RLS like any other tenant row. Decryption happens in-process at call time, the plaintext is never logged, never emitted in an event, never returned by an API (write-only fields; the API returns a fingerprint and a last-used timestamp), and never crosses a cell boundary. Rotation is customer-driven through `web-admin` with the old credential retained until the new one succeeds once. A credential failing authentication is disabled after a bounded number of attempts with a customer notification, so a rotated-and-not-updated credential does not become an outage for the tenant's integration and a lockout at their provider.

### 19.8.3 Configuration versus secrets

The distinction is drawn by consequence of disclosure, and the boundary is enforced by placement.

| Category | Lives in | Versioned by | Changed by |
|---|---|---|---|
| Platform configuration (replica counts, resource shapes, timeouts, feature defaults, retention defaults, node pools) | Helm values in git | Git | A PR and an ArgoCD sync |
| Tenant configuration (queues, skills, channels, business hours, SLA policies, statuses, dispositions, tags, custom fields, scorecards, prompts-by-reference, vertical packs, language policy) | `svc-config`, as tenant data | `svc-config`'s own versioning, with an audit trail | A tenant administrator, at runtime, with **no deployment** (§0.2 principle 1) |
| Jurisdiction policy (model allow-lists, residency rules, retention matrix) | `svc-compliance`, as versioned configuration, cell-scoped | Its own versioning | A privileged internal change with a compliance review, never a tenant |
| Platform secrets | SOPS → OpenBao | Git (ciphertext) / OpenBao versions | The secret runbook |
| Tenant secrets | `svc-integration` | Its own rotation records | The tenant |

Two rules keep the boundary clean: **no secret in `svc-config`** (enforced by a value-scanner on write, rejecting anything matching credential patterns), and **no tenant configuration in Helm values** (enforced in review — a tenant name appearing in `infra/` is a design failure, because it means that tenant's behaviour requires a deployment).

---

## 19.9 Observability in production

### 19.9.1 Collector topology

```
  every pod ──OTLP──► node collector (DaemonSet, per-node)
                            │  batching, resource detection, PII redaction filter
                            ▼
                    gateway collectors (2–3 per cell, Deployment)
                            │  tail sampling, cardinality control, routing
              ┌─────────────┼──────────────┬───────────────────┐
              ▼             ▼              ▼                   ▼
        SigNoz         SigNoz         Langfuse            GlitchTip
        (traces)      (metrics/logs)  (AI traces)        (exceptions)
              └──────────────┬────────────┘
                             ▼
                   ClickHouse (the same engine we already operate — §0.3)
```

Node collectors do cheap work only: batching, resource attribution, and a **redaction filter that runs before anything leaves the node**, stripping known PII patterns and any attribute on the deny-list from spans and logs. Gateway collectors do the expensive, stateful work: tail sampling, cardinality enforcement, and fan-out. Every cell has its own collector fleet and its own SigNoz; **telemetry does not cross a cell boundary**, because traces and logs contain customer content and §0.6 pins that content to its jurisdiction. The operational consequence is honest: there is no single pane of glass across cells. Cross-cell visibility is limited to a small set of exported, aggregated, PII-free SLI metrics that feed a global dashboard and the status page.

| Signal | Retention | Sampling |
|---|---|---|
| Traces | 15 days hot in ClickHouse, 90 days in R2 as compressed exports | Tail sampling: 100% of errors, 100% of traces breaching an SLO, 100% of AI turns with a guardrail trigger, 100% of voice sessions with a TTFAB breach, 100% of Tier-2/Tier-3 tool calls, 10% baseline, 0% of health-check and readiness probes |
| Metrics | 15 days at raw resolution, 13 months downsampled | No sampling; cardinality controlled instead (below) |
| Logs | 14 days hot, 90 days in R2 | 100% of warn and above; info sampled at 20% for high-volume paths; debug off in production and enabled per-service, per-tenant, time-boxed to 30 minutes by a flag |
| AI traces (Langfuse) | 30 days full, 12 months sampled at 5% | Post-guardrail content only. Langfuse is self-hosted precisely so that this data does not go to a US processor (§0.4) |

**Cardinality discipline, because this is where a self-hosted observability stack dies.** `tenant_id` is **not** a metric label. With hundreds of tenants and dozens of services, per-tenant labelling produces millions of series and the cost of the observability stack overtakes the cost of the platform. Instead: per-tenant analysis lives in ClickHouse over the event and interaction data, which is dimensioned for it; metrics carry service, cell, endpoint class, status class and a bounded `tenant_tier` label; and a recording rule maintains per-tenant SLI series for the top 50 tenants by volume plus every Enterprise tenant, which is where per-tenant alerting is actually needed. Telemetry volume at V1 reference load is budgeted at 60–120 GB/day per cell and is itself a monitored metric with an alert, because an uncontrolled log statement in a hot loop is a capacity incident.

### 19.9.2 Dashboards by audience

| Audience | Dashboard | Contents |
|---|---|---|
| On-call | **Triage** | One screen: SLO burn per service, error-budget remaining, active alerts, deploy timeline overlay, the four golden signals for the critical path, and the fail-closed services' block rates. Designed to be readable on a phone at 03:00 |
| Platform / SRE | Per-cell infrastructure | Node saturation per pool, Postgres (TPS, WAL rate, replication lag, bloat, connection saturation), ClickHouse (merge lag, disk, query latency), NATS (pending, redelivery, storage), Valkey, GPU utilisation, certificate expiry, backup freshness |
| Voice operations | Voice | Concurrent calls per cell and per carrier, TTFAB p50/p95 per country and per language, call failure rate per route, carrier cost per minute against plan, ASR/answer/abandon rates, transcode load, media node headroom |
| AI quality and cost | AI | Containment and escalation rate per intent per language, confidence distribution, guardrail trigger rate by class, hallucination proxy from production groundedness checks, cost per resolution against budget, token and cache-hit trends, prompt version in use, provider mix and fallback rate |
| Product / commercial | Business | Interactions by channel, Verified Resolutions (the billable unit), Resolution Ledger reconciliation status, per-tenant volume and unit cost, SLA attainment per tenant, agent occupancy and adherence at the aggregate level |
| Tenant-facing | In-product | Delivered through `web-supervisor` and `web-admin` from `svc-analytics`, not from SigNoz. Tenants never see the platform's internal telemetry |
| Executive / weekly | Health | DORA four, escaped-defect rate, flaky rate, SLO attainment, error-budget consumption, toil ratio, cost per interaction (Part XVIII §18.16) |

### 19.9.3 Alert catalogue

Severities: **P1** pages immediately, any hour. **P2** pages during the on-call window, otherwise queues to the next window. **P3** is a ticket. The catalogue is derived mechanically from §0.11 — every service's SLO produces a burn-rate alert — plus the specific conditions below that are not expressible as an SLO burn.

| Alert | Source | Condition | Sev | Route |
|---|---|---|---|---|
| SLO fast burn (any service) | Recording rule per §0.11 | 14.4× burn for 5 min | P1 for the 99.99% and 99.95% tier; P2 for 99.5% and below | On-call |
| SLO slow burn | Recording rule | 6× burn for 1 h | P2 | On-call queue |
| `gw-voice` TTFAB p95 breach | Voice pipeline spans | > 1,500 ms for 5 min, per country | P1 | On-call + voice channel |
| Call failure rate | `svc-telephony` | > 0.5% over 5 min | P1 | On-call |
| Carrier route down or one-way audio | Route probes | Any route failing for 2 consecutive probes | P1 | On-call |
| Toll-fraud burst / spend cap breach | `svc-telephony` | Cap hit, or spend rate > 3× trailing hourly | P1 | On-call + CTO (financial exposure) |
| `svc-guardrail` unavailable or p95 > 120 ms | Service SLI | 2 min | **P1 always** — it fails closed, so this is blocking customer contact | On-call |
| `svc-audit` write failure | Service SLI | Any rate > 0.01% | **P1 always** — it fails closed | On-call |
| Cross-tenant authorisation failure | `svc-identity` | **Any single event** | P1 | On-call + CTO. Treated as a potential breach until disproven, with the breach clock started by `svc-compliance` |
| Jurisdiction policy violation | `gw-llm` | **Any single event** | P1 | On-call + CTO |
| Undisclosed AI conversation | `svc-compliance` | Any AI session without a disclosure record | P1 | On-call + CTO (EU AI Act exposure) |
| Unmarked TTS output detected | Sampling probe | Any | P2 | AI owner |
| T4 generation attempt | `svc-ai-orchestrator` | Any | P2 | AI owner |
| Work item unrouted > 60 s without an overflow decision | `svc-routing` | Any | P1 | On-call |
| Offer-delivery channel degraded | `svc-realtime` (99.99% class) | p95 > 150 ms for 3 min | P1 | On-call |
| Postgres replication lag | CloudNativePG | > 30 s, or synchronous standby lost | P1 | On-call |
| Postgres connection saturation | Pooler | > 85% for 5 min | P2 | On-call |
| NATS consumer lag / pending growth | JetStream | Pending growing for 10 min, or redelivery > 1% | P2 | On-call |
| `job-ingest` freshness | `svc-analytics` | Event→queryable > 60 s for 10 min | P2 | Platform |
| ClickHouse disk | Node | > 80% | P2; > 90% P1 | Platform |
| Backup missed or unverified | Backup verifier | Any scheduled backup absent, or nightly restore verification failed | P1 — an unverified backup is the precondition for every worst case | On-call |
| Certificate expiry | cert-manager | 21 days (P3), 7 days (P2), 48 h (P1) | tiered | Platform |
| Media node headroom | Capacity metric | Concurrent sessions > 75% of measured ceiling | P2; > 90% P1 | On-call |
| GPU saturation | Node | Inference queue depth above threshold for 10 min | P2 | AI owner |
| LLM/STT/TTS provider degraded | `gw-llm` / `svc-speech` health | Error rate or latency triggering demotion | P2 (P1 if the fallback chain is exhausted) | On-call |
| Per-tenant budget hard-stop | `gw-llm` | Tenant hard-stopped | P3 + tenant notification | Commercial |
| Retention job failure | `svc-compliance` | Any action past its due date + 24 h | P2 | Platform + compliance owner |
| Resolution Ledger reconciliation variance | `svc-billing` | Any variance on billable counts | P2 | Commercial + platform. This is a revenue defect |
| DSAR SLA at risk | `svc-compliance` | 7 days before the statutory deadline | P2 | Compliance owner |
| Anomalous data egress | Object storage + trace audit | Egress volume or destination outside the declared profile | P1 | On-call + CTO |
| Deployment rollback fired | Argo Rollouts | Any automatic rollback | P2 | Engineer who deployed + on-call |

**Alert hygiene is a first-class obligation.** Every alert must be actionable, must name its runbook, and must have fired at least once in a drill. A monthly review deletes or re-tunes any alert that fired without leading to an action, and any alert with more than three false positives in a month is disabled until fixed. For a team of this size, alert fatigue is not an inconvenience — it is the mechanism by which the platform becomes unmonitored while appearing monitored. Target: **fewer than 2 out-of-hours P1 pages per month.** Exceeding that for two consecutive months is treated as a reliability defect requiring engineering time, not a staffing problem.

### 19.9.4 Runbook structure

Every runbook is a single markdown file in `docs/runbooks/`, written to be executed by someone who did not write it, at 03:00, from a phone, and has the same six sections: **Symptom** (what the alert says and what a user experiences); **Blast radius** (who is affected, which tenants, which cells, whether data is at risk); **Immediate mitigation** (the first three commands or actions, before any diagnosis — for a small team, stopping the bleeding precedes understanding); **Diagnosis** (the ordered checks, each with the expected healthy output); **Resolution** (the fix paths, including the "escalate to the vendor" path with contact details and account numbers); **Verification and follow-up** (how to confirm recovery, what to write down, whether a post-incident review is required). Every runbook is executed at least once before Production Entry, and a runbook not executed in six months is re-executed in a game day.

### 19.9.5 On-call for a small team, honestly

**A three-person team cannot run 24×7 follow-the-sun on-call. Any claim otherwise is a claim that will be tested at 03:00 and found false.** What we actually do:

| Stage | Coverage | Reality |
|---|---|---|
| MVP (3 people) | Business hours 07:00–19:00 East/South Africa time, Monday–Friday, one primary on a weekly rotation. Out of hours: a single shared alert number, P1 only, **best-effort acknowledgement within 60 minutes, no commitment.** Weekends: P1 best-effort, no rota | Honest position: 99.9% monthly availability allows 43 minutes of downtime per month. A single unattended 03:00 failure with a 60-minute human response consumes the entire month's budget in one event. Therefore **automation must handle the night**, and the contractual commitment at MVP is set accordingly |
| V1 (4–6 people) | Primary + secondary rota, 06:00–22:00 seven days, one week in three. Out of hours: primary carries the phone with a **30-minute P1 acknowledgement target**, compensated, with a mandatory recovery day after any night-time page | Sustainable because P1 frequency is engineered down to fewer than 2 per month, not because more hours are available |
| Enterprise / V2 | Genuine 24×7. Achieved either by two additional engineers (a real cost of roughly $6–10k/month fully loaded) or by an outsourced first-line NOC in Nairobi or Cape Town handling triage and runbook execution with escalation to us, at roughly $1.5–3k/month per follow-the-sun seat. The NOC option is materially cheaper and is the intended path, and it works only because the runbooks are written to be executed by someone who did not build the system | **The 99.99% voice commitment is not signed before this exists** (§0.11 makes it Enterprise-tier only; Part XVIII gate 6 criterion 5 makes staffing a gate condition) |

What substitutes for humans overnight, and must therefore be genuinely good: automated rollback on SLO burn (§19.5.4); self-healing (pod restarts, Postgres failover, carrier failover, LLM and speech provider failover, media node ejection with work-item re-queue); survival modes (`svc-routing` unavailable → answer and capture callbacks; guardrail unavailable → escalate to human; LLM chain exhausted → scripted apology and handover); admission control and load shedding rather than collapse; and per-tenant budget hard-stops so a runaway cost event cannot compound overnight. Every one of these is a chaos experiment in Part XVIII §18.10, and their existence is the actual reason a small team can make an availability commitment at all.

**Escalation policy.** Alert fires → page primary → acknowledgement expected within the window for the stage → at 2× the window, escalate to the secondary → at 3×, escalate to the CTO by phone. Any P1 lasting 30 minutes becomes a declared incident with an incident lead (the primary, unless they hand it over explicitly), a comms owner (the CTO for anything customer-visible), a status-page post within 20 minutes, and updates every 30 minutes. Any P1 involving customer data, cross-tenant access or a suspected breach escalates to the CTO immediately and starts the `svc-compliance` breach clock — the 72-hour regulatory clock does not wait for our diagnosis. Post-incident review within 5 working days, blameless, with actions assigned and tracked to closure; a review whose actions are still open at the next gate blocks that gate.

---

## 19.10 High availability

| Tier | Design | Survives | Does not survive | Recovery |
|---|---|---|---|---|
| **Stateless services** | ≥ 2 replicas (≥ 3 for critical-path and fail-closed), spread across nodes and, in `eu-1`, across sites; PDBs; readiness-gated rolling updates; retries with jitter and circuit breakers at the caller | Node loss, pod loss, rolling deploys, single-site loss (degraded capacity) | Total cell loss | Seconds. Nothing to recover |
| **`api-gateway` / edge** | Envoy on ≥ 3 replicas behind Cloudflare; in `za-1` behind an NLB; in `eu-1` behind OVH failover IPs with a health-checked VIP | Node loss, single-site loss | Cloudflare-wide failure (accepted, with a documented direct-origin bypass procedure) | Seconds |
| **Postgres** | CloudNativePG, 3 instances. **One synchronous standby (quorum ANY 1) plus one asynchronous.** In `eu-1` both same-site with the async replica also streaming to site B; in `za-1` the synchronous standby is in a second AZ | Instance loss with **RPO 0**; primary node loss with automated promotion in 20–40 s; `za-1` AZ loss with RPO 0 | Simultaneous loss of primary and sync standby; site loss in `eu-1` with RPO bounded by WAL shipping | 20–40 s automated failover. Write SLOs restored within 90 s. Applications reconnect through the pooler and do not restart |
| **Postgres, sync vs async — the decision and its consequence** | Synchronous replication **within a site or region**; asynchronous **across sites**. `eu-1`'s Gravelines↔Frankfurt link is ~7 ms round trip; a synchronous commit across it adds that latency to **every write**, against a `svc-conversation` write SLO of 150 ms p95 and a `svc-audit` write SLO of 100 ms p95 with fail-closed semantics. Paying 7–15 ms of commit latency on every audited state change to gain cross-site RPO 0 is the wrong trade, so cross-site RPO is delivered by WAL archiving instead (`archive_timeout` 30 s, continuous push to R2) | In-site: zero data loss. Cross-site: ≤ 5 min RPO, meeting the §0.11 V1 target | Cross-site RPO 0 | Site loss → restore/promote from WAL, minutes not seconds |
| **ClickHouse** | 2 nodes with replicated tables at V1 (single node at MVP and in `xx-1`) | Node loss with degraded query capacity | Both nodes | Rebuildable from the event archive: `job-ingest` replays from JetStream and the R2 archive. Hours, and **no OLTP impact** — dashboards degrade to "stale as of", which is a product behaviour, not an outage |
| **NATS JetStream** | 3 nodes, R3 streams, file storage on local NVMe | One node loss with no interruption; a partition with quorum on one side | Loss of two nodes (quorum lost — publishers reject, the outbox retains) | Automatic on node return. **JetStream is not the system of record**: the transactional outbox is, so an event backbone loss delays events, it does not lose them |
| **Valkey** | Primary + replica with automated failover, AOF `everysec` | Node loss | Simultaneous loss of both | Presence, routing state, rate limits and idempotency keys all rebuild from source. **At MVP the real exposure is BullMQ jobs**, which are genuine state: mitigated by AOF, by the `svc-sla` per-minute reconciliation sweep (§0.11) that converts a lost timer into a late notification rather than a lost obligation, and eliminated at V1 when Temporal moves durable orchestration onto Postgres |
| **Keycloak** | ≥ 2 replicas, Postgres-backed, tokens cached at the gateway | Node loss; a short Keycloak outage (existing tokens honoured to expiry, introspection served from cache) | A long outage blocks new logins | Minutes. **A Keycloak blip must not empty the contact centre**, and this is a chaos experiment |
| **Media / SFU — the hard one** | N+1 media nodes; sessions pinned to a node for their lifetime; dual Kamailio VIPs across nodes and sites so *signalling* survives independently of *media*; Cloudflare Realtime TURN for relay; smaller and more numerous media nodes to reduce blast radius | Kamailio node loss (established media unaffected, new-call window < 3 s); SFU node loss for WebRTC (clients reconnect and re-bridge, audible gap < 3 s p95, zero lost conversations) | **Loss of a media node with anchored PSTN legs drops those calls.** A call in progress cannot be rescheduled | Young legs re-INVITE; older legs re-queue as work items with `reason: media_node_loss`, so the customer is called back rather than lost. The SLO is expressed as call failure rate < 0.5%, not as zero — and that is the honest formulation |
| **GPU inference** | 1 node at V1 with commercial-provider fallback | Node loss for T1/T2 languages (falls back to commercial STT/TTS) | T3/T4 self-hosted-only languages lose AI capability and route to humans | Minutes to fall back, hours to replace hardware. The Speech Router's multi-vendor design (D2) is what makes a single GPU node tolerable |
| **Object storage** | R2 (multi-region by construction) plus a second provider for recordings | Provider-level incidents for reads of replicated objects | A long R2 outage exceeding the 90-minute media buffer | Recording uploads buffer locally; playback and export degrade with honest errors |

### 19.10.1 What a single bare-metal node failure actually costs

| | MVP (3 machines) | V1 (20 machines, `eu-1`) |
|---|---|---|
| General worker loss | Roughly one third of stateless capacity gone; surviving nodes absorb it if headroom holds, otherwise degraded latency. 2–5 minutes of rescheduling | Transparent. One of five, N+1 spare, no SLO impact |
| Data node loss | **Serious.** At MVP Postgres, ClickHouse, NATS and Valkey share nodes. Losing the Postgres primary node means promotion of the replica on another node: 20–60 s of write unavailability, RPO 0 if the sync standby survived. ClickHouse or NATS on that node means analytics degradation and event delay | Postgres promotes in 20–40 s with RPO 0; ClickHouse loses a replica; NATS keeps quorum. No customer-visible transactional impact |
| Media node loss | **Every live call on that node drops** — at MVP that could be all of them, since there may be only one media node. Work items re-queued, customers called back | One of three plus a spare: up to a third of live calls affected, within the 0.5% failure-rate budget for the window if concurrency is moderate; new calls unaffected |
| Full node loss with no spare | Hardware replacement lead time (§19.12.3): hours to days. At MVP a lost node is a degraded-capacity period measured in **days**, not minutes | N+1 per pool means the spare absorbs it immediately and the replacement restores N+1 |
| Honest summary | MVP tolerates a node failure with a **20–45 minute partial outage and days of reduced capacity**. This is compatible with a 99.9% monthly commitment only if it happens rarely, which is why MVP is sold with that commitment and not with 99.95% | V1 tolerates any single node loss transparently except for live calls on a lost media node. This is what the 99.95% V1 commitment rests on |

---

## 19.11 Disaster recovery

Targets: **RPO 5 minutes, RTO 60 minutes at V1** (§0.11). The table below states, per scenario, whether those targets are actually met — including the two cases where they are not.

| Scenario | Strategy | RPO | RTO | Meets the V1 target |
|---|---|---|---|---|
| **Pod / process loss** | Kubernetes reschedules | 0 | Seconds | Yes |
| **Node loss** | N+1 spare absorbs; stateful workloads fail over at the database layer | 0 | 20–60 s (minutes for a media drain) | Yes |
| **Rack / site loss (`eu-1` Frankfurt)** | Site B carries no control plane and no primary; losing it costs capacity and the async replica | 0 | Minutes (capacity reduction only) | Yes |
| **Rack / site loss (`eu-1` Gravelines — the primary site)** | Control plane and Postgres primary are both there. Recovery is a restore/promote at site B from WAL, then a control-plane rebuild | ≤ 5 min (WAL archive at 30 s cadence) | 45–90 min, of which the control-plane rebuild dominates | **Marginal.** This is the weakest point in the `eu-1` design and it is a consequence of keeping etcd quorum single-site. Mitigation at V1+: a pre-built, cold standby control plane at site B, reducing RTO to 25–40 min. Recorded as a known gap |
| **AZ loss (`za-1`)** | Surviving AZs absorb; Postgres promotes the synchronous standby; media capacity reduces and admission control engages | 0 | 5–15 min | Yes, comfortably — the AWS cell has the better story here |
| **Cell loss (`eu-1` entire)** | Non-localised tenants fail over to a buddy cell restored from backups; localised tenants take a declared outage, because moving their data would be a legal violation worse than the outage | ≤ 5 min | 60–120 min for the first tenants, longer for full capacity | **Partially.** RTO 60 min is achievable for the control plane and the priority tenant set; full restoration of a 20-machine cell is longer. The commitment is therefore stated as "RTO 60 min for restoration of service to contracted tenants", and the sequencing is in the runbook |
| **Cell loss (`xx-1` hard localisation)** | There is no lawful second location, and often no second facility in-country. Recovery is a rebuild in-country from in-country backups | ≤ 5 min | **4–24 hours** | **No.** This is stated plainly: a single-country cell in a jurisdiction with one viable facility cannot meet a 60-minute RTO, and the SKU's contract says so. Offering the standard RTO on a hard-localisation cell would be a commitment we would breach. Mitigation where the market allows it: a second in-country facility, priced into the SKU |
| **Provider loss (OVH account-level, or a region-wide provider failure)** | Rebuild in a different provider from git plus backups. OpenTofu's provider-variant modules exist precisely for this | ≤ 5 min | 8–24 hours | **No, and deliberately not.** A hot cross-provider standby doubles the infrastructure bill. The accepted position is a documented, rehearsed cold rebuild, exercised annually, with the measured wall-clock time published internally |
| **Data corruption (logical: a bad migration, a bad bulk update, an application defect)** | Targeted restore of the affected table or tenant from the pre-migration export (§19.6.4) or PITR to just before the event | Bounded by detection time, not by backup cadence | 30 min to hours | Yes for the targeted case; the risk is detection latency, which is why reconciliation sweeps run nightly |
| **Ransomware / malicious encryption** | Immutable backups: R2 object versioning plus object-lock retention (35 days) that our own operational credentials cannot delete; a separate credential set for backup deletion held under dual custody; restore into a clean, freshly-bootstrapped cell rather than into the compromised one | ≤ 5 min | 4–12 hours (a clean rebuild is mandatory, not optional) | No, and correctly so — restoring into a compromised cluster is not recovery |
| **Accidental deletion (a person, a script, a bad OpenTofu apply)** | Object versioning and soft-delete; `prevent_destroy` on stateful OpenTofu resources; ArgoCD prune disabled on the data tier; per-tenant logical exports retained 30 days; every destructive action audited | ≤ 5 min | Minutes to hours | Yes |
| **Key loss (age keys, OpenBao unseal, pgBackRest repository cipher)** | **Key loss is data loss.** Dual custody, offline copies, a key-custody register, and quarterly verification that each recorded copy is still readable | n/a | n/a | Prevention only. Quarterly key-restore verification is a scheduled task with a named owner, because an unverified key copy is indistinguishable from no copy |
| **Global registry loss** (which cell a tenant lives in) | The registry is replicated read-only into every cell and cached; a cell serves existing tenants indefinitely without it | 0 for serving | Minutes | Yes — this is what keeps §19.11.5 true |

### 19.11.1 Backup design

| Data | Mechanism | Schedule | Destination | Retention |
|---|---|---|---|---|
| Postgres | **pgBackRest** via CloudNativePG: full weekly, differential daily, incremental every 4 h, continuous WAL archive with `archive_timeout` 30 s | Continuous | R2 primary; a second S3-compatible provider (or in-country storage for `xx-1`) as secondary | 35 days PITR; monthly fulls retained 12 months |
| Postgres logical | Per-tenant logical export (for tenant-scoped restore and for pre-destructive-migration insurance) | Weekly, plus before every destructive migration | R2 | 30 days (90 for Enterprise tenants) |
| ClickHouse | Native backup to object storage, daily; **plus** the structural property that it is rebuildable from the event archive | Daily | R2 / in-country | 14 days of backups; the event archive is the real durability guarantee |
| NATS JetStream | R3 file storage in-cell; no external backup | — | — | Not backed up by design. The transactional outbox in Postgres is the source of truth for event emission, so JetStream is a transport, not an archive |
| Valkey | AOF `everysec` plus replica; RDB snapshot hourly to local disk | Hourly | Node-local, and R2 at MVP only while BullMQ holds real state | 24 h |
| Object storage (recordings, transcripts, attachments, exports) | R2 versioning plus object-lock retention; cross-provider replication for recordings only, since they are the irreplaceable artefacts and the cost of replicating everything is not justified | Continuous | Second provider | Per the tenant's retention class, enforced by `svc-compliance` |
| Configuration and IaC | Git, mirrored to a second git host | Continuous | Second host | Indefinite |
| Secrets | OpenBao snapshots (encrypted), plus the offline key custody | Daily | R2, encrypted with a key not stored in the cell | 30 days |
| Observability | Not backed up. Traces and logs are exported to R2 for their retention window and that export is the archive | — | R2 | 90 days |

### 19.11.2 Backup encryption and key custody

Every backup is encrypted at rest before it leaves the cell: pgBackRest with a repository cipher whose passphrase is held in OpenBao **and** in offline dual custody, and object-storage server-side encryption as a second layer. The essential rule, stated because it is the one people get wrong: **the key required to restore a cell must not exist only inside that cell.** For non-localised cells the offline custody copies live in two separate physical locations. For hard-localisation cells the custody copies must remain in-country, which means dual custody within the jurisdiction and a contractual acknowledgement that we cannot recover that cell from outside it.

The key-custody register lists, for every key: purpose, cell, algorithm, creation date, rotation due date, every custody location, and the date each copy was last verified readable. It is reviewed at every gate and verified quarterly.

### 19.11.3 Restore testing cadence

| Test | Frequency | Scope | Pass criterion |
|---|---|---|---|
| Automated restore verification | **Nightly**, every cell | Latest backup restored into an isolated namespace with egress blocked; row counts, checksums, and an application smoke test against the restored database | Green, or a P1 — an unverified backup is the precondition for every worst case |
| Targeted tenant restore | Monthly | One tenant's data restored in isolation without affecting others | Completed within RTO; no impact on other tenants |
| PITR drill | Monthly | Restore to a timestamp 20 minutes past, with an injected logical-corruption event to recover from | Correct state at the target timestamp; data-loss window documented |
| Full cell restore game day | Quarterly | A complete cell rebuilt into fresh infrastructure from git plus backups, timed | Under 8 hours; the measured time becomes the published internal figure |
| Cross-provider rebuild | Annually | `eu-1` rebuilt at a different provider | Completed; time measured; provider-variant OpenTofu modules proven |
| Key-restore verification | Quarterly | Every recorded custody copy read and validated | All copies readable |
| Unannounced DR exercise | Annually | On-call responds cold to a simulated cell loss using only the runbooks | Recovery achieved; every runbook defect corrected within a week |

### 19.11.4 Cross-cell independence

**No cell may depend on another cell to serve traffic.** The only shared components are the global tenant→cell registry (replicated read-only into each cell and cached, so registry unavailability cannot stop an existing tenant), the CI/CD pipeline (not in the serving path — a cell serves indefinitely without it), and the container registry (mirrored per cell, so an image pull failure cannot stop a running cell or block a restart). ArgoCD living in `eu-1` is a deployment dependency, not a serving dependency, and `za-1`'s standby ArgoCD covers the case where a deployment is needed while `eu-1` is unavailable.

Data never crosses a cell boundary except by an explicit, audited, lawful mechanism (a tenant migration between cells, executed as a project with consent and a data-flow record). Failover of a non-localised tenant to a buddy cell is a **restore from backup into that cell**, not a live replication stream — because a live cross-cell replication stream is exactly the cross-border data flow that D4 forbids for the tenants who matter most, and maintaining two mechanisms is worse than maintaining one.

### 19.11.5 DR runbook outline

Every DR runbook follows this structure, and the cell-loss version is the reference implementation:

1. **Declare.** Who declares a disaster (CTO, or the on-call primary if the CTO is unreachable within 15 minutes), and what makes this a disaster rather than an incident (an expected recovery time exceeding 60 minutes, or confirmed data loss).
2. **Communicate first.** Status page within 20 minutes; direct notification to affected tenants; a holding statement that does not speculate on cause or duration. Start the `svc-compliance` breach clock if customer data may be affected.
3. **Assess scope.** Which cells, which tenants, which data classes, whether the failure is contained; confirm the backup set to be used and verify its integrity **before** relying on it.
4. **Decide the recovery target.** Rebuild in place, rebuild in a new location with the same provider, or rebuild at a different provider. For a localised cell, only in-jurisdiction options exist and the decision is therefore short.
5. **Sequence tenants.** Contracted tenants by tier first, then by volume. This ordering is agreed commercially in advance, because deciding it during an incident is how a small team spends 40 minutes on a phone call instead of on a restore.
6. **Execute the bootstrap.** §19.4.5 phases B–D, with the data-tier restore substituted for wave 4's fresh initialisation. This is why the bootstrap runbook and the DR runbook are the same procedure with one step changed, and why exercising one exercises the other.
7. **Verify.** Data integrity checks, reconciliation between Postgres and ClickHouse, tenant isolation probe, a test call, a synthetic journey per channel, residency verification. **No traffic is admitted before the isolation probe and the residency check pass** — restoring quickly into a state that leaks data across tenants is worse than staying down.
8. **Cut over.** DNS, carrier routes, tenant registry entries. Admit traffic progressively, watching for saturation on freshly-restored, cold-cache infrastructure.
9. **Reconcile.** Identify and account for everything lost inside the RPO window: in-flight conversations, unrecorded calls, unbilled resolutions, missed SLA obligations. Produce a per-tenant impact statement. This step is frequently skipped and it is the one customers actually care about afterwards.
10. **Review.** Post-incident review within 5 working days; measured RPO and RTO against target; runbook corrections merged in the same PR as the review; a customer-facing summary for affected tenants.

---

## 19.12 Capacity management

### 19.12.1 Leading indicators

Trailing indicators (a saturated node, a breached SLO) are too late when the remedy has a lead time measured in days.

| Indicator | Source | Watch level | Action level |
|---|---|---|---|
| Node pool CPU p95 (7-day) | Node metrics | 50% | 60% → order |
| Node pool memory working set | Node metrics | 65% | 75% → order |
| Postgres write TPS and WAL generation rate | CloudNativePG | 55% of measured ceiling | 70% |
| Postgres connection saturation and table bloat | Pooler, `pg_stat` | 65% / bloat > 25% | 80% / bloat > 40% |
| ClickHouse disk and merge lag | ClickHouse | 65% disk | 75% disk, or persistent merge lag |
| Media concurrent sessions vs **measured** ceiling | Capacity metric | 60% | 75% → order; 90% → P1 |
| Transcode ratio (fraction of legs requiring G.711↔Opus) | `gw-voice` | Rising trend | A new carrier without Opus is a capacity event, and the negotiation lever is in Part VI |
| NATS pending and storage | JetStream | 40% storage | 60% |
| GPU utilisation and inference queue depth | Node, KEDA | 55% | 70% → order (long lead time) |
| Agent seats provisioned vs licensed | `svc-identity` | — | Drives `svc-realtime`, `svc-presence` and Keycloak sizing |
| Interaction volume growth, 28-day trailing | `svc-analytics` | Any 30-day projection crossing 70% of a pool | Trigger a capacity review |
| Cost per interaction | Part XX model | Rising for two consecutive months | Rightsizing or design review |

### 19.12.2 Step-function thresholds

Bare metal does not scale continuously; it scales in machines. The thresholds below are derived from the measured per-unit resource profiles in Part XVIII §18.9.4, and each is a step in the Part XX cost model.

| Step | Trigger | Add | Lead time to plan for |
|---|---|---|---|
| General worker | Pool CPU p95 > 60% for 7 days, or a 30-day projection crossing 70% | 1× RISE-L | 3–10 days |
| Media node | Concurrent sessions > 75% of measured ceiling, or transcoded-leg share rising past the node's CPU budget | 1× media node (and re-check the SBC pool) | 3–10 days |
| Data node | Postgres write TPS > 70% of measured ceiling, or ClickHouse disk > 75% | 1× data node, then rebalance | 5–15 days (higher-spec, more often out of stock) |
| GPU node | Inference queue depth sustained, or a new self-hosted language going live | 1× GPU node | **2–4 weeks** |
| SBC node | CPS approaching the tested Kamailio ceiling, or a third site | 1× SBC node | 3–10 days |
| Postgres vertical | Write ceiling reached with the schema already optimised | Larger data node, or a tenant promoted to a dedicated cluster (§0.6's promotion path, which needs **zero application code change**) | 5–15 days |
| Cell split | Cell approaching 2× reference load, or a residency trigger | A new cell (§19.4.5) | 8–10 working days engineering, plus carrier and legal lead time |

### 19.12.3 Lead time — the real constraint on bare metal

This is the material difference between our substrate and a cloud one, and it must be planned for rather than discovered.

| Situation | OVH bare metal | AWS `af-south-1` |
|---|---|---|
| Standard in-stock configuration (RISE-L class) | Delivery typically hours to 72 h; occasionally same-day | Minutes |
| High-memory or high-disk configuration | Days to 2 weeks; frequently out of stock in the preferred datacentre | Minutes, subject to capacity |
| GPU | 2–4 weeks, and sometimes unavailable at any price | Minutes to hours, subject to quota, and expensive |
| Hardware failure replacement | RMA and re-provision: hours to days, and the node comes back empty | Instant (replace the instance) |
| Consequence | **Capacity must be ordered before it is needed, and a spare must already be paid for** | Reactive scaling is viable |

The policy that follows: **N+1 per pool, funded.** One idle general worker, one idle data node, one idle media node in `eu-1` at V1 — roughly $500/month of deliberately idle hardware. That is not waste; it is the price of a 60-minute recovery from a hardware failure on a substrate whose replacement lead time is measured in days. It is also the burst capacity for an unforecast spike, and the staging-expansion target for a gate event.

### 19.12.4 Headroom policy and the burst strategy

| Resource | Headroom at all times | Burst path when bare metal cannot be provisioned in time |
|---|---|---|
| Stateless compute | 40% at forecast 90-day peak | **Rented cloud nodes joined to the cluster as a `burst` pool** (OVH Public Cloud in the same datacentre for lowest latency, or `af-south-1` on-demand for `za-1`), pre-built node image, pre-registered join token, tainted so only explicitly-tolerating stateless, non-residency-bound workloads land there. Time to capacity: **under 20 minutes**, rehearsed quarterly. Cost premium roughly 2–3× per unit, which is acceptable for days and unacceptable for months |
| Voice concurrency | **30% reserved at all times, and admission-controlled** | **Voice cannot be burst to rented cloud capacity economically or acceptably**: egress charges on RTP, jitter across an unpinned network path, and the TTFAB budget's intolerance for an extra hop all forbid it. Therefore voice capacity is *reserved ahead*, and when the reserve is exhausted the response is admission control (queue, callback offer, or carrier-level busy) rather than a hasty expansion. This is the one place where we deliberately shed load rather than scale |
| Postgres write | 30% | No burst path. Vertical growth or tenant promotion to a dedicated cluster, both with lead time. This is why the write-ceiling indicator has a watch level at 55% |
| ClickHouse | 25% disk, 40% CPU | Shed by shortening hot retention (older data is already in R2) — a configuration change, minutes |
| GPU | 30% | **No burst path at all.** Fallback is the commercial provider tier via the Speech Router, which costs more per minute but is instantly available. The strategic consequence: the self-hosted model programme must always keep a commercial fallback configured for every T1/T2 language, and for T3/T4 languages where none exists, exhaustion means routing to humans |
| Object storage | Unbounded | R2 scales; the constraint is cost, governed in §19.13 |

---

## 19.13 Cost governance in operations

Part 0 §0.2 principle 8 gives every service a cost-per-unit budget and Part XX holds the model. This section is the operational discipline that keeps reality attached to it.

### 19.13.1 Attribution

Bare metal presents a genuine attribution problem: OVH sends one invoice per machine and no per-pod bill exists. Our approach:

| Layer | Method |
|---|---|
| Fixed infrastructure | Node cost is allocated across workloads by **requested** resources (the scheduling reservation is the real consumption of a fixed asset), with idle capacity booked to a platform overhead line rather than smeared across services — smearing hides the cost of idleness, which is the number the headroom policy needs to be judged against |
| Cluster-level tooling | An OpenCost-class allocator configured with our actual node prices, producing per-namespace, per-service and per-workload-class daily cost |
| Variable third-party cost | Metered at source and attributed to tenant and organisation directly: carrier minutes (`svc-telephony` CDRs), LLM tokens (`gw-llm` accounting), STT/TTS minutes (`svc-speech`), WhatsApp template fees and SMS segments (`gw-channel`), object-storage operations and storage (`svc-recording`), egress. These are the lines that move, and they are already instrumented because `svc-billing` needs them for the Resolution Ledger |
| Labels | Every workload carries `cell`, `plane`, `service`, `environment`. Every metered event carries `tenant_id`, `organization_id`, `cell`, `jurisdiction` |
| Output | Two views: **cost per cell per month** against plan, and **cost per interaction / per resolution / per minute per tenant** against the Part XX budget. The second is the one that determines whether D6's pricing works |

### 19.13.2 Budget alerts

Alerts are placed on the **variable** lines, because fixed hardware cannot spike and a budget alert on a fixed cost is noise. Per-cell monthly budgets for carrier spend, model spend, speech spend, messaging fees and object storage, each with a soft warning at 80% of plan and an investigation trigger at 100%; per-tenant budgets enforced in-band by `gw-llm` (soft-warn then degrade to a cheaper model tier, per §0.10.9) and by `svc-telephony` (hard stop on voice, because a PSTN minute cannot be degraded and an uncapped dialler is an unbounded liability); and an anomaly alert on any variable line exceeding 3× its trailing hourly rate, which catches a runaway loop within the hour rather than at month end.

### 19.13.3 Rightsizing and idle resources

| Practice | Cadence |
|---|---|
| Resource-request rightsizing from observed p95 plus 20% | Monthly, automated recommendation, applied by PR |
| Node-pool composition review | Quarterly, against the step-function thresholds |
| Retention review (traces, logs, hot ClickHouse partitions, recordings beyond their retention class) | Quarterly; storage is the line that grows silently |
| Preview environments | TTL 72 h or PR close, enforced by a controller |
| Development cluster | Scaled down outside 06:00–20:00 on weekdays, and at weekends; the data tier stays up because rebuilding it costs more engineering time than it saves in hardware that is already paid for |
| Staging | Data tier scaled down at weekends **except** when the Friday-night soak is scheduled, which takes precedence — an environment saving that invalidates a gate test is a false economy |
| Idle GPU | Never left idle: outside serving hours it runs self-hosted model fine-tuning and eval batches, which is the highest-value use of hardware we have already bought |
| Orphan sweep | Weekly: unattached volumes, unreferenced object-storage prefixes, dangling images, forgotten test instances, unused rented burst nodes. Cross-checked against the OpenTofu inventory (§19.4.4) |
| Idle-resource policy | Any resource with no traffic for 14 days is flagged with a named owner; unclaimed after 7 days it is destroyed. The exception is the funded N+1 spare, which is idle by design and is booked as such |

---

## 19.14 Deployment maturity by stage

Honesty about MVP matters most here, because the gap between the V1 architecture described above and what actually exists at MVP is large, and pretending otherwise leads to designs that assume capacity nobody has bought.

| Dimension | **MVP** | **V1** | **V2** | **Enterprise** |
|---|---|---|---|---|
| Cells | `eu-1` only | `eu-1` + `za-1` + `ke-1`/`ng-1` satellites | Add `eg-1`; a second full cell where contracts justify it | Dedicated cells and `xx-1` hard-localisation cells on contract |
| `eu-1` machines | **3** | 20 (incl. N+1 spares and 1 GPU) | 28–35 | Per contract |
| MVP footprint, exactly | Node A: k3s server + all stateless services. Node B: Postgres primary + ClickHouse + NATS + Valkey. Node C: Postgres sync standby + Kamailio + LiveKit + media workers + AI agents. Plus a small VPS as a second k3s server for control-plane sanity and as the bastion. R2 for objects and backups | Full §19.2.1 topology | Two-site symmetric, cold standby control plane at site B | Multi-carrier, multi-site media; dedicated tenant clusters |
| Control plane | 1 k3s server + 1 small second server (no true quorum) | 3 servers, quorum, single-site | 3 + a cold standby set at site B | Per cell |
| Postgres | 2 instances, sync standby, RPO 0 within cell | 3 instances | 3 + a delayed replica for logical-corruption recovery | Dedicated clusters for large tenants |
| ClickHouse | 1 node, shared box | 2 nodes replicated | Sharded | Sharded per cell |
| Media | 1 node, ~300–600 concurrent legs | 3+1 nodes, 5,000 concurrent | 6+ nodes, multi-site | Multi-site, multi-carrier, per-country satellites |
| GPU / self-hosted speech | **None.** Commercial providers only, which means the T4-voice languages are simply not offered at MVP — and §0.9's tier registry makes that a machine-readable product statement rather than a disappointment discovered in a demo | 1 GPU node, first self-hosted TTS languages | 2+ GPU nodes, full self-hosted tier | Per cell |
| Orchestration | BullMQ (TS) + `taskiq` (Python) on the same Valkey, per §0.3, with the accepted dual-queue cost | **Temporal** self-hosted on Postgres, unifying both | Temporal, multi-namespace | Temporal per cell |
| Secrets | SOPS + age + External Secrets | **OpenBao** per cell | OpenBao with automated rotation | Customer-managed keys where contracted |
| Search | Postgres FTS | Typesense self-hosted | Typesense clustered | Per cell |
| Progressive delivery | Rolling updates plus feature flags; canary on `api-gateway` only | Full §19.5.3 per service class | Automated analysis with wider metric sets | Per-tenant canary cohorts |
| Staging | Shared with development on the same three machines, distinguished by namespace — genuinely inadequate, and the compensating control is a very heavy PR pipeline | Dedicated reduced-scale staging (§19.1.1) | Same, plus routine burst-to-full for gates | Same |
| Observability | SigNoz single node on the data box; Langfuse alongside; sampling aggressive | Full collector topology, per-cell SigNoz + Langfuse | Longer retention, cross-cell aggregate SLI export | Per-cell, customer-visible SLA reporting |
| On-call | Business hours, best-effort out of hours | 06:00–22:00 rota, 30-min P1 out of hours | Extended rota | 24×7, NOC-assisted |
| Availability commitment | **99.9% monthly platform** | **99.95% platform**; RPO 5 min / RTO 60 min | 99.95% + improved DR RTO | 99.99% voice, once demonstrated over 90 days |
| Infrastructure run rate (`eu-1`) | ~$600–800/month | ~$3,100–3,900/month | ~$5,500–7,000/month | Per contract |
| Single-node failure cost | 20–45 min partial outage, days of reduced capacity | Transparent, except live calls on a lost media node | Transparent | Transparent |

The MVP footprint is chosen so that every architectural boundary that matters later is **already real**: three Kubernetes nodes rather than Docker Compose, a genuine Postgres replica rather than a single instance, real RLS, real NATS, real Kamailio and LiveKit, the same charts and the same ArgoCD. What is missing at MVP is redundancy, GPU capacity, a separate staging environment and out-of-hours humans — all of which are purchases, not rewrites. That is the whole point of the design: **the path from MVP to V1 is a procurement exercise and a set of replica-count changes, not an architecture change.**

---

## 19.15 Runbook index

Every runbook below must exist, must name its alert, and must have been executed at least once before Production Entry (Part XVIII §18.13.5, criterion 16). Owners are the platform engineer unless stated.

| # | Runbook | Scope |
|---|---|---|
| **Deployment and release** | | |
| 1 | Deploy a service to production | The normal path: bump, approve, watch, verify |
| 2 | Roll back a service | Chart rollback, image rollback, and the frontend pointer swap |
| 3 | Roll back a prompt or model version | The one-API-call path in `svc-aiops` and the verification that traffic moved |
| 4 | Emergency hotfix under a freeze | Minimal-diff path, approvals, and the mandatory follow-up |
| 5 | Apply a migration out of band | When and how, plus the abort criteria |
| 6 | Roll back a migration | Compensating migration, targeted restore, PITR — in that order |
| 7 | Kill-switch operation | Disabling a channel connector, a carrier route, AI on a queue, gamification accrual, a campaign |
| **Cell operations** | | |
| 8 | Bootstrap a new cell | §19.4.5, all six phases |
| 9 | Bootstrap a satellite | The reduced variant, target 2 days |
| 10 | Decommission a cell or satellite | Tenant migration, data destruction with evidence, key destruction, registry removal |
| 11 | Migrate a tenant between cells | Consent, data-flow record, export, import, verification, cutover, rollback window |
| 12 | Promote a tenant to a dedicated database or cell | The §0.6 zero-code-change promotion path |
| 13 | Add a node to a pool | Provision, verify hardware, join, label, taint, rebalance |
| 14 | Drain and replace a media node | The 60-minute drain discipline (§19.3.4) |
| 15 | Add rented burst capacity | The 20-minute path, with the taint and toleration discipline |
| **Data tier** | | |
| 16 | Postgres failover and failback | Automated path, manual path, and verification |
| 17 | Postgres restore and PITR | Full cluster, single table, single tenant |
| 18 | Postgres major-version upgrade | The one legitimate maintenance window |
| 19 | ClickHouse node loss and rebuild-from-events | Including the honest staleness communication |
| 20 | NATS quorum loss and recovery | Outbox drain, replay, idempotency verification |
| 21 | Valkey loss | State rebuild, BullMQ job reconciliation at MVP, SLA sweep verification |
| 22 | Backup verification failure | What to do when the nightly restore fails, which is a P1 |
| 23 | Object-storage outage | Buffer management, the 90-minute window, and recording-mandatory tenant refusal |
| **Voice and channels** | | |
| 24 | Carrier outage or degradation | Failover, spend override, customer communication |
| 25 | One-way audio investigation | The RTP-flow diagnosis path |
| 26 | Onboard a new carrier | Commercials, KYC, trunk, test scenarios added to the permanent suite |
| 27 | Kamailio node failure and VIP shift | |
| 28 | LiveKit SFU/SIP node failure | Re-INVITE and work-item re-queue verification |
| 29 | Toll-fraud incident | Cap enforcement, blocking, carrier notification, cost recovery |
| 30 | Channel provider outage (WhatsApp, social, SMS, email) | Queueing, retry to 24 h, customer communication |
| 31 | Recording pipeline failure | Buffer, backlog drain, and the mandatory-recording refusal path |
| **AI** | | |
| 32 | LLM provider outage or degradation | Fallback chain, then degrade-to-human verification |
| 33 | Speech provider outage | Router failover, self-hosted fallback, T3/T4 consequences |
| 34 | GPU node loss | Commercial fallback, language capability downgrade, tier registry update |
| 35 | Guardrail unavailable | The fail-closed path, and how to verify it is genuinely closed |
| 36 | AI quality incident | Containment/escalation shift, shadow comparison, prompt rollback, dataset item creation |
| 37 | Prompt-injection incident | Containment, corpus update, tenant notification if data was exposed |
| 38 | Per-tenant model budget exhausted | Degradation path and commercial escalation |
| **Platform and security** | | |
| 39 | Cross-tenant access incident | **Treated as a breach until disproven**: containment, forensics, breach clock, regulator and customer notification |
| 40 | Jurisdiction policy violation | Containment, scope of exposure, notification, remediation |
| 41 | Secret exposure and rotation | Rotate, revoke, audit for use, notify |
| 42 | Break-glass production access | Dual approval, time-boxed credential, audited session |
| 43 | Certificate expiry or renewal failure | Manual issuance path |
| 44 | Keycloak outage | Token-cache survival, login restoration |
| 45 | DDoS or abusive traffic | Cloudflare controls, rate limits, tenant-level shaping |
| 46 | Ransomware response | Isolate, preserve, rebuild clean, restore from immutable backups |
| 47 | Suspected data breach | The §0.11 one-minute breach-clock start, evidence preservation, 72-hour regulatory path, `svc-compliance` artefacts |
| **Compliance and commercial** | | |
| 48 | DSAR fulfilment | Access, portability, erasure, with the independent verification sweep |
| 49 | Legal hold application and release | |
| 50 | Retention job failure | Catch-up within the 24-hour window, and evidence |
| 51 | Resolution Ledger dispute | Evidence retrieval, reconciliation, correction as an entry never a deletion |
| 52 | Analytics ↔ OLTP variance | Diagnosis and correction path |
| **Incident management** | | |
| 53 | Incident declaration and communication | Severity, roles, status page, cadence |
| 54 | DR declaration and cell recovery | §19.11.5 |
| 55 | Post-incident review | Template, timelines, action tracking |
| 56 | Game day execution | Scope, abort criteria, reporting, mandatory runbook correction |
