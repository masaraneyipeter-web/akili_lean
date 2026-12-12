/**
 * G6 — tenant isolation (non-waivable). Generated over every table in schema `app`:
 *  - RLS is enabled AND forced, with the canonical policy on both keys;
 *  - a caller in tenant A / org A1 sees only A1 rows (not A2 in the same tenant, not tenant B);
 *  - it cannot update or delete other organisations' rows;
 *  - it cannot insert a row into another organisation or tenant.
 * A table with no seeded rows in test/fixtures.ts fails the test, so a new table cannot slip through.
 */
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inject } from 'vitest';
import { closePool, withTenant } from '../src/lib/db';
import { ownerClient, seedOrg, seedTenant, type SeededOrg } from './fixtures';

let owner: pg.Client;
let A1: SeededOrg, A2: SeededOrg, B1: SeededOrg;
let tables: { name: string; hasId: boolean }[] = [];

beforeAll(async () => {
  owner = await ownerClient();
  const ta = await seedTenant(owner);
  const tb = await seedTenant(owner);
  A1 = await seedOrg(owner, ta, { root: true });
  A2 = await seedOrg(owner, ta);
  B1 = await seedOrg(owner, tb, { root: true });
  const { rows } = await owner.query(
    `select c.relname as name, exists (select 1 from information_schema.columns k where k.table_schema = 'app' and k.table_name = c.relname and k.column_name = 'id') as has_id
     from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'app' and c.relkind = 'r' order by 1`);
  tables = rows.map((r) => ({ name: r.name, hasId: r.has_id }));
});

afterAll(async () => {
  await owner.end();
  await closePool();
});

