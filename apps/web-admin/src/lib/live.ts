import { LIVE } from '@akili/client';
import type { Kind } from '../store';

export { LIVE };

/** Kinds whose published version this deployment acts on. In live mode the console shows only these (see NOT_IN_LIVE in nav.ts). */
export const PROJECTED_KINDS: readonly Kind[] = ['orgs', 'skills', 'calendars', 'slaPolicies', 'queues', 'dispositionSets', 'webChat', 'aiAgents', 'articles'];

/** A new object id: a uuid in live mode (the platform requires one), the demo's readable ids otherwise. */
export const newId = (prefix: string) => (LIVE ? crypto.randomUUID() : `${prefix}_${Date.now().toString(36)}`);

/**
 * Set by live.ts: resolves once every queued write to the platform has finished, true when they all
 * succeeded. Demo mode resolves straight away.
 */
export const liveWrites = { settled: (): Promise<boolean> => Promise.resolve(true) };
