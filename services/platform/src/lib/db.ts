import pg from 'pg';
import { config } from './config';

/** The principal a transaction runs as. org_ids is a set: a BPO supervisor spans several organisations. */
export interface TenantContext {
  tenantId: string;
  orgIds: string[];
  userId?: string;
  traceId?: string;
}

export type Tx = pg.PoolClient;

let pool: pg.Pool | undefined;

export function appPool(): pg.Pool {
  pool ??= new pg.Pool({ connectionString: config.databaseUrl(), max: Number(process.env.DB_POOL_MAX || 10) });
  return pool;
}

export async function closePool() {
  await pool?.end();
  pool = undefined;
}

/**
 * Runs fn in a transaction with the tenant context set *inside* the transaction (set_config(..., true)),
 * so a pooled connection never carries one tenant's context into another's request (Part 0 §0.6).
 */
export async function withTenant<T>(ctx: TenantContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (!ctx.tenantId || ctx.orgIds.length === 0) throw new Error('tenant context requires a tenant and at least one organisation');
  const client = await appPool().connect();
  try {
    await client.query('begin');
    await client.query(
      `select set_config('app.tenant_id', $1, true), set_config('app.org_ids', $2, true)`,
      [ctx.tenantId, `{${ctx.orgIds.join(',')}}`],
    );
    const out = await fn(client);
    await client.query('commit');
    return out;
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/** For SECURITY DEFINER entry points (login, widget key, inbound address) that run before any context exists. */
export async function systemQuery<R extends pg.QueryResultRow>(sql: string, params: unknown[] = []) {
  return appPool().query<R>(sql, params);
}

/** A tenant-wide system context (every organisation): routing and presence act for the whole tenant. */
export async function tenantContext(tenantId: string): Promise<TenantContext> {
  const { rows } = await appPool().query(`select platform.tenant_orgs($1) as ids`, [tenantId]);
  return { tenantId, orgIds: rows[0].ids };
}
