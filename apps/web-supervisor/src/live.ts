/**
 * Live mode for the Supervisor: the floor comes from GET /v1/supervisor/floor (polled every 5 s and
 * re-read when the staff socket reports a change), reports from GET /v1/reports/facts. Demo mode
 * (no VITE_AKILI_API) never loads this module.
 *
 * The fixture arrays the pages read (organisations, approvals, escalations, alert rules, report facts,
 * tickets) are emptied or refilled in place, so no made-up record is ever shown next to a real one.
 * Anything the platform does not measure is NaN (rendered "—"), never a plausible-looking number.
 */
import { api, ApiError, connectStream, getMe, type Me } from '@akili/client';
import {
  agents as fixtureAgents,
  alertRules,
  approvalItems,
  escalations,
  factRows,
  handoverReasonLabel,
  liveConversations,
  ORG_IDS,
  organizations,
  queueLive,
  tenant,
  ticketFacts,
  yesterdayHourly,
  type AgentState,
  type Channel,
  type FactRow,
  type HandoverReason,
  type LiveConversation,
  type Message,
} from '@akili/testing';
import { toast } from '@akili/ui';
import { SUPERVISOR } from './lib/constants';
import { useLive, type LiveAgent, type LiveQueue } from './store/live';

/* ------------------------------------------------------------ server shapes */
interface FloorQueue {
  id: string; name: string; organization_id: string; channels: string[] | null; language: string | null;
  waiting: number; longest_wait_s: number | null; oldest_at: string | null; active: number; waits: number[] | null;
  agents_available: number; agents_staffed: number; agents_total: number;
  offered: number | null; handled: number | null; abandoned: number | null; sl_eligible: number | null; sl_met: number | null; asa_s: number | null;
  ai: { eligible: number; contained: number; handovers: number; active: number };
}
interface FloorAgent {
  id: string; name: string; email: string; role: string; languages: string[] | null; capacity: number | string; organization_id: string;
  state: string; reason: string | null; pending_state: string | null; state_since: string; organization_ids: string[] | null; online: boolean;
  load: number; handledToday: number; ahtSec: number; active: { conversationId: string; channel: string | null; customer: string }[];
}
interface FloorConversation {
  id: string; organizationId: string; channel: string; customerId: string; customerName: string; aiLed: boolean; handedOver: boolean;
  assignedUserId: string | null; agentName?: string; queueId: string | null; language: string; startedAt: number; updatedAt: number;
  sentiment: number[]; complianceFlags: string[]; reasonCode: string | null; messages: Message[];
}
interface Floor { at: number; slThresholdSec: number; queues: FloorQueue[]; agents: FloorAgent[]; conversations: FloorConversation[] }

/* ------------------------------------------------------------------ helpers */
const SL_TARGET = 0.8;
const FRAME_CAP = 24;
const ratio = (a: number, b: number) => (b > 0 ? a / b : NaN);
const n = (v: unknown) => Number(v ?? 0) || 0;
const channelOf = (c: string | null | undefined): Channel => (c === 'whatsapp' || c === 'email' ? c : 'web_chat');
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('') || '?';
const ROLE_LABEL: Record<string, string> = { agent: 'Agent', supervisor: 'Supervisor', admin: 'Administrator' };

function adaptQueue(q: FloorQueue, slThresholdSec: number): LiveQueue {
  const channels = q.channels ?? [];
  const waiting = n(q.waiting);
  return {
    id: q.id, name: q.name, organizationId: q.organization_id,
    channel: channels.length === 1 ? channelOf(channels[0]) : 'mixed',
    waiting, longestWaitSec: n(q.longest_wait_s),
    oldestAt: waiting > 0 && q.oldest_at ? new Date(q.oldest_at).getTime() : Date.now(),
    slaPct: ratio(n(q.sl_met), n(q.sl_eligible)), slMet: n(q.sl_met), slEligible: n(q.sl_eligible),
    slaTarget: SL_TARGET, slaThresholdSec: slThresholdSec,
    agentsAvailable: n(q.agents_available), agentsStaffed: n(q.agents_staffed),
    offered: n(q.offered), handled: n(q.handled), abandoned: n(q.abandoned), asaSec: n(q.asa_s),
    aiContainment: ratio(n(q.ai.contained), n(q.ai.eligible)),
    aiActive: n(q.ai.active), aiEligible: n(q.ai.eligible), aiContained: n(q.ai.contained), aiHandovers: n(q.ai.handovers),
    // Not measured by the platform: CSAT, callbacks, overflow, at-risk scoring, required skills, business hours.
    csatResponses: 0, csatSatisfied: 0, callbacksOutstanding: NaN, overflow: [], atRisk: [], skills: [],
    languages: q.language ? [q.language] : [], hours: 'Always open (business hours are not enforced yet)',
    waitBuckets: [], waitSecs: (q.waits ?? []).map(n),
    baseSla: 0, baseAi: 0,
  };
}

