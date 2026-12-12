import { LIVE } from '@akili/client';
import { liveConversations, type LiveConversation } from '@akili/testing';
import {
  AiBadge,
  Badge,
  Button,
  Card,
  ChannelIcon,
  channelMeta,
  cn,
  ComplianceChip,
  Empty,
  formatSpan,
  Input,
  LanguageBadge,
  Segmented,
  SentimentTrend,
  Skeleton,
  SlaTimer,
  timeAgo,
  Tooltip,
  useNow,
} from '@akili/ui';
import { clock24 } from '../lib/format';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { Eye, Flag, Hand, Headset, Hourglass, MessagesSquare, Search, UserRoundCog } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Fact, OrgTag } from '../components/common';
import { FlagQaDialog, PullBackDialog, ReassignDialog } from '../components/live-dialogs';
import { Transcript } from '../components/Transcript';
import { useScoped } from '../lib/hooks';
import { useSeed } from '../lib/query';
import type { LiveAgent } from '../store/live';

type ModeFilter = 'all' | 'ai' | 'human' | 'waiting';

function ModeBadge({ c }: { c: LiveConversation }) {
  if (c.mode === 'ai') return <AiBadge label="AI-led" />;
  if (c.mode === 'waiting')
    return (
      <Badge tone="warn">
        <Hourglass aria-hidden />
        Waiting for agent
      </Badge>
    );
  return (
    <Badge tone="primary">
      <Headset aria-hidden />
      {c.agentName ?? 'Agent'}
    </Badge>
  );
}

function ListItem({ c, active, now }: { c: LiveConversation; active: boolean; now: number }) {
  const last = c.messages[c.messages.length - 1];
  const lastVisible = [...c.messages].reverse().find((m) => m.role !== 'system') ?? last;
  return (
    <Link
      to="/live"
      search={{ id: c.id }}
      aria-current={active ? 'true' : undefined}
      className={cn('block border-b border-border px-3.5 py-2.5 transition-colors hover:bg-surface-2/60', active && 'bg-primary-soft/60 hover:bg-primary-soft/60')}
    >
      <div className="flex items-center gap-2">
        <ChannelIcon channel={c.channel} />
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-fg">{c.customerName}</span>
        {c.qaFlag && <Flag className="size-3.5 text-note" aria-label="Flagged for QA" />}
        <span className="shrink-0 text-[11px] tabular text-faint">{last ? timeAgo(last.at, now) : ''}</span>
      </div>
      <div className="mt-1 flex items-center gap-2">
        <ModeBadge c={c} />
        <OrgTag orgId={c.organizationId} short className="text-[11px]" />
        <span className="ml-auto">{c.sla && <SlaTimer clock={c.sla} />}</span>
      </div>
      <div className="mt-1.5 flex items-center gap-2">
        <p dir="auto" className="min-w-0 flex-1 truncate text-xs text-muted">
          {lastVisible?.role === 'ai_agent' ? 'AI: ' : lastVisible?.role === 'human_agent' ? 'Agent: ' : ''}
          {lastVisible?.text.replace(/\n+/g, ' ')}
        </p>
        {c.sentiment.length > 0 && <SentimentTrend series={c.sentiment} width={44} height={16} showValue={false} />}
      </div>
    </Link>
  );
}

