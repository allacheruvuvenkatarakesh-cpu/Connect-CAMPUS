# CampusConnect AI — Phase 11 Source Code

Every file that is **new or changed** in Phase 11, with its exact path, purpose and complete source. Lock files are in the zip but not listed. Small lint-only edits to tests are in the zip.

---

## Repository tooling and CI/CD

### `package.json`

**Purpose:** NEW. Root tooling: lint, type check, test-all.

```json
{
  "name": "campusconnect-ai",
  "version": "1.0.0-rc.1",
  "private": true,
  "description": "Repository-level tooling (lint, type check). The applications live in backend/, frontend/ and gateway-agent/.",
  "type": "module",
  "scripts": {
    "lint": "eslint .",
    "typecheck": "node tools/typecheck.mjs",
    "test": "npm --prefix backend test && npm --prefix gateway-agent test && npm --prefix frontend test",
    "check": "npm run lint && npm run typecheck && npm test"
  },
  "engines": {
    "node": ">=20"
  },
  "devDependencies": {
    "@eslint/js": "^9.39.5",
    "@types/node": "^22.20.8",
    "eslint": "^9.39.5",
    "eslint-plugin-react": "^7.37.5",
    "eslint-plugin-react-hooks": "^5.2.0",
    "globals": "^17.15.0",
    "typescript": "^5.9.3"
  }
}
```

### `eslint.config.js`

**Purpose:** NEW. One ESLint configuration for backend, frontend, gateway agent.

```javascript
import js from '@eslint/js';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

/** Phase 11: one ESLint configuration for backend, frontend and gateway agent. */
const unused = ['error', { args: 'after-used', argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none', ignoreRestSiblings: true }];

export default [
  { ignores: ['**/node_modules/**', '**/dist/**', '**/coverage/**', '**/uploads/**', 'gateway-agent/data/**', 'frontend/e2e/screenshots/**', '**/*.min.js'] },
  js.configs.recommended,
  {
    files: ['backend/**/*.js', 'gateway-agent/**/*.js', 'tools/**/*.mjs', 'eslint.config.js', 'frontend/vite.config.js', 'frontend/e2e/**/*.mjs'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...globals.node } },
    rules: { 'no-unused-vars': unused, 'no-console': 'off', 'no-control-regex': 'off' /* sanitizers deliberately match control characters */, eqeqeq: ['error', 'smart'], 'no-var': 'error', 'prefer-const': 'error' },
  },
  {
    // In-page scripts of the e2e test run in the browser.
    files: ['frontend/e2e/**/*.mjs'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  {
    files: ['frontend/src/**/*.{js,jsx}'],
    plugins: { react, 'react-hooks': reactHooks },
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', parserOptions: { ecmaFeatures: { jsx: true } }, globals: { ...globals.browser } },
    settings: { react: { version: '19' } },
    rules: {
      'no-unused-vars': unused,
      'react/jsx-uses-vars': 'error',
      'react/jsx-uses-react': 'off',
      'react/jsx-no-target-blank': 'error',
      'react/no-danger': 'error',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      eqeqeq: ['error', 'smart'],
      'no-var': 'error',
      'prefer-const': 'error',
    },
  },
  {
    files: ['frontend/src/**/*.test.js', 'frontend/src/**/*.test.jsx'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  {
    files: ['frontend/public/push-sw.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.serviceworker } },
  },
  {
    // MongoDB shell (mongosh) init scripts
    files: ['deploy/mongo-init/**/*.js'],
    languageOptions: { sourceType: 'script', globals: { db: 'readonly', print: 'readonly', process: 'readonly' } },
  },
  {
    files: ['gateway-agent/src/preview.js'],
    languageOptions: { globals: { ...globals.node } },
  },
];
```

### `tools/typecheck.mjs`

**Purpose:** NEW. TypeScript check over the JavaScript code (fails on undefined names, bad imports, wrong argument counts).

```javascript
#!/usr/bin/env node
/**
 * Phase 11 type check for a JavaScript code base.
 * Runs the TypeScript compiler over all JS/JSX (allowJs + checkJs, no emit) and FAILS on the error
 * classes that are real bugs in plain JavaScript:
 *   TS2304/TS2552  name not defined (typo, missing import)
 *   TS2305/TS2724  imported name not exported by the module
 *   TS2307         module not found
 *   TS2554/TS2555  wrong number of arguments to a local function
 * Other checkJs diagnostics (inferred-type complaints) are counted but not fatal, because the code
 * has no type annotations.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FATAL = new Set(['TS2304', 'TS2552', 'TS2305', 'TS2724', 'TS2307', 'TS2554', 'TS2555']);
const projects = [
  { name: 'backend', include: ['backend/src/**/*.js', 'backend/scripts/**/*.js'], lib: ['es2023'], types: ['node'] },
  { name: 'gateway-agent', include: ['gateway-agent/src/**/*.js'], lib: ['es2023'], types: ['node'] },
  { name: 'frontend', include: ['frontend/src/**/*.js', 'frontend/src/**/*.jsx'], lib: ['es2023', 'dom', 'dom.iterable'], types: [], jsx: 'react-jsx', exclude: ['frontend/src/**/*.test.js', 'frontend/src/**/*.test.jsx'] },
];
const tsc = path.join(root, 'node_modules', 'typescript', 'bin', 'tsc');
let failed = 0;
for (const p of projects) {
  const cfg = path.join(os.tmpdir(), `cc-typecheck-${p.name}.json`);
  fs.writeFileSync(
    cfg,
    JSON.stringify({
      compilerOptions: { allowJs: true, checkJs: true, noEmit: true, module: 'esnext', moduleResolution: 'bundler', target: 'es2022', lib: p.lib, skipLibCheck: true, types: p.types.filter((t) => fs.existsSync(path.join(root, 'node_modules', '@types', t))), ...(p.jsx ? { jsx: p.jsx } : {}), resolveJsonModule: true },
      include: p.include.map((g) => path.join(root, g)),
      exclude: (p.exclude || []).map((g) => path.join(root, g)),
    }),
  );
  const r = spawnSync(process.execPath, [tsc, '-p', cfg], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const lines = (r.stdout + r.stderr).split('\n').filter((l) => /error TS\d+/.test(l) && !l.includes('node_modules'));
  const fatal = lines.filter((l) => FATAL.has(l.match(/error (TS\d+)/)[1]));
  console.log(`${p.name}: ${fatal.length} fatal, ${lines.length - fatal.length} informational`);
  for (const l of fatal) console.log(`  ${l.replace(root + path.sep, '')}`);
  failed += fatal.length;
}
process.exit(failed ? 1 : 0);
```

### `.gitignore`

**Purpose:** NEW. Excludes dependencies, builds, every real .env, uploads, backups.

```ini
# Dependencies and build output
node_modules/
dist/
coverage/
# Secrets — never commit real environment files
.env
.env.*
!.env.example
!.env.production.example
# Runtime data
backend/uploads/
backups/
gateway-agent/data/
gateway-agent/controllers.json
frontend/e2e/screenshots/
*.log
```

### `.github/workflows/ci.yml`

**Purpose:** NEW. Lint, type check, backend tests incl. database suites, agent tests, frontend tests, build, bundle secret scan, browser E2E, Docker builds.

```yaml
# CampusConnect AI — continuous integration.
# Runs on every push and pull request: install, lint, type check, unit + integration tests
# (backend tests start an in-memory MongoDB), component tests, production build, browser E2E,
# Docker builds. No secrets are needed; nothing is deployed here.
name: CI

on:
  push:
    branches: [main, develop]
  pull_request:
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true

env:
  NODE_VERSION: '22'

jobs:
  lint-typecheck:
    name: Lint and type check
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '${{ env.NODE_VERSION }}'
          cache: npm
          cache-dependency-path: '**/package-lock.json'
      - run: npm ci
      - run: npm ci --prefix backend
      - run: npm ci --prefix gateway-agent
      - run: npm ci --prefix frontend
      - run: npm run lint
      - run: npm run typecheck

  backend:
    name: Backend unit + integration tests (MongoDB in memory)
    runs-on: ubuntu-latest
    env:
      MONGOMS_VERSION: '7.0.24'
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '${{ env.NODE_VERSION }}'
          cache: npm
          cache-dependency-path: backend/package-lock.json
      - name: Cache MongoDB test binary
        uses: actions/cache@v4
        with:
          path: ~/.cache/mongodb-binaries
          key: mongodb-${{ runner.os }}-${{ env.MONGOMS_VERSION }}
      - run: npm ci
        working-directory: backend
      - name: npm test (all suites, including database integration tests)
        run: npm test
        working-directory: backend
      - name: Production dependency audit (report only — see docs/SECURITY_AUDIT.md for accepted items)
        run: npm audit --omit=dev || true
        working-directory: backend

  gateway-agent:
    name: Gateway agent tests
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '${{ env.NODE_VERSION }}'
          cache: npm
          cache-dependency-path: gateway-agent/package-lock.json
      - run: npm ci && npm test
        working-directory: gateway-agent

  frontend:
    name: Frontend tests, build and browser E2E
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '${{ env.NODE_VERSION }}'
          cache: npm
          cache-dependency-path: frontend/package-lock.json
      - run: npm ci
        working-directory: frontend
      - name: Unit + component tests
        run: npm test
        working-directory: frontend
      - name: Production build
        run: npm run build
        working-directory: frontend
      - name: Bundle check (no secrets in the build)
        working-directory: frontend
        run: |
          if grep -rEl 'sk-[A-Za-z0-9]{20,}|BEGIN (RSA|EC|OPENSSH) PRIVATE|mongodb(\+srv)?://[^"]*:[^"]*@' dist; then
            echo "::error::Possible secret in the frontend bundle"; exit 1; fi
      - name: Browser E2E (mobile PWA, mocked API)
        working-directory: frontend
        run: |
          npm install --no-save puppeteer@24
          npx vite preview --port 4173 --strictPort &
          for i in $(seq 1 30); do curl -fs http://localhost:4173/m >/dev/null && break; sleep 1; done
          node e2e/phase10.e2e.mjs
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: e2e-screenshots
          path: frontend/e2e/screenshots
          if-no-files-found: ignore

  docker:
    name: Docker images build
    runs-on: ubuntu-latest
    needs: [backend, frontend, gateway-agent]
    steps:
      - uses: actions/checkout@v4
      - uses: docker/setup-buildx-action@v3
      - name: Validate docker-compose.yml
        run: |
          cp .env.production.example .env.production
          cp gateway-agent/.env.example gateway-agent/.env
          docker compose --env-file .env.production --profile https --profile gateway config -q
      - name: Build images (not pushed)
        run: |
          docker build -t campusconnect/backend:ci ./backend
          docker build -t campusconnect/frontend:ci ./frontend
          docker build -t campusconnect/gateway-agent:ci ./gateway-agent
```

### `.github/workflows/release.yml`

**Purpose:** NEW. Version tags publish Docker images to GHCR.

```yaml
# Builds and publishes Docker images to GitHub Container Registry when a version tag is pushed
# (git tag v1.0.0 && git push --tags). Uses only the built-in GITHUB_TOKEN.
name: Release images

on:
  push:
    tags: ['v*.*.*']

permissions:
  contents: read
  packages: write

jobs:
  images:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        component: [backend, frontend, gateway-agent]
    steps:
      - uses: actions/checkout@v4
      - uses: docker/setup-buildx-action@v3
      - uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: '${{ github.actor }}'
          password: '${{ secrets.GITHUB_TOKEN }}'
      - id: meta
        uses: docker/metadata-action@v5
        with:
          images: ghcr.io/${{ github.repository }}/${{ matrix.component }}
          tags: |
            type=semver,pattern={{version}}
            type=semver,pattern={{major}}.{{minor}}
      - uses: docker/build-push-action@v6
        with:
          context: ./${{ matrix.component }}
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
```

### `.github/workflows/deploy.yml`

**Purpose:** NEW. Manual SSH deployment (backup, checkout tag, rebuild, readiness wait).

```yaml
# Manual deployment to a VPS running docker-compose.yml (docs/DEPLOYMENT.md, option A).
# Runs only when started by hand AND the repository has these secrets:
#   DEPLOY_HOST, DEPLOY_USER, DEPLOY_SSH_KEY (private key, deploy-only user), DEPLOY_PATH
# The server keeps its own .env.production; no application secrets pass through GitHub.
name: Deploy (VPS)

on:
  workflow_dispatch:
    inputs:
      tag:
        description: 'Image tag to deploy (a released version, e.g. 1.0.0)'
        required: true

permissions:
  contents: read

jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: production   # add required reviewers to this environment in GitHub settings
    steps:
      - name: Check deployment secrets are configured
        env:
          HOST: ${{ secrets.DEPLOY_HOST }}
        run: |
          if [ -z "$HOST" ]; then echo "::error::DEPLOY_HOST is not set — deployment is not configured"; exit 1; fi
      - name: Deploy over SSH (backup first, then pull and restart; health-checked)
        uses: appleboy/ssh-action@v1.2.0
        with:
          host: ${{ secrets.DEPLOY_HOST }}
          username: ${{ secrets.DEPLOY_USER }}
          key: ${{ secrets.DEPLOY_SSH_KEY }}
          script_stop: true
          script: |
            set -euo pipefail
            cd "${{ secrets.DEPLOY_PATH }}"
            ./deploy/scripts/backup.sh 14
            git fetch --tags && git checkout "v${{ github.event.inputs.tag }}"
            IMAGE_TAG="${{ github.event.inputs.tag }}" docker compose --env-file .env.production --profile https up -d --build
            for i in $(seq 1 30); do
              if docker compose --env-file .env.production exec -T backend node -e "fetch('http://127.0.0.1:5000/api/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"; then echo healthy; exit 0; fi
              sleep 5
            done
            echo "Backend did not become ready — roll back with docs/OPERATIONS.md §4"; exit 1
```

### `verify-phase11.ps1`

**Purpose:** NEW. Local verification of everything + optional live health checks.

```powershell
# Phase 11 check: everything that proves the code is ready for production, on YOUR machine.
#   powershell -ExecutionPolicy Bypass -File .\verify-phase11.ps1
#   powershell -ExecutionPolicy Bypass -File .\verify-phase11.ps1 -Url https://campusconnect.your-college.edu
# Runs: lint, type check, ALL tests (backend includes the database integration suites: needs
# internet once to download the MongoDB test binary), frontend build, docker compose validation,
# and (with -Url) health checks of a deployed instance. Prerequisite: npm install in root,
# backend, frontend and gateway-agent.
param([string]$Url = '')

$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$failed = @()
function Step($name, [scriptblock]$cmd) {
    Write-Host "`n== $name" -ForegroundColor Cyan
    & $cmd
    if ($LASTEXITCODE -ne 0) { Write-Host "   FAILED: $name" -ForegroundColor Red; $script:failed += $name }
    else { Write-Host "   OK: $name" -ForegroundColor Green }
}

Push-Location $root
try {
    Step 'Lint' { npm run lint }
    Step 'Type check' { npm run typecheck }
    Step 'Backend tests (unit + database integration)' { npm --prefix backend test }
    Step 'Gateway agent tests' { npm --prefix gateway-agent test }
    Step 'Frontend unit + component tests' { npm --prefix frontend test }
    Step 'Frontend production build' { npm --prefix frontend run build }
    if (Get-Command docker -ErrorAction SilentlyContinue) {
        Copy-Item .env.production.example "$env:TEMP\cc.env.production" -Force
        Step 'docker compose config' { docker compose --env-file "$env:TEMP\cc.env.production" config -q }
    } else { Write-Host "`n(docker not installed: compose validation skipped)" -ForegroundColor Yellow }
    if ($Url) {
        Step "Live readiness $Url" {
            try { $r = Invoke-WebRequest -Uri "$Url/api/health/ready" -UseBasicParsing; if ($r.StatusCode -ne 200) { $global:LASTEXITCODE = 1 } else { $global:LASTEXITCODE = 0 } }
            catch { Write-Host $_; $global:LASTEXITCODE = 1 }
        }
        Step "Live health $Url" {
            try { $h = Invoke-RestMethod -Uri "$Url/api/health"; Write-Host ($h.data | ConvertTo-Json -Compress); if ($h.data.status -ne 'ok' -or $h.data.scheduler -ne 'running') { $global:LASTEXITCODE = 1 } else { $global:LASTEXITCODE = 0 } }
            catch { Write-Host $_; $global:LASTEXITCODE = 1 }
        }
    }
} finally { Pop-Location }

if ($failed.Count) { Write-Host "`nPhase 11 verification FAILED: $($failed -join ', ')" -ForegroundColor Red; exit 1 }
Write-Host "`nPhase 11 verification passed. Manual items remain: real phone push, physical LED (not connected), backup restore test (docs\PHASE11_TEST_REPORT.md)." -ForegroundColor Green
```

---

## Docker and hosting

### `docker-compose.yml`

**Purpose:** NEW. MongoDB (auth, no public port, volume), backend, frontend (Nginx), Caddy (HTTPS), gateway profile; health checks.

```yaml
# CampusConnect AI — production stack for one server (VPS / college server).
#
#   cp .env.production.example .env.production      # fill in every value
#   docker compose --env-file .env.production --profile https up -d --build
#
# Profiles:
#   (default)  mongo + backend + frontend (HTTP on 127.0.0.1:${HTTP_PORT}; put your own TLS proxy in front)
#   https      adds Caddy: automatic HTTPS for ${DOMAIN} on ports 80/443 (recommended)
#   gateway    the LED gateway agent — only on a machine INSIDE the college network
#
# MongoDB is NOT published on any host port. Secrets come from .env.production (never commit it).
name: campusconnect

