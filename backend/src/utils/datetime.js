/**
 * Timezone helpers with no dependencies (uses Intl, built into Node).
 * Announcement start/end times are entered as wall-clock times in the COLLEGE timezone
 * (default Asia/Kolkata) and stored in MongoDB as UTC Date values.
 */

const WALL_RE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/;
const OFFSET_RE = /(Z|[+-]\d{2}:?\d{2})$/i;

function partsInZone(date, timeZone) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const v = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  return { year: +v.year, month: +v.month, day: +v.day, hour: +v.hour, minute: +v.minute, second: +v.second };
}

/** Offset of `timeZone` from UTC at the given instant, in milliseconds. */
export function zoneOffsetMs(date, timeZone) {
  const p = partsInZone(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** Convert a wall-clock time in `timeZone` to a UTC Date. Returns null for impossible times. */
export function zonedWallTimeToUtc({ year, month, day, hour, minute, second = 0 }, timeZone) {
  const guess = Date.UTC(year, month - 1, day, hour, minute, second);
  let utc = guess - zoneOffsetMs(new Date(guess), timeZone);
  const second2 = guess - zoneOffsetMs(new Date(utc), timeZone);
  if (second2 !== utc) utc = second2; // adjust across DST boundaries
  const back = partsInZone(new Date(utc), timeZone);
  // Reject non-existent dates (e.g. 31 February) or times skipped by DST.
  if (back.year !== year || back.month !== month || back.day !== day || back.hour !== hour || back.minute !== minute) {
    return null;
  }
  return new Date(utc);
}

/**
 * Parse an API date input:
 *   "2026-12-10T09:00" / "2026-12-10 09:00:00" → wall clock in `timeZone`
 *   "2026-12-10T03:30:00Z" / "...+05:30"       → exact instant
 * Returns a Date, or null if the value is invalid.
 */
export function parseDateInput(value, timeZone) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value !== 'string') return null;
  const s = value.trim();
  if (OFFSET_RE.test(s)) {
    const t = Date.parse(s);
    return Number.isNaN(t) ? null : new Date(t);
  }
  const m = WALL_RE.exec(s);
  if (!m) return null;
  const [, y, mo, d, h, mi, sec] = m.map((x) => (x === undefined ? undefined : Number(x)));
  return zonedWallTimeToUtc({ year: y, month: mo, day: d, hour: h, minute: mi, second: sec || 0 }, timeZone);
}

/** Format a Date as "YYYY-MM-DDTHH:mm" in `timeZone` (for <input type="datetime-local">). */
export function toZonedInputValue(date, timeZone) {
  const p = partsInZone(date, timeZone);
  const pad = (n) => String(n).padStart(2, '0');
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}
