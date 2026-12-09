# PART IX — WORKFORCE MANAGEMENT

**Owning service:** `svc-wfm` (Plane 6, Python per §0.3). **SLOs (§0.11):** availability 99.5%; forecast run < 5 min per 10k intervals; forecast MAPE < 15% at 4-week horizon. **Canonical events (§0.7):** `akili.wfm.forecast.published`, `akili.wfm.adherence.breached`. Part 0 wins on any conflict; contradictions found while drafting were reported separately as ADR candidates.

---

## 9.1 Why WFM exists here, and what depends on it

WFM is the only capability in this blueprint where an incumbent publishes a defensible per-seat price for *mathematics* rather than a licence. Amazon Connect — the platform Part 0 names the real price floor — has no seat licence at all, yet charges **$27 per agent forecasted or scheduled per month** and **$12 per agent evaluated per month** ([AWS pricing appendix](https://aws.amazon.com/products/connect/customer/pricing/appendix/)). Kore.ai charges **$30/agent/month** for WFM; Zendesk bundles WEM at **$50/agent/month**. Those are the only three published WFM rates in the entire vendor survey, and §1.4 of the research concludes directly: *"an integrated WFM+QA module is where seat pricing is defensible."*

The second argument is retention, quantified. Occupancy above **85%** *"reliably triggers CSAT decline and a spike in agent attrition within 90 days"*; teams targeting **78%** *"retain agents roughly 20 percent longer"* ([Lorikeet](https://www.lorikeetcx.ai/articles/contact-center-benchmarks); [CallForce](https://callforce.global/blog/call-center-occupancy-rate-shrinkage/)). Against BPOs running 30%+ annual attrition, and **CCI Global allocating ~38% of a $378m programme — roughly $144m — specifically to AI, automation and CX technologies across South Africa, Kenya, Rwanda, Ethiopia, Ghana, Botswana and Egypt** ([source](https://contactcentertechnologyinsights.com/news/cci-global-378-million-africa-expansion-investment)), the research's verdict stands: *"a WFM module that demonstrably lowers attrition is worth more per seat than a dialler."* The buyers are assembled and multi-country — CCI Global ~15,000 staff growing 15–20% annually across seven countries; iSON Xperiences **18,000 employees, 19 countries, 37 delivery centres**; South Africa adding **8,180 net new international jobs in one quarter, 90% youth** — and neither Genesys (Cape Town is a *media satellite* only) nor NICE (South Africa instance only) can plan across that footprint.

**Pricing.** The §3 seat envelope is **$15–45/agent/month**, 3–8% of a fully-loaded agent cost of $450–650 (R8,500–R12,000). Connect's $27 alone would consume 60–180% of it. Therefore: WFM at **$5–9/agent/month**; WFM+QA bundled at **$9–14**, undercutting Connect's combined $39 by ~3×; multi-country capacity planning as a quoted Enterprise SKU. Local currency per D6 (ZAR, KES, NGN, EGP, MAD, GHS).

### Dependency map

| Direction | Counterparty | What flows |
|---|---|---|
| Consumes | `svc-analytics` | Interval aggregates: offered, handled, abandoned, AHT decomposition, concurrency, wait-time distributions |
| Consumes | `svc-routing` | `akili.routing.work_item.*`, `akili.routing.queue.overflowed`; queue and skill topology |
| Consumes | `svc-presence` | `akili.agent.state.changed`, `akili.agent.capacity.exhausted`; concurrency limits, live occupancy |
| Consumes | `svc-conversation` | Session boundaries for digital AHT and concurrency reconstruction |
| Consumes | `svc-ticket` | Deferred arrival, status transitions, resolution — backlog dynamics |
| Consumes | `svc-ai-orchestrator`, `svc-billing` | `akili.ai.session.started`, `akili.ai.resolution.claimed`, `akili.ai.handover.requested`, `akili.billing.resolution.recorded` |
| Consumes | `svc-config`, `svc-identity` | Queues, skills, channels, business hours, goals, calendars, language tiers; roster, teams, `organization`, contract type |
| Produces | `svc-routing` | Scheduled availability and on-shift skills: `akili.wfm.schedule.published`, `akili.wfm.agent_availability.changed` |
| Produces | `web-agent` / `web-supervisor` | Own roster, breaks, swaps, leave, overtime offers / intraday, adherence, approvals, recommendations |
| Produces | `svc-qa` | Coaching and calibration slots: `akili.wfm.coaching_slot.reserved` |
| Produces | `svc-gamification` | Adherence as a **bounded, guard-railed** input only (§9.8) |

**Hard rule.** `svc-routing` carries 99.99% availability, `svc-wfm` 99.5%. A 99.5% dependency cannot sit synchronously inside a 99.99% path. Schedule-derived availability is therefore **projected into `svc-presence` and `svc-routing` as cached state on publication**, valid until superseded; if `svc-wfm` is entirely down, routing continues on the last published schedule indefinitely. Nothing on the contact path ever calls `svc-wfm` synchronously.

---

## 9.2 Data foundation

Forecasting is a data-quality problem wearing a mathematics costume. Nearly every failed WFM deployment traces here, not to §9.3.

**Interval model.** Default **15 minutes**, configurable to **5 / 15 / 30 / 60**. Five minutes is for high-volume voice with sharp peaks (iGaming fixtures, telco outages) and is only defensible above ~200 contacts/hour per queue; 30 minutes loses peak definition and under-staffs the peak; 60 minutes is for budget horizons only and must never drive schedule generation. Intervals are stored in **UTC with an explicit IANA site time zone**, never local wall time, with offset and DST flag persisted per row so 23- and 25-hour local days are representable and historical offsets survive tzdata updates. Morocco's Ramadan-linked DST suspension is a live case.

| Measure | Grain | Source | Note |
|---|---|---|---|
| Offered contacts | interval × queue × channel × language × required-skill set | `svc-routing` | *Offered* = enqueued and eligible. The forecast target. |
| Handled; abandoned **with wait-time distribution**; short abandons; answered wait percentiles | same, plus wait buckets | `svc-routing` | The abandon wait-time distribution is the **sole** input to Erlang A patience fitting (§9.4). Storing only a count destroys that. Short abandons (< 5 s default) excluded from the rate, retained for audit. |
| **AHT decomposed: talk + hold + wrap** | interval × queue × channel; mean, p50, p90 | `svc-conversation`, `gw-voice` | A single AHT number cannot be diagnosed or re-forecast when one component moves |
| Concurrency realised; `concurrency_cost` realised | interval × agent × channel; per work item | `svc-presence`, `svc-routing` (§0.8) | Actual simultaneous work items, not configured limits; capacity actually consumed |
| Deferred arrival, completion, backlog snapshot | interval × queue × type × age bucket | `svc-ticket`, `svc-email` | Backlog cannot be reconstructed from arrivals minus completions once merges and splits occur |
| Agent-state series | agent × state × start/end, **contiguous** | `svc-presence` | No gaps, no overlaps, covering the logged-in period exactly — a hard invariant |
| AI containment | interval × intent × language | `svc-ai-orchestrator` | Verified / Contained / Assisted per §0.14 |
| Scheduled state; shrinkage actuals | agent × interval × activity code | `svc-wfm` | The adherence comparand; realised shrinkage, not assumed |

**Quality and gaps.** A missing interval is marked `gap` and **never imputed as zero** — a zero is a business fact ("closed"), a gap is not, and conflating them teaches the model that Sundays are quiet when the feed was down. Partial intervals are flagged and excluded from training. Outliers are marked by robust seasonal MAD and excluded **only with a reason code**; unexplained exclusion is how a forecaster launders a bad model. Agent-state contiguity violations are rejected on ingest and alarmed, because adherence cannot be computed on a broken series. A queue or skill topology change emits a **structural break marker** from the `svc-config` version diff — history before a queue split is not comparable to history after it. Intervals are provisional for 4 hours (configurable) then final; training reads only final data, intraday reads provisional and re-reads, and re-aggregation invalidates downstream forecast versions.

**Minimum history**, stated explicitly at onboarding because it is the commonest source of disappointment: intraday shape 3 weeks; intra-week seasonality 6–8 weeks; reliable weekly volume 13 weeks (two month-end and payday cycles); trend 26 weeks (below which trend and seasonality are not separable); **annual seasonality and holidays 2 years, 3 preferred** (one prior Ramadan is a single data point); AHT 8 weeks plus a change-control process; deferred backlog dynamics 12 weeks. Below 3 weeks `svc-wfm` refuses to publish and exposes a **seeded profile** — an industry template scaled to observed daily volume, labelled `provisional_template` in record and UI, never called a forecast, and outside the MAPE SLO.

---

## 9.3 Forecasting

### 9.3.1 Decomposition

Volume decomposes at grain (queue × channel × language × skill set) into trend; annual seasonality indexed by day-of-year *and* movable/lunar features; intra-week multipliers; and an intra-day profile per day-of-week and channel — with the refinement that day-of-week and intra-day **interact** (Monday's 09:00 peak is not Saturday's 09:00 scaled). Digital channels are flatter than voice and shift later into the evening; email flatter still. Multiplicative on volume; additive for events that create rather than redistribute demand.

Below roughly 20 contacts per peak interval, multiplicative decomposition is unstable: aggregate to the parent queue, forecast there, **allocate down by a smoothed share**. Top-down wins at low volume, bottom-up at high. Hierarchical reconciliation is a first-class step — published forecasts must sum consistently across the queue tree or the staffing beneath them will not add up.

### 9.3.2 Method ladder

Every method above the baseline must beat the baseline on identical backtest origins or it does not ship. That is the entire reason for starting with a strong baseline.

| Stage | Method | Handles | Why here |
|---|---|---|---|
| **MVP** | **Seasonal naive** — same interval, same weekday, robust average over k=4 weeks, level-corrected on the last 7 days | Intra-day, intra-week, recent level | Hard to beat at 1–2 weeks, explainable in one sentence, never fails to converge, and it is the benchmark every later model is measured against |
| **MVP** | **Override layer** with reason codes and audit, stored additively — never mutating model output | Planner knowledge the model cannot have | A planner who cannot override will not adopt |
| **V1** | **Holt-Winters / ETS**, damped trend, multiplicative seasonality | Trend + one seasonal period | Cheap, robust, degrades gracefully; the single-period limit is why it cannot stand alone |
| **V1** | **Multi-seasonal decomposition** — daily-total model plus intra-day share model | Weekly + annual | Splits the problem the way planners already think |
| **V2** | **SARIMAX with exogenous regressors** | Autocorrelation plus *named* drivers: holidays, paydays, campaigns, fixtures, outages, containment | The first model that answers "why"; coefficients are defensible in a client SLA review |
| **V2** | **Gradient-boosted regression** on calendar, lag, rolling and event features | Non-linear interactions — payday falling on a Friday in Ramadan | Strongest single method on interval contact-centre data; absorbs many sparse binary regressors without hand-specification |
| **Ent.** | **Ensemble**, per-series selection by backtest, p50/p80/p95 quantiles | Model risk | Queues have different generating processes; a prediction band is worth more than any point forecast |

Selection is **per series and recorded**: each `forecast_version` stores method, hyperparameters, training window, regressor set and the winning backtest score.

### 9.3.3 Calendar and events — the African specifics

| Effect | Modelling treatment |
|---|---|
| **Ramadan** — lunar, drifts ~11 days earlier yearly, start varies by country and sighting convention; Egypt, Morocco, northern Nigeria, Ethiopia, Tanzania, Senegal, plus EU/UK-facing queues | A **relative-day-index regressor** (day 1–30) with separate first- and last-week terms, *not* a binary flag. Volume redistributes within the day (pre-dawn, post-iftar) as much as it changes in total, so the intra-day profile needs its own Ramadan variant. Add day-before and day-after-Eid terms. |
| **Eid al-Fitr / al-Adha** | Movable-holiday regressor against a per-country *observed*-date table in tenant config, plus bridging days. Dates are announced days ahead, so **late calendar revision without a full refit** is a required fast path (§9.7). |
| **National holidays** — per country, many movable, some ad hoc; SA, Kenya, Nigeria, Egypt, Ghana, Morocco, Rwanda all differ | Versioned per-country calendars with **learned per-holiday effects** — a holiday is not a Sunday. Where a queue serves the UK/US (SA headcount is **UK 55%, US 33%**), *two* calendars apply simultaneously as separate regressors. |
| **Month-end and payday** | Day-of-month regressors plus distance-to-payday, interacted with day-of-week. Payday is a **per-`organization` calendar** — a BPO's end-clients pay on different days. Drives banking, telco top-up, lending, collections. |
| **Telco bundle cycles, campaigns** | Recurring-campaign regressor from tenant config, not learned |
| **Sports fixtures** (iGaming, telco data) | Fixture calendar with kick-off timestamp, competition tier, audience weight. Spikes concentrate in minutes — use **5-minute intervals**. Kick-off, half-time, full-time and post-match settlement have distinct signatures; settlement lags kick-off by a modelled offset. |
| **School terms** | Term binary per country and region — affects customer availability *and* part-time agent supply |
| **Outage- and grid-driven bursts** | Do not forecast. Handle in intraday and mark `anomalous` afterwards. |

Each event is a `forecast_input` row with type, range, scope, magnitude prior and source. Learned effects display with confidence intervals, so a planner sees that "Eid day 1 = −38% ± 9%" rests on two observations.

### 9.3.4 AHT forecasting, and the AI trap

AHT is its own time series, never a constant, forecast as **talk, hold and wrap independently** — they respond to different drivers: interval and day-of-week seasonality (night AHT genuinely differs from peak AHT); tenure mix on a learning curve, so a training cohort hitting the floor is a *forecastable* AHT event; **contact mix**, which requires forecasting **per intent** and re-mixing, the only way to separate mix shift from genuine handling-time change; language and tier, since T3 translation-mediated and T4 human-only contacts (§0.9) are structurally longer, making language a dimension rather than a covariate; and process changes, which get a structural break marker and are never smoothed across.

**AI assist:** the research puts AI-assisted interactions at **20–35% lower AHT** ([Lorikeet](https://www.lorikeetcx.ai/articles/contact-center-benchmarks), citing Dialpad, CloudTalk). Model as step-and-ramp on the assisted cohort with assisted proportion as a regressor; never apply floor-wide on day one.

**AI containment — the trap.** As `svc-ai-orchestrator` contains more, it contains the *easy* contacts. The residual human queue is systematically harder and **human AHT rises with no change in human performance.** Forecast residual AHT as the **conditional mean of the handling-time distribution above the containment cut-point**, not the historical unconditional mean: maintain per-intent AHT distributions, apply containment per intent (§9.10), re-mix. This is the most important paragraph in this document and the commonest defect in AI-era WFM — the volume forecast improves, AHT is left alone, service level collapses, and the AI is blamed, precisely while the customer is evaluating the AI investment.

### 9.3.5 Deferred work — why Erlang does not apply

Voice and chat are delay systems with impatient customers arriving in real time. Email, tickets and back-office work are **inventory systems with due dates**: the customer is absent, the objective is due-date attainment in hours or days rather than service level in seconds, and under-staffing an interval grows a backlog rather than losing a contact. Different mathematics; one code path must not serve both.

The deferred model is a **flow-balance recursion** — closing backlog = opening backlog + arrivals − completions, completions = available capacity ÷ AHT bounded by eligible work — layered with: **age cohorts**, because the `svc-sla` obligation attaches to age not count (400 items aged an hour and 400 aged three days demand different responses); **due-date-driven required completions**, computed backwards from SLA policies per cohort, which *is* the deferred staffing requirement rather than the arrival rate; **deliberate backlog policy**, which the optimiser must be allowed to exercise within SLA while surfacing the trajectory; **chase generation**, modelled as a function of backlog age, because an unanswered email produces a follow-up and this endogenous feedback is what turns a small backlog into a service-desk death spiral, invisible to any model treating arrivals as exogenous; and **blending**, where real-time requirements are computed first and deferred work takes the residual capacity with an explicit floor so it is not permanently starved — never the reverse.

### 9.3.6 Accuracy and the MAPE SLO

§0.11's *MAPE < 15% at 4-week horizon* is only measurable once grain and a volume floor are fixed, because MAPE is unbounded as the actual approaches zero.

| Metric | Role | Target |
|---|---|---|
| **WAPE** (Σ\|error\| ÷ Σ actual) | **Primary interval-grain metric** — volume-weighted, bounded, stable at low volume | < 15%, queues ≥ 500 contacts/week |
| **MAPE** | **The contractual SLO, at daily grain per queue**, queues with daily mean ≥ 50 | **< 15% at 4-week horizon** |
| **Bias (MPE)** | 12% MAPE with +11% bias is operationally worse than 15% with zero bias — bias compounds into systematic mis-staffing | \|bias\| < 3% |
| **Tracking signal** | **The automated alarm.** ±4 → refit; ±6 → `akili.wfm.forecast.accuracy_degraded` and auto-publication blocked | within ±4 |
| Interval dispersion | Catches right daily total, wrong shape, catastrophic service level | p90 interval WAPE < 25% |
| AHT accuracy; required-staff accuracy | Under-monitored everywhere; AHT error propagates into staffing linearly, and the composed requirement error is what matters commercially | < 10%; < 12% |

**Backtesting** is rolling-origin, never a single split. Pick origin *t*; train only on final intervals before *t*, using only features **knowable at *t*** (late-announced Eid dates must not leak); forecast at 1 day, 1 week, 2 weeks, **4 weeks** and 13 weeks; roll forward weekly for ≥12 origins, preferably 52; report error by horizon, queue, channel, day-of-week and event class, because aggregate accuracy hides a model that is fine on Tuesdays and useless on the 1st. Every candidate is compared to seasonal naive on identical origins. Results are versioned and shown to the tenant — a planner who can see the model's historical error on their own queue will trust the number.

---

## 9.4 Staffing calculation

### 9.4.1 Erlang C

**Assumptions**, all violated to some degree in every real centre and therefore displayed beside the number: Poisson arrivals stationary within the interval; exponential service times; *c* identical interchangeable servers; infinite queue with **no abandonment**, balking or reneging; steady state within the interval; FCFS, single skill. **Inputs:** forecast contacts per interval, AHT, interval length, service level as *X% within T seconds*.

**Structure.** Offered load in erlangs is *A = λ × AHT ÷ interval length*. Erlang C gives the probability an arrival waits, as the ratio of the *c*-th truncated-Poisson term scaled by *c/(c−A)* to the sum of the first *c* terms plus that scaled term. The proportion answered within *T* is one minus the wait probability times an exponential decay in *(c−A)T/AHT*; ASA is the wait probability times AHT divided by *(c−A)*; occupancy is *A/c*. Staffing is the smallest integer *c > A* meeting the target — a monotone search, not an inversion.

**Failure modes.** First, **it ignores abandonment and therefore over-staffs**: real customers leave, reducing the load actually served, but Erlang C assumes everyone waits forever and prescribes servers for demand that will not materialise — and the over-staffing is largest exactly where it is dearest. Second, it is **violent near saturation**: the steady-state assumption makes wait-time explosion as *A* → *c* more extreme than reality, producing the notorious "one more agent moves service level 30 points" behaviour that destroys planner trust. Its virtues — speed, determinism, monotonicity, universal comprehension, and erring in the customer's favour — keep it as the default and reference.

### 9.4.2 Erlang A

Erlang A is M/M/c+M — Erlang C plus patience — created by **Conny Palm in 1946**, merging Erlang's mathematics with Markov birth-and-death processes, *"a 'birth' being people joining the queue and a 'death' being people abandoning the queue"* ([Call Centre Helper](https://www.callcentrehelper.com/a-beginners-guide-to-the-erlang-a-formula-140998.htm); [WFM Labs](https://wiki.wfmlabs.org/wiki/Erlang-A)). Its key parameter is **average patience — described in the literature as "the rate at which 50% of people will abandon"** — *"derived by plotting abandonment percentage against wait time from ACD data"*. Three consequences:

- **Patience is fitted from the tenant's own data, per queue, never a global constant.** `svc-wfm` fits the abandonment-versus-wait curve from the abandoned-contact wait-time distribution of §9.2, per queue, channel and interval band, storing it on `service_goal` with a confidence interval and sample size. A shipped default constant would be a fabricated benchmark and is prohibited.
- **Patience varies by contact type** — the source notes sales versus technical support differ *"because of differing intent and willingness to wait"* — and here also by channel and language: a T4 caller routed to a human-only queue behaves differently from a T1 caller.
- **Patience is non-stationary**, moving with queue messaging, announced position, callback availability and publicised outages. Refit monthly; alarm on drift.

Where patience is unfittable — new queue, too few abandons, all short abandons — `svc-wfm` reports "patience not estimable", falls back to Erlang C alone and labels it. It does not substitute a guess.

### 9.4.3 Run both, reconcile; never Erlang A alone

The guidance is explicit: *"it's important not to use the Erlang A formula alone in working out how many people you need"* — best practice combines both. Erlang A, crediting abandonment as demand relief, can meet a service-level target *by letting customers leave*: a service failure dressed as an optimisation.

| Output | Meaning |
|---|---|
| `required_erlang_c` | Conservative upper bound; SL assuming nobody abandons |
| `required_erlang_a` | Lower bound; SL given fitted patience |
| `required_reconciled` | **Published requirement:** Erlang A raised until predicted **abandonment** also meets objective — healthy **2–5%**, alert **>8%**. Staff to whichever of {SL, abandonment, ASA, occupancy} binds first. |
| `predicted_sl_pct`, `predicted_abandon_pct`, `predicted_asa_s`, `predicted_occupancy_pct` | Published with every requirement, so all objectives are visible at once |
| `delta_c_minus_a` | Over-staffing Erlang C alone would prescribe, in FTE **and local currency** — how the module justifies itself to a CFO |

Both are validated against published reference tables and the **Robbins & Harrison** comparisons ([paper 1](https://myweb.ecu.edu/robbinst/PDFs/Erlang%20Compare%20Working%20paper.pdf), [paper 2](https://myweb.ecu.edu/robbinst/PDFs/S-12130-TR.pdf)) — §9.15.

### 9.4.4 Chat and digital concurrency

Erlang assumes one contact per server. An agent on three chats is neither three servers nor one thrice-as-fast server; Erlang C with a divided AHT is wrong in both directions — understating capacity at low load, overstating it at high load, because concurrency efficiency degrades as attention fragments. So: **effective capacity** = configured maximum concurrency *m* × a fitted **concurrency efficiency** η(*m*) ≤ 1, estimated by regressing realised throughput on realised concurrency, with η(1) = 1 by construction and a tenant-specific decline; **AHT inflation** as a fitted multiplier on concurrent count, since context switching and customer response gaps are real; and **capacity accounting via `concurrency_cost`** — §0.8 already prices every work item's capacity draw, so staffing consumes the same currency (agent capacity is a scalar budget, voice takes all of it, chat and email fractions), which is the only way forecast-versus-actual reconciles with what `svc-routing` enforces. Concurrency-adjusted Erlang serves well-behaved single-channel chat; **simulation** takes over as soon as concurrency, channels and skills interact — in practice immediately, on any real omnichannel floor.

### 9.4.5 Blended and multi-skill

Skill-based routing deliberately makes servers non-interchangeable, breaking Erlang in ways no correction factor fully repairs. **Pooling is partial** — 50 universal agents beat five groups of 10, but a skilled floor sits somewhere between, not analytically. **Routing policy changes the answer**: least-occupied, most-qualified, priority order, overflow timers and reserve levels all move the requirement for identical demand, and Erlang has nowhere to express them. **Cross-skill contention** means a bilingual agent helps two queues by an amount depending on load ratio, and can *hurt* the queue that had exclusive access. Blended floors add priority inversion and starvation.

The answer is **discrete-event Monte Carlo simulation**: instantiate the real topology, skill matrix and routing rules from `svc-config` and `svc-routing`; generate arrivals from the forecast distribution rather than its mean; draw handling times per intent and language, and patience, from fitted distributions; execute the actual routing policy; measure SL, abandonment, ASA and occupancy per queue over enough replications to bound the estimate.

| Question | Adequate method |
|---|---|
| Single-skill voice, stable load | Reconciled Erlang C + A |
| Single-channel chat, fixed concurrency | Concurrency-adjusted Erlang |
| 2–3 overlapping skills, generous overflow | Reconciled Erlang + simulation-derived pooling-gain correction, refreshed weekly |
| Genuine multi-skill matrix, priority routing, blended real-time and deferred | **Simulation required** — Erlang will be wrong by a margin that matters |
| "What if we merge queues / add a language / change the overflow timer?" | **Simulation only** — the class Erlang cannot answer at all, and the class planners most want answered |

**When the compute is worth it.** Simulation costs 3–5 orders of magnitude more than an Erlang evaluation. Justified when the skill matrix genuinely overlaps, when the floor exceeds ~100 seats so a 2% error is measured in FTE rather than one person, or when the question is structural rather than numeric. Run **nightly in batch**; the interactive tool uses Erlang with simulation-derived corrections and escalates to a full run as an explicit queued job — the same pattern as `svc-recording`'s batch redaction: expensive, isolated, never on the request path.

### 9.4.6 Shrinkage

Consensus is **30–35% of paid agent time**, with the Dimension Data Global Benchmarking Report as cited by Call Centre Helper at **35%** ([CallForce](https://callforce.global/blog/call-center-occupancy-rate-shrinkage/)). Platform default **32.5%**, configurable per team and per interval. Components — *external*: annual leave, sickness and absenteeism, public holidays, paid breaks, lateness; *internal*: team meetings, coaching and 1:1s, training, system downtime, interdepartmental assistance.

Three things most implementations get wrong. **Shrinkage is per interval, not per day** — breaks cluster mid-shift, meetings at shift start, training mid-week, so a flat daily 32.5% under-staffs break-heavy intervals and over-staffs the rest; `shrinkage_profile` therefore carries an interval-level curve. It is **applied as a divisor, not a subtraction**: rostered = on-phone ÷ (1 − shrinkage). And it is **measured, then defaulted** — after 13 weeks `svc-wfm` reports realised shrinkage per component per team and prompts replacement of the default, because a tenant planning 32.5% while realising 41% misses service level weekly and blames the forecast.

### 9.4.7 Occupancy as a constraint, not an outcome

| Threshold | Value | Behaviour |
|---|---|---|
| Target | **78%** | Default `service_goal`. Customer-support median 78%; healthy band 75–82%; 78% teams *"retain agents roughly 20 percent longer"* than 85% teams |
| Warn | **85%** | `akili.wfm.occupancy.threshold_breached`. Above 85% *"reliably triggers CSAT decline and a spike in agent attrition within 90 days"* |
| Hard alert | 3 consecutive intervals > 85%, or any > 90% | Escalated to `web-supervisor`; intraday prioritises occupancy relief |
| Under-utilised | < 70% | Wasted capacity, surfaced as cost recovery |
| Vertical bands | Support 70–85%; home services 68–82%; debt collection 75–88% | Vertical-pack defaults (§0.14) |

Occupancy is an *output* of Erlang (*A/c*), so constraining it means adding staff beyond the SL requirement in high-load intervals. The planner sees the trade: cost of the extra FTE in local currency at the tenant's own rates (§9.11), against the 90-day attrition and CSAT risk the research attaches to exceeding 85%. This is the module's headline retention feature and it is three numbers on a screen, not a machine-learning project.

### 9.4.8 Objective conversion

Service level (X% within T seconds) is the commonest contractual form, and "80/20" and "90/30" are incomparable without the model. Abandonment (≤ X%) requires Erlang A and is uncomputable under Erlang C. ASA (≤ T seconds) has a **28-second global average benchmark** but is dangerous alone, since a bimodal wait distribution hits 28 s average while a tail waits minutes. Deferred due-date attainment is the `svc-sla` form and needs §9.3.5, not Erlang. Occupancy is a ceiling, not an objective. Conversion is done by evaluating the model at a candidate staffing level, reading off all four predicted outputs and solving for the binding constraint; `svc-wfm` never publishes a conversion table divorced from the queue's own λ, AHT and patience, because the same "80/20" implies different ASA and abandonment at different loads.

---

## 9.5 Scheduling

**The problem.** Given interval-level rostered requirements per queue, channel, language and skill; a roster with skills, proficiencies, contract type, contracted hours, site, languages, availability, preferences and approved leave; permissible shift patterns per country and contract; and site, seat, licence and transport capacities — choose shift assignments and within-shift activity placements satisfying all hard constraints and minimising a weighted objective over a 1–6 week horizon. **Decision variables:** binary per (agent, day, shift pattern); binary per (agent, interval, activity code) for breaks, lunch, meetings, coaching, training and offline work; auxiliaries for over/under-coverage per (interval, skill group), consecutive-day counts, weekly hours and fairness deviations; plus per (agent, interval, skill group) where interval-level skill activation exists.

### 9.5.1 Hard constraints

| Constraint | Notes |
|---|---|
| **Labour law by country** | Maximum daily and weekly hours, minimum daily and weekly rest, night-work rules and premiums, maximum consecutive days, mandated breaks by shift length, overtime ceilings, Sunday and holiday premiums, young-worker rules. **These are per-country parameter packs from legal advice; this blueprint asserts no numeric values.** Instruments to parameterise first: South Africa's Basic Conditions of Employment Act, Kenya's Employment Act, Nigeria's Labour Act, Egypt's Labour Law, Morocco's Labour Code, Ghana's Labour Act. Each parameter is effective-dated, because schedules must be reproducible against the law as it stood. |
| Contract hours | Exact-, minimum- and maximum-hours types, with monthly or annual averaging where permitted |
| Minimum rest between shifts; maximum consecutive days | Including across midnight and DST transitions; plus mandatory weekly rest-day placement |
| Skill and language coverage | **A T4 language is a hard skill constraint per §0.9.** With no rostered capable agent, T4 contacts cannot be served at all, since `svc-ai-orchestrator` is prohibited from attempting T4 resolution. Language gaps are **infeasibilities, not service-level risks.** |
| Seat and site capacity; licence limits | Physical desks per interval, with separate on-site and remote capacity on a hybrid floor; concurrent-seat caps are real |
| Approved leave; certification | Immovable once approved; regulated queues (payments, KYC, responsible gambling per §0.10) require certified agents |

### 9.5.2 Soft constraints and objective

Under-coverage carries a **convex increasing** penalty, so ten intervals short by one beats one short by ten — matching how service level actually degrades. Over-coverage is linear, priced at actual local hourly cost. Occupancy above target is penalised steeply above 85%, putting §9.4.7 inside the optimiser rather than in a post-hoc report. Direct cost covers base plus night allowance plus overtime multiplier plus premium days, per country and currency. Preference satisfaction is rewarded, weighted by each agent's *unmet* preference history so the same agents do not always lose. Fairness penalises dispersion (Gini or max-min) across weekend, night and unpopular-shift counts and preference-hit rates. Pattern stability penalises week-to-week start-time churn, a heavily cited attrition driver worth real money at 30%+ attrition. Fragmentation, coaching displacement and the commute/safety window (§9.5.3) complete the set. Weights are tenant-configurable and every published schedule reports its **objective decomposition** — an optimiser that cannot explain itself gets overridden into uselessness.

### 9.5.3 Commute, transport and night-shift safety

Not a soft preference in African urban contact-centre operations; treating it as one produces schedules that cannot be worked. The market already prices night work — South African night-shift allowances run **+10–25% of base (R500–R2,500/month)** ([ShiftMate](https://shiftmate.co.za/resources/blog/call-centre-salary-in-south-africa-2026-basic-commission)) — so the schedule must price it too. Beyond cost: **transport windows**, since minibus-taxi and public-transport hours bound feasible shift starts and ends per site, making a shift ending at 23:40 where the last transport leaves at 22:30 infeasible regardless of the coverage curve — modelled as a site-level, day-of-week window with a hard feasibility flag and an employer-transport override; **employer shuttles as a constrained resource**, with departure times and seat counts, so night assignment must be feasible against shuttle capacity per departure, exactly like seats; **grouping and safety policy**, supporting **co-scheduling** and **minimum-group-size** constraints on late-ending shifts where tenant policy requires nobody travels alone after a given hour or requires route grouping — per site, auditable; and **agent-declared constraints**, where an inability to work shifts ending after a stated local time is stored on `agent_availability` as a **hard** constraint with an approval record, not a tradeable preference. These constraints strongly favour covering overnight demand from another time zone rather than local night shifts (§9.11), and the optimiser surfaces that by reporting the shadow price of the transport constraint.

### 9.5.4 Solver approach

| Stage | Approach | Why |
|---|---|---|
| **V1** | **Greedy construction + local search with simulated annealing.** Fill the largest coverage gaps with the cheapest feasible agent-shift; improve by shift swap, start slide, break move, day-off swap and ruin-and-recreate on a random agent subset under an annealing schedule. Hard constraints enforced by construction and move legality, never by penalty. | Feasible schedule in seconds; monotone expected improvement; **interruptible** — best-so-far at any moment, which is what makes intraday re-optimisation possible at all; degrades gracefully when over-constrained; easy to explain and debug |
| **V2** | **CP-SAT (OR-Tools, Apache-2.0)**, warm-started from the heuristic, wall-clock limited, best incumbent accepted, heuristic retained as fallback | Handles shift-pattern, consecutive-day and rest structure natively and far better than hand-rolled search, gives an optimality bound, and the licence matches §0.3's certainty stance behind Valkey and OpenBao |
| **Ent.** | CP-SAT with column generation over shift patterns; per-site decomposition with coordinating allocation | Needed only above roughly 2,000 agents per site cluster |

**Why not an exact solver first.** The problem is NP-hard and a realistic 500-agent multi-skill fortnight runs to hundreds of thousands of binaries. Attempted first it fails in four specific ways: slow to *first feasible solution*, which is exactly what a planner needs; returns "infeasible" without saying which constraint bit; cannot be interrupted mid-solve to answer an intraday question; and modelling errors in a large MILP are far harder to localise than bugs in a move operator. The heuristic path also produces the constraint checkers, feasibility explainers and coverage evaluators CP-SAT needs anyway. Ship the heuristic, keep it forever as fallback and warm start, add CP-SAT when schedule *quality* rather than feasibility becomes the complaint.

### 9.5.5 Agent-facing features

| Feature | Stage | Mechanics |
|---|---|---|
| Published roster | MVP | Own shifts, segments, breaks in own time zone in `web-agent`, pushed via `svc-realtime` |
| Shift swap | V1 | Proposal → automatic validation (skills, hours, rest, law, coverage delta, cost delta) → approval. Auto-approve when coverage and cost are neutral-or-better and all hard constraints hold; otherwise supervisor. Every swap audited. |
| Part-time and split shifts | V1 | Split shifts are one shift with an unpaid mid-shift gap, subject to a per-country legality flag and maximum-span constraint. Part-time supply is the main lever for sharp intraday peaks — and matters where the intake is 90% youth, often studying. |
| Shift bidding | V2 | Planner publishes inventory; agents rank; award by a **declared, auditable** rule (seniority, performance, points, lottery) visible *before* bidding opens. An opaque rule is worse than no bidding. |
| Self-scheduling | V2 | Selection from inventory with live coverage validation, rejecting choices creating infeasibility or an uncoverable gap. Requires the constraint checker to run synchronously in-request. |
| Multi-skill assignment | V2 | Interval-level skill activation, so a bilingual agent covers one language in the peak and another later — only where `svc-routing` supports scheduled activation. |
| Overtime / VTO marketplace | V1 | §9.9 |

---

## 9.6 Break and activity management

Breaks are the largest controllable component of intraday shrinkage, are legally constrained, and are the only lever a supervisor has at 11:00 on a Tuesday.

| Activity class | Placement rule |
|---|---|
| **Legally mandated breaks** | Placed first. Window and minimum duration from the country pack; earliest/latest times relative to shift start are hard constraints. Paid/unpaid status flows to `shrinkage_profile` and to cost. |
| **Lunch** | Longest movable block, placed against the coverage curve inside its legal window. Staggering is the objective; simultaneous lunches are the commonest self-inflicted coverage failure. Religious and cultural observance — Friday prayers, iftar timing shifting daily with sunset — is expressed as high-weighted per-agent preference windows. |
| Short breaks; 1:1s and admin | Coverage troughs, with minimum spacing from lunch and shift boundaries |
| Team meetings | Batched into the week's lowest-coverage-cost interval; participants simultaneously free; room capacity is a resource |
| Training | Cohort-scheduled blocks. A cohort is a shrinkage event now **and** an AHT event later, fed back into the tenure model (§9.3.4). |
| **Coaching slots** | `svc-qa` requests a duration within a due-by window for an agent-coach pair; `svc-wfm` places it in the cheapest feasible interval where both are free and coverage permits, reserves it, emits `akili.wfm.coaching_slot.reserved`. With no feasible slot before the due date it returns an **explicit failure naming the binding constraint**, so the plan is re-scoped rather than silently missed. |
| Offline / back-office | The flex reservoir: scheduled into troughs, first thing intraday moves (§9.7) |

Interaction with `svc-routing`: a scheduled activity does **not** itself change agent state. The agent transitions state in `svc-presence` and `svc-wfm` compares the two — that comparison *is* adherence. Where **auto-state-on-schedule** is enabled, `svc-routing` stops offering new work ahead of a break by a configurable lockout (default 60 s) and **never** interrupts an active work item; wrap completes, break start is deferred, and the deferral is recorded as a *system*-caused exception, not an agent-caused one.

---

## 9.7 Intraday management

**The comparison**, every interval per queue and skill group: **forecast**; **actual** (provisional intervals plus live `svc-routing`/`svc-presence` state); **required**, recomputed on actual arrivals and actual AHT; and **scheduled/available** (schedule minus realised absence and unplanned state, plus accepted overtime). Derived: volume and AHT variance, FTE variance, SL-to-date against target, projected end-of-day SL and abandonment, current and projected occupancy, backlog trajectory. Freshness follows `svc-analytics`' **< 10 s** dashboard SLO.

**Re-forecasting** is *conditional*: given realised volume to interval *t*, revise the remainder by combining the day-shape prior with the realised day-to-date level through a shrinkage estimator whose weight moves toward observed data as the day progresses and as deviation exceeds what historical day-to-date variance explains. Rules: **distinguish level shifts from shape shifts** — a day running 15% high at every interval is a level shift and projects forward, whereas 40% high for two intervals then normal is an event and must not; be **event-aware**, letting an operator flag a live outage, campaign, fixture or viral incident and switch to tagged historical analogues; support **late calendar revision** without a full refit, since Eid dates are announced days ahead; and re-optimise **incrementally**, restricted to *movable* elements (breaks, lunch within its legal window, offline blocks, overtime, VTO) with an explicit churn penalty. Full intraday re-optimisation is forbidden — it would rewrite every agent's day — and this is where §9.5.4's interruptible solver earns its place, because the answer is needed in seconds.

### 9.7.1 Recommendation engine

Each recommendation carries projected effect on SL, abandonment and occupancy, a local-currency cost, a lead time and a confidence, ranked by benefit per unit cost and filtered by feasibility and policy.

| Recommendation | Situation | Lead time | Cost |
|---|---|---|---|
| Move offline/back-office out of the peak | Under | Minutes | Zero — always first |
| Delay discretionary breaks within legal window | Under | Minutes | Zero; hard-bounded by law |
| Postpone meetings, coaching, training | Under | Minutes | Deferred coaching cost; displacement notice to `svc-qa` |
| Shift skill allocation | Under in one queue, over in another | Minutes | Zero; needs multi-skill agents |
| Open overflow / activate reserve group | Under | Minutes | Overflow cost; watch the receiving queue |
| **Offer overtime** | Under | 30 min–hours | Premium + night allowance; capped by law and budget (§9.9) |
| Call in part-time / standby | Under | Hours | Shift cost; transport feasibility applies |
| **Throttle outbound / campaign pacing** | Under, blended floor | Immediate | Deferred outbound value — the fastest large lever on a blended floor |
| Enable callback / deflect to deferred | Under | Immediate | Deferred capacity; legitimate if the backlog can absorb it |
| **Adjust AI containment aggressiveness** | Under | Immediate | Containment-quality risk + `gw-llm` spend — see below |
| **Offer VTO**; voluntary early finish | Over | Immediate/minutes | Saves wage cost; preserve skill coverage, distribute fairly, transport feasibility applies |
| Pull deferred work forward; bring coaching forward | Over | Immediate | Zero — the best uses of over-staffing |

**Adjusting AI containment aggressiveness is unique to an AI-native platform and worth stating plainly.** `svc-ai-orchestrator`'s confidence and escalation thresholds and per-intent automation scope are already per-tenant, per-intent, per-language configuration (§0.10.3), which makes containment a **real-time capacity lever**: under an unexpected peak, lowering the escalation threshold on a bounded set of low-risk Tier-0 intents in T1/T2 languages raises containment within minutes and cuts the human requirement with no roster change. No conventional WFM product has this control, because no conventional WFM product's platform owns the bot. Guard rails, non-negotiable, per §0.10: only intents on a pre-approved tenant-configured *elastic set*, Tier-0 or Tier-1 tools only, never Tier 2–4; never on T3 or T4 languages (§0.9) and never where `svc-guardrail` compliance-signal handling applies; bounded magnitude, maximum duration with automatic reversion, and immediate revert on CSAT or containment-quality degradation; every adjustment an audit event with operator, reason, bound and reversion time, with resulting resolutions still subject to normal Verified/Contained/Assisted classification (§0.14) so the lever cannot inflate the Resolution Ledger; and cost-aware presentation of marginal `gw-llm` spend against avoided overtime cost — often decisive in favour of containment, and exactly the ROI evidence a BPO buyer wants.

### 9.7.2 Alerting and dashboard

Alerts: interval volume variance > 20% and > 10 contacts (warning); 3 consecutive intervals > 15% same direction (high); staffing shortfall ≥ 2 FTE or ≥ 10% (high); projected end-of-day SL below target (high); interval abandonment > 8% (high); occupancy > 85% (warn), > 90% or three intervals > 85% (high); site absence > assumption + 5 pp (high); projected due-date breach on a backlog cohort (high, cross-checked with `svc-sla`); tracking signal beyond ±4 (warning, to the planner not the supervisor); and **demand in a language with zero rostered capable agents (critical** — a hard service failure under §0.9). Fan-out via `svc-notify` respecting quiet hours and `svc-realtime`, deduplicated and rate-limited per queue per severity, because an intraday screen that cries wolf is ignored within a week.

The dashboard, one screen per queue group and site: coverage curve (required / scheduled / available, remainder of day projected); volume and AHT against forecast with the re-forecast overlay; cumulative SL and abandonment against target with an end-of-day projection cone; occupancy against the 78/85 lines; net FTE variance by interval; ranked recommendations with cost and effect; adherence roll-up showing **worst intervals rather than an average**; deferred backlog by age cohort with breach horizon; AI containment against plan with its residual-AHT effect; a language coverage matrix with zero-capacity cells highlighted; and the exception queue awaiting approval.

---

## 9.8 Adherence and conformance

**Schedule adherence** is the proportion of scheduled intervals in the scheduled state within tolerance — "right thing at the right time?" **Conformance** is the proportion of scheduled *duration* worked irrespective of timing — "did you work your rostered hours?" **Productivity** is contacts handled or handling time over paid time. An agent can be 100% conformant and 60% adherent (full shift, every break at the wrong time), or 95% adherent and unproductive. **Adherence is a coverage-integrity measure, not a performance measure**; conflating them is the mechanism by which WFM becomes surveillance, loses floor consent, and stops producing usable data.

**Computation.** The scheduled activity series is compared to the `svc-presence` actual-state series through a tenant-configured **state-to-activity mapping** (After-Call Work satisfies scheduled Contact Handling; Available does not satisfy scheduled Training). Interval adherence is the proportion of seconds in a satisfying state, and roll-ups are **weighted by scheduled seconds**, never an unweighted average of interval percentages.

| Parameter | Default | Rationale |
|---|---|---|
| Start-of-shift tolerance | ± 5 min | Login and system-readiness time is real |
| Break start/end tolerance | ± 5 min | A break cannot start mid-contact; tight tolerance punishes correct behaviour |
| Minimum out-of-adherence duration | 3 min | Suppresses state-transition noise |
| Contact overrun at a boundary | Unlimited grace | An agent still on a call when a break begins is **in adherence**. Not negotiable. |
| Adherence target | **None shipped** | The research notes 85–92% is *mentioned* but **not benchmarked as a 2026 figure**. A default here would be a fabricated benchmark: the platform ships measurement, the tenant sets the target, and the UI states that no benchmark was verifiable. |

**Exceptions** record reality rather than punish it: agent-raised (late, sick, personal, transport failure) or system-raised (platform outage, client-system downtime, deferred break, no work available), each with type, reason code, duration, approver, state and flags for whether it counts against adherence and shrinkage. System-caused exceptions are **auto-generated and auto-excluded** — an agent whose adherence suffers because our platform was down is simultaneously a support ticket, an attrition risk and a data-quality problem. Real-time evaluation raises `akili.wfm.adherence.breached` past tolerance and minimum duration, auto-suppressed where an active work item, system deferral or approved exception explains it. Approval runs through `svc-workflow`; every decision is an `svc-audit` event.

**Cultural caution and gamification guard rails.** Adherence data is the most abusable dataset in a contact centre. With 30%+ attrition, a **90% youth** intake in South Africa's new international hiring, and agents at **$1.50–$3.50/hour**, misuse is a direct cost driver through the attrition it causes. Binding rules, stated here because they are properties of the data *producer*: adherence is **never a stand-alone leaderboard metric** in `svc-gamification`, only a bounded-weight contributor to a composite containing quality and customer outcomes; **no punitive automation** — `svc-wfm` never triggers disciplinary workflow, it raises a signal for a human; system-caused deviations are excluded **by construction**, not by appeal; individual real-time adherence is visible to the agent and direct supervisor only, with cross-team comparison a permissioned report rather than a wallboard; **occupancy is a management metric, never an agent metric**, since an agent cannot control it and publishing it reads as blame; and adherence and occupancy appear **in the same view**, so a supervisor pressing adherence while running at 91% occupancy cannot hide the trade-off.

---

## 9.9 Absence, leave and overtime

**Leave types and accrual** are per country, per contract type, per tenant, versioned with effective dates: annual, sick, family responsibility, maternity, paternity/parental, holiday-in-lieu, unpaid, study, bereavement, religious observance, civic duty, tenant-defined. Each carries an accrual method (monthly accrual, annual grant, hours-worked-proportional, unlimited, none), carry-over rule and expiry, maximum negative balance, minimum notice, documentation requirement, paid/unpaid flag and termination-payout rule. **As with labour law, statutory minimum entitlements are per-country parameters populated from legal advice and are not asserted here** — getting South African, Kenyan, Nigerian, Egyptian, Moroccan and Ghanaian entitlement rules right is a legal-research deliverable with an owner and a date, and the single most likely source of a compliance defect in this module.

**Workflow.** Submit (balance, notice-period and blackout validation) → coverage impact simulation → approval routing via `svc-workflow`, multi-level above a duration threshold → decision → schedule update and incremental re-optimisation → balance adjustment → notification, every step audited. Approvers see the **coverage consequence before deciding**: which intervals go short and by how much, a coverage-neutral alternative date, and on refusal the specific binding constraint, so the refusal is explainable.

| Mechanism | Behaviour |
|---|---|
| **Leave quota per interval band** | Maximum concurrent leave per team per day, **per skill and per language**. Language quotas are the sharp constraint: two Amharic-capable agents on leave simultaneously can be a total service outage for that language. |
| **Blackout periods** | Ranges restricting or capping leave per team, `organization` or queue — month-end for banking and collections, campaign windows for telco, fixture periods for iGaming, December for retail, the pre-Eid week where it collides with peak. Published in advance and **overridable by an authorised approver with a recorded reason**; an absolute blackout gets circumvented as unplanned absence, which is worse. |
| Uncoverable approval | Surfaced with the cost of the overtime or agency cover that would close it |
| Realised absence feedback | Realised unplanned absence per team per weekday feeds `shrinkage_profile`, so the next cycle plans on observed rather than assumed absence |

**Overtime is an offer-and-accept marketplace, never an assignment.** Quantify the shortfall in FTE-intervals → compute the **eligible pool** (skills and language, legally able under the country pack's daily/weekly/rest/consecutive-day rules, not on leave, transport-feasible for the shift end, inside budget) → publish offers to `web-agent` with an acceptance window and a **declared** allocation rule (first-accept, fair-rotation, lottery) → re-validate at accept time, update the schedule, emit the event, notify the supervisor → escalate unfilled offers by widening the pool, raising the premium if policy allows, or falling back to another §9.7.1 lever. **Cost is always surfaced in local currency**: every offer shows marginal cost at the applicable premium including the night-shift allowance where the shift qualifies, and at **+10–25% of base (R500–R2,500/month)** in South Africa, night overtime is materially dearer than day overtime. The row the planner needs compares overtime cost against the projected SL and abandonment consequence of not staffing, and against alternative levers **including the marginal `gw-llm` spend of the containment lever**. A cumulative monthly overtime budget per team with soft-warn and hard-stop thresholds — mirroring §0.10.9's `gw-llm` budget pattern — prevents intraday heroics quietly destroying the month's margin. VTO is symmetric, with the same eligibility, fairness and transport logic plus an explicit skill-coverage floor so it cannot create the shortfall it was meant to relieve.

---

## 9.10 AI-specific workforce management

The module most CCaaS WFM products do not have, and the reason a BPO comparing AKILI to Connect's $27 WFM will pay attention.

**Containment forecasting and residual volume.** Total demand and *human* demand are different series; the second is the one to staff. Forecast total demand per queue, channel, language and intent (§9.3). Then forecast **containment per intent and per language**, not per queue — containment is an intent-level property, since password resets contain at a wholly different rate from billing disputes, and the same intent contains differently in T1 English than in T3 Yoruba; it is itself a time series with trend (knowledge, prompts and tools improve), steps (a prompt promotion through `svc-aiops`, a new tool, a model change) and seasonality (out-of-hours contains better). **Residual human volume** = Σ over intent × language of volume × (1 − containment), **plus assisted escalations** (arriving with AI-gathered context and shorter handling), **plus AI-failure re-contacts** — a customer whose AI attempt failed often returns on another channel, and omitting that understates the residual. Then **residual AHT**, re-mixed from the surviving intent distribution per §9.3.4 — the step everyone omits. Then staff on the residual per §9.4. Language tiers bind hard: **T4 containment is structurally zero** by §0.9's enforcement rule, and T3 carries lower containment and lower confidence thresholds by design, so containment forecasting that ignores the tier registry over-predicts exactly where under-staffing is least recoverable.

**Sensitivity analysis.** *"If containment improves 10 points, what happens?"* must be answerable in one interaction, per `organization`, per queue, in local currency.

| Perturbation | Reported |
|---|---|
| Containment +10 pp (uniform or per intent set) | Residual volume change; **residual AHT change from re-mixing**; FTE change; headcount after shrinkage; wage cost; `gw-llm` cost; net cost; SL and occupancy effect at unchanged headcount |
| Containment −10 pp | Same, plus overtime and recruitment lead time to recover — the scenario nobody models and everybody eventually needs |
| AHT −20% to −35% from AI assist | FTE change at constant volume; occupancy effect. **The ROI figure to put in front of a BPO.** |
| Volume ±20%; shrinkage ±5 pp | Cost and headcount sensitivity; shrinkage sensitivity is usually larger than planners expect |
| Occupancy 78% vs 85% | FTE and cost delta **plus §9.4.7's attrition and CSAT risk statement** — the retention business case in one comparison |
| Patience ±30% | Staffing sensitivity; demonstrates why patience must be fitted, not assumed |

Two hard reporting rules. **Containment sensitivity must always report the AHT consequence alongside the volume consequence** — "containment +10 points saves 22 FTE" while residual AHT rises 12% is a number that will not survive contact with the floor, and the customer discovers it in month two. And the output must be a **band, not a point**, so p10/p50/p90 headcount is the honest answer while containment uncertainty is wide. The research supplies the framing: AHT falling **20–35%** with AI assist is *"the ROI number to put in front of a BPO"* and *"also the reason not to price per seat alone: if you succeed, the seat count falls."* This module is therefore in structural tension with per-seat pricing, and D6's hybrid — low platform fee plus per-verified-resolution plus consumption — is what resolves it. **A WFM module that proves the seat count falling is a sales asset under D6 and a revenue liability under pure seat pricing.** Keep it that way.

**Scheduling AI capacity** — a schedulable, constrained, costed resource no incumbent WFM models.

| Resource | Planning treatment |
|---|---|
| Concurrent AI sessions | Forecast peak concurrent sessions per interval and provision `svc-ai-orchestrator` and LiveKit against it; the requirement curve is computed like an Erlang curve with a very large server count and near-zero queueing tolerance |
| Model rate limits (per-provider TPM/RPM, per region) | Peak-interval token demand against the ceiling. When it binds, `gw-llm`'s fallback chain degrades to a cheaper or slower model, changing **both AHT and containment** — so a rate limit is a *forecastable service-quality event* and belongs on the intraday dashboard. |
| STT/TTS capacity | For T2/T3 languages with no commercial TTS, self-hosted `svc-speech` GPU concurrency is the binding constraint on AI capacity — a **capacity-plan line item with a hardware lead time** |
| **Cost budget as a schedulable resource** | Distribute the monthly `gw-llm` budget (§0.10.9) across forecast interval demand. Where forecast spend exceeds budget the planner chooses **in advance**: reduce containment scope, accept a cheaper tier with its containment and AHT consequences, or raise the budget. Discovering the ceiling mid-month and degrading silently is the failure this prevents. |
| Human handover capacity | **A hard floor.** §0.2.6 and §0.10.6 — "escalation always wins", "a customer must always be able to reach a person" — mean human capacity can never be planned below the escalation demand implied by the containment forecast, whatever the cost model says. A constraint on the optimiser, not a preference. |

**The transition period.** Rolling AI onto a live floor puts a structural break in every series, staggered. **Baseline** (≥ 8 weeks pre-launch): freeze a certified pre-AI forecast and pre-AI per-intent AHT distribution, without which no ROI claim is provable and the customer will dispute the invoice. **Pilot**: bounded intent set and traffic share, **staffed to the un-contained forecast** with containment treated as upside, tracking the realised containment *distribution* not just its mean. **Ramp**: per-intent modelled ramps with confidence bands and residual AHT rising per §9.3.4, with staffing published at **p75 of residual volume, not p50** — under-staffing during a ramp produces exactly the service failure that gets the AI programme cancelled, and the asymmetry justifies the conservative quantile. **Steady state**: containment becomes a normal regressor, the baseline is retired but retained for audit, plans move to p50. **Regression**: a prompt promotion, model change or knowledge gap can drop containment abruptly, so containment is monitored with the same tracking-signal discipline as volume and a regression raises an intraday alert **and a recruitment-lead-time warning**. Break markers are emitted at every phase boundary per intent so the forecaster never smooths across a launch, and attribution is maintained throughout — volume change from containment, from AI-assist AHT reduction, from mix, from underlying demand. Without that decomposition the ROI conversation degenerates into assertion, and per D6 the Resolution Ledger is *"the invoice, and buyers will contest it."*

---

## 9.11 Multi-site, multi-country, multi-currency planning

**Follow-the-sun** is **allocation before scheduling**: distribute each interval's requirement across sites, then schedule within each. Allocation minimises cost subject to skill and language feasibility, site capacity, contractual delivery-country restrictions, residency constraints (a `za-1` tenant's work may not be handled via a path breaching its jurisdiction policy, §0.6), and the transport and night-shift feasibility of §9.5.3. The structural insight to surface: covering a 02:00 local interval from a site eight time zones away at day rates is frequently cheaper *and* better for retention than a local night shift with its premium, transport cost and attrition — visible via the shadow price of the night-shift constraint rather than as folklore. Site-boundary handovers need explicit overlap for warm handover of live and deferred work plus a backlog-ownership rule.

**Language coverage as a planning dimension.** Per §0.9 language is a routing skill with a capability tier, and at T4 the only path to service. So language is a first-class forecast, staffing, schedule-constraint and leave-quota dimension; **per-language minimum coverage** applies per interval independent of volume, because a queue receiving three isiNdebele contacts a day still needs one capable agent rostered whenever it is open — Erlang will never prescribe this, a coverage floor must; capability is proficiency-graded and T3 translation-mediated interactions carry longer AHT, making a lower-proficiency roster a visible coverage decision with an AHT and quality cost; multilingual agents are the scarcest resource (Mindpearl sells **25 languages**, Corpshore **35+**), so **reserve levels** on rare skills prevent consuming a rare-language speaker on generic English during a peak and having no cover when their language arrives; and gaps are reported as **infeasibilities with named intervals and languages**, never absorbed into a service-level number.

**Cost rates and currency.** `capacity_plan` carries per-country, per-site, per-contract, per-skill hourly rates in local currency with an effective-dated FX table. Anchors: **Africa English-speaking agents $1.50–$3.50/hour** versus US $18–$25; South Africa entry **R6,500–R8,500/month**, experienced **R8,500–R12,000**, specialist **R12,000–R18,000+**, night allowance **+10–25% (R500–R2,500)**; Kenya average **KSh 25,434/month (~$195)**, flagged in the source as a 15-profile sample and therefore indicative only; South African outsourced sell rates **$12–$20/hour** support and **$15–$26/hour** technical (third-party estimate). Two rules: **cost optimisation must be bounded by contractual and reputational constraints**, since a purely cost-minimising allocation concentrates work in the cheapest country, breaching delivery-country terms and creating concentration risk; and **FX is a planning risk, not a reporting detail** — rand volatility is a documented purchasing objection and D6 mandates local-currency price lists, so plans are held in local currency at a stated dated rate and variance is decomposed into volume, rate and FX, otherwise a currency move is misread as a planning failure.

**The BPO case.** `service_goal` is scoped to `organization`, so a shared pool serving 80/20 and 90/30 clients has two simultaneous binding constraints; forecasts, requirements and capacity plans all carry `organization_id`, so the same physical agent appears in two clients' plans. Shared and dedicated pools are both modelled, with the **SLA-contention risk** of sharing reported — whose target is sacrificed when both peak together. Scheduled and worked time is attributed per `organization` for chargeback, with a defensible allocation basis for shared time; it is a billing artefact and must reconcile. A client supervisor sees only their own `organization`, enforced by RLS (§0.6) and the mandatory §0.13.3 test. Where an end-client needs another jurisdiction its WFM data lives in that cell, and cross-`organization` roll-up becomes a **policy-gated aggregation of non-personal aggregates only** — never replication of personal data across cells, which §0.6 forbids absolutely. Client ramps carry a hiring and training plan with lead times, learning-curve AHT and an interim over-staffing requirement.

---

## 9.12 Data model

Volumes against a **reference BPO tenant**: 1,500 agents, 6 `organization`s, 60 queues, 5 channels, 4 languages, 3 sites, 2 countries, 15-minute intervals, ~400 active series.

| Entity | Grain and key attributes | Volume | Store |
|---|---|---|---|
| `interval_actual` | tenant × org × queue × channel × language × interval; offered, handled, abandoned, short abandons, abandon wait buckets, answered wait percentiles, talk/hold/wrap, AHT p50/p90, concurrency, quality flag | ~38k rows/day → **~14m/year** | ClickHouse (actuals source of truth) |
| `forecast` / `forecast_version` | logical forecast for a scope and horizon / immutable version with method, hyperparameters, training window, regressors, backtest scores, approval, publisher | ~200 / ~2,600 per year | Postgres (+ ClickHouse values) |
| `forecast_input` | one event, regressor or override: type, scope, range, magnitude, source, reason code, author | ~5k/year | Postgres |
| `staffing_requirement` | forecast_version × interval × queue × channel × language × skill group; erlang_c, erlang_a, reconciled, rostered, predicted SL/abandon/ASA/occupancy | **~1.1m rows per published 4-week version** | ClickHouse |
| `service_goal` | tenant × org × queue × channel × time band; SL, abandonment, ASA, occupancy target and warn, **fitted patience with CI and sample size**, effective dates | ~2k | Postgres |
| `shrinkage_profile` | team × period × interval band × component; class, assumed %, realised % | ~50k | Postgres |
| `schedule` / `schedule_version` | site-team × range / immutable version with objective decomposition, solver, runtime, seed, constraint report | ~150 / ~600 per year | Postgres |
| `shift` / `shift_segment` | agent × date (start, end, pattern, site, paid hours, premium flags, source) / ordered segment (activity_code, times, paid, movable, locked) | **33k** / **~200k** per month | Postgres, partitioned |
| `activity_code` / `rotation_pattern` | tenant; class, paid, counts-to-shrinkage, counts-to-adherence, satisfying states / cyclic definition, cycle length, legality flags | ~40 / ~50 | Postgres |
| `agent_availability` / `agent_preference` | agent × rule or range; windows and hard constraints with approver / preferred starts, days off, length, site, weight, unmet-history counter | ~5k / ~10k | Postgres |
| `leave_request` / `leave_balance` | request with type, dates, state, approver chain, documents, coverage snapshot / agent × type × accrual period with entitlement, accrued, taken, booked, carried, expiry | ~15k/year / ~12k live | Postgres |
| `overtime_offer` | shortfall ref, eligible pool, premium, marginal cost, window, allocation rule, acceptances | ~4k/year | Postgres |
| `adherence_record` | agent × interval; scheduled activity, dominant state, adherent seconds, total seconds, exception ref | 144k/day → **~52m/year** | ClickHouse |
| `exception` | agent × range; type, reason code, cause (agent/system), counts-to flags, approver, state | ~60k/year | Postgres |
| `capacity_plan` | org × queue group × month; volume, AHT, containment, shrinkage, occupancy target, FTE, headcount, attrition and hiring assumptions, cost by country, FX rate and date | ~1k/year | Postgres |
| `what_if_scenario` | base version, perturbations, outputs, author — immutable once run | ~2k/year | Postgres + ClickHouse |

**Placement rule.** Plan and intent in Postgres — transactional, RLS-enforced, audited. High-cardinality time series (`interval_actual`, requirement values, `adherence_record`) in ClickHouse. Per §0.2.3 `svc-wfm` reads no other service's tables; actuals arrive via `svc-analytics` APIs or events it projects itself. Every table carries `tenant_id` and `organization_id` (§0.6) and gets the non-waivable cross-tenant isolation test of §0.13.3.

---

## 9.13 Component reference — `svc-wfm`

**Purpose.** Own the tenant's plan: forecast demand, convert it to staffing requirements, convert those to schedules, compare plan to reality, recommend corrections. Own no real-time path. Inputs per §9.1; outputs are published forecasts and requirements, published schedules and availability projections, intraday variance and recommendations, adherence, leave/overtime/exception state, capacity plans and what-if results.

### 9.13.1 Key APIs

All under `/v1`, OpenAPI 3.1 in `packages/contracts` (§0.2.2). Anything that runs a model returns a job handle.

| Method | Path | Purpose |
|---|---|---|
| GET | `/wfm/intervals` | Interval actuals with quality flags |
| POST | `/wfm/forecasts` · `/{id}/runs` | Define a forecast; queue a run |
| GET | `/wfm/forecasts/{id}/versions` · `/versions/{v}/values` | Versions with methods and scores; interval values with bands |
| POST | `/versions/{v}/overrides` · `/versions/{v}/publish` | Reason-coded override layer; publish → `akili.wfm.forecast.published` |
| GET/POST | `/wfm/forecasts/{id}/accuracy` · `/backtest` | MAPE/WAPE/bias/tracking signal by horizon, queue, day, event class; rolling-origin backtest |
| POST | `/wfm/staffing/calculate` | **Synchronous** Erlang C + A + reconciled for supplied λ, AHT, goals — the interactive calculator |
| POST | `/wfm/staffing/requirements` · `/simulate` | Derive requirements from a version; queue a discrete-event simulation |
| GET | `/wfm/staffing/patience/{queueId}` | Fitted patience curve, CI, sample size, fit date |
| POST | `/wfm/schedules` · `/{id}/optimise` · `/validate` · `/publish` | Create; optimise with weights and locks; constraint check returning **named** violations; publish → `akili.wfm.schedule.published` |
| GET | `/wfm/schedules/{id}/coverage` · `/wfm/agents/{id}/schedule` | Required vs scheduled vs net by interval; agent's own roster |
| POST | `/wfm/swaps` (+ `/{id}/decision`) · `/wfm/bids` (+ `/{id}/award`) | Swaps and bidding |
| GET/POST | `/wfm/leave-requests` (+ `/{id}/decision`) · `/wfm/leave-balances/{agentId}` | Leave workflow and balances |
| POST | `/wfm/overtime-offers` (+ `/{id}/accept`) | Overtime marketplace |
| GET/POST | `/wfm/intraday` · `/reforecast` · `/recommendations` (+ `/{id}/apply`) | Comparison, conditional re-forecast, ranked recommendations, audited application |
| GET/POST | `/wfm/adherence` · `/wfm/exceptions` (+ `/{id}/decision`) | Adherence roll-ups; exception raise and approval |
| GET/PUT | `/wfm/shrinkage-profiles/{id}` · `/wfm/service-goals/{id}` | Shrinkage with realised comparison; goals |
| POST | `/wfm/coaching-slots` · `/wfm/capacity-plans` · `/wfm/scenarios` | `svc-qa` slot request returning a reservation or a **named infeasibility**; long-range planning; what-if |

### 9.13.2 Events

**Emitted** (domain `wfm`): `forecast.published`, `forecast.accuracy_degraded`, `staffing_requirement.computed`, `schedule.published`, `schedule.revised`, `agent_availability.changed`, `shift_segment.activated`, `swap_request.approved`, `leave_request.submitted|approved|rejected`, `overtime_offer.published|accepted|expired`, `adherence.breached`, `exception.approved`, `occupancy.threshold_breached`, `intraday.alert_raised`, `coaching_slot.reserved`, `capacity_plan.published`, `what_if_scenario.completed`.

**Consumed:** `akili.routing.work_item.enqueued|assigned|rejected`, `akili.routing.queue.overflowed`, `akili.agent.state.changed`, `akili.agent.capacity.exhausted`, `akili.voice.call.offered|answered|ended`, `akili.conversation.conversation.created|closed`, `akili.email.message.ingested`, `akili.ticket.ticket.created|status.changed|resolved`, `akili.sla.breach.imminent`, `akili.ai.session.started`, `akili.ai.resolution.claimed`, `akili.ai.handover.requested`, `akili.billing.resolution.recorded`, `akili.qa.evaluation.completed`, plus `config`-domain topology and calendar changes. All consumers idempotent on event `id`.

### 9.13.3 Failure modes

| Failure | Mitigation |
|---|---|
| `svc-analytics` stale or unavailable | Freshness watermark on every read; refuse to train past a staleness threshold; intraday shows an explicit "stale" state rather than an out-of-date number |
| Undetected structural break | Config-diff break markers, with the tracking-signal alarm as backstop |
| Patience unfittable | Erlang C alone, labelled; never a substituted constant |
| Optimiser infeasible | Declared relaxation ladder (soft first, then approval-gated hard relaxation) with a **named binding-constraint report**. Never a bare "infeasible". |
| Optimiser timeout | Best incumbent with objective value and optimality gap; the heuristic solution is always the floor |
| Broken agent-state series | Reject on ingest, alarm, exclude the agent-day with a visible data-quality flag rather than report a wrong number |
| Lost schedule projection | Schedules idempotently replayable; `svc-routing` re-reads the published projection on start-up and periodic reconcile |
| Month-boundary job storm | Per-tenant concurrency quotas, fair-share scheduling, staggered tenant run windows |
| Bad publish | Publication is explicit, audited, two-step and reversible; the previous version is one API call away |
| Cross-tenant leakage | RLS plus the mandatory §0.13.3 isolation test |

### 9.13.4 Scaling and compute profile

`svc-wfm` deploys as **three workload classes of one service** — API, forecast worker, optimiser worker — one contract, one datastore, one owner (§0.2.3), on separate node pools with taints and quotas. The **API/read** class is low-CPU and latency-sensitive on the general pool; its only synchronous Erlang evaluation is the interactive calculator, in microseconds. The **forecast worker** is CPU-bound and embarrassingly parallel across series, on a **dedicated tainted batch pool**. The **optimiser/simulation** worker is CPU-bound, long-running, memory-heavy and poorly parallel per problem though parallel across sites and scenarios, on a **dedicated tainted batch pool with per-tenant concurrency quotas** — an OVH RISE-XL (EPYC 9455, 48c/96t, **$354/month**) is the natural unit, and a single RISE-L (16c/32t, **$177/month**) covers early-stage batch entirely ([OVH prices](https://www.ovhcloud.com/en/bare-metal/prices/)).

**Isolation is absolute:** no forecast, optimisation or simulation ever executes inside an HTTP request; jobs are queued, durable, resumable and cancellable with progress reported to the UI. §0.3 mandates BullMQ on Valkey at MVP promoting to Temporal at V1, but BullMQ is a Node library and `svc-wfm` is Python, so at MVP `svc-wfm` uses a Valkey-backed Python queue with equivalent semantics on the same Valkey instance, moving to Temporal's Python SDK at V1.

**SLO arithmetic.** §0.11's *< 5 min per 10k intervals* is a **rate** — ~33 interval-outputs/second. A reference-tenant 4-week refresh is 2,688 × 400 ≈ **1.08m outputs**, i.e. ~9 core-hours: comfortable overnight across 16–48 cores, but **not** a wall-clock bound. Proposed additions: nightly full refresh inside a 4-hour window; interactive single queue-day re-forecast < 20 s; site intraday re-forecast < 60 s.

**Published limits:** 5 years of interval-grain history; 12-month interval-grain and 36-month monthly-grain planning horizons; 5,000 agents per optimisation before mandatory site decomposition; 2,000 forecast series per tenant per run; capped simulation replications with the accuracy-versus-time trade-off shown to the user.

---

## 9.14 MVP / V1 / V2 / Enterprise

Most of this document is not MVP, and pretending otherwise is how WFM modules ship broken. The smallest useful WFM is **honest interval actuals, a trustworthy staffing calculator, a manual schedule builder and adherence** — that quartet already replaces the spreadsheet the customer uses today, and everything else depends on the data foundation being right first.

| Capability | MVP | V1 | V2 | Ent. |
|---|:--:|:--:|:--:|:--:|
| Interval actuals, quality flags, gap handling | ✅ | | | |
| Interactive Erlang C + A + reconciled; patience fitting | ✅ | | | |
| Interval-level shrinkage; occupancy 78/85 monitoring | ✅ | | | |
| Manual schedule builder, templates, publish; agent roster view | ✅ | | | |
| Adherence, conformance, exceptions and approval | ✅ | | | |
| Seasonal-naive forecast + override layer; basic intraday | ✅ | | | |
| ETS / Holt-Winters + multi-seasonal decomposition | | ✅ | | |
| Country calendars, movable holidays, Ramadan/Eid regressors | | ✅ | | |
| AHT forecasting with talk/hold/wrap decomposition | | ✅ | | |
| Deferred-work backlog model | | ✅ | | |
| Backtesting harness with published accuracy | | ✅ | | |
| Heuristic optimiser; break and lunch optimisation | | ✅ | | |
| Shift swap; leave workflow, balances, blackouts | | ✅ | | |
| Overtime and VTO marketplace with cost | | ✅ | | |
| Full intraday recommendation engine | | ✅ | | |
| Coaching-slot integration with `svc-qa` | | ✅ | | |
| Containment forecasting, residual volume, sensitivity/what-if | | ✅ | | |
| SARIMAX with regressors; gradient-boosted forecasting | | | ✅ | |
| CP-SAT optimiser; discrete-event multi-skill simulation | | | ✅ | |
| Concurrency-efficiency fitting for digital | | | ✅ | |
| Shift bidding, self-scheduling, interval-level multi-skill | | | ✅ | |
| AI capacity scheduling (concurrency, rate limits, budget) | | | ✅ | |
| Multi-site follow-the-sun; per-`organization` SLA and chargeback | | | ✅ | |
| Ensemble forecasting, per-series selection, quantiles | | | | ✅ |
| Long-range capacity, hiring and attrition modelling | | | | ✅ |
| Multi-country cost-optimal allocation, multi-currency, FX variance | | | | ✅ |
| External WFM/HRIS bidirectional integration; column generation | | | | ✅ |

| Stage | The sale | Evidence the buyer needs |
|---|---|---|
| MVP | "Stop planning in a spreadsheet." Correct Erlang maths on your own data, with abandonment and your own patience curve, reconciling to actuals. | The C-versus-A delta in local currency; the occupancy chart against 78/85 |
| V1 | "Stop planning by hand." A forecast beating the naive baseline, an optimiser that fills the curve, breaks placed against demand, an intraday engine that says what to do at 11:00. | Published 4-week accuracy; overtime spend reduction; occupancy held below 85% |
| V2 | "Plan a real omnichannel, multi-skill, AI-assisted floor." | Multi-skill SL versus the Erlang-only plan; containment sensitivity with the residual-AHT effect |
| Ent. | "Plan across countries, clients and currencies." | Cost-optimal allocation savings; per-client SLA attainment; multi-currency variance decomposition |

---

## 9.15 Testing

**Forecast backtesting harness**, committed and run in CI on every forecasting change, over fixed anonymised datasets with known properties: clean high-volume seasonal; low-volume noisy; structural break; Ramadan/Eid effect; month-end and payday; fixture spikes; deliberate gaps and outliers; DST transition; live AI-containment ramp. Each gets rolling-origin evaluation over ≥12 origins at all horizons, reporting MAPE, WAPE, bias, tracking signal and interval dispersion. **Gate:** no candidate may worsen any dataset's 4-week WAPE beyond a stated tolerance, and every model must beat seasonal naive. A **leakage test** asserts a forecast generated at origin *t* is byte-identical whether or not post-*t* data is present — the most damaging and least visible class of forecasting bug.

**Erlang and simulation validation.** Erlang C against published reference tables and the [Call Centre Helper staffing calculator](https://www.callcentrehelper.com/online-call-centre-staffing-calculator-77780.htm) and [callcentretools calculator](https://www.callcentretools.com/tools/erlang-calculator/) across a grid of load, AHT and SL targets, with stated tolerance and documented rounding (integer agents, ceiling behaviour, the *c > A* boundary). Erlang A against the **Robbins & Harrison** published comparisons and the same calculator with abandons enabled; divergences are documented and explained, not silently tolerated. Numerical robustness: high load with large *c* (factorial overflow — the implementation must be recursive or log-space), *A* just below *c*, *A* > *c* (must return "infeasible at any SL", not nonsense), zero volume, single contact, AHT longer than the interval (steady-state violation — must warn). **Cross-validation:** the simulator configured as single-skill M/M/c with exponential patience must reproduce Erlang A within its confidence interval — the strongest single test in the module, validating two independent implementations against each other. **Back-validation:** a periodic job compares predicted SL, abandonment and occupancy against realised outcomes per queue; systematic prediction bias is a defect, measured rather than assumed away.

**Optimiser regression.** Fixed instances (small/medium/large; feasible/tight/infeasible) with **fixed seeds** and asserted determinism: objective no worse than a recorded baseline within tolerance, runtime within budget, zero hard-constraint violations, and correct identification of the binding constraint on the infeasible instance. Property-based tests generate random rosters and constraint sets and assert every returned schedule passes an **independently implemented constraint checker** — sharing code with the optimiser would validate its own bugs. **Constraint-violation tests**, one per hard constraint in §9.5.1, each constructed so the constraint is the *only* thing preventing a cheaper schedule: minimum rest across midnight; maximum consecutive days across a week boundary; **T4 language coverage as an infeasibility rather than a shortfall**; seat capacity with a hybrid on-site/remote split; licence ceiling; transport window and shuttle capacity; certification gating; per-language leave quota.

**Calendar, DST and time zone.** The 23- and 25-hour local day (correct paid hours across spring forward; non-existent local intervals handled; duplicated local hour not double-counted); sites in different DST regimes within one tenant, including one observing and one not; Morocco's Ramadan-linked DST suspension; southern-hemisphere DST; leap day and leap-week years; ISO week boundaries at year end; late-announced Eid dates; two simultaneous holiday calendars (site country plus served country); interval-size change mid-history; and **tzdata updates changing historical offsets — historical intervals must remain stable, which is why offsets are stored rather than derived.**

**Load and compute.** Forecast throughput against the §0.11 rate at 100 / 1,000 / 2,000 series, measuring wall-clock and cores; optimiser scaling at 50 / 500 / 1,500 / 5,000 agents, recording time-to-first-feasible and time-to-target-quality; simulation replication throughput; adherence computation at 1,500 agents × 96 intervals sustained; intraday freshness under load against < 10 s; ClickHouse latency over 5 years of interval actuals; and **batch-pool isolation verified by asserting API p95 latency is unaffected while the optimiser saturates its node pool** — the test that proves §9.13.4's isolation claim rather than asserting it.

---

## 9.16 Build versus buy

**The honest case for buying.** §0.2.7 says *"buy commodity, build the wedge,"* and enumerates the wedge as *"channel ownership, carrier abstraction, African language capability, the routing engine, the ticket/SLA engine, and the AI governance loop."* **WFM is not on that list**; read literally, Part 0 says buy it. The market agrees: **Smartz Solutions — the most directly comparable South African player, already using ZAR pricing as its differentiator — partners with CommunityWFM rather than building** ([partnership](https://blog.communitywfm.com/news/communitywfm-smartz-solutions-partner-uk-south-africa)). A serious local competitor with real customers looked at this and chose to integrate. WFM is also five distinct specialisms — forecasting, queueing theory, combinatorial optimisation, labour law across six-plus countries, leave entitlement — and the last two consume engineering months while producing no differentiation whatsoever.

**The case for building the core.** Three facts push back. First, **the data foundation is unavoidable**: any external WFM needs interval actuals at exactly §9.2's grain, plus agent-state series, plus queue topology, plus containment data no external WFM even has a field for — building that export is 60–70% of building the foundation itself, so adding Erlang C, Erlang A, patience fitting and adherence on top costs a handful of engineering weeks for capabilities with a published $27/agent/month comparator. Second, **the AI-native parts cannot be bought**: nothing on the market forecasts containment per intent per language, models residual-AHT inflation as containment rises, treats containment aggressiveness as an intraday lever, or schedules LLM budget and rate limits as constrained resources — and they exist only because the same platform owns the bot, the router and the plan. Third, **residency forecloses most vendors**: per D4 and §0.6, Rwandan, Zambian and Ethiopian tenant data cannot leave the country and Zambia's s.70(1) covers *processing*, so any bought component must be self-hostable inside a cell, which eliminates most of the market.

**Recommendation: build the staffing and intraday core, defer the deep optimiser, integrate at the enterprise end.**

| Component | Decision | Reasoning |
|---|---|---|
| Data foundation, interval actuals, quality handling | **Build** | Unavoidable; ours regardless of any other decision |
| Erlang C/A, patience fitting, reconciliation, shrinkage, occupancy | **Build** | Weeks of work; §9.4.7's retention argument is the commercial core; a published $27 comparator exists |
| Adherence, conformance, exceptions | **Build** | Depends wholly on our own agent-state series, and §9.8's guard rails are a product position we will not outsource |
| Forecasting: baseline → ETS → SARIMAX/GBM | **Build**, staged | §0.3 already mandates the Python forecasting stack; the African calendar work is small, high-value and specific to us |
| AI-native WFM (§9.10) | **Build — this is the wedge** | Unbuyable; possible only because we own `svc-ai-orchestrator`, `gw-llm` and `svc-language` |
| Schedule optimiser | **Build heuristic; adopt OR-Tools CP-SAT at V2** | Do not write a solver. OR-Tools is Apache-2.0 and self-hostable, matching §0.3's licence stance; the thin heuristic layer buys interruptibility CP-SAT alone does not give. |
| Labour-law and entitlement rule packs | **Buy the content, build the engine** | The engine is generic effective-dated parameter evaluation; the *content* is legal advice per country under version control. Writing employment law from memory is the highest-risk activity available in this module. |
| Payroll, HRIS, time-and-attendance of record | **Do not build. Integrate.** | Deep, out of scope, locally fragmented |
| External WFM interoperability | **Build the adapter at Enterprise** | A bidirectional adapter (publish interval actuals, agent-state series, schedules; consume schedules and leave) for CommunityWFM, NICE, Verint and Alvaria removes the "we already own WFM" objection from every enterprise deal instead of forcing a displacement fight |

This applies §0.2.7 properly rather than literally: the commodity parts — solver, legal content, HRIS, payroll — are bought or integrated; the parts that genuinely are the wedge — a data foundation we must own anyway, and AI-native planning no vendor has — are built. It also fits the bootstrapping philosophy: MVP WFM is a few weeks of one Python engineer on data we already hold, priced at $5–9/agent/month against a $27 published comparator, and the deep optimiser waits until a customer is large enough to pay for V2. **Recorded as a proposed ADR**, since extending §0.2.7's wedge list to include AI-native workforce planning requires a documented supersession.
