# Smart Campus Communication & LED Automation Platform

> **One Mobile. Every Campus Screen. Instant Communication.**

A MERN-stack platform (React PWA + Node/Express + MongoDB) that lets authorised college staff publish announcements to the campus's **existing** LED screens through a hardware abstraction layer and an on-campus gateway.

**Current status: Phase 10 (mobile app and push notifications: installable PWA at `/m` for students, staff, HODs, principals and LED operators; English/Telugu; light/dark; offline copies with safe emergency handling; Web Push via VAPID — Firebase Cloud Messaging on Android Chrome; new Student and HOD roles) implemented and waiting for your test run. Push has NOT been tested on a physical phone. See [docs/PHASE10.md](docs/PHASE10.md) and [docs/PHASE10_TEST_REPORT.md](docs/PHASE10_TEST_REPORT.md). Verify with `.\verify-phase10.ps1 -RunUnitTests`. The physical LED board is still not connected (Phase 9: [docs/PHASE9_HARDWARE_INFO_NEEDED.md](docs/PHASE9_HARDWARE_INFO_NEEDED.md)).**

Phase 1 (foundation): The three demo screens are **simulated**: they render in a browser. No physical LED controller is connected, and the app never says otherwise.

---

## 1. System architecture

```
 ┌──────────────────────────┐        HTTPS (REST)  +  WSS (Socket.IO, Phase 5)
 │ React PWA (Android/Web)  │ ─────────────────────────────────────────────┐
 │ Vite · Tailwind · Router │                                              │
 └──────────────────────────┘                                              ▼
                                                     ┌──────────────────────────────────┐
 ┌──────────────────────────┐   polls / socket       │ Node.js + Express API (cloud)    │
 │ Browser LED Simulator    │ ◄────────────────────  │  • Auth / RBAC (Phase 2)         │
 │ /simulator/:screenId     │   (simulated screens)  │  • Announcements & approvals     │
 └──────────────────────────┘                        │  • Scheduler (tz-aware)          │
                                                     │  • Publishing Service            │
                                                     │  • Screen monitoring             │
                                                     └──────────────┬───────────────────┘
                                                                    │ Mongoose
                                                     ┌──────────────▼───────────────────┐
                                                     │ MongoDB (local / Atlas)          │
                                                     └──────────────────────────────────┘
                                                                    ▲
                     OUTBOUND secure connection only (gateway dials the cloud — Phase 8)
                                                                    │
 ┌──────────────── College LAN ─────────────────────────────────────┴───────────────┐
 │  ┌─────────────────────────┐    Controller Adapter (vendor-specific, documented)  │
 │  │ LED Gateway (Raspberry  │ ──► Existing LED controller ──► Physical LED screen   │
 │  │ Pi / PC on campus)      │     (LAN / USB / SDK, depending on the controller)    │
 │  └─────────────────────────┘                                                      │
 └───────────────────────────────────────────────────────────────────────────────────┘
```

**Publishing pipeline (built in Phases 5 and 8):**
`Publishing Service → Gateway Service → Controller Adapter (common interface) → Controller`

Each publish attempt is tracked in `PublishingLog` through **evidence-based states**:
`queued → sent_to_gateway → accepted_by_controller → display_confirmed (only if the controller supports it)`, or `failed` / `unknown`.
A successful API response is **never** treated as proof that a physical screen is showing the content.

**Hardware honesty rules built into the code:**
- `Screen.integrationMode` is `simulated` or `hardware`. A demo screen can't be set to `hardware`, a hardware screen must have a gateway, and a hardware screen can't use the simulated controller. All three rules are checked by schema validation.
- Connection status comes from heartbeat timestamps (`unknown` until the first heartbeat). It is never set by hand.
- The simulator feed refuses hardware screens (HTTP 409), and every simulator page shows a permanent **SIMULATION** badge.
- Only the `simulated` adapter will exist until a controller's documented API, SDK or protocol has been obtained.

---

## 2. Folder structure (Phase 1)

