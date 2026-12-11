import type { AgentState, Channel, Language, Priority, SlaClock, Tier, TicketStatus, Verification } from '@akili/testing';
import { langByCode, tierEffectiveText, tierEffectiveVoice } from '@akili/testing';
import {
  AlertOctagon,
  Bot,
  CircleDashed,
  Clock,
  Globe,
  Mail,
  MessageCircle,
  MessageSquareText,
  PauseCircle,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  Ticket as TicketIcon,
  TrendingDown,
  TrendingUp,
  Minus,
  TriangleAlert,
  CheckCircle2,
} from 'lucide-react';
import { Badge } from '../components/badge';
import { Tooltip } from '../components/overlays';
import { cn } from '../lib/cn';
import { formatDuration, formatSpan } from '../lib/format';
import { useNow } from '../lib/use-now';

/* ------------------------------------------------------------------ Channel */
export const channelMeta: Record<Channel | 'ticket', { label: string; Icon: typeof Mail }> = {
  web_chat: { label: 'Web chat', Icon: MessageSquareText },
  whatsapp: { label: 'WhatsApp', Icon: MessageCircle },
  email: { label: 'Email', Icon: Mail },
  ticket: { label: 'Ticket', Icon: TicketIcon },
};

export function ChannelIcon({ channel, className, withLabel }: { channel: Channel | 'ticket'; className?: string; withLabel?: boolean }) {
  const { Icon, label } = channelMeta[channel];
  return (
    <span className={cn('inline-flex items-center gap-1 text-muted', className)} title={label}>
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {withLabel ? <span className="text-xs">{label}</span> : <span className="sr-only">{label}</span>}
    </span>
  );
}

/* -------------------------------------------------------- Language & tiers */
const tierTone: Record<Tier, 'good' | 'info' | 'warn' | 'critical'> = { T1: 'good', T2: 'info', T3: 'warn', T4: 'critical' };
export const tierLabel: Record<Tier, string> = {
  T1: 'Native',
  T2: 'Native, assisted',
  T3: 'Translation-mediated',
  T4: 'Human-only',
};

/**
 * Always reads tier_effective_text or tier_effective_voice — never a bare tier
 * (Part 0 §0.9). Digital channels → text.
 */
export function LanguageBadge({ code, modality = 'text', className }: { code: string; modality?: 'text' | 'voice'; className?: string }) {
  const lang = langByCode(code) as Language | undefined;
  if (!lang) return null;
  const tier = modality === 'text' ? tierEffectiveText(lang) : tierEffectiveVoice(lang);
  return (
    <Tooltip content={`${lang.name} · ${modality} tier ${tier} — ${tierLabel[tier]}`}>
      <span className={cn('inline-flex items-center gap-1', className)}>
        <Badge tone="outline" className="gap-1">
          <Globe aria-hidden />
          {code}
        </Badge>
        <Badge tone={tierTone[tier]}>
          {tier}
          <span className="sr-only"> {modality} tier, {tierLabel[tier]}</span>
          <span aria-hidden className="font-normal opacity-80">{modality}</span>
        </Badge>
      </span>
    </Tooltip>
  );
}

export function TierPill({ tier, className }: { tier: Tier; className?: string }) {
  return (
    <Badge tone={tierTone[tier]} className={className} title={tierLabel[tier]}>
      {tier}
    </Badge>
  );
}

/* ------------------------------------------------------------ Verification */
export function VerificationBadge({ v, compact }: { v: Verification; compact?: boolean }) {
  const map = {
    verified: { Icon: ShieldCheck, tone: 'good' as const, label: 'Verified' },
    partial: { Icon: ShieldAlert, tone: 'warn' as const, label: 'Partially verified' },
    unverified: { Icon: ShieldQuestion, tone: 'neutral' as const, label: 'Unverified' },
  }[v.state];
  const detail = v.state === 'verified' ? v.method : v.state === 'partial' ? v.missing : 'Step-up available';
  return (
    <Tooltip content={[map.label, detail].filter(Boolean).join(' — ')}>
      <span>
        <Badge tone={map.tone}>
          <map.Icon aria-hidden />
          {map.label}
          {!compact && v.state === 'verified' && v.method && <span className="font-normal opacity-80">· {v.method.split(' ')[0]}</span>}
        </Badge>
      </span>
    </Tooltip>
  );
}

