import type { StatusDef, TimerEffect } from '@akili/testing';
import { Badge, Card, CardBody, CardHeader, Input, Table, Td, Th, Tr, Tooltip, cn } from '@akili/ui';
import { CircleSlash, ListChecks, Lock, Pause, Play, RotateCcw, ShieldCheck, Square } from 'lucide-react';
import type { ReactNode } from 'react';
import { LockNote } from '../components/bits';
import { NumberInput, Section } from '../components/form';
import { Page } from '../components/page';
import { VersionBar, useVersioned } from '../components/versioning';

const effect: Record<TimerEffect, { label: string; icon: ReactNode; cls: string; hint: string }> = {
  run: { label: 'Runs', icon: <Play aria-hidden />, cls: 'text-good', hint: 'The clock keeps counting.' },
  paused: { label: 'Paused', icon: <Pause aria-hidden />, cls: 'text-warn', hint: 'The clock stops counting and resumes when the ticket leaves this status.' },
  stop: { label: 'Stops', icon: <Square aria-hidden />, cls: 'text-muted', hint: 'The clock is finalised. Attainment is recorded.' },
  restart: { label: 'Restarts', icon: <RotateCcw aria-hidden />, cls: 'text-info', hint: 'A fresh target starts from the reopen time.' },
  run_if_no_fr: { label: 'Runs*', icon: <Play aria-hidden />, cls: 'text-good', hint: 'Keeps running only if no first response has been sent yet — waiting on others never hides a missing first reply.' },
  new_nr: { label: 'New NR', icon: <RotateCcw aria-hidden />, cls: 'text-info', hint: 'First response is already met; a new next-response clock starts.' },
  '—': { label: 'n/a', icon: <CircleSlash aria-hidden />, cls: 'text-faint', hint: 'Not applicable in this status.' },
};

function Effect({ e }: { e: TimerEffect }) {
  const m = effect[e];
  return (
    <Tooltip content={m.hint}>
      <span tabIndex={0} className={cn('inline-flex items-center gap-1 rounded text-[12px] font-medium focus-visible:outline-2 focus-visible:outline-primary [&_svg]:size-3', m.cls)}>
        {m.icon}
        {m.label}
      </span>
    </Tooltip>
  );
}

const semanticTone: Record<StatusDef['semantic'], 'info' | 'primary' | 'warn' | 'good' | 'neutral' | 'serious' | 'outline'> = {
  intake: 'info',
  queued: 'info',
  owned: 'primary',
  active: 'primary',
  pending_customer: 'warn',
  pending_internal: 'warn',
  pending_external: 'warn',
  escalated: 'serious',
  resolved: 'good',
  closed: 'neutral',
  cancelled: 'neutral',
  absorbed: 'outline',
};

/** Simulated current backlog per status across the tenant. */
const backlog: Record<string, number> = { new: 38, open: 214, assigned: 96, in_progress: 141, pending_customer: 322, pending_internal: 57, pending_third_party: 84, escalated: 19, resolved: 1240, closed: 18402, reopened: 27, cancelled: 311 };

const INVARIANTS = [
  'A ticket can never be resolved with an SLA clock still running.',
  'Pending statuses require a reason, shown to the customer where appropriate.',
  'A pending status never pauses the first-response clock once the customer is waiting for a first reply.',
  'Regulated SLA policies never pause on third-party waits.',
  'Reopening inside the reopen window restores the same ticket; after it, a new linked ticket is created.',
  'AI may set Pending customer (Tier 2) and Resolved (bounded by the resolution confidence threshold) — never Closed or Cancelled.',
];

