import type { Ticket, WfAction, WfActionType, WfCondition, WfField, WfOp, WfTrigger, Workflow } from '@akili/testing';
import { customers, dryRunTickets } from '@akili/testing';
import { Badge, Button, Card, CardBody, CardHeader, Empty, Input, PriorityBadge, Select, Switch, Table, Td, Textarea, Th, TicketStatusBadge, Tooltip, Tr, cn, timeAgo, toast } from '@akili/ui';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { ArrowLeft, Ban, CheckCircle2, ChevronDown, CircleSlash, FlaskConical, Loader2, Plus, Trash2, Workflow as WorkflowIcon, XCircle, Zap } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { LockNote, OrgTag } from '../components/bits';
import { FormRow, Section, TextRow } from '../components/form';
import { Page } from '../components/page';
import { VersionBar, VersionCell, useVersioned } from '../components/versioning';
import { useAdmin, useScope } from '../store';

export const triggerLabel: Record<WfTrigger, string> = {
  'ticket.created': 'A ticket is created',
  'ticket.updated': 'A ticket is updated',
  'ticket.status_changed': 'A ticket’s status changes',
  'sla.warning': 'An SLA clock reaches its warning point',
  'sla.breached': 'An SLA clock breaches',
};
const fieldLabel: Record<WfField, string> = {
  organization: 'Organisation',
  channel: 'Channel',
  priority: 'Priority',
  status: 'Status',
  subject: 'Subject',
  tags: 'Tags',
  category: 'Category',
  queue: 'Queue',
  segment: 'Customer segment',
};
const opLabel: Record<WfOp, string> = { is: 'is', is_not: 'is not', contains: 'contains', not_contains: 'does not contain', starts_with: 'starts with' };
const actionLabel: Record<WfActionType, string> = {
  set_priority: 'Set priority to',
  add_tag: 'Add tag',
  route_to_queue: 'Route to queue',
  set_status: 'Set status to',
  notify: 'Notify',
  send_template: 'Send WhatsApp template',
  escalate: 'Escalate to',
};

const enumValues: Partial<Record<WfField, { value: string; label: string }[]>> = {
  channel: [
    { value: 'web_chat', label: 'Web chat' },
    { value: 'whatsapp', label: 'WhatsApp' },
    { value: 'email', label: 'Email' },
  ],
  priority: ['urgent', 'high', 'normal', 'low'].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) })),
  status: ['new', 'open', 'assigned', 'in_progress', 'pending_customer', 'pending_internal', 'pending_third_party', 'escalated', 'resolved'].map((v) => ({ value: v, label: v.replace(/_/g, ' ') })),
  segment: ['Standard', 'Premium', 'VIP', 'SME'].map((v) => ({ value: v, label: v })),
};

/* ---------------------------------------------------------------- engine */

function fieldValue(t: Ticket, f: WfField): string | string[] {
  switch (f) {
    case 'organization':
      return t.organizationId;
    case 'channel':
      return t.channel;
    case 'priority':
      return t.priority;
    case 'status':
      return t.status;
    case 'subject':
      return t.subject;
    case 'tags':
      return t.tags;
    case 'category':
      return t.category;
    case 'queue':
      return t.queue;
    case 'segment':
      return customers.find((c) => c.id === t.customerId)?.segment ?? 'Standard';
  }
}

export function evalCondition(t: Ticket, c: WfCondition): boolean {
  const v = fieldValue(t, c.field);
  const want = c.value.trim().toLowerCase();
  const arr = (Array.isArray(v) ? v : [v]).map((x) => x.toLowerCase());
  switch (c.op) {
    case 'is':
      return arr.includes(want);
    case 'is_not':
      return !arr.includes(want);
    case 'contains':
      return arr.some((x) => x.includes(want));
    case 'not_contains':
      return !arr.some((x) => x.includes(want));
    case 'starts_with':
      return arr.some((x) => x.startsWith(want));
  }
}

function effect(t: Ticket, a: WfAction, queueName: (id: string) => string): { text: ReactNode; noop?: boolean } {
  switch (a.type) {
    case 'set_priority':
      return t.priority === a.value ? { text: `Priority already ${a.value}`, noop: true } : { text: <>Priority <s className="text-muted">{t.priority}</s> → <b>{a.value}</b></> };
    case 'add_tag':
      return t.tags.includes(a.value) ? { text: `Already tagged “${a.value}”`, noop: true } : { text: <>Add tag <b>{a.value}</b></> };
    case 'route_to_queue':
      return t.queue === queueName(a.value) ? { text: 'Already in that queue', noop: true } : { text: <>Queue <s className="text-muted">{t.queue}</s> → <b>{queueName(a.value)}</b></> };
    case 'set_status':
      return { text: <>Status → <b>{a.value.replace(/_/g, ' ')}</b></> };
    case 'notify':
      return { text: <>Notify <b>{a.value}</b></> };
    case 'send_template':
      return t.channel === 'whatsapp' ? { text: <>Send template <b>{a.value}</b></> } : { text: `Skipped — template only applies on WhatsApp (ticket is ${t.channel.replace('_', ' ')})`, noop: true };
    case 'escalate':
      return { text: <>Escalate to <b>{a.value}</b></> };
  }
}

