/**
 * Analytics, live-operations, approval, escalation and alert fixtures
 * (owned by the web-supervisor build). Every person, organisation and figure is
 * fictional. Generated data is seeded, so it is stable across reloads, and is
 * built at the atomic grain with integer counts so every aggregate reconciles
 * (offered = handled + abandoned; resolution modes sum to eligible contacts).
 */
import type { Channel, Conversation, Message, SlaClock, Tier } from './domain';
import { ago, conversations, customerById, hr, langByCode, min, sec, T0 } from './fixtures';

/* ------------------------------------------------------------------ helpers */

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function seedOf(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
/** Deterministic random stream for a named fixture. */
export const seeded = (name: string) => mulberry32(seedOf(name));

/** Split an integer total into parts by weight, exactly (largest remainder). */
export function apportion(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  const raw = weights.map((w) => (total * w) / sum);
  const out = raw.map(Math.floor);
  let rest = total - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]);
  for (let k = 0; rest > 0; k = (k + 1) % order.length, rest--) out[order[k][1]]++;
  return out;
}

export const ORG_IDS = ['org_nyota', 'org_baobab', 'org_mlima'] as const;
export type OrgId = (typeof ORG_IDS)[number];

/* ------------------------------------------------- agent ↔ organisation map */

/** Which end-clients each agent is skilled and licensed to serve. */
export const agentOrgs: Record<string, OrgId[]> = {
  agt_thandi: ['org_nyota', 'org_baobab', 'org_mlima'],
  agt_brian: ['org_nyota', 'org_baobab'],
  agt_nkechi: ['org_nyota', 'org_baobab'],
  agt_sipho: ['org_mlima'],
  agt_zainab: ['org_nyota'],
  agt_kofi: ['org_mlima'],
  agt_lindiwe: ['org_mlima'],
  agt_daniel: ['org_baobab'],
  agt_fatou: ['org_nyota'],
  agt_ngozi: ['org_nyota'],
  agt_tendai: ['org_mlima'],
  agt_amara: ['org_mlima'],
  agt_musa: ['org_baobab'],
  agt_nomsa: ['org_mlima'],
};

/* ------------------------------------------------- live queue seed (today) */

export interface AtRiskItem {
  id: string;
  customer: string;
  channel: Channel;
  waitingSec: number;
  priority: number;
  reason: string;
  language: string;
}
export interface OverflowEvent {
  id: string;
  at: number;
  count: number;
  to: string;
  reason: string;
}
export interface QueueLiveSeed {
  queueId: string;
  offered: number;
  asaSec: number;
  aiActive: number;
  aiEligible: number;
  aiContained: number;
  aiHandovers: number;
  csatResponses: number;
  csatSatisfied: number;
  /** Customers currently waiting, by wait bucket (<20s, 20–60s, 1–2m, 2–5m, >5m) or email ageing buckets. */
  waitBuckets: number[];
  atRisk: AtRiskItem[];
  overflow: OverflowEvent[];
  callbacksOutstanding: number;
}

export const queueLive: QueueLiveSeed[] = [
  {
    queueId: 'q_disputes', offered: 66, asaSec: 31, aiActive: 9, aiEligible: 84, aiContained: 32, aiHandovers: 52, csatResponses: 18, csatSatisfied: 15,
    waitBuckets: [1, 1, 1, 0, 0], callbacksOutstanding: 0,
    atRisk: [
      { id: 'r1', customer: 'Amina Okoye', channel: 'web_chat', waitingSec: 44, priority: 82, reason: 'Premium customer · refund decision needs Tier-3 approval', language: 'en-NG' },
      { id: 'r2', customer: 'Bola Adeyemi', channel: 'whatsapp', waitingSec: 74, priority: 64, reason: 'Waiting past 60 s threshold · only 1 agent available', language: 'en-NG' },
    ],
    overflow: [{ id: 'o1', at: ago(min(48)), count: 4, to: 'Nyota · General', reason: 'Wait > 120 s for 3 min' }],
  },
  {
    queueId: 'q_transfers', offered: 90, asaSec: 18, aiActive: 14, aiEligible: 166, aiContained: 95, aiHandovers: 71, csatResponses: 27, csatSatisfied: 24,
    waitBuckets: [1, 0, 0, 0, 0], callbacksOutstanding: 1,
    atRisk: [], overflow: [],
  },
  {
    queueId: 'q_cards', offered: 58, asaSec: 74, aiActive: 7, aiEligible: 77, aiContained: 34, aiHandovers: 43, csatResponses: 14, csatSatisfied: 10,
    waitBuckets: [1, 1, 1, 2, 0], callbacksOutstanding: 2,
    atRisk: [
      { id: 'r3', customer: 'Emeka Obi', channel: 'web_chat', waitingSec: 168, priority: 70, reason: 'No agent available with Cards skill · overflow pending', language: 'en-NG' },
      { id: 'r4', customer: 'Awa Ndiaye', channel: 'whatsapp', waitingSec: 131, priority: 58, reason: 'French speaker · 1 of 3 French-skilled agents on shift', language: 'fr' },
      { id: 'r5', customer: 'Joyce Wambui', channel: 'web_chat', waitingSec: 97, priority: 55, reason: 'Repeat contact · card declined 3rd time this week', language: 'en-KE' },
    ],
    overflow: [
      { id: 'o2', at: ago(min(22)), count: 3, to: 'Nyota · General', reason: 'No available agents for 90 s' },
      { id: 'o3', at: ago(min(71)), count: 2, to: 'Nyota · General', reason: 'Wait > 120 s for 3 min' },
    ],
  },
  {
    queueId: 'q_orders', offered: 107, asaSec: 46, aiActive: 16, aiEligible: 246, aiContained: 150, aiHandovers: 96, csatResponses: 31, csatSatisfied: 27,
    waitBuckets: [0, 1, 1, 0, 0], callbacksOutstanding: 0,
    atRisk: [
      { id: 'r6', customer: 'Wanjiru Kamau', channel: 'whatsapp', waitingSec: 95, priority: 55, reason: 'Sentiment falling · delivery needed for event tomorrow', language: 'sw' },
    ],
    overflow: [],
  },
  {
    queueId: 'q_returns', offered: 43, asaSec: 0, aiActive: 3, aiEligible: 41, aiContained: 9, aiHandovers: 32, csatResponses: 6, csatSatisfied: 4,
    waitBuckets: [4, 3, 2, 0, 0], callbacksOutstanding: 0,
    atRisk: [
      { id: 'r7', customer: 'João Mabunda', channel: 'email', waitingSec: 3120, priority: 72, reason: 'Escalated refund KES 48,500 · resolution SLA 2 h left', language: 'pt' },
    ],
    overflow: [],
  },
  {
    queueId: 'q_policy', offered: 47, asaSec: 0, aiActive: 4, aiEligible: 45, aiContained: 14, aiHandovers: 31, csatResponses: 9, csatSatisfied: 8,
    waitBuckets: [2, 1, 1, 2, 0], callbacksOutstanding: 0,
    atRisk: [
      { id: 'r8', customer: 'Kwame Mensah', channel: 'email', waitingSec: 18200, priority: 40, reason: 'AI draft awaiting approval · first-response SLA 3 h left', language: 'en-GH' },
    ],
    overflow: [],
  },
  {
    queueId: 'q_claims', offered: 32, asaSec: 52, aiActive: 2, aiEligible: 22, aiContained: 3, aiHandovers: 19, csatResponses: 7, csatSatisfied: 5,
    waitBuckets: [0, 1, 0, 1, 0], callbacksOutstanding: 1,
    atRisk: [
      { id: 'r9', customer: 'Sibusiso Ndlovu', channel: 'whatsapp', waitingSec: 372, priority: 66, reason: 'isiZulu (T2, AI off) · no isiZulu-skilled agent available', language: 'zu' },
    ],
    overflow: [{ id: 'o4', at: ago(min(15)), count: 1, to: 'Mlima · Policy service', reason: 'Language skill unavailable' }],
  },
];

/* ------------------------------------------------ intraday series (today) */

export interface IntradaySeries {
  labels: string[];
  offered: number[];
  handled: number[];
  aiResolved: number[];
}

const hourShape = (h: number) => {
  // Two peaks (late morning, mid-afternoon), quiet overnight.
  const day = Math.exp(-((h - 10.5) ** 2) / 6) + 0.85 * Math.exp(-((h - 15) ** 2) / 7);
  return 0.06 + day;
};
const orgScale: Record<OrgId, number> = { org_nyota: 30, org_baobab: 21, org_mlima: 9 };
const orgAiShare: Record<OrgId, number> = { org_nyota: 0.42, org_baobab: 0.5, org_mlima: 0.22 };

/** The last 20 completed half-hour intervals. */
export function intraday(orgIds: readonly string[]): IntradaySeries {
  const n = 20;
  const now = new Date(T0);
  const curStart = new Date(now);
  curStart.setMinutes(now.getMinutes() < 30 ? 0 : 30, 0, 0);
  curStart.setTime(curStart.getTime() - 30 * 60_000); // last completed interval
  const labels: string[] = [];
  const offered: number[] = new Array(n).fill(0);
  const handled: number[] = new Array(n).fill(0);
  const aiResolved: number[] = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    const t = new Date(curStart.getTime() - (n - 1 - i) * 30 * 60_000);
    labels.push(`${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`);
  }
  for (const org of orgIds as OrgId[]) {
    const rnd = seeded(`intraday-${org}-${curStart.getHours()}`);
    for (let i = 0; i < n; i++) {
      const t = new Date(curStart.getTime() - (n - 1 - i) * 30 * 60_000);
      const h = t.getHours() + t.getMinutes() / 60;
      const o = Math.round(orgScale[org] * hourShape(h) * (0.88 + rnd() * 0.24));
      const ai = Math.round(o * orgAiShare[org] * (0.9 + rnd() * 0.2));
      const ab = Math.round((o - ai) * (0.03 + rnd() * 0.03));
      offered[i] += o;
      aiResolved[i] += ai;
      handled[i] += o - ab;
    }
  }
  return { labels, offered, handled, aiResolved };
}

