import { entitlements, featureAvailability, featureFlags, type FeatureAvailability } from '@akili/testing';
import { Badge, Card, CardBody, CardHeader, Table, Td, Th, Tooltip, Tr, cn, timeAgo } from '@akili/ui';
import { Link } from '@tanstack/react-router';
import { CheckCircle2, Cpu, Flag, Lock, Receipt, XCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { OrgTag } from '../components/bits';
import { Page } from '../components/page';
import { useAdmin, useScope } from '../store';

const MECH = {
  flag: { label: 'Flag', icon: <Flag aria-hidden />, cls: 'border-info/40 bg-info-soft text-info' },
  entitlement: { label: 'Entitlement', icon: <Receipt aria-hidden />, cls: 'border-note-border bg-note-soft text-note' },
  capability: { label: 'Capability', icon: <Cpu aria-hidden />, cls: 'border-ai-border bg-ai-soft text-ai' },
} as const;
type Mech = keyof typeof MECH;

function MechChip({ m, blocking, title }: { m: Mech; blocking?: boolean; title?: string }) {
  return (
    <span title={title} className={cn('inline-flex items-center gap-1 rounded border px-1.5 py-px text-[11px] font-medium [&_svg]:size-3', MECH[m].cls, blocking === false && 'opacity-40')}>
      {MECH[m].icon}
      {MECH[m].label}
      {blocking && <span className="sr-only"> (blocking)</span>}
    </span>
  );
}

function Explainer({ m, title, question, who, example, children }: { m: Mech; title: string; question: string; who: string; example: string; children?: ReactNode }) {
  return (
    <Card className="flex flex-col">
      <CardBody className="flex-1 space-y-2 pt-4">
        <div className="flex items-center justify-between gap-2">
          <MechChip m={m} />
          <span className="text-[11px] text-muted">{who}</span>
        </div>
        <div className="text-[15px] font-semibold text-fg">{title}</div>
        <p className="text-[13px] font-medium text-fg">“{question}”</p>
        <p className="text-xs leading-relaxed text-muted">{example}</p>
        {children}
      </CardBody>
    </Card>
  );
}

function blockers(c: FeatureAvailability['perOrg'][string]): Mech[] {
  const b: Mech[] = [];
  if (c.flag === 'off' || c.flag === 'partial') b.push('flag');
  if (!c.entitled) b.push('entitlement');
  if (!c.capable) b.push('capability');
  return b;
}

export function FeaturesPage() {
  const orgs = useAdmin((s) => s.orgs);
  const { inScope } = useScope();
  const cols = orgs.filter((o) => inScope(o.id) && featureAvailability[0].perOrg[o.id]);
  return (
    <Page title="Flags, entitlements & capabilities" description="Three different mechanisms decide whether something works. They are owned by different people and change for different reasons — so AKILI keeps them separate and always says which one is in the way." wide>
      <div className="mb-4 grid gap-3 lg:grid-cols-3">
        <Explainer m="flag" title="Feature flag" question="Is this code path turned on yet?" who="AKILI engineering · Unleash" example="Progressive delivery: a new capability rolls out to 10% of tenants, then 50%, then everyone. Temporary — flags are removed once a feature is fully released." />
        <Explainer m="entitlement" title="Entitlement" question="Did the customer buy it?" who="Commercial · Growth plan" example="What the contract includes: seats, channels, one indigenous language at T1, included verified resolutions. Changes when the plan changes, never by deployment." />
        <Explainer m="capability" title="Capability" question="Can the channel or language technically do it?" who="Platform facts" example="What is physically possible: WhatsApp needs a connected number; Swahili TTS is T4 so Swahili voice AI cannot work; email needs passing DKIM. Fixed by setup or by the provider, not by toggles." />
      </div>

      <Card className="mb-4">
        <CardHeader title="Why is a feature available — or not?" description="Each cell shows the verdict and which mechanism blocks it. Hover or focus a cell for the full reason." />
        <div className="overflow-x-auto">
          <Table>
            <thead>
              <tr>
                <Th className="min-w-56">Feature</Th>
                {cols.map((o) => (
                  <Th key={o.id} className="min-w-56">
                    <OrgTag id={o.id} />
                  </Th>
                ))}
              </tr>
            </thead>
            <tbody>
              {featureAvailability.map((f) => (
                <Tr key={f.feature}>
                  <Td>
                    <span className="block text-[13px] font-medium text-fg">{f.feature}</span>
                    <span className="block text-xs text-muted">{f.description}</span>
                  </Td>
                  {cols.map((o) => {
                    const c = f.perOrg[o.id];
                    const b = blockers(c);
                    return (
                      <Td key={o.id}>
                        <Tooltip content={c.reason}>
                          <div tabIndex={0} className="rounded focus-visible:outline-2 focus-visible:outline-primary">
                            <div className={cn('flex items-center gap-1.5 text-[13px] font-medium', c.ok ? 'text-good' : 'text-fg')}>
                              {c.ok ? <CheckCircle2 className="size-4 text-good" aria-hidden /> : <XCircle className="size-4 text-critical" aria-hidden />}
                              {c.ok ? 'Available' : 'Not available'}
                            </div>
                            {!c.ok && (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {b.length ? b.map((m) => <MechChip key={m} m={m} blocking />) : <Badge tone="outline">Setting</Badge>}
                              </div>
                            )}
                            <div className="mt-1 line-clamp-2 text-[11px] leading-snug text-muted">{c.reason}</div>
                          </div>
                        </Tooltip>
                      </Td>
                    );
                  })}
                </Tr>
              ))}
            </tbody>
          </Table>
        </div>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader
            title={
              <span className="flex items-center gap-2">
                <MechChip m="flag" />
                Feature flags
              </span>
            }
            description="Managed by AKILI in Unleash. Read-only here — visible so you know what is rolling out."
            actions={
              <Badge tone="outline">
                <Lock aria-hidden />
                Read-only
              </Badge>
            }
          />
          <Table>
            <thead>
              <tr>
                <Th>Flag</Th>
                <Th>Strategy</Th>
                <Th>Rollout</Th>
              </tr>
            </thead>
            <tbody>
              {featureFlags.map((f) => (
                <Tr key={f.key}>
                  <Td>
                    <span className="block text-[13px] font-medium text-fg">{f.name}</span>
                    <span className="block font-mono text-[11px] text-faint">{f.key}</span>
                    <span className="block text-[11px] text-muted">
                      {f.owner} · created {timeAgo(f.createdAt)}
                    </span>
                  </Td>
                  <Td className="text-xs text-fg">
                    {f.strategy === 'gradual' ? 'Gradual rollout' : f.strategy === 'tenant_list' ? 'Named organisations' : f.strategy === 'on' ? 'On for all' : 'Off for all'}
                    {f.orgs && (
                      <span className="mt-0.5 flex flex-wrap gap-1">
                        {f.orgs.map((o) => (
                          <OrgTag key={o} id={o} short />
                        ))}
                      </span>
                    )}
                  </Td>
                  <Td className="w-36">
                    <div className="flex items-center gap-2">
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                        <span className={cn('block h-full rounded-full', f.enabled ? 'bg-info' : 'bg-faint')} style={{ width: `${f.rollout}%` }} />
                      </span>
                      <span className="w-9 text-right text-[11px] tabular text-muted">{f.rollout}%</span>
                    </div>
                    <span className={cn('text-[11px] font-medium', f.enabled ? 'text-fg' : 'text-muted')}>{f.enabled ? 'Enabled' : 'Disabled'}</span>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader
              title={
                <span className="flex items-center gap-2">
                  <MechChip m="entitlement" />
                  Entitlements · Growth plan
                </span>
              }
              description="What Savanna CX’s contract includes. Changed by the account team, effective immediately."
            />
            <Table>
              <tbody>
                {entitlements.map((e) => (
                  <Tr key={e.key}>
                    <Td className="w-8">
                      {e.included ? <CheckCircle2 className="size-4 text-good" aria-label="Included" /> : <XCircle className="size-4 text-faint" aria-label="Not included" />}
                    </Td>
                    <Td>
                      <span className={cn('block text-[13px]', e.included ? 'text-fg' : 'text-muted')}>{e.name}</span>
                      {(e.usage || e.note) && <span className="block text-[11px] text-muted">{e.usage ?? e.note}</span>}
                    </Td>
                    <Td className="text-right text-xs text-fg">{e.limit ?? (e.included === 'Always' ? <Badge tone="good">Always</Badge> : e.note === 'V1' ? <Badge tone="outline">V1</Badge> : e.included ? 'Included' : <span className="text-muted">Add-on</span>)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </Card>
          <Card>
            <CardHeader
              title={
                <span className="flex items-center gap-2">
                  <MechChip m="capability" />
                  Capabilities
                </span>
              }
              description="Technical facts about channels and languages, maintained by the platform."
            />
            <CardBody className="space-y-2 text-[13px]">
              <Link to="/channels" className="flex items-center justify-between rounded-md border border-border px-3 py-2 hover:bg-surface-2">
                <span>
                  <span className="block font-medium text-fg">Channel capability matrix</span>
                  <span className="block text-xs text-muted">What web chat, WhatsApp and email can do — Part VIII §8.4.1</span>
                </span>
                <span className="text-xs text-primary">Open</span>
              </Link>
              <Link to="/ai/languages" className="flex items-center justify-between rounded-md border border-border px-3 py-2 hover:bg-surface-2">
                <span>
                  <span className="block font-medium text-fg">Language tier registry</span>
                  <span className="block text-xs text-muted">Text, STT and TTS tiers with effective tiers per modality</span>
                </span>
                <span className="text-xs text-primary">Open</span>
              </Link>
            </CardBody>
          </Card>
        </div>
      </div>
    </Page>
  );
}
