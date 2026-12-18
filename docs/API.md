# API Reference (Phases 1–6)

Base URL: `http://localhost:5000/api` in development, or your deployed backend URL plus `/api`.

## Conventions

**Responses.** Every endpoint returns one of:

```json
{ "success": true,  "data": { }, "meta": { "page": 1, "limit": 20, "total": 3, "totalPages": 1 } }
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "…", "details": [{ "field": "email", "message": "…" }] } }
```

**Authentication.** Send `Authorization: Bearer <accessToken>`. Access tokens last 15 minutes. To get a new one, call `POST /auth/refresh`, which uses the httpOnly refresh cookie.

**CSRF header.** `POST /auth/refresh` and `POST /auth/logout` need the header `X-Requested-With: XMLHttpRequest`. The frontend sends it on every request.

**Common error codes**

| HTTP | code | Meaning |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Bad or unexpected fields (see `details`) |
| 400 | `WEAK_PASSWORD` | Password policy failed (see `details`) |
| 400 | `INVALID_CURRENT_PASSWORD` | Wrong current password on password change |
| 401 | `UNAUTHORIZED` | No token |
| 401 | `INVALID_TOKEN` | Bad signature, wrong issuer/audience, malformed |
| 401 | `TOKEN_EXPIRED` | Access token expired: call `/auth/refresh` |
| 401 | `SESSION_REVOKED` | Password/role changed or "sign out everywhere" was used |
| 401 | `ACCOUNT_DISABLED` | The account was disabled while signed in |
| 401 | `INVALID_CREDENTIALS` | Wrong email or password (same message for both) |
| 401 | `INVALID_REFRESH_TOKEN` / `REFRESH_TOKEN_REUSED` / `NO_REFRESH_TOKEN` | Refresh failed: sign in again |
| 403 | `FORBIDDEN` | Your role lacks the permission |
| 403 | `ACCOUNT_DISABLED` | Correct password, but the account is disabled |
| 403 | `PASSWORD_CHANGE_REQUIRED` | Temporary password: change it first |
| 403 | `CSRF_CHECK_FAILED` | Missing `X-Requested-With` header |
| 403 | `CANNOT_CHANGE_OWN_ROLE` / `CANNOT_DISABLE_SELF` / `CANNOT_DELETE_SELF` | Self-protection rules |
| 404 | `NOT_FOUND` | Unknown resource or route |
| 409 | `CONFLICT` / `DUPLICATE` / `LAST_SUPER_ADMIN` | Duplicate email, or the last Super Admin would be removed |
| 400 | `SUBMISSION_INCOMPLETE` | Announcement is missing screens, dates or a future end time (see `details`) |
| 403 | `NOT_OWNER` / `EMERGENCY_NOT_ALLOWED` / `SCREEN_NOT_ASSIGNABLE` | Announcement ownership, emergency and screen-assignment rules |
| 409 | `NOT_EDITABLE` / `DUPLICATE_ANNOUNCEMENT` | Announcement is no longer a draft, or is a duplicate |
| 403 | `NOT_AUTHORIZED_APPROVER` / `SELF_APPROVAL_FORBIDDEN` / `EMERGENCY_AUTH_REQUIRED` / `CANNOT_CHANGE_OWN_APPROVAL` | Approval rules |
| 409 | `NOT_PENDING` / `ALREADY_REVIEWED` / `EXPIRED` / `REJECTED_NOT_PUBLISHABLE` / `NOT_APPROVED` | Workflow state rules |
| 423 | `ACCOUNT_LOCKED` | Too many wrong passwords: temporary lock |
| 429 | `RATE_LIMITED` | Too many requests |
| 503 | `SERVICE_UNAVAILABLE` | MongoDB is down |

---

## Authentication: `/api/auth`

### POST `/auth/login`. Public, rate limited.

```json
{ "email": "admin@college.local", "password": "…" }
```

**200**: also sets the `scl_refresh` cookie (httpOnly, `Path=/api/auth`).

```json
{ "success": true, "data": {
  "accessToken": "eyJ…", "tokenType": "Bearer", "expiresIn": 900,
  "user": { "_id": "…", "name": "System Administrator", "email": "admin@college.local",
            "role": "super_admin", "roleLabel": "Super Admin", "isActive": true,
            "mustChangePassword": false, "permissions": ["announcements:approve", "…"] } } }
```

Errors: `400 VALIDATION_ERROR`, `401 INVALID_CREDENTIALS`, `403 ACCOUNT_DISABLED`, `423 ACCOUNT_LOCKED`, `429 RATE_LIMITED`.

### POST `/auth/refresh`. Cookie + CSRF header.
Rotates the refresh cookie and returns the same shape as login. If a refresh token that was already used shows up again (outside a 10-second grace window for multiple tabs), every session descended from that login is revoked.

### POST `/auth/logout`. Cookie + CSRF header.
Revokes the refresh token and clears the cookie. Works even when the access token has already expired. Returns `{ "loggedOut": true }`.

### POST `/auth/logout-all`. Authenticated.
Ends every session on every device: it bumps `tokenVersion` and revokes all refresh tokens.

### GET `/auth/profile`. Authenticated, any role.
Returns the current user, including `permissions`.

### PUT `/auth/profile`. Authenticated.
`{ "name"?: string, "phone"?: string }`. Any other field, such as `role` or `email`, is rejected with `400`.

### PUT `/auth/password`. Authenticated.
`{ "currentPassword": "…", "newPassword": "…" }`. Returns a new session (same shape as login). All other sessions are signed out.

### POST `/auth/register`. Requires `users:manage` (Super Admin).
Same body and response as `POST /users`. There is no public sign-up.

---

## Users: `/api/users`. Super Admin only.

| Method | Path | Permission | Body / query |
|---|---|---|---|
| GET | `/users` | `users:read` | `?page&limit&search&role&isActive=true\|false` |
| GET | `/users/:id` | `users:read` | |
| POST | `/users` | `users:manage` | `{ name, email, role, password, phone?, department?, campus?, mustChangePassword? = true }` |
| PUT | `/users/:id` | `users:manage` | any of `{ name, email, role, phone, department, campus, isActive }` |
| POST | `/users/:id/reset-password` | `users:manage` | `{ newPassword }`. The user must change it at next sign-in |
| DELETE | `/users/:id` | `users:manage` | Soft delete; the user is disabled and signed out |

Rules enforced on the server:
- You can't change your own role, disable yourself, delete yourself, or reset your own password here.
- The last active Super Admin can't be demoted, disabled or deleted.
- Changing a user's role, email or active status ends that user's sessions immediately.
- Responses never include `passwordHash`, reset tokens, lockout counters or `tokenVersion`.

**Password policy:** 10–72 bytes, at least one letter and one number, no leading or trailing spaces, not a common password, and must not contain the email name or first name.

---

## Announcements: `/api/announcements` (Phase 3)

