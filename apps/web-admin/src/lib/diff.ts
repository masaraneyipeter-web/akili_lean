import type { FieldChange } from '@akili/testing';

const overrides: Record<string, string> = {
  firstResponseMin: 'first response',
  nextResponseMin: 'next response',
  resolutionMin: 'resolution',
  pinnedVersion: 'Pinned prompt version',
  modelRoute: 'Model route',
  fallbackRoute: 'Fallback route',
  slaPolicyId: 'SLA policy',
  calendarId: 'Business-hours calendar',
  pauseOn: 'Pause on',
  warningPct: 'Warning at % elapsed',
  aiFirst: 'AI handles first',
  monthlyBudgetUsd: 'Monthly AI budget (USD)',
  softWarnPct: 'Soft-warn at %',
  t3Raise: 'T3 threshold raise',
  offerTimeoutSec: 'Offer timeout (s)',
  wrapUpSec: 'Wrap-up (s)',
  maxConcurrentItems: 'Max concurrent items',
  web_chat: 'web chat',
  whatsapp: 'WhatsApp',
  email: 'email',
};

export function humanize(key: string) {
  if (overrides[key]) return overrides[key];
  const s = key.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function fmtValue(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'On' : 'Off';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'string') return v.length > 90 ? `${v.slice(0, 88)}…` : v;
  if (Array.isArray(v)) {
    if (v.every((x) => typeof x !== 'object')) return v.length ? v.join(', ') : '—';
    return `${v.length} item${v.length === 1 ? '' : 's'}`;
  }
  return JSON.stringify(v).slice(0, 90);
}

function itemLabel(x: unknown, i: number) {
  if (x && typeof x === 'object') {
    const o = x as Record<string, unknown>;
    const l = o.label ?? o.name ?? o.priority ?? o.heading ?? (o.n !== undefined ? `#${o.n}` : undefined) ?? o.key ?? o.topic;
    if (typeof l === 'string' || typeof l === 'number') return String(l);
  }
  return `#${i + 1}`;
}

function walk(a: unknown, b: unknown, path: string, out: FieldChange[]) {
  if (JSON.stringify(a) === JSON.stringify(b)) return;
  const isObj = (x: unknown) => x !== null && typeof x === 'object' && !Array.isArray(x);
  if (isObj(a) && isObj(b)) {
    const keys = new Set([...Object.keys(a as object), ...Object.keys(b as object)]);
    for (const k of keys) {
      if (k === 'meta' || k === 'id') continue;
      walk((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], path ? `${path} · ${humanize(k)}` : humanize(k), out);
    }
    return;
  }
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.some((x) => x && typeof x === 'object')) {
    a.forEach((x, i) => walk(x, b[i], `${path} · ${itemLabel(b[i], i)}`, out));
    return;
  }
  out.push({ field: path, before: fmtValue(a), after: fmtValue(b) });
}

/** Field-level diff between two config objects (meta and id ignored). */
export function diffEntities(before: unknown, after: unknown): FieldChange[] {
  const out: FieldChange[] = [];
  walk(before, after, '', out);
  return out.slice(0, 40);
}

export function stripMeta<T>(e: T): Omit<T, 'meta'> {
  const { meta: _m, ...rest } = e as T & { meta?: unknown };
  void _m;
  return rest;
}
