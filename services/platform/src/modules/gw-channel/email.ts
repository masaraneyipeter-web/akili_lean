import { timingSafeEqual } from 'node:crypto';
import type { FastifyBaseLogger, FastifyInstance, FastifyRequest } from 'fastify';
import nodemailer, { type Transporter } from 'nodemailer';
import { z } from 'zod';
import { config } from '../../lib/config';
import { hmacHex } from '../../lib/crypto';
import { systemQuery, withTenant, type TenantContext } from '../../lib/db';
import { forbidden } from '../../lib/errors';
import { emit, on } from '../../lib/events';
import { parse } from '../../lib/http';
import { enqueue, handleJob } from '../../lib/jobs';
import { addMessage, conversationByExternalIds, lastInbound, markSent, pendingOutbound, setDeliveryStatus } from '../svc-conversation';
import { hasIdentity } from '../svc-customer';
import { ingestInbound } from './index';
import { pushStatus } from './whatsapp';

/**
 * Email connector.
 *   Inbound: Cloudflare Email Routing (free) hands each message to a small Email Worker
 *     (infra/cloudflare/email-worker.js), which parses it and POSTs JSON here, signed with
 *     EMAIL_INBOUND_SECRET. Replies thread into their conversation through Message-ID references.
 *   Outbound: SMTP (SMTP_URL; Amazon SES, Brevo, Mailgun or any SMTP relay), as a job with retries.
 *     Messages written close together (the AI disclosure and its first answer) go out as one email.
 */

const InboundEmail = z.object({
  from: z.object({ address: z.string().email().max(320), name: z.string().max(200).nullish() }),
  to: z.array(z.string().max(320)).max(50),
  cc: z.array(z.string().max(320)).max(50).default([]),
  subject: z.string().max(1000).default(''),
  text: z.string().max(200_000).default(''),
  messageId: z.string().min(3).max(998),
  inReplyTo: z.string().max(998).nullish(),
  references: z.array(z.string().max(998)).max(100).default([]),
  autoSubmitted: z.string().max(100).nullish(),
  precedence: z.string().max(100).nullish(),
  senderAuthenticated: z.boolean().nullish(), // the email worker's reading of SPF/DKIM/DMARC
  attachments: z.array(z.object({ filename: z.string().max(300).nullish(), mimeType: z.string().max(200).nullish(), size: z.number().nullish() })).max(50).default([]),
});

const bareId = (id: string) => id.trim().replace(/^<|>$/g, '').toLowerCase();

function verifyInbound(req: FastifyRequest) {
  const secret = process.env.EMAIL_INBOUND_SECRET || '';
  if (!secret) throw forbidden('Inbound email is not configured on this server');
  const ts = Number(req.headers['x-akili-timestamp']);
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > 300) throw forbidden('Stale or missing timestamp');
  const got = String(req.headers['x-akili-signature'] ?? '');
  const want = hmacHex(secret, `${ts}.${(req as { rawBody?: string }).rawBody ?? ''}`);
  if (got.length !== want.length || !timingSafeEqual(Buffer.from(got), Buffer.from(want))) throw forbidden('Bad signature');
}

/** Drops the quoted history a mail client appends to a reply, so the conversation shows only what is new. */
export function stripQuoted(text: string) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    if (/^On .{4,200}wrote:\s*$/i.test(l) || (/^On .{4,200}$/i.test(l) && /wrote:\s*$/i.test(lines[i + 1] ?? ''))) break;
    if (/^-{2,}\s*Original Message\s*-{2,}/i.test(l) || /^_{5,}$/.test(l) || /^From: .+/.test(l) && /^(Sent|Date): /i.test(lines[i + 1] ?? '')) break;
    if (/^>/.test(l)) continue;
    out.push(l);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

const isAutomatic = (e: z.infer<typeof InboundEmail>) =>
  (e.autoSubmitted && e.autoSubmitted.toLowerCase() !== 'no') || /^(bulk|junk|list|auto_reply)$/i.test(e.precedence ?? '') ||
  /^(mailer-daemon|postmaster|no-?reply|do-?not-?reply)@/i.test(e.from.address);

// ── Outbound transport ──────────────────────────────────────────────────────────────────────────────
let transport: Transporter | null | undefined;
/** Messages captured when no SMTP_URL is set outside production (development and tests). Never logged. */
export const capturedEmails: { from: string; to: string; subject: string; text: string; messageId: string; inReplyTo?: string; references?: string }[] = [];
function mailer(): Transporter | null {
  if (transport !== undefined) return transport;
  const url = process.env.SMTP_URL;
  transport = url ? nodemailer.createTransport(url) : config.env === 'production' ? null : nodemailer.createTransport({ jsonTransport: true });
  return transport;
}

