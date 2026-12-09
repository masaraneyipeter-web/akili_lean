/**
 * Lightweight SVG charts (no chart library — the agent desktop has a 450 KB budget).
 * Follows the dataviz reference spec: 2px lines, ≤24px bars with 4px rounded data
 * ends, hairline grid, legend for ≥2 series, hover tooltip on every mark, and a
 * table view so nothing is colour-only.
 */
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Table as TableIcon, BarChart3, TrendingDown, TrendingUp } from 'lucide-react';
import { cn } from '../lib/cn';

export type Series = { key: string; label: string; color: string; values: number[] };

const niceMax = (v: number) => {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * p;
};

function fmtTick(v: number) {
  if (Math.abs(v) >= 10_000) return `${Math.round(v / 1000)}K`;
  if (Math.abs(v) < 1 && v !== 0) return v.toFixed(2);
  return v.toLocaleString();
}

export function Legend({ series, className }: { series: { label: string; color: string; dashed?: boolean }[]; className?: string }) {
  return (
    <ul className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted', className)}>
      {series.map((s) => (
        <li key={s.label} className="inline-flex items-center gap-1.5">
          <span
            className="inline-block h-0.5 w-3 rounded"
            style={{ background: s.dashed ? `repeating-linear-gradient(90deg, ${s.color} 0 3px, transparent 3px 5px)` : s.color }}
            aria-hidden
          />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

/** Frame with title, legend and a chart/table toggle. */
export function ChartFrame({
  title,
  subtitle,
  legend,
  table,
  children,
  actions,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  legend?: ReactNode;
  table?: { columns: string[]; rows: (string | number)[][] };
  children: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  const [asTable, setAsTable] = useState(false);
  return (
    <div className={cn('rounded-card border border-border bg-surface p-4 shadow-card', className)}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-fg">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-1">
          {actions}
          {table && (
            <button
              className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg"
              onClick={() => setAsTable((v) => !v)}
              aria-pressed={asTable}
              aria-label={asTable ? 'Show chart' : 'Show as table'}
              title={asTable ? 'Show chart' : 'Show as table'}
            >
              {asTable ? <BarChart3 className="size-4" /> : <TableIcon className="size-4" />}
            </button>
          )}
        </div>
      </div>
      {legend && !asTable && <div className="mb-2">{legend}</div>}
      {asTable && table ? (
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-xs">
            <thead>
              <tr>
                {table.columns.map((c) => (
                  <th key={c} className="border-b border-border py-1.5 pr-3 text-left font-semibold text-muted">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td key={j} className="border-b border-border py-1.5 pr-3 tabular text-fg">
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ LineChart */
export function LineChart({
  labels,
  series,
  height = 200,
  format = fmtTick,
  target,
  yMax,
  area,
}: {
  labels: string[];
  series: Series[];
  height?: number;
  format?: (v: number) => string;
  target?: { value: number; label: string };
  yMax?: number;
  area?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(560);
  const [hover, setHover] = useState<number | null>(null);
  const clip = useId();

  // measure once + on resize
  useLayoutEffect(() => {
    if (!ref.current || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.floor(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);

  const pad = { l: 40, r: 12, t: 8, b: 22 };
  const max = yMax ?? niceMax(Math.max(...series.flatMap((s) => s.values), target?.value ?? 0) * 1.05);
  const iw = w - pad.l - pad.r;
  const ih = height - pad.t - pad.b;
  const x = (i: number) => pad.l + (labels.length <= 1 ? iw / 2 : (i / (labels.length - 1)) * iw);
  const y = (v: number) => pad.t + ih - (v / max) * ih;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const step = Math.ceil(labels.length / Math.max(2, Math.floor(iw / 56)));

  const onMove = (e: React.PointerEvent) => {
    const r = (e.currentTarget as SVGElement).getBoundingClientRect();
    const px = e.clientX - r.left - pad.l;
    const i = Math.round((px / iw) * (labels.length - 1));
    setHover(Math.max(0, Math.min(labels.length - 1, i)));
  };

  return (
    <div ref={ref} className="relative w-full">
      <svg width={w} height={height} role="img" aria-label={series.map((s) => s.label).join(', ')} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        <defs>
          <clipPath id={clip}>
            <rect x={pad.l} y={pad.t} width={iw} height={ih} />
          </clipPath>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? 'var(--axis)' : 'var(--grid)'} strokeWidth={1} />
            <text x={pad.l - 6} y={y(t)} dy="0.32em" textAnchor="end" className="fill-[var(--text-muted)] text-[10px] tabular">
              {format(t)}
            </text>
          </g>
        ))}
        {labels.map((l, i) =>
          i % step === 0 || i === labels.length - 1 ? (
            <text key={i} x={x(i)} y={height - 6} textAnchor="middle" className="fill-[var(--text-muted)] text-[10px]">
              {l}
            </text>
          ) : null,
        )}
        {target && (
          <g>
            <line x1={pad.l} x2={w - pad.r} y1={y(target.value)} y2={y(target.value)} stroke="var(--text-faint)" strokeWidth={1} strokeDasharray="4 3" />
            <text x={w - pad.r} y={y(target.value) - 4} textAnchor="end" className="fill-[var(--text-muted)] text-[10px]">
              {target.label}
            </text>
          </g>
        )}
        <g clipPath={`url(#${clip})`}>
          {series.map((s) => {
            const d = s.values.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join('');
            return (
              <g key={s.key}>
                {area && <path d={`${d}L${x(s.values.length - 1)},${y(0)}L${x(0)},${y(0)}Z`} fill={s.color} opacity={0.1} />}
                <path d={d} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              </g>
            );
          })}
        </g>
        {series.map((s) => (
          <circle key={s.key} cx={x(s.values.length - 1)} cy={y(s.values[s.values.length - 1])} r={4} fill={s.color} stroke="var(--surface)" strokeWidth={2} />
        ))}
        {hover !== null && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} stroke="var(--axis)" strokeWidth={1} />
            {series.map((s) => (
              <circle key={s.key} cx={x(hover)} cy={y(s.values[hover])} r={4} fill={s.color} stroke="var(--surface)" strokeWidth={2} />
            ))}
          </g>
        )}
      </svg>
      {hover !== null && (
        <div
          className="pointer-events-none absolute top-1 z-10 min-w-32 rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs shadow-pop"
          style={{ left: Math.min(x(hover) + 10, w - 150) }}
        >
          <div className="mb-1 font-semibold text-fg">{labels[hover]}</div>
          {series.map((s) => (
            <div key={s.key} className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-muted">
                <span className="size-2 rounded-full" style={{ background: s.color }} />
                {s.label}
              </span>
              <span className="tabular font-medium text-fg">{format(s.values[hover])}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- ColumnChart */
export function ColumnChart({
  labels,
  values,
  color = 'var(--series-1)',
  height = 180,
  format = fmtTick,
  highlight,
  valueLabel = 'Value',
}: {
  labels: string[];
  values: number[];
  color?: string;
  height?: number;
  format?: (v: number) => string;
  highlight?: number;
  valueLabel?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(...values) * 1.05);
  const pad = { l: 36, b: 20, t: 6 };
  const ih = height - pad.b - pad.t;
  return (
    <div className="relative w-full">
      <div className="flex" style={{ height }}>
        <div className="relative shrink-0" style={{ width: pad.l }}>
          {[0, 0.5, 1].map((f) => (
            <span key={f} className="absolute right-1.5 -translate-y-1/2 text-[10px] tabular text-muted" style={{ top: pad.t + ih - f * ih }}>
              {format(f * max)}
            </span>
          ))}
        </div>
        <div className="relative flex-1">
          {[0, 0.5, 1].map((f) => (
            <div key={f} className="absolute inset-x-0 h-px" style={{ top: pad.t + ih - f * ih, background: f === 0 ? 'var(--axis)' : 'var(--grid)' }} />
          ))}
          <div className="absolute inset-x-0 flex items-end gap-[2px]" style={{ top: pad.t, height: ih }}>
            {values.map((v, i) => (
              <div
                key={i}
                className="flex h-full flex-1 cursor-default items-end justify-center"
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
              >
                <div
                  className="w-full max-w-6 rounded-t transition-opacity"
                  style={{
                    height: `${(v / max) * 100}%`,
                    background: color,
                    opacity: hover === null ? (highlight === undefined || highlight === i ? 1 : 0.45) : hover === i ? 1 : 0.45,
                  }}
                />
              </div>
            ))}
          </div>
          <div className="absolute inset-x-0 bottom-0 flex gap-[2px]">
            {labels.map((l, i) => (
              <div key={i} className="flex-1 truncate text-center text-[10px] text-muted">
                {i % Math.ceil(labels.length / 12) === 0 ? l : ''}
              </div>
            ))}
          </div>
          {hover !== null && (
            <div
              className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-md border border-border bg-surface px-2 py-1 text-xs shadow-pop"
              style={{ left: `${((hover + 0.5) / values.length) * 100}%`, top: 0 }}
            >
              <div className="font-semibold text-fg">{labels[hover]}</div>
              <div className="text-muted">
                {valueLabel}: <span className="tabular font-medium text-fg">{format(values[hover])}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- BarList */
export function BarList({
  items,
  format = (v: number) => v.toLocaleString(),
  color = 'var(--series-1)',
  max,
}: {
  items: { label: ReactNode; value: number; hint?: string; color?: string }[];
  format?: (v: number) => string;
  color?: string;
  max?: number;
}) {
  const m = max ?? Math.max(...items.map((i) => i.value), 1);
  return (
    <ul className="space-y-2">
      {items.map((it, i) => (
        <li key={i} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-xs" title={it.hint}>
          <span className="truncate text-fg">{it.label}</span>
          <span className="relative h-2.5 rounded-sm bg-surface-2">
            <span className="absolute inset-y-0 left-0 rounded-r" style={{ width: `${(it.value / m) * 100}%`, background: it.color ?? color }} />
          </span>
          <span className="w-12 text-right tabular font-medium text-fg">{format(it.value)}</span>
        </li>
      ))}
    </ul>
  );
}

/* --------------------------------------------------------------- Sparkline */
export function Sparkline({ values, color = 'var(--series-1)', width = 96, height = 28, className }: { values: number[]; color?: string; width?: number; height?: number; className?: string }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const r = max - min || 1;
  const x = (i: number) => 2 + (i / (values.length - 1)) * (width - 4);
  const y = (v: number) => 3 + (1 - (v - min) / r) * (height - 6);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  return (
    <svg width={width} height={height} className={className} aria-hidden>
      <path d={`${d}L${x(values.length - 1)},${height}L${x(0)},${height}Z`} fill={color} opacity={0.1} />
      <path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r={3} fill={color} stroke="var(--surface)" strokeWidth={1.5} />
    </svg>
  );
}

/* --------------------------------------------------------------- StatTile */
export function StatTile({
  label,
  value,
  delta,
  deltaGood,
  hint,
  spark,
  status,
  className,
  large,
}: {
  label: ReactNode;
  value: ReactNode;
  delta?: string;
  deltaGood?: boolean;
  hint?: ReactNode;
  spark?: number[];
  status?: 'good' | 'warn' | 'critical';
  className?: string;
  large?: boolean;
}) {
  return (
    <div className={cn('flex min-w-0 flex-col rounded-card border border-border bg-surface p-3.5 shadow-card', className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-xs font-medium text-muted">{label}</span>
        {status && (
          <span className={cn('inline-flex shrink-0 items-center gap-1 text-[11px] font-medium', status === 'good' ? 'text-good' : status === 'warn' ? 'text-warn' : 'text-critical')}>
            <span aria-hidden className={cn('size-1.5 rounded-full', status === 'good' ? 'bg-good' : status === 'warn' ? 'bg-warn-mark' : 'bg-critical')} />
            {status === 'good' ? 'On target' : status === 'warn' ? 'Watch' : 'Off target'}
          </span>
        )}
      </div>
      <div className="mt-1 flex items-end justify-between gap-2">
        <span className={cn('font-semibold tracking-tight text-fg tabular', large ? 'text-4xl' : 'text-2xl')}>{value}</span>
        {spark && <Sparkline values={spark} width={72} height={26} />}
      </div>
      {(delta || hint) && (
        <div className="mt-1 flex items-center gap-1.5 text-xs">
          {delta && (
            <span className={cn('inline-flex items-center gap-0.5 font-medium', deltaGood ? 'text-good' : 'text-critical')}>
              {deltaGood ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
              {delta}
            </span>
          )}
          {hint && <span className="truncate text-muted">{hint}</span>}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------- StackedBar */
export function StackedBar({ parts, height = 10, className }: { parts: { label: string; value: number; color: string }[]; height?: number; className?: string }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  return (
    <div className={cn('flex w-full gap-[2px] overflow-hidden rounded', className)} style={{ height }} role="img" aria-label={parts.map((p) => `${p.label} ${p.value}`).join(', ')}>
      {parts.map((p) =>
        p.value > 0 ? <div key={p.label} title={`${p.label}: ${p.value}`} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} /> : null,
      )}
    </div>
  );
}
