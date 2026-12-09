import { approvalItems, formatMoney, type ApprovalItem, type ApprovalKind } from '@akili/testing';
import {
  AiBadge,
  Badge,
  Button,
  Card,
  ChannelIcon,
  cn,
  Dialog,
  DialogContent,
  DialogFooter,
  Empty,
  Field,
  PageHeader,
  Segmented,
  Select,
  Skeleton,
  SlaTimer,
  Textarea,
  timeAgo,
  toast,
  useNow,
} from '@akili/ui';
import { clock24 } from '../lib/format';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { BadgeCheck, Bot, CheckCircle2, ClipboardCheck, Coins, Eye, Mail, ShieldAlert, Wrench, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Fact, OrgTag } from '../components/common';
import { SUPERVISOR } from '../lib/constants';
import { useSeed } from '../lib/query';
import { useApprovals, type Decision } from '../store/approvals';
import { useOrgIds } from '../store/org';

const kindMeta: Record<ApprovalKind, { label: string; Icon: typeof Mail }> = {
  ai_draft: { label: 'AI email draft', Icon: Mail },
  tier3_tool: { label: 'Tier-3 tool request', Icon: Wrench },
  credit: { label: 'Discretionary credit', Icon: Coins },
};
const riskTone = { low: 'outline', medium: 'warn', high: 'serious' } as const;

const DENY_REASONS = ['Outside policy', 'Insufficient evidence', 'Needs more information from the customer', 'Amount incorrect', 'Draft inaccurate or off-tone', 'Duplicate request'];

function DenyDialog({ item, onClose, onDeny }: { item: ApprovalItem | null; onClose: () => void; onDeny: (reason: string, note: string) => void }) {
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const reset = () => {
    setReason('');
    setNote('');
  };
  return (
    <Dialog
      open={!!item}
      onOpenChange={(o) => {
        if (!o) {
          onClose();
          reset();
        }
      }}
    >
      {item && (
        <DialogContent title={`Deny · ${item.title}`} description="A reason is mandatory. The requester sees it; for AI requests it is also fed back to the prompt owner.">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!reason || !note.trim()) return;
              onDeny(reason, note.trim());
              reset();
            }}
          >
            <Field label="Reason (required)" htmlFor="deny-reason">
              <Select id="deny-reason" value={reason} onChange={(e) => setReason(e.target.value)} required>
                <option value="" disabled>
                  Choose a reason…
                </option>
                {DENY_REASONS.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </Select>
            </Field>
            <Field label="Explanation (required)" htmlFor="deny-note" hint="Write it so the requester knows what to do next." className="mt-3">
              <Textarea id="deny-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} required placeholder="e.g. Offer a provisional credit of ₦5,000 instead and open a merchant dispute." />
            </Field>
            <DialogFooter>
              <Button variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" disabled={!reason || !note.trim()}>
                Deny request
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      )}
    </Dialog>
  );
}

function ListItem({ a, active, decision, now }: { a: ApprovalItem; active: boolean; decision?: Decision; now: number }) {
  const K = kindMeta[a.kind];
  return (
    <Link
      to="/approvals"
      search={{ id: a.id }}
      aria-current={active ? 'true' : undefined}
      className={cn('block border-b border-border px-3.5 py-3 transition-colors hover:bg-surface-2/60', active && 'bg-primary-soft/60 hover:bg-primary-soft/60')}
    >
      <div className="flex items-center gap-2">
        <K.Icon className="size-4 shrink-0 text-muted" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-fg">{a.title}</span>
        {a.amount && <span className="shrink-0 text-xs font-semibold tabular text-fg">{formatMoney(a.amount)}</span>}
      </div>
      <div className="mt-1 flex items-center gap-2 pl-6 text-xs text-muted">
        <span className="truncate">{a.customer}</span>
        <OrgTag orgId={a.orgId} short className="text-[11px]" />
        <span className="ml-auto shrink-0">
          {decision ? (
            <Badge tone={decision.status === 'approved' ? 'good' : 'critical'}>
              {decision.status === 'approved' ? <CheckCircle2 aria-hidden /> : <XCircle aria-hidden />}
              {decision.status === 'approved' ? 'Approved' : 'Denied'}
            </Badge>
          ) : (
            <SlaTimer clock={a.sla} />
          )}
        </span>
      </div>
      <div className="mt-1 flex items-center gap-1.5 pl-6 text-[11px] text-faint">
        {a.requester.ai ? <Bot className="size-3 text-ai" aria-hidden /> : null}
        {a.requester.name} · {timeAgo(a.createdAt, now)}
      </div>
    </Link>
  );
}

