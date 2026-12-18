/**
 * ERP integration — PURE rules (no database, no network). Unit-tested in tests/erpPolicy.test.js.
 *
 *   ERP JSON ──extractItems──► items ──applyFieldMap──► our field names ──validateItem──►
 *   { ok, externalId, data } | { ok:false, errors } ──hashData──► change detection
 *   validated record ──buildDraft──► announcement draft text (English, from the data only)
 *
 * Nothing here invents information: a draft only states what the ERP sent. Missing facts are
 * listed in `missing` for the person creating the announcement.
 */
import crypto from 'node:crypto';
import { z } from 'zod';
import { ERP_ANNOUNCEABLE_TYPES } from '../../config/constants.js';
import { sanitizeLine, sanitizeText } from '../../utils/sanitize.js';

// ---------------------------------------------------------------- small helpers

/** Read a dot path ("data.items", "course.name", "slots.0.time") from an object. */
export function getPath(obj, path) {
  if (!path) return obj;
  let cur = obj;
  for (const key of String(path).split('.')) {
    if (cur === null || cur === undefined) return undefined;
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') return undefined;
    cur = Object.prototype.hasOwnProperty.call(Object(cur), key) ? cur[key] : undefined;
  }
  return cur;
}

const AUTO_ITEM_KEYS = ['data', 'items', 'results', 'records', 'rows'];

/** Find the array of items in an ERP response. */
export function extractItems(body, itemsPath = '') {
  if (itemsPath) {
    const v = getPath(body, itemsPath);
    if (!Array.isArray(v)) return { ok: false, message: `No list found at "${itemsPath}" in the ERP response` };
    return { ok: true, items: v };
  }
  if (Array.isArray(body)) return { ok: true, items: body };
  if (body && typeof body === 'object') {
    for (const k of AUTO_ITEM_KEYS) {
      if (Array.isArray(body[k])) return { ok: true, items: body[k] };
      if (body[k] && typeof body[k] === 'object') {
        for (const k2 of AUTO_ITEM_KEYS) if (Array.isArray(body[k][k2])) return { ok: true, items: body[k][k2] };
      }
    }
  }
  return { ok: false, message: 'The ERP response is not a list (set "Items path" for this endpoint)' };
}

/** Rename ERP fields to ours. Unmapped fields keep their names. */
export function applyFieldMap(item, fieldMap = {}) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
  const map = fieldMap instanceof Map ? Object.fromEntries(fieldMap) : fieldMap || {};
  const out = {};
  for (const [k, v] of Object.entries(item)) if (k !== '__proto__') out[k] = v;
  for (const [ours, theirs] of Object.entries(map)) {
    if (!theirs) continue;
    out[ours] = getPath(item, theirs);
  }
  return out;
}

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n) => String(n).padStart(2, '0');
const validYmd = (y, m, d) => {
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1) return false;
  return d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
};

/**
 * Parse an ERP date into "YYYY-MM-DD". Accepted: 2026-12-20, 2026-12-20T09:30:00(+05:30|Z),
 * 20-12-2026, 20/12/2026, 20.12.2026 (day first, as used in India), 20 Dec 2026, Dec 20 2026.
 * Anything else (including 12/20/2026, which is not day-first) returns null.
 */
export function parseErpDate(value) {
  if (value === null || value === undefined || value === '') return null;
  const s = String(value).trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ][\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?$/.exec(s);
  if (m) return validYmd(+m[1], +m[2], +m[3]) ? `${m[1]}-${m[2]}-${m[3]}` : null;
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s);
  if (m) return validYmd(+m[3], +m[2], +m[1]) ? `${m[3]}-${pad(m[2])}-${pad(m[1])}` : null;
  m = /^(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})$/.exec(s);
  if (m) {
    const mo = MONTHS[m[2].toLowerCase().slice(0, 3)];
    return mo && validYmd(+m[3], mo, +m[1]) ? `${m[3]}-${pad(mo)}-${pad(m[1])}` : null;
  }
  m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/.exec(s);
  if (m) {
    const mo = MONTHS[m[1].toLowerCase().slice(0, 3)];
    return mo && validYmd(+m[3], mo, +m[2]) ? `${m[3]}-${pad(mo)}-${pad(m[2])}` : null;
  }
  return null;
}

