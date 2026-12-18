# Phase 10 — Test report

**Date:** 2026-12-18 · **Build:** backend 0.10.0, frontend 0.10.0, gateway agent 0.9.0 (unchanged)
**Physical phones: not tested. No push notification has been delivered to a real device.**

## Gate: Phases 1–9 before starting
All backend (264), gateway agent (28) and frontend (30) tests that can run here passed, and the build was clean. Nothing was failing. The database-backed suites could not run here, as in earlier phases.

## Summary

| Suite | Result |
|---|---|
| Backend tests that need no database (all phases; Phase 10 adds push policy 19, push provider 7, push delivery 16, and new-role policy tests) | **316 / 316 passed** |
| Push provider against a local **fake push service** that checks the VAPID signature and **decrypts** the message (aes128gcm) | included above: 7/7 |
| Push delivery and device registration: real `pushService` code, MongoDB replaced by an in-memory store, scripted provider and the real Web Push provider | included above: 16/16 |
| `backend/tests/mobile.test.js`: 18 HTTP integration tests with MongoDB (feed, roles, targeting, emergency, devices, preferences) | **not run here** (MongoDB download blocked); run `cd backend; npm test` |
| Gateway agent (regression) | 28 / 28 passed |
| Frontend unit tests (Phase 10 adds 17: translations, offline store, emergency display rules, navigation, links) | **47 / 47 passed** |
| **Browser end-to-end:** production build in headless Chrome, Android Pixel 7 user agent and viewport, API mocked | **36 / 36 checks passed** |
| Mutation check: 14 key rules deliberately broken one at a time | **14 / 14 caught by tests** |
| Production build; undefined/unused identifier check | clean |
| Physical Android phone, real FCM push | **not tested** |

## Required test cases

| Requirement | Evidence | Status |
|---|---|---|
| Android browser compatibility | E2E in Chrome with Android UA, mobile viewport, touch; all 12 screens render with no JavaScript errors. **Emulated, not a real phone.** | ✅ (emulated) |
| PWA installation | Chrome's own installability check (`Page.getInstallabilityErrors`) reports **no errors**; manifest (start `/m`, standalone, icons, shortcuts); service worker active for the whole origin | ✅ |
| Login and logout | E2E: splash during session restore, sign-in screen when signed out; sign-out calls the server, removes the device, deletes offline copies of that user; `mobile.test.js`: revoked sessions stop pushes | ✅ / ✅* |
| Role-based screens | E2E: student (no management tabs, approval screen refused), staff (own posts, status, rejection reason, submit), principal (approve/reject, reason required, emergency authorisation link), LED operator (simulator banner, gateways, failures, retry); unit: tabs per role; policy tests for Student and HOD on every status | ✅ |
| Announcement feed | E2E feed, search, categories, saved; `mobile.test.js`: for-me vs all campus, department filter, search incl. Telugu, read/unread, saved | ✅ / ✅* |
| Telugu and English rendering | E2E: Telugu UI and Telugu announcement version (bundled Noto Sans Telugu — conjuncts shape correctly, see screenshots); unit: every English label has a Telugu label with the same placeholders, Telugu script check; push payload in Telugu for Telugu devices | ✅ |
| Push notification registration | Delivery test: encrypted storage, refresh of the same endpoint, `previousEndpoint`, shared phone moves account, 10-device cap, unregister own only, no registration without a provider | ✅ |
| Notification targeting | Policy tests: audience × department × role, author excluded; `mobile.test.js`: a students-only CSE announcement reaches exactly the CSE student's two devices | ✅ / ✅* |
| Invalid device tokens | Foreign push hosts, http, private hosts, bad keys refused; 404/410 deletes the device; repeated failures switch it off; malformed keys fail cleanly | ✅ |
| Multiple devices | Two devices both receive (`accepted: 2`); partial delivery recorded when one fails | ✅ |
| Offline access | E2E: app opens offline from the service worker using the offline profile; cached announcements with "saved at" time; offline indicator | ✅ |
| Synchronization | E2E: a save made offline is queued, sent automatically through `state-sync` when the server answers again (also on Wi-Fi without internet), outbox emptied | ✅ |
| Emergency notification behaviour | Emergency ignores push-off and quiet hours; urgency high; TTL ≤ alert end; ended alerts never pushed (`expired`); service worker: emergency stays on screen, **expired emergency shown as neutral**; dashboard live only from a fresh server response, **never from cache offline** | ✅ |
| Unauthorized API requests | `mobile.test.js`: every Phase 10 endpoint 401 without a session; strict validation (unknown fields, bad values); others' notifications/devices 404; students cannot see staff-only items by id; HOD cannot approve | ✅* |
| Existing Phase 1–9 functionality | All earlier non-database suites still pass (316 incl. Phases 1–9), gateway agent 28/28, frontend 47/47; the Phase 4 POST notification routes are kept | ✅ |

\* Includes `mobile.test.js`, which needs MongoDB and has to be run on your PC.

## Problems found and fixed during testing
1. **Offline start signed the user out.** Restoring the session needs the network, so the installed app showed the sign-in screen when opened offline. Fixed: a non-secret offline profile lets the app open with its saved announcements; the session is renewed when the server answers, or the user is signed out if it has ended. The real-time socket waits for the renewed session.
2. **"Offline" was not detected on Wi-Fi without internet.** The phone reports being online, so the app showed no offline state and never synced the queued changes. Fixed: an unreachable server counts as offline, with automatic retries every 20 s.
3. **Telugu text was not shaped correctly on devices without a Telugu font** (conjuncts broken). Fixed by bundling Noto Sans Telugu (OFL), which downloads only when Telugu is shown.
4. **The first-run language screen looped** when the default language was kept without tapping it. Fixed: Continue records the choice.
5. The announcement action buttons cut off "Mark unread"; they now show the icon above the label.

## Not verified here (please check on site)
* A real Android phone: install, push on Chrome via FCM, a notification arriving while the phone is locked, tapping it to open the right screen.
* iPhone (Add to Home Screen, iOS 16.4+).
* `npm test` in `backend` (MongoDB suites, including `mobile.test.js`) and `.\verify-phase10.ps1 -RunUnitTests` against your running backend.

Screenshots: `docs/screenshots/phase10/` (Android-sized, English, Telugu, dark, offline).