/* --------------------------------------------- reporting facts (history) */

export type HandoverReason =
  | 'explicit_request'
  | 'tier3_tool'
  | 'low_confidence'
  | 'sentiment'
  | 'compliance_interrupt'
  | 'tool_failure'
  | 'loop_detected'
  | 'out_of_policy';

export const handoverReasonLabel: Record<HandoverReason, string> = {
  explicit_request: 'Asked for a person',
  tier3_tool: 'Tier-3 tool',
  low_confidence: 'Low confidence',
  sentiment: 'Negative sentiment',
  compliance_interrupt: 'Compliance interrupt',
  tool_failure: 'Tool failure',
  loop_detected: 'Loop detected',
  out_of_policy: 'Out of policy',
};
const reasonWeights: Record<HandoverReason, number> = {
  explicit_request: 29, tier3_tool: 21, low_confidence: 17, sentiment: 11, compliance_interrupt: 8, tool_failure: 7, loop_detected: 4, out_of_policy: 3,
};
const REASONS = Object.keys(reasonWeights) as HandoverReason[];

/** One row per business day × organisation × channel × language. All counts are integers. */
export interface FactRow {
  dayIndex: number; // 1 = yesterday, 2 = the day before, …
  date: number; // local midnight
  orgId: OrgId;
  channel: Channel;
  language: string;
  offered: number;
  eligible: number; // automation-eligible (canonical containment denominator)
  verified: number; // AI-completed + passed post-hoc verification (billable)
  contained: number; // AI-completed, not verified
  assisted: number; // AI involved, handed to a person
  humanOnly: number; // never eligible for AI
  abandoned: number; // abandoned in queue (after short-abandon threshold)
  shortAbandons: number;
  humanHandled: number;
  handled: number;
  slEligible: number;
  slMet: number;
  handleSec: number; // sum over humanHandled
  frtSec: number;
  frtCount: number;
  fcrBase: number;
  fcrMet: number;
  surveys: number;
  responses: number;
  satisfied: number;
  scoreSum: number;
  aiResponses: number;
  aiSatisfied: number;
  reasons: Record<HandoverReason, number>;
}

export interface TicketFactRow {
  dayIndex: number;
  date: number;
  orgId: OrgId;
  created: number;
  resolved: number;
  reopened: number;
  backlogEnd: number;
  frtStopped: number;
  frtMet: number;
  resStopped: number;
  resMet: number;
  ageing: number[]; // <4h, 4–24h, 1–3d, 3–7d, 7–30d, >30d at end of day
}

export interface HourlyRow {
  hour: number;
  orgId: OrgId;
  offered: number;
  handled: number;
  aiResolved: number;
  slEligible: number;
  slMet: number;
}

const orgDaily: Record<OrgId, number> = { org_nyota: 640, org_baobab: 430, org_mlima: 190 };
const orgChannelMix: Record<OrgId, Record<Channel, number>> = {
  org_nyota: { web_chat: 0.55, whatsapp: 0.35, email: 0.1 },
  org_baobab: { web_chat: 0.25, whatsapp: 0.6, email: 0.15 },
  org_mlima: { web_chat: 0.3, whatsapp: 0.2, email: 0.5 },
};
export const orgLanguageMix: Record<OrgId, Record<string, number>> = {
  org_nyota: { 'en-NG': 0.5, 'en-KE': 0.17, sw: 0.18, fr: 0.05, ar: 0.05, ha: 0.05 },
  org_baobab: { 'en-KE': 0.52, sw: 0.4, pt: 0.04, am: 0.04 },
  org_mlima: { 'en-ZA': 0.7, af: 0.14, zu: 0.12, nr: 0.04 },
};
const orgContainment: Record<OrgId, number> = { org_nyota: 0.47, org_baobab: 0.55, org_mlima: 0.3 };
const channelAiFactor: Record<Channel, number> = { web_chat: 1, whatsapp: 1.05, email: 0.55 };
const tierEligible: Record<Tier, number> = { T1: 0.9, T2: 0.72, T3: 0, T4: 0 };
const tierContain: Record<Tier, number> = { T1: 1, T2: 0.78, T3: 0, T4: 0 };
const ahtBase: Record<Channel, number> = { web_chat: 340, whatsapp: 420, email: 560 };
const frtBase: Record<Channel, number> = { web_chat: 34, whatsapp: 71, email: 3.1 * 3600 };
const abandonBase: Record<Channel, number> = { web_chat: 0.05, whatsapp: 0.035, email: 0 };
const slBase: Record<OrgId, number> = { org_nyota: 0.81, org_baobab: 0.85, org_mlima: 0.86 };

/** The language is automation-eligible only if enabled for the tenant and tier T1/T2 for text (§0.9). */
export function aiEligibleLanguage(code: string) {
  const l = langByCode(code);
  return !!l && l.enabled && (l.tier_text === 'T1' || l.tier_text === 'T2');
}

function midnight(daysAgo: number) {
  const d = new Date(T0);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return d.getTime();
}

function buildFacts() {
  const facts: FactRow[] = [];
  const tickets: TicketFactRow[] = [];
  const backlog: Record<OrgId, number> = { org_nyota: 96, org_baobab: 74, org_mlima: 58 };
  for (let dayIndex = 60; dayIndex >= 1; dayIndex--) {
    const date = midnight(dayIndex);
    const dow = new Date(date).getDay();
    const weekday = dow === 6 ? 0.72 : dow === 0 ? 0.56 : dow === 1 ? 1.12 : 1;
    for (const orgId of ORG_IDS) {
      const rnd = seeded(`facts-${orgId}-${dayIndex}`);
      const dayVol = orgDaily[orgId] * weekday * (0.9 + rnd() * 0.2) * (orgId === 'org_mlima' && (dow === 0 || dow === 6) ? 0.6 : 1);
      const dayContain = orgContainment[orgId] * (0.94 + rnd() * 0.12) * (1 + (60 - dayIndex) * 0.0012);
      const daySl = Math.min(0.97, slBase[orgId] * (0.94 + rnd() * 0.1));
      for (const channel of ['web_chat', 'whatsapp', 'email'] as Channel[]) {
        for (const [language, share] of Object.entries(orgLanguageMix[orgId])) {
          const lang = langByCode(language);
          const tier = lang.tier_text;
          const offered = Math.max(0, Math.round(dayVol * orgChannelMix[orgId][channel] * share * (0.9 + rnd() * 0.2)));
          const eligible = aiEligibleLanguage(language) ? Math.round(offered * tierEligible[tier]) : 0;
          const aiResolved = Math.round(eligible * Math.min(0.85, dayContain * channelAiFactor[channel] * tierContain[tier]));
          const verified = Math.round(aiResolved * (0.8 + rnd() * 0.08));
          const contained = aiResolved - verified;
          const assisted = eligible - aiResolved;
          const humanOnly = offered - eligible;
          const queued = assisted + humanOnly;
          const abandonedAll = Math.round(queued * abandonBase[channel] * (0.7 + rnd() * 0.6) * (tier === 'T4' || tier === 'T3' ? 1.6 : 1));
          const shortAbandons = Math.round(abandonedAll * 0.3);
          const abandoned = abandonedAll - shortAbandons;
          const humanHandled = queued - abandonedAll;
          const handled = aiResolved + humanHandled;
          const slEligible = queued - shortAbandons;
          const slMet = Math.round(humanHandled * Math.min(0.99, daySl * (tier === 'T4' || tier === 'T3' ? 0.82 : 1)));
          const aht = ahtBase[channel] * (0.92 + rnd() * 0.16) * (tier === 'T3' || tier === 'T4' ? 1.25 : 1);
          const fcr = 0.74 + rnd() * 0.08;
          const responses = Math.round(handled * (0.18 + rnd() * 0.08));
          const satPct = 0.82 + rnd() * 0.08;
          const satisfied = Math.round(responses * satPct);
          const aiResponses = Math.round(responses * (handled ? aiResolved / handled : 0));
          const aiSatisfied = Math.round(aiResponses * (satPct - 0.04));
          const reasonCounts = apportion(assisted, REASONS.map((r) => reasonWeights[r] * (0.8 + rnd() * 0.4)));
          const reasons = Object.fromEntries(REASONS.map((r, i) => [r, reasonCounts[i]])) as Record<HandoverReason, number>;
          facts.push({
            dayIndex, date, orgId, channel, language, offered, eligible, verified, contained, assisted, humanOnly,
            abandoned, shortAbandons, humanHandled, handled, slEligible, slMet: Math.min(slMet, slEligible),
            handleSec: Math.round(aht * humanHandled),
            frtSec: Math.round(frtBase[channel] * (0.85 + rnd() * 0.3) * handled), frtCount: handled,
            fcrBase: handled, fcrMet: Math.round(handled * fcr),
            surveys: Math.round(handled * 0.7), responses, satisfied,
            scoreSum: Math.round(responses * (3.9 + satPct * 0.6) * 100) / 100,
            aiResponses, aiSatisfied, reasons,
          });
        }
      }
      // tickets
      const trnd = seeded(`tickets-${orgId}-${dayIndex}`);
      const created = Math.round(dayVol * (orgId === 'org_mlima' ? 0.22 : 0.12) * (0.9 + trnd() * 0.2));
      const resolved = Math.round(created * (0.92 + trnd() * 0.14));
      const reopened = Math.round(resolved * (0.03 + trnd() * 0.03));
      backlog[orgId] = Math.max(20, backlog[orgId] + created - resolved + reopened);
      const frtStopped = created;
      const frtMet = Math.round(frtStopped * (0.88 + trnd() * 0.08));
      const resStopped = resolved;
      const resMet = Math.round(resStopped * (0.83 + trnd() * 0.1));
      const ageing = apportion(backlog[orgId], [0.22, 0.31, 0.24, 0.13, 0.08, 0.02]);
      tickets.push({ dayIndex, date, orgId, created, resolved, reopened, backlogEnd: backlog[orgId], frtStopped, frtMet, resStopped, resMet, ageing });
    }
  }
  return { facts, tickets };
}

