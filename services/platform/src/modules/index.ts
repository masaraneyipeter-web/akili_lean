import type { FastifyInstance } from 'fastify';
import { registerAudit } from './svc-audit';
import { registerIdentity } from './svc-identity';

/** Every module's routes and event consumers. One line per canonical service (Part 0 §0.5). */
export function registerModules(app: FastifyInstance) {
  registerIdentity(app);
  registerAudit(app);
}
