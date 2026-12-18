# Smart Campus LED Platform — Phase 1 Source Code
Every Phase 1 file with its exact path, its purpose and its complete source. This listing was generated from the same files that are in the project zip.
Binary files not printed: `frontend/public/pwa-192.png`, `pwa-512.png`, `apple-touch-icon.png` (PWA icons, included in the zip).

---

## Root

### `README.md`

**Purpose:** Project overview, architecture, PowerShell setup, test guide and the Phase 1 checklist.

````markdown
# Smart Campus Communication & LED Automation Platform

> **One Mobile. Every Campus Screen. Instant Communication.**

A MERN-stack platform (React PWA + Node/Express + MongoDB) that lets authorised college staff publish announcements to the campus's **existing** LED screens through a hardware abstraction layer and an on-campus gateway.

**Current status: Phase 1 (foundation).** The three demo screens are **simulated**: they render in a browser. No physical LED controller is connected, and the app never says otherwise.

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

> **Security note:** Phase 1 exposes **read-only** endpoints only, and none of them return personal data. Phase 2 adds JWT authentication and role-based `authorize()` middleware on the server. No write endpoint will exist without it.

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

npm run seed        # creates demo campus, departments, simulated gateway, 3 demo screens, super admin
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
| 2 | Authentication, users, RBAC |
| 3 | Announcement CRUD |
| 4 | Approval workflow |
| 5 | Socket.IO, live simulator push |
| 6 | Screen management and scheduling |
| 7 | Media uploads and emergency alerts |
| 8 | LED gateway agent and controller adapters |
| 9 | Analytics, monitoring, audit views |
| 10 | Test hardening, security review, deployment |
````

### `verify-phase1.ps1`

**Purpose:** PowerShell end-to-end check that the backend, MongoDB, demo screens, simulator feed and frontend proxy all work together.

```powershell
# Phase 1 end-to-end check: frontend <-> backend <-> MongoDB <-> simulated LED feed.
# Run from the project root while BOTH `npm run dev` processes are running:
#   powershell -ExecutionPolicy Bypass -File .\verify-phase1.ps1

$ErrorActionPreference = 'Stop'
$api = 'http://localhost:5000/api'
$web = 'http://localhost:5173'
$failures = 0

function Pass($msg) { Write-Host "  [PASS] $msg" -ForegroundColor Green }
function Fail($msg) { Write-Host "  [FAIL] $msg" -ForegroundColor Red; $script:failures++ }

Write-Host "`n1. Backend API" -ForegroundColor Cyan
try {
    $health = (Invoke-RestMethod "$api/health").data
    Pass "API is up (status: $($health.status))"
} catch { Fail "Backend not reachable at $api. Run 'npm run dev' in backend."; $health = $null }

Write-Host "`n2. MongoDB" -ForegroundColor Cyan
if ($health -and $health.database -eq 'connected') { Pass 'Database connected' }
else { Fail "Database state: $($health.database). Start MongoDB: Start-Service MongoDB (Admin)" }

Write-Host "`n3. Demo screens (seed data)" -ForegroundColor Cyan
$screens = @()
try {
    $screens = (Invoke-RestMethod "$api/screens?limit=100").data
    if ($screens.Count -ge 3) { Pass "$($screens.Count) screens found: $(($screens | ForEach-Object name) -join ', ')" }
    else { Fail "Only $($screens.Count) screens. Run 'npm run seed' in backend." }
    $fake = $screens | Where-Object { $_.isDemo -and $_.connectionStatus -eq 'online' }
    if ($fake) { Fail 'A demo screen reports online without a heartbeat' } else { Pass 'No demo screen claims to be online' }
} catch { Fail "GET /screens failed: $($_.Exception.Message)" }

Write-Host "`n4. Dashboard summary" -ForegroundColor Cyan
try {
    $sum = (Invoke-RestMethod "$api/dashboard/summary").data
    Pass "Screens total=$($sum.screens.total) online=$($sum.screens.online) unknown=$($sum.screens.unknown); announcements=$($sum.announcements.total)"
} catch { Fail "GET /dashboard/summary failed: $($_.Exception.Message)" }

Write-Host "`n5. Simulated LED feed" -ForegroundColor Cyan
foreach ($s in ($screens | Where-Object { $_.integrationMode -eq 'simulated' })) {
    try {
        $feed = (Invoke-RestMethod "$api/simulator/screens/$($s._id)/content").data
        if ($feed.mode -eq 'simulation') { Pass "$($s.name): feed OK ($($feed.playlist.Count) item(s), tz $($feed.screen.timezone))" }
        else { Fail "$($s.name): unexpected mode '$($feed.mode)'" }
    } catch { Fail "$($s.name): simulator feed failed: $($_.Exception.Message)" }
}

Write-Host "`n6. Frontend + proxy to backend" -ForegroundColor Cyan
try {
    $page = Invoke-WebRequest $web -UseBasicParsing
    if ($page.Content -match '<div id="root">') { Pass "Frontend served at $web" } else { Fail 'Frontend HTML unexpected' }
    $viaProxy = (Invoke-RestMethod "$web/api/health").data
    if ($viaProxy.api -eq 'up') { Pass 'Frontend proxy reaches backend (/api through port 5173)' } else { Fail 'Proxy response unexpected' }
} catch { Fail "Frontend not reachable at $web. Run 'npm run dev' in frontend." }

if ($screens.Count -gt 0) {
    Write-Host "`nOpen a simulated display in your browser:" -ForegroundColor Cyan
    Write-Host "  $web/simulator/$($screens[0]._id)"
}

Write-Host ''
if ($failures -eq 0) { Write-Host 'ALL PHASE 1 CHECKS PASSED' -ForegroundColor Green; exit 0 }
else { Write-Host "$failures CHECK(S) FAILED" -ForegroundColor Red; exit 1 }
```

---

## Backend
**Install and run:**

```powershell
cd backend
npm install
Copy-Item .env.example .env
npm run seed
npm run dev
```

**Test:**

```powershell
cd backend
npm test
Invoke-RestMethod http://localhost:5000/api/health
```

### `backend/.env.example`

**Purpose:** Template for every backend setting. Copy it to .env; no secrets live in the code.

```ini
# Copy this file to .env and fill in real values. Never commit .env.

NODE_ENV=development
PORT=5000

# Local MongoDB (development). For production use your MongoDB Atlas connection string.
MONGODB_URI=mongodb://127.0.0.1:27017/smart_campus_led

# Comma-separated list of allowed frontend origins (no trailing slash)
CORS_ORIGINS=http://localhost:5173

# College timezone (IANA name). Used for scheduling and simulator clocks.
COLLEGE_TIMEZONE=Asia/Kolkata

# Used from Phase 2 (authentication). Generate with:
#   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
JWT_SECRET=replace-with-a-long-random-secret
JWT_EXPIRES_IN=15m

# A screen counts as offline if no heartbeat arrives within this many seconds.
SCREEN_HEARTBEAT_TIMEOUT_SECONDS=90

# Rate limit for /api (requests per 15 minutes per IP)
API_RATE_LIMIT=300

# Used ONLY by `npm run seed` to create the first Super Admin account.
# Password must be at least 10 characters. Remove these after seeding.
SEED_SUPERADMIN_NAME=System Administrator
SEED_SUPERADMIN_EMAIL=admin@college.local
SEED_SUPERADMIN_PASSWORD=
```

### `backend/.gitignore`

**Purpose:** Keeps node_modules, .env and uploads out of Git.

```ini
node_modules/
.env
uploads/
coverage/
*.log
```

### `backend/package.json`

**Purpose:** Backend dependencies and npm scripts (dev, start, seed, test). ES modules enabled with "type": "module".

```json
{
  "name": "smart-campus-led-backend",
  "version": "0.1.0",
  "description": "Smart Campus Communication & LED Automation Platform - backend API",
  "type": "module",
  "main": "src/server.js",
  "private": true,
  "engines": {
    "node": ">=20.11"
  },
  "scripts": {
    "dev": "nodemon src/server.js",
    "start": "node src/server.js",
    "seed": "node scripts/seed.js",
    "test": "node --test --test-concurrency=1"
  },
  "dependencies": {
    "bcryptjs": "^3.0.2",
    "cors": "^2.8.5",
    "dotenv": "^16.5.0",
    "express": "^5.1.0",
    "express-rate-limit": "^7.5.0",
    "helmet": "^8.1.0",
    "jsonwebtoken": "^9.0.2",
    "mongoose": "^8.15.0",
    "morgan": "^1.10.0",
    "socket.io": "^4.8.1"
  },
  "devDependencies": {
    "mongodb-memory-server": "^10.1.4",
    "nodemon": "^3.1.10",
    "supertest": "^7.1.1"
  }
}
```

### `backend/scripts/seed.js`

**Purpose:** Creates demo data: 1 campus, 3 departments, 1 simulated gateway, the 3 demo screens, and a Super Admin taken from .env. Safe to run repeatedly.

```javascript
/**
 * Seeds DEMO data for local development:
 *   - 1 campus, 3 departments
 *   - 1 SIMULATED gateway
 *   - 3 DEMO screens (Main Gate, CSE Department, Auditorium) — simulator only, NOT real hardware
 *   - 1 Super Admin account from SEED_SUPERADMIN_* environment variables (no hardcoded password)
 *
 * Safe to run repeatedly (upserts by code/email).
 * Usage:  npm run seed
 */
import mongoose from 'mongoose';
import { assertValidEnv, env } from '../src/config/env.js';
import { ROLES } from '../src/config/constants.js';
import { AuditLog, Campus, Department, Gateway, Screen, User } from '../src/models/index.js';

async function upsert(Model, filter, values) {
  return Model.findOneAndUpdate(filter, { $set: values }, { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true });
}

async function main() {
  assertValidEnv();
  console.log(`[seed] Connecting to ${env.mongodbUri.replace(/\/\/[^@]*@/, '//***@')}`);
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 8000 });
  await Promise.all([Campus, Department, Gateway, Screen, User, AuditLog].map((m) => m.syncIndexes()));

  const campus = await upsert(Campus, { code: 'MAIN' }, {
    name: 'Main Campus',
    address: 'Demo address — update in Settings',
    timezone: env.collegeTimezone,
  });

  const [cse, ece, admin] = await Promise.all([
    upsert(Department, { campus: campus._id, code: 'CSE' }, { name: 'Computer Science & Engineering' }),
    upsert(Department, { campus: campus._id, code: 'ECE' }, { name: 'Electronics & Communication Engineering' }),
    upsert(Department, { campus: campus._id, code: 'ADMIN' }, { name: 'Administration' }),
  ]);

  const gateway = await upsert(Gateway, { name: 'Demo Simulated Gateway', campus: campus._id }, {
    location: 'Virtual — runs in the browser simulator',
    type: 'simulated',
    isSimulated: true,
    supportedAdapters: ['simulated'],
  });

  const demoScreen = (code, name, building, location, departments, dims) => ({
    filter: { code },
    values: {
      name,
      campus: campus._id,
      building,
      location,
      departments,
      dimensions: dims,
      controller: { brand: 'simulated', model: 'Browser simulator', protocol: 'simulated', notes: 'DEMO RECORD — not a physical device' },
      gateway: gateway._id,
      integrationMode: 'simulated',
      isDemo: true,
      capabilities: { text: true, scrolling: true, image: true, video: true, displayConfirmation: false },
    },
  });

  const screens = [
    demoScreen('MAIN-GATE', 'Main Gate LED', 'Main Gate', 'Entrance arch, facing road', [admin._id], { widthPx: 384, heightPx: 96 }),
    demoScreen('CSE-DEPT', 'CSE Department LED', 'CSE Block', 'Ground floor lobby', [cse._id], { widthPx: 256, heightPx: 128 }),
    demoScreen('AUDITORIUM', 'Auditorium LED', 'Auditorium', 'Stage right wall', [admin._id, cse._id, ece._id], { widthPx: 1920, heightPx: 1080 }),
  ];
  for (const s of screens) await upsert(Screen, s.filter, s.values);

  // Super Admin from env only.
  const email = process.env.SEED_SUPERADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_SUPERADMIN_PASSWORD || '';
  let adminUser = null;
  if (!email || password.length < 10) {
    console.warn('[seed] Skipping Super Admin: set SEED_SUPERADMIN_EMAIL and SEED_SUPERADMIN_PASSWORD (min 10 chars) in .env');
  } else {
    const existing = await User.findOne({ email });
    if (existing) {
      console.log(`[seed] Super Admin ${email} already exists — password NOT changed`);
      adminUser = existing;
    } else {
      adminUser = await User.create({
        name: process.env.SEED_SUPERADMIN_NAME || 'System Administrator',
        email,
        passwordHash: await User.hashPassword(password),
        role: ROLES.SUPER_ADMIN,
        campus: campus._id,
        department: admin._id,
      });
      console.log(`[seed] Created Super Admin ${email}`);
    }
  }

  await AuditLog.create({
    actor: null,
    actorRole: 'system',
    action: 'system.seed',
    entityType: 'System',
    message: 'Demo data seeded: 1 campus, 3 departments, 1 simulated gateway, 3 demo screens',
    metadata: { superAdminCreated: Boolean(adminUser) },
  });

  console.log('[seed] Done. Demo screens are SIMULATED — no physical LED is connected.');
}