const built = buildFacts();
export const factRows: FactRow[] = built.facts;
export const ticketFacts: TicketFactRow[] = built.tickets;

/** Yesterday by hour, apportioned exactly from the day's org totals. */
export const yesterdayHourly: HourlyRow[] = (() => {
  const rows: HourlyRow[] = [];
  const weights = Array.from({ length: 24 }, (_, h) => hourShape(h + 0.5));
  for (const orgId of ORG_IDS) {
    const day = factRows.filter((f) => f.dayIndex === 1 && f.orgId === orgId);
    const sum = (k: keyof FactRow) => day.reduce((a, f) => a + (f[k] as number), 0);
    const rnd = seeded(`hourly-${orgId}`);
    const w = weights.map((x) => x * (0.9 + rnd() * 0.2));
    const offered = apportion(sum('offered'), w);
    const handled = apportion(sum('handled'), w);
    const ai = apportion(sum('verified') + sum('contained'), w);
    const slE = apportion(sum('slEligible'), w);
    // service level dips at the peaks
    const slW = w.map((x, h) => x * (h === 10 || h === 11 || h === 15 ? 0.86 : 1));
    const slM = apportion(sum('slMet'), slW).map((v, i) => Math.min(v, slE[i]));
    for (let h = 0; h < 24; h++) rows.push({ hour: h, orgId, offered: offered[h], handled: handled[h], aiResolved: ai[h], slEligible: slE[h], slMet: slM[h] });
  }
  return rows;
})();

/* ------------------------------------------------- metric definition registry */

export interface MetricDefinition {
  key: string;
  version: number;
  name: string;
  definition: string;
  formula: string;
  effectiveFrom: string;
  note?: string;
}

export const metricDefinitions: MetricDefinition[] = [
  { key: 'contacts_offered', version: 1, name: 'Contacts offered', effectiveFrom: '1 Jul 2026', formula: 'count(work_item) where enqueued_at in period', definition: 'Every work item entering a queue or an AI agent in the period, including those later abandoned or overflowed. One count per work item, not per offer.' },
  { key: 'contacts_handled', version: 1, name: 'Contacts handled', effectiveFrom: '1 Jul 2026', formula: 'AI-resolved + human-handled', definition: 'Work items reaching an AI-accepted resolution or an agent-accepted state. A contact handled by two agents in sequence counts once.' },
  { key: 'abandonment_rate', version: 2, name: 'Abandonment rate', effectiveFrom: '1 Sep 2026', formula: 'abandoned (≥ 10 s) ÷ offered', definition: 'Contacts the customer ended before acceptance, excluding short abandons under 10 s. The inclusive figure is shown alongside.', note: 'v2 excludes short abandons from the headline; v1 included them.' },
  { key: 'service_level', version: 3, name: 'Service level', effectiveFrom: '1 Oct 2026', formula: 'answered within threshold ÷ (offered − short abandons)', definition: 'Share of queued contacts answered within the queue threshold (chat 60 s, WhatsApp 120 s, email 8 business hours) on the queue’s business calendar. Abandons after 10 s count as failures.' },
  { key: 'asa', version: 1, name: 'ASA', effectiveFrom: '1 Jul 2026', formula: 'mean(accepted_at − enqueued_at) over answered', definition: 'Average speed of answer, answered contacts only, messaging queues. Shown with P90 in reports because the mean hides the tail.' },
  { key: 'aht', version: 2, name: 'Average handle time', effectiveFrom: '1 Aug 2026', formula: 'Σ attributed handle seconds ÷ human-handled', definition: 'Digital handle time apportioned across concurrent conversations by concurrency cost, so an agent’s attributed time sums to their occupied time. Excludes queue wait.' },
  { key: 'first_response_time', version: 2, name: 'First response time', effectiveFrom: '1 Aug 2026', formula: 'mean(first substantive response − inbound)', definition: 'Business time from inbound to the first substantive AI or agent response. Automated acknowledgements never qualify.' },
  { key: 'fcr', version: 1, name: 'First-contact resolution', effectiveFrom: '1 Jul 2026', formula: '1 − repeat contacts (same customer, same intent, 7 days) ÷ resolved', definition: 'No-repeat-contact method, 7-day window, cohorted on resolution date. Not comparable with survey-based FCR.' },
  { key: 'csat', version: 1, name: 'CSAT', effectiveFrom: '1 Jul 2026', formula: 'responses scoring 4–5 ÷ responses', definition: 'Percent satisfied on the 5-point post-contact survey. Always reported with its response rate and split by resolution mode.' },
  { key: 'containment_rate', version: 2, name: 'AI containment', effectiveFrom: '1 Nov 2026', formula: '(Verified + Contained) ÷ automation-eligible contacts', definition: 'Contacts handled end to end with no human involvement, over automation-eligible contacts: intents the AI is entitled to attempt, in languages at T1/T2 for the channel, within policy. Never presented as the resolution rate.', note: 'v2 removed T3/T4 and disabled languages from the denominator. v1 divided by all AI-touched conversations.' },
  { key: 'verified_resolution_rate', version: 1, name: 'Verified resolutions', effectiveFrom: '1 Jul 2026', formula: 'Verified ÷ automation-eligible contacts', definition: 'AI-completed resolutions that passed post-hoc verification and were not escalated. The billable population; reconciles to the Resolution Ledger with zero tolerance.' },
  { key: 'handover_rate', version: 1, name: 'Handover rate', effectiveFrom: '1 Jul 2026', formula: 'Assisted escalations ÷ contacts with AI involvement', definition: 'AI gathered context then handed to a person. Not billed. Broken down by reason code.' },
  { key: 'occupancy', version: 1, name: 'Occupancy', effectiveFrom: '1 Jul 2026', formula: 'handling seconds ÷ routable seconds (rolling 30 min)', definition: 'Active handling time over time in available, on-interaction and wrap-up. Breaks and training are shrinkage, not idle. Target 78%; alarm at 85% (cannot be disabled).' },
  { key: 'ticket_sla_met', version: 1, name: 'Ticket SLA met', effectiveFrom: '1 Jul 2026', formula: 'timers stopped within target ÷ timers stopped, per timer type', definition: 'First-response and resolution timers are reported separately and never blended. Paused time (pending customer / third party) is excluded.' },
  { key: 'ticket_backlog', version: 1, name: 'Ticket backlog', effectiveFrom: '1 Jul 2026', formula: 'open tickets at end of business day', definition: 'Open tickets at the interval boundary, by age bucket.' },
];
export const metricDef = (key: string) => metricDefinitions.find((m) => m.key === key);

/** Nightly reconciliation (§11.9.1) — all zero-tolerance jobs passed. */
export const reconciliation = {
  checkedAt: (() => {
    const d = new Date(T0);
    d.setHours(6, 0, 0, 0);
    if (d.getTime() > T0) d.setDate(d.getDate() - 1);
    return d.getTime();
  })(),
  jobs: [
    { name: 'Interaction counts', source: 'svc-conversation', target: 'fact_interaction', tolerance: '0' },
    { name: 'Resolution ledger', source: 'svc-billing', target: 'fact_resolution_claim', tolerance: '0' },
    { name: 'Ticket lifecycle', source: 'svc-ticket', target: 'fact_ticket_snapshot', tolerance: '0' },
    { name: 'Agent state timeline', source: 'svc-presence', target: 'fact_agent_state_span', tolerance: '± 1 s / agent-day' },
    { name: 'Survey dispatch', source: 'svc-notify', target: 'fact_survey_response', tolerance: '0' },
  ],
};

/* ---------------------------------------------------------- live conversations */

export type LiveMode = 'ai' | 'human' | 'waiting';
export interface LiveConversation extends Conversation {
  customerName: string;
  mode: LiveMode;
  agentName?: string;
  agentId?: string;
  startedAt: number;
  aiAgent?: string;
  /** Scripted turns revealed over time so the monitor view is visibly live. */
  upcoming?: Omit<Message, 'at'>[];
  qaFlag?: string;
}

const m = (id: string, role: Message['role'], text: string, at: number, extra: Partial<Message> = {}): Message => ({ id, role, text, at, ...extra });
const ai = (id: string, author: string, text: string, at: number, confidence: number, extra: Partial<Message> = {}): Message =>
  m(id, 'ai_agent', text, at, { author, confidence, model: 'gw-llm/standard', ...extra });

const fromFixture = (id: string, mode: LiveMode, agentName?: string, agentId?: string): LiveConversation => {
  const c = conversations.find((x) => x.id === id)!;
  return {
    ...c,
    customerName: customerById(c.customerId).name,
    mode,
    agentName,
    agentId,
    startedAt: c.messages[0]?.at ?? ago(min(10)),
    aiAgent: c.organizationId === 'org_nyota' ? 'Nyota AI' : c.organizationId === 'org_baobab' ? 'Baobab AI' : 'Mlima AI',
  };
};

