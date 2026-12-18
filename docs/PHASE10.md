# Phase 10 — Android and mobile notifications

> **Status.** The mobile app (an installable PWA at `/m`) and the push-notification system are built and tested here in headless Chrome, emulating an Android phone. **Push notifications have NOT been tested on a physical phone**: no phone was available and no real push service (Firebase Cloud Messaging) is reachable from this environment. To test, follow §6 on your Android phone. The physical LED board is still not connected (Phase 9).

## 1. Why a PWA and not React Native

The existing React app was already a PWA (installable, service worker, mobile bottom navigation), so Phase 10 extends it instead of starting a second codebase:

* **One codebase.** It uses the same API, the same login and the same permission checks, so mobile and web cannot drift apart.
* **Android install.** Chrome's menu → **Install app**. There is no Play Store review and no APK to distribute.
* **Push notifications.** Standard Web Push works in Chrome on Android, which delivers it through **Firebase Cloud Messaging**. No Firebase project, SDK or `google-services.json` is needed.
* **Updates.** Updates reach phones on their next launch (`registerType: autoUpdate`).

React Native would only be needed for features a browser cannot provide, such as background location or Bluetooth. None of the Phase 10 requirements need these.

## 2. Architecture

```
Android phone (Chrome / installed PWA, start URL /m)
  React mobile shell  ── /api/mobile/*, /api/notifications/*, existing /api/announcements, /api/approvals, /api/led …
   │  in-memory access token + httpOnly refresh cookie (same session as the web app)
   │  offline copies of loaded announcements (localStorage, per user, removed on sign-out)
  Service worker  ── app-shell precache (opens offline) + push-sw.js (shows notifications)
        ▲ push (encrypted, VAPID-signed)
        │
  Push service of the browser (Chrome on Android → Firebase Cloud Messaging)
        ▲
Backend (Express)
  notifyUsers() / broadcasts ─► Notification (notification center, always) ─► job "push.deliver"
  schedule worker (Phase 6 job queue) ─► pushService: preferences → payload (no confidential data)
     → WebPushProvider (web-push library) → push service → device
  PushDevice (subscription AES-256-GCM encrypted)   AnnouncementState (read / saved per user)
```

**When notifications are created**

* **New announcements:** when an announcement becomes PUBLISHED (published by an operator, or reaching its start time), a `push.broadcast` job notifies its audience. It runs once per announcement.
* **Emergency alerts:** when an emergency alert becomes ACTIVE, `push.emergency` notifies **every** active user. It runs once per alert and is never sent after the alert has ended.
* **Approval results and workflow:** these use the existing Phase 4–9 `notifyUsers` calls, which now also queue a push.

## 3. Roles and mobile screens

