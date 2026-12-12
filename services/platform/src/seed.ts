/**
 * Seeds the demo tenant (Savanna CX, a BPO serving Nyota Pay, Baobab Home Store and Mlima Insurance),
 * matching the front-end fixtures so the apps look the same live as in demo mode.
 *
 *   pnpm --filter @akili/platform seed            # creates it if missing
 *   SEED_PASSWORD=... pnpm ... seed               # sets every demo user's password
 *
 * Runs as the owner role (it creates a tenant). Never run against a production tenant's database
 * without SEED_ALLOW_PRODUCTION=1.
 */
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { articles, cannedResponses, dispositions, organizations, queues } from '@akili/testing/fixtures';
import { config } from './lib/config';
import { hashPassword } from './lib/crypto';

export interface SeedResult { tenantId: string; created: boolean; password?: string; users: { email: string; role: string }[]; widgetKeys: Record<string, string> }

const USERS = [
  { name: 'Thandi Dlamini', email: 'thandi@savanna-cx.example', role: 'agent', orgs: ['org_nyota', 'org_baobab', 'org_mlima'], languages: ['en', 'zu', 'sw'], skills: ['disputes', 'transfers', 'cards', 'orders', 'returns', 'policy', 'claims'] },
  { name: 'Kagiso Molefe', email: 'kagiso@savanna-cx.example', role: 'agent', orgs: ['org_nyota', 'org_mlima'], languages: ['en', 'af'], skills: ['disputes', 'policy', 'claims'] },
  { name: 'Grace Achieng', email: 'grace@savanna-cx.example', role: 'supervisor', orgs: ['org_nyota', 'org_baobab'], languages: ['en', 'sw'], skills: [] },
  { name: 'Adaeze Okafor', email: 'adaeze@savanna-cx.example', role: 'admin', orgs: ['root', 'org_nyota', 'org_baobab', 'org_mlima'], languages: ['en'], skills: [] },
] as const;