main()
  .catch((err) => {
    console.error('[seed] Failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
```

### `backend/src/app.js`

**Purpose:** Builds the Express app: Helmet headers, CORS allow-list, JSON limits, logging, rate limiting, routes and error handling.

```javascript
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import apiRoutes from './routes/index.js';
import { ApiError } from './utils/ApiError.js';

export function createApp() {
  const app = express();

  // Needed behind Render/Nginx so rate limiting sees the real client IP.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmet());

  app.use(
    cors({
      origin(origin, callback) {
        // Allow non-browser clients (curl, gateway) that send no Origin header.
        if (!origin || env.corsOrigins.includes(origin)) return callback(null, true);
        return callback(new ApiError(403, 'CORS_BLOCKED', `Origin ${origin} is not allowed`));
      },
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));

  if (!env.isTest) app.use(morgan(env.isProduction ? 'combined' : 'dev'));

  app.use(
    '/api',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: env.apiRateLimit,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      skip: () => env.isTest,
      message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests, please slow down' } },
    }),
  );

  app.use('/api', apiRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
```

### `backend/src/config/constants.js`

**Purpose:** Single source of truth for roles, categories, statuses, delivery states, controller protocols and regexes.

```javascript
// Single source of truth for enums shared by models, validation and (later) the frontend.

export const ROLES = Object.freeze({
  SUPER_ADMIN: 'super_admin',
  PRINCIPAL: 'principal',
  FACULTY: 'faculty', // Faculty / Staff
  LED_OPERATOR: 'led_operator',
  VIEWER: 'viewer',
});
export const ROLE_VALUES = Object.values(ROLES);

export const ANNOUNCEMENT_CATEGORIES = Object.freeze([
  'examination',
  'holidays',
  'college_events',
  'placements',
  'department_notices',
  'general',
  'emergency',
]);

export const ANNOUNCEMENT_STATUS = Object.freeze({
  DRAFT: 'draft',
  PENDING_APPROVAL: 'pending_approval',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  SCHEDULED: 'scheduled',
  PUBLISHED: 'published',
  EXPIRED: 'expired',
  ARCHIVED: 'archived',
});
export const ANNOUNCEMENT_STATUS_VALUES = Object.values(ANNOUNCEMENT_STATUS);

export const PRIORITIES = Object.freeze(['low', 'normal', 'high', 'emergency']);
// Numeric weight used for ordering (higher shows first)
export const PRIORITY_WEIGHT = Object.freeze({ low: 1, normal: 2, high: 3, emergency: 100 });

export const CONTENT_TYPES = Object.freeze(['scrolling_text', 'static_text', 'image', 'video']);
export const ANIMATIONS = Object.freeze(['none', 'scroll_left', 'scroll_right', 'fade', 'blink']);

// Publishing delivery states. A backend 200 OK is NOT physical display confirmation.
export const DELIVERY_STATES = Object.freeze({
  QUEUED: 'queued',
  SENT_TO_GATEWAY: 'sent_to_gateway',
  ACCEPTED_BY_CONTROLLER: 'accepted_by_controller',
  DISPLAY_CONFIRMED: 'display_confirmed',
  FAILED: 'failed',
  UNKNOWN: 'unknown',
});
export const DELIVERY_STATE_VALUES = Object.values(DELIVERY_STATES);

export const CONNECTION_STATUS = Object.freeze(['online', 'offline', 'unknown']);

// "simulated" = rendered in the browser simulator only. "hardware" = real controller via a gateway adapter.
export const INTEGRATION_MODES = Object.freeze(['simulated', 'hardware']);

// Controller brand is informational metadata. An adapter exists ONLY for "simulated" until
// a vendor's documented API/SDK/protocol is obtained and an adapter is written for it.
export const CONTROLLER_BRANDS = Object.freeze(['simulated', 'unknown', 'novastar', 'colorlight', 'huidu', 'linsn', 'onbon', 'other']);
export const CONTROLLER_PROTOCOLS = Object.freeze([
  'simulated',
  'unknown',
  'lan_http',
  'lan_tcp',
  'vendor_sdk',
  'usb_file', // USB stick / file copy only — requires technician-assisted workflow
  'other',
]);

export const GATEWAY_TYPES = Object.freeze(['simulated', 'raspberry_pi', 'pc', 'other']);

export const MEDIA_KINDS = Object.freeze(['image', 'video']);
export const ALLOWED_MEDIA_MIME = Object.freeze({
  'image/jpeg': 'image',
  'image/png': 'image',
  'image/webp': 'image',
  'image/gif': 'image',
  'video/mp4': 'video',
  'video/webm': 'video',
});

export const APPROVAL_ACTIONS = Object.freeze(['submitted', 'approved', 'rejected', 'resubmitted', 'emergency_authorized', 'withdrawn']);

export const NOTIFICATION_TYPES = Object.freeze([
  'announcement_submitted',
  'announcement_approved',
  'announcement_rejected',
  'announcement_published',
  'publish_failed',
  'screen_offline',
  'screen_online',
  'emergency_alert',
  'system',
]);

export const RECURRENCE_TYPES = Object.freeze(['none', 'daily', 'weekly']);

export const HEX_COLOR_REGEX = /^#(?:[0-9a-fA-F]{3}){1,2}$/;
export const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
export const DATE_YMD_REGEX = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
```

### `backend/src/config/db.js`

**Purpose:** MongoDB connection with exponential-backoff retry, plus helpers that report connection state.

```javascript
import mongoose from 'mongoose';
import { env } from './env.js';

mongoose.set('strictQuery', true);

const STATE_NAMES = ['disconnected', 'connected', 'connecting', 'disconnecting'];

export function getDbState() {
  return STATE_NAMES[mongoose.connection.readyState] || 'unknown';
}

export function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

let listenersAttached = false;
function attachListeners() {
  if (listenersAttached) return;
  listenersAttached = true;
  mongoose.connection.on('connected', () => console.log('[db] MongoDB connected'));
  mongoose.connection.on('disconnected', () => console.warn('[db] MongoDB disconnected'));
  mongoose.connection.on('reconnected', () => console.log('[db] MongoDB reconnected'));
  mongoose.connection.on('error', (err) => console.error('[db] MongoDB error:', err.message));
}

/**
 * Connect to MongoDB, retrying with exponential backoff.
 * The HTTP server keeps running while this retries; DB-backed routes answer 503 until connected.
 */
export async function connectWithRetry(uri = env.mongodbUri, { maxDelayMs = 30000 } = {}) {
  attachListeners();
  let attempt = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    attempt += 1;
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
      return mongoose.connection;
    } catch (err) {
      const delay = Math.min(1000 * 2 ** (attempt - 1), maxDelayMs);
      console.error(`[db] Connection attempt ${attempt} failed: ${err.message}. Retrying in ${delay / 1000}s`);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
}

export async function disconnectDb() {
  await mongoose.disconnect();
}
```

### `backend/src/config/env.js`

**Purpose:** Reads and validates environment variables. Refuses to start in production with weak secrets or an invalid timezone.

```javascript
import 'dotenv/config';

function int(value, fallback) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

function isValidTimezone(tz) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

// `node --test` sets NODE_TEST_CONTEXT in test processes; treat that as the test environment
// even if a local .env says NODE_ENV=development.
const nodeEnv = process.env.NODE_TEST_CONTEXT ? 'test' : process.env.NODE_ENV || 'development';

export const env = Object.freeze({
  nodeEnv,
  isProduction: nodeEnv === 'production',
  isTest: nodeEnv === 'test',
  port: int(process.env.PORT, 5000),
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/smart_campus_led',
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean),
  collegeTimezone: process.env.COLLEGE_TIMEZONE || 'Asia/Kolkata',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '15m',
  screenHeartbeatTimeoutSeconds: int(process.env.SCREEN_HEARTBEAT_TIMEOUT_SECONDS, 90),
  apiRateLimit: int(process.env.API_RATE_LIMIT, 300),
});

/**
 * Fail fast on configuration that would make the system unsafe or broken.
 * Called once at server start (not on import, so tests can load modules freely).
 */
export function assertValidEnv() {
  const problems = [];
  if (!isValidTimezone(env.collegeTimezone)) {
    problems.push(`COLLEGE_TIMEZONE "${env.collegeTimezone}" is not a valid IANA timezone`);
  }
  if (env.isProduction) {
    if (!process.env.MONGODB_URI) problems.push('MONGODB_URI is required in production');
    if (!env.jwtSecret || env.jwtSecret.length < 32 || env.jwtSecret.startsWith('replace-')) {
      problems.push('JWT_SECRET must be set to a random value of at least 32 characters in production');
    }
    if (env.corsOrigins.some((o) => o === '*')) {
      problems.push('CORS_ORIGINS must list explicit origins in production (no "*")');
    }
  }
  if (problems.length) {
    const msg = `Invalid environment configuration:\n - ${problems.join('\n - ')}`;
    throw new Error(msg);
  }
}

export { isValidTimezone };
```

### `backend/src/controllers/dashboard.controller.js`

**Purpose:** GET /api/dashboard/summary. Screen, gateway, announcement and schedule counts, recent activity, system health.

```javascript
import { getDbState } from '../config/db.js';
import { ANNOUNCEMENT_STATUS } from '../config/constants.js';
import { Announcement, AuditLog, Gateway, Schedule, Screen } from '../models/index.js';
import { effectiveConnectionStatus } from '../services/screenStatus.js';
import { ok } from '../utils/apiResponse.js';

export async function getDashboardSummary(_req, res) {
  const now = new Date();

  const [screens, gateways, totalAnnouncements, pending, published, scheduled, recentActivity] = await Promise.all([
    Screen.find({ isActive: true }).select('lastHeartbeatAt integrationMode isDemo').lean(),
    Gateway.find({ isActive: true }).select('lastHeartbeatAt isSimulated').lean(),
    Announcement.countDocuments({}),
    Announcement.countDocuments({ status: ANNOUNCEMENT_STATUS.PENDING_APPROVAL }),
    Announcement.countDocuments({ status: ANNOUNCEMENT_STATUS.PUBLISHED }),
    Schedule.countDocuments({ isActive: true }),
    AuditLog.find({})
      .sort({ createdAt: -1 })
      .limit(10)
      .populate({ path: 'actor', select: 'name role' })
      .lean(),
  ]);

  const screenCounts = { total: screens.length, online: 0, offline: 0, unknown: 0, simulated: 0, hardware: 0, demo: 0 };
  for (const s of screens) {
    screenCounts[effectiveConnectionStatus(s, now)] += 1;
    screenCounts[s.integrationMode] += 1;
    if (s.isDemo) screenCounts.demo += 1;
  }

  const gatewayCounts = { total: gateways.length, online: 0, offline: 0, unknown: 0 };
  for (const g of gateways) gatewayCounts[effectiveConnectionStatus(g, now)] += 1;

  return ok(res, {
    screens: screenCounts,
    gateways: gatewayCounts,
    announcements: { total: totalAnnouncements, pendingApproval: pending, published },
    schedules: { active: scheduled },
    recentActivity: recentActivity.map((a) => ({
      id: a._id,
      action: a.action,
      entityType: a.entityType,
      message: a.message,
      outcome: a.outcome,
      actor: a.actor ? { name: a.actor.name, role: a.actor.role } : { name: 'System', role: 'system' },
      at: a.createdAt,
    })),
    systemHealth: {
      api: 'up',
      database: getDbState(),
      uptimeSeconds: Math.round(process.uptime()),
    },
    generatedAt: now.toISOString(),
  });
}
```

### `backend/src/controllers/health.controller.js`

**Purpose:** GET /api/health. Reports API and database status; works even when MongoDB is down.

```javascript
import { getDbState } from '../config/db.js';
import { ok } from '../utils/apiResponse.js';

const startedAt = new Date();

export function getHealth(_req, res) {
  const db = getDbState();
  return ok(res, {
    status: db === 'connected' ? 'ok' : 'degraded',
    api: 'up',
    database: db,
    uptimeSeconds: Math.round(process.uptime()),
    startedAt: startedAt.toISOString(),
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version || '0.1.0',
  });
}
```

### `backend/src/controllers/screens.controller.js`

**Purpose:** GET /api/screens (paginated, searchable, filterable), /api/screens/:id and /api/screens/:id/status.

```javascript
import { CONNECTION_STATUS, INTEGRATION_MODES } from '../config/constants.js';
import { env } from '../config/env.js';
import { Screen } from '../models/index.js';
import { effectiveConnectionStatus, statusNote, toScreenDTO } from '../services/screenStatus.js';
import { ApiError } from '../utils/ApiError.js';
import { ok, paginationMeta, parsePagination } from '../utils/apiResponse.js';
import { assertObjectId, pickEnum } from '../utils/validators.js';

const POPULATE = [
  { path: 'campus', select: 'name code timezone' },
  { path: 'departments', select: 'name code' },
  { path: 'gateway', select: 'name status lastHeartbeatAt isSimulated type' },
];

export async function listScreens(req, res) {
  const pg = parsePagination(req.query);
  const filter = { isActive: true };

  if (req.query.campus) filter.campus = assertObjectId(req.query.campus, 'campus');
  if (req.query.department) filter.departments = assertObjectId(req.query.department, 'department');
  const mode = pickEnum(req.query.integrationMode, INTEGRATION_MODES);
  if (mode) filter.integrationMode = mode;
  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    const safe = req.query.search.trim().slice(0, 50).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [{ name: new RegExp(safe, 'i') }, { building: new RegExp(safe, 'i') }, { code: new RegExp(safe, 'i') }];
  }

  const now = new Date();
  // Status is derived from heartbeat age (see screenStatus.js), so translate it into a time filter.
  const status = pickEnum(req.query.status, CONNECTION_STATUS);
  if (status) {
    const cutoff = new Date(now.getTime() - env.screenHeartbeatTimeoutSeconds * 1000);
    if (status === 'unknown') filter.lastHeartbeatAt = null;
    if (status === 'online') filter.lastHeartbeatAt = { $gte: cutoff };
    if (status === 'offline') filter.lastHeartbeatAt = { $lt: cutoff, $ne: null };
  }

  const [items, total] = await Promise.all([
    Screen.find(filter).populate(POPULATE).sort({ name: 1 }).skip(pg.skip).limit(pg.limit),
    Screen.countDocuments(filter),
  ]);

  return ok(res, items.map((s) => toScreenDTO(s, now)), paginationMeta(pg, total));
}

export async function getScreen(req, res) {
  assertObjectId(req.params.id);
  const screen = await Screen.findById(req.params.id).populate(POPULATE);
  if (!screen) throw ApiError.notFound('Screen not found');
  return ok(res, toScreenDTO(screen));
}

export async function getScreenStatus(req, res) {
  assertObjectId(req.params.id);
  const screen = await Screen.findById(req.params.id)
    .select('name code integrationMode isDemo lastHeartbeatAt lastStatusChangeAt lastSuccessfulDeliveryAt gateway controller capabilities')
    .populate({ path: 'gateway', select: 'name status lastHeartbeatAt isSimulated' })
    .lean();
  if (!screen) throw ApiError.notFound('Screen not found');

  return ok(res, {
    screenId: screen._id,
    name: screen.name,
    code: screen.code,
    integrationMode: screen.integrationMode,
    isDemo: screen.isDemo,
    connectionStatus: effectiveConnectionStatus(screen),
    lastHeartbeatAt: screen.lastHeartbeatAt,
    lastStatusChangeAt: screen.lastStatusChangeAt,
    lastSuccessfulDeliveryAt: screen.lastSuccessfulDeliveryAt,
    gateway: screen.gateway
      ? {
          id: screen.gateway._id,
          name: screen.gateway.name,
          status: effectiveConnectionStatus(screen.gateway),
          isSimulated: screen.gateway.isSimulated,
        }
      : null,
    displayConfirmationSupported: Boolean(screen.capabilities?.displayConfirmation),
    note: statusNote(screen),
    checkedAt: new Date().toISOString(),
  });
}
```

### `backend/src/controllers/simulator.controller.js`

**Purpose:** GET /api/simulator/screens/:id/content. Playlist for the browser simulator; refuses hardware screens.

```javascript
import { env } from '../config/env.js';
import { ANNOUNCEMENT_STATUS, PRIORITY_WEIGHT } from '../config/constants.js';
import { Announcement, Screen } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { ok } from '../utils/apiResponse.js';
import { assertObjectId } from '../utils/validators.js';

/**
 * Content feed for the BROWSER LED SIMULATOR only.
 * Only screens with integrationMode "simulated" are served here, so a simulator tab can never be
 * mistaken for a real hardware delivery path.
 */
export async function getSimulatorContent(req, res) {
  assertObjectId(req.params.id);
  const screen = await Screen.findById(req.params.id)
    .select('name code integrationMode isDemo dimensions campus building location')
    .populate({ path: 'campus', select: 'name timezone' })
    .lean();
  if (!screen) throw ApiError.notFound('Screen not found');
  if (screen.integrationMode !== 'simulated') {
    throw ApiError.conflict('This screen uses hardware integration and cannot be rendered by the simulator');
  }

  const now = new Date();
  const candidates = await Announcement.find({
    status: ANNOUNCEMENT_STATUS.PUBLISHED,
    targetScreens: screen._id,
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
  })
    .select('title category priority contentType content displaySettings isEmergency publishedAt expiresAt')
    .populate({ path: 'content.media', select: 'kind mimeType storedName' })
    .sort({ publishedAt: -1 })
    .limit(20)
    .lean();

  // Emergency first, then priority, then most recent.
  candidates.sort(
    (a, b) =>
      Number(b.isEmergency) - Number(a.isEmergency) ||
      (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0) ||
      new Date(b.publishedAt) - new Date(a.publishedAt),
  );

  return ok(res, {
    mode: 'simulation',
    screen: {
      id: screen._id,
      name: screen.name,
      code: screen.code,
      isDemo: screen.isDemo,
      building: screen.building,
      location: screen.location,
      dimensions: screen.dimensions,
      timezone: screen.campus?.timezone || env.collegeTimezone,
    },
    // Rotation playlist; empty until announcements are published (Phase 3–5).
    playlist: candidates,
    serverTime: now.toISOString(),
  });
}
```

### `backend/src/middleware/errorHandler.js`

**Purpose:** 404 handler plus a central error handler that turns every error into the standard JSON envelope.

```javascript
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { fail } from '../utils/apiResponse.js';

export function notFound(req, _res, next) {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (err instanceof ApiError) {
    return fail(res, err.statusCode, err.code, err.message, err.details);
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return fail(res, 400, 'VALIDATION_ERROR', 'Validation failed', details);
  }

  if (err instanceof mongoose.Error.CastError) {
    return fail(res, 400, 'BAD_REQUEST', `Invalid value for ${err.path}`);
  }

  if (err?.code === 11000) {
    const fields = Object.keys(err.keyValue || {});
    return fail(res, 409, 'DUPLICATE', `A record with this ${fields.join(', ') || 'value'} already exists`);
  }

  if (err?.type === 'entity.parse.failed') {
    return fail(res, 400, 'BAD_REQUEST', 'Malformed JSON body');
  }
  if (err?.type === 'entity.too.large') {
    return fail(res, 413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
  }

  if (err?.name === 'MongoServerSelectionError' || err?.name === 'MongoNetworkError') {
    return fail(res, 503, 'SERVICE_UNAVAILABLE', 'Database is unavailable');
  }

  console.error('[error]', req.method, req.originalUrl, err);
  return fail(
    res,
    500,
    'INTERNAL_ERROR',
    env.isProduction ? 'Something went wrong' : err?.message || 'Unknown error',
  );
}
```

### `backend/src/middleware/requireDb.js`

**Purpose:** Returns 503 immediately when MongoDB is disconnected instead of hanging.

```javascript
import { isDbConnected } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';

/** Return 503 quickly instead of hanging when MongoDB is unavailable. */
export function requireDb(_req, _res, next) {
  if (!isDbConnected()) {
    return next(ApiError.unavailable('Database is not connected. Please try again shortly.'));
  }
  return next();
}
```

### `backend/src/models/Announcement.js`

**Purpose:** Announcement model: content, display settings, target screens, workflow trail (created/approved/rejected/published), emergency rules, duplicate-detection hash.

```javascript
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {
  ANIMATIONS,
  ANNOUNCEMENT_CATEGORIES,
  ANNOUNCEMENT_STATUS,
  ANNOUNCEMENT_STATUS_VALUES,
  CONTENT_TYPES,
  HEX_COLOR_REGEX,
  PRIORITIES,
} from '../config/constants.js';
import { softDeletePlugin } from './plugins/softDelete.js';

const { Schema } = mongoose;

const displaySettingsSchema = new Schema(
  {
    textColor: { type: String, default: '#FFD400', match: [HEX_COLOR_REGEX, 'textColor must be a hex color'] },
    backgroundColor: { type: String, default: '#000000', match: [HEX_COLOR_REGEX, 'backgroundColor must be a hex color'] },
    fontSizePx: { type: Number, default: 48, min: 8, max: 400 },
    fontWeight: { type: String, enum: ['normal', 'bold'], default: 'bold' },
    animation: { type: String, enum: ANIMATIONS, default: 'scroll_left' },
    scrollSpeed: { type: Number, default: 5, min: 1, max: 10 }, // 1 = slowest
    durationSeconds: { type: Number, default: 30, min: 3, max: 3600 }, // per rotation slot
    textAlign: { type: String, enum: ['left', 'center', 'right'], default: 'center' },
  },
  { _id: false },
);

const announcementSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 150 },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    category: { type: String, enum: ANNOUNCEMENT_CATEGORIES, required: true, default: 'general' },
    priority: { type: String, enum: PRIORITIES, default: 'normal' },
    contentType: { type: String, enum: CONTENT_TYPES, required: true, default: 'scrolling_text' },
    content: {
      text: { type: String, trim: true, maxlength: 1000, default: '' },
      media: { type: Schema.Types.ObjectId, ref: 'Media', default: null },
    },
    displaySettings: { type: displaySettingsSchema, default: () => ({}) },
    targetScreens: [{ type: Schema.Types.ObjectId, ref: 'Screen' }],
    department: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
    campus: { type: Schema.Types.ObjectId, ref: 'Campus', default: null },

    status: { type: String, enum: ANNOUNCEMENT_STATUS_VALUES, default: ANNOUNCEMENT_STATUS.DRAFT, index: true },

    // Workflow trail (detailed history lives in ApprovalLog / AuditLog)
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    submittedAt: { type: Date, default: null },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    rejectedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    rejectedAt: { type: Date, default: null },
    rejectionReason: { type: String, trim: true, maxlength: 500, default: '' },
    publishedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    publishedAt: { type: Date, default: null },

    // Emergency handling
    isEmergency: { type: Boolean, default: false },
    emergencyAuthorizedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    emergencyAuthorizedAt: { type: Date, default: null },

    expiresAt: { type: Date, default: null },
    // Used to detect duplicate submissions from the same author.
    contentHash: { type: String, index: true },
    revision: { type: Number, default: 1 },
  },
  { timestamps: true },
);