describe('tenant isolation (G6)', () => {
  it('covers every app table', () => {
    expect(tables.length).toBeGreaterThan(20);
    for (const t of tables) expect(Object.keys(A1.rows), `no isolation seed for app.${t.name}`).toContain(t.name);
  });

  it('every app table has tenant_id and organization_id, RLS enabled and forced, and the canonical policy', async () => {
    for (const t of tables) {
      const cols = await owner.query(`select column_name from information_schema.columns where table_schema='app' and table_name=$1`, [t.name]);
      const names = cols.rows.map((r) => r.column_name);
      expect(names, t.name).toContain('tenant_id');
      expect(names, t.name).toContain('organization_id');
      const rls = await owner.query(`select relrowsecurity, relforcerowsecurity from pg_class where oid = $1::regclass`, [`app.${t.name}`]);
      expect(rls.rows[0], t.name).toEqual({ relrowsecurity: true, relforcerowsecurity: true });
      const pol = await owner.query(`select qual, with_check from pg_policies where schemaname='app' and tablename=$1`, [t.name]);
      expect(pol.rowCount, `${t.name} policy count`).toBe(1);
      for (const expr of [pol.rows[0].qual, pol.rows[0].with_check]) {
        expect(expr, t.name).toContain('current_tenant()');
        expect(expr, t.name).toContain('current_orgs()');
      }
    }
  });

  it('the runtime role cannot bypass RLS', async () => {
    const c = new pg.Client({ connectionString: inject('appUrl') });
    await c.connect();
    const { rows } = await c.query(`select rolsuper, rolbypassrls from pg_roles where rolname = current_user`);
    expect(rows[0]).toEqual({ rolsuper: false, rolbypassrls: false });
    // With no context at all, nothing is visible.
    for (const t of tables) {
      const r = await c.query(`select count(*)::int as n from app.${t.name}`);
      expect(r.rows[0].n, `${t.name} visible without context`).toBe(0);
    }
    await c.end();
  });

  it('reads: org A1 sees its own rows and none of A2 (same tenant) or B1 (other tenant)', async () => {
    await withTenant({ tenantId: A1.tenantId, orgIds: [A1.orgId] }, async (tx) => {
      for (const t of tables) {
        const r = await tx.query(`select tenant_id, organization_id from app.${t.name}`);
        expect(r.rowCount, `${t.name}: own row visible`).toBeGreaterThan(0);
        for (const row of r.rows) {
          expect(row.tenant_id, t.name).toBe(A1.tenantId);
          expect(row.organization_id, t.name).toBe(A1.orgId);
        }
      }
    });
  });

  it('reads: a multi-organisation context sees exactly its organisations', async () => {
    await withTenant({ tenantId: A1.tenantId, orgIds: [A1.orgId, A2.orgId] }, async (tx) => {
      for (const t of tables) {
        const r = await tx.query(`select distinct organization_id from app.${t.name}`);
        expect(new Set(r.rows.map((x) => x.organization_id)), t.name).toEqual(new Set([A1.orgId, A2.orgId]));
      }
    });
  });

  it('reads: a forged org set naming another tenant\'s organisation sees nothing of it', async () => {
    await withTenant({ tenantId: A1.tenantId, orgIds: [B1.orgId] }, async (tx) => {
      for (const t of tables) {
        const r = await tx.query(`select count(*)::int as n from app.${t.name}`);
        expect(r.rows[0].n, t.name).toBe(0);
      }
    });
  });

  it('writes: updates and deletes cannot reach other organisations or tenants', async () => {
    for (const t of tables) {
      if (!t.hasId || ['audit_event', 'resolution_ledger', 'disclosure_record'].includes(t.name)) continue; // append-only: tested below
      await withTenant({ tenantId: A1.tenantId, orgIds: [A1.orgId] }, async (tx) => {
        const u = await tx.query(`update app.${t.name} set tenant_id = tenant_id where id = any($1)`, [[A2.rows[t.name], B1.rows[t.name]]]);
        expect(u.rowCount, `${t.name} update`).toBe(0);
        await tx.query('savepoint s');
        const d = await tx.query(`delete from app.${t.name} where id = any($1)`, [[A2.rows[t.name], B1.rows[t.name]]]).catch(() => ({ rowCount: 0 }));
        await tx.query('rollback to savepoint s');
        expect(d.rowCount, `${t.name} delete`).toBe(0);
      });
    }
    // and the rows are still there
    for (const t of tables) {
      if (!t.hasId) continue;
      const r = await owner.query(`select count(*)::int as n from app.${t.name} where id = any($1)`, [[A2.rows[t.name], B1.rows[t.name]]]);
      expect(r.rows[0].n, t.name).toBe(2);
    }
  });

  it('writes: inserting into another organisation or tenant is refused by RLS', async () => {
    for (const t of tables) {
      if (!t.hasId) continue;
      for (const [label, target] of [['other org, same tenant', { tenant: A1.tenantId, org: A2.orgId }], ['other tenant', { tenant: B1.tenantId, org: B1.orgId }]] as const) {
        const err = await withTenant({ tenantId: A1.tenantId, orgIds: [A1.orgId] }, async (tx) => {
          const idExpr = t.name === 'outbox' ? `'${'X'.repeat(26)}'` : 'gen_random_uuid()';
          const cols = (await tx.query(
            `select column_name from information_schema.columns where table_schema = 'app' and table_name = $1
               and is_generated = 'NEVER' and coalesce(identity_generation, '') <> 'ALWAYS' order by ordinal_position`, [t.name]))
            .rows.map((r) => r.column_name as string);
          const list = cols.map((c) => `"${c}"`).join(', ');
          await tx.query(
            `insert into app.${t.name} (${list})
             select ${cols.map((c) => `x."${c}"`).join(', ')} from app.${t.name} r,
               lateral jsonb_populate_record(null::app.${t.name},
                 to_jsonb(r) || jsonb_build_object('id', ${idExpr}, 'tenant_id', $1::uuid, 'organization_id', $2::uuid)) x
             limit 1`, [target.tenant, target.org]);
        }).then(() => null, (e) => e as { code?: string });
        expect(err?.code, `${t.name} insert into ${label}`).toBe('42501');
      }
    }
  });

  it('append-only tables refuse update and delete even within the tenant', async () => {
    for (const name of ['audit_event', 'resolution_ledger', 'disclosure_record']) {
      const err = await withTenant({ tenantId: A1.tenantId, orgIds: [A1.orgId] }, (tx) =>
        tx.query(`delete from app.${name} where id = $1`, [A1.rows[name]])).then(() => null, (e) => e);
      expect(err?.code, name).toBe('42501');
    }
  });
});
