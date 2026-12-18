# Database

MongoDB 7, one database (default `campusconnect`; `smart_campus_led` in development). Mongoose 8 models are in `backend/src/models/`. Indexes are created by Mongoose at start-up (`autoIndex`); on very large collections, create them in a maintenance window first.

| Collection | Model | Purpose | Notable indexes / retention |
|---|---|---|---|
| `users` | User | Accounts, role, department, lockout, token version, language, push preferences | unique email (non-deleted); role+isActive; department. Soft delete |
| `refreshtokens` | RefreshToken | Hashed refresh tokens, rotation families | **TTL** at expiry |
| `campuses`, `departments` | Campus, Department | Organisation | unique codes |
| `announcements` | Announcement | Content, workflow state, schedule window, language versions, audience, ERP source | status+publishedAt (Phase 11), status+priority, text index, unique ERP record+version |
| `approvallogs` | ApprovalLog | Approval history (immutable) | announcement, actor |
| `auditlogs` | AuditLog | Who did what (immutable via API) | createdAt, actor, entity, action. **Kept**: archive yearly if large |
| `screens` | Screen | LED screens, controller metadata, hardware discovery | code, slug unique |
| `gateways` | Gateway | Registered gateways (key hash), agent report | — |
| `displaycontents` | DisplayContent | What each screen shows | screen+status, endAt |
| `publishinglogs` | PublishingLog | LED delivery jobs and evidence history | attempt+screen unique, announcement, state |
| `media` | Media | Uploaded image/video metadata (files in `UPLOAD_DIR`) | — |
| `schedules`, `scheduleruns` | Schedule, ScheduleRun | Recurring schedules and occurrences | — |
| `emergencyalerts` | EmergencyAlert | Emergency alerts and events | status+startAt |
| `jobs` | Job | Persistent background job queue | uniqueKey unique; status+runAt; **TTL** for finished jobs |
| `notifications` | Notification | In-app notification history + push result | recipient+createdAt (Phase 11), recipient+topic (Phase 11), unique recipient+dedupeKey; **TTL 90 days** |
| `pushdevices` | PushDevice | Registered phones/browsers (subscription **encrypted**) | endpointHash unique, user+isActive |
| `announcementstates` | AnnouncementState | Read / saved per user | user+announcement unique |
| `erpconnections`, `erprecords`, `erpsyncruns` | Erp* | ERP configuration (secret **encrypted**), imported records, sync history | connection+type+externalId unique |

## Connection
`MONGODB_URI`:
* Docker Compose: `mongodb://campusconnect:<pw>@mongo:27017/campusconnect?authSource=campusconnect`. This user is created by `deploy/mongo-init` with `readWrite` on that database only.
* Atlas: the standard connection string ([SECURITY_AUDIT.md](SECURITY_AUDIT.md) §3).

`MONGODB_MAX_POOL_SIZE` defaults to 20. If MongoDB is unreachable, the API keeps running, `/api/health/ready` returns 503, and data routes answer 503 until it reconnects.

## Migrations
The one-off scripts `backend/scripts/migrate-phase2.js` … `migrate-phase6.js` upgraded data between early phases. They are idempotent, but only needed for databases created before those phases. Phases 7–11 need no migrations: new fields have defaults.

## Backup
See [OPERATIONS.md](OPERATIONS.md) §3 (`deploy/scripts/backup.sh` / `restore.sh`, or Atlas Cloud Backup).
