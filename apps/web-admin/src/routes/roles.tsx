import type { RoleDef, Scope } from '@akili/testing';
import { permissionGroups } from '@akili/testing';
import { Badge, Button, Card, Dialog, DialogContent, DialogFooter, Input, Label, Select, Switch, cn, toast } from '@akili/ui';
import { Building, Building2, Lock, Minus, Pencil, Plus, ShieldCheck, User, Users } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { LockNote } from '../components/bits';
import { Page } from '../components/page';
import { SectionDiff, VersionCell } from '../components/versioning';
import { diffEntities, stripMeta } from '../lib/diff';
import { useAdmin } from '../store';

const scopeMeta: Record<Scope, { label: string; icon: ReactNode; cls: string; hint: string }> = {
  tenant: { label: 'Tenant', icon: <Building2 aria-hidden />, cls: 'bg-primary-soft text-primary-soft-fg', hint: 'Every organisation in the tenant' },
  org: { label: 'Org', icon: <Building aria-hidden />, cls: 'bg-info-soft text-info', hint: 'Only the organisations the user is assigned to' },
  team: { label: 'Team', icon: <Users aria-hidden />, cls: 'bg-ai-soft text-ai', hint: 'Only the user’s own team' },
  own: { label: 'Own', icon: <User aria-hidden />, cls: 'bg-surface-2 text-fg', hint: 'Only work assigned to the user' },
  none: { label: 'None', icon: <Minus aria-hidden />, cls: 'text-faint', hint: 'Not granted' },
};
const SCOPES: Scope[] = ['tenant', 'org', 'team', 'own', 'none'];

function ScopeCell({ s }: { s: Scope }) {
  const m = scopeMeta[s];
  return (
    <span className={cn('inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium [&_svg]:size-3', m.cls)} title={m.hint}>
      {m.icon}
      {s === 'none' ? <span className="sr-only">None</span> : m.label}
    </span>
  );
}

