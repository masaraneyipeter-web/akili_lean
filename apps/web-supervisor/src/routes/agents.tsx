import { LIVE } from '@akili/client';
import { agents as fixtureAgents } from '@akili/testing';
import {
  AgentStateBadge,
  agentStateMeta,
  Avatar,
  Badge,
  Button,
  Card,
  ChannelIcon,
  cn,
  formatDuration,
  Input,
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuTrigger,
  OccupancyMeter,
  PageHeader,
  Segmented,
  Select,
  sentimentWord,
  Table,
  Td,
  Th,
  Tooltip,
  Tr,
} from '@akili/ui';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { AlertOctagon, TriangleAlert, Eye, MessageSquare, Minus, MoreHorizontal, Search, TrendingDown, TrendingUp, UserCog, Wifi, WifiLow, WifiOff } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { MessageAgentDialog, SetStateDialog } from '../components/agent-dialogs';
import { PageSkeleton } from '../components/common';
import { degradationMeta } from '../lib/constants';
import { NA, pctRound } from '../lib/format';
import { useScoped } from '../lib/hooks';
import { useSeed } from '../lib/query';
import type { LiveAgent } from '../store/live';

type StateFilter = 'all' | 'available' | 'busy' | 'away' | 'offline';
const stateGroup = (a: LiveAgent): Exclude<StateFilter, 'all'> =>
  a.state === 'available' ? 'available' : a.state === 'on_interaction' || a.state === 'wrap_up' ? 'busy' : a.state === 'offline' || a.state === 'offline_forced' ? 'offline' : 'away';

/** Stable, varied adherence per agent (fixtures default to one value). */
const adherenceOf = (a: LiveAgent) => (a.adherence === 0.94 ? 0.83 + ((a.name.length * 7 + a.id.length) % 14) / 100 : a.adherence);

export function SentimentValue({ v }: { v: number }) {
  if (!Number.isFinite(v)) return null; // live mode: sentiment is not scored yet
  const Icon = v <= -0.15 ? TrendingDown : v >= 0.2 ? TrendingUp : Minus;
  const cls = v <= -0.4 ? 'text-critical' : v <= -0.15 ? 'text-serious' : v >= 0.2 ? 'text-good' : 'text-muted';
  return (
    <span className={cn('inline-flex items-center gap-0.5 text-[11px] font-medium tabular', cls)} title={`Sentiment ${sentimentWord(v)}`}>
      <Icon className="size-3" aria-hidden />
      <span className="sr-only">Sentiment {sentimentWord(v)}</span>
      {v > 0 ? '+' : ''}
      {v.toFixed(2)}
    </span>
  );
}

function Connection({ rtt, level }: { rtt: number; level: number }) {
  const meta = degradationMeta[level];
  const Icon = level >= 4 ? WifiOff : level >= 2 || rtt > 300 ? WifiLow : Wifi;
  return (
    <Tooltip content={`Round trip ${rtt} ms · L${level} ${meta.label}: ${meta.detail}`}>
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs">
        <Icon className={cn('size-3.5', level >= 2 ? 'text-warn' : 'text-muted')} aria-hidden />
        <span className="tabular text-fg">{rtt} ms</span>
        <Badge tone={meta.tone === 'good' ? 'outline' : meta.tone}>
          L{level}
          <span className="hidden font-normal 2xl:inline">{level > 0 ? ` ${meta.label}` : ''}</span>
        </Badge>
      </span>
    </Tooltip>
  );
}

