import { timingSafeEqual } from 'node:crypto';
import type { FastifyBaseLogger, FastifyInstance, FastifyRequest } from 'fastify';
import { hmacHex, openSecret } from '../../lib/crypto';
import { systemQuery, withTenant, type TenantContext } from '../../lib/db';
import { forbidden } from '../../lib/errors';
import { on } from '../../lib/events';
import { enqueue, handleJob } from '../../lib/jobs';
import { markSent, pendingOutbound, setDeliveryStatus } from '../svc-conversation';
import { realtime } from '../svc-realtime';
import { ingestInbound } from './index';

/**
 * WhatsApp connector: Meta's WhatsApp Cloud API directly (no BSP fee). One Meta app serves every
 * tenant; each connection is one business phone number (its phone_number_id is the address), with its
 * own access token sealed in secret_ciphertext.
 *
 *   Inbound:  GET/POST /v1/channels/whatsapp/webhook (Meta verify handshake; signed deliveries).
 *   Outbound: message.sent → job whatsapp.send → Graph API; retried with backoff on 5xx and network errors.
 *   Statuses: sent → delivered → read, or failed with Meta's reason, shown to the agent live.
 */

export const env = {
  verifyToken: () => process.env.WHATSAPP_VERIFY_TOKEN || '',
  appSecret: () => process.env.WHATSAPP_APP_SECRET || '',
  graphUrl: () => (process.env.WHATSAPP_GRAPH_URL || 'https://graph.facebook.com/v23.0').replace(/\/$/, ''),
};

interface Conn { connectionId: string; tenantId: string; organizationId: string; defaultQueueId: string | null; config: any }

async function resolveNumber(phoneNumberId: string): Promise<Conn | null> {
  const r = (await systemQuery(`select * from platform.resolve_channel_connection('whatsapp', $1)`, [phoneNumberId])).rows[0];
  return r ? { connectionId: r.connection_id, tenantId: r.tenant_id, organizationId: r.organization_id, defaultQueueId: r.default_queue_id, config: r.config ?? {} } : null;
}

function verifySignature(req: FastifyRequest) {
  const secret = env.appSecret();
  if (!secret) throw forbidden('WhatsApp is not configured on this server');
  const got = String(req.headers['x-hub-signature-256'] ?? '');
  const want = `sha256=${hmacHex(secret, (req as { rawBody?: string }).rawBody ?? '')}`;
  if (got.length !== want.length || !timingSafeEqual(Buffer.from(got), Buffer.from(want))) throw forbidden('Bad webhook signature');
}

/** Text for one inbound WhatsApp message, plus attachment metadata for media (fetched on demand, not stored). */
function inboundText(m: any): { text: string; attachments?: unknown[] } {
  switch (m.type) {
    case 'text': return { text: String(m.text?.body ?? '') };
    case 'button': return { text: String(m.button?.text ?? m.button?.payload ?? '') };
    case 'interactive': return { text: String(m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? '[Interactive reply]') };
    case 'location': return { text: `[Location] ${m.location?.name ?? ''} ${m.location?.latitude ?? ''},${m.location?.longitude ?? ''}`.trim() };
    case 'image': case 'video': case 'audio': case 'document': case 'sticker': {
      const media = m[m.type] ?? {};
      const label = m.type[0].toUpperCase() + m.type.slice(1);
      return { text: media.caption ? `[${label}] ${media.caption}` : `[${label}]`,
        attachments: [{ kind: m.type, provider: 'whatsapp', mediaId: media.id, mime: media.mime_type, filename: media.filename ?? null }] };
    }
    default: return { text: `[Unsupported WhatsApp message: ${m.type}]` };
  }
}

