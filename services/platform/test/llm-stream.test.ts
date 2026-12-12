import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AnthropicProvider, LlmStalled } from '../src/modules/gw-llm';

/**
 * The real provider against a local stand-in for the Messages API's event stream: a long answer that keeps
 * arriving is never cut off, a stream that goes quiet is stopped, and neither is retried.
 */
describe('streamed model calls', () => {
  let server: Server;
  let requests = 0;
  let mode: 'slow' | 'stall' = 'slow';
  const sse = (res: import('node:http').ServerResponse, event: string, data: unknown) => res.write(`event: ${event}\ndata: ${JSON.stringify({ type: event, ...(data as object) })}\n\n`);
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  beforeAll(async () => {
    server = createServer(async (req, res) => {
      requests++;
      for await (const _ of req) { /* drain the body */ }
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      sse(res, 'message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, usage: { input_tokens: 10, output_tokens: 0 } } });
      sse(res, 'content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
      if (mode === 'stall') return; // headers and a start, then silence: the connection stays open
      // 1.5 s of steady output: longer than the start timeout below, never idle for long.
      for (let i = 0; i < 15; i++) { await sleep(100); sse(res, 'content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'word ' } }); }
      sse(res, 'content_block_stop', { index: 0 });
      sse(res, 'message_delta', { delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 15 } });
      sse(res, 'message_stop', {});
      res.end();
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    process.env.ANTHROPIC_API_KEY = 'test-key-not-real';
    process.env.AKILI_LLM_TIMEOUT_MS = '1000';
    process.env.AKILI_LLM_IDLE_TIMEOUT_MS = '400';
  });
  afterAll(async () => {
    for (const k of ['ANTHROPIC_BASE_URL', 'ANTHROPIC_API_KEY', 'AKILI_LLM_TIMEOUT_MS', 'AKILI_LLM_IDLE_TIMEOUT_MS']) delete process.env[k];
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
  });
  const req = { ctx: { tenantId: 't', orgIds: ['o'] }, organizationId: 'o', purpose: 'turn', route: 'premium', system: 's', tools: [],
    messages: [{ role: 'user' as const, content: 'hi' }], promptName: 'p', promptVersion: 1 };

  it('lets a slow answer finish while it keeps arriving, past the start timeout', async () => {
    mode = 'slow'; requests = 0;
    const res = await new AnthropicProvider().complete('claude-opus-5-5', req as never);
    expect(res.stopReason).toBe('end_turn');
    expect(res.content).toEqual([{ type: 'text', text: 'word '.repeat(15), citations: null }].map((b) => expect.objectContaining({ type: b.type, text: b.text })));
    expect(requests).toBe(1);
  });

  it('stops a stream that goes quiet, and does not retry it', async () => {
    mode = 'stall'; requests = 0;
    const started = Date.now();
    await expect(new AnthropicProvider().complete('claude-opus-5-5', req as never)).rejects.toBeInstanceOf(LlmStalled);
    expect(Date.now() - started).toBeLessThan(2000);
    await sleep(300);
    expect(requests).toBe(1);
  });
});

describe('ai-smoke', () => {
  it('reports pass or fail per route, and fails without a key', async () => {
    const { aiSmoke } = await import('../src/ai-smoke');
    const lines: string[] = [];
    delete process.env.ANTHROPIC_API_KEY;
    expect(await aiSmoke((l) => lines.push(l))).toBe(false);
    expect(lines[0]).toMatch(/^FAIL {2}ANTHROPIC_API_KEY is not set/);

    // A stand-in API that answers for two models and refuses the third.
    const server = createServer(async (req, res) => {
      let body = '';
      for await (const c of req) body += c;
      const model = JSON.parse(body).model as string;
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      const send = (event: string, data: object) => res.write(`event: ${event}\ndata: ${JSON.stringify({ type: event, ...data })}\n\n`);
      send('message_start', { message: { id: 'm', type: 'message', role: 'assistant', model, content: [], stop_reason: null, usage: { input_tokens: 12, output_tokens: 0 } } });
      if (!model.includes('opus')) {
        send('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
        send('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'OK' } });
        send('content_block_stop', { index: 0 });
      }
      send('message_delta', { delta: { stop_reason: model.includes('opus') ? 'refusal' : 'end_turn' }, usage: { output_tokens: 1 } });
      send('message_stop', {});
      res.end();
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    process.env.ANTHROPIC_API_KEY = 'test-key-not-real';
    try {
      lines.length = 0;
      expect(await aiSmoke((l) => lines.push(l))).toBe(false);
      expect(lines.slice(0, 3).map((l) => l.slice(0, 15))).toEqual(['PASS  economy  ', 'PASS  balanced ', 'FAIL  premium  ']);
      expect(lines.join('\n')).not.toContain('test-key-not-real');
    } finally {
      delete process.env.ANTHROPIC_BASE_URL;
      delete process.env.ANTHROPIC_API_KEY;
      await new Promise((r) => server.close(r));
    }
  });
});