/* --------------------------------------------------------------------- SLA */
export const slaKindLabel: Record<SlaClock['kind'], string> = {
  first_response: 'First response',
  next_response: 'Next response',
  resolution: 'Resolution',
  customer_waiting: 'Customer waiting',
};

export function slaState(c: SlaClock, now: number) {
  if (c.stoppedAt) {
    const used = c.stoppedAt - c.startedAt;
    return { state: used <= c.targetMs ? ('met' as const) : ('breached_stopped' as const), remaining: c.targetMs - used, frac: 1 };
  }
  // A business-hours clock stops for the day at closesAt, even before the next refresh says so.
  const pausedAt = c.pausedAt ?? (c.closesAt !== undefined && now >= c.closesAt ? c.closesAt : undefined);
  const end = pausedAt ?? now;
  const remaining = c.targetMs - (end - c.startedAt);
  const frac = remaining / c.targetMs;
  if (pausedAt) return { state: 'paused' as const, remaining, frac };
  if (remaining <= 0) return { state: 'breached' as const, remaining, frac };
  if (frac <= 0.1) return { state: 'imminent' as const, remaining, frac };
  if (frac <= 0.25) return { state: 'warning' as const, remaining, frac };
  return { state: 'ok' as const, remaining, frac };
}

/**
 * Counts DOWN. Amber at 25% remaining, red when imminent, distinct after breach,
 * explicit when paused. Shape + icon + text, never colour alone (Part VIII §8.3.4).
 */
export function SlaTimer({ clock, size = 'sm', showKind, className }: { clock: SlaClock; size?: 'sm' | 'md'; showKind?: boolean; className?: string }) {
  const now = useNow();
  const s = slaState(clock, now);
  const styles = {
    ok: 'bg-surface-2 text-fg border-border',
    warning: 'bg-warn-soft text-warn border-warn/30',
    imminent: 'bg-critical-soft text-critical border-critical/40',
    breached: 'bg-critical text-white border-critical',
    paused: 'bg-surface-2 text-muted border-dashed border-border-strong',
    met: 'bg-good-soft text-good border-transparent',
    breached_stopped: 'bg-critical-soft text-critical border-transparent',
  }[s.state];
  const Icon = { ok: Clock, warning: TriangleAlert, imminent: AlertOctagon, breached: AlertOctagon, paused: PauseCircle, met: CheckCircle2, breached_stopped: AlertOctagon }[s.state];
  const text =
    s.state === 'paused'
      ? `Paused · ${formatSpan(s.remaining)} left`
      : s.state === 'met'
        ? 'Met'
        : s.state === 'breached_stopped'
          ? 'Breached'
          : s.state === 'breached'
            ? `Breached +${formatDuration(-s.remaining)}`
            : clock.targetMs >= 3_600_000
              ? formatSpan(s.remaining)
              : formatDuration(s.remaining);
  const label = `${slaKindLabel[clock.kind]} SLA — ${clock.policy}. ${s.state === 'paused' ? `Paused: ${clock.pauseReason ?? (clock.businessHours ? 'Outside business hours' : '')}` : text}`;
  return (
    <Tooltip content={label}>
      <span
        role="timer"
        aria-label={label}
        className={cn(
          'inline-flex items-center gap-1 rounded border font-medium tabular whitespace-nowrap',
          size === 'sm' ? 'h-5 px-1.5 text-[11px] [&_svg]:size-3' : 'h-7 px-2 text-xs [&_svg]:size-3.5',
          s.state === 'imminent' && 'animate-pulse-soft',
          styles,
          className,
        )}
      >
        <Icon aria-hidden />
        {showKind && <span className="font-normal opacity-80">{slaKindLabel[clock.kind]}</span>}
        {text}
      </span>
    </Tooltip>
  );
}

/* --------------------------------------------------------------- Sentiment */
export function sentimentWord(v: number) {
  if (v <= -0.6) return 'Very negative';
  if (v <= -0.2) return 'Negative';
  if (v < 0.2) return 'Neutral';
  if (v < 0.6) return 'Positive';
  return 'Very positive';
}