/**
 * Platform mail that is not a conversation (invitations). Returns false when no transport is configured
 * (production without SMTP_URL), so the caller can hand the link to the admin instead.
 */
export async function sendSystemEmail(m: { to: string; subject: string; text: string }): Promise<boolean> {
  const t = mailer();
  if (!t) return false;
  const from = process.env.SYSTEM_EMAIL_FROM || `AKILI <no-reply@${new URL(config.publicUrl).hostname}>`;
  await t.sendMail({ from, to: m.to, subject: m.subject, text: m.text });
  if ((t.options as { jsonTransport?: boolean }).jsonTransport)
    capturedEmails.push({ from, to: m.to, subject: m.subject, text: m.text, messageId: '' });
  return true;
}

export function registerEmail(app: FastifyInstance) {
  app.post('/v1/channels/email/inbound', async (req, reply) => {
    verifyInbound(req);
    const e = parse(InboundEmail, req.body);
    if (isAutomatic(e)) return reply.code(202).send({ ignored: 'automatic' });
    const recipients = [...e.to, ...e.cc].map((a) => a.trim().toLowerCase());
    let conn: any;
    for (const a of recipients) {
      conn = (await systemQuery(`select * from platform.resolve_channel_connection('email', $1)`, [a])).rows[0];
      if (conn) break;
    }
    if (!conn) return reply.code(202).send({ ignored: 'unknown_recipient' });
    const ctx: TenantContext = { tenantId: conn.tenant_id, orgIds: [conn.organization_id] };
    const refs = [...new Set([e.inReplyTo, ...e.references].filter(Boolean).map((r) => `email:${bareId(r!)}`))];

    const result = await withTenant(ctx, async (tx) => {
      // A reply joins a thread only when it comes from that conversation's customer and the sender's domain did not
      // fail authentication; otherwise anyone who knows a Message-ID could write into another customer's history.
      const matched = await conversationByExternalIds(tx, conn.organization_id, refs);
      const thread = matched && e.senderAuthenticated !== false && await hasIdentity(tx, matched.customer_id, 'email', e.from.address) ? matched : null;
      const open = thread && thread.state === 'open' ? thread : null;
      const text = stripQuoted(e.text) || e.subject || '[Empty email]';
      const r = await ingestInbound(tx, ctx, {
        channel: 'email', connectionId: conn.connection_id, organizationId: conn.organization_id, defaultQueueId: conn.default_queue_id,
        identity: { kind: 'email', value: e.from.address, name: e.from.name ?? null },
        text, subject: e.subject || null, externalId: `email:${bareId(e.messageId)}`,
        // A reply to a closed conversation starts a new one in the same thread; a new email starts its own thread.
        externalThreadId: thread?.external_thread_id ?? bareId(e.messageId),
        conversationId: open?.id ?? null, aiLed: !!conn.config?.aiAgentId,
        attachments: e.attachments.length ? e.attachments.map((a) => ({ kind: 'file', provider: 'email', filename: a.filename ?? null, mime: a.mimeType ?? null, size: a.size ?? null })) : undefined,
      });
      if (r.message && e.senderAuthenticated === false && !r.duplicate)
        await addMessage(tx, ctx, { conversationId: r.conversation.id, role: 'system', kind: 'note',
          body: 'The sender’s email domain failed authentication (SPF/DKIM/DMARC), so this may not be who it claims to be. Verify the customer before sharing account details.' });
      if (r.message) {
        await emit(tx, ctx, { type: 'akili.email.message.ingested', source: 'gw-channel', subject: r.message.id, organizationId: conn.organization_id,
          data: { conversationId: r.conversation.id, messageId: r.message.id, threaded: !!open } });
        if (open) await emit(tx, ctx, { type: 'akili.email.thread.matched', source: 'gw-channel', subject: r.conversation.id, organizationId: conn.organization_id,
          data: { conversationId: r.conversation.id } });
      }
      return r;
    });
    return reply.code(result.duplicate ? 200 : 201).send({ conversationId: result.conversation.id, duplicate: result.duplicate });
  });

  on('akili.conversation.message.sent', 'gw-channel.email.outbound', async (e) => {
    if (e.data.channel !== 'email' || e.data.internal || e.data.role === 'customer') return;
    if (!['text', 'template', 'disclosure', 'transition'].includes(e.data.kind)) return;
    const ctx: TenantContext = { tenantId: e.tenantId, orgIds: [e.organizationId] };
    // A disclosure waits a minute for the answer it introduces, so the customer gets one email, not two.
    const delay = e.data.kind === 'disclosure' ? 60_000 : 0;
    await withTenant(ctx, (tx) => enqueue(tx, ctx, { kind: 'email.send', organizationId: e.organizationId, runAt: new Date(Date.now() + delay),
      payload: { conversationId: e.data.conversationId }, dedupeKey: `email-send:${e.data.messageId}`, maxAttempts: 8 }));
  });

  handleJob('email.send', async (job) => {
    await deliverEmail({ tenantId: job.tenantId, orgIds: [job.organizationId] }, String(job.payload.conversationId), app.log);
  });
}

