import { LIVE, useAccountSecurity } from '@akili/client';
import { approvalItems, escalations, organizations, tenant } from '@akili/testing';
import {
  Avatar,
  Badge,
  Button,
  DemoTag,
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuTrigger,
  SideNavLayout,
  ThemeToggle,
  useHotkeys,
  type NavItem,
} from '@akili/ui';
import { Link, Outlet } from '@tanstack/react-router';
import {
  BarChart3,
  BellRing,
  Building2,
  CalendarClock,
  Check,
  ChevronDown,
  ClipboardCheck,
  Gauge,
  ListOrdered,
  LogOut,
  MessagesSquare,
  ShieldCheck,
  Siren,
  Star,
  Users,
} from 'lucide-react';
import { useEffect } from 'react';
import { SUPERVISOR, type RoutePath } from '../lib/constants';
import { SHOW_UNBUILT } from '../lib/unbuilt';
import { useApprovals, useEscalationState } from '../store/approvals';
import { startLiveFeed, useLive } from '../store/live';
import { orgLabel, useOrgFilter, useOrgIds } from '../store/org';
import { useUi } from '../store/ui';
import { LiveIndicator } from './common';
import { FloorDisplay } from './FloorDisplay';

function OrgFilterMenu() {
  const { org, setOrg } = useOrgFilter();
  const current = organizations.find((o) => o.id === org);
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button variant="secondary" size="sm" className="gap-2" aria-label={`Organisation filter: ${orgLabel(org)}`}>
          {current ? <span className="size-2.5 rounded-sm" style={{ background: current.color }} aria-hidden /> : <Building2 className="text-muted" aria-hidden />}
          <span className="font-medium">{orgLabel(org)}</span>
          <ChevronDown className="text-muted" aria-hidden />
        </Button>
      </MenuTrigger>
      <MenuContent align="start" className="w-64">
        <MenuLabel>{tenant.name} · end-clients</MenuLabel>
        <MenuItem onSelect={() => setOrg('all')}>
          <Building2 />
          All organisations
          {org === 'all' && <Check className="ml-auto !text-primary" aria-label="Selected" />}
        </MenuItem>
        <MenuSeparator />
        {organizations.map((o) => (
          <MenuItem key={o.id} onSelect={() => setOrg(o.id as typeof org)}>
            <span className="size-2.5 shrink-0 rounded-sm" style={{ background: o.color }} aria-hidden />
            <span className="flex min-w-0 flex-col">
              <span>{o.name}</span>
              {o.vertical && (
                <span className="text-[11px] text-muted">
                  {o.vertical} · {o.country}
                </span>
              )}
            </span>
            {org === o.id && <Check className="ml-auto !text-primary" aria-label="Selected" />}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}

function TopBar() {
  return (
    <>
      <div className="mr-auto flex min-w-0 items-center gap-2">
        <span className="text-sm font-semibold text-fg">{tenant.name}</span>
        {tenant.kind && <Badge tone="outline">{tenant.kind}</Badge>}
        <span className="text-faint" aria-hidden>
          /
        </span>
        <OrgFilterMenu />
      </div>
      <LiveIndicator />
      {!LIVE && <DemoTag className="ml-2" />}
      <ThemeToggle />
      {LIVE ? (
        <AccountMenu />
      ) : (
        <div className="ml-1 flex items-center gap-2 border-l border-border pl-3">
          <Avatar initials={SUPERVISOR.initials} color="var(--series-7)" size="sm" />
          <div className="hidden leading-tight lg:block">
            <div className="text-xs font-semibold text-fg">{SUPERVISOR.name}</div>
            <div className="text-[11px] text-muted">{SUPERVISOR.role}</div>
          </div>
        </div>
      )}
    </>
  );
}

/** Live mode: the signed-in supervisor's account menu (two-factor sign-in, sign out). */
function AccountMenu() {
  const account = useAccountSecurity();
  const mfaOn = account.mfaEnabled !== false;
  return (
    <>
      <Menu>
        <MenuTrigger asChild>
          <button type="button" className="ml-1 flex items-center gap-2 rounded-md border-l border-border pl-3 pr-1 text-left hover:bg-surface-2" aria-label={`Account: ${SUPERVISOR.name}`}>
            <Avatar initials={SUPERVISOR.initials} color="var(--series-7)" size="sm" />
            <span className="hidden leading-tight lg:block">
              <span className="block text-xs font-semibold text-fg">{SUPERVISOR.name}</span>
              <span className="block text-[11px] text-muted">{SUPERVISOR.role}</span>
            </span>
            <ChevronDown className="size-3.5 text-muted" aria-hidden />
          </button>
        </MenuTrigger>
        <MenuContent align="end" className="w-64">
          <MenuLabel>{SUPERVISOR.name}</MenuLabel>
          <MenuItem onSelect={account.openTwoFactor} disabled={mfaOn}>
            <ShieldCheck className="size-4" />
            <span>{mfaOn ? 'Two-factor sign-in is on' : 'Turn on two-factor sign-in'}</span>
          </MenuItem>
          <MenuItem onSelect={() => void account.signOut()}>
            <LogOut className="size-4" />
            <span>Sign out</span>
          </MenuItem>
        </MenuContent>
      </Menu>
      {account.dialog}
    </>
  );
}

function CountBadge({ n, tone, label }: { n: number; tone: 'warn' | 'critical' | 'neutral'; label: string }) {
  if (n <= 0) return null;
  return (
    <Badge tone={tone} className="min-w-5 justify-center tabular">
      {n}
      <span className="sr-only"> {label}</span>
    </Badge>
  );
}

export function Shell() {
  const orgIds = useOrgIds();
  const decisions = useApprovals((s) => s.decisions);
  const acknowledged = useEscalationState((s) => s.acknowledged);
  const waiting = useLive((s) => s.conversations.filter((c) => c.mode === 'waiting' && orgIds.includes(c.organizationId)).length);
  const floor = useUi((s) => s.floor);
  const pending = approvalItems.filter((a) => orgIds.includes(a.orgId) && !decisions[a.id]).length;
  const openEsc = escalations.filter((e) => orgIds.includes(e.orgId) && !acknowledged[e.id]).length;

  useEffect(() => startLiveFeed(), []);
  useHotkeys({ 'shift+f': () => useUi.getState().setFloor(true) }, !floor);

  const allNav: NavItem[] = [
    { to: '/', label: 'Live overview', icon: Gauge, section: 'Real time' },
    { to: '/agents', label: 'Agents', icon: Users, section: 'Real time' },
    { to: '/queues', label: 'Queues', icon: ListOrdered, section: 'Real time' },
    { to: '/live', label: 'Live conversations', icon: MessagesSquare, section: 'Real time', badge: <CountBadge n={waiting} tone="warn" label="waiting for an agent" /> },
    { to: '/approvals', label: 'Approvals', icon: ClipboardCheck, section: 'Action', badge: <CountBadge n={pending} tone="warn" label="pending" /> },
    { to: '/escalations', label: 'Escalations', icon: Siren, section: 'Action', badge: <CountBadge n={openEsc} tone="critical" label="open" /> },
    { to: '/reports', label: 'Reports', icon: BarChart3, section: 'Insight' },
    { to: '/alerts', label: 'Alert rules', icon: BellRing, section: 'Insight' },
    { to: 'v1:wfm', label: 'Workforce', icon: CalendarClock, section: 'Coming in V1', badge: <Badge tone="outline">V1</Badge> },
    { to: 'v1:qa', label: 'Quality & coaching', icon: Star, section: 'Coming in V1', badge: <Badge tone="outline">V1</Badge> },
  ];
  const nav = SHOW_UNBUILT ? allNav : allNav.filter((n) => !['/approvals', '/escalations', '/alerts'].includes(n.to) && !n.to.startsWith('v1:'));

  return (
    <>
      <SideNavLayout
        app="supervisor"
        product="Supervisor"
        nav={nav}
        topRight={<TopBar />}
        footer={
          LIVE ? (
            <div className="text-[11px] leading-relaxed text-muted">
              <div className="font-medium text-fg">{tenant.name}</div>
              <div>{organizations.length} organisation{organizations.length === 1 ? '' : 's'} in scope</div>
            </div>
          ) : (
            <div className="text-[11px] leading-relaxed text-muted">
              <div className="font-medium text-fg">Fintech &amp; Retail · Team A</div>
              <div>Shift 07:00–16:00 · {tenant.cell}</div>
            </div>
          )
        }
        renderLink={(item, className, activeClassName, children) =>
          item.to.startsWith('v1:') ? (
            <span aria-disabled="true" title="Planned for V1 — not part of the MVP" className={`${className} cursor-not-allowed opacity-55 hover:bg-transparent hover:text-muted`}>
              {children}
            </span>
          ) : (
            <Link to={item.to as RoutePath} className={className} activeProps={{ className: activeClassName, 'aria-current': 'page' }} activeOptions={{ exact: item.to === '/', includeSearch: false }}>
              {children}
            </Link>
          )
        }
      >
        <Outlet />
      </SideNavLayout>
      {floor && <FloorDisplay />}
    </>
  );
}
