import { LIVE, useAccountSecurity } from '@akili/client';
import { adminMe, tenantProfile } from '@akili/testing';
import {
  Avatar,
  Badge,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandRoot,
  DemoTag,
  Dialog,
  DialogContent,
  Kbd,
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuTrigger,
  SideNavLayout,
  ThemeToggle,
  Toaster,
  Tooltip,
  cn,
  toast,
  useHotkeys,
} from '@akili/ui';
import { Link, Outlet, useNavigate } from '@tanstack/react-router';
import { Building2, Check, ChevronsUpDown, CornerDownLeft, Inbox, LogOut, Search, ShieldCheck, Bot, Timer, Workflow, Layers, Plus, UserPlus } from 'lucide-react';
import { useAdmin } from '../store';
import { nav } from '../nav';

export function AppShell() {
  return (
    <>
      <SideNavLayout
        app="admin"
        product="Admin Console"
        nav={nav}
        renderLink={(item, cls, active, children) =>
          item.to.startsWith('v1:') ? (
            <Tooltip content="Planned for V1 — not part of the MVP" side="right">
              <span aria-disabled="true" tabIndex={0} className={cn(cls, 'cursor-not-allowed opacity-55 hover:bg-transparent hover:text-muted')}>
                {children}
                <Badge tone="outline" className="ml-auto">
                  V1
                </Badge>
              </span>
            </Tooltip>
          ) : (
            <Link to={item.to} className={cls} activeProps={{ className: active }} activeOptions={{ exact: item.to === '/' }}>
              {children}
            </Link>
          )
        }
        topRight={<TopBar />}
        footer={
          <div className="flex items-start gap-2 text-[11px] leading-snug text-muted">
            <ShieldCheck className="mt-px size-3.5 shrink-0 text-good" aria-hidden />
            <span>Every change is versioned, audited and live in seconds — no deployment.</span>
          </div>
        }
      >
        <Outlet />
      </SideNavLayout>
      <CommandPalette />
      <Toaster />
    </>
  );
}

