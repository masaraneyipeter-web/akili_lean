/**
 * Provisional front-end domain types.
 *
 * These mirror the blueprint (Part 0 §0.8 work item, §0.9 language tiers, Part VIII
 * Handover Context Package, Annex A ticket lifecycle). When `packages/contracts`
 * exists, these are replaced by the generated types; the field names were chosen
 * to match the contract vocabulary so the swap is mechanical.
 */

export type Channel = 'web_chat' | 'whatsapp' | 'email';
export type Tier = 'T1' | 'T2' | 'T3' | 'T4';

export interface Language {
  code: string; // BCP-47
  name: string;
  tier_text: Tier;
  tier_stt: Tier;
  tier_tts: Tier;
  rtl?: boolean;
  enabled: boolean;
}

export type AgentState =
  | 'offline'
  | 'available'
  | 'on_interaction'
  | 'wrap_up'
  | 'break'
  | 'lunch'
  | 'meeting'
  | 'training'
  | 'coaching'
  | 'admin'
  | 'offline_forced';

export type WorkItemState =
  | 'pending'
  | 'offered'
  | 'assigned'
  | 'active'
  | 'parked'
  | 'wrapping'
  | 'done'
  | 'abandoned';

export type VerificationState = 'verified' | 'partial' | 'unverified';

export interface Verification {
  state: VerificationState;
  method?: string;
  at?: number;
  expiresAt?: number;
  missing?: string;
}

export interface Organization {
  id: string;
  name: string;
  short: string;
  vertical: string;
  country: string;
  color: string; // brand swatch, used so an agent never mis-brands a reply
}

export interface Customer {
  id: string;
  organizationId: string;
  name: string;
  initials: string;
  segment: 'Standard' | 'Premium' | 'VIP' | 'SME';
  vip: boolean;
  tenureMonths: number;
  language: string; // BCP-47
  dialect?: string;
  city: string;
  country: string;
  maskedPhone: string;
  maskedEmail: string;
  maskedId: string;
  ltvBand: 'Low' | 'Medium' | 'High';
  consent: { marketing: boolean; whatsapp: boolean; recording: boolean; updatedAt: number };
  contactability?: string;
  accessibility?: string;
  tags: string[];
  verification: Verification;
  matchConfidence: number; // identity-resolution confidence
  matchBasis: string;
  riskFlags: string[];
}

export type Role = 'customer' | 'ai_agent' | 'human_agent' | 'system';

export interface Citation {
  articleId: string;
  title: string;
  anchor: string;
  version: number;
}

export interface Message {
  id: string;
  role: Role;
  author?: string;
  text: string;
  at: number;
  kind?: 'disclosure' | 'transition' | 'handover_marker' | 'note' | 'tool' | 'template';
  confidence?: number;
  model?: string;
  promptVersion?: string;
  citations?: Citation[];
  attachments?: { name: string; size: string }[];
  internal?: boolean;
  quickReplies?: string[];
  status?: 'sending' | 'sent' | 'delivered' | 'read' | 'failed';
  /** Why the channel did not deliver it (live mode). */
  deliveryError?: string;
}

export interface ToolCall {
  id: string;
  tool: string;
  tier: 0 | 1 | 2 | 3 | 4;
  params: Record<string, string>;
  result: string;
  latencyMs: number;
  success: boolean;
  sideEffect: boolean;
  blockedReason?: string;
  at: number;
}

export interface SummarySlots {
  wants: string;
  established: { fact: string; provenance: string }[];
  attempted: string[];
  failed: string[];
  outstanding: string[];
}

export interface HandoverPackage {
  version: string;
  generatedAt: number;
  promptVersion: string;
  hash: string;
  completeness: number; // 0..1 against required field set
  reasonCode: string;
  reasonText: string;
  preEmptive: boolean;
  summary: SummarySlots;
  intents: { name: string; confidence: number; primary?: boolean }[];
  sentiment: number[]; // per customer turn, -1..1
  sentimentInflections?: { index: number; note: string }[];
  auth: { level: VerificationState; method: string; at?: number; expiresAt?: number; stepUpNeeded?: string };
  tools: ToolCall[];
  knowledgeOffered: { title: string; version: number; alreadyTried: boolean }[];
  nextAction: { text: string; basis: string; confidence: number };
  compliance: string[];
  language: { detected: string; dialect?: string; tier: Tier; modality: 'text' | 'voice'; translation: boolean };
  priorEscalations: { at: number; reason: string; outcome: string; sameIntent: boolean }[];
  slice: { label: string; value: string; warn?: boolean }[];
}

