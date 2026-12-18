# Phase 4: Principal Approval Workflow

Phase 4 adds the Principal's review workflow on top of Phases 1–3:
- a Principal dashboard and pending queue
- a full review page with LED preview, screens and schedule
- approve and reject with recorded reasons
- an append-only approval history
- a notification center
- live updates over **Socket.IO**

All Phase 1–3 features are unchanged.

## 1. Authorization rules and where they are enforced

| Rule | Enforced in |
|---|---|
| Only the Principal and **explicitly authorised** Super Admins can approve | `permissions.hasUserPermission` (used by `requirePermission` on every `/api/approvals` route) and `announcementPolicy.approvalDenial` |
| Staff can't approve, including their own announcements | Same as above. Staff lack `announcements:approve`, and the four-eyes rule blocks self-approval for everyone |
| A Principal may authorise their **own emergency** alert | `approvalDenial` (exception, logged as `emergency_authorized`) |
| Staff only see and edit their own drafts | Phase 3 `announcementPolicy.canView` / `changeDenial` (unchanged, still tested) |
| Operators publish **only approved** announcements; **rejected can't be published** | `announcementPolicy.publishDenial` (feeds `actions.canPublish`, and the Phase 5 endpoint will use it) **and** an `Announcement` model rule: approved, scheduled or published requires `approvedAt` + `approvedBy` |
| Every approval and rejection is recorded | `ApprovalLog` entry, `AuditLog` entry, and notifications on every decision |
| Audit history can't be modified | `appendOnly` plugin on `ApprovalLog`/`AuditLog` (updates, deletes and re-saves throw), and no PUT/DELETE routes exist |
| Checks happen on the backend | All of the above run server-side. The UI only mirrors the server's `actions` flags |

## 2. What changed

### Backend: new files
| File | Purpose |
|---|---|
| `src/services/approvalService.js` | Pending queue, dashboard summary, review detail, history, approve, reject. Double-approval protection, logs, audit and notifications |
| `src/controllers/approvalController.js` | Thin HTTP handlers |
| `src/routes/approvalRoutes.js` | `/api/approvals/*`, approvers only |
| `src/routes/notificationRoutes.js` | `/api/notifications/*`, own notifications only |
| `src/services/notificationService.js` | Store and push notifications; approver and operator recipient lists; notification center queries |
| `src/socket/index.js` | Authenticated Socket.IO server; user and role rooms; emit helpers |
| `src/validation/approvalSchemas.js` | Approve, reject, queue, history and notification query schemas |
| `scripts/migrate-phase4.js` | Database migration |
| `scripts/verify-realtime.js` | Live-event check against the running server (used by `verify-phase4.ps1`) |
| `tests/approvals.test.js`, `tests/realtime.test.js` | Integration tests (REST and real Socket.IO) |

### Backend: updated files
- `models/ApprovalLog.js`: `submittedBy`, `reviewedBy` alias, `announcementTitle`, `comment`; a rejection requires a reason; new indexes.
- `models/Announcement.js`: `approvalComment`; approved-before-publish rule.
- `models/User.js`: `canApproveAnnouncements`.
- `config/permissions.js`: `hasUserPermission`, `effectivePermissionsFor`.
- `middleware/roleMiddleware.js`: per-user permission checks.
- `middleware/authMiddleware.js`: loads the approval flag.
- `services/announcementPolicy.js`: `approvalDenial`, `publishDenial`, `canUserApprove`; the `actions` list gains `canReject`.
- `services/announcementService.js`: submission notifies approvers live; logs `submittedBy`/title; correct `resubmitted` detection.
- `controllers/userController.js` and `validation/authSchemas.js`: granting approval rights.
- `utils/serializeUser.js`: effective permissions.
- `config/constants.js`: notification type `announcement_ready_to_publish`.
- `routes/index.js`, `server.js` (Socket.IO), `scripts/seedDemoUsers.js` (`approver.admin@college.local`), `package.json` (`socket.io-client` dev dependency, `migrate:phase4`).
- Tests: `announcementPolicy`, `announcements`, `api.integration` and `rbac` updated for the new rules.

### Frontend: new files
- Pages:
  - `src/pages/approvals/ApprovalDashboardPage.jsx` (Principal Dashboard)
  - `PendingApprovalsPage.jsx`
  - `AnnouncementReviewPage.jsx`
  - `ApprovalHistoryPage.jsx`
  - `src/pages/NotificationsPage.jsx` (Notification Center)
- Realtime: `src/realtime/RealtimeContext.js`, `src/realtime/RealtimeProvider.jsx`.