/** Current value + direction of travel; a snapshot alone is close to useless. */
export function SentimentTrend({ series, width = 72, height = 22, showValue = true, className }: { series: number[]; width?: number; height?: number; showValue?: boolean; className?: string }) {
  const last = series[series.length - 1] ?? 0;
  const first = series[Math.max(0, series.length - 4)] ?? last;
  const delta = last - first;
  const dir = delta < -0.08 ? 'down' : delta > 0.08 ? 'up' : 'flat';
  const DirIcon = dir === 'down' ? TrendingDown : dir === 'up' ? TrendingUp : Minus;
  const color = last <= -0.4 ? 'var(--critical)' : last <= -0.15 ? 'var(--serious)' : last >= 0.2 ? 'var(--good)' : 'var(--text-muted)';
  const pts = series.length > 1 ? series : [last, last];
  const x = (i: number) => 2 + (i / (pts.length - 1)) * (width - 4);
  const y = (v: number) => 2 + ((1 - v) / 2) * (height - 4);
  const d = pts.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const label = `Sentiment ${sentimentWord(last)} (${last.toFixed(2)}), ${dir === 'down' ? 'falling' : dir === 'up' ? 'rising' : 'steady'}`;
  return (
    <span className={cn('inline-flex items-center gap-1.5', className)} role="img" aria-label={label} title={label}>
      <svg width={width} height={height} aria-hidden className="overflow-visible">
        <line x1={0} x2={width} y1={y(0)} y2={y(0)} stroke="var(--grid)" strokeWidth={1} />
        <path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(pts.length - 1)} cy={y(last)} r={3} fill={color} stroke="var(--surface)" strokeWidth={1.5} />
      </svg>
      {showValue && (
        <span className="inline-flex items-center gap-0.5 text-xs font-medium tabular" style={{ color }}>
          <DirIcon className="size-3.5" aria-hidden />
          {last > 0 ? '+' : ''}
          {last.toFixed(2)}
        </span>
      )}
    </span>
  );
}

/* -------------------------------------------------------------- Compliance */
export function ComplianceChip({ label, className }: { label: string; className?: string }) {
  const warn = /frozen|complaint|pci|aml|rg|vulnerab|legal|approval/i.test(label);
  return (
    <Badge tone={warn ? 'serious' : 'outline'} className={className}>
      {warn ? <ShieldAlert aria-hidden /> : <ShieldCheck aria-hidden />}
      {label}
    </Badge>
  );
}

export function AiBadge({ className, label = 'AI' }: { className?: string; label?: string }) {
  return (
    <Badge tone="ai" className={className}>
      <Bot aria-hidden />
      {label}
    </Badge>
  );
}

/* ------------------------------------------------------------ Agent state */
export const agentStateMeta: Record<AgentState, { label: string; dot: string; routable: boolean }> = {
  available: { label: 'Available', dot: 'bg-good', routable: true },
  on_interaction: { label: 'On interaction', dot: 'bg-info', routable: true },
  wrap_up: { label: 'Wrap-up', dot: 'bg-ai', routable: true },
  break: { label: 'Break', dot: 'bg-warn-mark', routable: false },
  lunch: { label: 'Lunch', dot: 'bg-warn-mark', routable: false },
  meeting: { label: 'Meeting', dot: 'bg-faint', routable: false },
  training: { label: 'Training', dot: 'bg-faint', routable: false },
  coaching: { label: 'Coaching', dot: 'bg-faint', routable: false },
  admin: { label: 'Admin', dot: 'bg-faint', routable: false },
  offline: { label: 'Offline', dot: 'bg-border-strong', routable: false },
  offline_forced: { label: 'Offline (forced)', dot: 'bg-critical', routable: false },
};

export function AgentStateDot({ state, className }: { state: AgentState; className?: string }) {
  const m = agentStateMeta[state];
  return (
    <span
      className={cn('inline-block size-2.5 shrink-0 rounded-full ring-2 ring-surface', m.dot, !m.routable && state !== 'offline' && 'rounded-[3px]', className)}
      aria-hidden
    />
  );
}