| # | Screen | Route | Who |
|---|---|---|---|
| 1 | Splash | shown while the session is restored | all |
| 2 | Sign-in | `/m/login` | — |
| 3 | Dashboard: LIVE emergencies, counts, categories, latest, role widgets | `/m` | all |
| 4 | Announcement feed: For me / All campus, search, categories, department, unread | `/m/feed` | all |
| 5 | Announcement details: Telugu/English switch, save, mark unread, share, LED delivery status | `/m/announcements/:id` | all (delivery status: owner, the department's HOD, monitors) |
| 6 | Notification center / history: all, unread, emergency, announcements, approvals | `/m/notifications` | all |
| 7 | Saved announcements | `/m/saved` | all |
| 8 | Profile and settings: profile, language, light/dark, push, topics, quiet hours, devices, sign out | `/m/settings` | all |
| 9 | Language selection (asked on first start) | `/m/language` | all |
| 10 | Staff / HOD: own announcements, approval status, submit, reasons; HOD **Department** tab (read-only review) | `/m/manage` | staff, HOD |
| 11 | Principal: approve / reject, emergency alerts awaiting authorisation (open the existing emergency page to authorise and publish), history | `/m/approvals` | principal, authorised Super Admin |
| 12 | LED operator: simulator banner, gateways, screens, failed and pending jobs, retry | `/m/led` | LED operator (and monitors) |

Creating and editing an announcement opens the existing announcement form, which is already responsive. The approval workflow is unchanged: submitting from a phone goes through the same checks.

**New roles:**

* **Student** can read published announcements meant for students or for everyone. Announcements with audience "staff" are hidden everywhere, both in lists and when opened by id.
* **HOD** has staff rights plus a **read-only** view of every announcement of their own department and its LED delivery status. **HODs cannot approve**: approval stays with the Principal.

Demo accounts (`npm run seed:demo-users`): `student@college.local`, `student.ece@college.local`, `hod@college.local`.

## 4. Push notifications

| Requirement | How |
|---|---|
| Provider | **Web Push (VAPID)** with the `web-push` library. Chrome on Android delivers it through Firebase Cloud Messaging. `PUSH_PROVIDER=log` is for development (nothing is sent); `disabled` turns pushes off (the notification center still works). |
| Secure token storage | The browser subscription (endpoint + keys) is **encrypted with AES-256-GCM** (`PUSH_ENCRYPTION_KEY`), is `select:false`, and is never returned by the API. It is identified by a SHA-256 hash. |
| Linked to users | Each device belongs to the signed-in user. A phone that another person signs in on moves to the new account. Signing out removes the device. Revoking sessions (password change, "sign out everywhere") stops pushes to old devices. |
| Multiple devices | Up to 10 active devices per user; the least recently seen is retired. |
| Token refresh / invalid tokens | Re-registration on app start updates the existing device. `pushsubscriptionchange` re-subscribes and the app sends `previousEndpoint` so the old device is removed. When the push service answers **404/410** the device is deleted. Repeated failures switch the device off. |
| Targeting | By **audience** (students / staff / all), **department** (`targetDepartments`) and **role** (approval and LED messages go to the relevant roles). Emergencies go to everyone. The author is excluded from "new announcement". |
| No duplicates | Unique job keys, plus a unique `(recipient, dedupeKey)` index on notifications. Only notifications still `pending` are sent. The notification `tag` makes phones replace rather than stack the same message. |
| Delivery results | Each notification stores `push.status` (`sent`, `partial`, `failed`, `no_devices`, `disabled`, `skipped_preference`, `skipped_quiet_hours`, `expired`) and device / accepted / failed counts. **"Accepted" means the push service accepted it, not that the user saw it.** Temporary failures on every device are retried; on the last attempt the notification is marked failed. |
| Preferences | A master switch, per-topic switches (exams, holidays, placements, events, department, general, approvals, LED operations, important) and quiet hours in the college timezone. **Emergency alerts cannot be switched off** and ignore quiet hours. The in-app history is always kept. |
| No confidential data | Payloads carry only text that is already public (published announcements and emergency alerts, which campus screens show). Workflow notifications carry a **generic** title ("Your announcement needs changes") with no draft title, reason or names. The phone opens the app, which loads details over the authenticated API. |
| Emergency behaviour | Urgency `high`. The notification stays on screen until acted on. TTL is capped at the alert's end (at most 1 h). The service worker shows an expired emergency as a neutral "open the app" message. The dashboard shows emergencies **only from a fresh server response** and never from a cached copy. |

**iPhone:** Web Push works only after **Add to Home Screen** (iOS 16.4+). The settings screen explains this. iPhone was not tested.

## 5. Offline support

* **App shell.** It is precached by the service worker, so the installed app opens without a connection. A non-secret copy of the signed-in profile (name, role, permissions; **never a token**) lets it open in offline mode. The session is renewed when the server is reachable again; if the session has ended, the user is signed out.
* **Cached announcements.** The first page of each feed view, the last 60 opened announcements and the dashboard counts are stored per user. They are shown with **"You are offline · Saved at <time>"**.
* **Never cached:** emergency alerts, notification text, delivery status, media, tokens and push subscriptions. Offline, the dashboard says **"Emergency alerts cannot be checked while offline…"**. A cached emergency-category announcement is shown muted with "saved copy, not a live alert".
* **Offline changes.** Read/unread and save/unsave are queued (**"n change(s) will sync…"**) and replayed through `POST /api/mobile/announcements/state-sync` when the server answers again. This also works on Wi-Fi without internet, where the phone still reports being online: the app retries every 20 s.
* **Performance.** Mobile responses are trimmed: lists carry a 180-character summary and no media URLs. Screens are lazy-loaded (2–12 KB each, gzip 1–4 KB). Images use `loading="lazy"`. The Telugu font (Noto Sans Telugu, OFL, about 36 KB per weight) downloads only when Telugu text is shown.

## 6. Android / PWA setup

**Requirements:** service workers, installation and push only work on **HTTPS**, or on `localhost`.

1. **Keys.** Run `cd backend; npm run push:keys` and paste the output into `backend/.env`. Set `VAPID_SUBJECT` to a real contact address (`mailto:` or `https://`). Restart the backend. The settings screen then shows push as available.
2. **Serve over HTTPS:**
   * **Production:** run `npm run build` in `frontend` and serve `dist/` and `/api` from the same HTTPS origin (for example Nginx with a Let's Encrypt certificate). Keep `COOKIE_SECURE=true`.
   * **Development on a real phone:** connect the phone by USB, open `chrome://inspect` → **Port forwarding** → `5173 → localhost:5173`, then open `http://localhost:5173/m` on the phone. `localhost` counts as secure. Alternatively, use an HTTPS tunnel to your PC.
3. **Install.** On the phone in Chrome, open `/m` → menu → **Install app** (or "Add to Home screen"). The app starts at `/m`. Long-pressing the icon offers **Feed** and **Alerts** shortcuts.
4. **Turn on push.** Sign in → **Me** → **Push notifications** → **Turn on** → allow. Then **Send a test notification**.
5. **Check targeting.** As staff, create an announcement with audience *Students* and department *CSE*; approve it as the Principal; publish it as the LED operator. Only CSE students should get the push. In **Alerts** you can see "Sent to n device(s)".
6. **Check emergency.** Create, authorise and publish an emergency alert. Every signed-in phone should get a notification that stays on screen.
7. **Check offline.** Open a few announcements, turn on airplane mode and reopen the app. Saved copies appear with their time and no live emergency is shown. Save one, turn airplane mode off, and the change syncs.

## 7. APIs (Phase 10)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/mobile/dashboard` | servedAt, counts, latest 6 "for me", category counts, **live** emergencies, role widgets (`mine`, `department`, `approvals`, `led`) |
| GET | `/api/mobile/announcements` | `scope=for_me\|all`, `category`, `department`, `search` (English + Telugu), `saved`, `unread`, `page`, `limit≤50` |
| GET | `/api/mobile/announcements/:id` | details with en/te versions, signed media URL, read/saved, `delivery` (only owner / department HOD / monitors) |
| PUT | `/api/mobile/announcements/:id/state` | `{ read?, saved? }` |
| POST | `/api/mobile/announcements/state-sync` | `{ changes: [{ id, read?, saved? }] }` (≤100; per-item results) |
| GET | `/api/notifications` | existing; adds `topic`, `type` filters and `topic/priority/push` fields |
| PUT | `/api/notifications/:id/read`, `/api/notifications/read-all` | new PUT forms (the POST forms remain for the web app) |
| GET / PUT | `/api/notifications/preferences` | `{ pushEnabled?, topics?, quietHours?, language? }`; `TOPIC_LOCKED` for emergency |
| POST | `/api/notifications/register-device` | `{ subscription, label?, platform?, language?, previousEndpoint? }`; 201 new / 200 refreshed |
| DELETE | `/api/notifications/unregister-device` | `{ endpoint }` or `{ deviceId }` (own devices only) |
| GET | `/api/notifications/devices`, `/api/notifications/push-config` | own devices (no subscriptions); provider and VAPID public key |
| POST | `/api/notifications/test-push` | test push to own devices (5 per hour) |

Existing endpoints used by the mobile screens: `/api/auth/*`, `/api/announcements` (new `department=mine` filter for HODs), `/api/approvals/*`, `/api/emergency`, `/api/led/*`, `/api/departments`. Every route requires authentication. Per-user rate limits apply: mobile 120/min, devices 30/h, preferences 30/min, tests 5/h. Bodies and queries are validated strictly (unknown fields refused). Audit actions: `notification.device.register`, `notification.device.unregister`, `notification.preferences.update`, `notification.test`. Details are in [API.md](API.md).

## 8. Environment variables (backend)

| Variable | Default | Purpose |
|---|---|---|
| `PUSH_PROVIDER` | webpush if VAPID keys set, else disabled (tests: log) | `webpush` / `log` (development only) / `disabled` |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | — | from `npm run push:keys`; **private key secret** |
| `VAPID_SUBJECT` | — | `mailto:` or `https://` contact of the college (required for webpush) |
| `PUSH_ENCRYPTION_KEY` | — | 32 bytes (64 hex); encrypts stored subscriptions; **secret** |
| `PUSH_ALLOWED_HOSTS` | FCM, Mozilla, Apple, Windows push hosts | push services a subscription may use (prevents the server calling other hosts) |
| `PUSH_ALLOW_INSECURE_ENDPOINTS` | false | development only (`http://localhost` endpoints); ignored in production |
| `PUSH_TTL_SECONDS` / `PUSH_EMERGENCY_TTL_SECONDS` | 86400 / 3600 | how long a push service keeps an undelivered message |
| `PUSH_TIMEOUT_MS`, `PUSH_CONCURRENCY`, `PUSH_MAX_CONSECUTIVE_FAILURES` | 10000, 10, 5 | delivery tuning |
| `PUSH_DEVICE_RATE_LIMIT_PER_HOUR`, `MOBILE_RATE_LIMIT_PER_MINUTE` | 30, 120 | rate limits |

Start-up refuses unsafe configuration: webpush without keys or subject, an invalid encryption key, or `log` in production. The frontend needs no new variables; the VAPID **public** key is fetched from `/api/notifications/push-config`.

## 9. Security

* **Authentication.** The same session as the web app: a memory-only access token and an httpOnly refresh cookie. Nothing secret is stored on the phone.
* **Sign-out.** Removes the device on the server, unsubscribes the browser, and deletes this user's offline copies and offline profile.
* **Access control.** RBAC is unchanged and the server re-checks everything. The mobile feed starts from the same `visibilityFilter` as the web app. Students cannot see staff-only announcements even by id. Read/save only works on announcements the user can see.
* **Device tokens.** Encrypted at rest. Endpoints are restricted to known push services (no SSRF), https only (`localhost` only in tests and development). Pushes are not sent after the user's sessions are revoked.
* **Validation.** Notification links are relative app paths only (no open redirects), on both the server and the app. The service worker only opens same-origin pages.

## 10. Deployment requirements

* HTTPS for the web app and API on one origin; `COOKIE_SECURE=true`.
* VAPID keys, `VAPID_SUBJECT` and `PUSH_ENCRYPTION_KEY` in the backend environment (keep backups: losing `PUSH_ENCRYPTION_KEY` makes stored subscriptions unreadable, so phones must turn push on again; changing the VAPID keys has the same effect).
* Outbound HTTPS from the backend to `fcm.googleapis.com` (Android Chrome), plus Mozilla or Apple push hosts if those browsers are used.
* The Phase 6 schedule worker must run (`SCHEDULER_ENABLED` not false): it sends the pushes.
* Run `npm run seed:demo-users` again to get the Student and HOD demo accounts. Create real Student and HOD accounts with a **department**, because department targeting depends on it.

## 11. Known limitations

* **Physical phones:** not tested, and no push has reached a real device. Push was tested end to end with a local fake push service that **decrypts** the message, and the service worker's handling was tested in Chrome with messages injected through DevTools.
* **iPhone:** push only after Add to Home Screen (iOS 16.4+); not tested.
* **Database tests:** `tests/mobile.test.js` (18 HTTP tests with MongoDB) did not run here because the MongoDB test binary download is blocked. Run `npm test` in `backend` on your PC.
* **HOD review is read-only.** HODs see and track department submissions but cannot approve or comment. Approval stays with the Principal, as in Phases 4–9.
* **Broadcast size.** A broadcast stores one notification per recipient, which is fine for a college (thousands of users). Very large audiences would need batching across several jobs (the code already batches 200 pushes per job).
* **Translations.** Telugu labels were written for this phase; a native-speaker review is recommended. Announcement text is shown in Telugu only when the author provided a Telugu version (Phase 7).
* **Offline scope.** Notification history, approvals and LED monitoring need a connection. Media is not available offline.
* **Delivery evidence.** "Sent" means the push service accepted the message. Whether the person saw it is not reported (browsers do not provide read receipts).