export async function seed(ownerUrl: string, opts: { password?: string; log?: (m: string) => void } = {}): Promise<SeedResult> {
  const log = opts.log ?? (() => {});
  const c = new pg.Client({ connectionString: ownerUrl });
  await c.connect();
  try {
    const existing = (await c.query(`select id from platform.tenant where slug = 'savanna'`)).rows[0];
    const widgetKeys: Record<string, string> = { org_nyota: 'wk_demo_nyota', org_baobab: 'wk_demo_baobab', org_mlima: 'wk_demo_mlima' };
    if (existing) {
      if (opts.password) {
        const h = await hashPassword(opts.password);
        await c.query(`update app.app_user set password_hash = $2 where tenant_id = $1`, [existing.id, h]);
        log('Demo tenant exists; passwords updated.');
      } else log('Demo tenant exists; nothing to do.');
      return { tenantId: existing.id, created: false, users: USERS.map((u) => ({ email: u.email, role: u.role })), widgetKeys };
    }
    const password = opts.password ?? randomBytes(9).toString('base64url');
    const hash = await hashPassword(password);
    await c.query('begin');
    const tenantId = (await c.query(`insert into platform.tenant (slug, name) values ('savanna', 'Savanna CX') returning id`)).rows[0].id as string;

    const orgIds: Record<string, string> = {};
    const mkOrg = async (key: string, name: string, slug: string, root: boolean, color: string | null) => {
      const id = (await c.query(`select gen_random_uuid() as id`)).rows[0].id;
      await c.query(`insert into app.organization (id, tenant_id, organization_id, name, slug, is_root, brand_color) values ($1,$2,$1,$3,$4,$5,$6)`,
        [id, tenantId, name, slug, root, color]);
      orgIds[key] = id;
    };
    await mkOrg('root', 'Savanna CX', 'savanna', true, null);
    for (const o of organizations) await mkOrg(o.id, o.name, o.short.toLowerCase(), false, o.color);

    const ins = async (table: string, org: string, cols: Record<string, unknown>) => {
      const keys = Object.keys(cols);
      const r = await c.query(`insert into app.${table} (tenant_id, organization_id, ${keys.join(', ')}) values ($1, $2, ${keys.map((_, i) => `$${i + 3}`).join(', ')}) returning id`,
        [tenantId, orgIds[org], ...keys.map((k) => cols[k])]);
      return r.rows[0]?.id as string;
    };

    // Skills, hours, SLA policies and queues per end-client.
    const skillIds: Record<string, Record<string, string>> = {};
    for (const o of organizations) {
      skillIds[o.id] = {};
      for (const q of queues.filter((x) => x.organizationId === o.id)) for (const s of q.skills)
        skillIds[o.id][s] ??= await ins('skill', o.id, { name: s[0].toUpperCase() + s.slice(1) });
      const tz = o.id === 'org_mlima' ? 'Africa/Johannesburg' : o.id === 'org_nyota' ? 'Africa/Lagos' : 'Africa/Nairobi';
      await ins('business_hours', o.id, { name: 'Office hours', timezone: tz, weekly: { mon: [['08:00', '17:00']], tue: [['08:00', '17:00']], wed: [['08:00', '17:00']], thu: [['08:00', '17:00']], fri: [['08:00', '17:00']] } });
    }
    const queueIds: Record<string, string> = {};
    for (const q of queues) {
      const sla = await ins('sla_policy', q.organizationId, { name: `${q.name} SLA`, first_response_s: q.slaThresholdSec, next_response_s: Math.max(120, q.slaThresholdSec),
        resolution_s: q.channel === 'email' ? 3 * 86400 : 86400 });
      queueIds[q.id] = await ins('queue', q.organizationId, { name: q.name, channels: q.channel === 'mixed' ? ['web_chat', 'whatsapp', 'email'] : [q.channel],
        required_skills: [], language: null, sla_policy_id: sla, offer_timeout_s: 30 });
    }

    // People.
    for (const u of USERS) {
      const home = u.role === 'admin' ? 'root' : u.orgs[0];
      const uid = await ins('app_user', home, { email: u.email, name: u.name, role: u.role, password_hash: hash, languages: u.languages, capacity: 1.0 });
      for (const o of u.orgs) await c.query(`insert into app.user_org_access (tenant_id, organization_id, user_id) values ($1,$2,$3)`, [tenantId, orgIds[o], uid]);
      await ins('agent_presence', home, { user_id: uid, state: 'offline' });
      if (u.role !== 'agent') continue;
      for (const q of queues.filter((x) => (u.orgs as readonly string[]).includes(x.organizationId) && x.skills.some((s) => (u.skills as readonly string[]).includes(s))))
        await ins('queue_member', q.organizationId, { queue_id: queueIds[q.id], user_id: uid });
      for (const o of u.orgs) for (const [name, sid] of Object.entries(skillIds[o] ?? {}))
        if ((u.skills as readonly string[]).includes(name)) await ins('agent_skill', o, { user_id: uid, skill_id: sid });
    }

    // AI agents: one per end-client, disclosed by name, handing over below the threshold (Part 0 §0.10).
    const aiAgentIds: Record<string, string> = {};
    for (const o of organizations)
      aiAgentIds[o.id] = await ins('ai_agent', o.id, { name: `${o.short} assistant`, persona_name: `${o.short} assistant`,
        disclosure_text: `You're chatting with ${o.short}'s AI assistant. A person can join at any time — just ask.` });

    // Channels: a web chat widget per end-client (public keys, not secrets).
    for (const o of organizations) {
      const q = queues.find((x) => x.organizationId === o.id && (x.channel === 'web_chat' || x.channel === 'mixed')) ?? queues.find((x) => x.organizationId === o.id)!;
      await ins('channel_connection', o.id, { kind: 'web_chat', name: `${o.short} website`, public_key: widgetKeys[o.id], default_queue_id: queueIds[q.id],
        config: { brandName: o.name, accent: o.color, greeting: `Hi! You're chatting with ${o.short}. How can we help?`, languages: ['en'], aiAgentId: aiAgentIds[o.id] } });
    }

    // Desk content: canned responses, dispositions, knowledge.
    for (const cr of cannedResponses) for (const o of cr.scope === 'tenant' ? ['root'] : organizations.map((x) => x.id))
      await ins('canned_response', o, { shortcut: cr.shortcut, title: cr.title, body: cr.text });
    for (const d of dispositions) {
      await ins('disposition', 'root', { code: d.id, label: d.label });
      for (const ch of d.children ?? []) await ins('disposition', 'root', { code: ch.id, label: ch.label, parent_code: d.id });
    }
    const kbOrg: Record<string, string> = { 'Nyota Help Centre': 'org_nyota', 'Mlima Knowledge': 'org_mlima', 'Baobab Help': 'org_baobab' };
    for (const a of articles) {
      if (a.status === 'review') continue;
      await ins('kb_article', kbOrg[a.kb] ?? 'root', { title: a.title, body: a.body.map((s) => `## ${s.heading}\n${s.text}`).join('\n\n'),
        locale: a.language, status: a.status, version: a.version });
    }
    await c.query('commit');
    log(`Seeded tenant Savanna CX (${tenantId}).`);
    return { tenantId, created: true, password, users: USERS.map((u) => ({ email: u.email, role: u.role })), widgetKeys };
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally {
    await c.end();
  }
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('seed.js')) {
  if (config.env === 'production' && process.env.SEED_ALLOW_PRODUCTION !== '1') {
    console.error('Refusing to seed demo data in production. Set SEED_ALLOW_PRODUCTION=1 to override.');
    process.exit(1);
  }
  seed(config.ownerDatabaseUrl(), { password: process.env.SEED_PASSWORD, log: (m) => console.log(m) })
    .then((r) => {
      if (r.created) {
        console.log('\nDemo sign-ins:');
        for (const u of r.users) console.log(`  ${u.role.padEnd(10)} ${u.email}`);
        if (!process.env.SEED_PASSWORD) console.log(`\nPassword for all demo users (shown once): ${r.password}`);
        console.log(`\nWidget keys: ${Object.entries(r.widgetKeys).map(([k, v]) => `${k}=${v}`).join(', ')}`);
      }
    })
    .catch((e) => { console.error(e); process.exit(1); });
}
