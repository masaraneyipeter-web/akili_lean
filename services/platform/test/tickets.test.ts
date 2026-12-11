import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { hmacHex, newToken } from '../src/lib/crypto';
import { closePool } from '../src/lib/db';
import { capturedEmails } from '../src/modules/gw-channel/email';
import { drain, ownerClient, seedOrg, seedTenant, type SeededOrg } from './fixtures';

/** Tickets (Annex A): email intake, lifecycle invariants, the four clocks, reopen, wrap-up. */
describe('tickets and SLA clocks', () => {
  let app: FastifyInstance;
  let c: pg.Client;
  let org: SeededOrg;
  let supToken = '';
  const seen = new Set<string>();
  const agent = () => ({ authorization: `Bearer ${org.token}` });
  const sup = () => ({ authorization: `Bearer ${supToken}` });
  const run = () => drain(c, org.tenantId, seen, { skip: ['svc-routing.route', 'svc-routing.route-on-presence'] });

  const email = (payload: Record<string, unknown>) => {
    const raw = JSON.stringify({ to: ['help@tickets.example'], subject: 'Refund not received', ...payload });
    const ts = Math.floor(Date.now() / 1000);
    return app.inject({ method: 'POST', url: '/v1/channels/email/inbound', payload: raw,
      headers: { 'content-type': 'application/json', 'x-akili-timestamp': String(ts), 'x-akili-signature': hmacHex('mail-secret', `${ts}.${raw}`) } });
  };
  const ticketOf = async (conversationId: string) => (await c.query(`select * from app.ticket where conversation_id = $1 order by created_at desc limit 1`, [conversationId])).rows[0];
  const clocks = async (ticketId: string) => {
    const rows = (await c.query(`select * from app.sla_timer where subject_type = 'ticket' and subject_id = $1 order by started_at`, [ticketId])).rows;
    const latest = new Map(rows.map((r) => [r.kind, r]));
    const state = (k: string) => { const r = latest.get(k); return !r ? 'none' : r.stopped_at ? 'stopped' : r.paused_at ? 'paused' : 'running'; };
    return { fr: state('first_response'), nr: state('next_response'), res: state('resolution'), cwt: state('customer_waiting'), rows };
  };
  const status = (id: string, body: Record<string, unknown>, headers = agent()) => app.inject({ method: 'POST', url: `/v1/tickets/${id}/status`, headers, payload: body });

  beforeAll(async () => {
    process.env.EMAIL_INBOUND_SECRET = 'mail-secret';
    c = await ownerClient();
    org = await seedOrg(c, await seedTenant(c), { root: true, role: 'agent' });
    await c.query(`update app.sla_policy set first_response_s = 3600, next_response_s = 7200, resolution_s = 86400 where id = $1`, [org.rows.sla_policy]);
    await c.query(`insert into app.channel_connection (tenant_id, organization_id, kind, name, address, default_queue_id) values ($1,$2,'email','Help','help@tickets.example',$3)`,
      [org.tenantId, org.orgId, org.rows.queue]);
    // A supervisor in the same organisation.
    const u = (await c.query(`insert into app.app_user (tenant_id, organization_id, email, name, role) values ($1,$2,$3,'Grace Supervisor','supervisor') returning id`,
      [org.tenantId, org.orgId, `sup-${org.orgId.slice(0, 8)}@example.test`])).rows[0].id;
    await c.query(`insert into app.user_org_access (tenant_id, organization_id, user_id) values ($1,$2,$3)`, [org.tenantId, org.orgId, u]);
    const { token, hash } = newToken();
    await c.query(`insert into app.session (tenant_id, organization_id, user_id, token_hash, expires_at) values ($1,$2,$3,$4, now() + interval '1 day')`, [org.tenantId, org.orgId, u, hash]);
    supToken = token;
    ({ app } = await buildApp({ logger: false, workers: false }));
    await app.ready();
  });
  afterAll(async () => {
    await app.close();
    await c.end();
    await closePool();
  });

  let conv = '';
  let ticketId = '';
  it('turns every new email into a ticket with first-response, resolution and waiting clocks', async () => {
    const r = await email({ from: { address: 'amina@customer.example', name: 'Amina Yusuf' }, text: 'I was promised a refund last week.', messageId: '<t-1@customer.example>' });
    expect(r.statusCode).toBe(201);
    conv = r.json().conversationId;
    await run();
    const t = await ticketOf(conv);
    expect(t).toMatchObject({ status: 'open', channel: 'email', subject: 'Refund not received', priority: 'normal' });
    expect(Number(t.number)).toBeGreaterThan(0);
    ticketId = t.id;
    const k = await clocks(ticketId);
    expect([k.fr, k.nr, k.res, k.cwt]).toEqual(['running', 'none', 'running', 'running']);
    expect(Number(k.rows.find((x) => x.kind === 'first_response').target_ms)).toBe(3600_000);
  });

  it('lets an agent take the ticket, and enforces the pending rules', async () => {
    const a = await app.inject({ method: 'POST', url: `/v1/tickets/${ticketId}/assign`, headers: agent(), payload: { userId: org.userId } });
    expect(a.statusCode).toBe(200);
    expect(a.json()).toMatchObject({ status: 'assigned', assignee: 'Test User' });
    expect((await app.inject({ method: 'POST', url: `/v1/tickets/${ticketId}/assign`, headers: agent(), payload: { userId: null } })).statusCode).toBe(422);

    // Cannot wait on the customer before asking them anything (anti-gaming rule), nor wait without a reason.
    await status(ticketId, { status: 'in_progress' });
    const early = await status(ticketId, { status: 'pending_customer', pendingReason: 'Need the transaction id' });
    expect(early.json().error.code).toBe('no_request_sent');
    expect((await status(ticketId, { status: 'pending_internal' })).json().error.code).toBe('pending_reason_required');
    expect((await status(ticketId, { status: 'closed' })).json().error.code).toBe('supervisor_only');
    expect((await status(ticketId, { status: 'reopened' })).json().error.code).toBe('invalid_transition');
  });

  it('sends a public reply through the email thread and stops the first-response clock', async () => {
    const r = await app.inject({ method: 'POST', url: `/v1/tickets/${ticketId}/comments`, headers: agent(), payload: { text: 'Could you send the transaction id?', internal: false } });
    expect(r.statusCode).toBe(201);
    await app.inject({ method: 'POST', url: `/v1/tickets/${ticketId}/comments`, headers: agent(), payload: { text: 'Checked the ledger: no refund issued.' } });
    await run();
    const sent = capturedEmails.at(-1)!;
    expect(sent).toMatchObject({ to: 'amina@customer.example', subject: 'Re: Refund not received', inReplyTo: '<t-1@customer.example>' });
    expect(sent.text).toContain('Could you send the transaction id?');
    expect(sent.text).not.toContain('ledger'); // internal comments never leave
    const t = await ticketOf(conv);
    expect(t.first_response_at).not.toBeNull();
    expect((await clocks(ticketId)).fr).toBe('stopped');

    const detail = (await app.inject({ method: 'GET', url: `/v1/tickets/${ticketId}`, headers: agent() })).json();
    const has = (kind: string, start: string) => detail.events.some((e: { kind: string; text: string }) => e.kind === kind && e.text.startsWith(start));
    expect(has('public', 'I was promised a refund')).toBe(true);
    expect(has('public', 'Could you send the transaction id')).toBe(true);
    expect(has('internal', 'Checked the ledger')).toBe(true);
  });

  it('pauses resolution while waiting on the customer, but never the waiting clock, and resumes on their reply', async () => {
    const p = await status(ticketId, { status: 'pending_customer', pendingReason: 'Transaction id requested' });
    expect(p.statusCode).toBe(200);
    expect(p.json().pendingReason).toBe('Transaction id requested');
    let k = await clocks(ticketId);
    expect([k.res, k.cwt]).toEqual(['paused', 'running']);

    await email({ from: { address: 'amina@customer.example' }, subject: 'Re: Refund not received', text: 'It is TRF-55102.\n\n> Could you send the transaction id?',
      messageId: '<t-2@customer.example>', inReplyTo: `<${capturedEmails.at(-1)!.messageId}>` });
    await run();
    expect((await ticketOf(conv)).status).toBe('in_progress');
    k = await clocks(ticketId);
    expect([k.res, k.nr, k.cwt]).toEqual(['running', 'running', 'running']);
  });

  it('retargets clocks from the original start when the priority rises', async () => {
    const r = await app.inject({ method: 'PATCH', url: `/v1/tickets/${ticketId}`, headers: agent(), payload: { priority: 'urgent', reason: 'Regulatory complaint risk' } });
    expect(r.statusCode).toBe(200);
    const res = (await clocks(ticketId)).rows.find((x) => x.kind === 'resolution' && !x.stopped_at);
    expect(Number(res.target_ms)).toBe(86400_000 / 4);
  });

  it('resolves, auto-closes after the confirmation window, and reopens on a reply inside the reopen window', async () => {
    const r = await status(ticketId, { status: 'resolved', reason: 'Refund reissued' });
    expect(r.statusCode).toBe(200);
    let k = await clocks(ticketId);
    expect([k.fr, k.nr, k.res, k.cwt]).toEqual(['stopped', 'stopped', 'stopped', 'running']);
    expect((await status(ticketId, { status: 'in_progress' })).json().error.code).toBe('invalid_transition');

    // The confirmation window elapses.
    await c.query(`update app.job set run_at = now() - interval '1 second' where kind = 'ticket.autoclose' and payload->>'ticketId' = $1`, [ticketId]);
    await run();
    expect((await ticketOf(conv)).status).toBe('closed');
    expect((await clocks(ticketId)).cwt).toBe('stopped');

    await email({ from: { address: 'amina@customer.example' }, subject: 'Re: Refund not received', text: 'Still nothing in my account.',
      messageId: '<t-3@customer.example>', inReplyTo: '<t-2@customer.example>' });
    await run();
    const t = await ticketOf(conv);
    expect(t).toMatchObject({ status: 'reopened', reopen_count: 1 });
    k = await clocks(ticketId);
    expect([k.res, k.cwt]).toEqual(['running', 'running']);
    // The breach record of the first cycle survives: two resolution instances exist.
    expect(k.rows.filter((x) => x.kind === 'resolution')).toHaveLength(2);
  });

  it('opens a new linked ticket for a reply after the reopen window', async () => {
    await status(ticketId, { status: 'resolved' });
    await status(ticketId, { status: 'closed' }, sup());
    await c.query(`update app.ticket set closed_at = now() - interval '30 days' where id = $1`, [ticketId]);
    await email({ from: { address: 'amina@customer.example' }, subject: 'Re: Refund not received', text: 'Different problem now.',
      messageId: '<t-4@customer.example>', inReplyTo: '<t-3@customer.example>' });
    await run();
    const t = await ticketOf(conv);
    expect(t.id).not.toBe(ticketId);
    expect(t.status).toBe('open');
    const link = (await c.query(`select body from app.ticket_event where ticket_id = $1 and kind = 'link'`, [t.id])).rows[0];
    expect(link.body).toMatch(/Follows closed ticket #/);
  });

  it('creates a ticket from a chat once, and resolves it when the chat is wrapped up', async () => {
    const chat = org.rows.conversation;
    await c.query(`update app.conversation set assigned_user_id = $2, ai_led = false where id = $1`, [chat, org.userId]);
    const r = await app.inject({ method: 'POST', url: '/v1/tickets', headers: agent(), payload: { conversationId: chat, subject: 'Card blocked abroad', priority: 'high', assignToMe: true } });
    expect(r.statusCode).toBe(201);
    expect(r.json()).toMatchObject({ status: 'assigned', priority: 'high', channel: 'web_chat', conversationId: chat });
    expect((await app.inject({ method: 'POST', url: '/v1/tickets', headers: agent(), payload: { conversationId: chat, subject: 'Again' } })).statusCode).toBe(409);
    await status(r.json().id, { status: 'in_progress' });

    const close = await app.inject({ method: 'POST', url: `/v1/conversations/${chat}/close`, headers: agent(), payload: { dispositionCode: 'resolved' } });
    expect(close.statusCode).toBe(200);
    await run();
    expect((await c.query(`select status from app.ticket where id = $1`, [r.json().id])).rows[0].status).toBe('resolved');

    const mine = (await app.inject({ method: 'GET', url: '/v1/tickets?scope=mine&status=any', headers: agent() })).json();
    expect(mine.items.some((x: { id: string }) => x.id === r.json().id)).toBe(true);
    const events = (await c.query(`select data from app.outbox where type = 'akili.ticket.ticket.status_changed' and data->>'ticketId' = $1`, [r.json().id])).rows;
    expect(events.map((e) => e.data.to)).toEqual(['in_progress', 'resolved']); // created already assigned
  });

  it('runs response clocks on the queue’s business hours, but the customer-waiting clock on the wall clock', async () => {
    // A calendar that is closed today (open only on a holiday-free weekday other than today, in UTC).
    const today = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date().getUTCDay()]!;
    const other = today === 'mon' ? 'tue' : 'mon';
    const hours = (await c.query(`insert into app.business_hours (tenant_id, organization_id, name, timezone, weekly) values ($1,$2,'Office','UTC',$3) returning id`,
      [org.tenantId, org.orgId, { [other]: [['09:00', '17:00']] }])).rows[0].id;
    await c.query(`update app.sla_policy set business_hours_id = $2 where id = $1`, [org.rows.sla_policy, hours]);
    try {
      const r = await email({ from: { address: 'kofi@customer.example', name: 'Kofi Mensah' }, text: 'Where is my order?', subject: 'Order late', messageId: '<bh-1@customer.example>' });
      expect(r.statusCode).toBe(201);
      await run();
      const t = await ticketOf(r.json().conversationId);
      const k = await clocks(t.id);
      const fr = k.rows.find((x) => x.kind === 'first_response');
      expect(fr.calendar).toMatchObject({ timezone: 'UTC' });
      expect(k.rows.find((x) => x.kind === 'customer_waiting').calendar).toBeNull();

      // The breach check is not due before the calendar's next opening (at least 09:00 on another day).
      const due = (await c.query(`select min(run_at) as at from app.job where kind = 'sla.check' and payload->>'timerId' = $1`, [fr.id])).rows[0].at as Date;
      const nextOpenEarliest = new Date(); nextOpenEarliest.setUTCHours(24 + 9, 0, 0, 0);
      expect(due.getTime()).toBeGreaterThanOrEqual(nextOpenEarliest.getTime());

      // The desk shows it as paused outside business hours, with the full target still left.
      const dto = (await app.inject({ method: 'GET', url: `/v1/tickets/${t.id}`, headers: agent() })).json();
      const clocksOut = (dto.ticket ?? dto).clocks as { kind: string; pausedAt?: number; pauseReason?: string; startedAt: number; targetMs: number }[];
      const frOut = clocksOut.find((x) => x.kind === 'first_response')!;
      expect(frOut.pauseReason).toBe('Outside business hours');
      expect(frOut.pausedAt! - frOut.startedAt).toBe(0);
      expect(clocksOut.find((x) => x.kind === 'customer_waiting')!.pausedAt).toBeUndefined();
    } finally {
      await c.query(`update app.sla_policy set business_hours_id = null where id = $1`, [org.rows.sla_policy]);
    }
  });
});
