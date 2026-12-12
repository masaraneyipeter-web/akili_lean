import { approvalItems } from '@akili/testing';
import { useNow } from '@akili/ui';
import { useMemo } from 'react';
import { useApprovals } from '../store/approvals';
import { useLive } from '../store/live';
import { useOrgIds } from '../store/org';
import { attention, kpis } from './derive';

/** Live state narrowed to the organisation filter. */
export function useScoped() {
  const orgIds = useOrgIds();
  const queues = useLive((s) => s.queues);
  const agents = useLive((s) => s.agents);
  const conversations = useLive((s) => s.conversations);
  const frames = useLive((s) => s.frames);
  return useMemo(
    () => ({
      orgIds,
      queues: queues.filter((q) => orgIds.includes(q.organizationId)),
      agents: agents.filter((a) => a.orgIds.some((o) => orgIds.includes(o))),
      conversations: conversations.filter((c) => orgIds.includes(c.organizationId)),
      frames: frames.map((f) => f.filter((q) => orgIds.includes(q.organizationId))),
    }),
    [orgIds, queues, agents, conversations, frames],
  );
}

/** KPIs, their sparklines and the attention list for the current scope. */
export function useOverview() {
  const now = useNow();
  const scoped = useScoped();
  const decisions = useApprovals((s) => s.decisions);
  const pending = approvalItems.filter((a) => scoped.orgIds.includes(a.orgId) && !decisions[a.id]).length;
  const k = kpis(scoped.queues, scoped.agents, scoped.conversations, now);
  const sparks = useMemo(() => {
    const series = scoped.frames.map((f) => kpis(f, scoped.agents, scoped.conversations, now));
    // Live mode marks "no data yet" as NaN; a sparkline draws only the points that exist.
    const pick = (f: (x: (typeof series)[number]) => number) => series.map(f).filter(Number.isFinite);
    return {
      inQueue: pick((x) => x.inQueue),
      sl: pick((x) => x.sl),
      asa: pick((x) => x.asa),
      aiActive: pick((x) => x.aiActive),
      containment: pick((x) => x.containment),
    };
    // frames only change on tick; `now` changes every second but is irrelevant to these series
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scoped.frames]);
  const items = attention(scoped.queues, scoped.agents, scoped.conversations, scoped.orgIds, pending, now);
  return { now, k, sparks, items, ...scoped };
}
