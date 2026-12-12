/**
 * Changes a customer's monthly AI spending cap (USD, every organisation together). Run by the platform operator
 * on the host (owner connection), never from the API: a customer's admins cannot raise it.
 *
 *   node dist/set-ai-cap.js --slug acme --usd 120
 */
import { parseArgs } from 'node:util';
import pg from 'pg';
import { config } from './lib/config';

export async function setAiCap(ownerUrl: string, slug: string, usd: number) {
  if (!Number.isFinite(usd) || usd < 0) throw new Error('usd must be a number, 0 or more');
  const c = new pg.Client({ connectionString: ownerUrl });
  await c.connect();
  try {
    const r = await c.query(`update platform.tenant set ai_monthly_cap_usd = $2 where slug = $1 returning id`, [slug, usd]);
    if (!r.rows[0]) throw new Error(`no tenant ${slug}`);
    return { tenantId: r.rows[0].id as string, aiMonthlyCapUsd: usd };
  } finally {
    await c.end();
  }
}

if (process.argv[1]?.endsWith('set-ai-cap.ts') || process.argv[1]?.endsWith('set-ai-cap.js')) {
  const { values: v } = parseArgs({ options: { slug: { type: 'string' }, usd: { type: 'string' } } });
  if (!v.slug || v.usd === undefined) {
    console.error('usage: set-ai-cap --slug acme --usd 120');
    process.exit(2);
  }
  setAiCap(config.ownerDatabaseUrl(), v.slug, Number(v.usd))
    .then((r) => { console.log(JSON.stringify(r)); process.exit(0); }, (e) => { console.error(`set-ai-cap failed: ${(e as Error).message}`); process.exit(1); });
}
