import type { AiAgentConfig, Channel, PromptVersion } from '@akili/testing';
import { languageRegistry } from '@akili/testing';
import { AiBadge, Badge, Button, Card, CardBody, CardHeader, ChannelIcon, Dialog, DialogContent, DialogFooter, Empty, Segmented, Select, Switch, Table, Td, Textarea, Th, TierPill, Tooltip, Tr, buttonVariants, channelMeta, cn, timeAgo, toast } from '@akili/ui';
import { Link, useParams } from '@tanstack/react-router';
import { ArrowLeft, ArrowUpCircle, Bot, CheckCircle2, Coins, FlaskConical, Gauge, Globe, Loader2, Lock, MessageSquareQuote, RotateCcw, Shield, Sparkles, Wrench, XCircle } from 'lucide-react';
import { useState } from 'react';
import { SHOW_UNBUILT } from '../lib/live';
import { KV, LockNote, Meter, OrgTag, usd } from '../components/bits';
import { FormRow, NumberInput, Section, Slider, TextRow } from '../components/form';
import { Page } from '../components/page';
import { VersionBar, VersionStatus, useVersioned } from '../components/versioning';
import { useAdmin, useScope } from '../store';

const CHANNELS: Channel[] = ['web_chat', 'whatsapp', 'email'];

export function AiAgentsPage() {
  const agents = useAdmin((s) => s.aiAgents);
  const { inScope } = useScope();
  return (
    <Page title="AI agents" description="One AI agent per organisation. Persona, pinned prompt version, confidence thresholds, channels and budget — all versioned. Disclosure is always on.">
      <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        {agents
          .filter((a) => inScope(a.organizationId))
          .map((a) => (
            <AgentCard key={a.id} a={a} />
          ))}
      </div>
    </Page>
  );
}

function AgentCard({ a }: { a: AiAgentConfig }) {
  const org = useAdmin((s) => s.orgs.find((o) => o.id === a.organizationId));
  return (
    <Card className="flex flex-col">
      <div className="flex items-start gap-3 p-4">
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: org?.color }} aria-hidden>
          <Bot className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Link to={`/ai/agents/${a.id}`} className="text-[15px] font-semibold text-fg hover:underline">
              {a.name}
            </Link>
            <AiBadge />
          </div>
          <OrgTag id={a.organizationId} />
        </div>
        <VersionStatus meta={a.meta} />
      </div>
      <div className="px-4 text-xs leading-relaxed text-muted line-clamp-2">{a.persona}</div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 border-t border-border px-4 py-3 text-xs">
        <div>
          <dt className="text-muted">Prompt</dt>
          <dd className="font-mono text-[12px] font-medium text-fg">
            {a.promptName}@{a.pinnedVersion}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Model route</dt>
          <dd className="font-mono text-[12px] font-medium text-fg">{a.modelRoute}</dd>
        </div>
        <div className="mt-2">
          <dt className="text-muted">Channels</dt>
          <dd className="mt-0.5 flex gap-1.5">
            {a.channels.map((c) => (
              <ChannelIcon key={c} channel={c} />
            ))}
          </dd>
        </div>
        <div className="mt-2">
          <dt className="text-muted">Containment · 30 d</dt>
          <dd className="font-medium text-fg">{Math.round(a.containment * 100)}%</dd>
        </div>
      </dl>
      <div className="mt-auto border-t border-border px-4 py-3">
        <div className="mb-1 flex justify-between text-xs">
          <span className="text-muted">Budget this month</span>
          <span className="font-medium tabular text-fg">
            {usd(a.spentUsd, 0)} / {usd(a.monthlyBudgetUsd, 0)}
          </span>
        </div>
        <Meter value={a.spentUsd} max={a.monthlyBudgetUsd} warnAt={a.softWarnPct / 100} label={`${a.name} budget`} />
      </div>
      <div className="flex items-center justify-between border-t border-border px-4 py-2.5">
        <span className="text-xs text-muted">{a.meta.status === 'draft' ? `Draft v${a.meta.version} — v${a.meta.liveVersion} live` : `Updated ${timeAgo(a.meta.updatedAt)}`}</span>
        <Link to={`/ai/agents/${a.id}`} className={buttonVariants({ size: 'xs', variant: a.meta.status === 'draft' ? 'primary' : 'secondary' })}>
          {a.meta.status === 'draft' ? 'Review & publish' : 'Configure'}
        </Link>
      </div>
    </Card>
  );
}

