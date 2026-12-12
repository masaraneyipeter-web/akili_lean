import { CONFIG_KINDS, ConfigWriteRequest, DEFAULT_MODEL_ROUTE, MODEL_ROUTES, PROJECTED_KINDS, type ConfigKind } from '@akili/contracts';
import type { FastifyInstance } from 'fastify';
import { randomBytes } from 'node:crypto';
import { systemQuery, withTenant, type TenantContext, type Tx } from '../../lib/db';
import { forbidden, notFound, unprocessable } from '../../lib/errors';
import { ctxOf, parse, requireUser, type Principal } from '../../lib/http';
import { audit } from '../svc-audit';

/**
 * svc-config, admin side (Part VIII: every admin change is versioned and audited).
 *
 * Each object the admin console edits has a version history in app.config_version: at most one draft,
 * one live version, and the superseded ones before it. Publishing makes the draft live and, for the
 * projected kinds, writes it onto the operational table the rest of the platform reads (queues, SLA
 * policies, AI agents …) in the same transaction. Other kinds are stored and versioned only, and the
 * console says so.
 */

const LABEL: Record<ConfigKind, string> = {
  orgs: 'Organisation', roles: 'Role', skills: 'Skill', calendars: 'Business hours', slaPolicies: 'SLA policy', queues: 'Queue',
  lifecycles: 'Lifecycle', dispositionSets: 'Dispositions', customFields: 'Custom field', webChat: 'Web chat', whatsapp: 'WhatsApp',
  email: 'Email channel', aiAgents: 'AI agent', tools: 'Tool', handover: 'Handover policy', guardrails: 'Guardrail policy',
  languages: 'Languages', articles: 'Article', workflows: 'Workflow',
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);
const isProjected = (k: ConfigKind) => (PROJECTED_KINDS as readonly string[]).includes(k);

type Payload = Record<string, any>;
type Projector = (tx: Tx, ctx: TenantContext, id: string, orgId: string, p: Payload) => Promise<void>;

const minutes = (n: unknown) => Math.max(60, Math.round(Number(n ?? 0) * 60));
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'org';
// The console numbers days from Monday (0 = Monday), as ISO 8601 does.
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

async function existsIn(tx: Tx, table: string, id: unknown) {
  return isUuid(id) && !!(await tx.query(`select 1 from app.${table} where id = $1`, [id])).rows[0];
}

