import { supervisor } from '@akili/testing';

export const SUPERVISOR = supervisor;

export const ROUTES = ['/', '/agents', '/queues', '/live', '/approvals', '/escalations', '/reports', '/alerts'] as const;
export type RoutePath = (typeof ROUTES)[number];

/** Degradation levels reported by the agent client (Part VIII §8.2.4). */
export const degradationMeta: Record<number, { label: string; detail: string; tone: 'good' | 'info' | 'warn' | 'serious' | 'critical' }> = {
  0: { label: 'Normal', detail: 'Full experience', tone: 'good' },
  1: { label: 'Reduced', detail: 'Attachments and previews deferred', tone: 'info' },
  2: { label: 'Constrained', detail: 'Typing indicators off, slower sync', tone: 'warn' },
  3: { label: 'Text-only', detail: 'Rich content disabled', tone: 'serious' },
  4: { label: 'Store-and-forward', detail: 'Sends are queued locally', tone: 'critical' },
  5: { label: 'Disconnected', detail: 'Offers paused; work protected for 90 s', tone: 'critical' },
};