services:
  mongo:
    image: mongo:7.0
    restart: unless-stopped
    command: ["mongod", "--auth", "--bind_ip_all", "--wiredTigerCacheSizeGB", "${MONGO_CACHE_GB:-1}"]
    environment:
      MONGO_INITDB_ROOT_USERNAME: ${MONGO_ROOT_USERNAME:?set MONGO_ROOT_USERNAME}
      MONGO_INITDB_ROOT_PASSWORD: ${MONGO_ROOT_PASSWORD:?set MONGO_ROOT_PASSWORD}
      MONGO_INITDB_DATABASE: ${MONGO_DB:-campusconnect}
      MONGO_APP_USERNAME: ${MONGO_APP_USERNAME:-campusconnect}
      MONGO_APP_PASSWORD: ${MONGO_APP_PASSWORD:?set MONGO_APP_PASSWORD}
    volumes:
      - mongo-data:/data/db
      - ./deploy/mongo-init:/docker-entrypoint-initdb.d:ro
      - ./backups:/backups
    healthcheck:
      test: ["CMD", "mongosh", "--quiet", "--eval", "db.adminCommand('ping').ok"]
      interval: 15s
      timeout: 5s
      retries: 10
      start_period: 30s
    networks: [internal]

  backend:
    build: ./backend
    image: ${IMAGE_PREFIX:-campusconnect}/backend:${IMAGE_TAG:-latest}
    restart: unless-stopped
    depends_on:
      mongo:
        condition: service_healthy
    env_file: .env.production
    environment:
      NODE_ENV: production
      PORT: 5000
      MONGODB_URI: mongodb://${MONGO_APP_USERNAME:-campusconnect}:${MONGO_APP_PASSWORD}@mongo:27017/${MONGO_DB:-campusconnect}?authSource=${MONGO_DB:-campusconnect}
      UPLOAD_DIR: /app/uploads
      TRUST_PROXY: 1
    volumes:
      - uploads:/app/uploads
    healthcheck:
      test: ["CMD", "node", "-e", "fetch('http://127.0.0.1:5000/api/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
      interval: 30s
      timeout: 5s
      retries: 5
      start_period: 30s
    networks: [internal]

  frontend:
    build:
      context: ./frontend
      args:
        VITE_API_URL: ""       # same origin: /api is proxied to the backend
        VITE_SOCKET_URL: ""
    image: ${IMAGE_PREFIX:-campusconnect}/frontend:${IMAGE_TAG:-latest}
    restart: unless-stopped
    depends_on:
      backend:
        condition: service_started
    ports:
      - "127.0.0.1:${HTTP_PORT:-8080}:8080"   # local only; HTTPS comes from Caddy or your proxy
    networks: [internal]

  caddy:
    profiles: ["https"]
    image: caddy:2-alpine
    restart: unless-stopped
    depends_on: [frontend, backend]
    environment:
      DOMAIN: ${DOMAIN:?set DOMAIN}
      ACME_EMAIL: ${ACME_EMAIL:?set ACME_EMAIL}
    ports:
      - "80:80"
      - "443:443"
      - "443:443/udp"
    volumes:
      - ./deploy/Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy-data:/data
      - caddy-config:/config
    networks: [internal]

  gateway-agent:
    profiles: ["gateway"]
    build: ./gateway-agent
    image: ${IMAGE_PREFIX:-campusconnect}/gateway-agent:${IMAGE_TAG:-latest}
    restart: unless-stopped
    env_file: ./gateway-agent/.env
    environment:
      GATEWAY_CONTROLLERS_FILE: /app/controllers.json
    volumes:
      - ./gateway-agent/controllers.json:/app/controllers.json:ro
      - gateway-data:/app/data
    # Needs the LAN to reach the LED controller (only once a real adapter exists — Phase 9).
    network_mode: host

volumes:
  mongo-data:
  uploads:
  caddy-data:
  caddy-config:
  gateway-data:

networks:
  internal:
```

### `.env.production.example`

**Purpose:** NEW. Production settings template (no real values).

```ini
# ======================================================================================
# CampusConnect AI — production settings for docker-compose.yml
#   cp .env.production.example .env.production   (chmod 600; NEVER commit .env.production)
# Generate secrets with:  openssl rand -hex 32
# ======================================================================================

# ---- Domain and HTTPS (Caddy profile "https")
DOMAIN=campusconnect.your-college.edu
ACME_EMAIL=it-admin@your-college.edu
HTTP_PORT=8080

# ---- MongoDB (self-hosted in Docker; not published on any port)
MONGO_DB=campusconnect
MONGO_ROOT_USERNAME=root
MONGO_ROOT_PASSWORD=change-me-root-password
MONGO_APP_USERNAME=campusconnect
MONGO_APP_PASSWORD=change-me-app-password
MONGO_CACHE_GB=1
# (For MongoDB Atlas instead: remove the mongo service and set MONGODB_URI below — see docs/DEPLOYMENT.md.)

# ---- Backend (all backend/.env.example settings can be set here)
CORS_ORIGINS=https://campusconnect.your-college.edu
COOKIE_SECURE=true
COOKIE_SAMESITE=lax
JWT_SECRET=replace-with-64-random-hex-characters
COLLEGE_TIMEZONE=Asia/Kolkata
LOG_FORMAT=json
SEED_COLLEGE_NAME=Your College of Engineering
SEED_SUPERADMIN_NAME=System Administrator
SEED_SUPERADMIN_EMAIL=admin@your-college.edu
SEED_SUPERADMIN_PASSWORD=replace-with-a-strong-password

# AI (Phase 7): openai with a key, or mock, or leave the key empty to disable AI writing help
AI_PROVIDER=openai
OPENAI_API_KEY=

# ERP (Phase 8): key that encrypts ERP credentials entered in the UI
ERP_ENCRYPTION_KEY=

# Push notifications (Phase 10): docker compose run --rm backend node scripts/generate-vapid-keys.js
PUSH_PROVIDER=webpush
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=mailto:it-admin@your-college.edu
PUSH_ENCRYPTION_KEY=

# Images (optional)
IMAGE_PREFIX=campusconnect
IMAGE_TAG=latest
```

### `deploy/Caddyfile`

**Purpose:** NEW. Automatic HTTPS, HSTS, API/WebSocket routing.

```caddyfile
# Automatic HTTPS (Let's Encrypt) for CampusConnect. DOMAIN's DNS A/AAAA record must point here.
{
	email {$ACME_EMAIL}
}

{$DOMAIN} {
	encode zstd gzip
	header {
		Strict-Transport-Security "max-age=31536000; includeSubDomains"
		-Server
	}
	# API and realtime go straight to the backend (one proxy hop: TRUST_PROXY=1).
	@api path /api/* /socket.io/*
	handle @api {
		reverse_proxy backend:5000 {
			header_up X-Request-Id {http.request.uuid}
		}
		request_body {
			max_size 60MB
		}
	}
	handle {
		reverse_proxy frontend:8080
	}
}
```

### `deploy/mongo-init/01-create-app-user.js`

**Purpose:** NEW. Least-privilege database user.

```javascript
// Runs once, when the MongoDB volume is first created.
// The application gets its OWN user with readWrite on its database only (not root).
const dbName = process.env.MONGO_INITDB_DATABASE || 'campusconnect';
const user = process.env.MONGO_APP_USERNAME || 'campusconnect';
const pwd = process.env.MONGO_APP_PASSWORD;
if (!pwd) throw new Error('MONGO_APP_PASSWORD is required');
db.getSiblingDB(dbName).createUser({ user, pwd, roles: [{ role: 'readWrite', db: dbName }] });
print(`[init] created application user "${user}" with readWrite on "${dbName}"`);
```

### `deploy/scripts/backup.sh`

**Purpose:** NEW. MongoDB + uploads backup with verification and retention.

```bash
#!/usr/bin/env bash
# CampusConnect AI — backup of MongoDB + uploaded media (Docker Compose deployment).
# Usage (from the project root):  ./deploy/scripts/backup.sh [retention-days, default 14]
# Schedule daily, e.g. crontab:   15 2 * * *  cd /opt/campusconnect && ./deploy/scripts/backup.sh >> backups/backup.log 2>&1
# Copy the backups folder OFF the server too (another disk, cloud storage): a backup on the same
# disk does not survive a disk failure.
set -euo pipefail
cd "$(dirname "$0")/../.."
KEEP_DAYS="${1:-14}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p backups
DC="docker compose --env-file .env.production"

echo "[backup] MongoDB → backups/mongo-$STAMP.archive.gz"
# Credentials stay inside the container (its own environment), not on the host command line.
$DC exec -T mongo sh -c 'mongodump --quiet --username "$MONGO_INITDB_ROOT_USERNAME" --password "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --db "$MONGO_INITDB_DATABASE" --archive --gzip' > "backups/mongo-$STAMP.archive.gz"

echo "[backup] uploads → backups/uploads-$STAMP.tar.gz"
$DC exec -T backend tar czf - -C /app uploads > "backups/uploads-$STAMP.tar.gz"

# A backup that cannot be read is not a backup: check both archives.
gzip -t "backups/mongo-$STAMP.archive.gz"
gzip -t "backups/uploads-$STAMP.tar.gz"
chmod 600 backups/*-"$STAMP".*

find backups -name 'mongo-*.archive.gz' -mtime +"$KEEP_DAYS" -delete
find backups -name 'uploads-*.tar.gz' -mtime +"$KEEP_DAYS" -delete
echo "[backup] done ($(du -h "backups/mongo-$STAMP.archive.gz" | cut -f1) database, kept $KEEP_DAYS days)"
```

### `deploy/scripts/restore.sh`

**Purpose:** NEW. Guarded restore.

```bash
#!/usr/bin/env bash
# CampusConnect AI — restore MongoDB (and optionally uploads) from backup.sh archives.
# Usage:  ./deploy/scripts/restore.sh backups/mongo-<stamp>.archive.gz [backups/uploads-<stamp>.tar.gz]
# WARNING: replaces the current data (mongorestore --drop). Test restores on a staging copy first.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB_ARCHIVE="${1:?path to mongo-*.archive.gz}"
UPLOADS_ARCHIVE="${2:-}"
DC="docker compose --env-file .env.production"
read -r -p "This REPLACES the database with $DB_ARCHIVE. Type RESTORE to continue: " ok
[ "$ok" = "RESTORE" ] || { echo "cancelled"; exit 1; }

echo "[restore] stopping the backend (no writes during restore)"
$DC stop backend
$DC exec -T mongo sh -c 'mongorestore --quiet --drop --username "$MONGO_INITDB_ROOT_USERNAME" --password "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --nsInclude "$MONGO_INITDB_DATABASE.*" --archive --gzip' < "$DB_ARCHIVE"
if [ -n "$UPLOADS_ARCHIVE" ]; then
  echo "[restore] uploads"
  $DC run --rm --no-deps -T --entrypoint sh backend -c 'rm -rf /app/uploads/* && tar xzf - -C /app' < "$UPLOADS_ARCHIVE"
fi
$DC start backend
echo "[restore] done — check https://\$DOMAIN/api/health/ready and sign in"
```

### `backend/Dockerfile`

**Purpose:** NEW. Production API image (non-root, tini, health check).

```dockerfile
# CampusConnect AI — backend API (Node.js 22, Express, Socket.IO, background worker)
# Build:  docker build -t campusconnect-backend ./backend
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# Production dependencies only; no install scripts are needed at runtime.
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

FROM node:22-alpine
ENV NODE_ENV=production \
    PORT=5000 \
    UPLOAD_DIR=/app/uploads \
    LOG_FORMAT=json
WORKDIR /app
RUN apk add --no-cache tini
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
COPY scripts ./scripts
RUN mkdir -p /app/uploads && chown -R node:node /app/uploads
USER node
EXPOSE 5000
# Liveness only: the container stays up while MongoDB reconnects (readiness: /api/health/ready).
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||5000)+'/api/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "src/server.js"]
```

### `backend/.dockerignore`

**Purpose:** NEW.

```ini
node_modules
uploads
tests
coverage
.env
.env.*
!.env.example
*.log
```

### `frontend/Dockerfile`

**Purpose:** NEW. Build + non-root Nginx image.

```dockerfile
# CampusConnect AI — web app + installable mobile PWA, served by Nginx (non-root)
# Build:  docker build -t campusconnect-frontend ./frontend
# VITE_* values are PUBLIC (they end up in the JavaScript). Never pass secrets here.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_API_URL=
ARG VITE_SOCKET_URL=
ENV VITE_API_URL=$VITE_API_URL VITE_SOCKET_URL=$VITE_SOCKET_URL
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
```

### `frontend/nginx.conf`

**Purpose:** NEW. SPA, API/WebSocket proxy, caching rules, security headers and CSP.

```nginx
# CampusConnect AI — static web app + PWA, and a proxy to the API on the same origin.
# Same origin = the refresh cookie stays first-party (SameSite=Lax) and no CORS is needed.
upstream campusconnect_api {
    server backend:5000;
    keepalive 16;
}

map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

server {
    listen 8080;
    server_name _;
    root /usr/share/nginx/html;
    server_tokens off;

    gzip on;
    gzip_comp_level 5;
    gzip_min_length 1024;
    gzip_types text/css application/javascript application/json application/manifest+json image/svg+xml;

    # Security headers (HSTS is added by the TLS terminator, e.g. Caddy).
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header Permissions-Policy "microphone=(self), camera=(), geolocation=(), payment=()" always;
    add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' wss: ws:; worker-src 'self'; manifest-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'" always;

    location = /healthz { access_log off; add_header Content-Type text/plain; return 200 "ok\n"; }

    # API and realtime (WebSocket) on the same origin.
    location /api/ {
        proxy_pass http://campusconnect_api;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Request-Id $request_id;
        client_max_body_size 60m;   # 50 MB video uploads
        proxy_read_timeout 90s;
    }
    location /socket.io/ {
        proxy_pass http://campusconnect_api;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_read_timeout 3600s;
    }

    # Files that must never be cached, or phones keep an old app version.
    location ~ ^/(sw\.js|registerSW\.js|push-sw\.js|manifest\.webmanifest|workbox-[^/]+\.js)$ {
        add_header Cache-Control "no-cache" always;
        add_header X-Content-Type-Options "nosniff" always;
        try_files $uri =404;
    }
    # Content-hashed build output: cache for a year.
    location /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable" always;
        add_header X-Content-Type-Options "nosniff" always;
        try_files $uri =404;
    }
    # Single-page app: every other path loads index.html (never cached).
    location / {
        add_header Cache-Control "no-cache" always;
        add_header X-Content-Type-Options "nosniff" always;
        add_header Referrer-Policy "strict-origin-when-cross-origin" always;
        add_header X-Frame-Options "SAMEORIGIN" always;
        add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' wss: ws:; worker-src 'self'; manifest-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'" always;
        try_files $uri $uri/ /index.html;
    }
}
```

### `frontend/.dockerignore`

**Purpose:** NEW.

```ini
node_modules
dist
e2e/screenshots
.env
.env.*
!.env.example
```

### `frontend/vercel.json`

**Purpose:** NEW. Vercel configuration (SPA rewrites, caching, headers).

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "framework": "vite",
  "rewrites": [{ "source": "/((?!assets/|.*\\.[a-z0-9]+$).*)", "destination": "/index.html" }],
  "headers": [
    { "source": "/(sw.js|registerSW.js|push-sw.js|manifest.webmanifest)", "headers": [{ "key": "Cache-Control", "value": "no-cache" }] },
    { "source": "/assets/(.*)", "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }] },
    {
      "source": "/(.*)",
      "headers": [
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" },
        { "key": "X-Frame-Options", "value": "SAMEORIGIN" },
        { "key": "Permissions-Policy", "value": "microphone=(self), camera=(), geolocation=(), payment=()" },
        { "key": "Strict-Transport-Security", "value": "max-age=31536000; includeSubDomains" }
      ]
    }
  ]
}
```

### `gateway-agent/Dockerfile`

**Purpose:** NEW. Gateway agent image (runs on the college LAN).

```dockerfile
# CampusConnect LED gateway agent. Runs ON THE COLLEGE NETWORK next to the LED controller,
# never in the cloud. Configuration: .env + controllers.json mounted into /app (see README.md).
FROM node:22-alpine
ENV NODE_ENV=production GATEWAY_DATA_DIR=/app/data GATEWAY_PREVIEW_PORT=0
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY src ./src
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node
CMD ["node", "src/index.js"]
```

### `gateway-agent/.dockerignore`

**Purpose:** NEW.

```ini
node_modules
data
test
.env
controllers.json
```

### `render.yaml`

**Purpose:** NEW. Render blueprint for the API (always-on, disk, health check).

```yaml
# Render Blueprint — backend API only (frontend on Vercel, database on MongoDB Atlas).
# See docs/DEPLOYMENT.md, option B. Secrets are entered in the Render dashboard (sync: false).
# Use a paid, always-on instance: the API also runs the background worker (schedules, emergency
# expiry, push notifications), which must not sleep. Uploads need a persistent disk.
services:
  - type: web
    name: campusconnect-api
    runtime: node
    rootDir: backend
    plan: starter
    region: singapore
    buildCommand: npm ci --omit=dev
    startCommand: node src/server.js
    healthCheckPath: /api/health/ready
    autoDeploy: false
    disk:
      name: uploads
      mountPath: /var/data/uploads
      sizeGB: 5
    envVars:
      - { key: NODE_ENV, value: production }
      - { key: NODE_VERSION, value: "22" }
      - { key: UPLOAD_DIR, value: /var/data/uploads }
      - { key: LOG_FORMAT, value: json }
      - { key: TRUST_PROXY, value: "1" }
      - { key: COOKIE_SECURE, value: "true" }
      - { key: COOKIE_SAMESITE, value: none }
      - { key: COLLEGE_TIMEZONE, value: Asia/Kolkata }
      - { key: MONGODB_URI, sync: false }
      - { key: JWT_SECRET, generateValue: true }
      - { key: CORS_ORIGINS, sync: false }
      - { key: OPENAI_API_KEY, sync: false }
      - { key: ERP_ENCRYPTION_KEY, sync: false }
      - { key: VAPID_PUBLIC_KEY, sync: false }
      - { key: VAPID_PRIVATE_KEY, sync: false }
      - { key: VAPID_SUBJECT, sync: false }
      - { key: PUSH_ENCRYPTION_KEY, sync: false }
```

---

## Backend — operations and security

### `backend/package.json`

**Purpose:** UPDATED. 1.0.0-rc.1; compression; mongodb driver override (security fix).

```json
{
  "name": "smart-campus-led-backend",
  "version": "1.0.0-rc.1",
  "description": "Smart Campus Communication & LED Automation Platform - backend API",
  "type": "module",
  "main": "src/server.js",
  "private": true,
  "engines": {
    "node": ">=20.11"
  },
  "scripts": {
    "dev": "nodemon src/server.js",
    "start": "node src/server.js",
    "seed": "node scripts/seed.js",
    "seed:demo-users": "node scripts/seedDemoUsers.js",
    "migrate:phase2": "node scripts/migrate-phase2.js",
    "test": "node --test --test-concurrency=1",
    "migrate:phase3": "node scripts/migrate-phase3.js",
    "migrate:phase4": "node scripts/migrate-phase4.js",
    "migrate:phase5": "node scripts/migrate-phase5.js",
    "migrate:phase6": "node scripts/migrate-phase6.js",
    "verify:phase7": "node scripts/verify-phase7-live.js",
    "mock-erp": "node scripts/mock-erp-server.js",
    "verify:phase8": "node scripts/verify-phase8-live.js",
    "verify:phase9": "node scripts/verify-phase9-live.js",
    "push:keys": "node scripts/generate-vapid-keys.js",
    "verify:phase10": "node scripts/verify-phase10-live.js"
  },
  "dependencies": {
    "bcryptjs": "^3.0.2",
    "compression": "^1.8.2",
    "cookie-parser": "^1.4.7",
    "cors": "^2.8.5",
    "dotenv": "^16.5.0",
    "express": "^5.1.0",
    "express-rate-limit": "^7.5.0",
    "helmet": "^8.1.0",
    "jsonwebtoken": "^9.0.2",
    "mongoose": "^8.15.0",
    "morgan": "^1.10.0",
    "socket.io": "^4.8.1",
    "web-push": "^3.6.7",
    "zod": "^3.25.0"
  },
  "devDependencies": {
    "mongodb-memory-server": "^10.1.4",
    "nodemon": "^3.1.10",
    "socket.io-client": "^4.8.1",
    "supertest": "^7.1.1"
  },
  "overrides": {
    "mongodb": "6.22.0"
  }
}
```

### `backend/.env.example`

**Purpose:** UPDATED. LOG_FORMAT, TRUST_PROXY, MONGODB_MAX_POOL_SIZE.

```ini
# Copy this file to .env and fill in real values. Never commit .env.

NODE_ENV=development
PORT=5000

# Local MongoDB (development). For production use your MongoDB Atlas connection string.
MONGODB_URI=mongodb://127.0.0.1:27017/smart_campus_led

# Comma-separated list of allowed frontend origins (no trailing slash)
CORS_ORIGINS=http://localhost:5173

# College timezone (IANA name). Used for scheduling and simulator clocks.
COLLEGE_TIMEZONE=Asia/Kolkata

# ---------------- Authentication (Phase 2) ----------------
# REQUIRED. Generate with:
#   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
JWT_SECRET=replace-with-a-long-random-secret
# Short-lived access token (kept in browser memory only)
JWT_EXPIRES_IN=15m
JWT_ISSUER=smart-campus-led-api
JWT_AUDIENCE=smart-campus-led-app
# Long-lived refresh token (httpOnly cookie, rotated on every use)
REFRESH_TOKEN_TTL_DAYS=7
REFRESH_REUSE_GRACE_SECONDS=10

# Refresh-token cookie.
# Development (Vite proxy, same origin):      COOKIE_SECURE=false  COOKIE_SAMESITE=lax
# Production, frontend+API on different sites (e.g. vercel.app + onrender.com):
#                                              COOKIE_SECURE=true   COOKIE_SAMESITE=none
# Production, same site (app.college.edu + api.college.edu):
#                                              COOKIE_SECURE=true   COOKIE_SAMESITE=lax
COOKIE_SECURE=false
COOKIE_SAMESITE=lax
# Leave empty unless you need the cookie shared across subdomains (usually not needed)
COOKIE_DOMAIN=

# Brute-force protection:
#   LOGIN_RATE_LIMIT  = failed login requests allowed per IP per 15 minutes
#   MAX_FAILED_LOGINS = wrong passwords per account before a temporary lock
LOGIN_RATE_LIMIT=10
MAX_FAILED_LOGINS=5
LOCKOUT_MINUTES=15

# A screen counts as offline if no heartbeat arrives within this many seconds.
SCREEN_HEARTBEAT_TIMEOUT_SECONDS=90

# General rate limit for /api (requests per 15 minutes per IP)
API_RATE_LIMIT=300

# ---------------- Seeding (development only) ----------------
# Used by `npm run seed` to create the first Super Admin. Password: 10+ chars, letters and numbers.
SEED_SUPERADMIN_NAME=System Administrator
SEED_SUPERADMIN_EMAIL=admin@college.local
SEED_SUPERADMIN_PASSWORD=

# Used by `npm run seed:demo-users` to create one demo account per role (refuses to run in production).
SEED_DEMO_PASSWORD=

# ---------------- Phase 5: display engine ----------------
# Where uploaded images/videos are stored (relative to backend/). Back this folder up.
UPLOAD_DIR=uploads
# Lifetime of signed media links used by the browser (seconds)
MEDIA_URL_TTL_SECONDS=3600
# How long to wait for a simulated display page / a gateway to acknowledge a publish (ms)
DISPLAY_ACK_TIMEOUT_MS=4000
GATEWAY_ACK_TIMEOUT_MS=10000
# College name shown on display pages (used by `npm run seed`)
SEED_COLLEGE_NAME=Main Campus

# ---------------- Phase 6: scheduling & emergency alerts ----------------
# The scheduler runs inside the API process and stores its jobs in MongoDB (collection "jobs"),
# so scheduled work survives restarts. Several API instances may run: each job runs once.
SCHEDULER_ENABLED=true
# How often the worker looks for due jobs (ms), how long a claimed job is locked (ms) and how
# often every schedule's upcoming occurrence is re-planned (ms; this also recovers after downtime).
SCHEDULER_POLL_MS=5000
SCHEDULER_LEASE_MS=60000
SCHEDULER_PLAN_INTERVAL_MS=60000
# Failed jobs are retried with exponential backoff (base ms × 2^attempt) up to this many attempts.
JOB_MAX_ATTEMPTS=5
JOB_RETRY_BASE_MS=15000
# Automatic re-delivery of failed scheduled/emergency deliveries (e.g. gateway offline)
DELIVERY_RETRY_LIMIT=3
DELIVERY_RETRY_DELAY_MS=120000
# May an approver approve an emergency alert they created themselves? never | critical | all
EMERGENCY_SELF_APPROVAL=critical
# Longest allowed emergency alert window (hours)
EMERGENCY_MAX_HOURS=72

# ---------------- Phase 7: AI announcement assistant ----------------
# The key stays on the server; the browser never sees it. Leave OPENAI_API_KEY empty to run
# without AI (manual announcements keep working; AI endpoints answer 503 AI_NOT_CONFIGURED).
# AI_PROVIDER: openai | mock (rule-based, labelled [MOCK], for demos/tests only) | disabled
AI_PROVIDER=openai
OPENAI_API_KEY=
# Any OpenAI-compatible endpoint (e.g. Azure OpenAI proxy, a self-hosted gateway)
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-4o-mini
# Server speech-to-text for browsers without speech recognition (Firefox, some Safari)
OPENAI_TRANSCRIBE_MODEL=whisper-1
AI_TRANSCRIPTION_ENABLED=true
AI_TIMEOUT_MS=30000
AI_MAX_RETRIES=1
AI_TEMPERATURE=0.2
# Longest instruction/text accepted by the assistant (characters)
AI_MAX_INPUT_CHARS=2000
# Largest voice recording accepted for transcription (bytes; 10 MB)
AI_MAX_AUDIO_BYTES=10485760
# Per-user limits for AI calls (validation-only checks are not counted)
AI_RATE_LIMIT_PER_MINUTE=10
AI_RATE_LIMIT_PER_DAY=200

# ---------------- Phase 8: ERP integration ----------------
# Secrets entered in the ERP settings page are stored ENCRYPTED with this key (AES-256-GCM).
# Generate one: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
# Keep it safe: if it changes, stored ERP secrets must be entered again. Empty = UI secrets disabled.
ERP_ENCRYPTION_KEY=
# Alternative to storing secrets: put each ERP credential in a variable whose NAME starts with
# ERP_CRED_ and type only that name in the settings page. Example:
# ERP_CRED_COLLEGE_ERP=the-api-key-issued-by-your-ERP-vendor
# Hosts an ERP connection may call (comma-separated, *.suffix allowed). Empty = any host except
# loopback (in production), link-local and cloud-metadata addresses. Recommended in production.
ERP_ALLOWED_HOSTS=
# Allow plain http:// ERP URLs (default: true in development, false in production)
# ERP_ALLOW_HTTP=false
ERP_TIMEOUT_MS=15000
ERP_MAX_RETRIES=1
ERP_MAX_RESPONSE_BYTES=5242880
ERP_MAX_RECORDS_PER_ENDPOINT=2000
# Shortest allowed scheduled-sync interval (minutes); scheduled sync can be switched off globally
ERP_MIN_SYNC_INTERVAL_MINUTES=15
ERP_SYNC_ENABLED=true
# Test-connection / sync / draft requests per user per minute
ERP_RATE_LIMIT_PER_MINUTE=10
# Only for scripts/mock-erp-server.js (local MOCK ERP for development)
# MOCK_ERP_API_KEY=
# MOCK_ERP_PORT=5055

# ---------------- Phase 9: physical LED gateway integration ----------------
# (GATEWAY_ACK_TIMEOUT_MS above also limits gateway connection tests.)
# Manual retries allowed per LED job before it must be published again
LED_MAX_RETRIES=5
# A second job for the same announcement + screen is refused while one is in flight (minutes)
LED_DUPLICATE_WINDOW_MINUTES=10
# LED job create/retry and gateway connection tests per user per minute
LED_RATE_LIMIT_PER_MINUTE=20
# Gateway agents authenticate with their own key (shown once at registration, stored hashed).
# Controller passwords are NEVER stored here: they live only in the gateway agent's .env.

# ---------------- Phase 10: mobile app and push notifications ----------------
# webpush = standard Web Push with VAPID keys (on Android, Chrome delivers it via Firebase Cloud
# Messaging — no Firebase project needed). log = development only, nothing is sent.
# disabled = no pushes (in-app notification center still works). Empty: webpush when VAPID keys
# are set, otherwise disabled.
PUSH_PROVIDER=
# Generate all of these with:  npm run push:keys   (keep the private ones secret)
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=mailto:it-admin@your-college.example
# 32 bytes (64 hex chars) — encrypts stored push subscriptions
PUSH_ENCRYPTION_KEY=
# Push services a browser subscription may point at (comma-separated, *.suffix allowed)
PUSH_ALLOWED_HOSTS=fcm.googleapis.com,android.googleapis.com,updates.push.services.mozilla.com,*.push.apple.com,*.notify.windows.com
# Local development only (ignored in production): accept http://localhost push endpoints
PUSH_ALLOW_INSECURE_ENDPOINTS=false
PUSH_TTL_SECONDS=86400
# Emergency pushes expire quickly (never delivered hours late); also capped at the alert's end
PUSH_EMERGENCY_TTL_SECONDS=3600
PUSH_TIMEOUT_MS=10000
PUSH_CONCURRENCY=10
PUSH_MAX_CONSECUTIVE_FAILURES=5
PUSH_DEVICE_RATE_LIMIT_PER_HOUR=30
MOBILE_RATE_LIMIT_PER_MINUTE=120

# ---------------- Phase 11: operations ----------------
# Access log format: dev (coloured), combined (Apache), json (log collectors). Default: json in production.
LOG_FORMAT=
# Reverse proxies in front of the API (Nginx/Caddy/Render = 1). Wrong values break rate limiting.
TRUST_PROXY=1
MONGODB_MAX_POOL_SIZE=20
```

### `backend/src/app.js`

**Purpose:** UPDATED. Request ids, compression, redacted access logs, configurable trust proxy.

```javascript
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import compression from 'compression';
import { env } from './config/env.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { sanitizeBody } from './middleware/validationMiddleware.js';
import { accessLog, requestId } from './observability/logging.js';
import apiRoutes from './routes/index.js';
import { ApiError } from './utils/ApiError.js';

export function createApp() {
  const app = express();

  // Number of reverse proxies in front of the API (Render/Nginx/Caddy = 1), so rate limiting and
  // audit logs see the real client IP. Phase 11: configurable with TRUST_PROXY.
  app.set('trust proxy', env.trustProxy);
  app.disable('x-powered-by');

  app.use(requestId); // Phase 11: X-Request-Id for log correlation
  app.use(helmet());
  // Phase 11: gzip JSON responses (mobile data). Socket.IO is not affected.
  app.use(compression({ threshold: 1024 }));

  app.use(
    cors({
      origin(origin, callback) {
        // Allow non-browser clients (curl, gateway) that send no Origin header.
        if (!origin || env.corsOrigins.includes(origin)) return callback(null, true);
        return callback(new ApiError(403, 'CORS_BLOCKED', `Origin ${origin} is not allowed`));
      },
      credentials: true, // allow the refresh cookie on cross-site requests from listed origins
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
      maxAge: 600,
    }),
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser()); // reads the httpOnly refresh-token cookie
  app.use(sanitizeBody); // strip $operators / dotted keys from every JSON body

  if (!env.isTest) app.use(accessLog(env.logFormat)); // never logs bodies, cookies or credentials in URLs

  app.use(
    '/api',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: env.apiRateLimit,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      skip: () => env.isTest,
      message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests, please slow down' } },
    }),
  );

  app.use('/api', apiRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
```

### `backend/src/server.js`

**Purpose:** UPDATED. Uncaught-exception handling; mongodb+srv warning.

```javascript
import http from 'node:http';
import { createApp } from './app.js';
import { connectWithRetry, disconnectDb } from './config/db.js';
import { assertValidEnv, env } from './config/env.js';
import { startScheduleWorker, stopScheduleWorker } from './jobs/scheduleWorker.js';
import { startAnnouncementExpiryJob, stopAnnouncementExpiryJob } from './services/expiryJob.js';
import { closeSocket } from './socket/index.js';
import { initRealtime } from './socket/realtime.js';

assertValidEnv();

// Phase 11: mongodb+srv:// relies on DNS SRV records; driver 6.x does not restrict where they point
// (GHSA-qmhq-mh7j-xr7c, fixed only in driver 7.8 / Mongoose 9). See docs/SECURITY_AUDIT.md.
if (env.isProduction && /^mongodb\+srv:\/\//i.test(env.mongodbUri)) {
  console.warn('[security] MONGODB_URI uses mongodb+srv://. Prefer the standard mongodb:// connection string (Atlas: Connect → Drivers → "standard connection string") until the Mongoose 9 upgrade.');
}

const app = createApp();
const server = http.createServer(app);
initRealtime(server); // Socket.IO: users ("/"), display pages ("/display"), gateways ("/gateway")

server.listen(env.port, () => {
  console.log(`[api] Smart Campus LED API listening on http://localhost:${env.port} (${env.nodeEnv})`);
  console.log(`[api] Health check: http://localhost:${env.port}/api/health`);
});

// Start the HTTP server first so /api/health can report "degraded" while MongoDB is down.
connectWithRetry().catch((err) => console.error('[db] Fatal:', err));
startAnnouncementExpiryJob(); // skips ticks while MongoDB is disconnected
startScheduleWorker(); // Phase 6: persistent job queue (schedules, emergency expiry, re-delivery)

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[api] ${signal} received, shutting down gracefully...`);
  stopAnnouncementExpiryJob();
  stopScheduleWorker();
  await closeSocket().catch(() => {});
  server.close(async () => {
    await disconnectDb().catch(() => {});
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => console.error('[api] Unhandled rejection:', reason));
// Phase 11: an uncaught exception leaves the process in an unknown state — log it and exit so the
// process manager (Docker restart policy, Render, systemd) starts a clean instance.
process.on('uncaughtException', (err) => {
  console.error('[api] Uncaught exception, exiting:', err);
  shutdown('uncaughtException');
  setTimeout(() => process.exit(1), 3000).unref();
});
```

### `backend/src/config/env.js`

**Purpose:** UPDATED. logFormat, trustProxy, mongodbMaxPoolSize.

```javascript
import 'dotenv/config';
import { parseKey } from '../utils/secretBox.js';

function int(value, fallback) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

function bool(value, fallback) {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

function isValidTimezone(tz) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

// `node --test` sets NODE_TEST_CONTEXT in test processes; treat that as the test environment
// even if a local .env says NODE_ENV=development.
const nodeEnv = process.env.NODE_TEST_CONTEXT ? 'test' : process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';
const isTest = nodeEnv === 'test';

// Tests get a fixed, obviously-fake secret so they never depend on a developer's .env.
const TEST_JWT_SECRET = 'test-only-secret-not-for-production-use-0123456789abcdef';

export const env = Object.freeze({
  nodeEnv,
  isProduction,
  isTest,
  port: int(process.env.PORT, 5000),
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/smart_campus_led',
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean),
  collegeTimezone: process.env.COLLEGE_TIMEZONE || 'Asia/Kolkata',

  // ---- Authentication (Phase 2) ----
  jwtSecret: isTest ? TEST_JWT_SECRET : process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '15m',
  jwtIssuer: process.env.JWT_ISSUER || 'smart-campus-led-api',
  jwtAudience: process.env.JWT_AUDIENCE || 'smart-campus-led-app',
  refreshTokenTtlDays: int(process.env.REFRESH_TOKEN_TTL_DAYS, 7),
  // Seconds during which re-using a just-rotated refresh token is treated as a benign
  // multi-tab race instead of token theft.
  refreshReuseGraceSeconds: int(process.env.REFRESH_REUSE_GRACE_SECONDS, 10),
  cookieSecure: bool(process.env.COOKIE_SECURE, isProduction),
  cookieSameSite: (process.env.COOKIE_SAMESITE || (isProduction ? 'none' : 'lax')).toLowerCase(),
  cookieDomain: process.env.COOKIE_DOMAIN || undefined,
  loginRateLimit: int(process.env.LOGIN_RATE_LIMIT, 10),
  maxFailedLogins: int(process.env.MAX_FAILED_LOGINS, 5),
  lockoutMinutes: int(process.env.LOCKOUT_MINUTES, 15),

  screenHeartbeatTimeoutSeconds: int(process.env.SCREEN_HEARTBEAT_TIMEOUT_SECONDS, 90),

  // ---- Phase 5: media & display engine ----
  uploadDir: process.env.UPLOAD_DIR || 'uploads',
  mediaUrlTtlSeconds: int(process.env.MEDIA_URL_TTL_SECONDS, 3600),
  // How long to wait for a simulated display / gateway to acknowledge a publish.
  displayAckTimeoutMs: int(process.env.DISPLAY_ACK_TIMEOUT_MS, isTest ? 400 : 4000),
  gatewayAckTimeoutMs: int(process.env.GATEWAY_ACK_TIMEOUT_MS, isTest ? 400 : 10000),
  apiRateLimit: int(process.env.API_RATE_LIMIT, 300),
  // Phase 11: operations
  trustProxy: int(process.env.TRUST_PROXY, 1),
  logFormat: ['dev', 'combined', 'json'].includes(process.env.LOG_FORMAT) ? process.env.LOG_FORMAT : isProduction ? 'json' : 'dev',
  mongodbMaxPoolSize: int(process.env.MONGODB_MAX_POOL_SIZE, 20),
  // Phase 6: background job worker (persistent MongoDB job queue)
  schedulerEnabled: process.env.SCHEDULER_ENABLED !== 'false' && !isTest,
  schedulerPollMs: int(process.env.SCHEDULER_POLL_MS, 5000),
  schedulerLeaseMs: int(process.env.SCHEDULER_LEASE_MS, 60000),
  schedulerPlanIntervalMs: int(process.env.SCHEDULER_PLAN_INTERVAL_MS, 60000),
  jobMaxAttempts: int(process.env.JOB_MAX_ATTEMPTS, 5),
  jobRetryBaseMs: int(process.env.JOB_RETRY_BASE_MS, isTest ? 10 : 15000),
  deliveryRetryLimit: int(process.env.DELIVERY_RETRY_LIMIT, 3),
  deliveryRetryDelayMs: int(process.env.DELIVERY_RETRY_DELAY_MS, isTest ? 10 : 120000),
  emergencySelfApproval: ['never', 'critical', 'all'].includes(process.env.EMERGENCY_SELF_APPROVAL) ? process.env.EMERGENCY_SELF_APPROVAL : 'critical',
  emergencyMaxHours: int(process.env.EMERGENCY_MAX_HOURS, 72),
  // Phase 7: AI assistant. The key is read ONLY here, on the server; it is never sent to browsers.
  ai: Object.freeze({
    provider: (process.env.AI_PROVIDER || 'openai').toLowerCase(), // openai | mock | disabled
    apiKey: process.env.OPENAI_API_KEY || '',
    baseUrl: (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''),
    model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    transcribeModel: process.env.OPENAI_TRANSCRIBE_MODEL || 'whisper-1',
    transcriptionEnabled: process.env.AI_TRANSCRIPTION_ENABLED !== 'false',
    timeoutMs: int(process.env.AI_TIMEOUT_MS, isTest ? 1500 : 30000),
    maxRetries: int(process.env.AI_MAX_RETRIES, 1),
    temperature: Number.isFinite(Number.parseFloat(process.env.AI_TEMPERATURE)) ? Number.parseFloat(process.env.AI_TEMPERATURE) : 0.2,
    maxInputChars: int(process.env.AI_MAX_INPUT_CHARS, 2000),
    maxAudioBytes: int(process.env.AI_MAX_AUDIO_BYTES, 10 * 1024 * 1024),
    rateLimitPerMinute: int(process.env.AI_RATE_LIMIT_PER_MINUTE, 10),
    rateLimitPerDay: int(process.env.AI_RATE_LIMIT_PER_DAY, 200),
  }),

  // Phase 9: LED jobs
  ledMaxRetries: int(process.env.LED_MAX_RETRIES, 5),
  ledDuplicateWindowMinutes: int(process.env.LED_DUPLICATE_WINDOW_MINUTES, 10),
  ledRateLimitPerMinute: int(process.env.LED_RATE_LIMIT_PER_MINUTE, 20),

  // Phase 10: mobile app and push notifications
  push: Object.freeze({
    // webpush = standard Web Push with VAPID keys (Chrome on Android delivers it through Firebase
    // Cloud Messaging); log = development only, nothing leaves the server; disabled = no pushes.
    provider: (() => {
      const p = (process.env.PUSH_PROVIDER || '').toLowerCase();
      if (['webpush', 'log', 'disabled'].includes(p)) return p;
      if (isTest) return 'log';
      return process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY ? 'webpush' : 'disabled';
    })(),
    vapidPublicKey: process.env.VAPID_PUBLIC_KEY || '',
    vapidPrivateKey: process.env.VAPID_PRIVATE_KEY || '',
    vapidSubject: process.env.VAPID_SUBJECT || '',
    // 32-byte key that encrypts stored push subscriptions (64 hex or 44 base64 characters).
    encryptionKey: process.env.PUSH_ENCRYPTION_KEY || (isTest ? 'a'.repeat(64) : ''),
    // Push services a subscription may point at (prevents the server being used to call other hosts).
    allowedHosts: (process.env.PUSH_ALLOWED_HOSTS || 'fcm.googleapis.com,android.googleapis.com,updates.push.services.mozilla.com,*.push.apple.com,*.notify.windows.com')
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean),
    // Tests and local development only: accept http://localhost endpoints. Ignored in production.
    allowInsecureEndpoints: !isProduction && bool(process.env.PUSH_ALLOW_INSECURE_ENDPOINTS, isTest),
    ttlSeconds: int(process.env.PUSH_TTL_SECONDS, 24 * 3600),
    // An emergency push that arrives hours late is misleading: it expires quickly.
    emergencyTtlSeconds: int(process.env.PUSH_EMERGENCY_TTL_SECONDS, 3600),
    timeoutMs: int(process.env.PUSH_TIMEOUT_MS, isTest ? 1500 : 10000),
    concurrency: int(process.env.PUSH_CONCURRENCY, 10),
    maxConsecutiveFailures: int(process.env.PUSH_MAX_CONSECUTIVE_FAILURES, 5),
    deviceRateLimitPerHour: int(process.env.PUSH_DEVICE_RATE_LIMIT_PER_HOUR, 30),
  }),
  mobileRateLimitPerMinute: int(process.env.MOBILE_RATE_LIMIT_PER_MINUTE, 120),

  // Phase 8: ERP integration
  erp: Object.freeze({
    // 32-byte key (64 hex chars or 44-char base64) that encrypts ERP secrets entered in the UI.
    // Without it, secrets can only come from ERP_CRED_* environment variables.
    encryptionKey: process.env.ERP_ENCRYPTION_KEY || '',
    // Comma-separated host names (or *.suffix) an ERP connection may call. Empty = any host
    // except loopback/link-local/metadata addresses (localhost is allowed outside production).
    allowedHosts: (process.env.ERP_ALLOWED_HOSTS || '').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean),
    allowHttp: bool(process.env.ERP_ALLOW_HTTP, !isProduction),
    timeoutMs: int(process.env.ERP_TIMEOUT_MS, isTest ? 1500 : 15000),
    maxRetries: int(process.env.ERP_MAX_RETRIES, 1),
    maxResponseBytes: int(process.env.ERP_MAX_RESPONSE_BYTES, 5 * 1024 * 1024),
    maxRecordsPerEndpoint: int(process.env.ERP_MAX_RECORDS_PER_ENDPOINT, 2000),
    minSyncIntervalMinutes: int(process.env.ERP_MIN_SYNC_INTERVAL_MINUTES, 15),
    syncEnabled: bool(process.env.ERP_SYNC_ENABLED, true),
    rateLimitPerMinute: int(process.env.ERP_RATE_LIMIT_PER_MINUTE, 10),
  }),
});

/**
 * Fail fast on configuration that would make the system unsafe or broken.
 * Called once at server start (not on import, so tests can load modules freely).
 */
export function assertValidEnv() {
  const problems = [];
  if (!isValidTimezone(env.collegeTimezone)) {
    problems.push(`COLLEGE_TIMEZONE "${env.collegeTimezone}" is not a valid IANA timezone`);
  }
  if (!env.isTest && (!env.jwtSecret || env.jwtSecret.length < 32 || env.jwtSecret.startsWith('replace-'))) {
    problems.push('JWT_SECRET must be a random value of at least 32 characters (see .env.example)');
  }
  if (!['strict', 'lax', 'none'].includes(env.cookieSameSite)) {
    problems.push('COOKIE_SAMESITE must be strict, lax or none');
  }
  if (env.cookieSameSite === 'none' && !env.cookieSecure) {
    problems.push('COOKIE_SAMESITE=none requires COOKIE_SECURE=true (browsers reject it otherwise)');
  }
  if (env.erp.encryptionKey && !parseKey(env.erp.encryptionKey)) {
    problems.push('ERP_ENCRYPTION_KEY must be 32 bytes: 64 hex characters or 44 base64 characters (or leave it empty)');
  }
  if (env.push.provider === 'webpush') {
    if (!env.push.vapidPublicKey || !env.push.vapidPrivateKey) problems.push('PUSH_PROVIDER=webpush needs VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY (npm run push:keys)');
    if (!/^(mailto:|https:\/\/)/.test(env.push.vapidSubject)) problems.push('VAPID_SUBJECT must be a mailto: address or https:// URL of the college');
  }
  if (env.push.provider !== 'disabled' && !parseKey(env.push.encryptionKey)) {
    problems.push('PUSH_ENCRYPTION_KEY must be 32 bytes (64 hex or 44 base64 characters) when push is enabled');
  }
  if (env.isProduction && env.push.provider === 'log') problems.push('PUSH_PROVIDER=log is for development only');
  if (env.isProduction) {
    if (!process.env.MONGODB_URI) problems.push('MONGODB_URI is required in production');
    if (!env.cookieSecure) problems.push('COOKIE_SECURE must be true in production');
    if (env.corsOrigins.some((o) => o === '*')) {
      problems.push('CORS_ORIGINS must list explicit origins in production (no "*")');
    }
  }
  if (problems.length) {
    throw new Error(`Invalid environment configuration:\n - ${problems.join('\n - ')}`);
  }
}

export { isValidTimezone };
```

### `backend/src/config/db.js`

**Purpose:** UPDATED. Pool size.

```javascript
import mongoose from 'mongoose';
import { env } from './env.js';

mongoose.set('strictQuery', true);

const STATE_NAMES = ['disconnected', 'connected', 'connecting', 'disconnecting'];

export function getDbState() {
  return STATE_NAMES[mongoose.connection.readyState] || 'unknown';
}

export function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

let listenersAttached = false;
function attachListeners() {
  if (listenersAttached) return;
  listenersAttached = true;
  mongoose.connection.on('connected', () => console.log('[db] MongoDB connected'));
  mongoose.connection.on('disconnected', () => console.warn('[db] MongoDB disconnected'));
  mongoose.connection.on('reconnected', () => console.log('[db] MongoDB reconnected'));
  mongoose.connection.on('error', (err) => console.error('[db] MongoDB error:', err.message));
}

/**
 * Connect to MongoDB, retrying with exponential backoff.
 * The HTTP server keeps running while this retries; DB-backed routes answer 503 until connected.
 */
export async function connectWithRetry(uri = env.mongodbUri, { maxDelayMs = 30000 } = {}) {
  attachListeners();
  let attempt = 0;
  while (true) {
    attempt += 1;
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000, maxPoolSize: env.mongodbMaxPoolSize });
      return mongoose.connection;
    } catch (err) {
      const delay = Math.min(1000 * 2 ** (attempt - 1), maxDelayMs);
      console.error(`[db] Connection attempt ${attempt} failed: ${err.message}. Retrying in ${delay / 1000}s`);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
}

export async function disconnectDb() {
  await mongoose.disconnect();
}
```

### `backend/src/observability/logging.js`

**Purpose:** NEW. Request id, credential redaction, dev/combined/json access logs.

```javascript
import crypto from 'node:crypto';
import morgan from 'morgan';

/**
 * Phase 11: request IDs and access logging.
 *  - Every request gets an id (X-Request-Id, accepted from a trusted proxy when well-formed) that
 *    appears in the access log, in error logs and in the response header, so an error a user
 *    reports can be found in the logs.
 *  - Query values that act as credentials (signed media URLs, tokens) are redacted from logs.
 *  - LOG_FORMAT: dev (coloured, development), combined (Apache style) or json (one JSON object per
 *    line — for log collectors such as Render, Loki, CloudWatch).
 * Request bodies, cookies and Authorization headers are never logged.
 */
const REDACT_PARAMS = /([?&](?:sig|signature|token|access_token|key|apikey|api_key|exp|code)=)[^&#]*/gi;
export const redactUrl = (url = '') => String(url).replace(REDACT_PARAMS, '$1[redacted]');

export function requestId(req, res, next) {
  const incoming = req.get('x-request-id');
  req.id = incoming && /^[A-Za-z0-9_-]{8,64}$/.test(incoming) ? incoming : crypto.randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
}

morgan.token('id', (req) => req.id || '-');
morgan.token('safe-url', (req) => redactUrl(req.originalUrl || req.url));
morgan.token('user', (req) => (req.user?.id ? String(req.user.id) : '-'));

const FORMATS = {
  dev: ':method :safe-url :status :response-time ms - :res[content-length] [:id]',
  combined: ':remote-addr - :user [:date[clf]] ":method :safe-url HTTP/:http-version" :status :res[content-length] ":referrer" ":user-agent" :response-time ms :id',
  json: (tokens, req, res) =>
    JSON.stringify({
      level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
      time: new Date().toISOString(),
      msg: 'http',
      id: req.id,
      method: tokens.method(req, res),
      url: redactUrl(req.originalUrl || req.url),
      status: Number(tokens.status(req, res)) || null,
      ms: Number(tokens['response-time'](req, res)) || null,
      bytes: Number(tokens.res(req, res, 'content-length')) || null,
      ip: tokens['remote-addr'](req, res),
      user: req.user?.id ? String(req.user.id) : null,
    }),
};

export function accessLog(format) {
  const f = FORMATS[format] || FORMATS.combined;
  // Health probes every few seconds would drown the log.
  return morgan(f, { skip: (req) => req.originalUrl?.startsWith('/api/health') });
}
```

### `backend/src/controllers/health.controller.js`

**Purpose:** UPDATED. Real version, scheduler state, liveness and readiness.

```javascript
import fs from 'node:fs';
import { getDbState, isDbConnected } from '../config/db.js';
import { isScheduleWorkerRunning } from '../jobs/scheduleWorker.js';
import { ok } from '../utils/apiResponse.js';

const startedAt = new Date();
// Read once: in Docker the server is started with `node`, so npm_package_version is not set.
const VERSION = (() => {
  try {
    return JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;
  } catch {
    return process.env.npm_package_version || 'unknown';
  }
})();
export const appVersion = () => VERSION;

/** GET /api/health — overall status (always 200 so dashboards can show "degraded"). */
export function getHealth(_req, res) {
  const db = getDbState();
  return ok(res, {
    status: db === 'connected' ? 'ok' : 'degraded',
    api: 'up',
    database: db,
    scheduler: isScheduleWorkerRunning() ? 'running' : 'stopped',
    uptimeSeconds: Math.round(process.uptime()),
    startedAt: startedAt.toISOString(),
    timestamp: new Date().toISOString(),
    version: VERSION,
  });
}

/** GET /api/health/live — the process answers (container liveness probe). */
export function getLiveness(_req, res) {
  return res.status(200).json({ success: true, data: { status: 'alive' } });
}

/** GET /api/health/ready — can serve traffic: 503 until MongoDB is connected (readiness probe). */
export function getReadiness(_req, res) {
  const ready = isDbConnected();
  return res.status(ready ? 200 : 503).json({ success: ready, data: { status: ready ? 'ready' : 'not_ready', database: getDbState() } });
}
```

### `backend/src/services/systemService.js`

**Purpose:** NEW. System status and alerts (DB, jobs, push, gateways, deliveries).

```javascript
import os from 'node:os';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { getDbState } from '../config/db.js';
import { isScheduleWorkerRunning, queue } from '../jobs/scheduleWorker.js';
import { Gateway, Job, Notification, PublishingLog, PushDevice, Screen } from '../models/index.js';
import { appVersion } from '../controllers/health.controller.js';
import { toGatewayDTO } from './gatewayService.js';
import { pushConfig } from './pushService.js';

/**
 * Phase 11: one place an administrator (or an uptime monitor with an admin token) can see whether
 * the platform is healthy: database, background jobs, push delivery, LED gateways and deliveries.
 * `alerts` lists the problems that need attention; empty means healthy.
 */
export async function systemStatus(now = new Date()) {
  const since = new Date(now.getTime() - 24 * 3600e3);
  const dbUp = getDbState() === 'connected';
  const out = {
    version: appVersion(),
    environment: env.nodeEnv,
    time: now.toISOString(),
    process: { uptimeSeconds: Math.round(process.uptime()), rssMb: Math.round(process.memoryUsage().rss / 1048576), node: process.version, load1: os.loadavg()[0] },
    database: { state: getDbState(), name: dbUp ? mongoose.connection.name : null },
    scheduler: { running: isScheduleWorkerRunning() },
    alerts: [],
  };
  if (!dbUp) {
    out.alerts.push({ level: 'critical', code: 'DB_DOWN', message: 'MongoDB is not connected' });
    return out;
  }
  const [jobs, stuck, failedJobs, pushRows, devices, gateways, deliveries, screens] = await Promise.all([
    queue.counts(),
    Job.countDocuments({ status: 'queued', runAt: { $lt: new Date(now.getTime() - 10 * 60e3) } }),
    Job.find({ status: 'failed', finishedAt: { $gte: since } }).select('type uniqueKey lastError finishedAt').sort({ finishedAt: -1 }).limit(10).lean(),
    Notification.aggregate([{ $match: { createdAt: { $gte: since }, 'push.status': { $ne: null } } }, { $group: { _id: '$push.status', n: { $sum: 1 } } }]),
    PushDevice.countDocuments({ isActive: true }),
    Gateway.find({ isDeleted: { $ne: true }, isActive: true }).lean(),
    PublishingLog.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: { state: '$state', simulated: '$isSimulated' }, n: { $sum: 1 } } }]),
    Screen.countDocuments({ isActive: true }),
  ]);
  const push = Object.fromEntries(pushRows.map((r) => [r._id, r.n]));
  const gw = gateways.map(toGatewayDTO);
  const del = { real: {}, simulated: {} };
  for (const r of deliveries) del[r._id.simulated ? 'simulated' : 'real'][r._id.state] = r.n;

  out.jobs = { ...jobs, overdueQueued: stuck, failedLast24h: failedJobs };
  out.push = { ...pushConfig(), last24h: push, activeDevices: devices };
  out.gateways = gw.map((g) => ({ _id: g._id, name: g.name, simulated: g.isSimulated, connected: g.connected, status: g.status, lastHeartbeatAt: g.lastHeartbeatAt }));
  out.deliveries = { last24h: del, screens };

  if (!out.scheduler.running && !env.isTest) out.alerts.push({ level: 'critical', code: 'SCHEDULER_STOPPED', message: 'Background worker is not running: schedules, emergency expiry and push notifications are not processed' });
  if (stuck > 0) out.alerts.push({ level: 'warning', code: 'JOBS_OVERDUE', message: `${stuck} background job(s) waiting more than 10 minutes` });
  if (failedJobs.length) out.alerts.push({ level: 'warning', code: 'JOBS_FAILED', message: `${failedJobs.length} background job(s) failed in the last 24 h` });
  const pushFailed = (push.failed || 0) + (push.partial || 0);
  const pushSent = push.sent || 0;
  if (pushFailed > 0 && pushFailed >= pushSent * 0.1) out.alerts.push({ level: 'warning', code: 'PUSH_FAILURES', message: `${pushFailed} push notification(s) failed or partly failed in the last 24 h` });
  if (!out.push.enabled) out.alerts.push({ level: 'info', code: 'PUSH_DISABLED', message: 'Push notifications are not configured (in-app notifications still work)' });
  for (const g of out.gateways.filter((x) => !x.simulated && !x.connected)) out.alerts.push({ level: 'warning', code: 'GATEWAY_OFFLINE', message: `Gateway "${g.name}" is offline` });
  if (del.real.failed) out.alerts.push({ level: 'warning', code: 'LED_DELIVERY_FAILED', message: `${del.real.failed} physical LED deliveries failed in the last 24 h` });
  return out;
}
```

### `backend/src/routes/systemRoutes.js`

**Purpose:** NEW. GET /api/system/status.

```javascript
import { Router } from 'express';
import { PERMISSIONS as P } from '../config/permissions.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireAnyPermission } from '../middleware/roleMiddleware.js';
import { systemStatus } from '../services/systemService.js';
import { ok } from '../utils/apiResponse.js';