export function registerWhatsApp(app: FastifyInstance) {
  // Meta's subscription handshake.
  app.get('/v1/channels/whatsapp/webhook', async (req, reply) => {
    const q = req.query as Record<string, string>;
    const token = env.verifyToken();
    if (q['hub.mode'] === 'subscribe' && token && q['hub.verify_token'] === token) return reply.type('text/plain').send(q['hub.challenge'] ?? '');
    throw forbidden('Verification failed');
  });

  app.post('/v1/channels/whatsapp/webhook', async (req, reply) => {
    verifySignature(req);
    const body = req.body as any;
    for (const entry of body?.entry ?? []) for (const change of entry?.changes ?? []) {
      const v = change?.value;
      const phoneNumberId = v?.metadata?.phone_number_id;
      if (!phoneNumberId) continue;
      const conn = await resolveNumber(String(phoneNumberId));
      if (!conn) { req.log.warn({ channel: 'whatsapp' }, 'webhook for an unknown phone number'); continue; }
      const ctx: TenantContext = { tenantId: conn.tenantId, orgIds: [conn.organizationId] };
      const names = new Map<string, string>((v.contacts ?? []).map((c: any) => [String(c.wa_id), String(c.profile?.name ?? '')]));

      for (const m of v.messages ?? []) {
        const { text, attachments } = inboundText(m);
        await withTenant(ctx, (tx) => ingestInbound(tx, ctx, {
          channel: 'whatsapp', connectionId: conn.connectionId, organizationId: conn.organizationId, defaultQueueId: conn.defaultQueueId,
          identity: { kind: 'whatsapp', value: String(m.from), name: names.get(String(m.from)) || null },
          text: text || '[Empty message]', attachments, externalId: `wa:${m.id}`, externalThreadId: String(m.from), aiLed: !!conn.config.aiAgentId,
        }));
      }
      for (const s of v.statuses ?? []) {
        const status = s.status === 'failed' ? 'failed' : s.status === 'read' ? 'read' : s.status === 'delivered' ? 'delivered' : s.status === 'sent' ? 'sent' : null;
        if (!status) continue;
        const err = s.errors?.[0] ? `${s.errors[0].code ?? ''} ${s.errors[0].title ?? ''}`.trim() : null;
        const row = await withTenant(ctx, (tx) => setDeliveryStatus(tx, { externalId: `wa:${s.id}` }, status, err));
        if (row) pushStatus(ctx, row);
      }
    }
    return reply.code(200).send({ ok: true });
  });

  // Outbound: every customer-visible message on a WhatsApp conversation becomes a send job.
  on('akili.conversation.message.sent', 'gw-channel.whatsapp.outbound', async (e) => {
    if (e.data.channel !== 'whatsapp' || e.data.internal || e.data.role === 'customer') return;
    if (!['text', 'template', 'disclosure', 'transition'].includes(e.data.kind)) return;
    const ctx: TenantContext = { tenantId: e.tenantId, orgIds: [e.organizationId] };
    await withTenant(ctx, (tx) => enqueue(tx, ctx, { kind: 'whatsapp.send', organizationId: e.organizationId,
      payload: { conversationId: e.data.conversationId }, dedupeKey: `wa-send:${e.data.messageId}`, maxAttempts: 8 }));
  });

  handleJob('whatsapp.send', async (job) => {
    const ctx: TenantContext = { tenantId: job.tenantId, orgIds: [job.organizationId] };
    await deliverWhatsApp(ctx, String(job.payload.conversationId), app.log);
  });
}

class Permanent extends Error {}

