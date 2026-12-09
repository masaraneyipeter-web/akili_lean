import type { FastifyInstance } from 'fastify';
import { registerChannel } from './gw-channel';
import { registerAudit } from './svc-audit';
import { registerConfig } from './svc-config';
import { registerConversation } from './svc-conversation';
import { registerCustomer } from './svc-customer';
import { registerIdentity } from './svc-identity';
import { registerPresence } from './svc-presence';
import { registerRealtime } from './svc-realtime';
import { registerRouting, startRouter } from './svc-routing';
import { registerSla } from './svc-sla';

/** Every module's routes and event consumers. One line per canonical service (Part 0 §0.5). */
export function registerModules(app: FastifyInstance, opts: { workers: boolean }) {
  registerIdentity(app);
  registerAudit(app);
  registerConfig(app);
  registerCustomer(app);
  registerConversation(app);
  registerSla();
  registerRealtime(app);
  registerPresence(app, app.log);
  registerRouting(app);
  registerChannel(app);
  if (opts.workers) {
    let stop: (() => void) | undefined;
    app.addHook('onReady', async () => { stop = startRouter(app.log); });
    app.addHook('onClose', async () => stop?.());
  }
}
