import type { OrgConfig } from '@akili/testing';
import { Avatar, Badge, Button, Card, Dialog, DialogContent, DialogFooter, Input, Label, Select, toast } from '@akili/ui';
import { Building2, Globe2, Landmark, MapPin, Plus, Server, Users } from 'lucide-react';
import { useId, useState } from 'react';
import { KV, LockNote } from '../components/bits';
import { Page } from '../components/page';
import { SectionDiff, VersionStatus } from '../components/versioning';
import { diffEntities, stripMeta } from '../lib/diff';
import { LIVE, SHOW_UNBUILT, newId } from '../lib/live';
import { useAdmin, useScope } from '../store';

const TZ = ['Africa/Lagos', 'Africa/Nairobi', 'Africa/Johannesburg', 'Africa/Accra', 'Africa/Cairo', 'Africa/Kigali', 'Africa/Casablanca'];

export function OrganisationsPage() {
  const orgs = useAdmin((s) => s.orgs);
  const { inScope } = useScope();
  const [edit, setEdit] = useState<OrgConfig | null>(null);
  const [adding, setAdding] = useState(false);
  return (
    <Page
      title="Organisations & teams"
      description="Savanna CX is a BPO tenant. Each end-client is an organisation with isolated data, its own branding, SLAs and reporting. Business units and teams are operational groupings — never access boundaries."
      actions={
        <Button size="sm" variant="primary" onClick={() => setAdding(true)}>
          <Plus />
          Add organisation
        </Button>
      }
    >
      <LockNote title="Isolation is enforced at the data layer" className="mb-4">
        Every row carries both <code className="font-mono">tenant_id</code> and <code className="font-mono">organization_id</code>, enforced by row-level security. A user scoped to one organisation can never read another’s data, whatever their role.
      </LockNote>
      <div className="space-y-4">
        {orgs
          .filter((o) => inScope(o.id))
          .map((o) => (
            <Card key={o.id} className="overflow-hidden">
              <div className="flex flex-wrap items-start gap-4 border-b border-border p-4">
                <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-base font-bold text-white" style={{ background: o.color }} aria-hidden>
                  {o.short.slice(0, 2)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-fg">{o.name}</h2>
                    <Badge tone={o.status === 'live' ? 'good' : 'info'}>{o.status === 'live' ? 'Serving traffic' : 'Onboarding'}</Badge>
                    <VersionStatus meta={o.meta} />
                  </div>
                  <div className="mt-0.5 text-xs text-muted">
                    {o.vertical} · {o.countries} · {o.supportDomain}
                  </div>
                </div>
                <Button size="sm" onClick={() => setEdit(o)}>
                  Edit
                </Button>
              </div>
              <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
                <dl className="border-b border-border px-4 py-2 lg:border-b-0 lg:border-r">
                  <KV k={<span className="inline-flex items-center gap-1.5"><Landmark className="size-3.5" aria-hidden />Jurisdiction</span>}>{o.jurisdiction}</KV>
                  <KV k={<span className="inline-flex items-center gap-1.5"><Building2 className="size-3.5" aria-hidden />Regulator</span>}>{o.regulator}</KV>
                  <KV k={<span className="inline-flex items-center gap-1.5"><Server className="size-3.5" aria-hidden />Residency</span>}>
                    cell {o.cell}
                    <div className="text-xs font-normal text-muted">{o.residencyNote}</div>
                  </KV>
                  <KV k={<span className="inline-flex items-center gap-1.5"><MapPin className="size-3.5" aria-hidden />Time zone</span>}>{o.timezone}</KV>
                  <KV k={<span className="inline-flex items-center gap-1.5"><Globe2 className="size-3.5" aria-hidden />Default language</span>}>{o.defaultLanguage}</KV>
                  <KV k="Brand colour">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-3.5 rounded" style={{ background: o.color }} aria-hidden />
                      <span className="font-mono text-xs">{o.color}</span>
                    </span>
                  </KV>
                </dl>
                <div className="p-4">
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-faint">Business units → teams</div>
                  <ul className="space-y-3">
                    {o.businessUnits.map((bu) => (
                      <li key={bu.id}>
                        <div className="text-[13px] font-medium text-fg">{bu.name}</div>
                        <ul className="mt-1.5 space-y-1.5 border-l-2 border-border pl-3">
                          {bu.teams.map((t) => (
                            <li key={t.id} className="flex flex-wrap items-center gap-2 text-[13px]">
                              <Users className="size-3.5 text-muted" aria-hidden />
                              <span className="text-fg">{t.name}</span>
                              <span className="text-xs text-muted">· {t.members} members · lead</span>
                              <span className="inline-flex items-center gap-1 text-xs text-fg">
                                <Avatar initials={t.lead.split(' ').map((p) => p[0]).join('')} size="xs" />
                                {t.lead}
                              </span>
                              {t.serves.length > 1 && <Badge tone="outline">Also serves {t.serves.filter((x) => x !== o.id).map((x) => orgs.find((y) => y.id === x)?.short).join(', ')}</Badge>}
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </Card>
          ))}
      </div>
      {edit && <EditOrg org={edit} onClose={() => setEdit(null)} />}
      <AddOrg open={adding} onOpenChange={setAdding} />
    </Page>
  );
}

function EditOrg({ org, onClose }: { org: OrgConfig; onClose: () => void }) {
  const publish = useAdmin((s) => s.publish);
  const [f, setF] = useState(org);
  const ids = { n: useId(), c: useId(), tz: useId(), l: useId(), d: useId() };
  const changes = diffEntities(stripMeta(org), stripMeta(f));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={`Edit ${org.name}`} description={!SHOW_UNBUILT ? `Publishing creates v${org.meta.version + 1}.` : `Publishing creates v${org.meta.version + 1}. Branding updates the widget and email templates within seconds.`} className="w-[560px]">
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <Label htmlFor={ids.n}>Name</Label>
            <Input id={ids.n} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </div>
          <div>
            <Label htmlFor={ids.c}>Brand colour</Label>
            <div className="flex items-center gap-2">
              <input id={ids.c} type="color" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} className="h-8 w-10 cursor-pointer rounded border border-border bg-surface" />
              <Input aria-label="Brand colour hex" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} className="font-mono" />
            </div>
          </div>
          {SHOW_UNBUILT && (
          <div>
            <Label htmlFor={ids.tz}>Time zone</Label>
            <Select id={ids.tz} value={f.timezone} onChange={(e) => setF({ ...f, timezone: e.target.value })}>
              {TZ.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          </div>
          )}
          {SHOW_UNBUILT && (
          <div>
            <Label htmlFor={ids.l}>Default language</Label>
            <Select id={ids.l} value={f.defaultLanguage} onChange={(e) => setF({ ...f, defaultLanguage: e.target.value })}>
              {['en-NG', 'en-KE', 'en-ZA', 'en-GH', 'en-GB', 'fr', 'sw', 'af'].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          </div>
          )}
          {SHOW_UNBUILT && (
          <div>
            <Label htmlFor={ids.d}>Support domain</Label>
            <Input id={ids.d} value={f.supportDomain} onChange={(e) => setF({ ...f, supportDomain: e.target.value })} />
          </div>
          )}
        </div>
        {SHOW_UNBUILT && (
        <LockNote className="mt-3" title="Residency is fixed per contract">
          Moving an organisation to another cell (for example za-1) is a contract-triggered migration, not a setting.
        </LockNote>
        )}
        <div className="mt-3">
          <SectionDiff changes={changes} empty="No changes yet." />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!changes.length}
            onClick={() => {
              const v = publish('orgs', org.id, f);
              toast(`${f.name} published · v${v}`, { body: 'Live in seconds · no deployment', tone: 'good' });
              onClose();
            }}
          >
            Publish v{org.meta.version + 1}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddOrg({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const create = useAdmin((s) => s.createEntity);
  const [name, setName] = useState('');
  const [country, setCountry] = useState('Ghana');
  const ids = { n: useId(), c: useId() };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Add organisation" description="A new end-client of Savanna CX. Data isolation keys are created immediately; no deployment.">
        <div className="space-y-3">
          <div>
            <Label htmlFor={ids.n}>Organisation name</Label>
            <Input id={ids.n} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sahel Telecom" autoFocus />
          </div>
          <div>
            <Label htmlFor={ids.c}>Primary country</Label>
            <Select id={ids.c} value={country} onChange={(e) => setCountry(e.target.value)}>
              {['Ghana', 'Nigeria', 'Kenya', 'South Africa', 'Côte d’Ivoire', 'Rwanda'].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
            {country === 'Rwanda' && <p className="mt-1 text-xs text-warn">Rwanda requires hard localisation (Art. 50). This organisation needs a dedicated cell — contact your AKILI account team.</p>}
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!name.trim() || country === 'Rwanda'}
            onClick={() => {
              const short = name.trim().split(' ')[0];
              create(
                'orgs',
                {
                  id: LIVE ? newId('org') : `org_${short.toLowerCase()}${Date.now().toString(36).slice(-3)}`, name: name.trim(), short, vertical: 'Not set', color: '#257de0', status: 'onboarding', countries: country, jurisdiction: country === 'Ghana' ? 'GH — DPA 2012' : country, regulator: '—', cell: 'eu-1',
                  residencyNote: 'Cross-border transfer basis to be recorded.', timezone: country === 'Kenya' ? 'Africa/Nairobi' : country === 'South Africa' ? 'Africa/Johannesburg' : country === 'Nigeria' ? 'Africa/Lagos' : 'Africa/Accra', defaultLanguage: 'en-GH', supportDomain: '', businessUnits: [],
                },
                true,
              );
              toast(`${name.trim()} created`, { body: 'Onboarding — connect channels and queues next.', tone: 'good' });
              setName('');
              onOpenChange(false);
            }}
          >
            Create organisation
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
