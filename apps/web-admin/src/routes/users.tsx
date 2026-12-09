import type { AdminUser } from '@akili/testing';
import { tenantProfile } from '@akili/testing';
import { Avatar, Badge, Button, Card, Dialog, DialogContent, DialogFooter, Input, Label, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger, Select, Table, Td, Th, Tr, timeAgo, toast } from '@akili/ui';
import { useSearch } from '@tanstack/react-router';
import { Ban, KeyRound, Mail, MoreHorizontal, RotateCcw, Search, ShieldAlert, ShieldCheck, ShieldOff, UserPlus } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { OrgTag } from '../components/bits';
import { ToggleChip } from '../components/form';
import { Page } from '../components/page';
import { useAdmin, useScope } from '../store';

export function UsersPage() {
  const users = useAdmin((s) => s.users);
  const roles = useAdmin((s) => s.roles);
  const orgs = useAdmin((s) => s.orgs);
  const updateUser = useAdmin((s) => s.updateUser);
  const { orgScope } = useScope();
  const search = useSearch({ strict: false }) as { invite?: string };
  const [inviteOpen, setInviteOpen] = useState(false);
  useEffect(() => {
    if (search.invite) setInviteOpen(true);
  }, [search.invite]);
  const [q, setQ] = useState('');
  const [role, setRole] = useState('all');
  const [mfa, setMfa] = useState('all');
  const teamName = (id: string) => orgs.flatMap((o) => o.businessUnits.flatMap((b) => b.teams)).find((t) => t.id === id)?.name ?? id;
  const roleOf = (u: AdminUser) => roles.find((r) => r.id === u.roleId);
  const mfaGap = (u: AdminUser) => !!roleOf(u)?.mfaRequired && u.mfa !== 'enrolled' && u.status === 'active';
  const rows = users.filter(
    (u) =>
      (orgScope === 'all' || u.orgs.includes('*') || u.orgs.includes(orgScope)) &&
      (role === 'all' || u.roleId === role) &&
      (mfa === 'all' || (mfa === 'gap' ? mfaGap(u) : u.mfa === mfa)) &&
      (!q || `${u.name} ${u.email}`.toLowerCase().includes(q.toLowerCase())),
  );
  const seats = users.filter((u) => u.status !== 'suspended').length;
  const gaps = users.filter(mfaGap).length;

  return (
    <Page
      title="Users"
      description="Everyone who signs in to AKILI for Savanna CX. MFA is required for admin and supervisor roles; users without it cannot sign in until they enrol."
      actions={
        <Button size="sm" variant="primary" onClick={() => setInviteOpen(true)}>
          <UserPlus />
          Invite user
        </Button>
      }
    >
      <div className="mb-4 flex flex-wrap gap-3">
        <Card className="flex items-center gap-3 px-4 py-3">
          <span className="text-2xl font-semibold tabular text-fg">
            {seats}
            <span className="text-base font-normal text-muted"> / {tenantProfile.seats}</span>
          </span>
          <span className="text-xs text-muted">
            seats in use
            <br />
            {users.filter((u) => u.status === 'invited').length} invites pending
          </span>
        </Card>
        <Card className="flex items-center gap-3 px-4 py-3">
          {gaps ? <ShieldAlert className="size-6 text-critical" aria-hidden /> : <ShieldCheck className="size-6 text-good" aria-hidden />}
          <span className="text-xs text-muted">
            <span className="block text-sm font-semibold text-fg">{gaps ? `${gaps} required MFA not enrolled` : 'MFA compliant'}</span>
            Admin, supervisor and AI-operator roles
          </span>
          {gaps > 0 && (
            <Button size="xs" variant="secondary" onClick={() => setMfa('gap')}>
              Show
            </Button>
          )}
        </Card>
      </div>
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" aria-hidden />
            <Input aria-label="Search users" placeholder="Name or email" value={q} onChange={(e) => setQ(e.target.value)} className="pl-8" />
          </div>
          <Select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value)} className="w-48">
            <option value="all">All roles</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </Select>
          <Select aria-label="MFA" value={mfa} onChange={(e) => setMfa(e.target.value)} className="w-52">
            <option value="all">Any MFA state</option>
            <option value="enrolled">Enrolled</option>
            <option value="not_enrolled">Not enrolled</option>
            <option value="gap">Required but missing</option>
          </Select>
          <span className="ml-auto text-xs text-muted">{rows.length} users</span>
        </div>
        <Table>
          <thead>
            <tr>
              <Th>User</Th>
              <Th>Role</Th>
              <Th>Organisations</Th>
              <Th>Teams</Th>
              <Th>MFA</Th>
              <Th>Status</Th>
              <Th>Last active</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => {
              const r = roleOf(u);
              return (
                <Tr key={u.id}>
                  <Td>
                    <span className="flex items-center gap-2.5">
                      <Avatar initials={u.initials} size="sm" />
                      <span className="min-w-0">
                        <span className="block text-[13px] font-medium text-fg">{u.name}</span>
                        <span className="block text-xs text-muted">{u.email}</span>
                      </span>
                    </span>
                  </Td>
                  <Td className="text-[13px] text-fg">{r?.name}</Td>
                  <Td>
                    {u.orgs.includes('*') ? (
                      <OrgTag id="tenant" />
                    ) : (
                      <span className="flex flex-col gap-0.5">
                        {u.orgs.map((o) => (
                          <OrgTag key={o} id={o} short />
                        ))}
                      </span>
                    )}
                  </Td>
                  <Td className="max-w-48 text-xs text-muted">{u.teams.map(teamName).join(', ') || '—'}</Td>
                  <Td>
                    {u.mfa === 'enrolled' ? (
                      <Badge tone="good">
                        <ShieldCheck aria-hidden />
                        Enrolled
                      </Badge>
                    ) : u.mfa === 'pending_invite' ? (
                      <Badge tone="outline">At first sign-in</Badge>
                    ) : mfaGap(u) ? (
                      <Badge tone="critical">
                        <ShieldAlert aria-hidden />
                        Required · blocked
                      </Badge>
                    ) : (
                      <Badge tone="neutral">
                        <ShieldOff aria-hidden />
                        Optional · off
                      </Badge>
                    )}
                  </Td>
                  <Td>
                    <Badge tone={u.status === 'active' ? 'good' : u.status === 'invited' ? 'info' : 'neutral'}>{u.status === 'active' ? 'Active' : u.status === 'invited' ? 'Invited' : 'Suspended'}</Badge>
                  </Td>
                  <Td className="whitespace-nowrap text-xs text-muted">{u.lastActive ? timeAgo(u.lastActive) : '—'}</Td>
                  <Td className="text-right">
                    <Menu>
                      <MenuTrigger className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg" aria-label={`Actions for ${u.name}`}>
                        <MoreHorizontal className="size-4" />
                      </MenuTrigger>
                      <MenuContent align="end">
                        {u.status === 'invited' && (
                          <MenuItem onSelect={() => toast(`Invitation re-sent to ${u.email}`, { tone: 'good' })}>
                            <Mail />
                            Resend invitation
                          </MenuItem>
                        )}
                        <MenuItem
                          onSelect={() => {
                            updateUser(u.id, { mfa: 'not_enrolled' }, [{ field: 'MFA', before: u.mfa, after: 'reset — re-enrol at next sign-in' }], 'user.mfa_reset');
                            toast(`MFA reset for ${u.name}`, { body: 'They must re-enrol at next sign-in.' });
                          }}
                        >
                          <KeyRound />
                          Reset MFA
                        </MenuItem>
                        <MenuSeparator />
                        {u.status === 'suspended' ? (
                          <MenuItem
                            onSelect={() => {
                              updateUser(u.id, { status: 'active' }, [{ field: 'Status', before: 'Suspended', after: 'Active' }], 'user.reactivated');
                              toast(`${u.name} reactivated`, { tone: 'good' });
                            }}
                          >
                            <RotateCcw />
                            Reactivate
                          </MenuItem>
                        ) : (
                          <MenuItem
                            className="text-critical"
                            onSelect={() => {
                              updateUser(u.id, { status: 'suspended' }, [{ field: 'Status', before: u.status, after: 'Suspended' }], 'user.suspended');
                              toast(`${u.name} suspended`, { body: 'Signed out everywhere. Seat released.', undo: () => updateUser(u.id, { status: u.status }, [{ field: 'Status', before: 'Suspended', after: u.status }], 'user.reactivated') });
                            }}
                          >
                            <Ban />
                            Suspend
                          </MenuItem>
                        )}
                      </MenuContent>
                    </Menu>
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      </Card>
      <InviteDialog open={inviteOpen} onOpenChange={setInviteOpen} />
    </Page>
  );
}

function InviteDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const roles = useAdmin((s) => s.roles);
  const orgs = useAdmin((s) => s.orgs);
  const users = useAdmin((s) => s.users);
  const invite = useAdmin((s) => s.inviteUser);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [roleId, setRoleId] = useState('role_agent');
  const [sel, setSel] = useState<string[]>(['org_nyota']);
  const [team, setTeam] = useState('');
  const ids = { n: useId(), e: useId(), r: useId(), t: useId() };
  const role = roles.find((r) => r.id === roleId)!;
  const teams = orgs.filter((o) => sel.includes(o.id)).flatMap((o) => o.businessUnits.flatMap((b) => b.teams));
  const seatsLeft = tenantProfile.seats - users.filter((u) => u.status !== 'suspended').length;
  const valid = name.trim() && /\S+@\S+\.\S+/.test(email) && sel.length > 0;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Invite a user" description={`${seatsLeft} of ${tenantProfile.seats} seats available. The invitation link expires in 72 hours.`} className="w-[560px]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!valid) return;
            invite({ id: `usr_${Date.now().toString(36)}`, name: name.trim(), initials: name.trim().split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase(), email: email.trim(), roleId, orgs: roleId === 'role_tenant_admin' ? ['*'] : sel, teams: team ? [team] : [], mfa: 'pending_invite', status: 'invited', languages: ['en'] });
            toast(`Invitation sent to ${email.trim()}`, { body: role.mfaRequired ? 'MFA enrolment is required at first sign-in.' : 'They can sign in once they accept.', tone: 'good' });
            setName('');
            setEmail('');
            onOpenChange(false);
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor={ids.n}>Full name</Label>
              <Input id={ids.n} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ama Owusu" autoFocus />
            </div>
            <div>
              <Label htmlFor={ids.e}>Work email</Label>
              <Input id={ids.e} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ama.owusu@savannacx.com" />
            </div>
            <div className="col-span-2">
              <Label htmlFor={ids.r}>Role</Label>
              <Select id={ids.r} value={roleId} onChange={(e) => setRoleId(e.target.value)}>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                    {r.mfaRequired ? ' · MFA required' : ''}
                  </option>
                ))}
              </Select>
              <p className="mt-1 text-xs text-muted">{role.description}</p>
              {role.mfaRequired && (
                <p className="mt-1 flex items-center gap-1 text-xs font-medium text-fg">
                  <ShieldCheck className="size-3.5 text-good" aria-hidden />
                  MFA enrolment is enforced at first sign-in for this role.
                </p>
              )}
            </div>
            <div className="col-span-2">
              <div className="mb-1 text-xs font-medium text-muted">Organisations</div>
              <div className="flex flex-wrap gap-2">
                {orgs.map((o) => (
                  <ToggleChip key={o.id} checked={roleId === 'role_tenant_admin' || sel.includes(o.id)} disabled={roleId === 'role_tenant_admin'} onChange={(on) => setSel(on ? [...sel, o.id] : sel.filter((x) => x !== o.id))}>
                    {o.name}
                  </ToggleChip>
                ))}
              </div>
            </div>
            <div className="col-span-2">
              <Label htmlFor={ids.t}>Team (optional)</Label>
              <Select id={ids.t} value={team} onChange={(e) => setTeam(e.target.value)}>
                <option value="">No team</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={!valid || seatsLeft <= 0}>
              <UserPlus />
              Send invitation
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