function TopBar() {
  const setPalette = useAdmin((s) => s.setPaletteOpen);
  useHotkeys({ 'ctrl+k': () => setPalette(true), '/': () => setPalette(true) });
  return (
    <>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <TenantSwitcher />
        <span className="h-5 w-px bg-border" aria-hidden />
        <OrgScope />
        <button
          onClick={() => setPalette(true)}
          className="ml-auto inline-flex h-8 w-64 cursor-pointer items-center gap-2 rounded-md border border-border bg-surface-2 px-2.5 text-[13px] text-faint transition-colors hover:border-border-strong hover:text-muted"
          aria-label="Search settings (Ctrl+K)"
        >
          <Search className="size-3.5" aria-hidden />
          <span className="flex-1 text-left">Search settings…</span>
          <Kbd>Ctrl</Kbd>
          <Kbd>K</Kbd>
        </button>
      </div>
      {!LIVE && <DemoTag className="ml-1" />}
      <ThemeToggle />
      <UserMenu />
    </>
  );
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');

function TenantSwitcher() {
  return (
    <Menu>
      <MenuTrigger className="inline-flex h-8 min-w-0 cursor-pointer items-center gap-2 rounded-md px-2 text-left hover:bg-surface-2" aria-label="Switch tenant">
        <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-fg text-[10px] font-bold text-bg" aria-hidden>
          {LIVE ? initials(tenantProfile.name) : 'SC'}
        </span>
        <span className="truncate text-[13px] font-semibold text-fg">{tenantProfile.name}</span>
        <span className="hidden truncate text-xs text-muted xl:inline">
          {LIVE ? 'Tenant' : `${tenantProfile.kind} · cell ${tenantProfile.cell} · ${tenantProfile.plan} plan`}
        </span>
        <ChevronsUpDown className="size-3.5 shrink-0 text-faint" aria-hidden />
      </MenuTrigger>
      <MenuContent className="w-80">
        <MenuLabel>Tenant</MenuLabel>
        <MenuItem>
          <span className="inline-flex size-6 items-center justify-center rounded-md bg-fg text-[10px] font-bold text-bg">{LIVE ? initials(tenantProfile.name) : 'SC'}</span>
          <span className="flex min-w-0 flex-col">
            <span className="font-medium">{tenantProfile.name}</span>
            <span className="text-xs text-muted">
              {LIVE ? `${tenantProfile.seats} users` : `${tenantProfile.kind} · cell ${tenantProfile.cell} (${tenantProfile.cellLocation}) · ${tenantProfile.plan} plan · ${tenantProfile.seats} seats`}
            </span>
          </span>
          <Check className="ml-auto" />
        </MenuItem>
        <MenuSeparator />
        <MenuItem disabled>
          <Plus />
          Provision a tenant
          <span className="ml-auto text-[11px] text-faint">Platform operators only</span>
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

function OrgScope() {
  const orgs = useAdmin((s) => s.orgs);
  const scope = useAdmin((s) => s.orgScope);
  const setScope = useAdmin((s) => s.setOrgScope);
  const cur = orgs.find((o) => o.id === scope);
  return (
    <Menu>
      <MenuTrigger className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-md border border-border px-2.5 text-[13px] hover:bg-surface-2" aria-label={`Organisation scope: ${cur?.name ?? 'Tenant-wide'}`}>
        {cur ? <span className="size-2.5 rounded-sm" style={{ background: cur.color }} aria-hidden /> : <Building2 className="size-3.5 text-muted" aria-hidden />}
        <span className="font-medium text-fg">{cur?.name ?? 'Tenant-wide'}</span>
        <ChevronsUpDown className="size-3.5 text-faint" aria-hidden />
      </MenuTrigger>
      <MenuContent className="w-64">
        <MenuLabel>Organisation scope</MenuLabel>
        <MenuItem onSelect={() => setScope('all')}>
          <Building2 />
          <span className="flex flex-col">
            <span>Tenant-wide</span>
            <span className="text-xs text-muted">All {orgs.length} organisations</span>
          </span>
          {scope === 'all' && <Check className="ml-auto" />}
        </MenuItem>
        <MenuSeparator />
        {orgs.map((o) => (
          <MenuItem key={o.id} onSelect={() => setScope(o.id)}>
            <span className="ml-0.5 mr-0.5 size-3 rounded-sm" style={{ background: o.color }} aria-hidden />
            <span className="flex flex-col">
              <span>{o.name}</span>
              <span className="text-xs text-muted">{o.vertical}</span>
            </span>
            {scope === o.id && <Check className="ml-auto" />}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}

function UserMenu() {
  const account = useAccountSecurity();
  return (
    <>
      <Menu>
        <MenuTrigger className="ml-1 cursor-pointer rounded-full" aria-label={`Account: ${adminMe.name}`}>
          <Avatar initials={adminMe.initials} color="#0b6e64" size="sm" />
        </MenuTrigger>
        <MenuContent align="end" className="w-64">
          <div className="px-2 py-1.5">
            <div className="text-sm font-medium text-fg">{adminMe.name}</div>
            <div className="text-xs text-muted">{adminMe.email}</div>
            <div className="mt-1.5 flex gap-1">
              <Badge tone="primary">{adminMe.role}</Badge>
              {account.live ? (
                account.mfaEnabled && (
                  <Badge tone="good">
                    <ShieldCheck aria-hidden />
                    Two-factor on
                  </Badge>
                )
              ) : (
                <Badge tone="good">
                  <ShieldCheck aria-hidden />
                  MFA enrolled
                </Badge>
              )}
            </div>
          </div>
          <MenuSeparator />
          {account.live ? (
            <>
              <MenuItem onSelect={account.openTwoFactor} disabled={account.mfaEnabled !== false}>
                <ShieldCheck />
                {account.mfaEnabled ? 'Two-factor sign-in is on' : 'Turn on two-factor sign-in'}
              </MenuItem>
              <MenuItem onSelect={() => void account.signOut()}>
                <LogOut />
                Sign out
              </MenuItem>
            </>
          ) : (
            <MenuItem onSelect={() => toast('Signed out (demo)', { body: 'In the demo the session stays open.' })}>
              <LogOut />
              Sign out
            </MenuItem>
          )}
        </MenuContent>
      </Menu>
      {account.dialog}
    </>
  );
}

function CommandPalette() {
  const open = useAdmin((s) => s.paletteOpen);
  const setOpen = useAdmin((s) => s.setPaletteOpen);
  const queues = useAdmin((s) => s.queues);
  const sla = useAdmin((s) => s.slaPolicies);
  const agents = useAdmin((s) => s.aiAgents);
  const workflows = useAdmin((s) => s.workflows);
  const navigate = useNavigate();
  const go = (to: string, search?: Record<string, string>) => {
    setOpen(false);
    navigate({ to, search });
  };
  const sections = Array.from(new Set(nav.filter((n) => !n.v1).map((n) => n.section)));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent title="Search settings" description="Jump to any settings page or configuration object." className="top-[10vh] w-[620px]">
        <CommandRoot className="-mx-5 -my-4" label="Search settings" filter={paletteFilter}>
          <CommandInput placeholder="Type a page, queue, policy, AI agent…" autoFocus />
          <CommandList className="max-h-[52vh]">
            <CommandEmpty className="py-8 text-center text-sm text-muted">No settings match.</CommandEmpty>
            <CommandGroup heading="Quick actions">
              <CommandItem value="Invite a user" keywords={['add user', 'seat']} onSelect={() => go('/users', { invite: '1' })}>
                <UserPlus />
                Invite a user
              </CommandItem>
              <CommandItem value="Create a queue" keywords={['new queue']} onSelect={() => go('/queues', { create: '1' })}>
                <Plus />
                Create a queue
              </CommandItem>
              <CommandItem value="Run environment check" keywords={['readiness', 'browser']} onSelect={() => go('/readiness')}>
                <Layers />
                Run environment check
              </CommandItem>
            </CommandGroup>
            {sections.map((sec) => (
              <CommandGroup key={sec} heading={sec}>
                {nav
                  .filter((n) => n.section === sec && !n.v1)
                  .map((n) => (
                    <CommandItem key={n.to} value={`${n.label} ${sec}`} keywords={n.keywords?.split(' ')} onSelect={() => go(n.to)}>
                      <n.icon />
                      {n.label}
                      <CornerDownLeft className="ml-auto !size-3 opacity-0 [[data-selected=true]_&]:opacity-100" aria-hidden />
                    </CommandItem>
                  ))}
              </CommandGroup>
            ))}
            <CommandGroup heading="Queues">
              {queues.map((q) => (
                <CommandItem key={q.id} value={`queue ${q.name}`} onSelect={() => go(`/queues/${q.id}`)}>
                  <Inbox />
                  {q.name}
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandGroup heading="SLA policies">
              {sla.map((p) => (
                <CommandItem key={p.id} value={`sla ${p.name}`} onSelect={() => go(`/sla/${p.id}`)}>
                  <Timer />
                  {p.name}
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandGroup heading="AI agents">
              {agents.map((a) => (
                <CommandItem key={a.id} value={`ai agent ${a.name} ${a.promptName}`} onSelect={() => go(`/ai/agents/${a.id}`)}>
                  <Bot />
                  {a.name}
                  <span className="text-xs text-muted">
                    {a.promptName}@{a.pinnedVersion}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandGroup heading="Workflows">
              {workflows.map((w) => (
                <CommandItem key={w.id} value={`workflow ${w.name}`} onSelect={() => go(`/workflows/${w.id}`)}>
                  <Workflow />
                  <span className="truncate">{w.name}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </CommandRoot>
      </DialogContent>
    </Dialog>
  );
}

/** Word-prefix matching: plain fuzzy matching makes short queries like “sla” match nearly everything. */
function paletteFilter(value: string, search: string, keywords?: string[]) {
  const q = search.toLowerCase().trim();
  if (!q) return 1;
  const v = value.toLowerCase();
  if (v.startsWith(q)) return 1;
  if (v.split(/[\s·]+/).some((w) => w.startsWith(q))) return 0.8;
  if (v.includes(q)) return 0.6;
  if ((keywords ?? []).some((k) => k.toLowerCase().startsWith(q))) return 0.4;
  return 0;
}
