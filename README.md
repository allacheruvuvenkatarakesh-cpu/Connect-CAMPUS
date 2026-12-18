# CampusConnect AI — Smart Campus Communication & Legacy LED Automation Platform

> **One Mobile. Every Campus Screen. Instant Communication.**

Staff write announcements (with optional AI help, in English and Telugu). The Principal approves them, and LED operators publish them to the campus screens. Students and staff receive them in an installable mobile app with push notifications. Emergency alerts take priority everywhere.

**Status: 1.0.0-rc.1, release candidate (Phase 11).** All automated tests that can run in the development environment pass. Production configuration, CI/CD, monitoring, backups and documentation are complete. **Before go-live** ([docs/PHASE11_TEST_REPORT.md](docs/PHASE11_TEST_REPORT.md)):
1. Run the 332 database integration tests (`cd backend && npm test`, or CI), which could not run in the development environment.
2. Start and verify the Docker stack on the server.
3. Test push on a real phone.
4. Test a backup restore.

| Integration | Real status |
|---|---|
| Physical LED board | **Not connected.** Controller model and protocol unknown; the gateway runs the MOCK adapter. Screens are simulated browser displays ([what is needed](docs/PHASE9_HARDWARE_INFO_NEEDED.md)) |
| College ERP | **Mock only.** No real ERP API confirmed yet |
| OpenAI | Supported; never called during development (mock/fake provider) |
| Push notifications | Web Push (VAPID → FCM on Android) implemented and tested with a fake push service; **not verified on a physical phone** |

## Quick start (development)
```bash
cd backend && npm install && cp .env.example .env    # set JWT_SECRET, SEED_* values
npm run seed && npm run seed:demo-users && npm run dev
cd ../frontend && npm install && npm run dev            # http://localhost:5173  (mobile app: /m)
```
Full guide: [docs/INSTALLATION.md](docs/INSTALLATION.md).

## Production (one server, automatic HTTPS)
```bash
cp .env.production.example .env.production   # fill in; chmod 600
docker compose --env-file .env.production --profile https up -d --build
docker compose --env-file .env.production exec backend node scripts/seed.js
```
Options, Vercel + Render + Atlas, CORS, push and gateway networking: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Repository
| Path | What |
|---|---|
| `backend/` | Node.js 22 / Express 5 API, Socket.IO, background worker, MongoDB (Mongoose) |
| `frontend/` | React 19 + Vite PWA: web app and mobile app (`/m`) |
| `gateway-agent/` | LED gateway agent for the college network (MOCK adapter) |
| `docker-compose.yml`, `deploy/` | Production stack (MongoDB, API, Nginx, Caddy), Mongo init, backup/restore |
| `.github/workflows/` | CI (lint, type check, all tests including DB, build, E2E, Docker), release images, manual deploy |
| `docs/` | Documentation (below) |

## Checks
```bash
npm install && npm run lint && npm run typecheck     # repository root
npm test                                             # backend + gateway agent + frontend
```

## Documentation
| Topic | Document |
|---|---|
| Installation | [INSTALLATION.md](docs/INSTALLATION.md) |
| Architecture | [ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| API | [API.md](docs/API.md) |
| Environment variables | [ENVIRONMENT.md](docs/ENVIRONMENT.md) |
| Database | [DATABASE.md](docs/DATABASE.md) |
| Deployment | [DEPLOYMENT.md](docs/DEPLOYMENT.md) |
| Operations: monitoring, backup, rollback, incidents | [OPERATIONS.md](docs/OPERATIONS.md) |
| Security audit | [SECURITY_AUDIT.md](docs/SECURITY_AUDIT.md) |
| Admin and staff guide | [ADMIN_GUIDE.md](docs/ADMIN_GUIDE.md) |
| Student guide | [STUDENT_GUIDE.md](docs/STUDENT_GUIDE.md) |
| LED gateway setup | [LED_GATEWAY_SETUP.md](docs/LED_GATEWAY_SETUP.md) · [gateway-agent/README.md](gateway-agent/README.md) |
| Troubleshooting | [TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) |
| Phase 11 reports | [completion report](docs/PHASE11_COMPLETION_REPORT.md) · [test report + acceptance checklist](docs/PHASE11_TEST_REPORT.md) |
| Phase designs | [PHASE2](docs/PHASE2.md) … [PHASE10](docs/PHASE10.md) · [README of Phases 1–10](docs/README_PHASES_1-10.md) |

## Phases
| # | Scope | Status |
|---|---|---|
| 1 | Foundation, simulator | ✅ |
| 2 | Authentication, users, RBAC | ✅ |
| 3 | Announcements | ✅ |
| 4 | Approval workflow, realtime | ✅ |
| 5 | Screens, display engine, publishing, delivery states | ✅ (simulated screens) |
| 6 | Scheduling, emergency alerts, job queue | ✅ |
| 7 | AI assistant (generate, translate, voice, improve; human review) | ✅ (mock/fake provider tested) |
| 8 | ERP integration (drafts only, never auto-publish) | 🟣 mock |
| 9 | Physical LED gateway framework | 🟣 MOCK adapter; board not connected |
| 10 | Mobile PWA, Student/HOD, push, offline | ✅ (phone not tested) |
| 11 | Testing, security audit, production deployment configuration | ✅ release candidate; **not deployed** |
