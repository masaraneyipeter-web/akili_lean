import { factRows, handoverReasonLabel, metricDefinitions, reconciliation, type HandoverReason } from '@akili/testing';
import {
  BarList,
  Button,
  Card,
  CardHeader,
  channelMeta,
  ChartFrame,
  cn,
  ColumnChart,
  formatDuration,
  formatSpan,
  Legend,
  LineChart,
  num,
  PageHeader,
  pct,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Segmented,
  StackedBar,
  Table,
  Td,
  Th,
  TierPill,
  tierLabel,
  toast,
  Tr,
} from '@akili/ui';
import { clock24 } from '../lib/format';
import { BookOpenText, CheckCircle2, Download, Minus, ShieldCheck, TrendingDown, TrendingUp } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { MetricDefinitionBody, MetricInfo, PageSkeleton } from '../components/common';
import { useSeed } from '../lib/query';
import { buildReport, type RangeKey, type Report } from '../lib/report';
import { orgLabel, useOrgFilter, useOrgIds } from '../store/org';

/* ------------------------------------------------------------- helpers */
type Delta = { text: string; good?: boolean; dir: 'up' | 'down' | 'flat' };
const ptsDelta = (cur: number, prev: number, higherIsBetter = true): Delta => {
  const d = (cur - prev) * 100;
  if (Math.abs(d) < 0.05) return { text: '±0.0 pts', dir: 'flat' };
  return { text: `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1)} pts`, dir: d > 0 ? 'up' : 'down', good: d > 0 === higherIsBetter };
};
const relDelta = (cur: number, prev: number, higherIsBetter?: boolean): Delta => {
  if (!prev) return { text: '—', dir: 'flat' };
  const d = (cur - prev) / prev;
  if (Math.abs(d) < 0.0005) return { text: '±0%', dir: 'flat' };
  return { text: `${d > 0 ? '+' : '−'}${Math.abs(d * 100).toFixed(1)}%`, dir: d > 0 ? 'up' : 'down', good: higherIsBetter === undefined ? undefined : d > 0 === higherIsBetter };
};
const secDelta = (cur: number, prev: number): Delta => {
  const d = Math.round(cur - prev);
  if (!d) return { text: '±0s', dir: 'flat' };
  return { text: `${d > 0 ? '+' : '−'}${Math.abs(d)}s`, dir: d > 0 ? 'up' : 'down', good: d < 0 };
};

function ReportTile({ label, value, metric, delta, hint, compare }: { label: string; value: ReactNode; metric?: string; delta?: Delta; hint?: ReactNode; compare: string }) {
  const Icon = delta?.dir === 'up' ? TrendingUp : delta?.dir === 'down' ? TrendingDown : Minus;
  return (
    <Card className="flex min-w-0 flex-col px-3.5 py-3">
      <div className="flex items-center gap-1 text-xs font-medium text-muted">
        <span className="truncate">{label}</span>
        {metric && <MetricInfo metric={metric} />}
      </div>
      <div className="mt-1 text-2xl font-semibold tracking-tight tabular text-fg">{value}</div>
      {delta && (
        <div className="mt-0.5 flex items-center gap-1 text-xs">
          <span className={cn('inline-flex items-center gap-0.5 font-medium', delta.good === undefined ? 'text-muted' : delta.good ? 'text-good' : 'text-critical')}>
            <Icon className="size-3" aria-hidden />
            {delta.text}
            {delta.good !== undefined && <span className="sr-only">{delta.good ? ' (better)' : ' (worse)'}</span>}
          </span>
          <span className="truncate text-faint">{compare}</span>
        </div>
      )}
      {hint && <div className="mt-0.5 truncate text-xs text-muted">{hint}</div>}
    </Card>
  );
}

