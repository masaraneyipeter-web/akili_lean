import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { withTenant, type TenantContext, type Tx } from '../../lib/db';
import { notFound } from '../../lib/errors';
import { ctxOf, parse, requireUser } from '../../lib/http';
import { audit } from '../svc-audit';

/** svc-knowledge: articles, versions and retrieval. Lean retrieval is Postgres full-text search (ADR-017). */

export interface Hit { id: string; title: string; version: number; body: string; locale: string }

/** Published articles in one organisation (plus the tenant-wide root organisation), best match first. */
export async function searchKnowledge(tx: Tx, organizationId: string, query: string, limit = 4): Promise<Hit[]> {
  const q = query.trim().slice(0, 300);
  if (!q) return [];
  const { rows } = await tx.query(
    `with orgs as (select $1::uuid as id union select id from app.organization where is_root)
     select a.id, a.title, a.version, a.body, a.locale,
       ts_rank(a.search, websearch_to_tsquery('simple', $2)) + ts_rank(a.search, to_tsquery('simple', $3)) * 0.5 as rank
     from app.kb_article a join orgs o on o.id = a.organization_id
     where a.status = 'published' and (a.search @@ websearch_to_tsquery('simple', $2) or a.search @@ to_tsquery('simple', $3)
       or a.title ilike '%' || $4 || '%')
     order by rank desc, a.updated_at desc limit $5`,
    [organizationId, q, orQuery(q) || 'xxxxnomatch', q.slice(0, 60), limit]);
  return rows.map((r) => ({ id: r.id, title: r.title, version: r.version, body: r.body, locale: r.locale }));
}

/** Any-word query: "why transfer slow" → why:* | transfer:* | slow:* (prefix match, so "transfers" finds "transfer"). */
function orQuery(q: string) {
  return q.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2).slice(0, 12).map((w) => `${w}:*`).join(' | ');
}

const Article = z.object({ title: z.string().min(2).max(300), body: z.string().min(1).max(100_000), locale: z.string().max(10).default('en'),
  status: z.enum(['draft', 'published', 'archived']).default('draft'), tags: z.array(z.string().max(40)).max(20).default([]), organizationId: z.string().uuid().optional() });

export function articleDto(r: any) {
  return { id: r.id, organizationId: r.organization_id, title: r.title, body: r.body, locale: r.locale, status: r.status, version: r.version, tags: r.tags,
    updatedAt: new Date(r.updated_at).getTime(), excerpt: String(r.body).replace(/^#+.*$/gm, '').trim().slice(0, 160) };
}

export function registerKnowledge(app: FastifyInstance) {
  app.get('/v1/kb/search', async (req) => {
    const p = requireUser(req);
    const { q = '', organizationId } = req.query as { q?: string; organizationId?: string };
    return withTenant(ctxOf(req, p), async (tx) => {
      const orgs = organizationId ? [organizationId] : p.orgIds;
      const items: Hit[] = [];
      for (const o of orgs) items.push(...(await searchKnowledge(tx, o, q, 8)));
      return { items: [...new Map(items.map((h) => [h.id, h])).values()].slice(0, 10) };
    });
  });

  app.get('/v1/kb/articles', async (req) => {
    const p = requireUser(req);
    return withTenant(ctxOf(req, p), async (tx) => ({ items: (await tx.query(`select * from app.kb_article order by updated_at desc limit 500`)).rows.map(articleDto) }));
  });

  app.get('/v1/kb/articles/:id', async (req) => {
    const p = requireUser(req);
    const { id } = req.params as { id: string };
    return withTenant(ctxOf(req, p), async (tx) => {
      const r = (await tx.query(`select * from app.kb_article where id = $1`, [id])).rows[0];
      if (!r) throw notFound('Article');
      return articleDto(r);
    });
  });

  app.post('/v1/kb/articles', async (req, reply) => {
    const p = requireUser(req, 'admin');
    const body = parse(Article, req.body);
    const ctx = ctxOf(req, p);
    const org = body.organizationId ?? p.homeOrg;
    const r = await withTenant(ctx, async (tx) => {
      const row = (await tx.query(`insert into app.kb_article (tenant_id, organization_id, title, body, locale, status, tags) values ($1,$2,$3,$4,$5,$6,$7) returning *`,
        [ctx.tenantId, org, body.title, body.body, body.locale, body.status, body.tags])).rows[0];
      await audit(tx, ctx, { organizationId: org, action: 'kb_article.created', objectType: 'kb_article', objectId: row.id, after: { title: body.title, status: body.status } });
      return row;
    });
    return reply.code(201).send(articleDto(r));
  });

  /** Every edit is a new version; the AI cites (id, version). */
  app.put('/v1/kb/articles/:id', async (req) => {
    const p = requireUser(req, 'admin');
    const { id } = req.params as { id: string };
    const body = parse(Article.omit({ organizationId: true }), req.body);
    const ctx = ctxOf(req, p);
    return withTenant(ctx, async (tx) => {
      const r = (await tx.query(`update app.kb_article set title = $2, body = $3, locale = $4, status = $5, tags = $6, version = version + 1, updated_at = now()
                                 where id = $1 returning *`, [id, body.title, body.body, body.locale, body.status, body.tags])).rows[0];
      if (!r) throw notFound('Article');
      await audit(tx, ctx, { organizationId: r.organization_id, action: 'kb_article.updated', objectType: 'kb_article', objectId: id, after: { version: r.version, status: r.status } });
      return articleDto(r);
    });
  });
}

export type { TenantContext };