/** Parse "09:30", "9:30", "09:30:00", "9:30 AM", "2 PM" into "HH:mm" (24 h), else null. */
export function parseErpTime(value) {
  if (value === null || value === undefined || value === '') return null;
  const s = String(value).trim().toLowerCase();
  let m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(s);
  if (m) return +m[1] < 24 && +m[2] < 60 ? `${pad(m[1])}:${m[2]}` : null;
  m = /^(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?$/.exec(s);
  if (m) {
    let h = +m[1];
    const min = m[2] ? +m[2] : 0;
    if (h < 1 || h > 12 || min > 59) return null;
    if (m[3] === 'p' && h !== 12) h += 12;
    if (m[3] === 'a' && h === 12) h = 0;
    return `${pad(h)}:${pad(min)}`;
  }
  return null;
}

// ---------------------------------------------------------------- per-type schemas

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:/ -]{0,119}$/;
const CODE_RE = /^[A-Za-z0-9_-]{2,20}$/;

const toStr = (v) => (typeof v === 'number' && Number.isFinite(v) ? String(v) : v);
const line = (min, max) =>
  z.preprocess((v) => (v === null || v === undefined ? undefined : toStr(v)), z.string().transform((s) => sanitizeLine(s)).pipe(z.string().min(min, min > 1 ? `is required (at least ${min} characters)` : 'is required').max(max, `must be at most ${max} characters`)));
const text = (max) => z.preprocess((v) => (v === null || v === undefined ? undefined : toStr(v)), z.string().transform((s) => sanitizeText(s)).pipe(z.string().max(max, `must be at most ${max} characters`)));
const date = (label = 'date') =>
  z.preprocess((v) => (v === null || v === undefined || v === '' ? undefined : v), z.any().transform((v, ctx) => {
    const d = parseErpDate(v);
    if (!d) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `is not a valid ${label} (use YYYY-MM-DD or DD-MM-YYYY)` });
    return d;
  }));
const time = () =>
  z.preprocess((v) => (v === null || v === undefined || v === '' ? undefined : v), z.any().transform((v, ctx) => {
    const t = parseErpTime(v);
    if (!t) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'is not a valid time (use HH:mm or 9:30 AM)' });
    return t;
  }));
const deptCode = () => z.preprocess((v) => (v === null || v === undefined || v === '' ? undefined : String(v).trim().toUpperCase()), z.string().regex(CODE_RE, 'is not a valid department code'));
const deptList = () =>
  z.preprocess(
    (v) => (v === null || v === undefined || v === '' ? undefined : Array.isArray(v) ? v : String(v).split(/[,;]/)),
    z.array(z.preprocess((x) => String(x).trim().toUpperCase(), z.string().regex(CODE_RE, 'contains an invalid department code'))).max(30),
  );
const audience = () =>
  z.preprocess((v) => {
    if (v === null || v === undefined || v === '') return undefined;
    const s = String(v).trim().toLowerCase();
    if (['student', 'students'].includes(s)) return 'students';
    if (['staff', 'faculty', 'teachers', 'employees'].includes(s)) return 'staff';
    if (['all', 'everyone', 'both'].includes(s)) return 'all';
    return s;
  }, z.enum(['all', 'students', 'staff'], { errorMap: () => ({ message: 'must be students, staff or all' }) }));

const common = {
  externalId: z.preprocess((v) => (v === null || v === undefined ? undefined : String(v).trim()), z.string({ required_error: 'is required' }).regex(ID_RE, 'must be 1–120 letters, digits or . _ : / - characters')),
};