All routes require authentication. Every request is checked in four layers:
1. JWT authentication.
2. The role's permission for that kind of action.
3. Strict, sanitised input validation.
4. Service rules: visibility, ownership, status and screen assignment.

### Status workflow

```
DRAFT ──submit──► PENDING ──(Phase 4: approve)──► APPROVED ──(Phase 5: publish)──► SCHEDULED / PUBLISHED
  ▲                  │                                                                    │
  └─edit── REJECTED ◄┘ (Phase 4: reject)                         end time passes ──► EXPIRED
```

- Only **DRAFT** and **REJECTED** announcements can be edited, deleted or submitted. Editing a rejected announcement turns it back into a draft.
- PENDING, APPROVED, SCHEDULED and PUBLISHED announcements become **EXPIRED** automatically once `endAt` passes. A background job does this every minute, and every read checks too. Drafts never expire.
- There is no endpoint that sets a status directly, and `status`, `createdBy` and similar fields are rejected in request bodies.

### Who sees what

| Role | Visible announcements |
|---|---|
| Super Admin, Principal | All |
| Staff | Their own (any status) plus all PUBLISHED |
| LED Operator | APPROVED, SCHEDULED, PUBLISHED |
| Viewer | PUBLISHED only |

Anything you can't see returns **404**, so its existence isn't revealed. If you can see an announcement but may not change it, you get **403 `NOT_OWNER`**.

### Body fields (create and update)

| Field | Type | Rules |
|---|---|---|
| `title` | string | 3–150 chars after sanitising (HTML tags and control characters removed) |
| `content.text` | string | Message shown on the LED, 1–1000 chars |
| `description` | string | Optional notes for approvers, up to 2000 chars, not displayed |
| `category` | enum | `examination`, `holidays`, `college_events`, `placements`, `department_notices`, `general`, `emergency` |
| `priority` | enum | `low`, `normal`, `high`. Emergency alerts are always `emergency` |
| `contentType` | enum | `scrolling_text` or `static_text`. Images and video arrive in Phase 7 |
| `targetScreens` | ObjectId[] | Up to 50. Staff may only target screens assigned to their department; Principal and Super Admin can target any |
| `startAt`, `endAt` | string or null | `"2026-12-10T09:00"` is college time (Asia/Kolkata); an ISO string with `Z` or an offset is also accepted. `endAt` must be after `startAt` |
| `displaySettings` | object | `textColor`/`backgroundColor` hex, `fontSizePx` 8–400, `durationSeconds` 3–3600, `scrollSpeed` 1–10, `animation` (`scroll_left`, `scroll_right`, `none`, `fade`, `blink`; adjusted to fit the content type), `textAlign`, `fontWeight` |

Drafts can be saved without screens or dates. **Submitting** requires at least one screen, both dates, an end time in the future, and a window of at most 366 days.

### Endpoints

| Method | Path | Permission (role level) | Notes |
|---|---|---|---|
| POST | `/announcements` | `announcements:create` (Staff, Super Admin) or `emergency:create` (Principal, emergency only) | **201** with the draft. 403 `EMERGENCY_NOT_ALLOWED`, 403 `SCREEN_NOT_ASSIGNABLE`, 409 `DUPLICATE_ANNOUNCEMENT` (same author, same title and message, still active) |
| GET | `/announcements` | `announcements:read_published` (all roles) | Query: `page` (≥1), `limit` (1–50, default 10), `search` (title, message, description; case-insensitive), `category`, `status` (comma-separated, e.g. `approved,published`), `priority`, `mine=true`, `sort` = `newest` \| `oldest` \| `start_asc` \| `start_desc` \| `updated` \| `title`. Unknown parameters return 400 |
| GET | `/announcements/stats` | all roles | `{ total, byStatus: { draft, pending, … } }` within your visibility |
| GET | `/announcements/history` | all roles | Activity feed (`page`, `limit` ≤ 50) for announcements you can see |
| GET | `/announcements/:id` | all roles | Full announcement plus `actions` |
| GET | `/announcements/:id/history` | all roles | Timeline: workflow events (ApprovalLog) and edits (AuditLog) |
| PUT | `/announcements/:id` | `announcements:edit_own_draft` or `emergency:create` | Partial update; `displaySettings` is merged. 403 `NOT_OWNER`, 409 `NOT_EDITABLE` |
| DELETE | `/announcements/:id` | same as PUT | Soft delete (draft or rejected only) |
| POST | `/announcements/:id/submit` | `announcements:submit` or `emergency:create` | DRAFT/REJECTED → PENDING. Writes an ApprovalLog entry and notifies every Principal and Super Admin. 400 `SUBMISSION_INCOMPLETE` with field `details` |

Owners may change their own drafts. A Super Admin may change any draft. Emergency drafts need `emergency:create`.

**Each announcement in a response includes `actions`:**

```json
"actions": { "isOwner": true, "canEdit": true, "canDelete": true, "canSubmit": true, "canApprove": false, "canPublish": false }
```

The UI shows only the buttons these flags allow. The server enforces the same rules again on every request.

**Example**

```http
POST /api/announcements
Authorization: Bearer eyJ…
Content-Type: application/json

{ "title": "Mid-semester examinations", "category": "examination", "priority": "high",
  "contentType": "scrolling_text", "content": { "text": "Exams begin Monday 9:30 AM" },
  "targetScreens": ["675f…"], "startAt": "2026-12-14T08:00", "endAt": "2026-12-20T18:00",
  "displaySettings": { "textColor": "#FFD400", "backgroundColor": "#000000", "fontSizePx": 40, "durationSeconds": 20 } }
```

## Approvals: `/api/approvals` (Phase 4)

**Who can use these endpoints:** every route requires the `announcements:approve` permission, checked per user:
- The **Principal** always has it.
- A **Super Admin** has it only when another Super Admin has set `canApproveAnnouncements: true` on their account.
- Staff, LED Operators, Viewers and unauthorised Super Admins get **403** on every route.

Denied attempts are written to the audit log.

**Decision rules**, enforced in `announcementPolicy.approvalDenial`:

| Rule | Error |
|---|---|
| Only PENDING announcements can be reviewed | 409 `NOT_PENDING` |
| Nobody reviews their own announcement. **Exception:** a Principal may authorise their own **emergency** alert | 403 `SELF_APPROVAL_FORBIDDEN` |
| Emergency alerts need `emergency:authorize` | 403 `EMERGENCY_AUTH_REQUIRED` |
| The display window must not have ended | 409 `EXPIRED` |
| Two reviewers decide at the same moment: only the first wins | 409 `ALREADY_REVIEWED` |