function Detail({ a, decision, onApprove, onDeny }: { a: ApprovalItem; decision?: Decision; onApprove: () => void; onDeny: () => void }) {
  const K = kindMeta[a.kind];
  const over = a.amount && a.ceiling ? a.amount.value - a.ceiling.value : 0;
  return (
    <Card className="flex min-h-0 flex-col overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <Badge tone="outline">
              <K.Icon aria-hidden />
              {K.label}
            </Badge>
            <Badge tone={riskTone[a.risk]}>
              {a.risk === 'high' && <ShieldAlert aria-hidden />}
              {a.risk[0].toUpperCase() + a.risk.slice(1)} risk
            </Badge>
            <OrgTag orgId={a.orgId} />
            <ChannelIcon channel={a.channel} withLabel />
          </div>
          <h2 className="mt-1.5 text-lg font-semibold tracking-tight text-fg">{a.title}</h2>
          <div className="mt-0.5 text-sm text-muted">
            {a.customer}
            {a.ticket && <span> · Ticket #{a.ticket}</span>}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <SlaTimer clock={a.sla} size="md" showKind />
          <span className="text-[11px] text-faint">{a.sla.policy}</span>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
        <dl className="grid grid-cols-3 gap-4">
          <Fact label="Requested by">
            <span className="flex items-center gap-1.5">
              {a.requester.name}
              {a.requester.ai && <AiBadge />}
            </span>
            <span className="block text-[11px] text-muted">{a.requester.role}</span>
          </Fact>
          {a.amount ? (
            <Fact label="Amount">
              <span className="text-xl font-semibold tabular">{formatMoney(a.amount)}</span>
              {a.ceiling && (
                <span className="block text-[11px] text-muted">
                  {a.ceiling.value === 0 ? 'Requester has no autonomous limit' : `Requester ceiling ${formatMoney(a.ceiling)} · ${formatMoney({ ...a.amount, value: over })} over`}
                </span>
              )}
            </Fact>
          ) : (
            <Fact label="Raised">{clock24(a.createdAt)}</Fact>
          )}
          <Fact label="Policy">
            <span className="text-xs leading-relaxed">{a.policy}</span>
            {a.tool && <span className="mt-0.5 block font-mono text-[11px] text-muted">{a.tool}</span>}
          </Fact>
        </dl>

        <section>
          <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-faint">Context</h3>
          <p className="text-sm leading-relaxed text-fg">{a.context}</p>
        </section>

        {a.aiReasoning && (
          <section className="rounded-lg border border-ai-border bg-ai-soft px-4 py-3">
            <h3 className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-ai">
              <Bot className="size-3.5" aria-hidden />
              AI reasoning
              {a.aiConfidence !== undefined && <span className="font-normal tabular text-muted">· confidence {a.aiConfidence.toFixed(2)}</span>}
            </h3>
            <p className="text-sm leading-relaxed text-fg">{a.aiReasoning}</p>
          </section>
        )}

        {a.draft && (
          <section>
            <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-faint">Draft reply</h3>
            <div className="overflow-hidden rounded-lg border border-border">
              <div className="border-b border-border bg-surface-2 px-4 py-2 text-xs text-muted">
                To <span className="text-fg">{a.customer}</span> · Subject <span className="font-medium text-fg">{a.draft.subject}</span>
              </div>
              <div className="whitespace-pre-line px-4 py-3 text-[13px] leading-relaxed text-fg">{a.draft.body}</div>
              <div className="flex flex-wrap gap-1 border-t border-border px-4 py-2">
                {a.draft.citations.map((c) => (
                  <Badge key={c} tone="outline">
                    <BadgeCheck aria-hidden />
                    {c}
                  </Badge>
                ))}
              </div>
            </div>
          </section>
        )}

        {a.conversationId && (
          <Link to="/live" search={{ id: a.conversationId }} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
            <Eye className="size-4" aria-hidden />
            Monitor the conversation
          </Link>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-border bg-surface-2/50 px-5 py-3">
        {decision ? (
          <div className="flex items-center gap-2 text-sm">
            {decision.status === 'approved' ? <CheckCircle2 className="size-4 text-good" aria-hidden /> : <XCircle className="size-4 text-critical" aria-hidden />}
            <span className="font-medium text-fg">
              {decision.status === 'approved' ? 'Approved' : 'Denied'} by {SUPERVISOR.name} at {clock24(decision.at)}
            </span>
            {decision.reason && <span className="text-muted">· {decision.reason}</span>}
          </div>
        ) : (
          <>
            <span className="text-xs text-muted">Your decision is logged with the policy version and sent back to the requester.</span>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={onDeny}>
                <XCircle aria-hidden />
                Deny…
              </Button>
              <Button variant="primary" onClick={onApprove}>
                <CheckCircle2 aria-hidden />
                {a.kind === 'ai_draft' ? 'Approve & send' : 'Approve'}
              </Button>
            </div>
          </>
        )}
      </div>
    </Card>
  );
}

export function ApprovalsPage() {
  const seed = useSeed('approvals', approvalItems);
  const now = useNow();
  const navigate = useNavigate();
  const { id } = useSearch({ from: '/approvals' });
  const orgIds = useOrgIds();
  const { decisions, decide, undo } = useApprovals();
  const [tab, setTab] = useState<'pending' | 'decided'>('pending');
  const [kind, setKind] = useState<'all' | ApprovalKind>('all');
  const [denying, setDenying] = useState<ApprovalItem | null>(null);

  const scoped = approvalItems.filter((a) => orgIds.includes(a.orgId));
  const pending = scoped.filter((a) => !decisions[a.id]);
  const decided = scoped.filter((a) => decisions[a.id]);
  const list = (tab === 'pending' ? pending : decided)
    .filter((a) => kind === 'all' || a.kind === kind)
    .sort((a, b) => a.sla.startedAt + a.sla.targetMs - (b.sla.startedAt + b.sla.targetMs));
  const selected = scoped.find((a) => a.id === id) ?? list[0];

  useEffect(() => {
    if (selected && selected.id !== id && !seed.isPending) navigate({ to: '/approvals', search: { id: selected.id }, replace: true });
  }, [selected, id, navigate, seed.isPending]);

  const next = (after: ApprovalItem) => pending.filter((a) => a.id !== after.id && (kind === 'all' || a.kind === kind))[0];
  const goNext = (after: ApprovalItem) => {
    const n = next(after);
    if (n) navigate({ to: '/approvals', search: { id: n.id }, replace: true });
  };

  const approve = (a: ApprovalItem) => {
    decide(a.id, { status: 'approved', at: Date.now() });
    goNext(a);
    toast(a.kind === 'ai_draft' ? `Draft approved and sent to ${a.customer}` : `${a.title} approved${a.amount ? ` — ${formatMoney(a.amount)}` : ''}`, {
      tone: 'good',
      body: a.kind === 'ai_draft' ? 'Sending in 5 s — undo to stop it.' : `${a.requester.name} has been notified.`,
      undo: () => {
        undo(a.id);
        navigate({ to: '/approvals', search: { id: a.id }, replace: true });
      },
    });
  };

  return (
    <div className="flex h-full flex-col p-6">
      <PageHeader
        title="Approvals"
        description="AI email drafts, Tier-3 tool requests and discretionary credits waiting for a decision — most urgent first"
        actions={
          <Segmented
            label="Approval status"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'pending', label: `Pending ${pending.length}` },
              { value: 'decided', label: `Decided ${decided.length}` },
            ]}
          />
        }
      />
      <div className="grid min-h-0 flex-1 grid-cols-[22rem_minmax(0,1fr)] gap-4">
        <Card className="flex min-h-0 flex-col overflow-hidden">
          <div className="border-b border-border p-3">
            <Segmented
              label="Approval type"
              size="xs"
              value={kind}
              onChange={setKind}
              className="flex w-full [&>button]:flex-1"
              options={[
                { value: 'all', label: 'All' },
                { value: 'ai_draft', label: 'AI drafts' },
                { value: 'tier3_tool', label: 'Tier-3' },
                { value: 'credit', label: 'Credits' },
              ]}
            />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {seed.isPending ? (
              <div className="space-y-3 p-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-16" />
                ))}
              </div>
            ) : list.length ? (
              list.map((a) => <ListItem key={a.id} a={a} active={a.id === selected?.id} decision={decisions[a.id]} now={now} />)
            ) : (
              <Empty icon={<ClipboardCheck />} title={tab === 'pending' ? 'All caught up' : 'No decisions yet'}>
                {tab === 'pending' ? 'Nothing is waiting for your approval in this scope.' : 'Approved and denied items appear here.'}
              </Empty>
            )}
          </div>
        </Card>
        {seed.isPending ? (
          <Skeleton className="h-full rounded-card" />
        ) : selected ? (
          <Detail a={selected} decision={decisions[selected.id]} onApprove={() => approve(selected)} onDeny={() => setDenying(selected)} />
        ) : (
          <Card className="flex items-center justify-center">
            <Empty icon={<ClipboardCheck />} title="Nothing selected" />
          </Card>
        )}
      </div>
      <DenyDialog
        item={denying}
        onClose={() => setDenying(null)}
        onDeny={(reason, note) => {
          const a = denying!;
          decide(a.id, { status: 'denied', at: Date.now(), reason, note });
          setDenying(null);
          goNext(a);
          toast(`Denied · ${a.title}`, {
            tone: 'warn',
            body: `${reason}. ${a.requester.ai ? 'Fed back to the prompt owner.' : `${a.requester.name} has been notified.`}`,
            undo: () => {
              undo(a.id);
              navigate({ to: '/approvals', search: { id: a.id }, replace: true });
            },
          });
        }}
      />
    </div>
  );
}
