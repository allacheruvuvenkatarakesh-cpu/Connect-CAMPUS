# Phase 8 — ERP integration

CampusConnect can now read academic and administrative data from a college ERP: exam schedules, the academic calendar, holidays, placement drives, departments, events, and student/staff notices. It validates everything, keeps an import history, and turns eligible items into **announcement drafts**. People still review and submit those drafts, the Principal approves them, and an operator publishes them. **ERP data never publishes anything by itself.**

> **No real college ERP was connected during development.** There is no public or standard college-ERP API, and no ERP documentation or credentials were provided. Everything is therefore built and tested in two ways:
> * **MOCK mode** uses built-in sample data. It is labelled MOCK everywhere, drafts made from it are titled `[MOCK]`, and it can never show as a "verified live ERP".
> * **REST mode** uses a generic JSON REST client with field mapping. It was tested against a local fake ERP server and against the included `scripts/mock-erp-server.js`. It still has to be configured from **your** ERP's documentation (section 8).

---

## 1. Architecture

```
College ERP (REST/JSON)                     CampusConnect backend (Express, same process)
───────────────────────                     ───────────────────────────────────────────────────────────
GET /…/exams  ◄── RestErpAdapter ─────────  erpClient.js      URL safety, auth header, timeout, size
GET /…/holidays   (or MockErpAdapter:                          limit, no redirects, retries, JSON only
GET /…/…           sample data, offline)
                                            erpPolicy.js      (pure) items path → field map → validate
                                                              → sanitise → hash → draft text
                                            erpSyncService.js  lock → import → dedupe → removed →
                                                              auto-drafts → run history → audit/notify
                                            Phase 6 job queue  scheduled "erp.sync" jobs, retries,
                                                              crash recovery
                                            erpDraftService.js record → createAnnouncement() (DRAFT)
                                                              (+ Telugu via the Phase 7 AI module)
                                            Phase 3/4 workflow submit → Principal approval → operator
```

The integration lives inside the existing Node/Express backend. There is no new service, and the only new dependency is Node's built-in `fetch`.

## 2. Database changes

| Collection | New / changed | Purpose |
|---|---|---|
| `erpconnections` | **new** `ErpConnection` | Mode, URL, auth (env-variable name or AES-256-GCM ciphertext with `select:false`), endpoints with field maps, schedule, auto-draft types, health (last test, live verification, last sync, failure streak), sync lock |
| `erprecords` | **new** `ErpRecord` | One validated item. Unique `(connection, type, externalId)`. Stores hash, version, status (new/updated/unchanged/invalid/draft_created/removed), validation errors, matched department, linked announcement, `changedSinceDraft`. The raw ERP payload is **not** stored. |
| `erpsyncruns` | **new** `ErpSyncRun` | Sync history: trigger (manual/scheduled/retry), status, per-type counts, failures, duration |
| `announcements` | **3 fields added** | `audience`, `targetDepartments[]`, `erpSource{connection, record, type, externalId, version, mock}` + unique partial index on `(erpSource.record, erpSource.version)` |
| `jobs` | reused | `erp.sync` jobs (Phase 6 queue) |
| `notifications` | 2 types added | `erp_sync_failed`, `erp_drafts_created` |

All new fields have defaults. **No migration is needed**, and announcement statuses and approval history are unchanged. Department records are reference data only: the ERP never edits CampusConnect's departments.

## 3. Safety rules and how they are enforced

