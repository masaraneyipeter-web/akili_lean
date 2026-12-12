import { LIVE } from '@akili/client';
import { escalations, type LiveConversation } from '@akili/testing';
import { occupancyBand } from '@akili/ui';
import type { LiveAgent, LiveQueue } from '../store/live';

export type Tone = 'good' | 'warn' | 'critical';

export const isMessaging = (q: LiveQueue) => q.channel !== 'email';
export const longestWaitSec = (q: LiveQueue, now: number) => (q.waiting > 0 ? Math.max(0, Math.round((now - q.oldestAt) / 1000)) : 0);
export const ROUTABLE = new Set(['available', 'on_interaction', 'wrap_up']);

export function queueSlaTone(q: Pick<LiveQueue, 'slaPct' | 'slaTarget'>): Tone {
  // No answered or abandoned item yet today (live mode): nothing to judge, so nothing to flag.
  if (!Number.isFinite(q.slaPct) || q.slaPct >= q.slaTarget) return 'good';
  if (q.slaPct >= q.slaTarget - 0.05) return 'warn';
  return 'critical';
}

export function kpis(queues: LiveQueue[], agents: LiveAgent[], conversations: LiveConversation[], now: number) {
  const msg = queues.filter(isMessaging);
  const email = queues.filter((q) => !isMessaging(q));
  const sum = (list: LiveQueue[], f: (q: LiveQueue) => number) => list.reduce((a, q) => a + f(q), 0);
  const handled = sum(queues, (q) => q.handled) || 1;
  const longest = msg.reduce<{ sec: number; queue?: LiveQueue }>((best, q) => {
    const s = longestWaitSec(q, now);
    return s > best.sec ? { sec: s, queue: q } : best;
  }, { sec: 0 });
  const emailOldest = Math.max(0, ...email.map((q) => longestWaitSec(q, now)));
  const msgHandled = sum(msg, (q) => q.handled) || 1;
  const asa = sum(msg, (q) => q.asaSec * q.handled) / msgHandled;
  const eligible = sum(queues, (q) => q.aiEligible) || 1;
  const contained = sum(queues, (q) => q.aiContained);
  const handovers = sum(queues, (q) => q.aiHandovers);
  const offered = sum(queues, (q) => q.offered) || 1;
  const abandoned = sum(queues, (q) => q.abandoned);
  const responses = sum(queues, (q) => q.csatResponses) || 1;
  const satisfied = sum(queues, (q) => q.csatSatisfied);
  const routable = agents.filter((a) => ROUTABLE.has(a.state));
  const occAvg = routable.length ? routable.reduce((a, x) => a + x.occupancy, 0) / routable.length : 0;
  const alarm = agents.filter((a) => a.occupancy >= 0.85 && a.state !== 'offline' && a.state !== 'offline_forced');
  const aiConvs = conversations.filter((c) => c.mode === 'ai').length;
  if (LIVE) {
    // Live mode: ratios are recomputed from summed numerators and denominators; no data is NaN ("—"), and
    // figures the platform does not measure (CSAT, ASA P90) are NaN too.
    const ratio = (a: number, b: number) => (b > 0 ? a / b : NaN);
    const eligibleN = sum(queues, (q) => q.aiEligible);
    const msgHandledN = sum(msg, (q) => q.handled);
    const offeredN = sum(queues, (q) => q.offered);
    return {
      inQueue: sum(queues, (q) => q.waiting),
      inQueueMsg: sum(msg, (q) => q.waiting),
      inQueueEmail: sum(email, (q) => q.waiting),
      longestSec: longest.sec,
      longestQueue: longest.queue,
      emailOldestSec: emailOldest,
      sl: ratio(sum(queues, (q) => q.slMet ?? 0), sum(queues, (q) => q.slEligible ?? 0)),
      slTarget: queues[0]?.slaTarget ?? 0.8,
      asa: ratio(sum(msg, (q) => q.asaSec * q.handled), msgHandledN),
      asaP90: NaN,
      aiActive: conversations.filter((c) => c.mode === 'ai').length,
      containment: ratio(contained, eligibleN),
      contained,
      eligible: eligibleN,
      handoverRate: ratio(handovers, eligibleN),
      handovers,
      abandoned,
      abandonRate: ratio(abandoned, offeredN),
      offered: offeredN,
      handled: sum(queues, (q) => q.handled),
      csat: NaN,
      csatResponses: 0,
      occAvg: routable.length ? occAvg : NaN,
      alarmAgents: alarm,
      staffed: agents.filter((a) => a.state !== 'offline').length,
    };
  }
  return {
    inQueue: sum(queues, (q) => q.waiting),
    inQueueMsg: sum(msg, (q) => q.waiting),
    inQueueEmail: sum(email, (q) => q.waiting),
    longestSec: longest.sec,
    longestQueue: longest.queue,
    emailOldestSec: emailOldest,
    sl: sum(queues, (q) => q.slaPct * q.handled) / handled,
    slTarget: sum(queues, (q) => q.slaTarget * q.handled) / handled,
    asa,
    asaP90: asa * 2.9,
    aiActive: sum(queues, (q) => q.aiActive) + Math.max(0, aiConvs - 8),
    containment: contained / eligible,
    contained,
    eligible,
    handoverRate: handovers / eligible,
    handovers,
    abandoned,
    abandonRate: abandoned / offered,
    offered,
    handled: sum(queues, (q) => q.handled),
    csat: satisfied / responses,
    csatResponses: sum(queues, (q) => q.csatResponses),
    occAvg,
    alarmAgents: alarm,
    staffed: agents.filter((a) => a.state !== 'offline').length,
  };
}
export type Kpis = ReturnType<typeof kpis>;