/** Sends every pending outbound message of one conversation, in order. Stops at the first retryable failure. */
export async function deliverWhatsApp(ctx: TenantContext, conversationId: string, log: FastifyBaseLogger) {
  const setup = await withTenant(ctx, async (tx) => {
    const conv = (await tx.query(`select c.id, c.organization_id, c.assigned_user_id, c.channel_connection_id, c.whatsapp_window_expires_at,
                                    cc.address, cc.secret_ciphertext, cc.config, ci.value as wa_id
                                  from app.conversation c join app.channel_connection cc on cc.id = c.channel_connection_id
                                  left join app.customer_identity ci on ci.customer_id = c.customer_id and ci.kind = 'whatsapp'
                                  where c.id = $1`, [conversationId])).rows[0];
    return conv ? { conv, pending: await pendingOutbound(tx, conversationId) } : null;
  });
  if (!setup || !setup.pending.length) return;
  const { conv } = setup;
  // Each number sends with its own tenant's token only: a shared platform token would let one tenant act on another's number.
  const token = conv.secret_ciphertext ? (JSON.parse(openSecret(conv.secret_ciphertext)).accessToken as string) : null;

  for (const m of setup.pending) {
    let failure: string | null = null;
    try {
      if (!token) throw new Permanent('No WhatsApp access token for this number');
      if (!conv.wa_id) throw new Permanent('The customer has no WhatsApp number');
      const windowOpen = conv.whatsapp_window_expires_at && new Date(conv.whatsapp_window_expires_at) > new Date();
      let payload: Record<string, unknown>;
      if (m.kind === 'template') {
        const t = m.template as { name: string; language: string; params: string[] } | null;
        if (!t) throw new Permanent('Template details are missing');
        const known = (conv.config?.templates ?? []) as { name: string; language: string; status: string }[];
        if (known.length && !known.some((k) => k.name === t.name && k.language === t.language && k.status === 'approved'))
          throw new Permanent(`Template ${t.name} (${t.language}) is not approved for this number`);
        payload = { type: 'template', template: { name: t.name, language: { code: t.language },
          components: t.params.length ? [{ type: 'body', parameters: t.params.map((text) => ({ type: 'text', text })) }] : [] } };
      } else {
        if (!windowOpen) throw new Permanent('The 24-hour WhatsApp window has closed; send an approved template');
        payload = { type: 'text', text: { body: m.body, preview_url: false } };
      }
      const res = await fetch(`${env.graphUrl()}/${encodeURIComponent(conv.address)}/messages`, {
        method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to: conv.wa_id, ...payload }),
        signal: AbortSignal.timeout(15_000),
      });
      const json = (await res.json().catch(() => ({}))) as any;
      if (res.status >= 500 || res.status === 429) throw new Error(`WhatsApp API ${res.status}`);
      if (!res.ok) throw new Permanent(`${json?.error?.code ?? res.status} ${json?.error?.message ?? 'WhatsApp rejected the message'}`.slice(0, 300));
      const waId = json?.messages?.[0]?.id;
      if (!waId) throw new Error('WhatsApp API returned no message id');
      await withTenant(ctx, (tx) => markSent(tx, m.id, `wa:${waId}`));
      pushStatus(ctx, { ...m, status: 'sent', external_id: `wa:${waId}` }, conv.assigned_user_id);
    } catch (err) {
      if (!(err instanceof Permanent)) {
        log.warn({ tenant_id: ctx.tenantId, organization_id: conv.organization_id, channel: 'whatsapp', error: (err as Error).message }, 'whatsapp send failed; will retry');
        throw err; // the job retries with backoff
      }
      failure = err.message;
    }
    if (failure) {
      const row = await withTenant(ctx, (tx) => setDeliveryStatus(tx, { messageId: m.id }, 'failed', failure));
      if (row) pushStatus(ctx, row, conv.assigned_user_id);
    }
  }
}

/** Tells the agent holding the conversation (and supervisors) that a message's delivery status moved. */
export function pushStatus(ctx: TenantContext, row: any, assignedUserId?: string | null) {
  const frame = { type: 'message.status', conversationId: row.conversation_id, messageId: row.id, status: row.status, error: row.delivery_error ?? undefined };
  if (assignedUserId !== undefined) realtime.toUser(assignedUserId, frame);
  else void withTenant(ctx, (tx) => tx.query(`select assigned_user_id from app.conversation where id = $1`, [row.conversation_id]))
    .then((r) => realtime.toUser(r.rows[0]?.assigned_user_id, frame)).catch(() => {});
  realtime.toSupervisors(ctx.tenantId, row.organization_id, frame);
}