function adaptAgent(a: FloorAgent, convs: FloorConversation[]): LiveAgent {
  const capacity = n(a.capacity) || 1;
  const load = n(a.load) / capacity;
  const orgIds = a.organization_ids?.length ? a.organization_ids : [a.organization_id];
  return {
    id: a.id, name: a.name, initials: initials(a.name), team: ROLE_LABEL[a.role] ?? a.role,
    role: a.role === 'admin' ? 'admin' : a.role === 'supervisor' ? 'supervisor' : 'agent',
    state: a.state as AgentState, stateSince: new Date(a.state_since).getTime(), stateReason: a.reason ?? undefined,
    occupancy: load, capacityUsed: load, skills: [], languages: a.languages ?? [],
    handledToday: n(a.handledToday), ahtSec: n(a.ahtSec), csat: NaN,
    active: a.active.map((x) => {
      const s = convs.find((c) => c.id === x.conversationId)?.sentiment ?? [];
      return { conversationId: x.conversationId, channel: channelOf(x.channel), customer: x.customer, sentiment: s.length ? n(s[s.length - 1]) : NaN };
    }),
    rttMs: NaN, degradation: 0, adherence: NaN, online: a.online,
    orgIds, baseOcc: load, baseRtt: NaN,
    pending: a.pending_state ? { state: a.pending_state as AgentState, reason: a.reason ?? '' } : undefined,
  };
}

function adaptConversation(c: FloorConversation, queueName: Map<string, string>): LiveConversation {
  const mode = c.aiLed && !c.handedOver && !c.assignedUserId ? 'ai' : !c.assignedUserId ? 'waiting' : 'human';
  return {
    id: c.id, workItemId: '', channel: channelOf(c.channel), customerId: c.customerId, organizationId: c.organizationId,
    queue: c.queueId ? queueName.get(c.queueId) ?? 'Queue' : mode === 'ai' ? 'AI agent · not queued' : 'Not queued',
    state: mode === 'waiting' ? 'pending' : 'active', priority: NaN, language: c.language || 'en',
    messages: c.messages ?? [], sentiment: (c.sentiment ?? []).map(n), compliance: c.complianceFlags ?? [], unread: 0, tags: [],
    concurrencyCost: NaN, aiHandled: c.aiLed, customerName: c.customerName, mode,
    agentName: c.agentName, agentId: c.assignedUserId ?? undefined, startedAt: c.startedAt,
    aiAgent: c.aiLed ? 'AI agent' : undefined,
  };
}

/* ------------------------------------------------------------- the floor */
let polling = false;
let pollAgain = false;

async function pollFloor() {
  if (polling) { pollAgain = true; return; }
  polling = true;
  try {
    const f = await api<Floor>('GET', '/v1/supervisor/floor');
    const queueName = new Map(f.queues.map((q) => [q.id, q.name]));
    const queues = f.queues.map((q) => adaptQueue(q, f.slThresholdSec));
    // The agent monitor lists people who take work: agents, plus anyone else holding a conversation now.
    const agents = f.agents.filter((a) => a.role === 'agent' || a.active.length > 0).map((a) => adaptAgent(a, f.conversations));
    const conversations = f.conversations.map((c) => adaptConversation(c, queueName));
    useLive.setState((s) => ({
      seq: s.seq + 1, updatedAt: Date.now(), queues, agents, conversations,
      frames: [...(s.seq === 0 ? [] : s.frames.slice(-(FRAME_CAP - 1))), queues],
    }));
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 401)) console.warn('[supervisor] floor poll failed', { status: (e as ApiError).status });
  } finally {
    polling = false;
    if (pollAgain) { pollAgain = false; void pollFloor(); }
  }
}

