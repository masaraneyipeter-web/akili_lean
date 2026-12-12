import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseTurnstileWidgets } from '../src/lib/config';
import { verifyHuman } from '../src/modules/gw-channel/turnstile';

/** The siteverify call itself, with Cloudflare stubbed at fetch. */
describe('Turnstile siteverify', () => {
  const input = { token: 't', ip: '203.0.113.9', idempotencyKey: 'k', allowedHosts: ['shop.example'], secret: 'widget-secret' };
  const reply = (body: unknown, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })));
  afterEach(() => vi.unstubAllGlobals());

  it('passes a successful token from an allowed site, checked with the customer\'s widget secret', async () => {
    reply({ success: true, hostname: 'shop.example', action: 'chat_start' });
    expect(await verifyHuman(input)).toBe('ok');
    const sent = JSON.parse((vi.mocked(fetch).mock.calls[0][1] as RequestInit).body as string);
    expect(sent).toMatchObject({ secret: 'widget-secret', response: 't' });
  });
  it('refuses a failed token, another site, or another action', async () => {
    reply({ success: false, 'error-codes': ['invalid-input-response'] });
    expect(await verifyHuman(input)).toBe('invalid');
    reply({ success: true, hostname: 'evil.example', action: 'chat_start' });
    expect(await verifyHuman(input)).toBe('invalid');
    reply({ success: true, hostname: 'shop.example', action: 'login' });
    expect(await verifyHuman(input)).toBe('invalid');
  });
  it('reports Cloudflare being unreachable or failing as unavailable, not as a pass', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('fetch failed'); }));
    expect(await verifyHuman(input)).toBe('unavailable');
    reply({}, 503);
    expect(await verifyHuman(input)).toBe('unavailable');
    reply({ success: false, 'error-codes': ['internal-error'] });
    expect(await verifyHuman(input)).toBe('unavailable');
  });
});

describe('Turnstile widgets from the environment', () => {
  it('reads the legacy pair as "default" and TURNSTILE_WIDGETS as more widgets', () => {
    expect(parseTurnstileWidgets('w2=sk2:sec2, w3=sk3:sec3', 'sk1', 'sec1')).toEqual([
      { name: 'default', siteKey: 'sk1', secret: 'sec1' },
      { name: 'w2', siteKey: 'sk2', secret: 'sec2' },
      { name: 'w3', siteKey: 'sk3', secret: 'sec3' },
    ]);
    expect(parseTurnstileWidgets('', '', '')).toEqual([]);
    expect(parseTurnstileWidgets(undefined, undefined, undefined)).toEqual([]);
  });
  it('refuses malformed entries, without echoing a secret', () => {
    expect(() => parseTurnstileWidgets('w2=sk2')).toThrow(/name=<site key>:<secret>/);
    expect(() => parseTurnstileWidgets('W2=sk2:sec2')).toThrow(/lowercase/);
    expect(() => parseTurnstileWidgets('default=sk2:sec2', 'sk1', 'sec1')).toThrow(/listed twice/);
    expect(() => parseTurnstileWidgets('', 'sk1', '')).toThrow(/set together/);
    try { parseTurnstileWidgets('w2=sk2:topsecret,bad'); } catch (e) { expect((e as Error).message).not.toContain('topsecret'); }
  });
});
