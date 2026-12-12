import { LIVE } from '@akili/client';
import {
  factRows,
  handoverReasonLabel,
  langByCode,
  aiEligibleLanguage,
  ticketFacts,
  yesterdayHourly,
  type Channel,
  type FactRow,
  type HandoverReason,
} from '@akili/testing';

export type RangeKey = 'today' | 'yesterday' | '7d' | '30d';
export const rangeDays: Record<RangeKey, number> = { today: 1, yesterday: 1, '7d': 7, '30d': 30 };

const DAY = 86400_000;
/**
 * Day-index windows (0 = today, 1 = yesterday, …) for a range and its comparison period. Demo facts are
 * complete days only; live facts include today so far (UTC days, as the platform reports them).
 */
function windows(range: RangeKey): { cur: [number, number]; prev: [number, number] } {
  const n = rangeDays[range];
  if (range === 'today') return { cur: [0, 0], prev: [7, 7] };
  if (range === 'yesterday') return { cur: [1, 1], prev: [8, 8] };
  return LIVE ? { cur: [0, n - 1], prev: [n, 2 * n - 1] } : { cur: [1, n], prev: [n + 1, 2 * n] };
}
const utcToday = () => { const d = new Date(); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };

const NUM_KEYS = [
  'offered', 'eligible', 'verified', 'contained', 'assisted', 'humanOnly', 'abandoned', 'shortAbandons', 'humanHandled', 'handled',
  'slEligible', 'slMet', 'handleSec', 'frtSec', 'frtCount', 'fcrBase', 'fcrMet', 'surveys', 'responses', 'satisfied', 'scoreSum', 'aiResponses', 'aiSatisfied',
] as const;
type NumKey = (typeof NUM_KEYS)[number];
export type Totals = Record<NumKey, number> & { reasons: Record<HandoverReason, number> };

export function sumRows(rows: FactRow[]): Totals {
  const t = Object.fromEntries(NUM_KEYS.map((k) => [k, 0])) as Record<NumKey, number>;
  const reasons = Object.fromEntries(Object.keys(handoverReasonLabel).map((k) => [k, 0])) as Record<HandoverReason, number>;
  for (const r of rows) {
    for (const k of NUM_KEYS) t[k] += r[k];
    for (const k of Object.keys(reasons) as HandoverReason[]) reasons[k] += r.reasons[k];
  }
  return { ...t, reasons };
}

const div = (a: number, b: number) => (b ? a / b : 0);
/** Ratios for tiles and tables: live mode shows "—" (NaN) rather than 0% when there is nothing to divide by. */
const ratio = (a: number, b: number) => (b ? a / b : LIVE ? NaN : 0);

/** Ratios are always recomputed from summed numerators and denominators. */
export function metrics(t: Totals) {
  const aiResolved = t.verified + t.contained;
  return {
    offered: t.offered,
    handled: t.handled,
    abandoned: t.abandoned,
    shortAbandons: t.shortAbandons,
    abandonRate: ratio(t.abandoned, t.offered),
    abandonInclusive: ratio(t.abandoned + t.shortAbandons, t.offered),
    sl: ratio(t.slMet, t.slEligible),
    aht: ratio(t.handleSec, t.humanHandled),
    frt: ratio(t.frtSec, t.frtCount),
    fcr: ratio(t.fcrMet, t.fcrBase),
    csat: ratio(t.satisfied, t.responses),
    responseRate: ratio(t.responses, t.surveys),
    responses: t.responses,
    containment: ratio(aiResolved, t.eligible),
    verifiedRate: ratio(t.verified, t.eligible),
    handoverRate: ratio(t.assisted, t.eligible),
    aiResolved,
    eligible: t.eligible,
    aiCsat: ratio(t.aiSatisfied, t.aiResponses),
    humanCsat: ratio(t.satisfied - t.aiSatisfied, t.responses - t.aiResponses),
    humanHandled: t.humanHandled,
  };
}
export type Metrics = ReturnType<typeof metrics>;

const dayLabel = (d: number) => new Date(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(LIVE ? { timeZone: 'UTC' } : {}) });