/** Writes a published object onto the platform's operational tables. */
const PROJECTORS: Partial<Record<ConfigKind, Projector>> = {
  async orgs(tx, ctx, id, _org, p) {
    if (await existsIn(tx, 'organization', id)) {
      await tx.query(`update app.organization set name = $2, brand_color = $3, jurisdiction = $4 where id = $1`, [id, p.name, p.color ?? null, p.jurisdiction ?? null]);
      return;
    }
    let s = slug(p.short || p.name);
    if ((await tx.query(`select 1 from app.organization where slug = $1`, [s])).rows[0]) s = `${s}-${randomBytes(2).toString('hex')}`;
    await tx.query(`insert into app.organization (id, tenant_id, organization_id, name, slug, brand_color, jurisdiction) values ($1,$2,$1,$3,$4,$5,$6)`,
      [id, ctx.tenantId, p.name, s, p.color ?? null, p.jurisdiction ?? null]);
    // Every admin of the tenant can reach the new organisation; others are granted it from Users.
    const admins = (await tx.query(`select id from app.app_user where role = 'admin' and status <> 'suspended'`)).rows;
    for (const a of admins)
      await tx.query(`insert into app.user_org_access (tenant_id, organization_id, user_id) values ($1,$2,$3) on conflict do nothing`, [ctx.tenantId, id, a.id]);
  },

  async skills(tx, ctx, id, org, p) {
    const kind = p.category === 'language' ? 'language' : p.category === 'channel' ? 'channel' : 'topic';
    await tx.query(`insert into app.skill (id, tenant_id, organization_id, name, kind) values ($1,$2,$3,$4,$5)
                    on conflict (id) do update set name = excluded.name, kind = excluded.kind`, [id, ctx.tenantId, org, p.name, kind]);
  },

  async calendars(tx, ctx, id, org, p) {
    const weekly: Record<string, string[][]> = {};
    for (const h of (p.hours ?? []) as { day: number; open: string | null; close: string | null }[])
      weekly[DAYS[h.day] ?? 'mon'] = h.open && h.close ? [[h.open, h.close]] : [];
    await tx.query(`insert into app.business_hours (id, tenant_id, organization_id, name, timezone, weekly, holidays) values ($1,$2,$3,$4,$5,$6,$7)
                    on conflict (id) do update set name = excluded.name, timezone = excluded.timezone, weekly = excluded.weekly, holidays = excluded.holidays`,
      [id, ctx.tenantId, org, p.name, p.timezone || 'Africa/Nairobi', weekly, JSON.stringify(p.holidays ?? [])]);
  },

  async slaPolicies(tx, ctx, id, org, p) {
    const targets: Record<string, Record<string, number>> = {};
    for (const t of (p.targets ?? []) as { priority: string; firstResponseMin: number; nextResponseMin: number; resolutionMin: number }[])
      targets[t.priority] = { first_response_s: minutes(t.firstResponseMin), next_response_s: minutes(t.nextResponseMin), resolution_s: minutes(t.resolutionMin) };
    const normal = targets.normal ?? Object.values(targets)[0] ?? {};
    const hours = (await existsIn(tx, 'business_hours', p.calendarId)) ? p.calendarId : null;
    await tx.query(`insert into app.sla_policy (id, tenant_id, organization_id, name, first_response_s, next_response_s, resolution_s, targets, pause_on, business_hours_id)
                    values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
                    on conflict (id) do update set name = excluded.name, first_response_s = excluded.first_response_s, next_response_s = excluded.next_response_s,
                      resolution_s = excluded.resolution_s, targets = excluded.targets, pause_on = excluded.pause_on, business_hours_id = excluded.business_hours_id,
                      version = app.sla_policy.version + 1`,
      [id, ctx.tenantId, org, p.name, normal.first_response_s ?? null, normal.next_response_s ?? null, normal.resolution_s ?? null, targets, p.pauseOn ?? [], hours]);
  },

  async queues(tx, ctx, id, org, p) {
    const sla = (await existsIn(tx, 'sla_policy', p.slaPolicyId)) ? p.slaPolicyId : null;
    const hours = (await existsIn(tx, 'business_hours', p.calendarId)) ? p.calendarId : null;
    const skills = ((p.skills ?? []) as { skillId: string }[]).map((s) => s.skillId).filter(isUuid);
    const channels = ((p.channels ?? []) as string[]).filter((c) => ['web_chat', 'whatsapp', 'email'].includes(c));
    await tx.query(`insert into app.queue (id, tenant_id, organization_id, name, channels, required_skills, language, routing_method, sla_policy_id, business_hours_id, offer_timeout_s)
                    values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
                    on conflict (id) do update set name = excluded.name, channels = excluded.channels, required_skills = excluded.required_skills,
                      language = excluded.language, routing_method = excluded.routing_method, sla_policy_id = excluded.sla_policy_id,
                      business_hours_id = excluded.business_hours_id, offer_timeout_s = excluded.offer_timeout_s, version = app.queue.version + 1`,
      [id, ctx.tenantId, org, p.name, channels, skills, (p.languages ?? [])[0] ?? null, p.strategy === 'least_occupied' ? 'least_occupied' : 'longest_idle',
        sla, hours, Math.min(300, Math.max(10, Number(p.offerTimeoutSec ?? 30)))]);
  },

  async dispositionSets(tx, ctx, _id, org, p) {
    // The desk reads one flat table of codes per organisation; the published tree replaces it.
    await tx.query(`delete from app.disposition where organization_id = $1`, [org]);
    const walk = async (nodes: { id: string; label: string; children?: unknown[] }[], parent: string | null) => {
      for (const n of nodes ?? []) {
        await tx.query(`insert into app.disposition (tenant_id, organization_id, code, label, parent_code) values ($1,$2,$3,$4,$5)`, [ctx.tenantId, org, n.id, n.label, parent]);
        await walk((n.children ?? []) as never, n.id);
      }
    };
    await walk(p.tree ?? [], null);
  },

  async webChat(tx, ctx, id, org, p) {
    const cur = (await tx.query(`select config from app.channel_connection where id = $1 and kind = 'web_chat'`, [id])).rows[0];
    // The name customers see is the brand's, not the channel's internal name ("Baobab website").
    const brandName = cur?.config?.brandName
      ?? (await tx.query(`select name from app.organization where id = $1`, [org])).rows[0]?.name ?? p.name;
    const settings = {
      brandName, accent: p.brandColor, greeting: p.greeting, launcherLabel: p.launcherLabel, position: p.position,
      allowedOrigins: ((p.allowedDomains ?? []) as string[]).map((d) => (d.startsWith('http') ? d : `https://${d}`)),
      preChat: p.preChat, attachments: !!p.attachments, csat: !!p.csat, humanButton: p.humanButton !== false,
    };
    if (cur) {
      await tx.query(`update app.channel_connection set name = $2, config = $3, status = $4 where id = $1`,
        [id, p.name, { ...cur.config, ...settings }, p.status === 'not_installed' ? 'inactive' : 'active']);
      return;
    }
    const agent = (await tx.query(`select id from app.ai_agent where organization_id = $1 and status = 'live' and 'web_chat' = any(channels) limit 1`, [org])).rows[0];
    const queue = (await tx.query(`select id from app.queue where organization_id = $1 and 'web_chat' = any(channels) order by created_at limit 1`, [org])).rows[0];
    await tx.query(`insert into app.channel_connection (id, tenant_id, organization_id, kind, name, public_key, default_queue_id, config) values ($1,$2,$3,'web_chat',$4,$5,$6,$7)`,
      [id, ctx.tenantId, org, p.name, `wk_${randomBytes(12).toString('hex')}`, queue?.id ?? null, { ...settings, aiAgentId: agent?.id ?? null }]);
  },

  async aiAgents(tx, ctx, id, org, p) {
    const channels = ((p.channels ?? []) as string[]).filter((c) => ['web_chat', 'whatsapp', 'email'].includes(c));
    const threshold = Math.min(0.95, Math.max(0.3, Number(p.thresholds?.resolution ?? 0.62)));
    const status = ['draft', 'live', 'paused'].includes(p.status) ? p.status : 'draft';
    await tx.query(`insert into app.ai_agent (id, tenant_id, organization_id, name, persona_name, disclosure_text, model_route, handover_threshold, confident_threshold,
                      channels, monthly_budget_usd, status)
                    values ($1,$2,$3,$4,$4,$5,$6,$7,$8,$9,$10,$11)
                    on conflict (id) do update set name = excluded.name, persona_name = excluded.persona_name, disclosure_text = excluded.disclosure_text,
                      model_route = excluded.model_route, handover_threshold = excluded.handover_threshold, confident_threshold = excluded.confident_threshold,
                      channels = excluded.channels, monthly_budget_usd = excluded.monthly_budget_usd, status = excluded.status, version = app.ai_agent.version + 1`,
      [id, ctx.tenantId, org, p.name, p.disclosure, (MODEL_ROUTES as readonly string[]).includes(p.modelRoute) ? p.modelRoute : DEFAULT_MODEL_ROUTE,
        threshold, Math.max(threshold, Number(p.thresholds?.tool ?? 0.75)), channels, Math.max(0, Number(p.monthlyBudgetUsd ?? 0)), status]);
    // A live agent answers the organisation's web chat: point widgets that have none at it.
    if (status === 'live' && channels.includes('web_chat'))
      await tx.query(`update app.channel_connection set config = config || jsonb_build_object('aiAgentId', $2::text)
                      where organization_id = $1 and kind = 'web_chat' and coalesce(config->>'aiAgentId', '') = ''`, [org, id]);
  },

  async articles(tx, ctx, id, org, p) {
    const body = ((p.body ?? []) as { heading: string; text: string }[]).map((s) => `## ${s.heading}\n${s.text}`).join('\n\n');
    const status = p.status === 'published' ? 'published' : 'draft';
    await tx.query(`insert into app.kb_article (id, tenant_id, organization_id, title, body, locale, status) values ($1,$2,$3,$4,$5,$6,$7)
                    on conflict (id) do update set title = excluded.title, body = excluded.body, locale = excluded.locale, status = excluded.status,
                      version = app.kb_article.version + 1, updated_at = now()`,
      [id, ctx.tenantId, org, p.name, body || p.excerpt || p.name, p.language || 'en', status]);
  },
};