function Detail({ c, agents, now }: { c: LiveConversation; agents: LiveAgent[]; now: number }) {
  const [dialog, setDialog] = useState<'pull' | 'reassign' | 'qa' | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [c.id, c.messages.length]);
  const lastAi = [...c.messages].reverse().find((m) => m.role === 'ai_agent');
  const marker = [...c.messages].reverse().find((m) => m.kind === 'handover_marker');
  const aiTurns = c.messages.filter((m) => m.role === 'ai_agent' && m.confidence !== undefined);
  const minConf = aiTurns.length ? Math.min(...aiTurns.map((m) => m.confidence!)) : undefined;
  const sentimentLast = c.sentiment[c.sentiment.length - 1] ?? 0;

  return (
    <Card className="flex min-h-0 flex-col overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-base font-semibold text-fg">{c.customerName}</h2>
            <ModeBadge c={c} />
            {c.qaFlag && (
              <Badge tone="note">
                <Flag aria-hidden />
                QA · {c.qaFlag}
              </Badge>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <OrgTag orgId={c.organizationId} />
            <ChannelIcon channel={c.channel} withLabel />
            <span>{c.queue}</span>
            <LanguageBadge code={c.language} />
            {c.sla && <SlaTimer clock={c.sla} showKind />}
          </div>
        </div>
        {LIVE ? (
          <div className="flex items-center gap-1.5">
            <Unavailable>
              <Button size="sm" variant={c.mode === 'ai' ? 'primary' : undefined} disabled>
                {c.mode === 'ai' ? <Hand aria-hidden /> : <UserRoundCog aria-hidden />}
                {c.mode === 'ai' ? 'Pull back from AI' : c.mode === 'waiting' ? 'Assign' : 'Reassign'}
              </Button>
            </Unavailable>
            <Unavailable>
              <Button size="sm" disabled>
                <Flag aria-hidden />
                Flag for QA
              </Button>
            </Unavailable>
          </div>
        ) : (
        <div className="flex items-center gap-1.5">
          {c.mode === 'ai' && (
            <Button size="sm" variant="primary" onClick={() => setDialog('pull')}>
              <Hand aria-hidden />
              Pull back from AI
            </Button>
          )}
          {c.mode !== 'ai' && (
            <Button size="sm" onClick={() => setDialog('reassign')}>
              <UserRoundCog aria-hidden />
              {c.mode === 'waiting' ? 'Assign' : 'Reassign'}
            </Button>
          )}
          <Button size="sm" onClick={() => setDialog('qa')} disabled={!!c.qaFlag}>
            <Flag aria-hidden />
            {c.qaFlag ? 'Flagged' : 'Flag for QA'}
          </Button>
        </div>
        )}
      </div>
      <div className="flex items-center gap-2 border-b border-border bg-surface-2/60 px-4 py-1.5 text-[11px] text-muted">
        <Eye className="size-3.5" aria-hidden />
        <span>
          <span className="font-medium text-fg">Monitoring · read-only.</span> You can see every turn as it happens; nothing you do here is visible to the customer.
        </span>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_15rem]">
        <div ref={scrollRef} className="min-h-0 overflow-y-auto px-4 py-4">
          {c.subject && (
            <div className="mb-3 text-xs text-muted">
              Subject: <span className="font-medium text-fg">{c.subject}</span>
            </div>
          )}
          <Transcript messages={c.messages} />
          {c.mode === 'ai' && c.upcoming && c.upcoming.length > 0 && (
            <div className="mt-3 flex items-center gap-1.5 text-[11px] text-faint" aria-hidden>
              <span className="inline-flex gap-0.5">
                <span className="size-1 animate-pulse-soft rounded-full bg-faint" />
                <span className="size-1 animate-pulse-soft rounded-full bg-faint [animation-delay:200ms]" />
                <span className="size-1 animate-pulse-soft rounded-full bg-faint [animation-delay:400ms]" />
              </span>
              live
            </div>
          )}
        </div>
        <aside className="min-h-0 space-y-4 overflow-y-auto border-l border-border bg-surface-2/40 px-4 py-4" aria-label="Conversation details">
          <div>
            <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-faint">Sentiment trajectory</div>
            {c.sentiment.length ? <SentimentTrend series={c.sentiment} width={150} height={36} /> : <span className="text-xs text-faint">Not scored in this deployment yet</span>}
          </div>
          <dl className="space-y-3">
            <Fact label="Handling">
              {c.mode === 'ai' ? (
                <span className="text-ai">{c.aiAgent}</span>
              ) : c.mode === 'waiting' ? (
                <span>In queue {c.waitingSince ? `· ${formatSpan(now - c.waitingSince)}` : ''}</span>
              ) : (
                c.agentName
              )}
            </Fact>
            {lastAi?.promptVersion && (
              <Fact label="AI model · prompt">
                <span className="font-mono text-xs">
                  {lastAi.model ?? 'gw-llm'} · {lastAi.promptVersion}
                </span>
              </Fact>
            )}
            {minConf !== undefined && (
              <Fact label="Lowest AI confidence">
                <span className={cn('tabular', minConf < 0.7 && 'font-medium text-warn')}>{minConf.toFixed(2)}</span>
              </Fact>
            )}
            {(c.handover || marker) && (
              <Fact label="Handover">
                <span className="text-xs leading-relaxed">{c.handover?.reasonText ?? marker?.text.replace(/^Handover · /, '')}</span>
                {c.handover && <span className="mt-0.5 block text-[11px] text-muted">Package {Math.round(c.handover.completeness * 100)}% complete · {c.handover.version}</span>}
              </Fact>
            )}
            <Fact label="Started">
              {clock24(c.startedAt)} · {formatSpan(now - c.startedAt)} ago
            </Fact>
            {LIVE ? (
              <Fact label="Conversation">
                <span className="font-mono text-xs">{c.id}</span>
                <span className="block text-[11px] text-muted">{channelMeta[c.channel].label}</span>
              </Fact>
            ) : (
              <Fact label="Work item">
                <span className="font-mono text-xs">{c.workItemId}</span>
                <span className="block text-[11px] text-muted">
                  Priority {c.priority} · cost {c.concurrencyCost} · {channelMeta[c.channel].label}
                </span>
              </Fact>
            )}
            {c.compliance.length > 0 && (
              <Fact label="Compliance">
                <span className="flex flex-wrap gap-1">
                  {c.compliance.map((x) => (
                    <ComplianceChip key={x} label={x} />
                  ))}
                </span>
              </Fact>
            )}
            <Fact label="Customer mood">{!c.sentiment.length ? <span className="text-faint">Not scored</span> : sentimentLast <= -0.4 ? 'Frustrated — consider stepping in' : sentimentLast < 0 ? 'Slightly negative' : 'Calm'}</Fact>
          </dl>
        </aside>
      </div>
      {c.mode === 'ai' && <PullBackDialog conv={c} open={dialog === 'pull'} onOpenChange={(o) => setDialog(o ? 'pull' : null)} />}
      <ReassignDialog conv={c} agents={agents} open={dialog === 'reassign'} onOpenChange={(o) => setDialog(o ? 'reassign' : null)} />
      <FlagQaDialog conv={c} open={dialog === 'qa'} onOpenChange={(o) => setDialog(o ? 'qa' : null)} />
    </Card>
  );
}