```
smart-campus-led/
├── README.md
├── backend/
│   ├── .env.example            # all config via env vars, no secrets in code
│   ├── package.json
│   ├── scripts/seed.js         # demo campus, departments, simulated gateway, 3 demo screens, super admin
│   ├── src/
│   │   ├── server.js           # HTTP server, DB retry, graceful shutdown
│   │   ├── app.js              # helmet, CORS allow-list, rate limit, routes, errors
│   │   ├── config/             # env.js, db.js, constants.js (enums shared everywhere)
│   │   ├── models/             # 12 Mongoose schemas + plugins (softDelete, appendOnly)
│   │   ├── controllers/        # health, dashboard, screens, simulator
│   │   ├── routes/index.js     # /api routes
│   │   ├── middleware/         # requireDb (503 when DB down), errorHandler
│   │   ├── services/           # screenStatus.js (heartbeat → online/offline/unknown)
│   │   └── utils/              # ApiError, response envelope, validators, scheduleOverlap
│   └── tests/                  # node:test + supertest + mongodb-memory-server
└── frontend/
    ├── .env.example
    ├── index.html
    ├── vite.config.js          # React, Tailwind v4, PWA manifest, /api dev proxy
    ├── public/                 # PWA icons
    └── src/
        ├── main.jsx, App.jsx, index.css
        ├── api/                # axios client + endpoint map (mirrors backend routes)
        ├── hooks/useApi.js     # loading / error / polling / abort
        ├── components/
        │   ├── layout/AppLayout.jsx   # desktop sidebar + mobile bottom nav
        │   ├── led/LedDisplay.jsx     # LED renderer (scroll/static/image/video)
        │   └── ui/                    # Card, StatCard, StatusBadge, Loading/Error/Empty states
        ├── pages/              # Dashboard, Screens, ScreenDetails, ComingSoon, NotFound
        │   └── simulator/      # SimulatorIndexPage (list + local preview), LedSimulatorPage (receiver)
        └── utils/format.js
```

Planned for later phases (not created yet): `services/ledService.js`, `gatewayService.js`, `controllerAdapter.js`, `screenMonitoringService.js`, `publishingService.js`, `adapters/simulatedAdapter.js`, `socket/`, `gateway/` (the Raspberry Pi agent).

### Database models

| Model | Purpose | Key safeguards |
|---|---|---|
| User | Accounts and roles | bcrypt (12 rounds), hidden hash, `tokenVersion` to revoke sessions, lockout fields, unique email |
| Campus | College campus | IANA timezone validation (default `Asia/Kolkata`) |
| Department | Departments per campus | unique `(campus, code)` |
| Gateway | On-campus gateway device | only the API key **hash** is stored; `isSimulated` flag |
| Screen | LED screen registry | integration-mode rules, controller metadata, heartbeat-derived status |
| Media | Uploaded posters/videos | MIME allow-list, size limits (10 MB images / 100 MB video), random stored names, private storage key |
| Announcement | Content plus workflow trail | content/media rules, emergency consistency, rejection reason required, duplicate `contentHash` |
| Schedule | Time windows per screen | YYYY-MM-DD / HH:mm wall-clock in a timezone; `findConflicts()` |
| ApprovalLog | Approval history | append-only |
| PublishingLog | Per-screen delivery attempts | delivery-state machine and history, idempotent `attemptId` |
| AuditLog | Who did what | append-only |
| Notification | In-app notifications | auto-expire after 90 days |

Soft deletion (`isDeleted`, `deletedAt`, `deletedBy`) applies to User, Campus, Department, Gateway, Screen, Media, Announcement and Schedule.

### Phase 1 API

All responses use one envelope: `{ success: true, data, meta? }` or `{ success: false, error: { code, message, details? } }`.

| Method | Path | Notes |
|---|---|---|
| GET | `/api/health` | Works even when MongoDB is down (`status: "degraded"`) |
| GET | `/api/dashboard/summary` | Screen/gateway/announcement counts, recent activity, system health |
| GET | `/api/screens?page&limit&status&search&integrationMode&campus&department` | Paginated |
| GET | `/api/screens/:id` | Populated campus, departments, gateway |
| GET | `/api/screens/:id/status` | Heartbeat-based status with a plain-language note |
| GET | `/api/simulator/screens/:id/content` | Simulated screens only; active published playlist |