### Frontend: updated files
- `App.jsx`: routes.
- `main.jsx`: `RealtimeProvider`.
- `api/endpoints.js`: `approvalsApi`, `notificationsApi`.
- `components/layout/AppLayout.jsx`: Approvals nav and a notification bell with an unread badge.
- `components/ui/Form.jsx`: `success` button.
- `pages/announcements/AnnouncementDetailsPage.jsx`: Review button, live refresh, approval note.
- `pages/UsersPage.jsx`: approval authorisation toggle.
- `utils/announcementMeta.js`, `.env.example` (`VITE_SOCKET_URL`).

## 3. Installation (Windows PowerShell)

```powershell
cd $HOME\Projects\smart-campus-led\backend
npm install                      # adds socket.io-client (dev, for tests and the realtime check)
npm run migrate:phase4           # database changes (safe to re-run)
npm run seed:demo-users          # adds approver.admin@college.local (others are skipped if present)
npm test
npm run dev

# second terminal
cd $HOME\Projects\smart-campus-led\frontend
npm install
npm run dev

# third terminal, project root
powershell -ExecutionPolicy Bypass -File .\verify-phase4.ps1
```

If the frontend and backend are on different domains in production, set `VITE_SOCKET_URL` (or `VITE_API_URL`) and include the frontend origin in the backend's `CORS_ORIGINS`.

## 4. MongoDB schema changes

| Collection | Change |
|---|---|
| `users` | **New** `canApproveAnnouncements: Boolean` (default `false`). Only meaningful for Super Admins. |
| `announcements` | **New** `approvalComment`. **New rule:** `status` approved, scheduled or published requires `approvedAt` and `approvedBy`. Phase 4 fills these already-existing fields: `approvedBy/At`, `rejectedBy/At`, `rejectionReason`, `emergencyAuthorizedBy/At`. |
| `approvallogs` | **New** `submittedBy` (author), `announcementTitle` (snapshot), `comment`. `actor` is exposed as **`reviewedBy`**. A `rejected` entry must have a `reason`. **New indexes** on `{action, createdAt}` and `{submittedBy, createdAt}`. Append-only, as before. |
| `notifications` | **New type** `announcement_ready_to_publish`. Used now for submitted, approved, rejected and ready-to-publish. |
| `auditlogs` | **New actions:** `announcement.approve`, `announcement.reject`, `announcement.emergency_authorize`, `user.approval_authorisation`. |

