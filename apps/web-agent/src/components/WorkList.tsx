import { customerById, orgById, type Conversation } from '@akili/testing';
import { Link } from '@tanstack/react-router';
import {
  AiBadge,
  Avatar,
  Button,
  ChannelIcon,
  Kbd,
  SlaTimer,
  Tooltip,
  cn,
  formatDuration,
  formatSpan,
  useNow,
} from '@akili/ui';
import { ChevronRight, Clock, Hourglass, ParkingSquare, Ticket } from 'lucide-react';
import { useDesk, urgency } from '../store';
import { useUi } from '../ui-store';

export function WorkList() {
  const now = useNow();
  const conversations = useDesk((s) => s.conversations);
  const activeId = useDesk((s) => s.activeId);
  const tickets = useDesk((s) => s.tickets);
  const me = useDesk((s) => s.me);
  const offered = conversations.filter((c) => c.state === 'offered');
  const active = conversations.filter((c) => c.state === 'active').sort((a, b) => urgency(b, now) - urgency(a, now));
  const parked = conversations.filter((c) => c.state === 'parked');
  const myOpen = tickets.filter((t) => t.assignee === me.name && !['closed', 'resolved', 'cancelled'].includes(t.status));
  const dueSoon = myOpen.filter((t) => t.clocks.some((c) => !c.stoppedAt && !c.pausedAt && c.targetMs - (now - c.startedAt) < 3_600_000));

  return (
    <aside className="flex w-[244px] shrink-0 flex-col border-r border-border bg-surface" aria-label="Work list">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Group title="Offered" count={offered.length} tone={offered.length ? 'ai' : undefined}>
          {offered.length === 0 && <EmptyRow>No offers right now</EmptyRow>}
          {offered.map((c) => (
            <OfferCard key={c.id} c={c} now={now} />
          ))}
        </Group>

        <Group title="Active" count={active.length}>
          {active.length === 0 && <EmptyRow>Nothing active</EmptyRow>}
          {active.map((c, i) => (
            <ConvRow key={c.id} c={c} slot={i + 1} active={c.id === activeId} now={now} />
          ))}
        </Group>

        <Group title="Parked" count={parked.length}>
          {parked.length === 0 && <EmptyRow>Nothing parked</EmptyRow>}
          {parked.map((c) => (
            <ParkedRow key={c.id} c={c} now={now} />
          ))}
        </Group>

        <Group title="My tickets" count={myOpen.length}>
          <Link to="/tickets" className="mx-2 flex items-center gap-2 rounded-md px-2 py-2 text-xs text-muted hover:bg-surface-2 hover:text-fg">
            <Ticket className="size-3.5" />
            <span className="flex-1">
              {myOpen.length} open
              {dueSoon.length > 0 && <span className="text-warn"> · {dueSoon.length} due within 1 h</span>}
            </span>
            <ChevronRight className="size-3.5" />
          </Link>
        </Group>
      </div>
      <div className="border-t border-border px-3 py-2 text-[10px] text-faint">
        <Kbd>Alt</Kbd>+<Kbd>1–9</Kbd> jump · <Kbd>Ctrl</Kbd>+<Kbd>]</Kbd> next
      </div>
    </aside>
  );
}

function Group({ title, count, children, tone }: { title: string; count: number; children: React.ReactNode; tone?: 'ai' }) {
  return (
    <section className="pb-1 pt-2.5" aria-label={title}>
      <h2 className="flex items-center gap-1.5 px-4 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-faint">
        {title}
        <span className={cn('rounded px-1 tabular', tone === 'ai' ? 'bg-ai text-white dark:text-bg' : 'bg-surface-2 text-muted')}>{count}</span>
      </h2>
      <div className="space-y-0.5">{children}</div>
    </section>
  );
}

function EmptyRow({ children }: { children: React.ReactNode }) {
  return <div className="px-4 py-1.5 text-xs text-faint">{children}</div>;
}

