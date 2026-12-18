// Phase 6 labels, colours and college-time date helpers (no libraries; Intl only).
import { COLLEGE_TZ } from '../utils/datetime.js';

export const RUN_STATUS = {
  upcoming: { label: 'Upcoming', cls: 'bg-violet-50 text-violet-700 ring-violet-200', dot: 'bg-violet-500' },
  pending: { label: 'Upcoming', cls: 'bg-violet-50 text-violet-700 ring-violet-200', dot: 'bg-violet-500' },
  due: { label: 'Starting', cls: 'bg-sky-50 text-sky-700 ring-sky-200', dot: 'bg-sky-500' },
  activating: { label: 'Starting', cls: 'bg-sky-50 text-sky-700 ring-sky-200', dot: 'bg-sky-500' },
  active: { label: 'Active', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-emerald-500' },
  expired: { label: 'Expired', cls: 'bg-slate-100 text-slate-600 ring-slate-200', dot: 'bg-slate-400' },
  missed: { label: 'Missed', cls: 'bg-amber-50 text-amber-800 ring-amber-200', dot: 'bg-amber-500' },
  failed: { label: 'Failed', cls: 'bg-red-50 text-red-700 ring-red-200', dot: 'bg-red-500' },
  cancelled: { label: 'Cancelled', cls: 'bg-slate-100 text-slate-500 ring-slate-200 line-through', dot: 'bg-slate-300' },
  skipped: { label: 'Skipped', cls: 'bg-slate-100 text-slate-500 ring-slate-200', dot: 'bg-slate-300' },
};

export const SCHEDULE_STATUS = {
  scheduled: { label: 'Scheduled', cls: 'bg-violet-50 text-violet-700 ring-violet-200' },
  active: { label: 'Active now', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  completed: { label: 'Completed', cls: 'bg-slate-100 text-slate-600 ring-slate-200' },
  cancelled: { label: 'Cancelled', cls: 'bg-slate-100 text-slate-500 ring-slate-200' },
};

export const SEVERITY = {
  critical: { label: 'Critical', cls: 'bg-red-600 text-white', soft: 'bg-red-50 text-red-800 ring-red-200', border: 'border-red-600', hint: 'Danger to life — evacuate / take cover now' },
  high: { label: 'High', cls: 'bg-orange-500 text-white', soft: 'bg-orange-50 text-orange-800 ring-orange-200', border: 'border-orange-500', hint: 'Serious, act soon (e.g. drill, lockdown, severe weather)' },
  medium: { label: 'Medium', cls: 'bg-amber-400 text-amber-950', soft: 'bg-amber-50 text-amber-900 ring-amber-200', border: 'border-amber-400', hint: 'Important disruption (e.g. power or water cut)' },
  low: { label: 'Low', cls: 'bg-sky-500 text-white', soft: 'bg-sky-50 text-sky-800 ring-sky-200', border: 'border-sky-500', hint: 'Advisory (e.g. road closure on campus)' },
};
export const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low'];

export const EMERGENCY_STATUS = {
  pending_approval: { label: 'Awaiting authorisation', cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
  approved: { label: 'Authorised — not published', cls: 'bg-sky-50 text-sky-800 ring-sky-200' },
  scheduled: { label: 'Published — starts later', cls: 'bg-violet-50 text-violet-700 ring-violet-200' },
  active: { label: 'LIVE on screens', cls: 'bg-red-600 text-white ring-red-600' },
  expired: { label: 'Expired', cls: 'bg-slate-100 text-slate-600 ring-slate-200' },
  cancelled: { label: 'Cancelled', cls: 'bg-slate-100 text-slate-500 ring-slate-200' },
  rejected: { label: 'Rejected', cls: 'bg-red-50 text-red-700 ring-red-200' },
};

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const RECURRENCE_OPTIONS = [
  { value: 'none', label: 'Once' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'custom', label: 'Custom' },
];

export const CONFLICT_OPTIONS = [
  { value: 'exclusive', label: 'Exclusive — refuse overlaps (recommended)' },
  { value: 'priority', label: 'Priority rule — may overlap other priority-rule schedules; the higher priority plays' },
];

// ----------------------------------------------------------------- college-time dates

const pad = (n) => String(n).padStart(2, '0');

/** "YYYY-MM-DD" of an instant in the college timezone. */
export function ymdOf(date, tz = COLLEGE_TZ) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(date)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

export function timeOf(date, tz = COLLEGE_TZ) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(date));
}

export const todayYmd = () => ymdOf(new Date());

function utcOf(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}
export function addDays(ymd, n) {
  const d = new Date(utcOf(ymd) + n * 86_400_000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
export const weekdayOf = (ymd) => new Date(utcOf(ymd)).getUTCDay();
/** Monday of the week containing ymd. */
export const weekStart = (ymd) => addDays(ymd, -((weekdayOf(ymd) + 6) % 7));
export const monthStart = (ymd) => `${ymd.slice(0, 7)}-01`;
export function monthEnd(ymd) {
  const [y, m] = ymd.split('-').map(Number);
  const d = new Date(Date.UTC(y, m, 0));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
export function addMonths(ymd, n) {
  const [y, m] = ymd.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-01`;
}
/** 6×7 grid of dates (weeks start on Monday) covering the month of ymd. */
export function monthGrid(ymd) {
  const first = weekStart(monthStart(ymd));
  return Array.from({ length: 42 }, (_, i) => addDays(first, i));
}
export function formatDay(ymd, opts = { weekday: 'short', day: 'numeric', month: 'short' }) {
  return new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', ...opts }).format(new Date(utcOf(ymd)));
}
export const monthLabel = (ymd) => formatDay(ymd, { month: 'long', year: 'numeric' });

/** Does an event (start/end instants) touch the college-time day ymd? */
export function eventOnDay(ev, ymd) {
  const s = ymdOf(ev.start);
  const e = ymdOf(new Date(new Date(ev.end).getTime() - 1));
  return s <= ymd && ymd <= e;
}
