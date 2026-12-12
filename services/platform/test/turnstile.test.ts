import { afterEach, describe, expect, it, vi } from 'vitest';
import { verifyHuman } from '../src/modules/gw-channel/turnstile';

/** The siteverify call itself, with Cloudflare stubbed at fetch. */
describe('Turnstile siteverify', () => {
  const input = { token: 't', ip: '203.0.113.9', idempotencyKey: 'k', allowedHosts: ['shop.example'] };
  const reply = (body: unknown, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })));
  afterEach(() => vi.unstubAllGlobals());

  it('passes a successful token from an allowed site', async () => {
    reply({ success: true, hostname: 'shop.example', action: 'chat_start' });
    expect(await verifyHuman(input)).toBe('ok');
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