| Method | Path | Body / query | Result |
|---|---|---|---|
| GET | `/approvals/summary` | | Counts (`pending`, `approved`, `approvedTotal`, `rejected`, `highPriorityPending`, `emergencyPending`), today's decisions, `recentlySubmitted`, `highPriority`, `emergencies`, `myRecentDecisions` |
| GET | `/approvals/pending` | `page`, `limit` ≤ 50, `search`, `category`, `priority`, `emergency=true\|false`, `sort=oldest` (default, fair queue) \| `newest` \| `priority` (emergency → high → normal → low) \| `start_asc` | Pending announcements with `actions` |
| GET | `/approvals/history` | `page`, `limit`, `action` (comma-separated: `submitted,resubmitted,approved,rejected,emergency_authorized`), `mine=true`, `search` (title), `from`/`to` (`YYYY-MM-DD`, college time) | Read-only approval log |
| GET | `/approvals/:id` | | `{ announcement, approvalHistory, reviewBlockedReason }`: full content, target screens (location, size), schedule, author, timeline |
| POST | `/approvals/:id/approve` | `{ "comment"?: string ≤ 500 }` | PENDING → APPROVED (logged as `emergency_authorized` for emergencies). Notifies the author and LED operators |
| POST | `/approvals/:id/reject` | `{ "reason": string 5–500 }` (required) | PENDING → REJECTED. Notifies the author with the reason |

**History entry (response shape)**

```json
{ "_id": "…", "announcementId": "…", "announcementTitle": "Mid-semester exams", "currentStatus": "approved",
  "action": "rejected", "fromStatus": "pending", "toStatus": "rejected",
  "reason": "Please add the exam hall numbers", "comment": "",
  "submittedBy": { "_id": "…", "name": "Demo Staff Member", "role": "staff" },
  "reviewedBy":  { "_id": "…", "name": "Demo Principal", "role": "principal" },
  "at": "2026-12-06T10:15:00.000Z" }
```

**Approval history can't be modified.**
- There are no PUT or DELETE routes; those paths return 404.
- The `ApprovalLog` model blocks every update and delete, including direct model calls.

## Publishing rule (Phase 4 policy, used by the Phase 5 endpoint)

`announcementPolicy.publishDenial` computes `actions.canPublish` and guards `POST /api/display/publish`.
- Only users with `announcements:publish` (LED Operator, Super Admin) may publish.
- Only APPROVED/SCHEDULED/PUBLISHED announcements **with a recorded approval** qualify.
- REJECTED content returns 409 `REJECTED_NOT_PUBLISHABLE`; other unapproved content returns 409 `NOT_APPROVED`; content past its end time returns 409 `EXPIRED`.

The `Announcement` model also refuses to save any approved, scheduled or published announcement that lacks `approvedAt`/`approvedBy`.

## Notifications: `/api/notifications` (Phase 4)

Every signed-in user can use these routes, but only for **their own** notifications. Someone else's notification id returns 404.

| Method | Path | Notes |
|---|---|---|
| GET | `/notifications` | `page`, `limit` ≤ 50, `unread=true`. `meta.unreadCount` included |
| GET | `/notifications/unread-count` | `{ "unread": 3 }` |
| POST | `/notifications/:id/read` | Mark one as read |
| POST | `/notifications/read-all` | `{ "updated": n }` |

Notification types:
- `announcement_submitted`: sent to approvers.
- `announcement_approved` and `announcement_rejected`: sent to the author.
- `announcement_ready_to_publish`: sent to LED operators.

Notifications are deleted automatically after 90 days.

## Real-time events (Socket.IO, Phase 4)

Connect to the API origin with `io(url, { auth: { token: <access token> } })`. The token is verified exactly like REST calls. A refused connection reports `connect_error` with `err.data.code` set to `UNAUTHORIZED`, `INVALID_TOKEN`, `TOKEN_EXPIRED`, `SESSION_REVOKED` or `ACCOUNT_DISABLED`. The server only emits to the user's own room and role room.

| Event | Sent to | Payload |
|---|---|---|
| `session:ready` | the connecting user | `{ userId, role }` |
| `notification:new` | the recipient | the notification (same shape as REST) |
| `announcement:submitted` | approvers | `{ id, title, status, isEmergency }` |
| `announcement:approved` | author, approvers, LED operators | `{ id, title, status, isEmergency }` |
| `announcement:rejected` | author, approvers | `{ id, title, status, reason }` |

## Users: approval authorisation (Phase 4)

`PUT /api/users/:id` accepts `canApproveAnnouncements: true|false`. Rules:
- The target account must be a Super Admin (other roles → 400).
- You can't change it on your own account (403 `CANNOT_CHANGE_OWN_APPROVAL`).
- Every change is audited as `user.approval_authorisation`.

User responses include `canApproveAnnouncements`, and the profile's `permissions` list reflects it.

## Screens: assignable filter (Phase 3)

`GET /api/screens?assignable=true` returns only the screens the caller may target. Without `screens:target_any`, that means screens assigned to the caller's department.

## Phase 1 endpoints (now protected)

| Method | Path | Access |
|---|---|---|
| GET | `/health` | Public |
| GET | `/dashboard/summary` | `dashboard:read`: everyone except Viewer |
| GET | `/screens`, `/screens/:id`, `/screens/:id/status` | `screens:read`: Super Admin, Principal, Staff, LED Operator |
| GET | `/simulator/screens/:id/content` | Public. Simulated screens only, published content only |

---

## Role → permission matrix

| Permission | Super Admin | Principal | Staff | LED Operator | Viewer |
|---|:-:|:-:|:-:|:-:|:-:|
| dashboard:read | ✔ | ✔ | ✔ | ✔ | |
| reports:read, audit:read | ✔ | ✔ | | | |
| users:read, users:manage | ✔ | | | | |
| settings:manage, screens:manage | ✔ | | | | |
| screens:read | ✔ | ✔ | ✔ | ✔ | |
| screens:monitor | ✔ | ✔ | | ✔ | |
| simulator:view | ✔ | ✔ | ✔ | ✔ | |
| screens:target_any | ✔ | ✔ | | | |
| announcements:read_published | ✔ | ✔ | ✔ | ✔ | ✔ |
| announcements:read_own / create / edit_own_draft / submit | ✔ | | ✔ | | |
| announcements:read_approved | ✔ | ✔ | | ✔ | |
| announcements:read_all | ✔ | ✔ | | | |
| announcements:approve | ✔* | ✔ | | | |
| announcements:publish | ✔ | | | ✔ | |
| emergency:create | ✔ | ✔ | | | |
| emergency:authorize | ✔* | ✔ | | | |

\* Super Admin only when explicitly authorised (`canApproveAnnouncements`), Phase 4.

Phase 3 uses the create, edit, submit and read permissions. The approve, publish and emergency-authorize endpoints arrive in Phases 4–8, and their permission rules are already tested through the real middleware.

---

# Phase 5: screens, display engine, publishing, gateways, media