/** Actions with a backend become requests; the others are disabled in the UI and refuse here. */
function installActions() {
  const unavailable = () => toast('Not available in this deployment yet', { tone: 'warn' });
  useLive.setState({
    tick: () => void pollFloor(),
    setAgentState: (id, state, reason) => {
      const server = state === 'offline_forced' ? 'offline' : state;
      useLive.setState((s) => ({ agents: s.agents.map((a) => (a.id === id ? { ...a, state: server, stateSince: Date.now(), stateReason: reason, pending: undefined } : a)) }));
      api('PUT', `/v1/agents/${encodeURIComponent(id)}/state`, { state: server, reason })
        .catch((e: ApiError) => toast('Could not change the agent’s state', { tone: 'warn', body: e.message }))
        .finally(() => void pollFloor());
      return 'applied';
    },
    pullBack: unavailable,
    reassign: unavailable,
    flagQa: unavailable,
    applyBus: () => {},
  });
}

/* ----------------------------------------------------------------- reports */
const REASON_MAP: Record<string, HandoverReason> = {
  human_requested: 'explicit_request', customer_requested: 'explicit_request',
  low_confidence: 'low_confidence', ungrounded_answer: 'low_confidence', no_grounded_reply: 'low_confidence', no_answer_in_knowledge: 'low_confidence',
  customer_distressed: 'sentiment',
  vulnerability: 'compliance_interrupt', complaint: 'compliance_interrupt', legal_or_regulatory: 'compliance_interrupt', fraud_or_safety: 'compliance_interrupt',
  card_number_in_reply: 'compliance_interrupt',
  ai_error: 'tool_failure', ai_unavailable: 'tool_failure', ai_budget_exhausted: 'tool_failure',
  ai_provider_spend_limit: 'tool_failure', ai_provider_billing: 'tool_failure',
  too_many_steps: 'loop_detected', repeated_failure: 'loop_detected',
  needs_account_action: 'tier3_tool', needs_decision_or_exception: 'tier3_tool',
};

/** How many days of facts are loaded: 30 shown, plus the 30 before them for comparisons. */
export const REPORT_DAYS = 60;

async function loadFacts() {
  const r = await api<{ rows: (Omit<FactRow, 'reasons'> & { reasons: Record<string, number> })[] }>('GET', `/v1/reports/facts?days=${REPORT_DAYS}`);
  const rows: FactRow[] = r.rows.map((row) => {
    const reasons = Object.fromEntries(Object.keys(handoverReasonLabel).map((k) => [k, 0])) as Record<HandoverReason, number>;
    for (const [code, count] of Object.entries(row.reasons ?? {})) reasons[REASON_MAP[code] ?? 'out_of_policy'] += n(count);
    return { ...row, reasons };
  });
  factRows.splice(0, factRows.length, ...rows);
}

/* ------------------------------------------------------------------- start */
/** Loads the signed-in supervisor, the organisations, the floor and the report facts, then opens the socket. */
let started: Promise<Me> | null = null;
export function startLive(): Promise<Me> {
  // StrictMode runs effects twice in development: one floor poller and one socket, whatever happens.
  started ??= boot().catch((e) => { started = null; throw e; });
  return started;
}

async function boot(): Promise<Me> {
  const me = await getMe();

  tenant.name = me.tenant.name;
  tenant.kind = '';
  tenant.cell = '';
  organizations.splice(0, organizations.length, ...me.organizations.filter((o) => !o.isRoot).map((o) => ({
    id: o.id, name: o.name, short: o.name.split(' ')[0]!, vertical: '', country: '', color: o.brandColor ?? '#64748b',
  })));
  (ORG_IDS as unknown as string[]).splice(0, ORG_IDS.length, ...organizations.map((o) => o.id));
  Object.assign(SUPERVISOR, { id: me.user.id, name: me.user.name, initials: initials(me.user.name), role: ROLE_LABEL[me.user.role] ?? me.user.role, team: '' });

  // Pages without a backend show "not available"; their fixtures must never leak into counts.
  for (const list of [approvalItems, escalations, alertRules, liveConversations, queueLive, fixtureAgents, yesterdayHourly, ticketFacts] as unknown[][]) list.splice(0);
  factRows.splice(0);

  installActions();
  useLive.setState({ seq: 0, queues: [], agents: [], conversations: [], frames: [] });
  await Promise.all([pollFloor(), loadFacts()]);

  // Floor changes arrive as socket frames: re-read the floor (debounced) instead of patching it.
  let t: ReturnType<typeof setTimeout> | undefined;
  connectStream(() => {
    clearTimeout(t);
    t = setTimeout(() => void pollFloor(), 400);
  }, (st) => {
    if (st === 'open') void pollFloor();
  });
  return me;
}
