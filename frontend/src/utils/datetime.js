// The college timezone is used for every date entered or shown in announcements,
// so a phone set to another timezone still schedules in campus time.
export const COLLEGE_TZ = 'Asia/Kolkata';

const pad = (n) => String(n).padStart(2, '0');

/** Date → "YYYY-MM-DDTHH:mm" in the college timezone (value for <input type="datetime-local">). */
export function toCollegeInput(value, timeZone = COLLEGE_TZ) {
  if (!value) return '';
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
      .formatToParts(new Date(value))
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** A datetime-local value `hours` from now, rounded up to the next 15 minutes. */
export function collegeInputFromNow(hours) {
  const d = new Date(Date.now() + hours * 3600e3);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
  return toCollegeInput(d);
}

/** Compare two datetime-local strings (same timezone, so string order = time order). */
export const isBefore = (a, b) => Boolean(a && b && a < b);

export function formatCollege(value, opts = { dateStyle: 'medium', timeStyle: 'short' }) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-IN', { timeZone: COLLEGE_TZ, ...opts }).format(new Date(value));
}

export function formatWindow(startAt, endAt) {
  if (!startAt && !endAt) return 'Not scheduled yet';
  return `${formatCollege(startAt)} → ${formatCollege(endAt)}`;
}

export { pad };
