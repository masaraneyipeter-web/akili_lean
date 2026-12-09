import { customerById, orgById, type Ticket } from '@akili/testing';
import { Link } from '@tanstack/react-router';
import {
  Card,
  ChannelIcon,
  Empty,
  Input,
  OrgBadge,
  PageHeader,
  PriorityBadge,
  Segmented,
  SlaTimer,
  Table,
  Td,
  Th,
  TicketStatusBadge,
  Tr,
  slaState,
  timeAgo,
  useNow,
} from '@akili/ui';
import { Search, TicketCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useDesk } from '../store';

type Filter = 'mine' | 'due' | 'pending' | 'all';

/** The clock that matters most right now: the running one with least time left. */
export function worstClock(t: Ticket, now: number) {
  const running = t.clocks.filter((c) => !c.stoppedAt);
  if (!running.length) return t.clocks[t.clocks.length - 1];
  return running.sort((a, b) => slaState(a, now).remaining - slaState(b, now).remaining)[0];
}

export function TicketsPage() {
  const now = useNow();
  const tickets = useDesk((s) => s.tickets);
  const me = useDesk((s) => s.me.name);
  const [filter, setFilter] = useState<Filter>('mine');
  const [q, setQ] = useState('');
  const open = (t: Ticket) => !['closed', 'resolved', 'cancelled'].includes(t.status);

  const rows = useMemo(() => {
    let list = tickets;
    if (filter === 'mine') list = list.filter((t) => t.assignee === me && open(t));
    if (filter === 'due') list = list.filter((t) => open(t) && t.clocks.some((c) => !c.stoppedAt && !c.pausedAt && c.targetMs - (now - c.startedAt) < 3_600_000));
    if (filter === 'pending') list = list.filter((t) => t.status.startsWith('pending'));
    if (q) list = list.filter((t) => `#${t.number} ${t.subject} ${customerById(t.customerId).name}`.toLowerCase().includes(q.toLowerCase()));
    return [...list].sort((a, b) => slaState(worstClock(a, now), now).remaining - slaState(worstClock(b, now), now).remaining);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tickets, filter, q, me, Math.floor(now / 10_000)]);

  return (
    <div className="h-full overflow-y-auto p-6">
      <PageHeader
        title="Tickets"
        description="Sorted by the SLA clock closest to breach. Pending statuses pause the clock — never to hide work."
        actions={
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tickets" className="w-64 pl-8" aria-label="Search tickets" />
          </div>
        }
      />
      <div className="mb-3">
        <Segmented
          label="Filter tickets"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'mine', label: 'My open' },
            { value: 'due', label: 'Due within 1 h' },
            { value: 'pending', label: 'Pending' },
            { value: 'all', label: 'All' },
          ]}
        />
      </div>
      <Card>
        {rows.length === 0 ? (
          <Empty icon={<TicketCheck />} title="Nothing here">
            No tickets match this view.
          </Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th className="w-16">#</Th>
                <Th>Subject</Th>
                <Th>Customer</Th>
                <Th>Status</Th>
                <Th>Priority</Th>
                <Th>SLA</Th>
                <Th>Assignee</Th>
                <Th className="text-right">Updated</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => {
                const org = orgById(t.organizationId);
                return (
                  <Tr key={t.id}>
                    <Td className="tabular text-muted">{t.number}</Td>
                    <Td className="max-w-[340px]">
                      <Link to="/tickets/$ticketId" params={{ ticketId: t.id }} className="flex items-center gap-2 font-medium text-fg hover:text-primary hover:underline">
                        <ChannelIcon channel={t.channel} />
                        <span className="truncate">{t.subject}</span>
                      </Link>
                      <div className="mt-0.5 pl-5 text-xs text-muted">{t.category}</div>
                    </Td>
                    <Td>
                      <div className="text-fg">{customerById(t.customerId).name}</div>
                      <OrgBadge name={org.short} color={org.color} className="font-normal text-muted" />
                    </Td>
                    <Td>
                      <TicketStatusBadge status={t.status} />
                    </Td>
                    <Td>
                      <PriorityBadge priority={t.priority} />
                    </Td>
                    <Td>
                      <SlaTimer clock={worstClock(t, now)} showKind />
                    </Td>
                    <Td className="text-muted">{t.assignee ?? <i>Unassigned</i>}</Td>
                    <Td className="text-right text-xs text-muted">{timeAgo(t.updatedAt, now)}</Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
