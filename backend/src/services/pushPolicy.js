/**
 * Phase 10: pure push-notification rules — no database, no network.
 * Kept separate so targeting, preferences, payload content and subscription checks can be
 * unit-tested exhaustively (tests/pushPolicy.test.js).
 */
import crypto from 'node:crypto';
import { ANNOUNCEMENT_CATEGORIES, LOCKED_PUSH_TOPICS, PUSH_TOPICS, STUDENT_ROLES } from '../config/constants.js';

// ------------------------------------------------------------------ topics

const CATEGORY_TOPIC = Object.freeze({
  examination: 'examination',
  holidays: 'holidays',
  placements: 'placements',
  college_events: 'college_events',
  department_notices: 'department_notices',
  general: 'general',
  emergency: 'emergency',
});

const TYPE_TOPIC = Object.freeze({
  emergency_alert: 'emergency',
  announcement_submitted: 'approvals',
  announcement_approved: 'approvals',
  announcement_rejected: 'approvals',
  announcement_ready_to_publish: 'approvals',
  announcement_published: 'approvals',
  emergency_pending: 'approvals',
  emergency_approved: 'approvals',
  emergency_rejected: 'approvals',
  publish_failed: 'led_operations',
  screen_offline: 'led_operations',
  screen_online: 'led_operations',
  led_delivery_failed: 'led_operations',
  schedule_activated: 'led_operations',
  schedule_failed: 'led_operations',
  emergency_published: 'led_operations',
  emergency_cancelled: 'led_operations',
  emergency_failed: 'led_operations',
  erp_sync_failed: 'important',
  erp_drafts_created: 'important',
  system: 'important',
});

/** Which preference switch governs this notification. */
export function topicForNotification({ type, category } = {}) {
  if (type === 'announcement_new') return CATEGORY_TOPIC[category] || 'general';
  return TYPE_TOPIC[type] || 'important';
}

export function priorityForAnnouncement(ann) {
  if (ann?.isEmergency || ann?.category === 'emergency' || ann?.priority === 'emergency') return 'emergency';
  return ann?.priority === 'high' ? 'high' : 'normal';
}

// ------------------------------------------------------------------ preferences

export function defaultPreferences() {
  return {
    pushEnabled: true,
    topics: Object.fromEntries(PUSH_TOPICS.map((t) => [t, true])),
    quietHours: { enabled: false, start: '22:00', end: '07:00' },
    updatedAt: null,
  };
}

/** Stored (possibly partial or old) preferences → complete object. Locked topics are always on. */
export function normalisePreferences(stored) {
  const d = defaultPreferences();
  const s = stored && typeof stored.toObject === 'function' ? stored.toObject() : stored || {};
  const topics = { ...d.topics };
  for (const t of PUSH_TOPICS) if (typeof s.topics?.[t] === 'boolean') topics[t] = s.topics[t];
  for (const t of LOCKED_PUSH_TOPICS) topics[t] = true;
  const qh = s.quietHours || {};
  return {
    pushEnabled: typeof s.pushEnabled === 'boolean' ? s.pushEnabled : d.pushEnabled,
    topics,
    quietHours: {
      enabled: Boolean(qh.enabled),
      start: isHHMM(qh.start) ? qh.start : d.quietHours.start,
      end: isHHMM(qh.end) ? qh.end : d.quietHours.end,
    },
    updatedAt: s.updatedAt || null,
  };
}

const isHHMM = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

/**
 * Apply a validated update. Returns { preferences } or { error: { code, field, message } }.
 * Locked topics (emergency) cannot be switched off.
 */