export const ERP_SCHEMAS = {
  exam: z.object({
    ...common,
    subject: line(2, 150),
    courseCode: line(0, 30).optional(),
    examType: line(0, 60).optional(),
    department: deptCode().optional(),
    semester: line(0, 20).optional(),
    date: date(),
    startTime: time().optional(),
    endTime: time().optional(),
    venue: line(0, 120).optional(),
  }),
  calendar: z.object({ ...common, title: line(3, 150), startDate: date('start date'), endDate: date('end date').optional(), category: line(0, 60).optional(), description: text(1500).optional() }),
  holiday: z.object({ ...common, name: line(2, 120), date: date(), endDate: date('end date').optional(), description: text(1000).optional() }),
  placement: z.object({
    ...common,
    company: line(2, 120),
    role: line(0, 120).optional(),
    driveDate: date('drive date').optional(),
    registrationDeadline: date('deadline').optional(),
    eligibleDepartments: deptList().optional(),
    eligibility: text(500).optional(),
    venue: line(0, 120).optional(),
    description: text(1500).optional(),
  }),
  department: z.object({ ...common, code: deptCode(), name: line(2, 150), hod: line(0, 120).optional() }),
  event: z.object({
    ...common,
    title: line(3, 150),
    date: date(),
    startTime: time().optional(),
    endDate: date('end date').optional(),
    endTime: time().optional(),
    venue: line(0, 120).optional(),
    department: deptCode().optional(),
    organizer: line(0, 120).optional(),
    description: text(1500).optional(),
  }),
  announcement: z.object({
    ...common,
    title: line(3, 150),
    body: text(2000).pipe(z.string().min(3, 'is required')),
    audience: audience(),
    department: deptCode().optional(),
    validFrom: date('start date').optional(),
    validUntil: date('end date').optional(),
  }),
};

/** Field names per type (for the field-mapping form and fieldMap validation). */
export const ERP_FIELDS = Object.fromEntries(Object.entries(ERP_SCHEMAS).map(([t, s]) => [t, Object.keys(s.shape)]));

const DATE_ORDER = { calendar: ['startDate', 'endDate'], holiday: ['date', 'endDate'], event: ['date', 'endDate'], announcement: ['validFrom', 'validUntil'] };

/**
 * Validate one mapped ERP item. Returns { ok, externalId, data } or { ok:false, externalId?, errors }.
 * Unknown fields are dropped (never stored).
 */
export function validateItem(type, item) {
  const schema = ERP_SCHEMAS[type];
  if (!schema) return { ok: false, errors: [{ field: 'type', message: `unknown type ${type}` }] };
  if (!item || typeof item !== 'object' || Array.isArray(item)) return { ok: false, errors: [{ field: '(item)', message: 'is not an object' }] };
  const r = schema.safeParse(item);
  const idGuess = typeof item.externalId === 'string' || typeof item.externalId === 'number' ? String(item.externalId).trim().slice(0, 120) : null;
  if (!r.success) {
    const errors = r.error.issues.slice(0, 10).map((i) => ({ field: String(i.path[0] ?? '(item)'), message: i.message === 'Required' ? 'is required' : i.message }));
    return { ok: false, externalId: idGuess && ID_RE.test(idGuess) ? idGuess : null, errors };
  }
  const data = Object.fromEntries(Object.entries(r.data).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)));
  const errors = [];
  const order = DATE_ORDER[type];
  if (order && data[order[1]] && data[order[0]] && data[order[1]] < data[order[0]]) errors.push({ field: order[1], message: 'is before the start date' });
  if (data.startTime && data.endTime && (!data.endDate || data.endDate === data.date) && data.endTime <= data.startTime) errors.push({ field: 'endTime', message: 'is not after the start time' });
  if (type === 'placement' && data.driveDate && data.registrationDeadline && data.registrationDeadline > data.driveDate) errors.push({ field: 'registrationDeadline', message: 'is after the drive date' });
  if (errors.length) return { ok: false, externalId: data.externalId, errors };
  return { ok: true, externalId: data.externalId, data };
}

/** Stable hash of validated data (key order does not matter). */
export function hashData(data) {
  const stable = (v) => (Array.isArray(v) ? v.map(stable) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable(v[k])])) : v);
  return crypto.createHash('sha256').update(JSON.stringify(stable(data))).digest('hex');
}

// ---------------------------------------------------------------- announcement drafts