/** Sends every pending outbound message of one email conversation as a single reply in its thread. */
export async function deliverEmail(ctx: TenantContext, conversationId: string, log: FastifyBaseLogger) {
  const setup = await withTenant(ctx, async (tx) => {
    const conv = (await tx.query(`select c.id, c.organization_id, c.subject, c.assigned_user_id, cc.address, cc.config, o.name as org_name, ci.value as email
                                  from app.conversation c join app.channel_connection cc on cc.id = c.channel_connection_id
                                  join app.organization o on o.id = c.organization_id
                                  left join app.customer_identity ci on ci.customer_id = c.customer_id and ci.kind = 'email'
                                  where c.id = $1`, [conversationId])).rows[0];
    if (!conv) return null;
    return { conv, pending: await pendingOutbound(tx, conversationId), parent: await lastInbound(tx, conversationId) };
  });
  if (!setup || !setup.pending.length) return;
  const { conv, pending, parent } = setup;
  const fail = async (reason: string) => {
    for (const m of pending) {
      const row = await withTenant(ctx, (tx) => setDeliveryStatus(tx, { messageId: m.id }, 'failed', reason));
      if (row) pushStatus(ctx, row, conv.assigned_user_id);
    }
  };
  const t = mailer();
  if (!t) return fail('Email sending is not configured (SMTP_URL)');
  if (!conv.email) return fail('The customer has no email address');

  const fromAddress: string = conv.config?.fromAddress ?? conv.address;
  const domain = fromAddress.split('@')[1] ?? 'akili.invalid';
  const last = pending[pending.length - 1];
  const messageId = `akili-${last.id}@${domain}`;
  const author = [...pending].reverse().find((m) => m.role === 'human_agent' || m.role === 'ai_agent')?.author_name;
  const text = [...pending.map((m) => m.body), author ? `— ${author}, ${conv.config?.fromName ?? conv.org_name}` : `— ${conv.config?.fromName ?? conv.org_name}`].join('\n\n');
  const subjectBase = conv.subject || `Your message to ${conv.org_name}`;
  const subject = /^re:/i.test(subjectBase) ? subjectBase : `Re: ${subjectBase}`;
  const parentId = parent?.external_id?.startsWith('email:') ? `<${parent.external_id.slice(6)}>` : undefined;

  try {
    const mail = { from: { name: conv.config?.fromName ?? conv.org_name, address: fromAddress }, to: conv.email, subject, text,
      messageId: `<${messageId}>`, inReplyTo: parentId, references: parentId, headers: { 'Auto-Submitted': 'auto-replied' } };
    const info = await t.sendMail(mail);
    if ((t.options as { jsonTransport?: boolean }).jsonTransport)
      capturedEmails.push({ from: fromAddress, to: conv.email, subject, text, messageId, inReplyTo: parentId, references: parentId });
    void info;
  } catch (err) {
    const code = (err as { responseCode?: number }).responseCode;
    if (code && code >= 500 && code < 600) return fail(`Rejected by the mail server (${code})`);
    log.warn({ tenant_id: ctx.tenantId, organization_id: conv.organization_id, channel: 'email', code }, 'email send failed; will retry');
    throw err;
  }
  await withTenant(ctx, async (tx) => {
    for (const [i, m] of pending.entries()) await markSent(tx, m.id, i === pending.length - 1 ? `email:${messageId.toLowerCase()}` : `email:${messageId.toLowerCase()}#${i}`);
  });
  for (const m of pending) pushStatus(ctx, { ...m, status: 'sent' }, conv.assigned_user_id);
}
