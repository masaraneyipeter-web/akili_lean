import { formatDuration as uiDuration, formatSpan as uiSpan, pct as uiPct } from '@akili/ui';

/** 24-hour clock (en-GB) — the convention on the African BPO floors this targets. */
export const clock24 = (t: number) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/** Shown for a figure the platform does not measure (or has no data for yet). Never a made-up number. */
export const NA = '—';
const ok = (v: number) => Number.isFinite(v);

/* NaN-safe versions of the @akili/ui formatters: live mode uses NaN for "not measured". */
export const pct = (v: number, digits = 0) => (ok(v) ? uiPct(v, digits) : NA);
export const formatDuration = (ms: number) => (ok(ms) ? uiDuration(ms) : NA);
export const formatSpan = (ms: number) => (ok(ms) ? uiSpan(ms) : NA);
export const secs = (s: number) => (ok(s) ? `${Math.round(s)}s` : NA);
export const pctRound = (v: number) => (ok(v) ? `${Math.round(v * 100)}%` : NA);