/** Live mode: an action with no backend yet, shown disabled with the reason on hover. */
function Unavailable({ children }: { children: React.ReactNode }) {
  return (
    <Tooltip content="Not available in this deployment yet">
      <span tabIndex={0} className="inline-flex rounded-md focus-visible:outline-2 focus-visible:outline-focus">
        {children}
      </span>
    </Tooltip>
  );
}

const modeRank = { waiting: 0, ai: 1, human: 2 } as const;

export function LivePage() {
  const seed = useSeed('live', liveConversations.length);
  const now = useNow();
  const navigate = useNavigate();
  const { id } = useSearch({ from: '/live' });
  const { conversations, agents } = useScoped();
  const [mode, setMode] = useState<ModeFilter>('all');
  const [q, setQ] = useState('');

  const counts = useMemo(() => {
    const c = { all: conversations.length, ai: 0, human: 0, waiting: 0 };
    conversations.forEach((x) => c[x.mode]++);
    return c;
  }, [conversations]);
  const list = conversations
    .filter((c) => mode === 'all' || c.mode === mode)
    .filter((c) => !q || `${c.customerName} ${c.queue} ${c.agentName ?? ''}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => modeRank[a.mode] - modeRank[b.mode] || (a.mode === 'waiting' ? (a.waitingSince ?? 0) - (b.waitingSince ?? 0) : (b.messages.at(-1)?.at ?? 0) - (a.messages.at(-1)?.at ?? 0)));
  const selected = conversations.find((c) => c.id === id) ?? null;

  useEffect(() => {
    if (!id && list[0] && !seed.isPending) navigate({ to: '/live', search: { id: list[0].id }, replace: true });
  }, [id, list, navigate, seed.isPending]);

  return (
    <div className="flex h-full flex-col p-6">
      <div className="flex flex-wrap items-end justify-between gap-3 pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-fg">Live conversations</h1>
          <p className="mt-1 text-sm text-muted">Every active conversation, including AI-led ones. Open one to watch it live and step in if needed.</p>
        </div>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[22rem_minmax(0,1fr)] gap-4">
        <Card className="flex min-h-0 flex-col overflow-hidden">
          <div className="space-y-2 border-b border-border p-3">
            <Segmented
              label="Filter conversations"
              size="xs"
              value={mode}
              onChange={setMode}
              className="flex w-full [&>button]:flex-1"
              options={[
                { value: 'all', label: `All ${counts.all}` },
                { value: 'ai', label: `AI-led ${counts.ai}` },
                { value: 'human', label: `Human ${counts.human}` },
                { value: 'waiting', label: `Waiting ${counts.waiting}` },
              ]}
            />
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" aria-hidden />
              <Input aria-label="Search conversations" placeholder="Customer, queue or agent" value={q} onChange={(e) => setQ(e.target.value)} className="h-7 pl-8 text-xs" />
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {seed.isPending ? (
              <div className="space-y-3 p-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-16" />
                ))}
              </div>
            ) : list.length ? (
              list.map((c) => <ListItem key={c.id} c={c} active={c.id === selected?.id} now={now} />)
            ) : (
              <Empty icon={<MessagesSquare />} title="No conversations match" />
            )}
          </div>
        </Card>
        {seed.isPending ? (
          <Skeleton className="h-full rounded-card" />
        ) : selected ? (
          <Detail key={selected.id} c={selected} agents={agents} now={now} />
        ) : (
          <Card className="flex items-center justify-center">
            <Empty icon={<MessagesSquare />} title="Select a conversation to monitor">
              {id ? 'That conversation has ended or is outside the organisation filter.' : 'Choose one from the list.'}
            </Empty>
          </Card>
        )}
      </div>
    </div>
  );
}