export const slTone = (k: Kpis): Tone | undefined => (!Number.isFinite(k.sl) ? undefined : k.sl >= k.slTarget ? 'good' : k.sl >= k.slTarget - 0.05 ? 'warn' : 'critical');
export const waitTone = (sec: number): Tone => (sec > 120 ? 'critical' : sec > 60 ? 'warn' : 'good');
export const asaTone = (sec: number): Tone | undefined => (!Number.isFinite(sec) ? undefined : sec > 60 ? 'critical' : sec > 30 ? 'warn' : 'good');
export const abandonTone = (rate: number): Tone | undefined => (!Number.isFinite(rate) ? undefined : rate > 0.08 ? 'critical' : rate > 0.05 ? 'warn' : 'good');
export const csatTone = (v: number): Tone | undefined => (!Number.isFinite(v) ? undefined : v >= 0.85 ? 'good' : v >= 0.75 ? 'warn' : 'critical');
export const occTone = (v: number): Tone | undefined => {
  if (!Number.isFinite(v)) return undefined;
  const b = occupancyBand(v).band;
  return b === 'alarm' ? 'critical' : b === 'elevated' ? 'warn' : b === 'target' ? 'good' : undefined;
};

/* ------------------------------------------------------- attention list */

export type AttentionKind = 'sla' | 'sentiment' | 'occupancy' | 'handover' | 'approval';
export interface AttentionItem {
  id: string;
  kind: AttentionKind;
  severity: number; // higher first
  tone: Tone;
  title: string;
  detail: string;
  to: '/queues' | '/live' | '/agents' | '/escalations' | '/approvals';
  search?: Record<string, string>;
}

