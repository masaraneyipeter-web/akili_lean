/**
 * The platform API from the browser. Live mode is on when VITE_AKILI_API is set: "/" for the same origin
 * (production, behind Caddy) or an absolute origin. Without it the apps run on fixtures (demo mode).
 */
const raw = (import.meta.env.VITE_AKILI_API as string | undefined)?.trim();
export const LIVE = !!raw;
/**
 * A production bundle built without a server address. The build guard (tools/vite-mode-guard.mjs) stops this
 * at build time; this is the second line: such a bundle shows a configuration error, never demo data.
 * The fixture demo is built on purpose with `vite build --mode demo`.
 */
export const MISCONFIGURED = import.meta.env.PROD && import.meta.env.MODE !== 'demo' && !raw;
export const API_BASE = !raw || raw === '/' ? '' : raw.replace(/\/$/, '');

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };

export async function api<T = unknown>(method: string, path: string, body?: unknown, opts: { idempotencyKey?: string; org?: string } = {}): Promise<T> {
  const headers: Record<string, string> = { 'x-akili-client': '1' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (opts.idempotencyKey) headers['idempotency-key'] = opts.idempotencyKey;
  if (opts.org) headers['x-akili-org'] = opts.org;
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { method, headers, credentials: 'include', body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'network', 'Can’t reach AKILI. Check your connection.');
  }
  if (res.status === 401 && !path.startsWith('/v1/auth/')) onUnauthorized?.();
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error?.code ?? 'error', data?.error?.message ?? `Request failed (${res.status})`);
  return data as T;
}

export interface Me {
  user: { id: string; name: string; email: string; role: 'agent' | 'supervisor' | 'admin'; mfaEnabled: boolean };
  tenant: { id: string; slug: string; name: string };
  organizations: { id: string; name: string; slug: string; isRoot: boolean; brandColor: string | null }[];
}

export const getMe = () => api<Me>('GET', '/v1/me');
/** Throws ApiError code 'mfa_required' when the account has MFA and no code was given. */
export const signIn = (email: string, password: string, totp?: string) =>
  api<{ token: string }>('POST', '/v1/auth/login', { email, password, ...(totp ? { totp } : {}) });
/** Finishes an invitation: sets the person's password and signs them in. */
export const acceptInvite = (token: string, password: string) => api<{ token: string }>('POST', '/v1/auth/accept-invite', { token, password });
/** Starts two-factor enrolment; refused (409) once it is on. */
export const startMfa = () => api<{ secret: string; otpauthUrl: string }>('POST', '/v1/me/mfa/setup');
/** The first code from the authenticator app switches two-factor on. */
export const confirmMfa = (code: string) => api<{ mfaEnabled: true }>('POST', '/v1/me/mfa/confirm', { code });
export const signOut = () => api('POST', '/v1/auth/logout').catch(() => {});

type Frame = { type: string; [k: string]: any };

/** The staff socket: reconnects with jittered backoff and reports connection state. */
export function connectStream(onFrame: (f: Frame) => void, onState: (s: 'open' | 'reconnecting' | 'closed') => void) {
  let ws: WebSocket | null = null;
  let tries = 0;
  let stopped = false;
  let ping: ReturnType<typeof setInterval> | undefined;
  const url = () => {
    const base = API_BASE || location.origin;
    return `${base.replace(/^http/, 'ws')}/v1/stream`;
  };
  const open = () => {
    ws = new WebSocket(url());
    ws.onopen = () => {
      tries = 0;
      onState('open');
      ping = setInterval(() => ws?.readyState === 1 && ws.send(JSON.stringify({ type: 'heartbeat' })), 25_000);
    };
    ws.onmessage = (e) => { try { onFrame(JSON.parse(String(e.data))); } catch { /* ignore */ } };
    ws.onclose = (e) => {
      clearInterval(ping);
      if (stopped) return;
      if (e.code === 4401) { onState('closed'); onUnauthorized?.(); return; }
      onState('reconnecting');
      setTimeout(open, Math.min(20_000, 800 * 2 ** tries++) * (0.7 + Math.random() * 0.6));
    };
  };
  open();
  return () => { stopped = true; clearInterval(ping); ws?.close(); };
}
