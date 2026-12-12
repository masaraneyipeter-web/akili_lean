/**
 * Onboards a paying customer: one tenant with working defaults and an invitation for its first admin.
 * Run by the platform operator on the host (owner connection), never from the API.
 *
 *   node dist/provision.js --slug acme --name "Acme Ltd" --admin-email ops@acme.example --admin-name "Jane Doe" \
 *     [--timezone Africa/Nairobi] [--brand "Acme"] [--color "#0b6e64"] [--ai-cap 50]
 *
 * --ai-cap is the customer's monthly AI spending cap in USD across all its organisations (default 50). Only the
 * operator can change it: node dist/set-ai-cap.js --slug acme --usd 120
 *
 * Creates: the tenant and its root organisation; one customer-facing organisation (the brand); 24/7 business
 * hours; a default SLA policy; a "General" queue on every channel; a web chat widget; an AI agent in draft
 * (it goes live when an admin publishes it from the console, after adding knowledge); default dispositions;
 * and the first admin, invited (prints the link; emails it if SMTP_URL is set).
 */
import { randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';
import pg from 'pg';
import { config } from './lib/config';
import { newToken } from './lib/crypto';

export interface ProvisionInput {
  slug: string; name: string; adminEmail: string; adminName: string; brand?: string; timezone?: string; color?: string; plan?: string;
  /** Email domains the operator has verified this tenant controls (it may then connect addresses on them). */
  emailDomains?: string[];
  /** The operator's monthly AI spending cap for the whole customer, USD (default 50). */
  aiCapUsd?: number;
}

const DISPOSITIONS = [
  { code: 'resolved', label: 'Resolved', children: [{ code: 'resolved_first_contact', label: 'Resolved on first contact' }, { code: 'resolved_follow_up', label: 'Resolved after follow-up' }] },
  { code: 'not_resolved', label: 'Not resolved', children: [{ code: 'escalated', label: 'Escalated' }, { code: 'customer_unreachable', label: 'Customer unreachable' }] },
  { code: 'no_action', label: 'No action needed', children: [{ code: 'spam', label: 'Spam or wrong recipient' }] },
];

export async function provision(ownerUrl: string, i: ProvisionInput) {
  if (!/^[a-z0-9-]{2,40}$/.test(i.slug)) throw new Error('slug must be 2–40 lowercase letters, digits or hyphens');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(i.adminEmail)) throw new Error('admin email is not valid');
  if (i.aiCapUsd !== undefined && !(Number.isFinite(i.aiCapUsd) && i.aiCapUsd >= 0)) throw new Error('ai cap must be a number of USD, 0 or more');
  const c = new pg.Client({ connectionString: ownerUrl });
  await c.connect();
  try {
    await c.query('begin');
    if ((await c.query(`select 1 from platform.tenant where slug = $1`, [i.slug])).rows[0]) throw new Error(`tenant ${i.slug} already exists`);
    if ((await c.query(`select 1 from app.app_user where lower(email) = lower($1)`, [i.adminEmail])).rows[0]) throw new Error('that admin email already has an account');
    const tenantId = (await c.query(`insert into platform.tenant (slug, name, plan, email_domains, ai_monthly_cap_usd) values ($1, $2, $3, $4, $5) returning id`,
      [i.slug, i.name, i.plan ?? 'growth', (i.emailDomains ?? []).map((d) => d.trim().toLowerCase()).filter(Boolean), i.aiCapUsd ?? 50])).rows[0].id as string;

    const org = async (name: string, slug: string, root: boolean) => {
      const id = (await c.query(`select gen_random_uuid() as id`)).rows[0].id as string;
      await c.query(`insert into app.organization (id, tenant_id, organization_id, name, slug, is_root, brand_color) values ($1,$2,$1,$3,$4,$5,$6)`,
        [id, tenantId, name, slug, root, root ? null : i.color ?? '#0b6e64']);
      return id;
    };
    const rootOrg = await org(i.name, i.slug, true);
    const brand = i.brand ?? i.name;
    const brandOrg = await org(brand, `${i.slug}-${brand.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20) || 'brand'}`, false);

    const ins = async (table: string, orgId: string, cols: Record<string, unknown>) => {
      const keys = Object.keys(cols);
      const r = await c.query(`insert into app.${table} (tenant_id, organization_id, ${keys.join(', ')}) values ($1, $2, ${keys.map((_, n) => `$${n + 3}`).join(', ')}) returning id`,
        [tenantId, orgId, ...keys.map((k) => cols[k])]);
      return r.rows[0]?.id as string;
    };

    const allDay = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, [['00:00', '24:00']]]));
    const hours = await ins('business_hours', brandOrg, { name: 'Always open', timezone: i.timezone ?? 'Africa/Nairobi', weekly: allDay });
    const sla = await ins('sla_policy', brandOrg, { name: 'Standard', first_response_s: 3600, next_response_s: 4 * 3600, resolution_s: 86400, business_hours_id: hours });
    const queue = await ins('queue', brandOrg, { name: 'General', channels: ['web_chat', 'whatsapp', 'email'], sla_policy_id: sla, business_hours_id: hours });
    const agent = await ins('ai_agent', brandOrg, { name: `${brand} assistant`, persona_name: `${brand} assistant`, status: 'draft',
      disclosure_text: `You're chatting with ${brand}'s AI assistant. A person can join at any time — just ask.`, monthly_budget_usd: 50 });
    const widgetKey = `wk_${randomBytes(12).toString('hex')}`;
    await ins('channel_connection', brandOrg, { kind: 'web_chat', name: `${brand} website`, public_key: widgetKey, default_queue_id: queue,
      config: { brandName: brand, accent: i.color ?? '#0b6e64', greeting: `Hi! You're chatting with ${brand}. How can we help?`, languages: ['en'], aiAgentId: agent } });
    for (const d of DISPOSITIONS) {
      await ins('disposition', rootOrg, { code: d.code, label: d.label });
      for (const ch of d.children) await ins('disposition', rootOrg, { code: ch.code, label: ch.label, parent_code: d.code });
    }

    const invite = newToken();
    const admin = await ins('app_user', rootOrg, { email: i.adminEmail, name: i.adminName, role: 'admin', status: 'invited', languages: ['en'],
      invite_token_hash: invite.hash, invite_expires_at: new Date(Date.now() + 7 * 86400_000) });
    for (const o of [rootOrg, brandOrg]) await c.query(`insert into app.user_org_access (tenant_id, organization_id, user_id) values ($1,$2,$3)`, [tenantId, o, admin]);
    await ins('agent_presence', rootOrg, { user_id: admin, state: 'offline' });
    await c.query('commit');

    const base = config.publicUrl.replace(/\/$/, '');
    return {
      tenantId, rootOrganizationId: rootOrg, organizationId: brandOrg, widgetKey, aiAgentId: agent,
      inviteUrl: `${base}/admin/?invite=${invite.token}`,
      embed: `<script src="${base}/widget.js" data-akili-key="${widgetKey}" async></script>`,
    };
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally {
    await c.end();
  }
}