export function attention(
  queues: LiveQueue[],
  agents: LiveAgent[],
  conversations: LiveConversation[],
  orgIds: readonly string[],
  pendingApprovals: number,
  now: number,
): AttentionItem[] {
  const out: AttentionItem[] = [];
  for (const q of queues) {
    if (!isMessaging(q)) continue;
    const lw = longestWaitSec(q, now);
    const tone = queueSlaTone(q);
    if (tone !== 'good' || lw > q.slaThresholdSec * 1.5) {
      out.push({
        id: `sla-${q.id}`, kind: 'sla', tone: tone === 'good' ? 'warn' : tone, severity: tone === 'critical' ? 90 : 70,
        title: `SLA breach risk · ${q.name}`,
        detail: `SL ${Math.round(q.slaPct * 100)}% vs ${Math.round(q.slaTarget * 100)}% · ${q.waiting} waiting · ${q.agentsAvailable} available`,
        to: '/queues', search: { q: q.id },
      });
    }
  }
  for (const a of agents) {
    if (a.occupancy >= 0.85 && ROUTABLE.has(a.state))
      out.push({
        id: `occ-${a.id}`, kind: 'occupancy', tone: 'critical', severity: 80,
        title: `${a.name} at ${Math.round(a.occupancy * 100)}% occupancy`,
        detail: `Above the 85% alarm · ${a.active.length} active · target 78%`,
        to: '/agents', search: { agent: a.id },
      });
  }
  for (const c of conversations) {
    if (!orgIds.includes(c.organizationId)) continue;
    const s = c.sentiment;
    const last = s[s.length - 1] ?? 0;
    const prev = s[Math.max(0, s.length - 4)] ?? last;
    if (last <= -0.4 && last - prev < -0.15)
      out.push({
        id: `sent-${c.id}`, kind: 'sentiment', tone: last <= -0.55 ? 'critical' : 'warn', severity: last <= -0.55 ? 75 : 60,
        title: `Sentiment dropping · ${c.customerName}`,
        detail: `${last.toFixed(2)} and falling · ${c.mode === 'ai' ? 'AI-led' : c.mode === 'waiting' ? 'waiting for an agent' : c.agentName ?? ''} · ${c.queue}`,
        to: '/live', search: { id: c.id },
      });
  }
  for (const e of escalations) {
    if (e.kind !== 'failed_handover' || !orgIds.includes(e.orgId)) continue;
    out.push({
      id: `ho-${e.id}`, kind: 'handover', tone: e.risk >= 80 ? 'critical' : 'warn', severity: e.risk >= 80 ? 85 : 55,
      title: `Failed handover · ${e.customer}`,
      detail: e.title,
      to: '/escalations',
    });
  }
  if (pendingApprovals > 0)
    out.push({
      id: 'approvals', kind: 'approval', tone: 'warn', severity: 50,
      title: `${pendingApprovals} approvals waiting`,
      detail: 'Refunds, credits and AI email drafts',
      to: '/approvals',
    });
  return out.sort((a, b) => b.severity - a.severity);
}

/** Customers currently waiting, bucketed by age (messaging) — consistent with depth and longest wait. */
export function waitBuckets(q: LiveQueue, now: number): { labels: string[]; values: number[] } {
  if (q.waitSecs) {
    // Live mode: the platform reports each waiting item's age, so bucket the real values.
    const labels = isMessaging(q) ? ['< 20 s', '20–60 s', '1–2 min', '2–5 min', '> 5 min'] : ['< 1 h', '1–4 h', '4–8 h', '> 8 h'];
    const edges = isMessaging(q) ? [20, 60, 120, 300, Infinity] : [3600, 14400, 28800, Infinity];
    const values = edges.map(() => 0);
    for (const s of q.waitSecs) values[edges.findIndex((e) => s < e)] += 1;
    return { labels, values };
  }
  if (!isMessaging(q)) {
    return { labels: ['< 1 h', '1–4 h', '4–8 h', '> 8 h'], values: [Math.ceil(q.waiting * 0.4), Math.floor(q.waiting * 0.3), Math.max(0, q.waiting - Math.ceil(q.waiting * 0.4) - Math.floor(q.waiting * 0.3) - (q.longestWaitSec > 28800 ? 1 : 0)), q.longestWaitSec > 28800 ? 1 : 0] };
  }
  const labels = ['< 20 s', '20–60 s', '1–2 min', '2–5 min', '> 5 min'];
  const edges = [20, 60, 120, 300, Infinity];
  const values = [0, 0, 0, 0, 0];
  if (q.waiting === 0) return { labels, values };
  const lw = longestWaitSec(q, now);
  const oldestBucket = edges.findIndex((e) => lw < e);
  values[oldestBucket] += 1;
  // remaining customers spread younger than the oldest
  for (let i = 1; i < q.waiting; i++) values[Math.max(0, oldestBucket - (i % (oldestBucket + 1)))] += 1;
  return { labels, values };
}

export function initialsOf(name: string) {
  return name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('');
}

export const shortName = (name: string) => {
  const [f, l] = name.split(' ');
  return l ? `${f} ${l[0]}.` : f;
};