const base = (
  id: string, customerName: string, organizationId: OrgId, channel: Channel, queue: string, language: string,
  mode: LiveMode, sentiment: number[], messages: Message[], extra: Partial<LiveConversation> = {},
): LiveConversation => ({
  id, workItemId: `wi_${id.replace('cnv_', '')}`, channel, customerId: `cus_${id.replace('cnv_', '')}`, organizationId, queue, state: mode === 'waiting' ? 'pending' : 'active',
  priority: 50, language, messages, sentiment, compliance: mode !== 'human' || messages.some((x) => x.kind === 'disclosure') ? ['AI disclosed'] : [],
  unread: 0, tags: [], concurrencyCost: channel === 'email' ? 0.15 : 0.25, aiHandled: messages.some((x) => x.role === 'ai_agent'),
  customerName, mode, startedAt: messages[0]?.at ?? ago(min(5)),
  aiAgent: organizationId === 'org_nyota' ? 'Nyota AI' : organizationId === 'org_baobab' ? 'Baobab AI' : 'Mlima AI',
  ...extra,
});

const nyotaDisclosure = 'You’re chatting with Nyota’s AI assistant. A person can join at any time — just ask.';
const baobabDisclosure = 'You’re chatting with Baobab’s AI assistant. A person can join at any time.';
const mlimaDisclosure = 'You’re chatting with Mlima’s AI assistant. Ask for a person at any time.';
const chatSla = (startedAgo: number, target: number, policy: string, kind: SlaClock['kind'] = 'first_response'): SlaClock => ({ kind, policy, startedAt: ago(startedAgo), targetMs: target });

