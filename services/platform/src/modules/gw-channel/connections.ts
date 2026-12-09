import { randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { config } from '../../lib/config';
import { sealSecret } from '../../lib/crypto';
import { withTenant } from '../../lib/db';
import { conflict, notFound } from '../../lib/errors';
import { ctxOf, orgFor, parse, requireUser } from '../../lib/http';
import { audit } from '../svc-audit';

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
});
const Update = Create.omit({ organizationId: true, kind: true }).partial().extend({ status: z.enum(['active', 'paused']).optional() });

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
    const row = await withTenant(ctx, async (tx) => {
      const r = (await tx.query(
        `insert into app.channel_connection (tenant_id, organization_id, kind, name, address, public_key, default_queue_id, config, secret_ciphertext)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *`,
        [ctx.tenantId, orgId, body.kind, body.name, body.kind === 'web_chat' ? null : body.address!.trim().toLowerCase(),
          body.kind === 'web_chat' ? `wk_${randomBytes(12).toString('base64url')}` : null, body.defaultQueueId ?? null, body.config,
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