export function mergePreferences(current, patch = {}) {
  const base = normalisePreferences(current);
  for (const t of LOCKED_PUSH_TOPICS) {
    if (patch.topics && patch.topics[t] === false) {
      return { error: { code: 'TOPIC_LOCKED', field: `topics.${t}`, message: 'Emergency alerts cannot be switched off' } };
    }
  }
  const next = {
    pushEnabled: typeof patch.pushEnabled === 'boolean' ? patch.pushEnabled : base.pushEnabled,
    topics: { ...base.topics, ...(patch.topics || {}) },
    quietHours: { ...base.quietHours, ...(patch.quietHours || {}) },
  };
  if (next.quietHours.enabled && next.quietHours.start === next.quietHours.end) {
    return { error: { code: 'VALIDATION_ERROR', field: 'quietHours.end', message: 'Quiet hours must start and end at different times' } };
  }
  return { preferences: normalisePreferences(next) };
}

/** Wall-clock HH:mm of `now` in the college timezone. */
export function clockIn(timeZone, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const h = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const m = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${h}:${m}`;
}

/** True when `now` falls inside quiet hours (which may cross midnight). */
export function inQuietHours(quietHours, now, timeZone) {
  if (!quietHours?.enabled) return false;
  const t = clockIn(timeZone, now);
  const { start, end } = quietHours;
  return start < end ? t >= start && t < end : t >= start || t < end;
}

/**
 * Should this notification be pushed to this user's devices?
 * Emergencies ignore the master switch, topic switches and quiet hours (users cannot opt out),
 * but still need a registered device and a working provider.
 */
export function pushDecision({ preferences, topic, priority, now = new Date(), timeZone = 'Asia/Kolkata', providerEnabled = true }) {
  if (!providerEnabled) return { send: false, status: 'disabled', reason: 'Push notifications are not configured on the server' };
  const prefs = normalisePreferences(preferences);
  const emergency = topic === 'emergency' || priority === 'emergency';
  if (emergency) return { send: true, status: 'pending' };
  if (!prefs.pushEnabled) return { send: false, status: 'disabled', reason: 'The user switched push notifications off' };
  if (topic && prefs.topics[topic] === false) return { send: false, status: 'skipped_preference', reason: `Topic "${topic}" is switched off` };
  if (inQuietHours(prefs.quietHours, now, timeZone)) return { send: false, status: 'skipped_quiet_hours', reason: 'Quiet hours' };
  return { send: true, status: 'pending' };
}

// ------------------------------------------------------------------ targeting

/**
 * MongoDB filter of users who should get a "new announcement" notification.
 *  audience "students" → student accounts only; "staff" → everyone except students; "all" → everyone.
 *  targetDepartments (non-empty) → only users of those departments.
 * The author is excluded (they already get "announcement published").
 */
export function recipientFilterForAnnouncement(ann) {
  const and = [{ isActive: true }];
  if (ann.audience === 'students') and.push({ role: { $in: [...STUDENT_ROLES] } });
  else if (ann.audience === 'staff') and.push({ role: { $nin: [...STUDENT_ROLES] } });
  const depts = (ann.targetDepartments || []).map((d) => d?._id ?? d).filter(Boolean);
  if (depts.length) and.push({ department: { $in: depts } });
  if (ann.createdBy) and.push({ _id: { $ne: ann.createdBy?._id ?? ann.createdBy } });
  return and.length === 1 ? and[0] : { $and: and };
}

/** Same rule on one user document (used by tests and as a guard). */
export function announcementTargetsUser(ann, user) {
  if (!user?.isActive && user?.isActive !== undefined) return false;
  const student = STUDENT_ROLES.includes(user.role);
  if (ann.audience === 'students' && !student) return false;
  if (ann.audience === 'staff' && student) return false;
  const depts = (ann.targetDepartments || []).map((d) => String(d?._id ?? d));
  if (depts.length && !(user.department && depts.includes(String(user.department?._id ?? user.department)))) return false;
  return String(ann.createdBy?._id ?? ann.createdBy) !== String(user._id ?? user.id);
}

/**
 * Mobile feed "for me": published announcements whose audience and department match the user.
 * (Visibility — what the user MAY see — is still decided by announcementPolicy.visibilityFilter.)
 */
export function feedForMeFilter(user) {
  const student = STUDENT_ROLES.includes(user.role);
  const audience = student ? ['all', 'students'] : ['all', 'staff', 'students'];
  const dept = user.department?._id ?? user.department;
  const deptClause = dept
    ? { $or: [{ targetDepartments: { $size: 0 } }, { targetDepartments: dept }] }
    : { targetDepartments: { $size: 0 } };
  return { $and: [{ audience: { $in: audience } }, deptClause] };
}

// ------------------------------------------------------------------ payload

const GENERIC_TITLES = {
  en: {
    approvals: 'Approval update',
    led_operations: 'LED operations update',
    important: 'Campus update',
    announcement_approved: 'Your announcement was approved',
    announcement_rejected: 'Your announcement needs changes',
    announcement_submitted: 'An announcement is waiting for review',
    announcement_ready_to_publish: 'An announcement is ready to publish',
    announcement_published: 'Your announcement was published',
    emergency_pending: 'An emergency alert is waiting for authorisation',
  },
  te: {
    approvals: 'ఆమోద సమాచారం',
    led_operations: 'LED కార్యకలాపాల సమాచారం',
    important: 'క్యాంపస్ సమాచారం',
    announcement_approved: 'మీ ప్రకటన ఆమోదించబడింది',
    announcement_rejected: 'మీ ప్రకటనలో మార్పులు అవసరం',
    announcement_submitted: 'ఒక ప్రకటన సమీక్ష కోసం వేచి ఉంది',
    announcement_ready_to_publish: 'ఒక ప్రకటన ప్రచురణకు సిద్ధంగా ఉంది',
    announcement_published: 'మీ ప్రకటన ప్రచురించబడింది',
    emergency_pending: 'అత్యవసర హెచ్చరిక అనుమతి కోసం వేచి ఉంది',
  },
};
const OPEN_APP = { en: 'Open CampusConnect to see the details.', te: 'వివరాల కోసం CampusConnect తెరవండి.' };
const PUBLIC_TYPES = new Set(['announcement_new', 'emergency_alert']);
const clip = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

/** In-app path the notification opens. Only relative app paths are allowed (no open redirects). */
export function safeAppPath(link) {
  const l = String(link || '');
  return /^\/(?!\/)[A-Za-z0-9/_\-?=&.%]*$/.test(l) ? l : '/m/notifications';
}

/**
 * The push payload. It travels through third-party push services, so it carries NO confidential
 * data: only already-public announcement / emergency text (it is shown on campus screens), and for
 * workflow notifications a generic title with no announcement text, names, reasons or comments.
 * The device opens the app, which loads the details over the authenticated API.
 */
export function buildPushPayload(notification, { language = 'en', ttlSeconds = 86400, now = new Date(), localized = null } = {}) {
  const lang = language === 'te' ? 'te' : 'en';
  const topic = notification.topic || topicForNotification(notification);
  const isPublic = PUBLIC_TYPES.has(notification.type);
  const emergency = notification.priority === 'emergency' || topic === 'emergency';
  let title;
  let body;
  if (isPublic) {
    title = clip((lang === 'te' && localized?.title) || notification.title, 80);
    body = clip((lang === 'te' && localized?.message) || notification.message, 140);
  } else {
    title = GENERIC_TITLES[lang][notification.type] || GENERIC_TITLES[lang][topic] || GENERIC_TITLES[lang].important;
    body = OPEN_APP[lang];
  }
  const id = String(notification._id);
  return {
    v: 1,
    id,
    type: notification.type,
    topic,
    emergency,
    title,
    body,
    url: `/m/n/${id}?to=${encodeURIComponent(safeAppPath(notification.link))}`,
    tag: emergency ? `emergency-${notification.entityId || id}` : `n-${notification.dedupeKey ? hashShort(notification.dedupeKey) : id}`,
    sentAt: now.toISOString(),
    // The service worker refuses to show it as live after this time (stale emergency protection).
    expiresAt: new Date(now.getTime() + ttlSeconds * 1000).toISOString(),
  };
}

const hashShort = (s) => crypto.createHash('sha256').update(String(s)).digest('base64url').slice(0, 16);

// ------------------------------------------------------------------ subscriptions

export function endpointHash(endpoint) {
  return crypto.createHash('sha256').update(String(endpoint)).digest('hex');
}

function hostAllowed(host, allowed) {
  return allowed.some((a) => (a.startsWith('*.') ? host.endsWith(a.slice(1)) && host.length > a.length - 1 : host === a));
}

const b64urlBytes = (s) => {
  if (typeof s !== 'string' || !/^[A-Za-z0-9_-]+=*$/.test(s)) return -1;
  return Buffer.from(s, 'base64url').length;
};

/**
 * Check a browser PushSubscription before storing it.
 *  - endpoint must be https and on an allowed push service (stops the server being used to call
 *    arbitrary hosts); http://localhost only when explicitly allowed for tests/development
 *  - keys.p256dh must be an uncompressed P-256 public key (65 bytes), keys.auth 16 bytes
 */
export function validateSubscription(sub, { allowedHosts = [], allowInsecure = false } = {}) {
  const fail = (field, message) => ({ ok: false, error: { code: 'INVALID_SUBSCRIPTION', field, message } });
  if (!sub || typeof sub !== 'object') return fail('subscription', 'Subscription is required');
  const { endpoint, keys } = sub;
  if (typeof endpoint !== 'string' || endpoint.length > 1024) return fail('subscription.endpoint', 'Invalid endpoint');
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    return fail('subscription.endpoint', 'Invalid endpoint');
  }
  const host = url.hostname.toLowerCase();
  const local = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(host);
  if (url.username || url.password) return fail('subscription.endpoint', 'Invalid endpoint');
  if (url.protocol === 'https:') {
    if (!hostAllowed(host, allowedHosts) && !(allowInsecure && local)) {
      return fail('subscription.endpoint', `Push service "${host}" is not allowed`);
    }
  } else if (!(url.protocol === 'http:' && allowInsecure && local)) {
    return fail('subscription.endpoint', 'The push endpoint must use https');
  }
  const p256 = keys?.p256dh;
  if (b64urlBytes(p256) !== 65 || Buffer.from(p256, 'base64url')[0] !== 0x04) return fail('subscription.keys.p256dh', 'Invalid p256dh key');
  if (b64urlBytes(keys?.auth) !== 16) return fail('subscription.keys.auth', 'Invalid auth secret');
  return { ok: true, endpoint, host, keys: { p256dh: p256, auth: keys.auth } };
}

/** Coarse platform from the User-Agent (never stored in full). */
export function platformFromUserAgent(ua = '') {
  const s = String(ua);
  if (/Android/i.test(s)) return 'android';
  if (/iPhone|iPad|iPod/i.test(s)) return 'ios';
  if (/Windows|Macintosh|Linux|CrOS/i.test(s)) return 'desktop';
  return 'other';
}

export function deviceLabelFromUserAgent(ua = '') {
  const s = String(ua);
  const browser = /EdgA?\//.test(s) ? 'Edge' : /SamsungBrowser/.test(s) ? 'Samsung Internet' : /Firefox|FxiOS/.test(s) ? 'Firefox' : /Chrome|CriOS/.test(s) ? 'Chrome' : /Safari/.test(s) ? 'Safari' : 'Browser';
  const os = /Android/.test(s) ? 'Android' : /iPhone|iPad/.test(s) ? 'iOS' : /Windows/.test(s) ? 'Windows' : /Macintosh/.test(s) ? 'macOS' : /Linux|CrOS/.test(s) ? 'Linux' : 'device';
  return `${browser} on ${os}`;
}

export const ALL_CATEGORIES_HAVE_TOPICS = ANNOUNCEMENT_CATEGORIES.every((c) => CATEGORY_TOPIC[c]);
