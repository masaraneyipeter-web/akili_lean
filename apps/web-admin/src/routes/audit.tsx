import type { AuditEntry } from '@akili/testing';
import { Avatar, Badge, Button, Card, Dialog, DialogContent, Input, Select, Table, Td, Th, Tr, cn, dateTime, timeAgo } from '@akili/ui';
import { Download, Link2, Lock, Search, ShieldCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CopyButton, KV, Mono, OrgTag, downloadCsv, orgName } from '../components/bits';
import { Page } from '../components/page';
import { SectionDiff } from '../components/versioning';
import { useAdmin, useScope } from '../store';

const labels: Record<string, string> = {
  'config.published': 'published',
  'config.draft_saved': 'saved a draft of',
  'config.draft_discarded': 'discarded a draft of',
  'config.created': 'created',
  'config.draft_created': 'created a draft of',
  'eval.completed': 'completed evaluation',
  'prompt.promoted': 'promoted a prompt on',
  'prompt.rolled_back': 'rolled back the prompt on',
  'channel.health_changed': 'reported a health change on',
  'channel.onboarding_started': 'started onboarding for',
  'channel.recheck': 're-checked',
  'user.invited': 'invited',
  'user.suspended': 'suspended',
  'user.reactivated': 'reactivated',
  'user.mfa_reset': 'reset MFA for',
  'role.assigned': 'changed the role of',
  'role.created': 'created role',
  'org.created': 'created organisation',
  'tenant.provisioned': 'provisioned tenant',
  'registry.probe': 'ran',
  'knowledge.published': 'published article',
  'knowledge.ingested': 'ingested into',
  'tag.created': 'created tag',
  'tag.archived': 'archived tag',
  'ledger.line_challenged': 'challenged ledger line',
  'ledger.exported': 'exported',
  'tool.autonomy_granted': 'granted autonomy on',
};
export const actionLabel = (a: string) => labels[a] ?? a.replace(/[._]/g, ' ');

const actionTone = (a: string) =>
  a.startsWith('config.published') || a === 'prompt.promoted' || a === 'knowledge.published' ? 'good' : a.includes('draft') ? 'note' : a.startsWith('user') || a.startsWith('role') ? 'info' : a.includes('fail') || a.includes('health') || a.includes('challenged') ? 'warn' : 'neutral';

