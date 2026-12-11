import { ledgerLines, tenantProfile, usageSummary } from '@akili/testing';
import { Avatar, Badge, Card, CardBody, CardHeader, ChannelIcon, buttonVariants, cn, num, timeAgo } from '@akili/ui';
import { Link } from '@tanstack/react-router';
import { ArrowRight, Bot, CheckCircle2, Circle, CircleDashed, Cloud, Code2, GitCommitVertical, MonitorCheck, Rocket, ScrollText, Server, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { HealthBadge, Meter, OrgTag, usd, type Health } from '../components/bits';
import { Page } from '../components/page';
import { LIVE, SHOW_UNBUILT } from '../lib/live';
import { useAdmin } from '../store';
import { actionLabel } from './audit';

type Step = { label: string; detail: string; state: 'done' | 'partial' | 'todo'; to: string; cta: string };

function useChecklist(): Step[] {
  const s = useAdmin();
  const webLive = s.webChat.filter((w) => w.status === 'live').length;
  const waLive = s.whatsapp.filter((w) => w.status === 'connected').length;
  const emailOk = s.email.filter((e) => [e.spf, e.dkim, e.dmarc].every((x) => x.status !== 'fail')).length;
  const channelsOk = webLive + waLive + emailOk;
  const channelsTotal = s.webChat.length + s.whatsapp.length + s.email.length;
  const aiLive = s.aiAgents.filter((a) => a.meta.status === 'published' && a.status === 'live').length;
  const invited = s.users.filter((u) => u.status === 'invited').length;
  const mfaGaps = s.users.filter((u) => u.status === 'active' && u.mfa !== 'enrolled' && s.roles.find((r) => r.id === u.roleId)?.mfaRequired).length;
  const unbound = s.queues.filter((q) => !s.slaPolicies.some((p) => p.id === q.slaPolicyId)).length;
  const staleKb = s.knowledgeBases.filter((k) => k.status === 'stale').length;
  return [
    { label: 'Organisations created', detail: LIVE ? `${s.orgs.length} end-client organisation${s.orgs.length === 1 ? '' : 's'}` : `${s.orgs.length} end-client organisations with branding, jurisdiction and residency`, state: s.orgs.length ? 'done' : 'todo', to: '/organisations', cta: 'Review' },
    { label: 'Channels connected', detail: LIVE ? `${channelsOk} of ${channelsTotal} channel connections active` : `${channelsOk} of ${channelsTotal} channel connections healthy — Nyota WhatsApp in Meta onboarding${emailOk < s.email.length ? ', a DKIM record is failing' : ''}`, state: channelsOk === channelsTotal ? 'done' : 'partial', to: '/channels', cta: 'Fix channels' },
    { label: 'Queues & routing', detail: `${s.queues.length} queues with skills${!SHOW_UNBUILT ? ' and language' : ', language and overflow'} · ${s.skills.length} skills · ${s.calendars.length} calendars`, state: s.queues.length ? 'done' : 'todo', to: '/queues', cta: 'Review' },
    { label: 'SLA policies bound', detail: unbound ? `${unbound} queue(s) without an SLA policy` : `${s.slaPolicies.length} policies published · every queue bound to a policy and a calendar`, state: unbound ? 'partial' : 'done', to: '/sla', cta: 'Review' },
    { label: 'AI agents published', detail: `${aiLive} of ${s.aiAgents.length} live${aiLive < s.aiAgents.length ? (LIVE ? '' : ' — Mlima Assist has an unpublished draft') : ''} · disclosure on 100% of AI conversations`, state: aiLive === s.aiAgents.length ? 'done' : 'partial', to: '/ai/agents', cta: aiLive < s.aiAgents.length ? 'Publish' : 'Review' },
    { label: 'Knowledge ingested', detail: LIVE ? `${s.articles.length} articles in ${s.knowledgeBases.length} knowledge bases` : `${s.knowledgeBases.length} knowledge bases · ${s.knowledgeBases.reduce((a, k) => a + k.chunks, 0).toLocaleString()} chunks${staleKb ? ` · ${staleKb} not refreshed for a week` : ''}`, state: staleKb ? 'partial' : 'done', to: '/knowledge', cta: staleKb ? 'Re-ingest' : 'Review' },
    { label: 'Users invited', detail: LIVE ? `${s.users.filter((u) => u.status === 'active').length} active · ${invited} invites pending` : `${s.users.filter((u) => u.status !== 'suspended').length} of ${tenantProfile.seats} seats · ${invited} invites pending${mfaGaps ? ` · ${mfaGaps} required MFA not enrolled` : ''}`, state: mfaGaps ? 'partial' : 'done', to: '/users', cta: mfaGaps ? 'Resolve MFA' : 'Review' },
  ];
}

export function OverviewPage() {
  const steps = useChecklist();
  const audit = useAdmin((s) => s.audit);
  const done = steps.filter((x) => x.state === 'done').length;
  const st = useAdmin();
  const configChanges30 = (['orgs', 'roles', 'skills', 'calendars', 'slaPolicies', 'queues', 'lifecycles', 'dispositionSets', 'customFields', 'webChat', 'whatsapp', 'email', 'aiAgents', 'tools', 'handover', 'guardrails', 'languages', 'articles', 'workflows'] as const).reduce(
    (a, k) => a + (st[k] as { meta: { version: number } }[]).reduce((b, e) => b + e.meta.version, 0),
    0,
  );
  return (
    <Page
      title="Overview"
      description={
        LIVE
          ? `${tenantProfile.name}: what is set up, what is running, and what changed recently.`
          : 'Savanna CX is provisioned, configured and serving traffic — entirely from this console, with no engineering involvement and no deployment.'
      }
      actions={
        <>
          {SHOW_UNBUILT && (
            <Link to="/readiness" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
              <MonitorCheck />
              Environment check
            </Link>
          )}
          <Link to="/audit" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
            <ScrollText />
            Audit log
          </Link>
        </>
      }
    >
      <Hero configChanges={configChanges30} />
      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader
            title="Setup checklist"
            description="Everything needed for a tenant to serve traffic. Each step is configuration, never code."
            actions={
              <Badge tone={done === steps.length ? 'good' : 'info'}>
                {done} of {steps.length} complete
              </Badge>
            }
          />
          <CardBody>
            <div className="mb-3 flex gap-1" aria-hidden>
              {steps.map((s, i) => (
                <span key={i} className={cn('h-1.5 flex-1 rounded-full', s.state === 'done' ? 'bg-good' : s.state === 'partial' ? 'bg-warn-mark' : 'bg-surface-3')} />
              ))}
            </div>
            <ol className="divide-y divide-border">
              {steps.map((s) => (
                <li key={s.label} className="flex items-center gap-3 py-2.5">
                  {s.state === 'done' ? (
                    <CheckCircle2 className="size-5 shrink-0 text-good" aria-label="Done" />
                  ) : s.state === 'partial' ? (
                    <CircleDashed className="size-5 shrink-0 text-warn" aria-label="Needs attention" />
                  ) : (
                    <Circle className="size-5 shrink-0 text-faint" aria-label="Not started" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-medium text-fg">{s.label}</div>
                    <div className="truncate text-xs text-muted">{s.detail}</div>
                  </div>
                  <Link to={s.to} className={buttonVariants({ variant: s.state === 'done' ? 'ghost' : 'secondary', size: 'xs' })}>
                    {s.cta}
                    <ArrowRight className="!size-3" />
                  </Link>
                </li>
              ))}
            </ol>
          </CardBody>
        </Card>
        <PlanUsage />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <ChannelHealth />
        <Card>
          <CardHeader
            title="Recent configuration changes"
            description="From the immutable audit log"
            actions={
              <Link to="/audit" className={buttonVariants({ variant: 'ghost', size: 'xs' })}>
                View all
                <ArrowRight className="!size-3" />
              </Link>
            }
          />
          <CardBody className="pb-2">
            <ul className="divide-y divide-border">
              {audit.slice(0, 7).map((a) => (
                <li key={a.id} className="flex items-center gap-3 py-2">
                  <Avatar initials={a.actorType === 'user' ? a.actor.split(' ').map((p) => p[0]).join('').slice(0, 2) : a.actorType === 'api' ? 'API' : 'SY'} size="sm" ai={a.actorType === 'system'} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] text-fg">
                      <span className="font-medium">{a.actor}</span> <span className="text-muted">{actionLabel(a.action)}</span> <span className="font-medium">{a.objectName}</span>
                      {a.version ? <span className="text-muted"> · v{a.version}</span> : null}
                    </div>
                    <div className="truncate text-xs text-muted">
                      {a.changes[0] ? `${a.changes[0].field}: ${a.changes[0].before} → ${a.changes[0].after}` : a.objectType}
                    </div>
                  </div>
                  <span className="shrink-0 text-xs text-faint">{timeAgo(a.at)}</span>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      </div>
    </Page>
  );
}

function Hero({ configChanges }: { configChanges: number }) {
  const orgs = useAdmin((s) => s.orgs);
  const stages: { icon: ReactNode; label: string; detail: string }[] = [
    { icon: <Cloud />, label: 'Provisioned', detail: LIVE ? timeAgo(tenantProfile.provisionedAt) : `${timeAgo(tenantProfile.provisionedAt)} · cell ${tenantProfile.cell}` },
    { icon: <GitCommitVertical />, label: 'Configured', detail: `${configChanges} config versions published` },
    { icon: <Rocket />, label: 'Serving traffic', detail: `${orgs.length} organisations live` },
  ];
  return (
    <Card className="overflow-hidden">
      <div className="grid gap-0 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="p-5">
          <Badge tone="primary">MVP acceptance criterion 1</Badge>
          <h2 className="mt-2 max-w-xl text-lg font-semibold leading-snug tracking-tight text-fg">A tenant provisioned, configured and serving traffic entirely through web-admin.</h2>
          <ol className="mt-4 flex flex-wrap items-center gap-2">
            {stages.map((st, i) => (
              <li key={st.label} className="flex items-center gap-2">
                <span className="flex items-center gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2">
                  <span className="text-good [&_svg]:size-4" aria-hidden>
                    {st.icon}
                  </span>
                  <span>
                    <span className="flex items-center gap-1 text-[13px] font-medium text-fg">
                      {st.label}
                      <CheckCircle2 className="size-3.5 text-good" aria-label="complete" />
                    </span>
                    <span className="block text-[11px] text-muted">{st.detail}</span>
                  </span>
                </span>
                {i < stages.length - 1 && <ArrowRight className="size-4 text-faint" aria-hidden />}
              </li>
            ))}
          </ol>
        </div>
        <dl className="grid grid-cols-2 border-t border-border bg-surface-2/50 lg:border-l lg:border-t-0">
          <HeroStat icon={<Code2 />} label="Engineering tickets raised" value="0" />
          <HeroStat icon={<Server />} label="Deployments for configuration" value="0" />
          <HeroStat icon={<Bot />} label={LIVE ? 'AI-led conversations · 30 days' : 'Conversations · 30 days'} value={num(usageSummary.conversations30d)} />
          <HeroStat icon={<CheckCircle2 />} label="AI disclosure coverage" value="100%" />
        </dl>
      </div>
    </Card>
  );
}

function HeroStat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="border-b border-r border-border p-4 [&:nth-child(2n)]:border-r-0 [&:nth-child(n+3)]:border-b-0">
      <dt className="flex items-center gap-1.5 text-xs text-muted [&_svg]:size-3.5">
        {icon}
        {label}
      </dt>
      <dd className="mt-1 text-2xl font-semibold tabular tracking-tight text-fg">{value}</dd>
    </div>
  );
}

function PlanUsage() {
  const users = useAdmin((s) => s.users);
  const agents = useAdmin((s) => s.aiAgents);
  const seats = users.filter((u) => u.status !== 'suspended').length;
  const summary = useAdmin((s) => s.ledgerSummary);
  const verified = summary ? summary.verified : ledgerLines.filter((l) => l.classification === 'verified').length;
  const spend = agents.reduce((a, g) => a + g.spentUsd, 0);
  if (LIVE)
    return (
      <Card>
        <CardHeader title="Usage" description="This month" actions={<Badge tone="outline">{tenantProfile.billingCurrency}</Badge>} />
        <CardBody className="space-y-4">
          <UsageRow label="Users" value={`${seats}`} hint={`${users.filter((u) => u.status === 'invited').length} invitations not yet accepted`}>
            <span />
          </UsageRow>
          <UsageRow label="Verified resolutions" value={num(verified)} hint={`${num(tenantProfile.verifiedIncluded)} free each month · ${num(Math.max(0, verified - tenantProfile.verifiedIncluded))} billable`}>
            <Meter value={Math.min(verified, tenantProfile.verifiedIncluded)} max={Math.max(1, tenantProfile.verifiedIncluded)} warnAt={0.9} label="Free allowance used" />
          </UsageRow>
          <UsageRow label="AI spend" value={`${usd(spend, 2)} / ${usd(tenantProfile.aiBudgetUsd, 0)}`} hint="Sum of each AI agent's monthly budget">
            <Meter value={spend} max={Math.max(1, tenantProfile.aiBudgetUsd)} warnAt={0.8} label="AI budget used" />
          </UsageRow>
          <div className="rounded-md border border-border bg-surface-2 px-3 py-2 text-xs text-muted">
            Contained and assisted resolutions are always free. Only verified resolutions are billed, and every line is explainable in the{' '}
            <Link to="/ledger" className="font-medium text-primary hover:underline">
              Resolution Ledger
            </Link>
            .
          </div>
        </CardBody>
      </Card>
    );
  return (
    <Card>
      <CardHeader title="Plan usage" description={`${tenantProfile.plan} plan · current statement period`} actions={<Badge tone="outline">{tenantProfile.billingCurrency}</Badge>} />
      <CardBody className="space-y-4">
        <UsageRow label="Seats" value={`${seats} / ${tenantProfile.seats}`} hint={`${tenantProfile.seats - seats} available`}>
          <Meter value={seats} max={tenantProfile.seats} warnAt={0.9} label="Seats used" />
        </UsageRow>
        <UsageRow label="Verified resolutions" value={num(verified)} hint={`${num(tenantProfile.verifiedIncluded)} included · ${num(Math.max(0, verified - tenantProfile.verifiedIncluded))} billable at $0.15`}>
          <div className="flex h-2 overflow-hidden rounded-full bg-surface-3" aria-hidden>
            <div className="bg-good" style={{ width: `${(tenantProfile.verifiedIncluded / verified) * 100}%` }} />
            <div className="bg-primary" style={{ width: `${(1 - tenantProfile.verifiedIncluded / verified) * 100}%` }} />
          </div>
        </UsageRow>
        <UsageRow label="AI budget" value={`${usd(spend, 0)} / ${usd(tenantProfile.aiBudgetUsd, 0)}`} hint="Soft-warn at 80% · degrades to a cheaper model, never fails">
          <Meter value={spend} max={tenantProfile.aiBudgetUsd} warnAt={0.8} label="AI budget used" />
        </UsageRow>
        <div className="rounded-md border border-border bg-surface-2 px-3 py-2 text-xs text-muted">
          Contained and assisted resolutions are always free. Only verified resolutions are billed, and every line is explainable in the{' '}
          <Link to="/ledger" className="font-medium text-primary hover:underline">
            Resolution Ledger
          </Link>
          .
        </div>
      </CardBody>
    </Card>
  );
}

function UsageRow({ label, value, hint, children }: { label: string; value: string; hint: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-medium text-fg">{label}</span>
        <span className="text-sm font-semibold tabular text-fg">{value}</span>
      </div>
      {children}
      <div className="mt-1 text-xs text-muted">{hint}</div>
    </div>
  );
}

function ChannelHealth() {
  const orgs = useAdmin((s) => s.orgs);
  const web = useAdmin((s) => s.webChat);
  const wa = useAdmin((s) => s.whatsapp);
  const email = useAdmin((s) => s.email);
  const cell = (status: Health, text: string) => <HealthBadge status={status}>{text}</HealthBadge>;
  return (
    <Card>
      <CardHeader
        title="Channel health"
        description="MVP channels: web chat, WhatsApp, email"
        actions={
          <Link to="/channels" className={buttonVariants({ variant: 'ghost', size: 'xs' })}>
            Channels
            <ArrowRight className="!size-3" />
          </Link>
        }
      />
      <CardBody>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wide text-faint">
              <th className="pb-2 font-semibold">Organisation</th>
              <th className="pb-2 font-semibold">
                <ChannelIcon channel="web_chat" withLabel className="text-faint" />
              </th>
              <th className="pb-2 font-semibold">
                <ChannelIcon channel="whatsapp" withLabel className="text-faint" />
              </th>
              <th className="pb-2 font-semibold">
                <ChannelIcon channel="email" withLabel className="text-faint" />
              </th>
            </tr>
          </thead>
          <tbody>
            {orgs.map((o) => {
              const w = web.find((x) => x.organizationId === o.id);
              const a = wa.find((x) => x.organizationId === o.id);
              const e = email.find((x) => x.organizationId === o.id);
              const eFail = e && [e.spf, e.dkim, e.dmarc].find((x) => x.status === 'fail');
              const eWarn = e && [e.spf, e.dkim, e.dmarc].find((x) => x.status === 'warn');
              return (
                <tr key={o.id} className="border-t border-border">
                  <td className="py-2.5 pr-2">
                    <OrgTag id={o.id} />
                  </td>
                  <td className="py-2.5 pr-2">{w?.status === 'live' ? cell('pass', 'Live') : cell('off', 'Not installed')}</td>
                  <td className="py-2.5 pr-2">{a?.status === 'connected' ? cell('pass', a.qualityRating ? `Live · ${a.qualityRating}` : 'Live') : a?.status === 'onboarding' ? cell('pending', 'Meta onboarding') : cell('off', 'Not connected')}</td>
                  <td className="py-2.5">{LIVE ? (e ? cell('pass', 'Connected') : cell('off', 'Not connected')) : eFail ? cell('fail', 'DKIM failing') : eWarn ? cell('warn', 'DMARC p=none') : cell('pass', 'Authenticated')}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
          <TriangleAlert className="size-3.5 text-warn" aria-hidden />
          Voice and other channels arrive in V1. The router is channel-agnostic — adding one is a connector, not a redesign.
        </p>
      </CardBody>
    </Card>
  );
}
