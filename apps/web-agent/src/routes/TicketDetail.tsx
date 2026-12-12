import { api, LIVE } from '@akili/client';
import { customerById, orgById, type TicketStatus } from '@akili/testing';
import { Link, useParams } from '@tanstack/react-router';
import {
  AiBadge,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  ChannelIcon,
  Empty,
  Field,
  Input,
  Kbd,
  OrgBadge,
  PriorityBadge,
  Segmented,
  Select,
  SlaTimer,
  Textarea,
  TicketStatusBadge,
  VerificationBadge,
  cn,
  dateTime,
  slaKindLabel,
  ticketStatusMeta,
  toast,
} from '@akili/ui';
import { ArrowLeft, Globe, Lock, MessageSquare, Send, Timer } from 'lucide-react';
import { useState } from 'react';
import { statusLabel, useDesk } from '../store';

/** Transitions allowed from each status (tenant-configurable in svc-config; default lifecycle shown). */
const NEXT: Partial<Record<TicketStatus, TicketStatus[]>> = {
  new: ['open', 'in_progress', 'cancelled'],
  open: ['in_progress', 'cancelled'],
  assigned: ['in_progress'],
  in_progress: ['pending_customer', 'pending_internal', 'pending_third_party', 'escalated', 'resolved'],
  pending_customer: ['in_progress', 'resolved'],
  pending_internal: ['in_progress', 'resolved'],
  pending_third_party: ['in_progress', 'resolved'],
  escalated: ['in_progress', 'resolved'],
  resolved: ['closed', 'reopened'],
  closed: ['reopened'],
  reopened: ['in_progress'],
};