export const CATEGORY_FOR_TYPE = {
  exam: 'examination',
  holiday: 'holidays',
  calendar: 'general',
  placement: 'placements',
  event: 'college_events',
  announcement: 'general',
};

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-12-20" → "20 Dec 2026" */
export function niceDate(ymd) {
  if (!ymd) return '';
  const [y, m, d] = ymd.split('-').map(Number);
  return `${d} ${MONTH_NAMES[m - 1]} ${y}`;
}
/** "14:00" → "2:00 PM" */
export function niceTime(hm) {
  if (!hm) return '';
  const [h, m] = hm.split(':').map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`;
}
const range = (d1, d2) => (d2 && d2 !== d1 ? `${niceDate(d1)} to ${niceDate(d2)}` : niceDate(d1));
const timeRange = (t1, t2) => (t1 ? (t2 ? ` from ${niceTime(t1)} to ${niceTime(t2)}` : ` at ${niceTime(t1)}`) : '');
const cut = (s, n) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…`);

/** The college-time moment a record stops being relevant ("YYYY-MM-DDTHH:mm"), or null. */
export function recordEnd(type, d) {
  switch (type) {
    case 'exam':
      return d.date ? `${d.date}T${d.endTime || '23:59'}` : null;
    case 'holiday':
      return `${d.endDate || d.date}T23:59`;
    case 'calendar':
      return `${d.endDate || d.startDate}T23:59`;
    case 'placement': {
      const last = [d.driveDate, d.registrationDeadline].filter(Boolean).sort().pop();
      return last ? `${last}T23:59` : null;
    }
    case 'event':
      return `${d.endDate || d.date}T${d.endTime || '23:59'}`;
    case 'announcement':
      return d.validUntil ? `${d.validUntil}T23:59` : null;
    default:
      return null;
  }
}

/**
 * Turn a validated record into English announcement text. Uses ONLY the record's fields.
 * @returns {{ title, description, displayText, category, audience, departmentCodes, endAt, missing: string[] }}
 */