announcementSchema.index({ status: 1, priority: 1, publishedAt: -1 });
announcementSchema.index({ targetScreens: 1, status: 1 });
announcementSchema.index({ createdBy: 1, createdAt: -1 });
announcementSchema.index({ department: 1, createdAt: -1 });
announcementSchema.index({ title: 'text', description: 'text' });

export function computeContentHash({ title, contentType, content }) {
  const basis = JSON.stringify({
    t: (title || '').trim().toLowerCase(),
    ct: contentType,
    tx: (content?.text || '').trim().toLowerCase(),
    m: content?.media ? String(content.media) : null,
  });
  return crypto.createHash('sha256').update(basis).digest('hex');
}

announcementSchema.pre('validate', function validateContent() {
  const isText = this.contentType === 'scrolling_text' || this.contentType === 'static_text';
  if (isText && !this.content?.text) {
    this.invalidate('content.text', 'Text is required for text announcements');
  }
  if (!isText && !this.content?.media) {
    this.invalidate('content.media', 'A media file is required for image/video announcements');
  }
  // Emergency category and emergency flag must agree.
  if (this.category === 'emergency' || this.isEmergency) {
    this.isEmergency = true;
    this.category = 'emergency';
    this.priority = 'emergency';
  } else if (this.priority === 'emergency') {
    this.invalidate('priority', 'Emergency priority is only allowed for emergency alerts');
  }
  if (this.expiresAt && this.publishedAt && this.expiresAt <= this.publishedAt) {
    this.invalidate('expiresAt', 'expiresAt must be after publishedAt');
  }
  if (this.status === ANNOUNCEMENT_STATUS.REJECTED && !this.rejectionReason) {
    this.invalidate('rejectionReason', 'A rejection reason is required');
  }
  this.contentHash = computeContentHash(this);
});

announcementSchema.plugin(softDeletePlugin);

export const Announcement = mongoose.models.Announcement || mongoose.model('Announcement', announcementSchema);
```

### `backend/src/models/ApprovalLog.js`

**Purpose:** Append-only history of submit/approve/reject actions.

```javascript
import mongoose from 'mongoose';
import { ANNOUNCEMENT_STATUS_VALUES, APPROVAL_ACTIONS, ROLE_VALUES } from '../config/constants.js';
import { makeAppendOnly } from './plugins/appendOnly.js';

const { Schema } = mongoose;

const approvalLogSchema = new Schema(
  {
    announcement: { type: Schema.Types.ObjectId, ref: 'Announcement', required: true },
    action: { type: String, enum: APPROVAL_ACTIONS, required: true },
    actor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    actorRole: { type: String, enum: ROLE_VALUES, required: true },
    fromStatus: { type: String, enum: ANNOUNCEMENT_STATUS_VALUES, required: true },
    toStatus: { type: String, enum: ANNOUNCEMENT_STATUS_VALUES, required: true },
    reason: { type: String, trim: true, maxlength: 500, default: '' },
    revision: { type: Number, default: 1 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

approvalLogSchema.index({ announcement: 1, createdAt: -1 });
approvalLogSchema.index({ actor: 1, createdAt: -1 });
makeAppendOnly(approvalLogSchema);

export const ApprovalLog = mongoose.models.ApprovalLog || mongoose.model('ApprovalLog', approvalLogSchema);
```

### `backend/src/models/AuditLog.js`

**Purpose:** Append-only record of who did what.

```javascript
import mongoose from 'mongoose';
import { makeAppendOnly } from './plugins/appendOnly.js';

const { Schema } = mongoose;

const auditLogSchema = new Schema(
  {
    actor: { type: Schema.Types.ObjectId, ref: 'User', default: null }, // null = system
    actorRole: { type: String, default: 'system' },
    action: { type: String, required: true, trim: true, maxlength: 80 }, // e.g. "announcement.approve"
    entityType: { type: String, required: true, trim: true, maxlength: 40 },
    entityId: { type: Schema.Types.ObjectId, default: null },
    outcome: { type: String, enum: ['success', 'failure', 'denied'], default: 'success' },
    message: { type: String, trim: true, maxlength: 500, default: '' },
    metadata: { type: Schema.Types.Mixed, default: {} },
    ip: { type: String, default: null },
    userAgent: { type: String, maxlength: 300, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ actor: 1, createdAt: -1 });
auditLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });
makeAppendOnly(auditLogSchema);

export const AuditLog = mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema);
```

### `backend/src/models/Campus.js`

**Purpose:** Campus model with a validated IANA timezone (default Asia/Kolkata).

```javascript
import mongoose from 'mongoose';
import { isValidTimezone } from '../config/env.js';
import { softDeletePlugin } from './plugins/softDelete.js';

const { Schema } = mongoose;

const campusSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 150 },
    code: { type: String, required: true, trim: true, uppercase: true, match: [/^[A-Z0-9_-]{2,20}$/, 'Invalid campus code'] },
    address: { type: String, trim: true, maxlength: 300, default: '' },
    timezone: {
      type: String,
      required: true,
      default: 'Asia/Kolkata',
      validate: { validator: isValidTimezone, message: (p) => `"${p.value}" is not a valid IANA timezone` },
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

campusSchema.index({ code: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });
campusSchema.plugin(softDeletePlugin);

export const Campus = mongoose.models.Campus || mongoose.model('Campus', campusSchema);
```

### `backend/src/models/Department.js`

**Purpose:** Department model, unique per campus.

```javascript
import mongoose from 'mongoose';
import { softDeletePlugin } from './plugins/softDelete.js';

const { Schema } = mongoose;

const departmentSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 150 },
    code: { type: String, required: true, trim: true, uppercase: true, match: [/^[A-Z0-9_-]{2,20}$/, 'Invalid department code'] },
    campus: { type: Schema.Types.ObjectId, ref: 'Campus', required: true },
    head: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

departmentSchema.index({ campus: 1, code: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });
departmentSchema.plugin(softDeletePlugin);

export const Department = mongoose.models.Department || mongoose.model('Department', departmentSchema);
```

### `backend/src/models/Gateway.js`

**Purpose:** On-campus gateway device. Stores only a hash of its API key.

```javascript
import mongoose from 'mongoose';
import { CONNECTION_STATUS, GATEWAY_TYPES } from '../config/constants.js';
import { softDeletePlugin } from './plugins/softDelete.js';

const { Schema } = mongoose;

/**
 * A Gateway is a small computer on the college LAN (e.g. Raspberry Pi) that keeps an OUTBOUND
 * connection to the cloud backend and talks to local LED controllers through vendor adapters.
 * Gateway "online" means the gateway is reachable — it does NOT mean any LED is displaying content.
 */
const gatewaySchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    campus: { type: Schema.Types.ObjectId, ref: 'Campus', required: true },
    location: { type: String, trim: true, maxlength: 200, default: '' },
    type: { type: String, enum: GATEWAY_TYPES, default: 'simulated' },
    isSimulated: { type: Boolean, default: true },
    status: { type: String, enum: CONNECTION_STATUS, default: 'unknown' },
    lastHeartbeatAt: { type: Date, default: null },
    lastSeenIp: { type: String, default: null },
    softwareVersion: { type: String, trim: true, maxlength: 40, default: '' },
    // Gateway authenticates with an API key; only a hash is stored (Phase 8).
    apiKeyHash: { type: String, select: false, default: null },
    apiKeyPrefix: { type: String, default: null }, // first chars, for identification in UI only
    supportedAdapters: [{ type: String, trim: true, maxlength: 40 }],
    isActive: { type: Boolean, default: true },
    registeredBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.apiKeyHash;
        delete ret.__v;
        return ret;
      },
    },
  },
);

gatewaySchema.index({ campus: 1, status: 1 });
gatewaySchema.index({ apiKeyPrefix: 1 }, { sparse: true });
gatewaySchema.plugin(softDeletePlugin);

export const Gateway = mongoose.models.Gateway || mongoose.model('Gateway', gatewaySchema);
```

### `backend/src/models/Media.js`

**Purpose:** Uploaded image/video metadata: MIME allow-list, size limits, random stored names.

```javascript
import mongoose from 'mongoose';
import { ALLOWED_MEDIA_MIME, MEDIA_KINDS } from '../config/constants.js';
import { softDeletePlugin } from './plugins/softDelete.js';

const { Schema } = mongoose;

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB

const mediaSchema = new Schema(
  {
    originalName: { type: String, required: true, trim: true, maxlength: 255 },
    // Server-generated random file name; never derived from user input.
    storedName: { type: String, required: true, match: [/^[a-f0-9]{32}\.[a-z0-9]{2,5}$/, 'Invalid stored name'] },
    mimeType: {
      type: String,
      required: true,
      enum: { values: Object.keys(ALLOWED_MEDIA_MIME), message: 'File type "{VALUE}" is not allowed' },
    },
    kind: { type: String, enum: MEDIA_KINDS, required: true },
    sizeBytes: { type: Number, required: true, min: 1 },
    checksumSha256: { type: String, required: true, match: /^[a-f0-9]{64}$/ },
    width: { type: Number, min: 1, default: null },
    height: { type: Number, min: 1, default: null },
    durationSeconds: { type: Number, min: 0, default: null },
    storage: {
      provider: { type: String, enum: ['local', 's3', 'cloudinary'], default: 'local' },
      // Private path/key — never exposed directly to clients.
      key: { type: String, required: true, select: false },
    },
    visibility: { type: String, enum: ['private', 'internal'], default: 'internal' },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    department: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
  },
  { timestamps: true },
);

mediaSchema.index({ storedName: 1 }, { unique: true });
mediaSchema.index({ uploadedBy: 1, createdAt: -1 });
mediaSchema.index({ checksumSha256: 1 });

mediaSchema.pre('validate', function enforceKindAndSize() {
  const expectedKind = ALLOWED_MEDIA_MIME[this.mimeType];
  if (expectedKind && this.kind !== expectedKind) {
    this.invalidate('kind', `kind must be "${expectedKind}" for ${this.mimeType}`);
  }
  const limit = this.kind === 'video' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (this.sizeBytes > limit) {
    this.invalidate('sizeBytes', `File exceeds the ${Math.round(limit / 1024 / 1024)} MB limit for ${this.kind}`);
  }
});

mediaSchema.plugin(softDeletePlugin);

export const Media = mongoose.models.Media || mongoose.model('Media', mediaSchema);
```

### `backend/src/models/Notification.js`

**Purpose:** In-app notifications, auto-deleted after 90 days.

```javascript
import mongoose from 'mongoose';
import { NOTIFICATION_TYPES } from '../config/constants.js';

const { Schema } = mongoose;

const notificationSchema = new Schema(
  {
    recipient: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    title: { type: String, required: true, trim: true, maxlength: 150 },
    message: { type: String, trim: true, maxlength: 500, default: '' },
    link: { type: String, trim: true, maxlength: 300, default: '' }, // in-app route, e.g. /announcements/:id
    entityType: { type: String, maxlength: 40, default: null },
    entityId: { type: Schema.Types.ObjectId, default: null },
    isRead: { type: Boolean, default: false },
    readAt: { type: Date, default: null },
  },
  { timestamps: true },
);

notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });
// Auto-remove notifications after 90 days.
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

export const Notification = mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
```

### `backend/src/models/PublishingLog.js`

**Purpose:** Per-screen publish attempts with evidence-based delivery states (queued → sent → accepted → confirmed / failed / unknown).

```javascript
import mongoose from 'mongoose';
import { DELIVERY_STATE_VALUES, DELIVERY_STATES } from '../config/constants.js';

const { Schema } = mongoose;

/**
 * One document per (announcement × screen) publish attempt.
 * `state` only advances on evidence: e.g. "accepted_by_controller" requires an adapter-reported
 * acknowledgement, and "display_confirmed" requires a controller that supports confirmation.
 * Unlike other logs, state transitions are appended to `stateHistory` (the doc itself is updated).
 */
const stateEntrySchema = new Schema(
  {
    state: { type: String, enum: DELIVERY_STATE_VALUES, required: true },
    at: { type: Date, required: true, default: Date.now },
    detail: { type: String, maxlength: 500, default: '' },
  },
  { _id: false },
);

const publishingLogSchema = new Schema(
  {
    attemptId: { type: String, required: true }, // idempotency key shared with the gateway
    announcement: { type: Schema.Types.ObjectId, ref: 'Announcement', required: true },
    screen: { type: Schema.Types.ObjectId, ref: 'Screen', required: true },
    gateway: { type: Schema.Types.ObjectId, ref: 'Gateway', default: null },
    initiatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null }, // null = scheduler
    trigger: { type: String, enum: ['manual', 'schedule', 'emergency', 'retry'], default: 'manual' },
    isSimulated: { type: Boolean, required: true },
    adapter: { type: String, maxlength: 40, default: '' },
    state: { type: String, enum: DELIVERY_STATE_VALUES, default: DELIVERY_STATES.QUEUED },
    stateHistory: { type: [stateEntrySchema], default: () => [{ state: DELIVERY_STATES.QUEUED, at: new Date() }] },
    retryCount: { type: Number, default: 0, min: 0 },
    nextRetryAt: { type: Date, default: null },
    errorCode: { type: String, maxlength: 60, default: '' },
    errorMessage: { type: String, maxlength: 1000, default: '' },
    // Sanitized response summary from the adapter (never raw credentials).
    controllerResponse: { type: Schema.Types.Mixed, default: null },
  },
  { timestamps: true },
);

