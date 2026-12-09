import { buildApp } from './app';
import { config } from './lib/config';
import { closePool } from './lib/db';

const { app } = await buildApp();
await app.listen({ port: config.port, host: config.host });

for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sig, async () => {
    app.log.info({ sig }, 'shutting down');
    await app.close();
    await closePool();
    process.exit(0);
  });
}
