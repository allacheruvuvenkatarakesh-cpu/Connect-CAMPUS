# Phase 6: Automatic Scheduling and Emergency Alert Management

Phase 6 adds:
- a **scheduling engine** for approved announcements (once, daily, weekly, custom recurrence, skipped dates), with automatic activation and expiry, editing, cancellation and full history
- a **persistent background job queue** stored in MongoDB, with retries, duplicate protection and restart recovery
- the **Schedule dashboard**: calendar (month/week/day), upcoming, active, expired and failed, with conflict prevention
- **emergency alerts**: severity (critical/high/medium/low), authorisation, priority publishing, cancellation, automatic expiry and history
- a **priority queue**: emergency › high priority › scheduled › normal. Emergencies override their screens temporarily and the previous content returns afterwards.

All Phase 1–5 features are unchanged. No physical LED hardware is contacted.

## 1. Background jobs: design and why

The brief allowed "BullMQ with Redis, or a suitable persistent alternative". **I used a persistent job queue in MongoDB** (`jobs` collection, `src/jobs/`). The reasons:
- Redis has no supported Windows build. MongoDB is already required, so there is no extra service to install, secure or back up.
- Jobs are documents, so they survive restarts and crashes, and you can inspect them with any MongoDB tool.
- The queue logic sits behind a small store interface (`MongoJobStore`). Another backend such as BullMQ could be added behind the same interface later.

| Reliability need | How it is met |
|---|---|
| Persistent job storage | `Job` documents in MongoDB |
| No browser timers | The worker runs inside the API process (`jobs/scheduleWorker.js`). Display pages only *display* on their own clock |
| Duplicate execution protection | Unique `uniqueKey` per job (e.g. `sched:<id>:r<revision>:<date>:activate`). Re-planning can never add a second copy |
| Two workers / two API instances | Jobs are **claimed atomically** (`findOneAndUpdate` on status), so only one process runs a job |
| Idempotent publishing | Each occurrence is claimed once (`ScheduleRun` pending → activating). Publishing uses a deterministic `attemptId`, and `PublishingLog` is unique per (attemptId, screen), so a repeated activation publishes nothing new |
| Server restart recovery | A claim is a **lease** (`SCHEDULER_LEASE_MS`). A job left "running" by a dead process is reclaimed after its lease. At start-up and every minute, the **planner** re-plans every live schedule and emergency. An occurrence still running is activated late (`activatedLate`). One whose whole window passed is recorded as **missed**, not shown late |
| Retry mechanisms | Failed jobs retry with exponential backoff (`JOB_RETRY_BASE_MS × 2^attempt`, at most 1 h) up to `JOB_MAX_ATTEMPTS`. Failed physical deliveries get an automatic `delivery.retry` job (`DELIVERY_RETRY_LIMIT`) |
| Gateway offline handling | Offline gateway → delivery **Failed (GATEWAY_OFFLINE)**, the run is marked failed, and operators are notified. When the gateway reconnects, a `gateway.redeliver` job re-sends everything still active on its screens, and the run is marked recovered |
| Timezone-safe scheduling | Schedules store wall-clock values in their own IANA timezone (default `COLLEGE_TIMEZONE=Asia/Kolkata`). Each occurrence is converted with that date's rules, so it is correct across daylight-saving changes. Times that don't exist on a DST day are skipped |
| Failure notifications | `schedule_failed`, `emergency_failed`, `emergency_pending`/`approved`/`rejected`/`cancelled` notifications, plus Socket.IO events |

Job types: `schedule.activate`, `schedule.expire`, `delivery.retry`, `gateway.redeliver`, `emergency.activate`, `emergency.expire`.

## 2. Scheduling rules

- Only **LED Operators and Super Admins** (`schedules:manage`) create, edit and cancel schedules, and only for **approved** announcements (Phase 4 rule: `publishDenial`).
- Screens must be among the announcement's **approved target screens**. Maintenance or disabled screens are skipped at activation, and the reason is recorded.
- Every occurrence must lie inside the announcement's **approved display window**; otherwise the API returns 400 `OUTSIDE_APPROVED_WINDOW`.
- **Conflicts:** two schedules that would show at the same time on the same screen are refused (409 `SCHEDULE_CONFLICT`). The exception is when **both** use the *priority rule* with **different** priorities; then the higher priority plays during the overlap and the lower one resumes afterwards. Conflicts are computed from exact occurrence windows (every recurrence type, across timezones).
- At activation the scheduler acts with the authority of the schedule's creator. If that account was disabled or lost its rights, the occurrence fails with `SCHEDULER_UNAUTHORIZED`. If the announcement was rejected meanwhile, it fails with `REJECTED_NOT_PUBLISHABLE`.
- **Editing** creates a new *revision*. Jobs of the old revision are cancelled and ignored. Anything the schedule is showing is taken down, then re-planned with the new times. History is kept, and runs are recorded per revision.
- **Cancelling** (`DELETE /api/schedules/:id`) removes the live content, cancels queued jobs and keeps all history.
- Recurrence types:
  - none (one block, may span days)
  - daily
  - weekly (chosen weekdays)
  - custom: every N days, or every N weeks on chosen weekdays
