import type { Channel, OverflowStep, PriorityRule, QueueConfig } from '@akili/testing';
import { queues as liveQueues } from '@akili/testing';
import { Badge, Button, Card, CardBody, CardHeader, ChannelIcon, Dialog, DialogContent, DialogFooter, Empty, Input, Label, Segmented, Select, Table, Td, Textarea, Th, Tr, buttonVariants, channelMeta, toast } from '@akili/ui';
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { ArrowDown, ArrowLeft, Clock, Gauge, Inbox, Languages, Plus, Shuffle, Timer, Trash2, Users } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { KV, LockNote, OrgTag, fmtSeconds } from '../components/bits';
import { ChoiceCards, FormRow, NumberInput, Section, SwitchRow, TextRow, ToggleChip } from '../components/form';
import { Page } from '../components/page';
import { VersionBar, VersionCell, useVersioned } from '../components/versioning';
import { LIVE, SHOW_UNBUILT, newId } from '../lib/live';
import { useAdmin, useScope } from '../store';

const CHANNELS: Channel[] = ['web_chat', 'whatsapp', 'email'];
const LANGS: { code: string; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'sw', name: 'Swahili' },
  { code: 'zu', name: 'isiZulu' },
  { code: 'af', name: 'Afrikaans' },
  { code: 'fr', name: 'French' },
  { code: 'ar', name: 'Arabic' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'yo', name: 'Yoruba' },
  { code: 'ha', name: 'Hausa' },
];
const langName = (c: string) => LANGS.find((l) => l.code === c)?.name ?? c;

export const ruleLabel: Record<PriorityRule['when'], string> = {
  vip: 'Customer is VIP',
  segment_premium: 'Customer segment is Premium',
  sentiment_negative: 'Sentiment is negative and falling',
  handover_from_ai: 'Handed over from the AI agent',
  reopened: 'Ticket was reopened',
  regulated: 'Regulated complaint flag is set',
};

/* =================================================================== list */

