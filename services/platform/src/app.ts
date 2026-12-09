import cookie from '@fastify/cookie';
import websocket from '@fastify/websocket';
import Fastify, { type FastifyInstance } from 'fastify';
import { config } from './lib/config';
import { appPool } from './lib/db';
import { ApiError } from './lib/errors';
import { authenticate } from './lib/http';
import { Worker } from './lib/worker';
import { registerModules } from './modules';

export interface BuildOptions {
  logger?: boolean;
  workers?: boolean;
}

export async function buildApp(opts: BuildOptions = {}): Promise<{ app: FastifyInstance; worker?: Worker }> {
  const app = Fastify({
    logger: opts.logger === false ? false : {
      level: process.env.LOG_LEVEL || 'info',
      // Never log bodies, cookies or auth headers (CLAUDE.md rule 9).
      redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
      // Postgres errors carry row values in detail/where; log the error without them.
      serializers: {
        // Query strings can carry credentials (the widget stream token, Meta's verify token): log the path only.
        req: (r: { method: string; url: string; id: string }) => ({ method: r.method, url: r.url.split('?')[0], id: r.id }),
        err: (e) => { const x = e as typeof e & { constraint?: string; table?: string };
        return { type: x.name, message: x.message, code: x.code, constraint: x.constraint, table: x.table, stack: x.stack ?? '' }; },
      },
    },
    // Only the reverse proxy on the private network may set X-Forwarded-For (rate limits key on the client IP).
    trustProxy: process.env.TRUST_PROXY || '127.0.0.1/8,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,::1/128',
    bodyLimit: 5 * 1024 * 1024,
    genReqId: () => crypto.randomUUID(),
  });

  // An empty body with a JSON content type (common from fetch clients on action endpoints) is {}.
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body, done) => {
    const text = String(body ?? '');
    (req as { rawBody?: string }).rawBody = text; // webhook signatures are computed over the exact bytes
    if (!text.trim()) return done(null, {});
    try {
      done(null, JSON.parse(text));
    } catch {
      const err = new Error('Body is not valid JSON') as Error & { statusCode: number };
      err.statusCode = 400;
      done(err, undefined);
    }
  });
  await app.register(cookie);
  await app.register(websocket, { options: { maxPayload: 64 * 1024 } });

  app.addHook('onRequest', async (req, reply) => {
    reply.header('x-content-type-options', 'nosniff').header('referrer-policy', 'no-referrer').header('x-request-id', req.id);
    // Widget endpoints are called from customers' own sites; everything else is same-origin.
    const origin = req.headers.origin;
    if (req.url.startsWith('/v1/widget') || (origin && config.corsOrigins.includes(origin))) {
      reply.header('access-control-allow-origin', origin ?? '*').header('vary', 'origin')
        .header('access-control-allow-headers', 'content-type, authorization, idempotency-key, x-akili-visitor, x-akili-client, x-akili-org')
        .header('access-control-allow-methods', 'GET, POST, OPTIONS');
      if (req.method === 'OPTIONS') return reply.code(204).send();
    }
    req.principal = await authenticate(req);
  });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof ApiError) {
      return reply.code(err.status).send({ error: { code: err.code, message: err.message, details: err.details } });
    }
    const e = err as { validation?: unknown; statusCode?: number; message: string; code?: string };
    if (e.validation || (e.statusCode && e.statusCode < 500)) {
      return reply.code(e.statusCode ?? 400).send({ error: { code: 'bad_request', message: e.message } });
    }
    if (e.code === '42501') {
      req.log.warn({ err }, 'row-level security refused a write');
      return reply.code(403).send({ error: { code: 'forbidden', message: 'Not allowed' } });
    }
    req.log.error({ err }, 'unhandled error');
    return reply.code(500).send({ error: { code: 'internal', message: 'Something went wrong. It has been logged.' } });
  });

  app.get('/healthz', async () => ({ ok: true }));
  app.get('/readyz', async (_req, reply) => {
    try {
      await appPool().query('select 1');
      return { ok: true };
    } catch {
      return reply.code(503).send({ ok: false });
    }
  });

  registerModules(app, { workers: opts.workers ?? config.workers });

  let worker: Worker | undefined;
  if (opts.workers ?? config.workers) {
    worker = new Worker(app.log);
    app.addHook('onReady', () => worker!.start());
    app.addHook('onClose', () => worker!.stop());
  }
  return { app, worker };
}