export function buildReport(range: RangeKey, orgIds: readonly string[]) {
  const n = rangeDays[range];
  const inOrg = (f: { orgId: string }) => orgIds.includes(f.orgId);
  const w = windows(range);
  const cur = factRows.filter((f) => inOrg(f) && f.dayIndex >= w.cur[0] && f.dayIndex <= w.cur[1]);
  const prevRange = w.prev;
  const prev = factRows.filter((f) => inOrg(f) && f.dayIndex >= prevRange[0] && f.dayIndex <= prevRange[1]);
  const totals = sumRows(cur);
  const m = metrics(totals);
  const pm = metrics(sumRows(prev));

  // time series
  let series: { labels: string[]; offered: number[]; handled: number[]; ai: number[]; sl: number[] };
  if (LIVE) {
    // No hourly facts in live mode: a single day is shown with the six days before it, by day.
    const today = utcToday();
    const [lo, hi] = n === 1 ? [w.cur[0], w.cur[0] + 6] : w.cur;
    const days = Array.from({ length: hi - lo + 1 }, (_, i) => hi - i);
    const all = factRows.filter(inOrg);
    const per = days.map((d) => sumRows(all.filter((f) => f.dayIndex === d)));
    series = {
      labels: days.map((d) => dayLabel(today - d * DAY)),
      offered: per.map((t) => t.offered),
      handled: per.map((t) => t.handled),
      ai: per.map((t) => t.verified + t.contained),
      sl: per.map((t) => (t.slEligible ? t.slMet / t.slEligible : NaN)),
    };
  } else if (range === 'yesterday') {
    const hours = Array.from({ length: 24 }, (_, h) => h);
    const rows = yesterdayHourly.filter(inOrg);
    const at = (h: number, k: 'offered' | 'handled' | 'aiResolved' | 'slEligible' | 'slMet') => rows.filter((r) => r.hour === h).reduce((a, r) => a + r[k], 0);
    series = {
      labels: hours.map((h) => `${String(h).padStart(2, '0')}:00`),
      offered: hours.map((h) => at(h, 'offered')),
      handled: hours.map((h) => at(h, 'handled')),
      ai: hours.map((h) => at(h, 'aiResolved')),
      sl: hours.map((h) => div(at(h, 'slMet'), at(h, 'slEligible'))),
    };
  } else {
    const days = Array.from({ length: n }, (_, i) => n - i);
    const per = days.map((d) => sumRows(cur.filter((f) => f.dayIndex === d)));
    series = {
      labels: days.map((d) => dayLabel(cur.find((f) => f.dayIndex === d)!.date)),
      offered: per.map((t) => t.offered),
      handled: per.map((t) => t.handled),
      ai: per.map((t) => t.verified + t.contained),
      sl: per.map((t) => div(t.slMet, t.slEligible)),
    };
  }

  const channels: Channel[] = ['web_chat', 'whatsapp', 'email'];
  const byChannel = channels.map((c) => ({ channel: c, m: metrics(sumRows(cur.filter((f) => f.channel === c))) }));
  const messaging = metrics(sumRows(cur.filter((f) => f.channel !== 'email')));
  const email = metrics(sumRows(cur.filter((f) => f.channel === 'email')));

  const langs = [...new Set(cur.map((f) => f.language))];
  const byLanguage = langs
    .map((code) => {
      const l = langByCode(code);
      return { code, name: l.name, tier: l.tier_text, aiOn: aiEligibleLanguage(code), m: metrics(sumRows(cur.filter((f) => f.language === code))) };
    })
    .sort((a, b) => b.m.offered - a.m.offered);

  // tickets
  const tk = ticketFacts.filter((t) => inOrg(t) && t.dayIndex <= n);
  const tkPrev = ticketFacts.filter((t) => inOrg(t) && t.dayIndex >= prevRange[0] && t.dayIndex <= prevRange[1]);
  const tsum = (rows: typeof tk) => ({
    created: rows.reduce((a, t) => a + t.created, 0),
    resolved: rows.reduce((a, t) => a + t.resolved, 0),
    reopened: rows.reduce((a, t) => a + t.reopened, 0),
    frtMet: div(rows.reduce((a, t) => a + t.frtMet, 0), rows.reduce((a, t) => a + t.frtStopped, 0)),
    resMet: div(rows.reduce((a, t) => a + t.resMet, 0), rows.reduce((a, t) => a + t.resStopped, 0)),
  });
  const lastDay = ticketFacts.filter((t) => inOrg(t) && t.dayIndex === 1);
  const backlogEnd = lastDay.reduce((a, t) => a + t.backlogEnd, 0);
  const backlogStart = ticketFacts.filter((t) => inOrg(t) && t.dayIndex === n + 1).reduce((a, t) => a + t.backlogEnd, 0);
  const ageing = [0, 1, 2, 3, 4, 5].map((i) => lastDay.reduce((a, t) => a + t.ageing[i], 0));
  const backlogSeries = Array.from({ length: Math.max(n, 7) }, (_, i) => Math.max(n, 7) - i).map((d) => ({
    label: dayLabel(ticketFacts.find((t) => t.dayIndex === d)?.date ?? 0),
    value: ticketFacts.filter((t) => inOrg(t) && t.dayIndex === d).reduce((a, t) => a + t.backlogEnd, 0),
  }));

  const firstDate = LIVE ? utcToday() - w.cur[1] * DAY : cur.reduce((a, f) => Math.min(a, f.date), Infinity);
  const lastDate = LIVE ? utcToday() - w.cur[0] * DAY : cur.reduce((a, f) => Math.max(a, f.date), 0);

  return {
    range,
    m,
    pm,
    totals,
    series,
    byChannel,
    messaging,
    email,
    byLanguage,
    tickets: { ...tsum(tk), prev: tsum(tkPrev), backlogEnd, backlogStart, ageing, backlogSeries },
    period: { from: firstDate, to: lastDate, label: n === 1 ? dayLabel(lastDate) : `${dayLabel(firstDate)} – ${dayLabel(lastDate)}` },
    compareLabel: n === 1 ? 'vs same day last week' : `vs previous ${n} days`,
    /** Live mode: a single-day range charts the 7 days ending on that day. */
    seriesByDay: LIVE || range !== 'yesterday',
  };
}
export type Report = ReturnType<typeof buildReport>;
