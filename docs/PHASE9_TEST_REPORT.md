# Phase 9 — Test report

**Date:** 2026-12-18  **Build:** backend 0.9.0, frontend 0.9.0, gateway agent 0.9.0
**Physical hardware tests: none performed.** No LED controller was contacted.

## Phase 8 gate (checked before starting)
All 246 backend tests that do not need MongoDB passed, all 25 frontend tests passed, and the build was clean. Nothing was failing. As reported for Phase 8, its database-backed tests could not run in the development environment.

## Summary

| Suite | Where | Result |
|---|---|---|
| Backend tests that need no database, all phases (18 new: hardware policy 10, gateway contract 8) | dev environment | **264 / 264 passed** |
| **Backend ↔ agent contract test**: real `/gateway` namespace (gatewayService) + real gateway agent, only the 3 database lookups stubbed | dev environment | **8 / 8 passed** |
| Gateway agent tests (`gateway-agent`, unit + full run against a fake backend) | dev environment | **28 / 28 passed** (also 3 repeated runs, all passed) |
| Frontend tests (5 new LED helper tests) | dev environment | **30 / 30 passed** |
| `backend/tests/led.test.js`: 17 HTTP integration tests incl. the full workflow with the real agent and MongoDB | **not run here** (MongoDB test-binary download blocked) | run `cd backend; npm test` |
| Earlier phases' database-backed suites | not run here (same reason) | run `npm test` |
| Production build, undefined/unused identifier check | dev environment | clean (LED Operations 18 KB, Hardware discovery 11 KB, loaded on demand) |
| Real frontend in headless Chrome (4 screens) + real agent simulator preview | dev environment | rendered with no runtime errors; screenshots in `docs/screenshots/phase9/` |
| Physical LED board | **not tested** | requires controller information (see PHASE9_HARDWARE_INFO_NEEDED.md) |

## Required test cases

| Requirement | Coverage | Status |
|---|---|---|
| Gateway registration | `led.test.js` (Super Admin only; key shown once, stored hashed, never listed) | ✅* |
| Gateway authentication | contract test (real `verifyGatewayKey`: wrong key refused, right key connects); agent tests; `led.test.js` | ✅ / ✅* |
| Mock controller connection | agent tests (mock modes, health check); contract test (`gateway:test` round trip, simulated only) | ✅ |
| Message formatting | agent unit tests (cleaning, no truncation of approved text, palette mapping with warnings, unsupported image/video, Telugu font warning, speed/duration clamps) | ✅ |
| Approved announcement delivery | contract test (real `sendToGateway` → agent → mock → report → backend); `led.test.js` (full HTTP workflow ending in *Controller accepted (simulated)*) | ✅ / ✅* |
| Rejection of unapproved announcements | `led.test.js` (draft/pending → 409, no job created) on top of the existing Phase 4–5 publish rules | ✅* |
| Queue processing | agent tests (persistent queue, emergency first, restart resumes queued jobs) | ✅ |
| Retry handling | agent tests (backoff, flaky → success, offline → failed after limit, reject → no retry); `led.test.js` (manual retry and `RETRY_LIMIT_REACHED`) | ✅ / ✅* |
| Duplicate prevention | agent tests (duplicate job acknowledged and delivered once); `led.test.js` (same requestId → same job; in-flight → 409 `DUPLICATE_JOB`) | ✅ / ✅* |
| Network disconnection | agent tests (reports kept while the backend is silent, sent after the connection drops and returns); `led.test.js` (gateway drop → jobs **Unknown**, gateway offline, test reports `GATEWAY_OFFLINE`) | ✅ / ✅* |
| Gateway recovery | agent tests (restarted agent resumes queue and outbox from disk); `led.test.js` (reconnect, new jobs flow) | ✅ / ✅* |
| Unauthorized access | `led.test.js` (staff/viewer refused for jobs, status, tests, hardware edits; principal read-only) | ✅* |
| Delivery status accuracy | hardware policy tests (report rules); contract test (simulated marking, fake `display_confirmed` refused 3 ways, reports about other gateways refused); agent tests (mock never sends `display_confirmed`) | ✅ |
| Simulator vs real hardware reporting | contract + `led.test.js` (`isSimulated`, "(simulated)" labels, `simulatorMode: true`, `physicalDisplayConfirmed: false`) | ✅ / ✅* |

\* Includes assertions from `led.test.js`, which needs MongoDB and still has to be run on your machine.

## Issues found and fixed during testing
* The connection test ignored a healthy agent's answer if another (silent) socket of the same gateway was connected. It now uses any answering agent.
* A delivery report could overtake the backend's own "gateway received" step and leave a gap in the history. The implied step is now recorded first.
* Bearer tokens were only partly redacted in the agent log ("Bearer" hidden, token not). Fixed and tested.
* The "simulated adapter" note was recorded under the wrong status in the history. It now uses the job's current status.

## Manual tests (to do on site)
1. Run `npm test` in `backend` and `gateway-agent`, and `npm test` in `frontend`.
2. Start the backend, frontend and an agent (MOCK). Follow the simulator demonstration in PHASE9.md §8.
3. Fill in Hardware discovery for the main-gate screen from LedArt Lite and the controller label (collected safely). Send the missing items to the supplier.
