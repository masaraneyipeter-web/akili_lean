import { LIVE } from '@akili/client';
import type { Kind } from '../store';

export { LIVE };

/** Kinds whose published version this deployment acts on. In live mode the console shows only these (see NOT_IN_LIVE in nav.ts). */
export const PROJECTED_KINDS: readonly Kind[] = ['orgs', 'skills', 'calendars', 'slaPolicies', 'queues', 'dispositionSets', 'webChat', 'aiAgents', 'articles'];

/**
 * Screens and settings the platform does not act on yet stay out of the console in live mode *and* in the demo,
 * so the demo shows what a customer actually gets. Their code is kept: flip this on to bring them back once built.
 */
export const SHOW_UNBUILT = false;

/** A new object id: a uuid in live mode (the platform requires one), the demo's readable ids otherwise. */
export const newId = (prefix: string) => (LIVE ? crypto.randomUUID() : `${prefix}_${Date.now().toString(36)}`);

/**
 * Set by live.ts: resolves once every queued write to the platform has finished, true when they all
 * succeeded. Demo mode resolves straight away.
 */
export const liveWrites = { settled: (): Promise<boolean> => Promise.resolve(true) };