export function AuditPage() {
  const audit = useAdmin((s) => s.audit);
  const { inScope } = useScope();
  const [q, setQ] = useState('');
  const [actor, setActor] = useState('all');
  const [action, setAction] = useState('all');
  const [objType, setObjType] = useState('all');
  const [open, setOpen] = useState<AuditEntry | null>(null);

  const actors = useMemo(() => Array.from(new Set(audit.map((a) => a.actor))).sort(), [audit]);
  const actions = useMemo(() => Array.from(new Set(audit.map((a) => a.action))).sort(), [audit]);
  const types = useMemo(() => Array.from(new Set(audit.map((a) => a.objectType))).sort(), [audit]);

  const rows = audit.filter(
    (a) =>
      inScope(a.organizationId) &&
      (actor === 'all' || a.actor === actor) &&
      (action === 'all' || a.action === action) &&
      (objType === 'all' || a.objectType === objType) &&
      (!q || `${a.objectName} ${a.traceId} ${a.actor} ${a.changes.map((c) => c.field + c.after).join(' ')}`.toLowerCase().includes(q.toLowerCase())),
  );

  return (
    <Page
      title="Audit log"
      description="Every configuration change, sign-in-relevant event and AI governance action. Append-only and hash-chained — entries cannot be edited or deleted, including by tenant admins."
      actions={
        <Button
          size="sm"
          onClick={() =>
            downloadCsv('akili-audit-log.csv', [
              ['id', 'at', 'actor', 'actor_type', 'action', 'object_type', 'object_id', 'object_name', 'organization', 'version', 'changes', 'trace_id', 'hash'],
              ...rows.map((a) => [a.id, new Date(a.at).toISOString(), a.actor, a.actorType, a.action, a.objectType, a.objectId, a.objectName, orgName(a.organizationId), a.version, a.changes.map((c) => `${c.field}: ${c.before} -> ${c.after}`).join('; '), a.traceId, a.hash]),
            ])
          }
        >
          <Download />
          Export CSV
        </Button>
      }
    >
      <div className="mb-3 flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs text-muted">
        <Lock className="size-3.5 text-fg" aria-hidden />
        <span>
          <span className="font-semibold text-fg">Immutable.</span> Configuration writes block until their audit record is durable; the chain is verified hourly.
        </span>
        <Badge tone="good" className="ml-auto">
          <ShieldCheck aria-hidden />
          Chain verified {timeAgo(Date.now() - 11 * 60_000)}
        </Badge>
      </div>
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <div className="relative w-72">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" aria-hidden />
            <Input aria-label="Search audit log" placeholder="Search object, trace id, field…" value={q} onChange={(e) => setQ(e.target.value)} className="pl-8" />
          </div>
          <Select aria-label="Actor" value={actor} onChange={(e) => setActor(e.target.value)} className="w-48">
            <option value="all">All actors</option>
            {actors.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </Select>
          <Select aria-label="Action" value={action} onChange={(e) => setAction(e.target.value)} className="w-52">
            <option value="all">All actions</option>
            {actions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </Select>
          <Select aria-label="Object type" value={objType} onChange={(e) => setObjType(e.target.value)} className="w-44">
            <option value="all">All object types</option>
            {types.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </Select>
          <span className="ml-auto text-xs text-muted">{rows.length} entries</span>
        </div>
        <Table>
          <thead>
            <tr>
              <Th>When</Th>
              <Th>Actor</Th>
              <Th>Action</Th>
              <Th>Object</Th>
              <Th>Change</Th>
              <Th>Trace</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <Tr key={a.id} className="cursor-pointer" onClick={() => setOpen(a)}>
                <Td className="whitespace-nowrap text-xs text-muted" title={new Date(a.at).toISOString()}>
                  {dateTime(a.at)}
                </Td>
                <Td>
                  <span className="inline-flex items-center gap-2 whitespace-nowrap">
                    <Avatar initials={a.actorType === 'user' ? a.actor.split(' ').map((p) => p[0]).join('').slice(0, 2) : a.actorType === 'api' ? 'API' : 'SY'} size="xs" ai={a.actorType === 'system'} />
                    <span className="text-[13px] text-fg">{a.actor}</span>
                  </span>
                </Td>
                <Td>
                  <Badge tone={actionTone(a.action) as 'good'}>{a.action}</Badge>
                </Td>
                <Td>
                  <button className="block max-w-60 cursor-pointer truncate text-left text-[13px] font-medium text-fg hover:underline" onClick={() => setOpen(a)}>
                    {a.objectName}
                  </button>
                  <div className="flex items-center gap-2 text-[11px] text-muted">
                    <span>
                      {a.objectType}
                      {a.version ? ` · v${a.version}` : ''}
                    </span>
                    <OrgTag id={a.organizationId} short className="text-[11px]" />
                  </div>
                </Td>
                <Td className="min-w-60 max-w-80 text-xs">
                  {a.changes[0] ? (
                    <span className="line-clamp-2">
                      <span className="text-muted">{a.changes[0].field}: </span>
                      <span className="text-muted line-through">{a.changes[0].before}</span> <span aria-hidden>→</span> <span className="text-fg">{a.changes[0].after}</span>
                      {a.changes.length > 1 && <span className="text-faint"> +{a.changes.length - 1}</span>}
                    </span>
                  ) : (
                    <span className="text-faint">—</span>
                  )}
                </Td>
                <Td>
                  <Mono>{a.traceId.slice(0, 8)}</Mono>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </Card>
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        {open && (
          <DialogContent side="right" title={`${open.objectType}: ${open.objectName}`} description={`${open.actor} ${actionLabel(open.action)} · ${new Date(open.at).toLocaleString()}`} className="w-[520px]">
            <dl className="divide-y divide-border">
              <KV k="Action">
                <Badge tone={actionTone(open.action) as 'good'}>{open.action}</Badge>
              </KV>
              <KV k="Actor">
                {open.actor} <span className="text-muted">({open.actorType})</span>
              </KV>
              <KV k="Organisation">
                <OrgTag id={open.organizationId} />
              </KV>
              {open.version !== undefined && <KV k="Version">v{open.version}</KV>}
              {open.ip && <KV k="Source IP">{open.ip}</KV>}
              <KV k="Trace id">
                <span className="inline-flex items-center gap-1">
                  <Mono>{open.traceId}</Mono>
                  <CopyButton text={open.traceId} label="Copy trace id" />
                </span>
              </KV>
              <KV k="Entry hash">
                <span className="inline-flex items-center gap-1">
                  <Link2 className="size-3 text-faint" aria-hidden />
                  <Mono>sha256:{open.hash}…</Mono>
                </span>
              </KV>
            </dl>
            <h4 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wide text-faint">Before / after</h4>
            <SectionDiff changes={open.changes} empty="This event carries no field-level change." />
            <p className={cn('mt-4 flex items-start gap-2 rounded-md bg-surface-2 p-2.5 text-xs text-muted')}>
              <Lock className="mt-0.5 size-3.5 shrink-0 text-fg" aria-hidden />
              This record is immutable. To correct a configuration, publish a new version — the correction is audited too.
            </p>
          </DialogContent>
        )}
      </Dialog>
    </Page>
  );
}
