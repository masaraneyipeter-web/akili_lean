import { metricDef, orgById } from '@akili/testing';
import { Card, cn, Empty, PageHeader, Popover, PopoverContent, PopoverTrigger, Skeleton, Sparkline, useNow } from '@akili/ui';
import { AlertOctagon, AlertCircle, CheckCircle2, Construction, Info, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Tone } from '../lib/derive';
import { useLive } from '../store/live';

/* ----------------------------------------------------------- Status text */
const toneMeta: Record<Tone, { Icon: typeof Info; cls: string; label: string }> = {
  good: { Icon: CheckCircle2, cls: 'text-good', label: 'On target' },
  warn: { Icon: TriangleAlert, cls: 'text-warn', label: 'Watch' },
  critical: { Icon: AlertOctagon, cls: 'text-critical', label: 'Off target' },
};

/** Icon + text, never colour alone. */
export function StatusText({ tone, children, className, iconOnly }: { tone: Tone; children?: ReactNode; className?: string; iconOnly?: boolean }) {
  const m = toneMeta[tone];
  return (
    <span className={cn('inline-flex items-center gap-1 font-medium', m.cls, className)}>
      <m.Icon className="size-3.5 shrink-0" aria-hidden />
      {iconOnly ? <span className="sr-only">{m.label}</span> : (children ?? m.label)}
    </span>
  );
}

/* ---------------------------------------------------------- Metric info */
export function MetricInfo({ metric, className }: { metric: string; className?: string }) {
  const d = metricDef(metric);
  if (!d) return null;
  return (
    <Popover>
      <PopoverTrigger
        className={cn('inline-flex size-5 cursor-pointer items-center justify-center rounded text-faint hover:bg-surface-2 hover:text-fg', className)}
        aria-label={`Definition of ${d.name}`}
      >
        <Info className="size-3.5" />
      </PopoverTrigger>
      <PopoverContent className="w-80" align="start">
        <MetricDefinitionBody metric={metric} />
      </PopoverContent>
    </Popover>
  );
}

export function MetricDefinitionBody({ metric }: { metric: string }) {
  const d = metricDef(metric)!;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-semibold text-fg">{d.name}</div>
        <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-muted">
          {d.key}@v{d.version}
        </code>
      </div>
      <p className="text-xs leading-relaxed text-muted">{d.definition}</p>
      <div className="rounded-md bg-surface-2 px-2 py-1.5 font-mono text-[11px] text-fg">{d.formula}</div>
      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-faint">
        <span>Version {d.version} · effective {d.effectiveFrom}</span>
      </div>
      {d.note && <p className="border-t border-border pt-2 text-[11px] text-muted">{d.note}</p>}
    </div>
  );
}

/* --------------------------------------------------------------- KPI tile */
export function KpiTile({
  label,
  value,
  hint,
  tone,
  toneLabel,
  metric,
  spark,
  large,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: Tone;
  toneLabel?: string;
  metric?: string;
  spark?: number[];
  large?: boolean;
  className?: string;
}) {
  return (
    <Card className={cn('flex min-w-0 flex-col', large ? 'px-5 py-3.5' : 'px-3.5 py-3', className)}>
      <div className="flex items-center justify-between gap-2">
        <span className={cn('flex min-w-0 items-center gap-1 font-medium text-muted', large ? 'text-lg' : 'text-xs')}>
          <span className="truncate">{label}</span>
          {metric && !large && <MetricInfo metric={metric} />}
        </span>
        {tone && <StatusText tone={tone} className={cn('shrink-0 whitespace-nowrap', large ? 'text-base [&_svg]:size-5' : 'text-[11px] [&_svg]:size-3')}>{toneLabel}</StatusText>}
      </div>
      <div className="mt-1 flex items-end justify-between gap-2">
        <span className={cn('font-semibold tracking-tight text-fg tabular', large ? 'text-5xl leading-none' : 'text-2xl')}>{value}</span>
        {spark && spark.length > 1 && <Sparkline values={spark} width={large ? 120 : 64} height={large ? 36 : 24} />}
      </div>
      {hint && <div className={cn('mt-1 truncate text-muted', large ? 'text-base' : 'text-xs')}>{hint}</div>}
    </Card>
  );
}

