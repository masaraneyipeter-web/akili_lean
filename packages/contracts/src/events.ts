/**
 * Event registry — Part 0 §0.7. Every event type the platform emits is listed here and nowhere else.
 * Type format: akili.<domain>.<entity>.<action>, lower snake, past tense, exactly four segments.
 */

export const EVENT_DOMAINS = [
  'conversation', 'voice', 'email', 'ticket', 'customer', 'routing', 'agent', 'ai', 'speech', 'language',
  'knowledge', 'workflow', 'sla', 'qa', 'survey', 'wfm', 'gamification', 'campaign', 'billing', 'identity',
  'config', 'compliance', 'integration', 'analytics', 'platform',
] as const;

export const EVENT_TYPES = [
  // conversation
  'akili.conversation.conversation.created',
  'akili.conversation.message.received',
  'akili.conversation.message.sent',
  'akili.conversation.conversation.closed',
  'akili.conversation.ticket_decision.recorded',
  // email
  'akili.email.message.ingested',
  'akili.email.thread.matched',
  // routing
  'akili.routing.work_item.enqueued',
  'akili.routing.work_item.assigned',
  'akili.routing.work_item.rejected',
  'akili.routing.queue.overflowed',
  'akili.routing.coverage.unavailable',
  // agent (svc-presence)
  'akili.agent.state.changed',
  'akili.agent.capacity.exhausted',
  // ai
  'akili.ai.session.started',
  'akili.ai.turn.completed',
  'akili.ai.tool_call.executed',
  'akili.ai.confidence.below_threshold',
  'akili.ai.handover.requested',
  'akili.ai.resolution.claimed',
  'akili.ai.guardrail.triggered',
  'akili.ai.disclosure.delivered',
  // ticket
  'akili.ticket.ticket.created',
  'akili.ticket.ticket.status_changed',
  'akili.ticket.ticket.assigned',
  'akili.ticket.ticket.escalated',
  'akili.ticket.ticket.resolved',
  // sla
  'akili.sla.timer.started',
  'akili.sla.timer.paused',
  'akili.sla.breach.imminent',
  'akili.sla.breach.occurred',
  // customer
  'akili.customer.consent.changed',
  'akili.customer.profile.merged',
  // compliance
  'akili.compliance.signal.detected',
  // billing
  'akili.billing.resolution.provisional',
  'akili.billing.resolution.finalised',
  'akili.billing.resolution.disputed',
  'akili.billing.resolution.adjusted',
  // survey
  'akili.survey.response.received',
  // language
  'akili.language.tier.changed',
] as const;

export type EventType = (typeof EVENT_TYPES)[number];

/** CloudEvents 1.0 envelope with the AKILI extensions (Part 0 §0.7). */
export interface CloudEvent<T = unknown> {
  specversion: '1.0';
  id: string; // ULID
  source: string; // canonical service name
  type: EventType;
  time: string; // RFC3339 UTC
  subject: string;
  datacontenttype: 'application/json';
  dataschema: string;
  tenantid: string;
  organizationid: string;
  traceid?: string;
  correlationid?: string;
  causationid?: string;
  schemaversion: string;
  jurisdiction?: string;
  data: T;
}

const SEGMENT = /^[a-z][a-z0-9_]*$/;
/** State words Part 0 §0.7 itself uses in place of a past-tense verb. Part 0 wins over the rule of thumb. */
const STATE_ACTIONS = ['provisional', 'imminent', 'unavailable', 'below_threshold'];

/** Returns the reasons a type string is malformed, or [] if it is well-formed. */
export function eventTypeProblems(type: string): string[] {
  const parts = type.split('.');
  const out: string[] = [];
  if (parts.length !== 4) out.push(`expected 4 segments, got ${parts.length}`);
  if (parts[0] !== 'akili') out.push('must start with "akili"');
  if (parts[1] && !(EVENT_DOMAINS as readonly string[]).includes(parts[1])) out.push(`unknown domain "${parts[1]}"`);
  for (const p of parts) if (!SEGMENT.test(p)) out.push(`segment "${p}" is not lower snake case`);
  const entity = parts[2] ?? '';
  if (entity.endsWith('s') && !entity.endsWith('ss') && entity !== 'status') out.push(`entity "${entity}" looks plural`);
  const action = parts[3] ?? '';
  if (!/ed$/.test(action) && !/(^|_)(sent|held)$/.test(action) && !STATE_ACTIONS.includes(action))
    out.push(`action "${action}" is not past tense`);
  return out;
}

/**
 * Normalised token set. Two types with the same set are a near-miss collision: this is what makes
 * `akili.ticket.status.changed` collide with `akili.ticket.ticket.status_changed` (Part 0 §0.7).
 */
export function eventTypeTokens(type: string): string {
  return [...new Set(type.split('.').slice(1).flatMap((p) => p.split('_')))].sort().join(' ');
}