const sentence = (w: Workflow) => `${triggerLabel[w.trigger]}, and ${w.match === 'all' ? 'all' : 'any'} of ${w.conditions.length} condition${w.conditions.length === 1 ? '' : 's'} match → ${w.actions.map((a) => actionLabel[a.type].replace(/ to$/, '').toLowerCase()).join(', ')}`;

/* ------------------------------------------------------------------ list */

export function WorkflowsPage() {
  const workflows = useAdmin((s) => s.workflows);
  const publish = useAdmin((s) => s.publish);
  const create = useAdmin((s) => s.createEntity);
  const scope = useAdmin((s) => s.orgScope);
  const { inScope } = useScope();
  const navigate = useNavigate();
  return (
    <Page
      title="Workflows"
      description="Trigger → condition → action rules for the ticket lifecycle. Dry-run any rule against recent tickets before it goes live."
      actions={
        <Button
          size="sm"
          variant="primary"
          onClick={() => {
            const id = `wf_${Date.now().toString(36)}`;
            create('workflows', { id, name: 'New workflow', organizationId: scope === 'all' ? 'tenant' : scope, description: '', trigger: 'ticket.created', match: 'all', conditions: [{ id: 'c1', field: 'subject', op: 'contains', value: '' }], actions: [{ id: 'a1', type: 'add_tag', value: '' }], enabled: false, runs7d: 0 });
            navigate({ to: `/workflows/${id}` });
          }}
        >
          <Plus />
          New workflow
        </Button>
      }
    >
      <Card>
        <Table>
          <thead>
            <tr>
              <Th>Workflow</Th>
              <Th>Organisation</Th>
              <Th>Rule</Th>
              <Th className="text-right">Runs · 7 d</Th>
              <Th>Enabled</Th>
              <Th>Version</Th>
            </tr>
          </thead>
          <tbody>
            {workflows
              .filter((w) => inScope(w.organizationId))
              .map((w) => (
                <Tr key={w.id} className="cursor-pointer" onClick={() => navigate({ to: `/workflows/${w.id}` })}>
                  <Td>
                    <Link to={`/workflows/${w.id}`} className="text-[13px] font-medium text-fg hover:underline" onClick={(e) => e.stopPropagation()}>
                      {w.name}
                    </Link>
                    <div className="max-w-md truncate text-xs text-muted">{w.description}</div>
                  </Td>
                  <Td>
                    <OrgTag id={w.organizationId} short />
                  </Td>
                  <Td className="max-w-md text-xs text-muted">{sentence(w)}</Td>
                  <Td className="text-right text-xs tabular text-fg">
                    {w.runs7d}
                    {w.lastRunAt && <div className="text-[11px] text-faint">last {timeAgo(w.lastRunAt)}</div>}
                  </Td>
                  <Td onClick={(e) => e.stopPropagation()}>
                    <Switch
                      aria-label={`${w.name} enabled`}
                      checked={w.enabled}
                      onCheckedChange={(v) => {
                        const ver = publish('workflows', w.id, { ...w, enabled: v }, v ? 'Enabled' : 'Disabled');
                        toast(`${w.name} ${v ? 'enabled' : 'disabled'}`, { body: `Published v${ver} · live in seconds`, tone: 'good' });
                      }}
                    />
                  </Td>
                  <Td>
                    <VersionCell meta={w.meta} />
                  </Td>
                </Tr>
              ))}
          </tbody>
        </Table>
      </Card>
    </Page>
  );
}

/* ---------------------------------------------------------------- editor */

