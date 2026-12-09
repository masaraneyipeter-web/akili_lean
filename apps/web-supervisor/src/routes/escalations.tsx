import { escalations, type EscalationItem, type EscalationKind } from '@akili/testing';
import { Badge, Button, buttonVariants, Card, ChannelIcon, cn, Empty, formatSpan, PageHeader, SlaTimer, Table, Td, Th, toast, Tr, useNow } from '@akili/ui';
import { Link } from '@tanstack/react-router';
import { ArrowRightLeft, Check, Clock, Eye, Megaphone, History, ShieldAlert, Siren, UserPlus, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { OrgTag, PageSkeleton, riskLevel } from '../components/common';
import { SUPERVISOR } from '../lib/constants';
import { useSeed } from '../lib/query';
import { useEscalationState } from '../store/approvals';
import { useOrgIds } from '../store/org';

const kindMeta: Record<EscalationKind, { label: string; Icon: typeof Siren }> = {
  escalated: { label: 'Escalated to me', Icon: Siren },
  compliance: { label: 'Compliance', Icon: ShieldAlert },
  failed_handover: { label: 'Failed handover', Icon: ArrowRightLeft },
  sla: { label: 'SLA breach / risk', Icon: Clock },
  repeat_contact: { label: 'Repeat contact', Icon: History },
  complaint: { label: 'Complaint', Icon: Megaphone },
};

function Risk({ score }: { score: number }) {
  const r = riskLevel(score);
  return (
    <div className="w-24">
      <div className="flex items-center justify-between gap-1">
        <Badge tone={r.tone}>
          <r.Icon aria-hidden />
          {r.label}
        </Badge>
        <span className="text-xs font-semibold tabular text-fg">{score}</span>
      </div>
      <div className="mt-1 h-1 rounded-full bg-surface-3" aria-hidden>
        <div className={cn('h-full rounded-full', r.bar)} style={{ width: `${score}%` }} />
      </div>
    </div>
  );
}

export function EscalationsPage() {
  const seed = useSeed('escalations', escalations);
  const now = useNow();
  const orgIds = useOrgIds();
  const { acknowledged, owners, acknowledge, unacknowledge, assign } = useEscalationState();
  const [kind, setKind] = useState<'all' | EscalationKind>('all');
  const [showAck, setShowAck] = useState(false);

  const scoped = escalations.filter((e) => orgIds.includes(e.orgId));
  const count = (k: EscalationKind) => scoped.filter((e) => e.kind === k && !acknowledged[e.id]).length;
  const open = scoped.filter((e) => !acknowledged[e.id]);
  const rows = scoped
    .filter((e) => kind === 'all' || e.kind === kind)
    .filter((e) => showAck || !acknowledged[e.id])
    .sort((a, b) => Number(!!acknowledged[a.id]) - Number(!!acknowledged[b.id]) || b.risk - a.risk);

  const ownerOf = (e: EscalationItem) => owners[e.id] ?? e.owner;

  return (
    <div className="p-6">
      <PageHeader
        title="Escalations"
        description="Escalated interactions, compliance flags, failed handovers, SLA breaches, repeat contacts and complaints — ranked by risk"
        actions={
          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
            <input type="checkbox" checked={showAck} onChange={(e) => setShowAck(e.target.checked)} className="accent-[var(--primary)]" />
            Show acknowledged
          </label>
        }
      />
      {seed.isPending ? (
        <PageSkeleton tiles={6} />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3 xl:grid-cols-6">
            {(Object.keys(kindMeta) as EscalationKind[]).map((k) => {
              const M = kindMeta[k];
              const n = count(k);
              return (
                <button
                  key={k}
                  onClick={() => setKind(kind === k ? 'all' : k)}
                  aria-pressed={kind === k}
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-card border bg-surface px-3.5 py-3 text-left shadow-card transition-colors hover:border-border-strong',
                    kind === k ? 'border-primary ring-1 ring-primary' : 'border-border',
                  )}
                >
                  <span className={cn('inline-flex size-8 shrink-0 items-center justify-center rounded-md', n ? 'bg-serious-soft text-serious' : 'bg-surface-2 text-faint')}>
                    <M.Icon className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xl font-semibold leading-tight tabular text-fg">{n}</span>
                    <span className="block truncate text-xs text-muted">{M.label}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-xs text-muted">
            <span>
              {kind === 'all' ? `All open escalations · ${open.length}` : `${kindMeta[kind].label} · ${rows.length}`} · ranked by risk score (impact × urgency × customer signals)
            </span>
            {kind !== 'all' && (
              <Button size="xs" variant="ghost" onClick={() => setKind('all')}>
                Clear filter
              </Button>
            )}
          </div>

          <Card className="overflow-hidden">
            {rows.length ? (
              <Table>
                <thead>
                  <tr>
                    <Th>Risk</Th>
                    <Th>Issue</Th>
                    <Th>Customer</Th>
                    <Th>Age · SLA</Th>
                    <Th>Owner</Th>
                    <Th className="text-right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((e) => {
                    const M = kindMeta[e.kind];
                    const ack = !!acknowledged[e.id];
                    const owner = ownerOf(e);
                    return (
                      <Tr key={e.id} className={cn(ack && 'opacity-60')}>
                        <Td className="py-3 align-top">
                          <Risk score={e.risk} />
                        </Td>
                        <Td className="max-w-[26rem] py-3 align-top">
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
                            <M.Icon className="size-3.5" aria-hidden />
                            {M.label}
                            {ack && (
                              <Badge tone="good" className="ml-1">
                                <Check aria-hidden />
                                Acknowledged
                              </Badge>
                            )}
                          </div>
                          <div className="mt-0.5 font-medium text-fg">{e.title}</div>
                          <p className="mt-0.5 line-clamp-2 text-xs text-muted">{e.detail}</p>
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {e.signals.map((s) => (
                              <Badge key={s} tone="outline">
                                {s}
                              </Badge>
                            ))}
                          </div>
                        </Td>
                        <Td className="py-3 align-top">
                          <div className="flex items-center gap-1.5">
                            <ChannelIcon channel={e.channel} />
                            <span className="font-medium text-fg">{e.customer}</span>
                          </div>
                          <OrgTag orgId={e.orgId} short className="mt-0.5" />
                          <div className="text-[11px] text-faint">
                            {e.queue}
                            {e.ticket && ` · #${e.ticket}`}
                          </div>
                        </Td>
                        <Td className="py-3 align-top">
                          <div className="text-xs tabular text-fg">{formatSpan(now - e.since)}</div>
                          {e.clock && <SlaTimer clock={e.clock} className="mt-1" />}
                        </Td>
                        <Td className="py-3 align-top text-xs">{owner ? <span className="text-fg">{owner}</span> : <span className="font-medium text-warn">Unassigned</span>}</Td>
                        <Td className="py-3 align-top">
                          <div className="flex justify-end gap-1">
                            {e.conversationId && (
                              <Link to="/live" search={{ id: e.conversationId }} aria-label={`Monitor ${e.customer}`} className={buttonVariants({ size: 'xs', variant: 'ghost' })}>
                                <Eye aria-hidden />
                                Monitor
                              </Link>
                            )}
                            {owner !== SUPERVISOR.name && !ack && (
                              <Button
                                size="xs"
                                variant="ghost"
                                onClick={() => {
                                  const prev = owners[e.id];
                                  assign(e.id, SUPERVISOR.name);
                                  toast(`Assigned to you · ${e.title}`, { tone: 'good', undo: () => assign(e.id, prev) });
                                }}
                              >
                                <UserPlus aria-hidden />
                                Take
                              </Button>
                            )}
                            {ack ? (
                              <Button size="xs" variant="ghost" onClick={() => unacknowledge(e.id)}>
                                <Undo2 aria-hidden />
                                Reopen
                              </Button>
                            ) : (
                              <Button
                                size="xs"
                                variant="secondary"
                                onClick={() => {
                                  acknowledge(e.id);
                                  toast('Acknowledged', { tone: 'good', body: e.title, undo: () => unacknowledge(e.id) });
                                }}
                              >
                                <Check aria-hidden />
                                Acknowledge
                              </Button>
                            )}
                          </div>
                        </Td>
                      </Tr>
                    );
                  })}
                </tbody>
              </Table>
            ) : (
              <Empty icon={<Siren />} title="No open escalations">
                Nothing in this category for the selected organisations.
              </Empty>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
