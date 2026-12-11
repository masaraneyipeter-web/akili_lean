import { randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { config } from '../../lib/config';
import { sealSecret } from '../../lib/crypto';
import { withTenant } from '../../lib/db';
import { conflict, notFound, unprocessable } from '../../lib/errors';
import type { Tx } from '../../lib/db';
import { ctxOf, orgFor, parse, requireUser } from '../../lib/http';
import { audit } from '../svc-audit';
import { env as waEnv } from './whatsapp';

/**
 * Channel connections: a website widget, a WhatsApp number or an inbound email address per end-client.
 * Credentials (a WhatsApp access token) are write-only: sealed with AKILI_SECRET_KEY, never returned.
 */

const Template = z.object({ name: z.string().min(1).max(512), language: z.string().min(2).max(15), body: z.string().max(1024),
  category: z.string().max(40).default('Utility'), status: z.enum(['approved', 'pending', 'rejected']).default('approved') });

const Settings = z.object({
  brandName: z.string().max(120).optional(), accent: z.string().max(20).optional(), greeting: z.string().max(500).optional(),
  languages: z.array(z.string().max(15)).max(20).optional(), quickReplies: z.array(z.string().max(80)).max(8).optional(),
  allowedOrigins: z.array(z.string().url().max(300)).max(50).optional(),
  aiAgentId: z.string().uuid().nullable().optional(),
  fromName: z.string().max(120).optional(), fromAddress: z.string().email().max(320).optional(),
  templates: z.array(Template).max(250).optional(),
}).strict();

const Create = z.object({
  organizationId: z.string().uuid().optional(),
  kind: z.enum(['web_chat', 'whatsapp', 'email']),
  name: z.string().min(2).max(120),
  address: z.string().max(320).optional(), // WhatsApp phone_number_id, or the inbound email address
  defaultQueueId: z.string().uuid().nullable().optional(),
  config: Settings.default({}),
  accessToken: z.string().min(20).max(1000).optional(), // WhatsApp only
  wabaId: z.string().regex(/^\d{5,20}$/).optional(), // WhatsApp only: the WhatsApp Business Account that owns the number
});
const Update = Create.omit({ organizationId: true, kind: true, wabaId: true }).partial().extend({ status: z.enum(['active', 'paused']).optional() });

/** Meta phone_number_ids are numeric; anything else could steer the Graph API path. */
const WA_NUMBER_ID = /^\d{5,20}$/;

/**
 * The tenant's own Meta token must list the number under the WhatsApp Business Account they named: proof the tenant
 * controls it. Then the platform's Meta app is subscribed to that account, without which Meta sends its webhooks
 * (incoming messages, delivery statuses) nowhere. Subscribing again is harmless, so a replaced token re-subscribes.
 */
async function linkWhatsAppNumber(numberId: string, wabaId: string, token: string) {
  const graph = waEnv.graphUrl();
  const headers = { authorization: `Bearer ${token}` };
  let listed = false;
  try {
    let url: string | undefined = `${graph}/${encodeURIComponent(wabaId)}/phone_numbers?fields=id&limit=100`;
    for (let page = 0; url && !listed && page < 10; page++) {
      const res: Response = await fetch(url, { headers, signal: AbortSignal.timeout(10_000) });
      if (!res.ok) break;
      const j = (await res.json().catch(() => ({}))) as { data?: { id?: unknown }[]; paging?: { next?: string } };
      listed = (j.data ?? []).some((n) => String(n.id ?? '') === numberId);
      url = j.paging?.next?.startsWith(`${graph}/`) ? j.paging.next : undefined;
    }
  } catch { /* unreachable counts as unverified */ }
  if (!listed) throw unprocessable('whatsapp_unverified', 'Meta did not confirm that this access token can use that phone number id in that WhatsApp Business Account');
  let subscribed = false;
  try {
    const res = await fetch(`${graph}/${encodeURIComponent(wabaId)}/subscribed_apps`, { method: 'POST', headers, signal: AbortSignal.timeout(10_000) });
    subscribed = res.ok && ((await res.json().catch(() => ({}))) as { success?: unknown }).success === true;
  } catch { /* reported below */ }
  if (!subscribed) throw unprocessable('whatsapp_subscribe_failed',
    'Meta did not let AKILI receive messages for this WhatsApp Business Account. The access token needs the whatsapp_business_management permission.');
}

const domainOf = (address: string) => address.slice(address.lastIndexOf('@') + 1).toLowerCase();

/**
 * Email addresses a tenant may use: any address on a domain the operator verified for it, or, on the
 * platform's own inbound domain (EMAIL_INBOUND_DOMAIN), an address whose local part is its slug or starts with "slug-".
 */
async function checkEmailAddress(tx: Tx, tenantId: string, tenantSlug: string, address: string, what: 'inbound' | 'from') {
  const domain = domainOf(address);
  const local = address.slice(0, address.lastIndexOf('@')).toLowerCase();
  const verified: string[] = (await tx.query(`select platform.tenant_email_domains($1) as d`, [tenantId])).rows[0]?.d ?? [];
  if (verified.includes(domain)) return;
  const platformDomain = (process.env.EMAIL_INBOUND_DOMAIN || '').toLowerCase();
  if (platformDomain && domain === platformDomain && (local === tenantSlug || local.startsWith(`${tenantSlug}-`))) return;
  throw unprocessable('email_domain_unverified', what === 'from'
    ? `Replies can only be sent from a verified domain. Ask AKILI support to verify ${domain} for your account.`
    : `${domain} is not verified for your account. Ask AKILI support to verify it, or use an address on the AKILI inbound domain.`);
}

/** Validates who may use an address before a connection is created or changed. */
async function checkOwnership(tx: Tx, p: { tenantId: string; tenantSlug: string }, kind: string, address: string | null, cfg: { fromAddress?: string }, token?: string, wabaId?: string) {
  if (kind === 'email') {
    if (address) await checkEmailAddress(tx, p.tenantId, p.tenantSlug, address, 'inbound');
    if (cfg.fromAddress) await checkEmailAddress(tx, p.tenantId, p.tenantSlug, cfg.fromAddress, 'from');
  }
  if (kind === 'whatsapp' && address && token && wabaId) await linkWhatsAppNumber(address, wabaId, token);
}

export function connectionDto(r: any) {
  return {
    id: r.id, organizationId: r.organization_id, kind: r.kind, name: r.name, address: r.address ?? undefined, publicKey: r.public_key ?? undefined,
    defaultQueueId: r.default_queue_id, config: r.config ?? {}, status: r.status, hasCredentials: !!r.secret_ciphertext,
    setup: r.kind === 'whatsapp' ? { webhookUrl: `${config.publicUrl}/v1/channels/whatsapp/webhook` }
      : r.kind === 'email' ? { inboundUrl: `${config.publicUrl}/v1/channels/email/inbound` }
      : { snippet: `<script src="${config.publicUrl}/widget.js" data-akili-key="${r.public_key}" async></script>` },
  };
}

export function registerConnections(app: FastifyInstance) {
  app.get('/v1/channels', async (req) => {
    const p = requireUser(req, 'supervisor');
    return withTenant(ctxOf(req, p), async (tx) => ({ items: (await tx.query(`select * from app.channel_connection order by kind, name`)).rows.map(connectionDto) }));
  });

  /** Approved WhatsApp templates for a connection (the agent desk's template picker). */
  app.get('/v1/channels/:id/templates', async (req) => {
    const p = requireUser(req);
    const { id } = req.params as { id: string };
    return withTenant(ctxOf(req, p), async (tx) => {
      const r = (await tx.query(`select config from app.channel_connection where id = $1`, [id])).rows[0];
      if (!r) throw notFound('Channel');
      return { items: ((r.config?.templates ?? []) as z.infer<typeof Template>[]).filter((t) => t.status === 'approved') };
    });
  });

  app.post('/v1/channels', async (req, reply) => {
    const p = requireUser(req, 'admin');
    const body = parse(Create, req.body);
    const ctx = ctxOf(req, p);
    const orgId = orgFor(ctx, p, body.organizationId);
    if (body.kind !== 'web_chat' && !body.address) throw conflict(body.kind === 'whatsapp' ? 'A WhatsApp phone number id is required' : 'An inbound email address is required');
    if (body.kind === 'whatsapp') {
      if (!WA_NUMBER_ID.test(body.address!.trim())) throw unprocessable('bad_address', 'A WhatsApp phone number id is digits only, as shown in Meta Business Manager');
      if (!body.accessToken) throw unprocessable('token_required', 'A WhatsApp connection needs your own Meta access token');
      if (!body.wabaId) throw unprocessable('waba_required', 'A WhatsApp connection needs the WhatsApp Business Account id, as shown in Meta next to the phone number id');
    }
    const cfg = body.kind === 'whatsapp' ? { ...body.config, wabaId: body.wabaId } : body.config;
    const row = await withTenant(ctx, async (tx) => {
      await checkOwnership(tx, p, body.kind, body.kind === 'web_chat' ? null : body.address!.trim().toLowerCase(), body.config, body.accessToken, body.wabaId);
      const r = (await tx.query(
        `insert into app.channel_connection (tenant_id, organization_id, kind, name, address, public_key, default_queue_id, config, secret_ciphertext)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *`,
        [ctx.tenantId, orgId, body.kind, body.name, body.kind === 'web_chat' ? null : body.address!.trim().toLowerCase(),
          body.kind === 'web_chat' ? `wk_${randomBytes(12).toString('base64url')}` : null, body.defaultQueueId ?? null, cfg,
          body.accessToken ? sealSecret(JSON.stringify({ accessToken: body.accessToken })) : null])).rows[0];
      await audit(tx, ctx, { organizationId: orgId, action: 'channel.created', objectType: 'channel_connection', objectId: r.id,
        after: { kind: r.kind, name: r.name, address: r.address, credentials: !!body.accessToken } });
      return r;
    }).catch((e) => { if ((e as { code?: string }).code === '23505') throw conflict('That address is already connected'); throw e; });
    return reply.code(201).send(connectionDto(row));
  });

  app.patch('/v1/channels/:id', async (req) => {
    const p = requireUser(req, 'admin');
    const { id } = req.params as { id: string };
    const body = parse(Update, req.body);
    const ctx = ctxOf(req, p);
    return withTenant(ctx, async (tx) => {
      const before = (await tx.query(`select * from app.channel_connection where id = $1 for update`, [id])).rows[0];
      if (!before) throw notFound('Channel');
      // The address is what proves ownership was checked; a different number or address is a new connection.
      if (body.address !== undefined && body.address.trim().toLowerCase() !== (before.address ?? '') && before.kind !== 'web_chat')
        throw unprocessable('address_fixed', 'The address of a connection cannot change. Add a new connection instead.');
      await checkOwnership(tx, p, before.kind, null, body.config ?? {}, undefined);
      if (before.kind === 'whatsapp' && body.accessToken) {
        const wabaId = before.config?.wabaId as string | undefined;
        if (!wabaId) throw unprocessable('waba_required', 'This number was connected without its WhatsApp Business Account id. Connect it again as a new connection.');
        await linkWhatsAppNumber(before.address, wabaId, body.accessToken);
      }
      const r = (await tx.query(
        `update app.channel_connection set name = coalesce($2, name), address = coalesce($3, address), default_queue_id = case when $4 then $5 else default_queue_id end,
           config = config || $6::jsonb, status = coalesce($7, status), secret_ciphertext = coalesce($8, secret_ciphertext) where id = $1 returning *`,
        [id, body.name ?? null, body.address?.trim().toLowerCase() ?? null, body.defaultQueueId !== undefined, body.defaultQueueId ?? null, body.config ?? {},
          body.status ?? null, body.accessToken ? sealSecret(JSON.stringify({ accessToken: body.accessToken })) : null])).rows[0];
      await audit(tx, ctx, { organizationId: r.organization_id, action: 'channel.updated', objectType: 'channel_connection', objectId: id,
        before: { name: before.name, address: before.address, status: before.status, config: before.config },
        after: { name: r.name, address: r.address, status: r.status, config: r.config, credentialsReplaced: !!body.accessToken } });
      return connectionDto(r);
    });
  });
}
