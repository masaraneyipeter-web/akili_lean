import { buildApp } from './app';
import { config } from './lib/config';
import { closePool } from './lib/db';

// Parsed before anything starts: a malformed TURNSTILE_WIDGETS stops the platform rather than dropping the bot check.
const turnstileWidgets = config.turnstileWidgets();
const { app } = await buildApp();
await app.listen({ port: config.port, host: config.host });
if (config.env === 'production' && !turnstileWidgets.length)
  app.log.warn('no Turnstile widget is configured (TURNSTILE_WIDGETS or TURNSTILE_SITE_KEY / TURNSTILE_SECRET_KEY): the chat widget has no bot check (see docs/runbooks/channels.md)');
else if (turnstileWidgets.length) app.log.info({ widgets: turnstileWidgets.map((w) => w.name) }, 'turnstile widgets');

for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sig, async () => {
    app.log.info({ sig }, 'shutting down');
    await app.close();
    await closePool();
    process.exit(0);
  });
}
