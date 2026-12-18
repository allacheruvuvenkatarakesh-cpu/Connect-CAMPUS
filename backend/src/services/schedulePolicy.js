import { zonedWallTimeToUtc } from '../utils/datetime.js';

/**
 * SCHEDULE POLICY — pure, dependency-free rules for the scheduling engine (fully unit-tested).
 *
 * A schedule stores WALL-CLOCK values in its own IANA timezone (default Asia/Kolkata):
 *   startDate/endDate "YYYY-MM-DD", startTime/endTime "HH:mm".
 * Every occurrence is converted to exact UTC instants with the timezone rules of THAT date,
 * so daylight-saving changes (for colleges in such zones) never shift a schedule.
 *
 * Recurrence:
 *   none    one block: startDate startTime → endDate endTime
 *   daily   every day in [startDate, endDate], startTime → endTime
 *   weekly  on recurrence.daysOfWeek (0 = Sunday … 6 = Saturday)
 *   custom  unit "day":  every `interval` days counted from startDate
 *           unit "week": every `interval` weeks (weeks start on Sunday) on daysOfWeek
 *   recurrence.exceptDates: dates to skip (holidays).
 * For recurring schedules an endTime earlier than (or equal to) startTime means the window
 * runs past midnight into the next day (e.g. 22:00 → 02:00).
 */

const DAY_MS = 86_400_000;
const MAX_SCAN_DAYS = 3700; // ~10 years: hard stop for every loop

export function parseYmd(ymd) {
  const [y, m, d] = String(ymd).split('-').map(Number);
  return { y, m, d };
}

function ymdToUtcMs(ymd) {
  const { y, m, d } = parseYmd(ymd);
  return Date.UTC(y, m - 1, d);
}

