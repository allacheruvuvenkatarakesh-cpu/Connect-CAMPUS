# Deployment guide

> **Nothing has been deployed by the development work.** The configuration below was validated with `docker compose config`, YAML/JSON parsing and a browser test under the production security headers. The Docker images were **not built** in the development environment, because Docker Hub was not reachable there; the CI workflow builds them. Follow this guide and the checklist in §6 to deploy and verify.

## 0. Which option?

| | **A. One server with Docker Compose (recommended)** | **B. Vercel + Render + MongoDB Atlas** |
|---|---|---|
| Fits | A college server or a VPS (2 vCPU, 4 GB RAM, 40 GB disk) | Teams that prefer managed services |
| HTTPS | Automatic (Caddy + Let's Encrypt) | Automatic on both services |
| Same origin (simplest, safest cookies) | Yes | No: cross-site cookie (`SameSite=None`), CORS |
| WebSockets (live updates, gateway) | Yes | Yes (to Render directly) |
| Background worker (schedules, emergency expiry, push) | Always on | Needs a paid, always-on Render instance |
| Uploaded media | Docker volume | Render persistent disk (paid) |
| Database | MongoDB in Docker (volume, backups by script) or Atlas | Atlas |
| Cost | One VPS | Render Starter + disk, Atlas (M0 free for testing, M10+ for production), Vercel Hobby or Pro |

Redis is **not** needed: background jobs use the MongoDB job queue (Phase 6).

## A. One server with Docker Compose

### A1. Prepare the server (Ubuntu 22.04/24.04)
```bash
# Docker Engine + Compose plugin (official convenience script; or follow docs.docker.com)
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER && newgrp docker
# Firewall: only SSH and web
sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp && sudo ufw enable
```
DNS: create an `A` record (and `AAAA` if the server has IPv6) for `campusconnect.your-college.edu` pointing at the server.

### A2. Get the code and configure
```bash
sudo mkdir -p /opt/campusconnect && sudo chown $USER /opt/campusconnect
git clone <your repository URL> /opt/campusconnect   # or copy the project zip and unzip it there
cd /opt/campusconnect
cp .env.production.example .env.production && chmod 600 .env.production
openssl rand -hex 32    # run once per secret: JWT_SECRET, ERP_ENCRYPTION_KEY, PUSH_ENCRYPTION_KEY, MONGO_* passwords
nano .env.production    # fill in DOMAIN, ACME_EMAIL, passwords, keys, CORS_ORIGINS=https://<DOMAIN>
```
Push keys (VAPID), generated once:
```bash
docker compose --env-file .env.production run --rm --no-deps backend node scripts/generate-vapid-keys.js
# copy VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, PUSH_ENCRYPTION_KEY into .env.production
```

### A3. Start
```bash
docker compose --env-file .env.production --profile https up -d --build
docker compose --env-file .env.production ps          # all services "healthy"
curl -fsS https://campusconnect.your-college.edu/api/health/ready
```
First run only: create the campus, departments and the Super Admin from `SEED_*`.
```bash
docker compose --env-file .env.production exec backend node scripts/seed.js
```
Then remove `SEED_SUPERADMIN_PASSWORD` from `.env.production`; the admin must change it at first sign-in. **Do not run `seed:demo-users` in production** (the script refuses).

### A4. Backups (daily)
```bash
crontab -e
15 2 * * *  cd /opt/campusconnect && ./deploy/scripts/backup.sh 14 >> backups/backup.log 2>&1
```
Copy `backups/` off the server as well (`rclone`, `rsync` to another machine). Restoring is described in [OPERATIONS.md](OPERATIONS.md) §3.

### A5. Updating
```bash
cd /opt/campusconnect && ./deploy/scripts/backup.sh
git pull               # or: git checkout v1.1.0
docker compose --env-file .env.production --profile https up -d --build
```
Rollback: see [OPERATIONS.md](OPERATIONS.md) §4. The GitHub workflow `deploy.yml` automates this over SSH once `DEPLOY_*` secrets exist.

### A6. Without Caddy (the college already has a reverse proxy)
Start without the `https` profile. The site is served on `127.0.0.1:${HTTP_PORT}` (default 8080). Forward your HTTPS virtual host to it, including WebSocket upgrades for `/socket.io/`. If your proxy adds a hop in front of Nginx, set `TRUST_PROXY=2`.

### A7. MongoDB Atlas instead of the container
1. Remove the `mongo` service and its `depends_on` from `docker-compose.yml`, or keep it unused.
2. Set `MONGODB_URI` in `.env.production`, and delete the `MONGODB_URI:` line under `backend.environment` in `docker-compose.yml`.
3. Use Atlas's **standard connection string** (`mongodb://host1,host2,host3/...?...&tls=true`), not `mongodb+srv://` ([SECURITY_AUDIT.md](SECURITY_AUDIT.md) §3).

## B. Vercel (frontend) + Render (API) + MongoDB Atlas

### B1. MongoDB Atlas
1. Create a project and cluster (M10+ for production, with backups; M0 only for trials). Choose region **Mumbai (ap-south-1)**.
2. **Database Access:** a user with the built-in role `readWrite` on database `campusconnect` only.
3. **Network Access:** Render's outbound IPs (Render dashboard → service → Connect → Outbound), not `0.0.0.0/0`.
4. Copy the **standard connection string** (Connect → Drivers → "I'm using driver 6.x" → standard string) into `MONGODB_URI`.

### B2. Render (backend)
1. New → Blueprint → pick the repository. `render.yaml` creates `campusconnect-api`: a Node web service with root `backend`, health check `/api/health/ready`, and a 5 GB disk for uploads.
2. In the service's **Environment** tab, enter the `sync: false` values: `MONGODB_URI`, `CORS_ORIGINS=https://<your Vercel domain>`, `OPENAI_API_KEY`, `ERP_ENCRYPTION_KEY`, and the `VAPID_*` and `PUSH_ENCRYPTION_KEY` values (generate the push keys locally: `cd backend && npm run push:keys`).
3. Keep `COOKIE_SECURE=true` and `COOKIE_SAMESITE=none` (the frontend is on another site).
4. Plan: **Starter or higher, always on**. The free plan sleeps, which stops schedules, emergency expiry and push delivery.
5. After the first deploy, open Render → Shell and run `node scripts/seed.js`.

### B3. Vercel (frontend)
1. New Project → import the repository → **Root Directory `frontend`**. `vercel.json` sets the build, the SPA rewrites and the headers.
2. Environment variables (public, built into the JavaScript):
   * `VITE_API_URL=https://<render-service>.onrender.com/api`
   * `VITE_SOCKET_URL=https://<render-service>.onrender.com`
3. Add your domain (e.g. `campusconnect.your-college.edu`), then set the same origin in Render's `CORS_ORIGINS`.
4. Recommended: put the API on a subdomain of the same site (`api.campusconnect.your-college.edu` as a Render custom domain). Then set `COOKIE_SAMESITE=lax`, because browsers increasingly block third-party cookies on `*.onrender.com` + `*.vercel.app` pairs.

## C. Settings that matter in every option

| Setting | Rule |
|---|---|
| HTTPS | Required: the PWA, service worker and push notifications only work on HTTPS |
| `CORS_ORIGINS` | Exactly the site origin(s), e.g. `https://campusconnect.your-college.edu` (no trailing slash, no `*`) |
| Cookies | Same origin: `COOKIE_SECURE=true`, `COOKIE_SAMESITE=lax`. Cross-site (option B): `COOKIE_SAMESITE=none` |
| `TRUST_PROXY` | Number of proxies in front of the API: Caddy/Render = 1 |
| Push notifications | VAPID keys + `VAPID_SUBJECT` (a real contact address) + `PUSH_ENCRYPTION_KEY`. The backend needs outbound HTTPS to `fcm.googleapis.com` (Android), plus Mozilla/Apple push hosts if used. **Back up the keys**: changing them means every phone must turn notifications on again |
| AI | `AI_PROVIDER=openai` + `OPENAI_API_KEY`, or leave the key empty to switch the assistant off. Never `mock` in production |
| ERP | Only after the college confirms its ERP API. Set `ERP_ALLOWED_HOSTS` to the ERP host. Keep `ERP_ALLOW_HTTP=false` |
| Time zone | `COLLEGE_TIMEZONE=Asia/Kolkata` |

### LED gateway network
* The gateway agent runs **inside the college network** (a PC or Raspberry Pi near the LED controller). It connects **outbound** to `wss://<DOMAIN>/socket.io/`, so no inbound port or port forwarding is needed.
* Allow outbound HTTPS (443) from that machine to the server.
* Register the gateway in the web app (Monitoring → Register gateway) and put the id and key in `gateway-agent/.env`. Run it natively (`npm start`, systemd or Task Scheduler; see `gateway-agent/README.md`) or with Docker: `docker compose --profile gateway up -d gateway-agent` on that machine.
* **The physical board is still not connected.** Only the MOCK adapter exists until the controller information is available ([PHASE9_HARDWARE_INFO_NEEDED.md](PHASE9_HARDWARE_INFO_NEEDED.md)).

## D. CI/CD (GitHub Actions)
* `ci.yml` runs on every push and pull request:
  * lint and type check;
  * backend tests, including **all database integration tests**, with an in-memory MongoDB that is downloaded on GitHub's runners;
  * gateway agent tests;
  * frontend unit and component tests, the production build, a bundle secret scan and the browser E2E;
  * Docker image builds.
* `release.yml`: pushing a tag `v1.2.3` publishes images to `ghcr.io/<owner>/<repo>/{backend,frontend,gateway-agent}`.
* `deploy.yml` is manual. It runs only when `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY` and `DEPLOY_PATH` exist as repository secrets: it backs up, checks out the tag, rebuilds and waits for readiness. Protect the `production` environment with required reviewers.
* Secrets are only ever passed as GitHub secrets, which GitHub masks in logs. No application secrets pass through CI.

## E. Post-deployment verification checklist
1. `GET https://<DOMAIN>/api/health/ready` returns 200, and `/api/health` returns `"status":"ok"` and `"scheduler":"running"`.
2. Sign in as the Super Admin, change the password, and create real users (with departments) for Principal, staff, HODs, LED operators and students.
3. Open `/m` on an Android phone in Chrome → Install app → Me → Push notifications → Turn on → **Send a test notification**.
4. Walk through the workflow:
   1. Staff creates an announcement.
   2. Principal approves it.
   3. Operator publishes it to a **simulated** screen.
   4. A student's phone receives the push, and the display page `/display/<slug>` shows it.
5. Check `GET /api/system/status` (as Super Admin): no `critical` alerts.
6. Run `./deploy/scripts/backup.sh` once, and **restore it on a test machine** ([OPERATIONS.md](OPERATIONS.md) §3).
7. Run `verify-phase*.ps1` / `backend/scripts/verify-phase*-live.js` against a **staging** copy (they create test records), not against production.