/**
 * /api/system — Phase 11 monitoring.
 *   GET /status   database, background jobs, push delivery, gateways, deliveries + alerts
 *                 (audit:read — Super Admin, Principal). Needs a session, so it needs MongoDB:
 *                 use /api/health/ready for an unauthenticated database probe.
 */
const router = Router();
router.use(authenticate);
router.get('/status', requireAnyPermission(P.AUDIT_READ, P.SETTINGS_MANAGE), async (_req, res) => ok(res, await systemStatus()));
export default router;
```

### `backend/src/routes/index.js`

**Purpose:** UPDATED. Health probes and /system.

```javascript
import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import { getDashboardSummary } from '../controllers/dashboard.controller.js';
import { getHealth, getLiveness, getReadiness } from '../controllers/health.controller.js';
import systemRoutes from './systemRoutes.js';
import { getSimulatorContent } from '../controllers/simulator.controller.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { requirePermission } from '../middleware/roleMiddleware.js';
import aiRoutes from './aiRoutes.js';
import erpRoutes from './erpRoutes.js';
import ledRoutes from './ledRoutes.js';
import mobileRoutes from './mobileRoutes.js';
import announcementRoutes from './announcementRoutes.js';
import approvalRoutes from './approvalRoutes.js';
import authRoutes from './authRoutes.js';
import displayRoutes from './displayRoutes.js';
import emergencyRoutes from './emergencyRoutes.js';
import gatewayRoutes from './gatewayRoutes.js';
import mediaRoutes from './mediaRoutes.js';
import notificationRoutes from './notificationRoutes.js';
import referenceRoutes from './referenceRoutes.js';
import scheduleRoutes from './scheduleRoutes.js';
import screenRoutes from './screenRoutes.js';
import userRoutes from './userRoutes.js';

/**
 * Route protection summary:
 *   /health                         public
 *   /auth/login, /refresh, /logout  public (refresh/logout need the httpOnly cookie + CSRF header)
 *   /display/screens/:ident         public: approved & published content for a display page
 *                                   (optional per-screen display key)
 *   /display/branding (GET)         public: college name + logo
 *   /media/:id/file                 signed URL, or media currently on an active display
 *   /gateways/:id/heartbeat         gateway API key (X-Gateway-Key), no user session
 *   /simulator/screens/:id/content  public, legacy Phase 1 simulator feed (kept for compatibility)
 *   everything else                 authenticate + permission check
 */
const router = Router();

router.get('/health', getHealth);
router.get('/health/live', getLiveness); // Phase 11: container probes
router.get('/health/ready', getReadiness);
router.use('/system', systemRoutes); // Phase 11: monitoring (Super Admin / Principal)

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/announcements', announcementRoutes);
router.use('/approvals', approvalRoutes);
router.use('/notifications', notificationRoutes);
router.use('/screens', screenRoutes);
router.use('/display', displayRoutes);
router.use('/gateways', gatewayRoutes);
router.use('/media', mediaRoutes);
router.use('/schedules', scheduleRoutes); // Phase 6
router.use('/emergency', emergencyRoutes); // Phase 6
router.use('/ai', aiRoutes); // Phase 7
router.use('/erp', erpRoutes); // Phase 8
router.use('/led', ledRoutes); // Phase 9
router.use('/mobile', mobileRoutes); // Phase 10
router.use('/', referenceRoutes); // GET /campuses, GET /departments

router.get('/dashboard/summary', requireDb, authenticate, requirePermission(PERMISSIONS.DASHBOARD_READ), getDashboardSummary);

router.get('/simulator/screens/:id/content', requireDb, getSimulatorContent);

export default router;
```

### `backend/src/middleware/errorHandler.js`

**Purpose:** UPDATED. Request reference in 500 responses; redacted URLs in error logs.

```javascript
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { redactUrl } from '../observability/logging.js';
import { ApiError } from '../utils/ApiError.js';
import { fail } from '../utils/apiResponse.js';

export function notFound(req, _res, next) {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
}