/* ================================================================== editor */

export function AiAgentEditorPage() {
  const { agentId } = useParams({ strict: false }) as { agentId: string };
  const { form, patch, dirty, reset, entity } = useVersioned('aiAgents', agentId);
  const tools = useAdmin((s) => s.tools);
  const langPolicy = useAdmin((s) => s.languages.find((l) => l.organizationId === entity?.organizationId));
  const kbs = useAdmin((s) => s.knowledgeBases);
  const publish = useAdmin((s) => s.publish);
  const [promote, setPromote] = useState<{ v: PromptVersion; rollback: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  if (!form || !entity) {
    return (
      <Page title="AI agent not found">
        <Empty icon={<Bot />} title="This AI agent doesn’t exist" />
      </Page>
    );
  }
  const a = form;
  const orgTools = tools.filter((t) => t.organizationId === a.organizationId || t.organizationId === 'tenant');
  const aiLangs = Object.entries(langPolicy?.modes ?? {}).filter(([, m]) => m === 'ai_and_human');

  return (
    <Page
      loadKey={`agent-${agentId}`}
      eyebrow={
        <Link to="/ai/agents" className="inline-flex items-center gap-1 hover:text-fg">
          <ArrowLeft className="size-3.5" aria-hidden />
          AI agents
        </Link>
      }
      title={
        <span className="flex items-center gap-3">
          {a.name}
          <AiBadge label="AI agent" />
          <OrgTag id={a.organizationId} className="text-sm" />
        </span>
      }
      description={`Prompt ${a.promptName}@${entity.pinnedVersion} on ${a.modelRoute} · ${a.conversations30d.toLocaleString()} conversations in 30 days · ${Math.round(a.containment * 100)}% contained`}
    >
      <VersionBar
        kind="aiAgents"
        id={a.id}
        form={a.status === 'draft' ? { ...form, status: 'live' } : form}
        dirty={dirty}
        onReset={reset}
      />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <Section title="Identity" icon={<Sparkles />}>
            <TextRow label="Name" hint="Shown to customers in the disclosure and chat header." value={a.name} onChange={(v) => patch({ name: v })} />
            {SHOW_UNBUILT && (
              <FormRow label="Persona" htmlFor="ai-persona" hint="Behavioural brief. Compiled into the pinned prompt at runtime — never free-text in code.">
              <Textarea id="ai-persona" rows={4} value={a.persona} onChange={(e) => patch({ persona: e.target.value })} />
            </FormRow>
            )}
            {SHOW_UNBUILT && (
              <FormRow label="Tone">
              <Segmented label="Tone" value={a.tone} onChange={(v) => patch({ tone: v })} options={[{ value: 'warm', label: 'Warm' }, { value: 'neutral', label: 'Neutral' }, { value: 'formal', label: 'Formal' }]} />
            </FormRow>
            )}
          </Section>

          <Section title="AI disclosure" icon={<MessageSquareQuote />} description="Every AI-led conversation opens with this line, logged to the disclosure ledger with exact text and timestamp.">
            <FormRow label="Disclosure" hint="Mandatory on every channel.">
              <div className="flex items-center gap-3">
                <Switch checked disabled aria-label="AI disclosure (always on)" />
                <span className="inline-flex items-center gap-1 text-xs font-medium text-fg">
                  <Lock className="size-3.5" aria-hidden />
                  Always on
                </span>
              </div>
              <LockNote className="mt-2" title="Cannot be disabled">
                EU AI Act Art. 50 requires people to be told they are interacting with AI. Not tenant-disableable — only the wording is configurable, from the approved set below.
              </LockNote>
            </FormRow>
            <FormRow label="Approved wording" hint="Wording options are pre-approved by compliance. Pick one.">
              <div role="radiogroup" aria-label="Disclosure wording" className="space-y-2">
                {a.disclosureOptions.map((d) => (
                  <button
                    key={d}
                    type="button"
                    role="radio"
                    aria-checked={a.disclosure === d}
                    onClick={() => patch({ disclosure: d })}
                    className={cn('flex w-full cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-left text-[13px] transition-colors', a.disclosure === d ? 'border-primary bg-primary-soft/50' : 'border-border hover:bg-surface-2')}
                  >
                    <span className={cn('mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full border', a.disclosure === d ? 'border-primary' : 'border-border-strong')} aria-hidden>
                      {a.disclosure === d && <span className="size-2 rounded-full bg-primary" />}
                    </span>
                    <span className="text-fg">“{d}”</span>
                  </button>
                ))}
              </div>
            </FormRow>
          </Section>

          <Section title={SHOW_UNBUILT ? 'Model & prompt' : 'Model'} icon={<FlaskConical />} description={!SHOW_UNBUILT ? undefined : 'Production traffic uses the pinned version. Promotion is gated on a passing evaluation; rollback is one click.'}>
            <FormRow label="Model route" htmlFor="ai-route" hint="Balanced suits most support work. Premium is the most capable model and costs about twice as much; economy is the cheapest. A refused request goes to a person, never to another model.">
              <Select id="ai-route" value={a.modelRoute} onChange={(e) => patch({ modelRoute: e.target.value })} className="w-64 text-[13px]">
                <option value="gw-llm/balanced">Balanced (default)</option>
                <option value="gw-llm/economy">Economy (lowest cost)</option>
                <option value="gw-llm/premium">Premium (highest cost)</option>
              </Select>
            </FormRow>
            {SHOW_UNBUILT && (
              <div className="-mx-4 border-t border-border">
              <Table>
                <thead>
                  <tr>
                    <Th>Prompt version</Th>
                    <Th>Change</Th>
                    <Th>Evaluation</Th>
                    <Th className="text-right">Action</Th>
                  </tr>
                </thead>
                <tbody>
                  {a.promptVersions.map((v) => {
                    const pinned = v.version === entity.pinnedVersion;
                    const newer = v.version > entity.pinnedVersion;
                    return (
                      <Tr key={v.version} className={cn(pinned && 'bg-primary-soft/40')}>
                        <Td className="whitespace-nowrap">
                          <span className="font-mono text-[12.5px] font-medium text-fg">
                            {a.promptName}@{v.version}
                          </span>
                          {pinned && (
                            <Badge tone="primary" className="ml-2">
                              Pinned · live
                            </Badge>
                          )}
                          <div className="text-[11px] text-muted">
                            {v.author} · {timeAgo(v.at)}
                          </div>
                        </Td>
                        <Td className="text-xs text-fg">{v.changelog}</Td>
                        <Td>
                          <EvalBadge e={v.eval} />
                        </Td>
                        <Td className="text-right">
                          {pinned ? (
                            <span className="text-xs text-faint">Current</span>
                          ) : v.eval !== 'pass' ? (
                            <Tooltip content={v.eval === 'fail' ? 'Promotion blocked — evaluation failed. See Evaluations.' : 'Promotion available once the evaluation passes.'}>
                              <span tabIndex={0} className="inline-flex items-center gap-1 text-xs text-muted">
                                <Lock className="size-3" aria-hidden />
                                Blocked
                              </span>
                            </Tooltip>
                          ) : (
                            <Button size="xs" variant={newer ? 'primary' : 'secondary'} disabled={dirty} title={dirty ? 'Save or discard your changes first' : undefined} onClick={() => setPromote({ v, rollback: !newer })}>
                              {newer ? <ArrowUpCircle className="!size-3.5" /> : <RotateCcw className="!size-3.5" />}
                              {newer ? 'Promote' : 'Roll back'}
                            </Button>
                          )}
                        </Td>
                      </Tr>
                    );
                  })}
                </tbody>
              </Table>
            </div>
            )}
          </Section>

          <Section title="Confidence thresholds" icon={<Gauge />} description="Below the threshold the AI hands over (trigger 5). Calibrated confidence with a declared basis — never hard-coded.">
            <FormRow label="Resolution-bearing turn" hint="Default 0.62. A higher value hands over sooner.">
              <Slider label="Resolution confidence threshold" value={a.thresholds.resolution} min={0.4} max={0.95} step={0.01} onChange={(v) => patch({ thresholds: { ...a.thresholds, resolution: v } })} marks={[{ at: 0.62, label: 'default 0.62' }]} />
            </FormRow>
            {SHOW_UNBUILT && (
              <FormRow label="Turn with a Tier 1/2 tool" hint="Default 0.75. Applies when the turn reads sensitive data or writes.">
              <Slider label="Tool-turn confidence threshold" value={a.thresholds.tool} min={0.5} max={0.95} step={0.01} onChange={(v) => patch({ thresholds: { ...a.thresholds, tool: v } })} marks={[{ at: 0.75, label: 'default 0.75' }]} />
            </FormRow>
            )}
            {SHOW_UNBUILT && (
              <FormRow label="T3 languages" hint="Translation-mediated languages escalate sooner. The raise is added to both thresholds.">
              <NumberInput label="T3 threshold raise" value={a.t3Raise} min={0} max={0.2} step={0.01} onChange={(v) => patch({ t3Raise: v })} suffix={`→ ${(a.thresholds.resolution + a.t3Raise).toFixed(2)} / ${(a.thresholds.tool + a.t3Raise).toFixed(2)}`} />
            </FormRow>
            )}
          </Section>

          <Section title="Channels" icon={<Globe />}>
            {CHANNELS.map((c) => (
              <FormRow key={c} label={<ChannelIcon channel={c} withLabel className="text-fg [&_span]:text-[13px] [&_span]:font-medium" />} hint={c === 'email' ? 'Draft-for-approval only at MVP — a human approves every AI email before it is sent.' : c === 'whatsapp' ? 'Service conversations; templates outside the 24 h window.' : 'Web widget on the organisation’s allowed domains.'}>
                <div className="flex items-center gap-3">
                  <Switch aria-label={`AI on ${channelMeta[c].label}`} checked={a.channels.includes(c)} onCheckedChange={(on) => patch({ channels: on ? [...a.channels, c] : a.channels.filter((x) => x !== c) })} />
                  <span className="text-xs text-muted">{a.channels.includes(c) ? (c === 'email' ? 'On · drafts for approval' : 'On') : 'Off'}</span>
                </div>
              </FormRow>
            ))}
            {SHOW_UNBUILT && (
              <FormRow label="Voice" hint="Voice and WebRTC arrive in V1.">
              <div className="flex items-center gap-3">
                <Switch aria-label="AI on voice (V1)" checked={false} disabled />
                <Badge tone="outline">V1</Badge>
              </div>
            </FormRow>
            )}
          </Section>

          {SHOW_UNBUILT && (
            <Section title="Tools" icon={<Wrench />} description="Which registered tools this agent may call. Autonomy per tier is set in the tool registry.">
            <ul className="divide-y divide-border">
              {orgTools.map((t) => {
                const on = a.toolIds.includes(t.id);
                const t4 = t.tier === 4;
                return (
                  <li key={t.id} className="flex items-center gap-3 py-2.5">
                    <Badge tone={t.tier <= 1 ? 'good' : t.tier === 2 ? 'info' : t.tier === 3 ? 'warn' : 'critical'} className="w-14 justify-center">
                      Tier {t.tier}
                    </Badge>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-medium text-fg">{t.name}</div>
                      <div className="truncate font-mono text-[11px] text-muted">{t.key}</div>
                    </div>
                    {t4 ? (
                      <span className="inline-flex items-center gap-1 text-xs text-muted">
                        <Lock className="size-3" aria-hidden />
                        Never available to AI
                      </span>
                    ) : (
                      <>
                        <span className="text-xs text-muted">{t.tier === 3 ? (t.autonomous && t.ceiling ? `Autonomous ≤ ${t.ceiling.currency} ${t.ceiling.amount.toLocaleString()}` : 'Needs human approval') : t.tier === 0 ? 'Autonomous' : 'Needs verified customer'}</span>
                        <Switch aria-label={`Allow ${t.name}`} checked={on} onCheckedChange={(v) => patch({ toolIds: v ? [...a.toolIds, t.id] : a.toolIds.filter((x) => x !== t.id) })} />
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          </Section>
          )}

          <Section title="Budget" icon={<Coins />} description={!SHOW_UNBUILT ? 'Every model call is attributed to this organisation. At the budget, conversations go to people.' : 'Every model call is attributed and budgeted. Hitting the cap never fails a customer.'}>
            <FormRow label="Monthly budget" hint="USD, this organisation.">
              <NumberInput label="Monthly budget USD" value={a.monthlyBudgetUsd} min={0} step={50} onChange={(v) => patch({ monthlyBudgetUsd: v })} suffix="USD / month" />
            </FormRow>
            {SHOW_UNBUILT && (
              <FormRow label="Soft warning" hint="Notify the AI operator at this share of budget.">
              <Slider label="Soft warning percent" value={a.softWarnPct} min={50} max={95} step={5} onChange={(v) => patch({ softWarnPct: v })} format={(v) => `${v}%`} />
            </FormRow>
            )}
            {SHOW_UNBUILT && (
              <FormRow label="At the hard stop">
              <Segmented
                label="Hard stop behaviour"
                value={a.hardStop}
                onChange={(v) => patch({ hardStop: v })}
                options={[
                  { value: 'degrade', label: 'Degrade to economy model' },
                  { value: 'handover', label: 'Hand over to humans' },
                ]}
              />
            </FormRow>
            )}
          </Section>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-16 xl:self-start">
          <DisclosurePreview a={a} />
          <Card>
            <CardHeader title="This month" />
            <CardBody>
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-muted">Spend</span>
                <span className="font-medium tabular text-fg">
                  {usd(a.spentUsd)} of {usd(a.monthlyBudgetUsd, 0)}
                </span>
              </div>
              <Meter value={a.spentUsd} max={a.monthlyBudgetUsd} warnAt={a.softWarnPct / 100} label="Spend this month" />
              <dl className="mt-3 divide-y divide-border">
                <KV k="Conversations (30 d)">{a.conversations30d.toLocaleString()}</KV>
                <KV k="Contained">{Math.round(a.containment * 100)}%</KV>
                <KV k="Knowledge">{a.knowledgeBaseIds.map((k) => kbs.find((x) => x.id === k)?.name).join(', ')}</KV>
                {SHOW_UNBUILT && (
                  <KV k="Tools allowed">{a.toolIds.length}</KV>
                )}
              </dl>
            </CardBody>
          </Card>
          {SHOW_UNBUILT && (
          <Card>
            <CardHeader
              title="AI languages"
              description="From the language policy and tier registry"
              actions={
                <Link to="/ai/languages" className={buttonVariants({ size: 'xs', variant: 'ghost' })}>
                  Edit
                </Link>
              }
            />
            <CardBody>
              <ul className="space-y-1.5">
                {aiLangs.map(([code]) => {
                  const l = languageRegistry.find((x) => x.code === code);
                  return (
                    <li key={code} className="flex items-center justify-between text-xs">
                      <span className="text-fg">
                        {l?.name} <span className="font-mono text-faint">{code}</span>
                      </span>
                      {l && <TierPill tier={l.tier_text} />}
                    </li>
                  );
                })}
              </ul>
            </CardBody>
          </Card>
          )}
          <Card>
            <CardBody className="pt-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-fg">
                <Shield className="size-3.5" aria-hidden />
                Always enforced, whatever the config
              </div>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs text-muted">
                <li>Explicit request for a person is honoured immediately</li>
                <li>Guardrail interrupts pre-empt generation</li>
                <li>Factual claims need a tool call or citation</li>
                <li>Tier 4 actions are never autonomous</li>
              </ul>
            </CardBody>
          </Card>
        </aside>
      </div>

      <Dialog open={!!promote} onOpenChange={(o) => !o && !busy && setPromote(null)}>
        {promote && (
          <DialogContent title={promote.rollback ? `Roll back to ${a.promptName}@${promote.v.version}` : `Promote ${a.promptName}@${promote.v.version}`} description="Production traffic switches to this version within seconds. No deployment.">
            <dl className="divide-y divide-border rounded-md border border-border px-3">
              <KV k="From">
                <span className="font-mono">
                  {a.promptName}@{entity.pinnedVersion}
                </span>
              </KV>
              <KV k="To">
                <span className="font-mono">
                  {a.promptName}@{promote.v.version}
                </span>
              </KV>
              <KV k="Evaluation">
                <EvalBadge e={promote.v.eval} />
              </KV>
              <KV k="Change">{promote.v.changelog}</KV>
            </dl>
            <p className="mt-3 text-xs text-muted">In-flight conversations finish on the current version; new conversations use the new one. Ledger lines carry the prompt version, so billing stays explainable.</p>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setPromote(null)} disabled={busy}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  setTimeout(() => {
                    const v = publish('aiAgents', a.id, { ...entity, pinnedVersion: promote.v.version, status: 'live' }, `${promote.rollback ? 'Rolled back' : 'Promoted'} prompt to ${a.promptName}@${promote.v.version}`, promote.rollback ? 'prompt.rolled_back' : 'prompt.promoted');
                    toast(`${promote.rollback ? 'Rolled back' : 'Promoted'} to ${a.promptName}@${promote.v.version}`, { body: `Published v${v} · live in seconds · no deployment`, tone: 'good', ms: 5000 });
                    setBusy(false);
                    setPromote(null);
                  }, 800);
                }}
              >
                {busy ? <Loader2 className="animate-spin" /> : promote.rollback ? <RotateCcw /> : <ArrowUpCircle />}
                {busy ? 'Switching traffic…' : promote.rollback ? 'Roll back' : 'Promote'}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </Page>
  );
}

export function EvalBadge({ e }: { e: PromptVersion['eval'] }) {
  if (e === 'pass')
    return (
      <Badge tone="good">
        <CheckCircle2 aria-hidden />
        Passed
      </Badge>
    );
  if (e === 'fail')
    return (
      <Badge tone="critical">
        <XCircle aria-hidden />
        Failed
      </Badge>
    );
  if (e === 'running')
    return (
      <Badge tone="info">
        <Loader2 className="animate-spin" aria-hidden />
        Running
      </Badge>
    );
  return <Badge tone="outline">Not run</Badge>;
}

function DisclosurePreview({ a }: { a: AiAgentConfig }) {
  const org = useAdmin((s) => s.orgs.find((o) => o.id === a.organizationId));
  return (
    <Card className="overflow-hidden">
      <CardHeader title="Customer preview" description="First message on web chat" />
      <div className="mx-4 mb-4 overflow-hidden rounded-xl border border-border bg-bg">
        <div className="flex items-center gap-2 px-3 py-2.5 text-white" style={{ background: org?.color }}>
          <Bot className="size-4" aria-hidden />
          <span className="text-[13px] font-semibold">{a.name}</span>
          <span className="ml-auto rounded bg-white/20 px-1.5 text-[10px] font-semibold uppercase">AI</span>
        </div>
        <div className="space-y-2 p-3">
          <div className="rounded-lg border border-ai-border bg-ai-soft px-2.5 py-2 text-xs text-fg">
            <div className="mb-0.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-ai">
              <Lock className="size-2.5" aria-hidden />
              AI disclosure
            </div>
            {a.disclosure}
          </div>
          <div className="max-w-[85%] rounded-lg bg-surface px-2.5 py-2 text-xs text-fg shadow-card">How can I help today?</div>
          <div className="flex justify-end">
            <span className="rounded-full border border-border bg-surface px-2.5 py-1 text-[11px] text-fg">Talk to a person</span>
          </div>
        </div>
      </div>
    </Card>
  );
}
