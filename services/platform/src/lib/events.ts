import type { EventType } from '@akili/contracts';
import { EVENT_TYPES } from '@akili/contracts';
import type { TenantContext, Tx } from './db';
import { ulid } from './ids';

export interface EmitInput {
  type: EventType;
  source: string; // canonical service name
  subject: string;
  organizationId: string;
  data: Record<string, unknown>;
}

/** Writes the event to the transactional outbox in the caller's transaction (Part 0 §0.7). */
export async function emit(tx: Tx, ctx: TenantContext, e: EmitInput): Promise<string> {
  if (!(EVENT_TYPES as readonly string[]).includes(e.type)) throw new Error(`unregistered event type ${e.type}`);
  const id = ulid();
  await tx.query(
    `insert into app.outbox (id, tenant_id, organization_id, type, source, subject, data, trace_id)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [id, ctx.tenantId, e.organizationId, e.type, e.source, e.subject, e.data, ctx.traceId ?? null],
  );
  await tx.query(`select pg_notify('akili_outbox', $1)`, [id]);
  return id;
}

export interface DispatchedEvent {
  id: string;
  tenantId: string;
  organizationId: string;
  type: EventType;
  source: string;
  subject: string;
  data: Record<string, any>;
  traceId?: string;
  time: string;
}

type Handler = (e: DispatchedEvent) => Promise<void> | void;
const handlers = new Map<string, { name: string; fn: Handler }[]>();

/** Subscribes an in-process consumer. Consumers must be idempotent on e.id. Use '*' for every type. */
export function on(type: EventType | '*', name: string, fn: Handler) {
  // Registering the same name again replaces it (an app built twice in one process does not double-deliver).
  handlers.set(type, [...(handlers.get(type) ?? []).filter((h) => h.name !== name), { name, fn }]);
}

export function handlersFor(type: string) {
  return [...(handlers.get(type) ?? []), ...(handlers.get('*') ?? [])];
}