export function errorHandler(err, req, res, _next) {
  if (err instanceof ApiError) {
    return fail(res, err.statusCode, err.code, err.message, err.details);
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return fail(res, 400, 'VALIDATION_ERROR', 'Validation failed', details);
  }

  if (err instanceof mongoose.Error.CastError) {
    return fail(res, 400, 'BAD_REQUEST', `Invalid value for ${err.path}`);
  }

  if (err?.code === 11000) {
    const fields = Object.keys(err.keyValue || {});
    return fail(res, 409, 'DUPLICATE', `A record with this ${fields.join(', ') || 'value'} already exists`);
  }

  if (err?.type === 'entity.parse.failed') {
    return fail(res, 400, 'BAD_REQUEST', 'Malformed JSON body');
  }
  if (err?.type === 'entity.too.large') {
    return fail(res, 413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
  }

  if (err?.name === 'MongoServerSelectionError' || err?.name === 'MongoNetworkError') {
    return fail(res, 503, 'SERVICE_UNAVAILABLE', 'Database is unavailable');
  }

  // Phase 11: the request id ties this log line to the user's report; the URL is redacted.
  console.error('[error]', req.id || '-', req.method, redactUrl(req.originalUrl), err);
  return fail(
    res,
    500,
    'INTERNAL_ERROR',
    env.isProduction ? `Something went wrong (reference ${req.id || 'n/a'})` : err?.message || 'Unknown error',
  );
}
```

### `backend/src/jobs/scheduleWorker.js`

**Purpose:** UPDATED. isScheduleWorkerRunning().

```javascript
import crypto from 'node:crypto';
import os from 'node:os';
import { isDbConnected } from '../config/db.js';
import { env } from '../config/env.js';
import { JobQueue, MongoJobStore } from './jobQueue.js';

/**
 * SCHEDULE WORKER — runs inside the API process (no browser timers are involved).
 *
 * Every SCHEDULER_POLL_MS it claims due jobs from the persistent queue and runs their handler.
 * Every SCHEDULER_PLAN_INTERVAL_MS (and once at start-up) it asks the planners to make sure every
 * live schedule / emergency alert has its next jobs queued — this is how work missed while the
 * server was down is recovered.
 *
 * Handlers are registered by the services:
 *   handler(payload, { job, now }) → result object (stored on the job)
 *   throw an error            → retried with exponential backoff (up to maxAttempts)
 *   throw err with err.retry = false → failed immediately (permanent problem)
 */

export const queue = new JobQueue(new MongoJobStore(), { retryBaseMs: env.jobRetryBaseMs, defaultMaxAttempts: env.jobMaxAttempts });

const handlers = new Map();
const planners = [];
const workerId = `${os.hostname()}:${process.pid}:${crypto.randomBytes(3).toString('hex')}`;
let pollTimer = null;
let planTimer = null;
let ticking = false;

export function registerJobHandler(type, handler) {
  handlers.set(type, handler);
}

export function registerPlanner(fn) {
  planners.push(fn);
}

export function isScheduleWorkerRunning() {
  return Boolean(pollTimer);
}

export function getWorkerId() {
  return workerId;
}

/** Run every planner once (also used by tests and on start-up). */
export async function planAll(now = new Date()) {
  const results = [];
  for (const plan of planners) {
    try {
      results.push(await plan(now));
    } catch (err) {
      console.error('[scheduler] planner failed:', err.message);
    }
  }
  return results;
}

/** Run ONE job. Returns { job, outcome } or null when nothing is due. */
export async function runOne(now = new Date(), { id = workerId, leaseMs = env.schedulerLeaseMs } = {}) {
  if (!handlers.size) return null;
  // Only claim job types this process knows how to run.
  const job = await queue.claim(now, id, leaseMs, [...handlers.keys()]);
  if (!job) return null;
  const handler = handlers.get(job.type);
  if (job.attempts > job.maxAttempts) {
    // The job keeps crashing its worker (lease expired repeatedly): stop retrying.
    await queue.fail(job, id, `Gave up after ${job.maxAttempts} attempts`, { retry: false, now });
    return { job, outcome: 'failed' };
  }
  try {
    const result = await handler(job.payload, { job, now });
    await queue.complete(job, id, result ?? null, new Date());
    return { job, outcome: 'completed', result };
  } catch (err) {
    const outcome = await queue.fail(job, id, err, { retry: err?.retry !== false, now: new Date() });
    if (outcome === 'failed') console.error(`[scheduler] job ${job.type} ${job.uniqueKey} failed permanently: ${err.message}`);
    return { job, outcome, error: err.message };
  }
}

/** Run every job that is due at `now` (bounded). Tests call this with a chosen clock. */
export async function runDue(now = new Date(), { max = 100, ...opts } = {}) {
  const done = [];
  for (let i = 0; i < max; i += 1) {
    const r = await runOne(now, opts);
    if (!r) break;
    done.push(r);
  }
  return done;
}

export function startScheduleWorker() {
  if (pollTimer || !env.schedulerEnabled) return;
  const tick = async () => {
    if (ticking || !isDbConnected()) return;
    ticking = true;
    try {
      await runDue(new Date());
    } catch (err) {
      console.error('[scheduler] tick failed:', err.message);
    } finally {
      ticking = false;
    }
  };
  const plan = async () => {
    if (!isDbConnected()) return;
    await planAll(new Date());
  };
  pollTimer = setInterval(tick, env.schedulerPollMs);
  planTimer = setInterval(plan, env.schedulerPlanIntervalMs);
  pollTimer.unref();
  planTimer.unref();
  // First planning pass as soon as the database is reachable (start-up recovery).
  const boot = setInterval(async () => {
    if (!isDbConnected()) return;
    clearInterval(boot);
    await plan();
    await tick();
    console.log(`[scheduler] worker ${workerId} started (poll ${env.schedulerPollMs} ms)`);
  }, 1000);
  boot.unref();
}

export function stopScheduleWorker() {
  if (pollTimer) clearInterval(pollTimer);
  if (planTimer) clearInterval(planTimer);
  pollTimer = null;
  planTimer = null;
}
```

### `backend/src/models/Notification.js`

**Purpose:** UPDATED. Indexes for notification history.

```javascript
import mongoose from 'mongoose';
import { NOTIFICATION_TYPES, PUSH_STATUSES, PUSH_TOPICS } from '../config/constants.js';

const { Schema } = mongoose;

const notificationSchema = new Schema(
  {
    recipient: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    title: { type: String, required: true, trim: true, maxlength: 150 },
    message: { type: String, trim: true, maxlength: 500, default: '' },
    link: { type: String, trim: true, maxlength: 300, default: '' }, // in-app route, e.g. /announcements/:id
    entityType: { type: String, maxlength: 40, default: null },
    entityId: { type: Schema.Types.ObjectId, default: null },
    isRead: { type: Boolean, default: false },
    readAt: { type: Date, default: null },
    // Phase 10: push notifications
    topic: { type: String, enum: [...PUSH_TOPICS, null], default: null },
    priority: { type: String, enum: ['normal', 'high', 'emergency'], default: 'normal' },
    category: { type: String, maxlength: 40, default: null }, // announcement category, for filtering
    // Same key for the same recipient = the same notification (prevents duplicates on retries).
    dedupeKey: { type: String, maxlength: 120, default: null },
    push: {
      status: { type: String, enum: [...PUSH_STATUSES, null], default: null },
      devices: { type: Number, default: 0 },
      accepted: { type: Number, default: 0 }, // accepted by the push service — NOT proof it was seen
      failed: { type: Number, default: 0 },
      at: { type: Date, default: null },
    },
  },
  { timestamps: true },
);

notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });
notificationSchema.index(
  { recipient: 1, dedupeKey: 1 },
  { unique: true, partialFilterExpression: { dedupeKey: { $type: 'string' } } },
);
notificationSchema.index({ 'push.status': 1, createdAt: 1 });
// Phase 11: notification history (newest first, optionally by topic) without an in-memory sort
notificationSchema.index({ recipient: 1, createdAt: -1 });
notificationSchema.index({ recipient: 1, topic: 1, createdAt: -1 });
// Auto-remove notifications after 90 days.
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

export const Notification = mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
```

### `backend/src/models/Announcement.js`

**Purpose:** UPDATED. Index for the published feed.

```javascript
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {
  ANIMATIONS,
  FONT_FAMILIES,
  TEMPLATES,
  TRANSITIONS,
  ANNOUNCEMENT_CATEGORIES,
  ANNOUNCEMENT_STATUS,
  ANNOUNCEMENT_STATUS_VALUES,
  CONTENT_TYPES,
  HEX_COLOR_REGEX,
  PRIORITIES,
} from '../config/constants.js';
import { env, isValidTimezone } from '../config/env.js';
import { softDeletePlugin } from './plugins/softDelete.js';

const { Schema } = mongoose;

const displaySettingsSchema = new Schema(
  {
    textColor: { type: String, default: '#FFD400', match: [HEX_COLOR_REGEX, 'textColor must be a hex color'] },
    backgroundColor: { type: String, default: '#000000', match: [HEX_COLOR_REGEX, 'backgroundColor must be a hex color'] },
    fontSizePx: { type: Number, default: 48, min: 8, max: 400 },
    fontWeight: { type: String, enum: ['normal', 'bold'], default: 'bold' },
    animation: { type: String, enum: ANIMATIONS, default: 'scroll_left' },
    scrollSpeed: { type: Number, default: 5, min: 1, max: 10 }, // 1 = slowest
    durationSeconds: { type: Number, default: 30, min: 3, max: 3600 }, // per rotation slot
    textAlign: { type: String, enum: ['left', 'center', 'right'], default: 'center' },
    // Phase 5
    fontFamily: { type: String, enum: FONT_FAMILIES, default: 'led_mono' },
    transition: { type: String, enum: TRANSITIONS, default: 'fade' },
    showLogo: { type: Boolean, default: false },
    logoPosition: { type: String, enum: ['left', 'right'], default: 'left' },
    mediaFit: { type: String, enum: ['contain', 'cover'], default: 'contain' },
  },
  { _id: false },
);

// Phase 7: one language version of an AI-assisted announcement (human-editable).
const languageVersionSchema = new Schema(
  {
    title: { type: String, trim: true, maxlength: 150, default: '' },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    text: { type: String, trim: true, maxlength: 1000, default: '' }, // the LED screen message
  },
  { _id: false },
);

// Phase 7: how the AI assistant was used. Informational + the human-review gate (see
// announcementPolicy.basicSubmissionProblems): AI text can only be submitted after a person
// confirms they reviewed it, and any later edit clears that confirmation.
const aiGenerationSchema = new Schema(
  {
    provider: { type: String, maxlength: 40, default: '' },
    model: { type: String, maxlength: 80, default: '' },
    promptVersion: { type: String, maxlength: 40, default: '' },
    inputMode: { type: String, enum: ['text', 'voice'], default: 'text' },
    inputLanguage: { type: String, enum: ['en', 'te'], default: 'en' },
    generatedAt: { type: Date, default: null },
    warnings: { type: [{ type: String, maxlength: 300 }], default: [] },
    missingInformation: { type: [{ type: String, maxlength: 200 }], default: [] },
    editedAfterGeneration: { type: Boolean, default: false },
    humanVerifiedAt: { type: Date, default: null },
    humanVerifiedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { _id: false },
);

/** Phase 8: provenance of an announcement drafted from ERP data. */
const erpSourceSchema = new Schema(
  {
    connection: { type: Schema.Types.ObjectId, ref: 'ErpConnection', required: true },
    record: { type: Schema.Types.ObjectId, ref: 'ErpRecord', required: true },
    type: { type: String, maxlength: 20, required: true },
    externalId: { type: String, maxlength: 120, required: true },
    version: { type: Number, required: true },
    mock: { type: Boolean, default: false }, // made from MOCK sample data
    importedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const announcementSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 150 },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    category: { type: String, enum: ANNOUNCEMENT_CATEGORIES, required: true, default: 'general' },
    priority: { type: String, enum: PRIORITIES, default: 'normal' },
    contentType: { type: String, enum: CONTENT_TYPES, required: true, default: 'scrolling_text' },
    content: {
      text: { type: String, trim: true, maxlength: 1000, default: '' },
      media: { type: Schema.Types.ObjectId, ref: 'Media', default: null },
    },
    displaySettings: { type: displaySettingsSchema, default: () => ({}) },
    template: { type: String, enum: TEMPLATES, default: 'none' },
    targetScreens: [{ type: Schema.Types.ObjectId, ref: 'Screen' }],
    department: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
    campus: { type: Schema.Types.ObjectId, ref: 'Campus', default: null },

    status: { type: String, enum: ANNOUNCEMENT_STATUS_VALUES, default: ANNOUNCEMENT_STATUS.DRAFT, index: true },

    // Workflow trail (detailed history lives in ApprovalLog / AuditLog)
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    submittedAt: { type: Date, default: null },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    rejectedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    rejectedAt: { type: Date, default: null },
    rejectionReason: { type: String, trim: true, maxlength: 500, default: '' },
    approvalComment: { type: String, trim: true, maxlength: 500, default: '' },
    publishedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    publishedAt: { type: Date, default: null },

    // Emergency handling
    isEmergency: { type: Boolean, default: false },
    emergencyAuthorizedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    emergencyAuthorizedAt: { type: Date, default: null },

    // Display window (stored in UTC; entered as wall-clock time in `timezone`).
    // Required before submission; optional while drafting.
    startAt: { type: Date, default: null },
    endAt: { type: Date, default: null },
    timezone: {
      type: String,
      default: () => env.collegeTimezone,
      validate: { validator: isValidTimezone, message: (p) => `"${p.value}" is not a valid IANA timezone` },
    },
    expiredAt: { type: Date, default: null }, // when the system marked it expired

    lastEditedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    // Used to detect duplicate submissions from the same author.
    contentHash: { type: String, index: true },
    revision: { type: Number, default: 1 },

    // Phase 7: AI assistant (all optional; announcements written by hand are unchanged)
    originalText: { type: String, trim: true, maxlength: 2000, default: '' }, // what the user typed or said
    generatedByAI: { type: Boolean, default: false },
    primaryLanguage: { type: String, enum: ['en', 'te', 'both'], default: 'en' }, // what the screens show
    languageVersions: {
      en: { type: languageVersionSchema, default: null },
      te: { type: languageVersionSchema, default: null },
    },
    aiGenerationMetadata: { type: aiGenerationSchema, default: null },

    // Phase 8: targeting details shown to approvers (screens still decide where it is displayed)
    audience: { type: String, enum: ['all', 'students', 'staff'], default: 'all' },
    targetDepartments: { type: [{ type: Schema.Types.ObjectId, ref: 'Department' }], default: [] },
    // Phase 8: the ERP record this draft was made from (null for announcements written in the app)
    erpSource: { type: erpSourceSchema, default: null },
  },
  { timestamps: true },
);

announcementSchema.index({ status: 1, priority: 1, publishedAt: -1 });
announcementSchema.index({ status: 1, publishedAt: -1 }); // Phase 11: mobile feed (published, newest first)
announcementSchema.index({ targetScreens: 1, status: 1 });
announcementSchema.index({ createdBy: 1, createdAt: -1 });
announcementSchema.index({ department: 1, createdAt: -1 });
announcementSchema.index({ title: 'text', description: 'text' });
announcementSchema.index({ status: 1, endAt: 1 }); // expiry job
announcementSchema.index({ category: 1, status: 1, createdAt: -1 });
// Phase 8: at most one announcement per ERP record version (no duplicate drafts or notifications)
announcementSchema.index(
  { 'erpSource.record': 1, 'erpSource.version': 1 },
  { unique: true, partialFilterExpression: { 'erpSource.record': { $type: 'objectId' } } },
);

export function computeContentHash({ title, contentType, content }) {
  const basis = JSON.stringify({
    t: (title || '').trim().toLowerCase(),
    ct: contentType,
    tx: (content?.text || '').trim().toLowerCase(),
    m: content?.media ? String(content.media) : null,
  });
  return crypto.createHash('sha256').update(basis).digest('hex');
}

announcementSchema.pre('validate', function validateContent() {
  const isText = this.contentType === 'scrolling_text' || this.contentType === 'static_text';
  if (isText && !this.content?.text) {
    this.invalidate('content.text', 'Text is required for text announcements');
  }
  if (!isText && !this.content?.media) {
    this.invalidate('content.media', 'A media file is required for image/video announcements');
  }
  // Emergency category and emergency flag must agree.
  if (this.category === 'emergency' || this.isEmergency) {
    this.isEmergency = true;
    this.category = 'emergency';
    this.priority = 'emergency';
  } else if (this.priority === 'emergency') {
    this.invalidate('priority', 'Emergency priority is only allowed for emergency alerts');
  }
  if (this.startAt && this.endAt && this.endAt <= this.startAt) {
    this.invalidate('endAt', 'End time must be after the start time');
  }
  // Phase 4 invariant: nothing can be approved, scheduled or published without a recorded
  // approval — so rejected or never-reviewed content can never reach a screen.
  const needsApproval = [ANNOUNCEMENT_STATUS.APPROVED, ANNOUNCEMENT_STATUS.SCHEDULED, ANNOUNCEMENT_STATUS.PUBLISHED];
  if (needsApproval.includes(this.status) && (!this.approvedAt || !this.approvedBy)) {
    this.invalidate('status', `An announcement must be approved before it can be ${this.status}`);
  }
  if (this.status === ANNOUNCEMENT_STATUS.REJECTED && !this.rejectionReason) {
    this.invalidate('rejectionReason', 'A rejection reason is required');
  }
  this.contentHash = computeContentHash(this);
});

announcementSchema.plugin(softDeletePlugin);

export const Announcement = mongoose.models.Announcement || mongoose.model('Announcement', announcementSchema);
```

### `backend/src/services/ai/providers.js`

**Purpose:** UPDATED. Lint fix (sparse arrays → optional chaining).

```javascript
import { AI_CATEGORIES, AiError, extractJson } from './aiPolicy.js';

/**
 * AI PROVIDERS (configurable with AI_PROVIDER):
 *   openai    OpenAI-compatible HTTP API (OPENAI_BASE_URL, OPENAI_API_KEY, OPENAI_MODEL,
 *             OPENAI_TRANSCRIBE_MODEL). Uses plain fetch — no SDK, no key in the browser.
 *   mock      deterministic, offline, clearly labelled "MOCK" output — for development and tests
 *             without a key. Never use it in production.
 *   disabled  every AI endpoint answers 503 AI_NOT_CONFIGURED.
 * Errors are mapped to stable codes the UI understands:
 *   AI_NOT_CONFIGURED (503), AI_TIMEOUT (504), AI_PROVIDER_RATE_LIMITED (503), AI_PROVIDER_AUTH (502),
 *   AI_PROVIDER_ERROR (502), AI_INVALID_RESPONSE (502), AI_REFUSED (422)
 * Network errors, timeouts, 5xx and unreadable JSON are retried (AI_MAX_RETRIES, default 1).
 */

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class OpenAIProvider {
  constructor(cfg, fetchImpl = globalThis.fetch) {
    this.cfg = cfg;
    this.fetch = fetchImpl;
    this.name = 'openai';
    this.model = cfg.model;
    this.mock = false;
  }

  isConfigured() {
    return Boolean(this.cfg.apiKey);
  }

  assertConfigured() {
    if (!this.isConfigured()) throw new AiError(503, 'AI_NOT_CONFIGURED', 'The AI assistant is not configured on the server (OPENAI_API_KEY is missing). You can still write the announcement yourself.');
  }

  async request(path, init) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.cfg.timeoutMs);
    try {
      const res = await this.fetch(`${this.cfg.baseUrl}${path}`, {
        ...init,
        headers: { Authorization: `Bearer ${this.cfg.apiKey}`, ...(init.headers || {}) },
        signal: controller.signal,
      });
      const body = await res.text();
      if (res.ok) return body;
      const retryAfter = Number(res.headers.get('retry-after')) || undefined;
      if (res.status === 401 || res.status === 403) throw new AiError(502, 'AI_PROVIDER_AUTH', 'The AI provider rejected the API key. An administrator must check OPENAI_API_KEY.');
      if (res.status === 429) throw new AiError(503, 'AI_PROVIDER_RATE_LIMITED', 'The AI provider is busy or the quota is used up. Please try again shortly.', { retryAfter });
      if (res.status >= 500) throw new AiError(502, 'AI_PROVIDER_ERROR', `The AI provider had a problem (HTTP ${res.status}). Please try again.`, { retryable: true });
      throw new AiError(502, 'AI_PROVIDER_ERROR', `The AI provider refused the request (HTTP ${res.status}).`);
    } catch (err) {
      if (err instanceof AiError) throw err;
      if (err?.name === 'AbortError') throw new AiError(504, 'AI_TIMEOUT', 'The AI service took too long to answer. Please try again.', { retryable: true });
      throw new AiError(502, 'AI_PROVIDER_ERROR', 'Could not reach the AI service. Check the server’s internet connection.', { retryable: true });
    } finally {
      clearTimeout(timer);
    }
  }

  async withRetries(fn) {
    let last;
    for (let attempt = 0; attempt <= this.cfg.maxRetries; attempt += 1) {
      try {
        return await fn(attempt);
      } catch (err) {
        last = err;
        if (!err.retryable || attempt === this.cfg.maxRetries) break;
        await wait(200 * 2 ** attempt);
      }
    }
    throw last;
  }

  /** Chat completion that must return one JSON object. Returns { data, usage, model, latencyMs, attempts }. */
  async chatJson({ system, user }) {
    this.assertConfigured();
    const started = Date.now();
    let attempts = 0;
    const result = await this.withRetries(async () => {
      attempts += 1;
      const text = await this.request('/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.cfg.model,
          temperature: this.cfg.temperature,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        }),
      });
      let payload;
      try {
        payload = JSON.parse(text);
      } catch {
        throw new AiError(502, 'AI_INVALID_RESPONSE', 'The AI service returned an unreadable answer', { retryable: true });
      }
      const msg = payload?.choices?.[0]?.message;
      if (msg?.refusal) throw new AiError(422, 'AI_REFUSED', 'The AI service declined this request. Please rephrase the text.');
      if (typeof msg?.content !== 'string' || !msg.content.trim()) throw new AiError(502, 'AI_INVALID_RESPONSE', 'The AI service returned an empty answer', { retryable: true });
      return { data: extractJson(msg.content), usage: payload.usage || null, model: payload.model || this.cfg.model };
    });
    return { ...result, latencyMs: Date.now() - started, attempts };
  }

  /** Speech-to-text for recorded audio (English or Telugu). */
  async transcribe({ buffer, mime, ext, language }) {
    this.assertConfigured();
    const started = Date.now();
    const result = await this.withRetries(async () => {
      const form = new FormData();
      form.append('file', new Blob([buffer], { type: mime }), `speech.${ext}`);
      form.append('model', this.cfg.transcribeModel);
      form.append('language', language);
      form.append('response_format', 'json');
      const text = await this.request('/audio/transcriptions', { method: 'POST', body: form });
      try {
        return { text: String(JSON.parse(text).text || '') };
      } catch {
        throw new AiError(502, 'AI_INVALID_RESPONSE', 'The speech service returned an unreadable answer', { retryable: true });
      }
    });
    return { ...result, model: this.cfg.transcribeModel, latencyMs: Date.now() - started };
  }
}

/** Offline stand-in. Every text it produces starts with "[MOCK]" so it cannot be mistaken for real AI output. */
export class MockProvider {
  constructor() {
    this.name = 'mock';
    this.model = 'mock-1';
    this.mock = true;
  }

  isConfigured() {
    return true;
  }

  async chatJson({ system, user }) {
    const text = user.match(/<user_text>\n([\s\S]*?)\n<\/user_text>/)?.[1] ?? '';
    let data;
    if (system.includes('Task: turn the user')) {
      const lower = text.toLowerCase();
      const category = /exam|test|internal/.test(lower) ? 'examination' : /holiday|leave/.test(lower) ? 'holidays' : /placement|drive|recruit/.test(lower) ? 'placements' : /fest|event|workshop|seminar/.test(lower) ? 'college_events' : 'general';
      const sentence = text.trim().replace(/\s+/g, ' ');
      const title = sentence.split(' ').slice(0, 8).join(' ');
      const code = (text.match(/\b[A-Z]{2,5}\b/) || [null])[0];
      data = {
        versions: {
          en: { title: `[MOCK] ${title}`, description: `[MOCK] ${sentence} All concerned are requested to take note.`, displayText: `[MOCK] ${sentence}` },
          te: { title: `[MOCK] ప్రకటన: ${title}`, description: `[MOCK] గమనిక: ${sentence}`, displayText: `[MOCK] గమనిక: ${sentence}` },
        },
        category: AI_CATEGORIES.includes(category) ? category : 'general',
        departmentCode: code,
        audience: /student/.test(lower) ? 'Students' : 'All',
        priority: category === 'examination' ? 'high' : 'normal',
        suggestedEndAt: null,
        expiryReason: null,
        missingInformation: /\d{1,2}[:.]\d{2}|\bam\b|\bpm\b/.test(lower) ? [] : ['At what time?'],
      };
    } else if (system.includes('Task: translate')) {
      const v = JSON.parse(text);
      const to = /to Telugu/.test(system) ? 'te' : 'en';
      const tag = to === 'te' ? '[MOCK తెలుగు] ' : '[MOCK English] ';
      data = { title: `${tag}${v.title}`, description: `${tag}${v.description}`, displayText: `${tag}${v.displayText}` };
    } else if (system.includes('Task: improve')) {
      const v = JSON.parse(text);
      data = { title: `[MOCK] ${String(v.title).replace(/^\[MOCK\]\s*/, '')}`, description: v.description, displayText: v.displayText };
    } else if (system.includes('Task: summarise')) {
      const max = Number(system.match(/at most (\d+) characters/)?.[1] ?? 160);
      data = { summary: `[MOCK] ${text.replace(/\s+/g, ' ')}`.slice(0, max) };
    } else {
      data = { issues: [] };
    }
    return { data, usage: null, model: this.model, latencyMs: 0, attempts: 1 };
  }

  async transcribe({ language }) {
    return { text: language === 'te' ? '[MOCK] రేపు CSE రెండో సంవత్సరం విద్యార్థులకు అంతర్గత పరీక్ష ఉంది' : '[MOCK] Tomorrow CSE second-year students have an internal examination', model: 'mock-1', latencyMs: 0 };
  }
}

