import { notificationsApi } from '../api/endpoints.js';
import { pushSupport, urlBase64ToUint8Array } from './mobileMeta.js';

/**
 * Phase 10: browser side of push notifications.
 * The subscription is created by the browser's push service (FCM on Android Chrome) and sent to
 * our server, which stores it encrypted. Nothing secret is kept here: only the last registered
 * endpoint URL, so a browser-side token refresh can be detected and the old one retired.
 */
const LAST_ENDPOINT = 'cc.m.push.endpoint';
const SYNCED = 'cc.m.push.synced';

const ls = {
  get: (k) => {
    try {
      return window.localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      if (v == null) window.localStorage.removeItem(k);
      else window.localStorage.setItem(k, v);
    } catch {
      // storage unavailable
    }
  },
};

async function registration(timeoutMs = 4000) {
  if (!('serviceWorker' in navigator)) return null;
  return Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), timeoutMs))]);
}

export async function currentSubscription() {
  const reg = await registration();
  return reg ? reg.pushManager.getSubscription() : null;
}

/** 'unsupported' | 'blocked' | 'off' | 'on' (on = this browser is subscribed and registered). */
export async function pushStatus() {
  const s = pushSupport();
  if (s !== 'supported') return s;
  const sub = await currentSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

/** Ask permission (must follow a tap), subscribe and register this device with the server. */
export async function enablePush({ vapidPublicKey, language = 'en' }) {
  if (pushSupport() === 'unsupported') throw Object.assign(new Error('unsupported'), { code: 'PUSH_UNSUPPORTED' });
  if (!vapidPublicKey) throw Object.assign(new Error('not configured'), { code: 'PUSH_NOT_CONFIGURED' });
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw Object.assign(new Error('blocked'), { code: permission === 'denied' ? 'PUSH_BLOCKED' : 'PUSH_DISMISSED' });
  const reg = await registration(10000);
  if (!reg) throw Object.assign(new Error('no service worker'), { code: 'PUSH_UNSUPPORTED' });
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub, vapidPublicKey)) {
    // The server's VAPID key changed: the old subscription can no longer be used.
    await sub.unsubscribe().catch(() => {});
    sub = null;
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) });
  const previous = ls.get(LAST_ENDPOINT);
  const { data } = await notificationsApi.registerDevice({
    subscription: sub.toJSON(),
    language,
    ...(previous && previous !== sub.endpoint ? { previousEndpoint: previous } : {}),
  });
  ls.set(LAST_ENDPOINT, sub.endpoint);
  return data.device;
}

function sameKey(sub, vapidPublicKey) {
  try {
    const have = new Uint8Array(sub.options.applicationServerKey);
    const want = urlBase64ToUint8Array(vapidPublicKey);
    return have.length === want.length && have.every((b, i) => b === want[i]);
  } catch {
    return true; // cannot tell: keep it
  }
}

/** Stop pushes to this phone: remove it from the server and unsubscribe the browser. */
export async function disablePush() {
  const sub = await currentSubscription().catch(() => null);
  const endpoint = sub?.endpoint || ls.get(LAST_ENDPOINT);
  if (endpoint) {
    try {
      await notificationsApi.unregisterDevice({ endpoint });
    } catch (err) {
      if (err?.status !== 404) throw err; // already gone on the server is fine
    }
  }
  await sub?.unsubscribe().catch(() => {});
  ls.set(LAST_ENDPOINT, null);
  ls.set(SYNCED, null);
}

/**
 * On app start (signed in): if this phone is subscribed, make sure the server has the CURRENT
 * subscription for the CURRENT user (token refresh, re-login, language). Once per browser session.
 */
export async function resyncPush({ language = 'en', userId } = {}) {
  if (pushSupport() !== 'supported' || Notification.permission !== 'granted') return null;
  const marker = `${userId}|${language}`;
  try {
    if (window.sessionStorage.getItem(SYNCED) === marker) return null;
  } catch {
    // ignore
  }
  const sub = await currentSubscription();
  if (!sub) return null;
  const previous = ls.get(LAST_ENDPOINT);
  const { data } = await notificationsApi.registerDevice({
    subscription: sub.toJSON(),
    language,
    ...(previous && previous !== sub.endpoint ? { previousEndpoint: previous } : {}),
  });
  ls.set(LAST_ENDPOINT, sub.endpoint);
  try {
    window.sessionStorage.setItem(SYNCED, marker);
  } catch {
    // ignore
  }
  return data.device;
}

/** Called by sign-out: best effort, never blocks signing out for more than a few seconds. */
export async function unregisterOnLogout() {
  if (!('serviceWorker' in navigator)) return;
  await Promise.race([disablePush().catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
}