## Screens: `/api/screens`

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/screens` | `screens:read` | `page`, `limit` ≤ 100, `search`, `status` (online/offline/unknown), `integrationMode`, `screenType`, `displayStatus`, `campus`, `department`, `assignable=true`. Each item adds `displayUrl`, `hasDisplayKey`, `liveReceivers`, `gateway`, `gatewayStatus`, `currentContent`, `nowPlayingCount`, `upcomingCount`, `emergencyOverride` |
| GET | `/screens/monitoring/summary` | `screens:monitor` | `{ counts, screens, gateways, last24h: {state: n}, recentProblems, generatedAt }` |
| POST | `/screens` | `screens:manage` | Register. Required: `name`, `code`, `dimensions.widthPx/heightPx`. Optional: `slug` (else from code), `screenType` (outdoor_led, indoor_led, scrolling_board, digital_notice), `orientation`, `displayStatus` (active, maintenance, disabled), `integrationMode` (simulated, hardware), `campus`, `building`, `location`, `departments[]`, `dimensions.pixelPitchMm`, `controller {brand, model, firmwareVersion, protocol, connectionType, notes}`, `gateway`, `capabilities`, `notes`. 201 |
| GET | `/screens/:id` | `screens:read` | Plus `activeContent[]` (with `playingNow`) and `recentDeliveries[]` |
| GET | `/screens/:id/status` | `screens:read` | Connectivity, `liveReceivers`, last heartbeat/disconnect/content update/confirmed delivery, gateway |
| GET | `/screens/:id/history` | `screens:monitor` | Delivery attempts for this screen (same query as `/display/deliveries`) |
| PUT | `/screens/:id` | `screens:manage` | Partial update; `dimensions`, `controller`, `capabilities` are merged. Open display pages refresh |
| POST | `/screens/:id/display-key` | `screens:manage` | `{ key }` **shown once**; existing display pages are disconnected |
| DELETE | `/screens/:id/display-key` | `screens:manage` | Page becomes open to anyone with the link (approved content only) |

Validation errors: 400 `VALIDATION_ERROR` with `details[]`. Duplicate `code`/`slug`: 409 `DUPLICATE`. A hardware screen can't use a simulated brand, protocol, connection type or gateway (400).

## Display & publishing: `/api/display`

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/display/screens/:slugOrId` | Public (`?key=` if the screen has a display key) | Feed for live display pages: `{ mode: "simulation", screen, branding, playlist[], nowPlayingIds[], emergencyOverride, serverTime }`. 404 if not found or key wrong. `Cache-Control: no-store` |
| GET | `/display/branding` | Public | `{ collegeName, logoUrl }` |
| PUT | `/display/branding` | `settings:manage` | `{ collegeName?, logoMediaId? \| null }` |
| POST | `/display/publish` | `announcements:publish` | `{ announcementId, screenIds[1..50] }` → `{ announcement, attemptId, deliveries[] }` |
| GET | `/display/deliveries` | `screens:monitor` or `announcements:publish` | `page`, `limit` ≤ 50, `screen`, `announcement`, `state` (comma list), `simulated=true\|false`, `search` |
| POST | `/display/deliveries/:id/retry` | `announcements:publish` | Only `failed`/`unknown` (else 409 `NOT_RETRYABLE`); content must still be on that screen |
| DELETE | `/display/content/:id` | `announcements:publish` | Stop showing one item on one screen (history kept) |

Publish errors:

| Status | Code | When |
|---|---|---|
| 403 | `FORBIDDEN` | No publish permission |
| 409 | `NOT_APPROVED`, `REJECTED_NOT_PUBLISHABLE`, `EXPIRED` | Announcement not publishable |
| 409 | `SCREEN_NOT_APPROVED` | A screen isn't among the announcement's approved targets |
| 409 | `SCREEN_UNAVAILABLE` | Screen in maintenance or disabled |
| 404 | `NOT_FOUND` | Unknown/inactive screen |

The HTTP 200 means **the request was accepted**, not that anything was displayed. Read each `deliveries[i].state`.

Delivery row: `{ _id, attemptId, announcement {_id,title}, screen {_id,name,code,slug}, state, stateLabel, isSimulated, adapter, trigger, retryCount, errorCode, errorMessage, history[{state,label,at,detail}], initiatedBy, createdAt, updatedAt }`.

States: `queued`, `gateway_received`, `accepted_by_controller`, `display_confirmed`, `failed`, `unknown` (see `docs/PHASE5.md` §3). The state is forward-only. Phase 4's `sent_to_gateway` was renamed to `gateway_received` by `migrate:phase5`.

