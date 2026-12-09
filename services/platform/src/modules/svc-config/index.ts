import type { FastifyInstance } from 'fastify';
import { withTenant } from '../../lib/db';
import { ctxOf, requireUser } from '../../lib/http';
import { registerAdminConfig } from './admin';

/**
 * svc-config: tenant and organisation configuration (Part 0 §0.5). Definitions are written here and
 * read by everyone else. This file holds the desk's read paths; admin.ts holds the versioned admin writes.
 */
export function registerConfig(app: FastifyInstance) {
  registerAdminConfig(app);

  app.get('/v1/canned-responses', async (req) => {
    const p = requireUser(req);
    return withTenant(ctxOf(req, p), async (tx) => {
      const { rows } = await tx.query(
        `select c.id, c.shortcut, c.title, c.body, c.organization_id, o.is_root from app.canned_response c
         join app.organization o on o.id = c.organization_id order by c.shortcut, o.is_root`);
      return { items: rows.map((r) => ({ id: r.id, shortcut: r.shortcut, title: r.title, text: r.body, organizationId: r.organization_id,
        scope: r.is_root ? 'tenant' : 'organization' })) };
    });
  });

  app.get('/v1/dispositions', async (req) => {
    const p = requireUser(req);
    return withTenant(ctxOf(req, p), async (tx) => {
      const { rows } = await tx.query(`select code, label, parent_code from app.disposition order by label`);
      const top = rows.filter((r) => !r.parent_code);
      return { items: top.map((t) => ({ id: t.code, label: t.label,
        children: rows.filter((r) => r.parent_code === t.code).map((c) => ({ id: c.code, label: c.label })) })) };
    });
  });

  app.get('/v1/queues', async (req) => {
    const p = requireUser(req);
    return withTenant(ctxOf(req, p), async (tx) => {
      const { rows } = await tx.query(`select id, name, organization_id, channels from app.queue order by name`);
      return { items: rows.map((q) => ({ id: q.id, name: q.name, organizationId: q.organization_id, channels: q.channels })) };
    });
  });
}
