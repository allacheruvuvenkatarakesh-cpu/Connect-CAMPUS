# Phase 3: Announcement Management

Phase 3 adds the complete announcement system on top of Phases 1–2: create, edit, delete, submit, search, filter, sort, paginate, history and a simulated LED preview. Authentication and role permissions from Phase 2 apply to every new route. Approval (Phase 4) and publishing (Phase 5) aren't implemented yet. The PENDING and APPROVED states exist, and nothing bypasses the permission system to reach them.

## 1. What changed

### Backend: new files
| File | Purpose |
|---|---|
| `src/services/announcementPolicy.js` | Pure permission rules (no database): who can create, see, edit, delete, submit; screen targeting; submission requirements |
| `src/services/announcementService.js` | Database work for announcements, using the policy rules: create, update, delete, submit, duplicates, expiry, history |
| `src/controllers/announcementController.js` | Thin HTTP handlers |
| `src/routes/announcementRoutes.js` | `/api/announcements` routes with permission checks |
| `src/middleware/validationMiddleware.js` | `validateBody`, `validateQuery`, global `sanitizeBody` (strips `$operators`) |
| `src/validation/announcementSchemas.js` | Strict zod schemas with sanitising transforms |
| `src/services/expiryJob.js` | Marks due announcements EXPIRED every minute |
| `src/utils/datetime.js` | College-timezone conversion (wall clock ↔ UTC, DST-safe) |
| `src/utils/sanitize.js` | Tag/control-character stripping, regex escaping, Mongo operator stripping |
| `scripts/migrate-phase3.js` | Database migration |
| `tests/announcements.test.js`, `tests/announcementPolicy.test.js`, `tests/utils.test.js` | Tests |

### Backend: updated files
- `config/constants.js`: statuses `pending` (was `pending_approval`); new lists `EDITABLE_STATUSES`, `EXPIRABLE_STATUSES` and `TEXT_CONTENT_TYPES`.
- `config/permissions.js`: new `screens:target_any` (Super Admin, Principal) and `hasAnyPermission`.
- `models/Announcement.js`: `startAt`, `endAt`, `timezone`, `expiredAt`, `lastEditedBy`, new indexes, window validation.
- `middleware/roleMiddleware.js`: `requireAnyPermission`.
- `middleware/validate.js`: now re-exports from `validationMiddleware.js`.
- `controllers/screens.controller.js`: `?assignable=true`.
- `controllers/simulator.controller.js`: only content inside its start–end window.
- `controllers/dashboard.controller.js`: new status name.
- `routes/index.js`, `app.js`, `server.js` (expiry job), `package.json`.
- `tests/api.integration.test.js`, `tests/models.test.js`.

### Frontend: new files
- Pages: `src/pages/announcements/AnnouncementsPage.jsx`, `AnnouncementFormPage.jsx` (create and edit), `AnnouncementDetailsPage.jsx`, `AnnouncementHistoryPage.jsx`.
- Components: `src/components/announcements/LedPreview.jsx`, `AnnouncementBadges.jsx`; `src/components/ui/ToastProvider.jsx`, `ToastContext.js`.
- Utilities: `src/utils/announcementMeta.js`, `src/utils/datetime.js`.

### Frontend: updated files
`App.jsx` (routes), `main.jsx` (ToastProvider), `api/endpoints.js` (`announcementsApi`), `auth/permissions.js`, `components/auth/ProtectedRoute.jsx` (`anyOf`), `index.css` (duration animation).

## 2. Installation and run (Windows PowerShell)

No new npm packages are needed.

```powershell
cd $HOME\Projects\smart-campus-led\backend
npm run migrate:phase3          # database changes (safe to re-run)
npm test                        # see expected results below
npm run dev

# second terminal
cd $HOME\Projects\smart-campus-led\frontend
npm run dev                     # http://localhost:5173

# third terminal (project root)
powershell -ExecutionPolicy Bypass -File .\verify-phase3.ps1
```

If you're starting from a fresh database, run `npm run seed` and `npm run seed:demo-users` before `npm run dev`.

## 3. Database schema changes

