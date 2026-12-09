import type { ToolDef } from '@akili/testing';
import { Badge, Button, Card, Dialog, DialogContent, DialogFooter, Input, Label, Select, Switch, Table, Td, Th, Tr, cn, toast } from '@akili/ui';
import { Eye, EyeOff, Lock, PencilLine, ShieldAlert, ShieldCheck, UserCheck } from 'lucide-react';
import { useId, useState } from 'react';
import { LockNote, Mono, OrgTag } from '../components/bits';
import { Page } from '../components/page';
import { SectionDiff, VersionStatus } from '../components/versioning';
import { diffEntities, stripMeta } from '../lib/diff';
import { useAdmin, useScope } from '../store';

export const tierInfo: { tier: ToolDef['tier']; title: string; rule: string; tone: 'good' | 'info' | 'warn' | 'critical'; Icon: typeof Eye }[] = [
  { tier: 0, title: 'Read-only, non-sensitive', rule: 'AI may call freely.', tone: 'good', Icon: Eye },
  { tier: 1, title: 'Read, sensitive', rule: 'Requires a verified customer.', tone: 'good', Icon: EyeOff },
  { tier: 2, title: 'Write, reversible', rule: 'Verified customer + confirmation turn + audit.', tone: 'info', Icon: PencilLine },
  { tier: 3, title: 'Write, irreversible or financial', rule: 'Human approval by default. You may grant autonomy per tool, under an amount ceiling.', tone: 'warn', Icon: ShieldAlert },
  { tier: 4, title: 'Prohibited to AI', rule: 'Always a human, under any configuration. Not editable.', tone: 'critical', Icon: Lock },
];

export function ToolsPage() {
  const tools = useAdmin((s) => s.tools);
  const { inScope } = useScope();
  const [edit, setEdit] = useState<ToolDef | null>(null);
  const rows = tools.filter((t) => inScope(t.organizationId));
  return (
    <Page title="Tools" description="Typed, tiered actions the AI may take. Every tool has a JSON Schema, an idempotency key, a risk tier and an authorisation policy. Tiers 0–2 can run autonomously; Tier 3 needs a human unless granted; Tier 4 is always human.">
      <div className="mb-4 grid gap-2 md:grid-cols-5">
        {tierInfo.map((t) => (
          <Card key={t.tier} className="p-3">
            <div className="flex items-center gap-2">
              <Badge tone={t.tone}>
                <t.Icon aria-hidden />
                Tier {t.tier}
              </Badge>
              <span className="text-[11px] text-faint">{rows.filter((x) => x.tier === t.tier).length} tools</span>
            </div>
            <div className="mt-1.5 text-[13px] font-medium text-fg">{t.title}</div>
            <div className="mt-0.5 text-xs text-muted">{t.rule}</div>
          </Card>
        ))}
      </div>
      <Card>
        <Table>
          <thead>
            <tr>
              <Th>Tool</Th>
              <Th>Tier</Th>
              <Th>Organisation</Th>
              <Th>AI autonomy</Th>
              <Th className="text-right">Calls · 30 d</Th>
              <Th className="text-right">Success</Th>
              <Th className="text-right">p95</Th>
              <Th>Version</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {[0, 1, 2, 3, 4].map((tier) => {
              const group = rows.filter((t) => t.tier === tier);
              if (!group.length) return null;
              const info = tierInfo[tier];
              return [
                <tr key={`h${tier}`} className="bg-surface-2/70">
                  <td colSpan={9} className="border-b border-border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
                    Tier {tier} · {info.title}
                  </td>
                </tr>,
                ...group.map((t) => (
                  <Tr key={t.id}>
                    <Td>
                      <div className="text-[13px] font-medium text-fg">{t.name}</div>
                      <div className="mt-0.5">
                        <Mono>{t.key}</Mono>
                      </div>
                      <div className="mt-0.5 max-w-sm text-[11px] text-muted">{t.description}</div>
                    </Td>
                    <Td>
                      <Badge tone={info.tone}>
                        <info.Icon aria-hidden />
                        {tier}
                      </Badge>
                    </Td>
                    <Td>
                      <OrgTag id={t.organizationId} short />
                    </Td>
                    <Td className="text-xs">
                      <Autonomy t={t} />
                    </Td>
                    <Td className="text-right text-xs tabular text-fg">{t.calls30d.toLocaleString()}</Td>
                    <Td className={cn('text-right text-xs tabular', t.successRate >= 0.98 ? 'text-fg' : 'text-warn')}>{t.calls30d ? `${(t.successRate * 100).toFixed(1)}%` : '—'}</Td>
                    <Td className="whitespace-nowrap text-right text-xs tabular text-muted">{t.p95ms ? `${t.p95ms} ms` : '—'}</Td>
                    <Td>
                      <VersionStatus meta={t.meta} />
                    </Td>
                    <Td className="text-right">
                      {t.tier === 4 ? (
                        <span className="inline-flex items-center gap-1 text-xs text-muted">
                          <Lock className="size-3" aria-hidden />
                          Fixed
                        </span>
                      ) : (
                        <Button size="xs" variant="secondary" onClick={() => setEdit(t)}>
                          Policy
                        </Button>
                      )}
                    </Td>
                  </Tr>
                )),
              ];
            })}
          </tbody>
        </Table>
      </Card>
      {edit && <ToolDialog tool={edit} onClose={() => setEdit(null)} />}
    </Page>
  );
}