export const liveConversations: LiveConversation[] = [
  /* ---- waiting for an agent ---- */
  fromFixture('cnv_amina', 'waiting'),
  base('cnv_emeka', 'Emeka Obi', 'org_nyota', 'web_chat', 'Nyota · Cards', 'en-NG', 'waiting', [0.0, -0.1, -0.3, -0.42], [
    m('e1', 'system', nyotaDisclosure, ago(min(7)), { kind: 'disclosure' }),
    m('e2', 'customer', 'My card was declined at Shoprite twice but I have money in the wallet', ago(min(6) + sec(40))),
    ai('e3', 'Nyota AI', 'I’m sorry about that. I can see two declines on card •••• 2208 today, both marked “merchant category blocked”. Did you recently change your card controls in the app?', ago(min(6)), 0.82, { promptVersion: 'nyota-support@22' }),
    m('e4', 'customer', 'No I did not change anything', ago(min(5) + sec(20))),
    ai('e5', 'Nyota AI', 'Thanks. The block was set by our fraud rules, and only a colleague can review and lift it. I’m connecting you now — they’ll see everything we’ve discussed.', ago(min(4) + sec(50)), 0.61, { kind: 'transition', promptVersion: 'nyota-support@22' }),
    m('e6', 'system', 'Handover · Fraud-rule block needs a person (Tier 3)', ago(min(4) + sec(48)), { kind: 'handover_marker' }),
    m('e7', 'customer', 'I am standing at the till', ago(sec(40))),
  ], { priority: 70, waitingSince: ago(sec(168)), sla: chatSla(sec(168), min(3), 'Standard chat · 3 min') }),
  base('cnv_sibusiso', 'Sibusiso Ndlovu', 'org_mlima', 'whatsapp', 'Mlima · Claims', 'zu', 'waiting', [-0.1, -0.25, -0.4], [
    m('s1', 'system', 'isiZulu is a human-only language for this tenant — routed directly to a person.', ago(min(6) + sec(12)), { kind: 'transition' }),
    m('s2', 'customer', 'Sawubona, ngifuna ukwazi ngesimo sesicelo sami CLM-77341', ago(min(6) + sec(12))),
    m('s3', 'system', 'Waiting for an isiZulu-skilled agent · overflow to Policy service tried', ago(min(2)), { kind: 'handover_marker' }),
    m('s4', 'customer', 'Ngisalindile', ago(sec(50))),
  ], { priority: 66, aiHandled: false, compliance: [], waitingSince: ago(sec(372)), sla: chatSla(sec(372), min(5), 'Claims messaging · 5 min') }),
  base('cnv_bola', 'Bola Adeyemi', 'org_nyota', 'whatsapp', 'Nyota · Disputes', 'en-NG', 'waiting', [0.1, -0.05, -0.2], [
    m('b1', 'system', nyotaDisclosure, ago(min(4)), { kind: 'disclosure' }),
    m('b2', 'customer', 'I sent 25k to the wrong number. Can you reverse it?', ago(min(3) + sec(40))),
    ai('b3', 'Nyota AI', 'I understand. Reversals need the recipient’s consent and a person to raise the request. I’ve logged transfer TRF-55871 (₦25,000) and I’m connecting you to a colleague now.', ago(min(3)), 0.74, { kind: 'transition', promptVersion: 'nyota-support@22' }),
    m('b4', 'system', 'Handover · Explicit policy: reversal requests need a person', ago(min(2) + sec(58)), { kind: 'handover_marker' }),
  ], { priority: 64, waitingSince: ago(sec(74)), sla: chatSla(sec(74), min(2), 'Disputes messaging · 2 min') }),

  /* ---- AI-led, live ---- */
  base('cnv_chinedu', 'Chinedu Okafor', 'org_nyota', 'web_chat', 'Nyota · Transfers', 'en-NG', 'ai', [0.1, 0.15, 0.2, 0.3], [
    m('c1', 'system', nyotaDisclosure, ago(min(3)), { kind: 'disclosure' }),
    m('c2', 'customer', 'How do I increase my daily transfer limit?', ago(min(2) + sec(50))),
    ai('c3', 'Nyota AI', 'You can raise your daily limit from ₦200,000 to ₦1,000,000 once your account is at KYC Tier 3. I can check your tier — I’ve sent a code to your phone ending 0623.', ago(min(2) + sec(40)), 0.93, { promptVersion: 'nyota-support@22', citations: [{ articleId: 'kb_limits', title: 'Transfer limits by KYC tier', anchor: '§1', version: 6 }] }),
    m('c4', 'customer', '551902', ago(min(1) + sec(55))),
    ai('c5', 'Nyota AI', 'Thanks, you’re verified. Your account is at Tier 2. To move to Tier 3 I’ll need a photo of your NIN slip and a selfie — would you like the upload link?', ago(min(1) + sec(40)), 0.91, { promptVersion: 'nyota-support@22' }),
  ], {
    upcoming: [
      { id: 'c6', role: 'customer', text: 'Yes please send it' },
      { id: 'c7', role: 'ai_agent', author: 'Nyota AI', text: 'Here’s your secure upload link (valid for 30 minutes). Reviews usually complete within 2 hours, and I’ll message you here when your limit is raised.', confidence: 0.95, model: 'gw-llm/standard', promptVersion: 'nyota-support@22' },
      { id: 'c8', role: 'customer', text: 'Great thanks' },
    ],
  }),
  base('cnv_halima', 'Halima Yusuf', 'org_nyota', 'whatsapp', 'Nyota · Cards', 'en-NG', 'ai', [0.0, -0.15, -0.35, -0.5], [
    m('h1', 'system', nyotaDisclosure, ago(min(9)), { kind: 'disclosure' }),
    m('h2', 'customer', 'I bought airtime for 5,000 and it did not arrive but my money is gone', ago(min(8) + sec(30))),
    ai('h3', 'Nyota AI', 'Sorry about that. I can see the ₦5,000 airtime purchase at 09:14 is “pending with the network”. These usually complete within 30 minutes.', ago(min(8)), 0.84, { promptVersion: 'nyota-support@22' }),
    m('h4', 'customer', 'It has been more than one hour', ago(min(5))),
    ai('h5', 'Nyota AI', 'You’re right, it has been 1 h 12 min. I can request a reversal from the network; it usually takes up to 24 hours.', ago(min(4) + sec(30)), 0.71, { promptVersion: 'nyota-support@22' }),
    m('h6', 'customer', '24 hours?? this is not acceptable', ago(min(1) + sec(10))),
  ], {
    upcoming: [
      { id: 'h7', role: 'ai_agent', author: 'Nyota AI', text: 'I understand this is frustrating. I’ve raised reversal REV-20488. Would you like me to bring in a colleague to look at faster options?', confidence: 0.63, model: 'gw-llm/standard', promptVersion: 'nyota-support@22' },
      { id: 'h8', role: 'customer', text: 'yes a person please' },
      { id: 'h9', role: 'ai_agent', author: 'Nyota AI', kind: 'transition', text: 'Of course — I’m connecting you to a colleague now. They can see everything we’ve discussed, so you won’t need to repeat anything.', confidence: 0.9, model: 'gw-llm/standard', promptVersion: 'nyota-support@22' },
    ],
  }),
  base('cnv_otieno', 'Kevin Otieno', 'org_baobab', 'whatsapp', 'Baobab · Orders', 'sw', 'ai', [0.2, 0.25, 0.35], [
    m('o1', 'system', 'Unazungumza na msaidizi wa AI wa Baobab. Mtu anaweza kujiunga wakati wowote.', ago(min(2) + sec(30)), { kind: 'disclosure' }),
    m('o2', 'customer', 'Oda yangu BB-21044 iko wapi?', ago(min(2) + sec(15))),
    ai('o3', 'Baobab AI', 'Oda BB-21044 imetoka ghala la Embakasi leo saa 3 asubuhi na itafika kesho kati ya saa 4 na saa 8 mchana.', ago(min(2)), 0.96, { promptVersion: 'baobab-orders@9' }),
  ], {
    upcoming: [
      { id: 'o4', role: 'customer', text: 'Asante sana!' },
      { id: 'o5', role: 'ai_agent', author: 'Baobab AI', text: 'Karibu! Nitakutumia ujumbe dereva akiwa njiani.', confidence: 0.97, model: 'gw-llm/standard', promptVersion: 'baobab-orders@9' },
    ],
  }),
  base('cnv_esther', 'Esther Njeri', 'org_baobab', 'web_chat', 'Baobab · Returns', 'en-KE', 'ai', [0.0, 0.05, 0.1], [
    m('es1', 'system', baobabDisclosure, ago(min(4)), { kind: 'disclosure' }),
    m('es2', 'customer', 'Hi, the electric kettle I bought last week stopped working. Can I return it?', ago(min(3) + sec(45))),
    ai('es3', 'Baobab AI', 'I’m sorry to hear that. Order BB-20788 is within the 14-day return window, so yes. Would you prefer a replacement or a refund to M-Pesa?', ago(min(3) + sec(30)), 0.92, { promptVersion: 'baobab-returns@4', citations: [{ articleId: 'kb_returns', title: 'Returns and refunds', anchor: '§2', version: 8 }] }),
    m('es4', 'customer', 'Replacement please', ago(min(2))),
    ai('es5', 'Baobab AI', 'Done — replacement RPL-3391 is booked. A rider will collect the faulty kettle and deliver the new one on Thursday between 10:00 and 14:00.', ago(min(1) + sec(40)), 0.9, { promptVersion: 'baobab-returns@4' }),
  ], { upcoming: [{ id: 'es6', role: 'customer', text: 'Perfect, thank you' }] }),
  base('cnv_pieter', 'Pieter van Wyk', 'org_mlima', 'web_chat', 'Mlima · Policy service', 'af', 'ai', [0.1, 0.1], [
    m('p1', 'system', 'Jy gesels met Mlima se KI-assistent. Vra enige tyd vir ’n persoon.', ago(min(1) + sec(50)), { kind: 'disclosure' }),
    m('p2', 'customer', 'Kan julle asseblief my polisskedule weer stuur?', ago(min(1) + sec(30))),
    ai('p3', 'Mlima AI', 'Natuurlik. Ek moet eers bevestig dat dit jy is — wat is jou geboortedatum?', ago(min(1) + sec(20)), 0.95, { promptVersion: 'mlima-service@11' }),
  ], {
    upcoming: [
      { id: 'p4', role: 'customer', text: '14 Maart 1979' },
      { id: 'p5', role: 'ai_agent', author: 'Mlima AI', text: 'Dankie, jy is geverifieer. Ek het die skedule vir polis •••• 7712 na p.v••••@w••b.co.za gestuur.', confidence: 0.94, model: 'gw-llm/standard', promptVersion: 'mlima-service@11' },
    ],
  }),
  base('cnv_zanele', 'Zanele Mokoena', 'org_mlima', 'whatsapp', 'Mlima · Claims', 'en-ZA', 'ai', [0.0, -0.2, -0.35, -0.48], [
    m('z1', 'system', mlimaDisclosure, ago(min(11)), { kind: 'disclosure' }),
    m('z2', 'customer', 'My car was hit in a parking lot on Saturday. I submitted the claim but nobody called me', ago(min(10) + sec(30))),
    ai('z3', 'Mlima AI', 'I’m sorry about the accident. Claim CLM-77402 was registered on Saturday at 16:20 and is waiting for an assessor to be appointed.', ago(min(10)), 0.79, { promptVersion: 'mlima-claims@7' }),
    m('z4', 'customer', 'When will the assessor come? I need my car for work', ago(min(7))),
    ai('z5', 'Mlima AI', 'Assessors are usually appointed within 3 business days. I don’t have a confirmed date yet.', ago(min(6) + sec(30)), 0.58, { promptVersion: 'mlima-claims@7' }),
    m('z6', 'customer', 'That is not good enough. Do I get a hired car?', ago(min(2))),
  ], {
    upcoming: [
      { id: 'z7', role: 'ai_agent', author: 'Mlima AI', text: 'Your policy includes car hire for up to 14 days once the claim is approved. I want to make sure you get a firm answer, so I’m bringing in a colleague who can confirm the assessor date.', confidence: 0.66, kind: 'transition', model: 'gw-llm/standard', promptVersion: 'mlima-claims@7' },
    ],
  }),
  base('cnv_akosua', 'Akosua Boateng', 'org_baobab', 'email', 'Baobab · Returns', 'en-KE', 'ai', [0.0], [
    m('ak1', 'customer', 'Hello,\n\nI returned a bedside lamp (order BB-20311) on Monday. When will I get my refund?\n\nThanks,\nAkosua', ago(min(38)), { author: 'Akosua Boateng' }),
    ai('ak2', 'Baobab AI', 'Draft prepared — refund of KES 3,450 to M-Pesa was issued today and should arrive within 2 hours. Awaiting human approval before sending.', ago(min(30)), 0.88, { kind: 'note', promptVersion: 'baobab-returns@4' }),
  ], { subject: 'Refund for returned lamp', sla: chatSla(min(38), hr(8), 'Email · 8 business hours'), compliance: ['Draft for approval'] }),
  base('cnv_ibrahim', 'Ibrahim Danjuma', 'org_nyota', 'web_chat', 'Nyota · Transfers', 'en-NG', 'ai', [0.0, 0.1], [
    m('i1', 'system', nyotaDisclosure, ago(sec(55)), { kind: 'disclosure' }),
    m('i2', 'customer', 'what is the fee to send money to Ghana', ago(sec(45))),
    ai('i3', 'Nyota AI', 'Sending from Nigeria to Ghana costs 1.2% of the amount (minimum ₦250). Rates are fixed for 30 minutes when you start the transfer.', ago(sec(38)), 0.89, { promptVersion: 'nyota-support@22', citations: [{ articleId: 'kb_fx', title: 'International transfer fees', anchor: '§3', version: 12 }] }),
  ], { upcoming: [{ id: 'i4', role: 'customer', text: 'ok and how long does it take?' }, { id: 'i5', role: 'ai_agent', author: 'Nyota AI', text: 'Most transfers to Ghana arrive within 10 minutes. Mobile-money wallets are usually instant.', confidence: 0.9, model: 'gw-llm/standard', promptVersion: 'nyota-support@22' }] }),

  /* ---- human-led ---- */
  fromFixture('cnv_wanjiru', 'human', 'Thandi Dlamini', 'agt_thandi'),
  fromFixture('cnv_fatima', 'human', 'Thandi Dlamini', 'agt_thandi'),
  fromFixture('cnv_kwame', 'human', 'Thandi Dlamini', 'agt_thandi'),
  fromFixture('cnv_joao', 'human', 'Thandi Dlamini', 'agt_thandi'),
  base('x4', 'Lucy Akinyi', 'org_nyota', 'web_chat', 'Nyota · Disputes', 'en-KE', 'human', [-0.2, -0.35, -0.5, -0.62], [
    m('l1', 'system', nyotaDisclosure, ago(min(16)), { kind: 'disclosure' }),
    m('l2', 'customer', 'Someone withdrew KES 18,000 from my wallet at an agent in Kisumu. I am in Nairobi!', ago(min(15) + sec(30))),
    ai('l3', 'Nyota AI', 'That sounds serious — I’ve frozen your wallet to stop further withdrawals and I’m connecting you to our disputes team now.', ago(min(15)), 0.77, { kind: 'transition', promptVersion: 'nyota-support@22' }),
    m('l4', 'system', 'Handover · Suspected fraud (compliance interrupt)', ago(min(14) + sec(55)), { kind: 'handover_marker' }),
    m('l5', 'human_agent', 'Hello Lucy, I’m Grace from the disputes team. I can see the withdrawal at 11:02 at agent outlet 40922 in Kisumu.', ago(min(13)), { author: 'Grace A.', status: 'read' }),
    m('l6', 'customer', 'If I don’t get my money back I will report you to the Central Bank', ago(min(2) + sec(20))),
  ], { agentName: 'Nkechi Eze', agentId: 'agt_nkechi', compliance: ['AI disclosed', 'Regulator mention', 'Wallet frozen'], priority: 80, sla: chatSla(min(2) + sec(20), min(3), 'Premium chat · 3 min', 'next_response') }),
  base('x1', 'Peter Ndungu', 'org_nyota', 'web_chat', 'Nyota · Transfers', 'en-KE', 'human', [0.0, 0.1, 0.2], [
    m('pn1', 'system', nyotaDisclosure, ago(min(9)), { kind: 'disclosure' }),
    m('pn2', 'customer', 'My salary from my employer has not reflected', ago(min(8) + sec(40))),
    m('pn3', 'system', 'Handover · Explicit customer request', ago(min(8)), { kind: 'handover_marker' }),
    m('pn4', 'human_agent', 'Hi Peter, Brian here. The bulk payment from your employer was received at 10:40 and is being credited now.', ago(min(4)), { author: 'Brian O.', status: 'read' }),
    m('pn5', 'customer', 'Ok I see it now. Thank you!', ago(min(1))),
  ], { agentName: 'Brian Otieno', agentId: 'agt_brian' }),
  base('x2', 'Mercy Wairimu', 'org_baobab', 'whatsapp', 'Baobab · Orders', 'sw', 'human', [0.05, -0.1], [
    m('mw1', 'customer', 'Nimepokea sufuria tatu badala ya nne', ago(min(12))),
    m('mw2', 'system', 'Handover · Missing item claim needs a person', ago(min(11)), { kind: 'handover_marker' }),
    m('mw3', 'human_agent', 'Pole Mercy. Nimeagiza sufuria moja itumwe kesho bila malipo.', ago(min(3)), { author: 'Brian O.', status: 'delivered' }),
  ], { agentName: 'Brian Otieno', agentId: 'agt_brian', sla: chatSla(min(3), min(5), 'Standard messaging · 5 min', 'next_response') }),
  base('x3', 'João Mabunda', 'org_baobab', 'email', 'Baobab · Returns', 'pt', 'human', [-0.3, -0.45, -0.55], [
    m('jm1', 'customer', 'Bom dia,\n\nDevolvi o sofá há três semanas e ainda não recebi o reembolso de KES 48,500. Esta é a terceira vez que escrevo.\n\nJoão', ago(hr(2) + min(10)), { author: 'João Mabunda' }),
    m('jm2', 'system', 'Escalated to team leader · refund above agent ceiling (KES 20,000)', ago(hr(2)), { kind: 'handover_marker' }),
  ], { agentName: 'Nkechi Eze', agentId: 'agt_nkechi', subject: 'Reembolso do sofá — terceira tentativa', compliance: ['Repeat contact', 'Approval needed'], sla: { kind: 'resolution', policy: 'Returns · 32 business hours', startedAt: ago(hr(30)), targetMs: hr(32) } }),
  base('x5', 'Omar Hassan', 'org_nyota', 'web_chat', 'Nyota · Transfers', 'sw', 'human', [0.0, 0.1], [
    m('oh1', 'system', nyotaDisclosure, ago(min(6)), { kind: 'disclosure' }),
    m('oh2', 'customer', 'Nataka kubadilisha namba ya simu kwenye akaunti', ago(min(5) + sec(40))),
    m('oh3', 'system', 'Handover · Identity change needs a person (Tier 3)', ago(min(5)), { kind: 'handover_marker' }),
    m('oh4', 'human_agent', 'Habari Omar, mimi ni Grace. Nitakutumia kiungo cha kuthibitisha kitambulisho chako.', ago(min(2)), { author: 'Grace A.', status: 'read' }),
  ], { agentName: 'Nkechi Eze', agentId: 'agt_nkechi' }),
  base('x6', 'Naledi Molefe', 'org_mlima', 'email', 'Mlima · Policy service', 'en-ZA', 'human', [0.0], [
    m('nm1', 'customer', 'Please add my daughter as a named driver on policy ending 5520 from 1 January.', ago(hr(1) + min(20)), { author: 'Naledi Molefe' }),
  ], { agentName: 'Lindiwe Zulu', agentId: 'agt_lindiwe', subject: 'Add named driver', sla: chatSla(hr(1) + min(20), hr(8), 'Email · 8 business hours') }),
  base('x7', 'Samir Benali', 'org_nyota', 'web_chat', 'Nyota · Transfers', 'fr', 'human', [0.0, -0.1, -0.2], [
    m('sb1', 'system', 'Vous discutez avec l’assistant IA de Nyota. Une personne peut intervenir à tout moment.', ago(min(10)), { kind: 'disclosure' }),
    m('sb2', 'customer', 'Mon transfert vers Dakar est bloqué depuis hier', ago(min(9) + sec(30))),
    m('sb3', 'system', 'Handover · Low confidence (0.48) · package completeness 62%', ago(min(9)), { kind: 'handover_marker' }),
    m('sb4', 'human_agent', 'Bonjour Samir, je suis Fatou. Pouvez-vous me donner la référence du transfert ?', ago(min(6)), { author: 'Fatou D.', status: 'read' }),
    m('sb5', 'customer', 'Je l’ai déjà donnée à l’assistant…', ago(min(5))),
  ], { agentName: 'Fatou Diop', agentId: 'agt_fatou' }),
  base('x8', 'Awa Ndiaye', 'org_nyota', 'whatsapp', 'Nyota · Cards', 'fr', 'human', [0.2, 0.3], [
    m('an1', 'customer', 'Bonjour, je veux une nouvelle carte, la mienne est abîmée', ago(min(14))),
    m('an2', 'system', 'Guardrail · card number redacted from customer message', ago(min(13) + sec(50)), { kind: 'handover_marker' }),
    m('an3', 'human_agent', 'Bonjour Awa, c’est noté. La nouvelle carte arrivera sous 5 jours ouvrés.', ago(min(4)), { author: 'Fatou D.', status: 'read' }),
  ], { agentName: 'Fatou Diop', agentId: 'agt_fatou' }),
  base('x9', 'Ruth Kiplagat', 'org_mlima', 'web_chat', 'Mlima · Claims', 'en-KE', 'human', [0.0, -0.05], [
    m('rk1', 'system', mlimaDisclosure, ago(min(5)), { kind: 'disclosure' }),
    m('rk2', 'customer', 'I need to upload photos for my geyser claim', ago(min(4) + sec(40))),
    m('rk3', 'system', 'Handover · Explicit customer request', ago(min(4)), { kind: 'handover_marker' }),
    m('rk4', 'human_agent', 'Hi Ruth, I’m Amara. I’ve sent a secure upload link for claim CLM-77355.', ago(min(1) + sec(30)), { author: 'Amara N.', status: 'delivered' }),
  ], { agentName: 'Amara Nwosu', agentId: 'agt_amara' }),
];