function Section({ title, description, children, actions }: { title: string; description?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="space-y-3" aria-label={title}>
      <div className="flex items-end justify-between gap-3 border-b border-border pb-2">
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight text-fg">{title}</h2>
          {description && <p className="text-xs text-muted">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

function ReconciledBadge() {
  return (
    <Popover>
      <PopoverTrigger className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-good/30 bg-good-soft px-2.5 py-1 text-xs font-medium text-good hover:brightness-95">
        <ShieldCheck className="size-3.5" aria-hidden />
        Reconciled with source of truth · 0 variance · checked {clock24(reconciliation.checkedAt)}
      </PopoverTrigger>
      <PopoverContent className="w-96" align="start">
        <div className="mb-2 text-sm font-semibold text-fg">Nightly reconciliation</div>
        <p className="mb-2 text-xs text-muted">Every reported figure is compared with the operational system that owns it. A variance would mark the affected tiles “Partial” and block exports.</p>
        <ul className="divide-y divide-border text-xs">
          {reconciliation.jobs.map((j) => (
            <li key={j.name} className="flex items-center justify-between gap-2 py-1.5">
              <span className="inline-flex items-center gap-1.5 text-fg">
                <CheckCircle2 className="size-3.5 text-good" aria-hidden />
                {j.name}
              </span>
              <span className="font-mono text-[11px] text-muted">
                {j.source} → {j.target}
              </span>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

function DefinitionsButton() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="md">
          <BookOpenText aria-hidden />
          Definitions
        </Button>
      </PopoverTrigger>
      <PopoverContent className="max-h-[70vh] w-[26rem] overflow-y-auto" align="end">
        <div className="mb-2 text-sm font-semibold text-fg">Metric registry · pinned versions</div>
        <ul className="space-y-3 divide-y divide-border">
          {metricDefinitions.map((d) => (
            <li key={d.key} className="pt-3 first:pt-0">
              <MetricDefinitionBody metric={d.key} />
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

/* ---------------------------------------------------------------- sections */
function VolumeSection({ r }: { r: Report }) {
  const { m, pm, series, compareLabel: cmp } = r;
  const volSeries = [
    { key: 'offered', label: 'Offered', color: 'var(--series-1)', values: series.offered },
    { key: 'handled', label: 'Handled', color: 'var(--series-3)', values: series.handled },
    { key: 'ai', label: 'Resolved by AI', color: 'var(--series-7)', values: series.ai },
  ];
  return (
    <Section title="Volume, handling and service" description={`Offered ${num(m.offered)} = handled ${num(m.handled)} + abandoned ${num(m.abandoned)} + short abandons ${num(m.shortAbandons)} — the interval identity holds exactly`}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <ReportTile label="Contacts offered" metric="contacts_offered" value={num(m.offered)} delta={relDelta(m.offered, pm.offered)} compare={cmp} />
        <ReportTile label="Contacts handled" metric="contacts_handled" value={num(m.handled)} delta={relDelta(m.handled, pm.handled)} compare={cmp} />
        <ReportTile
          label="Abandonment rate"
          metric="abandonment_rate"
          value={pct(m.abandonRate, 1)}
          delta={ptsDelta(m.abandonRate, pm.abandonRate, false)}
          compare={cmp}
          hint={`${pct(m.abandonInclusive, 1)} including short abandons`}
        />
        <ReportTile label="Service level" metric="service_level" value={pct(m.sl, 1)} delta={ptsDelta(m.sl, pm.sl)} compare={cmp} hint="Target 80% · per-queue thresholds" />
        <ReportTile label="Average handle time" metric="aht" value={formatDuration(m.aht * 1000)} delta={secDelta(m.aht, pm.aht)} compare={cmp} hint="Human-handled, concurrency-attributed" />
        <ReportTile
          label="First response · messaging"
          metric="first_response_time"
          value={`${Math.round(r.messaging.frt)}s`}
          compare={cmp}
          hint={`Email ${formatSpan(r.email.frt * 1000)} (business hours)`}
        />
        <ReportTile label="First-contact resolution" metric="fcr" value={pct(m.fcr, 1)} delta={ptsDelta(m.fcr, pm.fcr)} compare={cmp} hint="No repeat on same intent within 7 days" />
        <ReportTile label="CSAT" metric="csat" value={pct(m.csat)} delta={ptsDelta(m.csat, pm.csat)} compare={cmp} hint={`${num(m.responses)} responses · ${pct(m.responseRate)} response rate`} />
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ChartFrame
          title={r.range === 'yesterday' ? 'Volume by hour' : 'Volume by day'}
          subtitle="Offered, handled and resolved by AI"
          legend={<Legend series={volSeries} />}
          table={{ columns: ['Period', 'Offered', 'Handled', 'Resolved by AI'], rows: series.labels.map((l, i) => [l, series.offered[i], series.handled[i], series.ai[i]]) }}
        >
          <LineChart labels={series.labels} series={volSeries} height={200} />
        </ChartFrame>
        <ChartFrame
          title={r.range === 'yesterday' ? 'Service level by hour' : 'Service level by day'}
          subtitle="Answered within threshold · short abandons excluded (service_level v3)"
          legend={<Legend series={[{ label: 'Service level', color: 'var(--series-1)' }, { label: 'Target 80%', color: 'var(--text-faint)', dashed: true }]} />}
          table={{ columns: ['Period', 'Service level'], rows: series.labels.map((l, i) => [l, pct(series.sl[i], 1)]) }}
        >
          <LineChart
            labels={series.labels}
            series={[{ key: 'sl', label: 'Service level', color: 'var(--series-1)', values: series.sl }]}
            height={200}
            yMax={1}
            format={(v) => `${Math.round(v * 100)}%`}
            target={{ value: 0.8, label: 'Target 80%' }}
          />
        </ChartFrame>
      </div>
    </Section>
  );
}

function AiSection({ r }: { r: Report }) {
  const { m, pm, totals, compareLabel: cmp } = r;
  const modes = [
    { label: 'Verified (AI, billable)', value: totals.verified, color: 'var(--series-7)' },
    { label: 'Contained (AI, not verified)', value: totals.contained, color: 'var(--series-5)' },
    { label: 'Assisted (AI → person)', value: totals.assisted, color: 'var(--series-1)' },
    { label: 'Human-only (not eligible)', value: totals.humanOnly, color: 'var(--border-strong)' },
  ];
  const modeTotal = modes.reduce((a, x) => a + x.value, 0);
  const reasons = (Object.keys(totals.reasons) as HandoverReason[]).map((k) => ({ k, label: handoverReasonLabel[k], value: totals.reasons[k] })).sort((a, b) => b.value - a.value);
  return (
    <Section title="AI performance" description="Containment uses the canonical denominator — automation-eligible contacts only (containment_rate v2)">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <ReportTile
          label="AI containment"
          metric="containment_rate"
          value={pct(m.containment, 1)}
          delta={ptsDelta(m.containment, pm.containment)}
          compare={cmp}
          hint={`${num(m.aiResolved)} of ${num(m.eligible)} eligible contacts`}
        />
        <ReportTile
          label="Verified resolutions"
          metric="verified_resolution_rate"
          value={pct(m.verifiedRate, 1)}
          delta={ptsDelta(m.verifiedRate, pm.verifiedRate)}
          compare={cmp}
          hint={`${num(totals.verified)} billable · matches the ledger`}
        />
        <ReportTile
          label="Handover rate"
          metric="handover_rate"
          value={pct(m.handoverRate, 1)}
          delta={ptsDelta(m.handoverRate, pm.handoverRate, false)}
          compare={cmp}
          hint={`${num(totals.assisted)} assisted escalations`}
        />
        <ReportTile label="CSAT · AI vs human" metric="csat" value={`${pct(m.aiCsat)} · ${pct(m.humanCsat)}`} compare={cmp} hint="Same definition, split by resolution mode" />
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ChartFrame
          title="Resolution mode mix"
          subtitle="Always shown together — one mode alone is never reported"
          table={{ columns: ['Mode', 'Contacts', 'Share'], rows: modes.map((x) => [x.label, num(x.value), pct(x.value / (modeTotal || 1), 1)]) }}
        >
          <StackedBar parts={modes} height={14} />
          <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2.5">
            {modes.map((x) => (
              <li key={x.label} className="flex items-start gap-2 text-xs">
                <span className="mt-1 size-2.5 shrink-0 rounded-sm" style={{ background: x.color }} aria-hidden />
                <span className="min-w-0 flex-1 text-muted">{x.label}</span>
                <span className="text-right tabular">
                  <span className="font-semibold text-fg">{num(x.value)}</span>
                  <span className="block text-[11px] text-faint">{pct(x.value / (modeTotal || 1), 1)}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-4 rounded-md bg-surface-2 px-3 py-2 font-mono text-[11px] text-muted">
            containment_rate@v2 = ({num(totals.verified)} + {num(totals.contained)}) ÷ {num(totals.eligible)} eligible = {pct(m.containment, 1)}
          </p>
        </ChartFrame>
        <ChartFrame
          title="Handovers by reason code"
          subtitle={`${num(totals.assisted)} handovers from AI to a person`}
          table={{ columns: ['Reason', 'Handovers', 'Share'], rows: reasons.map((x) => [x.label, x.value, pct(x.value / (totals.assisted || 1), 1)]) }}
        >
          <BarList items={reasons.map((x) => ({ label: x.label, value: x.value, hint: pct(x.value / (totals.assisted || 1), 1) }))} color="var(--series-1)" />
        </ChartFrame>
      </div>
    </Section>
  );
}

function BreakdownSection({ r }: { r: Report }) {
  return (
    <Section title="By channel and language" description="Language capability is shown as the effective text tier; T3/T4 and disabled languages are human-only and outside the AI denominator">
      <div className="grid grid-cols-1 gap-4 2xl:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader title="By channel" />
          <Table>
            <thead>
              <tr>
                <Th>Channel</Th>
                <Th className="text-right">Offered</Th>
                <Th className="text-right">Abandon</Th>
                <Th className="text-right">SL</Th>
                <Th className="text-right">AHT</Th>
                <Th className="text-right">First resp.</Th>
                <Th className="text-right">Containment</Th>
                <Th className="text-right">CSAT</Th>
              </tr>
            </thead>
            <tbody>
              {r.byChannel.map(({ channel, m }) => {
                const C = channelMeta[channel];
                return (
                  <Tr key={channel}>
                    <Td>
                      <span className="inline-flex items-center gap-2 font-medium text-fg">
                        <C.Icon className="size-4 text-muted" aria-hidden />
                        {C.label}
                      </span>
                    </Td>
                    <Td className="text-right tabular">{num(m.offered)}</Td>
                    <Td className="text-right tabular">{channel === 'email' ? '—' : pct(m.abandonRate, 1)}</Td>
                    <Td className="text-right tabular">{pct(m.sl, 1)}</Td>
                    <Td className="text-right tabular">{formatDuration(m.aht * 1000)}</Td>
                    <Td className="text-right tabular">{channel === 'email' ? formatSpan(m.frt * 1000) : `${Math.round(m.frt)}s`}</Td>
                    <Td className="text-right tabular">{pct(m.containment, 1)}</Td>
                    <Td className="text-right tabular">{pct(m.csat)}</Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        </Card>
        <Card className="overflow-hidden">
          <CardHeader title="By language" />
          <Table>
            <thead>
              <tr>
                <Th>Language</Th>
                <Th>Text tier</Th>
                <Th className="text-right">Offered</Th>
                <Th className="text-right">Containment</Th>
                <Th className="text-right">Handover</Th>
                <Th className="text-right">AHT</Th>
                <Th className="text-right">CSAT</Th>
              </tr>
            </thead>
            <tbody>
              {r.byLanguage.map((l) => (
                <Tr key={l.code}>
                  <Td>
                    <span className="font-medium text-fg">{l.name}</span> <span className="font-mono text-[11px] text-faint">{l.code}</span>
                  </Td>
                  <Td>
                    <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                      <TierPill tier={l.tier} />
                      {l.aiOn ? tierLabel[l.tier] : 'AI off · human-only'}
                    </span>
                  </Td>
                  <Td className="text-right tabular">{num(l.m.offered)}</Td>
                  <Td className="text-right tabular">{l.aiOn ? pct(l.m.containment, 1) : <span className="text-faint">n/a</span>}</Td>
                  <Td className="text-right tabular">{l.aiOn ? pct(l.m.handoverRate, 1) : <span className="text-faint">n/a</span>}</Td>
                  <Td className="text-right tabular">{formatDuration(l.m.aht * 1000)}</Td>
                  <Td className="text-right tabular">
                    {l.m.responses < 10 ? (
                      <span className="text-faint" title={`Suppressed — ${l.m.responses} responses, below the minimum support of 10`}>
                        —<span className="sr-only"> suppressed, below minimum support</span>
                      </span>
                    ) : (
                      pct(l.m.csat)
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </Card>
      </div>
    </Section>
  );
}

function TicketSection({ r }: { r: Report }) {
  const t = r.tickets;
  const cmp = r.compareLabel;
  const ageLabels = ['< 4 h', '4–24 h', '1–3 d', '3–7 d', '7–30 d', '> 30 d'];
  return (
    <Section title="Tickets" description="SLA timers are reported per timer type and never blended (ticket_sla_met v1)">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
        <ReportTile label="Created" value={num(t.created)} delta={relDelta(t.created, t.prev.created)} compare={cmp} />
        <ReportTile label="Resolved" value={num(t.resolved)} delta={relDelta(t.resolved, t.prev.resolved, true)} compare={cmp} />
        <ReportTile label="Backlog at close" metric="ticket_backlog" value={num(t.backlogEnd)} delta={relDelta(t.backlogEnd, t.backlogStart, false)} compare="vs start of period" />
        <ReportTile label="Reopen rate" value={pct(t.reopened / (t.resolved || 1), 1)} delta={ptsDelta(t.reopened / (t.resolved || 1), t.prev.reopened / (t.prev.resolved || 1), false)} compare={cmp} />
        <ReportTile label="First-response SLA met" metric="ticket_sla_met" value={pct(t.frtMet, 1)} delta={ptsDelta(t.frtMet, t.prev.frtMet)} compare={cmp} />
        <ReportTile label="Resolution SLA met" metric="ticket_sla_met" value={pct(t.resMet, 1)} delta={ptsDelta(t.resMet, t.prev.resMet)} compare={cmp} />
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ChartFrame title="Backlog ageing at close" subtitle="Open tickets by age at the end of the last day" table={{ columns: ['Age', 'Open tickets'], rows: ageLabels.map((l, i) => [l, t.ageing[i]]) }}>
          <ColumnChart labels={ageLabels} values={t.ageing} height={170} color="var(--series-4)" valueLabel="Open tickets" />
        </ChartFrame>
        <ChartFrame
          title="Backlog trend"
          subtitle="Open tickets at end of each business day"
          table={{ columns: ['Day', 'Open tickets'], rows: t.backlogSeries.map((x) => [x.label, x.value]) }}
        >
          <LineChart labels={t.backlogSeries.map((x) => x.label)} series={[{ key: 'b', label: 'Backlog', color: 'var(--series-4)', values: t.backlogSeries.map((x) => x.value) }]} height={170} area />
        </ChartFrame>
      </div>
    </Section>
  );
}

function DataQualitySection({ r }: { r: Report }) {
  const { totals } = r;
  const rows = [
    { job: 'Interaction counts', source: num(totals.offered), analytics: num(totals.offered) },
    { job: 'Resolution ledger — Verified / Contained / Assisted', source: `${num(totals.verified)} / ${num(totals.contained)} / ${num(totals.assisted)}`, analytics: `${num(totals.verified)} / ${num(totals.contained)} / ${num(totals.assisted)}` },
    { job: 'Ticket lifecycle — created / resolved', source: `${num(r.tickets.created)} / ${num(r.tickets.resolved)}`, analytics: `${num(r.tickets.created)} / ${num(r.tickets.resolved)}` },
    { job: 'Agent state timeline — gaps / overlaps', source: '0 / 0', analytics: '0 / 0' },
    { job: 'Survey responses', source: num(totals.responses), analytics: num(totals.responses) },
  ];
  return (
    <Section title="Data quality" description="Reconciliation against each source of truth for this period — zero tolerance unless stated">
      <Card className="overflow-hidden">
        <Table>
          <thead>
            <tr>
              <Th>Check</Th>
              <Th className="text-right">Source of truth</Th>
              <Th className="text-right">Reported</Th>
              <Th className="text-right">Variance</Th>
              <Th>Status</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <Tr key={x.job}>
                <Td className="text-fg">{x.job}</Td>
                <Td className="text-right tabular">{x.source}</Td>
                <Td className="text-right tabular">{x.analytics}</Td>
                <Td className="text-right tabular">0</Td>
                <Td>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-good">
                    <CheckCircle2 className="size-3.5" aria-hidden />
                    Reconciled
                  </span>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </Section>
  );
}

/* -------------------------------------------------------------------- page */
export function ReportsPage() {
  const [range, setRange] = useState<RangeKey>('yesterday');
  const seed = useSeed('reports', factRows.length);
  const orgIds = useOrgIds();
  const org = useOrgFilter((s) => s.org);
  const r = useMemo(() => buildReport(range, orgIds), [range, orgIds]);

  return (
    <div className="p-6">
      <PageHeader
        eyebrow="Operations dashboard"
        title={range === 'yesterday' ? 'What happened yesterday' : range === '7d' ? 'Last 7 days' : 'Last 30 days'}
        description={`${orgLabel(org)} · ${r.period.label} · business days in Africa/Nairobi time`}
        actions={
          <>
            <Segmented
              label="Date range"
              value={range}
              onChange={setRange}
              options={[
                { value: 'yesterday', label: 'Yesterday' },
                { value: '7d', label: 'Last 7 days' },
                { value: '30d', label: 'Last 30 days' },
              ]}
            />
            <DefinitionsButton />
            <Button
              onClick={() =>
                toast('Export prepared', {
                  tone: 'good',
                  body: 'CSV with manifest: metric keys and versions, filters, timezone, completeness. Signed link valid for 24 h.',
                })
              }
            >
              <Download aria-hidden />
              Export
            </Button>
          </>
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-3 text-xs text-muted">
        <ReconciledBadge />
        <span>Complete through 23:59 on {new Date(r.period.to).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
        <span aria-hidden>·</span>
        <span>Metric versions pinned for this view</span>
      </div>
      {seed.isPending ? (
        <PageSkeleton tiles={4} />
      ) : (
        <div className="space-y-8">
          <VolumeSection r={r} />
          <AiSection r={r} />
          <BreakdownSection r={r} />
          <TicketSection r={r} />
          <DataQualitySection r={r} />
        </div>
      )}
    </div>
  );
}
