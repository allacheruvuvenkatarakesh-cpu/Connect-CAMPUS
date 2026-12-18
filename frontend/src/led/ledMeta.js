/**
 * Phase 9 — LED operations labels and pure helpers (unit-tested with `npm test`).
 * Mirrors backend constants (HARDWARE_* in backend/src/config/constants.js).
 */

export const HW_GROUPS = [
  { title: 'Controller identity', fields: ['manufacturer', 'model', 'controllerId', 'firmwareVersion'] },
  { title: 'Network connection', fields: ['networkType', 'ipAddress', 'port'] },
  { title: 'Integration method', fields: ['integrationMethod', 'protocol', 'sdkOrApiName', 'documentationUrl'] },
  { title: 'LED display', fields: ['resolutionWidth', 'resolutionHeight', 'colorMode'] },
  { title: 'Managing app', fields: ['managingApp', 'managingAppVersion'] },
];

export const HW_HINTS = {
  manufacturer: 'From the label on the controller card or the supplier. The phone app’s publisher is only a hint.',
  model: 'Printed on the controller card label (e.g. a code like “HD-…”). Ask the vendor or electrician to read it — do not open the cabinet.',
  controllerId: 'The device ID / serial the app shows when it finds the board.',
  firmwareVersion: 'Shown in the app’s device or hardware information, if available.',
  networkType: 'Does the phone join the board’s own Wi-Fi hotspot, the campus Wi-Fi, or a cable?',
  ipAddress: 'Only from the app or the network administrator. Do not scan the network.',
  port: 'Only if the vendor documentation states one.',
  integrationMethod: 'A phone app working does NOT mean other software may talk to the board. Only a vendor SDK / API document counts.',
  protocol: 'As named in the vendor documentation.',
  sdkOrApiName: 'Name and version of the vendor SDK or API document.',
  documentationUrl: 'Link to the vendor document (or where the PDF is kept).',
  resolutionWidth: 'Screen width in LED pixels, from the app’s screen parameters.',
  resolutionHeight: 'Screen height in LED pixels.',
  colorMode: 'Single colour, dual colour or full colour.',
  managingApp: 'The app currently used to send messages (e.g. LedArt Lite).',
  managingAppVersion: 'App version from its About/Settings page.',
};

export const ENUM_LABELS = {
  networkType: {
    unknown: 'Unknown',
    controller_wifi_hotspot: 'Board’s own Wi-Fi hotspot',
    campus_wifi: 'Campus Wi-Fi',
    lan_cable: 'LAN cable',
    usb_only: 'USB only',
    serial_rs232_rs485: 'Serial (RS232/RS485)',
    cellular_4g: 'Cellular (4G)',
    other: 'Other',
  },
  colorMode: { unknown: 'Unknown', single_color: 'Single colour', dual_color: 'Dual colour', full_color: 'Full colour' },
  integrationMethod: {
    unknown: 'Unknown',
    documented_network_api: 'Documented network API',
    documented_sdk: 'Documented vendor SDK',
    vendor_cloud_api: 'Documented vendor cloud API',
    usb_file_only: 'USB / file copy only',
    mobile_app_only: 'Mobile app only (no documented interface)',
    none_available: 'No interface available',
  },
};

export const STATUS_LABELS = { unknown: 'Unknown', reported: 'Reported', verified: 'Verified' };
export const SOURCE_LABELS = {
  '': '— Source —',
  controller_label: 'Controller label',
  ledart_lite_app: 'LedArt Lite app',
  vendor_documentation: 'Vendor documentation',
  supplier: 'Supplier / installer',
  it_department: 'IT department',
  manual_entry: 'Manual entry',
  other: 'Other',
};

export const READINESS = {
  not_started: { label: 'Not started', cls: 'bg-slate-100 text-slate-600 ring-slate-200' },
  partially_identified: { label: 'Partially identified', cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
  identified_no_documented_method: { label: 'Identified — no documented interface', cls: 'bg-red-50 text-red-700 ring-red-200' },
  ready_for_adapter: { label: 'Ready for adapter development', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
};

export const JOB_STATE = {
  queued: { label: 'Queued', cls: 'bg-slate-100 text-slate-700 ring-slate-200' },
  gateway_received: { label: 'Gateway received', cls: 'bg-sky-50 text-sky-700 ring-sky-200' },
  accepted_by_controller: { label: 'Controller accepted', cls: 'bg-indigo-50 text-indigo-700 ring-indigo-200' },
  display_confirmed: { label: 'Display confirmed', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  failed: { label: 'Failed', cls: 'bg-red-50 text-red-700 ring-red-200' },
  unknown: { label: 'Unknown', cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
};

/** Badge text for a job: always says "simulated" for simulated deliveries. */
export function jobBadge(job) {
  const base = JOB_STATE[job?.state]?.label || job?.state || '';
  return job?.isSimulated ? `${base} (simulated)` : base;
}

/** Profile from the API → editable form rows. */
export function profileToForm(profile) {
  const fields = {};
  for (const g of HW_GROUPS) for (const f of g.fields) {
    const x = profile?.fields?.[f] || {};
    fields[f] = { value: x.value || '', status: x.value ? x.status || 'reported' : 'unknown', source: x.source || '', note: x.note || '' };
  }
  return { fields, checklist: { controllerLabelRecorded: false, appScreensRecorded: false, vendorContacted: false, documentationReceived: false, networkAdminConsulted: false, ...(profile?.checklist || {}) }, notes: profile?.notes || '' };
}

/** Form → API body, with client-side checks (the server re-checks). Returns { body, errors }. */
export function formToBody(form) {
  const errors = {};
  const fields = {};
  for (const [f, x] of Object.entries(form.fields)) {
    const value = String(x.value ?? '').trim();
    const status = value ? x.status : 'unknown';
    if (value && status === 'unknown') errors[f] = 'Choose Reported or Verified, or clear the value';
    if (status === 'verified' && !x.source) errors[f] = 'Say where the verified value comes from';
    if (f === 'ipAddress' && value && !/^(\d{1,3}\.){3}\d{1,3}$|^[0-9a-f:]+$/i.test(value)) errors[f] = 'Not an IP address';
    if (f === 'port' && value && !(/^\d+$/.test(value) && +value >= 1 && +value <= 65535)) errors[f] = 'Port 1–65535';
    if ((f === 'resolutionWidth' || f === 'resolutionHeight') && value && !(/^\d+$/.test(value) && +value >= 8 && +value <= 16384)) errors[f] = '8–16384 pixels';
    if (f === 'documentationUrl' && value && !/^https?:\/\/\S+$/i.test(value)) errors[f] = 'Use an http(s) link';
    fields[f] = { value, status, source: value ? x.source : '', note: String(x.note || '').trim() };
  }
  return { body: { fields, checklist: form.checklist, notes: form.notes }, errors };
}

/** A unique id for one "send" click, so double clicks never create two jobs. */
export function newRequestId(random = () => Math.random()) {
  return `ui-${Date.now().toString(36)}-${Math.floor(random() * 1e9).toString(36)}`.slice(0, 64).padEnd(8, '0');
}

export function lastCommunication(gw) {
  const times = [gw?.lastHeartbeatAt, gw?.agent?.reportedAt, gw?.lastTest?.at].filter(Boolean).map((t) => new Date(t).getTime());
  return times.length ? new Date(Math.max(...times)).toISOString() : null;
}
