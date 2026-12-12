import { LIVE } from '@akili/client';
import { Link, useRouterState } from '@tanstack/react-router';
import { customerById, orgById } from '@akili/testing';
import {
  AppSwitcher,
  BrandMark,
  ComplianceChip,
  DemoTag,
  Kbd,
  OrgBadge,
  SentimentTrend,
  SlaTimer,
  ThemeToggle,
  Tooltip,
  VerificationBadge,
  cn,
} from '@akili/ui';
import { Inbox, Search, TicketIcon } from 'lucide-react';
import { useDesk } from '../store';
import { useUi } from '../ui-store';
import { AgentStateMenu } from './AgentStateMenu';

export function GlobalBar() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const activeId = useDesk((s) => s.activeId);
  const conv = useDesk((s) => s.conversations.find((c) => c.id === s.activeId));
  const myTickets = useDesk((s) => s.tickets.filter((t) => t.assignee === s.me.name && !['closed', 'resolved', 'cancelled'].includes(t.status)).length);
  const open = useUi((s) => s.open);
  const customer = conv ? customerById(conv.customerId) : undefined;
  const org = conv ? orgById(conv.organizationId) : undefined;

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-2">
      <AppSwitcher current="agent" />
      <BrandMark product="Agent Desktop" className="mr-2" />
      <nav className="flex items-center gap-0.5" aria-label="Desktop">
        <NavTab to="/" active={path === '/'} icon={<Inbox />}>
          Workspace
        </NavTab>
        <NavTab to="/tickets" active={path.startsWith('/tickets')} icon={<TicketIcon />} count={myTickets}>
          Tickets
        </NavTab>
      </nav>

      {/* Always-visible interaction facts (Part VIII §8.3.4) */}
      <div className="mx-2 flex min-w-0 flex-1 items-center gap-2 overflow-hidden border-l border-border pl-3" aria-label="Active interaction">
        {conv && customer && org && path === '/' ? (
          <>
            <OrgBadge name={org.short} color={org.color} className="shrink-0" />
            <span className="shrink-0 text-[13px] font-semibold text-fg">{customer.name}</span>
            {conv.sla && <SlaTimer clock={conv.sla} />}
            <SentimentTrend series={conv.sentiment} width={48} height={18} />
            <span className="hidden xl:inline-flex">
              <VerificationBadge v={customer.verification} compact />
            </span>
            <span className="hidden min-w-0 items-center gap-1 2xl:flex">
              {conv.compliance.slice(0, 2).map((f) => (
                <ComplianceChip key={f} label={f} />
              ))}
            </span>
          </>
        ) : (
          <span className="text-xs text-faint">{activeId ? '' : 'No active interaction'}</span>
        )}
      </div>

      <button
        onClick={() => open('palette')}
        className="flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-md border border-border bg-surface-2 px-2.5 text-xs text-faint hover:border-border-strong 2xl:w-56"
        aria-label="Search or run a command (Ctrl+K)"
      >
        <Search className="size-3.5" />
        <span className="hidden 2xl:inline">Search or run a command</span>
        <span className="ml-auto flex gap-0.5">
          <Kbd>Ctrl</Kbd>
          <Kbd>K</Kbd>
        </span>
      </button>
      {!LIVE && <DemoTag className="hidden 2xl:inline-flex" />}
      <ThemeToggle />
      <AgentStateMenu />
    </header>
  );
}

function NavTab({ to, active, icon, children, count }: { to: string; active: boolean; icon: React.ReactNode; children: React.ReactNode; count?: number }) {
  return (
    <Tooltip content={children}>
      <Link
        to={to}
        className={cn(
          'inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-muted hover:bg-surface-2 hover:text-fg [&_svg]:size-4',
          active && 'bg-surface-2 text-fg',
        )}
        aria-current={active ? 'page' : undefined}
      >
        {icon}
        <span className="hidden md:inline">{children}</span>
        {count ? <span className="rounded bg-surface-3 px-1 text-[10px] font-semibold tabular text-muted">{count}</span> : null}
      </Link>
    </Tooltip>
  );
}