| Rule | Enforcement |
|---|---|
| Never publish automatically | ERP code only calls `createAnnouncement()`, and the result is always status `draft`. Submitting, approval and publishing stay with people. Tests cover draft → submit → Principal approval, and confirm that approval never publishes. |
| Human approval | Drafts go through the normal Phase 4 workflow. With Telugu (AI), the Phase 7 review gate also applies. |
| No duplicate records | Unique index per (connection, type, externalId), a content hash, and in-batch duplicate counting. |
| No duplicate drafts / notifications | Unique partial index on (record, version). Automatic drafts are created only for new or changed records. Failure notifications fire once per failure streak, and auto-draft notifications once per run. |
| Only admins configure | `erp:manage` (Super Admin) for configuration, tests, syncs and drafts. `erp:read` (Super Admin, Principal) for viewing. Enforced on the server. |
| Validate incoming data | Strict per-type zod schemas, real calendar dates, sanitised text, unknown fields dropped, bounded sizes, record-count and response-size limits. |
| Protect credentials | Env-variable **name** (only `ERP_CRED_*`, so an admin cannot point at `JWT_SECRET`) or AES-256-GCM encrypted secret. Never returned, never logged (audit stores changed field *names*). Error messages are scrubbed of the secret and query strings. Archiving erases the stored secret. |
| Don't call internal addresses (SSRF) | http(s) only. https unless `ERP_ALLOW_HTTP`. No credentials or query in the base URL. Link-local/metadata addresses blocked, and loopback blocked in production. Host names are resolved and checked. Redirects refused. Paths cannot leave the host. Optional `ERP_ALLOWED_HOSTS` allow-list. |
| Rate limiting | Test, sync and draft calls are limited per user (`ERP_RATE_LIMIT_PER_MINUTE`) on top of the global API limiter. |
| Audit | `erp.connection.create/update/archive/test`, `erp.sync`, `erp.record.draft/ignore`, plus the normal `announcement.create` audit (with ERP provenance). |
| Mock ≠ live | MOCK connections show "MOCK · sample data" and are never `verifiedLive`. Their drafts are titled `[MOCK]` and carry `erpSource.mock: true`. A REST connection is "verified" only after a successful test of the saved settings, and changing URL or credentials withdraws it. |

## 4. Environment variables (`backend/.env`)

| Variable | Default | Meaning |
|---|---|---|
| `ERP_ENCRYPTION_KEY` | *(empty)* | 32-byte key (64 hex chars or base64) that encrypts secrets typed in the UI. Empty = only `ERP_CRED_*` variables can be used. Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. If it changes, stored ERP secrets must be entered again. |
| `ERP_CRED_<NAME>` | — | A credential kept in the environment. In the UI you type only its name. |
| `ERP_ALLOWED_HOSTS` | *(empty)* | Comma-separated allow-list (`erp.college.edu,*.college.edu`). Recommended in production. |
| `ERP_ALLOW_HTTP` | true in dev, false in prod | Allow `http://` ERP URLs (only on a trusted campus network) |
| `ERP_TIMEOUT_MS` | 15000 | Per request |
| `ERP_MAX_RETRIES` | 1 | Retries for timeouts, 5xx, 429 and network errors |
| `ERP_MAX_RESPONSE_BYTES` | 5242880 | Largest response accepted |
| `ERP_MAX_RECORDS_PER_ENDPOINT` | 2000 | Larger lists are refused (filter them at the ERP, e.g. by term) |
| `ERP_MIN_SYNC_INTERVAL_MINUTES` | 15 | Shortest schedule allowed |
| `ERP_SYNC_ENABLED` | true | Global switch for scheduled sync (manual sync still works) |
| `ERP_RATE_LIMIT_PER_MINUTE` | 10 | Per user, for test, sync and draft calls |
| `MOCK_ERP_API_KEY`, `MOCK_ERP_PORT` | random, 5055 | Only for `npm run mock-erp` |

Scheduled sync also needs the Phase 6 worker (`SCHEDULER_ENABLED=true`, the default).

## 5. Install and run (Windows PowerShell)

```powershell
cd backend
npm install                       # no new packages
# add the Phase 8 block from .env.example to .env, at least ERP_ENCRYPTION_KEY
npm run dev                       # backend on :5000

cd ..\frontend
npm install
npm run dev                       # http://localhost:5173  → ERP Integration (Super Admin / Principal)

# optional: a local REST "ERP" with sample data, to try REST mode without a real ERP
cd ..\backend
$env:MOCK_ERP_API_KEY = 'choose-a-long-random-value'
npm run mock-erp                  # http://localhost:5055

# tests
npm test                          # backend (all phases; needs internet once for the MongoDB test binary)
cd ..\frontend; npm test; npm run build
cd ..; powershell -ExecutionPolicy Bypass -File .\verify-phase8.ps1 -RunUnitTests
```

