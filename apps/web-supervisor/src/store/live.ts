/**
 * Live operations state — stands in for the svc-realtime aggregate subscription
 * (snapshot-then-delta, §11.6.1). A 5 s tick applies small, bounded random
 * walks so the floor looks alive without becoming implausible. Each tick
 * replaces the snapshot wholesale (latest wins) and bumps `seq`.
 */
import {
  agentOrgs,
  agents as fixtureAgents,
  liveConversations,
  queueLive,
  queues as fixtureQueues,
  T0,
  type Agent,
  type AgentState,
  type BusEvent,
  type LiveConversation,
  type Message,
  type Queue,
  type QueueLiveSeed,
} from '@akili/testing';
import { bus } from '@akili/testing';
import { LIVE } from '@akili/client';
import { create } from 'zustand';
import { SUPERVISOR } from '../lib/constants';

export interface LiveQueue extends Queue, Omit<QueueLiveSeed, 'queueId'> {
  oldestAt: number;
  baseSla: number;
  baseAi: number;
  /** Live mode: today's service-level numerator and denominator, and the age (s) of each waiting item. */
  slMet?: number;
  slEligible?: number;
  waitSecs?: number[];
}
export interface LiveAgent extends Agent {
  orgIds: string[];
  baseOcc: number;
  baseRtt: number;
  pending?: { state: AgentState; reason: string };
  /** Live mode: whether the agent's desktop holds a socket now. */
  online?: boolean;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const r = Math.random;
const FRAME_CAP = 24;

function seedQueues(): LiveQueue[] {
  return fixtureQueues.map((q) => {
    const s = queueLive.find((x) => x.queueId === q.id)!;
    const { queueId: _ignored, ...rest } = s;
    void _ignored;
    return { ...q, ...rest, oldestAt: q.waiting > 0 ? T0 - q.longestWaitSec * 1000 : T0, baseSla: q.slaPct, baseAi: s.aiActive };
  });
}

function seedAgents(): LiveAgent[] {
  return fixtureAgents.map((a) => ({ ...a, orgIds: agentOrgs[a.id] ?? [], baseOcc: a.occupancy, baseRtt: a.rttMs }));
}

function stepQueue(q: LiveQueue, now: number): LiveQueue {
  let { waiting, handled, abandoned, offered, oldestAt, slaPct, aiActive, aiEligible, aiContained, aiHandovers, csatResponses, csatSatisfied, asaSec } = q;
  if (q.channel === 'email') {
    if (r() < 0.1) {
      waiting += 1;
      offered += 1;
    }
    if (waiting > 1 && r() < 0.1) {
      waiting -= 1;
      handled += 1;
    }
  } else {
    if (r() < 0.4) {
      waiting += 1;
      offered += 1;
      if (waiting === 1) oldestAt = now;
    }
    const pAnswer = q.agentsAvailable > 0 ? 0.48 : 0.3;
    if (waiting > 0 && r() < pAnswer) {
      waiting -= 1;
      handled += 1;
      oldestAt = waiting === 0 ? now : Math.min(now - 5000, oldestAt + (10 + r() * 35) * 1000);
    }
    if (waiting > 0 && r() < 0.03) {
      waiting -= 1;
      abandoned += 1;
    }
    if (waiting > 8) waiting = 8;
    // The problem queue stays a problem: never let its oldest item get too fresh.
    if (q.id === 'q_cards' && waiting > 0) oldestAt = Math.min(oldestAt, now - 95_000);
    asaSec = clamp(asaSec + (r() - 0.5) * 2, Math.max(8, asaSec - 6), asaSec + 6);
  }
  slaPct = clamp(slaPct + (r() - 0.5) * 0.008 + (q.baseSla - slaPct) * 0.15, 0.4, 0.99);
  aiActive = Math.round(clamp(aiActive + (r() - 0.5) * 3, Math.max(0, q.baseAi - 4), q.baseAi + 4));
  if (r() < 0.35) {
    aiEligible += 1;
    if (r() < q.aiContainment) aiContained += 1;
    else aiHandovers += 1;
  }
  if (r() < 0.08) {
    csatResponses += 1;
    if (r() < 0.86) csatSatisfied += 1;
  }
  return { ...q, waiting, handled, abandoned, offered, oldestAt, slaPct, aiActive, aiEligible, aiContained, aiHandovers, csatResponses, csatSatisfied, asaSec };
}

function stepAgent(a: LiveAgent, now: number): LiveAgent {
  const routable = a.state === 'available' || a.state === 'on_interaction' || a.state === 'wrap_up';
  const occ = routable ? clamp(a.occupancy + (r() - 0.5) * 0.01 + (a.baseOcc - a.occupancy) * 0.2, a.baseOcc - 0.025, a.baseOcc + 0.025) : a.occupancy;
  const next: LiveAgent = {
    ...a,
    occupancy: a.baseOcc >= 0.85 ? Math.max(0.852, occ) : a.baseOcc < 0.85 ? Math.min(0.845, occ) : occ,
    rttMs: Math.round(a.baseRtt * (0.85 + r() * 0.3)),
    active: a.active.map((x) => ({ ...x, sentiment: clamp(x.sentiment + (r() - 0.5) * 0.03, -1, 1) })),
  };
  if (a.state === 'wrap_up' && now - a.stateSince > 75_000) {
    next.state = 'available';
    next.stateSince = now;
  } else if (a.state === 'on_interaction' && r() < 0.03) {
    next.handledToday = a.handledToday + 1;
  }
  return next;
}

/** Reveal scripted turns for AI-led conversations; an AI transition triggers a handover. */
function stepConversation(c: LiveConversation, now: number): LiveConversation {
  if (c.mode !== 'ai' || !c.upcoming?.length || r() > 0.3) return c;
  const [nextMsg, ...rest] = c.upcoming;
  const msg: Message = { ...nextMsg, at: now };
  const last = c.sentiment[c.sentiment.length - 1] ?? 0;
  const sentiment = msg.role === 'customer' ? [...c.sentiment, clamp(last + (last < -0.3 ? -0.08 : 0.06), -1, 1)] : c.sentiment;
  const out: LiveConversation = { ...c, messages: [...c.messages, msg], upcoming: rest, sentiment };
  if (msg.role === 'ai_agent' && msg.kind === 'transition') {
    out.messages = [...out.messages, { id: `${msg.id}_ho`, role: 'system', kind: 'handover_marker', text: `Handover · routed to ${c.queue}`, at: now + 1 }];
    out.mode = 'waiting';
    out.state = 'pending';
    out.waitingSince = now;
    out.sla = { kind: 'customer_waiting', policy: 'Handover · 2 min', startedAt: now, targetMs: 120_000 };
  }
  return out;
}

interface LiveStore {
  seq: number;
  updatedAt: number;
  queues: LiveQueue[];
  agents: LiveAgent[];
  conversations: LiveConversation[];
  /** Recent queue snapshots for sparklines (oldest first). */
  frames: LiveQueue[][];
  tick: () => void;
  setAgentState: (id: string, state: AgentState, reason: string) => 'applied' | 'deferred';
  pullBack: (id: string, target: 'queue' | 'me') => void;
  reassign: (id: string, agentId: string) => void;
  flagQa: (id: string, reason: string) => void;
  applyBus: (e: BusEvent) => void;
}

function initialFrames(queues: LiveQueue[]) {
  const frames: LiveQueue[][] = [];
  let cur = queues;
  for (let i = 0; i < FRAME_CAP - 1; i++) {
    cur = cur.map((q) => stepQueue(q, T0 - (FRAME_CAP - i) * 5000));
    frames.push(cur);
  }
  frames.push(queues);
  return frames;
}

const sysMsg = (text: string, kind: Message['kind'] = 'handover_marker'): Message => ({
  id: `sys_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e4)}`,
  role: 'system',
  kind,
  text,
  at: Date.now(),
});

const BUS_PREFIX = 'bus_';

export const useLive = create<LiveStore>((set, get) => {
  const queues = seedQueues();
  return {
    seq: 1,
    updatedAt: Date.now(),
    queues,
    agents: seedAgents(),
    conversations: structuredClone(liveConversations),
    frames: initialFrames(queues),
    tick: () =>
      set((s) => {
        const now = Date.now();
        const nextQueues = s.queues.map((q) => stepQueue(q, now));
        return {
          seq: s.seq + 1,
          updatedAt: now,
          queues: nextQueues,
          agents: s.agents.map((a) => stepAgent(a, now)),
          conversations: s.conversations.map((c) => stepConversation(c, now)),
          frames: [...s.frames.slice(-(FRAME_CAP - 1)), nextQueues],
        };
      }),
    setAgentState: (id, state, reason) => {
      const agent = get().agents.find((a) => a.id === id);
      if (!agent) return 'applied';
      const now = Date.now();
      if (state === 'coaching' && agent.active.length > 0) {
        set((s) => ({ agents: s.agents.map((a) => (a.id === id ? { ...a, pending: { state, reason } } : a)) }));
        return 'deferred';
      }
      const returned = state === 'offline_forced' ? agent.active.map((x) => x.conversationId) : [];
      set((s) => ({
        agents: s.agents.map((a) =>
          a.id === id
            ? { ...a, state, stateSince: now, stateReason: reason, pending: undefined, ...(state === 'offline_forced' ? { active: [], capacityUsed: 0 } : {}) }
            : a,
        ),
        conversations: s.conversations.map((c) =>
          returned.includes(c.id)
            ? {
                ...c,
                mode: 'waiting',
                state: 'pending',
                agentId: undefined,
                agentName: undefined,
                waitingSince: now,
                priority: Math.min(100, c.priority + 15),
                messages: [...c.messages, sysMsg(`Returned to ${c.queue} with priority — ${agent.name} set offline by ${SUPERVISOR.name}`)],
              }
            : c,
        ),
      }));
      bus.publish({ type: 'agent.state_changed', agentId: id, state, at: now });
      return 'applied';
    },
    pullBack: (id, target) =>
      set((s) => ({
        conversations: s.conversations.map((c) => {
          if (c.id !== id) return c;
          const now = Date.now();
          return target === 'me'
            ? {
                ...c,
                mode: 'human',
                state: 'active',
                agentId: SUPERVISOR.id,
                agentName: SUPERVISOR.name,
                upcoming: [],
                messages: [...c.messages, sysMsg(`Supervisor ${SUPERVISOR.name} took over from the AI`)],
              }
            : {
                ...c,
                mode: 'waiting',
                state: 'pending',
                upcoming: [],
                waitingSince: now,
                priority: Math.min(100, c.priority + 20),
                sla: { kind: 'customer_waiting', policy: 'Supervisor pull-back · 2 min', startedAt: now, targetMs: 120_000 },
                messages: [...c.messages, sysMsg(`Supervisor ${SUPERVISOR.name} pulled this conversation from the AI · routed to ${c.queue} with priority`)],
              };
        }),
      })),
    reassign: (id, agentId) =>
      set((s) => {
        const to = s.agents.find((a) => a.id === agentId);
        if (!to) return {};
        const conv = s.conversations.find((c) => c.id === id);
        const from = conv?.agentName;
        const short = conv ? conv.customerName.split(' ')[0] + ' ' + (conv.customerName.split(' ')[1]?.[0] ?? '') + '.' : '';
        return {
          conversations: s.conversations.map((c) =>
            c.id === id
              ? {
                  ...c,
                  mode: 'human',
                  state: 'active',
                  agentId,
                  agentName: to.name,
                  messages: [...c.messages, sysMsg(from ? `Reassigned from ${from} to ${to.name} by ${SUPERVISOR.name}` : `Assigned to ${to.name} by ${SUPERVISOR.name}`)],
                }
              : c,
          ),
          agents: s.agents.map((a) => {
            if (a.id === agentId && conv && !a.active.some((x) => x.conversationId === id))
              return { ...a, active: [...a.active, { conversationId: id, channel: conv.channel, customer: short, sentiment: conv.sentiment[conv.sentiment.length - 1] ?? 0 }], capacityUsed: Math.min(1, a.capacityUsed + conv.concurrencyCost) };
            if (a.id !== agentId && a.active.some((x) => x.conversationId === id))
              return { ...a, active: a.active.filter((x) => x.conversationId !== id), capacityUsed: Math.max(0, a.capacityUsed - (conv?.concurrencyCost ?? 0)) };
            return a;
          }),
        };
      }),
    flagQa: (id, reason) => set((s) => ({ conversations: s.conversations.map((c) => (c.id === id ? { ...c, qaFlag: reason } : c)) })),
    applyBus: (e) =>
      set((s) => {
        const key = 'sessionId' in e ? `${BUS_PREFIX}${e.sessionId}` : '';
        const find = () => s.conversations.find((c) => c.id === key);
        const upsert = (fn: (c: LiveConversation) => LiveConversation, create?: () => LiveConversation) => {
          const existing = find();
          if (existing) return { conversations: s.conversations.map((c) => (c.id === key ? fn(c) : c)) };
          if (create) return { conversations: [fn(create()), ...s.conversations] };
          return {};
        };
        const blank = (name = 'Web visitor', at = Date.now()): LiveConversation => ({
          id: key, workItemId: `wi_${key}`, channel: 'web_chat', customerId: key, organizationId: 'org_nyota', queue: 'Nyota · Disputes',
          state: 'active', priority: 50, language: 'en-NG', messages: [], sentiment: [0], compliance: ['AI disclosed'], unread: 0, tags: ['live-demo'],
          concurrencyCost: 0.25, aiHandled: true, customerName: name, mode: 'ai', startedAt: at, aiAgent: 'Nyota AI',
        });
        switch (e.type) {
          case 'widget.session_started':
            return upsert((c) => ({ ...c, customerName: e.customerName }), () => blank(e.customerName, e.at));
          case 'widget.customer_message':
          case 'widget.ai_message':
          case 'agent.message':
            return upsert((c) => (c.messages.some((x) => x.id === e.message.id) ? c : { ...c, messages: [...c.messages, e.message] }), () => blank());
          case 'handover.requested':
            return upsert(
              (c) => ({
                ...c,
                ...e.conversation,
                id: key,
                customerName: c.customerName,
                mode: 'waiting',
                state: 'pending',
                waitingSince: Date.now(),
                messages: e.conversation.messages.length >= c.messages.length ? e.conversation.messages : c.messages,
              }),
              () => blank(),
            );
          case 'agent.accepted':
            return upsert((c) => ({ ...c, mode: 'human', state: 'active', agentName: e.agentName, agentId: fixtureAgents.find((a) => a.name === e.agentName)?.id }));
          case 'conversation.closed':
            return { conversations: s.conversations.filter((c) => c.id !== key) };
          case 'agent.state_changed':
            return { agents: s.agents.map((a) => (a.id === e.agentId && a.state !== e.state ? { ...a, state: e.state, stateSince: e.at } : a)) };
          case 'demo.reset':
            return { conversations: s.conversations.filter((c) => !c.id.startsWith(BUS_PREFIX)) };
          default:
            return {};
        }
      }),
  };
});

/**
 * Start the feed: a 5 s tick, paused while the tab is hidden. In demo mode the tick is the simulation plus
 * the cross-tab demo bus; in live mode `tick` polls the platform's floor (installed by src/live.ts).
 */
export function startLiveFeed() {
  const st = useLive.getState();
  if (!LIVE) for (const e of bus.history()) st.applyBus(e);
  const unsub = LIVE ? () => {} : bus.subscribe((e) => useLive.getState().applyBus(e));
  const timer = setInterval(() => {
    if (!document.hidden) useLive.getState().tick();
  }, 5000);
  const onVis = () => {
    if (!document.hidden) useLive.getState().tick();
  };
  document.addEventListener('visibilitychange', onVis);
  return () => {
    unsub();
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVis);
  };
}
