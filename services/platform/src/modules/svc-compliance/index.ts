import type { TenantContext, Tx } from '../../lib/db';
import { emit } from '../../lib/events';
import { addMessage } from '../svc-conversation';

/**
 * svc-compliance (lean slice): the AI-disclosure ledger. The customer is told they are talking to an
 * AI before the AI's first message in every conversation, and the delivery is recorded (append-only).
 */
export async function ensureDisclosure(tx: Tx, ctx: TenantContext, conv: { id: string; organization_id: string; channel: string }, text: string) {
  const done = await tx.query(`select 1 from app.disclosure_record where conversation_id = $1 limit 1`, [conv.id]);
  if (done.rows[0]) return false;
  await addMessage(tx, ctx, { conversationId: conv.id, role: 'system', kind: 'disclosure', body: text });
  await tx.query(`insert into app.disclosure_record (tenant_id, organization_id, conversation_id, channel, text) values ($1,$2,$3,$4,$5)`,
    [ctx.tenantId, conv.organization_id, conv.id, conv.channel, text]);
  await emit(tx, ctx, { type: 'akili.ai.disclosure.delivered', source: 'svc-compliance', subject: conv.id, organizationId: conv.organization_id,
    data: { conversationId: conv.id, channel: conv.channel } });
  return true;
}
