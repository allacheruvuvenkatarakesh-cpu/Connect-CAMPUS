import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { schedulesConflict, schedulesOverlap, timeWindowsOverlap } from '../src/utils/scheduleOverlap.js';

const s = (over) => ({
  screens: ['A'],
  priority: 2,
  startDate: '2026-12-01',
  endDate: '2026-12-31',
  startTime: '09:00',
  endTime: '12:00',
  recurrence: { type: 'daily' },
  ...over,
});

describe('schedule overlap', () => {
  it('detects overlapping daily windows', () => {
    assert.equal(schedulesOverlap(s(), s({ startTime: '11:00', endTime: '13:00' })), true);
  });

  it('treats back-to-back windows as non-overlapping', () => {
    assert.equal(schedulesOverlap(s(), s({ startTime: '12:00', endTime: '13:00' })), false);
  });

  it('ignores schedules in different date ranges', () => {
    assert.equal(schedulesOverlap(s(), s({ startDate: '2027-01-01', endDate: '2027-01-05' })), false);
  });

  it('handles windows that cross midnight', () => {
    assert.equal(timeWindowsOverlap({ startTime: '22:00', endTime: '02:00' }, { startTime: '01:00', endTime: '03:00' }), true);
    assert.equal(timeWindowsOverlap({ startTime: '22:00', endTime: '02:00' }, { startTime: '03:00', endTime: '05:00' }), false);
  });

  it('respects weekly days', () => {
    const mon = s({ recurrence: { type: 'weekly', daysOfWeek: [1] } });
    const tue = s({ recurrence: { type: 'weekly', daysOfWeek: [2] } });
    assert.equal(schedulesOverlap(mon, tue), false);
  });

  it('compares one-off schedules as continuous blocks', () => {
    const a = s({ recurrence: { type: 'none' }, startDate: '2026-12-01', endDate: '2026-12-02', startTime: '18:00', endTime: '08:00' });
    const b = s({ recurrence: { type: 'none' }, startDate: '2026-12-02', endDate: '2026-12-02', startTime: '07:00', endTime: '09:00' });
    const c = s({ recurrence: { type: 'none' }, startDate: '2026-12-02', endDate: '2026-12-02', startTime: '08:00', endTime: '09:00' });
    assert.equal(schedulesOverlap(a, b), true);
    assert.equal(schedulesOverlap(a, c), false);
  });
});

describe('schedule conflict', () => {
  it('conflicts only when screens are shared and priority is equal', () => {
    const base = s();
    assert.equal(schedulesConflict(base, s({ startTime: '10:00' })), true);
    assert.equal(schedulesConflict(base, s({ startTime: '10:00', screens: ['B'] })), false);
    assert.equal(schedulesConflict(base, s({ startTime: '10:00', priority: 5 })), false);
  });
});
