/**
 * Assigns a customer the Cloudflare Turnstile widget its chat uses. Cloudflare's free plan allows 10 hostnames per
 * widget, so customers are spread over several widgets (TURNSTILE_WIDGETS). Run by the platform operator on the host
 * (owner connection), never from the API. `--widget default` clears the assignment: the customer uses the default.
 *
 *   node dist/set-human-check-widget.js --slug acme --widget east
 */
import { parseArgs } from 'node:util';
import pg from 'pg';
import { config } from './lib/config';

export async function setHumanCheckWidget(ownerUrl: string, slug: string, widget: string) {
  const known = config.turnstileWidgets().map((w) => w.name);
  if (widget !== 'default' && !known.includes(widget))
    throw new Error(`no Turnstile widget named "${widget}" in TURNSTILE_WIDGETS (configured: ${known.join(', ') || 'none'})`);
  const c = new pg.Client({ connectionString: ownerUrl });
  await c.connect();
  try {
    const r = await c.query(`update platform.tenant set human_check_widget = $2 where slug = $1 returning id`,
      [slug, widget === 'default' ? null : widget]);
    if (!r.rows[0]) throw new Error(`no tenant ${slug}`);
    return { tenantId: r.rows[0].id as string, humanCheckWidget: widget };
  } finally {
    await c.end();
  }
}

/** Which customers use which widget, so the operator knows which Cloudflare widget gets a new customer's hostnames. */
export async function listHumanCheckWidgets(ownerUrl: string) {
  const c = new pg.Client({ connectionString: ownerUrl });
  await c.connect();
  try {
    const { rows } = await c.query(`select slug, coalesce(human_check_widget, 'default') as widget from platform.tenant order by 2, 1`);
    return rows as { slug: string; widget: string }[];
  } finally {
    await c.end();
  }
}

if (process.argv[1]?.endsWith('set-human-check-widget.ts') || process.argv[1]?.endsWith('set-human-check-widget.js')) {
  const { values: v } = parseArgs({ options: { slug: { type: 'string' }, widget: { type: 'string' }, list: { type: 'boolean' } } });
  const run = v.list ? listHumanCheckWidgets(config.ownerDatabaseUrl())
    : v.slug && v.widget ? setHumanCheckWidget(config.ownerDatabaseUrl(), v.slug, v.widget)
    : null;
  if (!run) {
    console.error('usage: set-human-check-widget --slug acme --widget east   |   set-human-check-widget --list');
    process.exit(2);
  }
  run.then((r) => { console.log(JSON.stringify(r)); process.exit(0); },
    (e) => { console.error(`set-human-check-widget failed: ${(e as Error).message}`); process.exit(1); });
}
