# Phase 8 — Test report

**Date:** 2026-12-18  **Build:** backend 0.8.0, frontend 0.8.0

## Phase 7 gate (checked before starting Phase 8)

Phase 7 was re-verified first: all 207 backend tests that do not need MongoDB passed, all 19 frontend tests passed, and the production build was clean. Nothing was failing. As already reported for Phase 7, its database-backed tests, the real OpenAI calls and the real microphone were **not** exercised in the development environment.

## Summary

| Suite | Where | Result |
|---|---|---|
| Backend tests that need no MongoDB, all phases (39 new for Phase 8) | dev environment | **246 / 246 passed** |
| Frontend tests (6 new ERP helper tests) | dev environment | **25 / 25 passed** |
| `tests/erp.test.js`: 30 HTTP integration tests (in-memory MongoDB + local fake REST ERP) | **not run here** (MongoDB test-binary download blocked) | run `cd backend; npm test` |
| Other database-backed suites of Phases 1–7 | not run here (same reason) | run `npm test` |
| Mutation check of 21 ERP safety rules | dev environment | 20 caught. 1 survivor is an extra origin check that the path rules already cover (kept as defence in depth). |
| REST client against `scripts/mock-erp-server.js` over real HTTP | dev environment | auth OK; all 7 endpoints fetched and validated; wrong key → `ERP_AUTH_FAILED`; 500 → `ERP_SERVER_ERROR`; HTML → `ERP_INVALID_RESPONSE` |
| Production build, undefined/unused identifier check | dev environment | clean (ERP pages load on demand, 5–16 KB each) |
| Real frontend in headless Chrome (8 screens, desktop + phone) | dev environment | rendered with **no runtime errors**; screenshots in `docs/screenshots/phase8/` |
| App boot with `/api/erp` mounted (no DB) | dev environment | routes answer 503 "Database is not connected", as designed |
| A real college ERP | **not tested**: none available, no documentation or credentials | follow `PHASE8.md` §8 |

## Required test cases

| # | Requirement | Automated coverage | Status |
|---|---|---|---|
| 1 | Successful ERP connection | `erpClient.test.js` (API-key header, bearer/basic headers, items path, test() with sample count); `erp.test.js` (REST connection verified live; unsaved settings tested without saving; mock never "verified live") | ✅ client · ✅* HTTP |
| 2 | Invalid ERP credentials | `erpClient.test.js` (401 → `ERP_AUTH_FAILED`, not retried, key not in message); `erp.test.js` (test fails, verification withdrawn, key not shown); mock `auth_error` scenario | ✅ / ✅* |
| 3 | Failed API requests | `erpClient.test.js` (5xx retried, timeout, unreachable, 404, HTML, missing list, too many records, too large, redirect refused); `erp.test.js` (502 `ERP_SYNC_FAILED` with run details; partial failure keeps working endpoints; failed fetch never removes records) | ✅ / ✅* |
| 4 | Manual synchronisation | `erp.test.js` (counts fetched/new/invalid/duplicates; field mapping applied; department matched) | ✅* |
| 5 | Scheduled synchronisation | `erpPolicy.test.js` (slot keys); `erp.test.js` (planner enqueues one job per slot even when planning twice; worker runs it) | ✅ / ✅* |
| 6 | Duplicate record prevention | `erp.test.js` (re-sync changes nothing; in-batch duplicates; changed data → new version; one draft per record version → 409; auto-drafts not repeated); `erpModels.test.js` (unique indexes); `erpPolicy.test.js` (stable hash) | ✅ / ✅* |
| 7 | Invalid or incomplete ERP data | `erpPolicy.test.js` (bad/ambiguous dates, missing fields, end before start, deadline after drive, missing audience, bad ids, sanitising, unknown fields dropped, own `__proto__` keys ignored); `erp.test.js` (invalid items stored with reasons, listed, never drafted) | ✅ / ✅* |
| 8 | Announcement draft generation | `erpPolicy.test.js` (texts for every type; missing facts listed, not invented; `[MOCK]` label); `erp.test.js` (preview creates nothing; draft via normal rules with screens, departments, audience and `erpSource`; past/invalid records refused; Telugu via the Phase 7 AI) | ✅ / ✅* |
| 9 | Human approval workflow | `erp.test.js` (draft → submitted by a person → Principal approves → still not published; AI-translated drafts blocked until reviewed; `erpSource` cannot be forged) | ✅* |
| 10 | Unauthorized access | `erp.test.js` (401; staff/operator/viewer 403; principal read-only; drafts need erp:manage + announcements:create); `erpModels.test.js` (DTO has no secret); credential-env names restricted to `ERP_CRED_*` | ✅ / ✅* |
| 11 | Synchronisation recovery after failure | `erp.test.js` (next sync resets the failure streak; failed scheduled sync retried by the queue and succeeds as `retry`; crashed run closed by the planner; lock prevents parallel syncs) | ✅* |

\* These rows include assertions from `tests/erp.test.js`, which needs MongoDB and still has to be run on your machine. While writing it I checked it by hand against the code, which caught and fixed three test bugs and one production bug (the job `ref` type).

## Manual test steps

| Step | Action | Expected |
|---|---|---|
| M1 | Super Admin → ERP Integration → Add connection → MOCK → Create | "MOCK · sample data" badge; MOCK banner on the dashboard |
| M2 | Sync now | Success: about 18 fetched, 3 invalid, 1 duplicate; logs and counters update |
| M3 | Imported records → filter Invalid | Each shows the reason (e.g. "date is not a valid date") |
| M4 | Open a holiday → Create announcement draft | Draft titled `[MOCK] Holiday: …`, status Draft; record shows "Draft created"; a second attempt is refused |
| M5 | Settings → Simulate "ERP server error" → Sync now | Error shown, failed run in history, one notification; switch back to Normal → next sync succeeds |
| M6 | `npm run mock-erp`; REST connection to `http://localhost:5055`, header `X-API-Key`, printed key, test path `/api/v1/health`, endpoints `/api/v1/exams` etc. | Test → "Live · verified"; sync imports the same sample data over HTTP |
| M7 | Change the key in settings → Test | "rejected the credentials (401)"; verification removed |
| M8 | Schedule "Every 15 minutes" | A scheduled run appears in history without pressing Sync |
| M9 | Submit an ERP draft (fill screens/times) → sign in as Principal → Approvals | ERP source card visible; approve → Approved, not published until an operator publishes |
| M10 | Sign in as Staff or Viewer → `/erp` | Access denied; no ERP menu item. Principal sees the dashboard but no settings, sync or draft buttons. |