interface VersionRow { version: number; state: 'draft' | 'live' | 'superseded'; payload: Payload; changes: unknown[]; note: string | null; actor_name: string | null;
  published_at: Date; updated_at: Date; object_type: string; object_id: string; organization_id: string }

/** The console's VersionMeta, built from the stored versions (newest first). */
export function metaOf(rows: VersionRow[]) {
  const sorted = [...rows].sort((a, b) => b.version - a.version);
  const draft = sorted.find((r) => r.state === 'draft');
  const live = sorted.find((r) => r.state === 'live');
  const top = sorted[0]!;
  return {
    version: top.version, liveVersion: live?.version ?? 0, status: draft ? 'draft' : 'published',
    updatedAt: new Date(top.updated_at).getTime(), updatedBy: top.actor_name ?? 'System',
    history: sorted.map((r) => ({ version: r.version, at: new Date(r.updated_at).getTime(), actor: r.actor_name ?? 'System', note: r.note ?? '',
      changes: r.changes ?? [], state: r.state, snapshot: JSON.stringify(r.payload) })),
  };
}

/** The organisation a config object belongs to: its own (if in scope), else the tenant's root organisation. */
async function ownerOrg(tx: Tx, ctx: TenantContext, kind: ConfigKind, id: string, p: Payload | undefined) {
  if (kind === 'orgs' && (await existsIn(tx, 'organization', id))) return id;
  const want = p?.organizationId;
  if (isUuid(want)) {
    if (!ctx.orgIds.includes(want)) throw forbidden('Organisation not in your scope');
    return want;
  }
  const root = (await tx.query(`select id from app.organization where is_root limit 1`)).rows[0];
  return root && ctx.orgIds.includes(root.id) ? root.id : ctx.orgIds[0]!;
}