## Gateways: `/api/gateways`

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/gateways` | `screens:monitor` or `announcements:publish` | Never includes keys (only `apiKeyPrefix`) |
| POST | `/gateways` (alias `/gateways/register`) | `screens:manage` | `{ name, location?, type?, campus?, supportedAdapters?[] }` → `{ gateway, apiKey }` (**shown once**) |
| PUT | `/gateways/:id` | `screens:manage` | `{ name?, location?, isActive?, supportedAdapters? }`. Disabling disconnects it |
| POST | `/gateways/:id/rotate-key` | `screens:manage` | New key once; old sessions disconnected |
| POST | `/gateways/:id/heartbeat` | Header `X-Gateway-Key` | `{ softwareVersion?, screens?: [{ screenId, reachable }] }`. Wrong key → 401 |

### Gateway protocol (Socket.IO namespace `/gateway`)
Connect with `auth: { gatewayId, apiKey }`. A refused connection gets `GATEWAY_AUTH_FAILED`. This protocol belongs to this platform; it is not a controller API.

| Direction | Event | Payload / ack |
|---|---|---|
| server → gateway | `gateway:publish` | `{ logId, attemptId, screen, content }`. Ack `{ received: true }` or `{ received: false, code, message }` (e.g. `NO_ADAPTER`) |
| server → gateway | `gateway:clear` | `{ screenId, contentId }` |
| gateway → server | `gateway:delivery` | `{ logId, state: accepted_by_controller \| display_confirmed \| failed, detail?, code? }`. Only for its own deliveries |
| gateway → server | `gateway:heartbeat` | `{ screens?: [{ screenId, reachable }] }` |

## Display page protocol (Socket.IO namespace `/display`)
Connect with `auth: { screen: <slug or id>, key?: <display key> }`. Unknown screen or wrong key → `DISPLAY_NOT_FOUND`.

| Direction | Event | Payload |
|---|---|---|
| server → page | `display:sync` | Full feed (same as `GET /display/screens/:slug`) on connect and after removals, expiry, schedule activation, screen edits, branding |
| server → page | `display:content` | One item. The page acks `{ accepted, rendered, reason? }` |
| page → server | `display:heartbeat` | Every 30 s. Updates `lastHeartbeatAt` for **simulated** screens only |

## Media: `/api/media`

| Method | Path | Access | Notes |
|---|---|---|---|
| POST | `/media?purpose=announcement\|logo` | `announcements:create`, `emergency:create` or `settings:manage` (logo: `settings:manage`) | Body = raw file bytes. Header `X-File-Name` (URL-encoded). Type detected from bytes: PNG, JPEG, GIF, WebP (≤ 10 MB), MP4, WebM (≤ 50 MB). Errors: 415 `UNSUPPORTED_MEDIA`, 400 `MEDIA_TYPE_MISMATCH`, 413 `FILE_TOO_LARGE`. 201 `{ _id, originalName, mimeType, kind, sizeBytes, purpose, createdAt, url }` |
| GET | `/media` | Signed in | Your uploads |
| GET | `/media/:id` | Signed in | If you may see it |
| GET | `/media/:id/file?exp=&sig=` | Signed URL | Also public while on an active display, or if it is the campus logo. Otherwise 404 |

Announcements accept `contentType: image|video` with `content.media = <media id>` (your own upload) and optional `content.text` caption. They also accept `template` (none, exam_notice, holiday, event, placement, department_notice, emergency_alert) and `displaySettings.fontFamily | transition | showLogo | logoPosition | mediaFit`. Responses add `content.mediaUrl` (signed).

## Reference data
`GET /api/campuses`, `GET /api/departments`. Any signed-in user.

## Real-time events added in Phase 5 (namespace `/`)

| Event | Sent to | Payload |
|---|---|---|
| `delivery:update` | monitors (`screens:monitor`), the publisher | delivery row |
| `screen:online` / `screen:offline` | monitors | `{ screenId, source, at }` |
| `screen:status` | monitors | `{ screenId, lastDelivery? , contentRemoved? }` |
| `gateway:status` | monitors | `{ gatewayId, status, at }` |
| `announcement:published` | author, approvers, monitors | `{ id, title, status, … }` |
| `emergency:alert` | all signed-in users | `{ id, title, text, … }` when an emergency is published |

---

# Phase 6: scheduling, emergency alerts, priority queue

## Schedules: `/api/schedules`

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/schedules` | `schedules:read` | `view` = upcoming, active, completed, cancelled, failed or all; also `status` (comma list), `screen`, `announcement`, `search`, `page`, `limit` ≤ 100. Staff see only schedules of their own announcements |
| GET | `/schedules/dashboard` | `schedules:read` | `{ counts: { upcoming, active, expired7d, failed30d }, upcoming[], active[], expired[], failed[], queue? }` (queue counts for managers) |
| GET | `/schedules/calendar` | `schedules:read` | `from`, `to` (YYYY-MM-DD, ≤ 62 days), `screen?` → `{ events: [{ kind: schedule\|emergency, start, end, status, title, screens, … }] }` |
| POST | `/schedules/preview` | `schedules:manage` | Same body as create (+ `excludeId`) → `{ problems, outsideApprovedWindow, conflicts[], preview[], recurrenceLabel }`. Saves nothing |
| POST | `/schedules` | `schedules:manage` | 201 schedule |
| GET | `/schedules/:id` | `schedules:read` | Schedule plus `runs[]` (history), `upcoming[]`, `deliveries[]`, `changes[]` |
| PUT | `/schedules/:id` | `schedules:manage` | Any create field except `announcementId`. Bumps `revision` |
| DELETE | `/schedules/:id` | `schedules:manage` | Body `{ reason? }` → cancels (history kept) |

Create body:
```json
{
  "announcementId": "…",
  "screenIds": ["…"],
  "startDate": "2027-01-04", "endDate": "2027-01-31",
  "startTime": "09:00", "endTime": "10:00",
  "timezone": "Asia/Kolkata",
  "recurrence": { "type": "weekly", "daysOfWeek": [1, 3], "interval": 1, "unit": "day", "exceptDates": ["2027-01-26"] },
  "priority": 50,
  "conflictPolicy": "exclusive",
  "notes": ""
}
```
- `recurrence.type`: none, daily, weekly or custom. Custom with `unit: "day"` means every `interval` days; with `unit: "week"` it means every `interval` weeks on `daysOfWeek`.
- `conflictPolicy`: exclusive or priority.

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Shape (end before start, weekly without days, never occurs …) |
| 400 | `SCHEDULE_IN_PAST` | Every occurrence is already over |
| 400 | `OUTSIDE_APPROVED_WINDOW` | Outside the announcement's approved start/end |
| 409 | `NOT_APPROVED`, `REJECTED_NOT_PUBLISHABLE`, `EXPIRED` | Announcement not publishable |
| 409 | `SCREEN_NOT_APPROVED` | Screen not among the approved targets |
| 409 | `SCHEDULE_CONFLICT` | Overlap on a shared screen (`details[]`: `scheduleId`, `overlapStart`, `overlapEnd`, `screens`) |
| 409 | `NOT_EDITABLE`, `NOT_CANCELLABLE` | Schedule already completed or cancelled |

Run statuses: `pending`, `activating`, `active`, `expired`, `failed`, `missed`, `cancelled`, `skipped`.

Run error codes: `SCHEDULER_UNAUTHORIZED`, `NO_USABLE_SCREEN`, `DELIVERY_FAILED`, and the publish denial codes.

