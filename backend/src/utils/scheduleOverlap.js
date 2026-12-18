/**
 * Pure helpers to detect overlapping schedules. All dates are "YYYY-MM-DD" strings and
 * times are "HH:mm" strings in the college timezone, so comparisons are timezone-safe.
 */

const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** Inclusive date range overlap. String comparison works for zero-padded YYYY-MM-DD. */
export function dateRangesOverlap(a, b) {
  return a.startDate <= b.endDate && b.startDate <= a.endDate;
}

/** Half-open time window overlap [start, end). A window may cross midnight (e.g. 22:00–02:00). */
export function timeWindowsOverlap(a, b) {
  const expand = ({ startTime, endTime }) => {
    const s = toMinutes(startTime);
    const e = toMinutes(endTime);
    if (s === e) return [[0, 1440]]; // full day
    return s < e ? [[s, e]] : [[s, 1440], [0, e]];
  };
  return expand(a).some(([s1, e1]) => expand(b).some(([s2, e2]) => s1 < e2 && s2 < e1));
}

/** Days of week (0=Sun..6=Sat) that a schedule can fire on. */
function activeDays(s) {
  if (s.recurrence?.type === 'weekly' && s.recurrence.daysOfWeek?.length) {
    return new Set(s.recurrence.daysOfWeek);
  }
  return new Set([0, 1, 2, 3, 4, 5, 6]);
}

export function daysOverlap(a, b) {
  const da = activeDays(a);
  for (const d of activeDays(b)) if (da.has(d)) return true;
  return false;
}

const isOneOff = (s) => !s.recurrence?.type || s.recurrence.type === 'none';

/**
 * Recurrence semantics:
 *  - "none":   one continuous block from startDate+startTime to endDate+endTime.
 *  - "daily":  every day in [startDate, endDate], during startTime–endTime.
 *  - "weekly": like daily, only on recurrence.daysOfWeek.
 */
function asDailyWindow(s) {
  // A multi-day one-off block covers whole days in the middle; be conservative and treat it as all-day.
  if (isOneOff(s) && s.startDate !== s.endDate) return { startTime: '00:00', endTime: '00:00' };
  return s;
}

/** True when two schedules could display at the same moment on a shared screen. */
export function schedulesOverlap(a, b) {
  if (!dateRangesOverlap(a, b)) return false;
  if (isOneOff(a) && isOneOff(b)) {
    const startA = `${a.startDate}T${a.startTime}`;
    const endA = `${a.endDate}T${a.endTime}`;
    const startB = `${b.startDate}T${b.startTime}`;
    const endB = `${b.endDate}T${b.endTime}`;
    return startA < endB && startB < endA;
  }
  return timeWindowsOverlap(asDailyWindow(a), asDailyWindow(b)) && daysOverlap(a, b);
}

/**
 * Two schedules CONFLICT when they overlap in time, share at least one screen and have the
 * same priority (different priorities are resolved by the priority queue instead).
 */
export function schedulesConflict(a, b) {
  const screensA = new Set((a.screens || []).map(String));
  const sharesScreen = (b.screens || []).some((id) => screensA.has(String(id)));
  return sharesScreen && (a.priority ?? 0) === (b.priority ?? 0) && schedulesOverlap(a, b);
}
