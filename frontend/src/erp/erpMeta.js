/**
 * Phase 8 — ERP labels and pure helpers for the ERP pages (unit-tested with `npm test`).
 * Field lists mirror backend/src/services/erp/erpPolicy.js (ERP_SCHEMAS).
 */

export const ERP_TYPES = [
  { value: 'exam', label: 'Examination schedules', short: 'Exams' },
  { value: 'calendar', label: 'Academic calendar', short: 'Calendar' },
  { value: 'holiday', label: 'Holidays', short: 'Holidays' },
  { value: 'placement', label: 'Placement announcements', short: 'Placements' },
  { value: 'department', label: 'Departments', short: 'Departments' },
  { value: 'event', label: 'College events', short: 'Events' },
  { value: 'announcement', label: 'Student / staff notices', short: 'Notices' },
];
export const TYPE_LABEL = Object.fromEntries(ERP_TYPES.map((t) => [t.value, t.label]));
export const TYPE_SHORT = Object.fromEntries(ERP_TYPES.map((t) => [t.value, t.short]));
export const ANNOUNCEABLE = ['exam', 'calendar', 'holiday', 'placement', 'event', 'announcement'];

export const ERP_FIELDS = {
  exam: ['externalId', 'subject', 'courseCode', 'examType', 'department', 'semester', 'date', 'startTime', 'endTime', 'venue'],
  calendar: ['externalId', 'title', 'startDate', 'endDate', 'category', 'description'],
  holiday: ['externalId', 'name', 'date', 'endDate', 'description'],
  placement: ['externalId', 'company', 'role', 'driveDate', 'registrationDeadline', 'eligibleDepartments', 'eligibility', 'venue', 'description'],
  department: ['externalId', 'code', 'name', 'hod'],
  event: ['externalId', 'title', 'date', 'startTime', 'endDate', 'endTime', 'venue', 'department', 'organizer', 'description'],
  announcement: ['externalId', 'title', 'body', 'audience', 'department', 'validFrom', 'validUntil'],
};
export const REQUIRED_FIELDS = {
  exam: ['externalId', 'subject', 'date'],
  calendar: ['externalId', 'title', 'startDate'],
  holiday: ['externalId', 'name', 'date'],
  placement: ['externalId', 'company'],
  department: ['externalId', 'code', 'name'],
  event: ['externalId', 'title', 'date'],
  announcement: ['externalId', 'title', 'body', 'audience'],
};