> **Security note (Phase 2):** Every endpoint except `/health`, login/refresh/logout and the simulator feed now requires a JWT, and the server checks permissions on every request. See [docs/API.md](docs/API.md).

---

## 3. Software to install (Windows)

| Software | Version | Get it |
|---|---|---|
| Node.js | 20 LTS or 22 LTS | https://nodejs.org |
| MongoDB Community Server | 7.x or 8.x (install as a Windows service) | https://www.mongodb.com/try/download/community |
| MongoDB Compass (optional GUI) | latest | bundled with the installer |
| Git | latest | https://git-scm.com |
| VS Code | latest | https://code.visualstudio.com |

Check them in **PowerShell**:

```powershell
node -v      # v20.x or v22.x
npm -v
git --version
Get-Service -Name MongoDB   # Status should be "Running"
```

If MongoDB is not running: `Start-Service -Name MongoDB` (run PowerShell as Administrator).

If PowerShell blocks `npm` scripts with an execution-policy error, run once:

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

---

## 4. Setup in Windows PowerShell

```powershell
# 1. Unzip the project and go into it
cd $HOME\Projects\smart-campus-led

# 2. Backend
cd backend
npm install
Copy-Item .env.example .env
notepad .env        # set SEED_SUPERADMIN_PASSWORD (min 10 chars) and JWT_SECRET

# Generate a strong JWT secret and paste it into .env
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"

npm run migrate:phase2   # Phase 2 database changes (safe to re-run)
npm run migrate:phase3   # Phase 3 database changes (safe to re-run)
npm run migrate:phase4   # Phase 4 database changes (safe to re-run)
npm run seed        # creates demo campus, departments, simulated gateway, 3 demo screens, super admin
npm run seed:demo-users  # one demo account per role (set SEED_DEMO_PASSWORD first)
npm run dev         # API on http://localhost:5000

# 3. Frontend (open a SECOND PowerShell window)
cd $HOME\Projects\smart-campus-led\frontend
npm install
Copy-Item .env.example .env
npm run dev         # app on http://localhost:5173
```

**Starting from scratch instead of the zip?** These are the commands the project was scaffolded with:

```powershell
mkdir smart-campus-led; cd smart-campus-led
mkdir backend; cd backend; npm init -y
npm install express mongoose bcryptjs jsonwebtoken helmet cors express-rate-limit dotenv morgan socket.io
npm install -D nodemon supertest mongodb-memory-server
cd ..
npm create vite@latest frontend -- --template react
cd frontend
npm install axios react-router-dom socket.io-client lucide-react
npm install -D tailwindcss @tailwindcss/vite vite-plugin-pwa
```

### Use it on an Android phone (same Wi-Fi)

```powershell
ipconfig            # note your IPv4 address, e.g. 192.168.1.20
cd frontend
npm run dev -- --host
```

On the phone, open `http://192.168.1.20:5173`. API calls go through Vite's proxy, so you don't need to change the backend CORS settings for this. (Installing as a PWA from the browser menu needs HTTPS, which you get with the production deployment covered in Phase 10.)

---

## 5. How to test Phase 1

### Automated backend tests

```powershell
cd backend
npm test
```

| File | Covers | Needs MongoDB? |
|---|---|---|
| `tests/health.test.js` | API with **DB disconnected** (503s, degraded health), 404 envelope, helmet headers, CORS blocking, malformed JSON | No |
| `tests/models.test.js` | Validation for announcements, screens, campus timezone, media type/size, schedules | No |
| `tests/scheduleOverlap.test.js` | Overlap and conflict logic, including midnight crossing and weekly days | No |
| `tests/api.integration.test.js` | Screens list/pagination/status filter, honest demo notes, simulator feed (expired content excluded, hardware refused), dashboard counts, append-only audit log | In-memory (downloaded automatically on first run, ~100 MB) |

### End-to-end check (frontend + backend + database + simulator)

With both `npm run dev` processes running, open a third terminal in the project root:

```powershell
powershell -ExecutionPolicy Bypass -File .\verify-phase1.ps1
```

It should finish with `ALL PHASE 1 CHECKS PASSED` and print a simulator URL to open.

