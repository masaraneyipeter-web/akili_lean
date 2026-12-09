/**
 * Agent-desktop client state. UI state is never authoritative — in production
 * every mutation here is a request to a service (svc-presence, svc-routing,
 * svc-conversation…) and the socket confirms it. In this demo the store plays
 * the server, and the demo bus carries the cross-tab journey.
 */
import {
  agents,
  bus,
  conversations as seedConversations,
  me,
  tickets as seedTickets,
  uid,
  type AgentState,
  type BusEvent,
  type Conversation,
  type Message,
  type Ticket,
  type TicketStatus,
} from '@akili/testing';
import { LIVE } from '@akili/client';
import { create } from 'zustand';

export type Degradation = 0 | 1 | 2 | 3 | 4 | 5;

export const degradationMeta: Record<Degradation, { name: string; reason: string; shed: string }> = {
  0: { name: 'Normal', reason: 'Connection healthy', shed: 'Nothing' },
  1: { name: 'Trim', reason: 'Packet loss 1–3%', shed: 'Avatars, animations, typing indicators throttled' },
  2: { name: 'Assist-lean', reason: 'Packet loss 3–6%', shed: 'Proactive knowledge and suggestions (on request only), live summary deferred' },
  3: { name: 'Voice-priority', reason: 'Not applicable to digital-only MVP', shed: 'No new digital offers' },
  4: { name: 'Survival', reason: 'Socket down', shed: 'Real-time updates and new offers. Your drafts, notes and dispositions are saved locally and sent when the connection returns' },
  5: { name: 'Offline', reason: 'No connectivity', shed: 'Everything network-dependent. Keep writing — nothing you type is lost' },
};

const REPLIES: Record<string, string[]> = {
  cnv_amina: ['ok that would help, thank you', 'how long will the investigation take?', 'alright. thanks Thandi'],
  cnv_wanjiru: ['Asante sana!', 'Sawa, nitasubiri'],
  cnv_fatima: ['شكرا جزيلا', 'حسنا، سأنتظر'],
  cnv_joao: ['Obrigado!'],
};

interface QueuedAction {
  id: string;
  label: string;
  run: () => void;
}

interface State {
  me: typeof me;
  agentState: AgentState;
  stateSince: number;
  stateReason?: string;
  pendingState?: { state: AgentState; reason: string };
  occupancy: number;
  conversations: Conversation[];
  tickets: Ticket[];
  activeId: string | null;
  typing: Record<string, boolean>;
  handoverOpen: Record<string, boolean>;
  handoverReviewed: Record<string, number>;
  popAt: Record<string, number>;
  drafts: Record<string, string>;
  notes: Record<string, { id: string; text: string; at: number }[]>;
  degradation: Degradation;
  queued: QueuedAction[];
  wrapUpFor: string | null;
  revealed: Record<string, number>; // field key -> expiry
  revealedValues: Record<string, string>; // live mode: the value the server returned

  setActive: (id: string | null) => void;
  accept: (id: string) => void;
  reject: (id: string, reason: string) => void;
  send: (id: string, text: string, opts?: { internal?: boolean; template?: boolean | { name: string; language: string; params: string[] } }) => void;
  setDraft: (id: string, text: string) => void;
  park: (id: string, reason: string, untilMs: number) => void;
  unpark: (id: string) => void;
  requestWrapUp: (id: string | null) => void;
  complete: (id: string, disposition: string, note: string) => void;
  setAgentState: (s: AgentState, reason?: string) => void;
  toggleHandover: (id: string, open?: boolean) => void;
  markReviewed: (id: string) => void;
  setDegradation: (l: Degradation) => void;
  /** Demo: returns the new ticket. Live: returns null and reports through a toast once the server has it. */
  createTicket: (convId: string, subject: string, priority: Ticket['priority']) => Ticket | null;
  setTicketStatus: (ticketId: string, status: TicketStatus, reason?: string) => void;
  addTicketEvent: (ticketId: string, kind: 'public' | 'internal', text: string) => void;
  reveal: (key: string, reason?: string, secret?: string) => void;
  simulateHandover: () => void;
  ingest: (e: BusEvent) => void;
}

const workable = (c: Conversation) => ['assigned', 'active', 'offered', 'parked', 'wrapping'].includes(c.state);

let replyTimers: ReturnType<typeof setTimeout>[] = [];