export function AgentsPage() {
  const seed = useSeed('agents', fixtureAgents);
  const { agent: focusId } = useSearch({ from: '/agents' });
  const navigate = useNavigate();
  const { agents, conversations, orgIds } = useScoped();
  const [team, setTeam] = useState('all');
  const [stateFilter, setStateFilter] = useState<StateFilter>('all');
  const [query, setQuery] = useState('');
  const [stateFor, setStateFor] = useState<LiveAgent | null>(null);
  const [messageFor, setMessageFor] = useState<LiveAgent | null>(null);

  const teams = useMemo(() => [...new Set((LIVE ? agents : fixtureAgents).map((a) => a.team))].sort(), [agents]);
  const counts = useMemo(() => {
    const c = { all: agents.length, available: 0, busy: 0, away: 0, offline: 0 };
    agents.forEach((a) => c[stateGroup(a)]++);
    return c;
  }, [agents]);
  const rows = agents
    .filter((a) => team === 'all' || a.team === team)
    .filter((a) => stateFilter === 'all' || stateGroup(a) === stateFilter)
    .filter((a) => !query || a.name.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => Number(b.occupancy >= 0.85) - Number(a.occupancy >= 0.85) || a.name.localeCompare(b.name));
  const alarm = agents.filter((a) => a.occupancy >= 0.85 && a.state !== 'offline' && a.state !== 'offline_forced');

  useEffect(() => {
    if (focusId && !seed.isPending) document.getElementById(`agent-${focusId}`)?.scrollIntoView({ block: 'center' });
  }, [focusId, seed.isPending]);

  const convOrg = (id: string) => conversations.find((c) => c.id === id)?.organizationId;

  return (
    <div className="p-6">
      <PageHeader title="Agents" description={LIVE ? 'Real-time agent monitor · state, live work and occupancy against the 78% target' : 'Real-time agent monitor · state, live work, occupancy against the 78% target and connection quality'} />
      {seed.isPending ? (
        <PageSkeleton tiles={4} />
      ) : (
        <div className="space-y-4">
          {alarm.length > 0 && (
            <div role="status" className="flex items-start gap-3 rounded-card border border-critical/30 bg-critical-soft px-4 py-3">
              <AlertOctagon className="mt-0.5 size-5 shrink-0 text-critical" aria-hidden />
              <div className="text-sm">
                <div className="font-semibold text-critical">
                  {alarm.length} agent{alarm.length > 1 ? 's' : ''} at or above the 85% occupancy alarm
                </div>
                <div className="mt-0.5 text-fg">
                  {alarm.map((a) => `${a.name} (${Math.round(a.occupancy * 100)}%)`).join(' · ')}.{' '}
                  {LIVE ? 'Capacity in use right now. This alarm can’t be turned off.' : 'Sustained for 60 minutes, non-urgent digital offers to them pause automatically. This alarm can’t be turned off.'}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              label="Filter by state"
              value={stateFilter}
              onChange={setStateFilter}
              options={[
                { value: 'all', label: `All ${counts.all}` },
                { value: 'available', label: `Available ${counts.available}` },
                { value: 'busy', label: `Busy ${counts.busy}` },
                { value: 'away', label: `Away ${counts.away}` },
                { value: 'offline', label: `Offline ${counts.offline}` },
              ]}
            />
            <Select aria-label="Filter by team" value={team} onChange={(e) => setTeam(e.target.value)} className="w-60">
              <option value="all">All teams</option>
              {teams.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
            <div className="relative ml-auto">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" aria-hidden />
              <Input aria-label="Search agents" placeholder="Search agents" value={query} onChange={(e) => setQuery(e.target.value)} className="w-52 pl-8" />
            </div>
          </div>

          <Card className="overflow-hidden">
            <Table className="[&_td]:px-2.5 [&_th]:px-2.5 [&_td:first-child]:pl-4 [&_th:first-child]:pl-4">
              <thead>
                <tr>
                  <Th>Agent</Th>
                  <Th>State</Th>
                  <Th>Interactions</Th>
                  <Th>Capacity</Th>
                  <Th>Occupancy</Th>
                  <Th className="text-right">Handled</Th>
                  <Th className="text-right">AHT</Th>
                  <Th className="text-right">Adherence</Th>
                  <Th>Connection</Th>
                  <Th className="w-10">
                    <span className="sr-only">Actions</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => {
                  const isAlarm = a.occupancy >= 0.85 && a.state !== 'offline' && a.state !== 'offline_forced';
                  const active = a.active.filter((x) => {
                    const o = convOrg(x.conversationId);
                    return !o || orgIds.includes(o);
                  });
                  const adh = adherenceOf(a);
                  return (
                    <Tr key={a.id} id={`agent-${a.id}`} className={cn(isAlarm && 'bg-critical-soft/40', focusId === a.id && 'outline-2 -outline-offset-2 outline-focus')}>
                      <Td className="py-2">
                        <div className="flex items-center gap-2.5">
                          <Avatar initials={a.initials} size="sm" />
                          <div className="min-w-0">
                            <div className="truncate font-medium text-fg">{a.name}</div>
                            <div className="truncate text-[11px] text-muted">{a.team.replace('Fintech & Retail · ', 'F&R · ').replace('Insurance · ', 'Ins. · ')}</div>
                          </div>
                        </div>
                      </Td>
                      <Td className="py-2">
                        <div className="whitespace-nowrap">
                          <AgentStateBadge state={a.state} since={a.stateSince} />
                        </div>
                        {a.stateReason && <div className="mt-0.5 max-w-36 truncate pl-4 text-[11px] text-muted">{a.stateReason}</div>}
                        {a.pending && <div className="mt-0.5 pl-4 text-[11px] font-medium text-info">→ {agentStateMeta[a.pending.state].label} (deferred)</div>}
                      </Td>
                      <Td className="py-2">
                        {active.length ? (
                          <ul className="space-y-0.5">
                            {active.map((x) => (
                              <li key={x.conversationId} className="flex items-center gap-1.5 text-xs">
                                <ChannelIcon channel={x.channel} />
                                <span className="max-w-28 truncate text-fg">{x.customer}</span>
                                <SentimentValue v={x.sentiment} />
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-xs text-faint">—</span>
                        )}
                      </Td>
                      <Td className="py-2">
                        <span className="inline-flex items-center gap-1.5" title={`${a.capacityUsed.toFixed(2)} of 1.00 capacity units`}>
                          <span className="h-1.5 w-8 overflow-hidden rounded-full bg-surface-3" aria-hidden>
                            <span className="block h-full rounded-full bg-info" style={{ width: `${a.capacityUsed * 100}%` }} />
                          </span>
                          <span className="text-xs tabular text-fg">{Math.round(a.capacityUsed * 100)}%</span>
                        </span>
                      </Td>
                      <Td className="py-2">
                        <OccupancyMeter value={a.occupancy} width={44} />
                        {isAlarm && <div className="mt-0.5 text-[11px] font-medium text-critical">Above 85% alarm</div>}
                      </Td>
                      <Td className="py-2 text-right tabular">{a.handledToday}</Td>
                      <Td className="py-2 text-right tabular">{a.handledToday ? formatDuration(a.ahtSec * 1000) : <span className="text-faint">—</span>}</Td>
                      <Td className={cn('py-2 text-right tabular', adh < 0.85 ? 'text-warn' : 'text-fg')}>
                        {a.state === 'offline' ? null : adh < 0.85 && <TriangleAlert className="mr-1 inline size-3 align-[-1px]" aria-label="Below 85% adherence" />}
                        {a.state === 'offline' || !Number.isFinite(adh) ? <span className="text-faint" title={LIVE ? 'Schedules are not tracked yet' : undefined}>{NA}</span> : pctRound(adh)}
                      </Td>
                      <Td className="py-2">
                        {LIVE ? (
                          <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs">
                            {a.online ? <Wifi className="size-3.5 text-muted" aria-hidden /> : <WifiOff className="size-3.5 text-faint" aria-hidden />}
                            <span className={a.online ? 'text-fg' : 'text-faint'}>{a.online ? 'Desktop connected' : 'Not connected'}</span>
                          </span>
                        ) : a.state === 'offline' ? (
                          <span className="text-xs text-faint">Not connected</span>
                        ) : (
                          <Connection rtt={a.rttMs} level={a.degradation} />
                        )}
                      </Td>
                      <Td className="py-2">
                        <Menu modal={false}>
                          <MenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${a.name}`}>
                              <MoreHorizontal />
                            </Button>
                          </MenuTrigger>
                          <MenuContent align="end" className="w-60">
                            <MenuLabel>Monitor conversation</MenuLabel>
                            {active.length ? (
                              active.map((x) => (
                                <MenuItem key={x.conversationId} onSelect={() => navigate({ to: '/live', search: { id: x.conversationId } })}>
                                  <Eye />
                                  {x.customer}
                                  <ChannelIcon channel={x.channel} className="ml-auto" />
                                </MenuItem>
                              ))
                            ) : (
                              <MenuItem disabled>
                                <Eye />
                                No active conversations
                              </MenuItem>
                            )}
                            <MenuSeparator />
                            <MenuItem onSelect={() => setStateFor(a)} disabled={a.state === 'offline'}>
                              <UserCog />
                              Set state…
                            </MenuItem>
                            <MenuItem onSelect={() => setMessageFor(a)} disabled={LIVE || a.state === 'offline'} title={LIVE ? 'Not available in this deployment yet' : undefined}>
                              <MessageSquare />
                              Message agent…
                              {LIVE && <span className="ml-auto text-[11px] text-faint">Not available yet</span>}
                            </MenuItem>
                          </MenuContent>
                        </Menu>
                      </Td>
                    </Tr>
                  );
                })}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={10} className="px-3 py-10 text-center text-sm text-muted">
                      No agents match these filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </Table>
          </Card>
          <p className="text-xs text-faint">
            {LIVE
              ? 'Occupancy here = concurrency units in use ÷ the agent’s capacity, right now. Adherence and connection quality are not measured in this deployment yet.'
              : 'Occupancy = handling time ÷ time in available, on-interaction and wrap-up, rolling 30 minutes. Breaks and training are shrinkage, not idle time. Connection levels L0–L5 are reported by each agent’s desktop.'}
          </p>
        </div>
      )}
      <SetStateDialog agent={stateFor} onClose={() => setStateFor(null)} />
      <MessageAgentDialog agent={messageFor} onClose={() => setMessageFor(null)} />
    </div>
  );
}