export function RolesPage() {
  const roles = useAdmin((s) => s.roles);
  const users = useAdmin((s) => s.users);
  const [edit, setEdit] = useState<RoleDef | null>(null);
  const [creating, setCreating] = useState(false);
  return (
    <Page
      title="Roles & permissions"
      description="Each permission is granted with a scope: tenant, assigned organisations, own team or own work. Built-in roles are fixed; custom roles are versioned like any other configuration."
      wide
      actions={
        <Button size="sm" variant="primary" onClick={() => setCreating(true)}>
          <Plus />
          New custom role
        </Button>
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
        <span className="font-medium text-fg">Scope legend</span>
        {SCOPES.map((s) => (
          <span key={s} className="inline-flex items-center gap-1.5">
            <ScopeCell s={s} />
            {scopeMeta[s].hint}
          </span>
        ))}
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className="sticky left-0 z-10 w-56 min-w-56 bg-surface px-4 py-3 text-[11px] font-semibold uppercase tracking-wide text-faint">
                Permission
              </th>
              {roles.map((r) => (
                <th key={r.id} scope="col" className="min-w-[96px] px-2 py-3 align-bottom">
                  <div className="flex flex-col items-start gap-1">
                    <span className="text-[12px] font-semibold leading-tight text-fg">{r.name}</span>
                    <span className="text-[11px] font-normal text-muted">{(() => {
                        const n = users.filter((u) => u.roleId === r.id && u.status !== 'suspended').length;
                        return `${n} ${n === 1 ? 'user' : 'users'}`;
                      })()}
                    </span>
                    {r.builtIn ? (
                      <Badge tone="outline">
                        <Lock aria-hidden />
                        Built-in
                      </Badge>
                    ) : (
                      <Button size="xs" variant="ghost" className="-ml-1.5" onClick={() => setEdit(r)} aria-label={`Edit ${r.name}`}>
                        <Pencil />
                        Edit
                      </Button>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-border bg-surface-2/60">
              <th scope="row" className="sticky left-0 z-10 bg-surface-2 px-4 py-2 text-[13px] font-medium text-fg">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="size-4 text-good" aria-hidden />
                  MFA required
                </span>
              </th>
              {roles.map((r) => (
                <td key={r.id} className="px-2 py-2 text-xs">
                  {r.mfaRequired ? <span className="font-medium text-fg">Required</span> : <span className="text-muted">Optional</span>}
                </td>
              ))}
            </tr>
            {permissionGroups.map((g) => (
              <PermGroupRows key={g.group} group={g} roles={roles} />
            ))}
          </tbody>
        </table>
      </Card>
      <LockNote className="mt-4" title="Some boundaries are not roles">
        Approving a Tier 3 tool action, revealing unmasked PII and pulling a conversation back from AI each also require step-up authentication, and every use is written to the audit log. No role can disable the AI disclosure or delete audit entries.
      </LockNote>
      {edit && <RoleDrawer role={edit} onClose={() => setEdit(null)} />}
      <NewRoleDialog open={creating} onOpenChange={setCreating} />
    </Page>
  );
}

function PermGroupRows({ group, roles }: { group: (typeof permissionGroups)[number]; roles: RoleDef[] }) {
  return (
    <>
      <tr>
        <th colSpan={roles.length + 1} scope="colgroup" className="sticky left-0 bg-surface px-4 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wide text-faint">
          {group.group}
        </th>
      </tr>
      {group.perms.map((p) => (
        <tr key={p.key} className="border-b border-border last:border-0 hover:bg-surface-2/50">
          <th scope="row" className="sticky left-0 z-10 bg-surface px-4 py-2 font-normal">
            <span className="text-[13px] text-fg">{p.label}</span>
            <span className="block text-[11px] text-muted">{p.hint}</span>
          </th>
          {roles.map((r) => (
            <td key={r.id} className="px-2 py-2">
              <ScopeCell s={r.perms[p.key] ?? 'none'} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

function RoleDrawer({ role, onClose }: { role: RoleDef; onClose: () => void }) {
  const publish = useAdmin((s) => s.publish);
  const [f, setF] = useState(role);
  const nameId = useId();
  const changes = diffEntities(stripMeta(role), stripMeta(f));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent side="right" title={`Edit role · ${role.name}`} description={`Currently v${role.meta.liveVersion}. Changes apply at the users’ next request — no sign-out needed.`} className="w-[480px]">
        <div className="space-y-4">
          <div>
            <Label htmlFor={nameId}>Name</Label>
            <Input id={nameId} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          </div>
          <label className="flex items-center justify-between gap-3 rounded-md border border-border p-3">
            <span>
              <span className="block text-[13px] font-medium text-fg">Require MFA</span>
              <span className="block text-xs text-muted">Recommended for any role that can change configuration.</span>
            </span>
            <Switch checked={f.mfaRequired} onCheckedChange={(v) => setF({ ...f, mfaRequired: v })} aria-label="Require MFA" />
          </label>
          {permissionGroups.map((g) => (
            <div key={g.group}>
              <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-faint">{g.group}</div>
              <div className="divide-y divide-border rounded-md border border-border">
                {g.perms.map((p) => (
                  <div key={p.key} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span className="min-w-0">
                      <span className="block text-[13px] text-fg">{p.label}</span>
                      <span className="block text-[11px] text-muted">{p.hint}</span>
                    </span>
                    <Select aria-label={`${p.label} scope`} value={f.perms[p.key] ?? 'none'} onChange={(e) => setF({ ...f, perms: { ...f.perms, [p.key]: e.target.value as Scope } })} className="w-28 shrink-0">
                      {SCOPES.map((s) => (
                        <option key={s} value={s}>
                          {scopeMeta[s].label}
                        </option>
                      ))}
                    </Select>
                  </div>
                ))}
              </div>
            </div>
          ))}
          <SectionDiff changes={changes} empty="No changes yet." />
          <div className="text-xs text-muted">
            History: <VersionCell meta={role.meta} />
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
              const v = publish('roles', role.id, f, undefined, 'role.updated');
              toast(`${f.name} published · v${v}`, { body: 'Live in seconds · no deployment · audited', tone: 'good' });
              onClose();
            }}
          >
            Publish v{role.meta.version + 1}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NewRoleDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const roles = useAdmin((s) => s.roles);
  const create = useAdmin((s) => s.createEntity);
  const [name, setName] = useState('');
  const [from, setFrom] = useState('role_agent');
  const ids = { n: useId(), f: useId() };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="New custom role" description="Start from an existing role, then adjust scopes. The role is published as v1.">
        <div className="space-y-3">
          <div>
            <Label htmlFor={ids.n}>Role name</Label>
            <Input id={ids.n} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Quality reviewer" autoFocus />
          </div>
          <div>
            <Label htmlFor={ids.f}>Copy permissions from</Label>
            <Select id={ids.f} value={from} onChange={(e) => setFrom(e.target.value)}>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!name.trim()}
            onClick={() => {
              const src = roles.find((r) => r.id === from)!;
              create('roles', { id: `role_${Date.now().toString(36)}`, name: name.trim(), description: `Custom role based on ${src.name}.`, builtIn: false, mfaRequired: src.mfaRequired, perms: { ...src.perms } }, true);
              toast(`Role “${name.trim()}” created`, { body: 'Published v1 · edit its scopes in the matrix.', tone: 'good' });
              setName('');
              onOpenChange(false);
            }}
          >
            Create role
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