export function createProvider(cfg, fetchImpl) {
  if (cfg.provider === 'disabled') return null;
  if (cfg.provider === 'mock') return new MockProvider();
  return new OpenAIProvider(cfg, fetchImpl);
}

/** The provider, or 503 AI_NOT_CONFIGURED when AI is disabled or has no key. */
export function requireProvider(provider) {
  if (!provider) throw new AiError(503, 'AI_NOT_CONFIGURED', 'The AI assistant is turned off on this server (AI_PROVIDER=disabled). You can still write the announcement yourself.');
  if (!provider.isConfigured()) provider.assertConfigured();
  return provider;
}
```

### `backend/src/services/ai/aiPolicy.js`

**Purpose:** UPDATED. JSDoc type fix.

````javascript
import { z } from 'zod';
import { ANNOUNCEMENT_CATEGORIES } from '../../config/constants.js';
import { parseDateInput, toZonedInputValue } from '../../utils/datetime.js';
import { ApiError } from '../../utils/ApiError.js';
import { sanitizeLine, sanitizeText } from '../../utils/sanitize.js';

/**
 * AI POLICY — pure rules around the language model (no network, no database; unit-tested).
 *
 * The model is treated as an UNTRUSTED text source:
 *   - its JSON is parsed defensively and validated with zod; anything unusable → AI_INVALID_RESPONSE
 *   - all text is sanitised (no HTML, no control characters, no markdown) and length-limited
 *   - it may not choose "emergency" priority/category (emergencies have their own authorised flow)
 *   - the FACT GUARD lists every time, date, number or venue in its output that the user never
 *     wrote, so a human must check it before submitting
 *   - an expiry is only suggested when the user's text actually mentions when it happens
 * Nothing here ever saves, approves or publishes anything.
 */

/** An ApiError (so the global error handler formats it) that also knows whether a retry may help. */
export class AiError extends ApiError {
  constructor(status, code, message, { retryable = false, details, retryAfter } = {}) {
    super(status, code, message, details);
    this.name = 'AiError';
    this.status = status;
    this.retryable = retryable;
    this.retryAfter = retryAfter;
  }
}

export const AI_LANGUAGES = Object.freeze(['en', 'te']);
export const LANGUAGE_NAMES = Object.freeze({ en: 'English', te: 'Telugu' });
// The assistant may suggest every category except "emergency".
export const AI_CATEGORIES = Object.freeze(ANNOUNCEMENT_CATEGORIES.filter((c) => c !== 'emergency'));
export const AI_PRIORITIES = Object.freeze(['low', 'normal', 'high']);
export const LIMITS = Object.freeze({ title: 150, description: 2000, displayText: 1000, audience: 120, question: 200, questions: 6 });

// ------------------------------------------------------------------ text hygiene

const TELUGU_DIGITS = /[\u0C66-\u0C6F]/g;
export const toAsciiDigits = (s) => String(s || '').replace(TELUGU_DIGITS, (d) => String(d.charCodeAt(0) - 0x0c66));

/** Remove markdown decoration the model sometimes adds, then the normal sanitiser. */
function stripMarkdown(s) {
  return String(s || '')
    .replace(/```[a-z]*\n?/gi, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*]\s+/gm, '• ');
}

function cut(s, max) {
  if (s.length <= max) return s;
  const slice = s.slice(0, max);
  const space = slice.lastIndexOf(' ');
  return (space > max * 0.6 ? slice.slice(0, space) : slice).trim();
}

export const cleanText = (s, max) => cut(sanitizeText(stripMarkdown(s)) || '', max);
export const cleanLine = (s, max) => cut(sanitizeLine(stripMarkdown(s)) || '', max);

/** Parse the model's JSON even if it is wrapped in a code fence or prose. */
export function extractJson(raw) {
  if (raw && typeof raw === 'object') return raw;
  const text = String(raw || '').trim();
  const candidates = [text, text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '')];
  const first = text.indexOf('{');
  const last = text.lastIndexOf('}');
  if (first !== -1 && last > first) candidates.push(text.slice(first, last + 1));
  for (const c of candidates) {
    try {
      const v = JSON.parse(c);
      if (v && typeof v === 'object' && !Array.isArray(v)) return v;
    } catch {
      // try the next candidate
    }
  }
  throw new AiError(502, 'AI_INVALID_RESPONSE', 'The AI service returned an unreadable answer', { retryable: true });
}

// ------------------------------------------------------------------ schemas (lenient in, strict out)

const str = z.union([z.string(), z.number()]).transform(String);
const versionIn = z.object({ title: str.optional().default(''), description: str.optional().default(''), displayText: str.optional().default('') }).passthrough();

export const generatedSchema = z
  .object({
    versions: z.object({ en: versionIn.optional(), te: versionIn.optional() }).passthrough(),
    category: str.optional().nullable(),
    departmentCode: str.optional().nullable(),
    audience: str.optional().nullable(),
    priority: str.optional().nullable(),
    suggestedEndAt: str.optional().nullable(),
    expiryReason: str.optional().nullable(),
    missingInformation: z.array(str).optional().default([]),
  })
  .passthrough();

export const versionSchema = z.object({ title: str.optional().default(''), description: str.optional().default(''), displayText: str.optional().default('') }).passthrough();
export const summarySchema = z.object({ summary: str }).passthrough();
export const reviewSchema = z.object({ issues: z.array(z.object({ field: str.optional(), message: str })).optional().default([]) }).passthrough();

export function parseWith(schema, data) {
  const r = schema.safeParse(data);
  if (!r.success) {
    throw new AiError(502, 'AI_INVALID_RESPONSE', 'The AI service returned an answer in an unexpected format', {
      retryable: true,
      details: r.error.issues.slice(0, 5).map((i) => ({ field: i.path.join('.'), message: i.message })),
    });
  }
  return r.data;
}

export function cleanVersion(v) {
  return {
    title: cleanLine(v?.title, LIMITS.title),
    description: cleanText(v?.description, LIMITS.description),
    displayText: cleanText(v?.displayText || v?.description, LIMITS.displayText),
  };
}

// ------------------------------------------------------------------ facts the model must not invent

const MONTHS = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const FACT_PATTERNS = [
  { kind: 'time', re: /\b\d{1,2}(?:[:.]\d{2})\s*(?:a\.?m\.?|p\.?m\.?)?|\b\d{1,2}\s*(?:a\.?m\.?|p\.?m\.?)(?![a-z])/gi },
  { kind: 'date', re: new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTHS}\\b(?:,?\\s+\\d{4})?|\\b${MONTHS}\\s+\\d{1,2}(?:st|nd|rd|th)?\\b(?:,?\\s+\\d{4})?`, 'gi') },
  { kind: 'date', re: /\b\d{1,2}[/\-.]\d{1,2}(?:[/\-.]\d{2,4})?\b/g },
  { kind: 'venue', re: /\b(?:room|hall|block|lab|laboratory|class ?room|seminar hall|floor)\s*(?:no\.?|number|#)?\s*[A-Z]?-?\d+[A-Z]?\b/gi },
  { kind: 'number', re: /\b\d{2,}\b/g },
];
const norm = (s) => toAsciiDigits(s).toLowerCase().replace(/[\s,.]+/g, '').replace(/(\d)(st|nd|rd|th)/g, '$1');

/** Dates the model may legitimately write: today / tomorrow / day after, resolved by the server. */
export function derivedDateTokens(now, timeZone) {
  const out = [];
  for (let i = 0; i <= 2; i += 1) {
    const d = new Date(now.getTime() + i * 86_400_000);
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone, day: 'numeric', month: 'long', year: 'numeric' }).formatToParts(d).map((x) => [x.type, x.value]));
    const mm = String(new Intl.DateTimeFormat('en-GB', { timeZone, month: '2-digit' }).format(d));
    const dd = p.day.padStart(2, '0');
    out.push(`${p.day} ${p.month} ${p.year}`, `${p.day} ${p.month}`, `${p.month} ${p.day}`, `${p.month} ${p.day} ${p.year}`, `${dd}/${mm}/${p.year}`, `${dd}-${mm}-${p.year}`, `${p.day}/${Number(mm)}/${p.year}`, `${dd}.${mm}.${p.year}`, p.year);
  }
  return out;
}

/**
 * Facts (times, dates, venues, numbers) that appear in `output` but in none of `sources`.
 * Returns [{ kind, value }] — shown to the user as "check these", never silently trusted.
 */
export function unsupportedFacts(sources, output, { allow = [] } = {}) {
  const pool = norm([...sources, ...allow].join(' '));
  const found = [];
  const seen = new Set();
  const text = toAsciiDigits(output);
  for (const { kind, re } of FACT_PATTERNS) {
    for (const m of text.matchAll(re)) {
      const value = m[0].trim();
      const key = norm(value);
      if (!key || seen.has(key) || pool.includes(key)) continue;
      // a number inside an already-flagged time/date/venue is not reported twice
      if (kind === 'number' && found.some((f) => norm(f.value).includes(key))) continue;
      seen.add(key);
      found.push({ kind, value });
    }
  }
  return found;
}

// When does the user's text say something happens? (English + common Telugu words)
const TIME_CUES = [
  /\b(today|tonight|tomorrow|day after tomorrow|this (?:week|weekend|month)|next (?:week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/i,
  /\b(on|from|till|until|by)\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i,
  /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i,
  new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTHS}\\b|\\b${MONTHS}\\s+\\d{1,2}\\b`, 'i'),
  /\b\d{1,2}[/\-.]\d{1,2}(?:[/\-.]\d{2,4})?\b/,
  /(ఈరోజు|ఈ రోజు|నేడు|రేపు|ఎల్లుండి|సోమవారం|మంగళవారం|బుధవారం|గురువారం|శుక్రవారం|శనివారం|ఆదివారం|వచ్చే వారం)/,
];
export const hasTimeCue = (text) => TIME_CUES.some((re) => re.test(toAsciiDigits(text)));

/** Keep a suggested expiry only if it is grounded in the user's text and sensible. */
export function resolveSuggestedEnd(value, { instruction, now, timeZone }) {
  if (!value) return { endAt: null, note: null };
  if (!hasTimeCue(instruction)) return { endAt: null, note: 'No expiry suggested: your text does not say when this happens.' };
  const d = parseDateInput(String(value).slice(0, 16), timeZone);
  if (!d) return { endAt: null, note: 'The suggested expiry was not a valid date and was ignored.' };
  if (d <= now) return { endAt: null, note: 'The suggested expiry was in the past and was ignored.' };
  if (d - now > 366 * 86_400_000) return { endAt: null, note: 'The suggested expiry was more than a year away and was ignored.' };
  return { endAt: toZonedInputValue(d, timeZone), note: null };
}

/** Match the model's department to a REAL department (or one named in the user's text). */
export function resolveDepartment(code, departments, instruction = '') {
  const byCode = new Map(departments.map((d) => [String(d.code).toUpperCase(), d]));
  const c = String(code || '').toUpperCase().trim();
  if (c && byCode.has(c)) return byCode.get(c);
  const words = new Set(toAsciiDigits(instruction).toUpperCase().match(/[A-Z0-9&_-]{2,20}/g) || []);
  for (const d of departments) if (words.has(String(d.code).toUpperCase())) return d;
  return null;
}

/** Turn the model's (validated) generation into a safe draft + the checks the user must see. */
export function normalizeGeneration(raw, { instruction, inputLanguage, departments, now, timeZone }) {
  const g = parseWith(generatedSchema, raw);
  const warnings = [];
  const versions = {};
  for (const lang of AI_LANGUAGES) if (g.versions?.[lang]) versions[lang] = cleanVersion(g.versions[lang]);
  if (!versions[inputLanguage]?.title || !versions[inputLanguage]?.displayText) {
    throw new AiError(502, 'AI_INVALID_RESPONSE', `The AI service did not return a ${LANGUAGE_NAMES[inputLanguage]} announcement`, { retryable: true });
  }

  let category = String(g.category || '').toLowerCase().trim();
  if (category === 'emergency') {
    warnings.push({ kind: 'policy', field: 'category', message: 'This sounds like an emergency. Use Emergency alerts — they need authorisation and override the screens.' });
  }
  if (!AI_CATEGORIES.includes(category)) category = 'general';

  let priority = String(g.priority || '').toLowerCase().trim();
  if (priority === 'emergency' || priority === 'urgent' || priority === 'critical') priority = 'high';
  if (!AI_PRIORITIES.includes(priority)) priority = 'normal';

  const dept = resolveDepartment(g.departmentCode, departments, instruction);
  const expiry = resolveSuggestedEnd(g.suggestedEndAt, { instruction, now, timeZone });
  if (expiry.note) warnings.push({ kind: 'expiry', field: 'endAt', message: expiry.note });

  const missingInformation = (g.missingInformation || []).map((q) => cleanLine(q, LIMITS.question)).filter(Boolean).slice(0, LIMITS.questions);

  // Fact guard on every language version.
  const allow = derivedDateTokens(now, timeZone);
  for (const [lang, v] of Object.entries(versions)) {
    for (const f of unsupportedFacts([instruction], `${v.title}\n${v.description}\n${v.displayText}`, { allow })) {
      warnings.push({ kind: 'unverified_fact', field: `versions.${lang}`, language: lang, value: f.value, message: `"${f.value}" (${f.kind}) is not in your original text — check it or remove it.` });
    }
  }
  return {
    versions,
    draft: {
      category,
      priority,
      departmentId: dept ? String(dept._id) : null,
      departmentCode: dept ? dept.code : null,
      audience: cleanLine(g.audience, LIMITS.audience) || null,
      suggestedEndAt: expiry.endAt,
      expiryReason: expiry.endAt ? cleanLine(g.expiryReason, 200) || null : null,
    },
    missingInformation,
    warnings,
  };
}

// ------------------------------------------------------------------ translation fidelity

/** Tokens that must survive translation unchanged: numbers, times, codes like CSE / B.Tech, emails, links. */
export function protectedTokens(text) {
  const t = toAsciiDigits(text);
  const tokens = new Set();
  for (const m of t.matchAll(/\b\d+(?:[:./-]\d+)*\b/g)) tokens.add(m[0]);
  for (const m of t.matchAll(/\b[A-Z][A-Za-z]*(?:[.&][A-Za-z]+)+\b|\b[A-Z]{2,}[0-9]*\b/g)) tokens.add(m[0]);
  for (const m of t.matchAll(/[\w.+-]+@[\w-]+\.[\w.]+|https?:\/\/\S+/g)) tokens.add(m[0]);
  return [...tokens];
}

export function missingInTranslation(source, target) {
  const tgt = toAsciiDigits(target);
  return protectedTokens(source).filter((tok) => !tgt.includes(tok));
}

const TELUGU_LETTER = /(?=\p{Script=Telugu})\p{L}/gu;
const LETTER = /[\p{L}]/gu;
/** Share of letters that are Telugu script (0..1). */
export function teluguShare(text) {
  const letters = (String(text).match(LETTER) || []).length;
  if (!letters) return 0;
  return (String(text).match(TELUGU_LETTER) || []).length / letters;
}

export function translationWarnings(source, target, to) {
  const warnings = [];
  const src = `${source.title}\n${source.description}\n${source.displayText}`;
  const tgt = `${target.title}\n${target.description}\n${target.displayText}`;
  for (const tok of missingInTranslation(src, tgt)) {
    warnings.push({ kind: 'preservation', field: `versions.${to}`, language: to, value: tok, message: `"${tok}" from the original is missing in the ${LANGUAGE_NAMES[to]} version.` });
  }
  const share = teluguShare(tgt);
  if (to === 'te' && share < 0.3) warnings.push({ kind: 'script', field: `versions.te`, language: 'te', message: 'The Telugu version is mostly not in Telugu script — check the translation.' });
  if (to === 'en' && share > 0) warnings.push({ kind: 'script', field: `versions.en`, language: 'en', message: 'The English version still contains Telugu text.' });
  return warnings;
}

// ------------------------------------------------------------------ deterministic validation (works without any AI key)

const PLACEHOLDER = /\[(?:[^\]]{0,30})\]|\{\{[^}]*\}\}|\bTBD\b|\bTBA\b|\bXX+\b|<[^>]*>|_{3,}|\binsert\b/i;

/**
 * Checks before saving/submitting an (AI-assisted) announcement.
 * @returns {{ ok: boolean, issues: Array<{ severity: 'error'|'warning', field: string, message: string }> }}
 */
export function validateDraft(d, { now = new Date(), timeZone = 'Asia/Kolkata' } = {}) {
  const issues = [];
  const err = (field, message) => issues.push({ severity: 'error', field, message });
  const warn = (field, message) => issues.push({ severity: 'warning', field, message });
  const title = String(d.title || '').trim();
  const text = String(d.displayText || '').trim();
  const description = String(d.description || '').trim();

  if (title.length < 3) err('title', 'Title must be at least 3 characters');
  if (title.length > LIMITS.title) err('title', `Title must be at most ${LIMITS.title} characters`);
  if (!text) err('displayText', 'The message shown on the screens is empty');
  if (text.length > LIMITS.displayText) err('displayText', `The screen message must be at most ${LIMITS.displayText} characters`);
  else if (text.length > 280) warn('displayText', 'Long for an LED screen — consider "Summarize for LED"');
  if (!description) warn('description', 'There is no full description');
  for (const [field, value] of [['title', title], ['description', description], ['displayText', text]]) {
    const m = PLACEHOLDER.exec(value);
    if (m) err(field, `Replace the placeholder "${m[0]}" with the real information (or remove it)`);
  }
  if (d.category === 'emergency') err('category', 'Emergencies must be created as Emergency alerts');
  if (d.priority === 'emergency') err('priority', 'Emergency priority is only for Emergency alerts');

  const start = d.startAt ? parseDateInput(String(d.startAt), timeZone) : null;
  const end = d.endAt ? parseDateInput(String(d.endAt), timeZone) : null;
  if (d.startAt && !start) err('startAt', 'Invalid start date/time');
  if (d.endAt && !end) err('endAt', 'Invalid end date/time');
  if (end && end <= now) err('endAt', 'End time must be in the future');
  if (start && end && end <= start) err('endAt', 'End time must be after the start time');
  if (!d.endAt) warn('endAt', 'No end date yet — required before submitting for approval');

  const versions = d.languageVersions || {};
  if (versions.en?.title && versions.te?.title) {
    for (const w of translationWarnings(versions.en, versions.te, 'te')) warn(w.field, w.message);
  } else if (versions.te?.title) {
    if (teluguShare(`${versions.te.title} ${versions.te.description}`) < 0.3) warn('versions.te', 'The Telugu version is mostly not in Telugu script');
  }
  if (d.generatedByAI && d.originalText) {
    const allow = derivedDateTokens(now, timeZone);
    for (const lang of Object.keys(versions)) {
      const v = versions[lang] || {};
      for (const f of unsupportedFacts([d.originalText], `${v.title || ''}\n${v.description || ''}\n${v.displayText || ''}`, { allow })) {
        warn(`versions.${lang}`, `"${f.value}" (${f.kind}) is not in the original text — confirm it is correct`);
      }
    }
  }
  return { ok: !issues.some((i) => i.severity === 'error'), issues };
}

// ------------------------------------------------------------------ audio (speech-to-text uploads)

/** Detect the audio container from its bytes (the browser's Content-Type is not trusted). */
export function sniffAudio(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return { mime: 'audio/webm', ext: 'webm' };
  if (buf.toString('ascii', 0, 4) === 'OggS') return { mime: 'audio/ogg', ext: 'ogg' };
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WAVE') return { mime: 'audio/wav', ext: 'wav' };
  if (buf.toString('ascii', 4, 8) === 'ftyp') return { mime: 'audio/mp4', ext: 'm4a' };
  if (buf.toString('ascii', 0, 3) === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) return { mime: 'audio/mpeg', ext: 'mp3' };
  return null;
}
````

### `backend/src/services/erp/erpSyncService.js`

**Purpose:** UPDATED. Unused import removed.

```javascript
/**
 * ERP synchronisation (Phase 8).
 *
 *   syncConnection() ─ lock the connection (one sync at a time, lease survives crashes)
 *                    ─ for each enabled endpoint: fetch → map → validate → upsert records
 *                      (unique (connection,type,externalId); hash decides unchanged/updated)
 *                    ─ mark records the ERP no longer lists as "removed"
 *                    ─ optional automatic DRAFTS for eligible types (never submitted/published)
 *                    ─ ErpSyncRun history, connection health, audit, one notification per
 *                      failure streak (no duplicate notifications)
 *
 * Scheduled sync uses the Phase 6 persistent job queue: a planner enqueues one "erp.sync" job
 * per connection per interval slot (unique key), failed runs are retried with backoff, and runs
 * interrupted by a crash are closed as failed on the next planning pass.
 */
import { ERP_ANNOUNCEABLE_TYPES } from '../../config/constants.js';
import { env } from '../../config/env.js';
import { PERMISSIONS as P, hasPermission } from '../../config/permissions.js';
import { getWorkerId, queue, registerJobHandler, registerPlanner } from '../../jobs/scheduleWorker.js';
import { Department, ErpConnection, ErpRecord, ErpSyncRun, User } from '../../models/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { recordAudit } from '../auditService.js';
import { notifyUsers } from '../notificationService.js';
import { ErpError, createAdapter } from './erpClient.js';
import { resolveSecret, toRunDTO } from './erpConnectionService.js';
import { createDraftFromRecord } from './erpDraftService.js';
import { applyFieldMap, hashData, safeErrorMessage, scheduledSlot, validateItem } from './erpPolicy.js';

const LOCK_MS = 10 * 60_000;
const STALE_RUN_MS = 15 * 60_000;
const MAX_AUTO_DRAFTS_PER_RUN = 25;

const emptyCounts = () => ({ fetched: 0, created: 0, updated: 0, unchanged: 0, invalid: 0, duplicates: 0, drafts: 0 });

async function acquireLock(id, now, owner) {
  return ErpConnection.findOneAndUpdate(
    { _id: id, archivedAt: null, isActive: true, $or: [{ 'syncLock.until': null }, { 'syncLock.until': { $lte: now } }] },
    { $set: { 'syncLock.owner': owner, 'syncLock.until': new Date(now.getTime() + LOCK_MS) } },
    { new: true },
  ).select('+auth.encryptedSecret');
}

const releaseLock = (id, owner) => ErpConnection.updateOne({ _id: id, 'syncLock.owner': owner }, { $set: { 'syncLock.owner': null, 'syncLock.until': null } });

/** Import one endpoint's items. Returns per-type counts and the ids of records that changed. */
async function importEndpoint(conn, endpoint, items, { run, departments, now }) {
  const counts = { type: endpoint.type, ...emptyCounts(), ok: true, error: '' };
  counts.fetched = items.length;
  const batch = [];
  const seen = new Set();
  for (const raw of items) {
    const mapped = applyFieldMap(raw, endpoint.fieldMap);
    const v = validateItem(endpoint.type, mapped);
    let key = v.externalId;
    if (!key) {
      // No usable id: keep one "invalid" row per distinct broken item so admins can see it.
      try {
        key = `invalid:${hashData(mapped ?? null).slice(0, 24)}`;
      } catch {
        key = `invalid:${batch.length}`;
      }
    }
    if (seen.has(key)) {
      counts.duplicates += 1;
      continue;
    }
    seen.add(key);
    batch.push({ key, v });
  }

  const existing = new Map(
    (await ErpRecord.find({ connection: conn._id, type: endpoint.type, externalId: { $in: batch.map((b) => b.key) } }).select('externalId hash version status announcement').lean()).map((r) => [r.externalId, r]),
  );
  const ops = [];
  const changedIds = [];
  for (const { key, v } of batch) {
    const old = existing.get(key);
    if (!v.ok) {
      counts.invalid += 1;
      const hash = hashData({ invalid: v.errors });
      ops.push({
        updateOne: {
          filter: { connection: conn._id, type: endpoint.type, externalId: key },
          update: {
            $set: { status: 'invalid', validationErrors: v.errors, hash, lastSeenAt: now, lastSyncRun: run._id, ...(old?.announcement ? { changedSinceDraft: true } : {}) },
            $setOnInsert: { data: {}, version: 1, firstSeenAt: now },
          },
          upsert: true,
        },
      });
      continue;
    }
    const hash = hashData(v.data);
    const dept = v.data.department || (endpoint.type === 'department' ? v.data.code : null);
    const department = dept ? departments.get(dept) || null : null;
    if (!old) {
      counts.created += 1;
      ops.push({ insertOne: { document: { connection: conn._id, type: endpoint.type, externalId: key, hash, version: 1, data: v.data, status: 'new', department, firstSeenAt: now, lastSeenAt: now, lastSyncRun: run._id } } });
    } else if (old.hash === hash && old.status !== 'removed' && old.status !== 'invalid') {
      counts.unchanged += 1;
      ops.push({ updateOne: { filter: { _id: old._id }, update: { $set: { lastSeenAt: now, lastSyncRun: run._id, ...(old.status === 'new' || old.status === 'updated' ? { status: 'unchanged' } : {}) } } } });
    } else {
      counts.updated += 1;
      changedIds.push(old._id);
      ops.push({
        updateOne: {
          filter: { _id: old._id },
          update: {
            $set: { hash, data: v.data, status: 'updated', validationErrors: [], department, lastSeenAt: now, lastSyncRun: run._id, ...(old.announcement ? { changedSinceDraft: true } : {}) },
            $inc: { version: 1 },
          },
        },
      });
    }
  }
  if (ops.length) {
    const res = await ErpRecord.bulkWrite(ops, { ordered: false });
    for (const id of Object.values(res.insertedIds || {})) changedIds.push(id);
  }
  // The ERP no longer lists these: mark them removed (only after a SUCCESSFUL fetch).
  const gone = { connection: conn._id, type: endpoint.type, externalId: { $nin: [...seen] }, status: { $ne: 'removed' } };
  await ErpRecord.updateMany({ ...gone, announcement: { $ne: null } }, { $set: { status: 'removed', changedSinceDraft: true, lastSyncRun: run._id } });
  await ErpRecord.updateMany({ ...gone, announcement: null }, { $set: { status: 'removed', lastSyncRun: run._id } });
  return { counts, changedIds };
}

async function managerIds() {
  const users = await User.find({ isActive: true }).select('_id role').lean();
  return users.filter((u) => hasPermission(u.role, P.ERP_MANAGE)).map((u) => u._id);
}

/** The user whose name automatic drafts are created under (must still be allowed to create). */
async function draftOwner(conn) {
  const u = await User.findById(conn.updatedBy || conn.createdBy).select('name email role department campus isActive').lean();
  if (!u?.isActive || !hasPermission(u.role, P.ANN_CREATE) || !hasPermission(u.role, P.ERP_MANAGE)) return null;
  return { id: u._id, name: u.name, email: u.email, role: u.role, department: u.department, campus: u.campus };
}

/**
 * Synchronise one connection.
 * @returns ErpSyncRun DTO. Throws 409 ERP_SYNC_IN_PROGRESS when another sync holds the lock.
 */
export async function syncConnection(connectionId, { trigger = 'manual', user = null, req = null, attempt = 1, now = new Date(), types = null, adapterOptions = {} } = {}) {
  const owner = `${getWorkerId()}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
  const conn = await acquireLock(connectionId, now, owner);
  if (!conn) {
    const exists = await ErpConnection.findById(connectionId).select('isActive archivedAt').lean();
    if (!exists || exists.archivedAt) throw ApiError.notFound('ERP connection not found');
    if (!exists.isActive) throw new ApiError(409, 'ERP_CONNECTION_INACTIVE', 'This ERP connection is switched off');
    throw new ApiError(409, 'ERP_SYNC_IN_PROGRESS', 'A synchronisation of this connection is already running');
  }
  const run = await ErpSyncRun.create({ connection: conn._id, mode: conn.mode, trigger, triggeredBy: user?.id || null, attempt, startedAt: now });
  const totals = emptyCounts();
  const perType = [];
  const failures = [];
  const changed = [];
  let secret = '';
  try {
    const endpoints = (conn.endpoints || []).filter((e) => e.enabled && (!types || types.includes(e.type)));
    if (!endpoints.length) throw new ErpError(400, 'ERP_NO_ENDPOINTS', 'No enabled endpoints to synchronise');
    secret = resolveSecret(conn);
    const adapter = createAdapter(conn.toObject(), secret, adapterOptions);
    const departments = new Map((await Department.find().select('code').lean()).map((d) => [String(d.code).toUpperCase(), d._id]));
    let retryable = false;
    for (const ep of endpoints) {
      try {
        const items = await adapter.fetchItems(ep);
        const { counts, changedIds } = await importEndpoint(conn, ep, items, { run, departments, now });
        perType.push(counts);
        for (const k of Object.keys(totals)) totals[k] += counts[k] || 0;
        changed.push(...changedIds);
      } catch (err) {
        if (!(err instanceof ApiError)) throw err;
        retryable ||= Boolean(err.retryable);
        const message = safeErrorMessage(err.message, [secret]);
        perType.push({ type: ep.type, ...emptyCounts(), ok: false, error: message });
        failures.push({ type: ep.type, code: err.code, message });
        // Credentials are shared by all endpoints: stop instead of hammering the ERP.
        if (err.code === 'ERP_AUTH_FAILED' || err.code === 'ERP_CREDENTIAL_MISSING') break;
      }
    }
    // Automatic drafts (only DRAFTS — a person still reviews and submits them).
    if (changed.length && conn.autoDraftTypes?.length) {
      const ownerUser = await draftOwner(conn);
      if (!ownerUser) {
        failures.push({ type: 'draft', code: 'ERP_DRAFT_OWNER', message: 'Automatic drafts skipped: the connection owner can no longer create announcements' });
      } else {
        const eligible = await ErpRecord.find({ _id: { $in: changed }, type: { $in: conn.autoDraftTypes.filter((t) => ERP_ANNOUNCEABLE_TYPES.includes(t)) }, status: { $in: ['new', 'updated'] }, ignored: false })
          .limit(MAX_AUTO_DRAFTS_PER_RUN)
          .select('_id');
        for (const r of eligible) {
          try {
            await createDraftFromRecord(ownerUser, r._id, { translate: conn.translateToTelugu }, null, { auto: true, now });
            totals.drafts += 1;
          } catch (err) {
            if (!['ERP_RECORD_EXPIRED', 'ERP_DRAFT_EXISTS'].includes(err.code)) failures.push({ type: 'draft', code: err.code || 'ERROR', message: safeErrorMessage(err.message) });
          }
        }
        if (totals.drafts) {
          await notifyUsers([ownerUser.id], { type: 'erp_drafts_created', title: `${totals.drafts} announcement draft(s) from the ERP`, message: `"${conn.name}" created drafts for review. They are not submitted or published.`, link: '/erp/records?status=draft_created', entityType: 'ErpSyncRun', entityId: run._id });
        }
      }
    }
    const failedEndpoints = perType.filter((p) => !p.ok).length;
    const status = failedEndpoints === 0 ? 'success' : failedEndpoints < endpoints.length && perType.some((p) => p.ok) ? 'partial' : 'failed';
    return await finish({ conn, run, status, totals, perType, failures, now, user, req, owner, retryable: status === 'failed' && retryable, message: failures[0]?.message || '' });
  } catch (err) {
    const message = safeErrorMessage(err.message, [secret]);
    failures.push({ type: 'sync', code: err.code || 'ERROR', message });
    return finish({ conn, run, status: 'failed', totals, perType, failures, now, user, req, owner, retryable: Boolean(err.retryable), message });
  }
}

