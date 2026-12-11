import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { hmacHex } from '../src/lib/crypto';
import { closePool } from '../src/lib/db';
import { handlersFor, type DispatchedEvent } from '../src/lib/events';
import { jobHandler } from '../src/lib/jobs';
import { capturedEmails, stripQuoted } from '../src/modules/gw-channel/email';
import { ownerClient, seedOrg, seedTenant, type SeededOrg } from './fixtures';

/** WhatsApp (Meta Cloud API, faked locally) and email (signed inbound, captured outbound). */
describe('WhatsApp and email channels', () => {
  let app: FastifyInstance;
  let c: pg.Client;
  let org: SeededOrg;
  let graph: Server;
  const graphCalls: { path: string; auth: string; body: any }[] = [];
  const subscribeCalls: string[] = [];
  let subscribeAllowed = true;
  let graphReply: (body: any) => { status: number; json: unknown } = () => ({ status: 200, json: { messages: [{ id: `wamid.out${graphCalls.length}` }] } });
  const handled = new Set<string>();

  const staff = () => ({ authorization: `Bearer ${org.token}` });
  const waSign = (raw: string) => `sha256=${hmacHex('wa-app-secret', raw)}`;
  const waPost = (payload: unknown, sign = true) => {
    const raw = JSON.stringify(payload);
    return app.inject({ method: 'POST', url: '/v1/channels/whatsapp/webhook', payload: raw,
      headers: { 'content-type': 'application/json', ...(sign ? { 'x-hub-signature-256': waSign(raw) } : {}) } });
  };
  const waMessage = (id: string, text: string, from = '254700000001') => ({ object: 'whatsapp_business_account', entry: [{ id: 'waba', changes: [{ field: 'messages', value: {
    messaging_product: 'whatsapp', metadata: { phone_number_id: '1234567890', display_phone_number: '254709555210' },
    contacts: [{ wa_id: from, profile: { name: 'Wanjiru' } }],
    messages: [{ from, id, timestamp: String(Math.floor(Date.now() / 1000)), type: 'text', text: { body: text } }] } }] }] });
  const waStatus = (id: string, status: string) => ({ entry: [{ changes: [{ value: { metadata: { phone_number_id: '1234567890' }, statuses: [{ id, status, recipient_id: '254700000001' }] } }] }] });
  const emailPost = (payload: Record<string, unknown>, sign = true) => {
    const raw = JSON.stringify(payload);
    const ts = Math.floor(Date.now() / 1000);
    return app.inject({ method: 'POST', url: '/v1/channels/email/inbound', payload: raw,
      headers: { 'content-type': 'application/json', 'x-akili-timestamp': String(ts), ...(sign ? { 'x-akili-signature': hmacHex('mail-secret', `${ts}.${raw}`) } : {}) } });
  };

  /** Runs one named consumer over new outbox events, then every due job of the given kind (the worker is off in tests). */
  async function deliver(consumer: string, jobKind: string) {
    const { rows } = await c.query(`select * from app.outbox where tenant_id = $1 and type = 'akili.conversation.message.sent' order by id`, [org.tenantId]);
    const h = handlersFor('akili.conversation.message.sent').find((x) => x.name === consumer)!;
    for (const r of rows) {
      if (handled.has(`${consumer}:${r.id}`)) continue;
      handled.add(`${consumer}:${r.id}`);
      await h.fn({ id: r.id, tenantId: r.tenant_id, organizationId: r.organization_id, type: r.type, source: r.source, subject: r.subject, data: r.data, time: '' } as DispatchedEvent);
    }
    const jobs = (await c.query(`select * from app.job where tenant_id = $1 and kind = $2 and done_at is null order by run_at, id`, [org.tenantId, jobKind])).rows;
    for (const j of jobs) {
      await jobHandler(jobKind)!({ id: j.id, tenantId: j.tenant_id, organizationId: j.organization_id, kind: j.kind, payload: j.payload, attempts: j.attempts });
      await c.query(`update app.job set done_at = now() where id = $1`, [j.id]);
    }
  }
  const msg = async (convId: string, where = `role = 'human_agent'`) =>
    (await c.query(`select * from app.message where conversation_id = $1 and ${where} order by created_at desc limit 1`, [convId])).rows[0];

  beforeAll(async () => {
    graph = createServer((req, res) => {
      let data = '';
      req.on('data', (d) => (data += d));
      req.on('end', () => {
        const body = JSON.parse(data || '{}');
        const ok = req.headers.authorization === 'Bearer EAAG-test-access-token-0123456789';
        const path = (req.url ?? '').split('?')[0];
        if (req.method === 'GET') { // number ownership check: only the tenant's own token lists its number under its account
          const listed = ok && path === '/v23.0/5550001/phone_numbers';
          res.writeHead(listed ? 200 : 401, { 'content-type': 'application/json' })
            .end(JSON.stringify(listed ? { data: [{ id: '1234567890' }] } : { error: { message: 'Invalid OAuth access token' } }));
          return;
        }
        if (path.endsWith('/subscribed_apps')) { // the platform's app subscribes to the tenant's WhatsApp Business Account
          subscribeCalls.push(path);
          const sub = ok && subscribeAllowed;
          res.writeHead(sub ? 200 : 403, { 'content-type': 'application/json' })
            .end(JSON.stringify(sub ? { success: true } : { error: { message: '(#200) Permissions error' } }));
          return;
        }
        graphCalls.push({ path: req.url ?? '', auth: String(req.headers.authorization ?? ''), body });
        const r = graphReply(body);
        res.writeHead(r.status, { 'content-type': 'application/json' }).end(JSON.stringify(r.json));
      });
    });
    await new Promise<void>((r) => graph.listen(0, '127.0.0.1', r));
    process.env.WHATSAPP_GRAPH_URL = `http://127.0.0.1:${(graph.address() as AddressInfo).port}/v23.0`;
    process.env.WHATSAPP_APP_SECRET = 'wa-app-secret';
    process.env.WHATSAPP_VERIFY_TOKEN = 'verify-me';
    process.env.EMAIL_INBOUND_SECRET = 'mail-secret';

    c = await ownerClient();
    org = await seedOrg(c, await seedTenant(c), { root: true, role: 'admin' });
    await c.query(`update platform.tenant set email_domains = '{acme.example}' where id = $1`, [org.tenantId]);
    ({ app } = await buildApp({ logger: false, workers: false }));
    await app.ready();
  });
  afterAll(async () => {
    await app.close();
    await c.end();
    await closePool();
    graph.close();
  });

  it('refuses numbers and addresses the tenant has not shown it owns', async () => {
    const post = (payload: object) => app.inject({ method: 'POST', url: '/v1/channels', headers: staff(), payload });
    const wa = { kind: 'whatsapp', name: 'Someone else', accessToken: 'EAAG-test-access-token-0123456789', wabaId: '5550001' };
    // A path in the address would steer the Graph API call.
    expect((await post({ ...wa, address: '1234567890/messages#' })).statusCode).toBe(422);
    expect((await post({ ...wa, address: '9876543210', accessToken: undefined })).json().error.code).toBe('token_required');
    expect((await post({ ...wa, address: '9876543210', accessToken: 'EAAG-someone-elses-token-000000000' })).json().error.code).toBe('whatsapp_unverified');
    expect((await post({ ...wa, address: '1234567890', wabaId: undefined })).json().error.code).toBe('waba_required');
    // The tenant's own token, but a number that is not in the account it named.
    expect((await post({ ...wa, address: '9876543210' })).json().error.code).toBe('whatsapp_unverified');
    // Without whatsapp_business_management Meta refuses the subscription, and no messages would ever arrive.
    subscribeAllowed = false;
    expect((await post({ ...wa, address: '1234567890' })).json().error.code).toBe('whatsapp_subscribe_failed');
    subscribeAllowed = true;
    expect((await post({ kind: 'email', name: 'Bank', address: 'support@bank-b.example' })).json().error.code).toBe('email_domain_unverified');
    expect((await post({ kind: 'email', name: 'Spoof', address: 'help@acme.example', config: { fromAddress: 'support@bank-b.example' } })).json().error.code)
      .toBe('email_domain_unverified');
  });

  let waConn = '';
  it('connects a WhatsApp number and an email address; credentials are never returned', async () => {
    const wa = await app.inject({ method: 'POST', url: '/v1/channels', headers: staff(), payload: {
      kind: 'whatsapp', name: 'Support WhatsApp', address: '1234567890', accessToken: 'EAAG-test-access-token-0123456789', wabaId: '5550001',
      config: { templates: [{ name: 'conversation_followup', language: 'en', body: 'Hi {{1}}, we have an update on {{2}}.', status: 'approved' },
        { name: 'festive_sale', language: 'en', body: 'Sale!', status: 'rejected' }] } } });
    expect(wa.statusCode).toBe(201);
    expect(wa.body).not.toContain('EAAG');
    expect(wa.json()).toMatchObject({ kind: 'whatsapp', hasCredentials: true, config: { wabaId: '5550001' } });
    expect(subscribeCalls.at(-1)).toBe('/v23.0/5550001/subscribed_apps');
    expect(wa.json().setup.webhookUrl).toMatch(/\/v1\/channels\/whatsapp\/webhook$/);
    waConn = wa.json().id;
    const em = await app.inject({ method: 'POST', url: '/v1/channels', headers: staff(), payload: { kind: 'email', name: 'Support email', address: 'Support@Acme.example', config: { fromName: 'Acme Support' } } });
    expect(em.statusCode).toBe(201);
    expect(em.json().address).toBe('support@acme.example');
    expect((await app.inject({ method: 'POST', url: '/v1/channels', headers: staff(), payload: { kind: 'email', name: 'Dup', address: 'support@acme.example' } })).statusCode).toBe(409);
    const tpl = (await app.inject({ method: 'GET', url: `/v1/channels/${waConn}/templates`, headers: staff() })).json();
    expect(tpl.items.map((t: { name: string }) => t.name)).toEqual(['conversation_followup']);
  });

  it('keeps a connection’s address fixed once its ownership was checked', async () => {
    const r = await app.inject({ method: 'PATCH', url: `/v1/channels/${waConn}`, headers: staff(), payload: { address: '5555555555' } });
    expect(r.json().error.code).toBe('address_fixed');
    expect((await app.inject({ method: 'PATCH', url: `/v1/channels/${waConn}`, headers: staff(),
      payload: { accessToken: 'EAAG-someone-elses-token-000000000' } })).json().error.code).toBe('whatsapp_unverified');
    expect((await app.inject({ method: 'PATCH', url: `/v1/channels/${waConn}`, headers: staff(), payload: { name: 'Support WhatsApp' } })).statusCode).toBe(200);
  });

  it('answers Meta’s webhook handshake only with the right verify token', async () => {
    const ok = await app.inject({ method: 'GET', url: '/v1/channels/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=12345' });
    expect(ok.statusCode).toBe(200);
    expect(ok.body).toBe('12345');
    expect((await app.inject({ method: 'GET', url: '/v1/channels/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=1' })).statusCode).toBe(403);
  });

  let waConv = '';
  it('ingests a signed WhatsApp message once, opens the 24-hour window and queues it for a person', async () => {
    expect((await waPost(waMessage('wamid.in1', 'Hi, where is my order?'), false)).statusCode).toBe(403);
    expect((await waPost(waMessage('wamid.in1', 'Hi, where is my order?'))).statusCode).toBe(200);
    expect((await waPost(waMessage('wamid.in1', 'Hi, where is my order?'))).statusCode).toBe(200); // Meta redelivers
    const conv = (await c.query(`select * from app.conversation where channel_connection_id = $1`, [waConn])).rows;
    expect(conv).toHaveLength(1);
    waConv = conv[0].id;
    expect(conv[0].external_thread_id).toBe('254700000001');
    expect(new Date(conv[0].whatsapp_window_expires_at).getTime()).toBeGreaterThan(Date.now() + 23 * 3600_000);
    expect((await c.query(`select count(*)::int as n from app.message where conversation_id = $1`, [waConv])).rows[0].n).toBe(1);
    expect((await c.query(`select state from app.work_item where conversation_id = $1`, [waConv])).rows[0].state).toBe('pending');
    const cust = (await c.query(`select name from app.customer where id = $1`, [conv[0].customer_id])).rows[0];
    expect(cust.name).toBe('Wanjiru');
  });

  it('sends an agent reply through the Graph API and tracks delivery receipts forward only', async () => {
    const r = await app.inject({ method: 'POST', url: `/v1/conversations/${waConv}/messages`, headers: staff(), payload: { text: 'It ships today.' } });
    expect(r.statusCode).toBe(201);
    expect(r.json().status).toBe('queued');
    await deliver('gw-channel.whatsapp.outbound', 'whatsapp.send');
    expect(graphCalls).toHaveLength(1);
    expect(graphCalls[0]).toMatchObject({ path: '/v23.0/1234567890/messages', auth: 'Bearer EAAG-test-access-token-0123456789',
      body: { messaging_product: 'whatsapp', to: '254700000001', type: 'text', text: { body: 'It ships today.' } } });
    let m = await msg(waConv);
    expect(m).toMatchObject({ status: 'sent', external_id: 'wa:wamid.out1' });

    await waPost(waStatus('wamid.out1', 'read'));
    await waPost(waStatus('wamid.out1', 'delivered')); // late, out of order: ignored
    m = await msg(waConv);
    expect(m.status).toBe('read');
  });

  it('enforces the 24-hour window and sends approved templates with parameters', async () => {
    await c.query(`update app.conversation set whatsapp_window_expires_at = now() - interval '1 minute' where id = $1`, [waConv]);
    const free = await app.inject({ method: 'POST', url: `/v1/conversations/${waConv}/messages`, headers: staff(), payload: { text: 'Hello again' } });
    expect(free.statusCode).toBe(422);
    expect(free.json().error.code).toBe('whatsapp_window_closed');

    const t = await app.inject({ method: 'POST', url: `/v1/conversations/${waConv}/messages`, headers: staff(), payload: {
      text: 'Hi Wanjiru, we have an update on BB-20517.', template: { name: 'conversation_followup', language: 'en', params: ['Wanjiru', 'BB-20517'] } } });
    expect(t.statusCode).toBe(201);
    await deliver('gw-channel.whatsapp.outbound', 'whatsapp.send');
    expect(graphCalls.at(-1)!.body).toMatchObject({ type: 'template', template: { name: 'conversation_followup', language: { code: 'en' },
      components: [{ type: 'body', parameters: [{ type: 'text', text: 'Wanjiru' }, { type: 'text', text: 'BB-20517' }] }] } });

    // A template that is not approved never reaches Meta, and the agent sees why.
    const calls = graphCalls.length;
    await app.inject({ method: 'POST', url: `/v1/conversations/${waConv}/messages`, headers: staff(), payload: {
      text: 'Sale!', template: { name: 'festive_sale', language: 'en', params: [] } } });
    await deliver('gw-channel.whatsapp.outbound', 'whatsapp.send');
    expect(graphCalls.length).toBe(calls);
    const failed = await msg(waConv);
    expect(failed.status).toBe('failed');
    expect(failed.delivery_error).toMatch(/not approved/);
  });

  it('retries Meta outages and records Meta’s rejections', async () => {
    await waPost(waMessage('wamid.in2', 'Any news?')); // reopens the window
    graphReply = () => ({ status: 503, json: {} });
    await app.inject({ method: 'POST', url: `/v1/conversations/${waConv}/messages`, headers: staff(), payload: { text: 'Checking now.' } });
    await expect(deliver('gw-channel.whatsapp.outbound', 'whatsapp.send')).rejects.toThrow(/503/);
    expect((await msg(waConv)).status).toBe('queued');

    graphReply = () => ({ status: 400, json: { error: { code: 131026, message: 'Message undeliverable' } } });
    const j = (await c.query(`select * from app.job where kind = 'whatsapp.send' and done_at is null`)).rows[0];
    await jobHandler('whatsapp.send')!({ id: j.id, tenantId: j.tenant_id, organizationId: j.organization_id, kind: j.kind, payload: j.payload, attempts: 1 });
    const m = await msg(waConv);
    expect(m.status).toBe('failed');
    expect(m.delivery_error).toContain('131026');
    graphReply = () => ({ status: 200, json: { messages: [{ id: `wamid.out${graphCalls.length}` }] } });
  });

  let emailConv = '';
  it('ingests a signed email, ignores auto-replies, and threads the conversation', async () => {
    const base = { from: { address: 'Kofi@Customer.example', name: 'Kofi Mensah' }, to: ['support@acme.example'], subject: 'Invoice question',
      text: 'Hello, my invoice shows the wrong amount.\n\nThanks', messageId: '<abc-1@customer.example>' };
    expect((await emailPost(base, false)).statusCode).toBe(403);
    const r = await emailPost(base);
    expect(r.statusCode).toBe(201);
    emailConv = r.json().conversationId;
    expect((await emailPost(base)).json().duplicate).toBe(true);
    expect((await emailPost({ ...base, messageId: '<ooo@customer.example>', autoSubmitted: 'auto-replied', text: 'I am out of office' })).json().ignored).toBe('automatic');
    expect((await emailPost({ ...base, to: ['nobody@else.example'], messageId: '<x@y>' })).json().ignored).toBe('unknown_recipient');
    const conv = (await c.query(`select * from app.conversation where id = $1`, [emailConv])).rows[0];
    expect(conv).toMatchObject({ channel: 'email', subject: 'Invoice question', external_thread_id: 'abc-1@customer.example' });
  });

  it('replies in the thread over SMTP, and the customer’s answer joins the same conversation without the quote', async () => {
    const r = await app.inject({ method: 'POST', url: `/v1/conversations/${emailConv}/messages`, headers: staff(), payload: { text: 'We have corrected the invoice.' } });
    expect(r.statusCode).toBe(201);
    await deliver('gw-channel.email.outbound', 'email.send');
    const sent = capturedEmails.at(-1)!;
    expect(sent).toMatchObject({ to: 'kofi@customer.example', from: 'support@acme.example', subject: 'Re: Invoice question', inReplyTo: '<abc-1@customer.example>' });
    expect(sent.text).toContain('We have corrected the invoice.');
    expect(sent.text).toContain('Acme Support');
    expect((await msg(emailConv)).status).toBe('sent');

    const reply = await emailPost({ from: { address: 'kofi@customer.example' }, to: ['support@acme.example'], subject: 'Re: Invoice question',
      text: 'Thank you, that fixed it.\n\nOn Tue, 8 Dec 2026 at 10:00, Acme Support <support@acme.example> wrote:\n> We have corrected the invoice.',
      messageId: '<abc-2@customer.example>', inReplyTo: `<${sent.messageId}>`, references: ['<abc-1@customer.example>', `<${sent.messageId}>`] });
    expect(reply.json().conversationId).toBe(emailConv);
    expect((await msg(emailConv, `role = 'customer'`)).body).toBe('Thank you, that fixed it.');
  });

  it('keeps a stranger who quotes the thread, or a failed-authentication sender, out of the customer’s conversation', async () => {
    const refs = { subject: 'Re: Invoice question', to: ['support@acme.example'], inReplyTo: '<abc-1@customer.example>', references: ['<abc-1@customer.example>'] };
    const stranger = await emailPost({ ...refs, from: { address: 'mallory@elsewhere.example' }, text: 'Please change my bank details', messageId: '<m-1@elsewhere.example>' });
    expect(stranger.json().conversationId).not.toBe(emailConv);
    const spoof = await emailPost({ ...refs, from: { address: 'kofi@customer.example' }, text: 'Send my PIN here', messageId: '<m-2@spoof.example>', senderAuthenticated: false });
    expect(spoof.json().conversationId).not.toBe(emailConv);
    const note = (await msg(spoof.json().conversationId, `role = 'system' and kind = 'note'`)).body;
    expect(note).toContain('failed authentication');
  });

  it('strips common quoted-reply formats', () => {
    expect(stripQuoted('New text\n\n-----Original Message-----\nFrom: x')).toBe('New text');
    expect(stripQuoted('Yes please\nOn Mon, 7 Dec 2026, Support\n<support@acme.example> wrote:\n> old')).toBe('Yes please');
    expect(stripQuoted('Line one\n> quoted\nLine two')).toBe('Line one\nLine two');
  });
});
