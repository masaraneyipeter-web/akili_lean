import { orgConfigs } from '@akili/testing';
import { Badge, Button, OrgBadge, Tooltip, cn, toast } from '@akili/ui';
import { AlertOctagon, Building2, CheckCircle2, Clock, Copy, Lock, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { LIVE } from '../lib/live';
import { useAdmin } from '../store';

export function useOrg(id?: string) {
  const orgs = useAdmin((s) => s.orgs);
  return orgs.find((o) => o.id === id);
}

/** Organisation chip — brand swatch + name; "Tenant-wide" for tenant scope. */
export function OrgTag({ id, className, short }: { id?: string; className?: string; short?: boolean }) {
  const org = useOrg(id);
  if (!id || id === 'tenant' || !org) {
    return (
      <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-muted', className)}>
        <Building2 className="size-3" aria-hidden />
        Tenant-wide
      </span>
    );
  }
  return <OrgBadge name={short ? org.short : org.name} color={org.color} className={className} />;
}

export const orgName = (id?: string) => (!id || id === 'tenant' ? 'Tenant-wide' : (LIVE ? useAdmin.getState().orgs : orgConfigs).find((o) => o.id === id)?.name ?? id);

export type Health = 'pass' | 'warn' | 'fail' | 'pending' | 'off';

/** Health / check status — icon + text, never colour alone. */
export function HealthBadge({ status, children, className }: { status: Health; children?: ReactNode; className?: string }) {
  const m = {
    pass: { tone: 'good' as const, Icon: CheckCircle2, label: 'Healthy' },
    warn: { tone: 'warn' as const, Icon: TriangleAlert, label: 'Attention' },
    fail: { tone: 'critical' as const, Icon: AlertOctagon, label: 'Failing' },
    pending: { tone: 'info' as const, Icon: Clock, label: 'In progress' },
    off: { tone: 'neutral' as const, Icon: Clock, label: 'Not set up' },
  }[status];
  return (
    <Badge tone={m.tone} className={className}>
      <m.Icon aria-hidden />
      {children ?? m.label}
    </Badge>
  );
}

/** A locked, non-configurable setting with its reason stated in words. */
export function LockNote({ children, className, title = 'Not configurable' }: { children: ReactNode; className?: string; title?: string }) {
  return (
    <div className={cn('flex items-start gap-2 rounded-md border border-border bg-surface-2 px-3 py-2 text-xs text-muted', className)}>
      <Lock className="mt-0.5 size-3.5 shrink-0 text-fg" aria-hidden />
      <div>
        <span className="font-semibold text-fg">{title}. </span>
        {children}
      </div>
    </div>
  );
}

export function LockedBadge({ label = 'Locked', reason }: { label?: string; reason?: string }) {
  const b = (
    <Badge tone="outline" className="gap-1">
      <Lock aria-hidden />
      {label}
    </Badge>
  );
  return reason ? (
    <Tooltip content={reason}>
      <span tabIndex={0} className="rounded">
        {b}
      </span>
    </Tooltip>
  ) : (
    b
  );
}

export function Meter({ value, max, warnAt, className, label }: { value: number; max: number; warnAt?: number; className?: string; label: string }) {
  const f = Math.min(1, value / max);
  const warn = warnAt !== undefined && f >= warnAt;
  return (
    <div className={cn('relative h-2 w-full overflow-hidden rounded-full bg-surface-3', className)} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <div className={cn('absolute inset-y-0 left-0 rounded-full', f >= 1 ? 'bg-critical' : warn ? 'bg-warn-mark' : 'bg-primary')} style={{ width: `${f * 100}%` }} />
      {warnAt !== undefined && <div className="absolute inset-y-0 w-px bg-fg/40" style={{ left: `${warnAt * 100}%` }} aria-hidden />}
    </div>
  );
}

export function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return <code className={cn('rounded bg-surface-2 px-1 py-px font-mono text-[11.5px] text-fg', className)}>{children}</code>;
}

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  return (
    <Tooltip content={label}>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={label}
        onClick={(e) => {
          e.stopPropagation();
          navigator.clipboard?.writeText(text).catch(() => undefined);
          toast('Copied to clipboard', { tone: 'good', ms: 1800 });
        }}
      >
        <Copy className="!size-3.5" />
      </Button>
    </Tooltip>
  );
}

export function KV({ k, children, className }: { k: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-baseline justify-between gap-3 py-1.5 text-[13px]', className)}>
      <dt className="shrink-0 text-muted">{k}</dt>
      <dd className="min-w-0 text-right font-medium text-fg">{children}</dd>
    </div>
  );
}

export function fmtMinutes(m: number) {
  if (m < 60) return `${m} min`;
  if (m < 60 * 24) return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`;
  const d = m / (60 * 24);
  return Number.isInteger(d) ? `${d} d` : `${Math.floor(m / 60)} h`;
}

export function fmtSeconds(s: number) {
  if (s < 120) return `${s} s`;
  if (s < 7200) return `${Math.round(s / 60)} min`;
  return `${Math.round(s / 3600)} h`;
}

export function usd(v: number, digits = 2) {
  return `$${v.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export function downloadCsv(filename: string, rows: (string | number | undefined)[][]) {
  const esc = (v: string | number | undefined) => {
    const s = v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = rows.map((r) => r.map(esc).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