| Collection | Change |
|---|---|
| `announcements` | **Renamed status** `pending_approval` → `pending`; `archived` removed (migrated to `expired`). **Renamed field** `expiresAt` → `endAt`. **New fields:** `startAt` (Date, UTC), `endAt` (Date, UTC), `timezone` (IANA, default `Asia/Kolkata`), `expiredAt`, `lastEditedBy` (User). **New validation:** `endAt` must be after `startAt`. **New indexes:** `{status, endAt}` for the expiry job, `{category, status, createdAt}` for filtering. Existing: `createdAt` and `updatedAt` timestamps, `revision`, soft delete (`isDeleted`, `deletedAt`, `deletedBy`). |
| `approvallogs` | Records `submitted` / `resubmitted` with `fromStatus` → `toStatus` (the migration renames old `pending_approval` values). |
| `notifications` | One `announcement_submitted` notification per Principal and Super Admin on each submission. |
| `auditlogs` | New actions: `announcement.create`, `announcement.update`, `announcement.delete`, `announcement.submit`, `announcement.expire`. |

## 4. Security notes

- **Authentication:** every route requires a JWT. Role permissions are checked before validation, and ownership is checked in the service.
- **Ownership:** staff can only edit, delete or submit their own DRAFT or REJECTED announcements. Other users' drafts return 404 to them. Users who can see an announcement but don't own it get 403 `NOT_OWNER`.
- **Status:** status changes only happen through workflow endpoints. A `status` or `createdBy` field in a body is rejected with 400.
- **Screens:** staff may only target screens assigned to their department. This is enforced on create, update and again at submission time.
- **Sanitising:**
  - HTML tags, control characters and zero-width characters are stripped from titles and messages.
  - `$operator` and dotted keys are removed from every request body.
  - Search terms are regex-escaped.
  - Query parameters are strictly validated: unknown parameters return 400, and `limit` is capped at 50.
- **Emergency alerts:** only roles with `emergency:create` (Principal, Super Admin) can create them, and priority is forced to `emergency`.

## 5. Testing

```powershell
cd backend
npm test
```

| Test file | Phase 3 coverage |
|---|---|
| `announcements.test.js` | **Create** (timezone, audit, defaults, static/scroll animation, HTML stripping, role limits, emergency rules, department screen rules, duplicates). **Invalid data** (15 cases plus `$operator` injection). **Update draft** (owner, merge, revision). **Unauthorized update** (other staff 404, principal 403 `NOT_OWNER`, viewer and operator 403, status/owner injection 400). **Delete draft** (owner soft delete; unauthorized 404/403). **Submit** (incomplete 400, success → PENDING + ApprovalLog + notifications, locked after submit, past end time, rejected → edit → resubmit). **Search, filters, sort, pagination**, visibility per role, stats. **Expired** (job and on-read expiry, drafts untouched, simulator excludes expired and future content). **History** and **assignable screens**. |
| `announcementPolicy.test.js` | Every role × every status × owner/non-owner for create, view, edit, delete, submit, approve and publish flags; the error returned for each refusal (404/403/409); screen targeting; submission requirements; animation rules. No database needed. |
| `utils.test.js` | Timezone conversion (IST, DST, impossible dates) and sanitising |
| All Phase 1 and 2 test files | Still run; updated for the new status and field names |

### Expected result

```
# tests 224
# suites 40
# pass 224
# fail 0
```

Those totals are counted from the test files: 10 files, 40 `describe` blocks, and 224 test cases including generated cases. The suite takes about 1–2 minutes, mostly because bcrypt is deliberately slow.

**What has actually run so far:** my workspace has no MongoDB and can't install npm packages, so I ran everything that needs neither: **63 of 63 pass** (`announcementPolicy`, `permissions`, `scheduleOverlap`, `utils`). These include every announcement creation and permission rule. To prove those tests can catch real mistakes, I planted six permission bugs one at a time, and each was caught:
- staff editing others' drafts
- staff creating emergency alerts
- pending items staying editable
- viewers seeing approved items
- the department screen check being skipped
- operators getting approve rights

The frontend compiles: all 39 modules bundle without errors. The database-backed suites (161 tests) still need your machine.

### End-to-end script