## 6. Using it

1. Sign in as a Super Admin and go to **ERP Integration**, then **Add connection**.
2. Choose **MOCK** to try the workflow, or **REST** for your ERP: base URL, authentication, endpoints and field mapping.
3. **Test connection**. A REST connection becomes **Live · verified** after a successful test of the saved settings.
4. Press **Sync now**, or pick a schedule. Watch the dashboard counters and the **Recent synchronisation logs**.
5. In **Imported records**, open a record to see its validated data, or why it was rejected, and the **draft preview** (including what the ERP did not provide).
6. Press **Create announcement draft**, optionally with Telugu via AI. Open the draft, complete missing facts and screens, and **submit**. The Principal approves as usual. The record page shows the approval status.
7. When the ERP changes a record after drafting, the record shows "ERP changed" and the dashboard counts it. A new draft can then be made for the new version.

Screenshots of these screens are in `docs/screenshots/phase8/`. They come from the real built frontend with API responses produced by the real validation and draft code.

## 7. Known limitations

* **No real ERP was tested.** The REST client is generic (GET + JSON list + field mapping). ERPs that need OAuth2 client-credentials, sessions/cookies, SOAP/XML, CSV exports, POST queries, pagination across several pages, or per-request signatures are **not** supported yet and would need an adapter written from their documentation.
* Pagination is not followed: each endpoint must return the whole list (up to `ERP_MAX_RECORDS_PER_ENDPOINT`). Filter at the ERP, for example by current term.
* Ambiguous dates are rejected rather than guessed. Dates are treated as day-first (Indian convention).
* DNS checks happen before the request (no DNS pinning), so a host that changes its DNS answer between check and request is not fully blocked. Use `ERP_ALLOWED_HOSTS` in production.
* Database-backed integration tests (`tests/erp.test.js`, 30 tests) were **not run in the development environment** because the MongoDB test binary download was blocked there. Run `npm test` on your PC.
* Drafts need screens chosen if the ERP item has no department that matches a CampusConnect department code.
* Audience (`students`/`staff`/`all`) and target departments are stored and shown to approvers. Where the announcement is displayed is still decided by the selected LED screens.

## 8. Connecting a real college ERP (manual steps)

1. **Get written API documentation and credentials from the ERP vendor or the college IT team.** You need the base URL, the authentication method, the endpoint for each data type, the response format, and permission to use the data. Do not scrape the ERP's web pages.
2. Check the API returns **JSON lists** over **GET**. If it needs OAuth2, POST, SOAP or pagination, the generic REST mode is not enough (see limitations).
3. Ask for a **read-only** API account limited to the data you need, ideally reachable only from the CampusConnect server's IP address.
4. Put the credential on the server: `ERP_CRED_COLLEGE=…` in `backend/.env` (recommended), or set `ERP_ENCRYPTION_KEY` and type the secret in the UI.
5. Set `ERP_ALLOWED_HOSTS=erp.your-college.edu` and keep `ERP_ALLOW_HTTP=false` in production.
6. Create a **REST** connection: base URL, auth method and header name, the `ERP_CRED_COLLEGE` name, and a cheap **test path**.
7. For each data type the ERP offers, enable it, enter its path, the *items path* if the list is nested (e.g. `data.items`), and a **field mapping** from the ERP's field names to ours (the form lists every field and marks the required ones). Example: `externalId = exam_id`, `subject = course.name`, `date = exam_date`.
8. **Test connection** until it shows *Live · verified*, then **Sync now** with *Manual only* scheduling. Check **Imported records**: invalid records show which field is wrong. Adjust the mapping and sync again.
9. Make sure CampusConnect department **codes** match the ERP's (e.g. `CSE`) so drafts target the right screens.
10. Only when the imports look right: choose a schedule and, if wanted, automatic drafts for selected types.