export function StatusesPage() {
  const { form, patch, dirty, reset } = useVersioned('lifecycles', 'lc_support');
  if (!form) return null;
  const lc = form;
  const setLabel = (key: string, label: string) => patch({ statuses: lc.statuses.map((s) => (s.key === key ? { ...s, label } : s)) });
  return (
    <Page title="Statuses & lifecycle" description="The ticket lifecycle (Annex A §A.5). Labels can be renamed per tenant; base semantics and SLA timer effects are fixed so reporting and SLA stay trustworthy." wide>
      <VersionBar kind="lifecycles" id={lc.id} form={form} dirty={dirty} onReset={reset} />
      <div className="grid gap-4 2xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <CardHeader title={lc.name} description={lc.description} icon={<ListChecks />} />
          <div className="overflow-x-auto">
            <Table>
              <thead>
                <tr>
                  <Th>Status label</Th>
                  <Th>Base semantic</Th>
                  <Th>Who may set</Th>
                  <Th>
                    <abbr title="First response" className="no-underline">First resp.</abbr>
                  </Th>
                  <Th>
                    <abbr title="Next response" className="no-underline">Next resp.</abbr>
                  </Th>
                  <Th>Resolution</Th>
                  <Th>
                    <abbr title="Customer wait time" className="no-underline">Cust. wait</abbr>
                  </Th>
                  <Th>Counts open</Th>
                  <Th className="text-right">Now</Th>
                </tr>
              </thead>
              <tbody>
                {lc.statuses.map((s) => (
                  <Tr key={s.key} className={cn(s.v1 && 'opacity-60')}>
                    <Td className="min-w-44">
                      <div className="flex items-center gap-1.5">
                        <Input aria-label={`Label for ${s.key}`} value={s.label} onChange={(e) => setLabel(s.key, e.target.value)} disabled={s.v1} className="h-7 w-40 text-[13px]" />
                        {s.v1 && <Badge tone="outline">V1</Badge>}
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] text-faint">{s.key}</div>
                    </Td>
                    <Td>
                      <Badge tone={semanticTone[s.semantic]}>{s.semantic.replace(/_/g, ' ')}</Badge>
                      {s.requiresReason && <div className="mt-0.5 text-[11px] text-muted">Reason required</div>}
                    </Td>
                    <Td className="max-w-44 text-xs text-muted">{s.whoMaySet}</Td>
                    <Td><Effect e={s.fr} /></Td>
                    <Td><Effect e={s.nr} /></Td>
                    <Td><Effect e={s.res} /></Td>
                    <Td><Effect e={s.cwt} /></Td>
                    <Td className="text-xs">
                      {s.countsOpen === 'yes' ? <span className="text-fg">Yes</span> : s.countsOpen === 'no' ? <span className="text-muted">No</span> : <Tooltip content="Reported in its own ‘waiting on customer’ bucket, not in the open backlog."><span tabIndex={0} className="text-fg underline decoration-dotted underline-offset-2">Bucketed</span></Tooltip>}
                    </Td>
                    <Td className="text-right text-[13px] tabular text-fg">{s.v1 ? '—' : (backlog[s.key] ?? 0).toLocaleString()}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-border px-4 py-2.5 text-[11px] text-muted">
            {(['run', 'paused', 'stop', 'restart', 'run_if_no_fr', 'new_nr'] as TimerEffect[]).map((e) => (
              <span key={e} className="inline-flex items-center gap-1.5">
                <Effect e={e} />
                <span>{effect[e].hint.split(' — ')[0]}</span>
              </span>
            ))}
          </div>
        </Card>
        <aside className="space-y-4">
          <Section title="Lifecycle timers" icon={<RotateCcw />} bodyClassName="py-3 space-y-4">
            <div>
              <div className="mb-1 text-[13px] font-medium text-fg">Reopen window</div>
              <NumberInput label="Reopen window" value={lc.reopenWindowDays} onChange={(v) => patch({ reopenWindowDays: v })} min={1} max={90} suffix="days" />
              <p className="mt-1 text-xs text-muted">A customer reply within this window reopens the same ticket and restarts resolution. Also used by the Resolution Ledger: a verified resolution is only billable once the window has elapsed without a reopen.</p>
            </div>
            <div>
              <div className="mb-1 text-[13px] font-medium text-fg">Auto-close resolved tickets after</div>
              <NumberInput label="Auto-close after" value={lc.autoCloseDays} onChange={(v) => patch({ autoCloseDays: v })} min={1} max={30} suffix="days" />
              <p className="mt-1 text-xs text-muted">Resolved → Closed. Regulated complaints are never auto-closed.</p>
            </div>
          </Section>
          <Card>
            <CardHeader title="Invariants" description="Enforced by the platform; not configurable." icon={<ShieldCheck />} />
            <CardBody>
              <ul className="space-y-2">
                {INVARIANTS.map((t) => (
                  <li key={t} className="flex gap-2 text-xs leading-relaxed text-fg">
                    <Lock className="mt-0.5 size-3 shrink-0 text-muted" aria-hidden />
                    {t}
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
          <LockNote title="Custom statuses">
            Adding statuses mapped to a base semantic arrives with V1, together with Merged and Duplicate.
          </LockNote>
        </aside>
      </div>
    </Page>
  );
}