### Manual checks

```powershell
# Health
Invoke-RestMethod http://localhost:5000/api/health

# Screens (should list the 3 demo screens, connectionStatus "unknown")
(Invoke-RestMethod http://localhost:5000/api/screens).data | Format-Table name, code, connectionStatus, isDemo

# Dashboard
Invoke-RestMethod http://localhost:5000/api/dashboard/summary | ConvertTo-Json -Depth 5
```

In the browser:

1. `http://localhost:5173`: the dashboard shows 3 screens (all *unknown*), the demo banner, and Database *Connected*.
2. **Screens** → open *Main Gate LED*: the details page says no physical screen is connected.
3. **Open simulated display**: a new tab shows the idle LED clock in IST with the purple **SIMULATION** badge.
4. **LED Simulator** page: change text, colours, font size, animation and speed and watch the preview update. Pick an image or video file to preview it locally.
5. **Failure check:** stop MongoDB (`Stop-Service MongoDB` as Admin). The dashboard shows *Database unavailable*, and `/api/health` reports `degraded`. Start MongoDB again: the backend reconnects by itself, so click *Try again*.
6. **Backend-down check:** stop `npm run dev` in the backend. The app shows *Backend unavailable*, and an open simulator tab keeps showing the last content with a *Feed lost* marker.
7. Resize the browser to phone width (or use DevTools device mode): the bottom navigation replaces the sidebar.

---

## 6. Phase 1 checklist

- [ ] `npm install` succeeds in `backend` and `frontend`
- [ ] `npm run seed` creates the 3 demo screens and the Super Admin
- [ ] `npm test` passes in `backend`
- [ ] `/api/health` returns `ok` with MongoDB running and `degraded` without it
- [ ] Dashboard loads on desktop and mobile widths
- [ ] Screens list, search, status filter and details page work
- [ ] Simulated display opens full-screen with the SIMULATION badge
- [ ] Local preview renders scrolling/static text, image and video
- [ ] Error states appear when the backend or MongoDB is stopped

**Next: Phase 2.** Login/logout, JWT access and refresh tokens, password reset, user management by Super Admin, and role-based authorisation middleware protecting every route.

---

## Roadmap

| Phase | Scope |
|---|---|
| 1 ✅ | Setup, models, DB connection, read-only APIs, dashboard, simulator |
| 2 🧪 | Authentication, users, RBAC (implemented, awaiting your test run) |
| 3 🧪 | Announcement CRUD, submit, search/filter, history, LED preview (implemented, awaiting your test run) |
| 4 🧪 | Principal approval workflow, approval history, notifications, Socket.IO live updates (implemented, awaiting your test run) |
| 5 🧪 | Screen registration, display engine (text/image/video, fonts, templates, transitions), live display pages `/display/<slug>` over Socket.IO, publishing pipeline with delivery states, gateway protocol, media uploads, monitoring (implemented, awaiting your test run) |
| 6 🧪 | Automatic scheduling (daily/weekly/custom, persistent MongoDB job queue, restart recovery, retries), schedule calendar, emergency alerts with authorisation, priority queue with restore (implemented, awaiting your test run) |
| 7 🧪 | AI assistant: voice-to-text (browser or server Whisper), AI generation (OpenAI, configurable provider), Telugu/English translation, improve/summarise, validation, review gate before submission (implemented, awaiting your test run) |
| 8 🧪 | ERP integration: mock + generic REST adapter with field mapping, encrypted credentials, validation, duplicate prevention, manual/scheduled sync with retries, ERP dashboard, records and history, drafts via the approval workflow (implemented, awaiting your test run) |
| 9 🧪 | LED gateway: agent (queue, retries, offline outbox, adapter interface), MOCK adapter + simulator, hardware discovery, LED jobs API, LED Operations dashboard — physical controller pending its documentation (implemented, awaiting your test run) |
| 10 🧪 | Mobile app (PWA `/m`), Student/HOD roles, push notifications (Web Push/VAPID → FCM on Android), preferences, offline + sync (implemented, awaiting your test run; physical phone not tested) |
| 11 | Next phase (as you specify) |