function kindOf(raw: string): ConfigKind {
  if (!(CONFIG_KINDS as readonly string[]).includes(raw)) throw notFound('Configuration kind');
  return raw as ConfigKind;
}

async function versions(tx: Tx, tenantId: string, kind: ConfigKind, id: string): Promise<VersionRow[]> {
  return (await tx.query(`select * from app.config_version where tenant_id = $1 and object_type = $2 and object_id = $3 order by version`, [tenantId, kind, id])).rows;
}

async function write(tx: Tx, ctx: TenantContext, p: Principal, kind: ConfigKind, id: string, body: ConfigWriteRequest, mode: 'draft' | 'publish') {
  if (isProjected(kind) && !isUuid(id)) throw unprocessable('bad_id', `A ${LABEL[kind]} id must be a uuid`);
  let rows = await versions(tx, ctx.tenantId, kind, id);
  const payload = body.payload ?? rows.find((r) => r.state === 'draft')?.payload;
  if (!payload) throw unprocessable('nothing_to_publish', 'There is no draft to publish');
  if (payload.id !== undefined && payload.id !== id) throw unprocessable('id_mismatch', 'The object id does not match the address');
  // Publishing writes the operational row first: a new organisation must exist before anything refers to it.
  if (mode === 'publish' && kind === 'orgs') await PROJECTORS.orgs!(tx, ctx, id, id, payload);
  const org = await ownerOrg(tx, ctx, kind, id, payload);
  if (!rows.length && body.baseline) {
    await tx.query(`insert into app.config_version (tenant_id, organization_id, object_type, object_id, version, payload, state, note, actor_name)
                    values ($1,$2,$3,$4,1,$5,'live','Imported from the running configuration','System')`, [ctx.tenantId, org, kind, id, body.baseline]);
    rows = await versions(tx, ctx.tenantId, kind, id);
  }
  const draft = rows.find((r) => r.state === 'draft');
  const next = (rows.at(-1)?.version ?? 0) + 1;
  const note = body.note ?? (mode === 'draft' ? 'Draft saved' : body.changes.length ? `Updated ${body.changes.length} field${body.changes.length === 1 ? '' : 's'}` : 'Published');
  if (mode === 'publish') await tx.query(`update app.config_version set state = 'superseded' where tenant_id = $1 and object_type = $2 and object_id = $3 and state = 'live'`, [ctx.tenantId, kind, id]);
  const state = mode === 'draft' ? 'draft' : 'live';
  if (draft)
    await tx.query(`update app.config_version set payload = $2, changes = $3, note = $4, actor_name = $5, state = $6, published_by = $7, updated_at = now(),
                      published_at = now() where id = (select id from app.config_version where tenant_id = $1 and object_type = $8 and object_id = $9 and state = 'draft')`,
      [ctx.tenantId, payload, JSON.stringify(body.changes), note, p.name, state, p.userId, kind, id]);
  else
    await tx.query(`insert into app.config_version (tenant_id, organization_id, object_type, object_id, version, payload, state, changes, note, actor_name, published_by)
                    values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`, [ctx.tenantId, org, kind, id, next, payload, state, JSON.stringify(body.changes), note, p.name, p.userId]);
  if (mode === 'publish' && kind !== 'orgs') await PROJECTORS[kind]?.(tx, ctx, id, org, payload);
  const version = draft?.version ?? next;
  await audit(tx, ctx, { organizationId: org, action: mode === 'draft' ? (rows.length ? 'config.draft_saved' : 'config.draft_created') : body.action ?? (rows.length ? 'config.published' : 'config.created'),
    objectType: LABEL[kind], objectId: id, after: { version, name: payload.name ?? null, changes: body.changes.slice(0, 50) }, reason: body.note ?? null });
  return metaOf(await versions(tx, ctx.tenantId, kind, id));
}