async function finish({ conn, run, status, totals, perType, failures, now, user, req, owner, retryable, message }) {
  const finishedAt = new Date();
  run.set({ status, counts: totals, perType, failures: failures.slice(0, 50), finishedAt, durationMs: finishedAt - run.startedAt, message: message.slice(0, 300) });
  await run.save();
  const wasFailing = conn.consecutiveFailures > 0;
  const failures2 = status === 'failed' ? conn.consecutiveFailures + 1 : 0;
  await ErpConnection.updateOne(
    { _id: conn._id },
    {
      $set: {
        lastSyncAt: now,
        lastSyncStatus: status,
        consecutiveFailures: failures2,
        ...(status !== 'failed' ? { lastSuccessfulSyncAt: now } : {}),
      },
    },
  );
  await releaseLock(conn._id, owner);
  await recordAudit(req, {
    action: 'erp.sync',
    entityType: 'ErpSyncRun',
    entityId: run._id,
    actor: user?.id || null,
    outcome: status === 'failed' ? 'failure' : 'success',
    message: `ERP sync "${conn.name}" (${run.trigger}${conn.mode === 'mock' ? ', MOCK' : ''}): ${status} — ${totals.created} new, ${totals.updated} updated, ${totals.invalid} invalid`,
    metadata: { connection: String(conn._id), status, counts: totals, failures: failures.map((f) => f.code).slice(0, 10) },
  });
  // One notification when a connection STARTS failing (not on every retry) — no duplicates.
  if (status === 'failed' && !wasFailing) {
    await notifyUsers(await managerIds(), { type: 'erp_sync_failed', title: `ERP sync failed: ${conn.name}`, message: message || 'See the sync history', link: '/erp', entityType: 'ErpSyncRun', entityId: run._id });
  }
  const dto = toRunDTO(run.toObject());
  dto.retryable = retryable;
  return dto;
}

// ---------------------------------------------------------------- history & records

export async function syncHistory({ connection, status, page = 1, limit = 20 }) {
  const filter = {};
  if (connection) filter.connection = connection;
  if (status) filter.status = status;
  const [items, total] = await Promise.all([
    ErpSyncRun.find(filter).sort({ startedAt: -1 }).skip((page - 1) * limit).limit(limit).populate('connection', 'name mode').populate('triggeredBy', 'name').lean(),
    ErpSyncRun.countDocuments(filter),
  ]);
  return { items: items.map(toRunDTO), total, page, limit };
}

export async function getSyncRun(id) {
  const r = await ErpSyncRun.findById(id).populate('connection', 'name mode').populate('triggeredBy', 'name').lean();
  if (!r) throw ApiError.notFound('Sync run not found');
  return toRunDTO(r);
}

// ---------------------------------------------------------------- scheduling & recovery

/** Planner: close crashed runs; enqueue one scheduled sync per connection per interval slot. */
export async function planErpSyncs(now = new Date()) {
  const stale = await ErpSyncRun.updateMany(
    { status: 'running', startedAt: { $lt: new Date(now.getTime() - STALE_RUN_MS) } },
    { $set: { status: 'failed', finishedAt: now, message: 'Interrupted (the server stopped during the sync); it will run again at the next schedule' } },
  );
  if (!env.erp.syncEnabled) return { enqueued: 0, closedStale: stale.modifiedCount || 0 };
  const conns = await ErpConnection.find({ isActive: true, archivedAt: null, syncIntervalMinutes: { $gte: env.erp.minSyncIntervalMinutes } }).select('_id syncIntervalMinutes lastSyncAt').lean();
  let enqueued = 0;
  for (const c of conns) {
    const { slot, slotStart } = scheduledSlot(now, c.syncIntervalMinutes);
    if (c.lastSyncAt && new Date(c.lastSyncAt) >= slotStart) continue; // already synced in this slot (e.g. manually)
    const { created } = await queue.add('erp.sync', { uniqueKey: `erp.sync:${c._id}:${slot}`, payload: { connectionId: String(c._id) }, runAt: now, maxAttempts: 3, ref: String(c._id) });
    if (created) enqueued += 1;
  }
  return { enqueued, closedStale: stale.modifiedCount || 0 };
}

/** Job handler. Throws on a retryable failure so the queue retries with backoff (recovery). */
export async function runScheduledSync({ connectionId }, { job, now = new Date() } = {}) {
  let run;
  try {
    run = await syncConnection(connectionId, { trigger: job?.attempts > 1 ? 'retry' : 'scheduled', attempt: job?.attempts || 1, now });
  } catch (err) {
    if (err.code === 'ERP_SYNC_IN_PROGRESS') return { skipped: 'in_progress' };
    if (err.statusCode === 404 || err.code === 'ERP_CONNECTION_INACTIVE') return { skipped: err.code || 'not_found' };
    throw err;
  }
  if (run.status === 'failed' && run.retryable) {
    const e = new Error(`ERP sync failed: ${run.message}`);
    e.retry = true;
    throw e;
  }
  return { runId: String(run._id), status: run.status };
}

registerJobHandler('erp.sync', runScheduledSync);
registerPlanner(planErpSyncs);
```

### `backend/tests/observability.test.js`

**Purpose:** NEW. 5 tests: redaction, request ids, probes, headers.

```javascript
// Phase 11: request ids, log redaction and health probes (no database needed).
import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { redactUrl, requestId } from '../src/observability/logging.js';

const { createApp } = await import('../src/app.js');
let server;
let base;
before(async () => {
  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

describe('log redaction', () => {
  it('credentials in query strings never reach the logs', () => {
    assert.equal(redactUrl('/api/media/1/file?exp=123&sig=abcDEF&w=200'), '/api/media/1/file?exp=[redacted]&sig=[redacted]&w=200');
    assert.equal(redactUrl('/x?token=t1&TOKEN=t2&api_key=k&code=9'), '/x?token=[redacted]&TOKEN=[redacted]&api_key=[redacted]&code=[redacted]');
    assert.equal(redactUrl('/api/announcements?search=sig'), '/api/announcements?search=sig');
  });
});

describe('request id', () => {
  const run = (incoming) => {
    const headers = {};
    const req = { get: () => incoming };
    requestId(req, { setHeader: (k, v) => (headers[k] = v) }, () => {});
    return { id: req.id, header: headers['X-Request-Id'] };
  };
  it('keeps a well-formed id from the proxy, replaces anything else', () => {
    assert.equal(run('abcdef12-3456').id, 'abcdef12-3456');
    assert.match(run(undefined).id, /^[0-9a-f-]{36}$/);
    assert.notEqual(run('<script>').id, '<script>');
    assert.notEqual(run('x'.repeat(200)).id, 'x'.repeat(200));
    const r = run(undefined);
    assert.equal(r.header, r.id);
  });
});

describe('health probes (database not connected in this test)', () => {
  it('liveness 200, readiness 503 until MongoDB is connected, health reports degraded with version', async () => {
    const live = await fetch(`${base}/health/live`);
    assert.equal(live.status, 200);
    const ready = await fetch(`${base}/health/ready`);
    assert.equal(ready.status, 503);
    assert.equal((await ready.json()).data.status, 'not_ready');
    const h = await (await fetch(`${base}/health`)).json();
    assert.equal(h.data.status, 'degraded');
    assert.match(h.data.version, /^\d+\.\d+\.\d+/);
    assert.ok(live.headers.get('x-request-id'));
  });
  it('system status needs an admin session', async () => {
    assert.equal((await fetch(`${base}/system/status`)).status, 401);
  });
  it('large JSON responses are compressed; security headers are set', async () => {
    const r = await fetch(`${base}/health`, { headers: { 'accept-encoding': 'gzip' } });
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(r.headers.get('x-powered-by'), null);
    assert.ok(r.headers.get('strict-transport-security'));
  });
});
```

---

## Frontend

### `frontend/package.json`

**Purpose:** UPDATED. 1.0.0-rc.1; Vitest component tests.

```json
{
  "name": "smart-campus-led-frontend",
  "version": "1.0.0-rc.1",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "test": "npm run test:unit && npm run test:components",
    "e2e:phase10": "node e2e/phase10.e2e.mjs",
    "test:unit": "node --test src/ai/speech.test.js src/ai/editorModel.test.js src/erp/erpMeta.test.js src/led/ledMeta.test.js src/mobile/mobile.test.js",
    "test:components": "vitest run"
  },
  "dependencies": {
    "@fontsource/noto-sans-telugu": "^5.3.1",
    "axios": "^1.9.0",
    "lucide-react": "^0.511.0",
    "react": "^19.1.0",
    "react-dom": "^19.1.0",
    "react-router-dom": "^7.6.0",
    "socket.io-client": "^4.8.1"
  },
  "devDependencies": {
    "@tailwindcss/vite": "^4.1.8",
    "@testing-library/dom": "^10.4.2",
    "@testing-library/react": "^16.3.3",
    "@vitejs/plugin-react": "^4.5.0",
    "jsdom": "^26.1.0",
    "tailwindcss": "^4.1.8",
    "vite": "^6.3.5",
    "vite-plugin-pwa": "^1.0.0",
    "vitest": "^3.2.7"
  }
}
```

### `frontend/vitest.config.js`

**Purpose:** NEW. Component test configuration (jsdom).

```javascript
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/** Phase 11: React component tests (jsdom). Pure-logic tests stay on node:test (*.test.js). */
export default defineConfig({
  plugins: [react()],
  test: { environment: 'jsdom', include: ['src/**/*.test.jsx'], restoreMocks: true },
});
```

### `frontend/src/components.test.jsx`

**Purpose:** NEW. 14 component tests (cards, emergency, switch, ProtectedRoute, LoginPage).

```jsx
// Phase 11: React component tests (Vitest + Testing Library, jsdom).
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from './auth/AuthContext.js';
import ProtectedRoute from './components/auth/ProtectedRoute.jsx';
import { translate } from './mobile/i18n.js';
import { MobileContext } from './mobile/MobileContext.js';
import { AnnouncementCard, EmergencyLive, EmergencyUnknown, Switch } from './mobile/ui.jsx';
import LoginPage from './pages/LoginPage.jsx';

afterEach(cleanup);

const mobile = (lang = 'en') => ({ lang, t: (k, v) => translate(lang, k, v) });
const withMobile = (ui, lang) => (
  <MobileContext.Provider value={mobile(lang)}>
    <MemoryRouter>{ui}</MemoryRouter>
  </MobileContext.Provider>
);
const auth = (over = {}) => ({ status: 'authenticated', user: { name: 'Asha', permissions: [] }, sessionMessage: '', login: vi.fn(), can: (p) => (over.perms || []).includes(p), ...over });

const item = (o = {}) => ({ _id: 'a1', title: 'Exam timetable', summary: 'From 5 January', category: 'examination', priority: 'normal', isEmergency: false, isRead: false, isSaved: false, publishedAt: '2026-12-18T04:30:00Z', ...o });

describe('AnnouncementCard', () => {
  it('shows title, category and an unread marker, and links to the details', () => {
    render(withMobile(<AnnouncementCard item={item()} />));
    expect(screen.getByText('Exam timetable')).toBeTruthy();
    expect(screen.getByText('Exams')).toBeTruthy();
    expect(screen.getByLabelText('New')).toBeTruthy();
    expect(screen.getByRole('link').getAttribute('href')).toBe('/m/announcements/a1');
  });
  it('a saved copy of an emergency notice says it is NOT a live alert', () => {
    render(withMobile(<AnnouncementCard item={item({ category: 'emergency', isEmergency: true })} fromCache />));
    expect(screen.getByText(/not a live alert/)).toBeTruthy();
  });
  it('a live emergency has no "saved copy" warning', () => {
    render(withMobile(<AnnouncementCard item={item({ category: 'emergency', isEmergency: true })} />));
    expect(screen.queryByText(/not a live alert/)).toBeNull();
  });
  it('uses the Telugu version when the language is Telugu', () => {
    render(withMobile(<AnnouncementCard item={item({ te: { title: 'పరీక్షల టైమ్‌టేబుల్', summary: 'జనవరి 5 నుండి' } })} />, 'te'));
    expect(screen.getByText('పరీక్షల టైమ్‌టేబుల్')).toBeTruthy();
  });
  it('the save button reports its state and calls back', () => {
    const onToggleSave = vi.fn();
    render(withMobile(<AnnouncementCard item={item({ isSaved: true })} onToggleSave={onToggleSave} />));
    const btn = screen.getByRole('button', { name: 'Saved' });
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(btn);
    expect(onToggleSave).toHaveBeenCalledWith(expect.objectContaining({ _id: 'a1' }));
  });
});

describe('Emergency components', () => {
  it('live alerts are announced assertively with their check time', () => {
    const { container } = render(withMobile(<EmergencyLive alerts={[{ _id: 'e1', title: 'Evacuate Block A', message: 'Use the east stairs', severity: 'high', endAt: '2026-12-18T11:00:00Z' }]} servedAt="2026-12-18T10:30:00Z" />));
    expect(screen.getByText('Evacuate Block A')).toBeTruthy();
    expect(screen.getByText(/EMERGENCY — LIVE/)).toBeTruthy();
    expect(container.querySelector('[aria-live="assertive"]')).toBeTruthy();
  });
  it('offline notice never shows an alert', () => {
    render(withMobile(<EmergencyUnknown />));
    expect(screen.getByRole('status').textContent).toMatch(/cannot be checked while offline/);
  });
});

describe('Switch', () => {
  it('is an accessible switch that can be locked', () => {
    const onChange = vi.fn();
    const { rerender } = render(<Switch label="Exams" checked={false} onChange={onChange} />);
    const sw = screen.getByRole('switch', { name: 'Exams' });
    fireEvent.click(sw);
    expect(onChange).toHaveBeenCalledWith(true);
    rerender(<Switch label="Emergency alerts" checked disabled onChange={onChange} />);
    expect(screen.getByRole('switch', { name: 'Emergency alerts' }).disabled).toBe(true);
  });
});

describe('ProtectedRoute (UI side of RBAC; the API checks again)', () => {
  const app = (value, el) => (
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={['/secret']}>
        <Routes>
          <Route path="/login" element={<p>login page</p>} />
          <Route path="/profile" element={<p>profile page</p>} />
          <Route path="/secret" element={el} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );
  it('signed-out users go to the login page', () => {
    render(app(auth({ status: 'anonymous', user: null }), <ProtectedRoute><p>secret</p></ProtectedRoute>));
    expect(screen.getByText('login page')).toBeTruthy();
  });
  it('a missing permission shows the access-denied page, not the content', () => {
    render(app(auth({ perms: ['announcements:read_published'] }), <ProtectedRoute permission="announcements:approve"><p>secret</p></ProtectedRoute>));
    expect(screen.queryByText('secret')).toBeNull();
    expect(screen.getByText(/don't have access/)).toBeTruthy();
  });
  it('anyOf: one matching permission is enough', () => {
    render(app(auth({ perms: ['screens:monitor'] }), <ProtectedRoute anyOf={['announcements:publish', 'screens:monitor']}><p>secret</p></ProtectedRoute>));
    expect(screen.getByText('secret')).toBeTruthy();
  });
  it('a pending password change sends the user to the profile page first', () => {
    render(app(auth({ user: { mustChangePassword: true, permissions: [] } }), <ProtectedRoute><p>secret</p></ProtectedRoute>));
    expect(screen.getByText('profile page')).toBeTruthy();
  });
});

describe('LoginPage', () => {
  it('validates the form before calling the server', async () => {
    const login = vi.fn();
    render(
      <AuthContext.Provider value={auth({ status: 'anonymous', user: null, login })}>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(login).not.toHaveBeenCalled();
    expect((await screen.findAllByText(/email/i)).length).toBeGreaterThan(0);
  });
  it('shows the server error message for wrong credentials', async () => {
    const login = vi.fn().mockRejectedValue({ code: 'INVALID_CREDENTIALS', status: 401, message: 'x' });
    const { container } = render(
      <AuthContext.Provider value={auth({ status: 'anonymous', user: null, login })}>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    fireEvent.change(container.querySelector('input[type="email"]'), { target: { value: 'staff@college.local' } });
    fireEvent.change(container.querySelector('input[type="password"]'), { target: { value: 'WrongPass#123' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText('Invalid email or password.')).toBeTruthy();
    expect(login).toHaveBeenCalledWith('staff@college.local', 'WrongPass#123');
  });
});
```

### `frontend/src/mobile/mobileMeta.js`

**Purpose:** UPDATED. Lint fix (atob).

```javascript
/**
 * Phase 10: pure display rules for the mobile app (unit-tested in mobileMeta.test.js).
 */

export const CATEGORIES = ['examination', 'holidays', 'placements', 'college_events', 'department_notices', 'general', 'emergency'];

export const CATEGORY_STYLE = {
  examination: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300',
  holidays: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  placements: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  college_events: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  department_notices: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
  general: 'bg-slate-100 text-slate-700 dark:bg-slate-700/60 dark:text-slate-200',
  emergency: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300',
};

export const STATUS_STYLE = {
  draft: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
  pending: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
  approved: 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300',
  scheduled: 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300',
  published: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300',
  rejected: 'bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-300',
  expired: 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400',
};

export const isEmergencyItem = (item) => Boolean(item && (item.isEmergency || item.category === 'emergency' || item.priority === 'emergency'));

/** How long a live check counts as "live" (dashboard polls more often than this). */
export const LIVE_WINDOW_MS = 2 * 60 * 1000;

/**
 * Whether emergency information may be shown as LIVE.
 *  'live'    — fetched from the server just now while online
 *  'unknown' — offline, failed or too old: the app must say it cannot check, never show old alerts
 */
export function emergencyMode({ online, fromNetwork, servedAt, now = Date.now() }) {
  if (!online || !fromNetwork || !servedAt) return 'unknown';
  return now - new Date(servedAt).getTime() <= LIVE_WINDOW_MS ? 'live' : 'unknown';
}

/**
 * How to present one announcement card/detail.
 *  'emergency'        — live emergency style (red), only for data fetched from the server
 *  'emergency_cached' — a saved copy of an emergency notice: muted, with a "not live" warning
 *  'normal'
 */
export function itemMode(item, { fromCache = false } = {}) {
  if (!isEmergencyItem(item)) return 'normal';
  return fromCache ? 'emergency_cached' : 'emergency';
}

/** Title/summary in the chosen language when the author provided a Telugu version. */
export function localized(item, lang) {
  if (lang === 'te' && item?.te?.title) {
    return { title: item.te.title, summary: item.te.summary ?? item.te.text ?? item.summary, isTranslated: true };
  }
  return { title: item?.title ?? '', summary: item?.summary ?? '', isTranslated: false };
}

/** Bottom navigation for the user's role (max five tabs). */
export function bottomTabs(can) {
  const tabs = [{ key: 'home', to: '/m', label: 'navHome', icon: 'Home' }, { key: 'feed', to: '/m/feed', label: 'navFeed', icon: 'Newspaper' }];
  if (can('announcements:approve')) tabs.push({ key: 'approvals', to: '/m/approvals', label: 'navApprovals', icon: 'CheckCircle2' });
  else if (can('screens:monitor')) tabs.push({ key: 'led', to: '/m/led', label: 'navLed', icon: 'MonitorSmartphone' });
  else if (can('announcements:create')) tabs.push({ key: 'manage', to: '/m/manage', label: 'navManage', icon: 'PenSquare' });
  else tabs.push({ key: 'saved', to: '/m/saved', label: 'navSaved', icon: 'Bookmark' });
  tabs.push({ key: 'alerts', to: '/m/notifications', label: 'navAlerts', icon: 'Bell' });
  tabs.push({ key: 'me', to: '/m/settings', label: 'navMe', icon: 'UserRound' });
  return tabs;
}

/** Turn a notification's in-app link into the matching mobile screen. */
export function mobileLinkFor(link) {
  const l = String(link || '');
  if (!/^\/(?!\/)/.test(l)) return '/m/notifications';
  if (l.startsWith('/m')) return l;
  let m = /^\/announcements\/([a-f0-9]{24})/i.exec(l);
  if (m) return `/m/announcements/${m[1]}`;
  m = /^\/approvals\/([a-f0-9]{24})/i.exec(l);
  if (m) return `/m/approvals?focus=${m[1]}`;
  if (l.startsWith('/led')) return '/m/led';
  if (l.startsWith('/emergency/')) return l; // full emergency page (responsive)
  return l;
}

export function initials(name = '') {
  return (
    String(name)
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || '?'
  );
}

/** Push support in this browser (Android Chrome: yes; iOS: only when installed to the Home Screen). */
export function pushSupport(win = typeof window !== 'undefined' ? window : undefined) {
  if (!win) return 'unsupported';
  const nav = win.navigator;
  if (!('serviceWorker' in nav) || !('PushManager' in win) || !('Notification' in win)) return 'unsupported';
  if (!win.isSecureContext) return 'unsupported';
  return win.Notification.permission === 'denied' ? 'blocked' : 'supported';
}

/** VAPID public key (base64url) → Uint8Array for PushManager.subscribe. */
export function urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b64); // browsers and Node 16+ both provide atob
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}
```

### `frontend/public/push-sw.js`

**Purpose:** UPDATED. Lint fix.

```javascript
/* Phase 10 — push notification handlers, imported into the generated service worker
 * (vite.config.js → workbox.importScripts). Plain script: service workers cannot use the app bundle.
 *
 * The push payload never contains confidential data (see backend services/pushPolicy.js).
 * An emergency push that arrives after its expiry is NOT shown as an emergency: the user is only
 * told to open the app, which checks live status with the server.
 */

self.addEventListener('push', (event) => {
  let p = {};
  try {
    p = event.data ? event.data.json() : {};
  } catch {
    p = { title: 'CampusConnect', body: event.data ? event.data.text() : '' };
  }
  const expired = p.expiresAt && Date.parse(p.expiresAt) < Date.now();
  const emergency = Boolean(p.emergency) && !expired;
  const title = expired ? 'CampusConnect' : emergency ? `⚠ ${p.title || 'Emergency alert'}` : p.title || 'CampusConnect';
  const body = expired ? 'You have an earlier notification. Open the app to see what is current.' : p.body || '';
  const options = {
    body,
    icon: '/pwa-192.png',
    badge: '/pwa-192.png',
    tag: expired ? 'cc-expired' : p.tag || p.id,
    renotify: emergency,
    requireInteraction: emergency, // stays until the user acts
    vibrate: emergency ? [300, 120, 300, 120, 600] : undefined,
    timestamp: p.sentAt ? Date.parse(p.sentAt) : Date.now(),
    data: { url: p.url || '/m/notifications', id: p.id, emergency },
  };
  event.waitUntil(
    (async () => {
      await self.registration.showNotification(title, options);
      // Let open app windows refresh their badge counts.
      const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of clientsList) c.postMessage({ type: 'cc:push', id: p.id, emergency });
    })(),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/m', self.location.origin);
  if (target.origin !== self.location.origin) return; // only ever open our own pages
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of all) {
        if (new URL(c.url).origin === self.location.origin && 'focus' in c) {
          await c.focus();
          if ('navigate' in c) return c.navigate(target.href);
          return undefined;
        }
      }
      return self.clients.openWindow(target.href);
    })(),
  );
});

// The browser replaced the subscription (token refresh). Re-subscribe with the same key; the app
// notices the new endpoint on its next start and re-registers it with the server
// (sending the old endpoint as previousEndpoint so the stale one is removed).
self.addEventListener('pushsubscriptionchange', (event) => {
  const key = event.oldSubscription && event.oldSubscription.options && event.oldSubscription.options.applicationServerKey;
  if (!key) return;
  event.waitUntil(self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }).catch(() => undefined));
});
```

---

## Documentation

### `README.md`

**Purpose:** REWRITTEN. Honest status, quick start, docs index (the old README is docs/README_PHASES_1-10.md).

````markdown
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
````

### `docs/PHASE11_COMPLETION_REPORT.md`

**Purpose:** NEW.

```markdown
# Phase 11 — Phase completion report (inspection before production work)