## Emergency alerts: `/api/emergency`

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/emergency` | `emergency:read` or `emergency:create` | History: `status`, `severity` (comma lists), `search`, `from`, `to`, `page`, `limit` |
| GET | `/emergency/dashboard` | same | `{ live[], pending[], approved[], recent[], last30dBySeverity }` |
| POST | `/emergency` | `emergency:create` | `{ title, message, severity: critical\|high\|medium\|low, targetScreens[], startAt?, endAt, approveAndPublish? }` → 201 |
| GET | `/emergency/:id` | read | Alert plus `events[]` (history) and `deliveries[]` |
| POST | `/emergency/:id/approve` | `emergency:authorize` | `{ comment?, publishNow? }`. The creator can't self-approve unless `EMERGENCY_SELF_APPROVAL` allows it (403 `SELF_APPROVAL_NOT_ALLOWED`) |
| POST | `/emergency/:id/reject` | `emergency:authorize` | `{ reason }` (required) |
| POST | `/emergency/:id/publish` | `emergency:publish` | Returns the alert plus `deliveries[]`. 409 `NOT_APPROVED` before authorisation, 409 `NOT_PUBLISHABLE` if already published, rejected, cancelled or expired, 409 `EXPIRED` |
| POST | `/emergency/:id/cancel` | `emergency:publish` or `emergency:authorize` (creator: own pending) | `{ reason }` (required) |

Statuses: `pending_approval`, `approved`, `rejected`, `scheduled` (published, starts later), `active`, `expired`, `cancelled`.

Times: `"2027-01-04T09:00"` is read as college wall-clock time; an ISO string with `Z` or an offset is an exact instant.

## Real-time events added in Phase 6 (namespace `/`)

| Event | Sent to | Payload |
|---|---|---|
| `schedule:created`, `schedule:updated`, `schedule:cancelled` | monitors, schedule creator | `{ scheduleId, title, at }` |
| `schedule:activated` | monitors, schedule creator | `{ scheduleId, runId, occurrenceKey, late, deliveries[{screen,state,label}] }` |
| `schedule:expired` | monitors, schedule creator | `{ scheduleId, runId, occurrenceKey }` |
| `schedule:failed` | monitors, schedule creator | `{ scheduleId, runId, occurrenceKey, code, message }` |
| `emergency:created` | approvers, monitors, creator | `{ id, title, message, severity, status, screens, startAt, endAt }` |
| `emergency:approved`, `emergency:rejected` | monitors, approvers/creator | same |
| `emergency:published` | **all signed-in users** | same plus `deliveries[]` |
| `emergency:activated` | monitors | alert that started at its start time |
| `emergency:expired`, `emergency:cancelled` | **all signed-in users** | same plus `restoredScreens[]` (and `reason` for cancel) |
| `emergency:alert` | all signed-in users | Phase 5 event, still sent when an alert goes live |

Display items (`/display` namespace and feed) gain `source`, `sourceKey`, `tier`, `severity`, `scheduleId`, `schedulePriority`, `conflictPolicy` and `emergencyAlertId`, so display pages apply the same priority rules offline.

---

# Phase 7: AI announcement assistant

All routes need a signed-in user with the **`ai:use`** permission (Staff and Super Admin). Principal, LED Operator and Viewer get **403**; no token gets **401**. The routes only **return text**. None of them saves, submits, approves or publishes anything. The OpenAI key stays on the server and never appears in a response.

## `/api/ai`

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/status` | — | `{ enabled, provider, model, mock, transcription, languages, limits, promptVersion, reason }` (no key) |
| POST | `/generate-announcement` | `{ instruction (5–2000), inputLanguage: en\|te, inputMode: text\|voice }` | `{ versions: { en, te: { title, description, displayText } }, draft: { category, priority, departmentId, departmentCode, audience, suggestedEndAt, expiryReason }, missingInformation[], warnings[], originalText, inputLanguage, meta }` |
| POST | `/translate` | `{ title, description?, displayText?, from: en\|te, to: en\|te }` (from ≠ to) | `{ language, version, warnings[], meta }` |
| POST | `/improve-announcement` | `{ title, description?, displayText?, language, goal: clearer\|formal\|shorter\|friendly\|grammar, note?, originalText? }` | `{ language, version, warnings[], meta }` |
| POST | `/summarize` | `{ text, language, maxChars (40–1000, default 160) }` | `{ summary, language, warnings[], meta }` |
| POST | `/validate-announcement` | `{ title, description?, displayText?, category?, priority?, startAt?, endAt?, originalText?, generatedByAI?, languageVersions?, useAi? }` | `{ ok, issues: [{ severity: error\|warning\|info, field, message }], aiReviewed }` |
| POST | `/transcribe` | raw audio body (webm/ogg/wav/m4a/mp3, ≤ `AI_MAX_AUDIO_BYTES`), header `X-Speech-Language: en\|te` | `{ text, language, meta }` |

Request bodies are strict: unknown fields such as `status` are rejected with 400. `suggestedEndAt` is a college-time `YYYY-MM-DDTHH:mm`, or `null` when the instruction gives no time.

### Rules applied to every AI answer
* The answer must be one JSON object that matches the schema. Otherwise there is one retry, then **502 `AI_INVALID_RESPONSE`**.
* Text is sanitised: no HTML or markdown, no control characters, length limits applied, Telugu digits turned into 0–9.
* **No invented facts.** If the output has a time, date, venue or number that is not in the instruction, the user gets a warning.
* An expiry is suggested only when the instruction says *when* (tomorrow, a date, a weekday, ఈరోజు/రేపు…). It must be in the future and within 366 days.
* The AI may never pick `emergency` as category or priority. Emergencies go through `/api/emergency`.
* A department is used only if it matches a real active department.
* Translations are checked: names, codes and numbers must survive, and the text must actually be in the target script. Problems come back as `warnings` for the user.

### Errors
| Status | Code | When |
|---|---|---|
| 503 | `AI_NOT_CONFIGURED` | `AI_PROVIDER=disabled` or no `OPENAI_API_KEY` |
| 429 | `RATE_LIMITED` | per-user `AI_RATE_LIMIT_PER_MINUTE` / `AI_RATE_LIMIT_PER_DAY` exceeded (`/validate-announcement` counts only when `useAi` is true) |
| 503 | `AI_PROVIDER_RATE_LIMITED` | OpenAI said 429 (`Retry-After` passed on) |
| 504 | `AI_TIMEOUT` | provider slower than `AI_TIMEOUT_MS` (after retries) |
| 502 | `AI_PROVIDER_AUTH` | OpenAI rejected the key (the key is never echoed) |
| 502 | `AI_PROVIDER_ERROR` | provider 5xx / network failure (after retries) |
| 502 | `AI_INVALID_RESPONSE` | unreadable / schema-breaking answer |
| 422 | `AI_REFUSED` | the model refused |
| 413 / 415 | `FILE_TOO_LARGE` / `UNSUPPORTED_MEDIA` | transcription audio |

Every call is recorded in the audit log (`ai.generate`, `ai.translate`, …) with character count, provider, model, latency and outcome. **The text itself is not stored in the audit log.**

## Announcement fields added (`/api/announcements`)
| Field | Notes |
|---|---|
| `originalText` | The instruction (typed or spoken), ≤ 2000 |
| `generatedByAI` | Can be set to `true`; once true it cannot be switched back to false |
| `primaryLanguage` | `en` \| `te` \| `both` (default `en`) |
| `languageVersions` | `{ en, te }`, each `{ title, description, displayText }` on input (stored as `text`), or `null` |
| `aiGeneration` (input) → `aiGenerationMetadata` (stored) | provider, model, promptVersion, inputMode, inputLanguage, warnings, missingInformation, plus server-set `generatedAt`, `editedAfterGeneration`, `humanVerifiedAt`, `humanVerifiedBy` |
| `aiReviewConfirmed` (input only) | `true` records the person and the time of the review. Any later content change clears it. |

**Review gate:** `POST /api/announcements/:id/submit` on an AI-generated announcement that nobody has confirmed returns **400 `SUBMISSION_INCOMPLETE`** with detail `{ field: 'aiReview' }`. Every other Phase 3–6 rule is unchanged: drafts only, owner/permission checks, Principal approval, operator publishing.

---

# Phase 8: ERP integration

Permissions: **`erp:read`** (Super Admin, Principal) and **`erp:manage`** (Super Admin). Staff, LED operators and viewers get **403**, and requests without a token get **401**. No ERP route submits, approves or publishes anything.

## `/api/erp`

