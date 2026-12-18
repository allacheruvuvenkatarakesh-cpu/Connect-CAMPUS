import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  allOccurrences,
  describeRecurrence,
  firstOverlap,
  lastOccurrence,
  nextOccurrence,
  occurrencesBetween,
  occursOn,
  outsideApprovedWindow,
  retryDelayMs,
  scheduleConflict,
  scheduleProblems,
  weekdayOf,
} from '../src/services/schedulePolicy.js';

// Phase 6 — pure scheduling rules (no database). Times are checked as exact UTC instants.
const IST = 'Asia/Kolkata';
const base = (over = {}) => ({
  timezone: IST,
  startDate: '2027-01-04', // a Monday
  endDate: '2027-01-04',
  startTime: '09:00',
  endTime: '10:00',
  recurrence: { type: 'none' },
  screens: ['s1'],
  priority: 50,
  conflictPolicy: 'exclusive',
  ...over,
});
const iso = (d) => d.toISOString();
const keys = (list) => list.map((o) => o.key);

describe('timezone-safe occurrences', () => {
  it('converts college wall-clock time to the exact instant (IST = UTC+5:30)', () => {
    const [o] = allOccurrences(base());
    assert.equal(iso(o.start), '2027-01-04T03:30:00.000Z');
    assert.equal(iso(o.end), '2027-01-04T04:30:00.000Z');
  });

  it('keeps the wall-clock time across a daylight-saving change (configurable timezone)', () => {
    const s = base({ timezone: 'America/New_York', startDate: '2027-03-12', endDate: '2027-03-16', recurrence: { type: 'daily' } });
    const occ = allOccurrences(s);
    // 09:00 EST = 14:00Z before 14 March 2027; 09:00 EDT = 13:00Z after.
    assert.equal(iso(occ[0].start), '2027-03-12T14:00:00.000Z');
    assert.equal(iso(occ[4].start), '2027-03-16T13:00:00.000Z');
  });

  it('skips an occurrence whose time does not exist on a DST day', () => {
    const s = base({ timezone: 'America/New_York', startDate: '2027-03-13', endDate: '2027-03-15', startTime: '02:30', endTime: '03:30', recurrence: { type: 'daily' } });
    assert.deepEqual(keys(allOccurrences(s)), ['2027-03-13', '2027-03-15']); // 14 March 02:30 never happens
  });

  it('a one-off schedule may span several days', () => {
    const [o] = allOccurrences(base({ endDate: '2027-01-06', endTime: '18:00' }));
    assert.equal(iso(o.end), '2027-01-06T12:30:00.000Z');
  });
});

