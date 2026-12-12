import { buildApp } from './app';
import { config } from './lib/config';
import { closePool } from './lib/db';

const { app } = await buildApp();
await app.listen({ port: config.port, host: config.host });
if (config.env === 'production' && !(config.turnstileSiteKey() && config.turnstileSecret()))
  app.log.warn('TURNSTILE_SITE_KEY / TURNSTILE_SECRET_KEY are not set: the chat widget has no bot check (see docs/runbooks/channels.md)');

for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sig, async () => {
    app.log.info({ sig }, 'shutting down');
    await app.close();
    await closePool();
    process.exit(0);
  });
}
