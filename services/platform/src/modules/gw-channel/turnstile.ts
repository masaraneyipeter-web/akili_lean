/**
 * Cloudflare Turnstile: a chat widget visitor proves they are a person before a conversation (and AI spend) starts.
 * On when TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY are both set. The token is checked once, server-side, with
 * Cloudflare's siteverify endpoint; it is never logged.
 */
import { config } from '../../lib/config';

export type HumanCheck = 'ok' | 'invalid' | 'unavailable';
export interface HumanCheckInput { token: string; ip: string; idempotencyKey: string; allowedHosts: string[] }
type Verifier = (i: HumanCheckInput) => Promise<HumanCheck>;

const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export const humanCheckEnabled = () => !!(config.turnstileSiteKey() && config.turnstileSecret());

async function cloudflare(i: HumanCheckInput): Promise<HumanCheck> {
  let res: Response;
  try {
    res = await fetch(SITEVERIFY, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret: config.turnstileSecret(), response: i.token, remoteip: i.ip, idempotency_key: i.idempotencyKey }),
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