export type SlaKind = 'first_response' | 'next_response' | 'resolution' | 'customer_waiting';

export interface SlaClock {
  kind: SlaKind;
  policy: string;
  startedAt: number;
  targetMs: number;
  pausedAt?: number;
  pauseReason?: string;
  stoppedAt?: number;
  /** Live mode: the clock runs on a business-hours calendar, and stops for the day at closesAt. */
  businessHours?: boolean;
  closesAt?: number;
}

export interface Conversation {
  id: string;
  workItemId: string;
  channel: Channel;
  /** The channel connection (live mode: WhatsApp templates are per number). */
  channelConnectionId?: string;
  customerId: string;
  organizationId: string;
  queue: string;
  subject?: string;
  state: WorkItemState;
  priority: number;
  language: string;
  messages: Message[];
  handover?: HandoverPackage;
  sla?: SlaClock;
  sentiment: number[];
  compliance: string[];
  unread: number;
  waitingSince?: number; // customer waiting on agent
  offeredAt?: number;
  offerTimeoutMs?: number;
  parkedUntil?: number;
  parkReason?: string;
  whatsappWindowClosesAt?: number;
  aiDraft?: { text: string; citations: Citation[]; createdAt: number };
  ticketId?: string;
  tags: string[];
  concurrencyCost: number;
  aiHandled: boolean;
}

export type TicketStatus =
  | 'new'
  | 'open'
  | 'assigned'
  | 'in_progress'
  | 'pending_customer'
  | 'pending_internal'
  | 'pending_third_party'
  | 'escalated'
  | 'resolved'
  | 'closed'
  | 'reopened'
  | 'cancelled';

export type Priority = 'low' | 'normal' | 'high' | 'urgent';

export interface TicketEvent {
  id: string;
  at: number;
  author: string;
  kind: 'public' | 'internal' | 'status' | 'system';
  text: string;
}

export interface Ticket {
  id: string;
  number: number;
  subject: string;
  status: TicketStatus;
  priority: Priority;
  customerId: string;
  organizationId: string;
  assignee?: string;
  queue: string;
  channel: Channel;
  createdAt: number;
  updatedAt: number;
  tags: string[];
  category: string;
  conversationId?: string;
  clocks: SlaClock[];
  events: TicketEvent[];
  externalRef?: string;
}

export interface Agent {
  id: string;
  name: string;
  initials: string;
  team: string;
  role: 'agent' | 'team_leader' | 'supervisor' | 'admin';
  state: AgentState;
  stateSince: number;
  stateReason?: string;
  occupancy: number; // 0..1
  skills: string[];
  languages: string[];
  handledToday: number;
  ahtSec: number;
  csat: number;
  active: { conversationId: string; channel: Channel; customer: string; sentiment: number }[];
  capacityUsed: number; // 0..1 of capacity units
  rttMs: number;
  degradation: 0 | 1 | 2 | 3 | 4 | 5;
  adherence: number;
}

export interface Queue {
  id: string;
  name: string;
  channel: Channel | 'mixed';
  organizationId: string;
  waiting: number;
  longestWaitSec: number;
  slaPct: number;
  slaTarget: number; // e.g. 0.8 in 60 s
  slaThresholdSec: number;
  agentsAvailable: number;
  agentsStaffed: number;
  handled: number;
  abandoned: number;
  aiContainment: number;
  skills: string[];
  languages: string[];
  overflowTo?: string;
  hours: string;
}

export interface Article {
  id: string;
  kb: string;
  title: string;
  version: number;
  updatedAt: number;
  status: 'published' | 'draft' | 'review';
  language: string;
  excerpt: string;
  body: { heading: string; text: string }[];
  views: number;
  helpful: number;
}

export interface CannedResponse {
  id: string;
  shortcut: string;
  title: string;
  text: string; // with {{placeholders}}
  scope: 'tenant' | 'organization';
}

export interface Disposition {
  id: string;
  label: string;
  children?: Disposition[];
}

export interface TimelineEntry {
  id: string;
  at: number;
  channel: Channel | 'ticket';
  title: string;
  outcome: string;
  handledBy: string;
  sentiment?: number;
}