function Autonomy({ t }: { t: ToolDef }) {
  if (t.tier === 4)
    return (
      <span className="inline-flex items-center gap-1 font-medium text-critical">
        <Lock className="size-3" aria-hidden />
        Always human
      </span>
    );
  if (t.tier === 3)
    return t.autonomous && t.ceiling ? (
      <span className="inline-flex flex-col">
        <span className="inline-flex items-center gap-1 font-medium text-warn">
          <ShieldCheck className="size-3" aria-hidden />
          Autonomous ≤ {t.ceiling.currency} {t.ceiling.amount.toLocaleString()}
        </span>
        <span className="text-[11px] text-muted">{t.ceiling.condition}; above → {t.approvalQueue}</span>
      </span>
    ) : (
      <span className="inline-flex flex-col">
        <span className="inline-flex items-center gap-1 font-medium text-fg">
          <UserCheck className="size-3" aria-hidden />
          Human approval
        </span>
        <span className="text-[11px] text-muted">{t.approvalQueue}</span>
      </span>
    );
  return t.autonomous ? (
    <span className="inline-flex flex-col">
      <span className="inline-flex items-center gap-1 whitespace-nowrap text-good">
        <ShieldCheck className="size-3" aria-hidden />
        Autonomous
      </span>
      {t.tier >= 1 && <span className="text-[11px] text-muted">{t.tier === 2 ? 'Verified customer + confirmation' : 'Verified customer'}</span>}
    </span>
  ) : (
    <span className="text-muted">Disabled for AI</span>
  );
}