export function QueuesPage() {
  const queues = useAdmin((s) => s.queues);
  const skills = useAdmin((s) => s.skills);
  const sla = useAdmin((s) => s.slaPolicies);
  const { inScope } = useScope();
  const search = useSearch({ strict: false }) as { create?: string };
  const [createOpen, setCreateOpen] = useState(false);
  useEffect(() => {
    if (search.create) setCreateOpen(true);
  }, [search.create]);
  const navigate = useNavigate();
  const rows = queues.filter((q) => inScope(q.organizationId));
  return (
    <Page
      title="Queues"
      description="Where work items wait for the right agent. Skills, language, priority, overflow and concurrency are all configuration — changes go live in seconds."
      actions={
        <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
          <Plus />
          New queue
        </Button>
      }
    >
      <Card>
        <Table>
          <thead>
            <tr>
              <Th>Queue</Th>
              <Th>Channels</Th>
              <Th>Required skills</Th>
              <Th>Language</Th>
              <Th>Distribution</Th>
              <Th>SLA policy</Th>
              <Th className="text-right">Now</Th>
              <Th>Version</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((q) => {
              const live = liveQueues.find((l) => l.id === q.id);
              return (
                <Tr key={q.id} className="cursor-pointer" onClick={() => navigate({ to: `/queues/${q.id}` })}>
                  <Td>
                    <Link to={`/queues/${q.id}`} className="text-[13px] font-medium text-fg hover:underline" onClick={(e) => e.stopPropagation()}>
                      {q.name}
                    </Link>
                    <div className="mt-0.5">
                      <OrgTag id={q.organizationId} short />
                    </div>
                  </Td>
                  <Td>
                    <span className="inline-flex gap-1.5">
                      {q.channels.map((c) => (
                        <ChannelIcon key={c} channel={c} />
                      ))}
                    </span>
                  </Td>
                  <Td>
                    <span className="flex flex-wrap gap-1">
                      {q.skills.length === 0 && <span className="text-xs text-faint">Any agent</span>}
                      {q.skills.map((s) => (
                        <Badge key={s.skillId} tone="outline">
                          {skills.find((k) => k.id === s.skillId)?.name} ≥ {s.minProficiency}
                        </Badge>
                      ))}
                    </span>
                  </Td>
                  <Td className="text-xs text-fg">{q.languages.map(langName).join(', ')}</Td>
                  <Td className="text-xs text-muted">{q.strategy === 'longest_idle' ? 'Longest idle' : 'Least occupied'}</Td>
                  <Td className="text-xs text-fg">{sla.find((p) => p.id === q.slaPolicyId)?.name ?? '—'}</Td>
                  <Td className="text-right text-xs tabular">
                    {live ? (
                      <span className="inline-flex flex-col items-end">
                        <span className="text-fg">{live.waiting} waiting</span>
                        <span className={live.slaPct >= live.slaTarget ? 'text-good' : 'text-critical'}>SL {Math.round(live.slaPct * 100)}%</span>
                      </span>
                    ) : (
                      <span className="text-faint">—</span>
                    )}
                  </Td>
                  <Td>
                    <VersionCell meta={q.meta} />
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
        {rows.length === 0 && <Empty icon={<Inbox />} title="No queues in this organisation" />}
      </Card>
      <CreateQueueDialog open={createOpen} onOpenChange={setCreateOpen} />
    </Page>
  );
}

function CreateQueueDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const orgs = useAdmin((s) => s.orgs);
  const sla = useAdmin((s) => s.slaPolicies);
  const cals = useAdmin((s) => s.calendars);
  const create = useAdmin((s) => s.createEntity);
  const scope = useAdmin((s) => s.orgScope);
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [org, setOrg] = useState(scope === 'all' ? (LIVE ? orgs[0]?.id ?? '' : 'org_nyota') : scope);
  const nameId = useId();
  const orgId = useId();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="New queue" description="Created as a draft. It receives no traffic until you publish it.">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            const id = newId('q');
            const o = orgs.find((x) => x.id === org)!;
            const q: Omit<QueueConfig, 'meta'> = {
              id, name: `${o.short} · ${name.trim()}`, organizationId: org, description: '', channels: ['web_chat'], skills: [], languages: ['en'], strategy: 'longest_idle', priorityRules: [], overflow: [],
              concurrency: { web_chat: 0.25, whatsapp: 0.25, email: 0.15 }, maxConcurrentItems: 3, offerTimeoutSec: 20, wrapUpSec: 60, dispositionRequired: true, aiFirst: true,
              slaPolicyId: sla.find((p) => p.organizationId === org)?.id ?? sla[0]?.id ?? '', calendarId: cals.find((c) => c.organizationId === org)?.id ?? cals[0]?.id ?? '', serviceLevel: { pct: 80, withinSec: 60 },
            };
            create('queues', q);
            onOpenChange(false);
            setName('');
            toast('Draft queue created', { body: 'Configure it, then publish.' });
            navigate({ to: `/queues/${id}` });
          }}
        >
          <div className="space-y-3">
            <div>
              <Label htmlFor={orgId}>Organisation</Label>
              <Select id={orgId} value={org} onChange={(e) => setOrg(e.target.value)}>
                {orgs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor={nameId}>Queue name</Label>
              <Input id={nameId} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Loans" autoFocus />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={!name.trim()}>
              Create draft
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ================================================================= editor */

export function QueueEditorPage() {
  const { queueId } = useParams({ strict: false }) as { queueId: string };
  const { form, patch, dirty, reset, entity } = useVersioned('queues', queueId);
  const skills = useAdmin((s) => s.skills);
  const sla = useAdmin((s) => s.slaPolicies);
  const cals = useAdmin((s) => s.calendars);
  const queues = useAdmin((s) => s.queues);
  const activeAgents = useAdmin((s) => s.users.filter((u) => u.roleId === 'role_agent' && u.status === 'active').length);
  const anyAgent = LIVE ? activeAgents : 51;
  if (!form || !entity) {
    return (
      <Page title="Queue not found">
        <Empty icon={<Inbox />} title="This queue doesn’t exist" />
      </Page>
    );
  }
  const q = form;
  const live = liveQueues.find((l) => l.id === q.id);
  const orgSla = sla.filter((p) => p.organizationId === q.organizationId);
  const orgCals = cals.filter((c) => c.organizationId === q.organizationId);
  const skillName = (id?: string) => skills.find((s) => s.id === id)?.name ?? '—';

  // Live preview: eligible agents at each overflow step (approximation from skill distribution)
  const eligibleFor = (reqs: { skillId: string; minProficiency: number }[]) =>
    reqs.length === 0 ? anyAgent : Math.min(...reqs.map((r) => skills.find((s) => s.id === r.skillId)?.distribution.slice(r.minProficiency - 1).reduce((a, b) => a + b, 0) ?? 0));
  let reqs = q.skills;
  const ladder = [{ label: 'On arrival', reqs, sec: 0, eligible: eligibleFor(reqs), extra: '' }];
  for (const st of [...q.overflow].sort((a, b) => a.afterSec - b.afterSec)) {
    if (st.kind === 'lower_proficiency') reqs = reqs.map((r) => (r.skillId === st.skillId ? { ...r, minProficiency: st.toProficiency ?? r.minProficiency } : r));
    if (st.kind === 'drop_skill') reqs = reqs.filter((r) => r.skillId !== st.skillId);
    ladder.push({ label: `After ${fmtSeconds(st.afterSec)}`, reqs, sec: st.afterSec, eligible: eligibleFor(reqs) + (st.kind === 'add_queue' ? 6 : 0), extra: st.kind === 'add_queue' ? `+ agents of ${queues.find((x) => x.id === st.queueId)?.name ?? 'another queue'}` : '' });
  }

  return (
    <Page
      loadKey={`queue-${queueId}`}
      eyebrow={
        <Link to="/queues" className="inline-flex items-center gap-1 hover:text-fg">
          <ArrowLeft className="size-3.5" aria-hidden />
          Queues
        </Link>
      }
      title={
        <span className="flex items-center gap-3">
          {q.name}
          <OrgTag id={q.organizationId} className="text-sm" />
        </span>
      }
      description={q.description || 'No description yet.'}
    >
      <VersionBar kind="queues" id={q.id} form={form} dirty={dirty} onReset={reset} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <Section title="General" icon={<Inbox />}>
            <TextRow label="Name" value={q.name} onChange={(v) => patch({ name: v })} />
            {SHOW_UNBUILT && (
              <FormRow label="Description" htmlFor="q-desc">
              <Textarea id="q-desc" rows={2} value={q.description} onChange={(e) => patch({ description: e.target.value })} className="max-w-xl" />
            </FormRow>
            )}
            <FormRow label="Channels" hint="Work items from these channels can be enqueued here.">
              <div className="flex flex-wrap gap-2">
                {CHANNELS.map((c) => (
                  <ToggleChip key={c} checked={q.channels.includes(c)} onChange={(on) => patch({ channels: on ? [...q.channels, c] : q.channels.filter((x) => x !== c) })}>
                    {channelMeta[c].label}
                  </ToggleChip>
                ))}
                <ToggleChip checked={false} onChange={() => undefined} disabled title="Voice arrives in V1">
                  Voice · V1
                </ToggleChip>
              </div>
            </FormRow>
            <SwitchRow label="AI handles first" hint="The organisation’s AI agent greets, discloses and attempts resolution before a work item is enqueued." checked={q.aiFirst} onChange={(v) => patch({ aiFirst: v })} />
          </Section>

          <Section title="Requirements" icon={<Users />} description="An agent must meet every requirement to be offered a work item.">
            <FormRow label="Skills" hint="Minimum proficiency on a 1–5 scale. Overflow may relax these.">
              <div className="space-y-2">
                {q.skills.map((s, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-2">
                    <Select aria-label="Skill" value={s.skillId} onChange={(e) => patch({ skills: q.skills.map((x, j) => (j === i ? { ...x, skillId: e.target.value } : x)) })} className="w-52">
                      {skills
                        .filter((k) => k.category !== 'language')
                        .map((k) => (
                          <option key={k.id} value={k.id}>
                            {k.name}
                          </option>
                        ))}
                    </Select>
                    <span className="text-xs text-muted">min.</span>
                    <Segmented
                      label={`Minimum proficiency for ${skillName(s.skillId)}`}
                      size="xs"
                      value={String(s.minProficiency) as '1'}
                      onChange={(v) => patch({ skills: q.skills.map((x, j) => (j === i ? { ...x, minProficiency: Number(v) } : x)) })}
                      options={['1', '2', '3', '4', '5'].map((v) => ({ value: v as '1', label: v }))}
                    />
                    <Button variant="ghost" size="icon-sm" aria-label={`Remove ${skillName(s.skillId)}`} onClick={() => patch({ skills: q.skills.filter((_, j) => j !== i) })}>
                      <Trash2 />
                    </Button>
                  </div>
                ))}
                <Button size="xs" variant="secondary" onClick={() => patch({ skills: [...q.skills, { skillId: skills.find((k) => k.category === 'product' && !q.skills.some((x) => x.skillId === k.id))?.id ?? skills[0].id, minProficiency: 2 }] })}>
                  <Plus className="!size-3" />
                  Add skill
                </Button>
              </div>
            </FormRow>
            <FormRow label="Language" hint="A hard skill: the agent must speak one of these. Overflow never relaxes language.">
              <div className="flex flex-wrap gap-2">
                {LANGS.map((l) => (
                  <ToggleChip key={l.code} checked={q.languages.includes(l.code)} onChange={(on) => patch({ languages: on ? [...q.languages, l.code] : q.languages.filter((x) => x !== l.code) })}>
                    {l.name}
                  </ToggleChip>
                ))}
              </div>
              <LockNote className="mt-2" title="Language is never relaxed">
                T4 languages are human-only and route with <code className="font-mono">required_language</code> set (Part 0 §0.9). No overflow step can remove it.
              </LockNote>
            </FormRow>
          </Section>

          <Section title="Distribution" icon={<Shuffle />}>
            <FormRow label="Agent selection" hint="Which eligible agent is offered the next work item.">
              <ChoiceCards
                label="Agent selection strategy"
                value={q.strategy}
                onChange={(v) => patch({ strategy: v })}
                options={[
                  { value: 'longest_idle', title: 'Longest idle', description: 'Fairest for agents. Offers to whoever has waited longest since their last item.', icon: <Clock /> },
                  { value: 'least_occupied', title: 'Least occupied', description: 'Best for concurrency. Offers to whoever has the most free capacity right now.', icon: <Gauge /> },
                ]}
              />
            </FormRow>
            {SHOW_UNBUILT && (
              <FormRow label="Concurrency cost" hint="Capacity units one item consumes (agent capacity is 1.0). Defaults from the channel capability matrix.">
              <div className="flex flex-wrap gap-4">
                {CHANNELS.map((c) => (
                  <label key={c} className="flex items-center gap-2 text-xs text-muted">
                    <ChannelIcon channel={c} withLabel />
                    <NumberInput label={`${channelMeta[c].label} concurrency cost`} value={q.concurrency[c]} step={0.05} min={0.05} max={1} onChange={(v) => patch({ concurrency: { ...q.concurrency, [c]: v } })} />
                  </label>
                ))}
              </div>
            </FormRow>
            )}
            <FormRow label={!SHOW_UNBUILT ? 'Offer timeout' : 'Limits'} hint={!SHOW_UNBUILT ? 'How long an offer waits for the agent before it moves to the next person.' : 'Per-agent cap on simultaneous items from this queue, and offer/wrap-up timers.'}>
              <div className="flex flex-wrap gap-5">
                {SHOW_UNBUILT && (
                  <label className="flex items-center gap-2 text-xs text-muted">
                  Max items
                  <NumberInput label="Max concurrent items" value={q.maxConcurrentItems} min={1} max={8} onChange={(v) => patch({ maxConcurrentItems: v })} />
                </label>
                )}
                <label className="flex items-center gap-2 text-xs text-muted">
                  Offer timeout
                  <NumberInput label="Offer timeout seconds" value={q.offerTimeoutSec} min={5} max={120} suffix="s" onChange={(v) => patch({ offerTimeoutSec: v })} />
                </label>
                {SHOW_UNBUILT && (
                  <label className="flex items-center gap-2 text-xs text-muted">
                  Wrap-up
                  <NumberInput label="Wrap-up seconds" value={q.wrapUpSec} min={0} max={600} suffix="s" onChange={(v) => patch({ wrapUpSec: v })} />
                </label>
                )}
              </div>
            </FormRow>
            {SHOW_UNBUILT && (
              <SwitchRow label="Disposition required" hint="Agents must pick a disposition before closing." checked={q.dispositionRequired} onChange={(v) => patch({ dispositionRequired: v })} />
            )}
          </Section>

          {SHOW_UNBUILT && (
            <Section
            title="Priority rules"
            icon={<ArrowDown className="rotate-180" />}
            description="Boosts add to the computed 0–100 priority. Priority is never raw user input."
            actions={
              <Button size="xs" variant="secondary" onClick={() => patch({ priorityRules: [...q.priorityRules, { id: `p${Date.now()}`, when: 'segment_premium', boost: 10 }] })}>
                <Plus className="!size-3" />
                Add rule
              </Button>
            }
          >
            {q.priorityRules.length === 0 && <p className="py-4 text-center text-xs text-muted">No boosts — items are served in arrival order within the SLA.</p>}
            <ul className="divide-y divide-border">
              {q.priorityRules.map((r, i) => (
                <li key={r.id} className="flex flex-wrap items-center gap-2 py-2.5 text-[13px]">
                  <span className="w-10 text-xs font-semibold uppercase text-faint">When</span>
                  <Select aria-label="Condition" value={r.when} onChange={(e) => patch({ priorityRules: q.priorityRules.map((x, j) => (j === i ? { ...x, when: e.target.value as PriorityRule['when'] } : x)) })} className="w-72">
                    {Object.entries(ruleLabel).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </Select>
                  <span className="text-xs font-semibold uppercase text-faint">boost</span>
                  <NumberInput label="Boost" value={r.boost} min={1} max={50} onChange={(v) => patch({ priorityRules: q.priorityRules.map((x, j) => (j === i ? { ...x, boost: v } : x)) })} suffix="points" />
                  <Button variant="ghost" size="icon-sm" className="ml-auto" aria-label="Remove rule" onClick={() => patch({ priorityRules: q.priorityRules.filter((_, j) => j !== i) })}>
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
          </Section>
          )}

          {SHOW_UNBUILT && (
            <OverflowSection q={q} onChange={(overflow) => patch({ overflow })} />
          )}

          <Section title={!SHOW_UNBUILT ? 'Service level' : 'Service level & hours'} icon={<Timer />}>
            <FormRow label="SLA policy" htmlFor="q-sla" hint="Response clocks (first response, resolution) come from this policy, on its business hours.">
              <div className="flex items-center gap-2">
                <Select id="q-sla" value={q.slaPolicyId} onChange={(e) => patch({ slaPolicyId: e.target.value })} className="max-w-sm">
                  {orgSla.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
                <Link to={`/sla/${q.slaPolicyId}`} className={buttonVariants({ variant: 'link', size: 'sm' })}>
                  Open policy
                </Link>
              </div>
            </FormRow>
            {SHOW_UNBUILT && (
              <FormRow label="Business hours" htmlFor="q-cal">
              <Select id="q-cal" value={q.calendarId} onChange={(e) => patch({ calendarId: e.target.value })} className="max-w-sm">
                {orgCals.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.timezone})
                  </option>
                ))}
              </Select>
            </FormRow>
            )}
            {SHOW_UNBUILT && (
              <FormRow label="Service-level target" hint="Real-time answer target shown on the supervisor wallboard.">
              <div className="flex items-center gap-2 text-xs text-muted">
                <NumberInput label="Service level percent" value={q.serviceLevel.pct} min={50} max={100} suffix="% answered within" onChange={(v) => patch({ serviceLevel: { ...q.serviceLevel, pct: v } })} />
                <NumberInput label="Service level seconds" value={q.serviceLevel.withinSec} min={10} max={86400} suffix="seconds" onChange={(v) => patch({ serviceLevel: { ...q.serviceLevel, withinSec: v } })} />
              </div>
            </FormRow>
            )}
          </Section>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-16 xl:self-start">
          <Card>
            <CardHeader title="Routing preview" description="What happens to a work item waiting in this queue" />
            <CardBody>
              <ol className="relative space-y-3 border-l border-border pl-4">
                {ladder.map((st, i) => (
                  <li key={i} className="relative">
                    <span className="absolute -left-[21px] top-1 size-2.5 rounded-full border-2 border-surface bg-primary" aria-hidden />
                    <div className="text-xs font-semibold text-fg">{st.label}</div>
                    <div className="text-xs text-muted">
                      {st.reqs.length ? st.reqs.map((r) => `${skillName(r.skillId)} ≥ ${r.minProficiency}`).join(' · ') : 'Any skill'} · {q.languages.map(langName).join('/')}
                      {st.extra && <div>{st.extra}</div>}
                    </div>
                    <div className="mt-0.5 text-xs font-medium text-fg">≈ {st.eligible} eligible agents</div>
                  </li>
                ))}
              </ol>
              <p className="mt-3 text-[11px] text-faint">Estimate from current skill profiles. Language and capacity are checked at offer time.</p>
            </CardBody>
          </Card>
          {live && (
            <Card>
              <CardHeader title="Right now" description="Live from the routing engine" />
              <CardBody>
                <dl className="divide-y divide-border">
                  <KV k="Waiting">{live.waiting}</KV>
                  <KV k="Longest wait">{fmtSeconds(live.longestWaitSec)}</KV>
                  <KV k="Service level">
                    <span className={live.slaPct >= live.slaTarget ? 'text-good' : 'text-critical'}>
                      {Math.round(live.slaPct * 100)}% <span className="text-xs font-normal text-muted">target {Math.round(live.slaTarget * 100)}%</span>
                    </span>
                  </KV>
                  <KV k="Agents available">
                    {live.agentsAvailable} / {live.agentsStaffed}
                  </KV>
                  <KV k="AI containment">{Math.round(live.aiContainment * 100)}%</KV>
                </dl>
              </CardBody>
            </Card>
          )}
          <Card>
            <CardBody className="pt-4 text-xs text-muted">
              <div className="flex items-center gap-1.5 font-medium text-fg">
                <Languages className="size-3.5" aria-hidden />
                Applies to new offers only
              </div>
              <p className="mt-1">Publishing re-evaluates waiting items within seconds. Items already offered or assigned keep their current agent.</p>
            </CardBody>
          </Card>
        </aside>
      </div>
    </Page>
  );
}

function OverflowSection({ q, onChange }: { q: QueueConfig; onChange: (o: OverflowStep[]) => void }) {
  const skills = useAdmin((s) => s.skills);
  const queues = useAdmin((s) => s.queues);
  const steps = q.overflow;
  const upd = (i: number, p: Partial<OverflowStep>) => onChange(steps.map((x, j) => (j === i ? { ...x, ...p } : x)));
  return (
    <Section
      title="Overflow ladder"
      icon={<ArrowDown />}
      description="If nobody eligible is free, requirements relax step by step. Language is never relaxed."
      actions={
        <Button size="xs" variant="secondary" onClick={() => onChange([...steps, { id: `o${Date.now()}`, afterSec: (steps[steps.length - 1]?.afterSec ?? 0) + 60, kind: 'add_queue', queueId: queues.find((x) => x.organizationId === q.organizationId && x.id !== q.id)?.id }])}>
          <Plus className="!size-3" />
          Add step
        </Button>
      }
    >
      {steps.length === 0 && <p className="py-4 text-center text-xs text-muted">No overflow. Items wait for an agent who meets every requirement.</p>}
      <ol className="divide-y divide-border">
        {steps.map((st, i) => (
          <li key={st.id} className="flex flex-wrap items-center gap-2 py-2.5 text-[13px]">
            <span className="inline-flex size-6 items-center justify-center rounded-full bg-surface-2 text-xs font-semibold text-muted">{i + 1}</span>
            <span className="text-xs font-semibold uppercase text-faint">After</span>
            <NumberInput label="After seconds" value={st.afterSec} min={10} max={86400} step={10} suffix="s waiting" onChange={(v) => upd(i, { afterSec: v })} />
            <Select aria-label="Overflow action" value={st.kind} onChange={(e) => upd(i, { kind: e.target.value as OverflowStep['kind'] })} className="w-48">
              <option value="lower_proficiency">Lower minimum proficiency</option>
              <option value="drop_skill">Drop a skill requirement</option>
              <option value="add_queue">Also offer to another queue</option>
            </Select>
            {st.kind !== 'add_queue' ? (
              <Select aria-label="Skill" value={st.skillId ?? ''} onChange={(e) => upd(i, { skillId: e.target.value })} className="w-44">
                {q.skills.map((s) => (
                  <option key={s.skillId} value={s.skillId}>
                    {skills.find((k) => k.id === s.skillId)?.name}
                  </option>
                ))}
              </Select>
            ) : (
              <Select aria-label="Target queue" value={st.queueId ?? ''} onChange={(e) => upd(i, { queueId: e.target.value })} className="w-48">
                {queues
                  .filter((x) => x.organizationId === q.organizationId && x.id !== q.id)
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
              </Select>
            )}
            {st.kind === 'lower_proficiency' && (
              <>
                <span className="text-xs text-muted">to</span>
                <NumberInput label="New minimum proficiency" value={st.toProficiency ?? 1} min={1} max={5} onChange={(v) => upd(i, { toProficiency: v })} />
              </>
            )}
            <Button variant="ghost" size="icon-sm" className="ml-auto" aria-label={`Remove step ${i + 1}`} onClick={() => onChange(steps.filter((_, j) => j !== i))}>
              <Trash2 />
            </Button>
          </li>
        ))}
      </ol>
    </Section>
  );
}
