import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { inject } from 'vitest';
import { hashPassword, newToken } from '../src/lib/crypto';
import { ulid } from '../src/lib/ids';

export async function ownerClient() {
  const c = new pg.Client({ connectionString: inject('ownerUrl') });
  await c.connect();
  return c;
}

export interface SeededOrg {
  tenantId: string;
  orgId: string;
  userId: string;
  email: string;
  password: string;
  token: string;
  rows: Record<string, string>; // table -> id of the seeded row
}

/**
 * Inserts one row into EVERY app table for one organisation, as the owner (bypassing RLS).
 * The isolation test fails for any app table missing from `rows`, so a new table must be added here.
 */
export async function seedOrg(c: pg.Client, tenantId: string, opts: { root?: boolean; role?: 'agent' | 'supervisor' | 'admin'; slug?: string } = {}): Promise<SeededOrg> {
  const orgId = randomUUID();
  const rows: Record<string, string> = {};
  const ins = async (table: string, cols: Record<string, unknown>) => {
    const keys = Object.keys(cols);
    const { rows: r } = await c.query(
      `insert into app.${table} (tenant_id, organization_id, ${keys.join(', ')}) values ($1, $2, ${keys.map((_, i) => `$${i + 3}`).join(', ')}) returning id`,
      [tenantId, orgId, ...keys.map((k) => cols[k])]);
    rows[table] = r[0].id;
    return r[0].id as string;
  };

  await c.query(`insert into app.organization (id, tenant_id, organization_id, name, slug, is_root) values ($1, $2, $1, $3, $4, $5)`,
    [orgId, tenantId, `Org ${orgId.slice(0, 4)}`, opts.slug ?? `org-${orgId.slice(0, 8)}`, opts.root ?? false]);
  rows.organization = orgId;

  const email = `user-${orgId.slice(0, 8)}@example.test`;
  const password = 'correct horse battery staple';
  const userId = await ins('app_user', { email, name: 'Test User', role: opts.role ?? 'admin', password_hash: await hashPassword(password) });
  await ins('user_org_access', { user_id: userId });
  const { token, hash } = newToken();
  await ins('session', { user_id: userId, token_hash: hash, expires_at: new Date(Date.now() + 86400_000) });

  const skill = await ins('skill', { name: 'Disputes' });
  await ins('agent_skill', { user_id: userId, skill_id: skill });
  const hours = await ins('business_hours', { name: 'Default' });
  const sla = await ins('sla_policy', { name: 'Default', first_response_s: 120, business_hours_id: hours });
  const queue = await ins('queue', { name: 'General', sla_policy_id: sla, business_hours_id: hours });
  await ins('queue_member', { queue_id: queue, user_id: userId });
  const conn = await ins('channel_connection', { kind: 'web_chat', name: 'Website', public_key: `wk_${orgId.slice(0, 12)}`, default_queue_id: queue });
  await ins('canned_response', { shortcut: 'hi', title: 'Greeting', body: 'Hello' });
  await ins('disposition', { code: 'resolved', label: 'Resolved' });
  await ins('config_version', { object_type: 'queue', object_id: queue, version: 1, payload: {} });

  const customer = await ins('customer', { name: 'Customer' });
  await ins('customer_identity', { customer_id: customer, kind: 'email', value: `c-${orgId.slice(0, 8)}@example.test` });
  await ins('consent_record', { customer_id: customer, purpose: 'service', granted: true, mechanism: 'test' });

  const conv = await ins('conversation', { customer_id: customer, channel: 'web_chat', channel_connection_id: conn, queue_id: queue });
  await ins('message', { conversation_id: conv, role: 'customer', body: 'hello' });
  await ins('work_item', { type: 'chat', conversation_id: conv, customer_id: customer, queue_id: queue });
  await ins('agent_presence', { user_id: userId });

  const ticket = await ins('ticket', { number: Math.floor(Math.random() * 1e9), subject: 'Test', customer_id: customer });
  await ins('ticket_event', { ticket_id: ticket, kind: 'created' });
  await ins('sla_timer', { subject_type: 'ticket', subject_id: ticket, kind: 'resolution', target_ms: 3600_000 });

  await ins('kb_article', { title: 'Article', body: 'Body' });
  await ins('prompt_version', { name: 'support-agent', version: '1.0.0', template: 'x' });
  await ins('ai_agent', { name: 'Assistant', persona_name: 'Assistant', disclosure_text: 'I am an AI assistant.' });
  await ins('llm_call', { purpose: 'turn', provider: 'scripted', model: 'scripted', conversation_id: conv });
  await ins('tool_call', { tool: 'kb.search', tier: 0, success: true, conversation_id: conv });
  await ins('disclosure_record', { conversation_id: conv, channel: 'web_chat', text: 'AI' });
  await ins('audit_event', { action: 'test', object_type: 'test', hash: Buffer.alloc(32) });
  await ins('resolution_ledger', { conversation_id: conv, kind: 'contained', status: 'provisional' });
  await ins('job', { kind: 'test.noop', run_at: new Date(Date.now() + 86400_000 * 365) });
  await ins('idempotency_key', { key: `k-${orgId}`, route: 'POST /x', status_code: 200, response: {} });
  const outboxId = ulid();
  await c.query(`insert into app.outbox (id, tenant_id, organization_id, type, source, subject, data, dispatched_at)
                 values ($1, $2, $3, 'akili.conversation.conversation.created', 'test', 'x', '{}', now())`, [outboxId, tenantId, orgId]);
  rows.outbox = outboxId;

  return { tenantId, orgId, userId, email, password, token, rows };
}

export async function seedTenant(c: pg.Client, slug = `t-${randomUUID().slice(0, 8)}`) {
  const { rows } = await c.query(`insert into platform.tenant (slug, name) values ($1, $1) returning id`, [slug]);
  return rows[0].id as string;
}

/**
 * Runs every consumer over one tenant's new outbox events, then its due jobs, until nothing is left
 * (the worker is off in tests). `seen` carries the events already handled between calls.
 */
export async function drain(c: pg.Client, tenantId: string, seen: Set<string>, opts: { skip?: string[]; allJobs?: boolean } = {}) {
  const { handlersFor } = await import('../src/lib/events');
  const { jobHandler } = await import('../src/lib/jobs');
  for (let round = 0; round < 10; round++) {
    let work = 0;
    const events = (await c.query(`select * from app.outbox where tenant_id = $1 order by id`, [tenantId])).rows.filter((r) => !seen.has(r.id));
    for (const r of events) {
      seen.add(r.id);
      work++;
      const e = { id: r.id, tenantId: r.tenant_id, organizationId: r.organization_id, type: r.type, source: r.source, subject: r.subject, data: r.data, time: '' };
      for (const h of handlersFor(r.type)) if (!opts.skip?.includes(h.name)) await h.fn(e as never);
    }
    const jobs = (await c.query(`select * from app.job where tenant_id = $1 and done_at is null ${opts.allJobs ? '' : 'and run_at <= now()'} order by run_at, id`, [tenantId])).rows;
    for (const j of jobs) {
      work++;
      const fn = jobHandler(j.kind);
      if (fn) await fn({ id: j.id, tenantId: j.tenant_id, organizationId: j.organization_id, kind: j.kind, payload: j.payload, attempts: j.attempts });
      await c.query(`update app.job set done_at = now() where id = $1`, [j.id]);
    }
    if (!work) return;
  }
}