`verify-phase3.ps1` (project root) signs in as the demo staff, principal, operator and viewer accounts, then checks:
- which screens staff may target
- create, duplicate, invalid data, emergency and screen restrictions, and status injection
- updates by the owner and by unauthorized roles
- search, filters and pagination
- submit: incomplete, expired window, success, and locked after submit
- visibility per role
- delete and history

It ends with `ALL PHASE 3 CHECKS PASSED` and leaves one PENDING announcement for Phase 4 testing.

## 6. Expected UI (what you should see)

**Announcements dashboard** (`/announcements`)
- Title bar with **History** and **+ New** buttons. *New* appears only for roles that can create.
- A row of status chips with live counts, e.g. *All (12) · Draft (3) · Pending (2) · Approved (1) · Rejected (0) · Scheduled (0) · Published (4) · Expired (2)*. It scrolls sideways on phones; tap a chip to filter.
- Search box, category dropdown and sort dropdown (Newest, Oldest, Start date, Recently updated, Title A–Z). An *Only my announcements* checkbox appears for staff. Filters are kept in the URL.
- Cards with status/category/priority badges, title, two-line message, schedule (IST), target screens, author and "updated 5 min ago". Emergency cards have a red outline.
- Loading spinner, empty state ("No announcements yet" / "No announcements match these filters"), and an error card with *Try again*. Pagination at the bottom.

**Create and edit announcement** (`/announcements/new`, `/announcements/:id/edit`)
- **Content:** title (character counter), message shown on the LED, optional notes for approvers, category (*Emergency* listed only for Principal/Super Admin), priority (locked for emergencies).
- **Target LED screens:** checkbox cards showing only screens you may target, with building, resolution and "demo (simulated)".
- **Schedule:** start and end date-time pickers in college time (Asia/Kolkata), defaulting to an hour from now and 25 hours from now.
- **Display:** scrolling/static choice, colour pickers with hex fields, font-size slider, display duration in seconds, and scroll speed (or fade/blink for static).
- **LED preview** (right column on desktop, below the form on phones): a black dot-matrix panel showing the message live, scrolling or static, in the chosen colours and font size. A purple **SIMULATED PREVIEW** badge, a "Preview on" screen selector, a yellow bar that fills over the display duration, and a warning if the font is taller than the panel. The caption says it is a browser simulation, not a physical LED screen.
- **Save draft** and **Save & submit** buttons, sticky at the bottom on phones. Field errors appear under each input, with a red banner on top. A green toast confirms "Draft saved" or "Submitted for approval".

**Announcement details** (`/announcements/:id`)
- Badges, title, author, revision. **Edit / Submit for approval / Delete** appear only when the server's `actions` allow them. Delete asks for confirmation.
- Banners for *Pending* ("Waiting for the Principal's review…"), *Approved* ("eligible for publishing…") and *Rejected* (shows the reason).
- LED preview on the actual target screens' sizes, the message, a details list (start, end, timezone, screens, display, colour swatches, created, last edited by, submitted), and a **History** timeline. Navy dots mark workflow events, grey dots mark edits.

**Announcement history** (`/announcements/history`)
- A paginated feed, e.g. "Demo Staff Member (Faculty / Staff) **submitted for approval** · *Mid-semester exams* · 3 min ago". Each entry links to its announcement. Staff see only their own announcements' activity plus published ones; Principal and Super Admin see everything.

**Per role**
- **Staff:** create, edit and delete own drafts, submit.
- **Principal:** sees everything, *Approve* is flagged for Phase 4, can create emergency alerts only.
- **LED Operator:** sees approved and published only, no *New* button.
- **Viewer:** published only, read-only.

## 7. Phase 3 checklist

- [ ] `npm run migrate:phase3` succeeds
- [ ] `npm test` → 224 passed, 0 failed
- [ ] `verify-phase3.ps1` → `ALL PHASE 3 CHECKS PASSED`
- [ ] UI: create a draft on a phone and on desktop; the preview updates live; Save draft → toast → details page
- [ ] UI: Save & submit → status Pending, Edit/Delete disappear
- [ ] UI: as viewer, only published items show, with no New button
- [ ] Phases 1–2 still work: sign-in, users, dashboard, screens, simulator

**Next: Phase 4, approval workflow** (Principal approve/reject with reasons). Waiting for your confirmation.