- Skipped dates (holidays) work with every recurrence type. For recurring schedules, an end time earlier than the start time means the window runs past midnight.

## 3. Emergency alerts

| Step | Who (permission) | Notes |
|---|---|---|
| Create | Principal, Super Admin (`emergency:create`) | Title, message, severity, screens, start (now or later), expiry (≤ `EMERGENCY_MAX_HOURS`) |
| Authorise | Principal, Super Admin **with approval authorisation** (`emergency:authorize`) | The creator may authorise their own alert only if `EMERGENCY_SELF_APPROVAL` allows it (default **critical only**); this is audited as `emergency.self_approve`. Creates a backing emergency announcement with the approval recorded (Phase 4 invariant, plus an `ApprovalLog` `emergency_authorized` entry) |
| Reject | `emergency:authorize` | Reason required |
| Publish | LED Operator, Principal, Super Admin (`emergency:publish`) | Atomic: two simultaneous clicks publish once. Delivered through the same pipeline. Tier 4 overrides the screen |
| Cancel | `emergency:publish` or `emergency:authorize` (the creator may cancel their own pending alert) | Reason required. The previous content returns |
| Expire | the worker, at `endAt` | Also recovered by the planner after a restart |

Every step is written to the audit log (denied attempts included), to the alert's own append-only `events` history, and sent live over Socket.IO.

## 4. Priority queue (`services/priorityQueueService.js`)

| Tier | Content |
|---|---|
| 4 | Emergency alerts and emergency announcements: **exclusive** while live, most severe first |
| 3 | High-priority announcements |
| 2 | Scheduled content |
| 1 | Normal (manually published) content |

- **Nothing is deleted** during an emergency. Other content is only hidden, so when the alert expires or is cancelled the same rules show the schedules again ("restore").
- Physical screens are re-sent the content that should now show (`restoreScreens`, trigger `restore`), but never over an emergency that is still live.
- The display page runs the **same rules in the browser** (`DisplayEngine.currentItems`), so switching happens on time even during a network drop.

## 5. Delivery honesty

Unchanged from Phase 5 and applied to schedules and emergencies:
- States come only from acknowledgements.
- Simulated displays are labelled "(simulated)".
- A physical delivery reaches *Display confirmed* only if its controller confirms it.
- A schedule's run is **failed** only when no screen accepted it. Otherwise each screen's own state is listed.

## 6. What changed

### Backend: new files
| File | Purpose |
|---|---|
| `src/models/Job.js` | Persistent job (unique key, lease, attempts, backoff) |
| `src/models/ScheduleRun.js` | One occurrence of a schedule (its execution history) |
| `src/models/EmergencyAlert.js` | Emergency alert with append-only events |
| `src/jobs/jobQueue.js` | Queue logic + MongoDB store + in-memory store (tests) |
| `src/jobs/scheduleWorker.js` | The worker: polling, handlers, planners, start/stop |
| `src/services/schedulePolicy.js` | Pure recurrence/timezone/conflict/window rules |
| `src/services/priorityQueueService.js` | Pure priority queue |
| `src/services/schedulerService.js` | Planning, activation, expiry, CRUD, calendar, dashboard, recovery |
| `src/services/emergencyService.js` | Emergency workflow |
| `src/controllers/scheduleController.js`, `emergencyController.js` | HTTP handlers |
| `src/routes/scheduleRoutes.js`, `emergencyRoutes.js` | Routes |
| `src/validation/scheduleSchemas.js` | zod schemas (strict) |
| `scripts/migrate-phase6.js` | Migration (display content source keys, Phase 1 schedules, indexes) |
| `scripts/verify-phase6-live.js` | Live check with the real worker |
| `tests/schedulePolicy.test.js`, `priorityQueue.test.js`, `jobQueue.test.js` | 44 pure tests |
| `tests/schedules.test.js`, `emergency.test.js`, `tests/helpers/phase6.js` | 32 integration tests |

### Backend: changed files
- `models/Schedule.js`: rewritten. It keeps the Phase 1 fields and adds custom recurrence, status, revision, priority rule, runs and history.
- `models/DisplayContent.js`: source, sourceKey, schedule/emergency links and severity. The unique index is now per source.
- `models/PublishingLog.js`: `restore` trigger and links.
- `config/constants.js`, `config/permissions.js` (new permissions `schedules:read|manage`, `emergency:read|publish`), `config/env.js`.
- `services/ledService.js`: one shared idempotent `publishContentToScreens` for manual, schedule and emergency publishing, plus automatic re-delivery and restore.
- `services/displayPolicy.js`: delegates to the priority queue.
- Also changed: `services/displayService.js`, `services/gatewayService.js` (reconnect hook), `routes/index.js`, `server.js`, `.env.example`, `package.json`.

