/** Runtime configuration from environment variables. Secrets are read here and nowhere else. */
function req(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === '') throw new Error(`missing required environment variable ${name}`);
  return v;
}

export const config = {
  env: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  host: process.env.HOST || '0.0.0.0',
  /** Runtime connection: the non-owner role that RLS applies to. */
  databaseUrl: () => req('DATABASE_URL'),
  /** Owner connection: migrations and seeding only. */
  ownerDatabaseUrl: () => req('OWNER_DATABASE_URL'),
  appRolePassword: () => req('AKILI_APP_PASSWORD'),
  /** 32-byte key (base64) for channel credentials at rest. */
  secretKey: () => Buffer.from(req('AKILI_SECRET_KEY'), 'base64'),
  publicUrl: process.env.PUBLIC_URL || 'http://localhost:4000',
  cookieSecure: process.env.COOKIE_SECURE !== 'false',
  sessionDays: Number(process.env.SESSION_DAYS || 14),
  corsOrigins: (process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
  workers: process.env.AKILI_WORKERS !== 'false',
  /** Cloudflare Turnstile widgets for the chat widget, by name (the secrets are read here only). */
  turnstileWidgets: () => parseTurnstileWidgets(process.env.TURNSTILE_WIDGETS, process.env.TURNSTILE_SITE_KEY, process.env.TURNSTILE_SECRET_KEY),
};

export interface TurnstileWidget { name: string; siteKey: string; secret: string }

/**
 * Cloudflare's free Turnstile plan allows 10 hostnames per widget, so the platform can hold several widgets.
 *   TURNSTILE_WIDGETS=default=<site key>:<secret>,east=<site key>:<secret>
 * TURNSTILE_SITE_KEY + TURNSTILE_SECRET_KEY, when set, are the widget named "default". A customer uses the widget
 * the operator assigned it (set-human-check-widget), otherwise "default", otherwise the first one listed.
 * A malformed entry throws, so a typo stops the platform at start instead of silently dropping the bot check.
 */
export function parseTurnstileWidgets(list?: string, siteKey?: string, secret?: string): TurnstileWidget[] {
  const out: TurnstileWidget[] = [];
  const add = (w: TurnstileWidget) => {
    if (!/^[a-z0-9-]{1,40}$/.test(w.name)) throw new Error(`TURNSTILE_WIDGETS: widget name "${w.name}" must be lowercase letters, digits or "-"`);
    if (out.some((o) => o.name === w.name)) throw new Error(`TURNSTILE_WIDGETS: widget "${w.name}" is listed twice`);
    out.push(w);
  };
  const sk = (siteKey || '').trim(), sec = (secret || '').trim();
  if (sk || sec) {
    if (!sk || !sec) throw new Error('TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY must be set together');
    add({ name: 'default', siteKey: sk, secret: sec });
  }
  for (const entry of (list || '').split(/[,\s]+/).filter(Boolean)) {
    const m = /^([^=]+)=([^:]+):(.+)$/.exec(entry);
    if (!m) throw new Error('TURNSTILE_WIDGETS: each entry is name=<site key>:<secret>, separated by commas');
    add({ name: m[1], siteKey: m[2], secret: m[3] });
  }
  return out;
}
