import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { closePool } from '../src/lib/db';
import { drain, ownerClient, seedOrg, seedTenant, type SeededOrg } from './fixtures';

/** Forcing an agent offline hands their open work back to the queue. */
describe('routing when an agent goes offline', () => {
  let app: FastifyInstance;
  let c: pg.Client;
  let agent: SeededOrg;
  let sup: SeededOrg;
  const seen = new Set<string>();

  beforeAll(async () => {
    c = await ownerClient();
    const t = await seedTenant(c);
    agent = await seedOrg(c, t, { role: 'agent' });
    sup = await seedOrg(c, t, { root: true, role: 'supervisor' });
    await c.query(`insert into app.user_org_access (tenant_id, organization_id, user_id) values ($1, $2, $3)`, [t, agent.orgId, sup.userId]);
    ({ app } = await buildApp({ logger: false, workers: false }));
    await app.ready();
  });
  afterAll(async () => {
    await app.close();
    await c.end();
    await closePool();
  });

  it('returns active work to the queue and tells the customer', async () => {
    const conv = agent.rows.conversation;
    await c.query(`update app.work_item set state = 'active', assigned_user_id = $2 where id = $1`, [agent.rows.work_item, agent.userId]);
    await c.query(`update app.conversation set assigned_user_id = $2 where id = $1`, [conv, agent.userId]);
    await c.query(`update app.agent_presence set state = 'on_interaction' where user_id = $1`, [agent.userId]);

    const r = await app.inject({ method: 'PUT', url: `/v1/agents/${agent.userId}/state`, headers: { authorization: `Bearer ${sup.token}` },
      payload: { state: 'offline', reason: 'Left without signing out' } });
    expect(r.statusCode).toBe(200);
    await drain(c, agent.tenantId, seen);

    const w = (await c.query(`select state, assigned_user_id from app.work_item where id = $1`, [agent.rows.work_item])).rows[0];
    expect(w).toEqual({ state: 'pending', assigned_user_id: null });
    expect((await c.query(`select assigned_user_id from app.conversation where id = $1`, [conv])).rows[0].assigned_user_id).toBeNull();
    const msgs = (await c.query(`select body from app.message where conversation_id = $1 and kind = 'transition'`, [conv])).rows;
    expect(msgs.map((m) => m.body)).toContain('Transferring you to another member of the team.');
  });
  it('transfers only to someone who can work on the organisation', async () => {
    const outsider = await seedOrg(c, await seedTenant(c), { role: 'agent' });
    await c.query(`update app.work_item set state = 'active', assigned_user_id = $2 where id = $1`, [agent.rows.work_item, sup.userId]);
    const r = await app.inject({ method: 'POST', url: `/v1/work-items/${agent.rows.work_item}/transfer`, headers: { authorization: `Bearer ${sup.token}` },
      payload: { userId: outsider.userId, note: '' } });
    expect(r.statusCode).toBe(422);
    expect((await c.query(`select offered_to from app.work_item where id = $1`, [agent.rows.work_item])).rows[0].offered_to).toBeNull();
  });
});