if (process.argv[1]?.endsWith('provision.ts') || process.argv[1]?.endsWith('provision.js')) {
  const { values: v } = parseArgs({ options: {
    slug: { type: 'string' }, name: { type: 'string' }, 'admin-email': { type: 'string' }, 'admin-name': { type: 'string' },
    brand: { type: 'string' }, timezone: { type: 'string' }, color: { type: 'string' }, plan: { type: 'string' },
    'email-domain': { type: 'string', multiple: true }, 'ai-cap': { type: 'string' },
  } });
  if (!v.slug || !v.name || !v['admin-email'] || !v['admin-name']) {
    console.error('usage: provision --slug acme --name "Acme Ltd" --admin-email ops@acme.example --admin-name "Jane Doe" [--brand X] [--timezone Africa/Lagos] [--color #hex] [--email-domain acme.example ...] [--ai-cap 50]');
    process.exit(2);
  }
  provision(config.ownerDatabaseUrl(), { slug: v.slug, name: v.name, adminEmail: v['admin-email'], adminName: v['admin-name'], brand: v.brand, timezone: v.timezone, color: v.color, plan: v.plan, emailDomains: v['email-domain'],
    aiCapUsd: v['ai-cap'] === undefined ? undefined : Number(v['ai-cap']) })
    .then(async (r) => {
      const { sendSystemEmail } = await import('./modules/gw-channel/email');
      const emailed = await sendSystemEmail({ to: v['admin-email']!, subject: `Your AKILI workspace for ${v.name} is ready`,
        text: `Hello ${v['admin-name']},\n\nYour AKILI workspace is ready. Choose a password to sign in to the Admin Console:\n\n${r.inviteUrl}\n\nThe link works once and expires in 7 days.` }).catch(() => false);
      // The invite link is a credential: it is printed for the operator once, never logged.
      console.log(JSON.stringify({ ...r, emailed }, null, 2));
      process.exit(0);
    }, (e) => { console.error(`provision failed: ${(e as Error).message}`); process.exit(1); });
}