/* -------------------------------------------------------------- approvals */

export type ApprovalKind = 'ai_draft' | 'tier3_tool' | 'credit';
export interface Money {
  currency: 'NGN' | 'KES' | 'ZAR';
  value: number;
}
export interface ApprovalItem {
  id: string;
  kind: ApprovalKind;
  title: string;
  orgId: OrgId;
  customer: string;
  channel: Channel;
  requester: { name: string; ai?: boolean; role: string };
  createdAt: number;
  sla: SlaClock;
  context: string;
  aiReasoning?: string;
  aiConfidence?: number;
  amount?: Money;
  ceiling?: Money;
  tool?: string;
  policy: string;
  draft?: { subject: string; body: string; citations: string[] };
  conversationId?: string;
  ticket?: number;
  risk: 'low' | 'medium' | 'high';
}

export const approvalItems: ApprovalItem[] = [
  {
    id: 'apr_amina', kind: 'tier3_tool', title: 'Refund disputed debit', orgId: 'org_nyota', customer: 'Amina Okoye', channel: 'web_chat',
    requester: { name: 'Thandi Dlamini', role: 'Agent · Team A' }, createdAt: ago(min(2)),
    sla: { kind: 'customer_waiting', policy: 'Live-chat approval · 10 min', startedAt: ago(min(2)), targetMs: min(10) },
    context: 'Verified Premium customer disputes a ₦12,500 POS debit at QuickMart POS 22 while her card was at home. Card •••• 4417 already frozen by the AI.',
    aiReasoning: 'Policy DSP-4 allows a provisional credit for verified Premium customers under ₦50,000 when the card is frozen. No prior disputes in 41 days; device and location do not match the POS terminal.',
    aiConfidence: 0.82, amount: { currency: 'NGN', value: 12500 }, ceiling: { currency: 'NGN', value: 10000 }, tool: 'payments.refund (Tier 3)',
    policy: 'DSP-4 · Disputed card transactions', conversationId: 'cnv_amina', risk: 'medium',
  },
  {
    id: 'apr_kwame', kind: 'ai_draft', title: 'AI email draft — change of address', orgId: 'org_mlima', customer: 'Kwame Mensah', channel: 'email',
    requester: { name: 'Mlima AI', ai: true, role: 'AI agent · mlima-service@11' }, createdAt: ago(hr(4) + min(50)),
    sla: { kind: 'first_response', policy: 'Email · 8 business hours', startedAt: ago(hr(5)), targetMs: hr(8) },
    context: 'Customer moved house and wants the address on motor policy •••• 0921 updated; asks whether the premium changes. Identity not yet verified (probable match on email).',
    aiReasoning: 'Asks for two verification factors before changing anything, and explains that the premium may change because risk is rated on overnight parking. Grounded in two current articles.',
    aiConfidence: 0.91, policy: 'Email drafts for unverified customers need approval', conversationId: 'cnv_kwame', ticket: 4471, risk: 'low',
    draft: {
      subject: 'Re: Change of address on my motor policy',
      body: 'Dear Kwame,\n\nThank you for letting us know about your move. We can update the address on your motor policy ending 0921 once we have confirmed your identity — please reply with your date of birth and the vehicle registration on the policy.\n\nA change of address can change your premium, because risk is rated by where the vehicle is kept overnight. Once the address is updated we will send you the new premium before it takes effect, and you can decide whether to proceed.\n\nKind regards,\nMlima Insurance',
      citations: ['Changing the address on a policy · v5 §2', 'What affects your motor premium · v11 §3'],
    },
  },
  {
    id: 'apr_joao', kind: 'tier3_tool', title: 'Refund above agent ceiling — returned sofa', orgId: 'org_baobab', customer: 'João Mabunda', channel: 'email',
    requester: { name: 'Grace Achieng', role: 'Team leader · Team A' }, createdAt: ago(hr(2)),
    sla: { kind: 'resolution', policy: 'Returns · 32 business hours', startedAt: ago(hr(30)), targetMs: hr(32) },
    context: 'Sofa (order BB-19022) collected 21 days ago; warehouse confirmed receipt in good condition on 24 Nov. Refund was never triggered because the return was logged against the wrong order line. Third contact from the customer.',
    aiReasoning: 'Warehouse receipt WR-8812 matches the order line and serial. Refund is due under the 14-day returns policy; the delay is on our side. Recommend approving and adding a KES 1,000 goodwill voucher.',
    aiConfidence: 0.88, amount: { currency: 'KES', value: 48500 }, ceiling: { currency: 'KES', value: 20000 }, tool: 'orders.refund (Tier 3)',
    policy: 'RET-2 · Refunds above KES 20,000', conversationId: 'x3', ticket: 4466, risk: 'high',
  },
  {
    id: 'apr_akosua', kind: 'ai_draft', title: 'AI email draft — refund timing', orgId: 'org_baobab', customer: 'Akosua Boateng', channel: 'email',
    requester: { name: 'Baobab AI', ai: true, role: 'AI agent · baobab-returns@4' }, createdAt: ago(min(30)),
    sla: { kind: 'first_response', policy: 'Email · 8 business hours', startedAt: ago(min(38)), targetMs: hr(8) },
    context: 'Customer asks when the refund for a returned bedside lamp (order BB-20311) will arrive.',
    aiReasoning: 'Refund REF-77120 (KES 3,450) was issued to M-Pesa at 09:12 today. Draft states the amount and a 2-hour window, per the returns article.',
    aiConfidence: 0.88, policy: 'Email drafts mentioning money need approval (first 30 days of baobab-returns@4)', conversationId: 'cnv_akosua', risk: 'low',
    draft: {
      subject: 'Re: Refund for returned lamp',
      body: 'Hello Akosua,\n\nThank you for returning the bedside lamp. Your refund of KES 3,450 was sent to your M-Pesa number ending 302 today at 09:12 and should arrive within 2 hours.\n\nIf it has not arrived by this evening, simply reply to this email and we will look into it straight away.\n\nWarm regards,\nBaobab Home Store',
      citations: ['Returns and refunds · v8 §4'],
    },
  },
  {
    id: 'apr_lucy', kind: 'credit', title: 'Goodwill credit — fraud case inconvenience', orgId: 'org_nyota', customer: 'Lucy Akinyi', channel: 'web_chat',
    requester: { name: 'Grace Achieng', role: 'Team leader · Team A' }, createdAt: ago(min(6)),
    sla: { kind: 'customer_waiting', policy: 'Live-chat approval · 10 min', startedAt: ago(min(6)), targetMs: min(10) },
    context: 'Unauthorised KES 18,000 agent withdrawal under investigation. Customer mentioned the regulator. Goodwill credit requested while the dispute runs (up to 10 business days).',
    aiReasoning: 'Discretionary credits above KES 1,000 need team-leader approval; requester is the team leader, so this routes to the duty supervisor. Customer has 6 years’ tenure and no prior disputes.',
    aiConfidence: 0.7, amount: { currency: 'KES', value: 1500 }, ceiling: { currency: 'KES', value: 1000 }, policy: 'CR-1 · Discretionary goodwill credits', conversationId: 'x4', risk: 'medium',
  },
  {
    id: 'apr_zanele', kind: 'tier3_tool', title: 'Authorise car hire before claim approval', orgId: 'org_mlima', customer: 'Zanele Mokoena', channel: 'whatsapp',
    requester: { name: 'Mlima AI', ai: true, role: 'AI agent · mlima-claims@7' }, createdAt: ago(min(4)),
    sla: { kind: 'customer_waiting', policy: 'Messaging approval · 15 min', startedAt: ago(min(4)), targetMs: min(15) },
    context: 'Comprehensive motor policy with car-hire benefit (14 days, R450/day). Claim CLM-77402 registered Saturday; assessor not yet appointed. Customer needs the car for work.',
    aiReasoning: 'Early car hire is allowed for comprehensive policies when the assessor SLA (3 business days) is at risk. Requesting 5 days pre-approval; balance released on claim approval.',
    aiConfidence: 0.74, amount: { currency: 'ZAR', value: 2250 }, ceiling: { currency: 'ZAR', value: 0 }, tool: 'claims.authorise_car_hire (Tier 3)',
    policy: 'CLM-9 · Early benefit release', conversationId: 'cnv_zanele', risk: 'medium',
  },
  {
    id: 'apr_aisha', kind: 'credit', title: 'Fee reversal — repeated card declines', orgId: 'org_nyota', customer: 'Aisha Mohamed', channel: 'web_chat',
    requester: { name: 'Zainab Bello', role: 'Agent · Team A' }, createdAt: ago(min(26)),
    sla: { kind: 'resolution', policy: 'Back-office approval · 1 h', startedAt: ago(min(26)), targetMs: hr(1) },
    context: 'Three declined card payments this week caused by a stale fraud flag; customer charged KES 105 in decline fees (3 × KES 35).',
    aiReasoning: 'Declines were caused by our fraud rule FR-118, since corrected. Fee reversal is within policy; the amount is below the auto-approve threshold but the account is under 6 months old.',
    aiConfidence: 0.93, amount: { currency: 'KES', value: 105 }, ceiling: { currency: 'KES', value: 0 }, policy: 'FEE-3 · Fee reversals for new accounts', ticket: 4469, risk: 'low',
  },
  {
    id: 'apr_thabo', kind: 'ai_draft', title: 'AI email draft — assessor delay apology', orgId: 'org_mlima', customer: 'Thabo Nkosi', channel: 'email',
    requester: { name: 'Mlima AI', ai: true, role: 'AI agent · mlima-claims@7' }, createdAt: ago(min(48)),
    sla: { kind: 'next_response', policy: 'VIP email · 4 business hours', startedAt: ago(hr(3)), targetMs: hr(4) },
    context: 'VIP customer with complaint history; claim CLM-77120 (geyser burst) waiting on assessor report ASR-2291 for 4 days.',
    aiReasoning: 'Drafted an apology with a concrete commitment (report by Friday 12:00) taken from the assessor’s latest update. Complaint-history customers always need human approval.',
    aiConfidence: 0.81, policy: 'Complaint-history customers: all AI drafts need approval', conversationId: 'cnv_thabo', ticket: 4462, risk: 'medium',
    draft: {
      subject: 'Re: Claim CLM-77120 — geyser burst',
      body: 'Dear Mr Nkosi,\n\nI am sorry that you are still waiting for the assessor’s report — four days is longer than it should be. I have spoken to the assessor this morning, and they have committed to sending their report by Friday at 12:00.\n\nAs soon as we receive it I will call you to confirm the next steps for the repair. If you have had to make any emergency repairs in the meantime, please keep the invoices — they can be included in the claim.\n\nKind regards,\nMlima Insurance Claims',
      citations: ['Home claims — assessor process · v6 §3', 'Emergency repairs during a claim · v2 §1'],
    },
  },
];