export function AgentStateBadge({ state, since, reason }: { state: AgentState; since?: number; reason?: string }) {
  const now = useNow();
  const m = agentStateMeta[state];
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-fg">
      <AgentStateDot state={state} />
      <span className="font-medium">{m.label}</span>
      {reason && <span className="text-muted">· {reason}</span>}
      {since && <span className="tabular text-faint">{formatDuration(now - since)}</span>}
    </span>
  );
}

/* --------------------------------------------------------------- Occupancy */
/** Target 78%; amber 78–85%; a non-disableable alarm at ≥ 85% (Part VIII §8.9.3). */
export function occupancyBand(v: number) {
  if (v >= 0.85) return { band: 'alarm' as const, label: 'Above 85% — alarm', cls: 'text-critical', bar: 'bg-critical' };
  if (v > 0.78) return { band: 'elevated' as const, label: 'Elevated', cls: 'text-warn', bar: 'bg-warn-mark' };
  if (v < 0.7) return { band: 'under' as const, label: 'Under-utilised', cls: 'text-muted', bar: 'bg-faint' };
  return { band: 'target' as const, label: 'On target', cls: 'text-good', bar: 'bg-good' };
}

export function OccupancyMeter({ value, width = 64, showLabel = true }: { value: number; width?: number; showLabel?: boolean }) {
  const b = occupancyBand(value);
  return (
    <span className="inline-flex items-center gap-1.5" title={`Occupancy ${Math.round(value * 100)}% — ${b.label}. Target 78%, alarm 85%.`}>
      <span className="relative h-1.5 overflow-hidden rounded-full bg-surface-3" style={{ width }}>
        <span className={cn('absolute inset-y-0 left-0 rounded-full', b.bar)} style={{ width: `${Math.min(100, value * 100)}%` }} />
        <span className="absolute inset-y-[-2px] w-px bg-fg/50" style={{ left: '78%' }} aria-hidden />
        <span className="absolute inset-y-[-2px] w-px bg-critical" style={{ left: '85%' }} aria-hidden />
      </span>
      {showLabel && (
        <span className={cn('inline-flex items-center gap-0.5 text-xs font-medium tabular', b.cls)}>
          {b.band === 'alarm' && <AlertOctagon className="size-3" aria-hidden />}
          {Math.round(value * 100)}%
        </span>
      )}
    </span>
  );
}

/* -------------------------------------------------------- Ticket status etc */
export const ticketStatusMeta: Record<TicketStatus, { label: string; tone: 'neutral' | 'primary' | 'info' | 'warn' | 'good' | 'critical' | 'serious' | 'outline' }> = {
  new: { label: 'New', tone: 'info' },
  open: { label: 'Open', tone: 'info' },
  assigned: { label: 'Assigned', tone: 'primary' },
  in_progress: { label: 'In progress', tone: 'primary' },
  pending_customer: { label: 'Pending customer', tone: 'warn' },
  pending_internal: { label: 'Pending internal', tone: 'warn' },
  pending_third_party: { label: 'Pending third party', tone: 'warn' },
  escalated: { label: 'Escalated', tone: 'serious' },
  resolved: { label: 'Resolved', tone: 'good' },
  closed: { label: 'Closed', tone: 'neutral' },
  reopened: { label: 'Reopened', tone: 'critical' },
  cancelled: { label: 'Cancelled', tone: 'outline' },
};

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  const m = ticketStatusMeta[status];
  return (
    <Badge tone={m.tone}>
      <CircleDashed aria-hidden className={cn(status === 'resolved' || status === 'closed' ? 'hidden' : '')} />
      {m.label}
    </Badge>
  );
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  const m = { low: ['Low', 'outline'], normal: ['Normal', 'neutral'], high: ['High', 'serious'], urgent: ['Urgent', 'critical'] } as const;
  const [label, tone] = m[priority];
  return (
    <Badge tone={tone}>
      <span aria-hidden className="tracking-[-2px]">{priority === 'urgent' ? '▲▲' : priority === 'high' ? '▲' : priority === 'normal' ? '■' : '▽'}</span>
      {label}
    </Badge>
  );
}

export function OrgBadge({ name, color, className }: { name: string; color: string; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs font-medium text-fg', className)}>
      <span className="size-2 shrink-0 rounded-sm" style={{ background: color }} aria-hidden />
      {name}
    </span>
  );
}