publishingLogSchema.index({ attemptId: 1, screen: 1 }, { unique: true });
publishingLogSchema.index({ screen: 1, createdAt: -1 });
publishingLogSchema.index({ announcement: 1, createdAt: -1 });
publishingLogSchema.index({ state: 1, nextRetryAt: 1 });

publishingLogSchema.methods.transition = function transition(state, detail = '') {
  if (!DELIVERY_STATE_VALUES.includes(state)) throw new Error(`Unknown delivery state "${state}"`);
  this.state = state;
  this.stateHistory.push({ state, at: new Date(), detail });
  return this;
};

export const PublishingLog = mongoose.models.PublishingLog || mongoose.model('PublishingLog', publishingLogSchema);
```

### `backend/src/models/Schedule.js`

**Purpose:** Timezone-aware display schedules, with date/time validation and conflict lookup.

```javascript
import mongoose from 'mongoose';
import { DATE_YMD_REGEX, RECURRENCE_TYPES, TIME_HHMM_REGEX } from '../config/constants.js';
import { isValidTimezone } from '../config/env.js';
import { schedulesConflict } from '../utils/scheduleOverlap.js';
import { softDeletePlugin } from './plugins/softDelete.js';

const { Schema } = mongoose;

const scheduleSchema = new Schema(
  {
    announcement: { type: Schema.Types.ObjectId, ref: 'Announcement', required: true },
    screens: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Screen' }],
      validate: { validator: (v) => Array.isArray(v) && v.length > 0, message: 'At least one screen is required' },
    },
    timezone: {
      type: String,
      required: true,
      default: 'Asia/Kolkata',
      validate: { validator: isValidTimezone, message: (p) => `"${p.value}" is not a valid IANA timezone` },
    },
    // Wall-clock values in `timezone`. Stored as strings to avoid DST/UTC conversion bugs.
    startDate: { type: String, required: true, match: [DATE_YMD_REGEX, 'startDate must be YYYY-MM-DD'] },
    endDate: { type: String, required: true, match: [DATE_YMD_REGEX, 'endDate must be YYYY-MM-DD'] },
    startTime: { type: String, required: true, match: [TIME_HHMM_REGEX, 'startTime must be HH:mm'] },
    endTime: { type: String, required: true, match: [TIME_HHMM_REGEX, 'endTime must be HH:mm'] },
    recurrence: {
      type: { type: String, enum: RECURRENCE_TYPES, default: 'none' },
      daysOfWeek: [{ type: Number, min: 0, max: 6 }], // 0 = Sunday
    },
    priority: { type: Number, default: 2, min: 1, max: 100 },
    isActive: { type: Boolean, default: true },
    lastActivatedAt: { type: Date, default: null },
    lastExpiredAt: { type: Date, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

scheduleSchema.index({ screens: 1, isActive: 1, startDate: 1, endDate: 1 });
scheduleSchema.index({ announcement: 1 });

scheduleSchema.pre('validate', function validateRanges() {
  if (this.startDate && this.endDate && this.endDate < this.startDate) {
    this.invalidate('endDate', 'endDate must be on or after startDate');
  }
  if (
    this.recurrence?.type === 'none' &&
    this.startDate === this.endDate &&
    this.startTime &&
    this.endTime &&
    this.endTime <= this.startTime
  ) {
    this.invalidate('endTime', 'endTime must be after startTime for a single-day schedule');
  }
  if (this.recurrence?.type === 'weekly' && !this.recurrence.daysOfWeek?.length) {
    this.invalidate('recurrence.daysOfWeek', 'Pick at least one weekday for a weekly schedule');
  }
});

/** Returns active schedules that conflict with the candidate (same screen, same priority, overlapping time). */
scheduleSchema.statics.findConflicts = async function findConflicts(candidate) {
  const overlappingByDate = await this.find({
    _id: { $ne: candidate._id },
    isActive: true,
    screens: { $in: candidate.screens },
    startDate: { $lte: candidate.endDate },
    endDate: { $gte: candidate.startDate },
  }).lean();
  return overlappingByDate.filter((s) => schedulesConflict(candidate, s));
};

scheduleSchema.plugin(softDeletePlugin);

export const Schedule = mongoose.models.Schedule || mongoose.model('Schedule', scheduleSchema);
```

### `backend/src/models/Screen.js`

**Purpose:** Screen model: location, dimensions, controller metadata, gateway link, simulated-vs-hardware mode, heartbeat fields. Enforces hardware-honesty rules.

```javascript
import mongoose from 'mongoose';
import {
  CONNECTION_STATUS,
  CONTROLLER_BRANDS,
  CONTROLLER_PROTOCOLS,
  INTEGRATION_MODES,
} from '../config/constants.js';
import { softDeletePlugin } from './plugins/softDelete.js';

const { Schema } = mongoose;

const screenSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    code: { type: String, required: true, trim: true, uppercase: true, match: [/^[A-Z0-9_-]{2,30}$/, 'Invalid screen code'] },
    campus: { type: Schema.Types.ObjectId, ref: 'Campus', required: true },
    building: { type: String, trim: true, maxlength: 100, default: '' },
    location: { type: String, trim: true, maxlength: 200, default: '' },
    // Departments allowed to target this screen (empty = campus-wide, admins/operators only).
    departments: [{ type: Schema.Types.ObjectId, ref: 'Department' }],
    dimensions: {
      widthPx: { type: Number, min: 8, max: 16384, required: true },
      heightPx: { type: Number, min: 8, max: 16384, required: true },
      physicalWidthMm: { type: Number, min: 1, default: null },
      physicalHeightMm: { type: Number, min: 1, default: null },
    },
    controller: {
      brand: { type: String, enum: CONTROLLER_BRANDS, default: 'unknown' },
      model: { type: String, trim: true, maxlength: 100, default: '' },
      firmwareVersion: { type: String, trim: true, maxlength: 50, default: '' },
      protocol: { type: String, enum: CONTROLLER_PROTOCOLS, default: 'unknown' },
      // Free-text notes from the site survey (e.g. "USB only, no LAN port").
      notes: { type: String, trim: true, maxlength: 1000, default: '' },
    },
    gateway: { type: Schema.Types.ObjectId, ref: 'Gateway', default: null },
    integrationMode: { type: String, enum: INTEGRATION_MODES, default: 'simulated', required: true },
    // Demo records are sample data, never real connected hardware.
    isDemo: { type: Boolean, default: false },
    capabilities: {
      text: { type: Boolean, default: true },
      scrolling: { type: Boolean, default: true },
      image: { type: Boolean, default: true },
      video: { type: Boolean, default: false },
      displayConfirmation: { type: Boolean, default: false },
    },
    connectionStatus: { type: String, enum: CONNECTION_STATUS, default: 'unknown' },
    lastHeartbeatAt: { type: Date, default: null },
    lastStatusChangeAt: { type: Date, default: null },
    lastSuccessfulDeliveryAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);

screenSchema.index({ code: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });
screenSchema.index({ campus: 1, connectionStatus: 1 });
screenSchema.index({ gateway: 1 });
screenSchema.index({ departments: 1 });

screenSchema.pre('validate', function enforceIntegrationRules() {
  if (this.integrationMode === 'hardware') {
    if (this.isDemo) {
      this.invalidate('isDemo', 'A demo screen cannot use hardware integration mode');
    }
    if (!this.gateway) {
      this.invalidate('gateway', 'Hardware screens must be associated with a gateway');
    }
    if (this.controller?.brand === 'simulated' || this.controller?.protocol === 'simulated') {
      this.invalidate('controller', 'Hardware screens cannot use the simulated controller');
    }
  }
});

screenSchema.plugin(softDeletePlugin);

export const Screen = mongoose.models.Screen || mongoose.model('Screen', screenSchema);
```

### `backend/src/models/User.js`

**Purpose:** User model: name, email, bcrypt password hash (hidden), role, campus/department, session-revocation and lockout fields.

```javascript
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { ROLE_VALUES, ROLES } from '../config/constants.js';
import { softDeletePlugin } from './plugins/softDelete.js';

const { Schema } = mongoose;
const BCRYPT_ROUNDS = 12;

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Invalid email address'],
    },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLE_VALUES, default: ROLES.VIEWER, required: true },
    campus: { type: Schema.Types.ObjectId, ref: 'Campus', default: null },
    department: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
    phone: { type: String, trim: true, maxlength: 20, default: '' },
    isActive: { type: Boolean, default: true },
    lastLoginAt: { type: Date, default: null },
    passwordChangedAt: { type: Date, default: null },
    // Incrementing this invalidates all existing sessions/refresh tokens (Phase 2).
    tokenVersion: { type: Number, default: 0 },
    passwordResetTokenHash: { type: String, select: false, default: null },
    passwordResetExpiresAt: { type: Date, select: false, default: null },
    failedLoginAttempts: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, default: null, select: false },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.passwordResetTokenHash;
        delete ret.passwordResetExpiresAt;
        delete ret.failedLoginAttempts;
        delete ret.lockUntil;
        delete ret.__v;
        return ret;
      },
    },
  },
);

// Unique among non-deleted users (a deleted account's email can be reused).
userSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });
userSchema.index({ role: 1, isActive: 1 });
userSchema.index({ department: 1 });

userSchema.statics.hashPassword = function hashPassword(plain) {
  if (typeof plain !== 'string' || plain.length < 10) {
    throw new Error('Password must be at least 10 characters');
  }
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
};

userSchema.methods.comparePassword = function comparePassword(plain) {
  if (!this.passwordHash) throw new Error('passwordHash not selected; query with .select("+passwordHash")');
  return bcrypt.compare(plain, this.passwordHash);
};

userSchema.plugin(softDeletePlugin);

export const User = mongoose.models.User || mongoose.model('User', userSchema);
```

### `backend/src/models/index.js`

**Purpose:** Exports all 12 models from one place.

```javascript
export { User } from './User.js';
export { Announcement } from './Announcement.js';
export { Screen } from './Screen.js';
export { Campus } from './Campus.js';
export { Department } from './Department.js';
export { Gateway } from './Gateway.js';
export { Media } from './Media.js';
export { Schedule } from './Schedule.js';
export { ApprovalLog } from './ApprovalLog.js';
export { PublishingLog } from './PublishingLog.js';
export { AuditLog } from './AuditLog.js';
export { Notification } from './Notification.js';
```

### `backend/src/models/plugins/appendOnly.js`

**Purpose:** Mongoose plugin that blocks edits and deletes on log collections.

```javascript
/**
 * Makes a log collection append-only at the application layer:
 * existing documents cannot be modified or deleted through Mongoose.
 * (For stronger guarantees in production, also restrict the DB user's privileges.)
 */
export function makeAppendOnly(schema) {
  const blocked = [
    'updateOne',
    'updateMany',
    'findOneAndUpdate',
    'replaceOne',
    'findOneAndReplace',
    'deleteOne',
    'deleteMany',
    'findOneAndDelete',
  ];
  schema.pre(blocked, function blockMutation() {
    if (this.getOptions?.().allowLogMaintenance) return; // explicit escape hatch for retention jobs
    throw new Error(`${this.model?.modelName || 'Log'} records are append-only`);
  });
  schema.pre('save', function blockResave() {
    if (!this.isNew) throw new Error(`${this.constructor.modelName} records are append-only`);
  });
}
```

### `backend/src/models/plugins/softDelete.js`

**Purpose:** Mongoose plugin adding isDeleted/deletedAt/deletedBy. Hides deleted records from normal queries.

```javascript
/**
 * Soft-delete plugin.
 * Adds isDeleted / deletedAt / deletedBy and hides deleted documents from normal queries.
 * To include deleted documents: Model.find(filter).setOptions({ withDeleted: true })
 * Note: aggregate() pipelines are NOT filtered automatically — add { isDeleted: { $ne: true } } yourself.
 */
import mongoose from 'mongoose';

export function softDeletePlugin(schema) {
  schema.add({
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  });

  const queryHooks = [
    'find',
    'findOne',
    'countDocuments',
    'findOneAndUpdate',
    'updateMany',
    'updateOne',
  ];

  schema.pre(queryHooks, function excludeDeleted() {
    if (this.getOptions().withDeleted) return;
    const filter = this.getFilter();
    if (filter.isDeleted === undefined) this.where({ isDeleted: { $ne: true } });
  });

  schema.methods.softDelete = function softDelete(userId = null) {
    this.isDeleted = true;
    this.deletedAt = new Date();
    this.deletedBy = userId;
    return this.save();
  };

  schema.methods.restore = function restore() {
    this.isDeleted = false;
    this.deletedAt = null;
    this.deletedBy = null;
    return this.save();
  };
}
```

### `backend/src/routes/index.js`

**Purpose:** Maps all Phase 1 API routes (read-only until authentication arrives in Phase 2).

```javascript
import { Router } from 'express';
import { getDashboardSummary } from '../controllers/dashboard.controller.js';
import { getHealth } from '../controllers/health.controller.js';
import { getScreen, getScreenStatus, listScreens } from '../controllers/screens.controller.js';
import { getSimulatorContent } from '../controllers/simulator.controller.js';
import { requireDb } from '../middleware/requireDb.js';

/**
 * PHASE 1 NOTE: these endpoints are READ-ONLY and return no personal data.
 * Phase 2 adds `authenticate` + `authorize(...roles)` middleware to every route except /health
 * and the simulator feed (which will use a per-screen simulator token).
 * No write endpoints exist until authentication is in place.
 */
const router = Router();

router.get('/health', getHealth);

router.get('/dashboard/summary', requireDb, getDashboardSummary);

router.get('/screens', requireDb, listScreens);
router.get('/screens/:id', requireDb, getScreen);
router.get('/screens/:id/status', requireDb, getScreenStatus);

router.get('/simulator/screens/:id/content', requireDb, getSimulatorContent);

export default router;
```

### `backend/src/server.js`

**Purpose:** Entry point. Starts the HTTP server, connects to MongoDB with retries, shuts down gracefully.

```javascript
import http from 'node:http';
import { createApp } from './app.js';
import { connectWithRetry, disconnectDb } from './config/db.js';
import { assertValidEnv, env } from './config/env.js';

assertValidEnv();

const app = createApp();
const server = http.createServer(app);
// Socket.IO is attached to this same `server` in Phase 5.

server.listen(env.port, () => {
  console.log(`[api] Smart Campus LED API listening on http://localhost:${env.port} (${env.nodeEnv})`);
  console.log(`[api] Health check: http://localhost:${env.port}/api/health`);
});

// Start the HTTP server first so /api/health can report "degraded" while MongoDB is down.
connectWithRetry().catch((err) => console.error('[db] Fatal:', err));

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[api] ${signal} received, shutting down gracefully...`);
  server.close(async () => {
    await disconnectDb().catch(() => {});
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => console.error('[api] Unhandled rejection:', reason));
```

### `backend/src/services/screenStatus.js`

**Purpose:** Works out online/offline/unknown from heartbeat age and writes a plain-language status note.

```javascript
import { env } from '../config/env.js';

/**
 * Derive a screen's connection status from evidence, never from assumptions.
 *  - No heartbeat ever received            -> "unknown"
 *  - Heartbeat within the timeout window   -> "online"  (gateway/receiver reachable)
 *  - Heartbeat older than the timeout      -> "offline"
 * "online" describes connectivity only; it is NOT proof that content is visible on the LED.
 */
export function effectiveConnectionStatus(screen, now = new Date(), timeoutSeconds = env.screenHeartbeatTimeoutSeconds) {
  if (!screen?.lastHeartbeatAt) return 'unknown';
  const ageMs = now.getTime() - new Date(screen.lastHeartbeatAt).getTime();
  return ageMs <= timeoutSeconds * 1000 ? 'online' : 'offline';
}

export function statusNote(screen) {
  if (screen.isDemo) {
    return 'Demo record. Content is rendered only in the browser LED simulator — no physical screen is connected.';
  }
  if (screen.integrationMode === 'simulated') {
    return 'Simulated screen. Content is rendered only in the browser LED simulator.';
  }
  if (!screen.gateway) {
    return 'Hardware screen without a gateway — cannot be reached.';
  }
  if (screen.controller?.protocol === 'usb_file') {
    return 'Controller supports USB file upload only. Publishing requires a technician-assisted workflow.';
  }
  if (screen.controller?.brand === 'unknown' || screen.controller?.protocol === 'unknown') {
    return 'Controller model/protocol not yet identified. No adapter is available until documented specs are obtained.';
  }
  return 'Hardware screen. Status reflects gateway heartbeat, not confirmed display output.';
}

export function toScreenDTO(screen, now = new Date()) {
  const obj = typeof screen.toObject === 'function' ? screen.toObject() : { ...screen };
  return {
    ...obj,
    connectionStatus: effectiveConnectionStatus(obj, now),
    statusNote: statusNote(obj),
  };
}
```

