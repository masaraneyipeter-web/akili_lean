import type { FastifyInstance } from 'fastify';
import { registerChannel } from './gw-channel';
import { registerConnections } from './gw-channel/connections';
import { registerEmail } from './gw-channel/email';
import { registerWhatsApp } from './gw-channel/whatsapp';
import { registerLlm } from './gw-llm';
import { registerAiOrchestrator } from './svc-ai-orchestrator';
import { registerAiops } from './svc-aiops';
import { registerAnalytics } from './svc-analytics';
import { registerAudit } from './svc-audit';
import { registerBilling } from './svc-billing';
import { registerConfig } from './svc-config';
import { registerConversation } from './svc-conversation';
import { registerCustomer } from './svc-customer';
import { registerKnowledge } from './svc-knowledge';
import { registerIdentity } from './svc-identity';
import { registerPresence } from './svc-presence';
import { registerRealtime } from './svc-realtime';
import { registerRouting, startRouter } from './svc-routing';
import { registerSla } from './svc-sla';
import { registerTickets } from './svc-ticket';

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
  registerWhatsApp(app);
  registerEmail(app);
  registerConnections(app);
  registerKnowledge(app);
  registerTickets(app, app.log);
  registerAiops(app);
  registerLlm(app.log);
  registerAiOrchestrator(app.log);
  registerBilling(app, app.log);
  registerAnalytics(app);
  if (opts.workers) {
    let stop: (() => void) | undefined;
    app.addHook('onReady', async () => { stop = startRouter(app.log); });
    app.addHook('onClose', async () => stop?.());
  }
}