/** Connection states from the server → badge text and colours. */
export const CONNECTION_STATES = {
  connected: { label: 'Live · verified', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-emerald-500' },
  not_verified: { label: 'Live · not verified', cls: 'bg-amber-50 text-amber-800 ring-amber-200', dot: 'bg-amber-500' },
  error: { label: 'Error', cls: 'bg-red-50 text-red-700 ring-red-200', dot: 'bg-red-500' },
  mock: { label: 'MOCK · sample data', cls: 'bg-violet-50 text-violet-700 ring-violet-200', dot: 'bg-violet-500' },
  mock_error: { label: 'MOCK · failing', cls: 'bg-red-50 text-red-700 ring-red-200', dot: 'bg-red-500' },
  inactive: { label: 'Switched off', cls: 'bg-slate-100 text-slate-600 ring-slate-200', dot: 'bg-slate-400' },
};

export const RUN_STATUS = {
  success: { label: 'Success', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  partial: { label: 'Partial', cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
  failed: { label: 'Failed', cls: 'bg-red-50 text-red-700 ring-red-200' },
  running: { label: 'Running', cls: 'bg-sky-50 text-sky-700 ring-sky-200' },
};

export const RECORD_STATUS = {
  new: { label: 'New', cls: 'bg-sky-50 text-sky-700 ring-sky-200' },
  updated: { label: 'Updated', cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
  unchanged: { label: 'Imported', cls: 'bg-slate-100 text-slate-600 ring-slate-200' },
  invalid: { label: 'Invalid', cls: 'bg-red-50 text-red-700 ring-red-200' },
  draft_created: { label: 'Draft created', cls: 'bg-violet-50 text-violet-700 ring-violet-200' },
  ignored: { label: 'Ignored', cls: 'bg-slate-100 text-slate-500 ring-slate-200' },
  removed: { label: 'Removed in ERP', cls: 'bg-slate-100 text-slate-500 ring-slate-200' },
};

export const AUTH_TYPES = [
  { value: 'none', label: 'None (open endpoint)' },
  { value: 'api_key_header', label: 'API key in a header' },
  { value: 'bearer', label: 'Bearer token' },
  { value: 'basic', label: 'Username + password (Basic)' },
];

export const INTERVALS = [
  { value: 0, label: 'Manual only' },
  { value: 15, label: 'Every 15 minutes' },
  { value: 30, label: 'Every 30 minutes' },
  { value: 60, label: 'Every hour' },
  { value: 360, label: 'Every 6 hours' },
  { value: 1440, label: 'Once a day' },
];

/** "ourField = their.path" lines ⇄ fieldMap object. Returns { map, errors }. */
export function parseFieldMap(text, type) {
  const map = {};
  const errors = [];
  const known = ERP_FIELDS[type] || [];
  String(text || '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .forEach((l, i) => {
      const m = /^([A-Za-z]+)\s*[=:]\s*([A-Za-z0-9_.]+)$/.exec(l);
      if (!m) errors.push(`Line ${i + 1}: use "ourField = erp.field.path"`);
      else if (!known.includes(m[1])) errors.push(`Line ${i + 1}: "${m[1]}" is not a ${type} field`);
      else map[m[1]] = m[2];
    });
  return { map, errors };
}
export const fieldMapToText = (map = {}) =>
  Object.entries(map)
    .map(([k, v]) => `${k} = ${v}`)
    .join('\n');

/** Endpoint rows for the form: all 7 types, filled from saved endpoints. */
export function endpointRows(saved = []) {
  return ERP_TYPES.map((t) => {
    const e = saved.find((x) => x.type === t.value);
    return { type: t.value, enabled: Boolean(e?.enabled), path: e?.path || '', itemsPath: e?.itemsPath || '', fieldMapText: fieldMapToText(e?.fieldMap) };
  });
}

/** Form state → API body (only what the server accepts). Returns { body, errors }. */
export function toConnectionBody(f, { isNew }) {
  const errors = {};
  const body = { name: f.name.trim(), mode: f.mode, syncIntervalMinutes: Number(f.syncIntervalMinutes) || 0, autoDraftTypes: f.autoDraftTypes, translateToTelugu: f.translateToTelugu, isActive: f.isActive };
  if (f.vendor !== undefined) body.vendor = f.vendor.trim();
  if (body.name.length < 3) errors.name = 'At least 3 characters';
  if (f.mode === 'mock') {
    body.mockScenario = f.mockScenario;
    return { body, errors };
  }
  body.baseUrl = f.baseUrl.trim();
  body.testPath = f.testPath.trim();
  if (!/^https?:\/\/[^\s/?#]+(\/[^\s?#]*)?$/i.test(body.baseUrl)) errors.baseUrl = 'Enter the ERP address, e.g. https://erp.college.edu';
  if (body.testPath && !body.testPath.startsWith('/')) errors.testPath = 'Must start with /';
  const auth = { type: f.authType };
  if (f.authType === 'api_key_header') auth.headerName = f.headerName.trim() || 'X-API-Key';
  if (f.authType === 'basic') {
    auth.username = f.username.trim();
    if (!auth.username) errors.username = 'Required for Basic authentication';
  }
  if (f.authType !== 'none') {
    if (f.credentialSource === 'env') {
      auth.credentialEnv = f.credentialEnv.trim();
      if (!/^ERP_CRED_[A-Z0-9_]{1,60}$/.test(auth.credentialEnv)) errors.credentialEnv = 'Name of a server variable starting with ERP_CRED_';
    } else if (f.secret) {
      auth.secret = f.secret;
    } else if (isNew || !f.hasStoredSecret) {
      errors.secret = 'Enter the secret (it is stored encrypted and never shown again)';
    }
  }
  body.auth = auth;
  const endpoints = [];
  f.endpoints.forEach((e, i) => {
    if (!e.enabled && !e.path) return;
    if (!e.path.startsWith('/') || e.path.startsWith('//') || e.path.includes('..')) errors[`endpoints.${i}.path`] = 'Path must start with / (no full URLs or ..)';
    const { map, errors: mapErrors } = parseFieldMap(e.fieldMapText, e.type);
    if (mapErrors.length) errors[`endpoints.${i}.fieldMap`] = mapErrors.join('; ');
    endpoints.push({ type: e.type, path: e.path.trim(), enabled: e.enabled, itemsPath: e.itemsPath.trim(), fieldMap: map });
  });
  if (!endpoints.some((e) => e.enabled)) errors.endpoints = 'Enable at least one endpoint';
  body.endpoints = endpoints;
  return { body, errors };
}

/** Human summary of a sync run's counts. */
export function runSummary(run) {
  const c = run?.counts || {};
  const parts = [`${c.fetched || 0} fetched`, `${c.created || 0} new`, `${c.updated || 0} updated`];
  if (c.invalid) parts.push(`${c.invalid} invalid`);
  if (c.duplicates) parts.push(`${c.duplicates} duplicate`);
  if (c.drafts) parts.push(`${c.drafts} draft${c.drafts === 1 ? '' : 's'}`);
  return parts.join(' · ');
}

/** Title-ish label for a record, whatever its type. */
export function recordTitle(r) {
  const d = r?.data || {};
  return d.title || d.subject || d.name || d.company || r?.externalId || '(no title)';
}

/** Ordered [label, value] pairs of a record's data for display. */
export function recordFields(type, data = {}) {
  return (ERP_FIELDS[type] || Object.keys(data)).filter((k) => data[k] !== undefined && data[k] !== '').map((k) => [k, Array.isArray(data[k]) ? data[k].join(', ') : String(data[k])]);
}