### `backend/src/utils/ApiError.js`

**Purpose:** Error class carrying an HTTP status and an error code.

```javascript
export class ApiError extends Error {
  constructor(statusCode, code, message, details = undefined) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }

  static badRequest(message, details) {
    return new ApiError(400, 'BAD_REQUEST', message, details);
  }
  static unauthorized(message = 'Authentication required') {
    return new ApiError(401, 'UNAUTHORIZED', message);
  }
  static forbidden(message = 'You do not have permission to perform this action') {
    return new ApiError(403, 'FORBIDDEN', message);
  }
  static notFound(message = 'Resource not found') {
    return new ApiError(404, 'NOT_FOUND', message);
  }
  static conflict(message, details) {
    return new ApiError(409, 'CONFLICT', message, details);
  }
  static unavailable(message = 'Service temporarily unavailable') {
    return new ApiError(503, 'SERVICE_UNAVAILABLE', message);
  }
}
```

### `backend/src/utils/apiResponse.js`

**Purpose:** Standard success/failure response helpers and pagination parsing.

```javascript
/**
 * Consistent response envelope used by every endpoint:
 *   success: { success: true,  data, meta? }
 *   failure: { success: false, error: { code, message, details? } }
 */
export function ok(res, data, meta = undefined, status = 200) {
  const body = { success: true, data };
  if (meta) body.meta = meta;
  return res.status(status).json(body);
}

export function created(res, data) {
  return ok(res, data, undefined, 201);
}

export function fail(res, status, code, message, details = undefined) {
  const error = { code, message };
  if (details !== undefined) error.details = details;
  return res.status(status).json({ success: false, error });
}

/** Parse ?page=&limit= safely. */
export function parsePagination(query, { defaultLimit = 20, maxLimit = 100 } = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

export function paginationMeta({ page, limit }, total) {
  return { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}
```

### `backend/src/utils/scheduleOverlap.js`

**Purpose:** Pure functions that detect overlapping or conflicting schedules (including windows that cross midnight).

```javascript
/**
 * Pure helpers to detect overlapping schedules. All dates are "YYYY-MM-DD" strings and
 * times are "HH:mm" strings in the college timezone, so comparisons are timezone-safe.
 */

const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** Inclusive date range overlap. String comparison works for zero-padded YYYY-MM-DD. */
export function dateRangesOverlap(a, b) {
  return a.startDate <= b.endDate && b.startDate <= a.endDate;
}

/** Half-open time window overlap [start, end). A window may cross midnight (e.g. 22:00–02:00). */
export function timeWindowsOverlap(a, b) {
  const expand = ({ startTime, endTime }) => {
    const s = toMinutes(startTime);
    const e = toMinutes(endTime);
    if (s === e) return [[0, 1440]]; // full day
    return s < e ? [[s, e]] : [[s, 1440], [0, e]];
  };
  return expand(a).some(([s1, e1]) => expand(b).some(([s2, e2]) => s1 < e2 && s2 < e1));
}

/** Days of week (0=Sun..6=Sat) that a schedule can fire on. */
function activeDays(s) {
  if (s.recurrence?.type === 'weekly' && s.recurrence.daysOfWeek?.length) {
    return new Set(s.recurrence.daysOfWeek);
  }
  return new Set([0, 1, 2, 3, 4, 5, 6]);
}

export function daysOverlap(a, b) {
  const da = activeDays(a);
  for (const d of activeDays(b)) if (da.has(d)) return true;
  return false;
}

const isOneOff = (s) => !s.recurrence?.type || s.recurrence.type === 'none';

/**
 * Recurrence semantics:
 *  - "none":   one continuous block from startDate+startTime to endDate+endTime.
 *  - "daily":  every day in [startDate, endDate], during startTime–endTime.
 *  - "weekly": like daily, only on recurrence.daysOfWeek.
 */
function asDailyWindow(s) {
  // A multi-day one-off block covers whole days in the middle; be conservative and treat it as all-day.
  if (isOneOff(s) && s.startDate !== s.endDate) return { startTime: '00:00', endTime: '00:00' };
  return s;
}

/** True when two schedules could display at the same moment on a shared screen. */
export function schedulesOverlap(a, b) {
  if (!dateRangesOverlap(a, b)) return false;
  if (isOneOff(a) && isOneOff(b)) {
    const startA = `${a.startDate}T${a.startTime}`;
    const endA = `${a.endDate}T${a.endTime}`;
    const startB = `${b.startDate}T${b.startTime}`;
    const endB = `${b.endDate}T${b.endTime}`;
    return startA < endB && startB < endA;
  }
  return timeWindowsOverlap(asDailyWindow(a), asDailyWindow(b)) && daysOverlap(a, b);
}

/**
 * Two schedules CONFLICT when they overlap in time, share at least one screen and have the
 * same priority (different priorities are resolved by the priority queue instead).
 */
export function schedulesConflict(a, b) {
  const screensA = new Set((a.screens || []).map(String));
  const sharesScreen = (b.screens || []).some((id) => screensA.has(String(id)));
  return sharesScreen && (a.priority ?? 0) === (b.priority ?? 0) && schedulesOverlap(a, b);
}
```

### `backend/src/utils/validators.js`

**Purpose:** ObjectId and enum query validation.

```javascript
import mongoose from 'mongoose';
import { ApiError } from './ApiError.js';

export function assertObjectId(value, name = 'id') {
  if (!mongoose.isValidObjectId(value) || String(new mongoose.Types.ObjectId(value)) !== String(value)) {
    throw ApiError.badRequest(`Invalid ${name}`);
  }
  return value;
}

/** Only allow known values for a query filter; ignore everything else. */
export function pickEnum(value, allowed) {
  return typeof value === 'string' && allowed.includes(value) ? value : undefined;
}
```

### `backend/tests/api.integration.test.js`

**Purpose:** End-to-end API tests against an in-memory MongoDB: screens, status, simulator feed, dashboard, append-only logs.

```javascript
// Integration tests against an in-memory MongoDB (downloads a MongoDB binary on first run).

import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Announcement, AuditLog, Campus, Gateway, Screen, User } from '../src/models/index.js';

let mongo;
let app;
const ids = {};

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  app = createApp();

  const campus = await Campus.create({ name: 'Test Campus', code: 'TEST' });
  const gateway = await Gateway.create({ name: 'Sim GW', campus: campus._id, isSimulated: true });
  const author = await User.create({ name: 'Author', email: 'author@test.local', passwordHash: 'x', role: 'faculty' });

  const sim = await Screen.create({
    name: 'Sim Screen', code: 'SIM-1', campus: campus._id, gateway: gateway._id, isDemo: true,
    dimensions: { widthPx: 256, heightPx: 64 }, controller: { brand: 'simulated', protocol: 'simulated' },
  });
  const online = await Screen.create({
    name: 'Online Screen', code: 'SIM-2', campus: campus._id, isDemo: true,
    dimensions: { widthPx: 256, heightPx: 64 }, lastHeartbeatAt: new Date(),
  });
  const hw = await Screen.create({
    name: 'Hardware Screen', code: 'HW-1', campus: campus._id, gateway: gateway._id, integrationMode: 'hardware',
    dimensions: { widthPx: 256, heightPx: 64 }, controller: { brand: 'unknown', protocol: 'unknown' },
  });

  await Announcement.create({
    title: 'Published notice', content: { text: 'Hello campus' }, createdBy: author._id,
    status: 'published', publishedAt: new Date(), targetScreens: [sim._id],
  });
  await Announcement.create({
    title: 'Expired notice', content: { text: 'Old' }, createdBy: author._id, status: 'published',
    publishedAt: new Date(Date.now() - 7200e3), expiresAt: new Date(Date.now() - 3600e3), targetScreens: [sim._id],
  });
  await Announcement.create({ title: 'Pending notice', content: { text: 'Wait' }, createdBy: author._id, status: 'pending_approval' });
  await AuditLog.create({ action: 'system.test', entityType: 'System', message: 'test entry' });

  Object.assign(ids, { sim: sim._id, online: online._id, hw: hw._id });
});

after(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});

describe('Screens API', () => {
  it('lists screens with pagination meta', async () => {
    const res = await request(app).get('/api/screens?limit=2').expect(200);
    assert.equal(res.body.data.length, 2);
    assert.equal(res.body.meta.total, 3);
    assert.equal(res.body.meta.totalPages, 2);
  });

  it('derives connection status from heartbeat evidence', async () => {
    const res = await request(app).get('/api/screens?limit=100').expect(200);
    const byCode = Object.fromEntries(res.body.data.map((s) => [s.code, s.connectionStatus]));
    assert.equal(byCode['SIM-1'], 'unknown'); // never sent a heartbeat
    assert.equal(byCode['SIM-2'], 'online');
  });

  it('filters by derived status', async () => {
    const res = await request(app).get('/api/screens?status=online').expect(200);
    assert.deepEqual(res.body.data.map((s) => s.code), ['SIM-2']);
  });

  it('returns 400 for a malformed id and 404 for a missing one', async () => {
    await request(app).get('/api/screens/not-an-id').expect(400);
    await request(app).get(`/api/screens/${new mongoose.Types.ObjectId()}`).expect(404);
  });

  it('explains demo status honestly', async () => {
    const res = await request(app).get(`/api/screens/${ids.sim}/status`).expect(200);
    assert.equal(res.body.data.isDemo, true);
    assert.equal(res.body.data.connectionStatus, 'unknown');
    assert.match(res.body.data.note, /no physical screen/i);
    assert.equal(res.body.data.displayConfirmationSupported, false);
  });

  it('flags hardware screens whose controller is unidentified', async () => {
    const res = await request(app).get(`/api/screens/${ids.hw}/status`).expect(200);
    assert.match(res.body.data.note, /not yet identified/i);
  });
});

describe('Simulator API', () => {
  it('serves only active published content for simulated screens', async () => {
    const res = await request(app).get(`/api/simulator/screens/${ids.sim}/content`).expect(200);
    assert.equal(res.body.data.mode, 'simulation');
    assert.equal(res.body.data.playlist.length, 1);
    assert.equal(res.body.data.playlist[0].title, 'Published notice');
  });

  it('refuses to simulate hardware screens', async () => {
    const res = await request(app).get(`/api/simulator/screens/${ids.hw}/content`).expect(409);
    assert.equal(res.body.error.code, 'CONFLICT');
  });
});

describe('Dashboard API', () => {
  it('returns aggregated counts', async () => {
    const res = await request(app).get('/api/dashboard/summary').expect(200);
    const d = res.body.data;
    assert.equal(d.screens.total, 3);
    assert.equal(d.screens.online, 1);
    assert.equal(d.screens.unknown, 2);
    assert.equal(d.screens.hardware, 1);
    assert.equal(d.announcements.total, 3);
    assert.equal(d.announcements.pendingApproval, 1);
    assert.equal(d.announcements.published, 2);
    assert.equal(d.systemHealth.database, 'connected');
    assert.equal(d.recentActivity[0].actor.name, 'System');
  });
});

describe('Append-only logs', () => {
  it('blocks updates to audit logs', async () => {
    await assert.rejects(() => AuditLog.updateMany({}, { message: 'tampered' }), /append-only/);
  });
});
```

### `backend/tests/health.test.js`

**Purpose:** Tests the API with no database: degraded health, 503s, 404 envelope, security headers, CORS, malformed JSON.

```javascript
// Runs WITHOUT MongoDB: verifies the API degrades gracefully when the database is down.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';

const app = createApp();

describe('API without database', () => {
  it('GET /api/health reports degraded status and disconnected database', async () => {
    const res = await request(app).get('/api/health').expect(200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.api, 'up');
    assert.equal(res.body.data.database, 'disconnected');
    assert.equal(res.body.data.status, 'degraded');
  });

  it('DB-backed routes return 503 instead of hanging', async () => {
    const res = await request(app).get('/api/screens').expect(503);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error.code, 'SERVICE_UNAVAILABLE');
  });

  it('unknown routes return a consistent 404 envelope', async () => {
    const res = await request(app).get('/api/does-not-exist').expect(404);
    assert.deepEqual(Object.keys(res.body).sort(), ['error', 'success']);
    assert.equal(res.body.error.code, 'NOT_FOUND');
  });

  it('sets secure headers via helmet', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['x-powered-by'], undefined);
  });

  it('blocks disallowed CORS origins', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'https://evil.example.com');
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'CORS_BLOCKED');
  });

  it('rejects malformed JSON bodies with 400', async () => {
    const res = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    assert.equal(res.status, 400);
  });
});
```

### `backend/tests/models.test.js`

**Purpose:** Schema validation tests for Announcement, Screen, Campus, Media and Schedule (no database needed).

```javascript
// Schema validation tests — no database connection needed (doc.validate() runs in memory).

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import mongoose from 'mongoose';
import { Announcement, Campus, Media, Schedule, Screen } from '../src/models/index.js';

const id = () => new mongoose.Types.ObjectId();

async function validationErrors(doc) {
  try {
    await doc.validate();
    return {};
  } catch (err) {
    return err.errors || {};
  }
}

describe('Announcement model', () => {
  it('accepts a valid scrolling text announcement', async () => {
    const a = new Announcement({ title: 'Mid exams', category: 'examination', content: { text: 'Exams start Monday' }, createdBy: id() });
    assert.deepEqual(await validationErrors(a), {});
    assert.match(a.contentHash, /^[a-f0-9]{64}$/);
  });

  it('requires text for text announcements', async () => {
    const a = new Announcement({ title: 'No text', createdBy: id() });
    assert.ok((await validationErrors(a))['content.text']);
  });

  it('requires media for image announcements', async () => {
    const a = new Announcement({ title: 'Poster', contentType: 'image', createdBy: id() });
    assert.ok((await validationErrors(a))['content.media']);
  });

  it('rejects invalid colors', async () => {
    const a = new Announcement({ title: 'Colors', content: { text: 'x' }, displaySettings: { textColor: 'red' }, createdBy: id() });
    assert.ok((await validationErrors(a))['displaySettings.textColor']);
  });

  it('forces emergency category to emergency priority', async () => {
    const a = new Announcement({ title: 'Fire drill', category: 'emergency', content: { text: 'Evacuate' }, createdBy: id() });
    await a.validate();
    assert.equal(a.priority, 'emergency');
    assert.equal(a.isEmergency, true);
  });

  it('rejects emergency priority on non-emergency announcements', async () => {
    const a = new Announcement({ title: 'Sneaky', category: 'general', priority: 'emergency', content: { text: 'x' }, createdBy: id() });
    assert.ok((await validationErrors(a)).priority);
  });

  it('requires a reason when rejected', async () => {
    const a = new Announcement({ title: 'Rejected one', status: 'rejected', content: { text: 'x' }, createdBy: id() });
    assert.ok((await validationErrors(a)).rejectionReason);
  });

  it('produces the same hash for duplicate content regardless of case/whitespace', async () => {
    const a = new Announcement({ title: 'Holiday ', content: { text: 'Closed Friday' }, createdBy: id() });
    const b = new Announcement({ title: 'holiday', content: { text: ' closed friday' }, createdBy: id() });
    await a.validate();
    await b.validate();
    assert.equal(a.contentHash, b.contentHash);
  });
});

describe('Screen model', () => {
  const base = { name: 'Gate', code: 'GATE', campus: id(), dimensions: { widthPx: 128, heightPx: 32 } };

  it('accepts a simulated demo screen', async () => {
    assert.deepEqual(await validationErrors(new Screen({ ...base, isDemo: true })), {});
  });

  it('requires a gateway for hardware screens', async () => {
    const s = new Screen({ ...base, integrationMode: 'hardware', controller: { brand: 'other', protocol: 'lan_tcp' } });
    assert.ok((await validationErrors(s)).gateway);
  });

  it('does not allow demo screens to claim hardware integration', async () => {
    const s = new Screen({ ...base, isDemo: true, integrationMode: 'hardware', gateway: id(), controller: { brand: 'other', protocol: 'lan_tcp' } });
    assert.ok((await validationErrors(s)).isDemo);
  });

  it('does not allow hardware screens to use the simulated controller', async () => {
    const s = new Screen({ ...base, integrationMode: 'hardware', gateway: id(), controller: { brand: 'simulated', protocol: 'simulated' } });
    assert.ok((await validationErrors(s)).controller);
  });
});

describe('Campus model', () => {
  it('rejects an invalid timezone', async () => {
    const c = new Campus({ name: 'Main', code: 'MAIN', timezone: 'Mars/Olympus' });
    assert.ok((await validationErrors(c)).timezone);
  });

  it('defaults to Asia/Kolkata', () => {
    assert.equal(new Campus({ name: 'Main', code: 'MAIN' }).timezone, 'Asia/Kolkata');
  });
});

describe('Media model', () => {
  const base = { originalName: 'poster.png', storedName: `${'a'.repeat(32)}.png`, checksumSha256: 'b'.repeat(64), storage: { key: 'uploads/x' }, uploadedBy: id() };

  it('rejects executable mime types', async () => {
    const m = new Media({ ...base, mimeType: 'application/x-msdownload', kind: 'image', sizeBytes: 100 });
    assert.ok((await validationErrors(m)).mimeType);
  });

  it('rejects oversize images', async () => {
    const m = new Media({ ...base, mimeType: 'image/png', kind: 'image', sizeBytes: 50 * 1024 * 1024 });
    assert.ok((await validationErrors(m)).sizeBytes);
  });

  it('rejects mismatched kind and mime type', async () => {
    const m = new Media({ ...base, mimeType: 'video/mp4', kind: 'image', sizeBytes: 100 });
    assert.ok((await validationErrors(m)).kind);
  });
});

describe('Schedule model', () => {
  const base = { announcement: id(), screens: [id()], createdBy: id(), startTime: '09:00', endTime: '17:00' };

  it('rejects endDate before startDate', async () => {
    const s = new Schedule({ ...base, startDate: '2026-12-10', endDate: '2026-12-01' });
    assert.ok((await validationErrors(s)).endDate);
  });

  it('requires weekdays for weekly recurrence', async () => {
    const s = new Schedule({ ...base, startDate: '2026-12-01', endDate: '2026-12-31', recurrence: { type: 'weekly', daysOfWeek: [] } });
    assert.ok((await validationErrors(s))['recurrence.daysOfWeek']);
  });

  it('requires at least one screen', async () => {
    const s = new Schedule({ ...base, screens: [], startDate: '2026-12-01', endDate: '2026-12-01' });
    assert.ok((await validationErrors(s)).screens);
  });
});
```