export function buildDraft(type, d, { mock = false } = {}) {
  if (!ERP_ANNOUNCEABLE_TYPES.includes(type)) throw new Error(`${type} records cannot become announcements`);
  const missing = [];
  let title;
  let description;
  let displayText;
  let audience = 'all';
  let departmentCodes = d.department ? [d.department] : [];

  if (type === 'exam') {
    const what = `${d.subject}${d.courseCode ? ` (${d.courseCode})` : ''}`;
    title = `${d.examType ? `${d.examType}: ` : 'Examination: '}${what}`;
    const who = [d.department ? `${d.department} students` : 'Students', d.semester ? `of semester ${d.semester}` : ''].filter(Boolean).join(' ');
    description = `${who}: the ${d.examType ? d.examType.toLowerCase() : 'examination'} for ${what} is on ${niceDate(d.date)}${timeRange(d.startTime, d.endTime)}${d.venue ? ` in ${d.venue}` : ''}.`;
    displayText = `${d.department ? `${d.department} ` : ''}${d.subject} exam ${niceDate(d.date)}${d.startTime ? ` ${niceTime(d.startTime)}` : ''}${d.venue ? ` – ${d.venue}` : ''}`;
    audience = 'students';
    if (!d.startTime) missing.push('Exam start time');
    if (!d.venue) missing.push('Exam venue');
  } else if (type === 'holiday') {
    title = `Holiday: ${d.name}`;
    description = `The college will remain closed on ${range(d.date, d.endDate)} for ${d.name}.${d.description ? ` ${d.description}` : ''}`;
    displayText = `Holiday: ${d.name} – ${range(d.date, d.endDate)}`;
  } else if (type === 'calendar') {
    title = `Academic calendar: ${d.title}`;
    description = `${d.title}: ${range(d.startDate, d.endDate)}.${d.description ? ` ${d.description}` : ''}`;
    displayText = `${d.title} – ${range(d.startDate, d.endDate)}`;
  } else if (type === 'placement') {
    title = `Placement drive: ${d.company}${d.role ? ` – ${d.role}` : ''}`;
    const parts = [`${d.company} is conducting a placement drive${d.role ? ` for the ${d.role} role` : ''}${d.driveDate ? ` on ${niceDate(d.driveDate)}` : ''}${d.venue ? ` at ${d.venue}` : ''}.`];
    if (d.eligibleDepartments?.length) parts.push(`Eligible departments: ${d.eligibleDepartments.join(', ')}.`);
    if (d.eligibility) parts.push(`Eligibility: ${d.eligibility}`);
    if (d.registrationDeadline) parts.push(`Register by ${niceDate(d.registrationDeadline)}.`);
    if (d.description) parts.push(d.description);
    description = parts.join(' ');
    displayText = `${d.company} placement drive${d.driveDate ? ` ${niceDate(d.driveDate)}` : ''}${d.registrationDeadline ? ` – register by ${niceDate(d.registrationDeadline)}` : ''}`;
    audience = 'students';
    departmentCodes = d.eligibleDepartments || [];
    if (!d.driveDate) missing.push('Drive date');
  } else if (type === 'event') {
    title = d.title;
    description = `${d.title}${d.organizer ? `, organised by ${d.organizer},` : ''} on ${range(d.date, d.endDate)}${timeRange(d.startTime, d.endTime)}${d.venue ? ` at ${d.venue}` : ''}.${d.description ? ` ${d.description}` : ''}`;
    displayText = `${d.title} – ${niceDate(d.date)}${d.startTime ? ` ${niceTime(d.startTime)}` : ''}${d.venue ? `, ${d.venue}` : ''}`;
    if (!d.venue) missing.push('Event venue');
  } else {
    title = d.title;
    description = d.body;
    displayText = d.title;
    audience = d.audience;
    if (!d.validUntil) missing.push('End date (the ERP did not give one)');
  }

  if (mock) {
    title = `[MOCK] ${title}`;
    description = `${description}\n\n(Sample data from the MOCK ERP connection — not real college information.)`;
  }
  return {
    title: cut(title, 150),
    description: cut(description, 2000),
    displayText: cut(displayText, 160),
    category: type === 'announcement' && d.department ? 'department_notices' : CATEGORY_FOR_TYPE[type],
    audience,
    departmentCodes,
    endAt: recordEnd(type, d),
    missing,
  };
}

/** Is the record still relevant at `nowInput` ("YYYY-MM-DDTHH:mm" college time)? */
export function isStillRelevant(type, d, nowInput) {
  const end = recordEnd(type, d);
  return !end || end > nowInput;
}

// ---------------------------------------------------------------- connection config

const PATH_RE = /^\/[A-Za-z0-9._~!$&'()*+,;=:@%/?-]*$/;
/** Endpoint path: relative, starting with "/", no scheme, no "..", no "//" prefix. */
export function isSafePath(path) {
  if (typeof path !== 'string' || path.length > 200) return false;
  if (!PATH_RE.test(path) || path.startsWith('//') || path.includes('..') || path.includes('\\')) return false;
  return true;
}

export const CRED_ENV_RE = /^ERP_CRED_[A-Z0-9_]{1,60}$/;

/** Unknown field names in a fieldMap for a type (returns []). */
export function unknownMappedFields(type, fieldMap = {}) {
  const known = ERP_FIELDS[type] || [];
  return Object.keys(fieldMap).filter((k) => !known.includes(k));
}

/** Slot-based key so a scheduled sync is enqueued once per interval, even with several servers. */
export function scheduledSlot(now, intervalMinutes) {
  const ms = intervalMinutes * 60_000;
  const slot = Math.floor(now.getTime() / ms);
  return { slot, slotStart: new Date(slot * ms) };
}

/** Error text safe for logs and the UI: no query strings, credentials or long bodies. */
export function safeErrorMessage(message, secrets = []) {
  let s = String(message || '').replace(/https?:\/\/[^\s"']+/g, (u) => {
    try {
      const url = new URL(u);
      return `${url.origin}${url.pathname}`;
    } catch {
      return '[url]';
    }
  });
  for (const secret of secrets) if (secret && secret.length >= 4) s = s.split(secret).join('[redacted]');
  return s.slice(0, 300);
}