export function TicketDetailPage() {
  const { ticketId } = useParams({ from: '/tickets/$ticketId' });
  const t = useDesk((s) => s.tickets.find((x) => x.id === ticketId));
  const setStatus = useDesk((s) => s.setTicketStatus);
  const addEvent = useDesk((s) => s.addTicketEvent);
  const [mode, setMode] = useState<'public' | 'internal'>('public');
  const [text, setText] = useState('');
  const [next, setNext] = useState<TicketStatus | ''>('');
  const [reason, setReason] = useState('');

  if (!t) {
    return (
      <div className="p-6">
        <Empty title="Ticket not found">
          <Link to="/tickets" className="text-primary hover:underline">
            Back to tickets
          </Link>
        </Empty>
      </div>
    );
  }
  const cust = customerById(t.customerId);
  const org = orgById(t.organizationId);
  const needsReason = next && (next.startsWith('pending') || next === 'escalated' || next === 'reopened');
  const submitReply = () => {
    if (!text.trim()) return;
    addEvent(t.id, mode, text.trim());
    toast(mode === 'public' ? 'Reply sent' : 'Internal comment added', { tone: 'good', body: mode === 'public' ? `Emailed to ${cust.maskedEmail}` : 'Visible to your team only' });
    setText('');
  };

  return (
    <div className="h-full overflow-y-auto p-6">
      <Link to="/tickets" className="mb-3 inline-flex items-center gap-1 text-xs text-muted hover:text-fg">
        <ArrowLeft className="size-3.5" /> Tickets
      </Link>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-muted">
            <span className="tabular">#{t.number}</span> · <ChannelIcon channel={t.channel} withLabel /> · {t.category} · created {dateTime(t.createdAt)}
          </div>
          <h1 className="mt-1 text-xl font-semibold tracking-tight text-fg">{t.subject}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <TicketStatusBadge status={t.status} />
            <PriorityBadge priority={t.priority} />
            {t.tags.map((x) => (
              <Badge key={x}>{x}</Badge>
            ))}
          </div>
        </div>
        <div className="flex items-end gap-2">
          <Field label="Change status">
            <Select value={next} onChange={(e) => setNext(e.target.value as TicketStatus)} className="w-48">
              <option value="">Choose…</option>
              {(NEXT[t.status] ?? []).map((s) => (
                <option key={s} value={s}>
                  {ticketStatusMeta[s].label}
                </option>
              ))}
            </Select>
          </Field>
          {needsReason && (
            <Field label="Reason (required)">
              <Input value={reason} onChange={(e) => setReason(e.target.value)} className="w-52" placeholder="e.g. Waiting for assessor report" />
            </Field>
          )}
          <Button
            variant="primary"
            disabled={!next || (!!needsReason && !reason.trim())}
            onClick={() => {
              if (!next) return;
              setStatus(t.id, next, reason || undefined);
              toast(`Status → ${statusLabel(next)}`, { body: next.startsWith('pending') ? 'Resolution clock paused with your reason.' : next === 'resolved' ? 'Clocks stopped. Customer notified; CSAT survey armed.' : undefined });
              setNext('');
              setReason('');
            }}
          >
            Apply
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <Card>
            <CardHeader title="Activity" icon={<MessageSquare />} />
            <CardBody>
              <ol className="space-y-3">
                {t.events.length === 0 && <li className="text-sm text-muted">No activity yet.</li>}
                {t.events.map((e) => (
                  <li
                    key={e.id}
                    className={cn(
                      'rounded-lg border px-3 py-2 text-sm',
                      e.kind === 'internal' ? 'border-note-border bg-note-soft' : e.kind === 'public' ? 'border-border bg-surface' : 'border-transparent bg-surface-2 text-muted',
                    )}
                  >
                    <div className="mb-0.5 flex items-center gap-1.5 text-[11px] text-muted">
                      {e.kind === 'internal' ? <Lock className="size-3 text-note" /> : e.kind === 'public' ? <Globe className="size-3" /> : <Timer className="size-3" />}
                      <span className="font-semibold text-fg">{e.author}</span>
                      {e.author.includes('AI') && <AiBadge />}
                      <span>{e.kind === 'internal' ? 'internal comment' : e.kind === 'public' ? 'public reply' : 'update'}</span>
                      <span className="ml-auto">{dateTime(e.at)}</span>
                    </div>
                    <div className="whitespace-pre-wrap text-fg">{e.text}</div>
                  </li>
                ))}
              </ol>
            </CardBody>
          </Card>

          {/* Internal vs public is the most damaging error in ticketing — the composer changes colour AND label. */}
          <Card className={cn(mode === 'internal' && 'border-note-border bg-note-soft')}>
            <CardBody className="pt-3">
              <div className="mb-2 flex items-center gap-2">
                <Segmented
                  label="Reply type"
                  value={mode}
                  onChange={setMode}
                  options={[
                    { value: 'public', label: <span className="inline-flex items-center gap-1"><Globe className="size-3" /> Public reply</span> },
                    { value: 'internal', label: <span className="inline-flex items-center gap-1"><Lock className="size-3" /> Internal comment</span> },
                  ]}
                />
                <span className={cn('text-xs font-medium', mode === 'internal' ? 'text-note' : 'text-muted')}>
                  {mode === 'internal' ? 'Only your team will see this' : `The customer will receive this at ${cust.maskedEmail}`}
                </span>
              </div>
              <Textarea
                rows={4}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.ctrlKey || e.metaKey) && submitReply()}
                placeholder={mode === 'internal' ? 'Write an internal comment…' : 'Write a reply to the customer…'}
                className={cn(mode === 'internal' && 'border-note-border bg-surface')}
                aria-label={mode === 'internal' ? 'Internal comment' : 'Public reply'}
              />
              <div className="mt-2 flex justify-end">
                <Button variant={mode === 'internal' ? 'secondary' : 'primary'} onClick={submitReply} disabled={!text.trim()}>
                  {mode === 'internal' ? <Lock /> : <Send />}
                  {mode === 'internal' ? 'Add internal comment' : 'Send reply'}
                  <Kbd className={cn(mode === 'public' && 'border-white/30 bg-white/15 text-white')}>Ctrl ↵</Kbd>
                </Button>
              </div>
            </CardBody>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="SLA" icon={<Timer />} description="Every applicable policy and its clock" />
            <CardBody className="space-y-2">
              {t.clocks.map((c) => (
                <div key={c.kind} className="flex items-center justify-between gap-2 text-sm">
                  <span className="text-muted">{slaKindLabel[c.kind]}</span>
                  <SlaTimer clock={c} size="md" />
                </div>
              ))}
              {t.clocks.some((c) => c.pausedAt) && (
                <p className="rounded-md bg-surface-2 px-2.5 py-1.5 text-xs text-muted">Paused: {t.clocks.find((c) => c.pausedAt)?.pauseReason}. The customer-waiting clock keeps running.</p>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Details" />
            <CardBody>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                <dt className="text-muted">Requester</dt>
                <dd>
                  <div className="font-medium text-fg">{cust.name}</div>
                  <div className="mt-0.5">
                    <VerificationBadge v={cust.verification} compact />
                  </div>
                </dd>
                <dt className="text-muted">Organisation</dt>
                <dd>
                  <OrgBadge name={org.name} color={org.color} />
                </dd>
                <dt className="text-muted">Queue</dt>
                <dd className="text-fg">{t.queue}</dd>
                <dt className="text-muted">Assignee</dt>
                <dd className="text-fg">
                  {t.assignee ?? 'Unassigned'}
                  {LIVE && !t.assignee && (
                    <button
                      className="ml-2 cursor-pointer text-xs font-medium text-primary hover:underline"
                      onClick={() =>
                        api<{ id: string }>('POST', `/v1/tickets/${t.id}/assign`, { userId: useDesk.getState().me.id })
                          .then(() => toast('Ticket taken', { tone: 'good', body: 'It is in your list now.' }))
                          .catch((e) => toast('Couldn’t take the ticket', { tone: 'warn', body: e instanceof Error ? e.message : undefined }))
                      }
                    >
                      Take ticket
                    </button>
                  )}
                </dd>
                {t.externalRef && (
                  <>
                    <dt className="text-muted">External ref</dt>
                    <dd className="font-mono text-xs text-fg">{t.externalRef}</dd>
                  </>
                )}
                {t.conversationId && (
                  <>
                    <dt className="text-muted">Conversation</dt>
                    <dd>
                      <Link
                        to="/"
                        onClick={() => useDesk.getState().setActive(t.conversationId!)}
                        className="text-primary hover:underline"
                      >
                        Open in workspace
                      </Link>
                    </dd>
                  </>
                )}
              </dl>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
