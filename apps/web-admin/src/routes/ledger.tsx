import type { Classification, DisputeState, LedgerLine, VerificationBasis } from '@akili/testing';
import { basisLabel, ledgerLines, ledgerPeriod, tenantProfile } from '@akili/testing';
import { Badge, Button, Card, CardBody, CardHeader, ChannelIcon, ColumnChart, Dialog, DialogContent, Input, Label, Select, StatTile, Table, Td, Th, TierPill, Tooltip, Tr, cn, dateTime, toast } from '@akili/ui';
import { BadgeCheck, ChevronLeft, ChevronRight, Download, FileSpreadsheet, Flag, Handshake, Lock, Search, ShieldCheck, Sparkles } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { CopyButton, KV, Mono, OrgTag, downloadCsv, orgName, usd } from '../components/bits';
import { Page, PageSkeleton, useFixture } from '../components/page';
import { LIVE } from '../lib/live';
import { useAdmin, useScope } from '../store';

const clsMeta: Record<Classification, { label: string; tone: 'good' | 'info' | 'neutral'; Icon: typeof BadgeCheck; free: boolean }> = {
  verified: { label: 'Verified', tone: 'good', Icon: BadgeCheck, free: false },
  contained: { label: 'Contained', tone: 'info', Icon: Sparkles, free: true },
  assisted: { label: 'Assisted', tone: 'neutral', Icon: Handshake, free: true },
};
const disputeTone: Record<DisputeState, 'neutral' | 'warn' | 'good' | 'critical' | 'info'> = { none: 'neutral', challenged: 'warn', upheld: 'info', credited: 'good', vetoed: 'critical' };

const PAGE = 25;

export function LedgerPage() {
  const fixture = useFixture('ledger', ledgerLines, 450);
  const live = useAdmin((s) => s.ledger);
  const q = { data: live ?? fixture.data };
  return (
    <Page
      title="Resolution Ledger"
      description={
        LIVE
          ? 'The ledger is the invoice. Every AI resolution this month, its classification and the evidence for it. Contained and assisted are always free; only verified resolutions are billed.'
          : 'The ledger is the invoice. Every AI resolution, its classification and the evidence for it — contained and assisted are always free; only verified resolutions are billed, at $0.15 digital.'
      }
      actions={q.data ? <ExportButton lines={q.data} /> : undefined}
    >
      {q.data ? <Ledger lines={q.data} /> : <PageSkeleton />}
    </Page>
  );
}

function ExportButton({ lines }: { lines: LedgerLine[] }) {
  const log = useAdmin((s) => s.log);
  return (
    <>
      <Tooltip content="Parquet export is rolling out (feature flag ledger.parquet_export at 10%)">
        <span tabIndex={0}>
          <Button size="sm" disabled>
            <FileSpreadsheet />
            Parquet
          </Button>
        </span>
      </Tooltip>
      <Button
        size="sm"
        variant="primary"
        onClick={() => {
          downloadCsv('akili-resolution-ledger.csv', [
            ['resolution_id', 'claimed_at', 'organization', 'channel', 'language_bcp47', 'language_tier_effective', 'classification', 'verification_basis', 'verifier_version', 'ai_agent', 'ai_agent_version', 'prompt_version', 'model', 'tokens_in', 'tokens_out', 'tokens_cached', 'our_cost_usd', 'rate_applied_usd', 'tier_band', 'price_book_version', 'conversation_id', 'ticket_id', 'dispute_state', 'finalised'],
            ...lines.map((l) => [l.id, new Date(l.at).toISOString(), orgName(l.organizationId), l.channel, l.language, l.tier, l.classification, l.basis ?? '', l.verifierVersion, l.aiAgent, l.aiAgentVersion, l.promptVersion, l.model, l.tokensIn, l.tokensOut, l.tokensCached, l.ourCostUsd.toFixed(4), l.rateUsd.toFixed(2), l.tierBand, l.priceBook, l.conversationId, l.ticketId ?? '', l.dispute, l.finalised ? 'yes' : 'no']),
          ]);
          log({ action: 'ledger.exported', objectType: 'Ledger', objectId: 'ledger', objectName: `${lines.length.toLocaleString()} lines (CSV)`, changes: [] });
          toast('Ledger exported', { body: `${lines.length.toLocaleString()} lines · CSV · export is unmetered`, tone: 'good' });
        }}
      >
        <Download />
        Export CSV
      </Button>
    </>
  );
}

