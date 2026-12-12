import { describe, expect, it } from 'vitest';
import { addBusinessMs, businessMs, closesAt, isOpen, toCalendar } from '../src/modules/svc-sla/calendar';

const H = 3_600_000;
// Nairobi is UTC+3 all year. Weekdays 08:00–17:00, Saturday 09:00–13:00, Sunday closed; Jamhuri Day (12 Dec) closed.
const cal = toCalendar({
  timezone: 'Africa/Nairobi',
  weekly: { mon: [['08:00', '17:00']], tue: [['08:00', '17:00']], wed: [['08:00', '17:00']], thu: [['08:00', '17:00']], fri: [['08:00', '17:00']], sat: [['09:00', '13:00']], sun: [] },
  holidays: [{ month: 12, day: 12 }],
})!;
const nbo = (iso: string) => Date.parse(`${iso}+03:00`);

describe('business-hours calendar', () => {
  it('treats a 24/7 schedule with no holidays as always open', () => {
    const allDay = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, [['00:00', '24:00']]]));
    expect(toCalendar({ timezone: 'Africa/Nairobi', weekly: allDay, holidays: [] })).toBeNull();
    expect(businessMs(null, 0, 5 * H)).toBe(5 * H);
  });

  it('counts only open time, across nights, weekends and holidays', () => {
    // Wed 10 Dec 2026 16:00 → Thu 11 Dec 09:00: one hour on Wednesday, one on Thursday.
    expect(businessMs(cal, nbo('2026-12-10T16:00:00'), nbo('2026-12-11T09:00:00'))).toBe(2 * H);
    // Fri 11 Dec 16:00 → Mon 14 Dec 09:00: Fri 1h, Sat 12 Dec is Jamhuri Day (closed), Sun closed, Mon 1h.
    expect(businessMs(cal, nbo('2026-12-11T16:00:00'), nbo('2026-12-14T09:00:00'))).toBe(2 * H);
    // Fri 18 Dec 16:00 → Mon 21 Dec 09:00: Fri 1h, Sat 4h, Mon 1h.
    expect(businessMs(cal, nbo('2026-12-18T16:00:00'), nbo('2026-12-21T09:00:00'))).toBe(6 * H);
  });

  it('finds when a target falls due in business time', () => {
    // A 4-hour target set at Fri 11 Dec 15:00: 2h on Friday, nothing until Monday, due Mon 14 Dec 10:00.
    expect(addBusinessMs(cal, nbo('2026-12-11T15:00:00'), 4 * H)).toBe(nbo('2026-12-14T10:00:00'));
    // Set on a Sunday night, the clock starts at Monday's opening.
    expect(addBusinessMs(cal, nbo('2026-12-13T22:00:00'), 30 * 60_000)).toBe(nbo('2026-12-14T08:30:00'));
    // Never open: never due.
    expect(addBusinessMs(toCalendar({ timezone: 'Africa/Nairobi', weekly: {}, holidays: [] }), Date.now(), H)).toBeNull();
  });

  it('knows whether it is open and when it next closes', () => {
    expect(isOpen(cal, nbo('2026-12-10T12:00:00'))).toBe(true);
    expect(isOpen(cal, nbo('2026-12-10T18:00:00'))).toBe(false);
    expect(isOpen(cal, nbo('2026-12-12T10:00:00'))).toBe(false); // holiday
    expect(closesAt(cal, nbo('2026-12-10T12:00:00'))).toBe(nbo('2026-12-10T17:00:00'));
    expect(closesAt(cal, nbo('2026-12-10T18:00:00'))).toBeNull();
  });

  it('follows the zone’s own offset changes (daylight saving)', () => {
    // London: Sunday 29 Mar 2026 clocks go forward. Weekdays 09:00–17:00 local is 08:00–16:00 UTC after the change.
    const ldn = toCalendar({ timezone: 'Europe/London', weekly: { fri: [['09:00', '17:00']], mon: [['09:00', '17:00']] }, holidays: [] })!;
    expect(addBusinessMs(ldn, Date.parse('2026-03-27T16:00:00Z'), 2 * H)).toBe(Date.parse('2026-03-30T09:00:00Z'));
  });
});
