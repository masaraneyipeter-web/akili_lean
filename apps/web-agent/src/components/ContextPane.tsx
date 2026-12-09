import { api, LIVE } from '@akili/client';
import { useShallow } from 'zustand/react/shallow';
import { articles, customerById, langByCode, simFetch, tierEffectiveText, timelineFor, type Conversation, type Customer } from '@akili/testing';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  AiBadge,
  Badge,
  Button,
  ChannelIcon,
  Input,
  Kbd,
  PriorityBadge,
  SectionLabel,
  SentimentTrend,
  Skeleton,
  SlaTimer,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TicketStatusBadge,
  TierPill,
  Tooltip,
  cn,
  dateTime,
  formatSpan,
  num,
  pct,
  tierLabel,
  timeAgo,
  useNow,
} from '@akili/ui';
import {
  ArrowLeft,
  BookOpen,
  Eye,
  EyeOff,
  FileText,
  History,
  Lightbulb,
  Lock,
  RefreshCw,
  Search,
  Sparkles,
  Ticket,
  TriangleAlert,
  UserRound,
} from 'lucide-react';
import { useState } from 'react';
import { useDesk } from '../store';
import { useUi } from '../ui-store';

const insert = (text: string) => document.dispatchEvent(new CustomEvent('akili:insert', { detail: text }));

export function ContextPane({ conv }: { conv: Conversation | undefined }) {
  const tab = useUi((s) => s.contextTab);
  const setTab = useUi((s) => s.setContextTab);
  if (!conv) return <aside className="w-[340px] shrink-0 border-l border-border bg-surface" aria-label="Context" />;
  const cust = customerById(conv.customerId);
  const value = tab === 'handover' ? 'customer' : tab;
  return (
    <aside className="flex w-[340px] shrink-0 flex-col border-l border-border bg-surface" aria-label="Customer context and assist">
      <Tabs value={value} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col">
        <TabsList className="shrink-0 justify-between px-1.5 [&>button]:px-1.5 [&>button]:text-xs">
          <TabsTrigger value="customer">
            <UserRound /> 360
          </TabsTrigger>
          <TabsTrigger value="timeline">
            <History /> Timeline
          </TabsTrigger>
          <TabsTrigger value="tickets">
            <Ticket /> Tickets
          </TabsTrigger>
          <TabsTrigger value="knowledge">
            <BookOpen /> KB
          </TabsTrigger>
          <TabsTrigger value="assist">
            <Sparkles /> Assist
          </TabsTrigger>
        </TabsList>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <TabsContent value="customer" className="p-3">
            <Customer360 c={cust} conv={conv} />
          </TabsContent>
          <TabsContent value="timeline" className="p-3">
            <Timeline customerId={cust.id} />
          </TabsContent>
          <TabsContent value="tickets" className="p-3">
            <CustomerTickets customerId={cust.id} />
          </TabsContent>
          <TabsContent value="knowledge" className="p-3">
            <Knowledge />
          </TabsContent>
          <TabsContent value="assist" className="p-3">
            <Assist conv={conv} />
          </TabsContent>
        </div>
      </Tabs>
    </aside>
  );
}