### Frontend: new files
- `src/pages/schedules/ScheduleCalendarPage.jsx`: Schedule Calendar and dashboard (month/week/day, plus upcoming, active, expired and failed lists)
- `src/pages/schedules/ScheduleFormPage.jsx`: creation and edit, with a live conflict check and occurrence preview
- `src/pages/schedules/ScheduleDetailsPage.jsx`: details, occurrence history, deliveries, changes, cancel
- `src/pages/emergency/EmergencyDashboardPage.jsx`, `EmergencyFormPage.jsx`, `EmergencyApprovalPage.jsx`, `AlertHistoryPage.jsx`
- `src/components/emergency/AlertBits.jsx`, `src/schedules/scheduleMeta.js`

### Frontend: changed files
- `App.jsx`: routes, and pages now load on demand; the first download fell from 682 KB to 426 KB
- `AppLayout.jsx`: Emergency and Schedules navigation
- `components/led/DisplayEngine.jsx`: the priority queue
- Also changed: `pages/display/LiveDisplayPage.jsx`, `realtime/RealtimeProvider.jsx`, `api/endpoints.js`, `auth/permissions.js`, `AnnouncementDetailsPage.jsx` (Schedule button)

## 7. Install and run (Windows PowerShell)

```powershell
cd backend
npm install
npm run migrate:phase6      # once per database (idempotent)
npm run dev                 # the scheduler worker starts with the API

# second window
cd frontend
npm install
npm run dev
```

New optional `.env` settings (defaults shown):
```
SCHEDULER_ENABLED=true
SCHEDULER_POLL_MS=5000
SCHEDULER_LEASE_MS=60000
SCHEDULER_PLAN_INTERVAL_MS=60000
JOB_MAX_ATTEMPTS=5
JOB_RETRY_BASE_MS=15000
DELIVERY_RETRY_LIMIT=3
DELIVERY_RETRY_DELAY_MS=120000
EMERGENCY_SELF_APPROVAL=critical
EMERGENCY_MAX_HOURS=72
COLLEGE_TIMEZONE=Asia/Kolkata
```

## 8. Tests

```powershell
cd backend
npm test                                         # everything (in-memory MongoDB)
node --test tests/schedules.test.js              # scheduling end to end
node --test tests/emergency.test.js              # emergency alerts end to end
node --test tests/schedulePolicy.test.js tests/priorityQueue.test.js tests/jobQueue.test.js   # pure, no DB
cd ..
powershell -ExecutionPolicy Bypass -File .\verify-phase6.ps1 -RunUnitTests
```

The integration tests drive the worker with a **chosen clock** (`runDue(now)`), so "tomorrow 09:00" is tested instantly and repeatably. `verify-phase6.ps1` additionally checks the **real** worker against your MongoDB (≈2 minutes).

| # | Required test | Where |
|---|---|---|
| 1 | Scheduled announcement activation | `schedules.test.js` §1; live script §3 |
| 2 | Automatic expiry | `schedules.test.js` §2 |
| 3 | Daily recurrence | `schedules.test.js` §3; `schedulePolicy.test.js` |
| 4 | Weekly recurrence | `schedules.test.js` §4; `schedulePolicy.test.js` |
| 5 | Schedule cancellation | `schedules.test.js` §5; live script §7 |
| 6 | Emergency priority override | `emergency.test.js` §6; `priorityQueue.test.js`; live script §5 |
| 7 | Emergency expiry | `emergency.test.js` §7; live script §6 |
| 8 | Restore normal content | `emergency.test.js` §7–8 and cancellation; `priorityQueue.test.js` |
| 9 | Duplicate job prevention | `schedules.test.js` §9; `jobQueue.test.js` |
| 10 | Server restart recovery | `schedules.test.js` §10 (crashed worker, late activation, missed window); `emergency.test.js` (planner expiry); `jobQueue.test.js` |
| 11 | Offline gateway recovery | `schedules.test.js` §11 |
| 12 | Unauthorized emergency publishing | `emergency.test.js` §12; live script §4 |

### Expected results

| Check | Expected |
|---|---|
| Schedule due now with display pages open | Run `active`, deliveries "Display confirmed (simulated)" |
| Overlapping exclusive schedule | 409 `SCHEDULE_CONFLICT` |
| Outside the approved window | 400 `OUTSIDE_APPROVED_WINDOW` |
| Staff / Principal create schedule | 403 |
| Physical screen, gateway offline | Delivery `failed` `GATEWAY_OFFLINE`, run `failed`, operators notified; on reconnect → `gateway_received` and the run recovers |
| Publish before authorisation | 409 `NOT_APPROVED` |
| Creator authorises own HIGH alert | 403 `SELF_APPROVAL_NOT_ALLOWED` (CRITICAL is allowed and audited) |
| Viewer / Staff publish alert | 403 |
| Alert live | Feed `emergencyOverride: true`, only the alert plays; schedules stay active |
| Alert expired / cancelled | Override off; scheduled and normal content play again |

## 9. Known limits

- Calendar ranges are limited to 62 days per request (the UI asks month by month).
- If several API instances run, every instance runs a worker. That is safe (atomic claims), but each one adds polling load.
