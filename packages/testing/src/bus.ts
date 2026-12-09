/**
 * Demo bus — stands in for `svc-realtime` so the four apps can show one live
 * journey across browser tabs (widget → AI → handover → agent desktop →
 * supervisor). Same-origin only: BroadcastChannel between tabs, plus a small
 * localStorage log so a tab opened later can catch up.
 *
 * NOT a design for the real transport — Part VIII §8.2.3 specifies one
 * multiplexed WebSocket per agent session. This exists only for the demo.
 */
import type { AgentState, Conversation, Message } from './domain';

export type BusEvent =
  | { type: 'widget.session_started'; sessionId: string; customerName: string; at: number }
  | { type: 'widget.customer_message'; sessionId: string; message: Message }
  | { type: 'widget.ai_message'; sessionId: string; message: Message }
  | { type: 'handover.requested'; sessionId: string; conversation: Conversation }
  | { type: 'agent.accepted'; sessionId: string; agentName: string; at: number }
  | { type: 'agent.typing'; sessionId: string; typing: boolean }
  | { type: 'agent.message'; sessionId: string; message: Message }
  | { type: 'conversation.closed'; sessionId: string; by: 'agent' | 'customer'; at: number }
  | { type: 'agent.state_changed'; agentId: string; state: AgentState; at: number }
  | { type: 'demo.reset'; at: number };

type Listener = (e: BusEvent) => void;

const CHANNEL = 'akili-demo-bus';
const LOG_KEY = 'akili-demo-log';
const LOG_CAP = 200;

const listeners = new Set<Listener>();
let channel: BroadcastChannel | null = null;

function ensureChannel() {
  if (channel || typeof BroadcastChannel === 'undefined') return;
  try {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = (ev: MessageEvent<BusEvent>) => listeners.forEach((l) => l(ev.data));
  } catch {
    channel = null;
  }
}

function readLog(): BusEvent[] {
  try {
    return JSON.parse(localStorage.getItem(LOG_KEY) ?? '[]') as BusEvent[];
  } catch {
    return [];
  }
}

function appendLog(e: BusEvent) {
  try {
    const log = e.type === 'demo.reset' ? [] : [...readLog(), e].slice(-LOG_CAP);
    localStorage.setItem(LOG_KEY, JSON.stringify(log));
  } catch {
    /* storage unavailable (sandboxed frame) — live events still flow */
  }
}

export const bus = {
  publish(e: BusEvent) {
    ensureChannel();
    appendLog(e);
    try {
      channel?.postMessage(e);
    } catch {
      /* ignore */
    }
    listeners.forEach((l) => l(e)); // same-tab listeners
  },
  subscribe(l: Listener) {
    ensureChannel();
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
  /** Events since the last reset — lets a late-opened tab catch up. */
  history(): BusEvent[] {
    return readLog();
  },
  reset() {
    bus.publish({ type: 'demo.reset', at: Date.now() });
  },
};
