/**
 * Business-hours arithmetic for SLA clocks. A calendar is a weekly schedule of opening intervals in a time zone,
 * plus holidays (closed all day, every year, on that local date). A clock bound to a calendar only runs while the
 * calendar is open. `null` means always open (and so does a 24/7 schedule with no holidays: the fast path).
 */

export interface Calendar {
  timezone: string;
  weekly: Record<string, [string, string][]>; // { mon: [["08:00","17:00"]], ... }; a missing or empty day is closed
  holidays: { month: number; day: number }[];
}

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
const DAY_MS = 86_400_000;
/** Far enough for any SLA target (a resolution clock of weeks, across holidays); beyond it a clock is treated as never due. */
const HORIZON_DAYS = 400;

/** A stored business_hours row as a calendar, or null when it is always open. */
export function toCalendar(row: { timezone?: string | null; weekly?: unknown; holidays?: unknown } | null | undefined): Calendar | null {
  if (!row) return null;
  const weekly = (row.weekly && typeof row.weekly === 'object' ? row.weekly : {}) as Record<string, [string, string][]>;
  const holidays = (Array.isArray(row.holidays) ? row.holidays : [])
    .map((h: any) => ({ month: Number(h?.month), day: Number(h?.day) }))
    .filter((h) => h.month >= 1 && h.month <= 12 && h.day >= 1 && h.day <= 31);
  const timezone = validZone(row.timezone) ? row.timezone! : 'UTC';
  const allDay = DAYS.every((d) => (weekly[d] ?? []).some(([a, b]) => minutes(a) === 0 && minutes(b) >= 1440));
  if (allDay && !holidays.length) return null;
  return { timezone, weekly, holidays };
}

function validZone(tz: string | null | undefined) {
  if (!tz) return false;
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
}

function minutes(hhmm: string) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm ?? '');
  return m ? Math.min(1440, Number(m[1]) * 60 + Number(m[2])) : NaN;
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function parts(tz: string, at: number) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    fmtCache.set(tz, f);
  }
  const p: Record<string, number> = {};
  for (const x of f.formatToParts(at)) if (x.type !== 'literal') p[x.type] = Number(x.value);
  return { y: p.year!, mo: p.month!, d: p.day!, h: p.hour! % 24, mi: p.minute!, s: p.second! };
}

/** The UTC instant of a local wall-clock time in the zone (handles offset changes by re-checking once). */
function localToUtc(tz: string, y: number, mo: number, d: number, minuteOfDay: number) {
  const wall = Date.UTC(y, mo - 1, d) + minuteOfDay * 60_000;
  const offsetAt = (t: number) => { const p = parts(tz, t); return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - Math.floor(t / 1000) * 1000; };
  let utc = wall - offsetAt(wall);
  utc = wall - offsetAt(utc);
  return utc;
}

/** Opening intervals (UTC ms) for the local date y-mo-d. */
function intervals(cal: Calendar, y: number, mo: number, d: number): [number, number][] {
  if (cal.holidays.some((h) => h.month === mo && h.day === d)) return [];
  const dow = DAYS[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()]!;
  const out: [number, number][] = [];
  for (const [a, b] of cal.weekly[dow] ?? []) {
    const s = minutes(a), e = minutes(b);
    if (!(s < e)) continue;
    out.push([localToUtc(cal.timezone, y, mo, d, s), localToUtc(cal.timezone, y, mo, d, e)]);
  }
  return out.sort((p, q) => p[0] - q[0]);
}

/** Local dates from the one containing `from`, as [y, mo, d], at most HORIZON_DAYS of them. */
function* days(cal: Calendar, from: number) {
  const p = parts(cal.timezone, from);
  const base = Date.UTC(p.y, p.mo - 1, p.d);
  for (let i = 0; i < HORIZON_DAYS; i++) {
    const t = new Date(base + i * DAY_MS);
    yield [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()] as const;
  }
}

/** Open time between two instants. */
export function businessMs(cal: Calendar | null, from: number, to: number): number {
  if (to <= from) return 0;
  if (!cal) return to - from;
  let sum = 0;
  for (const [y, mo, d] of days(cal, from)) {
    const iv = intervals(cal, y, mo, d);
    for (const [s, e] of iv) sum += Math.max(0, Math.min(e, to) - Math.max(s, from));
    if (Date.UTC(y, mo - 1, d) - DAY_MS > to) break; // a day past `to` in any zone
  }
  return sum;
}

/** The instant at which `ms` of open time has passed after `from`; null if the calendar never opens that much. */
export function addBusinessMs(cal: Calendar | null, from: number, ms: number): number | null {
  if (!cal) return from + Math.max(0, ms);
  let left = Math.max(0, ms);
  for (const [y, mo, d] of days(cal, from)) {
    for (const [s, e] of intervals(cal, y, mo, d)) {
      const start = Math.max(s, from);
      if (e <= start) continue;
      if (left <= e - start) return start + left;
      left -= e - start;
    }
  }
  return null;
}

export function isOpen(cal: Calendar | null, at: number) {
  if (!cal) return true;
  const p = parts(cal.timezone, at);
  return intervals(cal, p.y, p.mo, p.d).some(([s, e]) => at >= s && at < e)
    // an interval that ends at 24:00 meets the next day's 00:00
    || (() => { const prev = parts(cal.timezone, at - DAY_MS); return intervals(cal, prev.y, prev.mo, prev.d).some(([s, e]) => at >= s && at < e); })();
}

/** When the current open stretch ends (contiguous intervals merged); null when closed now or never closing soon. */
export function closesAt(cal: Calendar | null, at: number): number | null {
  if (!cal || !isOpen(cal, at)) return null;
  let end = at;
  for (const [y, mo, d] of days(cal, at - DAY_MS)) {
    for (const [s, e] of intervals(cal, y, mo, d)) {
      if (e <= end) continue;
      if (s > end) return end;
      end = e;
    }
    if (Date.UTC(y, mo - 1, d) - at > 8 * DAY_MS) return null;
  }
  return null;
}