/* ----------------------------------------------------------- Live status */
export function LiveIndicator({ large }: { large?: boolean }) {
  const now = useNow();
  const updatedAt = useLive((s) => s.updatedAt);
  const age = Math.max(0, Math.round((now - updatedAt) / 1000));
  const stale = age > 15;
  return (
    <span
      className={cn('inline-flex items-center gap-1.5 whitespace-nowrap text-muted', large ? 'text-base' : 'text-xs')}
      title="Provisional real-time figures — aggregates refresh every 5 s, longest wait every second."
      aria-live="off"
    >
      <span className={cn('relative inline-flex size-2 rounded-full', stale ? 'bg-warn-mark' : 'bg-good')} aria-hidden>
        {!stale && <span className="absolute inset-0 animate-ping rounded-full bg-good opacity-60" />}
      </span>
      <span className="font-medium text-fg">{stale ? 'Delayed' : 'Live'}</span>
      <span className="tabular">· updated {age}s ago</span>
    </span>
  );
}

/* --------------------------------------------------------------- Org dot */
export function OrgTag({ orgId, short, className }: { orgId: string; short?: boolean; className?: string }) {
  const o = orgById(orgId) ?? { color: 'var(--border-strong)', short: 'Unknown', name: 'Unknown organisation' };
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1.5 text-xs text-muted', className)}>
      <span className="size-2 shrink-0 rounded-sm" style={{ background: o.color }} aria-hidden />
      <span className="truncate">{short ? o.short : o.name}</span>
    </span>
  );
}

/* ---------------------------------------------------------- Risk badge */
export function riskLevel(score: number) {
  if (score >= 80) return { label: 'Critical', tone: 'critical' as const, Icon: AlertOctagon, bar: 'bg-critical' };
  if (score >= 60) return { label: 'High', tone: 'serious' as const, Icon: TriangleAlert, bar: 'bg-serious' };
  if (score >= 40) return { label: 'Medium', tone: 'warn' as const, Icon: AlertCircle, bar: 'bg-warn-mark' };
  return { label: 'Low', tone: 'neutral' as const, Icon: Info, bar: 'bg-faint' };
}

/* --------------------------------------------------------- Page skeleton */
export function PageSkeleton({ tiles = 5 }: { tiles?: number }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${tiles}, minmax(0, 1fr))` }}>
        {Array.from({ length: tiles }).map((_, i) => (
          <Skeleton key={i} className="h-[92px] rounded-card" />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-4">
        <Skeleton className="col-span-2 h-72 rounded-card" />
        <Skeleton className="h-72 rounded-card" />
      </div>
    </div>
  );
}

export function SectionTitle({ children, actions, className }: { children: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-3 flex items-center justify-between gap-3', className)}>
      <h2 className="text-[15px] font-semibold tracking-tight text-fg">{children}</h2>
      {actions}
    </div>
  );
}

/** Small labelled value used in detail panes. */
export function Fact({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-[11px] font-medium uppercase tracking-wide text-faint">{label}</dt>
      <dd className="mt-0.5 text-sm text-fg">{children}</dd>
    </div>
  );
}

/* ------------------------------------------------- Not in this deployment */
/** Live mode: a page whose backend does not exist yet. Shown instead of demo records, never next to real ones. */
export function NotAvailablePage({ title, description, detail }: { title: string; description: string; detail: string }) {
  return (
    <div className="p-6">
      <PageHeader title={title} description={description} />
      <Card>
        <Empty icon={<Construction />} title="Not available in this deployment yet" className="py-16">
          {detail}
        </Empty>
      </Card>
    </div>
  );
}

/** Live mode: a section whose data the platform does not produce yet. */
export function NotAvailableNote({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="px-4 py-3">
      <div className="text-sm font-medium text-fg">{title}</div>
      <p className="mt-0.5 text-xs text-muted">Not available in this deployment yet. {children}</p>
    </Card>
  );
}