function OfferCard({ c, now }: { c: Conversation; now: number }) {
  const accept = useDesk((s) => s.accept);
  const open = useUi((s) => s.open);
  const cust = customerById(c.customerId);
  const org = orgById(c.organizationId);
  const left = Math.max(0, (c.offerTimeoutMs ?? 30_000) - (now - (c.offeredAt ?? now)));
  const frac = left / (c.offerTimeoutMs ?? 30_000);
  return (
    <div className="mx-2 overflow-hidden rounded-lg border border-ai-border bg-ai-soft/60 shadow-card animate-slide-up">
      <div className="h-0.5 bg-ai/20">
        <div className="h-full bg-ai transition-[width] duration-1000 ease-linear" style={{ width: `${frac * 100}%` }} />
      </div>
      <div className="p-2.5">
        <div className="flex items-center gap-2">
          <ChannelIcon channel={c.channel} />
          <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-fg">{cust.name}</span>
          <span className="tabular text-[11px] font-medium text-ai" aria-label={`${Math.ceil(left / 1000)} seconds to accept`}>
            {Math.ceil(left / 1000)}s
          </span>
        </div>
        <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted">
          <span className="size-1.5 rounded-sm" style={{ background: org.color }} />
          <span className="truncate">{c.queue}</span>
        </div>
        {c.handover && (
          <p className="mt-1.5 line-clamp-2 text-xs leading-snug text-fg">
            <AiBadge label="Handover" className="mr-1 align-[1px]" />
            {c.handover.summary.wants}
          </p>
        )}
        <div className="mt-2 flex gap-1.5">
          <Button size="sm" variant="primary" className="flex-1" onClick={() => accept(c.id)}>
            Accept <Kbd className="border-white/30 bg-white/15 text-white">⇧A</Kbd>
          </Button>
          <Button size="sm" variant="ghost" onClick={() => open('reject', c.id)}>
            Reject
          </Button>
        </div>
      </div>
    </div>
  );
}

function ConvRow({ c, slot, active, now }: { c: Conversation; slot: number; active: boolean; now: number }) {
  const setActive = useDesk((s) => s.setActive);
  const typing = useDesk((s) => s.typing[c.id]);
  const cust = customerById(c.customerId);
  const org = orgById(c.organizationId);
  const last = [...c.messages].reverse().find((m) => !m.internal && m.role !== 'system');
  const waiting = c.waitingSince ? now - c.waitingSince : 0;
  return (
    <button
      onClick={() => setActive(c.id)}
      aria-current={active ? 'true' : undefined}
      className={cn(
        'group relative mx-2 flex w-[calc(100%-1rem)] cursor-pointer items-start gap-2.5 rounded-lg px-2 py-2 text-left transition-colors hover:bg-surface-2',
        active && 'bg-primary-soft hover:bg-primary-soft',
      )}
    >
      {active && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-primary" aria-hidden />}
      <Avatar initials={cust.initials} size="sm" color={org.color} className="mt-0.5" />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <ChannelIcon channel={c.channel} />
          <span className="truncate text-[13px] font-semibold text-fg">{cust.name}</span>
          {c.unread > 0 && (
            <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold tabular text-primary-fg" aria-label={`${c.unread} unread`}>
              {c.unread}
            </span>
          )}
          <span className="ml-auto text-[10px] text-faint tabular">{slot <= 9 ? `Alt+${slot}` : ''}</span>
        </span>
        <span className="mt-0.5 block truncate text-xs text-muted">
          {typing ? <i className="text-primary">typing…</i> : last ? `${last.role === 'customer' ? '' : 'You: '}${last.text.replace(/\n/g, ' ')}` : c.subject}
        </span>
        <span className="mt-1 flex items-center gap-1.5">
          {c.sla && !c.sla.stoppedAt && <SlaTimer clock={c.sla} />}
          {waiting > 15_000 && (
            <Tooltip content="Customer is waiting on you">
              <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-serious">
                <Hourglass className="size-3" />
                {formatSpan(waiting)}
              </span>
            </Tooltip>
          )}
        </span>
      </span>
    </button>
  );
}

function ParkedRow({ c, now }: { c: Conversation; now: number }) {
  const unpark = useDesk((s) => s.unpark);
  const cust = customerById(c.customerId);
  const due = (c.parkedUntil ?? now) - now;
  return (
    <button onClick={() => unpark(c.id)} className="mx-2 flex w-[calc(100%-1rem)] cursor-pointer items-start gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-surface-2">
      <ParkingSquare className="mt-0.5 size-4 text-faint" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium text-fg">{cust.name}</span>
        <span className="block truncate text-xs text-muted">{c.parkReason}</span>
        <span className={cn('mt-0.5 inline-flex items-center gap-1 text-[11px]', due < 0 ? 'text-critical' : 'text-faint')}>
          <Clock className="size-3" />
          {due < 0 ? `Follow-up overdue ${formatDuration(-due)}` : `Follow up in ${formatSpan(due)}`}
        </span>
      </span>
    </button>
  );
}