/* ------------------------------------------------------------- escalations */

export type EscalationKind = 'escalated' | 'compliance' | 'failed_handover' | 'sla' | 'repeat_contact' | 'complaint';
export interface EscalationItem {
  id: string;
  kind: EscalationKind;
  risk: number; // 0–100
  title: string;
  detail: string;
  orgId: OrgId;
  customer: string;
  channel: Channel;
  queue: string;
  since: number;
  owner?: string;
  conversationId?: string;
  ticket?: number;
  clock?: SlaClock;
  signals: string[];
}

export const escalations: EscalationItem[] = [
  { id: 'esc1', kind: 'failed_handover', risk: 92, title: 'No isiZulu-skilled agent available', detail: 'Handover could not be placed: isiZulu is human-only for this tenant and no agent with the skill is available. Overflow to Policy service also failed.', orgId: 'org_mlima', customer: 'Sibusiso Ndlovu', channel: 'whatsapp', queue: 'Mlima · Claims', since: ago(sec(372)), conversationId: 'cnv_sibusiso', clock: { kind: 'customer_waiting', policy: 'Claims messaging · 5 min', startedAt: ago(sec(372)), targetMs: min(5) }, signals: ['Language skill gap', 'Overflow failed', 'SLA breached'] },
  { id: 'esc2', kind: 'compliance', risk: 88, title: 'Regulator mentioned during fraud dispute', detail: '“If I don’t get my money back I will report you to the Central Bank.” Guardrail raised a compliance signal; complaint-handling rules now apply.', orgId: 'org_nyota', customer: 'Lucy Akinyi', channel: 'web_chat', queue: 'Nyota · Disputes', since: ago(min(2) + sec(20)), owner: 'Grace Achieng', conversationId: 'x4', signals: ['Regulator mention', 'Sentiment −0.62', 'KES 18,000 at stake'] },
  { id: 'esc3', kind: 'escalated', risk: 81, title: 'Refund above agent ceiling — third contact', detail: 'KES 48,500 sofa refund never triggered; customer has written three times. Approval request is pending.', orgId: 'org_baobab', customer: 'João Mabunda', channel: 'email', queue: 'Baobab · Returns', since: ago(hr(2)), owner: 'Grace Achieng', conversationId: 'x3', ticket: 4466, clock: { kind: 'resolution', policy: 'Returns · 32 business hours', startedAt: ago(hr(30)), targetMs: hr(32) }, signals: ['Approval pending', 'Repeat contact ×3', 'Resolution SLA at risk'] },
  { id: 'esc4', kind: 'sla', risk: 77, title: 'Card queue below service level for 25 min', detail: 'Service level 64% against 80% target; 0 agents available, 5 waiting. Overflow to Nyota · General has fired twice.', orgId: 'org_nyota', customer: 'Emeka Obi +4', channel: 'web_chat', queue: 'Nyota · Cards', since: ago(min(25)), conversationId: 'cnv_emeka', signals: ['SL 64% vs 80%', '0 agents available', 'Overflow ×2'] },
  { id: 'esc5', kind: 'failed_handover', risk: 73, title: 'Incomplete handover — customer asked to repeat', detail: 'Handover package completeness 62% (transfer reference missing). The agent asked for information the customer had already given the AI.', orgId: 'org_nyota', customer: 'Samir Benali', channel: 'web_chat', queue: 'Nyota · Transfers', since: ago(min(9)), owner: 'Fatou Diop', conversationId: 'x7', signals: ['Completeness 62%', 'Customer repeated', 'Low confidence 0.48'] },
  { id: 'esc6', kind: 'repeat_contact', risk: 70, title: 'Fourth contact in 7 days on the same claim', detail: 'VIP customer with complaint history chasing assessor report ASR-2291 for claim CLM-77120. An AI apology draft is awaiting approval.', orgId: 'org_mlima', customer: 'Thabo Nkosi', channel: 'email', queue: 'Mlima · Claims', since: ago(hr(3)), owner: 'Thandi Dlamini', conversationId: 'cnv_thabo', ticket: 4462, signals: ['VIP', 'Complaint history', '4 contacts / 7 days'] },
  { id: 'esc7', kind: 'complaint', risk: 63, title: 'Delivery promise at risk for an event tomorrow', detail: 'Courier has had order BB-20931 since yesterday. Customer needs it for a celebration tomorrow; sentiment falling.', orgId: 'org_baobab', customer: 'Wanjiru Kamau', channel: 'whatsapp', queue: 'Baobab · Orders', since: ago(min(20)), owner: 'Thandi Dlamini', conversationId: 'cnv_wanjiru', ticket: 4475, signals: ['Sentiment falling', 'Courier delay'] },
  { id: 'esc8', kind: 'compliance', risk: 58, title: 'Card number pasted by customer (redacted)', detail: 'Guardrail redacted a full card number from a WhatsApp message before storage. Review that no copy left the redaction boundary.', orgId: 'org_nyota', customer: 'Awa Ndiaye', channel: 'whatsapp', queue: 'Nyota · Cards', since: ago(min(13) + sec(50)), owner: 'Fatou Diop', conversationId: 'x8', signals: ['PAN redacted', 'Review required'] },
  { id: 'esc9', kind: 'sla', risk: 54, title: 'First-response SLA imminent on urgent ticket', detail: 'Ticket #4469 (card declined despite balance) has no assignee; first response due within the hour.', orgId: 'org_nyota', customer: 'Aisha Mohamed', channel: 'web_chat', queue: 'Nyota · Cards', since: ago(min(52)), ticket: 4469, clock: { kind: 'first_response', policy: 'Urgent ticket · 1 h', startedAt: ago(min(52)), targetMs: hr(1) }, signals: ['Unassigned', 'Urgent'] },
  { id: 'esc10', kind: 'repeat_contact', risk: 47, title: 'Third decline complaint this week', detail: 'Same customer, same intent (card declines) three times in five days. Fee reversal approval pending.', orgId: 'org_nyota', customer: 'Joyce Wambui', channel: 'web_chat', queue: 'Nyota · Cards', since: ago(sec(97)), signals: ['3 contacts / 5 days'] },
  { id: 'esc11', kind: 'failed_handover', risk: 41, title: 'Offer timed out twice before acceptance', detail: 'Two consecutive 30-second offers to agents in wrap-up expired; re-queued with priority boost.', orgId: 'org_baobab', customer: 'Mercy Wairimu', channel: 'whatsapp', queue: 'Baobab · Orders', since: ago(min(11)), owner: 'Brian Otieno', conversationId: 'x2', signals: ['Offer timeout ×2'] },
];

