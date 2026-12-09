import { intraday, type Channel } from '@akili/testing';
import {
  agentStateMeta,
  AgentStateDot,
  Card,
  CardHeader,
  ChannelIcon,
  ChartFrame,
  cn,
  Legend,
  LineChart,
  StackedBar,
  Table,
  Td,
  Th,
  Tr,
} from '@akili/ui';
import { Link } from '@tanstack/react-router';
import { ArrowRight, ArrowRightLeft, ChevronRight, ClipboardCheck, Clock, Gauge, Layers, TrendingDown } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { LIVE } from '@akili/client';
import { formatDuration, formatSpan, pctRound } from '../lib/format';
import { isMessaging, longestWaitSec, queueSlaTone, waitTone, type AttentionItem, type AttentionKind } from '../lib/derive';
import type { LiveAgent, LiveQueue } from '../store/live';
import { StatusText } from './common';

export function QueueChannel({ channel, withLabel }: { channel: Channel | 'mixed'; withLabel?: boolean }) {
  if (channel === 'mixed')
    return (
      <span className="inline-flex items-center gap-1 text-muted" title="Mixed: web chat, WhatsApp and email">
        <Layers className="size-3.5 shrink-0" aria-hidden />
        {withLabel ? <span className="text-xs">Mixed</span> : <span className="sr-only">Mixed channels</span>}
      </span>
    );
  return <ChannelIcon channel={channel} withLabel={withLabel} />;
}

/* ------------------------------------------------------------ queue table */
export function QueueTable({ queues, now, large }: { queues: LiveQueue[]; now: number; large?: boolean }) {
  const cell = large ? 'h-[46px] text-lg' : 'h-11';
  const th = large ? 'text-xs h-9' : 'px-2.5';
  return (
    <Table>
      <thead>
        <tr>
          <Th className={th}>Queue</Th>
          <Th className={cn('text-right', th)}>Waiting</Th>
          <Th className={cn('text-right', th)}>Longest</Th>
          <Th className={th}>SLA today</Th>
          <Th className={cn('text-right', th)} title="Agents available / staffed">Agents</Th>
          <Th className={cn('text-right', th)}>AI cont.</Th>
          {!large && <Th className={cn('hidden 2xl:table-cell', th)}>Overflow</Th>}
        </tr>
      </thead>
      <tbody>
        {queues.map((q) => {
          const lw = longestWaitSec(q, now);
          const msg = isMessaging(q);
          const overflowed = q.overflow.reduce((a, o) => a + o.count, 0);
          return (
            <Tr key={q.id}>
              <Td className={cell}>
                <div className="flex min-w-0 items-center gap-2.5">
                  <QueueChannel channel={q.channel} />
                  <div className="min-w-0">
                    {large ? (
                      <div className="truncate font-medium text-fg">{q.name}</div>
                    ) : (
                      <Link to="/queues" search={{ q: q.id }} className="block truncate font-medium text-fg hover:text-primary hover:underline">
                        {q.name}
                      </Link>
                    )}
                  </div>
                </div>
              </Td>
              <Td className={cn(cell, 'text-right font-semibold tabular')}>{q.waiting}</Td>
              <Td className={cn(cell, 'text-right tabular')}>
                {q.waiting === 0 ? (
                  <span className="text-faint">—</span>
                ) : msg ? (
                  <StatusText tone={waitTone(lw)} className="justify-end">
                    {formatDuration(lw * 1000)}
                  </StatusText>
                ) : (
                  <span className="text-muted" title="Email: oldest unanswered">
                    {formatSpan(lw * 1000)}
                  </span>
                )}
              </Td>
              <Td className={cell}>
                <span className="inline-flex items-baseline gap-1 whitespace-nowrap tabular">
                  {Number.isFinite(q.slaPct) ? <StatusText tone={queueSlaTone(q)}>{pctRound(q.slaPct)}</StatusText> : <span className="text-faint" title="No answered or abandoned items yet today">—</span>}
                  <span className={cn('text-faint', large ? 'text-sm' : 'text-xs')}>/ {Math.round(q.slaTarget * 100)}%</span>
                </span>
              </Td>
              <Td className={cn(cell, 'text-right tabular')}>
                <span className={cn(q.agentsAvailable === 0 ? 'font-semibold text-critical' : 'text-fg')}>{q.agentsAvailable}</span>
                <span className="text-faint"> / {q.agentsStaffed}</span>
              </Td>
              <Td className={cn(cell, 'text-right tabular')}>
                <span className="inline-flex items-center justify-end gap-2">
                  <span className="hidden h-1.5 w-12 overflow-hidden rounded-full bg-surface-3 2xl:inline-block" aria-hidden>
                    <span className="block h-full rounded-full bg-ai" style={{ width: `${(q.aiContainment || 0) * 100}%` }} />
                  </span>
                  {pctRound(q.aiContainment)}
                </span>
              </Td>
              {!large && (
                <Td className={cn(cell, 'hidden text-xs text-muted 2xl:table-cell')}>
                  {q.overflowTo ? (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap" title={`Overflow target: ${q.overflowTo}`}>
                      <ArrowRight className="size-3" aria-hidden />
                      {q.overflowTo.replace(/^.* · /, '')}
                      {overflowed > 0 && <span className="text-faint">· {overflowed} today</span>}
                    </span>
                  ) : (
                    <span className="text-faint">—</span>
                  )}
                </Td>
              )}
            </Tr>
          );
        })}
      </tbody>
    </Table>
  );
}