export const useDesk = create<State>((set, get) => ({
  me,
  agentState: 'on_interaction',
  stateSince: me.stateSince,
  occupancy: me.occupancy,
  conversations: structuredClone(seedConversations),
  tickets: structuredClone(seedTickets),
  activeId: 'cnv_fatima',
  typing: {},
  handoverOpen: {},
  handoverReviewed: {},
  popAt: {},
  drafts: {},
  notes: {},
  degradation: 0,
  queued: [],
  wrapUpFor: null,
  revealed: {},
  revealedValues: {},

  setActive: (id) => {
    set({ activeId: id });
    if (id) set((s) => ({ conversations: s.conversations.map((c) => (c.id === id ? { ...c, unread: 0 } : c)) }));
  },

  accept: (id) => {
    const c = get().conversations.find((x) => x.id === id);
    if (!c || c.state !== 'offered') return;
    set((s) => ({
      conversations: s.conversations.map((x) =>
        x.id === id ? { ...x, state: 'active', unread: 0, messages: [...x.messages, sys(`${s.me.name.split(' ')[0]} joined the conversation`)] } : x,
      ),
      activeId: id,
      popAt: { ...s.popAt, [id]: Date.now() },
      handoverOpen: { ...s.handoverOpen, [id]: true },
      agentState: 'on_interaction',
      occupancy: Math.min(0.95, s.occupancy + 0.03),
    }));
    bus.publish({ type: 'agent.accepted', sessionId: id, agentName: get().me.name, at: Date.now() });
  },

  reject: (id, reason) => {
    set((s) => ({ conversations: s.conversations.filter((c) => c.id !== id), activeId: s.activeId === id ? firstActive(s.conversations, id) : s.activeId }));
    void reason;
  },

  send: (id, text, opts = {}) => {
    const s = get();
    const conv = s.conversations.find((c) => c.id === id);
    if (!conv || !text.trim()) return;
    const msg: Message = {
      id: uid('msg'),
      role: 'human_agent',
      author: `${s.me.name.split(' ')[0]} ${s.me.name.split(' ')[1][0]}.`,
      text: text.trim(),
      at: Date.now(),
      internal: opts.internal,
      kind: opts.internal ? 'note' : opts.template ? 'template' : undefined,
      status: s.degradation >= 4 ? 'sending' : 'sent',
    };
    const deliver = () => {
      set((st) => ({
        conversations: st.conversations.map((c) =>
          c.id === id
            ? {
                ...c,
                waitingSince: opts.internal ? c.waitingSince : undefined,
                sla: opts.internal || !c.sla ? c.sla : c.sla.kind === 'first_response' || c.sla.kind === 'next_response' ? { ...c.sla, stoppedAt: Date.now() } : c.sla,
                messages: c.messages.map((m) => (m.id === msg.id ? { ...m, status: 'delivered' } : m)),
                aiDraft: undefined,
              }
            : c,
        ),
      }));
      if (!opts.internal) {
        bus.publish({ type: 'agent.message', sessionId: id, message: { ...msg, status: 'delivered' } });
        scheduleReply(id);
      }
    };
    set((st) => ({
      conversations: st.conversations.map((c) => (c.id === id ? { ...c, messages: [...c.messages, msg] } : c)),
      drafts: { ...st.drafts, [id]: '' },
    }));
    if (s.degradation >= 4) {
      set((st) => ({ queued: [...st.queued, { id: msg.id, label: opts.internal ? 'Internal note' : 'Message', run: deliver }] }));
    } else {
      setTimeout(deliver, 350);
    }
  },

  setDraft: (id, text) => set((s) => ({ drafts: { ...s.drafts, [id]: text } })),

  park: (id, reason, untilMs) =>
    set((s) => ({
      conversations: s.conversations.map((c) => (c.id === id ? { ...c, state: 'parked', parkReason: reason, parkedUntil: Date.now() + untilMs } : c)),
      activeId: s.activeId === id ? firstActive(s.conversations, id) : s.activeId,
    })),

  unpark: (id) =>
    set((s) => ({
      conversations: s.conversations.map((c) => (c.id === id ? { ...c, state: 'active', parkReason: undefined, parkedUntil: undefined } : c)),
      activeId: id,
    })),

  requestWrapUp: (id) => set({ wrapUpFor: id }),

  complete: (id, disposition, note) => {
    const conv = get().conversations.find((c) => c.id === id);
    set((s) => ({
      conversations: s.conversations.filter((c) => c.id !== id),
      activeId: s.activeId === id ? firstActive(s.conversations, id) : s.activeId,
      wrapUpFor: null,
      me: { ...s.me, handledToday: s.me.handledToday + 1 },
      notes: note ? { ...s.notes, [id]: [...(s.notes[id] ?? []), { id: uid('n'), text: `Wrap-up · ${disposition}: ${note}`, at: Date.now() }] } : s.notes,
    }));
    if (conv) bus.publish({ type: 'conversation.closed', sessionId: id, by: 'agent', at: Date.now() });
  },

  setAgentState: (state, reason) => {
    const hasWork = get().conversations.some((c) => c.state === 'active');
    const nonRoutable = !['available', 'on_interaction', 'wrap_up'].includes(state);
    if (nonRoutable && hasWork) {
      // Deferred, never silently ignored (Part VIII §8.9.1)
      set({ pendingState: { state, reason: reason ?? '' } });
      return;
    }
    set({ agentState: state, stateSince: Date.now(), stateReason: reason, pendingState: undefined });
    bus.publish({ type: 'agent.state_changed', agentId: get().me.id, state, at: Date.now() });
  },

  toggleHandover: (id, open) => set((s) => ({ handoverOpen: { ...s.handoverOpen, [id]: open ?? !s.handoverOpen[id] } })),
  markReviewed: (id) => set((s) => (s.handoverReviewed[id] ? s : { handoverReviewed: { ...s.handoverReviewed, [id]: Date.now() } })),

  setDegradation: (l) => {
    set({ degradation: l });
    if (l < 4) {
      const q = get().queued;
      if (q.length) {
        set({ queued: [] });
        q.forEach((a, i) => setTimeout(a.run, 250 + i * 200));
      }
    }
  },

  createTicket: (convId, subject, priority) => {
    const conv = get().conversations.find((c) => c.id === convId)!;
    const number = Math.max(...get().tickets.map((t) => t.number)) + 1;
    const now = Date.now();
    const t: Ticket = {
      id: uid('tkt'), number, subject, status: 'in_progress', priority, customerId: conv.customerId, organizationId: conv.organizationId,
      assignee: get().me.name, queue: conv.queue, channel: conv.channel, createdAt: now, updatedAt: now, tags: conv.tags, category: 'General',
      conversationId: convId,
      clocks: [
        { kind: 'first_response', policy: 'First response', startedAt: now, targetMs: 3_600_000, stoppedAt: now },
        { kind: 'resolution', policy: 'Resolution', startedAt: now, targetMs: 86_400_000 },
      ],
      events: [{ id: uid('ev'), at: now, author: get().me.name, kind: 'system', text: `Created from ${conv.channel.replace('_', ' ')} conversation` }],
    };
    set((s) => ({ tickets: [t, ...s.tickets], conversations: s.conversations.map((c) => (c.id === convId ? { ...c, ticketId: t.id } : c)) }));
    return t;
  },

  setTicketStatus: (ticketId, status, reason) =>
    set((s) => ({
      tickets: s.tickets.map((t) => {
        if (t.id !== ticketId) return t;
        const now = Date.now();
        const pausing = status.startsWith('pending');
        const stopping = ['resolved', 'closed', 'cancelled'].includes(status);
        return {
          ...t,
          status,
          updatedAt: now,
          clocks: t.clocks.map((c) =>
            c.stoppedAt
              ? c
              : stopping
                ? { ...c, stoppedAt: now, pausedAt: undefined }
                : pausing && c.kind !== 'customer_waiting'
                  ? { ...c, pausedAt: c.pausedAt ?? now, pauseReason: statusLabel(status) }
                  : c.pausedAt
                    ? { ...c, startedAt: c.startedAt + (now - c.pausedAt), pausedAt: undefined, pauseReason: undefined }
                    : c,
          ),
          events: [...t.events, { id: uid('ev'), at: now, author: s.me.name, kind: 'status', text: `Status → ${statusLabel(status)}${reason ? ` · ${reason}` : ''}` }],
        };
      }),
    })),

  addTicketEvent: (ticketId, kind, text) =>
    set((s) => ({
      tickets: s.tickets.map((t) =>
        t.id === ticketId
          ? {
              ...t,
              updatedAt: Date.now(),
              status: t.status === 'new' || t.status === 'open' || t.status === 'assigned' ? 'in_progress' : t.status,
              events: [...t.events, { id: uid('ev'), at: Date.now(), author: s.me.name, kind, text }],
              clocks: kind === 'public' ? t.clocks.map((c) => (c.kind === 'first_response' && !c.stoppedAt ? { ...c, stoppedAt: Date.now() } : c)) : t.clocks,
            }
          : t,
      ),
    })),

  reveal: (key) => set((s) => ({ revealed: { ...s.revealed, [key]: Date.now() + 60_000 } })),

  simulateHandover: () => {
    const base = structuredClone(seedConversations.find((c) => c.id === 'cnv_amina')!);
    const id = uid('cnv_sim');
    const now = Date.now();
    const shift = now - (base.offeredAt ?? now);
    const conv: Conversation = {
      ...base,
      id,
      workItemId: uid('wi'),
      offeredAt: now,
      waitingSince: now - 20_000,
      sla: base.sla && { ...base.sla, startedAt: now - 20_000 },
      messages: base.messages.map((m) => ({ ...m, id: uid('m'), at: m.at + shift })),
    };
    set((s) => ({ conversations: [conv, ...s.conversations.filter((c) => c.id !== 'cnv_amina' || c.state !== 'offered')] }));
  },

  ingest: (e) => {
    switch (e.type) {
      case 'handover.requested': {
        if (get().conversations.some((c) => c.id === e.conversation.id)) return;
        // The live customer replaces the fixture offer for the same person, so the demo never shows two of them.
        set((s) => ({
          conversations: [
            { ...e.conversation, state: 'offered', offeredAt: Date.now() },
            ...s.conversations.filter((c) => !(c.state === 'offered' && c.customerId === e.conversation.customerId)),
          ],
        }));
        break;
      }
      case 'widget.customer_message': {
        set((s) => ({
          conversations: s.conversations.map((c) =>
            c.id === e.sessionId
              ? {
                  ...c,
                  messages: c.messages.some((m) => m.id === e.message.id) ? c.messages : [...c.messages, e.message],
                  unread: s.activeId === c.id ? 0 : c.unread + 1,
                  waitingSince: c.waitingSince ?? Date.now(),
                  sla: c.state === 'active' ? { kind: 'next_response', policy: 'Premium chat · 2 min', startedAt: Date.now(), targetMs: 120_000 } : c.sla,
                }
              : c,
          ),
        }));
        break;
      }
      case 'conversation.closed': {
        if (e.by === 'customer')
          set((s) => ({
            conversations: s.conversations.map((c) => (c.id === e.sessionId ? { ...c, messages: [...c.messages, sys('Customer ended the chat')] } : c)),
          }));
        break;
      }
      case 'demo.reset':
        set((s) => ({ conversations: s.conversations.filter((c) => !c.id.startsWith('live_')) }));
        break;
    }
  },
}));

