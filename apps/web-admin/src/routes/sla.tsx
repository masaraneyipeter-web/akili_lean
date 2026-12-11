import type { Priority, SlaEscalation, SlaPolicy, TicketStatus } from '@akili/testing';
import { Badge, Button, Card, CardBody, CardHeader, Empty, Input, PriorityBadge, Select, Table, Td, Textarea, Th, Tr, cn, ticketStatusMeta } from '@akili/ui';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { AlarmClock, ArrowLeft, BellRing, CalendarRange, CircleCheck, Lock, Pause, Play, Plus, Square, Timer, Trash2 } from 'lucide-react';
import { useId } from 'react';
import { KV, LockNote, OrgTag, fmtMinutes } from '../components/bits';
import { FormRow, Section, Slider, SwitchRow, TextRow, ToggleChip } from '../components/form';
import { Page } from '../components/page';
import { VersionBar, VersionCell, useVersioned } from '../components/versioning';
import { SHOW_UNBUILT } from '../lib/live';
import { useAdmin, useScope } from '../store';

const PRIOS: Priority[] = ['urgent', 'high', 'normal', 'low'];
const PAUSABLE: TicketStatus[] = ['pending_customer', 'pending_internal', 'pending_third_party'];

export function SlaListPage() {
  const policies = useAdmin((s) => s.slaPolicies);
  const cals = useAdmin((s) => s.calendars);
  const queues = useAdmin((s) => s.queues);
  const { inScope } = useScope();
  const navigate = useNavigate();
  const rows = policies.filter((p) => inScope(p.organizationId));
  return (
    <Page title="SLA policies" description="First response, next response and resolution targets per priority, counted in business hours, with pause rules and escalations. The SLA engine is non-negotiable at MVP — customers must be able to trust it.">
      <Card>
        <Table>
          <thead>
            <tr>
              <Th>Policy</Th>
              <Th>Applies to</Th>
              <Th>Calendar</Th>
              <Th>Urgent · first response</Th>
              <Th>Normal · resolution</Th>
              <Th>Pauses on</Th>
              <Th className="text-right">Attainment 30 d</Th>
              <Th>Version</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const t = (pr: Priority) => p.targets.find((x) => x.priority === pr)!;
              return (
                <Tr key={p.id} className="cursor-pointer" onClick={() => navigate({ to: `/sla/${p.id}` })}>
                  <Td>
                    <Link to={`/sla/${p.id}`} className="text-[13px] font-medium text-fg hover:underline" onClick={(e) => e.stopPropagation()}>
                      {p.name}
                    </Link>
                    <div className="mt-0.5 flex items-center gap-2">
                      <OrgTag id={p.organizationId} short />
                      {p.regulated && <Badge tone="serious">Regulated</Badge>}
                    </div>
                  </Td>
                  <Td className="max-w-56 text-xs text-muted">
                    {p.appliesTo}
                    <div className="text-faint">{queues.filter((q) => q.slaPolicyId === p.id).length} queues bound</div>
                  </Td>
                  <Td className="text-xs text-fg">{cals.find((c) => c.id === p.calendarId)?.name}</Td>
                  <Td className="text-[13px] tabular text-fg">{fmtMinutes(t('urgent').firstResponseMin)}</Td>
                  <Td className="text-[13px] tabular text-fg">{fmtMinutes(t('normal').resolutionMin)}</Td>
                  <Td className="text-xs text-muted">{p.pauseOn.map((s) => ticketStatusMeta[s].label).join(', ') || 'Never'}</Td>
                  <Td className={cn('text-right text-[13px] font-medium tabular', p.attainment30d < 0 ? 'text-faint' : p.attainment30d >= 0.9 ? 'text-good' : p.attainment30d >= 0.85 ? 'text-warn' : 'text-critical')}>{p.attainment30d < 0 ? '—' : `${Math.round(p.attainment30d * 100)}%`}</Td>
                  <Td>
                    <VersionCell meta={p.meta} />
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      </Card>
    </Page>
  );
}

/* ----------------------------------------------------------- Duration input */

function DurationInput({ minutes, onChange, label }: { minutes: number; onChange: (m: number) => void; label: string }) {
  const unit = minutes % 1440 === 0 && minutes >= 1440 ? 'd' : minutes % 60 === 0 && minutes >= 60 ? 'h' : 'min';
  const factor = unit === 'd' ? 1440 : unit === 'h' ? 60 : 1;
  return (
    <span className="inline-flex items-center gap-1">
      <Input type="number" aria-label={`${label} value`} min={1} value={minutes / factor} onChange={(e) => onChange(Math.max(1, Number(e.target.value || 1)) * factor)} className="w-16 tabular" />
      <Select aria-label={`${label} unit`} value={unit} onChange={(e) => onChange((minutes / factor) * (e.target.value === 'd' ? 1440 : e.target.value === 'h' ? 60 : 1))} className="w-[4.5rem]">
        <option value="min">min</option>
        <option value="h">h</option>
        <option value="d">d</option>
      </Select>
    </span>
  );
}

/* ------------------------------------------------------------------ editor */

export function SlaEditorPage() {
  const { policyId } = useParams({ strict: false }) as { policyId: string };
  const { form, patch, dirty, reset, entity } = useVersioned('slaPolicies', policyId);
  const cals = useAdmin((s) => s.calendars);
  const queues = useAdmin((s) => s.queues);
  const calId = useId();
  if (!form || !entity) {
    return (
      <Page title="SLA policy not found">
        <Empty icon={<Timer />} title="This policy doesn’t exist" />
      </Page>
    );
  }
  const p = form;
  const cal = cals.find((c) => c.id === p.calendarId);
  const setTarget = (pr: Priority, k: 'firstResponseMin' | 'nextResponseMin' | 'resolutionMin', v: number) => patch({ targets: p.targets.map((t) => (t.priority === pr ? { ...t, [k]: v } : t)) });
  const setEsc = (i: number, e: Partial<SlaEscalation>) => patch({ escalations: p.escalations.map((x, j) => (j === i ? { ...x, ...e } : x)) });

  return (
    <Page
      loadKey={`sla-${policyId}`}
      eyebrow={
        <Link to="/sla" className="inline-flex items-center gap-1 hover:text-fg">
          <ArrowLeft className="size-3.5" aria-hidden />
          SLA policies
        </Link>
      }
      title={
        <span className="flex items-center gap-3">
          {p.name}
          <OrgTag id={p.organizationId} className="text-sm" />
          {p.regulated && <Badge tone="serious">Regulated</Badge>}
        </span>
      }
      description={p.description}
    >
      <VersionBar kind="slaPolicies" id={p.id} form={form} dirty={dirty} onReset={reset} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <Section title="Policy" icon={<Timer />}>
            <TextRow label="Name" value={p.name} onChange={(v) => patch({ name: v })} />
            {SHOW_UNBUILT && (
              <FormRow label="Description" htmlFor="sla-desc">
              <Textarea id="sla-desc" rows={2} value={p.description} onChange={(e) => patch({ description: e.target.value })} className="max-w-xl" />
            </FormRow>
            )}
            <TextRow label="Applies when" hint="Matching condition evaluated when a ticket is created or re-queued." value={p.appliesTo} onChange={(v) => patch({ appliesTo: v })} />
            {SHOW_UNBUILT && (
              <SwitchRow label="Regulated" hint="Regulated policies cannot pause on third-party waits and cannot be auto-closed by silence timers." checked={p.regulated} onChange={(v) => patch({ regulated: v, pauseOn: v ? p.pauseOn.filter((s) => s !== 'pending_third_party') : p.pauseOn })} />
            )}
          </Section>

          <Section title="Targets" icon={<AlarmClock />} description="Counted in the business hours of the bound calendar. Priority comes from routing — never raw user input.">
            <div className="-mx-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wide text-faint">
                    <th className="px-4 py-2 font-semibold">Priority</th>
                    <th className="px-2 py-2 font-semibold">First response</th>
                    <th className="px-2 py-2 font-semibold">Next response</th>
                    <th className="px-2 py-2 font-semibold">Resolution</th>
                  </tr>
                </thead>
                <tbody>
                  {PRIOS.map((pr) => {
                    const t = p.targets.find((x) => x.priority === pr)!;
                    return (
                      <tr key={pr} className="border-t border-border">
                        <td className="px-4 py-2">
                          <PriorityBadge priority={pr} />
                        </td>
                        <td className="px-2 py-2">
                          <DurationInput label={`${pr} first response`} minutes={t.firstResponseMin} onChange={(v) => setTarget(pr, 'firstResponseMin', v)} />
                        </td>
                        <td className="px-2 py-2">
                          <DurationInput label={`${pr} next response`} minutes={t.nextResponseMin} onChange={(v) => setTarget(pr, 'nextResponseMin', v)} />
                        </td>
                        <td className="px-2 py-2">
                          <DurationInput label={`${pr} resolution`} minutes={t.resolutionMin} onChange={(v) => setTarget(pr, 'resolutionMin', v)} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="py-3">
              <p className="text-xs text-muted">
                <span className="font-medium text-fg">AI-handled first response:</span> an AI reply counts as first response only when it is a substantive, grounded answer — the disclosure greeting never stops the clock (Standing ruling R3).
              </p>
            </div>
          </Section>

          <Section title="Business hours" icon={<CalendarRange />}>
            <FormRow label="Calendar" htmlFor={calId} hint="Clocks only run inside these hours. Holidays and DST are handled by the calendar.">
              <div className="flex flex-wrap items-center gap-2">
                <Select id={calId} value={p.calendarId} onChange={(e) => patch({ calendarId: e.target.value })} className="max-w-sm">
                  {cals
                    .filter((c) => c.organizationId === p.organizationId)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </Select>
                {cal && (
                  <span className="text-xs text-muted">
                    {cal.timezone} · {cal.holidays.length} holidays
                  </span>
                )}
              </div>
            </FormRow>
            {SHOW_UNBUILT && (
              <SwitchRow label="Customer-waiting clock" hint="Tracks how long the customer has been waiting on us, including while other clocks are paused." checked={p.customerWaiting} onChange={(v) => patch({ customerWaiting: v })} />
            )}
          </Section>

          {SHOW_UNBUILT && (
            <Section title="Pause rules" icon={<Pause />} description="Which statuses pause the first-response and resolution clocks.">
            <FormRow label="Pause on" hint="Pending statuses require a reason — the anti-gaming invariant cannot be disabled.">
              <div className="flex flex-wrap gap-2">
                {PAUSABLE.map((s) => {
                  const blocked = p.regulated && s === 'pending_third_party';
                  return (
                    <ToggleChip key={s} checked={p.pauseOn.includes(s)} disabled={blocked} title={blocked ? 'Regulated policies cannot pause on third-party waits' : undefined} onChange={(on) => patch({ pauseOn: on ? [...p.pauseOn, s] : p.pauseOn.filter((x) => x !== s) })}>
                      {ticketStatusMeta[s].label}
                    </ToggleChip>
                  );
                })}
              </div>
              <LockNote className="mt-3" title="Always stop">
                Resolved, Closed and Cancelled stop every clock; a ticket that is queued or active always has at least one clock running (Annex A §A.5.4 invariant 3).
              </LockNote>
            </FormRow>
          </Section>
          )}

          {SHOW_UNBUILT && (
            <Section
            title="Warning & breach escalation"
            icon={<BellRing />}
            actions={
              <Button size="xs" variant="secondary" onClick={() => patch({ escalations: [...p.escalations, { id: `e${Date.now()}`, at: 'breach', clock: 'any', action: 'notify', target: 'Team leader' }] })}>
                <Plus className="!size-3" />
                Add escalation
              </Button>
            }
          >
            <FormRow label="Warning threshold" hint="Agents see amber at this point; warning escalations fire.">
              <Slider label="Warning at percent of target elapsed" value={p.warningPct} min={50} max={95} step={5} onChange={(v) => patch({ warningPct: v })} format={(v) => `${v}%`} />
            </FormRow>
            <ul className="divide-y divide-border">
              {p.escalations.map((e, i) => (
                <li key={e.id} className="flex flex-wrap items-center gap-2 py-2.5 text-[13px]">
                  <span className="text-xs font-semibold uppercase text-faint">On</span>
                  <Select aria-label="When" value={e.at} onChange={(ev) => setEsc(i, { at: ev.target.value as SlaEscalation['at'] })} className="w-28">
                    <option value="warning">Warning</option>
                    <option value="breach">Breach</option>
                  </Select>
                  <span className="text-xs text-muted">of</span>
                  <Select aria-label="Clock" value={e.clock} onChange={(ev) => setEsc(i, { clock: ev.target.value as SlaEscalation['clock'] })} className="w-40">
                    <option value="any">any clock</option>
                    <option value="first_response">first response</option>
                    <option value="next_response">next response</option>
                    <option value="resolution">resolution</option>
                  </Select>
                  <Select aria-label="Action" value={e.action} onChange={(ev) => setEsc(i, { action: ev.target.value as SlaEscalation['action'] })} className="w-40">
                    <option value="notify">Notify</option>
                    <option value="raise_priority">Raise priority</option>
                    <option value="reassign">Reassign</option>
                    <option value="escalate_status">Set status</option>
                  </Select>
                  <Input aria-label="Target" value={e.target} onChange={(ev) => setEsc(i, { target: ev.target.value })} className="w-56" />
                  <Button variant="ghost" size="icon-sm" className="ml-auto" aria-label="Remove escalation" onClick={() => patch({ escalations: p.escalations.filter((_, j) => j !== i) })}>
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
          </Section>
          )}
        </div>

        <aside className="space-y-4 xl:sticky xl:top-16 xl:self-start">
          <ClockPreview policy={p} />
          {SHOW_UNBUILT && (
          <Card>
            <CardHeader title="Clock behaviour by status" description="Derived from this policy and the lifecycle" />
            <CardBody>
              <ul className="space-y-1.5 text-xs">
                {(['in_progress', ...PAUSABLE, 'escalated', 'resolved'] as TicketStatus[]).map((s) => {
                  const paused = p.pauseOn.includes(s);
                  const stop = s === 'resolved';
                  return (
                    <li key={s} className="flex items-center justify-between gap-2">
                      <span className="text-fg">{ticketStatusMeta[s].label}</span>
                      <span className={cn('inline-flex items-center gap-1 font-medium', stop ? 'text-muted' : paused ? 'text-warn' : 'text-good')}>
                        {stop ? <Square className="size-3" aria-hidden /> : paused ? <Pause className="size-3" aria-hidden /> : <Play className="size-3" aria-hidden />}
                        {stop ? 'Stopped' : paused ? 'Paused' : 'Running'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </CardBody>
          </Card>
          )}
          <Card>
            <CardHeader title="In use" />
            <CardBody>
              <dl className="divide-y divide-border">
                <KV k="Queues bound">{queues.filter((q) => q.slaPolicyId === p.id).length}</KV>
                <KV k="Active tickets">{p.activeTickets < 0 ? '—' : p.activeTickets}</KV>
                <KV k="Attainment, 30 days">{p.attainment30d < 0 ? '—' : `${Math.round(p.attainment30d * 100)}%`}</KV>
              </dl>
              <p className="mt-2 flex items-start gap-1.5 text-[11px] text-faint">
                <Lock className="mt-px size-3 shrink-0" aria-hidden />
                Publishing applies to new clocks. Running clocks keep the target they started with — no retroactive re-rating.
              </p>
            </CardBody>
          </Card>
        </aside>
      </div>
    </Page>
  );
}

function ClockPreview({ policy }: { policy: SlaPolicy }) {
  const t = policy.targets.find((x) => x.priority === 'high')!;
  const w = policy.warningPct;
  const Bar = ({ label, minutes }: { label: string; minutes: number }) => (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span className="text-fg">{label}</span>
        <span className="tabular text-muted">{fmtMinutes(minutes)}</span>
      </div>
      <div className="relative flex h-3 overflow-hidden rounded" role="img" aria-label={`${label}: OK until ${w}% elapsed, then warning, breach at ${fmtMinutes(minutes)}`}>
        <div className="bg-good/70" style={{ width: `${w}%` }} />
        <div className="bg-warn-mark" style={{ width: `${100 - w}%` }} />
      </div>
      <div className="mt-0.5 flex justify-between text-[10px] text-faint">
        <span>start</span>
        <span style={{ marginLeft: `${w - 12}%` }}>warn {fmtMinutes(Math.round((minutes * w) / 100))}</span>
        <span>breach</span>
      </div>
    </div>
  );
  return (
    <Card>
      <CardHeader title="Clock preview" description="A high-priority ticket under this policy" actions={<PriorityBadge priority="high" />} />
      <CardBody className="space-y-3">
        <Bar label="First response" minutes={t.firstResponseMin} />
        <Bar label="Next response" minutes={t.nextResponseMin} />
        <Bar label="Resolution" minutes={t.resolutionMin} />
        <p className="flex items-center gap-1.5 text-[11px] text-muted">
          <CircleCheck className="size-3 text-good" aria-hidden />
          Agents see the same thresholds on their SLA timers.
        </p>
      </CardBody>
    </Card>
  );
}