/** The operational rows the console shows for objects that have no version history yet. */
async function operational(tx: Tx, tenantId: string) {
  const q = async (sql: string, params: unknown[] = []) => (await tx.query(sql, params)).rows;
  return {
    orgs: await q(`select id, name, slug, is_root, brand_color, jurisdiction, created_at from app.organization order by is_root desc, name`),
    skills: await q(`select id, organization_id, name, kind from app.skill order by name`),
    calendars: await q(`select id, organization_id, name, timezone, weekly, holidays from app.business_hours order by name`),
    slaPolicies: await q(`select s.id, s.organization_id, s.name, s.first_response_s, s.next_response_s, s.resolution_s, s.targets, s.pause_on, s.business_hours_id,
                            (select count(*)::int from app.queue q where q.sla_policy_id = s.id) as queues from app.sla_policy s order by s.name`),
    queues: await q(`select id, organization_id, name, channels, required_skills, language, routing_method, sla_policy_id, business_hours_id, offer_timeout_s from app.queue order by name`),
    dispositions: await q(`select organization_id, code, label, parent_code from app.disposition order by label`),
    channels: await q(`select c.id, c.organization_id, c.kind, c.name, c.public_key, c.address, c.default_queue_id, c.config, c.status, c.created_at,
                         (select count(*)::int from app.conversation v where v.channel_connection_id = c.id and v.created_at > now() - interval '7 days') as conversations7d
                       from app.channel_connection c order by c.kind, c.name`),
    aiAgents: await q(`select a.id, a.organization_id, a.name, a.persona_name, a.disclosure_text, a.prompt_name, a.model_route, a.handover_threshold, a.confident_threshold,
                         a.channels, a.monthly_budget_usd, a.status, a.version,
                         (select coalesce(sum(cost_usd), 0) from app.llm_call l where l.organization_id = a.organization_id and l.created_at >= date_trunc('month', now())) as spent_usd,
                         (select count(*)::int from app.conversation v where v.organization_id = a.organization_id and v.ai_led and v.created_at > now() - interval '30 days') as conversations30d
                       from app.ai_agent a order by a.name`),
    articles: await q(`select id, organization_id, title, body, locale, status, version, updated_at from app.kb_article order by updated_at desc limit 1000`),
    promptVersions: await q(`select organization_id, name, version, status, changelog, created_at from app.prompt_version order by created_at desc limit 200`),
    tenantId,
  };
}