function sys(text: string): Message {
  return { id: uid('sys'), role: 'system', text, at: Date.now() };
}

function firstActive(list: Conversation[], except: string) {
  return list.find((c) => c.id !== except && c.state === 'active')?.id ?? null;
}

const replyIndex: Record<string, number> = {};
function scheduleReply(id: string) {
  if (id.startsWith('live_')) return; // a real person is typing in the widget tab
  const key = id.startsWith('cnv_sim') ? 'cnv_amina' : id;
  const pool = REPLIES[key];
  if (!pool) return;
  const i = replyIndex[id] ?? 0;
  if (i >= pool.length) return;
  replyIndex[id] = i + 1;
  const { setState } = useDesk;
  replyTimers.push(
    setTimeout(() => setState((s) => ({ typing: { ...s.typing, [id]: true } })), 1800),
    setTimeout(() => {
      setState((s) => ({
        typing: { ...s.typing, [id]: false },
        conversations: s.conversations.map((c) =>
          c.id === id
            ? {
                ...c,
                messages: [...c.messages, { id: uid('m'), role: 'customer', text: pool[i], at: Date.now() }],
                unread: s.activeId === id ? 0 : c.unread + 1,
                waitingSince: Date.now(),
                sla: { kind: 'next_response', policy: c.sla?.policy ?? 'Next response', startedAt: Date.now(), targetMs: 120_000 },
                sentiment: [...c.sentiment, Math.min(0.6, (c.sentiment[c.sentiment.length - 1] ?? 0) + 0.25)],
              }
            : c,
        ),
      }));
    }, 4200),
  );
}