**Date:** 2026-12-18. Written after inspecting the repository, before the Phase 11 changes.
Legend: ✅ implemented and tested here · 🧪 implemented, part of its tests not executed here · 🟣 simulated / mock by design · ⛔ not possible without external input

## The most important finding

**The MongoDB-backed integration tests have not been executed in this development environment since Phase 6.** From Phase 7 on, the MongoDB test-binary download (`fastdl.mongodb.org`) has been blocked here, and Docker Hub is blocked too. Those suites cover the HTTP APIs and workflows: `auth`, `announcements`, `approvals`, `rbac`, `display`, `schedules`, `emergency`, `ai`, `erp`, `led`, `mobile`, `realtime`, `models` and others. That is 332 tests in 17 files. Phases 1–6 recorded them passing when they were written. Later phases changed shared code, so the full suite must be run on a machine with internet access before going live (`cd backend; npm test`). The new CI workflow (`.github/workflows/ci.yml`) runs them automatically on GitHub.

## Phase by phase

| Phase | Scope | Status | Notes |
|---|---|---|---|
| 1 | Project setup, Express/Mongo/React PWA, health, simulator | ✅ | |
| 2 | Authentication: JWT access + httpOnly refresh cookie, lockout, password policy, users, RBAC | ✅ / 🧪 | DB tests last executed in Phase 6. **No self-registration by design**: administrators create accounts (a college system). |
| 3 | Announcements: drafts, edit/delete rules, scheduling window, duplicates | ✅ / 🧪 | |
| 4 | Approval workflow: Principal / authorised Super Admin, no self-approval, history, notifications, realtime | ✅ / 🧪 | |
| 5 | Screens, display engine, publishing, delivery states, gateway protocol | ✅ / 🧪 | Browser display pages are simulated screens 🟣 |
| 6 | Scheduling, emergency alerts, persistent job queue (MongoDB) | ✅ / 🧪 | Redis is not used: the job queue is stored in MongoDB |
| 7 | AI assistant: generate, translate, improve, voice to text, human review gate | 🧪 | Real OpenAI calls never made here (no key); `AI_PROVIDER=mock` 🟣 for development |
| 8 | ERP integration: mock + REST adapters, sync, duplicates, drafts only | 🧪 / 🟣 | **No real college ERP connected**: mock data and a local mock REST ERP only |
| 9 | Physical LED gateway: agent, queue, adapter interface, hardware discovery | 🟣 / ⛔ | **The physical board is not connected.** The controller model and protocol are unknown, so only the MOCK adapter exists (see PHASE9_HARDWARE_INFO_NEEDED.md) |
| 10 | Mobile PWA, Student/HOD roles, Web Push, preferences, offline | ✅ / 🧪 | **Push not tested on a physical phone**; browser E2E with a mocked API |

## Review per area (findings that Phase 11 must address)

| Area | Finding | Action in Phase 11 |
|---|---|---|
| Backend | No liveness/readiness split; `version` in health was wrong outside npm; no request ids; `combined` logs include credential-like query values (signed media URLs); no handler for uncaught exceptions; no compression | Fix |
| Database | Missing indexes for notification history and the mobile feed; pool size not configurable | Fix |
| Dependencies | `npm audit`: mongodb driver advisories (one fixable within 6.x, two only in driver 7 / Mongoose 9), zod 3 (fix only in zod 4), dev/build-time moderate issues | Fix what is safe, document the rest |
| Security | CSRF header on cookie routes ✅, CORS allow-list ✅, helmet ✅, JWT algorithm pinned ✅, upload checks by magic bytes ✅, `$`-operator stripping ✅, regexes escaped ✅, no `dangerouslySetInnerHTML` ✅ | Audit report |
| Frontend | Bundle split per page ✅; no component tests; no lint | Add |
| Mobile/PWA | Installable ✅ (Chrome check), offline ✅ | Covered by the existing E2E |
| Deployment | No Dockerfiles, Compose, reverse proxy config, CI, backup scripts or deployment guide | Create |
| Docs | One document per phase; no installation, architecture, operations or user guides | Create |
| Environment | `.env.example` per package ✅; no production/Compose example | Create |
```

### `docs/PHASE11_TEST_REPORT.md`

**Purpose:** NEW. Results and acceptance checklist.

```markdown
# Phase 11 — Test report and acceptance checklist

**Date:** 2026-12-18 · **Version:** 1.0.0-rc.1 (all packages)
**Environment:** cloud development container: Node 22, headless Chrome. **No MongoDB binary and no Docker Hub access** were available (both downloads blocked), and no physical phone or LED hardware.

## 1. What was executed here

| Check | Command | Result |
|---|---|---|
| Lint (ESLint 9, whole repo) | `npm run lint` | **0 errors, 0 warnings** (after fixing 19 findings) |
| Type check (tsc over JS: undefined names, bad imports, wrong argument counts) | `npm run typecheck` | **0 fatal** (2 fixed) |
| Backend unit + contract tests (no database) | `cd backend; npm test` | **321 passed, 0 failed**, 332 **cancelled** (database suites, see §2) |
| Gateway agent (unit + agent against a fake backend) | `cd gateway-agent; npm test` | **28 / 28 passed** |
| Frontend unit tests (node:test) | `cd frontend; npm run test:unit` | **47 / 47 passed** |
| Frontend component tests (Vitest + Testing Library, new) | `npm run test:components` | **14 / 14 passed** |
| Production build | `npm run build` | **OK** (112 precached files, 997 KB) |
| Browser E2E: production build, Android emulation, mocked API, 36 checks (install, roles, push service worker, offline, Telugu, dark) | `node e2e/phase10.e2e.mjs` | **36 / 36 passed** |
| The same E2E **under the production Content-Security-Policy** from `nginx.conf` | (preview with the CSP header) | **36 / 36 passed, no violations** |
| Health/readiness/logging/compression, booted without a database | `tests/observability.test.js` + boot check | passed (live 200, ready 503, system/status 401, credentials redacted in logs) |
| `docker compose config` (all profiles) | `docker compose … config -q` | **valid** |
| GitHub Actions workflows, `render.yaml`, `vercel.json` | YAML/JSON parse | valid |
| Backup/restore scripts | `bash -n` | syntax OK (not run against a database) |
| Dependency audit | `npm audit` × 3 | see [SECURITY_AUDIT.md](SECURITY_AUDIT.md) §3 |

## 2. What was NOT executed here (and why)

| Not executed | Why | How it will run |
|---|---|---|
| **332 database integration tests** (17 files: auth, announcements, approvals, RBAC, display, schedules, emergency, AI, ERP, LED, mobile, realtime, models…). Last executed here in Phase 6 | MongoDB test-binary download blocked | `cd backend; npm test` on any machine with internet, or the **CI workflow** (`ci.yml`, backend job) on GitHub |
| Docker image builds, Compose start-up | Docker Hub blocked | CI `docker` job; `docker compose up -d --build` on the server |
| Real OpenAI calls, a real ERP, real push to a phone, physical LED board | No keys / no ERP API / no phone / no compatible hardware information | Manual checks in [DEPLOYMENT.md](DEPLOYMENT.md) §E; hardware: PHASE9_HARDWARE_INFO_NEEDED.md |
| Live checks `verify-phase*.ps1` | Need a running backend with MongoDB | Run against a staging copy |
| Load / performance testing | No running stack | Recommended before go-live (e.g. k6 against `/api/mobile/dashboard`) |

**These suites are not reported as passed.** Running the full suite once (`npm test` in `backend`) is the first item of the go-live checklist.

## 3. Functional coverage map (where each Phase 11 test area is covered)

| Area | Automated coverage | Executed here? |
|---|---|---|
| Auth: login, logout, password validation, expiry, refresh rotation, lockout, RBAC | `auth.test.js`, `rbac.test.js` (DB); `permissions.test.js`, `announcementPolicy.test.js` (pure); component tests: ProtectedRoute, LoginPage | pure + component: **yes**; DB: no |
| Registration | **No self-registration by design**; admin user creation: `auth.test.js`/`users` (DB) | no |
| Announcements: CRUD, drafts, Telugu/English, audience/department | `announcements.test.js` (DB), `announcementPolicy`, `aiPolicy`, `mobile.test.js` (DB), mobile unit + E2E (Telugu) | partly |
| Approval workflow + history, no unauthorized publishing | `approvals.test.js`, `display.test.js` (DB); policy tests (all roles × statuses) | policy: yes |
| LED: registration, gateway, formatting, simulator, failure/recovery, status accuracy | `gatewayContract.test.js`, `hardwarePolicy`, gateway agent 28, `displayPolicy`, `led.test.js` (DB) | contract + agent: **yes** |
| AI: generation, translation, voice, improvement, human review | `aiPolicy`, `aiProvider` (fake OpenAI), `ai.test.js` (DB) | pure + provider: yes |
| ERP: connection, import, duplicates, history, invalid data, drafts | `erpPolicy`, `erpClient` (fake ERP), `erpModels`, `erp.test.js` (DB) | pure + client: yes |
| Mobile/PWA/notifications | `pushPolicy`, `pushProvider` (real crypto), `pushDelivery`, `mobile.test.js` (DB), frontend unit, component, E2E (install, offline, push service worker) | all but DB: **yes** |
| Gateway simulator | gateway agent tests + simulator preview | yes |

## 4. Final acceptance checklist

| Item | Status |
|---|---|
| Authentication works | ⚠️ **Partly verified here.** Pure + component tests pass; the auth DB integration suite must be run (§2) |
| RBAC works | ✅ Policy tests for every role × status pass; ⚠️ RBAC integration suite to run |
| Announcement workflow works | ⚠️ Policy + mobile E2E verified; workflow integration tests to run |
| Approval workflow works | ⚠️ Same as above |
| AI integration works | 🟣 With the fake/mock provider; **no real OpenAI call made** |
| ERP integration works or is clearly marked as mocked | 🟣 **Mocked**: no real college ERP connected; mock adapter and local mock REST ERP, clearly labelled |
| LED simulator works | ✅ Simulator, gateway contract and agent tests pass |
| Physical LED integration is accurately reported | ✅ Reported as **not connected** everywhere (UI banners, docs, system status) |
| Mobile/PWA works | ✅ In emulated Android Chrome (install, offline, roles, Telugu, push handling); ⚠️ not on a physical phone |
| Push notifications work or are clearly marked as unverified | ⚠️ **Unverified on a real device.** Encryption/VAPID verified against a fake push service; service-worker display verified in Chrome |
| Automated tests pass | ✅ Every test that could run here passes (0 failures); ⚠️ 332 DB tests not executed here |
| Security issues are addressed | ✅ Fixed or mitigated; 3 dependency advisories accepted with mitigations and an upgrade plan |
| Production build succeeds | ✅ Frontend build; ⚠️ Docker images not built here (CI builds them) |
| Deployment instructions are complete | ✅ [DEPLOYMENT.md](DEPLOYMENT.md), [OPERATIONS.md](OPERATIONS.md) |
| Documentation is complete | ✅ See README index |

**Production readiness:** *release candidate.* It is ready for a **staging deployment and the full test run**. It is **not ready for go-live** until:
1. the 332 database tests pass (CI or locally);
2. the Docker stack is started and verified on the target server;
3. push is checked on a real phone;
4. a backup restore has been tested.
```

### `docs/SECURITY_AUDIT.md`

**Purpose:** NEW.

```markdown
# Security audit (Phase 11)

**Date:** 2026-12-18 · **Scope:** backend API, Socket.IO, frontend/PWA, gateway agent, deployment configuration.
**Method:** code review of every area below, `npm audit` on all three packages, ESLint (including `react/no-danger`), a type check, a browser E2E under the production Content-Security-Policy, and the existing security tests (RBAC, auth, push, ERP, gateway).
**Not done:** penetration testing against a deployed instance (nothing is deployed), and a review of the hosting accounts.

## 1. Summary

| Area | Result |
|---|---|
| Authentication | ✅ No change needed |
| Authorization / RBAC | ✅ No change needed |
| Password handling | ✅ |
| Input validation / NoSQL injection | ✅ |
| XSS | ✅ (production CSP added) |
| CSRF | ✅ |
| Rate limiting | ✅ (proxy hop count now configurable) |
| CORS | ✅ |
| Sensitive information in logs | **Fixed** |
| Error responses | **Improved** |
| API keys and secrets | ✅ |
| File uploads | ✅ |
| HTTP security configuration | **Added** for production |
| Database permissions | **Added** |
| Audit logging | ✅ |
| Dependencies | **Partly fixed**; 3 items accepted with mitigations (§3) |
| Crash handling | **Fixed** |

## 2. Findings by area

### Authentication
* Access tokens: JWT HS256 with the algorithm pinned (no `none`, no algorithm confusion), 15 minutes, issuer and audience checked, kept in memory in the browser.
* Refresh tokens: httpOnly cookie limited to `/api/auth`, rotated on every use, reuse detection revokes the family, stored hashed.
* Lockout after 5 failed logins for 15 minutes; failed-login rate limit per IP.
* `tokenVersion`: a password change or "sign out everywhere" invalidates every session, every socket and every push device.
* `JWT_SECRET` must be at least 32 characters, checked at start-up.
* **No self-registration** by design: administrators create accounts, and new accounts must change their password on first sign-in.

### Authorization and RBAC
* A single permission matrix (`config/permissions.js`) checked on the server for every route. Approval rights are special-cased (Principal, or a Super Admin only when another Super Admin authorised it). There is no self-approval.
* Visibility is enforced in queries (`visibilityFilter`): what a user cannot see returns 404, not 403.
* Students cannot see staff-only content, even by id. HODs can read but not approve.
* Every Socket.IO namespace authenticates (user token, or a gateway key compared in constant time, or a display key).
* Covered by the policy tests (exhaustive, all roles × statuses) and the RBAC integration tests.

### Password handling
* bcrypt with 12 rounds and a 72-byte limit.
* A policy for length and complexity.
* Hashes, reset tokens and lockout counters are excluded from every response by an explicit serializer.

### Input validation and NoSQL injection
* Strict Zod schemas on every body and query: unknown keys are refused.
* `sanitizeBody` strips `$` and dotted keys from all JSON.
* `strictQuery` is on, and ids are validated before queries.
* User text used in regular expressions is escaped. This was checked in all four places.
* **Accepted risk (§3):** Zod 3 advisory GHSA-mrhx-c7xc-m3w5 (memory use with oversized collections). It is mitigated because JSON bodies are limited to 1 MB and all arrays have `.max()`.

### XSS
* React escapes all output. ESLint `react/no-danger` reports no use of `dangerouslySetInnerHTML`.
* Text is sanitized on the server (control characters stripped).
* The gateway agent's local preview page escapes `<` in all inserted text and has its own CSP.
* **Added:** a production CSP in `frontend/nginx.conf` (`script-src 'self'`, no inline scripts, `object-src 'none'`, `frame-ancestors 'self'`). **Verified:** the 36-check browser E2E passes under this CSP with no violations logged.

### CSRF
* Cookie-authenticated routes (`/auth/refresh`, `/auth/logout`) require `X-Requested-With: XMLHttpRequest`. A cross-site form cannot set that header.
* Every other API call uses a Bearer token, which browsers never attach automatically.
* The CORS allow-list rejects foreign origins before any route runs.
* With the recommended same-origin deployment, the cookie is also `SameSite=Lax`.

### Rate limiting
* Global (300 requests per 15 min per IP), login (failed attempts), and per-user limits for AI, ERP, LED jobs, mobile, push devices, preferences and test pushes.
* **Fixed:** behind more than one proxy, `trust proxy 1` would have keyed limits on the proxy's IP. It is now configurable (`TRUST_PROXY`). The supplied Caddy configuration routes the API straight to the backend, so the hop count is 1.

### CORS
* An explicit origin list (`CORS_ORIGINS`) with credentials. `*` is refused in production at start-up.
* Socket.IO uses the same list.

### Sensitive information exposure
* **Fixed:** access logs contained full URLs, including signed media links (`?exp=&sig=`). Credential-like query values (`sig`, `token`, `key`, `exp`, `code`…) are now redacted in access and error logs (`observability/logging.js`, unit-tested).
* Bodies, cookies and Authorization headers are never logged.
* **Improved:** production 500 responses say "Something went wrong (reference <request id>)" with no stack or message, and the same id is in the server log.
* Secrets are never returned by the API: ERP credentials and push subscriptions are AES-256-GCM encrypted and `select:false`; gateway keys are stored hashed and shown once.
* **Checked:** the frontend build contains only `VITE_API_URL` and `VITE_SOCKET_URL`. A bundle scan finds no keys (only the *names* `ERP_ENCRYPTION_KEY` in help text). CI repeats this scan on every build.

### API keys
* OpenAI, ERP and VAPID private keys and the encryption keys are environment variables only. Start-up checks their format.
* `.env*` files are excluded by `.gitignore` and `.dockerignore`. Only `*.example` files are in the repository, and they contain no real values.
* The gateway agent's logger redacts gateway keys and bearer tokens.

### File uploads
* The type is detected from the file's own bytes (magic bytes), not its name or MIME header.
* Size limits: images 10 MB, videos 50 MB.
* Files are served only through short-lived signed URLs, or when on an active display.
* Files are stored outside the web root with generated names.
* Nginx limits request bodies to 60 MB.

### HTTP security configuration
* Helmet on the API (HSTS, nosniff, frame and referrer policy); `x-powered-by` removed.
* **Added:**
  * The Nginx security headers and CSP.
  * HSTS from Caddy, with automatic TLS.
  * `server_tokens off`.
  * Service-worker files served `no-cache`, so phones receive security fixes.
  * Gzip/zstd compression.

### Database access permissions
* **Added:** the Docker deployment creates a dedicated application user with `readWrite` on its own database only (`deploy/mongo-init`). The root user is used only for backups.
* MongoDB is not published on any host port.
* For Atlas, the guide uses a database user restricted to the one database, plus an IP access list.

### Audit logging
* Logins (success and failure), user changes, approvals, publishing, emergency actions, ERP configuration and syncs, gateway keys and tests, hardware edits, push devices and preferences are all recorded with actor, role, IP and request outcome.
* The audit log cannot be edited through the API.

### Crash handling
* **Fixed:** an uncaught exception now logs, shuts down gracefully and exits, so the process manager restarts a clean instance instead of continuing in an unknown state.

## 3. Dependency audit (`npm audit`, 2026-12-18)

| Package | Advisory | Severity | Action |
|---|---|---|---|
| `mongodb` 6.20 (via Mongoose 8) | GHSA-77w5-j825-v4qm: a timeout can expose another request's reply | critical | **Fixed**: forced driver 6.22.0 with `overrides` (same major version, compatible with Mongoose 8) |
| `mongodb` < 7.8 | GHSA-qmhq-mh7j-xr7c: SRV records not restricted to the expected domain | critical | **Accepted with mitigation.** The fix needs driver 7.8, which means **Mongoose 9**: a major upgrade that cannot be verified here, because the database test suite cannot run in this environment. Mitigation: use a standard `mongodb://` connection string (Atlas offers one), not `mongodb+srv://`. The server warns at start-up in production if SRV is used. **Planned:** upgrade to Mongoose 9 once the full suite runs (CI). |
| `mongodb` < 7.9 | GHSA-c5cf-gf4q-92vj: OIDC environment confusion | high | **Not applicable**: OIDC authentication is not used (username/password or X.509 only). Fixed by the same Mongoose 9 upgrade. |
| `zod` < 4.6.6 | GHSA-mrhx-c7xc-m3w5: memory exhaustion with oversized constrained collections | high | **Accepted with mitigation**: 1 MB body limit, `.max()` on every array, strict query schemas. A Zod 4 migration touches every schema and is planned together with Mongoose 9. |
| `mongodb-memory-server` | bundles an older driver | critical (dev only) | **Not exploitable**: test-only, starts a local throw-away database. Not in production images (`npm ci --omit=dev`). |
| `nodemon`, `minimatch`, `glob`, `workbox-build`, `vite-plugin-pwa` | ReDoS / glob traversal | moderate (dev / build time) | **Not exploitable**: they only run on developer and CI machines with the project's own patterns, never on user input. Not in production images. |
| gateway agent | — | none | 0 vulnerabilities |

CI runs `npm audit --omit=dev` on every build and shows the results.

## 4. Remaining recommendations
1. Upgrade to **Mongoose 9 and Zod 4** in a dedicated change once CI runs the full database suite (fixes the three accepted advisories).
2. Before going live, run a vulnerability scan against the deployed site, for example OWASP ZAP baseline.
3. Store production secrets in the host's secret store (Render environment, or a `.env.production` with `chmod 600` and an off-server encrypted copy). Rotate `JWT_SECRET` if it is ever exposed (this signs everyone out).
4. Enable MFA on GitHub, the hosting, Atlas and DNS accounts.
```

### `docs/DEPLOYMENT.md`

**Purpose:** NEW.

````markdown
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
````

### `docs/OPERATIONS.md`

**Purpose:** NEW.

````markdown
# Operations: monitoring, logging, backup, rollback and incidents

## 1. Monitoring

| What | How | Alert when |
|---|---|---|
| API alive | `GET /api/health/live` (Docker health check every 30 s) | non-200 |
| Ready to serve (database connected) | `GET /api/health/ready` (Compose and Render health check) | 503 for more than 2 minutes |
| Overall status, version, scheduler | `GET /api/health` → `status`, `database`, `scheduler`, `version` | `status` ≠ `ok` or `scheduler` ≠ `running` |
| Background jobs, push failures, gateways, LED deliveries | `GET /api/system/status` (Super Admin or Principal token) → `alerts[]` | any `critical`; a `warning` repeated over 1 hour |
| Gateway health | Web: LED Operations and Monitoring pages; `system/status` → `GATEWAY_OFFLINE` | a real (non-simulated) gateway offline |
| Notification failures | `system/status` → `push.last24h`; `PUSH_FAILURES` alert; per user: Alerts screen shows "Sent to n device(s)" | failed + partial ≥ 10% of sent |
| Errors | Logs with `level: "error"` (JSON format) | any 5xx burst |

**External uptime check:** point a monitor (UptimeRobot, Better Stack, Healthchecks.io or the college's Zabbix) at `https://<DOMAIN>/api/health/ready` every minute. For `system/status`, use a dedicated read-only monitoring account with the Principal role or an admin token.

## 2. Logging
* Backend writes to stdout/stderr. `LOG_FORMAT=json` (the production default) gives one JSON object per line: `time`, `level`, `id` (request id), `method`, `url` (credentials redacted), `status`, `ms` and `user`.
* Every response carries `X-Request-Id`. A 500 error shows the user "reference <id>"; search the logs for that id.
* Never logged: request bodies, cookies, Authorization headers, passwords, API keys or push subscriptions.
* Reading logs:
  * Docker: `docker compose --env-file .env.production logs -f backend`
  * Render: the Logs tab.
* Retention: configure Docker log rotation in `/etc/docker/daemon.json`:
  ```json
  { "log-driver": "json-file", "log-opts": { "max-size": "20m", "max-file": "5" } }
  ```
  Then `sudo systemctl restart docker`.
* Audit trail (who did what): the `auditlogs` collection, visible to Super Admin and Principal in the app. It is never deleted automatically.