describe('recurrence', () => {
  it('daily: every day in the range', () => {
    assert.deepEqual(keys(allOccurrences(base({ endDate: '2027-01-08', recurrence: { type: 'daily' } }))), ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08']);
  });

  it('weekly: only on the chosen weekdays', () => {
    const s = base({ endDate: '2027-01-17', recurrence: { type: 'weekly', daysOfWeek: [1, 3] } }); // Mon, Wed
    assert.deepEqual(keys(allOccurrences(s)), ['2027-01-04', '2027-01-06', '2027-01-11', '2027-01-13']);
    assert.ok(allOccurrences(s).every((o) => [1, 3].includes(weekdayOf(o.key))));
  });

  it('custom: every 3 days', () => {
    const s = base({ endDate: '2027-01-14', recurrence: { type: 'custom', unit: 'day', interval: 3 } });
    assert.deepEqual(keys(allOccurrences(s)), ['2027-01-04', '2027-01-07', '2027-01-10', '2027-01-13']);
  });

  it('custom: every 2 weeks on Friday', () => {
    const s = base({ endDate: '2027-02-12', recurrence: { type: 'custom', unit: 'week', interval: 2, daysOfWeek: [5] } });
    assert.deepEqual(keys(allOccurrences(s)), ['2027-01-08', '2027-01-22', '2027-02-05']);
  });

  it('skipped dates (holidays) are left out', () => {
    const s = base({ endDate: '2027-01-06', recurrence: { type: 'daily', exceptDates: ['2027-01-05'] } });
    assert.deepEqual(keys(allOccurrences(s)), ['2027-01-04', '2027-01-06']);
    assert.equal(occursOn(s, '2027-01-05'), false);
  });

  it('an overnight window (22:00 → 02:00) ends the next day', () => {
    const [o] = allOccurrences(base({ startTime: '22:00', endTime: '02:00', endDate: '2027-01-05', recurrence: { type: 'daily' } }));
    assert.equal(iso(o.start), '2027-01-04T16:30:00.000Z');
    assert.equal(iso(o.end), '2027-01-04T20:30:00.000Z');
  });

  it('lastOccurrence finds the final one', () => {
    assert.equal(lastOccurrence(base({ endDate: '2027-01-31', recurrence: { type: 'weekly', daysOfWeek: [1] } })).key, '2027-01-25');
  });

  it('human labels', () => {
    assert.equal(describeRecurrence(base({ recurrence: { type: 'weekly', daysOfWeek: [3, 1] } })), 'Weekly on Mon, Wed · 09:00–10:00');
    assert.equal(describeRecurrence(base({ recurrence: { type: 'custom', unit: 'day', interval: 2 } })), 'Every 2 days · 09:00–10:00');
  });
});

describe('activation and expiry timing', () => {
  const daily = base({ endDate: '2027-01-06', recurrence: { type: 'daily' } });

  it('before the first window: next is the first occurrence', () => {
    assert.equal(nextOccurrence(daily, new Date('2027-01-04T00:00:00Z')).key, '2027-01-04');
  });

  it('inside a window: that occurrence is current (late activation after a restart)', () => {
    const o = nextOccurrence(daily, new Date('2027-01-05T04:00:00Z')); // 09:30 IST
    assert.equal(o.key, '2027-01-05');
    assert.ok(o.start < new Date('2027-01-05T04:00:00Z'));
  });

  it('after a window ends: the next day is next; after the last one: null (completed)', () => {
    assert.equal(nextOccurrence(daily, new Date('2027-01-05T04:30:00Z')).key, '2027-01-06');
    assert.equal(nextOccurrence(daily, new Date('2027-01-06T05:00:00Z')), null);
  });

  it('occurrencesBetween returns exactly the windows overlapping a range', () => {
    const r = occurrencesBetween(daily, new Date('2027-01-04T04:00:00Z'), new Date('2027-01-05T03:31:00Z'));
    assert.deepEqual(keys(r), ['2027-01-04', '2027-01-05']);
  });
});

describe('validation', () => {
  it('reports shape problems', () => {
    assert.equal(scheduleProblems(base({ endDate: '2027-01-01' }))[0].field, 'endDate');
    assert.equal(scheduleProblems(base({ endTime: '08:00' }))[0].field, 'endTime');
    assert.equal(scheduleProblems(base({ endDate: '2027-01-10', recurrence: { type: 'weekly', daysOfWeek: [] } }))[0].field, 'recurrence.daysOfWeek');
    assert.equal(scheduleProblems(base({ recurrence: { type: 'custom', unit: 'day', interval: 99 } }))[0].field, 'recurrence.interval');
    // weekly on Sunday only, but the range has no Sunday
    assert.equal(scheduleProblems(base({ endDate: '2027-01-08', recurrence: { type: 'weekly', daysOfWeek: [0] } }))[0].field, 'recurrence');
    assert.deepEqual(scheduleProblems(base()), []);
  });

  it('must stay inside the announcement’s approved window', () => {
    const ann = { startAt: new Date('2027-01-04T00:00:00Z'), endAt: new Date('2027-01-05T00:00:00Z') };
    assert.equal(outsideApprovedWindow(base(), ann), null);
    assert.equal(outsideApprovedWindow(base({ endDate: '2027-01-06', recurrence: { type: 'daily' } }), ann).field, 'endDate');
    assert.equal(outsideApprovedWindow(base({ startTime: '05:00' }), { ...ann, startAt: new Date('2027-01-04T03:00:00Z') }).field, 'startDate');
  });
});

describe('conflict prevention', () => {
  const a = base({ endDate: '2027-01-10', recurrence: { type: 'daily' } });

  it('same screen, overlapping time → conflict with the exact first overlap', () => {
    const c = scheduleConflict(a, base({ startTime: '09:30', endTime: '11:00' }));
    assert.deepEqual(c.screens, ['s1']);
    assert.equal(iso(c.overlap.start), '2027-01-04T04:00:00.000Z');
  });

  it('back-to-back windows do not conflict', () => {
    assert.equal(scheduleConflict(a, base({ startTime: '10:00', endTime: '11:00' })), null);
  });

  it('different screens never conflict', () => {
    assert.equal(scheduleConflict(a, base({ screens: ['s2'] })), null);
  });

  it('weekly schedules on different weekdays do not conflict', () => {
    const mon = base({ endDate: '2027-01-31', recurrence: { type: 'weekly', daysOfWeek: [1] } });
    const tue = base({ endDate: '2027-01-31', recurrence: { type: 'weekly', daysOfWeek: [2] } });
    assert.equal(scheduleConflict(mon, tue), null);
    assert.ok(scheduleConflict(mon, base({ startDate: '2027-01-18', endDate: '2027-01-18' }))); // a Monday
  });

  it('the priority rule allows an overlap only if BOTH use it with different priorities', () => {
    const p1 = { ...a, conflictPolicy: 'priority', priority: 80 };
    assert.equal(scheduleConflict(p1, base({ conflictPolicy: 'priority', priority: 40 })), null);
    assert.ok(scheduleConflict(p1, base({ conflictPolicy: 'priority', priority: 80 })), 'equal priorities stay ambiguous');
    assert.ok(scheduleConflict(p1, base({ conflictPolicy: 'exclusive', priority: 40 })), 'exclusive side refuses');
  });

  it('compares across timezones by real instants', () => {
    // 09:00 IST = 03:30 UTC ; 03:30 in UTC-zone schedule is the same moment
    const utc = base({ timezone: 'UTC', startTime: '03:30', endTime: '03:45' });
    assert.ok(firstOverlap(base(), utc));
  });
});

describe('retry backoff', () => {
  it('doubles per attempt and is capped at one hour', () => {
    assert.deepEqual([1, 2, 3, 4].map((n) => retryDelayMs(n, 1000)), [1000, 2000, 4000, 8000]);
    assert.equal(retryDelayMs(40, 1000), 3_600_000);
  });
});
