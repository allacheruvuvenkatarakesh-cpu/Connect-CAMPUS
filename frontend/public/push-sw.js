/* Phase 10 — push notification handlers, imported into the generated service worker
 * (vite.config.js → workbox.importScripts). Plain script: service workers cannot use the app bundle.
 *
 * The push payload never contains confidential data (see backend services/pushPolicy.js).
 * An emergency push that arrives after its expiry is NOT shown as an emergency: the user is only
 * told to open the app, which checks live status with the server.
 */

self.addEventListener('push', (event) => {
  let p = {};
  try {
    p = event.data ? event.data.json() : {};
  } catch {
    p = { title: 'CampusConnect', body: event.data ? event.data.text() : '' };
  }
  const expired = p.expiresAt && Date.parse(p.expiresAt) < Date.now();
  const emergency = Boolean(p.emergency) && !expired;
  const title = expired ? 'CampusConnect' : emergency ? `⚠ ${p.title || 'Emergency alert'}` : p.title || 'CampusConnect';
  const body = expired ? 'You have an earlier notification. Open the app to see what is current.' : p.body || '';
  const options = {
    body,
    icon: '/pwa-192.png',
    badge: '/pwa-192.png',
    tag: expired ? 'cc-expired' : p.tag || p.id,
    renotify: emergency,
    requireInteraction: emergency, // stays until the user acts
    vibrate: emergency ? [300, 120, 300, 120, 600] : undefined,
    timestamp: p.sentAt ? Date.parse(p.sentAt) : Date.now(),
    data: { url: p.url || '/m/notifications', id: p.id, emergency },
  };
  event.waitUntil(
    (async () => {
      await self.registration.showNotification(title, options);
      // Let open app windows refresh their badge counts.
      const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of clientsList) c.postMessage({ type: 'cc:push', id: p.id, emergency });
    })(),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/m', self.location.origin);
  if (target.origin !== self.location.origin) return; // only ever open our own pages
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of all) {
        if (new URL(c.url).origin === self.location.origin && 'focus' in c) {
          await c.focus();
          if ('navigate' in c) return c.navigate(target.href);
          return undefined;
        }
      }
      return self.clients.openWindow(target.href);
    })(),
  );
});

// The browser replaced the subscription (token refresh). Re-subscribe with the same key; the app
// notices the new endpoint on its next start and re-registers it with the server
// (sending the old endpoint as previousEndpoint so the stale one is removed).
self.addEventListener('pushsubscriptionchange', (event) => {
  const key = event.oldSubscription && event.oldSubscription.options && event.oldSubscription.options.applicationServerKey;
  if (!key) return;
  event.waitUntil(self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }).catch(() => undefined));
});
