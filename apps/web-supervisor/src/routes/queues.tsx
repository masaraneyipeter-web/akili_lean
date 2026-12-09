import { langByCode, languages, queueLive, T0 } from '@akili/testing';

const langFor = (code: string) => langByCode(code) ?? languages.find((l) => l.code.startsWith(code)) ?? languages[0];
import {
  AgentStateBadge,
  Badge,
  Card,
  CardHeader,
  ChannelIcon,
  ChartFrame,
  cn,
  BarList,
  Empty,
  OccupancyMeter,
  PageHeader,
  Table,
  Td,
  Th,
  TierPill,
  Tr,
} from '@akili/ui';
import { LIVE } from '@akili/client';
import { clock24, formatDuration, formatSpan, NA, pct } from '../lib/format';
import { Link, useSearch } from '@tanstack/react-router';
import { ArrowRight, CheckCircle2, Clock, Inbox } from 'lucide-react';
import { Fact, OrgTag, PageSkeleton, StatusText } from '../components/common';
import { QueueChannel } from '../components/overview';
import { isMessaging, longestWaitSec, queueSlaTone, waitBuckets, waitTone, type Tone } from '../lib/derive';
import { useScoped } from '../lib/hooks';
import { useSeed } from '../lib/query';
import type { LiveAgent, LiveQueue } from '../store/live';
import { useNow } from '@akili/ui';

function slaRisk(q: LiveQueue, now: number) {
  const lw = longestWaitSec(q, now);
  const drivers: string[] = [];
  if (Number.isFinite(q.slaPct) && q.slaPct < q.slaTarget) drivers.push(`Service level ${pct(q.slaPct)} is below the ${pct(q.slaTarget)} target`);
  if (q.agentsAvailable === 0 && q.waiting > 0) drivers.push('No agents available while customers are waiting');
  if (isMessaging(q) && lw > q.slaThresholdSec) drivers.push(`Oldest customer has waited ${formatDuration(lw * 1000)} — past the ${q.slaThresholdSec} s threshold`);
  if (q.waiting > q.agentsStaffed) drivers.push(`${q.waiting} waiting for ${q.agentsStaffed} staffed agents`);
  const penalty = (isMessaging(q) ? q.waiting * 0.012 : q.waiting * 0.004) * (q.agentsAvailable === 0 ? 1.8 : 1);
  const projected = Math.max(0, Math.min(0.99, q.slaPct - penalty + q.agentsAvailable * 0.01));
  const level: Tone = projected < q.slaTarget - 0.05 ? 'critical' : projected < q.slaTarget ? 'warn' : 'good';
  return { projected, level, drivers };
}

function QueueListItem({ q, active, now }: { q: LiveQueue; active: boolean; now: number }) {
  const lw = longestWaitSec(q, now);
  return (
    <Link
      to="/queues"
      search={{ q: q.id }}
      aria-current={active ? 'true' : undefined}
      className={cn(
        'block rounded-card border bg-surface px-3.5 py-3 shadow-card transition-colors hover:border-border-strong',
        active ? 'border-primary ring-1 ring-primary' : 'border-border',
      )}
    >
      <div className="flex items-center gap-2">
        <QueueChannel channel={q.channel} />
        <span className="truncate text-sm font-medium text-fg">{q.name}</span>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
        <div>
          <div className="text-faint">Waiting</div>
          <div className="text-base font-semibold tabular text-fg">{q.waiting}</div>
        </div>
        <div>
          <div className="text-faint">Longest</div>
          <div className="pt-0.5 tabular">
            {q.waiting === 0 ? (
              <span className="text-faint">—</span>
            ) : isMessaging(q) ? (
              <StatusText tone={waitTone(lw)}>{formatDuration(lw * 1000)}</StatusText>
            ) : (
              <span className="font-medium text-muted">{formatSpan(lw * 1000)}</span>
            )}
          </div>
        </div>
        <div>
          <div className="text-faint">Service level</div>
          <div className="pt-0.5 tabular">
            {Number.isFinite(q.slaPct) ? <StatusText tone={queueSlaTone(q)}>{pct(q.slaPct)}</StatusText> : <span className="text-faint">{NA}</span>}
          </div>
        </div>
      </div>
    </Link>
  );
}

