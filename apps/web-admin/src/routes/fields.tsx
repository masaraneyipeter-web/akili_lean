import type { CustomField } from '@akili/testing';
import { Badge, Button, Card, CardHeader, Dialog, DialogContent, DialogFooter, Input, Label, Select, Switch, Table, Td, Th, Tr, toast } from '@akili/ui';
import { Hash, Lock, Plus, Tag, TextCursorInput, X } from 'lucide-react';
import { useId, useState } from 'react';
import { OrgTag } from '../components/bits';
import { Page } from '../components/page';
import { SectionDiff, VersionCell } from '../components/versioning';
import { diffEntities, stripMeta } from '../lib/diff';
import { useAdmin, useScope } from '../store';

const typeLabel: Record<CustomField['type'], string> = { text: 'Text', number: 'Number', select: 'Dropdown', date: 'Date', boolean: 'Yes / no' };

export function FieldsPage() {
  const tags = useAdmin((s) => s.tags);
  const fields = useAdmin((s) => s.customFields);
  const addTag = useAdmin((s) => s.addTag);
  const removeTag = useAdmin((s) => s.removeTag);
  const orgs = useAdmin((s) => s.orgs);
  const { inScope, orgScope } = useScope();
  const [tag, setTag] = useState('');
  const [tagOrg, setTagOrg] = useState(orgScope === 'all' ? 'tenant' : orgScope);
  const [edit, setEdit] = useState<CustomField | 'new' | null>(null);
  const visibleTags = tags.filter((t) => t.organizationId === 'tenant' || inScope(t.organizationId)).sort((a, b) => b.uses30d - a.uses30d);
  const visibleFields = fields.filter((f) => f.organizationId === 'tenant' || inScope(f.organizationId));
  return (
    <Page title="Tags & custom fields" description="Tags label tickets for search, workflows and reporting. Custom fields capture structured data agents and AI fill in — like a transaction or policy number." wide>
      <div className="space-y-4">
        <Card>
          <CardHeader
            title="Custom fields"
            description="Versioned. Fields marked PII are masked in the agent UI and redacted before AI processing."
            icon={<TextCursorInput />}
            actions={
              <Button size="sm" variant="primary" onClick={() => setEdit('new')}>
                <Plus />
                Add field
              </Button>
            }
          />
          <Table>
            <thead>
              <tr>
                <Th>Field</Th>
                <Th>On</Th>
                <Th>Type</Th>
                <Th>Scope</Th>
                <Th>Rules</Th>
                <Th>Version</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {visibleFields.map((f) => (
                <Tr key={f.id}>
                  <Td>
                    <span className="block text-[13px] font-medium text-fg">{f.name}</span>
                    <span className="block font-mono text-[11px] text-faint">{f.key}</span>
                  </Td>
                  <Td className="text-xs capitalize text-fg">{f.entity}</Td>
                  <Td className="text-xs text-fg">
                    {typeLabel[f.type]}
                    {f.options && <span className="block text-[11px] text-muted">{f.options.length} options</span>}
                    {f.pattern && (
                      <span className="mt-0.5 flex items-center gap-1 whitespace-nowrap font-mono text-[11px] text-muted">
                        <Hash className="size-3" aria-hidden />
                        {f.pattern}
                      </span>
                    )}
                  </Td>
                  <Td>
                    <OrgTag id={f.organizationId} short />
                  </Td>
                  <Td>
                    <span className="flex flex-wrap gap-1">
                      {f.requiredOnClose && <Badge tone="info">Required to resolve</Badge>}
                      {f.pii && <Badge tone="serious">PII · masked</Badge>}
                      {!f.requiredOnClose && !f.pii && <span className="text-xs text-faint">Optional</span>}
                    </span>
                  </Td>
                  <Td>
                    <VersionCell meta={f.meta} />
                  </Td>
                  <Td className="text-right">
                    <Button size="xs" variant="ghost" onClick={() => setEdit(f)}>
                      Edit
                    </Button>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </Card>

        <Card>
          <CardHeader title="Tags" description={`${visibleTags.length} tags · sorted by use in the last 30 days. System tags are used by routing and cannot be archived.`} icon={<Tag />} />
          <div className="flex flex-wrap gap-2 px-4 pb-3">
            {visibleTags.map((t) => (
              <span key={t.name} className="inline-flex items-center gap-2 rounded-full border border-border bg-surface-2 py-1 pl-2.5 pr-1 text-xs" title={`Created by ${t.createdBy}`}>
                {t.organizationId !== 'tenant' && <span className="size-2 rounded-full" style={{ background: orgs.find((o) => o.id === t.organizationId)?.color }} aria-hidden />}
                <span className="font-mono text-fg">{t.name}</span>
                <span className="sr-only">{t.organizationId === 'tenant' ? 'Tenant-wide' : orgs.find((o) => o.id === t.organizationId)?.name}</span>
                <span className="tabular text-muted">{t.uses30d.toLocaleString()}</span>
                {t.createdBy === 'System' ? (
                  <span className="inline-flex size-5 items-center justify-center text-faint" aria-label="System tag">
                    <Lock className="size-3" aria-hidden />
                  </span>
                ) : (
                  <button
                    type="button"
                    className="inline-flex size-5 cursor-pointer items-center justify-center rounded-full text-muted hover:bg-surface hover:text-critical"
                    aria-label={`Archive tag ${t.name}`}
                    onClick={() => {
                      removeTag(t.name);
                      toast(`Tag “${t.name}” archived`, { body: 'Existing tickets keep it; it can no longer be applied.', undo: () => addTag(t) });
                    }}
                  >
                    <X className="size-3" />
                  </button>
                )}
              </span>
            ))}
          </div>
          <form
            className="flex flex-wrap items-center gap-2 border-t border-border p-3"
            onSubmit={(e) => {
              e.preventDefault();
              const name = tag.trim().toLowerCase().replace(/\s+/g, '-');
              if (!name) return;
              if (tags.some((t) => t.name === name)) {
                toast(`Tag “${name}” already exists`, { tone: 'warn' });
                return;
              }
              addTag({ name, organizationId: tagOrg, uses30d: 0, createdBy: 'Adaeze Okafor' });
              toast(`Tag “${name}” created`, { tone: 'good' });
              setTag('');
            }}
          >
            <Input aria-label="New tag" value={tag} onChange={(e) => setTag(e.target.value)} placeholder="new-tag" className="w-48 font-mono" />
            <Select aria-label="Tag organisation" value={tagOrg} onChange={(e) => setTagOrg(e.target.value)} className="w-48">
              <option value="tenant">Tenant-wide</option>
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </Select>
            <Button type="submit" size="sm" disabled={!tag.trim()}>
              <Plus />
              Add tag
            </Button>
          </form>
        </Card>

      </div>
      {edit && <FieldDialog field={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </Page>
  );
}

function FieldDialog({ field, onClose }: { field: CustomField | null; onClose: () => void }) {
  const orgs = useAdmin((s) => s.orgs);
  const publish = useAdmin((s) => s.publish);
  const create = useAdmin((s) => s.createEntity);
  const blank: Omit<CustomField, 'meta'> = { id: `cf_${Date.now().toString(36)}`, name: '', key: '', entity: 'ticket', type: 'text', organizationId: 'tenant', requiredOnClose: false, pii: false };
  const [f, setF] = useState<Omit<CustomField, 'meta'>>(field ? stripMeta(field) : blank);
  const [opts, setOpts] = useState((field?.options ?? []).join(', '));
  const ids = { n: useId(), k: useId(), e: useId(), t: useId(), o: useId(), p: useId(), op: useId() };
  const next = { ...f, options: f.type === 'select' ? opts.split(',').map((x) => x.trim()).filter(Boolean) : undefined };
  const changes = field ? diffEntities(stripMeta(field), next) : [];
  const keyFromName = (n: string) => n.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 32);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={field ? `Edit field · ${field.name}` : 'Add custom field'} description={field ? `Publishing creates v${field.meta.version + 1}. The key is immutable once data exists.` : 'Available to agents, workflows and AI tools as soon as it is published.'} className="w-[580px]">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor={ids.n}>Name</Label>
            <Input id={ids.n} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value, key: field ? f.key : keyFromName(e.target.value) })} autoFocus />
          </div>
          <div>
            <Label htmlFor={ids.k}>Key</Label>
            <Input id={ids.k} value={f.key} disabled={!!field} onChange={(e) => setF({ ...f, key: keyFromName(e.target.value) })} className="font-mono" />
          </div>
          <div>
            <Label htmlFor={ids.e}>Attached to</Label>
            <Select id={ids.e} value={f.entity} disabled={!!field} onChange={(e) => setF({ ...f, entity: e.target.value as CustomField['entity'] })}>
              <option value="ticket">Ticket</option>
              <option value="customer">Customer</option>
            </Select>
          </div>
          <div>
            <Label htmlFor={ids.t}>Type</Label>
            <Select id={ids.t} value={f.type} disabled={!!field} onChange={(e) => setF({ ...f, type: e.target.value as CustomField['type'] })}>
              {Object.entries(typeLabel).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor={ids.o}>Organisation</Label>
            <Select id={ids.o} value={f.organizationId} onChange={(e) => setF({ ...f, organizationId: e.target.value })}>
              <option value="tenant">Tenant-wide</option>
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </Select>
          </div>
          {f.type === 'text' && (
            <div>
              <Label htmlFor={ids.p}>Validation pattern (optional)</Label>
              <Input id={ids.p} value={f.pattern ?? ''} onChange={(e) => setF({ ...f, pattern: e.target.value || undefined })} placeholder="ABC-[0-9]{6}" className="font-mono" />
            </div>
          )}
          {f.type === 'select' && (
            <div className="col-span-2">
              <Label htmlFor={ids.op}>Options (comma-separated)</Label>
              <Input id={ids.op} value={opts} onChange={(e) => setOpts(e.target.value)} placeholder="Sendy, G4S Courier, Own fleet" />
            </div>
          )}
          <label className="col-span-2 flex items-center justify-between gap-3 rounded-md border border-border p-3">
            <span>
              <span className="block text-[13px] font-medium text-fg">Required to resolve</span>
              <span className="block text-xs text-muted">Agents and AI cannot resolve a ticket without it.</span>
            </span>
            <Switch checked={f.requiredOnClose} onCheckedChange={(v) => setF({ ...f, requiredOnClose: v })} aria-label="Required to resolve" />
          </label>
          <label className="col-span-2 flex items-center justify-between gap-3 rounded-md border border-border p-3">
            <span>
              <span className="block text-[13px] font-medium text-fg">Contains personal data</span>
              <span className="block text-xs text-muted">Masked in the agent UI (reveal needs step-up) and redacted before it reaches a model.</span>
            </span>
            <Switch checked={f.pii} onCheckedChange={(v) => setF({ ...f, pii: v })} aria-label="Contains personal data" />
          </label>
        </div>
        {field && (
          <div className="mt-3">
            <SectionDiff changes={changes} empty="No changes yet." />
          </div>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!f.name.trim() || !f.key || (!!field && !changes.length)}
            onClick={() => {
              if (field) {
                const v = publish('customFields', field.id, { ...next, meta: field.meta });
                toast(`${f.name} published · v${v}`, { body: 'Live in seconds · no deployment', tone: 'good' });
              } else {
                create('customFields', next, true);
                toast(`Field “${f.name}” added`, { body: 'Published v1 — visible in the agent workspace now.', tone: 'good' });
              }
              onClose();
            }}
          >
            {field ? `Publish v${field.meta.version + 1}` : 'Add field'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