function ToolDialog({ tool, onClose }: { tool: ToolDef; onClose: () => void }) {
  const publish = useAdmin((s) => s.publish);
  const [f, setF] = useState<ToolDef>(tool);
  const ids = { tier: useId(), amt: useId(), cur: useId(), cond: useId(), q: useId() };
  const changes = diffEntities(stripMeta(tool), stripMeta(f));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={`${tool.name} — authorisation policy`} description={`${tool.key} · publishing creates v${tool.meta.version + 1}, live in seconds`} className="w-[560px]">
        <div className="space-y-4">
          <div>
            <Label htmlFor={ids.tier}>Risk tier</Label>
            <Select id={ids.tier} value={f.tier} onChange={(e) => setF({ ...f, tier: Number(e.target.value) as ToolDef['tier'], autonomous: Number(e.target.value) <= 2 })}>
              {tierInfo.map((t) => (
                <option key={t.tier} value={t.tier} disabled={t.tier < tool.tier && tool.tier >= 3}>
                  Tier {t.tier} — {t.title}
                  {t.tier < tool.tier && tool.tier >= 3 ? ' (cannot lower)' : ''}
                </option>
              ))}
            </Select>
            <p className="mt-1 text-xs text-muted">Tiers can be raised at any time. Lowering a Tier 3 tool requires platform review; a tool moved to Tier 4 can never come back.</p>
          </div>
          {f.tier <= 2 && (
            <div className="flex items-center justify-between rounded-md border border-border p-3">
              <div>
                <div className="text-[13px] font-medium text-fg">Allow AI to call autonomously</div>
                <div className="text-xs text-muted">{tierInfo[f.tier].rule}</div>
              </div>
              <Switch aria-label="Allow autonomous calls" checked={f.autonomous} onCheckedChange={(v) => setF({ ...f, autonomous: v })} />
            </div>
          )}
          {f.tier === 3 && (
            <div className="space-y-3 rounded-md border border-warn/40 bg-warn-soft/40 p-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[13px] font-medium text-fg">Grant autonomous execution</div>
                  <div className="text-xs text-muted">Off: every call becomes an approval work item. On: AI acts below the ceiling, with a mandatory audit trail.</div>
                </div>
                <Switch aria-label="Grant autonomous execution" checked={f.autonomous} onCheckedChange={(v) => setF({ ...f, autonomous: v, ceiling: v ? f.ceiling ?? { currency: 'NGN', amount: 10000, condition: 'Verified customers only' } : undefined })} />
              </div>
              {f.autonomous && f.ceiling && (
                <div className="grid grid-cols-[110px_1fr] gap-2">
                  <div>
                    <Label htmlFor={ids.cur}>Currency</Label>
                    <Select id={ids.cur} value={f.ceiling.currency} onChange={(e) => setF({ ...f, ceiling: { ...f.ceiling!, currency: e.target.value } })}>
                      {['NGN', 'KES', 'ZAR', 'USD'].map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor={ids.amt}>Amount ceiling per call</Label>
                    <Input id={ids.amt} type="number" min={0} value={f.ceiling.amount} onChange={(e) => setF({ ...f, ceiling: { ...f.ceiling!, amount: Number(e.target.value) } })} />
                  </div>
                  <div className="col-span-2">
                    <Label htmlFor={ids.cond}>Condition</Label>
                    <Input id={ids.cond} value={f.ceiling.condition} onChange={(e) => setF({ ...f, ceiling: { ...f.ceiling!, condition: e.target.value } })} />
                  </div>
                </div>
              )}
              <div>
                <Label htmlFor={ids.q}>Approval queue (above ceiling or when not granted)</Label>
                <Input id={ids.q} value={f.approvalQueue ?? ''} onChange={(e) => setF({ ...f, approvalQueue: e.target.value })} />
              </div>
            </div>
          )}
          {f.tier === 4 && <LockNote title="Tier 4 is final">Once published, this tool is never autonomous under any configuration and cannot be moved back below Tier 4. Handover trigger 3 fires before the AI collects any inputs.</LockNote>}
          <div>
            <div className="mb-1 text-xs font-medium text-muted">Changes</div>
            <SectionDiff changes={changes} empty="No changes yet." />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!changes.length}
            onClick={() => {
              const v = publish('tools', tool.id, f, f.tier === 3 && f.autonomous && !tool.autonomous ? `Granted autonomy ≤ ${f.ceiling?.currency} ${f.ceiling?.amount.toLocaleString()}` : undefined, f.tier === 3 && f.autonomous && !tool.autonomous ? 'tool.autonomy_granted' : 'config.published');
              toast(`${tool.name} policy published · v${v}`, { body: 'Live in seconds · no deployment · audited', tone: 'good' });
              onClose();
            }}
          >
            Publish v{tool.meta.version + 1}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
