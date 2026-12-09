/** Small helpers for simulated latency and ids. */
export const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
let n = 0;
export const uid = (prefix = 'id') => `${prefix}_${Date.now().toString(36)}${(n++).toString(36)}`;
/** Simulated network fetch: resolves after a jittered latency, so skeletons are visible. */
export async function simFetch<T>(value: T, base = 350): Promise<T> {
  await delay(base + Math.random() * base * 0.6);
  return structuredClone(value);
}
