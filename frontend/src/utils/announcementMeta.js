// Labels and colours for announcement enums. Values mirror backend/src/config/constants.js.

export const CATEGORIES = [
  { value: 'examination', label: 'Examination' },
  { value: 'holidays', label: 'Holiday' },
  { value: 'college_events', label: 'College Events' },
  { value: 'placements', label: 'Placement' },
  { value: 'department_notices', label: 'Department Notice' },
  { value: 'general', label: 'General' },
  { value: 'emergency', label: 'Emergency' },
];

export const PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
];

export const STATUSES = [
  { value: 'draft', label: 'Draft', cls: 'bg-slate-100 text-slate-700 ring-slate-200' },
  { value: 'pending', label: 'Pending', cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
  { value: 'approved', label: 'Approved', cls: 'bg-sky-50 text-sky-800 ring-sky-200' },
  { value: 'rejected', label: 'Rejected', cls: 'bg-red-50 text-red-700 ring-red-200' },
  { value: 'scheduled', label: 'Scheduled', cls: 'bg-violet-50 text-violet-800 ring-violet-200' },
  { value: 'published', label: 'Published', cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200' },
  { value: 'expired', label: 'Expired', cls: 'bg-zinc-100 text-zinc-500 ring-zinc-200' },
];

export const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'start_asc', label: 'Start date (soonest)' },
  { value: 'start_desc', label: 'Start date (latest)' },
  { value: 'updated', label: 'Recently updated' },
  { value: 'title', label: 'Title A–Z' },
];

export const categoryLabel = (v) => CATEGORIES.find((c) => c.value === v)?.label || v;
export const statusMeta = (v) => STATUSES.find((s) => s.value === v) || { value: v, label: v, cls: STATUSES[0].cls };
export const priorityLabel = (v) => (v === 'emergency' ? 'Emergency' : PRIORITIES.find((p) => p.value === v)?.label || v);

export const HISTORY_LABELS = {
  'announcement.create': 'Created draft',
  'announcement.update': 'Edited',
  'announcement.delete': 'Deleted',
  'announcement.submit': 'Submitted for approval',
  'announcement.expire': 'Expired automatically',
  submitted: 'Submitted (workflow)',
  resubmitted: 'Resubmitted (workflow)',
  approved: 'Approved',
  rejected: 'Rejected',
  emergency_authorized: 'Emergency authorised',
  'announcement.approve': 'Approved',
  'announcement.reject': 'Rejected',
  'announcement.emergency_authorize': 'Emergency authorised',
};

export const APPROVAL_ACTIONS = [
  { value: 'approved', label: 'Approved', cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200' },
  { value: 'emergency_authorized', label: 'Emergency authorised', cls: 'bg-red-50 text-red-700 ring-red-200' },
  { value: 'rejected', label: 'Rejected', cls: 'bg-red-50 text-red-700 ring-red-200' },
  { value: 'submitted', label: 'Submitted', cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
  { value: 'resubmitted', label: 'Resubmitted', cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
];
export const approvalActionMeta = (v) => APPROVAL_ACTIONS.find((a) => a.value === v) || { value: v, label: v, cls: 'bg-slate-100 text-slate-600 ring-slate-200' };
