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
  /** Cloudflare Turnstile for the chat widget: on when both keys are set (the secret is read here only). */
  turnstileSiteKey: () => (process.env.TURNSTILE_SITE_KEY || '').trim(),
  turnstileSecret: () => (process.env.TURNSTILE_SECRET_KEY || '').trim(),
};