/* ---------------------------------------------------------------- 360 */
function Customer360({ c, conv }: { c: Customer; conv: Conversation }) {
  const lang = langByCode(c.language);
  const tier = tierEffectiveText(lang);
  const revealedValues = useDesk((s) => s.revealedValues);
  return (
    <div className="space-y-4">
      <div>
        <SectionLabel className="mb-1.5">Identity</SectionLabel>
        <dl className="grid grid-cols-[96px_1fr] gap-y-1 text-xs">
          <Dt>Segment</Dt>
          <Dd>
            {c.segment} · {c.tenureMonths} months · LTV {c.ltvBand}
          </Dd>
          <Dt>Language</Dt>
          <Dd className="flex items-center gap-1.5">
            {lang.name}
            {c.dialect && <span className="text-muted">· {c.dialect}</span>}
            <Tooltip content={`Text tier ${tier} — ${tierLabel[tier]}`}>
              <span>
                <TierPill tier={tier} />
              </span>
            </Tooltip>
          </Dd>
          <Dt>Location</Dt>
          <Dd>{c.city || c.country ? `${c.city}${c.city && c.country ? ', ' : ''}${c.country}` : '—'}</Dd>
          <Dt>Identity match</Dt>
          <Dd>
            {pct(c.matchConfidence)} · <span className="text-muted">{c.matchBasis}</span>
          </Dd>
        </dl>
      </div>

      <div>
        <SectionLabel className="mb-1.5 flex items-center justify-between">
          Contact points
          <span className="font-normal normal-case tracking-normal text-faint">masked by the server</span>
        </SectionLabel>
        <div className="space-y-1">
          {LIVE ? (
            <>
              {c.maskedPhone !== '—' && <Masked fieldKey={`${c.id}:phone`} label="Phone" value={c.maskedPhone} revealed={revealedValues[`${c.id}:phone`] ?? c.maskedPhone} />}
              {c.maskedEmail !== '—' && <Masked fieldKey={`${c.id}:email`} label="Email" value={c.maskedEmail} revealed={revealedValues[`${c.id}:email`] ?? c.maskedEmail} />}
              {c.maskedPhone === '—' && c.maskedEmail === '—' && <p className="text-xs text-muted">No contact details on file yet.</p>}
            </>
          ) : (
          <>
          <Masked fieldKey={`${c.id}:phone`} label="Phone" value={c.maskedPhone} revealed={unmask(c.maskedPhone, c.id)} />
          <Masked fieldKey={`${c.id}:email`} label="Email" value={c.maskedEmail} revealed={`${c.name.split(' ')[0].toLowerCase()}.${c.name.split(' ')[1].toLowerCase()}@mail.com`} />
          <Masked fieldKey={`${c.id}:id`} label="National ID" value={c.maskedId} revealed={c.maskedId.replace('••••', '22198')} />
          <div className="flex items-center justify-between rounded-md border border-border px-2.5 py-1.5 text-xs">
            <span className="text-muted">Card</span>
            <span className="flex items-center gap-1.5 font-mono text-fg">
              •••• {cardLast4(c.id)}
              <Tooltip content="Full card numbers are never sent to the desktop, for any role.">
                <Lock className="size-3 text-faint" aria-label="Never revealable" />
              </Tooltip>
            </span>
          </div>
          </>
          )}
        </div>
      </div>

      {LIVE ? (
        <p className="rounded-md border border-dashed border-border px-2.5 py-2 text-xs text-muted">No business systems are connected for this organisation yet.</p>
      ) : (
        <FederatedPanel conv={conv} />
      )}

      <div>
        <SectionLabel className="mb-1.5">Consent & contactability</SectionLabel>
        <div className="flex flex-wrap gap-1">
          <Badge tone={c.consent.whatsapp ? 'good' : 'neutral'}>WhatsApp {c.consent.whatsapp ? 'opted in' : 'not consented'}</Badge>
          <Badge tone={c.consent.marketing ? 'good' : 'neutral'}>Marketing {c.consent.marketing ? 'yes' : 'no'}</Badge>
          <Badge tone="outline">Recording consent {c.consent.recording ? 'yes' : 'no'}</Badge>
        </div>
        <p className="mt-1 text-[11px] text-faint">Updated {timeAgo(c.consent.updatedAt)} · quiet hours 21:00–07:00 local</p>
      </div>

      {c.tags.length > 0 && (
        <div>
          <SectionLabel className="mb-1.5">Tags</SectionLabel>
          <div className="flex flex-wrap gap-1">
            {c.tags.map((t) => (
              <Badge key={t}>{t}</Badge>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Dt({ children }: { children: React.ReactNode }) {
  return <dt className="text-muted">{children}</dt>;
}
function Dd({ children, className }: { children: React.ReactNode; className?: string }) {
  return <dd className={cn('text-fg', className)}>{children}</dd>;
}

function Masked({ fieldKey, label, value, revealed }: { fieldKey: string; label: string; value: string; revealed: string }) {
  const now = useNow();
  const until = useDesk((s) => s.revealed[fieldKey]);
  const open = useUi((s) => s.open);
  const shown = until && until > now;
  return (
    <div className="flex items-center justify-between gap-2 rounded-md border border-border px-2.5 py-1.5 text-xs">
      <span className="text-muted">{label}</span>
      <span className="flex items-center gap-1.5">
        <span className={cn('font-mono', shown ? 'rounded bg-warn-soft px-1 text-warn' : 'text-fg')}>{shown ? revealed : value}</span>
        {shown ? (
          <span className="inline-flex items-center gap-1 tabular text-[10px] text-warn" aria-label={`Visible for ${Math.ceil((until - now) / 1000)} more seconds`}>
            <EyeOff className="size-3" />
            {Math.ceil((until - now) / 1000)}s
          </span>
        ) : (
          <Tooltip content="Reveal — needs a reason and step-up; audited; expires after 60 s">
            <button className="cursor-pointer rounded p-0.5 text-faint hover:bg-surface-2 hover:text-fg" aria-label={`Reveal ${label}`} onClick={() => open('stepup', `reveal:${fieldKey}:${label}`)}>
              <Eye className="size-3.5" />
            </button>
          </Tooltip>
        )}
      </span>
    </div>
  );
}

/** Federated read via svc-integration — per-panel skeleton, timeout, age stamp. */
function FederatedPanel({ conv }: { conv: Conversation }) {
  const now = useNow();
  const q = useQuery({
    queryKey: ['federated', conv.customerId],
    queryFn: () => simFetch({ fetchedAt: Date.now(), slice: conv.handover?.slice ?? [{ label: 'Open orders', value: '2 · last BB-20931' }, { label: 'Account status', value: 'Active · no holds' }] }, 700),
  });
  return (
    <div>
      <SectionLabel className="mb-1.5 flex items-center justify-between">
        {conv.organizationId === 'org_nyota' ? 'Wallet · Nyota core' : conv.organizationId === 'org_mlima' ? 'Policy admin' : 'Orders · Baobab OMS'}
        <button className="inline-flex cursor-pointer items-center gap-1 font-normal normal-case tracking-normal text-faint hover:text-fg" onClick={() => q.refetch()} aria-label="Refresh">
          <RefreshCw className={cn('size-3', q.isFetching && 'animate-spin')} />
          {q.data ? `as of ${formatSpan(now - q.data.fetchedAt)} ago` : 'loading'}
        </button>
      </SectionLabel>
      {q.isLoading ? (
        <div className="space-y-1.5">
          <Skeleton className="h-7" />
          <Skeleton className="h-7" />
          <Skeleton className="h-7 w-2/3" />
        </div>
      ) : (
        <div className="space-y-1">
          {q.data!.slice.map((s) => (
            <div key={s.label} className={cn('flex items-start justify-between gap-3 rounded-md px-2.5 py-1.5 text-xs', s.warn ? 'border border-serious/30 bg-serious-soft' : 'bg-surface-2')}>
              <span className="shrink-0 text-muted">{s.label}</span>
              <span className={cn('text-right font-medium', s.warn ? 'text-serious' : 'text-fg')}>{s.value}</span>
            </div>
          ))}
          {conv.organizationId === 'org_nyota' && (
            <div className="flex items-center justify-between rounded-md border border-dashed border-border px-2.5 py-1.5 text-xs text-muted">
              <span className="inline-flex items-center gap-1">
                <TriangleAlert className="size-3 text-warn" /> Card processor read timed out (3 s)
              </span>
              <button className="cursor-pointer font-medium text-primary hover:underline">Retry</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ Timeline */
function Timeline({ customerId }: { customerId: string }) {
  const q = useQuery({ queryKey: ['timeline', customerId], queryFn: () => simFetch(timelineFor(customerId), 450) });
  if (q.isLoading) return <ListSkeleton />;
  return (
    <ol className="relative space-y-3 border-l border-border pl-4">
      {q.data!.map((e) => (
        <li key={e.id} className="relative">
          <span className="absolute -left-[21px] top-0.5 rounded-full bg-surface p-0.5">
            <ChannelIcon channel={e.channel} />
          </span>
          <div className="text-[13px] font-medium text-fg">{e.title}</div>
          <div className="mt-0.5 text-xs text-muted">
            {e.outcome} · {e.handledBy.includes('AI') ? <AiBadge label={e.handledBy} /> : e.handledBy}
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-faint">
            {dateTime(e.at)}
            {e.sentiment !== undefined && <SentimentTrend series={[e.sentiment, e.sentiment]} width={24} height={12} />}
          </div>
        </li>
      ))}
    </ol>
  );
}

/* ------------------------------------------------------------- Tickets */
function CustomerTickets({ customerId }: { customerId: string }) {
  const tickets = useDesk(useShallow((s) => s.tickets.filter((t) => t.customerId === customerId)));
  if (!tickets.length) return <p className="text-xs text-muted">No tickets for this customer.</p>;
  return (
    <ul className="space-y-2">
      {tickets.map((t) => {
        const clock = t.clocks.find((c) => !c.stoppedAt) ?? t.clocks[t.clocks.length - 1];
        return (
          <li key={t.id}>
            <Link to="/tickets/$ticketId" params={{ ticketId: t.id }} className="block rounded-lg border border-border p-2.5 hover:border-border-strong hover:bg-surface-2">
              <div className="flex items-center gap-1.5 text-[11px] text-muted">
                #{t.number} · {t.category}
                <span className="ml-auto">
                  <PriorityBadge priority={t.priority} />
                </span>
              </div>
              <div className="mt-0.5 text-[13px] font-medium text-fg">{t.subject}</div>
              <div className="mt-1.5 flex items-center gap-1.5">
                <TicketStatusBadge status={t.status} />
                {clock && <SlaTimer clock={clock} showKind />}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/* ----------------------------------------------------------- Knowledge */
function Knowledge() {
  const query = useUi((s) => s.kbQuery);
  const setQuery = (q: string) => useUi.setState({ kbQuery: q });
  const [openId, setOpenId] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ['kb', query],
    queryFn: async () => {
      const words = query.toLowerCase().split(/\s+/).filter(Boolean);
      if (LIVE && words.length) {
        // Live: the platform's full-text search ranks; the loaded list supplies the display record.
        const r = await api<{ items: { id: string }[] }>('GET', `/v1/kb/search?q=${encodeURIComponent(query)}`);
        return r.items.map((h) => articles.find((a) => a.id === h.id)).filter((a): a is (typeof articles)[number] => !!a);
      }
      const res = articles
        .filter((a) => a.status === 'published')
        .map((a) => ({ a, score: words.reduce((s, w) => s + (a.title.toLowerCase().includes(w) ? 3 : 0) + (a.excerpt.toLowerCase().includes(w) ? 1 : 0), 0) }))
        .filter((r) => !words.length || r.score > 0)
        .sort((x, y) => y.score - x.score)
        .map((r) => r.a);
      return simFetch(res, 250);
    },
  });
  const article = articles.find((a) => a.id === openId);
  if (article) {
    return (
      <div>
        <button className="mb-2 inline-flex cursor-pointer items-center gap-1 text-xs text-muted hover:text-fg" onClick={() => setOpenId(null)}>
          <ArrowLeft className="size-3.5" /> Results
        </button>
        <h3 className="text-sm font-semibold text-fg">{article.title}</h3>
        <p className="mt-0.5 text-[11px] text-faint">
          {article.kb} · v{article.version} · updated {timeAgo(article.updatedAt)} · {pct(article.helpful)} helpful
        </p>
        <div className="mt-3 space-y-3">
          {article.body.map((s) => (
            <div key={s.heading}>
              <div className="text-xs font-semibold text-fg">{s.heading}</div>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">{s.text}</p>
              <Button size="xs" variant="ghost" className="mt-1 -ml-2" onClick={() => insert(`${s.text} (${article.title} ${s.heading.split(' ')[0]})`)}>
                <FileText /> Insert with citation
              </Button>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
        <Input id="kb-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search knowledge…" className="pl-8" aria-label="Search knowledge" />
      </div>
      <p className="mt-1 text-[11px] text-faint">
        Hybrid search across this organisation’s knowledge bases · <Kbd>Ctrl</Kbd>
        <Kbd>⇧</Kbd>
        <Kbd>K</Kbd>
      </p>
      {q.isLoading ? (
        <div className="mt-3">
          <ListSkeleton />
        </div>
      ) : (
        <ul className="mt-3 space-y-2">
          {q.data!.map((a) => (
            <li key={a.id}>
              <button onClick={() => setOpenId(a.id)} className="w-full cursor-pointer rounded-lg border border-border p-2.5 text-left hover:border-border-strong hover:bg-surface-2">
                <div className="text-[13px] font-medium text-fg">{a.title}</div>
                <div className="mt-0.5 line-clamp-2 text-xs text-muted">{a.excerpt}</div>
                <div className="mt-1 text-[11px] text-faint">
                  {a.kb} · v{a.version} · {num(a.views)} views
                </div>
              </button>
            </li>
          ))}
          {q.data!.length === 0 && <p className="text-xs text-muted">No articles match. Try fewer words.</p>}
        </ul>
      )}
    </div>
  );
}

/* --------------------------------------------------------------- Assist */
function Assist({ conv }: { conv: Conversation }) {
  const degradation = useDesk((s) => s.degradation);
  const searchKb = useUi((s) => s.searchKb);
  const suggestions = conv.handover
    ? [
        { text: conv.id.includes('fatima') ? 'I’ve raised a trace with the partner bank. I’ll update you by {{callback_time}} — you don’t need to contact us again.' : 'I can add a provisional credit of ₦12,500 to your wallet today while we investigate with the merchant. It usually takes up to 10 business days.', basis: conv.handover.nextAction.basis, conf: conv.handover.nextAction.confidence },
        { text: 'Your card is still frozen, so no new payments can go through. You can unfreeze it any time from Settings › Cards.', basis: 'Freezing and unfreezing your card §2', conf: 0.77 },
      ]
    : [{ text: 'I’ve contacted the courier about order BB-20931. I’ll message you here as soon as I have a delivery time.', basis: 'Tracking a delayed delivery §1', conf: 0.71 }];

  return (
    <div className="space-y-4">
      {degradation >= 2 ? (
        <div className="rounded-lg border border-warn/30 bg-warn-soft p-3 text-xs text-warn">
          Proactive suggestions are paused while the connection is degraded (L{degradation}). You can still search knowledge.
        </div>
      ) : (
        <div>
          <SectionLabel className="mb-1.5 flex items-center gap-1">
            <Lightbulb className="size-3" /> Suggested replies
          </SectionLabel>
          <p className="mb-2 text-[11px] text-faint">Suggestions are inserted as editable text — never sent automatically.</p>
          <ul className="space-y-2">
            {suggestions.map((s, i) => (
              <li key={i} className="rounded-lg border border-ai-border bg-ai-soft/50 p-2.5">
                <p className="text-xs leading-relaxed text-fg">{s.text}</p>
                <div className="mt-1.5 flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-[11px] text-muted">
                    {s.basis} · {s.conf.toFixed(2)}
                  </span>
                  <Button size="xs" variant="ai" onClick={() => insert(s.text)}>
                    Insert
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <SectionLabel className="mb-1.5">Relevant knowledge</SectionLabel>
        <ul className="space-y-1">
          {(conv.handover?.knowledgeOffered ?? [{ title: 'Tracking a delayed delivery', version: 6, alreadyTried: false }]).map((k) => (
            <li key={k.title}>
              <button className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-surface-2" onClick={() => searchKb(k.title)}>
                <BookOpen className="size-3.5 text-muted" />
                <span className="flex-1 text-fg">{k.title}</span>
                {k.alreadyTried && <Badge tone="warn">tried</Badge>}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="rounded-lg border border-border p-2.5 text-xs text-muted">
        <span className="font-medium text-fg">Coaching:</span> acknowledge the wait before giving the update — sentiment is {conv.sentiment[conv.sentiment.length - 1] < -0.3 ? 'falling' : 'steady'}.
      </div>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="space-y-1.5">
          <Skeleton className="h-3.5 w-3/4" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

/** Demo-only: a stable stand-in for what the server would return on reveal. */
function seed(id: string) {
  return [...id].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 100_000, 7);
}
function unmask(masked: string, id: string) {
  let n = seed(id);
  return masked.replace(/•••/g, () => {
    n = (n * 17 + 311) % 1000;
    return String(n).padStart(3, '7');
  });
}
function cardLast4(id: string) {
  return id === 'cus_amina' ? '4417' : String(1000 + ((seed(id) * 37) % 9000));
}