/* --------------------------------------------------------- attention list */
const kindIcon: Record<AttentionKind, typeof Clock> = {
  sla: Clock,
  sentiment: TrendingDown,
  occupancy: Gauge,
  handover: ArrowRightLeft,
  approval: ClipboardCheck,
};
const kindLabel: Record<AttentionKind, string> = {
  sla: 'SLA risk',
  sentiment: 'Sentiment',
  occupancy: 'Occupancy',
  handover: 'Handover',
  approval: 'Approvals',
};

function AttentionLink({ item, className, children }: { item: AttentionItem; className: string; children: ReactNode }) {
  switch (item.to) {
    case '/queues':
      return <Link to="/queues" search={{ q: item.search?.q }} className={className}>{children}</Link>;
    case '/live':
      return <Link to="/live" search={{ id: item.search?.id }} className={className}>{children}</Link>;
    case '/agents':
      return <Link to="/agents" search={{ agent: item.search?.agent }} className={className}>{children}</Link>;
    default:
      return <Link to={item.to} className={className}>{children}</Link>;
  }
}

export function AttentionList({ items, limit = 7, large }: { items: AttentionItem[]; limit?: number; large?: boolean }) {
  if (!items.length) return <p className="px-4 pb-4 text-sm text-muted">Nothing needs attention right now.</p>;
  return (
    <ul className="divide-y divide-border">
      {items.slice(0, limit).map((it) => {
        const Icon = kindIcon[it.kind];
        const body = (
          <>
            <span
              className={cn(
                'mt-0.5 inline-flex shrink-0 items-center justify-center rounded-md',
                large ? 'size-9' : 'size-7',
                it.tone === 'critical' ? 'bg-critical-soft text-critical' : 'bg-warn-soft text-warn',
              )}
            >
              <Icon className={large ? 'size-5' : 'size-4'} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className={cn('block truncate font-medium text-fg', large ? 'text-lg' : 'text-[13px]')}>{it.title}</span>
              <span className={cn('block truncate text-muted', large ? 'text-sm' : 'text-xs')}>
                <span className={cn('font-medium', it.tone === 'critical' ? 'text-critical' : 'text-warn')}>
                  {it.tone === 'critical' ? 'Critical' : 'Warning'} · {kindLabel[it.kind]}
                </span>{' '}
                · {it.detail}
              </span>
            </span>
            {!large && <ChevronRight className="mt-1.5 size-4 shrink-0 text-faint group-hover:text-fg" aria-hidden />}
          </>
        );
        return (
          <li key={it.id}>
            {large ? (
              <div className="flex items-start gap-3 px-4 py-3">{body}</div>
            ) : (
              <AttentionLink item={it} className="group flex items-start gap-3 px-4 py-2.5 hover:bg-surface-2/60">
                {body}
              </AttentionLink>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/* ---------------------------------------------------------- intraday chart */
export function IntradayChart({ orgIds, className }: { orgIds: readonly string[]; className?: string }) {
  if (LIVE)
    return (
      <Card className={className}>
        <CardHeader title="Today by half hour" description="Offered vs handled, and resolved by AI" />
        <p className="px-4 pb-6 text-sm text-muted">Not available in this deployment yet: the platform reports daily totals, not half-hour intervals. See Reports for today’s figures.</p>
      </Card>
    );
  return <IntradayLines orgIds={orgIds} className={className} />;
}

function IntradayLines({ orgIds, className }: { orgIds: readonly string[]; className?: string }) {
  const data = useMemo(() => intraday(orgIds), [orgIds]);
  const series = [
    { key: 'offered', label: 'Offered', color: 'var(--series-1)', values: data.offered },
    { key: 'handled', label: 'Handled', color: 'var(--series-3)', values: data.handled },
    { key: 'ai', label: 'Resolved by AI', color: 'var(--series-7)', values: data.aiResolved },
  ];
  return (
    <ChartFrame
      className={className}
      title="Today by half hour"
      subtitle="Offered vs handled, and resolved by AI without a person · completed intervals"
      legend={<Legend series={series} />}
      table={{
        columns: ['Interval', 'Offered', 'Handled', 'Resolved by AI'],
        rows: data.labels.map((l, i) => [l, data.offered[i], data.handled[i], data.aiResolved[i]]),
      }}
    >
      <LineChart labels={data.labels} series={series} height={196} />
    </ChartFrame>
  );
}

/* ------------------------------------------------------------ agent snapshot */
const GROUPS = [
  { key: 'available', label: 'Available', states: ['available'], color: 'var(--good)' },
  { key: 'on_interaction', label: 'On interaction', states: ['on_interaction'], color: 'var(--info)' },
  { key: 'wrap_up', label: 'Wrap-up', states: ['wrap_up'], color: 'var(--ai)' },
  { key: 'break', label: 'Away (break, meeting, training)', states: ['break', 'lunch', 'meeting', 'training', 'coaching', 'admin'], color: 'var(--warn-mark)' },
  { key: 'offline', label: 'Offline', states: ['offline', 'offline_forced'], color: 'var(--border-strong)' },
] as const;

export function AgentSnapshot({ agents }: { agents: LiveAgent[] }) {
  const counts = GROUPS.map((g) => ({ ...g, n: agents.filter((a) => (g.states as readonly string[]).includes(a.state)).length }));
  const routable = agents.filter((a) => ['available', 'on_interaction', 'wrap_up'].includes(a.state));
  const bands = [
    { label: 'Alarm', range: '≥ 85%', n: routable.filter((a) => a.occupancy >= 0.85).length, cls: 'text-critical' },
    { label: 'Elevated', range: '78–85%', n: routable.filter((a) => a.occupancy > 0.78 && a.occupancy < 0.85).length, cls: 'text-warn' },
    { label: 'On target', range: '70–78%', n: routable.filter((a) => a.occupancy >= 0.7 && a.occupancy <= 0.78).length, cls: 'text-good' },
    { label: 'Under', range: '< 70%', n: routable.filter((a) => a.occupancy < 0.7).length, cls: 'text-muted' },
  ];
  return (
    <Card className="flex flex-col">
      <CardHeader
        title="Agents now"
        description={`${agents.length} on the roster for this scope`}
        actions={
          <Link to="/agents" className="text-xs font-medium text-primary hover:underline">
            Agent monitor
          </Link>
        }
      />
      <div className="space-y-4 px-4 pb-4">
        <StackedBar parts={counts.map((c) => ({ label: c.label, value: c.n, color: c.color }))} height={10} />
        <ul className="grid grid-cols-1 gap-1.5 text-xs">
          {counts.map((c) => (
            <li key={c.key} className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-muted">
                <AgentStateDot state={c.states[0]} />
                {c.key === 'break' ? c.label : agentStateMeta[c.states[0]].label}
              </span>
              <span className="font-semibold tabular text-fg">{c.n}</span>
            </li>
          ))}
        </ul>
        <div>
          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-faint">Occupancy band · target 78%</div>
          <div className="grid grid-cols-4 gap-1.5">
            {bands.map((b) => (
              <div key={b.label} className="rounded-md border border-border px-2 py-1.5">
                <div className={cn('text-lg font-semibold leading-tight tabular', b.cls)}>{b.n}</div>
                <div className="text-[11px] font-medium leading-tight text-fg">{b.label}</div>
                <div className="text-[10px] leading-tight text-muted">{b.range}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Card>
  );
}

export function formatWaitShort(sec: number) {
  return sec >= 3600 ? formatSpan(sec * 1000) : formatDuration(sec * 1000);
}
