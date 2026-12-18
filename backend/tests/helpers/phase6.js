import { addDays, wallToUtc, ymdInZone } from '../../src/services/schedulePolicy.js';

// Helpers for the Phase 6 integration tests: dates in the college timezone and a chosen clock.
export const TZ = 'Asia/Kolkata';
export const todayIst = () => ymdInZone(new Date(), TZ);
/** "YYYY-MM-DD" n days from today (college time). */
export const day = (n) => addDays(todayIst(), n);
/** Exact instant of a college wall-clock time. */
export const at = (ymd, hhmm) => wallToUtc(ymd, hhmm, TZ);
export const plus = (date, ms) => new Date(date.getTime() + ms);
export const SEC = 1000;
export const MIN = 60 * SEC;

/** College wall-clock { ymd, hhmm } of an instant. */
export function wallOf(date) {
  const hhmm = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
  return { ymd: ymdInZone(date, TZ), hhmm };
}

/** A one-off schedule body that is live right now (from 5 minutes ago to `minutes` from now). */
export function liveWindowBody(minutes = 50) {
  const s = wallOf(new Date(Date.now() - 5 * MIN));
  const e = wallOf(new Date(Date.now() + minutes * MIN));
  return { startDate: s.ymd, startTime: s.hhmm, endDate: e.ymd, endTime: e.hhmm };
}