function Ledger({ lines: all }: { lines: LedgerLine[] }) {
  const { orgScope } = useScope();
  const disputes = useAdmin((s) => s.disputes);
  const setDispute = useAdmin((s) => s.setDispute);
  const summary = useAdmin((s) => s.ledgerSummary);
  const [reason, setReason] = useState('');
  const [channel, setChannel] = useState('all');
  const [cls, setCls] = useState('all');
  const [basis, setBasis] = useState('all');
  const [disp, setDisp] = useState('all');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<LedgerLine | null>(null);

  const lines = useMemo(() => all.map((l) => (disputes[l.id] ? { ...l, dispute: disputes[l.id] } : l)).filter((l) => orgScope === 'all' || l.organizationId === orgScope), [all, disputes, orgScope]);
  const stats = useMemo(() => {
    const v = lines.filter((l) => l.classification === 'verified');
    const gross = v.reduce((a, l) => a + l.rateUsd, 0);
    const included = orgScope === 'all' ? Math.min(v.length, tenantProfile.verifiedIncluded) * 0.15 : 0;
    const days: number[] = Array(30).fill(0);
    const labels: string[] = [];
    for (let i = 0; i < 30; i++) labels.push(new Date(ledgerPeriod.start + (i + 0.5) * 86_400_000).toLocaleDateString('en-GB', { day: 'numeric' }));
    v.forEach((l) => {
      const d = Math.min(29, Math.floor((l.at - ledgerPeriod.start) / 86_400_000));
      if (d >= 0) days[d]++;
    });
    return {
      verified: v.length,
      contained: lines.filter((l) => l.classification === 'contained').length,
      assisted: lines.filter((l) => l.classification === 'assisted').length,
      gross,
      included,
      net: gross - included,
      avgCost: v.reduce((a, l) => a + l.ourCostUsd, 0) / Math.max(1, v.length),
      challenged: lines.filter((l) => l.dispute !== 'none').length,
      days,
      labels,
    };
  }, [lines, orgScope]);

  const rows = lines.filter(
    (l) =>
      (channel === 'all' || l.channel === channel) &&
      (cls === 'all' || l.classification === cls) &&
      (basis === 'all' || l.basis === basis) &&
      (disp === 'all' || (disp === 'any' ? l.dispute !== 'none' : l.dispute === disp)) &&
      (!q || `${l.id} ${l.conversationId} ${l.ticketId ?? ''} ${l.intent}`.toLowerCase().includes(q.toLowerCase())),
  );
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const pg = Math.min(page, pages - 1);
  const shown = rows.slice(pg * PAGE, pg * PAGE + PAGE);
  const current = open ? all.find((l) => l.id === open.id) ?? open : null;
  const openLine = current ? (disputes[current.id] ? { ...current, dispute: disputes[current.id] } : current) : null;

  return (
    <>
      {summary && orgScope === 'all' ? (
        <div className="mb-4 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <StatTile label="Verified · billable" value={summary.verified.toLocaleString()} hint={`${summary.freeAllowanceUsed.toLocaleString()} of ${summary.freeAllowance.toLocaleString()} free this month`} />
          <StatTile label="Contained · free" value={summary.contained.toLocaleString()} hint="AI-only, verification inconclusive" />
          <StatTile label="Assisted · free" value={summary.assisted.toLocaleString()} hint="AI gathered context, human resolved" />
          <StatTile label="Amount this month" value={usd(summary.finalisedUsd + summary.provisionalUsd)} hint={`${usd(summary.finalisedUsd)} final · ${usd(summary.provisionalUsd)} provisional${summary.suspendedUsd ? ` · ${usd(summary.suspendedUsd)} suspended` : ''}`} />
          <StatTile label="Our cost per verified" value={summary.verified ? usd(summary.ourCostUsd / summary.verified, 3) : '—'} hint={`${usd(summary.ourCostUsd, 2)} model cost this month`} />
        </div>
      ) : (
      <div className="mb-4 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
        <StatTile label="Verified · billable" value={stats.verified.toLocaleString()} hint={`${usd(stats.gross)} at $0.15 · band 0–5,000`} />
        <StatTile label="Contained · free" value={stats.contained.toLocaleString()} hint="AI-only, verification inconclusive" />
        <StatTile label="Assisted · free" value={stats.assisted.toLocaleString()} hint="AI gathered context, human resolved" />
        <StatTile label="Amount this period" value={usd(stats.net)} hint={orgScope === 'all' ? `after ${tenantProfile.verifiedIncluded} included (−${usd(stats.included)})` : 'gross · allowance applied tenant-wide'} />
        <StatTile label="Our cost per verified" value={usd(stats.avgCost, 3)} hint="Shown on every line" status="good" />
      </div>
      )}
      <div className="mb-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <CardHeader title="Verified resolutions per day" description={`${new Date(ledgerPeriod.start).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} – ${new Date(ledgerPeriod.end).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} · ${ledgerPeriod.label.toLowerCase()}`} />
          <CardBody>
            <ColumnChart labels={stats.labels} values={stats.days} height={170} valueLabel="Verified resolutions" color="var(--series-1)" />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={summary ? 'This month' : 'Reconciliation'} description={summary ? 'Totals computed from the ledger rows' : 'Daily job against the operational source of truth'} />
          <CardBody className="space-y-2">
            {!summary && (
              <div className="flex items-center gap-2 rounded-md bg-good-soft px-3 py-2 text-[13px] font-medium text-good">
                <ShieldCheck className="size-4" aria-hidden />
                Variance 0 · reconciled today 03:00
              </div>
            )}
            <dl className="divide-y divide-border">
              <KV k="Claims this period">{lines.length.toLocaleString()}</KV>
              <KV k="Disputes raised">{stats.challenged}</KV>
              <KV k="Price book">{summary ? summary.priceBook : 'pb-2026.10'} · stamped per line</KV>
              <KV k="Verifier">{summary ? lines[0]?.verifierVersion ?? '—' : 'verifier@5 · suite@7'}</KV>
              {summary && (
                <KV k="Vetoes this month">
                  {summary.vetoesUsed} of {summary.vetoesAllowed}
                </KV>
              )}
            </dl>
            <p className="flex items-start gap-1.5 text-[11px] text-faint">
              <Lock className="mt-px size-3 shrink-0" aria-hidden />
              No retroactive re-rating: the rate on a line is fixed when the resolution is claimed.
            </p>
          </CardBody>
        </Card>
      </div>
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" aria-hidden />
            <Input aria-label="Search ledger" placeholder="Resolution, conversation, intent…" value={q} onChange={(e) => (setQ(e.target.value), setPage(0))} className="pl-8" />
          </div>
          <Select aria-label="Classification" value={cls} onChange={(e) => (setCls(e.target.value), setPage(0))} className="w-40">
            <option value="all">All classifications</option>
            <option value="verified">Verified</option>
            <option value="contained">Contained</option>
            <option value="assisted">Assisted</option>
          </Select>
          <Select aria-label="Channel" value={channel} onChange={(e) => (setChannel(e.target.value), setPage(0))} className="w-36">
            <option value="all">All channels</option>
            <option value="web_chat">Web chat</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="email">Email</option>
          </Select>
          <Select aria-label="Verification basis" value={basis} onChange={(e) => (setBasis(e.target.value), setPage(0))} className="w-56">
            <option value="all">Any verification basis</option>
            {Object.entries(basisLabel).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
          <Select aria-label="Dispute state" value={disp} onChange={(e) => (setDisp(e.target.value), setPage(0))} className="w-40">
            <option value="all">Any dispute state</option>
            <option value="any">Any dispute</option>
            <option value="challenged">Challenged</option>
            <option value="upheld">Upheld</option>
            <option value="credited">Credited</option>
            <option value="vetoed">Vetoed</option>
          </Select>
          <span className="ml-auto text-xs text-muted">{rows.length.toLocaleString()} lines</span>
        </div>
        <Table>
          <thead>
            <tr>
              <Th>Resolution</Th>
              <Th>Claimed</Th>
              <Th>Organisation</Th>
              <Th>Channel · language</Th>
              <Th>Intent</Th>
              <Th>Classification</Th>
              <Th>Basis</Th>
              <Th className="text-right">Rate</Th>
              <Th className="text-right">Our cost</Th>
              <Th>Dispute</Th>
            </tr>
          </thead>
          <tbody>
            {shown.map((l) => {
              const m = clsMeta[l.classification];
              return (
                <Tr key={l.id} className="cursor-pointer" onClick={() => setOpen(l)}>
                  <Td>
                    <button className="cursor-pointer font-mono text-[12px] font-medium text-fg hover:underline" onClick={() => setOpen(l)}>
                      {l.id}
                    </button>
                  </Td>
                  <Td className="whitespace-nowrap text-xs text-muted">{dateTime(l.at)}</Td>
                  <Td>
                    <OrgTag id={l.organizationId} short />
                  </Td>
                  <Td>
                    <span className="inline-flex items-center gap-1.5 text-xs">
                      <ChannelIcon channel={l.channel} />
                      <span className="font-mono text-[11px] text-fg">{l.language}</span>
                      <TierPill tier={l.tier} />
                    </span>
                  </Td>
                  <Td className="text-xs text-fg">{l.intent}</Td>
                  <Td>
                    <Badge tone={m.tone}>
                      <m.Icon aria-hidden />
                      {m.label}
                    </Badge>
                  </Td>
                  <Td className="text-xs text-muted">{l.basis ? basisLabel[l.basis] : '—'}</Td>
                  <Td className={cn('text-right text-[13px] tabular', l.rateUsd ? 'font-medium text-fg' : 'text-faint')}>{l.rateUsd ? usd(l.rateUsd) : 'Free'}</Td>
                  <Td className="text-right text-xs tabular text-muted">{usd(l.ourCostUsd, 4)}</Td>
                  <Td>{l.dispute !== 'none' ? <Badge tone={disputeTone[l.dispute]}>{l.dispute}</Badge> : <span className="text-xs text-faint">—</span>}</Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
        <div className="flex items-center justify-between border-t border-border px-3 py-2 text-xs text-muted">
          <span>
            Showing {rows.length ? pg * PAGE + 1 : 0}–{Math.min(rows.length, pg * PAGE + PAGE)} of {rows.length.toLocaleString()}
          </span>
          <div className="flex items-center gap-1">
            <Button size="icon-sm" variant="ghost" aria-label="Previous page" disabled={pg === 0} onClick={() => setPage(pg - 1)}>
              <ChevronLeft />
            </Button>
            <span className="tabular">
              Page {pg + 1} of {pages}
            </span>
            <Button size="icon-sm" variant="ghost" aria-label="Next page" disabled={pg >= pages - 1} onClick={() => setPage(pg + 1)}>
              <ChevronRight />
            </Button>
          </div>
        </div>
      </Card>

      <Dialog open={!!openLine} onOpenChange={(o) => !o && setOpen(null)}>
        {openLine && (
          <DialogContent side="right" title={`Resolution ${openLine.id}`} description={`${orgName(openLine.organizationId)} · ${openLine.intent} · ${new Date(openLine.at).toLocaleString()}`} className="w-[520px]">
            <Explain l={openLine} />
            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border pt-4">
              {summary && openLine.classification === 'verified' && openLine.dispute === 'none' ? (
                ((openLine as LedgerLine & { priceUsd?: number }).priceUsd ?? openLine.rateUsd) > 0 ? (
                  <div className="w-full space-y-2">
                    <Label htmlFor="dispute-reason">Why are you challenging this line?</Label>
                    <Input id="dispute-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. The customer came back the next day with the same problem" />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        disabled={reason.trim().length < 3}
                        onClick={() => {
                          setDispute(openLine.id, 'challenged', reason.trim());
                          setReason('');
                          toast('Line challenged', { body: 'Suspended from collection until reviewed against the evidence.', tone: 'info' });
                        }}
                      >
                        <Flag />
                        Challenge this line
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={reason.trim().length < 3 || summary.vetoesUsed >= summary.vetoesAllowed}
                        title={summary.vetoesUsed >= summary.vetoesAllowed ? "This month's veto allowance is used" : undefined}
                        onClick={() => {
                          setDispute(openLine.id, 'vetoed', reason.trim());
                          setReason('');
                          toast('Line vetoed', { body: 'Removed from the invoice. No questions asked, within the monthly allowance.', tone: 'info' });
                        }}
                      >
                        Veto ({summary.vetoesAllowed - summary.vetoesUsed} left this month)
                      </Button>
                    </div>
                  </div>
                ) : (
                  <span className="text-xs text-muted">This line is inside the free allowance — there is nothing to challenge.</span>
                )
              ) : openLine.classification === 'verified' && openLine.dispute === 'none' ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setDispute(openLine.id, 'challenged');
                    toast('Line challenged', { body: 'Excluded from the invoice until reviewed. Response within 5 business days.', tone: 'info' });
                  }}
                >
                  <Flag />
                  Challenge this line
                </Button>
              ) : openLine.dispute !== 'none' ? (
                <Badge tone={disputeTone[openLine.dispute]}>Dispute: {openLine.dispute}</Badge>
              ) : (
                <span className="text-xs text-muted">Free lines cannot be disputed — there is nothing to bill.</span>
              )}
              <span className="ml-auto inline-flex items-center gap-1 text-xs text-muted">
                Copy id <CopyButton text={openLine.id} label="Copy resolution id" />
              </span>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

function Explain({ l }: { l: LedgerLine }) {
  const m = clsMeta[l.classification];
  const basisWhy: Record<VerificationBasis, string> = {
    customer_confirmed: 'The customer explicitly confirmed the issue was solved in the conversation.',
    tool_call_evidence: 'A tool call completed the customer’s request and returned success.',
    no_reopen_window_elapsed_plus_entailment: 'No reopen inside the window, and an entailment check confirmed the answer resolved the request.',
    csat_above_threshold: 'The customer rated the conversation above the CSAT threshold.',
    human_qa_agreement: 'A human QA reviewer agreed the AI resolved it.',
  };
  const steps: { title: string; body: ReactNode }[] = [
    { title: 'Who handled it', body: <>AI agent <b>{l.aiAgent}</b> v{l.aiAgentVersion} on prompt <Mono>{l.promptVersion}</Mono>, via <Mono>{l.model}</Mono>.</> },
    {
      title: 'How it was classified',
      body: (
        <>
          <Badge tone={m.tone} className="mr-1">
            <m.Icon aria-hidden />
            {m.label}
          </Badge>
          {l.classification === 'verified' ? 'Completed by AI, passed post-hoc verification and was not escalated.' : l.classification === 'contained' ? 'Handled by AI with no human, but verification was inconclusive — not billed.' : 'The AI gathered context and handed over to a person — not billed.'}
        </>
      ),
    },
    ...(l.basis
      ? [
          {
            title: 'Evidence',
            body: (
              <>
                <b>{basisLabel[l.basis]}</b> — {basisWhy[l.basis]} Verified by <Mono>{l.verifierVersion}</Mono>. Language <Mono>{l.language}</Mono> is effective tier <TierPill tier={l.tier} />
                {l.tier === 'T3' ? ' — AI judgement alone is not a valid basis at T3.' : ', so an entailment check is a valid basis.'}
              </>
            ),
          },
        ]
      : []),
    {
      title: 'What it costs',
      body: l.rateUsd ? (
        <>
          <b>{usd(l.rateUsd)}</b> from price book <Mono>{l.priceBook}</Mono>, band {l.tierBand}, stamped when claimed. Our own cost for this resolution was <b>{usd(l.ourCostUsd, 4)}</b>.
        </>
      ) : (
        <>
          <b>Free.</b> Our cost of {usd(l.ourCostUsd, 4)} is absorbed — you are never billed for the AI nearly working.
        </>
      ),
    },
  ];
  return (
    <>
      <ol className="space-y-3">
        {steps.map((s, i) => (
          <li key={s.title} className="flex gap-3">
            <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary-soft-fg">{i + 1}</span>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-fg">{s.title}</div>
              <div className="mt-0.5 text-[13px] leading-relaxed text-muted">{s.body}</div>
            </div>
          </li>
        ))}
      </ol>
      <h4 className="mb-1 mt-5 text-xs font-semibold uppercase tracking-wide text-faint">Line detail</h4>
      <dl className="divide-y divide-border">
        <KV k="Conversation">
          <Mono>{l.conversationId}</Mono>
        </KV>
        {l.ticketId && (
          <KV k="Ticket">
            <Mono>{l.ticketId}</Mono>
          </KV>
        )}
        <KV k="Channel">
          <ChannelIcon channel={l.channel} withLabel />
        </KV>
        <KV k="Tokens in / out / cached">
          {l.tokensIn.toLocaleString()} / {l.tokensOut.toLocaleString()} / {l.tokensCached.toLocaleString()}
        </KV>
        <KV k="State">{l.finalised ? 'Final' : 'Provisional — final after the 72 h dispute window'}</KV>
      </dl>
    </>
  );
}