function QueueDetail({ q, agents, now }: { q: LiveQueue; agents: LiveAgent[]; now: number }) {
  const lw = longestWaitSec(q, now);
  const risk = slaRisk(q, now);
  const dist = waitBuckets(q, now);
  const serving = agents.filter((a) => a.orgIds.includes(q.organizationId) && a.state !== 'offline');
  const overflowed = q.overflow.reduce((a, o) => a + o.count, 0);
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-fg">{q.name}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
              <OrgTag orgId={q.organizationId} />
              <QueueChannel channel={q.channel} withLabel />
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3.5" aria-hidden />
                {q.hours}
              </span>
              {!LIVE && (
                <Badge tone="good">
                  <CheckCircle2 aria-hidden />
                  Open now
                </Badge>
              )}
            </div>
          </div>
          <div className="text-right text-xs text-muted">
            <div>
              SLA policy: <span className="font-medium text-fg">{pct(q.slaTarget)} within {q.slaThresholdSec >= 3600 ? formatSpan(q.slaThresholdSec * 1000) : `${q.slaThresholdSec} s`}</span>
            </div>
            <div className="mt-0.5">
              Overflow:{' '}
              {q.overflowTo ? (
                <span className="font-medium text-fg">
                  {q.overflowTo} after {isMessaging(q) ? '120 s' : '4 h'}
                </span>
              ) : (
                'none configured'
              )}
            </div>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-4 gap-x-4 gap-y-3 border-t border-border pt-4">
          <Fact label="Waiting">
            <span className="text-xl font-semibold tabular">{q.waiting}</span>
          </Fact>
          <Fact label={isMessaging(q) ? 'Longest wait' : 'Oldest unanswered'}>
            <span className="text-xl font-semibold tabular">{q.waiting ? (isMessaging(q) ? formatDuration(lw * 1000) : formatSpan(lw * 1000)) : '—'}</span>
          </Fact>
          <Fact label="Service level today">
            <span className="inline-flex items-baseline gap-1.5">
              <span className="text-xl font-semibold tabular">{pct(q.slaPct)}</span>
              {Number.isFinite(q.slaPct) ? <StatusText tone={queueSlaTone(q)} className="text-xs" /> : <span className="text-xs text-muted">no answered items yet today</span>}
            </span>
          </Fact>
          <Fact label="ASA">
            <span className="text-xl font-semibold tabular">{isMessaging(q) && (!LIVE || q.handled > 0) ? `${Math.round(q.asaSec)}s` : NA}</span>
          </Fact>
          <Fact label="Agents available / staffed">
            <span className="tabular">
              <span className={cn('font-semibold', q.agentsAvailable === 0 && 'text-critical')}>{q.agentsAvailable}</span> / {q.agentsStaffed}
            </span>
          </Fact>
          <Fact label="Handled · abandoned">
            <span className="tabular">
              {q.handled} · {q.abandoned}
            </span>
          </Fact>
          <Fact label="AI containment">
            <span className="tabular">
              {pct(q.aiContainment)} <span className="text-xs text-muted">· {q.aiActive} AI live now</span>
              {LIVE && <span className="block text-[11px] text-muted">{q.aiContained} of {q.aiEligible} AI-led today</span>}
            </span>
          </Fact>
          <Fact label="Callbacks outstanding">
            <span className="tabular">{Number.isFinite(q.callbacksOutstanding) ? q.callbacksOutstanding : <span className="text-faint" title="Callbacks are not offered in this deployment">{NA}</span>}</span>
          </Fact>
        </dl>
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ChartFrame
          title={isMessaging(q) ? 'Wait distribution now' : 'Backlog age now'}
          subtitle={`${q.waiting} customers waiting, by time in queue`}
          table={{ columns: ['Bucket', 'Customers'], rows: dist.labels.map((l, i) => [l, dist.values[i]]) }}
        >
          <BarList items={dist.labels.map((l, i) => ({ label: l, value: dist.values[i] }))} max={Math.max(3, ...dist.values)} color="var(--series-1)" />
        </ChartFrame>
        <Card>
          <CardHeader title="SLA risk" description={LIVE ? 'What is pushing this queue off target right now' : 'Projection to the end of the current 30-minute interval'} />
          <div className="px-4 pb-4">
            {!LIVE && (<>
            <div className="flex items-end gap-3">
              <span className="text-3xl font-semibold tabular text-fg">{pct(risk.projected)}</span>
              <span className="pb-1 text-sm text-muted">projected vs {pct(q.slaTarget)} target</span>
              <span className="ml-auto pb-1">
                <StatusText tone={risk.level}>{risk.level === 'critical' ? 'High risk' : risk.level === 'warn' ? 'At risk' : 'Low risk'}</StatusText>
              </span>
            </div>
            <div className="relative mt-3 h-2 rounded-full bg-surface-3">
              <div
                className={cn('h-full rounded-full', risk.level === 'critical' ? 'bg-critical' : risk.level === 'warn' ? 'bg-warn-mark' : 'bg-good')}
                style={{ width: `${risk.projected * 100}%` }}
              />
              <div className="absolute -top-1 h-4 w-0.5 bg-fg" style={{ left: `${q.slaTarget * 100}%` }} title="Target" aria-hidden />
            </div>
            </>)}
            {risk.drivers.length ? (
              <ul className="mt-3 space-y-1 text-xs text-fg">
                {risk.drivers.map((d) => (
                  <li key={d} className="flex gap-1.5">
                    <span className="text-faint" aria-hidden>
                      •
                    </span>
                    {d}
                  </li>
                ))}
              </ul>
            ) : (
              <p className={cn('text-xs text-muted', !LIVE && 'mt-3')}>No risk drivers — staffing covers current demand.</p>
            )}
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title="Items at risk" description="Work items most likely to breach, with the reason" />
        {LIVE ? (
          <p className="px-4 pb-4 text-sm text-muted">Not available in this deployment yet: waiting items are not scored for breach risk. The wait distribution above shows each item’s real age.</p>
        ) : q.atRisk.length ? (
          <Table>
            <thead>
              <tr>
                <Th>Customer</Th>
                <Th>Language</Th>
                <Th className="text-right">Waiting</Th>
                <Th className="text-right">Priority</Th>
                <Th>Reason</Th>
              </tr>
            </thead>
            <tbody>
              {q.atRisk.map((it) => {
                const waited = (now - (T0 - it.waitingSec * 1000)) / 1000;
                const lang = langFor(it.language);
                return (
                  <Tr key={it.id}>
                    <Td>
                      <span className="inline-flex items-center gap-2">
                        <ChannelIcon channel={it.channel} />
                        <span className="font-medium text-fg">{it.customer}</span>
                      </span>
                    </Td>
                    <Td>
                      <span className="inline-flex items-center gap-1.5 text-xs text-fg">
                        {lang.name} <TierPill tier={lang.tier_text} />
                      </span>
                    </Td>
                    <Td className="text-right tabular">{it.channel === 'email' ? formatSpan(waited * 1000) : formatDuration(waited * 1000)}</Td>
                    <Td className="text-right tabular">{it.priority}</Td>
                    <Td className="max-w-md text-xs text-muted">{it.reason}</Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        ) : (
          <Empty icon={<CheckCircle2 />} title="Nothing at risk" className="py-6">
            Every waiting item is inside its threshold.
          </Empty>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Overflow activity" description={LIVE ? 'Overflow between queues' : overflowed ? `${overflowed} items overflowed today` : 'No overflow today'} />
          <div className="px-4 pb-4">
            {LIVE ? (
              <p className="text-sm text-muted">Not available in this deployment yet: queues do not overflow to one another.</p>
            ) : q.overflow.length ? (
              <ul className="space-y-2">
                {q.overflow.map((o) => (
                  <li key={o.id} className="flex items-start gap-3 text-sm">
                    <span className="w-12 shrink-0 pt-px text-xs tabular text-muted">{clock24(o.at)}</span>
                    <span className="min-w-0">
                      <span className="inline-flex items-center gap-1 font-medium text-fg">
                        {o.count} item{o.count > 1 ? 's' : ''} <ArrowRight className="size-3.5 text-muted" aria-hidden /> {o.to}
                      </span>
                      <span className="block text-xs text-muted">{o.reason}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">Overflow has not been triggered today.</p>
            )}
          </div>
        </Card>
        <Card>
          <CardHeader title="Routing" description={LIVE ? 'Language this queue serves and the people serving it' : 'Skills and languages this queue requires'} />
          <div className="space-y-3 px-4 pb-4 text-sm">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="w-20 text-xs text-muted">Skills</span>
              {LIVE && !q.skills.length && <span className="text-xs text-faint">Not used for routing yet</span>}
              {q.skills.map((s) => (
                <Badge key={s} tone="outline">
                  {s}
                </Badge>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="w-20 text-xs text-muted">Languages</span>
              {q.languages.map((code) => {
                const l = langFor(code);
                return (
                  <span key={code} className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-px text-[11px] text-fg">
                    {l.name.replace(/ \(.*\)/, '')}
                    <TierPill tier={l.tier_text} />
                  </span>
                );
              })}
            </div>
            <div>
              <div className="mb-1.5 text-xs text-muted">Agents serving {q.name.split(' · ')[0]} now</div>
              <ul className="grid grid-cols-1 gap-1">
                {serving.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2 rounded-md bg-surface-2 px-2 py-1">
                    <span className="truncate text-xs font-medium text-fg">{a.name}</span>
                    <span className="flex items-center gap-2">
                      <AgentStateBadge state={a.state} />
                      <OccupancyMeter value={a.occupancy} width={28} />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

export function QueuesPage() {
  const seed = useSeed('queues', queueLive);
  const now = useNow();
  const { q: selectedId } = useSearch({ from: '/queues' });
  const { queues, agents } = useScoped();
  const sorted = [...queues].sort((a, b) => slaRisk(b, now).drivers.length - slaRisk(a, now).drivers.length);
  const selected = queues.find((q) => q.id === selectedId) ?? sorted[0];

  return (
    <div className="p-6">
      <PageHeader title="Queues" description="Depth, wait distribution, SLA risk and the items behind it — riskiest queue first" />
      {seed.isPending ? (
        <PageSkeleton tiles={3} />
      ) : (
        <div className="grid grid-cols-[18rem_minmax(0,1fr)] gap-4">
          <nav aria-label="Queues" className="space-y-2">
            {sorted.map((q) => (
              <QueueListItem key={q.id} q={q} active={q.id === selected?.id} now={now} />
            ))}
          </nav>
          {selected ? (
            <QueueDetail q={selected} agents={agents} now={now} />
          ) : (
            <Empty icon={<Inbox />} title="No queues in this scope" />
          )}
        </div>
      )}
    </div>
  );
}
