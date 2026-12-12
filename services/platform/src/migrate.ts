/**
 * Forward-only migration runner. Connects as the owner, ensures the runtime role exists with
 * NOBYPASSRLS, then applies every migrations/NNN_*.sql not yet recorded, each in its own transaction.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { config } from './lib/config';

export async function migrate(ownerUrl = config.ownerDatabaseUrl(), appPassword = config.appRolePassword(), log = console.log) {
  const dir = join(import.meta.dirname, '..', 'migrations');
  const client = new pg.Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    await client.query(`do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'akili_app') then
        create role akili_app login nosuperuser nobypassrls nocreatedb nocreaterole;
      end if; end $$`);
    await client.query(`alter role akili_app with login nobypassrls password ${client.escapeLiteral(appPassword)}`);
    await client.query(`create table if not exists public.schema_migration (name text primary key, applied_at timestamptz not null default now())`);
    const applied = new Set((await client.query<{ name: string }>('select name from public.schema_migration')).rows.map((r) => r.name));
    for (const file of readdirSync(dir).filter((f) => /^\d{3}_.*\.sql$/.test(f)).sort()) {
      if (applied.has(file)) continue;
      await client.query('begin');
      try {
        await client.query(readFileSync(join(dir, file), 'utf8'));
        await client.query('insert into public.schema_migration (name) values ($1)', [file]);
        await client.query('commit');
        log(`applied ${file}`);
      } catch (e) {
        await client.query('rollback');
        throw new Error(`migration ${file} failed: ${(e as Error).message}`);
      }
    }
  } finally {
    await client.end();
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop()!)) {
  migrate().then(() => process.exit(0), (e) => { console.error(e.message); process.exit(1); });
}