/* --------------------------------------------------------------- alert rules */

export type AlertChannel = 'in_app' | 'email' | 'sms' | 'whatsapp' | 'webhook';
export interface AlertRule {
  id: string;
  name: string;
  metric: string; // key@version
  condition: string;
  scope: string;
  orgId?: OrgId;
  kind: 'threshold' | 'trajectory' | 'anomaly';
  minDuration: string;
  hysteresis: string;
  channels: AlertChannel[];
  quietHours?: string;
  suppression: string;
  enabled: boolean;
  locked?: string; // why it cannot be disabled
  lastFiredAt?: number;
  firesThisShift: number;
  reviewThreshold: number;
}

export const alertRules: AlertRule[] = [
  { id: 'al1', name: 'Agent occupancy alarm', metric: 'occupancy@v1', condition: '≥ 85% for 60 min', scope: 'All agents', kind: 'threshold', minDuration: '60 min', hysteresis: '2 pts', channels: ['in_app', 'email'], suppression: 'Never suppressed', enabled: true, locked: 'Safety alarm — cannot be disabled; only its delivery can change (Part VIII §8.9.3)', lastFiredAt: ago(min(14)), firesThisShift: 2, reviewThreshold: 6 },
  { id: 'al2', name: 'AI disclosure coverage', metric: 'disclosure_coverage@v1', condition: '< 100%', scope: 'Tenant', kind: 'threshold', minDuration: 'Immediate', hysteresis: '—', channels: ['in_app', 'email', 'webhook'], suppression: 'Never suppressed', enabled: true, locked: 'Regulatory P1 — cannot be disabled', firesThisShift: 0, reviewThreshold: 1 },
  { id: 'al3', name: 'Service level projected to miss', metric: 'service_level@v3', condition: 'Projected < target at interval end', scope: 'Each messaging queue', kind: 'trajectory', minDuration: '5 min', hysteresis: '3 pts', channels: ['in_app'], quietHours: '22:00–06:00', suppression: 'During declared incidents', enabled: true, lastFiredAt: ago(min(25)), firesThisShift: 3, reviewThreshold: 8 },
  { id: 'al4', name: 'Longest wait over 2× threshold', metric: 'longest_wait@v1', condition: '> 2 × queue threshold', scope: 'Nyota · Cards, Nyota · Disputes', orgId: 'org_nyota', kind: 'threshold', minDuration: '1 min', hysteresis: '15 s', channels: ['in_app', 'sms'], quietHours: '22:00–06:00', suppression: 'During declared incidents', enabled: true, lastFiredAt: ago(min(3)), firesThisShift: 4, reviewThreshold: 10 },
  { id: 'al5', name: 'Abandonment above 8%', metric: 'abandonment_rate@v2', condition: '> 8% over 15 min (min. 20 offered)', scope: 'Tenant', kind: 'threshold', minDuration: '15 min', hysteresis: '1 pt', channels: ['in_app', 'email'], suppression: 'During declared incidents', enabled: true, firesThisShift: 0, reviewThreshold: 6 },
  { id: 'al6', name: 'Handover failures', metric: 'handover_failed_count@v1', condition: '≥ 3 in 15 min', scope: 'Tenant', kind: 'threshold', minDuration: '—', hysteresis: '—', channels: ['in_app', 'whatsapp'], suppression: 'Rate-limited to 1 per 15 min', enabled: true, lastFiredAt: ago(min(6)), firesThisShift: 1, reviewThreshold: 6 },
  { id: 'al7', name: 'Containment drop vs last week', metric: 'containment_rate@v2', condition: '−10 pts vs same interval last week', scope: 'Nyota Pay', orgId: 'org_nyota', kind: 'anomaly', minDuration: '30 min', hysteresis: '2 pts', channels: ['email'], quietHours: '20:00–07:00', suppression: 'During prompt rollouts', enabled: true, firesThisShift: 0, reviewThreshold: 4 },
  { id: 'al8', name: 'Sentiment falling in live conversation', metric: 'sentiment_trajectory@v1', condition: 'Drop > 0.4 within 5 turns', scope: 'All queues', kind: 'trajectory', minDuration: '—', hysteresis: '0.1', channels: ['in_app'], suppression: 'Max 1 per conversation', enabled: true, lastFiredAt: ago(min(2)), firesThisShift: 7, reviewThreshold: 12 },
  { id: 'al9', name: 'Approval waiting past SLA', metric: 'approval_age@v1', condition: '> 80% of approval SLA', scope: 'All approval queues', kind: 'threshold', minDuration: '—', hysteresis: '—', channels: ['in_app', 'sms'], suppression: 'None', enabled: true, firesThisShift: 1, lastFiredAt: ago(min(41)), reviewThreshold: 8 },
  { id: 'al10', name: 'Returns email backlog > 50', metric: 'queue_depth@v1', condition: '> 50 open', scope: 'Baobab · Returns', orgId: 'org_baobab', kind: 'threshold', minDuration: '30 min', hysteresis: '5', channels: ['email'], suppression: 'Weekends', enabled: false, firesThisShift: 14, lastFiredAt: ago(hr(26)), reviewThreshold: 6 },
  { id: 'al11', name: 'Claims queue — no isiZulu agent on shift', metric: 't4_coverage_gap@v1', condition: 'Human-only language waiting with 0 skilled agents', scope: 'Mlima · Claims', orgId: 'org_mlima', kind: 'threshold', minDuration: '2 min', hysteresis: '—', channels: ['in_app', 'whatsapp'], suppression: 'Outside business hours', enabled: true, lastFiredAt: ago(min(4)), firesThisShift: 1, reviewThreshold: 4 },
];

/* ----------------------------------------------------- misc helpers for UIs */

export function formatMoney(m: Money) {
  const sym = { NGN: '₦', KES: 'KES ', ZAR: 'R' }[m.currency];
  return `${sym}${m.value.toLocaleString('en-GB')}`;
}

export const supervisor = { id: 'agt_grace', name: 'Grace Achieng', initials: 'GA', role: 'Team leader', team: 'Fintech & Retail · Team A' };