| Method | Path | Permission | Body / query | Returns |
|---|---|---|---|---|
| GET | `/dashboard` | read | — | `{ connections[], totals{ importedRecords, byType, invalidRecords, changedSinceDraft, successfulSyncs, partialSyncs, failedSyncs, pendingDrafts, awaitingApproval, lastSyncAt }, recentRuns[], environment{ encryptionAvailable, credentialEnvs (names only), scheduledSyncEnabled, minSyncIntervalMinutes } }` |
| GET | `/connections` | read | `?includeArchived=true` | connection DTOs (no secrets) |
| GET | `/connections/:id` | read | — | connection DTO |
| POST | `/connections` | manage | see below | 201 connection |
| PUT | `/connections/:id` | manage | any field below | connection |
| DELETE | `/connections/:id` | manage | — | archives the connection, **erases the stored secret** and keeps its records |
| POST | `/test-connection` | manage, rate-limited | `{ connectionId }` **or** `{ config: { mode, baseUrl, testPath, auth, endpoints, mockScenario } }` | `{ ok, mock, code, message, latencyMs, sample, verifiedLive, connection }` |
| POST | `/sync` | manage, rate-limited | `{ connectionId, types?[] }` | 200 run (`success` or `partial`) · **502 `ERP_SYNC_FAILED`** with `details.run` · 409 `ERP_SYNC_IN_PROGRESS` / `ERP_CONNECTION_INACTIVE` |
| GET | `/sync-history` | read | `?connection&status&page&limit` | runs + pagination meta |
| GET | `/sync-history/:id` | read | — | run |
| GET | `/imported-records` | read | `?connection&type&status&q&changed=true&page&limit` | records + meta |
| GET | `/records/:id` | read | — | `{ record, preview{ title, description, displayText, category, audience, departments, screens, startAt, endAt, missing[] }, eligible, problems[], announcement, draftHistory[], connectionMock }` |
| POST | `/records/:id/create-announcement` | manage **and** announcements:create, rate-limited | `{ translate?, targetScreens?, startAt?, endAt?, audience? }` | 201 `{ announcement (status draft), warnings[] }` · 409 `ERP_DRAFT_EXISTS` · 422 `ERP_RECORD_NOT_ELIGIBLE` / `ERP_RECORD_EXPIRED` |
| POST | `/records/:id/ignore` | manage | `{ ignored: boolean }` | record |

### Connection body
```jsonc
{
  "name": "College ERP",
  "mode": "rest",                       // or "mock" (built-in sample data, never "verified live")
  "vendor": "optional text",
  "baseUrl": "https://erp.college.edu", // https (http only when ERP_ALLOW_HTTP=true); no credentials, ? or #
  "testPath": "/api/health",
  "auth": {
    "type": "api_key_header",           // none | api_key_header | bearer | basic
    "headerName": "X-API-Key",
    "username": "",                     // basic only
    "credentialEnv": "ERP_CRED_COLLEGE",// NAME of a server variable (must start with ERP_CRED_) …
    "secret": "…",                      // … or the secret itself: stored AES-256-GCM encrypted, never returned
    "clearSecret": false
  },
  "endpoints": [
    { "type": "exam", "path": "/api/v1/exams", "enabled": true, "itemsPath": "data",
      "fieldMap": { "externalId": "exam_id", "subject": "course.name", "date": "exam_date" } }
  ],
  "syncIntervalMinutes": 60,            // 0 = manual; otherwise ≥ ERP_MIN_SYNC_INTERVAL_MINUTES
  "autoDraftTypes": ["exam", "holiday"],// eligible new/changed records become DRAFTS
  "translateToTelugu": false,           // via the Phase 7 AI module (then the human-review gate applies)
  "mockScenario": "normal",             // mock only: normal | auth_error | server_error
  "isActive": true
}
```
Changing the URL, test path or credentials withdraws an earlier live verification.

### Data types and fields (after field mapping)
| type | required | optional |
|---|---|---|
| `exam` | externalId, subject, date | courseCode, examType, department, semester, startTime, endTime, venue |
| `calendar` | externalId, title, startDate | endDate, category, description |
| `holiday` | externalId, name, date | endDate, description |
| `placement` | externalId, company | role, driveDate, registrationDeadline, eligibleDepartments, eligibility, venue, description |
| `department` | externalId, code, name | hod (reference data only, never an announcement) |
| `event` | externalId, title, date | startTime, endDate, endTime, venue, department, organizer, description |
| `announcement` | externalId, title, body, audience (students/staff/all) | department, validFrom, validUntil |

* **Dates:** `YYYY-MM-DD`, ISO date-times, day-first `DD-MM-YYYY`, `DD/MM/YYYY` or `DD.MM.YYYY`, `20 Dec 2026` and `Dec 20, 2026`. Ambiguous month-first dates are rejected.
* **Times:** `HH:mm` or `9:30 AM`.
* **Department codes:** 2–20 letters, digits, `_` or `-`.
* Text is sanitised and unknown fields are dropped. Invalid items are stored with their reasons and never become announcements.

### Sync rules
* One record is kept per (connection, type, externalId) by a unique index. A hash of the validated data decides whether a record is *unchanged* or *updated* (new version).
* Repeated ids inside one response count as duplicates and are imported once.
* After a **successful** fetch, items missing from the response are marked `removed`. A failed fetch never removes anything.
* Only one sync runs per connection at a time. The lease expires if a process dies.
* Scheduled sync runs through the Phase 6 job queue: one `erp.sync` job per interval slot, retried with backoff after a failure. The planner closes runs interrupted by a crash.
* A connection that starts failing notifies the ERP managers **once**. Automatic drafts notify the owner once per run.

### Announcement fields added
`audience` (`all`/`students`/`staff`), `targetDepartments[]` (both may be set through `/api/announcements`), and `erpSource { connection, record, type, externalId, version, mock, importedAt }`. **`erpSource` is server-only**: a request body containing it is rejected. A unique partial index allows one announcement per ERP record version.

---

# Phase 9: LED gateway integration

Full table, permissions and workflow: [PHASE9.md §4](PHASE9.md). Summary:

| Method | Path | Notes |
|---|---|---|
| GET | `/api/gateways/:id/status` | `{ …gateway, agent{ agentVersion, adapters[], queueDepth, outboxDepth, simulatedOnly, lastError }, lastTest, last24h{state: n}, lastCommunicationAt, screens[] }` |
| POST | `/api/gateways/:id/test-connection` | body `{ screenIds? }` → `{ ok, code (OK, GATEWAY_OFFLINE, GATEWAY_TIMEOUT…), detail, latencyMs, adapters[], screens[{ screenId, adapter, simulated, reachable, detail }], simulatedOnly }` |
| GET / PUT | `/api/screens/:id/hardware` | facts: manufacturer, model, controllerId, ipAddress, port, networkType, firmwareVersion, protocol, integrationMethod, sdkOrApiName, documentationUrl, resolutionWidth, resolutionHeight, colorMode, managingApp, managingAppVersion — each `{ value, status: unknown/reported/verified, source, note }`; `verified` requires a source; response includes `readiness{ readiness, adapterAllowed, missing[], unverified[], warnings[] }` |
| POST | `/api/led/jobs` | `{ announcementId, screenIds[], requestId? }` → `{ duplicate, jobs[], announcement }` |
| GET | `/api/led/jobs` | filters `pending`, `state` (comma list), `screen`, `gateway`, `simulated`, `search`, `page`, `limit` |
| GET | `/api/led/jobs/:id` | job + `history[]`, `attempts[]`, `retryable`, `retriesLeft`, `physicalDisplayConfirmed` |
| POST | `/api/led/jobs/:id/retry` | 409 `NOT_RETRYABLE`, `DUPLICATE_JOB`, `RETRY_LIMIT_REACHED` |
| GET | `/api/led/summary` | `{ simulatorMode, realHardwareActive, pendingJobs, last24h{ real, simulated }, recentFailed[], gateways[], screens[], limits }` |

