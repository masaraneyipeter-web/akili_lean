import { BrandMark, Button, useHotkeys } from '@akili/ui';
import { formatDuration, pct, secs } from '../lib/format';
import { tenant } from '@akili/testing';
import { Minimize2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { abandonTone, asaTone, occTone, slTone, waitTone } from '../lib/derive';
import { useOverview } from '../lib/hooks';
import { orgLabel, useOrgFilter } from '../store/org';
import { useUi } from '../store/ui';
import { KpiTile, LiveIndicator } from './common';
import { AttentionList, QueueTable } from './overview';

/**
 * Full-screen floor display: large type, always dark, no app chrome.
 * `data-theme="dark"` on the wrapper re-scopes every token to the dark theme.
 */
export function FloorDisplay() {
  const setFloor = useUi((s) => s.setFloor);
  const org = useOrgFilter((s) => s.org);
  const { now, k, sparks, items, queues } = useOverview();
  const ref = useRef<HTMLDivElement>(null);

  useHotkeys({ escape: () => setFloor(false) });
  useEffect(() => {
    ref.current?.focus();
    const onFs = () => {
      if (!document.fullscreenElement) useUi.getState().setFloor(false);
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const clock = new Date(now).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return (
    <div
      ref={ref}
      tabIndex={-1}
      data-theme="dark"
      role="dialog"
      aria-modal="true"
      aria-label="Floor display"
      className="fixed inset-0 z-[55] flex flex-col gap-3 overflow-hidden bg-bg px-6 py-4 text-fg outline-none"
    >
      <header className="flex items-center gap-4">
        <BrandMark />
        <div className="text-xl font-semibold tracking-tight">
          {tenant.name} <span className="font-normal text-muted">· {orgLabel(org)}</span>
        </div>
        <div className="ml-auto flex items-center gap-5">
          <LiveIndicator large />
          <span className="text-3xl font-semibold tabular">{clock}</span>
          <Button variant="ghost" size="sm" onClick={() => setFloor(false)} aria-label="Exit floor display (Esc)">
            <Minimize2 aria-hidden />
            Exit · Esc
          </Button>
        </div>
      </header>

      <section aria-label="Key indicators" className="grid grid-cols-4 gap-3">
        <KpiTile large label="In queue" value={k.inQueue} hint={`${k.inQueueMsg} messaging · ${k.inQueueEmail} email`} spark={sparks.inQueue} />
        <KpiTile
          large
          label="Longest wait"
          value={k.longestSec ? formatDuration(k.longestSec * 1000) : '—'}
          tone={k.longestSec ? waitTone(k.longestSec) : undefined}
          hint={k.longestQueue?.name ?? 'No one waiting'}
        />
        <KpiTile large label="Service level" value={pct(k.sl)} tone={slTone(k)} hint={`Target ${pct(k.slTarget)}`} spark={sparks.sl} />
        <KpiTile large label="ASA" value={secs(k.asa)} tone={asaTone(k.asa)} hint="Messaging queues" />
        <KpiTile large label="AI active now" value={k.aiActive} hint={`Containment ${pct(k.containment)}`} spark={sparks.aiActive} />
        <KpiTile large label="Handover rate" value={pct(k.handoverRate)} hint={`${k.handovers} to people today`} />
        <KpiTile large label="Abandoned" value={k.abandoned} tone={abandonTone(k.abandonRate)} hint={`${pct(k.abandonRate, 1)} of offered`} />
        <KpiTile
          large
          label="Occupancy"
          value={pct(k.occAvg)}
          tone={occTone(k.occAvg)}
          toneLabel={k.alarmAgents.length ? `${k.alarmAgents.length} ≥ 85%` : undefined}
          hint="Target 78%"
        />
      </section>

      <div className="grid min-h-0 flex-1 grid-cols-3 gap-3">
        <div className="col-span-2 min-h-0 overflow-hidden rounded-card border border-border bg-surface">
          <QueueTable queues={queues} now={now} large />
        </div>
        <div className="min-h-0 overflow-hidden rounded-card border border-border bg-surface">
          <div className="px-4 pt-3 text-sm font-semibold uppercase tracking-wide text-muted">Needs attention</div>
          <AttentionList items={items} limit={5} large />
        </div>
      </div>
    </div>
  );
}