export function WorkflowEditorPage() {
  const { workflowId } = useParams({ strict: false }) as { workflowId: string };
  const { form, patch, dirty, reset, entity } = useVersioned('workflows', workflowId);
  const orgs = useAdmin((s) => s.orgs);
  const queues = useAdmin((s) => s.queues);
  const whatsapp = useAdmin((s) => s.whatsapp);
  const templates = [...new Set(whatsapp.flatMap((w) => w.templates.filter((t) => t.status === 'approved').map((t) => t.name)))];
  if (!form || !entity) {
    return (
      <Page title="Workflow not found">
        <Empty icon={<WorkflowIcon />} title="This workflow doesn’t exist" />
      </Page>
    );
  }
  const w = form;
  const setCond = (i: number, p: Partial<WfCondition>) => patch({ conditions: w.conditions.map((c, j) => (j === i ? { ...c, ...p } : c)) });
  const setAct = (i: number, p: Partial<WfAction>) => patch({ actions: w.actions.map((c, j) => (j === i ? { ...c, ...p } : c)) });
  const uniqTemplates = Array.from(new Set(templates));

  const valueInput = (c: WfCondition, i: number) => {
    if (c.field === 'organization')
      return (
        <Select aria-label="Value" value={c.value} onChange={(e) => setCond(i, { value: e.target.value })} className="w-52">
          {orgs.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </Select>
      );
    if (c.field === 'queue')
      return (
        <Select aria-label="Value" value={c.value} onChange={(e) => setCond(i, { value: e.target.value })} className="w-52">
          {queues.map((q) => (
            <option key={q.id} value={q.name}>
              {q.name}
            </option>
          ))}
        </Select>
      );
    const ev = enumValues[c.field];
    if (ev)
      return (
        <Select aria-label="Value" value={c.value} onChange={(e) => setCond(i, { value: e.target.value })} className="w-52">
          {ev.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      );
    return <Input aria-label="Value" value={c.value} onChange={(e) => setCond(i, { value: e.target.value })} className="w-52" placeholder="value" />;
  };

  const actionValue = (a: WfAction, i: number) => {
    if (a.type === 'route_to_queue')
      return (
        <Select aria-label="Queue" value={a.value} onChange={(e) => setAct(i, { value: e.target.value })} className="w-60">
          {queues.map((q) => (
            <option key={q.id} value={q.id}>
              {q.name}
            </option>
          ))}
        </Select>
      );
    if (a.type === 'set_priority' || a.type === 'set_status')
      return (
        <Select aria-label="Value" value={a.value} onChange={(e) => setAct(i, { value: e.target.value })} className="w-60">
          {(a.type === 'set_priority' ? enumValues.priority : enumValues.status)!.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      );
    if (a.type === 'send_template')
      return (
        <Select aria-label="Template" value={a.value} onChange={(e) => setAct(i, { value: e.target.value })} className="w-60">
          {uniqTemplates.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </Select>
      );
    return <Input aria-label="Value" value={a.value} onChange={(e) => setAct(i, { value: e.target.value })} className="w-60" />;
  };

  const kw = (s: string) => <span className="w-14 shrink-0 text-xs font-bold uppercase tracking-wide text-primary">{s}</span>;

  return (
    <Page
      loadKey={`wf-${workflowId}`}
      eyebrow={
        <Link to="/workflows" className="inline-flex items-center gap-1 hover:text-fg">
          <ArrowLeft className="size-3.5" aria-hidden />
          Workflows
        </Link>
      }
      title={
        <span className="flex items-center gap-3">
          {w.name}
          <OrgTag id={w.organizationId} className="text-sm" />
          {!w.enabled && <Badge tone="outline">Disabled</Badge>}
        </span>
      }
      description={w.description || 'No description yet.'}
    >
      <VersionBar kind="workflows" id={w.id} form={form} dirty={dirty} onReset={reset} />
      <div className="grid gap-4 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Section title="Rule" icon={<WorkflowIcon />} bodyClassName="py-3">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {kw('When')}
                <Select aria-label="Trigger" value={w.trigger} onChange={(e) => patch({ trigger: e.target.value as WfTrigger })} className="w-80">
                  {Object.entries(triggerLabel).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  {kw('If')}
                  <Select aria-label="Match mode" value={w.match} onChange={(e) => patch({ match: e.target.value as Workflow['match'] })} className="w-24">
                    <option value="all">all</option>
                    <option value="any">any</option>
                  </Select>
                  <span className="text-[13px] text-muted">of these are true</span>
                </div>
                <ul className="ml-16 mt-2 space-y-2 border-l-2 border-border pl-3">
                  {w.conditions.map((c, i) => (
                    <li key={c.id} className="flex flex-wrap items-center gap-2">
                      {i > 0 && <span className="w-8 text-[11px] font-semibold uppercase text-faint">{w.match === 'all' ? 'and' : 'or'}</span>}
                      <Select aria-label="Field" value={c.field} onChange={(e) => setCond(i, { field: e.target.value as WfField, value: '' })} className="w-44">
                        {Object.entries(fieldLabel).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </Select>
                      <Select aria-label="Operator" value={c.op} onChange={(e) => setCond(i, { op: e.target.value as WfOp })} className="w-40">
                        {Object.entries(opLabel).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </Select>
                      {valueInput(c, i)}
                      <Button variant="ghost" size="icon-sm" aria-label="Remove condition" onClick={() => patch({ conditions: w.conditions.filter((_, j) => j !== i) })}>
                        <Trash2 />
                      </Button>
                    </li>
                  ))}
                  <li>
                    <Button size="xs" variant="secondary" onClick={() => patch({ conditions: [...w.conditions, { id: `c${Date.now()}`, field: 'priority', op: 'is', value: 'high' }] })}>
                      <Plus className="!size-3" />
                      Add condition
                    </Button>
                  </li>
                </ul>
              </div>
              <div>
                <div className="flex items-center gap-2">{kw('Then')}</div>
                <ul className="ml-16 mt-2 space-y-2 border-l-2 border-primary/40 pl-3">
                  {w.actions.map((a, i) => (
                    <li key={a.id} className="flex flex-wrap items-center gap-2">
                      <Select aria-label="Action" value={a.type} onChange={(e) => setAct(i, { type: e.target.value as WfActionType, value: '' })} className="w-56">
                        {Object.entries(actionLabel).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </Select>
                      {actionValue(a, i)}
                      <Button variant="ghost" size="icon-sm" aria-label="Remove action" onClick={() => patch({ actions: w.actions.filter((_, j) => j !== i) })}>
                        <Trash2 />
                      </Button>
                    </li>
                  ))}
                  <li>
                    <Button size="xs" variant="secondary" onClick={() => patch({ actions: [...w.actions, { id: `a${Date.now()}`, type: 'notify', value: 'Team leader' }] })}>
                      <Plus className="!size-3" />
                      Add action
                    </Button>
                  </li>
                </ul>
              </div>
            </div>
          </Section>
          <Section title="Details">
            <TextRow label="Name" value={w.name} onChange={(v) => patch({ name: v })} />
            <FormRow label="Description" htmlFor="wf-desc">
              <Textarea id="wf-desc" rows={2} value={w.description} onChange={(e) => patch({ description: e.target.value })} />
            </FormRow>
            <FormRow label="Organisation" htmlFor="wf-org">
              <Select id="wf-org" value={w.organizationId} onChange={(e) => patch({ organizationId: e.target.value })} className="max-w-sm">
                <option value="tenant">Tenant-wide</option>
                {orgs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </Select>
            </FormRow>
            <FormRow label="Enabled" hint="Disabled workflows are kept and versioned but never run.">
              <Switch aria-label="Enabled" checked={w.enabled} onCheckedChange={(v) => patch({ enabled: v })} />
            </FormRow>
            <div className="py-3">
              <LockNote title="Guard-rails on automation">Workflows cannot set engine-owned timestamps, cannot auto-close a ticket that carries a regulatory flag, and every status change they make is audited like a human’s (Annex A §A.5.4).</LockNote>
            </div>
          </Section>
        </div>
        <DryRun w={w} />
      </div>
    </Page>
  );
}

function DryRun({ w }: { w: Workflow }) {
  const queues = useAdmin((s) => s.queues);
  const [state, setState] = useState<'idle' | 'running' | 'done'>('idle');
  const [snapshot, setSnapshot] = useState<Workflow | null>(null);
  const [showMiss, setShowMiss] = useState(false);
  const queueName = (id: string) => queues.find((q) => q.id === id)?.name ?? id;
  const tickets = dryRunTickets.filter((t) => w.organizationId === 'tenant' || t.organizationId === w.organizationId);
  const rule = snapshot ?? w;
  const results = tickets.map((t) => {
    const checks = rule.conditions.map((c) => evalCondition(t, c));
    const match = rule.conditions.length === 0 ? false : rule.match === 'all' ? checks.every(Boolean) : checks.some(Boolean);
    return { t, checks, match, effects: match ? rule.actions.map((a) => effect(t, a, queueName)) : [] };
  });
  const matched = results.filter((r) => r.match);
  const missed = results.filter((r) => !r.match);
  const changes = matched.reduce((a, r) => a + r.effects.filter((e) => !e.noop).length, 0);
  const stale = state === 'done' && snapshot && JSON.stringify(snapshot) !== JSON.stringify(w);

  return (
    <Card className="self-start 2xl:sticky 2xl:top-16">
      <CardHeader
        icon={<FlaskConical />}
        title="Dry-run"
        description={`Simulate against the ${tickets.length} most recent tickets. Nothing is changed and nothing is sent.`}
        actions={
          <Button
            size="sm"
            variant={state === 'done' && !stale ? 'secondary' : 'primary'}
            disabled={state === 'running'}
            onClick={() => {
              setState('running');
              setTimeout(() => {
                setSnapshot(structuredClone(w));
                setState('done');
              }, 900);
            }}
          >
            {state === 'running' ? <Loader2 className="animate-spin" /> : <Zap />}
            {state === 'running' ? 'Simulating…' : state === 'done' ? 'Run again' : 'Run dry-run'}
          </Button>
        }
        className="border-b border-border pb-3"
      />
      <CardBody className="pt-3">
        {state !== 'done' ? (
          <Empty icon={<FlaskConical />} title={state === 'running' ? 'Evaluating conditions…' : 'See what this rule would do'}>
            Each ticket is evaluated as if it had just fired “{triggerLabel[w.trigger].toLowerCase()}”.
          </Empty>
        ) : (
          <>
            {stale && <div className="mb-3 rounded-md border border-warn/40 bg-warn-soft px-3 py-2 text-xs text-warn">The rule changed since this run. Run again to refresh.</div>}
            <div className="mb-3 flex flex-wrap items-center gap-2 text-[13px]">
              <Badge tone={matched.length ? 'primary' : 'neutral'} className="text-xs">
                {matched.length} of {tickets.length} would match
              </Badge>
              <span className="text-muted">
                {changes} change{changes === 1 ? '' : 's'} · {matched.length ? `${Math.round((matched.length / tickets.length) * 100)}% of recent volume` : 'no tickets affected'}
              </span>
            </div>
            {matched.length > 0 && (
              <Table className="text-xs">
                <thead>
                  <tr>
                    <Th>Ticket</Th>
                    <Th>Conditions</Th>
                    <Th>Would do</Th>
                  </tr>
                </thead>
                <tbody>
                  {matched.map((r) => (
                    <Tr key={r.t.id}>
                      <Td className="max-w-56 align-top">
                        <div className="font-medium text-fg">
                          #{r.t.number} <span className="font-normal">{r.t.subject}</span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          <OrgTag id={r.t.organizationId} short />
                          <PriorityBadge priority={r.t.priority} />
                          <TicketStatusBadge status={r.t.status} />
                        </div>
                      </Td>
                      <Td className="align-top">
                        <span className="flex gap-0.5">
                          {r.checks.map((ok, i) => (
                            <Tooltip key={i} content={`${fieldLabel[rule.conditions[i].field]} ${opLabel[rule.conditions[i].op]} “${rule.conditions[i].value}”: ${ok ? 'true' : 'false'}`}>
                              <span tabIndex={0}>{ok ? <CheckCircle2 className="size-4 text-good" aria-label="true" /> : <CircleSlash className="size-4 text-faint" aria-label="false" />}</span>
                            </Tooltip>
                          ))}
                        </span>
                      </Td>
                      <Td className="align-top">
                        <ul className="space-y-0.5">
                          {r.effects.map((e, i) => (
                            <li key={i} className={cn('flex items-start gap-1', e.noop ? 'text-faint' : 'text-fg')}>
                              {e.noop ? <Ban className="mt-0.5 size-3 shrink-0" aria-hidden /> : <Zap className="mt-0.5 size-3 shrink-0 text-primary" aria-hidden />}
                              <span>{e.text}</span>
                            </li>
                          ))}
                        </ul>
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            )}
            <button className="mt-3 inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-muted hover:text-fg" onClick={() => setShowMiss((v) => !v)} aria-expanded={showMiss}>
              <ChevronDown className={cn('size-3.5 transition-transform', showMiss && 'rotate-180')} aria-hidden />
              {missed.length} not matched
            </button>
            {showMiss && (
              <ul className="mt-2 divide-y divide-border rounded-md border border-border text-xs">
                {missed.map((r) => {
                  const firstFail = r.checks.findIndex((x) => !x);
                  const c = rule.conditions[firstFail];
                  return (
                    <li key={r.t.id} className="flex items-center gap-2 px-2.5 py-1.5">
                      <XCircle className="size-3.5 shrink-0 text-faint" aria-hidden />
                      <span className="min-w-0 flex-1 truncate text-fg">
                        #{r.t.number} {r.t.subject}
                      </span>
                      <span className="shrink-0 text-muted">{c ? `${fieldLabel[c.field]} ${opLabel[c.op]} “${c.value}” is false` : 'No condition true'}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </CardBody>
    </Card>
  );
}