### Gateway protocol additions (Socket.IO `/gateway`)
* `gateway:publish` ack: `{ received: true, adapter, simulated, duplicate?, warnings? }` or `{ received: false, code: NO_ADAPTER | INVALID_JOB | UNSUPPORTED_CONTENT | EMPTY_TEXT | TEXT_TOO_LONG | QUEUE_FULL, message }`
* `gateway:delivery`: `{ logId, state: accepted_by_controller | display_confirmed | failed | unknown, detail, code?, adapter, simulated, displayConfirmedByController? }`. Refusals: `SIMULATED_CANNOT_CONFIRM`, `CONFIRMATION_NOT_SUPPORTED`, `CONFIRMATION_NOT_EVIDENCED`, `STATE_NOT_REPORTABLE`.
* `gateway:test` (server → agent): ack `{ ok, agentVersion, adapters[], screens[], detail }`
* `gateway:heartbeat`: optional `agent{ agentVersion, platform, queueDepth, outboxDepth, adapters[], lastError }`. It is validated strictly (`INVALID_HEARTBEAT`).

---

# Phase 10: mobile app and push notifications

Full description, payload rules and setup: [PHASE10.md](PHASE10.md). Every route requires a session; per-user rate limits apply.

## /api/mobile
| Method | Path | Body / query | Response |
|---|---|---|---|
| GET | `/mobile/dashboard` | — | `{ servedAt, user, counts{ unreadAnnouncements, unreadNotifications, saved }, latest[], categories{}, emergencies[{ _id, title, message, severity, startAt, endAt, live:true }], widgets{ mine?, department?, approvals?, led? } }` |
| GET | `/mobile/announcements` | `scope=for_me\|all`, `category`, `department` (id), `search`, `saved=true`, `unread=true`, `page`, `limit≤50` | items `{ _id, title, summary, te{title,summary}\|null, category, priority, isEmergency, audience, department, targetDepartments, status, publishedAt, startAt, endAt, hasMedia, mediaType, isRead, isSaved }`; meta `{ page, limit, total, totalPages, servedAt }` |
| GET | `/mobile/announcements/:id` | — | item + `description, text, en, te, primaryLanguage, mediaUrl, author, approvedBy, approvedAt, readAt, savedAt, delivery{ screens[], simulatedOnly, physicalDisplayConfirmed }\|null, servedAt` |
| PUT | `/mobile/announcements/:id/state` | `{ read?, saved? }` | `{ _id, isRead, isSaved, readAt, savedAt }`; 404 if not visible |
| POST | `/mobile/announcements/state-sync` | `{ changes: [{ id, read?, saved?, at? }] }` (1–100) | `{ results: [{ id, ok, code? }] }` |

## /api/notifications (additions)
| Method | Path | Notes |
|---|---|---|
| GET | `/notifications` | new filters `topic` (examination…emergency), `type`; items now include `topic, priority, category, push{ status, devices, accepted, failed, at }` |
| PUT | `/notifications/:id/read`, `/notifications/read-all` | PUT forms (POST kept) |
| GET | `/notifications/push-config` | `{ provider, enabled, simulated, vapidPublicKey, topics, lockedTopics }` |
| GET | `/notifications/preferences` | `{ preferences{ pushEnabled, topics{}, quietHours{ enabled, start, end } }, language, push, timezone }` |
| PUT | `/notifications/preferences` | `{ pushEnabled?, topics?{ <topic>: bool }, quietHours?{ enabled?, start? "HH:mm", end? }, language? "en"\|"te" }`; 400 `TOPIC_LOCKED` for emergency |
| GET | `/notifications/devices?endpoint=` | own devices `{ _id, label, platform, endpointHost, language, isActive, disabledReason, createdAt, lastSeenAt, lastSuccessAt, lastFailureAt, lastFailureCode, current }` |
| POST | `/notifications/register-device` | `{ subscription{ endpoint, keys{ p256dh, auth }, expirationTime? }, label?, platform?, language?, previousEndpoint? }` → 201/200 `{ device, created, reassigned }`; 400 `INVALID_SUBSCRIPTION`; 503 `PUSH_NOT_CONFIGURED` |
| DELETE | `/notifications/unregister-device` | `{ endpoint }` or `{ deviceId }` → `{ removed }`; 404 for others' devices |
| POST | `/notifications/test-push` | → `{ push, provider, simulated }`; 409 `NO_DEVICES` |

## /api/announcements (addition)
`GET /announcements?department=mine` — only the user's own department (HOD review).

## Push payload (what a phone receives)
`{ v:1, id, type, topic, emergency, title, body, url:"/m/n/<id>?to=<app path>", tag, sentAt, expiresAt }` — public announcement / emergency text only; workflow notifications use a generic title and no content.

---

# Student sign-up

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/auth/signup-config` | public | `{ enabled, domains[], departments[{ _id, name, code }] }` |
| POST | `/api/auth/signup` | public, 10/hour per IP | `{ name, email, password, department? }` → 201 session (like login) as **Student**; 400 `EMAIL_DOMAIN_NOT_ALLOWED` / `WEAK_PASSWORD`, 409 `EMAIL_TAKEN`, 403 `SIGNUP_DISABLED`. The admin-only `POST /api/auth/register` is unchanged. |

---

# Phase 11: health and monitoring

| Method | Path | Auth | Response |
|---|---|---|---|
| GET | `/api/health` | public | `{ status: ok\|degraded, api, database, scheduler: running\|stopped, uptimeSeconds, startedAt, timestamp, version }` (always 200) |
| GET | `/api/health/live` | public | 200 `{ status: "alive" }`: liveness probe |
| GET | `/api/health/ready` | public | 200 `{ status: "ready" }` when MongoDB is connected, otherwise **503** `not_ready`: readiness probe |
| GET | `/api/system/status` | audit:read or settings:manage (Super Admin, Principal) | `{ version, environment, process, database, scheduler, jobs{ queued, running, completed, failed, overdueQueued, failedLast24h[] }, push{ provider, enabled, last24h{status: n}, activeDevices }, gateways[], deliveries{ last24h{ real, simulated }, screens }, alerts[{ level: critical\|warning\|info, code, message }] }` |

Every response includes `X-Request-Id`; production 500 errors return `Something went wrong (reference <id>)`.
