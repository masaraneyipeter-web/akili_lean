/** Formatting helpers. Locale-aware where it matters; no concatenated sentences. */

export function pad(n: number) {
  return n.toString().padStart(2, '0');
}

/** 4:05, 1:02:09 — for timers and durations. */
export function formatDuration(ms: number) {
  const neg = ms < 0;
  const s = Math.floor(Math.abs(ms) / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const body = h > 0 ? `${h}:${pad(m)}:${pad(ss)}` : `${m}:${pad(ss)}`;
  return neg ? `−${body}` : body;
}

/** Compact human duration: 45s, 12m, 3h 20m, 2d 4h. */
export function formatSpan(ms: number) {
  const s = Math.round(Math.abs(ms) / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
  const d = Math.floor(h / 24);
  return h % 24 ? `${d}d ${h % 24}h` : `${d}d`;
}

export function timeAgo(at: number, now = Date.now()) {
  const diff = now - at;
  if (diff < 45_000) return 'just now';
  return `${formatSpan(diff)} ago`;
}

export function clockTime(at: number) {
  return new Date(at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

export function dateTime(at: number) {
  return new Date(at).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function pct(v: number, digits = 0) {
  return `${(v * 100).toFixed(digits)}%`;
}

export function num(v: number) {
  return v.toLocaleString(undefined);
}

export function secToMinSec(sec: number) {
  return formatDuration(sec * 1000);
}
