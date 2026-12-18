/**
 * Phase 10: pure display rules for the mobile app (unit-tested in mobileMeta.test.js).
 */

export const CATEGORIES = ['examination', 'holidays', 'placements', 'college_events', 'department_notices', 'general', 'emergency'];

export const CATEGORY_STYLE = {
  examination: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300',
  holidays: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  placements: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  college_events: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  department_notices: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
  general: 'bg-slate-100 text-slate-700 dark:bg-slate-700/60 dark:text-slate-200',
  emergency: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300',
};

export const STATUS_STYLE = {
  draft: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
  pending: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
  approved: 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300',
  scheduled: 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300',
  published: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300',
  rejected: 'bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-300',
  expired: 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400',
};

export const isEmergencyItem = (item) => Boolean(item && (item.isEmergency || item.category === 'emergency' || item.priority === 'emergency'));

/** How long a live check counts as "live" (dashboard polls more often than this). */
export const LIVE_WINDOW_MS = 2 * 60 * 1000;

/**
 * Whether emergency information may be shown as LIVE.
 *  'live'    — fetched from the server just now while online
 *  'unknown' — offline, failed or too old: the app must say it cannot check, never show old alerts
 */
export function emergencyMode({ online, fromNetwork, servedAt, now = Date.now() }) {
  if (!online || !fromNetwork || !servedAt) return 'unknown';
  return now - new Date(servedAt).getTime() <= LIVE_WINDOW_MS ? 'live' : 'unknown';
}

/**
 * How to present one announcement card/detail.
 *  'emergency'        — live emergency style (red), only for data fetched from the server
 *  'emergency_cached' — a saved copy of an emergency notice: muted, with a "not live" warning
 *  'normal'
 */
export function itemMode(item, { fromCache = false } = {}) {
  if (!isEmergencyItem(item)) return 'normal';
  return fromCache ? 'emergency_cached' : 'emergency';
}

/** Title/summary in the chosen language when the author provided a Telugu version. */
export function localized(item, lang) {
  if (lang === 'te' && item?.te?.title) {
    return { title: item.te.title, summary: item.te.summary ?? item.te.text ?? item.summary, isTranslated: true };
  }
  return { title: item?.title ?? '', summary: item?.summary ?? '', isTranslated: false };
}

/** Bottom navigation for the user's role (max five tabs). */
export function bottomTabs(can) {
  const tabs = [{ key: 'home', to: '/m', label: 'navHome', icon: 'Home' }, { key: 'feed', to: '/m/feed', label: 'navFeed', icon: 'Newspaper' }];
  if (can('announcements:approve')) tabs.push({ key: 'approvals', to: '/m/approvals', label: 'navApprovals', icon: 'CheckCircle2' });
  else if (can('screens:monitor')) tabs.push({ key: 'led', to: '/m/led', label: 'navLed', icon: 'MonitorSmartphone' });
  else if (can('announcements:create')) tabs.push({ key: 'manage', to: '/m/manage', label: 'navManage', icon: 'PenSquare' });
  else tabs.push({ key: 'saved', to: '/m/saved', label: 'navSaved', icon: 'Bookmark' });
  tabs.push({ key: 'alerts', to: '/m/notifications', label: 'navAlerts', icon: 'Bell' });
  tabs.push({ key: 'me', to: '/m/settings', label: 'navMe', icon: 'UserRound' });
  return tabs;
}

/** Turn a notification's in-app link into the matching mobile screen. */
export function mobileLinkFor(link) {
  const l = String(link || '');
  if (!/^\/(?!\/)/.test(l)) return '/m/notifications';
  if (l.startsWith('/m')) return l;
  let m = /^\/announcements\/([a-f0-9]{24})/i.exec(l);
  if (m) return `/m/announcements/${m[1]}`;
  m = /^\/approvals\/([a-f0-9]{24})/i.exec(l);
  if (m) return `/m/approvals?focus=${m[1]}`;
  if (l.startsWith('/led')) return '/m/led';
  if (l.startsWith('/emergency/')) return l; // full emergency page (responsive)
  return l;
}

export function initials(name = '') {
  return (
    String(name)
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || '?'
  );
}

/** Push support in this browser (Android Chrome: yes; iOS: only when installed to the Home Screen). */
export function pushSupport(win = typeof window !== 'undefined' ? window : undefined) {
  if (!win) return 'unsupported';
  const nav = win.navigator;
  if (!('serviceWorker' in nav) || !('PushManager' in win) || !('Notification' in win)) return 'unsupported';
  if (!win.isSecureContext) return 'unsupported';
  return win.Notification.permission === 'denied' ? 'blocked' : 'supported';
}

/** VAPID public key (base64url) → Uint8Array for PushManager.subscribe. */
export function urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b64); // browsers and Node 16+ both provide atob
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}
