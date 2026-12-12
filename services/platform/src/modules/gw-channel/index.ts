import { randomUUID, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { config } from '../../lib/config';
import { hmacHex } from '../../lib/crypto';
import { systemQuery, withTenant, type TenantContext, type Tx } from '../../lib/db';
import { conflict, forbidden, notFound, unauthorized } from '../../lib/errors';
import { emit } from '../../lib/events';
import { parse, rateLimit } from '../../lib/http';
import { ulid } from '../../lib/ids';
import { addMessage, closeConversation, createConversation, messageDto, startNextResponseClock, type Channel } from '../svc-conversation';
import { resolveCustomer, type IdentityKind } from '../svc-customer';
import { realtime } from '../svc-realtime';
import { redactCardNumbers } from '../svc-guardrail';
import { enqueueWork } from '../svc-routing';
import { verifyHuman, widgetFor } from './turnstile';

/**
 * gw-channel: the canonical message envelope for every digital channel (Part 0 §0.5, D3).
 * This file holds the shared inbound path and the web chat connector; WhatsApp and email connectors
 * sit beside it and call the same ingestInbound().
 */

export interface InboundEnvelope {
  channel: Channel;
  connectionId: string;
  organizationId: string;
  defaultQueueId: string | null;
  identity: { kind: IdentityKind; value: string; name?: string | null };
  text: string;
  externalId?: string | null;
  externalThreadId?: string | null;
  subject?: string | null;
  attachments?: unknown[];
  language?: string | null;
  /** Reuse this conversation (web chat sessions know theirs). */
  conversationId?: string | null;
  /** Whether a new conversation starts AI-led (the connection's AI agent setting). */
  aiLed: boolean;
}

/**
 * The single inbound path: customer → conversation → message. A human-held conversation gets the
 * next-response clock; one with no human and no AI goes to routing. AI-led turns are handled by the
 * orchestrator, which consumes message.received.
 */
export async function ingestInbound(tx: Tx, ctx: TenantContext, env: InboundEnvelope) {
  const customer = await resolveCustomer(tx, ctx, env.organizationId, { kind: env.identity.kind, value: env.identity.value,
    name: env.identity.name ?? null, language: env.language ?? null });
  let conv = env.conversationId
    ? (await tx.query(`select * from app.conversation where id = $1 for update`, [env.conversationId])).rows[0]
    : env.externalThreadId
      ? (await tx.query(`select * from app.conversation where channel_connection_id = $1 and external_thread_id = $2 and state = 'open'
                         order by created_at desc limit 1 for update`, [env.connectionId, env.externalThreadId])).rows[0]
      : (await tx.query(`select * from app.conversation where channel_connection_id = $1 and customer_id = $2 and state = 'open'
                         order by created_at desc limit 1 for update`, [env.connectionId, customer.id])).rows[0];
  if (conv && conv.state === 'closed') conv = undefined;
  if (!conv) {
    conv = await createConversation(tx, ctx, { organizationId: env.organizationId, customerId: customer.id, channel: env.channel,
      connectionId: env.connectionId, externalThreadId: env.externalThreadId ?? null, subject: env.subject ?? null,
      queueId: env.defaultQueueId, aiLed: env.aiLed, language: env.language ?? null });
  }
  const msg = await addMessage(tx, ctx, { conversationId: conv.id, role: 'customer', kind: 'text', body: redactCardNumbers(env.text),
    externalId: env.externalId ?? null, attachments: env.attachments ?? null });
  if (!msg) return { conversation: conv, message: null, duplicate: true };
  if (conv.assigned_user_id) await startNextResponseClock(tx, ctx, conv);
  else if (!conv.ai_led) await enqueueWork(tx, ctx, { organizationId: conv.organization_id, conversationId: conv.id, customerId: conv.customer_id,
    queueId: conv.queue_id ?? env.defaultQueueId, type: env.channel === 'email' ? 'email' : env.channel === 'whatsapp' ? 'social_message' : 'chat',
    language: conv.language });
  return { conversation: conv, message: msg, duplicate: false };
}

// ── Web chat ────────────────────────────────────────────────────────────────────────────────────────

interface WidgetConn { connectionId: string; tenantId: string; organizationId: string; defaultQueueId: string | null; config: any;
  /** The Turnstile widget the operator assigned this customer, if any. */
  humanCheckWidget: string | null }

/**
 * Ceilings per widget, across every visitor: generous for a real website (5 small customers), but they bound what a
 * script can spend on a tenant's AI budget. Each organisation's monthly AI budget is the hard stop behind them.
 */
const WIDGET_SESSIONS_PER_MIN = Number(process.env.WIDGET_SESSIONS_PER_MIN || 120);
const WIDGET_MESSAGES_PER_MIN = Number(process.env.WIDGET_MESSAGES_PER_MIN || 600);

async function resolveKey(key: string): Promise<WidgetConn> {
  const { rows } = await systemQuery(`select * from platform.resolve_widget_key($1)`, [key]);
  const r = rows[0];
  if (!r) throw notFound('Chat widget');
  return { connectionId: r.connection_id, tenantId: r.tenant_id, organizationId: r.organization_id, defaultQueueId: r.default_queue_id, config: r.config ?? {},
    humanCheckWidget: r.human_check_widget ?? null };
}

function checkOrigin(req: FastifyRequest, w: WidgetConn) {
  const allowed: string[] = w.config.allowedOrigins ?? [];
  const origin = req.headers.origin;
  // Browsers always send Origin on these cross-site calls, so once a customer lists its sites, a call without one is refused too.
  if (allowed.length && (!origin || !allowed.includes(origin))) throw forbidden('This site is not allowed to use this chat widget');
}

/** The customer's Turnstile widget, or null when the platform has none (no bot check). */
function humanCheck(req: FastifyRequest, w: WidgetConn) {
  const r = widgetFor(w.humanCheckWidget);
  if (r?.missing) req.log.warn({ tenant_id: w.tenantId, organization_id: w.organizationId, widget: w.humanCheckWidget },
    'turnstile widget assigned to this customer is not configured: using the default widget');
  return r?.widget ?? null;
}

/** Visitor token: v1.<widget key>.<conversation id>.<hmac>. Grants one conversation, nothing else. */
const sign = (key: string, conversationId: string) => hmacHex(config.secretKey(), `widget:${key}:${conversationId}`);
export function visitorToken(key: string, conversationId: string) {
  return `v1.${key}.${conversationId}.${sign(key, conversationId)}`;
}

async function visitor(req: FastifyRequest, token?: string) {
  const t = token ?? (req.headers['x-akili-visitor'] as string | undefined);
  const parts = t?.split('.') ?? [];
  if (parts.length !== 4 || parts[0] !== 'v1') throw unauthorized('Missing or malformed visitor token');
  const [, key, conversationId, mac] = parts;
  const want = Buffer.from(sign(key, conversationId));
  if (want.length !== mac.length || !timingSafeEqual(want, Buffer.from(mac))) throw unauthorized('Invalid visitor token');
  const w = await resolveKey(key);
  checkOrigin(req, w);
  const ctx: TenantContext = { tenantId: w.tenantId, orgIds: [w.organizationId] };
  return { w, ctx, conversationId, key };
}

/** What a customer may see: never notes, tool calls or internal markers. */
const VISIBLE = `kind not in ('note', 'tool', 'handover_marker')`;

const StartSession = z.object({
  key: z.string().min(8).max(64),
  name: z.string().trim().min(1).max(80).optional(),
  email: z.string().email().max(200).optional(),
  language: z.string().max(10).optional(),
  visitorId: z.string().min(8).max(64).optional(),
  /** Cloudflare Turnstile token, required when the platform has Turnstile keys. */
  humanToken: z.string().min(1).max(2048).optional(),
});
const SendText = z.object({ text: z.string().trim().min(1).max(4000), clientId: z.string().max(64).optional() });

export function registerChannel(app: FastifyInstance) {
  /** Public widget settings (brand, greeting, AI disclosure). No tenant data beyond what the widget shows. */
  app.get('/v1/widget/config', async (req) => {
    const { key } = req.query as { key?: string };
    if (!key) throw notFound('Chat widget');
    const w = await resolveKey(key);
    checkOrigin(req, w);
    const c = w.config;
    return { brandName: c.brandName ?? 'Support', accent: c.accent ?? '#0b6e64', greeting: c.greeting ?? 'Hi! How can we help today?',
      aiEnabled: !!c.aiAgentId, languages: c.languages ?? ['en'], quickReplies: c.quickReplies ?? [],
      humanCheckSiteKey: humanCheck(req, w)?.siteKey ?? null };
  });

  /** Starts (or resumes) a chat. A returning visitor with an open conversation gets the same one back. */
  app.post('/v1/widget/sessions', async (req, reply) => {
    if (!rateLimit(`widget-session:${req.ip}`, 20)) return reply.code(429).send({ error: { code: 'rate_limited', message: 'Too many chats started. Try again shortly.' } });
    const body = parse(StartSession, req.body);
    const w = await resolveKey(body.key);
    checkOrigin(req, w);
    // Across all visitors of one widget: a flood from many addresses cannot open unlimited chats (and AI spend).
    if (!rateLimit(`widget-session-key:${w.connectionId}`, WIDGET_SESSIONS_PER_MIN))
      return reply.code(429).send({ error: { code: 'rate_limited', message: 'This chat is very busy. Try again in a minute.' } });
    // Turnstile: a token that fails is refused. If Cloudflare cannot be reached, the chat still opens, but with
    // people only (no AI), so an outage there neither locks customers out nor opens the AI budget to scripts.
    let aiAllowed = true;
    const hc = humanCheck(req, w);
    if (hc) {
      if (!body.humanToken) throw forbidden('Please confirm you are a person to start a chat', 'human_check_required');
      const allowedHosts = ((w.config.allowedOrigins ?? []) as string[]).map((o) => { try { return new URL(o).hostname; } catch { return ''; } }).filter(Boolean);
      const check = await verifyHuman({ token: body.humanToken, ip: req.ip, idempotencyKey: randomUUID(), allowedHosts, secret: hc.secret });
      if (check === 'invalid') throw forbidden('We could not confirm you are a person. Please try again.', 'human_check_failed');
      if (check === 'unavailable') {
        aiAllowed = false;
        req.log.warn({ tenant_id: w.tenantId, organization_id: w.organizationId }, 'turnstile unavailable: chat opened without AI');
      }
    }
    const ctx: TenantContext = { tenantId: w.tenantId, orgIds: [w.organizationId] };
    const visitorId = body.visitorId ?? ulid();
    const conv = await withTenant(ctx, async (tx) => {
      const cust = await resolveCustomer(tx, ctx, w.organizationId, { kind: 'web_visitor', value: visitorId, name: body.name ?? null, language: body.language ?? null });
      const open = (await tx.query(`select * from app.conversation where channel_connection_id = $1 and customer_id = $2 and state = 'open'
                                    order by created_at desc limit 1`, [w.connectionId, cust.id])).rows[0];
      if (open) return open;
      return createConversation(tx, ctx, { organizationId: w.organizationId, customerId: cust.id, channel: 'web_chat', connectionId: w.connectionId,
        queueId: w.defaultQueueId, aiLed: !!w.config.aiAgentId && aiAllowed, language: body.language ?? null });
    });
    return reply.code(201).send({ conversationId: conv.id, visitorId, token: visitorToken(body.key, conv.id), aiLed: conv.ai_led });
  });

  app.get('/v1/widget/messages', async (req) => {
    const { ctx, conversationId } = await visitor(req);
    return withTenant(ctx, async (tx) => {
      const c = (await tx.query(`select id, state, ai_led, assigned_user_id from app.conversation where id = $1`, [conversationId])).rows[0];
      if (!c) throw notFound('Conversation');
      const { rows } = await tx.query(`select * from app.message where conversation_id = $1 and ${VISIBLE} order by created_at, id`, [conversationId]);
      return { state: c.state, aiLed: c.ai_led, withHuman: !!c.assigned_user_id, items: rows.map(messageDto) };
    });
  });

  app.post('/v1/widget/messages', async (req, reply) => {
    const { w, ctx, conversationId } = await visitor(req);
    if (!rateLimit(`widget-msg:${conversationId}`, 30) || !rateLimit(`widget-msg-ip:${req.ip}`, 60)
        || !rateLimit(`widget-msg-key:${w.connectionId}`, WIDGET_MESSAGES_PER_MIN))
      return reply.code(429).send({ error: { code: 'rate_limited', message: 'Slow down a little.' } });
    const body = parse(SendText, req.body);
    const r = await withTenant(ctx, async (tx) => {
      const c = (await tx.query(`select state, customer_id from app.conversation where id = $1`, [conversationId])).rows[0];
      if (!c) throw notFound('Conversation');
      if (c.state === 'closed') throw conflict('This chat has ended. Start a new one.');
      const ident = (await tx.query(`select value from app.customer_identity where customer_id = $1 and kind = 'web_visitor' limit 1`, [c.customer_id])).rows[0];
      return ingestInbound(tx, ctx, { channel: 'web_chat', connectionId: w.connectionId, organizationId: w.organizationId, defaultQueueId: w.defaultQueueId,
        identity: { kind: 'web_visitor', value: ident?.value ?? conversationId }, text: body.text, conversationId,
        externalId: body.clientId ? `web:${body.clientId}` : null, aiLed: !!w.config.aiAgentId });
    });
    return reply.code(201).send(r.message ? messageDto(r.message) : { duplicate: true });
  });

  /** "Talk to a person": the customer's explicit request always wins (Part 0 §0.10). */
  app.post('/v1/widget/handover', async (req) => {
    const { ctx, conversationId } = await visitor(req);
    await withTenant(ctx, async (tx) => {
      const c = (await tx.query(`select * from app.conversation where id = $1 for update`, [conversationId])).rows[0];
      if (!c || c.state === 'closed') throw conflict('This chat has ended');
      if (c.assigned_user_id) return;
      const handover = { reason: 'customer_requested', summary: c.handover?.summary ?? null, requestedAt: new Date().toISOString() };
      await tx.query(`update app.conversation set handover = coalesce(handover, '{}'::jsonb) || $2::jsonb where id = $1`, [conversationId, handover]);
      await addMessage(tx, ctx, { conversationId, role: 'system', kind: 'transition', body: 'Connecting you with a member of the team. You can keep typing while you wait.' });
      if (c.ai_led) await emit(tx, ctx, { type: 'akili.ai.handover.requested', source: 'gw-channel', subject: conversationId, organizationId: c.organization_id,
        data: { conversationId, reason: 'customer_requested' } });
      await enqueueWork(tx, ctx, { organizationId: c.organization_id, conversationId, customerId: c.customer_id, queueId: c.queue_id,
        priority: 60, language: c.language, context: { handoverReason: 'customer_requested' } });
    });
    return { ok: true };
  });

  app.post('/v1/widget/close', async (req) => {
    const { ctx, conversationId } = await visitor(req);
    await withTenant(ctx, async (tx) => {
      const c = (await tx.query(`select * from app.conversation where id = $1 for update`, [conversationId])).rows[0];
      if (!c || c.state === 'closed') return;
      await addMessage(tx, ctx, { conversationId, role: 'system', kind: 'transition', body: 'The customer ended the chat.' });
      await closeConversation(tx, ctx, c, { by: 'customer' });
    });
    return { ok: true };
  });

  /** Live updates for the widget: ?token=<visitor token> (browsers cannot set headers on WebSocket). */
  app.get('/v1/widget/stream', { websocket: true }, async (socket, req) => {
    try {
      const { conversationId } = await visitor(req, (req.query as { token?: string }).token);
      realtime.attachWidget(conversationId, socket);
      socket.send(JSON.stringify({ type: 'hello', conversationId }));
    } catch {
      socket.close(4401, 'unauthorized');
    }
  });
}