`npm run migrate:phase4` sets the new defaults and builds the indexes. It also **reports** (but doesn't change) any announcement that is approved, scheduled or published without a recorded approval. Existing approval log entries are never modified.

## 5. Testing

```powershell
cd backend
npm test
```

| Your requirement | Where it's tested |
|---|---|
| Principal approves an announcement | `approvals.test.js`: status, reviewer, sanitised comment, complete log entry, notifications to author and operators, audit, double approval → 409 |
| Principal rejects an announcement | `approvals.test.js`: reason required (missing, too short, tags only), log with reason, author notified, fix → resubmit → "resubmitted" |
| Staff attempts approval | `approvals.test.js` (403 on all 6 endpoints, item stays pending, audited); `announcementPolicy.test.js` |
| Staff attempts to approve own announcement | `approvals.test.js`; `announcementPolicy.test.js` (staff own → 403; four-eyes rule for authorised admins and the Principal; emergency exception) |
| Operator attempts to publish rejected content | `announcementPolicy.test.js` (`publishDenial` → 409 `REJECTED_NOT_PUBLISHABLE`; drafts, pending, unapproved and expired content refused); `approvals.test.js` (model refuses to save rejected → published) |
| Approval history records actions | `approvals.test.js`: history fields, filters, cannot update, delete, findOneAndUpdate or re-save, no API to modify |
| Real-time notifications work | `realtime.test.js`: **real Socket.IO server and clients**. Token required; submit → Principal live notification; approve → author and operator live events; reject → author with reason; another staff member doesn't receive them |
| Unauthorized users can't access approval endpoints | `approvals.test.js`: no token → 401; staff, operator, viewer and unauthorised Super Admin → 403 on all 6 |

### Expected result

```
# tests 286
# suites 52
# pass 286
# fail 0
```

Those totals are counted from the 12 test files, including generated cases.

### What I ran, and what I fixed

My workspace has no MongoDB and can't install npm packages, so the 209 database and Socket.IO tests need your machine. What I could run:
- **77 of 77 database-free tests pass**: announcement policy (51), permissions (11), schedule (7), utilities (8). They include every Phase 4 approval and publish rule.
- **Planted-bug check**: I broke six approval rules one at a time in a throwaway copy of the code, and the tests caught every one:
  - self-approval allowed
  - Super Admin approving without authorisation
  - non-pending items reviewable
  - rejected content publishable
  - expired content approvable
  - Principal blocked from authorising their own emergency
- **Frontend**: all modules compile and bundle.
- **Bugs found and fixed during this phase**:
  - Resubmitting a rejected announcement after editing it was logged as "submitted" instead of "resubmitted".
  - Submission log entries lacked the author and title.
  - The notifications page updated the bell count during render.
  - The approve button had conflicting colour classes.

### End-to-end against your running backend

`verify-phase4.ps1` checks unauthorized access, review, approve, reject, publish eligibility, self-approval, Super Admin authorisation, history and notifications. It then runs `backend/scripts/verify-realtime.js`, which opens real Socket.IO connections as staff and Principal and confirms the live submitted, approved and rejected events. It ends with `ALL PHASE 4 CHECKS PASSED`.

## 6. Expected UI

**Principal Dashboard** (`/approvals`, in the sidebar and in the phone bottom bar for approvers)
- Header with a green "Live updates on" dot, plus **History** and **Review queue** buttons.
- A red banner when emergency alerts are waiting ("2 emergency alerts awaiting authorisation").
- Five stat cards: Pending, High priority, Emergency, Approved (with today's count), Rejected (with today's count).
- Four panels:
  - Emergency alerts awaiting authorisation
  - High-priority announcements
  - Recently submitted
  - Your recent decisions (green/red action pills and current status)

It refreshes by itself when anything is submitted or decided.

**Pending Approvals** (`/approvals/pending`)
- Search, category, and sort (oldest first / priority / newest / starts soonest), plus an "Emergency alerts only" checkbox.
- Cards show badges, the message, author with "submitted 5 min ago", schedule in IST, and target screens. Emergency cards have a red border and a "Needs authorisation" badge.
- A note appears on items you can't review, for example your own.

**Announcement Review** (`/approvals/:id`)
- The large LED preview on the actual screen sizes, the full message, and the author's notes.
- Selected screens with building, location, resolution and a demo flag.
- Schedule card: start, end, how long it runs, seconds per rotation, timezone.
- The approval history timeline.
- **Desktop:** a Decision card with **Approve** (green) and **Reject** (red).
- **Phone:** a sticky bottom bar with both buttons.
- Approve opens a confirmation dialog summarising the screens and schedule, with an optional comment. Reject opens a dialog that requires a reason and offers quick-reason chips (wrong date, unclear message, wrong screens…).
- If you can't decide (for example it's your own), the panel explains why instead of showing buttons.

**Approval History** (`/approvals/history`)
- Marked "Permanent record. Entries cannot be edited or deleted."
- Filters: title search, action, from/to dates, "Only my actions".
- A table on desktop (When, Announcement + reason/comment, Action, Submitted by, Reviewed by, Status change + current status) and cards on phones.

**Notification Center** (`/notifications`, bell icon with a red unread badge in the header)
- All/Unread tabs and "Mark all as read".
- Coloured icons per type: submitted (amber clock), approved (green check), ready to publish (blue megaphone), rejected (red X). Unread items are bold with a navy dot.
- Clicking opens the announcement and marks it read. A toast pops up the moment a new notification arrives.

**Staff experience:** when the Principal decides, a toast appears, the bell count rises, and an open announcement page refreshes on its own. A rejected item shows the reason with an Edit button; after fixing and submitting, the history shows "Resubmitted".

**Users page (Super Admin):** editing another Super Admin shows an amber "Authorise this Super Admin to approve announcements" checkbox. Authorised admins show a "Can approve" badge.

## 7. Phase 4 checklist

- [ ] `npm install` and `npm run migrate:phase4` succeed
- [ ] `npm run seed:demo-users` adds `approver.admin@college.local`
- [ ] `npm test` → 286 passed, 0 failed
- [ ] `verify-phase4.ps1` → `ALL PHASE 4 CHECKS PASSED` (including `ALL REALTIME CHECKS PASSED`)
- [ ] UI: staff submits in one browser; the Principal's bell and dashboard update instantly in another
- [ ] UI: Principal rejects with a reason → staff sees a toast and the reason, edits, and resubmits
- [ ] UI: works on a phone (sticky Approve/Reject bar, bottom navigation)
- [ ] Phases 1–3 still work

**Next: Phase 5, publishing and the live simulated LED receiver.** Waiting for your confirmation.