export function registerAdminConfig(app: FastifyInstance) {
  /** Everything the admin console needs at sign-in: version histories and the running configuration. */
  app.get('/v1/admin/config', async (req) => {
    const p = requireUser(req, 'admin');
    return withTenant(ctxOf(req, p), async (tx) => {
      const rows: VersionRow[] = (await tx.query(`select * from app.config_version where tenant_id = $1 order by object_type, object_id, version`, [p.tenantId])).rows;
      const byObject = new Map<string, VersionRow[]>();
      for (const r of rows) byObject.set(`${r.object_type}:${r.object_id}`, [...(byObject.get(`${r.object_type}:${r.object_id}`) ?? []), r]);
      const objects = [...byObject.values()].map((vs) => {
        const top = [...vs].sort((a, b) => b.version - a.version)[0]!;
        return { kind: top.object_type, id: top.object_id, organizationId: top.organization_id, payload: top.payload, meta: metaOf(vs) };
      });
      return { projectedKinds: PROJECTED_KINDS, objects, operational: await operational(tx, p.tenantId) };
    });
  });

  app.put('/v1/admin/config/:kind/:id/draft', async (req) => {
    const p = requireUser(req, 'admin');
    const { kind, id } = req.params as { kind: string; id: string };
    const body = parse(ConfigWriteRequest, req.body);
    if (!body.payload) throw unprocessable('payload_required', 'A draft needs the edited object');
    const k = kindOf(kind);
    return { meta: await withTenant(ctxOf(req, p), (tx) => write(tx, ctxOf(req, p), p, k, id, body, 'draft')) };
  });

  app.post('/v1/admin/config/:kind/:id/publish', async (req) => {
    const p = requireUser(req, 'admin');
    const { kind, id } = req.params as { kind: string; id: string };
    const body = parse(ConfigWriteRequest, req.body);
    const k = kindOf(kind);
    // A new organisation must be inside the transaction's scope before its row can be written. Only a new one:
    // an existing organisation outside this admin's scope stays out of reach.
    const base = ctxOf(req, p);
    let ctx = base;
    if (k === 'orgs' && isUuid(id) && !base.orgIds.includes(id)) {
      const all: string[] = (await systemQuery(`select platform.tenant_orgs($1) as ids`, [p.tenantId])).rows[0]?.ids ?? [];
      if (all.includes(id)) throw forbidden('That organisation is outside your access');
      ctx = { ...base, orgIds: [...base.orgIds, id] };
    }
    return { meta: await withTenant(ctx, (tx) => write(tx, ctx, p, k, id, body, 'publish')) };
  });

  app.delete('/v1/admin/config/:kind/:id/draft', async (req) => {
    const p = requireUser(req, 'admin');
    const { kind, id } = req.params as { kind: string; id: string };
    const k = kindOf(kind);
    const ctx = ctxOf(req, p);
    return withTenant(ctx, async (tx) => {
      const d = (await tx.query(`delete from app.config_version where tenant_id = $1 and object_type = $2 and object_id = $3 and state = 'draft' returning *`,
        [p.tenantId, k, id])).rows[0];
      if (!d) throw notFound('Draft');
      await audit(tx, ctx, { organizationId: d.organization_id, action: 'config.draft_discarded', objectType: LABEL[k], objectId: id, after: { version: d.version } });
      const rest = await versions(tx, p.tenantId, k, id);
      return { meta: rest.length ? metaOf(rest) : null };
    });
  });
}