function utcMsToYmd(ms) {
  const dt = new Date(ms);
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export function addDays(ymd, n) {
  return utcMsToYmd(ymdToUtcMs(ymd) + n * DAY_MS);
}

export function daysBetween(a, b) {
  return Math.round((ymdToUtcMs(b) - ymdToUtcMs(a)) / DAY_MS);
}

/** 0 = Sunday … 6 = Saturday (calendar weekday of the date itself, timezone-free). */
export function weekdayOf(ymd) {
  return new Date(ymdToUtcMs(ymd)).getUTCDay();
}

/** The calendar date ("YYYY-MM-DD") of an instant in `timeZone`. */
export function ymdInZone(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const v = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${v.year}-${v.month}-${v.day}`;
}

export function wallToUtc(ymd, hhmm, timeZone) {
  const { y, m, d } = parseYmd(ymd);
  const [hour, minute] = String(hhmm).split(':').map(Number);
  return zonedWallTimeToUtc({ year: y, month: m, day: d, hour, minute }, timeZone);
}

const typeOf = (s) => s.recurrence?.type || 'none';
export const isRecurring = (s) => typeOf(s) !== 'none';

function weekdaysFor(s) {
  const days = s.recurrence?.daysOfWeek;
  return days?.length ? new Set(days.map(Number)) : new Set([weekdayOf(s.startDate)]);
}

/** Does a recurring schedule have an occurrence that STARTS on this date? */
export function occursOn(s, ymd) {
  if (ymd < s.startDate || ymd > s.endDate) return false;
  const type = typeOf(s);
  if (type === 'none') return ymd === s.startDate;
  if ((s.recurrence?.exceptDates || []).includes(ymd)) return false;
  if (type === 'daily') return true;
  if (type === 'weekly') return weekdaysFor(s).has(weekdayOf(ymd));
  // custom
  const interval = Math.max(1, Number(s.recurrence?.interval) || 1);
  if ((s.recurrence?.unit || 'day') === 'day') return daysBetween(s.startDate, ymd) % interval === 0;
  if (!weekdaysFor(s).has(weekdayOf(ymd))) return false;
  const firstSunday = addDays(s.startDate, -weekdayOf(s.startDate));
  return Math.floor(daysBetween(firstSunday, ymd) / 7) % interval === 0;
}

/**
 * The exact window of the occurrence starting on `ymd`, or null if that wall-clock time does
 * not exist on that date (skipped by a daylight-saving change).
 */
export function occurrenceOn(s, ymd) {
  const tz = s.timezone;
  const start = wallToUtc(ymd, s.startTime, tz);
  let end;
  if (!isRecurring(s)) end = wallToUtc(s.endDate, s.endTime, tz);
  else end = wallToUtc(s.endTime > s.startTime ? ymd : addDays(ymd, 1), s.endTime, tz);
  if (!start || !end || end <= start) return null;
  return { key: ymd, start, end };
}

/** Occurrences overlapping [from, to), in order. */
export function occurrencesBetween(s, from, to, { limit = 2000 } = {}) {
  const out = [];
  if (!isRecurring(s)) {
    const o = occurrenceOn(s, s.startDate);
    if (o && o.start < to && o.end > from) out.push(o);
    return out;
  }
  const tz = s.timezone;
  // Start one day early so an overnight occurrence that began yesterday is included.
  let day = addDays(ymdInZone(from, tz), -1);
  if (day < s.startDate) day = s.startDate;
  const last = ymdInZone(to, tz) < s.endDate ? ymdInZone(to, tz) : s.endDate;
  for (let i = 0; day <= last && i < MAX_SCAN_DAYS && out.length < limit; i += 1, day = addDays(day, 1)) {
    if (!occursOn(s, day)) continue;
    const o = occurrenceOn(s, day);
    if (o && o.start < to && o.end > from) out.push(o);
  }
  return out;
}

/** Every occurrence of the schedule (capped), in order. */
export function allOccurrences(s, { limit = 2000 } = {}) {
  if (!isRecurring(s)) {
    const o = occurrenceOn(s, s.startDate);
    return o ? [o] : [];
  }
  const out = [];
  let day = s.startDate;
  for (let i = 0; day <= s.endDate && i < MAX_SCAN_DAYS && out.length < limit; i += 1, day = addDays(day, 1)) {
    if (!occursOn(s, day)) continue;
    const o = occurrenceOn(s, day);
    if (o) out.push(o);
  }
  return out;
}

/** The current occurrence (if `now` is inside one) or the next one; null when none remain. */
export function nextOccurrence(s, now = new Date()) {
  if (!isRecurring(s)) {
    const o = occurrenceOn(s, s.startDate);
    return o && o.end > now ? o : null;
  }
  let day = addDays(ymdInZone(now, s.timezone), -1);
  if (day < s.startDate) day = s.startDate;
  for (let i = 0; day <= s.endDate && i < MAX_SCAN_DAYS; i += 1, day = addDays(day, 1)) {
    if (!occursOn(s, day)) continue;
    const o = occurrenceOn(s, day);
    if (o && o.end > now) return o;
  }
  return null;
}

/** Last occurrence of the schedule, or null. */
export function lastOccurrence(s) {
  if (!isRecurring(s)) return occurrenceOn(s, s.startDate);
  let day = s.endDate;
  for (let i = 0; day >= s.startDate && i < MAX_SCAN_DAYS; i += 1, day = addDays(day, -1)) {
    if (!occursOn(s, day)) continue;
    const o = occurrenceOn(s, day);
    if (o) return o;
  }
  return null;
}

/** Shape problems as [{ field, message }] (empty = valid). */
export function scheduleProblems(s) {
  const problems = [];
  const add = (field, message) => problems.push({ field, message });
  if (s.endDate < s.startDate) add('endDate', 'End date must be on or after the start date');
  const type = typeOf(s);
  if (type === 'none' && s.startDate === s.endDate && s.endTime <= s.startTime) add('endTime', 'End time must be after the start time');
  if (type === 'weekly' && !s.recurrence?.daysOfWeek?.length) add('recurrence.daysOfWeek', 'Pick at least one weekday');
  if (type === 'custom') {
    const n = Number(s.recurrence?.interval);
    if (!Number.isInteger(n) || n < 1 || n > 52) add('recurrence.interval', 'Repeat interval must be 1–52');
  }
  if (isRecurring(s) && s.startTime === s.endTime) add('endTime', 'Start and end time cannot be the same');
  if (!problems.length && !allOccurrences(s, { limit: 1 }).length) add('recurrence', 'This schedule never occurs (check dates, weekdays and skipped dates)');
  return problems;
}

/** Overlapping schedules may coexist only if BOTH chose the priority rule with different priorities. */
export function overlapAllowed(a, b) {
  return a.conflictPolicy === 'priority' && b.conflictPolicy === 'priority' && Number(a.priority) !== Number(b.priority);
}

export function sharedScreens(a, b) {
  const set = new Set((a.screens || []).map((x) => String(x?._id ?? x)));
  return (b.screens || []).map((x) => String(x?._id ?? x)).filter((id) => set.has(id));
}

/**
 * First moment two schedules would show at the same time on a shared screen, or null.
 * Compares exact UTC occurrence windows (works across timezones and every recurrence type).
 */
export function firstOverlap(a, b) {
  const from = new Date(Math.max(wallToUtc(a.startDate, '00:00', a.timezone) || 0, wallToUtc(b.startDate, '00:00', b.timezone) || 0) - DAY_MS);
  const to = new Date(Math.min(wallToUtc(addDays(a.endDate, 2), '00:00', a.timezone) || 0, wallToUtc(addDays(b.endDate, 2), '00:00', b.timezone) || 0));
  if (to <= from) return null;
  const oa = occurrencesBetween(a, from, to);
  const ob = occurrencesBetween(b, from, to);
  let i = 0;
  let j = 0;
  while (i < oa.length && j < ob.length) {
    const x = oa[i];
    const y = ob[j];
    if (x.start < y.end && y.start < x.end) {
      return { start: new Date(Math.max(x.start, y.start)), end: new Date(Math.min(x.end, y.end)) };
    }
    if (x.end <= y.end) i += 1;
    else j += 1;
  }
  return null;
}

/** Null when `a` and `b` may coexist; otherwise { screens, overlap }. */
export function scheduleConflict(a, b) {
  const screens = sharedScreens(a, b);
  if (!screens.length || overlapAllowed(a, b)) return null;
  const overlap = firstOverlap(a, b);
  return overlap ? { screens, overlap } : null;
}

/** Problems if any occurrence falls outside the announcement's approved window. */
export function outsideApprovedWindow(s, ann) {
  const first = allOccurrences(s, { limit: 1 })[0];
  const last = lastOccurrence(s);
  if (!first || !last) return null;
  if (ann.startAt && first.start < new Date(ann.startAt)) {
    return { field: 'startDate', message: 'The schedule starts before the approved display window of this announcement' };
  }
  if (ann.endAt && last.end > new Date(ann.endAt)) {
    return { field: 'endDate', message: 'The schedule ends after the approved display window of this announcement' };
  }
  return null;
}

/** Exponential backoff for job retries: base × 2^(attempt-1), capped at 1 hour. */
export function retryDelayMs(attempt, baseMs) {
  return Math.min(3_600_000, baseMs * 2 ** Math.max(0, attempt - 1));
}

/** Human summary used in lists, e.g. "Every Mon, Wed · 09:00–10:00". */
export function describeRecurrence(s) {
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const days = (s.recurrence?.daysOfWeek || []).slice().sort().map((d) => names[d]).join(', ');
  const time = `${s.startTime}–${s.endTime}`;
  switch (typeOf(s)) {
    case 'daily':
      return `Daily · ${time}`;
    case 'weekly':
      return `Weekly on ${days || names[weekdayOf(s.startDate)]} · ${time}`;
    case 'custom': {
      const n = Number(s.recurrence?.interval) || 1;
      if ((s.recurrence?.unit || 'day') === 'day') return `Every ${n} day${n > 1 ? 's' : ''} · ${time}`;
      return `Every ${n} week${n > 1 ? 's' : ''} on ${days || names[weekdayOf(s.startDate)]} · ${time}`;
    }
    default:
      return `Once · ${s.startDate} ${s.startTime} → ${s.endDate} ${s.endTime}`;
  }
}