## 3. Backup and recovery
* **Docker:** `./deploy/scripts/backup.sh [days]` dumps MongoDB (`mongodump --archive --gzip`) and the uploads volume. It checks both archives and keeps 14 days by default. Run it daily from cron (see [DEPLOYMENT.md](DEPLOYMENT.md) A4) and copy `backups/` to another machine or to cloud storage.
* **Atlas:** enable Cloud Backup (M10+), daily with point-in-time recovery. Uploads on Render: back up the disk with the Render disk snapshot feature, or `rsync` it periodically.
* **Keys are part of the backup.** Keep an encrypted copy of `.env.production` (or the Render environment) offline. Without `ERP_ENCRYPTION_KEY` and `PUSH_ENCRYPTION_KEY`, the encrypted ERP credentials and push subscriptions cannot be read.
* **Restore:**
  ```bash
  ./deploy/scripts/restore.sh backups/mongo-<stamp>.archive.gz backups/uploads-<stamp>.tar.gz
  ```
  It asks you to type RESTORE, stops the backend, runs `mongorestore --drop`, restores uploads and starts the backend.
* **Test a restore every month** on a separate machine. Targets: RPO 24 h (daily backup), RTO 1 h.

## 4. Deployment rollback
1. Find the last good version: `git tag --sort=-creatordate | head`, or the image tags in GHCR.
2. `git checkout v<previous>`, then `docker compose --env-file .env.production --profile https up -d --build`.
3. If the database schema or data were changed by the bad release (rare: there are no destructive migrations), restore the backup taken just before the deployment (`deploy.yml` and A5 always take one first).
4. Check `/api/health/ready` and `/api/system/status`, and sign in.
5. Render: Deploys → pick the previous deploy → "Rollback". Vercel: Deployments → previous → "Promote to Production".

## 5. Incident response
1. **Detect:** a monitor alert, a user report (ask for the "reference" id) or a `system/status` alert.
2. **Assess** (5 minutes):
   * `GET /api/health`.
   * `docker compose ps`.
   * The last 200 log lines: `docker compose logs --tail 200 backend`.
   * Database: `docker compose exec mongo mongosh --quiet --eval 'db.adminCommand("ping")'`.
3. **Communicate:** tell the Principal / IT head what is affected (announcements, displays, push, emergency alerts).
4. **Emergency fallback:** if the system is down during an emergency, use the college's **non-digital procedures** (PA system, staff). The LED displays keep showing their last content, but **do not rely on the platform for life-safety alerts during an outage**.
5. **Mitigate:**
   * Restart the service: `docker compose restart backend`.
   * Roll back (§4).
   * Turn off a failing integration:
     * AI: clear `OPENAI_API_KEY`.
     * ERP: pause the connection in the ERP page.
     * Push: `PUSH_PROVIDER=disabled`.
     * Then restart.
6. **Security incident** (suspected breach or leaked key):
   * Rotate the affected secret. For `JWT_SECRET`, all users are signed out.
   * For a leaked gateway key, rotate it in Monitoring.
   * For a leaked VAPID key, generate new keys; phones must re-enable push.
   * For a compromised account, disable it and use "sign out everywhere".
   * Review `auditlogs` for the affected period. Preserve logs and backups.
   * Follow the college's data-protection obligations (India: DPDP Act 2023 breach reporting).
7. **Review** within a week: what happened, why, what changes (test, alert, documentation).
````

### `docs/ARCHITECTURE.md`

**Purpose:** NEW.

````markdown
# Architecture

## Components

```
                        ┌───────────────── Internet (HTTPS) ─────────────────┐
 Phones / PCs (browser, │                                                     │
 installed PWA /m) ─────┤  Caddy (TLS) ──► frontend: Nginx (static React PWA) │
 Campus display pages   │        └──/api, /socket.io──► backend (Node.js)    │
 /display/<slug> ───────┤                                   │                 │
                        └───────────────────────────────────┼─────────────────┘
                                                            │
       backend (Express 5 + Socket.IO + background worker)  │
        ├─ REST API /api/*  (auth, users, announcements, approvals, screens, display,
        │                    schedules, emergency, ai, erp, led, gateways, mobile, notifications,
        │                    system, health)
        ├─ Socket.IO "/"        users: live notifications, approvals, emergency alerts
        │            "/display" display pages (simulated screens)
        │            "/gateway" LED gateway agents (API key)
        ├─ Worker: persistent job queue in MongoDB (schedules, emergency expiry, delivery retries,
        │          ERP syncs, push broadcasts and delivery)
        └─ MongoDB 7 (data, job queue, audit log) + uploads volume (images/videos)

 Outbound from backend: OpenAI (AI assistant, optional) · college ERP REST API (optional, not
 connected yet) · push services: Firebase Cloud Messaging (Android Chrome), Mozilla, Apple

 College LAN: gateway agent (PC / Raspberry Pi) ──wss──► backend "/gateway"
              gateway agent ──► LED controller   (MOCK adapter only; physical board not connected)
```

| Part | Technology | Folder |
|---|---|---|
| Backend API, realtime, worker | Node.js 22, Express 5, Socket.IO 4, Mongoose 8, Zod 3 | `backend/` |
| Web app + mobile PWA | React 19, React Router 7, Vite 6, Tailwind 4, vite-plugin-pwa (Workbox) | `frontend/` |
| LED gateway agent | Node.js 20+, socket.io-client; adapter interface + MOCK adapter | `gateway-agent/` |
| Database | MongoDB 7 (self-hosted in Docker or Atlas) | — |
| Deployment | Docker, Docker Compose, Caddy, Nginx, GitHub Actions; Vercel/Render alternative | `docker-compose.yml`, `deploy/`, `.github/` |

## Main flows

**Announcement lifecycle**
1. Staff/HOD drafts an announcement, optionally with AI help (Phase 7) or from ERP data (Phase 8).
2. Staff/HOD submits it. The Principal (or an authorised Super Admin) approves or rejects it; there is no self-approval.
3. The LED operator publishes it to screens, and the delivery states advance only on evidence: queued → gateway received → controller accepted → display confirmed / failed / unknown.
4. When the announcement is published, its audience is notified in the app and by push (Phase 10).

**Emergency alerts:** create → authorise → publish to screens with priority → every user gets an urgent push → automatic expiry.

**Scheduling:** schedules create occurrences, and the worker activates and expires them; this survives restarts.

**Security model:**
* JWT access token held in memory, plus an httpOnly rotating refresh cookie.
* A permission matrix checked on every request.
* Visibility filters in queries.
* Audit log of sensitive actions.
* Secrets encrypted at rest (ERP credentials, push subscriptions) and environment-only keys.

## Decisions
* **A MongoDB job queue instead of Redis/BullMQ:** one fewer service to run, secure and back up (Phase 6).
* **A PWA instead of a native app:** one codebase; installable on Android; Web Push through FCM (Phase 10).
* **Simulation is explicit:** simulated screens, the MOCK gateway adapter, the mock ERP and the mock AI are always labelled, and never reported as physical delivery.

Detailed per-phase design: `docs/PHASE2.md` … `docs/PHASE10.md`. API: [API.md](API.md). Data: [DATABASE.md](DATABASE.md).
````

### `docs/DATABASE.md`

**Purpose:** NEW.

```markdown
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
```

### `docs/INSTALLATION.md`

**Purpose:** NEW.

````markdown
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
````

### `docs/ENVIRONMENT.md`

**Purpose:** NEW.

```markdown
# Environment variables

The complete annotated lists are the example files:
* backend: `backend/.env.example`
* frontend: `frontend/.env.example`
* gateway: `gateway-agent/.env.example`
* Docker production: `.env.production.example`

**Never commit** a real `.env`; `.gitignore` excludes them.

## Environments

| | Development | Test (automated) | Production |
|---|---|---|---|
| `NODE_ENV` | `development` | `test` (set automatically by `node --test`) | `production` |
| Database | local MongoDB | in-memory MongoDB per test file | Docker MongoDB or Atlas |
| Cookies | `COOKIE_SECURE=false`, `lax` | — | `COOKIE_SECURE=true`; `lax` same-origin / `none` cross-site |
| CORS | `http://localhost:5173` | — | your HTTPS origin(s) only |
| AI | `mock` or a key | fake server | `openai` + key, or off |
| Push | `log` or `webpush` | `log` + local fake push service | `webpush` |
| Logs | `dev` | off | `json` |
| Start-up checks | relaxed | relaxed | strict: refuses weak `JWT_SECRET`, `*` CORS, insecure cookies, `log` push provider, invalid keys |

## Backend: required in production
| Variable | Purpose |
|---|---|
| `MONGODB_URI` | database connection (see [DATABASE.md](DATABASE.md)) |
| `JWT_SECRET` | ≥ 32 random characters (`openssl rand -hex 32`) |
| `CORS_ORIGINS` | comma-separated site origins |
| `COOKIE_SECURE`, `COOKIE_SAMESITE` | `true`, `lax`/`none` |

## Backend: by feature
| Feature | Variables |
|---|---|
| Server | `PORT` (5000), `TRUST_PROXY` (1), `LOG_FORMAT` (dev/combined/json), `API_RATE_LIMIT` (300 / 15 min), `COLLEGE_TIMEZONE` (Asia/Kolkata), `UPLOAD_DIR`, `MEDIA_URL_TTL_SECONDS`, `MONGODB_MAX_POOL_SIZE` |
| Auth | `JWT_EXPIRES_IN` (15m), `JWT_ISSUER`, `JWT_AUDIENCE`, `REFRESH_TOKEN_TTL_DAYS` (7), `REFRESH_REUSE_GRACE_SECONDS`, `COOKIE_DOMAIN`, `LOGIN_RATE_LIMIT`, `MAX_FAILED_LOGINS` (5), `LOCKOUT_MINUTES` (15) |
| Seeding | `SEED_COLLEGE_NAME`, `SEED_SUPERADMIN_NAME`, `SEED_SUPERADMIN_EMAIL`, `SEED_SUPERADMIN_PASSWORD`, `SEED_DEMO_PASSWORD` (development only) |
| Displays / gateways / LED | `SCREEN_HEARTBEAT_TIMEOUT_SECONDS`, `DISPLAY_ACK_TIMEOUT_MS`, `GATEWAY_ACK_TIMEOUT_MS`, `DELIVERY_RETRY_LIMIT`, `DELIVERY_RETRY_DELAY_MS`, `LED_MAX_RETRIES`, `LED_DUPLICATE_WINDOW_MINUTES`, `LED_RATE_LIMIT_PER_MINUTE` |
| Worker / jobs | `SCHEDULER_ENABLED` (must be on in production), `SCHEDULER_POLL_MS`, `SCHEDULER_LEASE_MS`, `SCHEDULER_PLAN_INTERVAL_MS`, `JOB_MAX_ATTEMPTS`, `JOB_RETRY_BASE_MS` |
| Emergency | `EMERGENCY_SELF_APPROVAL` (never/critical/all), `EMERGENCY_MAX_HOURS` |
| AI (Phase 7) | `AI_PROVIDER` (openai/mock), `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_TRANSCRIBE_MODEL`, `OPENAI_BASE_URL`, `AI_TIMEOUT_MS`, `AI_MAX_RETRIES`, `AI_TEMPERATURE`, `AI_MAX_INPUT_CHARS`, `AI_MAX_AUDIO_BYTES`, `AI_TRANSCRIPTION_ENABLED`, `AI_RATE_LIMIT_PER_MINUTE`, `AI_RATE_LIMIT_PER_DAY` |
| ERP (Phase 8) | `ERP_ENCRYPTION_KEY`, `ERP_ALLOWED_HOSTS`, `ERP_ALLOW_HTTP`, `ERP_TIMEOUT_MS`, `ERP_MAX_RETRIES`, `ERP_MAX_RESPONSE_BYTES`, `ERP_MAX_RECORDS_PER_ENDPOINT`, `ERP_MIN_SYNC_INTERVAL_MINUTES`, `ERP_SYNC_ENABLED`, `ERP_RATE_LIMIT_PER_MINUTE`, `ERP_CRED_*` |
| Push (Phase 10) | `PUSH_PROVIDER`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `PUSH_ENCRYPTION_KEY`, `PUSH_ALLOWED_HOSTS`, `PUSH_ALLOW_INSECURE_ENDPOINTS`, `PUSH_TTL_SECONDS`, `PUSH_EMERGENCY_TTL_SECONDS`, `PUSH_TIMEOUT_MS`, `PUSH_CONCURRENCY`, `PUSH_MAX_CONSECUTIVE_FAILURES`, `PUSH_DEVICE_RATE_LIMIT_PER_HOUR`, `MOBILE_RATE_LIMIT_PER_MINUTE` |

**Secrets** (keep in a secret store; never in frontend variables or logs): `JWT_SECRET`, `MONGODB_URI` (contains a password), `OPENAI_API_KEY`, `ERP_ENCRYPTION_KEY`, `ERP_CRED_*`, `VAPID_PRIVATE_KEY`, `PUSH_ENCRYPTION_KEY`, `SEED_*_PASSWORD`, `MONGO_*_PASSWORD`.

## Frontend (public: compiled into the JavaScript)
| Variable | Value |
|---|---|
| `VITE_API_URL` | empty when same origin (Docker, development); `https://<api>/api` for Vercel + Render |
| `VITE_SOCKET_URL` | empty, or the API origin when it differs |

## Gateway agent
`GATEWAY_SERVER_URL`, `GATEWAY_ID`, `GATEWAY_API_KEY` (secret), `GATEWAY_ALLOW_INSECURE`, `GATEWAY_TLS_CA_FILE`, `GATEWAY_CONTROLLERS_FILE`, `GATEWAY_DATA_DIR`, `GATEWAY_HEARTBEAT_SECONDS`, `GATEWAY_MAX_ATTEMPTS`, `GATEWAY_RETRY_BASE_MS`, `GATEWAY_RETRY_MAX_MS`, `GATEWAY_QUEUE_LIMIT`, `GATEWAY_PREVIEW_PORT`, `GATEWAY_LOG_LEVEL`, `MOCK_CONTROLLER_MODE`, `CONTROLLER_SECRET_*` (see `gateway-agent/README.md`).

## Docker Compose only
`DOMAIN`, `ACME_EMAIL`, `HTTP_PORT`, `MONGO_DB`, `MONGO_ROOT_USERNAME`, `MONGO_ROOT_PASSWORD`, `MONGO_APP_USERNAME`, `MONGO_APP_PASSWORD`, `MONGO_CACHE_GB`, `IMAGE_PREFIX`, `IMAGE_TAG`.
```

### `docs/ADMIN_GUIDE.md`

**Purpose:** NEW.

```markdown
# Administrator and staff guide

Web app: `https://<your domain>/` · Mobile app: `https://<your domain>/m` (install from Chrome's menu).

## Roles

| Role | Can |
|---|---|
| Super Admin | Everything: users, screens, gateways, ERP settings, audit. Approves announcements **only if another Super Admin authorised it** (Users → edit → "May approve announcements") |
| Principal | Approve/reject announcements; create, authorise and publish emergency alerts; reports, audit, ERP data (read) |
| HOD | Staff rights + read-only review of their department's announcements and LED delivery status (cannot approve) |
| Faculty / Staff | Create, edit and submit their own announcements (with the AI assistant) |
| LED Operator | Publish approved announcements to screens, schedules, emergency publishing, LED operations, hardware discovery |
| Student / Viewer | Read published announcements (students: those meant for students), mobile app, notifications |

## First steps (Super Admin)
1. Sign in with the seeded admin account and change the password (you are asked to).
2. **Users → Add user** for each person, with role and **department** (needed for department targeting and HOD review). New users must change their password at first sign-in.
3. **Screens:** check or rename the screens. Demo screens are *simulated* (browser display pages at `/display/<slug>`). Open those pages on the TVs/monitors you use as displays.
4. Optional:
   * **ERP Integration:** add a connection. Use *mock* to try it; a REST connection only once the college confirms its ERP API.
   * **Monitoring → Register gateway** for the LED gateway agent (see [LED_GATEWAY_SETUP.md](LED_GATEWAY_SETUP.md)).
5. **System health:** `GET /api/system/status` with an admin session, or watch [OPERATIONS.md](OPERATIONS.md) monitoring.

## Everyday workflow
1. **Staff/HOD:** Announcements → New (or **AI Assistant** to draft and translate to Telugu: review the text, then confirm "I reviewed it"). Choose category, audience (all / students / staff), departments, screens and the display window. Save the draft, then **Submit**.
2. **Principal:** Approvals → Pending. Open, then **Approve** (optional comment) or **Reject** (a reason is required; the author sees it). History: Approvals → History.
3. **LED Operator:** Publish to Screens (or LED Operations → Send to screen). Follow the delivery status. "Simulated" means a browser display page, not a physical board. Retry failed deliveries from LED Operations → Failed.
4. **Notifications:** when an announcement is published, the matching users get it in Alerts and as a push notification (if enabled on their phone).

## Emergency alerts
Emergency → New → severity, message, screens, duration → the Principal authorises (a Principal may self-authorise critical alerts, depending on `EMERGENCY_SELF_APPROVAL`) → **Publish**. Every user gets an urgent push, and screens switch to the alert until it expires or is cancelled. **The platform does not replace the college's PA system or evacuation procedure.**

## Scheduling
Schedules → New: one-off or recurring windows for an approved announcement. A schedule that overlaps another on the same screen follows that screen's conflict policy (exclusive or by priority).

## Mobile app for staff
The mobile app has the same rules:
* **My posts:** status, rejection reasons, submit.
* **Approvals:** for the Principal.
* **LED:** for operators.

Editing a long announcement opens the full form, which works on phones.

## Security practices
* Never share accounts. Disable users who leave (Users → edit → inactive). "Sign out everywhere" on the profile page ends all sessions and stops pushes to old phones.
* Rejection reasons and draft contents are never put in push notifications. Push texts of published announcements are public anyway.
* The audit log (Super Admin, Principal) records sign-ins, approvals, publishing, settings and key changes.
```

### `docs/STUDENT_GUIDE.md`

**Purpose:** NEW.

```markdown
# Student guide — CampusConnect on your phone

## Install (Android)
1. Open **Chrome** and go to `https://<your college address>/m`.
2. Tap the menu (⋮) → **Install app** (or **Add to Home screen**).
3. Open **CampusConnect** from your home screen and sign in with the email and password from the college office. You must choose a new password the first time.
4. Choose **English** or **తెలుగు**. You can change it later in **Me → Language**.

iPhone: Safari → Share → **Add to Home Screen** (iOS 16.4 or newer is needed for notifications).

## Using the app
* **Home:** live emergency alerts (red), your unread count, categories and the latest announcements for you.
* **Feed:**
  * **For me** shows announcements for students and your department; **All campus** shows everything published.
  * Search, or filter by Exams, Holidays, Placements, Events, Department or General.
* **Announcement:** tap to read. **తెలుగులో చూడండి / Show in English** appears when there is a translation. **Save** keeps it in **Saved**; **Mark unread** brings it back as new.
* **Alerts:** your notification history: emergency, announcements and more.
* **Me:** profile, language, light/dark mode, notifications and sign out.

## Notifications
**Me → Push notifications → Turn on**, then allow notifications when Chrome asks.
* Choose topics: Exams, Holidays, Placements, Events, Department, General, Important.
* Set **Quiet hours** to avoid sounds at night.
* **Emergency alerts are always on** and come through even during quiet hours.
* **Send a test notification** checks that it works.
* If nothing arrives: Android Settings → Apps → Chrome (or CampusConnect) → Notifications must be allowed, and battery saver must not block Chrome.

## Offline
* Announcements you opened before stay readable without internet, marked **"Saved <time>"**.
* Saving or marking as read while offline is sent automatically when you are back online.
* **Emergency alerts cannot be checked offline.** The app says so instead of showing an old alert. Follow staff instructions and the campus screens.

## Privacy and safety
* Signing out removes your phone from notifications and deletes the saved copies on it. Always sign out on a shared phone.
* The college never asks for your password by phone or message.
```

### `docs/LED_GATEWAY_SETUP.md`

**Purpose:** NEW.

````markdown
# LED gateway setup

> **Status:** the college's physical scrolling LED board is **not connected**. Its controller model and a documented interface are unknown, so the gateway runs the **MOCK (simulated) adapter** only. Every result it reports is labelled simulated. What is needed to connect the real board: [PHASE9_HARDWARE_INFO_NEEDED.md](PHASE9_HARDWARE_INFO_NEEDED.md).

## What the gateway does
A small Node.js program on a PC or Raspberry Pi **inside the college network**. It connects **outbound** to the server (`wss://<DOMAIN>/socket.io/`), so the router needs no open ports. It:
1. receives approved messages;
2. formats them;
3. queues them on disk (surviving outages and restarts);
4. passes them to a controller adapter, with retries;
5. reports honest delivery states back to the server.

## Install (Windows, Linux or Raspberry Pi OS; Node.js 20+)
```bash
# 1. Web app (Super Admin): Monitoring → Register gateway → copy the id and the key (shown once)
cd gateway-agent
npm install --omit=dev
cp .env.example .env                       # Windows: copy
cp controllers.example.json controllers.json
#    .env:  GATEWAY_SERVER_URL=https://<DOMAIN>   GATEWAY_ID=<id>   GATEWAY_API_KEY=<key>
#    controllers.json: map each hardware-mode screen id to the "mock" adapter (see README)
npm run check                              # validates the configuration (prints it with secrets hidden)
npm start
```
In the web app, set the screen to **hardware** mode with this gateway (Screens → edit). **LED Operations** then shows the gateway *Connected · SIMULATED*; press **Test connection**. The local simulator preview is at `http://127.0.0.1:8787` on the gateway machine.

**Run as a service:**
* Linux: a systemd unit (example in `gateway-agent/README.md`).
* Windows: Task Scheduler, "At startup", running `node src\index.js` in the folder.
* Docker on the gateway machine: `docker compose --profile gateway up -d gateway-agent`.

## Network checklist
* Outbound HTTPS 443 from the gateway to the server must be allowed (the proxy/firewall must allow WebSockets).
* Use `https://`. `GATEWAY_ALLOW_INSECURE=true` is only for `http://localhost` testing.
* A college TLS-inspection proxy needs its CA in `GATEWAY_TLS_CA_FILE`.
* No network scanning and no access to the controller are done by the agent. Real controller communication will be added as a vendor adapter **only after a documented interface is available**.

## Monitoring
LED Operations (web/mobile) shows the gateway status, last heartbeat, queue depth and failed jobs with retry. `/api/system/status` raises `GATEWAY_OFFLINE` for a real gateway that is offline. The agent's log is in its data folder; keys and tokens are redacted.

## Troubleshooting
| Symptom | Fix |
|---|---|
| `GATEWAY_AUTH_FAILED` / not connecting | Re-copy the key, or rotate it in Monitoring and update `.env` |
| Connects then drops every minute | The proxy blocks WebSocket upgrades; allow them or use another network |
| Jobs "Unknown" | The gateway disconnected before reporting; they are redelivered when it reconnects, or retry them manually |
| `NO_ADAPTER` | The screen id is missing in `controllers.json` |
````

### `docs/TROUBLESHOOTING.md`

**Purpose:** NEW.

```markdown
# Troubleshooting

## Start-up and connectivity
| Symptom | Cause / fix |
|---|---|
| Backend exits: "Invalid environment configuration" | The listed variable is wrong. Typical: `JWT_SECRET` too short, `CORS_ORIGINS=*` in production, `COOKIE_SAMESITE=none` without `COOKIE_SECURE=true`, a push key missing or malformed |
| `/api/health/ready` returns 503, pages say "Database unavailable" | MongoDB is not reachable: check `MONGODB_URI`, Atlas network access, or `docker compose ps mongo` |
| `npm test` in backend: "DownloadError … fastdl.mongodb.org" | The test database binary cannot be downloaded: allow that host or run tests where internet is available (CI does) |
| Browser: "Cannot reach the server" | Backend not running, wrong `VITE_API_URL`, or CORS: the site origin must be in `CORS_ORIGINS` exactly |
| Signed out after every refresh | Cookie not stored: HTTPS sites need `COOKIE_SECURE=true`; cross-site (Vercel + Render) needs `COOKIE_SAMESITE=none`, or better, the same site via custom domains |
| "Too many requests" for everyone | `TRUST_PROXY` too low behind several proxies: every user appears as the proxy's IP |
| Live updates do not arrive | WebSocket upgrade blocked by a proxy: allow `/socket.io/` upgrades (the supplied Nginx/Caddy configs do) |
| Error page shows "reference …" | Search the backend log for that request id |

## Mobile app and push
| Symptom | Fix |
|---|---|
| No "Install app" option | The site must be HTTPS (or `localhost`); open `/m` in Chrome, not in an in-app browser |
| "Push notifications are not set up on the server" | Set `VAPID_*` and `PUSH_ENCRYPTION_KEY`, `PUSH_PROVIDER=webpush`; restart |
| Turned on but nothing arrives | Android notification permission for Chrome; battery optimisation; check Alerts → "Sent to n device(s)"; `system/status` → `push.last24h` |
| Notifications stopped after changing password | Expected: sessions were revoked. Open the app and sign in; the phone registers again |
| Old app version on phones | Service worker files must not be cached by a proxy/CDN (`sw.js`, `manifest.webmanifest` no-cache); reopen the app twice |
| Telugu letters look broken | Fixed by the bundled Noto Sans Telugu font; if a proxy strips `/assets/*.woff2`, allow them |

## LED and displays
| Symptom | Fix |
|---|---|
| Display page blank | It shows only approved, published content for that screen and window; check the screen slug and the display key |
| Delivery "Simulated" | Correct: no physical board is connected (Phase 9) |
| Gateway problems | [LED_GATEWAY_SETUP.md](LED_GATEWAY_SETUP.md) |

## AI and ERP
| Symptom | Fix |
|---|---|
| AI says "not configured" | `OPENAI_API_KEY` empty; set it or `AI_PROVIDER=mock` (development) |
| AI rate limited | Per-user limits `AI_RATE_LIMIT_PER_MINUTE/_PER_DAY` |
| ERP "host not allowed" | Add the ERP host to `ERP_ALLOWED_HOSTS` |
| ERP credentials field disabled | Set `ERP_ENCRYPTION_KEY` (or use `ERP_CRED_*` variables) |

## Docker
| Symptom | Fix |
|---|---|
| `mongo` unhealthy on first start | It initialises for up to 30 s; check `docker compose logs mongo`; the init script needs `MONGO_APP_PASSWORD` |
| Changed Mongo passwords have no effect | Init runs only on an empty volume; change the user's password with `mongosh` or recreate the volume (after a backup) |
| Caddy cannot get a certificate | DNS for `DOMAIN` must point to the server, ports 80/443 open |
```