### `backend/tests/scheduleOverlap.test.js`

**Purpose:** Unit tests for schedule overlap and conflict logic.

```javascript
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { schedulesConflict, schedulesOverlap, timeWindowsOverlap } from '../src/utils/scheduleOverlap.js';

const s = (over) => ({
  screens: ['A'],
  priority: 2,
  startDate: '2026-12-01',
  endDate: '2026-12-31',
  startTime: '09:00',
  endTime: '12:00',
  recurrence: { type: 'daily' },
  ...over,
});

describe('schedule overlap', () => {
  it('detects overlapping daily windows', () => {
    assert.equal(schedulesOverlap(s(), s({ startTime: '11:00', endTime: '13:00' })), true);
  });

  it('treats back-to-back windows as non-overlapping', () => {
    assert.equal(schedulesOverlap(s(), s({ startTime: '12:00', endTime: '13:00' })), false);
  });

  it('ignores schedules in different date ranges', () => {
    assert.equal(schedulesOverlap(s(), s({ startDate: '2027-01-01', endDate: '2027-01-05' })), false);
  });

  it('handles windows that cross midnight', () => {
    assert.equal(timeWindowsOverlap({ startTime: '22:00', endTime: '02:00' }, { startTime: '01:00', endTime: '03:00' }), true);
    assert.equal(timeWindowsOverlap({ startTime: '22:00', endTime: '02:00' }, { startTime: '03:00', endTime: '05:00' }), false);
  });

  it('respects weekly days', () => {
    const mon = s({ recurrence: { type: 'weekly', daysOfWeek: [1] } });
    const tue = s({ recurrence: { type: 'weekly', daysOfWeek: [2] } });
    assert.equal(schedulesOverlap(mon, tue), false);
  });

  it('compares one-off schedules as continuous blocks', () => {
    const a = s({ recurrence: { type: 'none' }, startDate: '2026-12-01', endDate: '2026-12-02', startTime: '18:00', endTime: '08:00' });
    const b = s({ recurrence: { type: 'none' }, startDate: '2026-12-02', endDate: '2026-12-02', startTime: '07:00', endTime: '09:00' });
    const c = s({ recurrence: { type: 'none' }, startDate: '2026-12-02', endDate: '2026-12-02', startTime: '08:00', endTime: '09:00' });
    assert.equal(schedulesOverlap(a, b), true);
    assert.equal(schedulesOverlap(a, c), false);
  });
});

describe('schedule conflict', () => {
  it('conflicts only when screens are shared and priority is equal', () => {
    const base = s();
    assert.equal(schedulesConflict(base, s({ startTime: '10:00' })), true);
    assert.equal(schedulesConflict(base, s({ startTime: '10:00', screens: ['B'] })), false);
    assert.equal(schedulesConflict(base, s({ startTime: '10:00', priority: 5 })), false);
  });
});
```

---

## Frontend
**Install and run:**

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

**Test:**

Open http://localhost:5173 with the backend running. Check the dashboard, Screens and LED Simulator pages.

### `frontend/.env.example`

**Purpose:** VITE_API_URL setting; leave it empty in development (the proxy handles it).

```ini
# Leave empty in development: Vite proxies /api to http://localhost:5000.
# In production set to your backend URL, e.g. https://smart-campus-api.onrender.com/api
VITE_API_URL=
```

### `frontend/.gitignore`

**Purpose:** Keeps node_modules, dist and .env out of Git.

```ini
node_modules/
dist/
dev-dist/
.env
.env.local
*.log
```

### `frontend/index.html`

**Purpose:** HTML shell with mobile viewport, theme colour and icons.

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/icon.svg" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#0B1F4B" />
    <meta name="description" content="Smart Campus Communication & LED Automation Platform" />
    <title>Smart Campus LED</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
```

### `frontend/package.json`

**Purpose:** Frontend dependencies (React 19, Router 7, Axios, Socket.IO client, Lucide, Tailwind v4, Vite, PWA plugin) and scripts.

```json
{
  "name": "smart-campus-led-frontend",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "axios": "^1.9.0",
    "lucide-react": "^0.511.0",
    "react": "^19.1.0",
    "react-dom": "^19.1.0",
    "react-router-dom": "^7.6.0",
    "socket.io-client": "^4.8.1"
  },
  "devDependencies": {
    "@tailwindcss/vite": "^4.1.8",
    "@vitejs/plugin-react": "^4.5.0",
    "tailwindcss": "^4.1.8",
    "vite": "^6.3.5",
    "vite-plugin-pwa": "^1.0.0"
  }
}
```

### `frontend/public/icon.svg`

**Purpose:** App icon (vector).

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0B1F4B"/><rect x="10" y="18" width="44" height="24" rx="3" fill="#000"/><g fill="#FFD400"><circle cx="16" cy="25" r="2"/><circle cx="22" cy="25" r="2"/><circle cx="28" cy="25" r="2"/><circle cx="34" cy="25" r="2"/><circle cx="40" cy="25" r="2"/><circle cx="16" cy="35" r="2"/><circle cx="22" cy="35" r="2"/><circle cx="28" cy="35" r="2"/></g><rect x="28" y="44" width="8" height="8" fill="#9FB3D9"/><rect x="20" y="51" width="24" height="3" rx="1.5" fill="#9FB3D9"/></svg>
```

### `frontend/src/App.jsx`

**Purpose:** Route table: dashboard, screens, screen details, simulator pages, and placeholders for later phases.

```jsx
import { Route, Routes } from 'react-router-dom';
import AppLayout from './components/layout/AppLayout.jsx';
import ComingSoonPage from './pages/ComingSoonPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import ScreenDetailsPage from './pages/ScreenDetailsPage.jsx';
import ScreensPage from './pages/ScreensPage.jsx';
import LedSimulatorPage from './pages/simulator/LedSimulatorPage.jsx';
import SimulatorIndexPage from './pages/simulator/SimulatorIndexPage.jsx';

export default function App() {
  return (
    <Routes>
      {/* Full-screen simulator receiver: no app chrome, meant to run on a TV/monitor browser */}
      <Route path="/simulator/:screenId" element={<LedSimulatorPage />} />

      <Route element={<AppLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="screens" element={<ScreensPage />} />
        <Route path="screens/:id" element={<ScreenDetailsPage />} />
        <Route path="simulator" element={<SimulatorIndexPage />} />
        <Route
          path="announcements"
          element={<ComingSoonPage title="Announcements" phase={3} description="Create, edit and submit announcements for approval." />}
        />
        <Route
          path="profile"
          element={<ComingSoonPage title="Profile" phase={2} description="Sign-in, your account details and logout." />}
        />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
```

### `frontend/src/api/client.js`

**Purpose:** Axios instance and error normalisation (tells backend-unreachable apart from API errors).

```javascript
import axios from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

/**
 * Normalise every failure into { status, code, message, details } so pages can show
 * a consistent error state. Distinguishes "backend unreachable" from API errors.
 */
export function toApiError(err) {
  if (err?.response) {
    const body = err.response.data;
    return {
      status: err.response.status,
      code: body?.error?.code || 'HTTP_ERROR',
      message: body?.error?.message || `Request failed with status ${err.response.status}`,
      details: body?.error?.details,
    };
  }
  if (err?.code === 'ECONNABORTED') {
    return { status: 0, code: 'TIMEOUT', message: 'The server took too long to respond.' };
  }
  return {
    status: 0,
    code: 'NETWORK_ERROR',
    message: 'Cannot reach the server. Check that the backend is running and you are online.',
  };
}

/** Unwrap the { success, data, meta } envelope. */
export async function get(url, config) {
  try {
    const res = await api.get(url, config);
    return { data: res.data.data, meta: res.data.meta };
  } catch (err) {
    throw toApiError(err);
  }
}
```

### `frontend/src/api/endpoints.js`

**Purpose:** Typed-by-convention map of every backend endpoint; mirrors backend/src/routes/index.js.

```javascript
import { get } from './client.js';

// Keep these paths in sync with backend/src/routes/index.js
export const healthApi = {
  get: (config) => get('/health', config),
};

export const dashboardApi = {
  summary: (config) => get('/dashboard/summary', config),
};

export const screensApi = {
  list: (params = {}, config = {}) => get('/screens', { ...config, params }),
  get: (id, config) => get(`/screens/${id}`, config),
  status: (id, config) => get(`/screens/${id}/status`, config),
};

export const simulatorApi = {
  content: (screenId, config) => get(`/simulator/screens/${screenId}/content`, config),
};
```

### `frontend/src/components/layout/AppLayout.jsx`

**Purpose:** Responsive shell: navy sidebar on desktop, top bar and bottom navigation on mobile.

```jsx
import { LayoutDashboard, Megaphone, MonitorPlay, Monitor, UserCircle2 } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';

// Bottom navigation on mobile (spec: Dashboard, Announcements, Screens, Profile).
const MOBILE_NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/announcements', label: 'Announcements', icon: Megaphone },
  { to: '/screens', label: 'Screens', icon: Monitor },
  { to: '/profile', label: 'Profile', icon: UserCircle2 },
];

// Sidebar on desktop. More entries are added as phases land.
const SIDEBAR_NAV = [
  ...MOBILE_NAV.slice(0, 3),
  { to: '/simulator', label: 'LED Simulator', icon: MonitorPlay },
  MOBILE_NAV[3],
];

function SideLink({ to, label, icon: Icon, end }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
          isActive ? 'bg-white/10 text-white' : 'text-navy-200 hover:bg-white/5 hover:text-white'
        }`
      }
    >
      <Icon className="h-4 w-4" aria-hidden />
      {label}
    </NavLink>
  );
}

