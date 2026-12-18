# Installation (development, Windows / macOS / Linux)

## Requirements
* Node.js 22 LTS (20 works), npm 10
* MongoDB 7 Community Server running locally (or a free Atlas cluster)
* Git and VS Code (recommended)
* Internet access the first time `npm test` runs in `backend`: it downloads a MongoDB test binary from `fastdl.mongodb.org`

## Steps
```powershell
# 1. Get the project (unzip the delivered zip, or git clone)
cd smart-campus-led

# 2. Install
npm install                    # repository tooling: lint, type check
cd backend;       npm install; cd ..
cd frontend;      npm install; cd ..
cd gateway-agent; npm install; cd ..

# 3. Configure the backend
copy backend\.env.example backend\.env        # macOS/Linux: cp
#   set JWT_SECRET (any 64 random characters), SEED_SUPERADMIN_EMAIL / _PASSWORD,
#   SEED_DEMO_PASSWORD; leave the rest at development defaults.
#   Optional: AI_PROVIDER=mock (AI without a key), PUSH_PROVIDER=log (push without sending).

# 4. Create the campus, departments, demo screens, Super Admin and demo users
cd backend
npm run seed
npm run seed:demo-users        # principal@, staff@, hod@, student@, operator@, viewer@college.local

# 5. Run (two terminals)
npm run dev                    # backend on http://localhost:5000  (in backend/)
cd ..\frontend; npm run dev    # web app on http://localhost:5173, mobile app on /m
```

Sign in at http://localhost:5173 with the Super Admin or a demo account (password: `SEED_DEMO_PASSWORD`).

## Checks
```powershell
npm run lint                   # repository root
npm run typecheck
cd backend;       npm test     # unit + integration (in-memory MongoDB)
cd ..\gateway-agent; npm test
cd ..\frontend;   npm test; npm run build
.\verify-phase10.ps1 -RunUnitTests   # live checks against your running backend (each phase has one)
```

## Optional parts
* **Push notifications:** `cd backend; npm run push:keys` → paste into `.env`. Phones need HTTPS or `localhost` (USB port forwarding); see [PHASE10.md](PHASE10.md) §6.
* **AI assistant:** `AI_PROVIDER=openai` + `OPENAI_API_KEY`; see [PHASE7.md](PHASE7.md).
* **ERP:** a mock connection works out of the box; for a local REST ERP, run `npm run mock-erp` in `backend`; see [PHASE8.md](PHASE8.md).
* **LED gateway agent (MOCK):** [LED_GATEWAY_SETUP.md](LED_GATEWAY_SETUP.md).
* **Docker locally:** `cp .env.production.example .env.production` (set `DOMAIN=localhost`, `CORS_ORIGINS=http://localhost:8080`, `COOKIE_SECURE=false`), then `docker compose --env-file .env.production up -d --build` → http://localhost:8080.

Environment variables: [ENVIRONMENT.md](ENVIRONMENT.md). Problems: [TROUBLESHOOTING.md](TROUBLESHOOTING.md).
