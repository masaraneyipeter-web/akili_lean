import type { AuthStatus, EmailConfig, WaTemplate } from '@akili/testing';
import { capabilityMatrix } from '@akili/testing';
import { Badge, Button, Card, CardBody, CardHeader, ChannelIcon, Dialog, DialogContent, DialogFooter, Input, Label, Segmented, Select, Table, Td, Textarea, Th, Tr, cn, timeAgo, toast } from '@akili/ui';
import { Link } from '@tanstack/react-router';
import { Bot, Check, CheckCircle2, Circle, Globe, Loader2, Mail, MessageCircle, MessageSquare, Minus, Paperclip, Plus, RefreshCw, Send, ShieldCheck, Trash2, UserRound, X } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { CopyButton, HealthBadge, LockNote, Mono, OrgTag, type Health } from '../components/bits';
import { FormRow, Section, SelectRow, SwitchRow, TextRow } from '../components/form';
import { Page } from '../components/page';
import { VersionBar, VersionStatus, useVersioned } from '../components/versioning';
import { LIVE, SHOW_UNBUILT } from '../lib/live';
import { useAdmin, useScope } from '../store';

/* ------------------------------------------------------------------ shared */

function ChannelTabs() {
  const tabs = [
    { to: '/channels', label: 'Overview', exact: true },
    { to: '/channels/web-chat', label: 'Web chat' },
    { to: '/channels/whatsapp', label: 'WhatsApp' },
    { to: '/channels/email', label: 'Email' },
  ];
  return (
    <nav aria-label="Channel sections" className="mb-4 flex gap-1 border-b border-border">
      {tabs.map((t) => (
        <Link
          key={t.to}
          to={t.to}
          activeOptions={{ exact: !!t.exact }}
          className="-mb-px border-b-2 border-transparent px-3 py-2 text-[13px] font-medium text-muted hover:text-fg"
          activeProps={{ className: '!border-primary !text-fg', 'aria-current': 'page' }}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

/** Picks the organisation to edit; follows the global organisation scope. */
function useOrgPicker() {
  const orgs = useAdmin((s) => s.orgs);
  const { orgScope } = useScope();
  const [org, setOrg] = useState(orgScope !== 'all' ? orgScope : orgs[0]?.id ?? '');
  useEffect(() => {
    if (orgScope !== 'all') setOrg(orgScope);
  }, [orgScope]);
  const picker =
    orgScope === 'all' ? (
      <Segmented label="Organisation" value={org} onChange={setOrg} options={orgs.filter((o) => o.status === 'live').map((o) => ({ value: o.id, label: o.short }))} />
    ) : (
      <OrgTag id={orgScope} />
    );
  return { org, picker };
}

const authHealth: Record<AuthStatus, Health> = { pass: 'pass', warn: 'warn', fail: 'fail', pending: 'pending' };

/* ---------------------------------------------------------------- overview */

function CapCell({ v }: { v: string }) {
  if (v === 'Y') return <span className="inline-flex items-center gap-1 text-[13px] text-good"><Check className="size-4" aria-hidden />Yes</span>;
  if (v === 'Y*') return <span className="inline-flex items-center gap-1 text-[13px] text-good"><Check className="size-4" aria-hidden />Yes*</span>;
  if (v === 'P') return <span className="inline-flex items-center gap-1 text-[13px] text-warn"><Circle className="size-3.5" aria-hidden />Partial</span>;
  if (v === '—') return <span className="inline-flex items-center gap-1 text-[13px] text-faint"><Minus className="size-4" aria-hidden />No</span>;
  if (v.startsWith('V')) return <Badge tone="outline">{v}</Badge>;
  return <span className="text-[13px] font-medium tabular text-fg">{v}</span>;
}

export function ChannelsOverviewPage() {
  const orgs = useAdmin((s) => s.orgs);
  const wc = useAdmin((s) => s.webChat);
  const wa = useAdmin((s) => s.whatsapp);
  const em = useAdmin((s) => s.email);
  const { inScope } = useScope();
  const emailHealth = (e: EmailConfig): Health => ([e.spf, e.dkim, e.dmarc].some((x) => x.status === 'fail') ? 'fail' : [e.spf, e.dkim, e.dmarc].some((x) => x.status === 'warn') ? 'warn' : 'pass');
  return (
    <Page title="Channels" description="MVP channels are web chat, WhatsApp and email. Each organisation connects its own; capabilities differ by channel and the platform adapts behaviour to each." wide>
      <ChannelTabs />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="space-y-4">
        <Card>
          <CardHeader title="Connections by organisation" description="Voice arrives in V1." />
          <Table>
            <thead>
              <tr>
                <Th>Organisation</Th>
                <Th>
                  <span className="inline-flex items-center gap-1.5"><ChannelIcon channel="web_chat" className="size-3.5" />Web chat</span>
                </Th>
                <Th>
                  <span className="inline-flex items-center gap-1.5"><ChannelIcon channel="whatsapp" className="size-3.5" />WhatsApp</span>
                </Th>
                <Th>
                  <span className="inline-flex items-center gap-1.5"><ChannelIcon channel="email" className="size-3.5" />Email</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {orgs
                .filter((o) => inScope(o.id))
                .map((o) => {
                  const w = wc.find((x) => x.organizationId === o.id);
                  const a = wa.find((x) => x.organizationId === o.id);
                  const e = em.find((x) => x.organizationId === o.id);
                  return (
                    <Tr key={o.id}>
                      <Td>
                        <OrgTag id={o.id} />
                      </Td>
                      <Td>
                        {w ? (
                          <Link to="/channels/web-chat" className="block">
                            <HealthBadge status={w.status === 'live' ? 'pass' : 'off'}>{w.status === 'live' ? 'Live' : 'Not installed'}</HealthBadge>
                            <span className="mt-0.5 block text-xs text-muted">{w.conversations7d.toLocaleString()} conv. · 7 d</span>
                          </Link>
                        ) : (
                          <HealthBadge status="off" />
                        )}
                      </Td>
                      <Td>
                        {a ? (
                          <Link to="/channels/whatsapp" className="block">
                            <HealthBadge status={a.status === 'connected' ? 'pass' : a.status === 'onboarding' ? 'pending' : 'off'}>{a.status === 'connected' ? 'Connected' : a.status === 'onboarding' ? 'Meta onboarding' : 'Not connected'}</HealthBadge>
                            <span className="mt-0.5 block text-xs text-muted">{a.status === 'connected' ? (a.qualityRating ? `Quality ${a.qualityRating}` : '') : `${a.onboardingSteps.filter((s) => s.done).length}/${a.onboardingSteps.length} steps`}</span>
                          </Link>
                        ) : (
                          <HealthBadge status="off" />
                        )}
                      </Td>
                      <Td>
                        {e ? (
                          <Link to="/channels/email" className="block">
                            <HealthBadge status={emailHealth(e)}>{emailHealth(e) === 'pass' ? 'Healthy' : emailHealth(e) === 'warn' ? 'DMARC monitoring' : 'DKIM failing'}</HealthBadge>
                            <span className="mt-0.5 block text-xs text-muted">{e.addresses.length} addresses</span>
                          </Link>
                        ) : (
                          <HealthBadge status="off" />
                        )}
                      </Td>
                    </Tr>
                  );
                })}
            </tbody>
          </Table>
        </Card>
        <Card>
          <CardHeader title="How capabilities shape behaviour" description="Not settings — the platform adapts automatically." />
          <CardBody>
            <ul className="space-y-2.5 text-[13px] text-fg">
              <li className="flex gap-2"><ChannelIcon channel="whatsapp" className="mt-0.5 size-4 shrink-0" /><span>Outside the 24 h session window, agents and AI can only send approved templates — the composer switches automatically.</span></li>
              <li className="flex gap-2"><ChannelIcon channel="email" className="mt-0.5 size-4 shrink-0" /><span>Email has no real-time stream, so the AI drafts replies for approval instead of chatting; concurrency cost is lower (0.15).</span></li>
              <li className="flex gap-2"><ChannelIcon channel="web_chat" className="mt-0.5 size-4 shrink-0" /><span>Typing indicators are only emitted on real keystrokes — never simulated for the AI.</span></li>
              <li className="flex gap-2"><Bot className="mt-0.5 size-4 shrink-0 text-ai" /><span>Every channel shows the AI disclosure at the start of an AI conversation and offers a person on request.</span></li>
            </ul>
          </CardBody>
        </Card>
        </div>
        <Card>
          <CardHeader title="Channel capability matrix" description="What each channel can technically do (Part VIII §8.4.1, digital columns). Routing, AI and agent UI adapt to these." />
          <Table>
            <thead>
              <tr>
                <Th>Capability</Th>
                <Th>Web chat</Th>
                <Th>WhatsApp</Th>
                <Th>Email</Th>
              </tr>
            </thead>
            <tbody>
              {capabilityMatrix.map((c) => (
                <Tr key={c.capability}>
                  <Td className="text-[13px] text-fg">
                    {c.capability}
                    {c.note && <span className="block text-[11px] text-muted">{c.note}</span>}
                  </Td>
                  <Td><CapCell v={c.web_chat} /></Td>
                  <Td><CapCell v={c.whatsapp} /></Td>
                  <Td><CapCell v={c.email} /></Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </Card>
      </div>
    </Page>
  );
}

/* ---------------------------------------------------------------- web chat */

export function WebChatPage() {
  const { org, picker } = useOrgPicker();
  const cfg = useAdmin((s) => s.webChat.find((w) => w.organizationId === org));
  return (
    <Page title="Web chat" description="The embeddable widget for each organisation’s website and app. Appearance changes are live for every visitor within seconds." actions={picker} wide>
      <ChannelTabs />
      {cfg ? <WebChatEditor key={cfg.id} id={cfg.id} /> : <p className="text-sm text-muted">No widget for this organisation.</p>}
    </Page>
  );
}

function WebChatEditor({ id }: { id: string }) {
  const { form, patch, dirty, reset } = useVersioned('webChat', id);
  const agent = useAdmin((s) => s.aiAgents.find((a) => a.organizationId === form?.organizationId));
  const [domain, setDomain] = useState('');
  const colorId = useId();
  if (!form) return null;
  const w = form;
  const snippet = `<script src="https://widget.akili.africa/v1/loader.js"\n  data-widget-id="${w.id}"\n  data-cell="eu-1" async></script>`;
  return (
    <>
      <VersionBar kind="webChat" id={w.id} form={form} dirty={dirty} onReset={reset} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-4">
          <Section title="Appearance" icon={<MessageSquare />}>
            <TextRow label="Widget name" value={w.name} onChange={(v) => patch({ name: v })} />
            <FormRow label="Brand colour" htmlFor={colorId} hint="Used for the header, launcher and customer bubbles. Contrast is checked against white text.">
              <div className="flex items-center gap-2">
                <input id={colorId} type="color" value={w.brandColor} onChange={(e) => patch({ brandColor: e.target.value })} className="h-8 w-10 cursor-pointer rounded border border-border bg-surface" />
                <Input aria-label="Brand colour hex" value={w.brandColor} onChange={(e) => patch({ brandColor: e.target.value })} className="w-28 font-mono" />
              </div>
            </FormRow>
            {SHOW_UNBUILT && (
              <SelectRow label="Position" value={w.position} onChange={(v) => patch({ position: v })} options={[{ value: 'right', label: 'Bottom right' }, { value: 'left', label: 'Bottom left' }]} />
            )}
            {SHOW_UNBUILT && (
              <TextRow label="Launcher label" value={w.launcherLabel} onChange={(v) => patch({ launcherLabel: v })} />
            )}
            <FormRow label="Greeting" htmlFor="wc-greet" hint="Shown above the AI disclosure when the widget opens.">
              <Textarea id="wc-greet" rows={2} value={w.greeting} onChange={(e) => patch({ greeting: e.target.value })} className="max-w-xl" />
            </FormRow>
          </Section>
          {SHOW_UNBUILT && (
            <Section title="Conversation" icon={<MessageCircle />}>
            <SwitchRow label="Ask for name" checked={w.preChat.name} onChange={(v) => patch({ preChat: { ...w.preChat, name: v } })} />
            <SwitchRow label="Ask for email" checked={w.preChat.email} onChange={(v) => patch({ preChat: { ...w.preChat, email: v } })} />
            <SwitchRow label="Ask for phone" hint="Used to match an existing customer record and to continue on WhatsApp." checked={w.preChat.phone} onChange={(v) => patch({ preChat: { ...w.preChat, phone: v } })} />
            <SwitchRow label="Attachments" hint="Files are virus-scanned and PAN-redacted before storage." checked={w.attachments} onChange={(v) => patch({ attachments: v })} />
            <SwitchRow label="Post-chat CSAT" checked={w.csat} onChange={(v) => patch({ csat: v })} />
            <SwitchRow label="“Talk to a person” button" hint="Always visible. Requesting a person is handover trigger 2 and is never blocked." checked disabled onChange={() => undefined} after={<Badge tone="outline">Always on</Badge>} />
          </Section>
          )}
          <Section title="Allowed domains" description="The widget only loads on these origins." icon={<Globe />}>
            <div className="flex flex-wrap gap-2 py-3">
              {w.allowedDomains.map((d) => (
                <span key={d} className="inline-flex items-center gap-1 rounded-md border border-border bg-surface-2 py-0.5 pl-2 pr-0.5 font-mono text-xs text-fg">
                  {d}
                  <button type="button" className="cursor-pointer rounded p-0.5 text-muted hover:bg-surface hover:text-critical" aria-label={`Remove ${d}`} onClick={() => patch({ allowedDomains: w.allowedDomains.filter((x) => x !== d) })}>
                    <X className="size-3" />
                  </button>
                </span>
              ))}
            </div>
            <form
              className="flex gap-2 pb-3"
              onSubmit={(e) => {
                e.preventDefault();
                const d = domain.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
                if (d && !w.allowedDomains.includes(d)) patch({ allowedDomains: [...w.allowedDomains, d] });
                setDomain('');
              }}
            >
              <Input aria-label="Add domain" value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="help.example.com" className="w-64 font-mono" />
              <Button type="submit" size="sm" disabled={!domain.trim()}>
                <Plus />
                Add
              </Button>
            </form>
          </Section>
          <Section title="Install" description="Paste before </body>. Configuration is fetched at load time — publishing never requires re-installing." icon={<Send />}>
            <div className="relative my-3 rounded-md border border-border bg-surface-2 p-3">
              <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-fg">{snippet}</pre>
              <div className="absolute right-2 top-2">
                <CopyButton text={snippet} />
              </div>
            </div>
          </Section>
        </div>
        <aside className="xl:sticky xl:top-16 xl:self-start">
          <Card>
            <CardHeader title="Live preview" description="Updates as you type." actions={<VersionStatus meta={w.meta} />} />
            <CardBody>
              <WidgetPreview color={w.brandColor} name={w.name} greeting={w.greeting} disclosure={agent?.disclosure ?? 'You’re chatting with an AI assistant. You can ask for a person at any time.'} agentName={agent?.name ?? 'Assistant'} attachments={w.attachments} position={w.position} launcher={w.launcherLabel} />
              <p className="mt-3 text-xs text-muted">
                The AI disclosure line comes from the organisation’s AI agent and cannot be removed (EU AI Act Art. 50).{' '}
                {agent && (
                  <Link to={`/ai/agents/${agent.id}`} className="text-primary hover:underline">
                    Edit wording in {agent.name}
                  </Link>
                )}
              </p>
            </CardBody>
          </Card>
        </aside>
      </div>
    </>
  );
}

function WidgetPreview({ color, name, greeting, disclosure, agentName, attachments, position, launcher }: { color: string; name: string; greeting: string; disclosure: string; agentName: string; attachments: boolean; position: 'left' | 'right'; launcher: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface-2 p-3" aria-label="Widget preview">
      <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-pop">
        <div className="flex items-center gap-2 px-3 py-2.5 text-white" style={{ background: color }}>
          <span className="inline-flex size-7 items-center justify-center rounded-full bg-white/20">
            <Bot className="size-4" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold">{name}</span>
            <span className="block text-[11px] opacity-85">{agentName} · AI assistant · replies instantly</span>
          </span>
          <X className="size-4 opacity-80" aria-hidden />
        </div>
        <div className="space-y-2.5 px-3 py-3">
          <div className="flex items-start gap-1.5 rounded-md border border-ai-border bg-ai-soft px-2 py-1.5 text-[11px] leading-snug text-fg">
            <Bot className="mt-px size-3.5 shrink-0 text-ai" aria-hidden />
            <span>{disclosure}</span>
          </div>
          <div className="max-w-[85%] rounded-lg rounded-tl-sm bg-surface-2 px-2.5 py-1.5 text-[12px] text-fg">{greeting}</div>
          <div className="ml-auto max-w-[80%] rounded-lg rounded-tr-sm px-2.5 py-1.5 text-[12px] text-white" style={{ background: color }}>
            I was debited twice for the same transfer
          </div>
          <div className="max-w-[85%] rounded-lg rounded-tl-sm bg-surface-2 px-2.5 py-1.5 text-[12px] text-fg">I can help with that. Which transfer — can you share the reference or the date and amount?</div>
          <div className="flex justify-center">
            <span className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] font-medium text-fg">
              <UserRound className="size-3" aria-hidden />
              Talk to a person
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 border-t border-border px-3 py-2">
          {attachments && <Paperclip className="size-4 text-muted" aria-hidden />}
          <span className="flex-1 text-[12px] text-faint">Type a message…</span>
          <span className="inline-flex size-6 items-center justify-center rounded-full text-white" style={{ background: color }}>
            <Send className="size-3" aria-hidden />
          </span>
        </div>
      </div>
      <div className={cn('mt-3 flex', position === 'left' ? 'justify-start' : 'justify-end')}>
        <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium text-white shadow-pop" style={{ background: color }}>
          <MessageCircle className="size-3.5" aria-hidden />
          {launcher}
        </span>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- WhatsApp */

export function WhatsAppPage() {
  const { org, picker } = useOrgPicker();
  const cfg = useAdmin((s) => s.whatsapp.find((w) => w.organizationId === org));
  return (
    <Page title="WhatsApp" description="WhatsApp Business via Meta’s Cloud API or a BSP. Outside the 24-hour customer service window, only approved templates can be sent." actions={picker} wide>
      <ChannelTabs />
      {cfg ? <WhatsAppEditor key={cfg.id} id={cfg.id} /> : <p className="text-sm text-muted">No WhatsApp number for this organisation.</p>}
    </Page>
  );
}

const tplTone: Record<WaTemplate['status'], { tone: 'good' | 'info' | 'critical'; label: string }> = {
  approved: { tone: 'good', label: 'Approved' },
  pending: { tone: 'info', label: 'In Meta review' },
  rejected: { tone: 'critical', label: 'Rejected' },
};

function WhatsAppEditor({ id }: { id: string }) {
  const { form, patch, dirty, reset } = useVersioned('whatsapp', id);
  const [submit, setSubmit] = useState(false);
  const [checking, setChecking] = useState(false);
  if (!form) return null;
  const w = form;
  const done = w.onboardingSteps.filter((s) => s.done).length;
  return (
    <>
      {SHOW_UNBUILT && (
        <VersionBar kind="whatsapp" id={w.id} form={form} dirty={dirty} onReset={reset} />
      )}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <Card>
            <div className="flex flex-wrap items-start gap-4 p-4">
              <span className="inline-flex size-11 items-center justify-center rounded-xl bg-good-soft text-good">
                <ChannelIcon channel="whatsapp" className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-semibold text-fg">{w.displayName}</span>
                  {w.status === 'connected' ? <HealthBadge status="pass">Connected</HealthBadge> : w.status === 'onboarding' ? <HealthBadge status="pending">Meta onboarding in progress</HealthBadge> : <HealthBadge status="off">Not connected</HealthBadge>}
                </div>
                <div className="mt-0.5 text-xs text-muted">
                  <Mono>{w.number}</Mono> · {w.bsp}
                </div>
              </div>
              {!LIVE && w.status !== 'connected' && (
                <Button
                  size="sm"
                  disabled={checking}
                  onClick={() => {
                    setChecking(true);
                    setTimeout(() => {
                      setChecking(false);
                      toast('Status checked with Meta', { body: w.status === 'onboarding' ? 'Display name review is still in progress. Meta typically responds within 1–3 business days.' : 'Start onboarding to verify the business with Meta.', tone: 'info' });
                    }, 1200);
                  }}
                >
                  {checking ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                  Check status
                </Button>
              )}
            </div>
            {w.onboardingSteps.length > 0 && <ol className="grid gap-0 border-t border-border sm:grid-cols-4" aria-label={`Onboarding: ${done} of ${w.onboardingSteps.length} steps complete`}>
              {w.onboardingSteps.map((s, i) => {
                const current = !s.done && i === done;
                return (
                  <li key={s.label} className={cn('flex items-start gap-2 border-border p-3 sm:border-r sm:last:border-r-0', current && 'bg-info-soft/50')}>
                    {s.done ? <CheckCircle2 className="mt-px size-4 shrink-0 text-good" aria-hidden /> : current ? <Loader2 className="mt-px size-4 shrink-0 animate-spin text-info" aria-hidden /> : <Circle className="mt-px size-4 shrink-0 text-faint" aria-hidden />}
                    <span>
                      <span className="block text-[13px] font-medium text-fg">{s.label}</span>
                      <span className="block text-xs text-muted">{s.done ? `Done ${s.at ? timeAgo(s.at) : ''}` : current ? 'Waiting on Meta' : 'Not started'}</span>
                    </span>
                  </li>
                );
              })}
            </ol>}
          </Card>

          <Card>
            <CardHeader
              title="Message templates"
              description="Templates are reviewed by Meta. Only approved Utility and Authentication templates are used by AI and agents at MVP."
              actions={
                LIVE ? undefined : (
                  <Button size="sm" onClick={() => setSubmit(true)}>
                    <Plus />
                    Submit template
                  </Button>
                )
              }
            />
            {w.templates.length ? (
              <Table>
                <thead>
                  <tr>
                    <Th>Template</Th>
                    <Th>Category</Th>
                    <Th>Language</Th>
                    <Th>Status</Th>
                    <Th className="text-right">Sent · 30 d</Th>
                  </tr>
                </thead>
                <tbody>
                  {w.templates.map((t) => (
                    <Tr key={`${t.name}-${t.language}`}>
                      <Td className="max-w-md">
                        <Mono className="text-[13px] font-medium">{t.name}</Mono>
                        <span className="mt-0.5 block text-xs text-muted">{t.body}</span>
                        {t.rejectReason && <span className="mt-0.5 block text-xs text-critical">Rejected: {t.rejectReason}</span>}
                      </Td>
                      <Td className="text-xs text-fg">{t.category}</Td>
                      <Td>
                        <Badge tone="outline">{t.language}</Badge>
                      </Td>
                      <Td>
                        <Badge tone={tplTone[t.status].tone}>{tplTone[t.status].label}</Badge>
                      </Td>
                      <Td className="text-right text-[13px] tabular text-fg">{t.sent30d.toLocaleString()}</Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <CardBody className="text-sm text-muted">No templates yet. Connect the number first, then submit templates for review.</CardBody>
            )}
          </Card>
        </div>
        <aside className="space-y-4">
          <LockNote title="24-hour customer service window">
            Free-form replies are only possible within 24 hours of the customer’s last message. After that, the agent composer and the AI switch to approved templates automatically. This is a Meta platform rule, not a setting.
          </LockNote>
          <Card>
            <CardHeader title="Sending" />
            <CardBody className="space-y-3">
              {w.qualityRating && (
                <div className="flex items-center justify-between text-[13px]">
                  <span className="text-muted">Quality rating</span>
                  <Badge tone={w.qualityRating === 'High' ? 'good' : w.qualityRating === 'Medium' ? 'warn' : 'critical'}>{w.qualityRating}</Badge>
                </div>
              )}
              {w.messagingLimit && <div className="text-xs text-muted">{w.messagingLimit}</div>}
              {SHOW_UNBUILT && (
                <label className="flex items-start justify-between gap-3">
                <span>
                  <span className="block text-[13px] font-medium text-fg">Service conversations only</span>
                  <span className="block text-xs text-muted">Block marketing templates for this number.</span>
                </span>
                <input type="checkbox" className="mt-1 size-4 accent-primary" checked={w.serviceOnly} onChange={(e) => patch({ serviceOnly: e.target.checked })} />
              </label>
              )}
            </CardBody>
          </Card>
        </aside>
      </div>
      {submit && <SubmitTemplateDialog id={w.id} onClose={() => setSubmit(false)} />}
    </>
  );
}

function SubmitTemplateDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const cfg = useAdmin((s) => s.whatsapp.find((w) => w.id === id))!;
  const publish = useAdmin((s) => s.publish);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<WaTemplate['category']>('Utility');
  const [language, setLanguage] = useState('en');
  const [body, setBody] = useState('');
  const ids = { n: useId(), c: useId(), l: useId(), b: useId() };
  const vars = (body.match(/\{\{\d+\}\}/g) ?? []).length;
  const validName = /^[a-z0-9_]+$/.test(name);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Submit a template to Meta" description="Review usually completes within 24 hours. The template becomes usable as soon as it is approved." className="w-[560px]">
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <Label htmlFor={ids.n}>Template name</Label>
            <Input id={ids.n} value={name} onChange={(e) => setName(e.target.value.toLowerCase())} placeholder="claim_update" className="font-mono" autoFocus />
            {name && !validName && <p className="mt-1 text-xs text-critical">Lowercase letters, numbers and underscores only.</p>}
          </div>
          <div>
            <Label htmlFor={ids.c}>Category</Label>
            <Select id={ids.c} value={category} onChange={(e) => setCategory(e.target.value as WaTemplate['category'])}>
              <option>Utility</option>
              <option>Authentication</option>
              <option disabled={cfg.serviceOnly}>Marketing</option>
            </Select>
          </div>
          <div>
            <Label htmlFor={ids.l}>Language</Label>
            <Select id={ids.l} value={language} onChange={(e) => setLanguage(e.target.value)}>
              {['en', 'sw', 'zu', 'af', 'fr', 'yo', 'ha'].map((l) => (
                <option key={l}>{l}</option>
              ))}
            </Select>
          </div>
          <div className="col-span-2">
            <Label htmlFor={ids.b}>Body</Label>
            <Textarea id={ids.b} rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Hi {{1}}, there is an update on claim {{2}}. Reply to continue." />
            <p className="mt-1 text-xs text-muted">{vars} variable{vars === 1 ? '' : 's'} · {body.length}/1024 characters</p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!validName || !body.trim()}
            onClick={() => {
              publish('whatsapp', id, { ...cfg, templates: [...cfg.templates, { name, category, language, body: body.trim(), status: 'pending', sent30d: 0 }] }, `Submitted ${name} (${language})`, 'template.submitted');
              toast(`${name} submitted to Meta`, { body: 'Status: in review. You will be notified when it is approved.', tone: 'info' });
              onClose();
            }}
          >
            <Send />
            Submit for review
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------- email */

export function EmailPage() {
  const { org, picker } = useOrgPicker();
  const cfg = useAdmin((s) => s.email.find((w) => w.organizationId === org));
  return (
    <Page title="Email" description="Inbound addresses route to queues as tickets. Outbound mail is signed for the organisation’s own domain, so SPF, DKIM and DMARC must pass." actions={picker} wide>
      <ChannelTabs />
      {cfg ? <EmailEditor key={cfg.id} id={cfg.id} /> : <p className="text-sm text-muted">No email domain for this organisation.</p>}
    </Page>
  );
}

function AuthCard({ label, help, value, checking }: { label: string; help: string; value: { status: AuthStatus; detail: string }; checking: boolean }) {
  return (
    <div className={cn('rounded-lg border p-3', value.status === 'fail' ? 'border-critical/40 bg-critical-soft/40' : 'border-border')}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-fg">{label}</span>
        {checking ? (
          <Badge tone="info">
            <Loader2 className="animate-spin" aria-hidden />
            Checking DNS
          </Badge>
        ) : (
          <HealthBadge status={authHealth[value.status]}>{value.status === 'pass' ? 'Pass' : value.status === 'warn' ? 'Warning' : value.status === 'fail' ? 'Fail' : 'Pending'}</HealthBadge>
        )}
      </div>
      <p className="mt-1 font-mono text-[11px] text-fg">{value.detail}</p>
      <p className="mt-1 text-[11px] text-muted">{help}</p>
    </div>
  );
}

function EmailEditor({ id }: { id: string }) {
  const { form, patch, dirty, reset } = useVersioned('email', id);
  const queues = useAdmin((s) => s.queues);
  const log = useAdmin((s) => s.log);
  const [checking, setChecking] = useState(false);
  if (!form) return null;
  const e = form;
  const recheck = () => {
    setChecking(true);
    setTimeout(() => {
      setChecking(false);
      const fixed = e.dkim.status === 'fail';
      if (fixed) {
        const dkim = { status: 'pass' as const, detail: 'akili1._domainkey · 2048-bit · found' };
        useAdmin.setState((s) => ({ email: s.email.map((x) => (x.id === e.id ? { ...x, dkim } : x)) }));
        log({ action: 'channel.health_changed', objectType: 'Email domain', objectId: e.id, objectName: e.domain, organizationId: e.organizationId, actor: 'Mail DNS checker', actorType: 'system', changes: [{ field: 'DKIM', before: 'fail', after: 'pass' }] });
        toast('DKIM now passes', { body: `${e.domain} can send signed replies.`, tone: 'good' });
      } else {
        toast('DNS records re-checked', { body: e.dmarc.status === 'warn' ? 'DMARC is still p=none. Move to p=quarantine once reports are clean.' : 'All records unchanged.', tone: 'info' });
      }
    }, 1600);
  };
  const preview = e.signature.replace('{{agent.first_name}}', 'Wanjiru');
  return (
    <>
      {SHOW_UNBUILT && (
        <VersionBar kind="email" id={e.id} form={form} dirty={dirty} onReset={reset} />
      )}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <Card>
            <CardHeader title="Inbound addresses" description="Forward each address to its AKILI ingest address. Verified addresses create tickets in the mapped queue." icon={<Mail />} />
            <Table>
              <thead>
                <tr>
                  <Th>Address</Th>
                  <Th>Routes to queue</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Received · 7 d</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {e.addresses.map((a, i) => (
                  <Tr key={a.address}>
                    <Td>
                      <Mono className="text-[13px]">{a.address}</Mono>
                    </Td>
                    <Td>
                      {!SHOW_UNBUILT ? (
                        <span className="text-[13px] text-fg">{queues.find((q) => q.id === a.queueId)?.name ?? '—'}</span>
                      ) : (
                        <Select aria-label={`Queue for ${a.address}`} value={a.queueId} onChange={(ev) => patch({ addresses: e.addresses.map((x, j) => (j === i ? { ...x, queueId: ev.target.value } : x)) })} className="w-52">
                        {queues
                          .filter((q) => q.organizationId === e.organizationId || q.organizationId === 'tenant' || q.id === 'q_general')
                          .map((q) => (
                            <option key={q.id} value={q.id}>
                              {q.name}
                            </option>
                          ))}
                      </Select>
                      )}
                    </Td>
                    <Td>{a.verified ? <HealthBadge status="pass">Verified</HealthBadge> : <HealthBadge status="pending">Awaiting first email</HealthBadge>}</Td>
                    <Td className="text-right text-[13px] tabular text-fg">{a.received7d.toLocaleString()}</Td>
                    <Td className="text-right">
                      <Button size="xs" variant="ghost" aria-label={`Remove ${a.address}`} onClick={() => patch({ addresses: e.addresses.filter((_, j) => j !== i) })}>
                        <Trash2 />
                      </Button>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <AddAddress domain={e.domain} onAdd={(address, queueId) => patch({ addresses: [...e.addresses, { address, queueId, verified: false, received7d: 0 }] })} queues={queues.filter((q) => q.organizationId === e.organizationId)} />
          </Card>

          {SHOW_UNBUILT && (
            <Section title="Outbound" icon={<Send />}>
            <TextRow label="Reply from" value={e.replyFrom} onChange={(v) => patch({ replyFrom: v })} />
            <FormRow label="Signature" htmlFor="em-sig" hint={<>Placeholders: <Mono>{'{{agent.first_name}}'}</Mono>. Regulatory footers belong here.</>}>
              <div className="grid gap-3 lg:grid-cols-2">
                <Textarea id="em-sig" rows={4} value={e.signature} onChange={(ev) => patch({ signature: ev.target.value })} className="font-mono text-xs" />
                <div className="rounded-md border border-dashed border-border p-3 text-xs leading-relaxed whitespace-pre-line text-fg" aria-label="Signature preview">
                  <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-faint">Preview</span>
                  {preview}
                </div>
              </div>
            </FormRow>
          </Section>
          )}
          <LockNote title="AI drafts email replies for approval">
            At MVP the AI never sends email on its own. It drafts a reply that an agent approves, edits or discards (approval-before-send). Every AI-drafted email carries the disclosure footer.
          </LockNote>
        </div>
        <aside className="space-y-3">
          <Card>
            <CardHeader
              title="Domain authentication"
              description={<Mono>{e.domain}</Mono>}
              icon={<ShieldCheck />}
              actions={
                LIVE ? undefined : (
                  <Button size="xs" onClick={recheck} disabled={checking}>
                    {checking ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                    Re-check
                  </Button>
                )
              }
            />
            <CardBody className="space-y-2">
              <AuthCard label="SPF" help="Authorises AKILI’s mail servers to send for your domain." value={e.spf} checking={checking} />
              <AuthCard label="DKIM" help="Signs each message. Add the CNAME record shown in setup." value={e.dkim} checking={checking} />
              <AuthCard label="DMARC" help="Tells receivers what to do when checks fail. p=quarantine or stricter recommended." value={e.dmarc} checking={checking} />
            </CardBody>
          </Card>
        </aside>
      </div>
    </>
  );
}

function AddAddress({ domain, onAdd, queues }: { domain: string; onAdd: (a: string, q: string) => void; queues: { id: string; name: string }[] }) {
  const [local, setLocal] = useState('');
  const [q, setQ] = useState(queues[0]?.id ?? 'q_general');
  return (
    <form
      className="flex flex-wrap items-center gap-2 border-t border-border p-3"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (!local.trim()) return;
        onAdd(`${local.trim()}@${domain}`, q);
        setLocal('');
      }}
    >
      <span className="inline-flex items-center">
        <Input aria-label="New address" value={local} onChange={(ev) => setLocal(ev.target.value.replace(/[@\s]/g, ''))} placeholder="billing" className="w-36 rounded-r-none font-mono" />
        <span className="inline-flex h-8 items-center rounded-r-md border border-l-0 border-border bg-surface-2 px-2 font-mono text-xs text-muted">@{domain}</span>
      </span>
      <Select aria-label="Queue for new address" value={q} onChange={(ev) => setQ(ev.target.value)} className="w-52">
        {queues.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name}
          </option>
        ))}
      </Select>
      <Button type="submit" size="sm" disabled={!local.trim()}>
        <Plus />
        Add address
      </Button>
    </form>
  );
}

