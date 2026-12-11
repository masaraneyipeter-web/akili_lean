/**
 * Smoke test for the AI routes, run by the operator on the server after a deploy or a key change:
 *
 *   docker compose --env-file .env exec platform node dist/ai-smoke.js
 *
 * Makes one tiny call per route (economy, balanced, premium) with the server's own key and settings, through the
 * same streaming provider the platform uses, and prints pass/fail for each. Costs a fraction of a cent. It is not
 * attributed to any customer. Exit code 0 only when every route passes.
 */
import { MODEL_ROUTES } from '@akili/contracts';
import { AnthropicProvider, modelFor } from './modules/gw-llm';

export async function aiSmoke(log: (line: string) => void = console.log) {
  if (!process.env.ANTHROPIC_API_KEY) {
    log('FAIL  ANTHROPIC_API_KEY is not set on this server: the AI is off and every chat goes to people.');
    return false;
  }
  const provider = new AnthropicProvider();
  let ok = true;
  for (const route of MODEL_ROUTES) {
    const model = modelFor(route);
    const started = Date.now();
    try {
      const res = await provider.complete(model, {
        ctx: { tenantId: 'smoke', orgIds: [] }, organizationId: 'smoke', purpose: 'smoke', route, promptName: 'smoke', promptVersion: '0', maxTokens: 64,
        system: 'You are a health check. Answer with the single word OK.', tools: [], messages: [{ role: 'user', content: 'Health check.' }],
      });
      const text = res.content.map((b) => (b.type === 'text' ? b.text : '')).join('').trim();
      const pass = res.stopReason !== 'refusal' && text.length > 0;
      ok &&= pass;
      log(`${pass ? 'PASS' : 'FAIL'}  ${route.padEnd(8)} ${res.model.padEnd(22)} ${String(Date.now() - started).padStart(6)} ms  ` +
        `${res.usage.input}+${res.usage.output} tokens  stop=${res.stopReason}${pass ? '' : '  (no text in the answer)'}`);
    } catch (e) {
      ok = false;
      const err = e as { status?: number; message?: string };
      // The provider's error message never contains the key or the prompt.
      log(`FAIL  ${route.padEnd(8)} ${model.padEnd(22)} ${String(Date.now() - started).padStart(6)} ms  ${err.status ? `HTTP ${err.status}: ` : ''}${(err.message ?? 'error').slice(0, 200)}`);
    }
  }
  log(ok ? 'All AI routes answered.' : 'At least one route failed. A failing route hands its conversations to people; fix it before customers go live.');
  return ok;
}

if (process.argv[1]?.endsWith('ai-smoke.ts') || process.argv[1]?.endsWith('ai-smoke.js')) {
  aiSmoke().then((ok) => process.exit(ok ? 0 : 1), (e) => { console.error(`ai-smoke failed: ${(e as Error).message}`); process.exit(1); });
}