export function statusLabel(s: TicketStatus) {
  return s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

export const selectWorkable = (s: State) => s.conversations.filter(workable);
export const teamAgents = agents;

/** Urgency order for the stack: customer waiting, SLA remaining, priority, VIP. */
export function urgency(c: Conversation, now: number) {
  let u = c.priority;
  if (c.waitingSince) u += Math.min(40, (now - c.waitingSince) / 6000);
  if (c.sla && !c.sla.stoppedAt && !c.sla.pausedAt) {
    const frac = (c.sla.targetMs - (now - c.sla.startedAt)) / c.sla.targetMs;
    if (frac < 0.25) u += 30;
  }
  return u;
}

// hook up the demo bus once
// The cross-tab demo bus is demo mode only; live mode is driven by the platform socket (live.ts).
if (!LIVE) bus.subscribe((e) => useDesk.getState().ingest(e));
export function catchUpFromBus() {
  if (LIVE) return;
  const log = bus.history();
  const closed = new Set(log.filter((e) => e.type === 'conversation.closed').map((e) => (e as { sessionId: string }).sessionId));
  for (const e of log) {
    if (e.type === 'handover.requested' && !closed.has(e.sessionId)) useDesk.getState().ingest(e);
  }
}
export function clearReplyTimers() {
  replyTimers.forEach(clearTimeout);
  replyTimers = [];
}
