import { describe, expect, it } from 'vitest';
import { EVENT_TYPES, eventTypeProblems, eventTypeTokens } from './events';

describe('event registry (Part 0 §0.7)', () => {
  it.each(EVENT_TYPES)('%s is well-formed', (type) => {
    expect(eventTypeProblems(type)).toEqual([]);
  });

  it('has no duplicates', () => {
    expect(new Set(EVENT_TYPES).size).toBe(EVENT_TYPES.length);
  });

  it('has no near-miss collisions', () => {
    const seen = new Map<string, string>();
    for (const t of EVENT_TYPES) {
      const k = eventTypeTokens(t);
      expect(seen.get(k), `${t} collides with ${seen.get(k)}`).toBeUndefined();
      seen.set(k, t);
    }
  });

  it('rejects the documented near-miss and malformed forms', () => {
    expect(eventTypeTokens('akili.ticket.status.changed')).toBe(eventTypeTokens('akili.ticket.ticket.status_changed'));
    expect(eventTypeProblems('akili.ticket.created')).not.toEqual([]);
    expect(eventTypeProblems('akili.ticket.tickets.created')).not.toEqual([]);
    expect(eventTypeProblems('akili.ticket.ticket.create')).not.toEqual([]);
  });
});
