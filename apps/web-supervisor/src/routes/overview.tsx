import { queueLive } from '@akili/testing';
import { LIVE } from '@akili/client';
import { Button, Card, CardHeader, Kbd, PageHeader } from '@akili/ui';
import { formatDuration, pct, secs } from '../lib/format';
import { Link } from '@tanstack/react-router';
import { Maximize2 } from 'lucide-react';
import { KpiTile, PageSkeleton } from '../components/common';
import { AgentSnapshot, AttentionList, IntradayChart, QueueTable } from '../components/overview';
import { abandonTone, asaTone, csatTone, occTone, slTone, waitTone } from '../lib/derive';
import { useOverview } from '../lib/hooks';
import { useSeed } from '../lib/query';
import { orgLabel, useOrgFilter } from '../store/org';
import { useUi } from '../store/ui';
import { SHOW_UNBUILT } from '../lib/unbuilt';

export function OverviewPage() {
  const seed = useSeed('wallboard', queueLive);
  const { now, k, sparks, items, queues, agents, orgIds } = useOverview();
  const org = useOrgFilter((s) => s.org);
  const setFloor = useUi((s) => s.setFloor);

  return (
    <div className="p-6">
      <PageHeader
        title="Live overview"
        description={`${orgLabel(org)} · real-time figures are provisional until each interval closes`}
        actions={
          <Button onClick={() => setFloor(true)} aria-keyshortcuts="Shift+F">
            <Maximize2 aria-hidden />
            Floor display
            <Kbd className="ml-1">⇧F</Kbd>
          </Button>
        }
      />
      {seed.isPending ? (
        <PageSkeleton />
      ) : (
        <div className="space-y-4">
          <section aria-label="Key indicators" className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
            <KpiTile label="In queue" value={k.inQueue} hint={`${k.inQueueMsg} messaging · ${k.inQueueEmail} email`} spark={sparks.inQueue} metric="contacts_offered" />
            <KpiTile
              label="Longest wait"
              value={k.longestSec ? formatDuration(k.longestSec * 1000) : '—'}
              tone={k.longestSec ? waitTone(k.longestSec) : undefined}
              hint={k.longestQueue ? `${k.longestQueue.name} · messaging` : 'No one waiting'}
            />
            <KpiTile label="Service level" value={pct(k.sl)} tone={slTone(k)} hint={`Target ${pct(k.slTarget)} · today to date`} spark={sparks.sl} metric="service_level" />
            <KpiTile label="ASA" value={secs(k.asa)} tone={asaTone(k.asa)} hint={LIVE ? 'Messaging · today' : `P90 ${formatDuration(k.asaP90 * 1000)} · messaging`} spark={sparks.asa} metric="asa" />
            <KpiTile label="Active AI conversations" value={k.aiActive} hint={LIVE ? 'AI-led conversations open now' : 'Across 3 AI agents'} spark={sparks.aiActive} />
            <KpiTile label="AI containment" value={pct(k.containment)} hint={`${k.contained} of ${k.eligible} AI-led today`} spark={sparks.containment} metric="containment_rate" />
            <KpiTile label="Handover rate" value={pct(k.handoverRate)} hint={`${k.handovers} handovers to people today`} metric="handover_rate" />
            <KpiTile label="Abandoned" value={k.abandoned} tone={abandonTone(k.abandonRate)} hint={`${pct(k.abandonRate, 1)} of ${k.offered} offered`} metric="abandonment_rate" />
            <KpiTile label="CSAT" value={pct(k.csat)} tone={csatTone(k.csat)} hint={LIVE ? 'Surveys are not collected yet' : `${k.csatResponses} responses today`} metric="csat" />
            <KpiTile
              label="Occupancy"
              value={pct(k.occAvg)}
              tone={occTone(k.occAvg)}
              toneLabel={k.alarmAgents.length ? `${k.alarmAgents.length} ≥85%` : undefined}
              hint="Average · target 78%"
              metric="occupancy"
            />
          </section>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader
                title="Queues"
                description="Messaging waits tick every second; email shows the oldest unanswered"
                actions={
                  <Link to="/queues" className="text-xs font-medium text-primary hover:underline">
                    Queue monitor
                  </Link>
                }
              />
              <QueueTable queues={queues} now={now} />
            </Card>
            <Card className="flex flex-col">
              <CardHeader
                title="Needs attention"
                description={`${items.length} items · highest risk first`}
                actions={
                  SHOW_UNBUILT ? (
                    <Link to="/escalations" className="text-xs font-medium text-primary hover:underline">
                      Escalations
                    </Link>
                  ) : undefined
                }
              />
              <div className="min-h-0 flex-1">
                <AttentionList items={items} />
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <IntradayChart orgIds={orgIds} className="xl:col-span-2" />
            <AgentSnapshot agents={agents} />
          </div>
        </div>
      )}
    </div>
  );
}
