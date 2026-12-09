import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { withTenant, type Tx, type TenantContext } from '../../lib/db';
import { conflict, notFound } from '../../lib/errors';
import { ctxOf, parse, requireUser } from '../../lib/http';
import { audit } from '../svc-audit';

/**
 * svc-aiops: the prompt registry. Every AI turn runs on one pinned, live prompt version of its
 * organisation. An organisation without one gets a copy of the platform default (migration 003).
 */
export interface Prompt { name: string; version: string; template: string; tools: Record<string, string> }

export async function livePrompt(tx: Tx, ctx: TenantContext, organizationId: string, name: string): Promise<Prompt> {
  const own = (await tx.query(`select name, version, template, tools from app.prompt_version where organization_id = $1 and name = $2 and status = 'live'
                               order by created_at desc limit 1`, [organizationId, name])).rows[0];
  if (own) return own;
  const d = (await tx.query(`select * from platform.default_prompt($1)`, [name])).rows[0];
  if (!d) throw new Error(`no prompt named ${name}`);
  await tx.query(`insert into app.prompt_version (tenant_id, organization_id, name, version, template, tools, status, changelog)
                  values ($1,$2,$3,$4,$5,$6,'live','Copied from the platform default') on conflict (organization_id, name, version) do nothing`,
    [ctx.tenantId, organizationId, name, d.version, d.template, d.tools]);
  return { name, version: d.version, template: d.template, tools: d.tools };
}

/** {{placeholder}} substitution; unknown placeholders render empty, values are never interpreted. */
export function render(template: string, vars: Record<string, string>) {
  return template.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_, k: string) => vars[k] ?? '').trim();
}

const NewVersion = z.object({ organizationId: z.string().uuid(), template: z.string().min(50).max(50_000), tools: z.record(z.string().max(4000)).optional(), changelog: z.string().min(3).max(1000) });

export function registerAiops(app: FastifyInstance) {
  app.get('/v1/prompts', async (req) => {
    const p = requireUser(req, 'admin');
    return withTenant(ctxOf(req, p), async (tx) => ({ items: (await tx.query(
      `select id, organization_id, name, version, status, changelog, created_at from app.prompt_version order by name, created_at desc`)).rows }));
  });

  /** Publishing a new version retires the previous live one (audited). */
  app.post('/v1/prompts/:name/versions', async (req, reply) => {
    const p = requireUser(req, 'admin');
    const { name } = req.params as { name: string };
    const body = parse(NewVersion, req.body);
    const ctx = ctxOf(req, p);
    const row = await withTenant(ctx, async (tx) => {
      const cur = await livePrompt(tx, ctx, body.organizationId, name).catch(() => null);
      if (!cur) throw notFound('Prompt');
      const next = String((Number.parseInt(cur.version, 10) || 0) + 1);
      await tx.query(`update app.prompt_version set status = 'retired' where organization_id = $1 and name = $2 and status = 'live'`, [body.organizationId, name]);
      const r = await tx.query(`insert into app.prompt_version (tenant_id, organization_id, name, version, template, tools, status, changelog)
                                values ($1,$2,$3,$4,$5,$6,'live',$7) on conflict do nothing returning id, version`,
        [ctx.tenantId, body.organizationId, name, next, body.template, body.tools ?? cur.tools, body.changelog]);
      if (!r.rows[0]) throw conflict('That version already exists');
      await audit(tx, ctx, { organizationId: body.organizationId, action: 'prompt.published', objectType: 'prompt_version', objectId: r.rows[0].id, after: { name, version: next }, reason: body.changelog });
      return r.rows[0];
    });
    return reply.code(201).send(row);
  });

  /** AI spend per organisation this month (gw-llm attribution rows). */
  app.get('/v1/ai/usage', async (req) => {
    const p = requireUser(req, 'supervisor');
    return withTenant(ctxOf(req, p), async (tx) => ({ items: (await tx.query(
      `select l.organization_id, count(*)::int as calls, sum(l.input_tokens)::int as input_tokens, sum(l.output_tokens)::int as output_tokens,
         sum(l.cached_tokens)::int as cached_tokens, sum(l.cost_usd)::float as cost_usd,
         (select monthly_budget_usd from app.ai_agent a where a.organization_id = l.organization_id and a.status = 'live' limit 1)::float as budget_usd
       from app.llm_call l where l.created_at >= date_trunc('month', now()) group by l.organization_id`)).rows }));
  });
}
