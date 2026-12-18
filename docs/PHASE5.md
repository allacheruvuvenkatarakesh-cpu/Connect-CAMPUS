# Phase 5: LED Screen and Display Management Engine

Phase 5 adds the complete **simulated** LED display system:
- screen registration with full panel, controller and gateway details
- a display engine for scrolling and static text, images, videos, fonts, templates, logo and transitions
- live display pages per screen (`/display/main-gate`, `/display/cse`, `/display/auditorium`) over Socket.IO
- a publishing pipeline: approved announcement → operator → publishing service → gateway → controller adapter → acknowledgement-based delivery states
- the LED Screen dashboard, Screen Registration, Screen Details, Display Preview Studio, Multiple Screen Control, Display History and Screen Monitoring pages

All Phase 1–4 features are unchanged. **No physical hardware is contacted in this phase.** The hardware path ends at the gateway protocol. A physical gateway agent with *verified* controller adapters is planned for Phase 8.

## 1. Honesty rules and where they are enforced

| Rule | Enforced in |
|---|---|
| Hardware APIs and controller commands are never invented | `services/controllerAdapter.js` has only two adapters: `SimulatedControllerAdapter` (browser pages) and `GatewayRelayAdapter` (forwards to a gateway using **this platform's own** protocol). The dev gateway agent answers `NO_ADAPTER` |
| A backend 200 OK is never reported as "displayed" | `publish` returns per-screen delivery rows. Each state is set only from evidence: a display page ack, a gateway ack, or a gateway `gateway:delivery` report (`ledService.applyDeliveryState`, forward-only and atomic) |
| A simulated preview is never reported as a physical LED update | Simulated deliveries are stored with `isSimulated: true` and labelled "… (simulated)" (`displayPolicy.deliveryLabel`). The confirmation detail reads "Rendered in N browser simulator(s) — not a physical LED". Display pages always show a SIMULATION badge |
| Hardware is never shown as connected without verification | A hardware screen is `unknown` until its gateway reports heartbeats. A gateway is `online` only while its authenticated socket is connected (`gatewayService.gatewayStatus`) |
| No display page open → no confirmation | `SimulatedControllerAdapter` returns **Unknown** when zero pages are connected, and **Failed** when a page rejects the item |
| Gateway drops mid-delivery → Unknown | On gateway disconnect, deliveries stuck in `gateway_received`/`accepted_by_controller` become `unknown` ("Gateway disconnected before confirming delivery") |

## 2. Security rules

| Rule | Enforced in |
|---|---|
| Only Super Admin registers or edits screens and gateways | `screens:manage` on `POST/PUT /api/screens`, `/display-key`, `/api/gateways` (write) |
| Only LED Operators (and Super Admin) publish, retry and remove | `announcements:publish` + `publishDenial` (Phase 4 policy) |
| Only approved announcements are displayed | `publishDenial` (409 `NOT_APPROVED` / `REJECTED_NOT_PUBLISHABLE` / `EXPIRED`). Display pages read only `DisplayContent` snapshots created by a successful publish |
| Only screens the Principal approved | `publishTargetsDenial` → 409 `SCREEN_NOT_APPROVED`. Maintenance/disabled screens → 409 `SCREEN_UNAVAILABLE` |
| Gateway authentication | Per-gateway API key (`gk_…`), shown **once**, stored as SHA-256. Timing-safe compare. Rotating it disconnects old sessions. A gateway may report only on deliveries routed through it |
| Display pages can be locked | Optional per-screen display key (`dk_…`, shown once, hashed). Without it, a page sees only approved, published content |
| Uploaded media is validated | Type detected from the **file bytes** (PNG/JPEG/GIF/WebP/MP4/WebM). A renamed EXE → 415. Size limits: image 10 MB, video 50 MB. Random stored names. Served with `nosniff` and a sandbox CSP. Access via short-lived HMAC-signed URLs; public only while the file is on an active display (or is the campus logo) |
| Publishing audit logs | Every publish, denied publish, retry, removal, registration, key issue/rotation and branding change → `AuditLog`. `PublishingLog` keeps an append-only `stateHistory`. There are no update/delete routes for history |
| No hardcoded secrets | New settings come from `.env` (`UPLOAD_DIR`, `MEDIA_URL_TTL_SECONDS`, `DISPLAY_ACK_TIMEOUT_MS`, `GATEWAY_ACK_TIMEOUT_MS`). The media signing key is derived from `JWT_SECRET` |
| Backend validation | Strict zod schemas for every body/query. The UI only hides what the server would refuse anyway |

## 3. Delivery states

```
queued ──► gateway_received ──► accepted_by_controller ──► display_confirmed
   │              │                       │
   └──────────────┴───────────────────────┴──► failed | unknown
```

| State | Label | Set when |
|---|---|---|
| `queued` | Queued | Publish accepted, delivery not attempted yet |
| `gateway_received` | Gateway received | Simulated: in-process gateway took the job. Hardware: gateway acked `{ received: true }` |
| `accepted_by_controller` | Controller accepted | Simulated: ≥1 display page accepted the item. Hardware: gateway reported it |
| `display_confirmed` | Display confirmed | Simulated: ≥1 page rendered it (media pre-loaded). Hardware: only if the gateway reports it **and** the controller supports confirmation |
| `failed` | Failed | Gateway offline/disabled/timeout, `NO_ADAPTER`, page rejected it |
| `unknown` | Unknown | No page open, gateway went silent or disconnected mid-delivery |

Simulated rows add "(simulated)" to every label. `failed` and `unknown` can be retried, which records a new attempt and keeps the old history.

## 4. What changed

### Backend: new files
| File | Purpose |
|---|---|
| `src/models/DisplayContent.js` | Approved content snapshot per screen (what display pages show) |
| `src/services/displayPolicy.js` | Pure rules: playlist (window, emergency override, priority), delivery transitions and labels, target checks, media sniffing, slugs, template presets |
| `src/services/displayService.js` | `/display` Socket.IO namespace, display feed, push with acknowledgements, branding, display keys |
| `src/services/gatewayService.js` | `/gateway` namespace, gateway registration and keys, heartbeats, delivery reports, disconnect handling |
| `src/services/controllerAdapter.js` | Adapter interface + simulated and gateway-relay adapters |
| `src/services/ledService.js` | Publishing pipeline, atomic state machine, retry, removal, history, schedule activation |
| `src/services/mediaService.js` | Upload validation, storage, signed URLs, access rules |
| `src/controllers/screenController.js`, `src/controllers/displayController.js` | HTTP handlers |
| `src/routes/screenRoutes.js`, `displayRoutes.js`, `gatewayRoutes.js`, `mediaRoutes.js`, `referenceRoutes.js` | Routes |
| `src/validation/screenSchemas.js` | Screen, publish, deliveries, branding and gateway schemas |
| `src/socket/realtime.js` | Starts `/`, `/display` and `/gateway` namespaces |
| `scripts/migrate-phase5.js` | Idempotent migration (slugs, new fields, state rename, indexes) |
| `scripts/gateway-agent-dev.js` | Development gateway agent. Connects, heartbeats, and honestly answers `NO_ADAPTER` |
| `scripts/verify-phase5-live.js` | Live end-to-end check (used by `verify-phase5.ps1`) |
| `tests/display.test.js`, `tests/displayPolicy.test.js` | 37 integration tests (real HTTP + Socket.IO + in-memory MongoDB) and 19 pure tests |

### Backend: changed files
`models/Screen.js` (slug, screen type, orientation, display status, pixel pitch, connection type, display key, disconnect/update times), `models/PublishingLog.js`, `models/Gateway.js`, `models/Media.js`, `models/Campus.js` (display name, logo), `models/Announcement.js` (template, new display settings), `config/constants.js` (`sent_to_gateway` renamed to `gateway_received`, new enums), `config/env.js`, `validation/announcementSchemas.js` (image/video content), `services/announcementService.js`, `services/screenStatus.js`, `services/expiryJob.js` (also activates schedules), `socket/index.js`, `routes/index.js`, `server.js`, `scripts/seed.js`, `utils/sanitize.js`, `tests/announcements.test.js`.

The deleted file `controllers/screens.controller.js` has been replaced by `controllers/screenController.js`. Every Phase 1 screen endpoint still exists.

### Frontend: new files
| File | Purpose |
|---|---|
| `src/pages/display/LiveDisplayPage.jsx` | Full-screen live display `/display/:slug` (also serves the old `/simulator/:id` links) |
| `src/components/led/DisplayEngine.jsx` | Plays a playlist: schedule windows on the server clock, emergency override, rotation by duration, transitions |
| `src/components/led/DeliveryBadge.jsx` | Delivery state badge |
| `src/display/displayMeta.js` | Fonts, templates, transitions, screen types, delivery labels |
| `src/realtime/socketUrl.js` | Shared Socket.IO URL + media URL helper |
| `src/pages/screens/ScreenFormPage.jsx` | Screen Registration / edit |
| `src/pages/screens/PreviewStudioPage.jsx` | Display Preview Studio |
| `src/pages/screens/ScreenControlPage.jsx` | Multiple Screen Control |
| `src/pages/screens/DisplayHistoryPage.jsx` | Display History |
| `src/pages/screens/ScreenMonitoringPage.jsx` | Screen Monitoring, gateways, branding |

### Frontend: changed files
`ScreensPage.jsx` (now the LED Screen Management dashboard), `ScreenDetailsPage.jsx`, `components/led/LedDisplay.jsx` (fonts, media, logo, templates), `index.css` (transitions), `api/endpoints.js`, `realtime/RealtimeProvider.jsx` (screen/delivery/gateway/emergency events), `App.jsx`, `AppLayout.jsx`, `SimulatorIndexPage.jsx`, and the announcement pages (Studio and Publish links). `pages/simulator/LedSimulatorPage.jsx` was replaced by `LiveDisplayPage.jsx`.

## 5. Live display pages

| URL | Notes |
|---|---|
| `/display/main-gate`, `/display/cse`, `/display/auditorium` | Seeded demo screens |
| `/display/<slug>?key=dk_…` | Screens that require a display key |

Each page:
1. Loads `GET /api/display/screens/:slug`.
2. Connects to Socket.IO namespace `/display` with `auth: { screen, key }`.
3. Receives `display:sync` (full state) and `display:content` (one new item, acked with `{ accepted, rendered }` after media pre-load).
4. Sends `display:heartbeat` every 30 s.
5. Evaluates start/end windows every second on the server's clock, so scheduled content starts and stops on time even without network.
6. Keeps showing the last content during an outage (also cached in `localStorage`), shows a red "Connection lost" badge, and reconnects automatically.
7. Keeps the panel's aspect ratio (letterboxed), shows a maintenance screen when the screen is in maintenance, and always shows the SIMULATION badge.

## 6. Install and run (Windows PowerShell)

```powershell
# Backend: no new runtime packages in Phase 5
cd backend
npm install
npm run migrate:phase5     # once per database (idempotent)
npm run seed               # refreshes the demo screens (main-gate / cse / auditorium)
npm run dev

# Frontend (second window)
cd frontend
npm install
npm run dev
```

Optional `.env` additions (defaults shown):
```
UPLOAD_DIR=uploads
MEDIA_URL_TTL_SECONDS=3600
DISPLAY_ACK_TIMEOUT_MS=4000
GATEWAY_ACK_TIMEOUT_MS=10000
```

Development gateway agent (proves the connection and honest `NO_ADAPTER` answer; touches no hardware):
```powershell
cd backend
$env:GATEWAY_ID='<id from Screen Monitoring>'; $env:GATEWAY_KEY='<key shown once>'
node scripts/gateway-agent-dev.js
```

## 7. Tests

```powershell
cd backend
npm test                                  # all suites (in-memory MongoDB)
node --test tests/display.test.js         # Phase 5 integration only
cd ..
powershell -ExecutionPolicy Bypass -File .\verify-phase5.ps1 -RunUnitTests
```

`tests/display.test.js` covers:
- multiple simulated screens
- live Socket.IO delivery with acks
- scrolling, static, image and video content
- emergency override
- screen disconnection (→ Unknown) and reconnection (sync + retry → confirmed)
- display keys
- gateway authentication, offline gateway (→ Failed), received → accepted → confirmed reported by the gateway, `NO_ADAPTER` (→ Failed) plus retry, and gateway disconnection mid-delivery (→ Unknown)
- cross-gateway reporting blocked
- unauthorized publishing (viewer/staff/no token, pending, rejected, unapproved screen, maintenance screen)
- media validation
- schedule activation and expiry
- history and monitoring

### Expected results

| Check | Expected |
|---|---|
| Publish to a screen with its page open | `display_confirmed`, label "Display confirmed (simulated)" |
| Publish with no page open | `unknown`, label "Unknown (simulated)". Never confirmed |
| Hardware screen, gateway not connected | `failed`, `GATEWAY_OFFLINE` |
| Hardware screen, dev agent connected | `failed`, `NO_ADAPTER` (no adapter exists yet, by design) |
| Viewer/Staff publish | 403 |
| Pending/rejected announcement | 409 `NOT_APPROVED` / `REJECTED_NOT_PUBLISHABLE` |
| Screen not approved for it | 409 `SCREEN_NOT_APPROVED` |
| `.exe` renamed `.png` | 415 `UNSUPPORTED_MEDIA` |

## 8. Known limits (by design for this phase)

- Physical LED controllers are **not** driven. That needs the controller brand/model, a documented vendor API/SDK, and a gateway adapter built against it (Phase 8).
- Media is stored on the backend's disk (`UPLOAD_DIR`). A production deployment needs persistent storage or object storage.
- Video checks verify the container signature, not the codec. A browser that can't play a codec reports `rendered: false` (delivery stays "Controller accepted").