export default function AppLayout() {
  return (
    <div className="flex min-h-full">
      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col bg-navy-900 px-4 py-6 md:flex">
        <div className="mb-8 px-2">
          <p className="text-lg font-bold text-white">Campus LED</p>
          <p className="text-xs text-navy-200">One Mobile. Every Campus Screen.</p>
        </div>
        <nav className="flex flex-col gap-1" aria-label="Main">
          {SIDEBAR_NAV.map((item) => (
            <SideLink key={item.to} {...item} />
          ))}
        </nav>
        <p className="mt-auto px-2 text-[11px] leading-snug text-navy-200">
          Phase 1 build · demo screens are simulated, no physical LED is connected.
        </p>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-10 flex items-center justify-between bg-navy-900 px-4 py-3 text-white md:hidden">
          <span className="font-semibold">Campus LED</span>
          <NavLink to="/simulator" className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs">
            <MonitorPlay className="h-4 w-4" aria-hidden /> Simulator
          </NavLink>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-5 sm:px-6 md:pb-10">
          <Outlet />
        </main>

        {/* Mobile bottom navigation */}
        <nav
          aria-label="Bottom"
          className="pb-safe fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-slate-200 bg-white md:hidden"
        >
          {MOBILE_NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${isActive ? 'text-navy-700' : 'text-slate-500'}`
              }
            >
              <Icon className="h-5 w-5" aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
}
```

### `frontend/src/components/led/LedDisplay.jsx`

**Purpose:** LED renderer: scrolling/static text, image, video, colours, font scaling and animations, with a dot-matrix look.

```jsx
/**
 * Renders one piece of LED content inside a box with the screen's aspect ratio.
 * Font size is expressed relative to the panel's pixel height (fontSizePx / heightPx), so the
 * preview scales the same way on a phone, a laptop, or a full-screen TV browser.
 *
 * This is a VISUAL SIMULATION only. It does not talk to any LED controller.
 */
export const DEFAULT_SETTINGS = {
  textColor: '#FFD400',
  backgroundColor: '#000000',
  fontSizePx: 48,
  fontWeight: 'bold',
  animation: 'scroll_left',
  scrollSpeed: 5,
  durationSeconds: 30,
  textAlign: 'center',
};

function scrollSeconds(text, speed) {
  // Longer text and lower speed → longer pass. speed 1..10
  const base = 6 + (text?.length || 0) * 0.18;
  return Math.max(3, (base * (11 - speed)) / 5);
}

export default function LedDisplay({
  item,
  dimensions = { widthPx: 384, heightPx: 96 },
  mediaUrl = null,
  dotMatrix = true,
  fill = false,
  className = '',
}) {
  const s = { ...DEFAULT_SETTINGS, ...(item?.displaySettings || {}) };
  const text = item?.content?.text || '';
  const type = item?.contentType || 'scrolling_text';
  const relFont = Math.min(90, (s.fontSizePx / dimensions.heightPx) * 100);

  const boxStyle = fill
    ? { width: '100%', height: '100%' }
    : { aspectRatio: `${dimensions.widthPx} / ${dimensions.heightPx}`, width: '100%' };

  let body = null;
  if (type === 'image' || type === 'video') {
    body = mediaUrl ? (
      type === 'image' ? (
        <img src={mediaUrl} alt={item?.title || 'Announcement image'} className="h-full w-full object-contain" />
      ) : (
        <video src={mediaUrl} className="h-full w-full object-contain" autoPlay muted loop playsInline />
      )
    ) : (
      <span className="px-4 text-center text-[8cqh] text-slate-400">Media preview unavailable</span>
    );
  } else {
    const scrolling = type === 'scrolling_text' && (s.animation === 'scroll_left' || s.animation === 'scroll_right');
    const textStyle = {
      color: s.textColor,
      fontSize: `${relFont}cqh`,
      fontWeight: s.fontWeight,
      lineHeight: 1.1,
    };
    if (scrolling) {
      const dir = s.animation === 'scroll_right' ? 'led-marquee-right' : 'led-marquee-left';
      body = (
        <div className="w-full overflow-hidden">
          <span className="led-marquee" style={{ ...textStyle, animation: `${dir} ${scrollSeconds(text, s.scrollSpeed)}s linear infinite` }}>
            {text}
          </span>
        </div>
      );
    } else {
      const anim =
        s.animation === 'blink' ? 'led-blink 1s step-end infinite' : s.animation === 'fade' ? 'led-fade 3s ease-in-out infinite' : undefined;
      body = (
        <p className="w-full break-words px-[3cqh]" style={{ ...textStyle, textAlign: s.textAlign, animation: anim }}>
          {text}
        </p>
      );
    }
  }

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden font-led ${dotMatrix ? 'led-dots' : ''} ${className}`}
      style={{ ...boxStyle, backgroundColor: s.backgroundColor, containerType: 'size' }}
    >
      {body}
    </div>
  );
}
```

### `frontend/src/components/ui/Card.jsx`

**Purpose:** Card and StatCard building blocks for the dashboard.

```jsx
export function Card({ title, action, children, className = '' }) {
  return (
    <section className={`rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-5 ${className}`}>
      {(title || action) && (
        <header className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="text-sm font-semibold text-slate-700">{title}</h2>}
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

const TONES = {
  navy: 'bg-navy-50 text-navy-700',
  green: 'bg-emerald-50 text-emerald-700',
  red: 'bg-red-50 text-red-700',
  amber: 'bg-amber-50 text-amber-700',
  slate: 'bg-slate-100 text-slate-600',
};

export function StatCard({ label, value, icon: Icon, tone = 'navy', hint }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        {Icon && (
          <span className={`rounded-lg p-1.5 ${TONES[tone]}`}>
            <Icon className="h-4 w-4" aria-hidden />
          </span>
        )}
      </div>
      <p className="mt-2 text-2xl font-bold text-slate-900">{value ?? '—'}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}
```

### `frontend/src/components/ui/States.jsx`

**Purpose:** Reusable loading, error (with retry) and empty-state components.

```jsx
import { AlertTriangle, Inbox, Loader2, RefreshCw } from 'lucide-react';

export function LoadingState({ label = 'Loading…' }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
      <Loader2 className="h-5 w-5 animate-spin text-navy-600" aria-hidden />
      {label}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  const offline = error?.code === 'NETWORK_ERROR' || error?.code === 'TIMEOUT';
  const dbDown = error?.status === 503;
  return (
    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden />
        <div className="flex-1">
          <p className="font-semibold text-red-800">
            {offline ? 'Backend unavailable' : dbDown ? 'Database unavailable' : 'Something went wrong'}
          </p>
          <p className="mt-1 text-red-700">{error?.message || 'Unknown error'}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 font-medium text-red-700 ring-1 ring-red-200 hover:bg-red-100"
            >
              <RefreshCw className="h-4 w-4" aria-hidden /> Try again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function EmptyState({ title, description, icon: Icon = Inbox, children }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <Icon className="h-10 w-10 text-slate-300" aria-hidden />
      <p className="mt-3 font-semibold text-slate-700">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>}
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}
```

### `frontend/src/components/ui/StatusBadge.jsx`

**Purpose:** Coloured status pills (online/offline/unknown/demo/simulated/hardware).

```jsx
const STYLES = {
  online: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  offline: 'bg-red-50 text-red-700 ring-red-200',
  unknown: 'bg-slate-100 text-slate-600 ring-slate-200',
  connected: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  disconnected: 'bg-red-50 text-red-700 ring-red-200',
  connecting: 'bg-amber-50 text-amber-700 ring-amber-200',
  simulated: 'bg-violet-50 text-violet-700 ring-violet-200',
  demo: 'bg-amber-50 text-amber-800 ring-amber-200',
  hardware: 'bg-navy-50 text-navy-700 ring-navy-200',
};

const DOT = { online: 'bg-emerald-500', offline: 'bg-red-500', unknown: 'bg-slate-400', connected: 'bg-emerald-500', disconnected: 'bg-red-500', connecting: 'bg-amber-500' };

export default function StatusBadge({ status, label }) {
  const key = String(status || 'unknown').toLowerCase();
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${STYLES[key] || STYLES.unknown}`}>
      {DOT[key] && <span className={`h-1.5 w-1.5 rounded-full ${DOT[key]}`} aria-hidden />}
      {label || key.charAt(0).toUpperCase() + key.slice(1)}
    </span>
  );
}
```

### `frontend/src/hooks/useApi.js`

**Purpose:** Data-fetching hook with loading/error state, polling and request cancellation.

```javascript
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Run an API call on mount (and whenever `deps` change), with optional polling.
 * Returns { data, meta, error, loading, refreshing, reload }.
 * The fetcher receives { signal } so in-flight requests are cancelled on unmount.
 */
export function useApi(fetcher, deps = [], { pollMs = 0 } = {}) {
  const [state, setState] = useState({ data: null, meta: null, error: null, loading: true, refreshing: false });
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const run = useCallback(async (signal, isRefresh = false) => {
    setState((s) => ({ ...s, loading: !isRefresh && s.data === null, refreshing: isRefresh }));
    try {
      const { data, meta } = await fetcherRef.current({ signal });
      if (!signal?.aborted) setState({ data, meta, error: null, loading: false, refreshing: false });
    } catch (error) {
      if (signal?.aborted || error?.code === 'ERR_CANCELED') return;
      setState((s) => ({ ...s, error, loading: false, refreshing: false }));
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    run(controller.signal);
    let timer;
    if (pollMs > 0) timer = setInterval(() => run(controller.signal, true), pollMs);
    return () => {
      controller.abort();
      if (timer) clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, pollMs, run]);

  const reload = useCallback(() => run(undefined, true), [run]);
  return { ...state, reload };
}
```

### `frontend/src/index.css`

**Purpose:** Tailwind v4 import, the navy theme colours, and the LED animations (marquee, fade, blink, dot-matrix overlay).

```css
@import "tailwindcss";

@theme {
  --font-sans: "Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --font-led: "Courier New", ui-monospace, monospace;

  --color-navy-50: #eef2fa;
  --color-navy-100: #d6def0;
  --color-navy-200: #9fb3d9;
  --color-navy-500: #2a4a8f;
  --color-navy-600: #1d3a78;
  --color-navy-700: #142d63;
  --color-navy-800: #0f2556;
  --color-navy-900: #0b1f4b;
  --color-surface: #f3f5f9;
}

html,
body,
#root {
  height: 100%;
}

body {
  @apply bg-surface text-slate-800 antialiased;
}

/* Bottom nav must clear the Android gesture bar */
.pb-safe {
  padding-bottom: env(safe-area-inset-bottom);
}

/* ---------- LED simulator ---------- */
@keyframes led-marquee-left {
  from { transform: translateX(0); }
  to { transform: translateX(-100%); }
}
@keyframes led-marquee-right {
  from { transform: translateX(-100%); }
  to { transform: translateX(0); }
}
@keyframes led-fade {
  0%, 100% { opacity: 0.15; }
  50% { opacity: 1; }
}
@keyframes led-blink {
  0%, 49% { opacity: 1; }
  50%, 100% { opacity: 0; }
}

.led-marquee {
  display: inline-block;
  white-space: nowrap;
  padding-left: 100%;
  will-change: transform;
}

/* Dot-matrix overlay that makes the preview look like an LED panel */
.led-dots::after {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image: radial-gradient(circle, transparent 55%, rgba(0, 0, 0, 0.55) 60%);
  background-size: 4px 4px;
}

@media (prefers-reduced-motion: reduce) {
  .led-marquee {
    animation-duration: 60s !important;
  }
}
```

### `frontend/src/main.jsx`

**Purpose:** React entry point; mounts the app inside BrowserRouter.

```jsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import './index.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
```

### `frontend/src/pages/ComingSoonPage.jsx`

**Purpose:** Labelled placeholder for pages arriving in later phases (Announcements, Profile).

```jsx
import { Construction } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/ui/States.jsx';

export default function ComingSoonPage({ title, phase, description }) {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{title}</h1>
      <EmptyState title={`Arrives in Phase ${phase}`} description={description} icon={Construction}>
        <Link to="/" className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white hover:bg-navy-800">
          Back to dashboard
        </Link>
      </EmptyState>
    </div>
  );
}
```

### `frontend/src/pages/DashboardPage.jsx`

**Purpose:** Mobile-first dashboard: screen and announcement stats, recent activity, system health. Refreshes every 30 seconds.

```jsx
import {
  Activity,
  CalendarClock,
  CheckCircle2,
  Clock,
  HelpCircle,
  Megaphone,
  Monitor,
  RefreshCw,
  ServerCog,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { dashboardApi } from '../api/endpoints.js';
import { Card, StatCard } from '../components/ui/Card.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import { useApi } from '../hooks/useApi.js';
import { formatUptime, humanize, timeAgo } from '../utils/format.js';

export default function DashboardPage() {
  // Poll every 30s until Socket.IO live updates arrive in Phase 5.
  const { data, error, loading, refreshing, reload } = useApi((opts) => dashboardApi.summary(opts), [], { pollMs: 30000 });

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Dashboard</h1>
          <p className="text-sm text-slate-500">Campus screens and announcements at a glance</p>
        </div>
        <button
          type="button"
          onClick={reload}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-sm font-medium text-navy-700 shadow-sm ring-1 ring-slate-200 hover:bg-navy-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} aria-hidden />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {loading && <LoadingState label="Loading dashboard…" />}
      {error && <ErrorState error={error} onRetry={reload} />}

      {data && (
        <>
          {data.screens.demo > 0 && (
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
              {data.screens.demo} demo screen{data.screens.demo > 1 ? 's are' : ' is'} shown. Demo screens render only in the
              browser <Link to="/simulator" className="font-semibold underline">LED simulator</Link> and are not connected to physical hardware.
            </p>
          )}

          <section aria-label="Screen statistics" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Total screens" value={data.screens.total} icon={Monitor} hint={`${data.screens.hardware} hardware · ${data.screens.simulated} simulated`} />
            <StatCard label="Online" value={data.screens.online} icon={Wifi} tone="green" hint="Heartbeat received recently" />
            <StatCard label="Offline" value={data.screens.offline} icon={WifiOff} tone="red" hint="Heartbeat overdue" />
            <StatCard label="Status unknown" value={data.screens.unknown} icon={HelpCircle} tone="slate" hint="No heartbeat yet" />
          </section>

          <section aria-label="Announcement statistics" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Announcements" value={data.announcements.total} icon={Megaphone} />
            <StatCard label="Pending approval" value={data.announcements.pendingApproval} icon={Clock} tone="amber" />
            <StatCard label="Published" value={data.announcements.published} icon={CheckCircle2} tone="green" />
            <StatCard label="Active schedules" value={data.schedules.active} icon={CalendarClock} />
          </section>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card title="Recent activity" className="lg:col-span-2">
              {data.recentActivity.length === 0 ? (
                <EmptyState title="No activity yet" description="Actions such as approvals and publishing will appear here." icon={Activity} />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {data.recentActivity.map((a) => (
                    <li key={a.id} className="flex items-start justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-800">{a.message || humanize(a.action)}</p>
                        <p className="text-xs text-slate-500">
                          {a.actor.name} · {humanize(a.action)}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs text-slate-400">{timeAgo(a.at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card title="System health" action={<ServerCog className="h-4 w-4 text-slate-400" aria-hidden />}>
              <dl className="space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <dt className="text-slate-500">API</dt>
                  <dd><StatusBadge status="online" label="Up" /></dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-500">Database</dt>
                  <dd><StatusBadge status={data.systemHealth.database} /></dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-500">Gateways online</dt>
                  <dd className="font-medium text-slate-800">
                    {data.gateways.online} / {data.gateways.total}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-500">API uptime</dt>
                  <dd className="font-medium text-slate-800">{formatUptime(data.systemHealth.uptimeSeconds)}</dd>
                </div>
                <p className="border-t border-slate-100 pt-3 text-xs text-slate-500">
                  “Online” means the gateway/receiver is reachable. It does not confirm what a physical LED is showing.
                </p>
              </dl>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
```

### `frontend/src/pages/NotFoundPage.jsx`

**Purpose:** 404 page.

```jsx
import { SearchX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/ui/States.jsx';

export default function NotFoundPage() {
  return (
    <EmptyState title="Page not found" description="The page you are looking for does not exist." icon={SearchX}>
      <Link to="/" className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white hover:bg-navy-800">
        Go to dashboard
      </Link>
    </EmptyState>
  );
}
```

### `frontend/src/pages/ScreenDetailsPage.jsx`

**Purpose:** Single screen: location, connectivity, display and controller details, plus a link to its simulated display.

```jsx
import { ArrowLeft, ExternalLink, Info, MonitorPlay } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { screensApi } from '../api/endpoints.js';
import { Card } from '../components/ui/Card.jsx';
import { ErrorState, LoadingState } from '../components/ui/States.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import { useApi } from '../hooks/useApi.js';
import { formatDateTime, humanize, timeAgo } from '../utils/format.js';

function Row({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-slate-800">{children || '—'}</dd>
    </div>
  );
}

export default function ScreenDetailsPage() {
  const { id } = useParams();
  const screen = useApi((opts) => screensApi.get(id, opts), [id]);
  const status = useApi((opts) => screensApi.status(id, opts), [id], { pollMs: 15000 });

  if (screen.loading) return <LoadingState label="Loading screen…" />;
  if (screen.error) {
    return (
      <div className="space-y-4">
        <BackLink />
        <ErrorState error={screen.error} onRetry={screen.reload} />
      </div>
    );
  }

  const s = screen.data;
  const st = status.data;

  return (
    <div className="space-y-4">
      <BackLink />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{s.name}</h1>
          <p className="text-sm text-slate-500">{s.code}</p>
        </div>
        <div className="flex items-center gap-2">
          {s.isDemo && <StatusBadge status="demo" label="Demo record" />}
          <StatusBadge status={st?.connectionStatus || s.connectionStatus} />
        </div>
      </div>

      <p className="flex items-start gap-2 rounded-xl bg-navy-50 px-4 py-3 text-sm text-navy-800 ring-1 ring-navy-100">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        {st?.note || s.statusNote}
      </p>

      {s.integrationMode === 'simulated' && (
        <div className="flex flex-wrap gap-2">
          <a
            href={`/simulator/${s._id}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white hover:bg-navy-800"
          >
            <MonitorPlay className="h-4 w-4" aria-hidden /> Open simulated display
            <ExternalLink className="h-3.5 w-3.5 opacity-70" aria-hidden />
          </a>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Location">
          <dl className="divide-y divide-slate-100">
            <Row label="Campus">{s.campus?.name}</Row>
            <Row label="Building">{s.building}</Row>
            <Row label="Location">{s.location}</Row>
            <Row label="Departments">{s.departments?.map((d) => d.code).join(', ')}</Row>
          </dl>
        </Card>

        <Card title="Connectivity">
          {status.error && <ErrorState error={status.error} onRetry={status.reload} />}
          <dl className="divide-y divide-slate-100">
            <Row label="Integration mode">{humanize(s.integrationMode)}</Row>
            <Row label="Last heartbeat">
              {st?.lastHeartbeatAt ? `${timeAgo(st.lastHeartbeatAt)} (${formatDateTime(st.lastHeartbeatAt, s.campus?.timezone)})` : 'Never'}
            </Row>
            <Row label="Last confirmed delivery">{formatDateTime(st?.lastSuccessfulDeliveryAt, s.campus?.timezone)}</Row>
            <Row label="Gateway">{st?.gateway ? `${st.gateway.name} (${st.gateway.isSimulated ? 'simulated' : st.gateway.status})` : 'None'}</Row>
            <Row label="Display confirmation">{st?.displayConfirmationSupported ? 'Supported' : 'Not supported'}</Row>
          </dl>
        </Card>

        <Card title="Display">
          <dl className="divide-y divide-slate-100">
            <Row label="Resolution">{s.dimensions && `${s.dimensions.widthPx} × ${s.dimensions.heightPx} px`}</Row>
            <Row label="Capabilities">
              {Object.entries(s.capabilities || {})
                .filter(([, v]) => v)
                .map(([k]) => humanize(k))
                .join(', ')}
            </Row>
          </dl>
        </Card>

        <Card title="Controller">
          <dl className="divide-y divide-slate-100">
            <Row label="Brand">{humanize(s.controller?.brand)}</Row>
            <Row label="Model">{s.controller?.model}</Row>
            <Row label="Protocol">{humanize(s.controller?.protocol)}</Row>
            <Row label="Notes">{s.controller?.notes}</Row>
          </dl>
        </Card>
      </div>
    </div>
  );
}

function BackLink() {
  return (
    <Link to="/screens" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
      <ArrowLeft className="h-4 w-4" aria-hidden /> All screens
    </Link>
  );
}
```

### `frontend/src/pages/ScreensPage.jsx`

**Purpose:** Screen list with search, status filter and pagination.

```jsx
import { ChevronRight, MapPin, Monitor, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { screensApi } from '../api/endpoints.js';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import { useApi } from '../hooks/useApi.js';
import { timeAgo } from '../utils/format.js';

const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'online', label: 'Online' },
  { value: 'offline', label: 'Offline' },
  { value: 'unknown', label: 'Unknown' },
];

function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export default function ScreensPage() {
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounced(search);

  useEffect(() => setPage(1), [status, debouncedSearch]);

  const { data, meta, error, loading, reload } = useApi(
    (opts) => screensApi.list({ status: status || undefined, search: debouncedSearch || undefined, page, limit: 20 }, opts),
    [status, debouncedSearch, page],
    { pollMs: 30000 },
  );

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">LED Screens</h1>
        <p className="text-sm text-slate-500">Registered campus screens and their connectivity</p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Search screens</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, building or code"
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-navy-500 focus:ring-2 focus:ring-navy-100"
          />
        </label>
        <div className="flex gap-1 overflow-x-auto rounded-lg bg-white p-1 ring-1 ring-slate-200" role="tablist" aria-label="Filter by status">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              role="tab"
              aria-selected={status === f.value}
              onClick={() => setStatus(f.value)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium ${
                status === f.value ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {loading && <LoadingState label="Loading screens…" />}
      {error && <ErrorState error={error} onRetry={reload} />}

      {data && data.length === 0 && (
        <EmptyState
          title="No screens found"
          description={search || status ? 'Try a different search or filter.' : 'Run `npm run seed` in the backend to create the demo screens.'}
          icon={Monitor}
        />
      )}

      {data && data.length > 0 && (
        <ul className="grid gap-3 md:grid-cols-2">
          {data.map((s) => (
            <li key={s._id}>
              <Link
                to={`/screens/${s._id}`}
                className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 transition hover:ring-navy-200"
              >
                <span className="rounded-xl bg-navy-50 p-2.5 text-navy-700">
                  <Monitor className="h-5 w-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate font-semibold text-slate-900">{s.name}</p>
                    {s.isDemo && <StatusBadge status="demo" label="Demo" />}
                    {!s.isDemo && <StatusBadge status={s.integrationMode} />}
                  </div>
                  <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-500">
                    <MapPin className="h-3 w-3" aria-hidden />
                    {[s.building, s.location].filter(Boolean).join(' · ') || 'No location set'}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">Last heartbeat: {timeAgo(s.lastHeartbeatAt)}</p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <StatusBadge status={s.connectionStatus} />
                  <ChevronRight className="h-4 w-4 text-slate-300" aria-hidden />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {meta && meta.totalPages > 1 && (
        <nav className="flex items-center justify-center gap-3 text-sm" aria-label="Pagination">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg bg-white px-3 py-1.5 ring-1 ring-slate-200 disabled:opacity-50">
            Previous
          </button>
          <span className="text-slate-500">
            Page {meta.page} of {meta.totalPages}
          </span>
          <button type="button" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-lg bg-white px-3 py-1.5 ring-1 ring-slate-200 disabled:opacity-50">
            Next
          </button>
        </nav>
      )}
    </div>
  );
}
```

### `frontend/src/pages/simulator/LedSimulatorPage.jsx`

**Purpose:** Full-screen simulated LED receiver: polls the backend, rotates the playlist, emergency first, idle clock, always-visible SIMULATION badge.

```jsx
import { Maximize2, WifiOff } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { simulatorApi } from '../../api/endpoints.js';
import LedDisplay from '../../components/led/LedDisplay.jsx';
import { useApi } from '../../hooks/useApi.js';

/**
 * SIMULATED LED RECEIVER.
 * Open this page full-screen on any browser (TV, monitor, phone) to imitate a campus LED screen.
 * It polls the backend every 5 seconds (Socket.IO push arrives in Phase 5).
 * It is NEVER a substitute for, or evidence of, delivery to a physical LED controller.
 */
const POLL_MS = 5000;

function useClock(timeZone) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  const fmt = (opts) => new Intl.DateTimeFormat('en-IN', { timeZone, ...opts }).format(now);
  return { time: fmt({ hour: '2-digit', minute: '2-digit', second: '2-digit' }), date: fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) };
}

export default function LedSimulatorPage() {
  const { screenId } = useParams();
  const { data, error, loading } = useApi((opts) => simulatorApi.content(screenId, opts), [screenId], { pollMs: POLL_MS });
  const [index, setIndex] = useState(0);

  // Emergency content overrides everything else.
  const playlist = useMemo(() => {
    const items = data?.playlist || [];
    const emergency = items.filter((i) => i.isEmergency);
    return emergency.length ? emergency : items;
  }, [data]);

  const current = playlist.length ? playlist[index % playlist.length] : null;
  const timezone = data?.screen?.timezone || 'Asia/Kolkata';
  const clock = useClock(timezone);

  // Rotate items by each item's durationSeconds.
  useEffect(() => {
    if (playlist.length <= 1) return undefined;
    const secs = current?.displaySettings?.durationSeconds || 30;
    const t = setTimeout(() => setIndex((i) => (i + 1) % playlist.length), secs * 1000);
    return () => clearTimeout(t);
  }, [current, playlist.length]);

  useEffect(() => {
    document.title = data?.screen ? `[SIMULATOR] ${data.screen.name}` : 'LED Simulator';
  }, [data]);

  const enterFullscreen = () => document.documentElement.requestFullscreen?.().catch(() => {});

  // Fatal errors before anything was loaded (e.g. hardware screen, bad id)
  if (!data && error) {
    return (
      <div className="flex h-full items-center justify-center bg-black p-6 text-center text-slate-300">
        <div>
          <p className="text-lg font-semibold text-red-400">Simulator cannot load this screen</p>
          <p className="mt-2 text-sm">{error.message}</p>
        </div>
      </div>
    );
  }

  if (loading || !data) {
    return <div className="flex h-full items-center justify-center bg-black text-sm text-slate-500">Connecting to simulator feed…</div>;
  }

  return (
    <div className="group relative h-full w-full bg-black">
      {current ? (
        <LedDisplay key={current._id} item={current} dimensions={data.screen.dimensions} fill />
      ) : (
        <div className="led-dots relative flex h-full w-full flex-col items-center justify-center bg-black font-led text-center" style={{ containerType: 'size' }}>
          <p className="text-[14cqh] font-bold text-amber-300">{clock.time}</p>
          <p className="mt-[2cqh] text-[5cqh] text-amber-200/80">{clock.date}</p>
          <p className="mt-[4cqh] text-[4cqh] text-slate-500">{data.screen.name} · no active announcement</p>
        </div>
      )}

      {/* Always-visible marker so a simulator is never mistaken for a real screen */}
      <div className="pointer-events-none absolute left-2 top-2 rounded bg-violet-600/90 px-2 py-0.5 font-sans text-[11px] font-bold uppercase tracking-wider text-white">
        Simulation{data.screen.isDemo ? ' · Demo screen' : ''}
      </div>

      {error && (
        <div className="absolute right-2 top-2 flex items-center gap-1 rounded bg-red-600/90 px-2 py-0.5 font-sans text-[11px] font-semibold text-white">
          <WifiOff className="h-3 w-3" aria-hidden /> Feed lost — showing last content
        </div>
      )}

      <button
        type="button"
        onClick={enterFullscreen}
        className="absolute bottom-3 right-3 rounded-lg bg-white/10 p-2 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100"
        aria-label="Enter full screen"
      >
        <Maximize2 className="h-4 w-4" />
      </button>
    </div>
  );
}
```

### `frontend/src/pages/simulator/SimulatorIndexPage.jsx`

**Purpose:** Lists simulated screens and offers a local content-preview playground (nothing is saved or sent).

```jsx
import { ExternalLink, Info, MonitorPlay, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { screensApi } from '../../api/endpoints.js';
import LedDisplay, { DEFAULT_SETTINGS } from '../../components/led/LedDisplay.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useApi } from '../../hooks/useApi.js';

const PRESET_SIZES = [
  { label: 'Gate banner 384×96', widthPx: 384, heightPx: 96 },
  { label: 'Lobby panel 256×128', widthPx: 256, heightPx: 128 },
  { label: 'Full HD 1920×1080', widthPx: 1920, heightPx: 1080 },
];

const inputCls =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-navy-500 focus:ring-2 focus:ring-navy-100';

export default function SimulatorIndexPage() {
  const screens = useApi((opts) => screensApi.list({ integrationMode: 'simulated', limit: 100 }, opts), []);

  // ---- Local preview playground (nothing is saved or sent anywhere) ----
  const [contentType, setContentType] = useState('scrolling_text');
  const [text, setText] = useState('Welcome to campus! Mid-semester exams begin Monday at 9:30 AM.');
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [sizeIdx, setSizeIdx] = useState(0);
  const [mediaUrl, setMediaUrl] = useState(null);
  const [fileError, setFileError] = useState('');

  useEffect(() => () => mediaUrl && URL.revokeObjectURL(mediaUrl), [mediaUrl]);

  const set = (key) => (e) => {
    const v = e.target.type === 'number' || e.target.type === 'range' ? Number(e.target.value) : e.target.value;
    setSettings((s) => ({ ...s, [key]: v }));
  };

  const onFile = (e) => {
    setFileError('');
    const file = e.target.files?.[0];
    if (!file) return;
    const wantImage = contentType === 'image';
    const okType = wantImage ? /^image\/(png|jpeg|webp|gif)$/.test(file.type) : /^video\/(mp4|webm)$/.test(file.type);
    if (!okType) {
      setFileError(wantImage ? 'Choose a PNG, JPEG, WebP or GIF image.' : 'Choose an MP4 or WebM video.');
      return;
    }
    const limit = wantImage ? 10 : 100;
    if (file.size > limit * 1024 * 1024) {
      setFileError(`File is larger than ${limit} MB.`);
      return;
    }
    if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    setMediaUrl(URL.createObjectURL(file));
  };

  const previewItem = { title: 'Preview', contentType, content: { text }, displaySettings: settings };
  const isText = contentType === 'scrolling_text' || contentType === 'static_text';

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">LED Simulator</h1>
        <p className="text-sm text-slate-500">Browser-based stand-in for LED screens while real controller details are unknown</p>
      </div>

      <p className="flex items-start gap-2 rounded-xl bg-violet-50 px-4 py-3 text-sm text-violet-900 ring-1 ring-violet-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        Everything on this page is a simulation. Opening a simulated display does not send anything to a physical LED screen.
      </p>

      <Card title="Simulated displays">
        {screens.loading && <LoadingState label="Loading simulated screens…" />}
        {screens.error && <ErrorState error={screens.error} onRetry={screens.reload} />}
        {screens.data?.length === 0 && (
          <EmptyState title="No simulated screens" description="Run `npm run seed` in the backend to create the demo screens." icon={MonitorPlay} />
        )}
        {screens.data?.length > 0 && (
          <ul className="grid gap-2 sm:grid-cols-3">
            {screens.data.map((s) => (
              <li key={s._id}>
                <a
                  href={`/simulator/${s._id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between gap-2 rounded-xl bg-navy-900 px-4 py-3 text-sm font-medium text-white hover:bg-navy-800"
                >
                  <span className="truncate">{s.name}</span>
                  <ExternalLink className="h-4 w-4 shrink-0 opacity-70" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card title="Content preview (local only)" className="lg:col-span-3">
          <div className="rounded-xl bg-slate-900 p-3">
            <LedDisplay item={previewItem} dimensions={PRESET_SIZES[sizeIdx]} mediaUrl={mediaUrl} />
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Preview of {PRESET_SIZES[sizeIdx].widthPx}×{PRESET_SIZES[sizeIdx].heightPx} px panel. Saving and publishing arrive in Phases 3–5.
          </p>
        </Card>

        <Card title="Display settings" className="lg:col-span-2">
          <form className="grid gap-3 text-sm" onSubmit={(e) => e.preventDefault()}>
            <label className="grid gap-1">
              <span className="font-medium text-slate-700">Panel size</span>
              <select className={inputCls} value={sizeIdx} onChange={(e) => setSizeIdx(Number(e.target.value))}>
                {PRESET_SIZES.map((p, i) => (
                  <option key={p.label} value={i}>{p.label}</option>
                ))}
              </select>
            </label>

            <label className="grid gap-1">
              <span className="font-medium text-slate-700">Content type</span>
              <select className={inputCls} value={contentType} onChange={(e) => { setContentType(e.target.value); setMediaUrl(null); setFileError(''); }}>
                <option value="scrolling_text">Scrolling text</option>
                <option value="static_text">Static text</option>
                <option value="image">Image</option>
                <option value="video">Video</option>
              </select>
            </label>

            {isText ? (
              <>
                <label className="grid gap-1">
                  <span className="font-medium text-slate-700">Message</span>
                  <textarea className={inputCls} rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
                  <span className="text-right text-xs text-slate-400">{text.length}/1000</span>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="grid gap-1">
                    <span className="font-medium text-slate-700">Text color</span>
                    <input type="color" className="h-9 w-full rounded-lg border border-slate-200" value={settings.textColor} onChange={set('textColor')} />
                  </label>
                  <label className="grid gap-1">
                    <span className="font-medium text-slate-700">Background</span>
                    <input type="color" className="h-9 w-full rounded-lg border border-slate-200" value={settings.backgroundColor} onChange={set('backgroundColor')} />
                  </label>
                </div>
                <label className="grid gap-1">
                  <span className="font-medium text-slate-700">Font size: {settings.fontSizePx}px</span>
                  <input type="range" min={8} max={Math.min(400, PRESET_SIZES[sizeIdx].heightPx)} value={settings.fontSizePx} onChange={set('fontSizePx')} />
                </label>
                <label className="grid gap-1">
                  <span className="font-medium text-slate-700">Animation</span>
                  <select className={inputCls} value={settings.animation} onChange={set('animation')}>
                    <option value="none">None</option>
                    <option value="scroll_left">Scroll left</option>
                    <option value="scroll_right">Scroll right</option>
                    <option value="fade">Fade</option>
                    <option value="blink">Blink</option>
                  </select>
                </label>
                {contentType === 'scrolling_text' && (
                  <label className="grid gap-1">
                    <span className="font-medium text-slate-700">Scroll speed: {settings.scrollSpeed}</span>
                    <input type="range" min={1} max={10} value={settings.scrollSpeed} onChange={set('scrollSpeed')} />
                  </label>
                )}
              </>
            ) : (
              <label className="grid gap-1">
                <span className="font-medium text-slate-700">{contentType === 'image' ? 'Image file' : 'Video file'}</span>
                <span className="flex items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-slate-500">
                  <Upload className="h-4 w-4" aria-hidden />
                  <input
                    type="file"
                    accept={contentType === 'image' ? 'image/png,image/jpeg,image/webp,image/gif' : 'video/mp4,video/webm'}
                    onChange={onFile}
                    className="w-full text-xs"
                  />
                </span>
                <span className="text-xs text-slate-400">Previewed in your browser only — not uploaded.</span>
                {fileError && <span className="text-xs font-medium text-red-600">{fileError}</span>}
              </label>
            )}

            <button
              type="button"
              onClick={() => { setSettings(DEFAULT_SETTINGS); setText(''); setMediaUrl(null); }}
              className="rounded-lg bg-white px-3 py-2 font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
            >
              Reset preview
            </button>
          </form>
        </Card>
      </div>
    </div>
  );
}
```

### `frontend/src/utils/format.js`

**Purpose:** Date, relative-time, uptime and label formatting (IST by default).

```javascript
export const COLLEGE_TIMEZONE = 'Asia/Kolkata';

export function formatDateTime(value, timeZone = COLLEGE_TIMEZONE) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(new Date(value));
}

export function timeAgo(value) {
  if (!value) return 'never';
  const seconds = Math.round((Date.now() - new Date(value).getTime()) / 1000);
  if (seconds < 60) return `${Math.max(seconds, 0)}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

export function formatUptime(totalSeconds = 0) {
  const d = Math.floor(totalSeconds / 86400);
  const h = Math.floor((totalSeconds % 86400) / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  return `${m}m`;
}

export function humanize(value = '') {
  return value.replace(/[_.]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
```

### `frontend/vite.config.js`

**Purpose:** Vite config: React and Tailwind plugins, PWA manifest, and the dev proxy that sends /api to the backend on port 5000.

```javascript
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Smart Campus LED Platform',
        short_name: 'Campus LED',
        description: 'One Mobile. Every Campus Screen. Instant Communication.',
        theme_color: '#0B1F4B',
        background_color: '#F3F5F9',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Never cache API responses: screen status and announcements must always be live.
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [],
      },
    }),
  ],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:5000', changeOrigin: true },
      '/socket.io': { target: 'http://localhost:5000', ws: true },
    },
  },
});
```
