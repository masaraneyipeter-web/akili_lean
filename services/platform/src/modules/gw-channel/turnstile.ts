/**
 * Cloudflare Turnstile: a chat widget visitor proves they are a person before a conversation (and AI spend) starts.
 * On when at least one Turnstile widget is configured (TURNSTILE_WIDGETS, or TURNSTILE_SITE_KEY + TURNSTILE_SECRET_KEY).
 * Each customer uses one widget: the one the operator assigned it, otherwise the default. The token is checked once,
 * server-side, with Cloudflare's siteverify endpoint, using that widget's secret; it is never logged.
 */
import { config, type TurnstileWidget } from '../../lib/config';

export type HumanCheck = 'ok' | 'invalid' | 'unavailable';
export interface HumanCheckInput { token: string; ip: string; idempotencyKey: string; allowedHosts: string[]; secret: string }
type Verifier = (i: HumanCheckInput) => Promise<HumanCheck>;

const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/**
 * The widget a customer's chat uses: its assigned one, otherwise "default", otherwise the first configured.
 * `missing` is true when the assigned widget is no longer configured (the default is used instead).
 * Null when no widget is configured: no bot check.
 */
export function widgetFor(assigned: string | null | undefined): { widget: TurnstileWidget; missing: boolean } | null {
  const all = config.turnstileWidgets();
  if (!all.length) return null;
  const mine = assigned ? all.find((w) => w.name === assigned) : undefined;
  if (mine) return { widget: mine, missing: false };
  return { widget: all.find((w) => w.name === 'default') ?? all[0], missing: !!assigned };
}

async function cloudflare(i: HumanCheckInput): Promise<HumanCheck> {
  let res: Response;
  try {
    res = await fetch(SITEVERIFY, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret: i.secret, response: i.token, remoteip: i.ip, idempotency_key: i.idempotencyKey }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    return 'unavailable';
  }
  if (!res.ok) return 'unavailable';
  const r = (await res.json().catch(() => null)) as { success?: boolean; hostname?: string; action?: string; 'error-codes'?: string[] } | null;
  if (!r) return 'unavailable';
  if ((r['error-codes'] ?? []).includes('internal-error')) return 'unavailable';
  if (!r.success || (r.action && r.action !== 'chat_start')) return 'invalid';
  // A token solved on another site does not open a chat on this widget.
  if (i.allowedHosts.length && (!r.hostname || !i.allowedHosts.includes(r.hostname))) return 'invalid';
  return 'ok';
}

let verifier: Verifier = cloudflare;
/** Tests replace Cloudflare with a stub. */
export function setHumanCheckVerifier(v: Verifier | null) { verifier = v ?? cloudflare; }
export const verifyHuman = (i: HumanCheckInput) => verifier(i);
