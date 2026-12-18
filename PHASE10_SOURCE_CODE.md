# Smart Campus LED Platform (CampusConnect AI) — Phase 10 Source Code

Every file that is **new or changed** in Phase 10, with its exact path, purpose and complete source. Files not listed are unchanged from Phases 1–9. Lock files are in the zip but not listed. Screenshots are in docs/screenshots/phase10/ (in the zip).

> Push notifications have **not** been tested on a physical phone; see docs/PHASE10.md §6 and §11.

---

## Backend — configuration

### `backend/package.json`

**Purpose:** UPDATED. Version 0.10.0; web-push dependency; push:keys and verify:phase10 scripts.

```json
{
  "name": "smart-campus-led-backend",
  "version": "0.10.0",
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
  }
}
```

### `backend/.env.example`

**Purpose:** UPDATED. Phase 10 push notification settings.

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
```

### `backend/src/config/env.js`

**Purpose:** UPDATED. env.push block and start-up checks (keys, subject, encryption key, no log provider in production).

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

### `backend/src/config/constants.js`

**Purpose:** UPDATED. Student and HOD roles, announcement_new notification type, push topics, push statuses, providers.

```javascript
// Single source of truth for enums shared by models, validation and (later) the frontend.

export const ROLES = Object.freeze({
  SUPER_ADMIN: 'super_admin',
  PRINCIPAL: 'principal',
  STAFF: 'staff', // Faculty / Staff (was "faculty" in Phase 1 — see scripts/migrate-phase2.js)
  LED_OPERATOR: 'led_operator',
  VIEWER: 'viewer',
  // Phase 10: mobile users
  STUDENT: 'student',
  HOD: 'hod', // Head of Department
});
export const ROLE_VALUES = Object.values(ROLES);

export const ROLE_LABELS = Object.freeze({
  super_admin: 'Super Admin',
  principal: 'Principal',
  staff: 'Faculty / Staff',
  led_operator: 'LED Operator',
  viewer: 'Viewer',
  student: 'Student',
  hod: 'Head of Department',
});

export const ANNOUNCEMENT_CATEGORIES = Object.freeze([
  'examination',
  'holidays',
  'college_events',
  'placements',
  'department_notices',
  'general',
  'emergency',
]);

// Phase 3: "pending_approval" was renamed to "pending" and "archived" removed
// (see scripts/migrate-phase3.js).
export const ANNOUNCEMENT_STATUS = Object.freeze({
  DRAFT: 'draft',
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  SCHEDULED: 'scheduled',
  PUBLISHED: 'published',
  EXPIRED: 'expired',
});
export const ANNOUNCEMENT_STATUS_VALUES = Object.values(ANNOUNCEMENT_STATUS);

// Statuses an author may still edit or delete.
export const EDITABLE_STATUSES = Object.freeze(['draft', 'rejected']);
// Statuses that expire automatically once endAt has passed.
export const EXPIRABLE_STATUSES = Object.freeze(['pending', 'approved', 'scheduled', 'published']);
// Statuses visible to roles that may see approved content (e.g. LED operator).
export const APPROVED_OR_LATER = Object.freeze(['approved', 'scheduled', 'published']);

export const TEXT_CONTENT_TYPES = Object.freeze(['scrolling_text', 'static_text']);
export const MEDIA_CONTENT_TYPES = Object.freeze(['image', 'video']);

export const PRIORITIES = Object.freeze(['low', 'normal', 'high', 'emergency']);
// Numeric weight used for ordering (higher shows first)
export const PRIORITY_WEIGHT = Object.freeze({ low: 1, normal: 2, high: 3, emergency: 100 });

export const CONTENT_TYPES = Object.freeze(['scrolling_text', 'static_text', 'image', 'video']);
export const ANIMATIONS = Object.freeze(['none', 'scroll_left', 'scroll_right', 'fade', 'blink']);

// Publishing delivery states. A backend 200 OK is NOT physical display confirmation.
// Phase 5: "sent_to_gateway" renamed to "gateway_received" — it is only set when the gateway
// ACKNOWLEDGES receipt (see scripts/migrate-phase5.js).
export const DELIVERY_STATES = Object.freeze({
  QUEUED: 'queued',
  GATEWAY_RECEIVED: 'gateway_received',
  ACCEPTED_BY_CONTROLLER: 'accepted_by_controller',
  DISPLAY_CONFIRMED: 'display_confirmed',
  FAILED: 'failed',
  UNKNOWN: 'unknown',
});
export const DELIVERY_STATE_VALUES = Object.values(DELIVERY_STATES);

// ---------------- Phase 5: screen registry & display engine ----------------
export const SCREEN_TYPES = Object.freeze(['outdoor_led', 'indoor_led', 'scrolling_board', 'digital_notice']);
export const CONNECTION_TYPES = Object.freeze(['simulated', 'lan', 'wifi', 'usb', 'rs485', 'cellular', 'other']);
export const ORIENTATIONS = Object.freeze(['landscape', 'portrait']);
// Operational status set by administrators (separate from measured connectivity).
export const DISPLAY_STATUSES = Object.freeze(['active', 'maintenance', 'disabled']);
export const FONT_FAMILIES = Object.freeze(['led_mono', 'sans', 'serif', 'condensed', 'rounded']);
export const TRANSITIONS = Object.freeze(['none', 'fade', 'slide_left', 'slide_up', 'zoom']);
export const TEMPLATES = Object.freeze([
  'none',
  'exam_notice',
  'holiday',
  'event',
  'placement',
  'department_notice',
  'emergency_alert',
]);
export const DISPLAY_CONTENT_STATUSES = Object.freeze(['active', 'superseded', 'removed', 'expired']);
export const MEDIA_PURPOSES = Object.freeze(['announcement', 'logo']);

export const CONNECTION_STATUS = Object.freeze(['online', 'offline', 'unknown']);

// "simulated" = rendered in the browser simulator only. "hardware" = real controller via a gateway adapter.
export const INTEGRATION_MODES = Object.freeze(['simulated', 'hardware']);

// Controller brand is informational metadata. An adapter exists ONLY for "simulated" until
// a vendor's documented API/SDK/protocol is obtained and an adapter is written for it.
export const CONTROLLER_BRANDS = Object.freeze(['simulated', 'unknown', 'novastar', 'colorlight', 'huidu', 'linsn', 'onbon', 'other']);
export const CONTROLLER_PROTOCOLS = Object.freeze([
  'simulated',
  'unknown',
  'lan_http',
  'lan_tcp',
  'vendor_sdk',
  'usb_file', // USB stick / file copy only — requires technician-assisted workflow
  'other',
]);

export const GATEWAY_TYPES = Object.freeze(['simulated', 'raspberry_pi', 'pc', 'other']);

export const MEDIA_KINDS = Object.freeze(['image', 'video']);
export const ALLOWED_MEDIA_MIME = Object.freeze({
  'image/jpeg': 'image',
  'image/png': 'image',
  'image/webp': 'image',
  'image/gif': 'image',
  'video/mp4': 'video',
  'video/webm': 'video',
});

export const APPROVAL_ACTIONS = Object.freeze(['submitted', 'approved', 'rejected', 'resubmitted', 'emergency_authorized', 'withdrawn']);

export const NOTIFICATION_TYPES = Object.freeze([
  'announcement_submitted',
  'announcement_approved',
  'announcement_ready_to_publish',
  'announcement_rejected',
  'announcement_published',
  'publish_failed',
  'screen_offline',
  'screen_online',
  'emergency_alert',
  'system',
  // Phase 6
  'schedule_activated',
  'schedule_failed',
  'emergency_pending',
  'emergency_approved',
  'emergency_rejected',
  'emergency_published',
  'emergency_cancelled',
  'emergency_failed',
  // Phase 8
  'erp_sync_failed',
  'erp_drafts_created',
  // Phase 9
  'led_delivery_failed',
  // Phase 10: a published announcement that matches the user's audience and department
  'announcement_new',
]);

// ---------------- Phase 8: ERP integration ----------------
/** Kinds of ERP data the platform understands (each has its own validation schema). */
export const ERP_DATA_TYPES = Object.freeze(['exam', 'calendar', 'holiday', 'placement', 'department', 'event', 'announcement']);
/** Types that can become announcement drafts (department records are reference data only). */
export const ERP_ANNOUNCEABLE_TYPES = Object.freeze(['exam', 'calendar', 'holiday', 'placement', 'event', 'announcement']);
export const ERP_MODES = Object.freeze(['mock', 'rest']);
export const ERP_AUTH_TYPES = Object.freeze(['none', 'api_key_header', 'bearer', 'basic']);
export const ERP_RECORD_STATUS_VALUES = Object.freeze(['new', 'updated', 'unchanged', 'invalid', 'draft_created', 'ignored', 'removed']);
export const ERP_SYNC_STATUS_VALUES = Object.freeze(['running', 'success', 'partial', 'failed']);
export const ERP_SYNC_TRIGGERS = Object.freeze(['manual', 'scheduled', 'retry']);

// "custom": every N days (unit "day") or every N weeks on chosen weekdays (unit "week").
export const RECURRENCE_TYPES = Object.freeze(['none', 'daily', 'weekly', 'custom']);
export const RECURRENCE_UNITS = Object.freeze(['day', 'week']);

// ---------------------------------------------------------------- Phase 6: scheduling
export const SCHEDULE_STATUSES = Object.freeze(['scheduled', 'active', 'completed', 'cancelled']);
// What happens when two schedules overlap on the same screen:
//  exclusive → refused (409 SCHEDULE_CONFLICT)
//  priority  → allowed only if BOTH use "priority" and their priorities differ; the higher one plays.
export const CONFLICT_POLICIES = Object.freeze(['exclusive', 'priority']);
export const SCHEDULE_RUN_STATUSES = Object.freeze(['pending', 'activating', 'active', 'expired', 'failed', 'missed', 'cancelled', 'skipped']);
export const JOB_STATUSES = Object.freeze(['queued', 'running', 'completed', 'failed', 'cancelled']);
// Display sources and the priority queue tiers (higher wins).
export const DISPLAY_SOURCES = Object.freeze(['manual', 'schedule', 'emergency']);
export const PRIORITY_TIERS = Object.freeze({ normal: 1, scheduled: 2, high: 3, emergency: 4 });

// ---------------------------------------------------------------- Phase 6: emergency alerts
export const SEVERITIES = Object.freeze(['critical', 'high', 'medium', 'low']);
export const SEVERITY_RANK = Object.freeze({ critical: 4, high: 3, medium: 2, low: 1 });
export const EMERGENCY_STATUS = Object.freeze({
  PENDING: 'pending_approval',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  SCHEDULED: 'scheduled', // published, starts later
  ACTIVE: 'active', // published and inside its window
  EXPIRED: 'expired',
  CANCELLED: 'cancelled',
});
export const EMERGENCY_STATUS_VALUES = Object.values(EMERGENCY_STATUS);
// Who may approve their OWN alert: never | critical (only critical alerts) | all
export const SELF_APPROVAL_MODES = Object.freeze(['never', 'critical', 'all']);

export const HEX_COLOR_REGEX = /^#(?:[0-9a-fA-F]{3}){1,2}$/;
export const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
export const DATE_YMD_REGEX = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

// ---------------- Phase 9: physical LED gateway integration ----------------
/** How sure we are about one hardware fact. "verified" = read from the device label or vendor documentation. */
export const HARDWARE_FIELD_STATUS = Object.freeze(['unknown', 'reported', 'verified']);
/** Where a hardware fact came from. */
export const HARDWARE_FIELD_SOURCES = Object.freeze(['', 'controller_label', 'ledart_lite_app', 'vendor_documentation', 'supplier', 'it_department', 'manual_entry', 'other']);
export const HARDWARE_NETWORK_TYPES = Object.freeze(['unknown', 'controller_wifi_hotspot', 'campus_wifi', 'lan_cable', 'usb_only', 'serial_rs232_rs485', 'cellular_4g', 'other']);
export const HARDWARE_COLOR_MODES = Object.freeze(['unknown', 'single_color', 'dual_color', 'full_color']);
/** How CampusConnect could talk to the controller. Only the documented ones allow an adapter. */
export const INTEGRATION_METHODS = Object.freeze(['unknown', 'documented_network_api', 'documented_sdk', 'vendor_cloud_api', 'usb_file_only', 'mobile_app_only', 'none_available']);
export const DOCUMENTED_INTEGRATION_METHODS = Object.freeze(['documented_network_api', 'documented_sdk', 'vendor_cloud_api']);
export const HARDWARE_TEXT_FIELDS = Object.freeze(['manufacturer', 'model', 'controllerId', 'ipAddress', 'port', 'networkType', 'firmwareVersion', 'protocol', 'integrationMethod', 'sdkOrApiName', 'documentationUrl', 'resolutionWidth', 'resolutionHeight', 'colorMode', 'managingApp', 'managingAppVersion']);
/** Readiness for a REAL controller adapter. Only "ready_for_adapter" may lead to adapter development. */
export const HARDWARE_READINESS = Object.freeze(['not_started', 'partially_identified', 'identified_no_documented_method', 'ready_for_adapter']);

// ---------------- Phase 10: mobile app and push notifications ----------------
/** Audiences an announcement can target (Phase 8 field) and which one each role belongs to. */
export const STUDENT_ROLES = Object.freeze(['student']);
/** Push topics a user can switch on or off. "emergency" is always on and cannot be disabled. */
export const PUSH_TOPICS = Object.freeze([
  'examination',
  'holidays',
  'placements',
  'college_events',
  'department_notices',
  'general',
  'approvals', // approval results and workflow steps
  'led_operations', // delivery failures, screen offline, schedules (operators)
  'important', // high-priority campus updates and system messages
  'emergency', // locked on
]);
export const LOCKED_PUSH_TOPICS = Object.freeze(['emergency']);
export const UI_LANGUAGES = Object.freeze(['en', 'te']);
export const PUSH_STATUSES = Object.freeze([
  'pending', // queued for the push worker
  'sent', // the push service accepted it for every active device (NOT proof it was seen)
  'partial', // accepted for some devices
  'failed', // every device failed
  'no_devices', // user has no registered device
  'disabled', // push turned off by the user or by configuration
  'skipped_preference', // this topic is switched off
  'skipped_quiet_hours', // inside the user's quiet hours (not for emergencies)
  'expired', // the emergency ended before it could be sent (never pushed late)
]);
export const PUSH_PROVIDERS = Object.freeze(['webpush', 'log', 'disabled']);
export const MAX_DEVICES_PER_USER = 10;
```

### `backend/src/config/permissions.js`

**Purpose:** UPDATED. Student and HOD permission sets; announcements:read_department, delivery:read_department.

```javascript
import { ROLES } from './constants.js';

/**
 * Permission-based access control. Routes check PERMISSIONS, never role names directly,
 * so the matrix below is the single place that decides who may do what.
 * The frontend receives the user's permission list only to hide/show UI; the server
 * re-checks every request.
 */
export const PERMISSIONS = Object.freeze({
  DASHBOARD_READ: 'dashboard:read',
  REPORTS_READ: 'reports:read',
  AUDIT_READ: 'audit:read',

  USERS_READ: 'users:read',
  USERS_MANAGE: 'users:manage',

  SETTINGS_MANAGE: 'settings:manage',

  SCREENS_READ: 'screens:read',
  SCREENS_MONITOR: 'screens:monitor',
  SCREENS_MANAGE: 'screens:manage',
  SIMULATOR_VIEW: 'simulator:view',
  // Target any screen; without it, users may only target screens assigned to their department.
  SCREENS_TARGET_ANY: 'screens:target_any',

  ANN_READ_PUBLISHED: 'announcements:read_published',
  ANN_READ_OWN: 'announcements:read_own',
  ANN_READ_APPROVED: 'announcements:read_approved',
  ANN_READ_ALL: 'announcements:read_all',
  ANN_CREATE: 'announcements:create',
  ANN_EDIT_OWN_DRAFT: 'announcements:edit_own_draft',
  ANN_SUBMIT: 'announcements:submit',
  ANN_APPROVE: 'announcements:approve',
  ANN_PUBLISH: 'announcements:publish',

  EMERGENCY_CREATE: 'emergency:create',
  EMERGENCY_AUTHORIZE: 'emergency:authorize',

  // Phase 6
  SCHEDULES_READ: 'schedules:read',
  SCHEDULES_MANAGE: 'schedules:manage',
  EMERGENCY_READ: 'emergency:read',
  EMERGENCY_PUBLISH: 'emergency:publish',

  // Phase 7: AI announcement assistant (writing help only — it can never approve or publish)
  AI_USE: 'ai:use',

  // Phase 8: ERP integration (imports data; it can never approve or publish)
  ERP_READ: 'erp:read', // dashboard, imported records, sync history
  ERP_MANAGE: 'erp:manage', // connections, credentials, sync, drafts from records

  // Phase 9: physical LED gateway integration
  HARDWARE_MANAGE: 'hardware:manage', // hardware discovery profile, gateway connection tests

  // Phase 10: Head of Department
  ANN_READ_DEPARTMENT: 'announcements:read_department', // every announcement of their own department (read-only review)
  DELIVERY_READ_DEPARTMENT: 'delivery:read_department', // LED delivery status of their department's announcements
});

const P = PERMISSIONS;
const ALL = Object.values(P);

const MATRIX = {
  [ROLES.SUPER_ADMIN]: ALL,

  [ROLES.PRINCIPAL]: [
    P.DASHBOARD_READ,
    P.REPORTS_READ,
    P.AUDIT_READ,
    P.SCREENS_READ,
    P.SCREENS_MONITOR,
    P.SCREENS_TARGET_ANY,
    P.SIMULATOR_VIEW,
    P.ANN_READ_PUBLISHED,
    P.ANN_READ_APPROVED,
    P.ANN_READ_ALL,
    P.ANN_APPROVE,
    P.EMERGENCY_CREATE,
    P.EMERGENCY_AUTHORIZE,
    P.SCHEDULES_READ,
    P.EMERGENCY_READ,
    P.EMERGENCY_PUBLISH, // priority publishing right after authorising
    P.ERP_READ, // sees what the ERP imported and which drafts await approval
  ],

  [ROLES.STAFF]: [
    P.DASHBOARD_READ,
    P.SCREENS_READ, // to choose target screens
    P.SIMULATOR_VIEW,
    P.ANN_READ_PUBLISHED,
    P.ANN_READ_OWN,
    P.ANN_CREATE,
    P.ANN_EDIT_OWN_DRAFT,
    P.ANN_SUBMIT,
    P.SCHEDULES_READ, // only schedules of their own announcements (filtered in the service)
    P.AI_USE,
  ],

  [ROLES.LED_OPERATOR]: [
    P.DASHBOARD_READ,
    P.SCREENS_READ,
    P.SCREENS_MONITOR,
    P.SIMULATOR_VIEW,
    P.ANN_READ_PUBLISHED,
    P.ANN_READ_APPROVED,
    P.ANN_PUBLISH,
    P.SCHEDULES_READ,
    P.SCHEDULES_MANAGE,
    P.EMERGENCY_READ,
    P.EMERGENCY_PUBLISH,
    P.HARDWARE_MANAGE, // fills in the hardware discovery form, tests gateway connections
  ],

  [ROLES.VIEWER]: [P.ANN_READ_PUBLISHED],

  // Phase 10: students read published announcements meant for them (audience rule in announcementPolicy).
  [ROLES.STUDENT]: [P.ANN_READ_PUBLISHED],

  // Phase 10: HOD = staff rights + read-only review of their department's announcements and deliveries.
  // HODs do NOT approve: approval stays with the Principal / authorised Super Admin.
  [ROLES.HOD]: [
    P.DASHBOARD_READ,
    P.SCREENS_READ,
    P.SIMULATOR_VIEW,
    P.ANN_READ_PUBLISHED,
    P.ANN_READ_OWN,
    P.ANN_CREATE,
    P.ANN_EDIT_OWN_DRAFT,
    P.ANN_SUBMIT,
    P.SCHEDULES_READ,
    P.AI_USE,
    P.ANN_READ_DEPARTMENT,
    P.DELIVERY_READ_DEPARTMENT,
  ],
};

const SETS = Object.freeze(
  Object.fromEntries(Object.entries(MATRIX).map(([role, perms]) => [role, new Set(perms)])),
);

export function hasPermission(role, permission) {
  return Boolean(SETS[role]?.has(permission));
}

export function hasAllPermissions(role, permissions) {
  return permissions.every((p) => hasPermission(role, p));
}

export function hasAnyPermission(role, permissions) {
  return permissions.some((p) => hasPermission(role, p));
}

export function permissionsFor(role) {
  return SETS[role] ? [...SETS[role]].sort() : [];
}

/**
 * Approval powers are special: a Super Admin may approve announcements or authorise emergency
 * alerts ONLY when explicitly authorised (User.canApproveAnnouncements = true). The Principal
 * always may. Everything else follows the role matrix.
 */
export const APPROVAL_PERMISSIONS = Object.freeze([PERMISSIONS.ANN_APPROVE, PERMISSIONS.EMERGENCY_AUTHORIZE]);

export function hasUserPermission(user, permission) {
  if (!user) return false;
  if (
    APPROVAL_PERMISSIONS.includes(permission) &&
    user.role === ROLES.SUPER_ADMIN &&
    user.canApproveAnnouncements !== true
  ) {
    return false;
  }
  return hasPermission(user.role, permission);
}

export function effectivePermissionsFor(user) {
  return permissionsFor(user?.role).filter((p) => hasUserPermission(user, p));
}
```

---

## Backend — models

### `backend/src/models/User.js`

**Purpose:** UPDATED. preferredLanguage and notificationPreferences (master switch, topics, quiet hours).

```javascript
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { PUSH_TOPICS, ROLE_VALUES, ROLES, UI_LANGUAGES } from '../config/constants.js';
import { softDeletePlugin } from './plugins/softDelete.js';

const { Schema } = mongoose;
const BCRYPT_ROUNDS = 12;

// Phase 10: push notification preferences (in-app notification history is always kept).
const topicsShape = Object.fromEntries(PUSH_TOPICS.map((t) => [t, { type: Boolean, default: true }]));
const notificationPreferencesSchema = new Schema(
  {
    pushEnabled: { type: Boolean, default: true },
    topics: { type: new Schema(topicsShape, { _id: false }), default: () => ({}) },
    // Non-emergency pushes are held back (kept in the notification center) during quiet hours.
    quietHours: {
      enabled: { type: Boolean, default: false },
      start: { type: String, default: '22:00' }, // HH:mm, college timezone
      end: { type: String, default: '07:00' },
    },
    updatedAt: { type: Date, default: null },
  },
  { _id: false },
);

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Invalid email address'],
    },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLE_VALUES, default: ROLES.VIEWER, required: true },
    campus: { type: Schema.Types.ObjectId, ref: 'Campus', default: null },
    department: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
    phone: { type: String, trim: true, maxlength: 20, default: '' },
    isActive: { type: Boolean, default: true },
    // Set when an admin creates the account or resets the password; the user must choose
    // their own password before using anything else.
    mustChangePassword: { type: Boolean, default: false },
    // Phase 4: a Super Admin may approve announcements only when this is explicitly enabled
    // by ANOTHER Super Admin. Ignored for other roles (Principal always may approve).
    canApproveAnnouncements: { type: Boolean, default: false },
    lastLoginAt: { type: Date, default: null },
    passwordChangedAt: { type: Date, default: null },
    // Incrementing this invalidates all existing sessions/refresh tokens (Phase 2).
    tokenVersion: { type: Number, default: 0 },
    passwordResetTokenHash: { type: String, select: false, default: null },
    passwordResetExpiresAt: { type: Date, select: false, default: null },
    failedLoginAttempts: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, default: null, select: false },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    // Phase 10: mobile app
    preferredLanguage: { type: String, enum: UI_LANGUAGES, default: 'en' },
    notificationPreferences: { type: notificationPreferencesSchema, default: () => ({}) },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.passwordResetTokenHash;
        delete ret.passwordResetExpiresAt;
        delete ret.failedLoginAttempts;
        delete ret.lockUntil;
        delete ret.__v;
        return ret;
      },
    },
  },
);

// Unique among non-deleted users (a deleted account's email can be reused).
userSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });
userSchema.index({ role: 1, isActive: 1 });
userSchema.index({ department: 1 });

// Policy (length, complexity) is enforced in controllers via utils/passwordPolicy.js.
// This guard only protects against hashing obviously invalid input.
userSchema.statics.hashPassword = function hashPassword(plain) {
  if (typeof plain !== 'string' || plain.length < 1 || Buffer.byteLength(plain, 'utf8') > 72) {
    throw new Error('Password must be between 1 and 72 bytes');
  }
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
};

export { BCRYPT_ROUNDS };

userSchema.methods.comparePassword = function comparePassword(plain) {
  if (!this.passwordHash) throw new Error('passwordHash not selected; query with .select("+passwordHash")');
  return bcrypt.compare(plain, this.passwordHash);
};

userSchema.plugin(softDeletePlugin);

export const User = mongoose.models.User || mongoose.model('User', userSchema);
```

### `backend/src/models/Notification.js`

**Purpose:** UPDATED. topic, priority, category, dedupeKey (unique per recipient), push delivery result.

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
// Auto-remove notifications after 90 days.
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

export const Notification = mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
```

### `backend/src/models/PushDevice.js`

**Purpose:** NEW. Registered browser/phone: encrypted subscription, endpoint hash, platform, language, session generation, health.

```javascript
import mongoose from 'mongoose';

const { Schema } = mongoose;

/**
 * Phase 10: one browser/phone registered for push notifications.
 * The push subscription (endpoint + keys) lets anyone who holds it send pushes to that device,
 * so it is stored ENCRYPTED (AES-256-GCM, utils/secretBox.js) and never returned by the API.
 * `endpointHash` (SHA-256) identifies the device without revealing the endpoint.
 */
const pushDeviceSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    provider: { type: String, enum: ['webpush'], default: 'webpush' },
    endpointHash: { type: String, required: true, unique: true },
    endpointHost: { type: String, maxlength: 200, default: '' }, // e.g. fcm.googleapis.com (not secret)
    subscription: {
      type: { iv: String, tag: String, data: String },
      select: false,
      required: true,
    },
    label: { type: String, trim: true, maxlength: 80, default: '' }, // "Chrome on Android"
    platform: { type: String, enum: ['android', 'ios', 'desktop', 'other'], default: 'other' },
    language: { type: String, enum: ['en', 'te'], default: 'en' },
    // Session generation at registration: when the user's sessions are revoked (password change,
    // "sign out everywhere") the device stops receiving pushes until registered again.
    tokenVersion: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
    disabledReason: { type: String, maxlength: 60, default: '' }, // expired | unsubscribed | replaced | too_many_failures
    lastSeenAt: { type: Date, default: Date.now },
    lastSuccessAt: { type: Date, default: null },
    lastFailureAt: { type: Date, default: null },
    lastFailureCode: { type: String, maxlength: 40, default: '' },
    consecutiveFailures: { type: Number, default: 0 },
  },
  { timestamps: true },
);

pushDeviceSchema.index({ user: 1, isActive: 1 });

export const PushDevice = mongoose.models.PushDevice || mongoose.model('PushDevice', pushDeviceSchema);
```

### `backend/src/models/AnnouncementState.js`

**Purpose:** NEW. Per-user read / saved state of announcements.

```javascript
import mongoose from 'mongoose';

const { Schema } = mongoose;

/** Phase 10: per-user read / saved state of an announcement (mobile feed). */
const announcementStateSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    announcement: { type: Schema.Types.ObjectId, ref: 'Announcement', required: true },
    readAt: { type: Date, default: null },
    savedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

announcementStateSchema.index({ user: 1, announcement: 1 }, { unique: true });
announcementStateSchema.index({ user: 1, savedAt: -1 });

export const AnnouncementState = mongoose.models.AnnouncementState || mongoose.model('AnnouncementState', announcementStateSchema);
```

### `backend/src/models/index.js`

**Purpose:** UPDATED. Exports the new models.

```javascript
export { User } from './User.js';
export { Announcement } from './Announcement.js';
export { Screen } from './Screen.js';
export { Campus } from './Campus.js';
export { Department } from './Department.js';
export { Gateway } from './Gateway.js';
export { Media } from './Media.js';
export { Schedule } from './Schedule.js';
export { ApprovalLog } from './ApprovalLog.js';
export { PublishingLog } from './PublishingLog.js';
export { AuditLog } from './AuditLog.js';
export { Notification } from './Notification.js';
export { RefreshToken } from './RefreshToken.js';
export { DisplayContent } from './DisplayContent.js';
export { EmergencyAlert } from './EmergencyAlert.js';
export { Job } from './Job.js';
export { ScheduleRun } from './ScheduleRun.js';
export { ErpConnection } from './ErpConnection.js';
export { ErpRecord } from './ErpRecord.js';
export { ErpSyncRun } from './ErpSyncRun.js';
export { PushDevice } from './PushDevice.js';
export { AnnouncementState } from './AnnouncementState.js';
```

---

## Backend — services

### `backend/src/services/pushPolicy.js`

**Purpose:** NEW. Pure rules: topics, preferences, quiet hours, push decision, audience/department targeting, feed filter, payload without confidential data, subscription validation.

```javascript
/**
 * Phase 10: pure push-notification rules — no database, no network.
 * Kept separate so targeting, preferences, payload content and subscription checks can be
 * unit-tested exhaustively (tests/pushPolicy.test.js).
 */
import crypto from 'node:crypto';
import { ANNOUNCEMENT_CATEGORIES, LOCKED_PUSH_TOPICS, PUSH_TOPICS, STUDENT_ROLES } from '../config/constants.js';

// ------------------------------------------------------------------ topics

const CATEGORY_TOPIC = Object.freeze({
  examination: 'examination',
  holidays: 'holidays',
  placements: 'placements',
  college_events: 'college_events',
  department_notices: 'department_notices',
  general: 'general',
  emergency: 'emergency',
});

const TYPE_TOPIC = Object.freeze({
  emergency_alert: 'emergency',
  announcement_submitted: 'approvals',
  announcement_approved: 'approvals',
  announcement_rejected: 'approvals',
  announcement_ready_to_publish: 'approvals',
  announcement_published: 'approvals',
  emergency_pending: 'approvals',
  emergency_approved: 'approvals',
  emergency_rejected: 'approvals',
  publish_failed: 'led_operations',
  screen_offline: 'led_operations',
  screen_online: 'led_operations',
  led_delivery_failed: 'led_operations',
  schedule_activated: 'led_operations',
  schedule_failed: 'led_operations',
  emergency_published: 'led_operations',
  emergency_cancelled: 'led_operations',
  emergency_failed: 'led_operations',
  erp_sync_failed: 'important',
  erp_drafts_created: 'important',
  system: 'important',
});

/** Which preference switch governs this notification. */
export function topicForNotification({ type, category } = {}) {
  if (type === 'announcement_new') return CATEGORY_TOPIC[category] || 'general';
  return TYPE_TOPIC[type] || 'important';
}

export function priorityForAnnouncement(ann) {
  if (ann?.isEmergency || ann?.category === 'emergency' || ann?.priority === 'emergency') return 'emergency';
  return ann?.priority === 'high' ? 'high' : 'normal';
}

// ------------------------------------------------------------------ preferences

export function defaultPreferences() {
  return {
    pushEnabled: true,
    topics: Object.fromEntries(PUSH_TOPICS.map((t) => [t, true])),
    quietHours: { enabled: false, start: '22:00', end: '07:00' },
    updatedAt: null,
  };
}

/** Stored (possibly partial or old) preferences → complete object. Locked topics are always on. */
export function normalisePreferences(stored) {
  const d = defaultPreferences();
  const s = stored && typeof stored.toObject === 'function' ? stored.toObject() : stored || {};
  const topics = { ...d.topics };
  for (const t of PUSH_TOPICS) if (typeof s.topics?.[t] === 'boolean') topics[t] = s.topics[t];
  for (const t of LOCKED_PUSH_TOPICS) topics[t] = true;
  const qh = s.quietHours || {};
  return {
    pushEnabled: typeof s.pushEnabled === 'boolean' ? s.pushEnabled : d.pushEnabled,
    topics,
    quietHours: {
      enabled: Boolean(qh.enabled),
      start: isHHMM(qh.start) ? qh.start : d.quietHours.start,
      end: isHHMM(qh.end) ? qh.end : d.quietHours.end,
    },
    updatedAt: s.updatedAt || null,
  };
}

const isHHMM = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

/**
 * Apply a validated update. Returns { preferences } or { error: { code, field, message } }.
 * Locked topics (emergency) cannot be switched off.
 */
export function mergePreferences(current, patch = {}) {
  const base = normalisePreferences(current);
  for (const t of LOCKED_PUSH_TOPICS) {
    if (patch.topics && patch.topics[t] === false) {
      return { error: { code: 'TOPIC_LOCKED', field: `topics.${t}`, message: 'Emergency alerts cannot be switched off' } };
    }
  }
  const next = {
    pushEnabled: typeof patch.pushEnabled === 'boolean' ? patch.pushEnabled : base.pushEnabled,
    topics: { ...base.topics, ...(patch.topics || {}) },
    quietHours: { ...base.quietHours, ...(patch.quietHours || {}) },
  };
  if (next.quietHours.enabled && next.quietHours.start === next.quietHours.end) {
    return { error: { code: 'VALIDATION_ERROR', field: 'quietHours.end', message: 'Quiet hours must start and end at different times' } };
  }
  return { preferences: normalisePreferences(next) };
}

/** Wall-clock HH:mm of `now` in the college timezone. */
export function clockIn(timeZone, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const h = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const m = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${h}:${m}`;
}

/** True when `now` falls inside quiet hours (which may cross midnight). */
export function inQuietHours(quietHours, now, timeZone) {
  if (!quietHours?.enabled) return false;
  const t = clockIn(timeZone, now);
  const { start, end } = quietHours;
  return start < end ? t >= start && t < end : t >= start || t < end;
}

/**
 * Should this notification be pushed to this user's devices?
 * Emergencies ignore the master switch, topic switches and quiet hours (users cannot opt out),
 * but still need a registered device and a working provider.
 */
export function pushDecision({ preferences, topic, priority, now = new Date(), timeZone = 'Asia/Kolkata', providerEnabled = true }) {
  if (!providerEnabled) return { send: false, status: 'disabled', reason: 'Push notifications are not configured on the server' };
  const prefs = normalisePreferences(preferences);
  const emergency = topic === 'emergency' || priority === 'emergency';
  if (emergency) return { send: true, status: 'pending' };
  if (!prefs.pushEnabled) return { send: false, status: 'disabled', reason: 'The user switched push notifications off' };
  if (topic && prefs.topics[topic] === false) return { send: false, status: 'skipped_preference', reason: `Topic "${topic}" is switched off` };
  if (inQuietHours(prefs.quietHours, now, timeZone)) return { send: false, status: 'skipped_quiet_hours', reason: 'Quiet hours' };
  return { send: true, status: 'pending' };
}

// ------------------------------------------------------------------ targeting

/**
 * MongoDB filter of users who should get a "new announcement" notification.
 *  audience "students" → student accounts only; "staff" → everyone except students; "all" → everyone.
 *  targetDepartments (non-empty) → only users of those departments.
 * The author is excluded (they already get "announcement published").
 */
export function recipientFilterForAnnouncement(ann) {
  const and = [{ isActive: true }];
  if (ann.audience === 'students') and.push({ role: { $in: [...STUDENT_ROLES] } });
  else if (ann.audience === 'staff') and.push({ role: { $nin: [...STUDENT_ROLES] } });
  const depts = (ann.targetDepartments || []).map((d) => d?._id ?? d).filter(Boolean);
  if (depts.length) and.push({ department: { $in: depts } });
  if (ann.createdBy) and.push({ _id: { $ne: ann.createdBy?._id ?? ann.createdBy } });
  return and.length === 1 ? and[0] : { $and: and };
}

/** Same rule on one user document (used by tests and as a guard). */
export function announcementTargetsUser(ann, user) {
  if (!user?.isActive && user?.isActive !== undefined) return false;
  const student = STUDENT_ROLES.includes(user.role);
  if (ann.audience === 'students' && !student) return false;
  if (ann.audience === 'staff' && student) return false;
  const depts = (ann.targetDepartments || []).map((d) => String(d?._id ?? d));
  if (depts.length && !(user.department && depts.includes(String(user.department?._id ?? user.department)))) return false;
  return String(ann.createdBy?._id ?? ann.createdBy) !== String(user._id ?? user.id);
}

/**
 * Mobile feed "for me": published announcements whose audience and department match the user.
 * (Visibility — what the user MAY see — is still decided by announcementPolicy.visibilityFilter.)
 */
export function feedForMeFilter(user) {
  const student = STUDENT_ROLES.includes(user.role);
  const audience = student ? ['all', 'students'] : ['all', 'staff', 'students'];
  const dept = user.department?._id ?? user.department;
  const deptClause = dept
    ? { $or: [{ targetDepartments: { $size: 0 } }, { targetDepartments: dept }] }
    : { targetDepartments: { $size: 0 } };
  return { $and: [{ audience: { $in: audience } }, deptClause] };
}

// ------------------------------------------------------------------ payload

const GENERIC_TITLES = {
  en: {
    approvals: 'Approval update',
    led_operations: 'LED operations update',
    important: 'Campus update',
    announcement_approved: 'Your announcement was approved',
    announcement_rejected: 'Your announcement needs changes',
    announcement_submitted: 'An announcement is waiting for review',
    announcement_ready_to_publish: 'An announcement is ready to publish',
    announcement_published: 'Your announcement was published',
    emergency_pending: 'An emergency alert is waiting for authorisation',
  },
  te: {
    approvals: 'ఆమోద సమాచారం',
    led_operations: 'LED కార్యకలాపాల సమాచారం',
    important: 'క్యాంపస్ సమాచారం',
    announcement_approved: 'మీ ప్రకటన ఆమోదించబడింది',
    announcement_rejected: 'మీ ప్రకటనలో మార్పులు అవసరం',
    announcement_submitted: 'ఒక ప్రకటన సమీక్ష కోసం వేచి ఉంది',
    announcement_ready_to_publish: 'ఒక ప్రకటన ప్రచురణకు సిద్ధంగా ఉంది',
    announcement_published: 'మీ ప్రకటన ప్రచురించబడింది',
    emergency_pending: 'అత్యవసర హెచ్చరిక అనుమతి కోసం వేచి ఉంది',
  },
};
const OPEN_APP = { en: 'Open CampusConnect to see the details.', te: 'వివరాల కోసం CampusConnect తెరవండి.' };
const PUBLIC_TYPES = new Set(['announcement_new', 'emergency_alert']);
const clip = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

/** In-app path the notification opens. Only relative app paths are allowed (no open redirects). */
export function safeAppPath(link) {
  const l = String(link || '');
  return /^\/(?!\/)[A-Za-z0-9/_\-?=&.%]*$/.test(l) ? l : '/m/notifications';
}

/**
 * The push payload. It travels through third-party push services, so it carries NO confidential
 * data: only already-public announcement / emergency text (it is shown on campus screens), and for
 * workflow notifications a generic title with no announcement text, names, reasons or comments.
 * The device opens the app, which loads the details over the authenticated API.
 */
export function buildPushPayload(notification, { language = 'en', ttlSeconds = 86400, now = new Date(), localized = null } = {}) {
  const lang = language === 'te' ? 'te' : 'en';
  const topic = notification.topic || topicForNotification(notification);
  const isPublic = PUBLIC_TYPES.has(notification.type);
  const emergency = notification.priority === 'emergency' || topic === 'emergency';
  let title;
  let body;
  if (isPublic) {
    title = clip((lang === 'te' && localized?.title) || notification.title, 80);
    body = clip((lang === 'te' && localized?.message) || notification.message, 140);
  } else {
    title = GENERIC_TITLES[lang][notification.type] || GENERIC_TITLES[lang][topic] || GENERIC_TITLES[lang].important;
    body = OPEN_APP[lang];
  }
  const id = String(notification._id);
  return {
    v: 1,
    id,
    type: notification.type,
    topic,
    emergency,
    title,
    body,
    url: `/m/n/${id}?to=${encodeURIComponent(safeAppPath(notification.link))}`,
    tag: emergency ? `emergency-${notification.entityId || id}` : `n-${notification.dedupeKey ? hashShort(notification.dedupeKey) : id}`,
    sentAt: now.toISOString(),
    // The service worker refuses to show it as live after this time (stale emergency protection).
    expiresAt: new Date(now.getTime() + ttlSeconds * 1000).toISOString(),
  };
}

const hashShort = (s) => crypto.createHash('sha256').update(String(s)).digest('base64url').slice(0, 16);

// ------------------------------------------------------------------ subscriptions

export function endpointHash(endpoint) {
  return crypto.createHash('sha256').update(String(endpoint)).digest('hex');
}

function hostAllowed(host, allowed) {
  return allowed.some((a) => (a.startsWith('*.') ? host.endsWith(a.slice(1)) && host.length > a.length - 1 : host === a));
}

const b64urlBytes = (s) => {
  if (typeof s !== 'string' || !/^[A-Za-z0-9_-]+=*$/.test(s)) return -1;
  return Buffer.from(s, 'base64url').length;
};

/**
 * Check a browser PushSubscription before storing it.
 *  - endpoint must be https and on an allowed push service (stops the server being used to call
 *    arbitrary hosts); http://localhost only when explicitly allowed for tests/development
 *  - keys.p256dh must be an uncompressed P-256 public key (65 bytes), keys.auth 16 bytes
 */
export function validateSubscription(sub, { allowedHosts = [], allowInsecure = false } = {}) {
  const fail = (field, message) => ({ ok: false, error: { code: 'INVALID_SUBSCRIPTION', field, message } });
  if (!sub || typeof sub !== 'object') return fail('subscription', 'Subscription is required');
  const { endpoint, keys } = sub;
  if (typeof endpoint !== 'string' || endpoint.length > 1024) return fail('subscription.endpoint', 'Invalid endpoint');
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    return fail('subscription.endpoint', 'Invalid endpoint');
  }
  const host = url.hostname.toLowerCase();
  const local = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(host);
  if (url.username || url.password) return fail('subscription.endpoint', 'Invalid endpoint');
  if (url.protocol === 'https:') {
    if (!hostAllowed(host, allowedHosts) && !(allowInsecure && local)) {
      return fail('subscription.endpoint', `Push service "${host}" is not allowed`);
    }
  } else if (!(url.protocol === 'http:' && allowInsecure && local)) {
    return fail('subscription.endpoint', 'The push endpoint must use https');
  }
  const p256 = keys?.p256dh;
  if (b64urlBytes(p256) !== 65 || Buffer.from(p256, 'base64url')[0] !== 0x04) return fail('subscription.keys.p256dh', 'Invalid p256dh key');
  if (b64urlBytes(keys?.auth) !== 16) return fail('subscription.keys.auth', 'Invalid auth secret');
  return { ok: true, endpoint, host, keys: { p256dh: p256, auth: keys.auth } };
}

/** Coarse platform from the User-Agent (never stored in full). */
export function platformFromUserAgent(ua = '') {
  const s = String(ua);
  if (/Android/i.test(s)) return 'android';
  if (/iPhone|iPad|iPod/i.test(s)) return 'ios';
  if (/Windows|Macintosh|Linux|CrOS/i.test(s)) return 'desktop';
  return 'other';
}

export function deviceLabelFromUserAgent(ua = '') {
  const s = String(ua);
  const browser = /EdgA?\//.test(s) ? 'Edge' : /SamsungBrowser/.test(s) ? 'Samsung Internet' : /Firefox|FxiOS/.test(s) ? 'Firefox' : /Chrome|CriOS/.test(s) ? 'Chrome' : /Safari/.test(s) ? 'Safari' : 'Browser';
  const os = /Android/.test(s) ? 'Android' : /iPhone|iPad/.test(s) ? 'iOS' : /Windows/.test(s) ? 'Windows' : /Macintosh/.test(s) ? 'macOS' : /Linux|CrOS/.test(s) ? 'Linux' : 'device';
  return `${browser} on ${os}`;
}

export const ALL_CATEGORIES_HAVE_TOPICS = ANNOUNCEMENT_CATEGORIES.every((c) => CATEGORY_TOPIC[c]);
```

### `backend/src/services/pushProvider.js`

**Purpose:** NEW. Web Push (VAPID, aes128gcm) provider, development log provider, disabled provider.

```javascript
import webpush from 'web-push';

/**
 * Phase 10: push providers.
 *
 *  webpush  Standard Web Push (RFC 8030/8291/8292) with VAPID keys. The browser decides the push
 *           service: Chrome on Android uses Firebase Cloud Messaging (fcm.googleapis.com), Firefox
 *           uses Mozilla's service, Safari uses Apple's. No Firebase project or SDK is needed.
 *  log      Development only. Nothing leaves the server; sends are recorded in memory and every
 *           result is marked simulated. It has throw-away VAPID keys so browsers can still subscribe.
 *  disabled No pushes. Notifications still appear in the in-app notification center.
 *
 * send() resolves to { ok, statusCode, gone, retryable, code, simulated } and never throws.
 * "ok" means the push SERVICE accepted the message — not that the user saw it.
 */

function classify(statusCode) {
  if (statusCode >= 200 && statusCode < 300) return { ok: true, gone: false, retryable: false, code: 'ACCEPTED' };
  if (statusCode === 404 || statusCode === 410) return { ok: false, gone: true, retryable: false, code: 'SUBSCRIPTION_EXPIRED' };
  if (statusCode === 413) return { ok: false, gone: false, retryable: false, code: 'PAYLOAD_TOO_LARGE' };
  if (statusCode === 429) return { ok: false, gone: false, retryable: true, code: 'RATE_LIMITED' };
  if (statusCode >= 500) return { ok: false, gone: false, retryable: true, code: 'PUSH_SERVICE_ERROR' };
  if (statusCode === 401 || statusCode === 403) return { ok: false, gone: false, retryable: false, code: 'VAPID_REJECTED' };
  return { ok: false, gone: false, retryable: false, code: `HTTP_${statusCode}` };
}

export class WebPushProvider {
  constructor({ vapidPublicKey, vapidPrivateKey, vapidSubject, timeoutMs = 10000, fetchImpl = globalThis.fetch }) {
    this.name = 'webpush';
    this.simulated = false;
    this.publicKey = vapidPublicKey;
    this.vapid = { subject: vapidSubject, publicKey: vapidPublicKey, privateKey: vapidPrivateKey };
    this.timeoutMs = timeoutMs;
    this.fetch = fetchImpl;
  }

  async send(subscription, payload, { ttlSeconds = 86400, urgency = 'normal', topic } = {}) {
    let details;
    try {
      details = webpush.generateRequestDetails(subscription, JSON.stringify(payload), {
        vapidDetails: this.vapid,
        TTL: ttlSeconds,
        urgency,
        ...(topic ? { topic } : {}),
        contentEncoding: 'aes128gcm',
      });
    } catch (err) {
      return { ok: false, gone: false, retryable: false, code: 'ENCRYPTION_FAILED', statusCode: 0, detail: err.message.slice(0, 120) };
    }
    try {
      const res = await this.fetch(details.endpoint, {
        method: details.method,
        headers: details.headers,
        body: details.body,
        redirect: 'error',
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      return { ...classify(res.status), statusCode: res.status, simulated: false };
    } catch (err) {
      const timeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
      return { ok: false, gone: false, retryable: true, code: timeout ? 'TIMEOUT' : 'NETWORK_ERROR', statusCode: 0, simulated: false };
    }
  }
}

export class LogPushProvider {
  constructor() {
    this.name = 'log';
    this.simulated = true;
    const keys = webpush.generateVAPIDKeys();
    this.publicKey = keys.publicKey;
    this.sent = []; // { endpointHost, payload, options, at } — newest last, capped
  }

  async send(subscription, payload, options = {}) {
    let host = '';
    try {
      host = new URL(subscription.endpoint).host;
    } catch {
      // ignore
    }
    this.sent.push({ endpointHost: host, payload, options, at: new Date() });
    if (this.sent.length > 500) this.sent.shift();
    return { ok: true, gone: false, retryable: false, code: 'SIMULATED', statusCode: 201, simulated: true };
  }
}

export class DisabledPushProvider {
  constructor() {
    this.name = 'disabled';
    this.simulated = false;
    this.publicKey = '';
  }

  async send() {
    return { ok: false, gone: false, retryable: false, code: 'PUSH_DISABLED', statusCode: 0 };
  }
}

export function createPushProvider(cfg) {
  if (cfg.provider === 'webpush') return new WebPushProvider(cfg);
  if (cfg.provider === 'log') return new LogPushProvider();
  return new DisabledPushProvider();
}
```

### `backend/src/services/pushService.js`

**Purpose:** NEW. Devices, preferences, queueing, announcement and emergency broadcasts, delivery with retries and token clean-up, test push, job handlers.

```javascript
import { LOCKED_PUSH_TOPICS, MAX_DEVICES_PER_USER, PUSH_TOPICS } from '../config/constants.js';
import { env } from '../config/env.js';
import { queue, registerJobHandler, runDue } from '../jobs/scheduleWorker.js';
import { Announcement, EmergencyAlert, Notification, PushDevice, User } from '../models/index.js';
import { emitToUser } from '../socket/index.js';
import { ApiError } from '../utils/ApiError.js';
import { decryptSecret, encryptSecret } from '../utils/secretBox.js';
import { recordAudit } from './auditService.js';
import {
  buildPushPayload,
  deviceLabelFromUserAgent,
  endpointHash,
  mergePreferences,
  normalisePreferences,
  platformFromUserAgent,
  priorityForAnnouncement,
  pushDecision,
  recipientFilterForAnnouncement,
  topicForNotification,
  validateSubscription,
} from './pushPolicy.js';
import { createPushProvider } from './pushProvider.js';

/**
 * Phase 10: device registration, notification preferences and push delivery.
 *
 * Flow: something calls notifyUsers() (or a broadcast below) → Notification documents are stored
 * (the in-app notification center, always) → a "push.deliver" job is queued → the schedule worker
 * runs it: preferences are checked per user, the payload is built WITHOUT confidential data and
 * sent to every active device → each Notification records what the push service answered.
 * Duplicates are prevented by unique job keys and by Notification.dedupeKey per recipient.
 */

let provider = null;
export function getPushProvider() {
  if (!provider) provider = createPushProvider(env.push);
  return provider;
}
/** Tests swap the provider (e.g. a WebPushProvider pointed at a local fake push service). */
export function setPushProvider(p) {
  provider = p;
}
export const pushEnabled = () => getPushProvider().name !== 'disabled';

export function pushConfig() {
  const p = getPushProvider();
  return {
    provider: p.name,
    enabled: p.name !== 'disabled',
    simulated: Boolean(p.simulated),
    vapidPublicKey: p.publicKey || null,
    topics: PUSH_TOPICS,
    lockedTopics: LOCKED_PUSH_TOPICS,
  };
}

// ------------------------------------------------------------------ devices

function deviceDTO(d, currentHash = null) {
  return {
    _id: String(d._id),
    label: d.label,
    platform: d.platform,
    endpointHost: d.endpointHost,
    language: d.language,
    isActive: d.isActive,
    disabledReason: d.disabledReason || '',
    createdAt: d.createdAt,
    lastSeenAt: d.lastSeenAt,
    lastSuccessAt: d.lastSuccessAt,
    lastFailureAt: d.lastFailureAt,
    lastFailureCode: d.lastFailureCode || '',
    current: Boolean(currentHash && d.endpointHash === currentHash),
  };
}

export async function listDevices(user, { endpoint } = {}) {
  const current = endpoint ? endpointHash(endpoint) : null;
  const devices = await PushDevice.find({ user: user.id }).sort({ isActive: -1, lastSeenAt: -1 }).lean();
  return devices.map((d) => deviceDTO(d, current));
}

/**
 * Register (or refresh) this browser's push subscription for the signed-in user.
 * - The same endpoint registered again updates the existing device (token refresh).
 * - previousEndpoint (from a pushsubscriptionchange) retires the old subscription.
 * - An endpoint registered by another account moves to this account (shared phone, new sign-in).
 * - At most MAX_DEVICES_PER_USER active devices: the least recently seen is retired.
 */
export async function registerDevice(user, body, req) {
  if (!pushEnabled()) throw new ApiError(503, 'PUSH_NOT_CONFIGURED', 'Push notifications are not configured on the server');
  const v = validateSubscription(body.subscription, { allowedHosts: env.push.allowedHosts, allowInsecure: env.push.allowInsecureEndpoints });
  if (!v.ok) throw new ApiError(400, v.error.code, v.error.message, [{ field: v.error.field, message: v.error.message }]);

  const hash = endpointHash(v.endpoint);
  const ua = req?.get?.('user-agent') || '';
  const box = encryptSecret(JSON.stringify({ endpoint: v.endpoint, keys: v.keys }), env.push.encryptionKey);
  const tokenVersion = user.tokenVersion ?? 0;
  const existing = await PushDevice.findOne({ endpointHash: hash }).lean();
  const now = new Date();
  const fields = {
    user: user.id,
    provider: 'webpush',
    endpointHost: v.host,
    subscription: box,
    label: (body.label || deviceLabelFromUserAgent(ua)).slice(0, 80),
    platform: body.platform || platformFromUserAgent(ua),
    language: body.language || 'en',
    tokenVersion,
    isActive: true,
    disabledReason: '',
    lastSeenAt: now,
    consecutiveFailures: 0,
  };
  const device = await PushDevice.findOneAndUpdate({ endpointHash: hash }, { $set: fields, $setOnInsert: { endpointHash: hash } }, { upsert: true, new: true }).lean();

  if (body.previousEndpoint && body.previousEndpoint !== v.endpoint) {
    await PushDevice.deleteOne({ endpointHash: endpointHash(body.previousEndpoint), user: user.id });
  }

  const active = await PushDevice.find({ user: user.id, isActive: true }).sort({ lastSeenAt: -1 }).select('_id').lean();
  if (active.length > MAX_DEVICES_PER_USER) {
    const extra = active.slice(MAX_DEVICES_PER_USER).map((d) => d._id);
    await PushDevice.updateMany({ _id: { $in: extra } }, { $set: { isActive: false, disabledReason: 'too_many_devices' } });
  }

  const reassigned = existing && String(existing.user) !== String(user.id);
  if (!existing || reassigned) {
    await recordAudit(req, {
      action: 'notification.device.register',
      entityType: 'PushDevice',
      entityId: device._id,
      message: `${reassigned ? 'Moved' : 'Registered'} push device "${device.label}" (${v.host})`,
      metadata: { platform: device.platform, host: v.host, reassigned: Boolean(reassigned) },
    });
  }
  return { device: deviceDTO(device, hash), created: !existing, reassigned: Boolean(reassigned) };
}

/** Remove a device (by endpoint, e.g. on sign-out, or by id from the device list). Own devices only. */
export async function unregisterDevice(user, { endpoint, deviceId }, req) {
  const filter = deviceId ? { _id: deviceId, user: user.id } : { endpointHash: endpointHash(endpoint), user: user.id };
  const d = await PushDevice.findOneAndDelete(filter).lean();
  if (!d) throw ApiError.notFound('Device not found');
  await recordAudit(req, {
    action: 'notification.device.unregister',
    entityType: 'PushDevice',
    entityId: d._id,
    message: `Removed push device "${d.label}"`,
    metadata: { platform: d.platform, host: d.endpointHost },
  });
  return { removed: true, _id: String(d._id) };
}

// ------------------------------------------------------------------ preferences

export async function getPreferences(user) {
  const u = await User.findById(user.id).select('notificationPreferences preferredLanguage').lean();
  if (!u) throw ApiError.notFound('User not found');
  return { preferences: normalisePreferences(u.notificationPreferences), language: u.preferredLanguage || 'en', push: pushConfig(), timezone: env.collegeTimezone };
}

export async function updatePreferences(user, body, req) {
  const u = await User.findById(user.id).select('notificationPreferences preferredLanguage');
  if (!u) throw ApiError.notFound('User not found');
  const before = normalisePreferences(u.notificationPreferences);
  const { preferences, error } = mergePreferences(before, body);
  if (error) throw new ApiError(400, error.code, error.message, [{ field: error.field, message: error.message }]);
  const changed = [];
  if (preferences.pushEnabled !== before.pushEnabled) changed.push('pushEnabled');
  for (const t of PUSH_TOPICS) if (preferences.topics[t] !== before.topics[t]) changed.push(`topics.${t}`);
  if (JSON.stringify(preferences.quietHours) !== JSON.stringify(before.quietHours)) changed.push('quietHours');
  if (body.language && body.language !== u.preferredLanguage) changed.push('language');

  u.notificationPreferences = { ...preferences, updatedAt: new Date() };
  if (body.language) u.preferredLanguage = body.language;
  await u.save();
  if (body.language) await PushDevice.updateMany({ user: user.id }, { $set: { language: body.language } });
  if (changed.length) {
    await recordAudit(req, { action: 'notification.preferences.update', entityType: 'User', entityId: user.id, message: 'Updated notification preferences', metadata: { changed } });
  }
  return { preferences: normalisePreferences(u.notificationPreferences), language: u.preferredLanguage, changed };
}

// ------------------------------------------------------------------ queueing

const BATCH = 200;

/** Queue push delivery for stored notifications (best effort: never breaks the caller). */
export async function queuePush(notifications) {
  const ids = notifications.filter((n) => n.push?.status === 'pending').map((n) => String(n._id));
  for (let i = 0; i < ids.length; i += BATCH) {
    const chunk = ids.slice(i, i + BATCH);
    try {
      await queue.add('push.deliver', { uniqueKey: `push:${chunk[0]}:${chunk.length}`, payload: { ids: chunk }, maxAttempts: 4 });
    } catch (err) {
      console.error('[push] could not queue delivery:', err.message);
    }
  }
}

/** Called when an announcement goes live (PUBLISHED). Queued once per announcement. */
export async function queueAnnouncementBroadcast(annId) {
  try {
    await queue.add('push.broadcast', { uniqueKey: `broadcast:announcement:${annId}`, payload: { announcementId: String(annId) }, maxAttempts: 4 });
  } catch (err) {
    console.error('[push] could not queue announcement broadcast:', err.message);
  }
}

/** Called when an emergency alert goes ACTIVE. Queued once per alert. */
export async function queueEmergencyBroadcast(alertId) {
  try {
    await queue.add('push.emergency', { uniqueKey: `broadcast:emergency:${alertId}`, payload: { alertId: String(alertId) }, maxAttempts: 4 });
    // Emergencies should not wait for the next worker poll.
    if (env.schedulerEnabled) setImmediate(() => runDue(new Date()).catch(() => {}));
  } catch (err) {
    console.error('[push] could not queue emergency broadcast:', err.message);
  }
}

// ------------------------------------------------------------------ broadcasts

/** Insert one notification per recipient, skipping recipients who already have this dedupeKey. */
async function insertForRecipients(userFilter, doc) {
  const created = [];
  const cursor = User.find(userFilter).select('_id').lean().cursor({ batchSize: 500 });
  let batch = [];
  const flush = async () => {
    if (!batch.length) return;
    const docs = batch.map((recipient) => ({ ...doc, recipient }));
    batch = [];
    try {
      created.push(...(await Notification.insertMany(docs, { ordered: false })));
    } catch (err) {
      // E11000 for recipients who already have it (a retried job): keep the ones that were inserted.
      if (err?.insertedDocs) created.push(...err.insertedDocs);
      else if (Array.isArray(err?.results)) created.push(...err.results.filter(Boolean));
      if (!(err?.code === 11000 || err?.writeErrors?.every?.((e) => e.code === 11000))) throw err;
    }
  };
  for await (const u of cursor) {
    batch.push(u._id);
    if (batch.length >= 500) await flush();
  }
  await flush();
  return created;
}

export async function broadcastAnnouncement(announcementId) {
  const ann = await Announcement.findById(announcementId).select('title content category priority isEmergency audience targetDepartments createdBy status languageVersions').lean();
  if (!ann) return { skipped: 'missing' };
  if (ann.status !== 'published') return { skipped: `status ${ann.status}` };
  const priority = priorityForAnnouncement(ann);
  const topic = topicForNotification({ type: 'announcement_new', category: ann.category });
  const created = await insertForRecipients(recipientFilterForAnnouncement(ann), {
    type: 'announcement_new',
    title: ann.title,
    message: (ann.content?.text || '').slice(0, 500),
    link: `/m/announcements/${ann._id}`,
    entityType: 'Announcement',
    entityId: ann._id,
    topic,
    priority,
    category: ann.category,
    dedupeKey: `announcement:${ann._id}`,
    push: { status: pushEnabled() ? 'pending' : 'disabled' },
  });
  for (const n of created) emitToUser(n.recipient, 'notification:new', { _id: String(n._id), type: n.type, title: n.title, link: n.link, priority: n.priority });
  await queuePush(created);
  return { recipients: created.length };
}

export async function broadcastEmergency(alertId, now = new Date()) {
  const a = await EmergencyAlert.findById(alertId).select('title message severity status startAt endAt').lean();
  if (!a) return { skipped: 'missing' };
  // Never announce an alert that is no longer live (a late retry must not look like a new emergency).
  if (a.status !== 'active' || new Date(a.endAt) <= now) return { skipped: `status ${a.status}` };
  const created = await insertForRecipients(
    { isActive: true },
    {
      type: 'emergency_alert',
      title: a.title,
      message: a.message,
      link: '/m',
      entityType: 'EmergencyAlert',
      entityId: a._id,
      topic: 'emergency',
      priority: 'emergency',
      category: 'emergency',
      dedupeKey: `emergency:${a._id}`,
      push: { status: pushEnabled() ? 'pending' : 'disabled' },
    },
  );
  for (const n of created) emitToUser(n.recipient, 'notification:new', { _id: String(n._id), type: n.type, title: n.title, link: n.link, priority: n.priority });
  await queuePush(created);
  return { recipients: created.length };
}

// ------------------------------------------------------------------ delivery

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i;
      i += 1;
      out[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return out;
}

function ttlFor(n, alertEnd, now) {
  if (n.priority !== 'emergency') return env.push.ttlSeconds;
  const untilEnd = alertEnd ? Math.floor((new Date(alertEnd) - now) / 1000) : env.push.emergencyTtlSeconds;
  return Math.max(60, Math.min(env.push.emergencyTtlSeconds, untilEnd));
}

/**
 * Send pushes for pending notifications. Idempotent: only notifications still "pending" are sent,
 * and each is moved to its final status right after its devices answered.
 * If EVERY device failed with a temporary error, the notification stays pending and the job
 * throws so the queue retries later (nothing was delivered, so a retry cannot duplicate).
 */
export async function deliverPushes(ids, now = new Date(), { force = false } = {}) {
  const p = getPushProvider();
  const notes = await Notification.find({ _id: { $in: ids }, 'push.status': 'pending' }).lean();
  if (!notes.length) return { sent: 0 };
  const userIds = [...new Set(notes.map((n) => String(n.recipient)))];
  const users = new Map(
    (await User.find({ _id: { $in: userIds } }).select('isActive tokenVersion notificationPreferences preferredLanguage').lean()).map((u) => [String(u._id), u]),
  );
  const devices = await PushDevice.find({ user: { $in: userIds }, isActive: true }).select('+subscription').lean();
  const byUser = new Map();
  for (const d of devices) {
    const u = users.get(String(d.user));
    if (!u || (u.tokenVersion ?? 0) !== (d.tokenVersion ?? 0)) continue; // sessions were revoked after registration
    if (!byUser.has(String(d.user))) byUser.set(String(d.user), []);
    byUser.get(String(d.user)).push(d);
  }
  const alertEnds = new Map();
  const alertIds = notes.filter((n) => n.entityType === 'EmergencyAlert' && n.entityId).map((n) => n.entityId);
  if (alertIds.length) {
    for (const a of await EmergencyAlert.find({ _id: { $in: alertIds } }).select('endAt status').lean()) alertEnds.set(String(a._id), a);
  }
  const annIds = notes.filter((n) => n.type === 'announcement_new' && n.entityId).map((n) => n.entityId);
  const teVersions = new Map();
  if (annIds.length) {
    for (const a of await Announcement.find({ _id: { $in: annIds } }).select('languageVersions').lean()) {
      const te = a.languageVersions?.te;
      if (te?.title) teVersions.set(String(a._id), { title: te.title, message: te.text || te.description || '' });
    }
  }

  let retryNeeded = false;
  const summary = { sent: 0, partial: 0, failed: 0, skipped: 0, noDevices: 0 };
  for (const n of notes) {
    const u = users.get(String(n.recipient));
    const finish = (status, extra = {}) =>
      Notification.updateOne({ _id: n._id, 'push.status': 'pending' }, { $set: { 'push.status': status, 'push.at': new Date(), ...extra } });
    if (!u || !u.isActive) {
      await finish('disabled');
      summary.skipped += 1;
      continue;
    }
    const alert = n.entityType === 'EmergencyAlert' ? alertEnds.get(String(n.entityId)) : null;
    if (alert && (alert.status !== 'active' || new Date(alert.endAt) <= now)) {
      await finish('expired'); // the alert ended before we could send: never push a stale emergency
      summary.skipped += 1;
      continue;
    }
    const topic = n.topic || topicForNotification(n);
    const decision = force ? { send: true } : pushDecision({ preferences: u.notificationPreferences, topic, priority: n.priority, now, timeZone: env.collegeTimezone, providerEnabled: p.name !== 'disabled' });
    if (!decision.send) {
      await finish(decision.status);
      summary.skipped += 1;
      continue;
    }
    const devs = byUser.get(String(n.recipient)) || [];
    if (!devs.length) {
      await finish('no_devices');
      summary.noDevices += 1;
      continue;
    }
    const results = await mapLimit(devs, env.push.concurrency, async (d) => {
      let sub;
      try {
        sub = JSON.parse(decryptSecret(d.subscription, env.push.encryptionKey));
      } catch {
        await PushDevice.updateOne({ _id: d._id }, { $set: { isActive: false, disabledReason: 'unreadable', lastFailureAt: new Date(), lastFailureCode: 'DECRYPT_FAILED' } });
        return { ok: false, retryable: false, code: 'DECRYPT_FAILED' };
      }
      const language = d.language || u.preferredLanguage || 'en';
      const ttl = ttlFor(n, alert?.endAt, now);
      const payload = buildPushPayload(n, { language, ttlSeconds: ttl, now, localized: teVersions.get(String(n.entityId)) });
      const r = await p.send(sub, payload, { ttlSeconds: ttl, urgency: n.priority === 'emergency' ? 'high' : n.priority === 'high' ? 'normal' : 'low' });
      if (r.ok) {
        await PushDevice.updateOne({ _id: d._id }, { $set: { lastSuccessAt: new Date(), consecutiveFailures: 0 } });
      } else if (r.gone) {
        // The browser unsubscribed or the subscription expired: forget it.
        await PushDevice.deleteOne({ _id: d._id });
      } else {
        const failures = (d.consecutiveFailures || 0) + 1;
        const disable = failures >= env.push.maxConsecutiveFailures;
        await PushDevice.updateOne(
          { _id: d._id },
          { $set: { lastFailureAt: new Date(), lastFailureCode: r.code, consecutiveFailures: failures, ...(disable ? { isActive: false, disabledReason: 'too_many_failures' } : {}) } },
        );
      }
      return r;
    });
    const accepted = results.filter((r) => r.ok).length;
    const failed = results.length - accepted;
    if (!accepted && results.every((r) => r.retryable)) {
      retryNeeded = true; // stays pending; the job is retried
      continue;
    }
    const status = accepted === results.length ? 'sent' : accepted ? 'partial' : 'failed';
    await finish(status, { 'push.devices': results.length, 'push.accepted': accepted, 'push.failed': failed });
    summary[status === 'sent' ? 'sent' : status === 'partial' ? 'partial' : 'failed'] += 1;
  }
  if (retryNeeded) {
    const err = new Error('Every device failed temporarily; will retry');
    err.retry = true;
    throw err;
  }
  return summary;
}

/**
 * After the last retry a notification may still be pending: mark it failed so its status is honest.
 * (Runs from the push.deliver job on its final attempt.)
 */
async function deliverWithFinalAttempt(payload, { job, now }) {
  try {
    return await deliverPushes(payload.ids, now);
  } catch (err) {
    if (job && job.attempts >= job.maxAttempts) {
      await Notification.updateMany({ _id: { $in: payload.ids }, 'push.status': 'pending' }, { $set: { 'push.status': 'failed', 'push.at': new Date() } });
      return { gaveUp: true };
    }
    throw err;
  }
}

/** Send a test push to the signed-in user's own devices (Profile → Notifications). */
export async function sendTestPush(user, req) {
  if (!pushEnabled()) throw new ApiError(503, 'PUSH_NOT_CONFIGURED', 'Push notifications are not configured on the server');
  const count = await PushDevice.countDocuments({ user: user.id, isActive: true });
  if (!count) throw new ApiError(409, 'NO_DEVICES', 'This account has no device registered for notifications');
  const [n] = await Notification.insertMany([
    { recipient: user.id, type: 'system', title: 'Test notification', message: 'Notifications are working on this device.', link: '/m/settings', topic: 'important', priority: 'normal', push: { status: 'pending' } },
  ]);
  // A test must reach the device even if topics are off or it is quiet hours (the user asked for it).
  // It contains no personal data.
  const summary = await deliverPushes([n._id], new Date(), { force: true });
  const fresh = await Notification.findById(n._id).lean();
  await recordAudit(req, { action: 'notification.test', entityType: 'Notification', entityId: n._id, message: 'Sent a test push to own devices', metadata: { ...fresh.push } });
  return { push: fresh.push, provider: getPushProvider().name, simulated: Boolean(getPushProvider().simulated), summary };
}

registerJobHandler('push.deliver', deliverWithFinalAttempt);
registerJobHandler('push.broadcast', ({ announcementId }) => broadcastAnnouncement(announcementId));
registerJobHandler('push.emergency', ({ alertId }, { now }) => broadcastEmergency(alertId, now));
```

### `backend/src/services/mobileService.js`

**Purpose:** NEW. Mobile dashboard, feed, details (with delivery status for allowed users), read/saved state and offline sync.

```javascript
import mongoose from 'mongoose';
import { ANNOUNCEMENT_STATUS as S, ROLE_LABELS } from '../config/constants.js';
import { PERMISSIONS as P, hasPermission } from '../config/permissions.js';
import { Announcement, AnnouncementState, EmergencyAlert, Notification, PublishingLog } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/sanitize.js';
import { canUserApprove, canView, visibilityFilter } from './announcementPolicy.js';
import { expireDueAnnouncements } from './announcementService.js';
import { operatorSummary } from './ledJobService.js';
import { signMediaUrl } from './mediaService.js';
import { feedForMeFilter } from './pushPolicy.js';

/**
 * Phase 10: mobile API. Read-only views over existing data, shaped small for phones.
 * Every query starts from announcementPolicy.visibilityFilter (the same rule as the web app), so
 * the mobile app can never show more than the user is allowed to see.
 */

const LIST_FIELDS = 'title description content.text category priority isEmergency audience department targetDepartments publishedAt startAt endAt contentType content.media languageVersions status createdBy';
const clip = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
const ref = (d) => (d && d.name ? { _id: String(d._id), name: d.name, code: d.code } : null);
const oid = (v) => new mongoose.Types.ObjectId(String(v));

function itemDTO(a, state) {
  const te = a.languageVersions?.te || null;
  return {
    _id: String(a._id),
    title: a.title,
    summary: clip(a.content?.text || a.description, 180),
    te: te?.title ? { title: te.title, summary: clip(te.text || te.description, 180) } : null,
    category: a.category,
    priority: a.priority,
    isEmergency: Boolean(a.isEmergency),
    audience: a.audience || 'all',
    department: ref(a.department),
    targetDepartments: (a.targetDepartments || []).map(ref).filter(Boolean),
    status: a.status,
    publishedAt: a.publishedAt,
    startAt: a.startAt,
    endAt: a.endAt,
    hasMedia: Boolean(a.content?.media),
    mediaType: ['image', 'video'].includes(a.contentType) ? a.contentType : null,
    isRead: Boolean(state?.readAt),
    isSaved: Boolean(state?.savedAt),
  };
}

async function statesFor(userId, annIds) {
  if (!annIds.length) return new Map();
  const rows = await AnnouncementState.find({ user: userId, announcement: { $in: annIds } }).lean();
  return new Map(rows.map((r) => [String(r.announcement), r]));
}

async function readIdsOf(userId) {
  return (await AnnouncementState.find({ user: userId, readAt: { $ne: null } }).select('announcement').lean()).map((r) => r.announcement);
}

/** The base filter of the mobile feed: visible to the user AND published (live). */
function feedBase(user, scope = 'for_me') {
  const and = [visibilityFilter(user), { status: S.PUBLISHED }];
  if (scope !== 'all') and.push(feedForMeFilter(user));
  return and;
}

export async function mobileFeed(user, q) {
  await expireDueAnnouncements();
  const and = feedBase(user, q.scope);
  if (q.category) and.push({ category: q.category });
  if (q.department) and.push({ $or: [{ targetDepartments: oid(q.department) }, { department: oid(q.department) }] });
  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), 'i');
    and.push({ $or: [{ title: rx }, { description: rx }, { 'content.text': rx }, { 'languageVersions.te.title': rx }, { 'languageVersions.te.text': rx }] });
  }
  if (q.saved === 'true') {
    const saved = (await AnnouncementState.find({ user: user.id, savedAt: { $ne: null } }).select('announcement').lean()).map((r) => r.announcement);
    and.push({ _id: { $in: saved } });
  }
  if (q.unread === 'true') and.push({ _id: { $nin: await readIdsOf(user.id) } });
  const filter = { $and: and };
  const [items, total] = await Promise.all([
    Announcement.find(filter)
      .select(LIST_FIELDS)
      .populate([{ path: 'department', select: 'name code' }, { path: 'targetDepartments', select: 'name code' }])
      .sort({ publishedAt: -1, _id: -1 })
      .skip((q.page - 1) * q.limit)
      .limit(q.limit)
      .lean(),
    Announcement.countDocuments(filter),
  ]);
  const states = await statesFor(user.id, items.map((a) => a._id));
  return {
    items: items.map((a) => itemDTO(a, states.get(String(a._id)))),
    meta: { page: q.page, limit: q.limit, total, totalPages: Math.max(1, Math.ceil(total / q.limit)), servedAt: new Date().toISOString() },
  };
}

/** Latest LED delivery per screen — only for users allowed to see delivery status. */
async function deliverySummary(user, ann) {
  const isOwner = String(ann.createdBy?._id ?? ann.createdBy) === String(user.id);
  const sameDept = user.department && ann.department && String(ann.department?._id ?? ann.department) === String(user.department);
  const allowed = hasPermission(user.role, P.SCREENS_MONITOR) || isOwner || (hasPermission(user.role, P.DELIVERY_READ_DEPARTMENT) && sameDept);
  if (!allowed) return null;
  const rows = await PublishingLog.aggregate([
    { $match: { announcement: ann._id } },
    { $sort: { createdAt: -1 } },
    { $group: { _id: '$screen', state: { $first: '$state' }, isSimulated: { $first: '$isSimulated' }, updatedAt: { $first: '$updatedAt' }, screenName: { $first: '$screenName' } } },
    { $lookup: { from: 'screens', localField: '_id', foreignField: '_id', as: 's', pipeline: [{ $project: { name: 1 } }] } },
  ]);
  const screens = rows.map((r) => ({ screen: { _id: String(r._id), name: r.s?.[0]?.name || r.screenName || 'Screen' }, state: r.state, isSimulated: r.isSimulated, updatedAt: r.updatedAt }));
  return {
    screens,
    simulatedOnly: screens.length > 0 && screens.every((s) => s.isSimulated),
    // True ONLY when a real (non-simulated) controller confirmed the display.
    physicalDisplayConfirmed: screens.some((s) => !s.isSimulated && s.state === 'display_confirmed'),
  };
}

export async function mobileAnnouncement(user, id) {
  await expireDueAnnouncements();
  const ann = await Announcement.findById(id)
    .populate([
      { path: 'department', select: 'name code' },
      { path: 'targetDepartments', select: 'name code' },
      { path: 'createdBy', select: 'name' },
      { path: 'approvedBy', select: 'name' },
    ])
    .lean();
  if (!ann || !canView(user, ann)) throw ApiError.notFound('Announcement not found');
  const state = (await statesFor(user.id, [ann._id])).get(String(ann._id));
  const te = ann.languageVersions?.te || null;
  const en = ann.languageVersions?.en || null;
  return {
    ...itemDTO(ann, state),
    description: ann.description || '',
    text: ann.content?.text || '',
    en: en ? { title: en.title || '', description: en.description || '', text: en.text || '' } : null,
    te: te ? { title: te.title || '', description: te.description || '', text: te.text || '' } : null,
    primaryLanguage: ann.primaryLanguage || 'en',
    mediaUrl: ann.content?.media ? signMediaUrl(ann.content.media) : null,
    author: ann.createdBy?.name || null,
    approvedBy: ann.approvedBy?.name || null,
    approvedAt: ann.approvedAt || null,
    rejectionReason: String(ann.createdBy?._id) === String(user.id) ? ann.rejectionReason || '' : undefined,
    readAt: state?.readAt || null,
    savedAt: state?.savedAt || null,
    delivery: await deliverySummary(user, ann),
    servedAt: new Date().toISOString(),
  };
}

/** Mark read/unread and saved/unsaved. Only announcements the user can see. */
export async function setAnnouncementState(user, id, { read, saved }) {
  const ann = await Announcement.findById(id).select('status createdBy audience department').lean();
  if (!ann || !canView(user, ann)) throw ApiError.notFound('Announcement not found');
  const set = {};
  if (read !== undefined) set.readAt = read ? new Date() : null;
  if (saved !== undefined) set.savedAt = saved ? new Date() : null;
  const st = await AnnouncementState.findOneAndUpdate({ user: user.id, announcement: ann._id }, { $set: set }, { upsert: true, new: true }).lean();
  return { _id: String(ann._id), isRead: Boolean(st.readAt), isSaved: Boolean(st.savedAt), readAt: st.readAt, savedAt: st.savedAt };
}

/** Bulk state from the offline outbox: [{ id, read?, saved?, at }]. Unknown/invisible ids are reported, not fatal. */
export async function syncAnnouncementStates(user, changes) {
  const results = [];
  for (const c of changes) {
    try {
      results.push({ id: c.id, ok: true, ...(await setAnnouncementState(user, c.id, c)) });
    } catch (err) {
      results.push({ id: c.id, ok: false, code: err.code || 'ERROR' });
    }
  }
  return { results };
}

export async function mobileDashboard(user, now = new Date()) {
  await expireDueAnnouncements();
  const base = { $and: feedBase(user, 'for_me') };
  const readIds = await readIdsOf(user.id);
  const [latest, unreadAnnouncements, categoryRows, saved, unreadNotifications, emergencies] = await Promise.all([
    Announcement.find(base).select(LIST_FIELDS).populate({ path: 'department', select: 'name code' }).sort({ publishedAt: -1, _id: -1 }).limit(6).lean(),
    Announcement.countDocuments({ $and: [...base.$and, { _id: { $nin: readIds } }] }),
    Announcement.aggregate([{ $match: { isDeleted: { $ne: true }, ...base } }, { $group: { _id: '$category', count: { $sum: 1 } } }]),
    AnnouncementState.countDocuments({ user: user.id, savedAt: { $ne: null } }),
    Notification.countDocuments({ recipient: user.id, isRead: false }),
    // LIVE emergencies only, straight from the database (never cached by the app).
    EmergencyAlert.find({ status: 'active', startAt: { $lte: now }, endAt: { $gt: now } }).select('title message severity startAt endAt').sort({ startAt: -1 }).limit(5).lean(),
  ]);
  const states = await statesFor(user.id, latest.map((a) => a._id));

  const widgets = {};
  if (hasPermission(user.role, P.ANN_CREATE)) {
    const rows = await Announcement.aggregate([{ $match: { createdBy: oid(user.id), isDeleted: { $ne: true } } }, { $group: { _id: '$status', count: { $sum: 1 } } }]);
    widgets.mine = Object.fromEntries(rows.map((r) => [r._id, r.count]));
  }
  if (hasPermission(user.role, P.ANN_READ_DEPARTMENT) && user.department) {
    const [pending, recent] = await Promise.all([
      Announcement.countDocuments({ department: user.department, status: S.PENDING }),
      Announcement.find({ department: user.department, status: { $ne: S.DRAFT } }).select('title status category createdBy updatedAt').populate({ path: 'createdBy', select: 'name' }).sort({ updatedAt: -1 }).limit(5).lean(),
    ]);
    widgets.department = { pending, recent: recent.map((a) => ({ _id: String(a._id), title: a.title, status: a.status, category: a.category, author: a.createdBy?.name || null, updatedAt: a.updatedAt })) };
  }
  if (canUserApprove(user)) {
    const [pending, emergencyPending] = await Promise.all([
      Announcement.countDocuments({ status: S.PENDING, createdBy: { $ne: user.id } }),
      EmergencyAlert.countDocuments({ status: 'pending_approval' }),
    ]);
    widgets.approvals = { pending, emergencyPending };
  }
  if (hasPermission(user.role, P.SCREENS_MONITOR)) {
    const s = await operatorSummary(now);
    widgets.led = {
      simulatorMode: s.simulatorMode,
      pendingJobs: s.pendingJobs,
      failed24h: (s.last24h.real.failed || 0) + (s.last24h.simulated.failed || 0),
      gatewaysOnline: s.gateways.filter((g) => g.connected).length,
      gatewaysTotal: s.gateways.length,
      screens: s.screens.length,
    };
  }

  return {
    servedAt: now.toISOString(),
    user: { name: user.name, role: user.role, roleLabel: ROLE_LABELS[user.role] || user.role, department: user.department ? String(user.department) : null },
    counts: { unreadAnnouncements, unreadNotifications, saved },
    latest: latest.map((a) => itemDTO(a, states.get(String(a._id)))),
    categories: Object.fromEntries(categoryRows.map((r) => [r._id, r.count])),
    emergencies: emergencies.map((e) => ({ _id: String(e._id), title: e.title, message: e.message, severity: e.severity, startAt: e.startAt, endAt: e.endAt, live: true })),
    widgets,
  };
}
```

### `backend/src/services/notificationService.js`

**Purpose:** UPDATED. notifyUsers queues pushes; DTO adds topic/priority/push; history filters.

```javascript
import { ROLES } from '../config/constants.js';
import { Notification, User } from '../models/index.js';
import { emitToUser } from '../socket/index.js';
import { ApiError } from '../utils/ApiError.js';
import { topicForNotification } from './pushPolicy.js';
import { pushEnabled, queuePush } from './pushService.js';

export function toNotificationDTO(n) {
  return {
    _id: String(n._id),
    type: n.type,
    title: n.title,
    message: n.message,
    link: n.link,
    entityType: n.entityType,
    entityId: n.entityId ? String(n.entityId) : null,
    isRead: n.isRead,
    readAt: n.readAt,
    createdAt: n.createdAt,
    // Phase 10
    topic: n.topic || topicForNotification(n),
    priority: n.priority || 'normal',
    category: n.category || null,
    push: n.push?.status ? { status: n.push.status, devices: n.push.devices || 0, accepted: n.push.accepted || 0, failed: n.push.failed || 0, at: n.push.at || null } : null,
  };
}

/**
 * Store a notification for each recipient, push it live over Socket.IO and (Phase 10) queue a
 * push notification to their registered devices. Preferences are applied by the push worker.
 */
export async function notifyUsers(recipientIds, { type, title, message = '', link = '', entityType = null, entityId = null, priority = 'normal' }) {
  const ids = [...new Set((recipientIds || []).filter(Boolean).map(String))];
  if (!ids.length) return [];
  const topic = topicForNotification({ type });
  const push = { status: pushEnabled() ? 'pending' : 'disabled' };
  const docs = await Notification.insertMany(
    ids.map((recipient) => ({ recipient, type, title, message, link, entityType, entityId, topic, priority, push })),
  );
  for (const d of docs) emitToUser(d.recipient, 'notification:new', toNotificationDTO(d));
  await queuePush(docs);
  return docs;
}

/** Active users who may approve: every Principal, plus explicitly authorised Super Admins. */
export async function approverIds({ exclude } = {}) {
  const users = await User.find({
    isActive: true,
    $or: [{ role: ROLES.PRINCIPAL }, { role: ROLES.SUPER_ADMIN, canApproveAnnouncements: true }],
    ...(exclude ? { _id: { $ne: exclude } } : {}),
  })
    .select('_id')
    .lean();
  return users.map((u) => String(u._id));
}

export async function operatorIds() {
  const users = await User.find({ isActive: true, role: ROLES.LED_OPERATOR }).select('_id').lean();
  return users.map((u) => String(u._id));
}

// ---------------------------------------------------------------- notification center API

export async function listNotifications(user, { page, limit, unread, topic, type }) {
  const filter = {
    recipient: user.id,
    ...(unread === 'true' ? { isRead: false } : {}),
    ...(topic ? { topic } : {}),
    ...(type ? { type } : {}),
  };
  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ recipient: user.id, isRead: false }),
  ]);
  return {
    items: items.map(toNotificationDTO),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)), unreadCount },
  };
}

export async function unreadCount(user) {
  return Notification.countDocuments({ recipient: user.id, isRead: false });
}

/** Users can only mark THEIR OWN notifications; others' return 404. */
export async function markRead(user, id) {
  const n = await Notification.findOneAndUpdate(
    { _id: id, recipient: user.id },
    { $set: { isRead: true, readAt: new Date() } },
    { new: true },
  ).lean();
  if (!n) throw ApiError.notFound('Notification not found');
  return toNotificationDTO(n);
}

export async function markAllRead(user) {
  const res = await Notification.updateMany({ recipient: user.id, isRead: false }, { $set: { isRead: true, readAt: new Date() } });
  return { updated: res.modifiedCount };
}
```

### `backend/src/services/announcementPolicy.js`

**Purpose:** UPDATED. Students never see audience "staff"; HOD reads own department.

```javascript
/**
 * Pure announcement access rules — no database, no I/O.
 * Kept separate from announcementService.js so every permission decision can be unit-tested
 * in isolation (see tests/announcementPolicy.test.js).
 */
import { ANNOUNCEMENT_STATUS as S, APPROVED_OR_LATER, EDITABLE_STATUSES, ROLES, STUDENT_ROLES } from '../config/constants.js';
import { PERMISSIONS as P, hasPermission, hasUserPermission } from '../config/permissions.js';
import { ApiError } from '../utils/ApiError.js';

export const MAX_WINDOW_DAYS = 366;

const idOf = (v) => String(v?._id ?? v);

/** Phase 10: students never see announcements whose audience is "staff". */
export function isStudentRole(role) {
  return STUDENT_ROLES.includes(role);
}

/** MongoDB filter of announcements the user may see. */
export function visibilityFilter(user) {
  const { role } = user;
  if (hasPermission(role, P.ANN_READ_ALL)) return {};
  const or = [];
  if (hasPermission(role, P.ANN_READ_OWN) || hasPermission(role, P.EMERGENCY_CREATE)) or.push({ createdBy: user.id });
  if (hasPermission(role, P.ANN_READ_APPROVED)) or.push({ status: { $in: APPROVED_OR_LATER } });
  // Phase 10: HOD reviews every announcement of their own department (read-only).
  if (hasPermission(role, P.ANN_READ_DEPARTMENT) && user.department) or.push({ department: user.department });
  if (hasPermission(role, P.ANN_READ_PUBLISHED)) {
    or.push(isStudentRole(role) ? { status: S.PUBLISHED, audience: { $ne: 'staff' } } : { status: S.PUBLISHED });
  }
  return or.length ? { $or: or } : { _id: null };
}

/** Same rule as visibilityFilter, evaluated on one document. */
export function canView(user, ann) {
  const { role } = user;
  if (hasPermission(role, P.ANN_READ_ALL)) return true;
  if ((hasPermission(role, P.ANN_READ_OWN) || hasPermission(role, P.EMERGENCY_CREATE)) && idOf(ann.createdBy) === idOf(user.id)) return true;
  if (hasPermission(role, P.ANN_READ_APPROVED) && APPROVED_OR_LATER.includes(ann.status)) return true;
  if (hasPermission(role, P.ANN_READ_DEPARTMENT) && user.department && ann.department && idOf(ann.department) === idOf(user.department)) return true;
  if (!hasPermission(role, P.ANN_READ_PUBLISHED) || ann.status !== S.PUBLISHED) return false;
  return !(isStudentRole(role) && ann.audience === 'staff');
}

/**
 * What the current user may do with this announcement. Returned to the client so the UI
 * shows exactly the buttons the server will accept.
 * Staff: own drafts only. Emergency alerts need emergency:create. Super Admin: any draft.
 */
export function computeActions(user, ann) {
  const isOwner = idOf(ann.createdBy) === idOf(user.id);
  const isSuperAdmin = user.role === ROLES.SUPER_ADMIN;
  const editable = EDITABLE_STATUSES.includes(ann.status);
  const editPerm = ann.isEmergency ? P.EMERGENCY_CREATE : P.ANN_EDIT_OWN_DRAFT;
  const submitPerm = ann.isEmergency ? P.EMERGENCY_CREATE : P.ANN_SUBMIT;
  const mayEdit = isSuperAdmin || (isOwner && hasPermission(user.role, editPerm));
  const maySubmit = isSuperAdmin || (isOwner && hasPermission(user.role, submitPerm));
  return {
    isOwner,
    canEdit: editable && mayEdit,
    canDelete: editable && mayEdit,
    canSubmit: editable && maySubmit,
    // Phase 4: approval rules (self-approval, explicit Super Admin authorisation, expiry).
    canApprove: approvalDenial(user, ann) === null,
    canReject: approvalDenial(user, ann) === null,
    // Publishing endpoint arrives in Phase 5; the rule is enforced here already.
    canPublish: publishDenial(user, ann) === null,
  };
}

// ------------------------------------------------------------------ Phase 4: approval

/** Principal always; Super Admin only with explicit authorisation (User.canApproveAnnouncements). */
export function canUserApprove(user) {
  return hasUserPermission(user, P.ANN_APPROVE);
}

/**
 * Why this user may NOT approve/reject this announcement, or null if they may.
 *  - 403 NOT_AUTHORIZED_APPROVER   role/authorisation missing (staff, operator, viewer, unauthorised Super Admin)
 *  - 404 NOT_FOUND                 no such announcement
 *  - 409 NOT_PENDING               only PENDING items can be reviewed
 *  - 403 SELF_APPROVAL_FORBIDDEN   nobody reviews their own announcement — except a Principal
 *                                  authorising their own EMERGENCY alert (they are the authority)
 *  - 403 EMERGENCY_AUTH_REQUIRED   emergency alerts need emergency:authorize
 *  - 409 EXPIRED                   the end time has already passed
 */
export function approvalDenial(user, ann, now = new Date()) {
  if (!canUserApprove(user)) {
    return new ApiError(403, 'NOT_AUTHORIZED_APPROVER', 'Only the Principal or an authorised Super Admin can review announcements');
  }
  if (!ann) return ApiError.notFound('Announcement not found');
  if (ann.status !== S.PENDING) {
    return new ApiError(409, 'NOT_PENDING', `This announcement is ${ann.status}; only pending announcements can be reviewed`);
  }
  const isOwner = idOf(ann.createdBy) === idOf(user.id);
  if (isOwner && !(ann.isEmergency && user.role === ROLES.PRINCIPAL)) {
    return new ApiError(403, 'SELF_APPROVAL_FORBIDDEN', 'You cannot review your own announcement');
  }
  if (ann.isEmergency && !hasUserPermission(user, P.EMERGENCY_AUTHORIZE)) {
    return new ApiError(403, 'EMERGENCY_AUTH_REQUIRED', 'You are not authorised to approve emergency alerts');
  }
  if (ann.endAt && new Date(ann.endAt) <= now) {
    return new ApiError(409, 'EXPIRED', 'The display window has already ended; this announcement can no longer be approved');
  }
  return null;
}

/**
 * Why this user may NOT publish this announcement, or null if they may.
 * Operators (and Super Admin) publish ONLY announcements with a recorded approval.
 * Rejected, draft, pending and expired content is refused.
 */
export function publishDenial(user, ann, now = new Date()) {
  if (!hasUserPermission(user, P.ANN_PUBLISH)) {
    return new ApiError(403, 'FORBIDDEN', 'Only LED Operators can publish announcements');
  }
  if (!ann) return ApiError.notFound('Announcement not found');
  if (ann.status === S.REJECTED) {
    return new ApiError(409, 'REJECTED_NOT_PUBLISHABLE', 'Rejected announcements cannot be published');
  }
  if (!APPROVED_OR_LATER.includes(ann.status) || !ann.approvedAt || !ann.approvedBy) {
    return new ApiError(409, 'NOT_APPROVED', 'Only approved announcements can be published');
  }
  if (ann.endAt && new Date(ann.endAt) <= now) {
    return new ApiError(409, 'EXPIRED', 'The display window has already ended');
  }
  return null;
}

/**
 * Decide whether a change is allowed. Returns null when allowed, otherwise the ApiError
 * to throw: 404 if the user cannot see it, 403 NOT_OWNER, or 409 NOT_EDITABLE.
 */
export function changeDenial(user, ann, action) {
  if (!ann || !canView(user, ann)) return ApiError.notFound('Announcement not found');
  const actions = computeActions(user, ann);
  const allowed = { edit: actions.canEdit, delete: actions.canDelete, submit: actions.canSubmit }[action];
  if (allowed) return null;
  if (!EDITABLE_STATUSES.includes(ann.status)) {
    return new ApiError(409, 'NOT_EDITABLE', `This announcement is ${ann.status}. Only drafts and rejected announcements can be changed.`);
  }
  return new ApiError(403, 'NOT_OWNER', 'You can only change your own announcements');
}

/** Throws if the user may not create/hold an announcement in this category. */
export function assertCategoryAllowed(user, category) {
  if (category === 'emergency' && !hasPermission(user.role, P.EMERGENCY_CREATE)) {
    throw new ApiError(403, 'EMERGENCY_NOT_ALLOWED', 'Only the Principal or Super Admin can create emergency alerts', [
      { field: 'category', message: 'Only the Principal or Super Admin can create emergency alerts' },
    ]);
  }
  if (category !== 'emergency' && !hasPermission(user.role, P.ANN_CREATE)) {
    throw new ApiError(403, 'FORBIDDEN', 'Your role can only create emergency alerts', [
      { field: 'category', message: 'Your role can only create emergency alerts' },
    ]);
  }
}

/**
 * Screens (with `departments`) the user may NOT target. Empty array = all allowed.
 * Users with screens:target_any may target anything; others only screens of their department.
 */
export function unassignableScreens(user, screens) {
  if (hasPermission(user.role, P.SCREENS_TARGET_ANY)) return [];
  const dept = user.department ? String(user.department) : null;
  return screens.filter((s) => !dept || !(s.departments || []).map(String).includes(dept));
}

/** Scrolling text must scroll; static text must not. */
export function normaliseAnimation(contentType, animation) {
  const scrolling = animation === 'scroll_left' || animation === 'scroll_right';
  if (contentType === 'scrolling_text') return scrolling ? animation : 'scroll_left';
  return scrolling || !animation ? 'none' : animation; // static text: none / fade / blink
}

/** Field problems that block submission (excluding the screen-assignment DB check). */
export function basicSubmissionProblems(ann, now = new Date()) {
  const problems = [];
  if (!ann.content?.text) problems.push({ field: 'content.text', message: 'Message is required' });
  if (!ann.targetScreens?.length) problems.push({ field: 'targetScreens', message: 'Choose at least one LED screen' });
  if (!ann.startAt) problems.push({ field: 'startAt', message: 'Start date and time are required' });
  if (!ann.endAt) problems.push({ field: 'endAt', message: 'End date and time are required' });
  if (ann.endAt && ann.endAt <= now) problems.push({ field: 'endAt', message: 'End time must be in the future' });
  if (ann.startAt && ann.endAt && ann.endAt <= ann.startAt) problems.push({ field: 'endAt', message: 'End time must be after the start time' });
  if (ann.startAt && ann.endAt && ann.endAt - ann.startAt > MAX_WINDOW_DAYS * 86400000) {
    problems.push({ field: 'endAt', message: `The display window can be at most ${MAX_WINDOW_DAYS} days` });
  }
  // Phase 7: AI-written text (and its translations) must be reviewed by a person first.
  if (ann.generatedByAI && !ann.aiGenerationMetadata?.humanVerifiedAt) {
    problems.push({ field: 'aiReview', message: 'Confirm that you reviewed the AI-generated text and translations before submitting' });
  }
  return problems;
}
```

### `backend/src/services/announcementService.js`

**Purpose:** UPDATED. department=mine filter (HOD review).

```javascript
import { ANNOUNCEMENT_STATUS as S, EXPIRABLE_STATUSES } from '../config/constants.js';
import { env } from '../config/env.js';
import { PERMISSIONS as P, hasPermission } from '../config/permissions.js';
import { Announcement, ApprovalLog, AuditLog, Department, Screen } from '../models/index.js';
import { computeContentHash } from '../models/Announcement.js';
import { ApiError } from '../utils/ApiError.js';
import { parseDateInput } from '../utils/datetime.js';
import { escapeRegex } from '../utils/sanitize.js';
import { assertAttachableMedia, signMediaUrl } from './mediaService.js';
import {
  assertCategoryAllowed,
  basicSubmissionProblems,
  canView,
  changeDenial,
  computeActions,
  normaliseAnimation,
  unassignableScreens,
  visibilityFilter,
} from './announcementPolicy.js';
import { emitToUsers } from '../socket/index.js';
import { recordAudit } from './auditService.js';
import { approverIds, notifyUsers } from './notificationService.js';

// Re-exported so existing imports keep working.
export { canView, computeActions, visibilityFilter };

const PEOPLE = 'name email role';
const DETAIL_POPULATE = [
  { path: 'createdBy', select: PEOPLE },
  { path: 'lastEditedBy', select: PEOPLE },
  { path: 'approvedBy', select: PEOPLE },
  { path: 'rejectedBy', select: PEOPLE },
  { path: 'publishedBy', select: PEOPLE },
  { path: 'department', select: 'name code' },
  { path: 'targetScreens', select: 'name code slug screenType building location dimensions integrationMode isDemo isActive displayStatus' },
  { path: 'targetDepartments', select: 'name code' }, // Phase 8
  { path: 'erpSource.connection', select: 'name mode' }, // Phase 8
];
const LIST_POPULATE = [
  { path: 'createdBy', select: PEOPLE },
  { path: 'targetScreens', select: 'name code dimensions' },
];
const ACTIVE_FOR_DUPLICATES = [S.DRAFT, S.PENDING, S.APPROVED, S.SCHEDULED, S.PUBLISHED];


// ------------------------------------------------------------------ visibility & actions

export function toDTO(ann, user) {
  const obj = typeof ann.toObject === 'function' ? ann.toObject() : { ...ann };
  delete obj.contentHash;
  delete obj.__v;
  // Phase 5: short-lived signed URL so the browser can show the image/video.
  if (obj.content?.media) {
    obj.content = { ...obj.content, mediaUrl: signMediaUrl(obj.content.media?._id ?? obj.content.media) };
  }
  return { ...obj, actions: computeActions(user, obj) };
}

// ------------------------------------------------------------------ helpers

function fieldError(code, status, field, message) {
  return new ApiError(status, code, message, [{ field, message }]);
}

/** Convert API date strings (wall clock in the college timezone, or ISO with offset) to Dates. */
function resolveDates(body, timeZone) {
  const out = {};
  for (const key of ['startAt', 'endAt']) {
    if (body[key] === undefined) continue;
    if (body[key] === null) {
      out[key] = null;
      continue;
    }
    const d = parseDateInput(body[key], timeZone);
    if (!d) throw fieldError('VALIDATION_ERROR', 400, key, 'This date and time does not exist');
    out[key] = d;
  }
  return out;
}

/** Throws unless every screen exists, is active and may be targeted by this user. */
export async function assertScreensAssignable(user, screenIds) {
  if (!screenIds?.length) return [];
  const screens = await Screen.find({ _id: { $in: screenIds }, isActive: true }).select('name departments').lean();
  if (screens.length !== screenIds.length) {
    throw fieldError('VALIDATION_ERROR', 400, 'targetScreens', 'One or more selected screens do not exist or are inactive');
  }
  const notAllowed = unassignableScreens(user, screens);
  if (notAllowed.length) {
    throw fieldError(
      'SCREEN_NOT_ASSIGNABLE',
      403,
      'targetScreens',
      `You can only target screens assigned to your department. Not allowed: ${notAllowed.map((s) => s.name).join(', ')}`,
    );
  }
  return screens;
}

async function assertNotDuplicate(user, data, excludeId = null) {
  const hash = computeContentHash(data);
  const dup = await Announcement.findOne({
    createdBy: user.id,
    contentHash: hash,
    status: { $in: ACTIVE_FOR_DUPLICATES },
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  })
    .select('_id title status')
    .lean();
  if (dup) {
    throw new ApiError(409, 'DUPLICATE_ANNOUNCEMENT', `You already have an announcement with the same title and message ("${dup.title}", ${dup.status})`, [
      { field: 'title', message: 'Duplicate of an existing announcement', id: String(dup._id) },
    ]);
  }
}

/** Load an announcement the user is about to change; enforces visibility, ownership and status. */
async function loadForChange(user, id, action) {
  const ann = await Announcement.findById(id);
  const denial = changeDenial(user, ann, action);
  if (denial) throw denial;
  return ann;
}

export async function loadDetailed(id) {
  return Announcement.findById(id).populate(DETAIL_POPULATE);
}

// ------------------------------------------------------------------ expiry

/**
 * Mark pending/approved/scheduled/published announcements whose end time has passed as EXPIRED.
 * Called by the background job and before reads, so lists are always current.
 */
export async function expireDueAnnouncements(now = new Date()) {
  const due = await Announcement.find({ status: { $in: EXPIRABLE_STATUSES }, endAt: { $ne: null, $lte: now } })
    .select('_id title status')
    .lean();
  if (!due.length) return 0;
  const res = await Announcement.updateMany(
    { _id: { $in: due.map((d) => d._id) }, status: { $in: EXPIRABLE_STATUSES } },
    { $set: { status: S.EXPIRED, expiredAt: now } },
  );
  await AuditLog.insertMany(
    due.map((d) => ({
      actor: null,
      actorRole: 'system',
      action: 'announcement.expire',
      entityType: 'Announcement',
      entityId: d._id,
      message: `"${d.title}" expired (was ${d.status})`,
      metadata: { fromStatus: d.status },
    })),
  );
  return res.modifiedCount;
}

// ------------------------------------------------------------------ Phase 7: AI assistant fields

const toVersion = (v) => (v ? { title: v.title || '', description: v.description || '', text: v.displayText ?? v.text ?? '' } : null);
const CONTENT_KEYS = ['title', 'description', 'content', 'languageVersions', 'primaryLanguage'];

/** Map the AI fields of a create/update body onto the announcement (never touches status). */
function applyAiFields(target, body, user, { isNew }) {
  if (body.originalText !== undefined) target.originalText = body.originalText;
  if (body.primaryLanguage !== undefined) target.primaryLanguage = body.primaryLanguage;
  if (body.languageVersions !== undefined) {
    target.languageVersions = {
      en: body.languageVersions.en === undefined ? (target.languageVersions?.en ?? null) : toVersion(body.languageVersions.en),
      te: body.languageVersions.te === undefined ? (target.languageVersions?.te ?? null) : toVersion(body.languageVersions.te),
    };
  }
  if (body.generatedByAI !== undefined && (isNew || body.generatedByAI)) target.generatedByAI = body.generatedByAI;
  if (!target.generatedByAI) return;

  const current = target.aiGenerationMetadata?.toObject ? target.aiGenerationMetadata.toObject() : target.aiGenerationMetadata || {};
  const meta = { ...current };
  if (body.aiGeneration) Object.assign(meta, body.aiGeneration, { generatedAt: new Date() });
  if (isNew && !meta.generatedAt) meta.generatedAt = new Date();
  const contentChanged = !isNew && CONTENT_KEYS.some((k) => body[k] !== undefined);
  if (body.aiReviewConfirmed === true) {
    meta.humanVerifiedAt = new Date();
    meta.humanVerifiedBy = user.id;
  } else if (contentChanged || body.aiReviewConfirmed === false) {
    // Any edit after the review needs a new review.
    meta.humanVerifiedAt = null;
    meta.humanVerifiedBy = null;
  }
  if (contentChanged) meta.editedAfterGeneration = true;
  target.aiGenerationMetadata = meta;
}

// ------------------------------------------------------------------ CRUD

/**
 * @param {object} [internal] server-only fields that no request body may set:
 *   erpSource — Phase 8 provenance of a draft made from an ERP record.
 */
export async function createAnnouncement(user, body, req, internal = {}) {
  assertCategoryAllowed(user, body.category);
  const tz = env.collegeTimezone;
  const dates = resolveDates(body, tz);
  if (dates.startAt && dates.endAt && dates.endAt <= dates.startAt) {
    throw fieldError('VALIDATION_ERROR', 400, 'endAt', 'End time must be after the start time');
  }
  await assertScreensAssignable(user, body.targetScreens);

  const contentType = body.contentType || 'scrolling_text';
  if (contentType === 'image' || contentType === 'video') await assertAttachableMedia(user, body.content.media, contentType);
  const data = {
    title: body.title,
    description: body.description || '',
    category: body.category,
    priority: body.category === 'emergency' ? 'emergency' : body.priority || 'normal',
    contentType,
    content: { text: body.content.text || '', media: body.content.media || null },
    template: body.template || (body.category === 'emergency' ? 'emergency_alert' : 'none'),
    displaySettings: { ...body.displaySettings, animation: normaliseAnimation(contentType, body.displaySettings?.animation) },
    targetScreens: body.targetScreens,
    startAt: dates.startAt ?? null,
    endAt: dates.endAt ?? null,
    timezone: tz,
    status: S.DRAFT,
    createdBy: user.id,
    lastEditedBy: user.id,
    department: user.department || null,
    campus: user.campus || null,
  };
  applyAiFields(data, body, user, { isNew: true });
  await assertDepartmentsExist(body.targetDepartments);
  applyTargeting(data, body);
  if (internal.erpSource) data.erpSource = internal.erpSource;
  await assertNotDuplicate(user, data);

  const ann = await Announcement.create(data);
  await recordAudit(req, {
    action: 'announcement.create',
    entityType: 'Announcement',
    entityId: ann._id,
    message: `Created draft "${ann.title}"${ann.generatedByAI ? ' (AI-assisted)' : ''}`,
    metadata: {
      category: ann.category,
      status: ann.status,
      generatedByAI: ann.generatedByAI,
      aiReviewed: Boolean(ann.aiGenerationMetadata?.humanVerifiedAt),
      ...(ann.erpSource ? { erpRecord: String(ann.erpSource.record), erpType: ann.erpSource.type, erpMock: ann.erpSource.mock } : {}),
    },
  });
  return toDTO(await loadDetailed(ann._id), user);
}

async function assertDepartmentsExist(ids) {
  if (!ids?.length) return;
  const found = await Department.countDocuments({ _id: { $in: ids } });
  if (found !== ids.length) throw fieldError('VALIDATION_ERROR', 400, 'targetDepartments', 'One or more departments do not exist');
}

/** Phase 8: audience and department targeting. */
function applyTargeting(target, body) {
  if (body.audience !== undefined) target.audience = body.audience;
  if (body.targetDepartments !== undefined) target.targetDepartments = body.targetDepartments;
}

export async function updateAnnouncement(user, id, body, req) {
  const ann = await loadForChange(user, id, 'edit');
  const fromStatus = ann.status;

  if (body.category !== undefined && body.category !== ann.category) {
    assertCategoryAllowed(user, body.category);
    if (body.category !== 'emergency' && ann.isEmergency) {
      ann.isEmergency = false;
      if (body.priority === undefined) ann.priority = 'high';
    }
    ann.category = body.category;
  }
  for (const key of ['title', 'description', 'priority', 'contentType', 'template']) {
    if (body[key] !== undefined) ann[key] = body[key];
  }
  if (body.content) {
    if (body.content.text !== undefined) ann.content.text = body.content.text;
    if (body.content.media !== undefined) ann.content.media = body.content.media;
  }
  if (ann.contentType === 'image' || ann.contentType === 'video') {
    if (!ann.content.media) {
      throw new ApiError(400, 'VALIDATION_ERROR', `Upload a ${ann.contentType} first`, [{ field: 'content.media', message: `Upload a ${ann.contentType} first` }]);
    }
    if (body.content?.media !== undefined || body.contentType !== undefined) {
      await assertAttachableMedia(user, ann.content.media, ann.contentType);
    }
  } else if (body.contentType !== undefined) {
    ann.content.media = null; // switched back to text
  }
  if (body.targetScreens !== undefined) {
    await assertScreensAssignable(user, body.targetScreens);
    ann.targetScreens = body.targetScreens;
  }
  const dates = resolveDates(body, ann.timezone || env.collegeTimezone);
  Object.assign(ann, dates);

  if (body.displaySettings || body.contentType) {
    const current = ann.displaySettings?.toObject ? ann.displaySettings.toObject() : { ...ann.displaySettings };
    const merged = { ...current, ...(body.displaySettings || {}) };
    merged.animation = normaliseAnimation(ann.contentType, merged.animation);
    ann.displaySettings = merged;
  }

  applyAiFields(ann, body, user, { isNew: false });
  await assertDepartmentsExist(body.targetDepartments);
  applyTargeting(ann, body);

  // Editing a rejected announcement turns it back into a draft (the reason stays visible until resubmission).
  if (ann.status === S.REJECTED) ann.status = S.DRAFT;
  ann.lastEditedBy = user.id;
  ann.revision = (ann.revision || 1) + 1;

  await assertNotDuplicate(user, ann, ann._id);
  await ann.save();
  await recordAudit(req, {
    action: 'announcement.update',
    entityType: 'Announcement',
    entityId: ann._id,
    message: fromStatus === S.REJECTED ? `Edited rejected "${ann.title}" (now draft)` : `Edited "${ann.title}"`,
    metadata: { fields: Object.keys(body), fromStatus, toStatus: ann.status, revision: ann.revision },
  });
  return toDTO(await loadDetailed(ann._id), user);
}

export async function deleteAnnouncement(user, id, req) {
  const ann = await loadForChange(user, id, 'delete');
  await ann.softDelete(user.id);
  await recordAudit(req, {
    action: 'announcement.delete',
    entityType: 'Announcement',
    entityId: ann._id,
    message: `Deleted ${ann.status} "${ann.title}"`,
  });
  return { deleted: true, id: ann._id };
}

/** Problems that prevent submission, as [{ field, message }]. Empty = ready. */
export async function validateForSubmission(user, ann, now = new Date()) {
  const problems = basicSubmissionProblems(ann, now);
  if (ann.targetScreens?.length) {
    try {
      await assertScreensAssignable(user, ann.targetScreens.map((v) => String(v?._id ?? v)));
    } catch (err) {
      problems.push(...(err.details || [{ field: 'targetScreens', message: err.message }]));
    }
  }
  return problems;
}

export async function submitAnnouncement(user, id, req) {
  const ann = await loadForChange(user, id, 'submit');
  const problems = await validateForSubmission(user, ann);
  if (problems.length) {
    throw new ApiError(400, 'SUBMISSION_INCOMPLETE', 'Complete the highlighted fields before submitting', problems);
  }

  const fromStatus = ann.status;
  // Editing a rejected announcement turns it back into a draft, so check rejectedAt too.
  const wasRejected = fromStatus === S.REJECTED || Boolean(ann.rejectedAt);
  ann.status = S.PENDING;
  ann.submittedAt = new Date();
  ann.rejectedBy = null;
  ann.rejectedAt = null;
  ann.rejectionReason = '';
  ann.lastEditedBy = user.id;
  await ann.save();

  await ApprovalLog.create({
    announcement: ann._id,
    announcementTitle: ann.title,
    submittedBy: ann.createdBy,
    action: wasRejected ? 'resubmitted' : 'submitted',
    actor: user.id,
    actorRole: user.role,
    fromStatus,
    toStatus: S.PENDING,
    revision: ann.revision,
  });

  // Tell everyone who can approve (Principal, authorised Super Admins) — except the submitter.
  const approvers = await approverIds({ exclude: user.id });
  await notifyUsers(approvers, {
    type: 'announcement_submitted',
    title: ann.isEmergency ? 'Emergency alert awaiting authorisation' : 'Announcement awaiting approval',
    message: `"${ann.title}" was submitted by ${user.name}`,
    link: `/approvals/${ann._id}`,
    entityType: 'Announcement',
    entityId: ann._id,
  });
  emitToUsers(approvers, 'announcement:submitted', { id: String(ann._id), title: ann.title, status: ann.status, isEmergency: ann.isEmergency });

  await recordAudit(req, {
    action: 'announcement.submit',
    entityType: 'Announcement',
    entityId: ann._id,
    message: `Submitted "${ann.title}" for approval`,
    metadata: { fromStatus, toStatus: S.PENDING, notified: approvers.length },
  });
  return toDTO(await loadDetailed(ann._id), user);
}

// ------------------------------------------------------------------ queries

const SORTS = {
  newest: { createdAt: -1, _id: -1 },
  oldest: { createdAt: 1, _id: 1 },
  start_asc: { startAt: 1, createdAt: -1 },
  start_desc: { startAt: -1, createdAt: -1 },
  updated: { updatedAt: -1, _id: -1 },
  title: { title: 1, _id: 1 },
};

export async function listAnnouncements(user, q) {
  await expireDueAnnouncements();
  const and = [visibilityFilter(user)];
  if (q.category) and.push({ category: q.category });
  if (q.priority) and.push({ priority: q.priority });
  if (q.status?.length) and.push({ status: { $in: q.status } });
  if (q.mine === 'true') and.push({ createdBy: user.id });
  if (q.department === 'mine') and.push(user.department ? { department: user.department } : { _id: null }); // Phase 10
  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), 'i');
    and.push({ $or: [{ title: rx }, { description: rx }, { 'content.text': rx }] });
  }
  const filter = { $and: and };
  const skip = (q.page - 1) * q.limit;

  const [items, total] = await Promise.all([
    Announcement.find(filter).populate(LIST_POPULATE).sort(SORTS[q.sort]).skip(skip).limit(q.limit),
    Announcement.countDocuments(filter),
  ]);
  return {
    items: items.map((a) => toDTO(a, user)),
    meta: { page: q.page, limit: q.limit, total, totalPages: Math.max(1, Math.ceil(total / q.limit)) },
  };
}

export async function getAnnouncement(user, id) {
  await expireDueAnnouncements();
  const ann = await loadDetailed(id);
  if (!ann || !canView(user, ann)) throw ApiError.notFound('Announcement not found');
  return toDTO(ann, user);
}

/** Counts per status within what the user can see (for the dashboard chips). */
export async function announcementStats(user) {
  await expireDueAnnouncements();
  const rows = await Announcement.aggregate([
    { $match: { $and: [visibilityFilter(user), { isDeleted: { $ne: true } }] } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
  const byStatus = Object.fromEntries(Object.values(S).map((s) => [s, 0]));
  for (const r of rows) byStatus[r._id] = r.count;
  return { total: rows.reduce((n, r) => n + r.count, 0), byStatus };
}

function historyEntry(e, kind) {
  return {
    id: e._id,
    kind,
    at: e.createdAt,
    action: e.action,
    message: e.message || '',
    actor: e.actor ? { name: e.actor.name, role: e.actor.role } : { name: 'System', role: 'system' },
    fromStatus: e.fromStatus || e.metadata?.fromStatus || null,
    toStatus: e.toStatus || e.metadata?.toStatus || null,
    reason: e.reason || '',
  };
}

/** Timeline for one announcement: workflow (ApprovalLog) + edits (AuditLog). */
export async function announcementHistory(user, id) {
  const ann = await Announcement.findById(id).select('createdBy status').lean();
  if (!ann || !canView(user, ann)) throw ApiError.notFound('Announcement not found');
  const [approvals, audits] = await Promise.all([
    ApprovalLog.find({ announcement: id }).populate({ path: 'actor', select: 'name role' }).lean(),
    AuditLog.find({ entityType: 'Announcement', entityId: id }).populate({ path: 'actor', select: 'name role' }).lean(),
  ]);
  return [...approvals.map((e) => historyEntry(e, 'workflow')), ...audits.map((e) => historyEntry(e, 'audit'))].sort(
    (a, b) => new Date(b.at) - new Date(a.at),
  );
}

/** Activity feed across all announcements the user can see (including their deleted drafts). */
export async function announcementActivity(user, { page, limit }) {
  const filter = { entityType: 'Announcement' };
  let titles = new Map();
  if (!hasPermission(user.role, P.ANN_READ_ALL)) {
    const visible = await Announcement.find(visibilityFilter(user)).setOptions({ withDeleted: true }).select('_id title').limit(5000).lean();
    filter.entityId = { $in: visible.map((a) => a._id) };
    titles = new Map(visible.map((a) => [String(a._id), a.title]));
  }
  const [items, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate({ path: 'actor', select: 'name role' }).lean(),
    AuditLog.countDocuments(filter),
  ]);
  if (!titles.size && items.length) {
    const anns = await Announcement.find({ _id: { $in: items.map((i) => i.entityId) } }).setOptions({ withDeleted: true }).select('_id title').lean();
    titles = new Map(anns.map((a) => [String(a._id), a.title]));
  }
  return {
    items: items.map((e) => ({ ...historyEntry(e, 'audit'), announcementId: e.entityId, announcementTitle: titles.get(String(e.entityId)) || '(removed)' })),
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}
```

### `backend/src/services/ledService.js`

**Purpose:** UPDATED. Broadcast once when an announcement becomes published (manual or scheduled).

```javascript
import crypto from 'node:crypto';
import { ANNOUNCEMENT_STATUS as S, DELIVERY_STATES as D } from '../config/constants.js';
import { Announcement, DisplayContent, Media, PublishingLog, Screen } from '../models/index.js';
import { emitToAllUsers, emitToMonitors, emitToUsers } from '../socket/index.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/sanitize.js';
import { publishDenial } from './announcementPolicy.js';
import { loadDetailed, toDTO } from './announcementService.js';
import { recordAudit } from './auditService.js';
import { adapterFor } from './controllerAdapter.js';
import { canAdvanceDelivery, deliveryLabel, publishTargetsDenial, screenPublishDenial } from './displayPolicy.js';
import { refreshScreens, toDisplayItem } from './displayService.js';
import { onGatewayDelivery } from './gatewayService.js';
import { approverIds, notifyUsers } from './notificationService.js';
import { queueAnnouncementBroadcast } from './pushService.js';

/**
 * LED SERVICE — the publishing workflow.
 *   Staff creates → Principal approves → LED Operator selects screens → this service:
 *     1. checks the announcement is publishable (approved, not rejected/expired) and the screens
 *        are among those the Principal approved and are active
 *     2. freezes the approved content into a DisplayContent per screen
 *     3. creates a PublishingLog per screen (state "queued")
 *     4. hands each to the screen's controller adapter and records ONLY the states it has
 *        evidence for (gateway received → controller accepted → display confirmed / failed / unknown)
 * A simulated delivery is always flagged isSimulated and labelled "(simulated)".
 */

const SCREEN_FIELDS = 'name code slug integrationMode isDemo isActive displayStatus dimensions controller capabilities gateway';

export function deliveryDTO(log) {
  const ann = log.announcement;
  const scr = log.screen;
  return {
    _id: String(log._id),
    attemptId: log.attemptId,
    announcement: ann?.title !== undefined ? { _id: String(ann._id), title: ann.title } : { _id: String(ann), title: log.announcementTitle },
    screen: scr?.name ? { _id: String(scr._id), name: scr.name, code: scr.code, slug: scr.slug } : { _id: String(scr) },
    state: log.state,
    stateLabel: deliveryLabel(log.state, log.isSimulated),
    isSimulated: log.isSimulated,
    adapter: log.adapter,
    trigger: log.trigger,
    retryCount: log.retryCount,
    errorCode: log.errorCode || '',
    errorMessage: log.errorMessage || '',
    history: (log.stateHistory || []).map((h) => ({ state: h.state, label: deliveryLabel(h.state, log.isSimulated), at: h.at, detail: h.detail })),
    initiatedBy: log.initiatedBy?.name ? { name: log.initiatedBy.name, role: log.initiatedBy.role } : null,
    createdAt: log.createdAt,
    updatedAt: log.updatedAt,
  };
}

const LOG_POPULATE = [
  { path: 'announcement', select: 'title' },
  { path: 'screen', select: 'name code slug' },
  { path: 'initiatedBy', select: 'name role' },
];

/**
 * Apply one evidence step, forward-only and ATOMIC: the update only succeeds if the state is
 * still what we read (a concurrent gateway report cannot be overwritten by an older step).
 * Returns the populated log (possibly unchanged).
 */
export async function applyDeliveryState(logOrId, state, detail = '', code = '') {
  const id = logOrId?._id ?? logOrId;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const fresh = await PublishingLog.findById(id).select('state screen initiatedBy').lean();
    if (!fresh || !canAdvanceDelivery(fresh.state, state)) break;
    const set = { state };
    if (state === D.FAILED) {
      set.errorCode = String(code || 'DELIVERY_FAILED').slice(0, 60);
      set.errorMessage = String(detail).slice(0, 1000);
    }
    const res = await PublishingLog.updateOne(
      { _id: id, state: fresh.state },
      { $set: set, $push: { stateHistory: { state, at: new Date(), detail: String(detail).slice(0, 500) } } },
    );
    if (!res.modifiedCount) continue; // someone else advanced it; re-read and re-check

    if (state === D.DISPLAY_CONFIRMED || state === D.ACCEPTED_BY_CONTROLLER) {
      await Screen.updateOne(
        { _id: fresh.screen },
        { $set: { lastContentUpdateAt: new Date(), ...(state === D.DISPLAY_CONFIRMED ? { lastSuccessfulDeliveryAt: new Date() } : {}) } },
      );
    }
    const populated = await PublishingLog.findById(id).populate(LOG_POPULATE);
    const dto = deliveryDTO(populated);
    // Phase 9: tell the operator who started it, once (a delivery can fail only once — forward-only states).
    if (state === D.FAILED && fresh.initiatedBy) {
      await notifyUsers([fresh.initiatedBy], {
        type: 'led_delivery_failed',
        title: `Delivery failed${populated.isSimulated ? ' (simulated)' : ''}: ${populated.announcementTitle}`.slice(0, 150),
        message: `${dto.screen.name || 'Screen'}: ${String(detail).slice(0, 200)}`,
        link: `/led?job=${id}`,
        entityType: 'PublishingLog',
        entityId: id,
      }).catch(() => {});
    }
    emitToMonitors('delivery:update', dto);
    if (fresh.initiatedBy) emitToUsers([fresh.initiatedBy], 'delivery:update', dto);
    emitToMonitors('screen:status', { screenId: dto.screen._id, lastDelivery: { state: dto.state, label: dto.stateLabel, at: new Date().toISOString() } });
    return populated;
  }
  return PublishingLog.findById(id).populate(LOG_POPULATE);
}

// Gateway reports ("gateway:delivery") flow through the same forward-only rule.
onGatewayDelivery((log, state, detail, code) => applyDeliveryState(log, state, detail, code));

async function deliver(log, screen, content) {
  const adapter = adapterFor(screen);
  let current = log;
  try {
    const steps = await adapter.publishContent(toDisplayItem(content), { logId: log._id, attemptId: log.attemptId });
    for (const step of steps) current = await applyDeliveryState(current, step.state, step.detail, step.code);
  } catch (err) {
    current = await applyDeliveryState(current, D.FAILED, `Delivery error: ${err.message}`.slice(0, 300), 'ADAPTER_ERROR');
  }
  return current;
}

// ------------------------------------------------------------------ publish

export async function loadScreensForPublish(screenIds) {
  return Screen.find({ _id: { $in: screenIds } }).select(SCREEN_FIELDS).populate({ path: 'gateway', select: 'name isSimulated isActive' });
}

async function buildSnapshot(ann, extra = {}) {
  return {
    title: ann.title,
    category: ann.category,
    priority: ann.priority,
    isEmergency: ann.isEmergency,
    contentType: ann.contentType,
    text: ann.content?.text || '',
    media: ann.content?.media
      ? { id: ann.content.media, ...(await Media.findById(ann.content.media).select('kind mimeType').lean().then((m) => ({ kind: m?.kind || null, mimeType: m?.mimeType || null }))) }
      : { id: null, kind: null, mimeType: null },
    template: ann.template || 'none',
    displaySettings: ann.displaySettings?.toObject ? ann.displaySettings.toObject() : { ...ann.displaySettings },
    ...extra,
  };
}

/**
 * The ONE publishing path used by manual publishing, schedules and emergency alerts (Phase 6).
 * For each screen: freeze the approved content in a DisplayContent (one active copy per
 * announcement × screen × source), create a PublishingLog and deliver it through the screen's
 * controller adapter. Deliveries run in parallel; states come only from acknowledgements.
 *
 * Idempotent: a PublishingLog is unique per (attemptId, screen). Schedules and emergencies use a
 * DETERMINISTIC attemptId, so running the same activation twice never publishes twice — the
 * existing delivery is returned instead.
 */
export async function publishContentToScreens({
  ann,
  screens,
  publishedBy,
  initiatedBy = null,
  startAt = ann.startAt,
  endAt = ann.endAt,
  source = 'manual',
  sourceKey = 'manual',
  trigger = 'manual',
  attemptId = crypto.randomUUID(),
  links = {}, // { schedule, scheduleRun, emergencyAlert, schedulePriority, conflictPolicy, occurrenceKey }
  snapshotExtra = {},
}) {
  const now = new Date();
  const snapshot = await buildSnapshot(ann, snapshotExtra);
  const jobs = [];
  const reused = [];
  for (const screen of screens) {
    const existing = await PublishingLog.findOne({ attemptId, screen: screen._id }).populate(LOG_POPULATE);
    if (existing) {
      reused.push(existing); // this exact attempt already ran for this screen
      continue;
    }
    await DisplayContent.updateMany(
      { announcement: ann._id, screen: screen._id, sourceKey, status: 'active' },
      { $set: { status: 'superseded', endedAt: now } },
    );
    const content = await DisplayContent.create({
      announcement: ann._id,
      screen: screen._id,
      snapshot,
      startAt,
      endAt,
      isSimulated: screen.integrationMode === 'simulated',
      publishedBy,
      publishedAt: now,
      lastAttemptId: attemptId,
      source,
      sourceKey,
      schedule: links.schedule ?? null,
      scheduleRun: links.scheduleRun ?? null,
      occurrenceKey: links.occurrenceKey ?? null,
      schedulePriority: links.schedulePriority ?? null,
      conflictPolicy: links.conflictPolicy ?? null,
      emergencyAlert: links.emergencyAlert ?? null,
    });
    let log;
    try {
      log = await PublishingLog.create({
        attemptId,
        announcement: ann._id,
        announcementTitle: ann.title,
        screen: screen._id,
        gateway: screen.gateway?._id ?? null,
        initiatedBy,
        trigger,
        isSimulated: screen.integrationMode === 'simulated',
        adapter: adapterFor(screen).name,
        displayContent: content._id,
        schedule: links.schedule ?? null,
        scheduleRun: links.scheduleRun ?? null,
        emergencyAlert: links.emergencyAlert ?? null,
      });
    } catch (err) {
      if (err?.code !== 11000) throw err;
      // A parallel run of the same attempt won the race: keep its delivery, drop our copy.
      await DisplayContent.updateOne({ _id: content._id }, { $set: { status: 'superseded', endedAt: now } });
      reused.push(await PublishingLog.findOne({ attemptId, screen: screen._id }).populate(LOG_POPULATE));
      continue;
    }
    content.lastPublishingLog = log._id;
    await content.save();
    jobs.push({ log, screen, content });
  }
  const results = await Promise.all(jobs.map(({ log, screen, content }) => deliver(log, screen, content)));
  return { attemptId, logs: [...results, ...reused], deliveries: [...results, ...reused].map(deliveryDTO), created: results.length };
}

export async function publishAnnouncement(user, { announcementId, screenIds, attemptId: requestedAttemptId }, req) {
  const ann = await Announcement.findById(announcementId);
  const denial = publishDenial(user, ann);
  if (denial) {
    await recordAudit(req, {
      action: 'announcement.publish',
      entityType: 'Announcement',
      entityId: ann?._id ?? null,
      outcome: 'denied',
      message: `Publish refused: ${denial.code}`,
    });
    throw denial;
  }
  const targetsDenial = publishTargetsDenial(ann, screenIds);
  if (targetsDenial) throw targetsDenial;

  const screens = await loadScreensForPublish(screenIds);
  if (screens.length !== new Set(screenIds.map(String)).size) throw ApiError.notFound('One or more screens were not found');
  for (const screen of screens) {
    const d = screenPublishDenial(screen);
    if (d) throw d;
  }

  const now = new Date();
  // Announcement becomes SCHEDULED (starts later) or PUBLISHED (live now).
  const wasPublished = ann.status === S.PUBLISHED;
  ann.status = ann.startAt && ann.startAt > now ? S.SCHEDULED : S.PUBLISHED;
  if (!ann.publishedAt) ann.publishedAt = now;
  ann.publishedBy = user.id;
  await ann.save();

  const { attemptId, deliveries } = await publishContentToScreens({
    ann,
    screens,
    publishedBy: user.id,
    initiatedBy: user.id,
    trigger: ann.isEmergency ? 'emergency' : 'manual',
    ...(requestedAttemptId ? { attemptId: requestedAttemptId } : {}), // Phase 9: client idempotency key
  });

  await recordAudit(req, {
    action: 'announcement.publish',
    entityType: 'Announcement',
    entityId: ann._id,
    message: `Published "${ann.title}" to ${screens.length} screen(s)`,
    metadata: { attemptId, screens: deliveries.map((d) => ({ screen: d.screen.code, state: d.state, simulated: d.isSimulated })) },
  });

  const simulatedOnly = deliveries.every((d) => d.isSimulated);
  if (!wasPublished && String(ann.createdBy) !== String(user.id)) {
    await notifyUsers([ann.createdBy], {
      type: 'announcement_published',
      title: ann.status === S.SCHEDULED ? 'Announcement scheduled' : 'Announcement published',
      message: `"${ann.title}" was ${ann.status} to ${screens.length} screen(s)${simulatedOnly ? ' (simulated displays)' : ''}`,
      link: `/announcements/${ann._id}`,
      entityType: 'Announcement',
      entityId: ann._id,
    });
  }
  const payload = { id: String(ann._id), title: ann.title, status: ann.status, screens: screens.map((s) => String(s._id)), simulated: simulatedOnly };
  emitToUsers([ann.createdBy, ...(await approverIds())], 'announcement:published', payload);
  emitToMonitors('announcement:published', payload);
  if (ann.isEmergency && ann.status === S.PUBLISHED) emitToAllUsers('emergency:alert', { ...payload, text: ann.content?.text || '' });
  // Phase 10: tell the matching audience (in-app + push). Once per announcement; emergency alerts
  // are announced by the emergency service when the ALERT goes live.
  if (!wasPublished && ann.status === S.PUBLISHED && !ann.isEmergency) await queueAnnouncementBroadcast(ann._id);

  return { announcement: toDTO(await loadDetailed(ann._id), user), attemptId, deliveries };
}

// ------------------------------------------------------------------ retry / remove

export async function retryDelivery(user, logId, req) {
  const old = await PublishingLog.findById(logId);
  if (!old) throw ApiError.notFound('Delivery not found');
  if (![D.FAILED, D.UNKNOWN].includes(old.state)) {
    throw new ApiError(409, 'NOT_RETRYABLE', `Only failed or unknown deliveries can be retried (this one is ${old.state})`);
  }
  const ann = await Announcement.findById(old.announcement);
  const denial = publishDenial(user, ann);
  if (denial) throw denial;
  const content = old.displayContent
    ? await DisplayContent.findOne({ _id: old.displayContent, status: 'active' })
    : await DisplayContent.findOne({ announcement: old.announcement, screen: old.screen, status: 'active' });
  if (!content) throw new ApiError(409, 'NOT_ON_SCREEN', 'This content is no longer active on the screen; publish it again instead');
  const screen = await Screen.findById(old.screen).select(SCREEN_FIELDS).populate({ path: 'gateway', select: 'name isSimulated isActive' });
  const d = screenPublishDenial(screen);
  if (d) throw d;

  const log = await PublishingLog.create({
    attemptId: crypto.randomUUID(),
    announcement: old.announcement,
    announcementTitle: old.announcementTitle,
    screen: old.screen,
    gateway: screen.gateway?._id ?? null,
    initiatedBy: user.id,
    trigger: 'retry',
    isSimulated: screen.integrationMode === 'simulated',
    adapter: adapterFor(screen).name,
    displayContent: content._id,
    retryCount: (old.retryCount || 0) + 1,
    schedule: content.schedule ?? null,
    scheduleRun: content.scheduleRun ?? null,
    emergencyAlert: content.emergencyAlert ?? null,
  });
  content.lastPublishingLog = log._id;
  content.lastAttemptId = log.attemptId;
  await content.save();
  const result = await deliver(log, screen, content);
  await recordAudit(req, { action: 'delivery.retry', entityType: 'PublishingLog', entityId: log._id, message: `Retried delivery of "${old.announcementTitle}" → ${result.state}` });
  return deliveryDTO(result);
}

export async function removeDisplayContent(user, contentId, req) {
  const content = await DisplayContent.findById(contentId);
  if (!content || content.status !== 'active') throw ApiError.notFound('Active display content not found');
  content.status = 'removed';
  content.removedBy = user.id;
  content.removedAt = new Date();
  content.endedAt = content.removedAt;
  await content.save();
  const screen = await Screen.findById(content.screen).select(SCREEN_FIELDS).populate({ path: 'gateway', select: 'name isSimulated isActive' });
  if (screen) await adapterFor(screen).clearContent({ contentId: String(content._id) });
  await refreshScreens([content.screen]);
  await recordAudit(req, { action: 'display.remove', entityType: 'DisplayContent', entityId: content._id, message: `Removed "${content.snapshot.title}" from ${screen?.name || 'screen'}` });
  emitToMonitors('screen:status', { screenId: String(content.screen), contentRemoved: String(content._id) });
  return { removed: true, id: String(content._id) };
}

// ------------------------------------------------------------------ history

export async function listDeliveries({ page, limit, screen, announcement, state, simulated, search }) {
  const filter = {};
  if (screen) filter.screen = screen;
  if (announcement) filter.announcement = announcement;
  if (state?.length) filter.state = { $in: state };
  if (simulated === 'true') filter.isSimulated = true;
  if (simulated === 'false') filter.isSimulated = false;
  if (search) filter.announcementTitle = new RegExp(escapeRegex(search), 'i');
  const [items, total] = await Promise.all([
    PublishingLog.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(LOG_POPULATE),
    PublishingLog.countDocuments(filter),
  ]);
  return { items: items.map(deliveryDTO), meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}

// ------------------------------------------------------------------ scheduler hooks

/**
 * Called every minute by the background job:
 *  - SCHEDULED announcements whose start time arrived become PUBLISHED
 *  - display content whose end time passed becomes EXPIRED
 *  - open display pages of affected screens are re-synced
 * (Display pages ALSO switch on their own clock, so they stay correct during network drops.)
 */
export async function runDisplaySchedule(now = new Date()) {
  const started = await Announcement.find({ status: S.SCHEDULED, startAt: { $lte: now } }).select('_id title createdBy isEmergency').lean();
  if (started.length) {
    await Announcement.updateMany({ _id: { $in: started.map((a) => a._id) }, status: S.SCHEDULED }, { $set: { status: S.PUBLISHED } });
  }
  // Schedule/emergency content is expired by its own job (which also restores physical screens);
  // this sweep is only a safety net for those, so it waits 2 minutes before touching them.
  const grace = new Date(now.getTime() - 120_000);
  const ended = await DisplayContent.find({
    status: 'active',
    endAt: { $ne: null, $lte: now },
    $or: [{ source: { $in: ['manual', null] } }, { endAt: { $lte: grace } }],
  })
    .select('_id screen')
    .lean();
  if (ended.length) {
    await DisplayContent.updateMany({ _id: { $in: ended.map((c) => c._id) }, status: 'active' }, { $set: { status: 'expired', endedAt: now } });
  }
  const startedScreens = started.length
    ? (await DisplayContent.find({ announcement: { $in: started.map((a) => a._id) }, status: 'active' }).select('screen').lean()).map((c) => c.screen)
    : [];
  const screens = [...startedScreens, ...ended.map((c) => c.screen)];
  if (screens.length) await refreshScreens(screens);
  for (const a of started) emitToMonitors('announcement:published', { id: String(a._id), title: a.title, status: S.PUBLISHED, scheduled: true });
  for (const a of started) if (!a.isEmergency) await queueAnnouncementBroadcast(a._id); // Phase 10
  return { activated: started.length, expiredContent: ended.length };
}


// ------------------------------------------------------------------ Phase 6: automatic re-delivery

/**
 * Deliver ACTIVE content again as a new attempt (system-initiated). Used when:
 *   - a gateway comes back online (gateway offline recovery)
 *   - a scheduled/emergency delivery failed (automatic retry job)
 *   - an emergency ends on a physical screen (restore the content that was showing before)
 * Only content that is still active and inside its window is re-delivered. Simulated screens are
 * re-synced by the display page itself, so they never need this.
 */
export async function redeliverContent(content, { trigger = 'retry', detail = '' } = {}) {
  const screen = await Screen.findById(content.screen).select(SCREEN_FIELDS).populate({ path: 'gateway', select: 'name isSimulated isActive' });
  if (!screen || screenPublishDenial(screen)) return null;
  const old = content.lastPublishingLog ? await PublishingLog.findById(content.lastPublishingLog).lean() : null;
  const log = await PublishingLog.create({
    attemptId: crypto.randomUUID(),
    announcement: content.announcement,
    announcementTitle: content.snapshot?.title || '',
    screen: screen._id,
    gateway: screen.gateway?._id ?? null,
    initiatedBy: null,
    trigger,
    isSimulated: screen.integrationMode === 'simulated',
    adapter: adapterFor(screen).name,
    displayContent: content._id,
    retryCount: (old?.retryCount || 0) + 1,
    schedule: content.schedule ?? null,
    scheduleRun: content.scheduleRun ?? null,
    emergencyAlert: content.emergencyAlert ?? null,
    stateHistory: [{ state: D.QUEUED, at: new Date(), detail: detail.slice(0, 500) }],
  });
  await DisplayContent.updateOne({ _id: content._id }, { $set: { lastPublishingLog: log._id, lastAttemptId: log.attemptId } });
  return deliver(log, screen, content);
}

/** Content currently showing (or about to) whose last delivery did not succeed. */
async function contentNeedingDelivery(filter, now) {
  const items = await DisplayContent.find({ ...filter, status: 'active', $or: [{ endAt: null }, { endAt: { $gt: now } }] }).lean();
  if (!items.length) return [];
  const logs = await PublishingLog.find({ _id: { $in: items.map((c) => c.lastPublishingLog).filter(Boolean) } }).select('state').lean();
  const stateOf = new Map(logs.map((l) => [String(l._id), l.state]));
  return items.filter((c) => [D.FAILED, D.UNKNOWN].includes(stateOf.get(String(c.lastPublishingLog))));
}

/** A gateway reconnected: re-deliver every active item on its screens that did not get through. */
export async function redeliverForGateway(gatewayId, now = new Date()) {
  const screenIds = (await Screen.find({ gateway: gatewayId, isActive: true, integrationMode: 'hardware' }).select('_id').lean()).map((s) => s._id);
  if (!screenIds.length) return { redelivered: 0, contentIds: [] };
  const items = await contentNeedingDelivery({ screen: { $in: screenIds } }, now);
  const results = [];
  for (const c of items) results.push(await redeliverContent(c, { trigger: 'retry', detail: 'Gateway reconnected: automatic re-delivery' }));
  return { redelivered: results.filter(Boolean).length, states: results.filter(Boolean).map((r) => r.state), contentIds: items.map((c) => c._id) };
}

/** Retry one item if its last delivery failed (automatic retry job). */
export async function retryContentIfNeeded(contentId, now = new Date()) {
  const [c] = await contentNeedingDelivery({ _id: contentId }, now);
  if (!c) return { retried: false };
  const r = await redeliverContent(c, { trigger: 'retry', detail: 'Automatic retry after a failed delivery' });
  return { retried: Boolean(r), state: r?.state ?? null };
}

/**
 * After an emergency ends on PHYSICAL screens, send the content that should be showing now
 * (scheduled/normal items) to the controller again, so it does not keep showing the alert.
 * Simulated display pages restore themselves from display:sync.
 */
export async function restoreScreens(screenIds, now = new Date()) {
  const hw = (await Screen.find({ _id: { $in: screenIds }, integrationMode: 'hardware', isActive: true }).select('_id').lean()).map((s) => s._id);
  let restored = 0;
  const liveWindow = { $and: [{ $or: [{ startAt: null }, { startAt: { $lte: now } }] }, { $or: [{ endAt: null }, { endAt: { $gt: now } }] }] };
  for (const screenId of hw) {
    // Never push normal content over an emergency that is still live on this screen.
    if (await DisplayContent.exists({ screen: screenId, status: 'active', 'snapshot.isEmergency': true, ...liveWindow })) continue;
    const items = await DisplayContent.find({ screen: screenId, status: 'active', 'snapshot.isEmergency': { $ne: true }, ...liveWindow }).lean();
    for (const c of items) {
      if (await redeliverContent(c, { trigger: 'restore', detail: 'Emergency ended: restoring the previous content' })) restored += 1;
    }
  }
  return { restored };
}
```

### `backend/src/services/emergencyService.js`

**Purpose:** UPDATED. Broadcast once when an emergency alert becomes active.

```javascript
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { ANNOUNCEMENT_STATUS as AS, EMERGENCY_STATUS as ES, SEVERITY_RANK } from '../config/constants.js';
import { env } from '../config/env.js';
import { hasUserPermission, PERMISSIONS as P } from '../config/permissions.js';
import { queue, registerJobHandler, registerPlanner, runDue } from '../jobs/scheduleWorker.js';
import { Announcement, ApprovalLog, DisplayContent, EmergencyAlert, PublishingLog } from '../models/index.js';
import { emitToAllUsers, emitToMonitors, emitToUsers } from '../socket/index.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/sanitize.js';
import { parseDateInput } from '../utils/datetime.js';
import { assertScreensAssignable } from './announcementService.js';
import { recordAudit } from './auditService.js';
import { adapterFor } from './controllerAdapter.js';
import { screenPublishDenial } from './displayPolicy.js';
import { refreshScreens } from './displayService.js';
import { deliveryDTO, loadScreensForPublish, publishContentToScreens, restoreScreens } from './ledService.js';
import { approverIds, notifyUsers, operatorIds } from './notificationService.js';
import { queueEmergencyBroadcast } from './pushService.js';

/**
 * EMERGENCY ALERT SERVICE (Phase 6)
 *
 *   create   (emergency:create)     → pending_approval; approvers are notified immediately
 *   approve  (emergency:authorize)  → approved; a backing emergency Announcement is created with
 *                                     the approval recorded (Phase 4 invariant), optional
 *                                     publishNow for one-step priority publishing
 *   publish  (emergency:publish)    → delivered to every target screen through the normal pipeline;
 *                                     tier-4 content overrides everything else on those screens
 *   cancel   (publish or authorize) → removed from the screens; what was showing before
 *                                     (schedules, normal content) comes back by itself
 *   expire   (job at endAt)         → same as cancel, automatically
 * Every step is audited, appended to the alert's history and sent live over Socket.IO.
 * Self-approval follows EMERGENCY_SELF_APPROVAL (never | critical | all; default critical).
 */

const POPULATE = [
  { path: 'targetScreens', select: 'name code slug integrationMode displayStatus dimensions' },
  { path: 'createdBy', select: 'name role' },
  { path: 'approvedBy', select: 'name role' },
  { path: 'rejectedBy', select: 'name role' },
  { path: 'publishedBy', select: 'name role' },
  { path: 'cancelledBy', select: 'name role' },
  { path: 'events.by', select: 'name role' },
];
const LIVE = [ES.SCHEDULED, ES.ACTIVE];
const idOf = (v) => String(v?._id ?? v);
const who = (u) => (u?.name ? { _id: String(u._id), name: u.name, role: u.role } : null);
const refOf = (id) => `emergency:${id}`;

function actionsFor(user, a) {
  const isCreator = idOf(a.createdBy) === String(user.id);
  const canAuthorize = hasUserPermission(user, P.EMERGENCY_AUTHORIZE);
  const canPublish = hasUserPermission(user, P.EMERGENCY_PUBLISH);
  const selfOk = env.emergencySelfApproval === 'all' || (env.emergencySelfApproval === 'critical' && a.severity === 'critical');
  return {
    canApprove: a.status === ES.PENDING && canAuthorize && (!isCreator || selfOk),
    canReject: a.status === ES.PENDING && canAuthorize,
    canPublish: a.status === ES.APPROVED && canPublish && new Date(a.endAt) > new Date(),
    canCancel: [ES.PENDING, ES.APPROVED, ...LIVE].includes(a.status) && (canPublish || canAuthorize || (isCreator && a.status === ES.PENDING)),
  };
}

export function alertDTO(a, user) {
  const plain = a.toObject ? a.toObject() : a;
  return {
    _id: String(plain._id),
    title: plain.title,
    message: plain.message,
    severity: plain.severity,
    targetScreens: (plain.targetScreens || []).map((s) => (s?.name ? { _id: String(s._id), name: s.name, code: s.code, slug: s.slug, integrationMode: s.integrationMode, displayStatus: s.displayStatus, dimensions: s.dimensions } : { _id: idOf(s) })),
    startAt: plain.startAt,
    endAt: plain.endAt,
    timezone: plain.timezone,
    status: plain.status,
    createdBy: who(plain.createdBy) || { _id: idOf(plain.createdBy) },
    approvedBy: who(plain.approvedBy),
    approvedAt: plain.approvedAt,
    approvalComment: plain.approvalComment,
    selfApproved: plain.selfApproved,
    rejectedBy: who(plain.rejectedBy),
    rejectedAt: plain.rejectedAt,
    rejectionReason: plain.rejectionReason,
    publishedBy: who(plain.publishedBy),
    publishedAt: plain.publishedAt,
    cancelledBy: who(plain.cancelledBy),
    cancelledAt: plain.cancelledAt,
    cancelReason: plain.cancelReason,
    expiredAt: plain.expiredAt,
    announcementId: plain.announcement ? idOf(plain.announcement) : null,
    events: (plain.events || []).map((e) => ({ at: e.at, action: e.action, detail: e.detail, by: who(e.by) })),
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
    actions: user ? actionsFor(user, plain) : undefined,
  };
}

const event = (action, by, detail = '') => ({ at: new Date(), action, by: by ?? null, detail: String(detail).slice(0, 500) });

function summary(a) {
  return { id: String(a._id), title: a.title, message: a.message, severity: a.severity, status: a.status, screens: (a.targetScreens || []).map(idOf), startAt: a.startAt, endAt: a.endAt };
}

async function load(id) {
  if (!mongoose.isValidObjectId(id)) throw ApiError.notFound('Emergency alert not found');
  const a = await EmergencyAlert.findById(id);
  if (!a) throw ApiError.notFound('Emergency alert not found');
  return a;
}

/** Atomic status change: only succeeds if the alert is still in one of `from`. */
async function transition(id, from, set, ev) {
  const updated = await EmergencyAlert.findOneAndUpdate({ _id: id, status: { $in: from } }, { $set: set, $push: { events: ev } }, { new: true, runValidators: false });
  return updated;
}

// ------------------------------------------------------------------ create

export async function createAlert(user, body, req) {
  const tz = env.collegeTimezone;
  const now = new Date();
  const startAt = body.startAt ? parseDateInput(body.startAt, tz) : now;
  const endAt = parseDateInput(body.endAt, tz);
  const problems = [];
  if (!startAt) problems.push({ field: 'startAt', message: 'Invalid start time' });
  if (!endAt) problems.push({ field: 'endAt', message: 'Invalid expiry time' });
  if (startAt && endAt) {
    if (endAt <= startAt) problems.push({ field: 'endAt', message: 'Expiry must be after the start time' });
    if (endAt <= now) problems.push({ field: 'endAt', message: 'Expiry must be in the future' });
    if (endAt - startAt > env.emergencyMaxHours * 3600_000) problems.push({ field: 'endAt', message: `An emergency alert can last at most ${env.emergencyMaxHours} hours` });
  }
  if (problems.length) throw new ApiError(400, 'VALIDATION_ERROR', problems[0].message, problems);
  const screenIds = [...new Set(body.targetScreens.map(String))];
  await assertScreensAssignable(user, screenIds);

  const a = await EmergencyAlert.create({
    title: body.title,
    message: body.message,
    severity: body.severity,
    targetScreens: screenIds,
    startAt: startAt < now ? now : startAt,
    endAt,
    timezone: tz,
    createdBy: user.id,
    events: [event('created', user.id, `${body.severity} alert for ${screenIds.length} screen(s)`)],
  });
  await recordAudit(req, { action: 'emergency.create', entityType: 'EmergencyAlert', entityId: a._id, message: `Created ${a.severity} emergency alert "${a.title}"`, metadata: { severity: a.severity, screens: screenIds.length } });

  const approvers = await approverIds({ exclude: user.id });
  await notifyUsers(approvers, {
    type: 'emergency_pending',
    title: `${a.severity.toUpperCase()} emergency alert needs authorisation`,
    message: `"${a.title}" by ${user.name}`,
    link: `/emergency/${a._id}`,
    entityType: 'EmergencyAlert',
    entityId: a._id,
  });
  const payload = summary(a);
  emitToUsers([...approvers, String(user.id)], 'emergency:created', payload);
  emitToMonitors('emergency:created', payload);

  if (body.approveAndPublish) {
    // One-step flow for an authorised approver (subject to the self-approval rule).
    return approveAlert(user, a._id, { comment: 'Created and authorised in one step', publishNow: true }, req);
  }
  return alertDTO(await EmergencyAlert.findById(a._id).populate(POPULATE), user);
}

// ------------------------------------------------------------------ approve / reject

function selfApprovalDenial(user, a) {
  if (idOf(a.createdBy) !== String(user.id)) return null;
  const mode = env.emergencySelfApproval;
  if (mode === 'all' || (mode === 'critical' && a.severity === 'critical')) return null;
  return new ApiError(
    403,
    'SELF_APPROVAL_NOT_ALLOWED',
    mode === 'critical' ? 'You can only authorise your own alert when it is CRITICAL. Another approver must authorise this one.' : 'Another approver must authorise this alert.',
  );
}

export async function approveAlert(user, id, { comment = '', publishNow = false } = {}, req) {
  const now = new Date();
  const a = await load(id);
  if (!hasUserPermission(user, P.EMERGENCY_AUTHORIZE)) {
    await recordAudit(req, { action: 'emergency.approve', entityType: 'EmergencyAlert', entityId: a._id, outcome: 'denied', message: 'Not authorised to approve emergency alerts' });
    throw new ApiError(403, 'FORBIDDEN', 'You are not authorised to approve emergency alerts');
  }
  if (a.status !== ES.PENDING) throw new ApiError(409, 'NOT_PENDING', `This alert is ${a.status.replace('_', ' ')}`);
  const selfDenial = selfApprovalDenial(user, a);
  if (selfDenial) {
    await recordAudit(req, { action: 'emergency.approve', entityType: 'EmergencyAlert', entityId: a._id, outcome: 'denied', message: selfDenial.message });
    throw selfDenial;
  }
  if (a.endAt <= now) throw new ApiError(409, 'EXPIRED', 'This alert has already reached its expiry time');
  const self = idOf(a.createdBy) === String(user.id);

  // Backing announcement: same pipeline, display engine and delivery tracking as everything else.
  const ann = await Announcement.create({
    title: a.title,
    description: `Emergency alert (${a.severity})`,
    category: 'emergency',
    priority: 'emergency',
    isEmergency: true,
    contentType: 'static_text',
    content: { text: a.message },
    template: 'emergency_alert',
    displaySettings: { animation: a.severity === 'critical' ? 'blink' : 'none', textAlign: 'center', durationSeconds: 30, transition: 'none' },
    targetScreens: a.targetScreens,
    startAt: a.startAt,
    endAt: a.endAt,
    timezone: a.timezone,
    status: AS.APPROVED,
    createdBy: a.createdBy,
    submittedAt: a.createdAt,
    approvedBy: user.id,
    approvedAt: now,
    approvalComment: comment,
    emergencyAuthorizedBy: user.id,
    emergencyAuthorizedAt: now,
  });
  const updated = await transition(
    a._id,
    [ES.PENDING],
    { status: ES.APPROVED, approvedBy: user.id, approvedAt: now, approvalComment: comment, selfApproved: self, announcement: ann._id },
    event(self ? 'self_approved' : 'approved', user.id, comment),
  );
  if (!updated) {
    await Announcement.deleteOne({ _id: ann._id }); // lost the race to another approver
    throw new ApiError(409, 'NOT_PENDING', 'This alert was already decided by someone else');
  }
  await ApprovalLog.create({ announcement: ann._id, announcementTitle: ann.title, submittedBy: a.createdBy, action: 'emergency_authorized', actor: user.id, actorRole: user.role, fromStatus: AS.PENDING, toStatus: AS.APPROVED, comment: comment.slice(0, 500) });
  await recordAudit(req, { action: self ? 'emergency.self_approve' : 'emergency.approve', entityType: 'EmergencyAlert', entityId: a._id, message: `Authorised ${a.severity} emergency alert "${a.title}"${self ? ' (self-approved)' : ''}` });

  await notifyUsers([idOf(a.createdBy), ...(await operatorIds())].filter((x) => x !== String(user.id)), {
    type: 'emergency_approved',
    title: 'Emergency alert authorised',
    message: `"${a.title}" is ready to publish`,
    link: `/emergency/${a._id}`,
    entityType: 'EmergencyAlert',
    entityId: a._id,
  });
  const payload = summary(updated);
  emitToMonitors('emergency:approved', payload);
  emitToUsers([idOf(a.createdBy), ...(await approverIds())], 'emergency:approved', payload);

  if (publishNow && hasUserPermission(user, P.EMERGENCY_PUBLISH)) return publishAlert(user, a._id, req);
  return alertDTO(await EmergencyAlert.findById(a._id).populate(POPULATE), user);
}

export async function rejectAlert(user, id, { reason }, req) {
  const a = await load(id);
  if (!hasUserPermission(user, P.EMERGENCY_AUTHORIZE)) throw new ApiError(403, 'FORBIDDEN', 'You are not authorised to reject emergency alerts');
  const updated = await transition(a._id, [ES.PENDING], { status: ES.REJECTED, rejectedBy: user.id, rejectedAt: new Date(), rejectionReason: reason }, event('rejected', user.id, reason));
  if (!updated) throw new ApiError(409, 'NOT_PENDING', `This alert is ${a.status.replace('_', ' ')}`);
  await recordAudit(req, { action: 'emergency.reject', entityType: 'EmergencyAlert', entityId: a._id, message: `Rejected emergency alert "${a.title}": ${reason}` });
  await notifyUsers([idOf(a.createdBy)], { type: 'emergency_rejected', title: 'Emergency alert rejected', message: `"${a.title}": ${reason}`, link: `/emergency/${a._id}`, entityType: 'EmergencyAlert', entityId: a._id });
  emitToMonitors('emergency:rejected', summary(updated));
  emitToUsers([idOf(a.createdBy)], 'emergency:rejected', summary(updated));
  return alertDTO(await EmergencyAlert.findById(a._id).populate(POPULATE), user);
}

// ------------------------------------------------------------------ publish

export async function publishAlert(user, id, req) {
  const now = new Date();
  const a = await load(id);
  if (!hasUserPermission(user, P.EMERGENCY_PUBLISH)) {
    await recordAudit(req, { action: 'emergency.publish', entityType: 'EmergencyAlert', entityId: a._id, outcome: 'denied', message: 'Not allowed to publish emergency alerts' });
    throw new ApiError(403, 'FORBIDDEN', 'You are not allowed to publish emergency alerts');
  }
  if (a.status !== ES.APPROVED || !a.approvedBy || !a.announcement) {
    await recordAudit(req, { action: 'emergency.publish', entityType: 'EmergencyAlert', entityId: a._id, outcome: 'denied', message: `Publish refused: alert is ${a.status}` });
    throw new ApiError(409, a.status === ES.PENDING ? 'NOT_APPROVED' : 'NOT_PUBLISHABLE', a.status === ES.PENDING ? 'This alert has not been authorised yet' : `This alert is ${a.status} and cannot be published`);
  }
  if (a.endAt <= now) throw new ApiError(409, 'EXPIRED', 'This alert has already reached its expiry time');

  // Claim the publish (prevents double publishing when two operators click at once).
  const status = a.startAt > now ? ES.SCHEDULED : ES.ACTIVE;
  const claimed = await transition(a._id, [ES.APPROVED], { status, publishedBy: user.id, publishedAt: now }, event('published', user.id, status === ES.SCHEDULED ? 'Starts later' : 'Live now'));
  if (!claimed) throw new ApiError(409, 'NOT_PUBLISHABLE', 'This alert was already published');

  const ann = await Announcement.findById(a.announcement);
  ann.status = status === ES.SCHEDULED ? AS.SCHEDULED : AS.PUBLISHED;
  ann.publishedAt = now;
  ann.publishedBy = user.id;
  await ann.save();

  const screens = await loadScreensForPublish(a.targetScreens);
  const usable = screens.filter((s) => !screenPublishDenial(s));
  const skipped = screens.filter((s) => screenPublishDenial(s)).map((s) => s.name);
  const { deliveries } = await publishContentToScreens({
    ann,
    screens: usable,
    publishedBy: user.id,
    initiatedBy: user.id,
    startAt: a.startAt,
    endAt: a.endAt,
    source: 'emergency',
    sourceKey: `emergency:${a._id}`,
    trigger: 'emergency',
    attemptId: `emerg-${a._id}-${crypto.randomUUID().slice(0, 8)}`,
    links: { emergencyAlert: a._id },
    snapshotExtra: { severity: a.severity },
  });
  await EmergencyAlert.updateOne({ _id: a._id }, { $inc: { publishCount: 1 }, $push: { events: event('delivery', null, deliveries.map((d) => `${d.screen.name}: ${d.stateLabel}`).join('; ') + (skipped.length ? `; skipped (maintenance/disabled): ${skipped.join(', ')}` : '')) } });

  // Jobs: activate (if it starts later) and expire at endAt. Persistent, so they survive restarts.
  if (status === ES.SCHEDULED) await queue.add('emergency.activate', { uniqueKey: `emerg:${a._id}:activate`, runAt: a.startAt, payload: { alertId: String(a._id) }, ref: refOf(a._id) });
  await queue.add('emergency.expire', { uniqueKey: `emerg:${a._id}:expire`, runAt: a.endAt, payload: { alertId: String(a._id) }, ref: refOf(a._id) });
  // Automatic retries for physical screens that did not get it (gateway offline …).
  for (const d of deliveries.filter((x) => !x.isSimulated && ['failed', 'unknown'].includes(x.state))) {
    const content = await DisplayContent.findOne({ lastPublishingLog: d._id }).select('_id').lean();
    if (content) await queue.add('delivery.retry', { uniqueKey: `retry:${content._id}`, runAt: new Date(now.getTime() + Math.min(env.deliveryRetryDelayMs, 30_000)), payload: { contentId: String(content._id) }, maxAttempts: env.deliveryRetryLimit, ref: refOf(a._id) });
  }

  const allFailed = deliveries.length > 0 && deliveries.every((d) => d.state === 'failed');
  await recordAudit(req, {
    action: 'emergency.publish',
    entityType: 'EmergencyAlert',
    entityId: a._id,
    outcome: allFailed ? 'failure' : 'success',
    message: `Published ${a.severity} emergency alert "${a.title}" to ${usable.length} screen(s)`,
    metadata: { deliveries: deliveries.map((d) => ({ screen: d.screen.code, state: d.state, simulated: d.isSimulated })), skipped },
  });
  if (allFailed || skipped.length) {
    await notifyUsers([String(user.id), idOf(a.createdBy), ...(await operatorIds())], {
      type: 'emergency_failed',
      title: allFailed ? 'Emergency alert NOT delivered' : 'Emergency alert skipped some screens',
      message: allFailed ? `"${a.title}" could not be delivered to any screen` : `"${a.title}" skipped: ${skipped.join(', ')}`,
      link: `/emergency/${a._id}`,
      entityType: 'EmergencyAlert',
      entityId: a._id,
    });
  }
  const fresh = await EmergencyAlert.findById(a._id);
  const payload = { ...summary(fresh), deliveries: deliveries.map((d) => ({ screen: d.screen.name, state: d.state, label: d.stateLabel })) };
  emitToAllUsers('emergency:published', payload);
  if (status === ES.ACTIVE) emitToAllUsers('emergency:alert', { id: String(ann._id), alertId: String(a._id), title: a.title, text: a.message, severity: a.severity });
  if (status === ES.ACTIVE) await queueEmergencyBroadcast(a._id); // Phase 10: every user, in-app + push
  if (env.schedulerEnabled) setImmediate(() => runDue(new Date()).catch(() => {}));
  return { ...alertDTO(await EmergencyAlert.findById(a._id).populate(POPULATE), user), deliveries };
}

// ------------------------------------------------------------------ end (cancel / expire)

/** Take an alert off its screens; what was showing before comes back (priority queue). */
async function takeDown(a, now, status) {
  const contents = await DisplayContent.find({ emergencyAlert: a._id, status: 'active' }).lean();
  if (contents.length) {
    await DisplayContent.updateMany({ _id: { $in: contents.map((c) => c._id) }, status: 'active' }, { $set: { status: status === ES.CANCELLED ? 'removed' : 'expired', endedAt: now, ...(status === ES.CANCELLED ? { removedAt: now } : {}) } });
    const screens = await loadScreensForPublish(contents.map((c) => c.screen));
    for (const screen of screens) {
      const c = contents.find((x) => idOf(x.screen) === String(screen._id));
      if (screen.integrationMode === 'hardware') await adapterFor(screen).clearContent({ contentId: String(c._id) }).catch(() => {});
    }
    await refreshScreens(contents.map((c) => c.screen)); // simulated pages restore from the new playlist
  }
  const restored = contents.length ? await restoreScreens(contents.map((c) => c.screen), now) : { restored: 0 };
  if (a.announcement) {
    await Announcement.updateOne({ _id: a.announcement, status: { $in: [AS.APPROVED, AS.SCHEDULED, AS.PUBLISHED] } }, { $set: { status: AS.EXPIRED, expiredAt: now } });
  }
  await queue.cancel({ ref: refOf(a._id) });
  return { screens: contents.map((c) => String(c.screen)), restored: restored.restored };
}

export async function cancelAlert(user, id, { reason }, req) {
  const now = new Date();
  const a = await load(id);
  const acts = actionsFor(user, a.toObject());
  if (!acts.canCancel) {
    await recordAudit(req, { action: 'emergency.cancel', entityType: 'EmergencyAlert', entityId: a._id, outcome: 'denied', message: `Cancel refused (status ${a.status})` });
    if (![ES.PENDING, ES.APPROVED, ...LIVE].includes(a.status)) throw new ApiError(409, 'NOT_CANCELLABLE', `This alert is already ${a.status}`);
    throw new ApiError(403, 'FORBIDDEN', 'You are not allowed to cancel this alert');
  }
  const updated = await transition(a._id, [ES.PENDING, ES.APPROVED, ...LIVE], { status: ES.CANCELLED, cancelledBy: user.id, cancelledAt: now, cancelReason: reason }, event('cancelled', user.id, reason));
  if (!updated) throw new ApiError(409, 'NOT_CANCELLABLE', 'This alert has already ended');
  const r = await takeDown(updated, now, ES.CANCELLED);
  await recordAudit(req, { action: 'emergency.cancel', entityType: 'EmergencyAlert', entityId: a._id, message: `Cancelled emergency alert "${a.title}": ${reason}`, metadata: r });
  if (LIVE.includes(a.status)) {
    await notifyUsers([idOf(a.createdBy), ...(await operatorIds())].filter((x) => x !== String(user.id)), { type: 'emergency_cancelled', title: 'Emergency alert cancelled', message: `"${a.title}": ${reason}`, link: `/emergency/${a._id}`, entityType: 'EmergencyAlert', entityId: a._id });
  }
  emitToAllUsers('emergency:cancelled', { ...summary(updated), reason, restoredScreens: r.screens });
  return alertDTO(await EmergencyAlert.findById(a._id).populate(POPULATE), user);
}

export async function expireAlert(alertId, now = new Date()) {
  const a = await EmergencyAlert.findById(alertId);
  if (!a) return { skipped: 'missing' };
  if (a.endAt > now) return { skipped: 'not_due' };
  const updated = await transition(a._id, [ES.APPROVED, ...LIVE], { status: ES.EXPIRED, expiredAt: now }, event('expired', null, 'Reached its expiry time'));
  if (!updated) return { skipped: a.status };
  const r = await takeDown(updated, now, ES.EXPIRED);
  await recordAudit(null, { action: 'emergency.expire', entityType: 'EmergencyAlert', entityId: a._id, actor: null, message: `Emergency alert "${a.title}" expired`, metadata: r });
  emitToAllUsers('emergency:expired', { ...summary(updated), restoredScreens: r.screens });
  return { expired: true, ...r };
}

export async function activateAlert(alertId, now = new Date()) {
  const updated = await transition(alertId, [ES.SCHEDULED], { status: ES.ACTIVE }, event('activated', null, 'Start time reached'));
  if (!updated) return { skipped: true };
  await Announcement.updateOne({ _id: updated.announcement, status: AS.SCHEDULED }, { $set: { status: AS.PUBLISHED } });
  const screens = (await DisplayContent.find({ emergencyAlert: updated._id, status: 'active' }).select('screen').lean()).map((c) => c.screen);
  await refreshScreens(screens);
  emitToAllUsers('emergency:alert', { id: idOf(updated.announcement), alertId: String(updated._id), title: updated.title, text: updated.message, severity: updated.severity });
  emitToMonitors('emergency:activated', summary(updated));
  await queueEmergencyBroadcast(updated._id); // Phase 10: every user, in-app + push
  return { activated: true, at: now };
}

/** Planner: alerts whose expiry passed while the server was down are expired now (recovery). */
export async function planEmergencies(now = new Date()) {
  const due = await EmergencyAlert.find({ status: { $in: [ES.APPROVED, ...LIVE] }, endAt: { $lte: now } }).select('_id');
  for (const { _id } of due) await expireAlert(_id, now);
  const starting = await EmergencyAlert.find({ status: ES.SCHEDULED, startAt: { $lte: now } }).select('_id');
  for (const { _id } of starting) await activateAlert(_id, now);
  return { expired: due.length, activated: starting.length };
}

// ------------------------------------------------------------------ reads

export async function listAlerts(user, { page = 1, limit = 20, status, severity, search, from, to }) {
  const filter = {};
  if (status?.length) filter.status = { $in: status };
  if (severity?.length) filter.severity = { $in: severity };
  if (search) filter.title = new RegExp(escapeRegex(search), 'i');
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = parseDateInput(`${from}T00:00`, env.collegeTimezone);
    if (to) filter.createdAt.$lte = parseDateInput(`${to}T23:59`, env.collegeTimezone);
  }
  const [items, total] = await Promise.all([
    EmergencyAlert.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate(POPULATE),
    EmergencyAlert.countDocuments(filter),
  ]);
  return { items: items.map((a) => alertDTO(a, user)), meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}

export async function getAlert(user, id) {
  const a = await EmergencyAlert.findById((await load(id))._id).populate(POPULATE);
  const logs = await PublishingLog.find({ emergencyAlert: a._id })
    .sort({ createdAt: -1 })
    .limit(100)
    .populate([{ path: 'announcement', select: 'title' }, { path: 'screen', select: 'name code slug' }, { path: 'initiatedBy', select: 'name role' }]);
  return { ...alertDTO(a, user), deliveries: logs.map(deliveryDTO) };
}

export async function emergencyDashboard(user) {
  const now = new Date();
  const [live, pending, approved, recent, counts] = await Promise.all([
    EmergencyAlert.find({ status: { $in: LIVE } }).sort({ startAt: 1 }).populate(POPULATE),
    EmergencyAlert.find({ status: ES.PENDING }).sort({ createdAt: 1 }).populate(POPULATE),
    EmergencyAlert.find({ status: ES.APPROVED }).sort({ approvedAt: -1 }).populate(POPULATE),
    EmergencyAlert.find({ status: { $in: [ES.EXPIRED, ES.CANCELLED, ES.REJECTED] } }).sort({ updatedAt: -1 }).limit(10).populate(POPULATE),
    EmergencyAlert.aggregate([{ $match: { createdAt: { $gte: new Date(now.getTime() - 30 * 86_400_000) } } }, { $group: { _id: '$severity', n: { $sum: 1 } } }]),
  ]);
  const sortBySeverity = (list) => list.sort((x, y) => (SEVERITY_RANK[y.severity] || 0) - (SEVERITY_RANK[x.severity] || 0));
  return {
    live: sortBySeverity(live).map((a) => alertDTO(a, user)),
    pending: sortBySeverity(pending).map((a) => alertDTO(a, user)),
    approved: approved.map((a) => alertDTO(a, user)),
    recent: recent.map((a) => alertDTO(a, user)),
    last30dBySeverity: Object.fromEntries(counts.map((c) => [c._id, c.n])),
    generatedAt: now,
  };
}

/** Users allowed to receive emergency approvals (for UI hints). */
export async function approverCount() {
  return (await approverIds()).length;
}

// ------------------------------------------------------------------ worker wiring

registerJobHandler('emergency.expire', ({ alertId }, { now }) => expireAlert(alertId, now));
registerJobHandler('emergency.activate', ({ alertId }, { now }) => activateAlert(alertId, now));
registerPlanner(planEmergencies);
```

### `backend/src/middleware/authMiddleware.js`

**Purpose:** UPDATED. req.user.tokenVersion (push devices follow session revocation).

```javascript
import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { verifyAccessToken } from '../services/tokenService.js';
import { ApiError } from '../utils/ApiError.js';

// Routes a user may still call while a password change is pending.
const PASSWORD_CHANGE_ALLOWED = new Set([
  '/api/auth/profile',
  '/api/auth/password',
  '/api/auth/logout',
  '/api/auth/logout-all',
]);

/**
 * Verifies the Bearer access token and loads the CURRENT user from MongoDB.
 * Loading from the database on every request means a disabled account, a role change or a
 * password change takes effect immediately — the role inside the JWT is never trusted.
 */
export async function authenticate(req, _res, next) {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new ApiError(401, 'UNAUTHORIZED', 'Authentication required');
  }

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (err) {
    if (err?.name === 'TokenExpiredError') {
      throw new ApiError(401, 'TOKEN_EXPIRED', 'Your session has expired');
    }
    throw new ApiError(401, 'INVALID_TOKEN', 'Invalid authentication token');
  }

  if (!mongoose.isValidObjectId(payload.sub)) {
    throw new ApiError(401, 'INVALID_TOKEN', 'Invalid authentication token');
  }

  const user = await User.findById(payload.sub)
    .select('name email role isActive tokenVersion mustChangePassword canApproveAnnouncements department campus')
    .lean();

  if (!user) throw new ApiError(401, 'INVALID_TOKEN', 'Invalid authentication token');
  if (!user.isActive) throw new ApiError(401, 'ACCOUNT_DISABLED', 'This account has been disabled');
  if ((user.tokenVersion ?? 0) !== payload.tv) {
    throw new ApiError(401, 'SESSION_REVOKED', 'Your session is no longer valid. Please sign in again.');
  }

  req.user = {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role, // from the database, not the token
    department: user.department,
    campus: user.campus,
    mustChangePassword: user.mustChangePassword,
    canApproveAnnouncements: user.canApproveAnnouncements === true,
    tokenVersion: user.tokenVersion ?? 0, // Phase 10: push devices are tied to the session generation
  };

  const path = req.originalUrl.split('?')[0].replace(/\/$/, '');
  if (user.mustChangePassword && !PASSWORD_CHANGE_ALLOWED.has(path)) {
    throw new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'You must change your password before continuing');
  }

  return next();
}
```

### `backend/src/utils/serializeUser.js`

**Purpose:** UPDATED. preferredLanguage.

```javascript
import { ROLE_LABELS } from '../config/constants.js';
import { effectivePermissionsFor } from '../config/permissions.js';

/**
 * Explicit allow-list of user fields that may leave the server.
 * Password hashes, reset tokens, lockout counters and token versions are never included.
 */
export function serializeUser(user, { includePermissions = false } = {}) {
  if (!user) return null;
  const u = typeof user.toObject === 'function' ? user.toObject({ depopulate: false }) : user;
  const ref = (v) => (v && typeof v === 'object' && v.name ? { _id: v._id, name: v.name, code: v.code } : v ?? null);

  const out = {
    _id: u._id,
    name: u.name,
    email: u.email,
    role: u.role,
    roleLabel: ROLE_LABELS[u.role] || u.role,
    phone: u.phone || '',
    department: ref(u.department),
    campus: ref(u.campus),
    isActive: u.isActive,
    mustChangePassword: Boolean(u.mustChangePassword),
    canApproveAnnouncements: u.role === 'super_admin' ? Boolean(u.canApproveAnnouncements) : u.role === 'principal',
    lastLoginAt: u.lastLoginAt ?? null,
    preferredLanguage: u.preferredLanguage || 'en', // Phase 10
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
  if (includePermissions) out.permissions = effectivePermissionsFor(u);
  return out;
}
```

---

## Backend — API

### `backend/src/validation/mobileSchemas.js`

**Purpose:** NEW. Strict schemas: feed query, state, state-sync, device registration, preferences.

```javascript
import { z } from 'zod';
import { ANNOUNCEMENT_CATEGORIES, PUSH_TOPICS, UI_LANGUAGES } from '../config/constants.js';
import { sanitizeLine } from '../utils/sanitize.js';

/** Phase 10: mobile app and push notification request schemas (strict: unknown keys are refused). */

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');
const int = (min, max, label) => z.coerce.number({ invalid_type_error: `${label} must be a number` }).int().min(min).max(max);
const flag = z.enum(['true', 'false']);
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm (24-hour)');

export const mobileFeedQuery = z
  .object({
    scope: z.enum(['for_me', 'all']).optional().default('for_me'),
    category: z.enum(ANNOUNCEMENT_CATEGORIES).optional(),
    department: objectId.optional(),
    search: z.string().transform(sanitizeLine).pipe(z.string().max(100, 'Search is too long')).optional(),
    saved: flag.optional(),
    unread: flag.optional(),
    page: int(1, 10000, 'page').optional().default(1),
    limit: int(1, 50, 'limit').optional().default(20),
  })
  .strict();

const stateFields = { read: z.boolean().optional(), saved: z.boolean().optional() };
const atLeastOne = (v) => v.read !== undefined || v.saved !== undefined;

export const announcementStateSchema = z.object(stateFields).strict().refine(atLeastOne, { message: 'Send read and/or saved' });

/** Offline changes replayed when the phone is back online. */
export const announcementStateSyncSchema = z
  .object({
    changes: z
      .array(z.object({ id: objectId, ...stateFields, at: z.string().max(40).optional() }).strict().refine(atLeastOne, { message: 'Send read and/or saved' }))
      .min(1)
      .max(100),
  })
  .strict();

const b64url = (max) => z.string().max(max).regex(/^[A-Za-z0-9_-]+=*$/, 'Must be base64url');

export const registerDeviceSchema = z
  .object({
    subscription: z
      .object({
        endpoint: z.string().max(1024),
        expirationTime: z.number().nullable().optional(),
        keys: z.object({ p256dh: b64url(200), auth: b64url(100) }).strict(),
      })
      .strict(),
    label: z.string().transform(sanitizeLine).pipe(z.string().max(80)).optional(),
    platform: z.enum(['android', 'ios', 'desktop', 'other']).optional(),
    language: z.enum(UI_LANGUAGES).optional(),
    previousEndpoint: z.string().max(1024).optional(), // from pushsubscriptionchange: retire the old one
  })
  .strict();

export const unregisterDeviceSchema = z
  .object({ endpoint: z.string().max(1024).optional(), deviceId: objectId.optional() })
  .strict()
  .refine((v) => Boolean(v.endpoint) !== Boolean(v.deviceId), { message: 'Send either endpoint or deviceId' });

export const devicesQuery = z.object({ endpoint: z.string().max(1024).optional() }).strict();

export const preferencesSchema = z
  .object({
    pushEnabled: z.boolean().optional(),
    topics: z.object(Object.fromEntries(PUSH_TOPICS.map((t) => [t, z.boolean().optional()]))).strict().optional(),
    quietHours: z.object({ enabled: z.boolean().optional(), start: hhmm.optional(), end: hhmm.optional() }).strict().optional(),
    language: z.enum(UI_LANGUAGES).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });
```

### `backend/src/validation/approvalSchemas.js`

**Purpose:** UPDATED. Notification history filters (topic, type).

```javascript
import { z } from 'zod';
import { ANNOUNCEMENT_CATEGORIES, APPROVAL_ACTIONS, NOTIFICATION_TYPES, PRIORITIES, PUSH_TOPICS } from '../config/constants.js';
import { sanitizeText } from '../utils/sanitize.js';

const int = (min, max, label) =>
  z.coerce.number({ invalid_type_error: `${label} must be a number` }).int().min(min).max(max);

export const approveSchema = z
  .object({
    comment: z
      .string()
      .transform(sanitizeText)
      .pipe(z.string().max(500, 'Comment must be at most 500 characters'))
      .optional()
      .default(''),
  })
  .strict();

export const rejectSchema = z
  .object({
    reason: z
      .string({ required_error: 'A rejection reason is required' })
      .transform(sanitizeText)
      .pipe(
        z
          .string()
          .min(5, 'Explain the reason in at least 5 characters so the author can fix it')
          .max(500, 'Reason must be at most 500 characters'),
      ),
  })
  .strict();

export const pendingQuery = z
  .object({
    page: int(1, 10000, 'page').optional().default(1),
    limit: int(1, 50, 'limit').optional().default(10),
    search: z.string().trim().max(100).optional(),
    category: z.enum(ANNOUNCEMENT_CATEGORIES).optional(),
    priority: z.enum(PRIORITIES).optional(),
    emergency: z.enum(['true', 'false']).optional(),
    sort: z.enum(['oldest', 'newest', 'priority', 'start_asc']).optional().default('oldest'),
  })
  .strict();

const actionList = z
  .string()
  .trim()
  .max(200)
  .transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean))
  .pipe(z.array(z.enum(APPROVAL_ACTIONS, { errorMap: () => ({ message: 'Unknown action' }) })).max(6));

const isoDate = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

export const historyQuery = z
  .object({
    page: int(1, 10000, 'page').optional().default(1),
    limit: int(1, 50, 'limit').optional().default(20),
    action: actionList.optional(),
    mine: z.enum(['true', 'false']).optional(),
    search: z.string().trim().max(100).optional(),
    from: isoDate.optional(),
    to: isoDate.optional(),
  })
  .strict();

export const notificationsQuery = z
  .object({
    page: int(1, 10000, 'page').optional().default(1),
    limit: int(1, 50, 'limit').optional().default(20),
    unread: z.enum(['true', 'false']).optional(),
    // Phase 10: notification history filters
    topic: z.enum(PUSH_TOPICS).optional(),
    type: z.enum(NOTIFICATION_TYPES).optional(),
  })
  .strict();
```

### `backend/src/validation/announcementSchemas.js`

**Purpose:** UPDATED. department=mine.

```javascript
import { z } from 'zod';
import {
  ANIMATIONS,
  ANNOUNCEMENT_CATEGORIES,
  ANNOUNCEMENT_STATUS_VALUES,
  CONTENT_TYPES,
  FONT_FAMILIES,
  HEX_COLOR_REGEX,
  PRIORITIES,
  TEMPLATES,
  TRANSITIONS,
} from '../config/constants.js';
import { sanitizeLine, sanitizeText } from '../utils/sanitize.js';

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');
const hex = z.string().trim().regex(HEX_COLOR_REGEX, 'Use a hex colour such as #FFD400');
const int = (min, max, label) =>
  z.coerce
    .number({ invalid_type_error: `${label} must be a number` })
    .int(`${label} must be a whole number`)
    .min(min, `${label} must be at least ${min}`)
    .max(max, `${label} must be at most ${max}`);

// Dates are validated here as strings; the service converts them in the college timezone.
const dateInput = z
  .string()
  .trim()
  .max(40)
  .regex(/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:?\d{2})?$/i, 'Use a date and time such as 2026-12-10T09:00');

const displaySettingsSchema = z
  .object({
    textColor: hex,
    backgroundColor: hex,
    fontSizePx: int(8, 400, 'Font size'),
    fontWeight: z.enum(['normal', 'bold']),
    animation: z.enum(ANIMATIONS),
    scrollSpeed: int(1, 10, 'Scroll speed'),
    durationSeconds: int(3, 3600, 'Display duration'),
    textAlign: z.enum(['left', 'center', 'right']),
    // Phase 5
    fontFamily: z.enum(FONT_FAMILIES),
    transition: z.enum(TRANSITIONS),
    showLogo: z.boolean(),
    logoPosition: z.enum(['left', 'right']),
    mediaFit: z.enum(['contain', 'cover']),
  })
  .partial()
  .strict();

const fields = {
  title: z
    .string({ required_error: 'Title is required' })
    .transform(sanitizeLine)
    .pipe(z.string().min(3, 'Title must be at least 3 characters').max(150, 'Title must be at most 150 characters')),
  description: z.string().transform(sanitizeText).pipe(z.string().max(2000, 'Description must be at most 2000 characters')),
  category: z.enum(ANNOUNCEMENT_CATEGORIES, { errorMap: () => ({ message: 'Choose a valid category' }) }),
  priority: z.enum(PRIORITIES, { errorMap: () => ({ message: 'Choose a valid priority' }) }),
  contentType: z.enum(CONTENT_TYPES, { errorMap: () => ({ message: 'Choose scrolling text, static text, image or video' }) }),
  // text = message on screen (required for text content, optional caption for image/video)
  // media = id returned by POST /api/media (required for image/video content)
  content: z
    .object({
      text: z
        .string()
        .transform(sanitizeText)
        .pipe(z.string().max(1000, 'Message must be at most 1000 characters'))
        .optional()
        .default(''),
      media: objectId.nullable().optional(),
    })
    .strict(),
  template: z.enum(TEMPLATES, { errorMap: () => ({ message: 'Unknown template' }) }),
  targetScreens: z.array(objectId).max(50, 'At most 50 screens').transform((ids) => [...new Set(ids.map((i) => i.toLowerCase()))]),
  startAt: dateInput.nullable(),
  endAt: dateInput.nullable(),
  displaySettings: displaySettingsSchema,
};

// Phase 7: AI assistant fields (optional). Generated text is sanitised like any user text.
const languageVersion = z
  .object({
    title: z.string().transform(sanitizeLine).pipe(z.string().max(150, 'Title must be at most 150 characters')).optional().default(''),
    description: z.string().transform(sanitizeText).pipe(z.string().max(2000, 'Description must be at most 2000 characters')).optional().default(''),
    displayText: z.string().transform(sanitizeText).pipe(z.string().max(1000, 'Message must be at most 1000 characters')).optional().default(''),
  })
  .strict();
const aiFields = {
  originalText: z.string().transform(sanitizeText).pipe(z.string().max(2000, 'Original text is too long')).optional(),
  generatedByAI: z.boolean().optional(),
  primaryLanguage: z.enum(['en', 'te', 'both']).optional(),
  languageVersions: z.object({ en: languageVersion.nullable().optional(), te: languageVersion.nullable().optional() }).strict().optional(),
  aiGeneration: z
    .object({
      provider: z.string().max(40).transform(sanitizeLine),
      model: z.string().max(80).transform(sanitizeLine),
      promptVersion: z.string().max(40).transform(sanitizeLine),
      inputMode: z.enum(['text', 'voice']).optional().default('text'),
      inputLanguage: z.enum(['en', 'te']).optional().default('en'),
      warnings: z.array(z.string().max(300).transform(sanitizeLine)).max(30).optional().default([]),
      missingInformation: z.array(z.string().max(200).transform(sanitizeLine)).max(10).optional().default([]),
    })
    .strict()
    .optional(),
  // "I have reviewed the AI text and translations" — sets humanVerifiedAt/By on this save.
  aiReviewConfirmed: z.boolean().optional(),
};
// Phase 8: who the announcement is for (shown to approvers; screens decide where it is displayed)
const targetingFields = {
  audience: z.enum(['all', 'students', 'staff']).optional(),
  targetDepartments: z.array(objectId).max(30, 'At most 30 departments').transform((ids) => [...new Set(ids.map((i) => i.toLowerCase()))]).optional(),
};

export const createAnnouncementSchema = z
  .object({
    title: fields.title,
    description: fields.description.optional(),
    category: fields.category,
    priority: fields.priority.optional(),
    contentType: fields.contentType.optional().default('scrolling_text'),
    content: fields.content,
    template: fields.template.optional(),
    targetScreens: fields.targetScreens.optional().default([]),
    startAt: fields.startAt.optional(),
    endAt: fields.endAt.optional(),
    displaySettings: fields.displaySettings.optional(),
    ...aiFields,
    ...targetingFields,
  })
  .strict()
  // Text content needs a message; image/video content needs an uploaded media file.
  .superRefine((v, ctx) => {
    const isMedia = v.contentType === 'image' || v.contentType === 'video';
    if (!isMedia && !v.content.text) ctx.addIssue({ code: 'custom', path: ['content', 'text'], message: 'Message is required' });
    if (isMedia && !v.content.media) {
      ctx.addIssue({ code: 'custom', path: ['content', 'media'], message: `Upload a ${v.contentType} first` });
    }
  });

export const updateAnnouncementSchema = z
  .object({
    title: fields.title.optional(),
    description: fields.description.optional(),
    category: fields.category.optional(),
    priority: fields.priority.optional(),
    contentType: fields.contentType.optional(),
    content: fields.content.optional(),
    template: fields.template.optional(),
    targetScreens: fields.targetScreens.optional(),
    startAt: fields.startAt.optional(),
    endAt: fields.endAt.optional(),
    displaySettings: fields.displaySettings.optional(),
    ...aiFields,
    ...targetingFields,
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });

const SORTS = ['newest', 'oldest', 'start_asc', 'start_desc', 'updated', 'title'];
const statusList = z
  .string()
  .trim()
  .max(200)
  .transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean))
  .pipe(z.array(z.enum(ANNOUNCEMENT_STATUS_VALUES, { errorMap: () => ({ message: 'Unknown status' }) })).max(7));

export const listAnnouncementsQuery = z
  .object({
    page: int(1, 10000, 'page').optional().default(1),
    limit: int(1, 50, 'limit').optional().default(10),
    search: z.string().trim().max(100).optional(),
    category: z.enum(ANNOUNCEMENT_CATEGORIES).optional(),
    status: statusList.optional(),
    priority: z.enum(PRIORITIES).optional(),
    mine: z.enum(['true', 'false']).optional(),
    // Phase 10: HOD review — only announcements of the user's own department
    department: z.enum(['mine']).optional(),
    sort: z.enum(SORTS).optional().default('newest'),
  })
  .strict();

export const historyQuery = z
  .object({
    page: int(1, 10000, 'page').optional().default(1),
    limit: int(1, 50, 'limit').optional().default(20),
  })
  .strict();
```

### `backend/src/routes/mobileRoutes.js`

**Purpose:** NEW. /api/mobile (auth, rate limit).

```javascript
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { validateBody, validateQuery } from '../middleware/validationMiddleware.js';
import { mobileAnnouncement, mobileDashboard, mobileFeed, setAnnouncementState, syncAnnouncementStates } from '../services/mobileService.js';
import { ok } from '../utils/apiResponse.js';
import { assertObjectId } from '../utils/validators.js';
import { announcementStateSchema, announcementStateSyncSchema, mobileFeedQuery } from '../validation/mobileSchemas.js';

/**
 * /api/mobile — Phase 10 mobile app (every signed-in role; content filtered by the same
 * visibility rules as the web app, plus audience/department personalisation).
 *   GET  /dashboard                    personal summary, LIVE emergency alerts, role widgets
 *   GET  /announcements                feed: scope=for_me|all, category, department, search, saved, unread
 *   GET  /announcements/:id            details (+ LED delivery status when the user may see it)
 *   PUT  /announcements/:id/state      { read?, saved? }
 *   POST /announcements/state-sync     offline changes replayed when back online
 */
const router = Router();
router.use(requireDb, authenticate);
router.use(
  rateLimit({
    windowMs: 60_000,
    limit: env.mobileRateLimitPerMinute,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => env.isTest,
    keyGenerator: (req) => `mobile:${req.user?.id ?? req.ip}`,
    message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests. Please wait a moment.' } },
  }),
);

router.get('/dashboard', async (req, res) => ok(res, await mobileDashboard(req.user)));

router.get('/announcements', validateQuery(mobileFeedQuery), async (req, res) => {
  const { items, meta } = await mobileFeed(req.user, req.validatedQuery);
  return ok(res, items, meta);
});

router.post('/announcements/state-sync', validateBody(announcementStateSyncSchema), async (req, res) => ok(res, await syncAnnouncementStates(req.user, req.body.changes)));

router.get('/announcements/:id', async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await mobileAnnouncement(req.user, req.params.id));
});

router.put('/announcements/:id/state', validateBody(announcementStateSchema), async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await setAnnouncementState(req.user, req.params.id, req.body));
});

export default router;
```

### `backend/src/routes/notificationRoutes.js`

**Purpose:** UPDATED. PUT read routes, preferences, devices, register/unregister, push config, test push (rate-limited).

```javascript
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { validateBody, validateQuery } from '../middleware/validationMiddleware.js';
import { listNotifications, markAllRead, markRead, unreadCount } from '../services/notificationService.js';
import { getPreferences, listDevices, pushConfig, registerDevice, sendTestPush, unregisterDevice, updatePreferences } from '../services/pushService.js';
import { ok } from '../utils/apiResponse.js';
import { assertObjectId } from '../utils/validators.js';
import { notificationsQuery } from '../validation/approvalSchemas.js';
import { devicesQuery, preferencesSchema, registerDeviceSchema, unregisterDeviceSchema } from '../validation/mobileSchemas.js';

/**
 * Notification center — every signed-in user, own notifications and devices only.
 *   GET    /                       history (page, limit, unread, topic, type)
 *   GET    /unread-count
 *   PUT    /read-all               (POST kept for the Phase 4 web app)
 *   PUT    /:id/read               (POST kept for the Phase 4 web app)
 * Phase 10 — push notifications:
 *   GET    /push-config            provider, VAPID public key (public value), topics
 *   GET    /preferences            push preferences + language
 *   PUT    /preferences
 *   GET    /devices                own registered devices (never the subscription itself)
 *   POST   /register-device        { subscription, label?, platform?, language?, previousEndpoint? }
 *   DELETE /unregister-device      { endpoint } or { deviceId }
 *   POST   /test-push              send a test to own devices
 */
const router = Router();
router.use(requireDb, authenticate);

const perUser = (name, windowMs, limit, msg) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => env.isTest,
    keyGenerator: (req) => `${name}:${req.user?.id ?? req.ip}`,
    message: { success: false, error: { code: 'RATE_LIMITED', message: msg } },
  });
const deviceLimiter = perUser('push-device', 3600_000, env.push.deviceRateLimitPerHour, 'Too many device registrations. Please try again later.');
const prefLimiter = perUser('push-prefs', 60_000, 30, 'Too many changes. Please wait a moment.');
const testLimiter = perUser('push-test', 3600_000, 5, 'You can send 5 test notifications per hour.');

router.get('/', validateQuery(notificationsQuery), async (req, res) => {
  const { items, meta } = await listNotifications(req.user, req.validatedQuery);
  return ok(res, items, meta);
});

router.get('/unread-count', async (req, res) => ok(res, { unread: await unreadCount(req.user) }));

const readAll = async (req, res) => ok(res, await markAllRead(req.user));
router.post('/read-all', readAll);
router.put('/read-all', readAll);

router.get('/push-config', (_req, res) => ok(res, pushConfig()));
router.get('/preferences', async (req, res) => ok(res, await getPreferences(req.user)));
router.put('/preferences', prefLimiter, validateBody(preferencesSchema), async (req, res) => ok(res, await updatePreferences(req.user, req.body, req)));

router.get('/devices', validateQuery(devicesQuery), async (req, res) => ok(res, await listDevices(req.user, req.validatedQuery)));
router.post('/register-device', deviceLimiter, validateBody(registerDeviceSchema), async (req, res) => {
  const result = await registerDevice(req.user, req.body, req);
  return ok(res, result, undefined, result.created ? 201 : 200);
});
router.delete('/unregister-device', deviceLimiter, validateBody(unregisterDeviceSchema), async (req, res) => ok(res, await unregisterDevice(req.user, req.body, req)));
router.post('/test-push', testLimiter, async (req, res) => ok(res, await sendTestPush(req.user, req)));

const readOne = async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await markRead(req.user, req.params.id));
};
router.post('/:id/read', readOne);
router.put('/:id/read', readOne);

export default router;
```

### `backend/src/routes/index.js`

**Purpose:** UPDATED. Mounts /api/mobile.

```javascript
import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import { getDashboardSummary } from '../controllers/dashboard.controller.js';
import { getHealth } from '../controllers/health.controller.js';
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

---

## Backend — scripts and tests

### `backend/scripts/generate-vapid-keys.js`

**Purpose:** NEW. npm run push:keys.

```javascript
#!/usr/bin/env node
/**
 * Phase 10: generate the keys push notifications need. Run once per deployment:
 *   npm run push:keys
 * Copy the printed lines into backend/.env. Keep VAPID_PRIVATE_KEY and PUSH_ENCRYPTION_KEY secret
 * (never commit them, never put them in frontend code). Changing the VAPID keys later means every
 * phone has to register again; changing PUSH_ENCRYPTION_KEY makes stored subscriptions unreadable.
 */
import crypto from 'node:crypto';
import webpush from 'web-push';

const { publicKey, privateKey } = webpush.generateVAPIDKeys();
console.log('# Phase 10 push notifications — paste into backend/.env');
console.log('PUSH_PROVIDER=webpush');
console.log(`VAPID_PUBLIC_KEY=${publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${privateKey}`);
console.log('VAPID_SUBJECT=mailto:it-admin@your-college.example   # change to a real contact address');
console.log(`PUSH_ENCRYPTION_KEY=${crypto.randomBytes(32).toString('hex')}`);
```

### `backend/scripts/seedDemoUsers.js`

**Purpose:** UPDATED. Student and HOD demo accounts.

```javascript
/**
 * Creates one DEMO account per role so you can test role-based access locally:
 *   principal@college.local, staff@college.local, operator@college.local,
 *   viewer@college.local, disabled@college.local (isActive=false),
 *   approver.admin@college.local (Super Admin authorised to approve — Phase 4),
 *   student@college.local, student.ece@college.local, hod@college.local (Phase 10 mobile roles)
 * All use SEED_DEMO_PASSWORD from .env. Refuses to run when NODE_ENV=production.
 * Run `npm run seed` first (it creates the campus and departments).
 * Usage:  npm run seed:demo-users
 */
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import { ROLES } from '../src/config/constants.js';
import { AuditLog, Campus, Department, User } from '../src/models/index.js';
import { checkPassword } from '../src/utils/passwordPolicy.js';

const DEMO_USERS = [
  { email: 'principal@college.local', name: 'Demo Principal', role: ROLES.PRINCIPAL, dept: 'ADMIN' },
  { email: 'staff@college.local', name: 'Demo Staff Member', role: ROLES.STAFF, dept: 'CSE' },
  { email: 'operator@college.local', name: 'Demo LED Operator', role: ROLES.LED_OPERATOR, dept: 'ADMIN' },
  { email: 'viewer@college.local', name: 'Demo Viewer', role: ROLES.VIEWER, dept: 'ECE' },
  { email: 'disabled@college.local', name: 'Demo Disabled User', role: ROLES.STAFF, dept: 'CSE', isActive: false },
  // Phase 4: a Super Admin explicitly authorised to approve (the main seeded admin is NOT).
  { email: 'approver.admin@college.local', name: 'Demo Approver Admin', role: ROLES.SUPER_ADMIN, dept: 'ADMIN', canApprove: true },
  // Phase 10: mobile roles
  { email: 'student@college.local', name: 'Demo Student (CSE)', role: ROLES.STUDENT, dept: 'CSE' },
  { email: 'student.ece@college.local', name: 'Demo Student (ECE)', role: ROLES.STUDENT, dept: 'ECE' },
  { email: 'hod@college.local', name: 'Demo HOD (CSE)', role: ROLES.HOD, dept: 'CSE' },
];

async function main() {
  if (env.isProduction) throw new Error('Demo users must never be created in production');
  const password = process.env.SEED_DEMO_PASSWORD || '';
  const problems = checkPassword(password);
  if (problems.length) throw new Error(`SEED_DEMO_PASSWORD is not acceptable: ${problems.join('; ')}`);

  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 8000 });
  const campus = await Campus.findOne({ code: 'MAIN' });
  if (!campus) throw new Error('Run `npm run seed` first (campus MAIN not found)');
  const depts = Object.fromEntries((await Department.find({ campus: campus._id })).map((d) => [d.code, d._id]));
  const passwordHash = await User.hashPassword(password);

  for (const u of DEMO_USERS) {
    const existing = await User.findOne({ email: u.email });
    if (existing) {
      console.log(`[demo-users] exists   ${u.email.padEnd(26)} ${u.role}`);
      continue;
    }
    await User.create({
      name: u.name,
      email: u.email,
      role: u.role,
      passwordHash,
      campus: campus._id,
      department: depts[u.dept] || null,
      isActive: u.isActive !== false,
      mustChangePassword: false,
      canApproveAnnouncements: u.canApprove === true,
    });
    console.log(`[demo-users] created  ${u.email.padEnd(26)} ${u.role}${u.isActive === false ? ' (disabled)' : ''}`);
  }

  await AuditLog.create({ action: 'system.seed_demo_users', entityType: 'System', message: 'Demo role accounts seeded' });
  console.log('[demo-users] Done. These are DEMO accounts — delete them before going live.');
}

main()
  .catch((err) => {
    console.error('[demo-users] Failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
```

### `backend/scripts/verify-phase10-live.js`

**Purpose:** NEW. Live checks against your running backend.

```javascript
#!/usr/bin/env node
/**
 * Phase 10 LIVE check against a RUNNING backend (real MongoDB).
 *
 *   $env:VERIFY_API='http://localhost:5000'; $env:SEED_DEMO_PASSWORD='…'
 *   node scripts/verify-phase10-live.js
 *
 * Checks the mobile API, role access, preferences and device-registration validation using the
 * demo accounts (npm run seed:demo-users creates student@, student.ece@ and hod@college.local).
 * It changes only reversible per-user state (one saved flag and one preference, both restored)
 * and never registers a real device or sends a push notification.
 */
const BASE = (process.env.VERIFY_API || 'http://localhost:5000').replace(/\/api\/?$/, '').replace(/\/$/, '');
const API = `${BASE}/api`;
const PW = process.env.SEED_DEMO_PASSWORD;

let failures = 0;
const c = (n, x) => `\x1b[${n}m${x}\x1b[0m`;
const pass = (m) => console.log(`  ${c(32, '[PASS]')} ${m}`);
const fail = (m) => {
  failures += 1;
  console.log(`  ${c(31, '[FAIL]')} ${m}`);
};
const info = (m) => console.log(`  ${c(33, '[INFO]')} ${m}`);
const check = (label, cond, detail = '') => (cond ? pass(label) : fail(`${label} ${detail}`));
const section = (t) => console.log(`\n${c(36, t)}`);
const code = (r) => r.body?.error?.code || '';

async function call(method, path, { body, token } = {}) {
  const headers = { 'X-Requested-With': 'XMLHttpRequest' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  try {
    const res = await fetch(`${API}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    let json = null;
    try {
      json = await res.json();
    } catch {
      // not JSON
    }
    return { status: res.status, body: json };
  } catch (err) {
    return { status: 0, body: { error: { code: 'NETWORK', message: err.message } } };
  }
}
const expect = (label, r, status, errCode) =>
  check(`${label} -> ${status}${errCode ? ` ${errCode}` : ''}`, r.status === status && (!errCode || code(r) === errCode), `(got ${r.status} ${code(r)} ${r.body?.error?.message || ''})`);

async function main() {
  console.log(`Phase 10 live verification against ${API}`);
  if (!PW) {
    console.log(c(31, 'Set SEED_DEMO_PASSWORD (the password used by "npm run seed:demo-users").'));
    process.exit(2);
  }
  if ((await call('GET', '/health')).status !== 200) {
    console.log(c(31, 'Backend not reachable. Start it first.'));
    process.exit(2);
  }

  section('Sign in (demo accounts)');
  const t = {};
  const users = { student: 'student@college.local', studentEce: 'student.ece@college.local', hod: 'hod@college.local', staff: 'staff@college.local', principal: 'principal@college.local', operator: 'operator@college.local' };
  for (const [k, email] of Object.entries(users)) {
    const r = await call('POST', '/auth/login', { body: { email, password: PW } });
    if (r.status === 200) t[k] = r.body.data.accessToken;
    check(`${k} signed in`, Boolean(t[k]), `(${r.status} — run "npm run seed:demo-users" again: Phase 10 adds student and HOD accounts)`);
  }
  if (!t.student) process.exit(1);

  section('1. Unauthorized and forbidden requests');
  for (const [m, p] of [['GET', '/mobile/dashboard'], ['GET', '/mobile/announcements'], ['GET', '/notifications/preferences'], ['POST', '/notifications/register-device']]) {
    expect(`no session: ${m} ${p}`, await call(m, p, { body: m === 'POST' ? {} : undefined }), 401);
  }
  expect('student: LED summary', await call('GET', '/led/summary', { token: t.student }), 403);
  expect('student: create announcement', await call('POST', '/announcements', { token: t.student, body: { title: 'x' } }), 403);
  expect('student: approvals', await call('GET', '/approvals/pending', { token: t.student }), 403);

  section('2. Student dashboard and feed');
  const dash = await call('GET', '/mobile/dashboard', { token: t.student });
  expect('dashboard', dash, 200);
  const d = dash.body?.data || {};
  check('dashboard has servedAt, counts and a LIVE emergency list', Boolean(d.servedAt && d.counts && Array.isArray(d.emergencies)));
  check('students get no management widgets', Object.keys(d.widgets || {}).length === 0);
  const feed = await call('GET', '/mobile/announcements', { token: t.student });
  expect('feed (for me)', feed, 200);
  const items = feed.body?.data || [];
  check('no staff-only announcements in a student feed', items.every((a) => a.audience !== 'staff'));
  info(`${items.length} announcement(s) for the student; total ${feed.body?.meta?.total ?? '?'}`);
  expect('invalid filter refused', await call('GET', '/mobile/announcements?limit=999', { token: t.student }), 400);

  if (items[0]) {
    const a = items[0];
    expect('details', await call('GET', `/mobile/announcements/${a._id}`, { token: t.student }), 200);
    const wasSaved = a.isSaved;
    expect('save', await call('PUT', `/mobile/announcements/${a._id}/state`, { token: t.student, body: { saved: true } }), 200);
    const saved = await call('GET', '/mobile/announcements?saved=true', { token: t.student });
    check('appears in Saved', (saved.body?.data || []).some((x) => x._id === a._id));
    expect('restore saved flag', await call('PUT', `/mobile/announcements/${a._id}/state`, { token: t.student, body: { saved: wasSaved } }), 200);
  } else {
    info('No published announcements yet: publish one (Phase 5) to test details and saving.');
  }

  section('3. Notification preferences and devices');
  const prefs = await call('GET', '/notifications/preferences', { token: t.student });
  expect('preferences', prefs, 200);
  const before = prefs.body?.data?.preferences?.topics?.placements;
  expect('emergency alerts cannot be switched off', await call('PUT', '/notifications/preferences', { token: t.student, body: { topics: { emergency: false } } }), 400, 'TOPIC_LOCKED');
  expect('unknown preference refused', await call('PUT', '/notifications/preferences', { token: t.student, body: { role: 'super_admin' } }), 400);
  expect('switch placements', await call('PUT', '/notifications/preferences', { token: t.student, body: { topics: { placements: !before } } }), 200);
  expect('restore placements', await call('PUT', '/notifications/preferences', { token: t.student, body: { topics: { placements: before } } }), 200);
  const cfg = await call('GET', '/notifications/push-config', { token: t.student });
  expect('push config', cfg, 200);
  info(`push provider: ${cfg.body?.data?.provider}${cfg.body?.data?.simulated ? ' (development: nothing is sent)' : ''}`);
  const bad = { subscription: { endpoint: 'https://evil.example/push/1', keys: { p256dh: `B${'A'.repeat(86)}`, auth: 'A'.repeat(22) } } };
  const reg = await call('POST', '/notifications/register-device', { token: t.student, body: bad });
  check('a subscription to an unknown push host is refused', reg.status === 400 || (reg.status === 503 && code(reg) === 'PUSH_NOT_CONFIGURED'), `(got ${reg.status} ${code(reg)})`);
  expect('own device list', await call('GET', '/notifications/devices', { token: t.student }), 200);
  expect('notification history', await call('GET', '/notifications?topic=emergency', { token: t.student }), 200);

  section('4. Roles');
  if (t.hod) {
    const dept = await call('GET', '/announcements?department=mine', { token: t.hod });
    expect('HOD: department announcements', dept, 200);
    const pending = (dept.body?.data || []).find((a) => a.status === 'pending');
    if (pending) expect('HOD cannot approve', await call('POST', `/approvals/${pending._id}/approve`, { token: t.hod, body: {} }), 403);
    else info('No pending department announcement to try approving (HOD approval refusal is covered by tests/mobile.test.js).');
  }
  if (t.staff) check('staff: "mine" widget', Boolean((await call('GET', '/mobile/dashboard', { token: t.staff })).body?.data?.widgets?.mine));
  if (t.principal) check('principal: approvals widget', Boolean((await call('GET', '/mobile/dashboard', { token: t.principal })).body?.data?.widgets?.approvals));
  if (t.operator) check('operator: LED widget (simulator mode reported)', typeof (await call('GET', '/mobile/dashboard', { token: t.operator })).body?.data?.widgets?.led?.simulatorMode === 'boolean');

  console.log(failures ? c(31, `\n${failures} check(s) failed`) : c(32, '\nAll Phase 10 live checks passed'));
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
```

### `backend/tests/pushPolicy.test.js`

**Purpose:** NEW. 19 pure tests.

```javascript
// Phase 10: pure push-notification rules (no database, no network).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ANNOUNCEMENT_CATEGORIES, NOTIFICATION_TYPES, PUSH_TOPICS } from '../src/config/constants.js';
import {
  ALL_CATEGORIES_HAVE_TOPICS,
  announcementTargetsUser,
  buildPushPayload,
  deviceLabelFromUserAgent,
  endpointHash,
  feedForMeFilter,
  inQuietHours,
  mergePreferences,
  normalisePreferences,
  platformFromUserAgent,
  priorityForAnnouncement,
  pushDecision,
  recipientFilterForAnnouncement,
  safeAppPath,
  topicForNotification,
  validateSubscription,
} from '../src/services/pushPolicy.js';

const CSE = 'cccccccccccccccccccccccc';
const ECE = 'dddddddddddddddddddddddd';
const AUTHOR = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const P256 = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString('base64url');
const AUTH = Buffer.alloc(16, 9).toString('base64url');
const sub = (endpoint, keys = { p256dh: P256, auth: AUTH }) => ({ endpoint, keys });
const HOSTS = ['fcm.googleapis.com', 'updates.push.services.mozilla.com', '*.push.apple.com'];

describe('topics', () => {
  it('every announcement category and every notification type maps to a known topic', () => {
    assert.equal(ALL_CATEGORIES_HAVE_TOPICS, true);
    for (const c of ANNOUNCEMENT_CATEGORIES) assert.ok(PUSH_TOPICS.includes(topicForNotification({ type: 'announcement_new', category: c })), c);
    for (const t of NOTIFICATION_TYPES) assert.ok(PUSH_TOPICS.includes(topicForNotification({ type: t })), t);
  });
  it('maps the important cases', () => {
    assert.equal(topicForNotification({ type: 'announcement_new', category: 'examination' }), 'examination');
    assert.equal(topicForNotification({ type: 'announcement_new', category: 'placements' }), 'placements');
    assert.equal(topicForNotification({ type: 'announcement_new', category: 'emergency' }), 'emergency');
    assert.equal(topicForNotification({ type: 'emergency_alert' }), 'emergency');
    assert.equal(topicForNotification({ type: 'announcement_approved' }), 'approvals');
    assert.equal(topicForNotification({ type: 'announcement_rejected' }), 'approvals');
    assert.equal(topicForNotification({ type: 'led_delivery_failed' }), 'led_operations');
    assert.equal(topicForNotification({ type: 'something_new' }), 'important');
  });
  it('priority of announcements', () => {
    assert.equal(priorityForAnnouncement({ isEmergency: true }), 'emergency');
    assert.equal(priorityForAnnouncement({ category: 'emergency' }), 'emergency');
    assert.equal(priorityForAnnouncement({ priority: 'high' }), 'high');
    assert.equal(priorityForAnnouncement({ priority: 'low' }), 'normal');
  });
});

describe('preferences', () => {
  it('defaults: everything on, quiet hours off', () => {
    const p = normalisePreferences(undefined);
    assert.equal(p.pushEnabled, true);
    for (const t of PUSH_TOPICS) assert.equal(p.topics[t], true);
    assert.equal(p.quietHours.enabled, false);
  });
  it('emergency stays on even if stored off; bad times fall back', () => {
    const p = normalisePreferences({ topics: { emergency: false, placements: false }, quietHours: { enabled: true, start: '25:00', end: 'x' } });
    assert.equal(p.topics.emergency, true);
    assert.equal(p.topics.placements, false);
    assert.equal(p.quietHours.start, '22:00');
    assert.equal(p.quietHours.end, '07:00');
  });
  it('merge: switching emergency off is refused; same start/end refused; other changes applied', () => {
    assert.equal(mergePreferences({}, { topics: { emergency: false } }).error.code, 'TOPIC_LOCKED');
    assert.equal(mergePreferences({}, { quietHours: { enabled: true, start: '08:00', end: '08:00' } }).error.code, 'VALIDATION_ERROR');
    const { preferences } = mergePreferences({ topics: { holidays: false } }, { pushEnabled: false, topics: { placements: false } });
    assert.equal(preferences.pushEnabled, false);
    assert.equal(preferences.topics.holidays, false, 'existing choice kept');
    assert.equal(preferences.topics.placements, false);
    assert.equal(preferences.topics.examination, true);
  });
});

describe('quiet hours and push decision', () => {
  // 2026-12-18T17:30Z = 23:00 in Asia/Kolkata; 2026-12-18T06:30Z = 12:00 IST
  const night = new Date('2026-12-18T17:30:00Z');
  const noon = new Date('2026-12-18T06:30:00Z');
  const quiet = { enabled: true, start: '22:00', end: '07:00' };
  it('quiet hours across midnight, in the college timezone', () => {
    assert.equal(inQuietHours(quiet, night, 'Asia/Kolkata'), true);
    assert.equal(inQuietHours(quiet, noon, 'Asia/Kolkata'), false);
    assert.equal(inQuietHours({ enabled: true, start: '09:00', end: '17:00' }, noon, 'Asia/Kolkata'), true);
    assert.equal(inQuietHours({ ...quiet, enabled: false }, night, 'Asia/Kolkata'), false);
  });
  it('decision matrix', () => {
    const d = (preferences, topic, priority = 'normal', now = noon, providerEnabled = true) => pushDecision({ preferences, topic, priority, now, timeZone: 'Asia/Kolkata', providerEnabled }).status;
    assert.equal(d({}, 'examination'), 'pending');
    assert.equal(d({}, 'examination', 'normal', noon, false), 'disabled');
    assert.equal(d({ pushEnabled: false }, 'examination'), 'disabled');
    assert.equal(d({ topics: { examination: false } }, 'examination'), 'skipped_preference');
    assert.equal(d({ quietHours: quiet }, 'examination', 'normal', night), 'skipped_quiet_hours');
    // Emergencies ignore the master switch, topics and quiet hours...
    assert.equal(d({ pushEnabled: false, quietHours: quiet }, 'emergency', 'emergency', night), 'pending');
    assert.equal(d({ pushEnabled: false }, 'general', 'emergency'), 'pending');
    // ...but not a server without a push provider.
    assert.equal(d({}, 'emergency', 'emergency', noon, false), 'disabled');
  });
});

describe('targeting', () => {
  const users = [
    { _id: '1', role: 'student', department: CSE, isActive: true },
    { _id: '2', role: 'student', department: ECE, isActive: true },
    { _id: '3', role: 'staff', department: CSE, isActive: true },
    { _id: '4', role: 'hod', department: ECE, isActive: true },
    { _id: '5', role: 'principal', department: null, isActive: true },
    { _id: '6', role: 'student', department: CSE, isActive: false },
    { _id: AUTHOR, role: 'staff', department: CSE, isActive: true },
  ];
  const who = (ann) => users.filter((u) => announcementTargetsUser(ann, u)).map((u) => u._id);
  it('audience × department', () => {
    assert.deepEqual(who({ audience: 'all', targetDepartments: [], createdBy: AUTHOR }), ['1', '2', '3', '4', '5']);
    assert.deepEqual(who({ audience: 'students', targetDepartments: [], createdBy: AUTHOR }), ['1', '2']);
    assert.deepEqual(who({ audience: 'staff', targetDepartments: [], createdBy: AUTHOR }), ['3', '4', '5']);
    assert.deepEqual(who({ audience: 'students', targetDepartments: [CSE], createdBy: AUTHOR }), ['1']);
    assert.deepEqual(who({ audience: 'all', targetDepartments: [ECE], createdBy: AUTHOR }), ['2', '4']);
  });
  it('the database filter expresses the same rule', () => {
    const f = recipientFilterForAnnouncement({ audience: 'students', targetDepartments: [CSE], createdBy: AUTHOR });
    assert.deepEqual(f.$and[0], { isActive: true });
    assert.deepEqual(f.$and[1], { role: { $in: ['student'] } });
    assert.deepEqual(f.$and[2], { department: { $in: [CSE] } });
    assert.deepEqual(f.$and[3], { _id: { $ne: AUTHOR } });
    const staff = recipientFilterForAnnouncement({ audience: 'staff', targetDepartments: [] });
    assert.deepEqual(staff.$and[1], { role: { $nin: ['student'] } });
  });
  it('feed "for me": students only all/students audience; department match or untargeted', () => {
    const s = feedForMeFilter({ role: 'student', department: CSE });
    assert.deepEqual(s.$and[0], { audience: { $in: ['all', 'students'] } });
    assert.deepEqual(s.$and[1], { $or: [{ targetDepartments: { $size: 0 } }, { targetDepartments: CSE }] });
    const noDept = feedForMeFilter({ role: 'staff', department: null });
    assert.deepEqual(noDept.$and[1], { targetDepartments: { $size: 0 } });
    assert.deepEqual(noDept.$and[0].audience.$in.sort(), ['all', 'staff', 'students']);
  });
});

describe('payload: no confidential data', () => {
  const now = new Date('2026-12-18T10:00:00Z');
  it('workflow notifications carry only a generic title and no announcement text or reasons', () => {
    const n = { _id: 'n1', type: 'announcement_rejected', title: 'Announcement rejected', message: '"Secret staff meeting": reason — budget figures wrong', link: '/announcements/abc' };
    for (const language of ['en', 'te']) {
      const p = buildPushPayload(n, { language, now });
      const json = JSON.stringify(p);
      assert.ok(!json.includes('Secret'), 'no title of the draft');
      assert.ok(!json.includes('budget'), 'no rejection reason');
      assert.equal(p.emergency, false);
      assert.ok(p.url.startsWith('/m/n/n1?to='));
    }
    assert.equal(buildPushPayload(n, { now }).title, 'Your announcement needs changes');
    assert.equal(buildPushPayload(n, { language: 'te', now }).title, 'మీ ప్రకటనలో మార్పులు అవసరం');
  });
  it('published announcements and emergency alerts use their public text, clipped, with expiry', () => {
    const n = { _id: 'n2', type: 'announcement_new', title: 'Semester exams from 5 Jan', message: 'x'.repeat(400), link: '/m/announcements/a1', topic: 'examination', dedupeKey: 'announcement:a1' };
    const p = buildPushPayload(n, { now, ttlSeconds: 3600 });
    assert.equal(p.title, 'Semester exams from 5 Jan');
    assert.ok(p.body.length <= 140);
    assert.equal(p.expiresAt, '2026-12-18T11:00:00.000Z');
    assert.equal(buildPushPayload(n, { now, language: 'te', localized: { title: 'సెమిస్టర్ పరీక్షలు', message: 'వివరాలు' } }).title, 'సెమిస్టర్ పరీక్షలు');
    const e = buildPushPayload({ _id: 'n3', type: 'emergency_alert', title: 'Fire drill', message: 'Leave Block A', priority: 'emergency', topic: 'emergency', entityId: 'al1', link: '/m' }, { now });
    assert.equal(e.emergency, true);
    assert.equal(e.tag, 'emergency-al1');
    assert.ok(Buffer.byteLength(JSON.stringify(e)) < 3000, 'payload stays small');
  });
  it('links are app paths only (no open redirects)', () => {
    assert.equal(safeAppPath('/m/announcements/1'), '/m/announcements/1');
    for (const bad of ['//evil.example', 'https://evil.example', 'javascript:alert(1)', '/a b', '']) assert.equal(safeAppPath(bad), '/m/notifications', bad);
  });
});

describe('subscriptions', () => {
  const v = (s, opts = {}) => validateSubscription(s, { allowedHosts: HOSTS, ...opts });
  it('accepts known push services over https', () => {
    assert.equal(v(sub('https://fcm.googleapis.com/fcm/send/abc')).ok, true);
    assert.equal(v(sub('https://web.push.apple.com/QGx')).ok, true);
  });
  it('refuses other hosts, http, credentials in URL, and bad keys', () => {
    assert.equal(v(sub('https://evil.example/push')).error.field, 'subscription.endpoint');
    assert.equal(v(sub('https://push.apple.com.evil.example/x')).ok, false);
    assert.equal(v(sub('http://fcm.googleapis.com/fcm/send/abc')).ok, false);
    assert.equal(v(sub('https://u:p@fcm.googleapis.com/x')).ok, false);
    assert.equal(v(sub('not a url')).ok, false);
    assert.equal(v(sub('https://fcm.googleapis.com/x', { p256dh: AUTH, auth: AUTH })).error.field, 'subscription.keys.p256dh');
    assert.equal(v(sub('https://fcm.googleapis.com/x', { p256dh: P256, auth: P256 })).error.field, 'subscription.keys.auth');
    assert.equal(v(null).ok, false);
  });
  it('localhost only when insecure endpoints are explicitly allowed (tests/development)', () => {
    assert.equal(v(sub('http://127.0.0.1:9999/push/1')).ok, false);
    assert.equal(v(sub('http://127.0.0.1:9999/push/1'), { allowInsecure: true }).ok, true);
    assert.equal(v(sub('http://10.0.0.5/push/1'), { allowInsecure: true }).ok, false, 'never other private hosts');
  });
  it('endpoint hash is stable and does not reveal the endpoint', () => {
    const h = endpointHash('https://fcm.googleapis.com/fcm/send/abc');
    assert.equal(h, endpointHash('https://fcm.googleapis.com/fcm/send/abc'));
    assert.equal(h.length, 64);
    assert.ok(!h.includes('fcm'));
  });
  it('device labels from the user agent', () => {
    const android = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
    assert.equal(platformFromUserAgent(android), 'android');
    assert.equal(deviceLabelFromUserAgent(android), 'Chrome on Android');
    assert.equal(deviceLabelFromUserAgent('Mozilla/5.0 (Linux; Android 13; SM-A515F) SamsungBrowser/25.0 Chrome/121 Mobile Safari/537.36'), 'Samsung Internet on Android');
    assert.equal(platformFromUserAgent('curl/8'), 'other');
  });
});
```

### `backend/tests/pushProvider.test.js`

**Purpose:** NEW. 7 tests against a local fake push service that verifies VAPID and decrypts.

```javascript
// Phase 10: the Web Push provider against a LOCAL fake push service.
// The fake service plays the browser's push server: it checks the VAPID signature and DECRYPTS the
// message with the subscription's private key, exactly as a real phone would. No real push service
// (FCM/Mozilla/Apple) is contacted.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import ece from 'http_ece';
import webpush from 'web-push';
import { LogPushProvider, WebPushProvider, createPushProvider } from '../src/services/pushProvider.js';

const vapid = webpush.generateVAPIDKeys();
const received = [];
let mode = 201;
let server;
let base;

function newSubscription(path = `/push/${crypto.randomUUID()}`) {
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = crypto.randomBytes(16);
  return {
    ecdh,
    auth,
    sub: { endpoint: `${base}${path}`, keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } },
  };
}

function verifyVapid(authorization, endpoint) {
  const m = /^vapid t=([^,]+), k=(.+)$/.exec(authorization || '');
  if (!m) return { ok: false, why: 'no vapid header' };
  const [h, p, s] = m[1].split('.');
  const raw = Buffer.from(m[2], 'base64url');
  const key = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33, 65).toString('base64url') }, format: 'jwk' });
  const ok = crypto.verify('sha256', Buffer.from(`${h}.${p}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url'));
  const claims = JSON.parse(Buffer.from(p, 'base64url').toString());
  return { ok, claims, publicKey: m[2] };
}

before(async () => {
  server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      received.push({ path: req.url, headers: req.headers, body: Buffer.concat(chunks) });
      if (mode === 'hang') return; // never answers → client timeout
      res.statusCode = mode;
      res.end();
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const provider = () => new WebPushProvider({ vapidPublicKey: vapid.publicKey, vapidPrivateKey: vapid.privateKey, vapidSubject: 'mailto:it@college.example', timeoutMs: 500 });

describe('WebPushProvider (standard Web Push, VAPID, aes128gcm)', () => {
  it('sends an encrypted, VAPID-signed message that only the subscriber can read', async () => {
    mode = 201;
    received.length = 0;
    const { ecdh, auth, sub } = newSubscription();
    const payload = { v: 1, id: 'n1', title: 'Exam timetable published', body: 'Semester exams from 5 Jan', emergency: false };
    const r = await provider().send(sub, payload, { ttlSeconds: 600, urgency: 'high' });
    assert.equal(r.ok, true);
    assert.equal(r.statusCode, 201);
    assert.equal(r.simulated, false);

    const req = received[0];
    assert.equal(req.headers['content-encoding'], 'aes128gcm');
    assert.equal(req.headers.ttl, '600');
    assert.equal(req.headers.urgency, 'high');
    assert.ok(!req.body.toString('latin1').includes('Exam timetable'), 'the body is encrypted');

    const v = verifyVapid(req.headers.authorization, sub.endpoint);
    assert.equal(v.ok, true, 'VAPID signature verifies with the public key');
    assert.equal(v.publicKey, vapid.publicKey);
    assert.equal(v.claims.aud, base);
    assert.equal(v.claims.sub, 'mailto:it@college.example');
    assert.ok(v.claims.exp * 1000 > Date.now());

    const plain = ece.decrypt(req.body, { version: 'aes128gcm', privateKey: ecdh, authSecret: auth });
    assert.deepEqual(JSON.parse(plain.toString('utf8')), payload);
  });

  it('a different subscription key cannot decrypt it', async () => {
    received.length = 0;
    const { sub } = newSubscription();
    await provider().send(sub, { title: 'x' });
    const other = newSubscription();
    assert.throws(() => ece.decrypt(received[0].body, { version: 'aes128gcm', privateKey: other.ecdh, authSecret: other.auth }));
  });

  it('classifies push-service answers: expired, rate limited, server error, bad VAPID, timeout', async () => {
    const { sub } = newSubscription();
    for (const [status, expect] of [
      [410, { ok: false, gone: true, retryable: false, code: 'SUBSCRIPTION_EXPIRED' }],
      [404, { ok: false, gone: true, retryable: false, code: 'SUBSCRIPTION_EXPIRED' }],
      [429, { ok: false, gone: false, retryable: true, code: 'RATE_LIMITED' }],
      [503, { ok: false, gone: false, retryable: true, code: 'PUSH_SERVICE_ERROR' }],
      [403, { ok: false, gone: false, retryable: false, code: 'VAPID_REJECTED' }],
      [413, { ok: false, gone: false, retryable: false, code: 'PAYLOAD_TOO_LARGE' }],
    ]) {
      mode = status;
      const r = await provider().send(sub, { title: 't' });
      for (const [k, val] of Object.entries(expect)) assert.equal(r[k], val, `${status} ${k}`);
    }
    mode = 'hang';
    const t = await provider().send(sub, { title: 't' });
    assert.equal(t.code, 'TIMEOUT');
    assert.equal(t.retryable, true);
    mode = 201;
  });

  it('an unreachable push service is a temporary network error, never a crash', async () => {
    const { sub } = newSubscription();
    sub.endpoint = 'http://127.0.0.1:1/push/x';
    const r = await provider().send(sub, { title: 't' });
    assert.equal(r.ok, false);
    assert.equal(r.code, 'NETWORK_ERROR');
    assert.equal(r.retryable, true);
  });

  it('malformed subscription keys fail cleanly', async () => {
    const r = await provider().send({ endpoint: `${base}/x`, keys: { p256dh: 'AAAA', auth: 'BBBB' } }, { title: 't' });
    assert.equal(r.ok, false);
    assert.equal(r.code, 'ENCRYPTION_FAILED');
  });
});

describe('development and disabled providers', () => {
  it('log provider records, marks results simulated and still offers a VAPID key for subscribing', async () => {
    const p = new LogPushProvider();
    assert.equal(p.publicKey.length > 80, true);
    const r = await p.send({ endpoint: 'https://fcm.googleapis.com/fcm/send/x' }, { title: 'hello' });
    assert.equal(r.ok, true);
    assert.equal(r.simulated, true);
    assert.equal(p.sent[0].endpointHost, 'fcm.googleapis.com');
  });
  it('disabled provider never sends', async () => {
    const p = createPushProvider({ provider: 'disabled' });
    assert.equal(p.name, 'disabled');
    assert.equal((await p.send()).code, 'PUSH_DISABLED');
  });
});
```

### `backend/tests/pushDelivery.test.js`

**Purpose:** NEW. 16 tests of the real push service (in-memory database stand-in).

```javascript
// Phase 10 — push delivery and device registration, running the REAL pushService code.
// Only MongoDB is replaced by a small in-memory store (the database test binary cannot be
// downloaded in every environment); the push provider is either a scripted fake or the REAL
// WebPushProvider talking to a local fake push service that decrypts the message.
// No real push service (FCM / Mozilla / Apple) and no physical phone is involved.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { after, before, beforeEach, describe, it } from 'node:test';
import ece from 'http_ece';
import webpush from 'web-push';

const models = await import('../src/models/index.js');
const { AuditLog } = await import('../src/models/AuditLog.js');
const push = await import('../src/services/pushService.js');
const { WebPushProvider } = await import('../src/services/pushProvider.js');
const { decryptSecret } = await import('../src/utils/secretBox.js');
const { env } = await import('../src/config/env.js');

// ------------------------------------------------------------------ tiny in-memory "MongoDB"
const get = (doc, path) => path.split('.').reduce((v, k) => (v == null ? v : v[k]), doc);
const eq = (a, b) => String(a) === String(b);
function match(doc, filter = {}) {
  return Object.entries(filter).every(([k, cond]) => {
    if (k === '$and') return cond.every((c) => match(doc, c));
    const v = get(doc, k);
    if (cond && typeof cond === 'object' && !Array.isArray(cond) && !(cond instanceof Date) && Object.keys(cond).some((x) => x.startsWith('$'))) {
      if ('$in' in cond) return cond.$in.some((x) => eq(x, v));
      if ('$ne' in cond) return !eq(v, cond.$ne);
      return true;
    }
    return eq(v, cond);
  });
}
function applySet(doc, set = {}) {
  for (const [k, val] of Object.entries(set)) {
    const parts = k.split('.');
    let o = doc;
    for (const p of parts.slice(0, -1)) o = o[p] ??= {};
    o[parts.at(-1)] = val;
  }
}
const q = (fn) => {
  const c = { select: () => c, lean: () => c, sort: () => c, populate: () => c, limit: () => c, skip: () => c, then: (res, rej) => Promise.resolve().then(fn).then(res, rej) };
  return c;
};
const clone = (x) => structuredClone(x);
const store = { Notification: [], User: [], PushDevice: [], EmergencyAlert: [], Announcement: [], AuditLog: [] };
const originals = [];
function fake(Model, name) {
  const rows = () => store[name];
  const set = (k, fn) => {
    originals.push([Model, k, Model[k]]);
    Model[k] = fn;
  };
  set('find', (f) => q(() => rows().filter((d) => match(d, f)).map(clone)));
  set('findOne', (f) => q(() => clone(rows().find((d) => match(d, f)) ?? null)));
  set('findById', (id) => q(() => clone(rows().find((d) => eq(d._id, id)) ?? null)));
  set('countDocuments', (f) => Promise.resolve(rows().filter((d) => match(d, f)).length));
  set('updateOne', (f, u) => {
    const d = rows().find((x) => match(x, f));
    if (d) applySet(d, u.$set);
    return Promise.resolve({ modifiedCount: d ? 1 : 0 });
  });
  set('updateMany', (f, u) => {
    const ds = rows().filter((x) => match(x, f));
    for (const d of ds) applySet(d, u.$set);
    return Promise.resolve({ modifiedCount: ds.length });
  });
  set('deleteOne', (f) => {
    const i = rows().findIndex((x) => match(x, f));
    if (i >= 0) rows().splice(i, 1);
    return Promise.resolve({ deletedCount: i >= 0 ? 1 : 0 });
  });
  set('findOneAndDelete', (f) =>
    q(() => {
      const i = rows().findIndex((x) => match(x, f));
      return i >= 0 ? rows().splice(i, 1)[0] : null;
    }),
  );
  set('findOneAndUpdate', (f, u, opts = {}) =>
    q(() => {
      let d = rows().find((x) => match(x, f));
      if (!d && opts.upsert) {
        d = { _id: oid(), createdAt: new Date(), ...u.$setOnInsert };
        rows().push(d);
      }
      if (d) applySet(d, u.$set);
      return clone(d ?? null);
    }),
  );
  set('insertMany', (docs) => {
    const out = docs.map((d) => ({ _id: oid(), createdAt: new Date(), ...clone(d) }));
    rows().push(...out);
    return Promise.resolve(out);
  });
  set('create', (doc) => {
    rows().push({ _id: oid(), ...doc });
    return Promise.resolve(doc);
  });
}
const oid = () => crypto.randomBytes(12).toString('hex');
for (const [name, Model] of Object.entries({ ...models, AuditLog })) if (store[name]) fake(Model, name);
after(() => {
  for (const [M, k, fn] of originals) M[k] = fn;
});

// ------------------------------------------------------------------ fixtures
const P256 = () => {
  const e = crypto.createECDH('prime256v1');
  e.generateKeys();
  return e;
};
function subscriptionFor(endpoint) {
  const ecdh = P256();
  const auth = crypto.randomBytes(16);
  return { ecdh, auth, sub: { endpoint, keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } } };
}
const USER = { id: 'u1', role: 'student', tokenVersion: 0, name: 'Asha' };
const req = (user = USER) => ({ user, ip: '127.0.0.1', get: (h) => (h === 'user-agent' ? 'Mozilla/5.0 (Linux; Android 14) Chrome/131 Mobile' : undefined) });

/** Scripted provider: per endpoint, a list of answers. */
class ScriptedProvider {
  constructor() {
    this.name = 'scripted';
    this.simulated = false;
    this.publicKey = 'test';
    this.calls = [];
    this.script = new Map();
  }
  async send(sub, payload, options) {
    this.calls.push({ endpoint: sub.endpoint, payload, options });
    const list = this.script.get(sub.endpoint) || [];
    return list.length ? list.shift() : { ok: true, statusCode: 201 };
  }
}
const OK = { ok: true, statusCode: 201 };
const GONE = { ok: false, gone: true, retryable: false, code: 'SUBSCRIPTION_EXPIRED', statusCode: 410 };
const BUSY = { ok: false, gone: false, retryable: true, code: 'PUSH_SERVICE_ERROR', statusCode: 503 };

let provider;
async function addDevice(user, endpoint, extra = {}) {
  const s = subscriptionFor(endpoint);
  const { device } = await push.registerDevice(user, { subscription: s.sub, ...extra }, req(user));
  return { ...s, device };
}
function note(extra = {}) {
  const n = { _id: oid(), recipient: 'u1', type: 'announcement_new', title: 'Exam timetable', message: 'Semester exams from 5 Jan', link: '/m/announcements/a1', topic: 'examination', priority: 'normal', category: 'examination', entityType: 'Announcement', entityId: 'a1', dedupeKey: 'announcement:a1', push: { status: 'pending' }, createdAt: new Date(), ...extra };
  store.Notification.push(n);
  return n;
}
const pushOf = (n) => store.Notification.find((x) => x._id === n._id).push;

beforeEach(() => {
  for (const k of Object.keys(store)) store[k].length = 0;
  store.User.push({ _id: 'u1', role: 'student', isActive: true, tokenVersion: 0, preferredLanguage: 'en', notificationPreferences: {} });
  store.User.push({ _id: 'u2', role: 'staff', isActive: true, tokenVersion: 0, preferredLanguage: 'en', notificationPreferences: {} });
  provider = new ScriptedProvider();
  push.setPushProvider(provider);
});

// ------------------------------------------------------------------ tests
describe('device registration', () => {
  it('stores the subscription encrypted, never returns it, and refreshes the same endpoint', async () => {
    const a = await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/dev-1');
    assert.equal(store.PushDevice.length, 1);
    const raw = store.PushDevice[0];
    assert.ok(raw.subscription.data && raw.subscription.iv && raw.subscription.tag);
    assert.ok(!JSON.stringify(raw).includes('dev-1'), 'endpoint not stored in clear text');
    assert.equal(JSON.parse(decryptSecret(raw.subscription, env.push.encryptionKey)).endpoint, 'https://fcm.googleapis.com/fcm/send/dev-1');
    assert.equal(a.device.label, 'Chrome on Android');
    assert.equal(a.device.platform, 'android');
    assert.equal('subscription' in a.device, false);
    // Token refresh: same endpoint again → same device, no duplicate.
    const again = await push.registerDevice(USER, { subscription: a.sub }, req());
    assert.equal(again.created, false);
    assert.equal(store.PushDevice.length, 1);
    assert.equal(store.AuditLog.filter((x) => x.action === 'notification.device.register').length, 1);
  });

  it('refuses push services that are not allowed and non-https endpoints', async () => {
    for (const endpoint of ['https://evil.example/push/1', 'http://fcm.googleapis.com/fcm/send/1', 'http://192.168.1.10/p']) {
      await assert.rejects(() => push.registerDevice(USER, { subscription: subscriptionFor(endpoint).sub }, req()), (e) => e.statusCode === 400 && e.code === 'INVALID_SUBSCRIPTION', endpoint);
    }
    assert.equal(store.PushDevice.length, 0);
  });

  it('several devices per user; previousEndpoint retires the old subscription; a shared phone moves to the new account', async () => {
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/phone');
    await addDevice(USER, 'https://updates.push.services.mozilla.com/wpush/v2/laptop');
    assert.equal((await push.listDevices(USER)).length, 2);
    // pushsubscriptionchange: the browser gave the phone a new endpoint
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/phone-NEW', { previousEndpoint: 'https://fcm.googleapis.com/fcm/send/phone' });
    const list = await push.listDevices(USER, { endpoint: 'https://fcm.googleapis.com/fcm/send/phone-NEW' });
    assert.equal(list.length, 2);
    assert.equal(list.filter((d) => d.current).length, 1);
    // Another person signs in on the same phone: the device follows the signed-in account.
    const other = { id: 'u2', role: 'staff', tokenVersion: 0 };
    const moved = await push.registerDevice(other, { subscription: (await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/shared')).sub }, req(other));
    assert.equal(moved.reassigned, true);
    assert.equal(store.PushDevice.find((d) => d._id === moved.device._id).user, 'u2');
  });

  it('at most 10 active devices per user', async () => {
    for (let i = 0; i < 12; i += 1) await addDevice(USER, `https://fcm.googleapis.com/fcm/send/d${i}`);
    assert.equal(store.PushDevice.filter((d) => d.isActive).length, 10);
    assert.equal(store.PushDevice.filter((d) => d.disabledReason === 'too_many_devices').length, 2);
  });

  it('unregister removes the device (own devices only) and is audited', async () => {
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/mine');
    await assert.rejects(() => push.unregisterDevice({ id: 'u2' }, { endpoint: 'https://fcm.googleapis.com/fcm/send/mine' }, req()), (e) => e.statusCode === 404);
    await push.unregisterDevice(USER, { endpoint: 'https://fcm.googleapis.com/fcm/send/mine' }, req());
    assert.equal(store.PushDevice.length, 0);
    assert.ok(store.AuditLog.some((x) => x.action === 'notification.device.unregister'));
  });

  it('no registration when the server has no push provider', async () => {
    push.setPushProvider({ name: 'disabled', publicKey: '' });
    await assert.rejects(() => push.registerDevice(USER, { subscription: subscriptionFor('https://fcm.googleapis.com/x').sub }, req()), (e) => e.statusCode === 503 && e.code === 'PUSH_NOT_CONFIGURED');
  });
});

describe('delivery', () => {
  it('sends to every active device; records accepted counts; second run sends nothing (no duplicates)', async () => {
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/a');
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/b');
    const n = note();
    const r = await push.deliverPushes([n._id]);
    assert.equal(r.sent, 1);
    assert.equal(provider.calls.length, 2);
    assert.deepEqual({ ...pushOf(n), at: undefined }, { status: 'sent', devices: 2, accepted: 2, failed: 0, at: undefined });
    await push.deliverPushes([n._id]);
    assert.equal(provider.calls.length, 2, 'already sent: not sent again');
  });

  it('expired subscription (410) is removed; the notification is partial', async () => {
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/live');
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/dead');
    provider.script.set('https://fcm.googleapis.com/fcm/send/dead', [GONE]);
    const n = note();
    await push.deliverPushes([n._id]);
    assert.equal(pushOf(n).status, 'partial');
    assert.equal(store.PushDevice.length, 1, 'invalid token deleted');
  });

  it('temporary failure on every device: stays pending and the job retries; the retry delivers once', async () => {
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/flaky');
    provider.script.set('https://fcm.googleapis.com/fcm/send/flaky', [BUSY]);
    const n = note();
    await assert.rejects(() => push.deliverPushes([n._id]), /retry/);
    assert.equal(pushOf(n).status, 'pending');
    await push.deliverPushes([n._id]);
    assert.equal(pushOf(n).status, 'sent');
    assert.equal(provider.calls.filter((c) => c.payload.id === n._id).length, 2, 'one failed try + one delivery');
  });

  it('a device that keeps failing is switched off', async () => {
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/broken');
    store.PushDevice[0].consecutiveFailures = env.push.maxConsecutiveFailures - 1;
    provider.script.set('https://fcm.googleapis.com/fcm/send/broken', [BUSY]);
    await assert.rejects(() => push.deliverPushes([note()._id]));
    assert.equal(store.PushDevice[0].isActive, false);
    assert.equal(store.PushDevice[0].disabledReason, 'too_many_failures');
  });

  it('preferences: topic off, push off, quiet hours, no devices', async () => {
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/p');
    const u = store.User[0];
    u.notificationPreferences = { topics: { examination: false } };
    const a = note();
    await push.deliverPushes([a._id]);
    assert.equal(pushOf(a).status, 'skipped_preference');
    u.notificationPreferences = { pushEnabled: false };
    const b = note({ dedupeKey: 'b' });
    await push.deliverPushes([b._id]);
    assert.equal(pushOf(b).status, 'disabled');
    u.notificationPreferences = { quietHours: { enabled: true, start: '00:00', end: '23:59' } };
    const c = note({ dedupeKey: 'c' });
    await push.deliverPushes([c._id]);
    assert.equal(pushOf(c).status, 'skipped_quiet_hours');
    assert.equal(provider.calls.length, 0);
    const d = note({ recipient: 'u2', dedupeKey: 'd' });
    await push.deliverPushes([d._id]);
    assert.equal(pushOf(d).status, 'no_devices');
  });

  it('emergency alerts ignore push-off and quiet hours, are urgent and expire with the alert', async () => {
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/e');
    store.User[0].notificationPreferences = { pushEnabled: false, quietHours: { enabled: true, start: '00:00', end: '23:59' } };
    const now = new Date();
    store.EmergencyAlert.push({ _id: 'al1', status: 'active', endAt: new Date(now.getTime() + 20 * 60e3) });
    const e = note({ type: 'emergency_alert', topic: 'emergency', priority: 'emergency', entityType: 'EmergencyAlert', entityId: 'al1', title: 'Fire drill', message: 'Leave Block A now', link: '/m', dedupeKey: 'emergency:al1' });
    await push.deliverPushes([e._id], now);
    assert.equal(pushOf(e).status, 'sent');
    const call = provider.calls[0];
    assert.equal(call.options.urgency, 'high');
    assert.ok(call.options.ttlSeconds <= 20 * 60, 'TTL never outlives the alert');
    assert.equal(call.payload.emergency, true);
    assert.ok(new Date(call.payload.expiresAt) <= new Date(now.getTime() + 20 * 60e3));
  });

  it('an emergency that already ended is never pushed late', async () => {
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/e2');
    store.EmergencyAlert.push({ _id: 'al2', status: 'expired', endAt: new Date(Date.now() - 1000) });
    const e = note({ type: 'emergency_alert', topic: 'emergency', priority: 'emergency', entityType: 'EmergencyAlert', entityId: 'al2', dedupeKey: 'emergency:al2' });
    await push.deliverPushes([e._id]);
    assert.equal(pushOf(e).status, 'expired');
    assert.equal(provider.calls.length, 0);
  });

  it('revoked sessions (password change / sign out everywhere) stop pushes to old devices', async () => {
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/old');
    store.User[0].tokenVersion = 1;
    const n = note();
    await push.deliverPushes([n._id]);
    assert.equal(pushOf(n).status, 'no_devices');
    assert.equal(provider.calls.length, 0);
  });

  it('Telugu devices get the Telugu version of a published announcement', async () => {
    await addDevice(USER, 'https://fcm.googleapis.com/fcm/send/te', { language: 'te' });
    store.Announcement.push({ _id: 'a1', languageVersions: { te: { title: 'సెమిస్టర్ పరీక్షలు', text: 'జనవరి 5 నుండి' } } });
    await push.deliverPushes([note()._id]);
    assert.equal(provider.calls[0].payload.title, 'సెమిస్టర్ పరీక్షలు');
  });
});

describe('end to end with the real Web Push provider and a local fake push service', () => {
  let server;
  let base;
  const got = [];
  before(async () => {
    server = http.createServer((rq, rs) => {
      const chunks = [];
      rq.on('data', (c) => chunks.push(c));
      rq.on('end', () => {
        got.push({ path: rq.url, headers: rq.headers, body: Buffer.concat(chunks) });
        rs.statusCode = 201;
        rs.end();
      });
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => server.close());

  it('the phone receives only a generic, non-confidential approval message', async () => {
    const keys = webpush.generateVAPIDKeys();
    push.setPushProvider(new WebPushProvider({ vapidPublicKey: keys.publicKey, vapidPrivateKey: keys.privateKey, vapidSubject: 'mailto:it@college.example' }));
    const s = subscriptionFor(`${base}/push/phone-1`); // http://localhost is accepted in tests only
    await push.registerDevice(USER, { subscription: s.sub }, req());
    const n = note({ type: 'announcement_rejected', topic: 'approvals', title: 'Announcement rejected', message: '"Staff salary revision": figures are wrong', link: '/announcements/x1', dedupeKey: null });
    await push.deliverPushes([n._id]);
    assert.equal(pushOf(n).status, 'sent');
    const msg = JSON.parse(ece.decrypt(got[0].body, { version: 'aes128gcm', privateKey: s.ecdh, authSecret: s.auth }).toString());
    assert.equal(msg.title, 'Your announcement needs changes');
    assert.ok(!JSON.stringify(msg).includes('salary'), 'no draft title or reason in the push');
    assert.ok(msg.url.startsWith(`/m/n/${n._id}`));
  });
});
```

### `backend/tests/mobile.test.js`

**Purpose:** NEW. 18 HTTP integration tests (needs the in-memory MongoDB).

```javascript
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import ece from 'http_ece';
import request from 'supertest';
import webpush from 'web-push';

// Phase 10 — mobile API, notification center, device registration and push notifications over
// HTTP + in-memory MongoDB. Pushes go to a LOCAL fake push service that decrypts them like a
// phone would. Requirement names refer to the Phase 10 test list. No physical phone is involved.

const { createApp } = await import('../src/app.js');
const { Announcement, AuditLog, Campus, Department, EmergencyAlert, Gateway, Notification, PushDevice, Screen } = await import('../src/models/index.js');
const { runDue } = await import('../src/jobs/scheduleWorker.js');
const push = await import('../src/services/pushService.js');
const { WebPushProvider } = await import('../src/services/pushProvider.js');
const { bearer, createUser, startDb, stopDb } = await import('./helpers/testUtils.js');

let server;
let pushServer;
let pushBase;
const inbox = []; // what the fake push service received
const u = {};
const d = {};
const api = (user) => ({
  get: (p) => request(server).get(`/api${p}`).set(bearer(user)),
  post: (p, b = {}) => request(server).post(`/api${p}`).set(bearer(user)).send(b),
  put: (p, b = {}) => request(server).put(`/api${p}`).set(bearer(user)).send(b),
  del: (p, b = {}) => request(server).delete(`/api${p}`).set(bearer(user)).send(b),
});
function phone(name) {
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = crypto.randomBytes(16);
  return { ecdh, auth, subscription: { endpoint: `${pushBase}/push/${name}`, keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: auth.toString('base64url') } } };
}
const readPush = (p, msg) => JSON.parse(ece.decrypt(msg.body, { version: 'aes128gcm', privateKey: p.ecdh, authSecret: p.auth }).toString());
const inboxFor = (name) => inbox.filter((m) => m.path === `/push/${name}`);
let seq = 0;
const published = (over = {}) => {
  seq += 1;
  return Announcement.create({
    title: `Mobile test ${seq}`,
    content: { text: `Notice text ${seq}` },
    category: 'general',
    createdBy: u.staff._id,
    department: d.cse._id,
    status: 'published',
    approvedBy: u.principal._id,
    approvedAt: new Date(),
    publishedAt: new Date(Date.now() - seq * 1000),
    targetScreens: [d.screen._id],
    startAt: new Date(Date.now() - 3600e3),
    endAt: new Date(Date.now() + 48 * 3600e3),
    ...over,
  });
};

before(async () => {
  await startDb();
  pushServer = http.createServer((rq, rs) => {
    const chunks = [];
    rq.on('data', (c) => chunks.push(c));
    rq.on('end', () => {
      inbox.push({ path: rq.url, headers: rq.headers, body: Buffer.concat(chunks) });
      rs.statusCode = rq.url.includes('expired') ? 410 : 201;
      rs.end();
    });
  });
  await new Promise((r) => pushServer.listen(0, '127.0.0.1', r));
  pushBase = `http://127.0.0.1:${pushServer.address().port}`;
  const keys = webpush.generateVAPIDKeys();
  push.setPushProvider(new WebPushProvider({ vapidPublicKey: keys.publicKey, vapidPrivateKey: keys.privateKey, vapidSubject: 'mailto:it@college.example' }));

  server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const campus = await Campus.create({ name: 'Mobile College', code: 'MOB' });
  d.cse = await Department.create({ name: 'Computer Science', code: 'CSE', campus: campus._id });
  d.ece = await Department.create({ name: 'Electronics', code: 'ECE', campus: campus._id });
  const gw = await Gateway.create({ name: 'Simulated gateway', campus: campus._id, isSimulated: true, type: 'simulated' });
  d.screen = await Screen.create({ name: 'Main gate', code: 'MG', slug: 'mg', campus: campus._id, departments: [d.cse._id, d.ece._id], gateway: gw._id, dimensions: { widthPx: 384, heightPx: 96 } });
  u.admin = await createUser({ role: 'super_admin', email: 'admin@mob.local' });
  u.principal = await createUser({ role: 'principal', email: 'principal@mob.local' });
  u.staff = await createUser({ role: 'staff', email: 'staff@mob.local', department: d.cse._id });
  u.hod = await createUser({ role: 'hod', email: 'hod@mob.local', department: d.cse._id });
  u.hodEce = await createUser({ role: 'hod', email: 'hod.ece@mob.local', department: d.ece._id });
  u.operator = await createUser({ role: 'led_operator', email: 'operator@mob.local' });
  u.student = await createUser({ role: 'student', email: 'student@mob.local', department: d.cse._id });
  u.studentEce = await createUser({ role: 'student', email: 'student.ece@mob.local', department: d.ece._id });
  u.viewer = await createUser({ role: 'viewer', email: 'viewer@mob.local' });
});

after(async () => {
  pushServer?.close();
  await stopDb();
});

describe('unauthorized API requests', () => {
  it('every Phase 10 endpoint needs a session', async () => {
    for (const [m, p] of [['get', '/mobile/dashboard'], ['get', '/mobile/announcements'], ['get', '/notifications/preferences'], ['post', '/notifications/register-device'], ['delete', '/notifications/unregister-device'], ['put', '/notifications/read-all']]) {
      await request(server)[m](`/api${p}`).send({}).expect(401);
    }
  });
  it('validation: unknown fields and bad values are refused', async () => {
    await api(u.student).get('/mobile/announcements?limit=500').expect(400);
    await api(u.student).get('/mobile/announcements?evil=1').expect(400);
    await api(u.student).put('/notifications/preferences', { topics: { hacking: true } }).expect(400);
    await api(u.student).put('/notifications/preferences', { quietHours: { start: '7pm' } }).expect(400);
    await api(u.student).put('/notifications/preferences', { role: 'super_admin' }).expect(400);
    await api(u.student).post('/notifications/register-device', { subscription: { endpoint: 'x' } }).expect(400);
  });
});

describe('role-based screens and the announcement feed', () => {
  it('students see "for me" announcements: audience all/students, own department or untargeted', async () => {
    d.all = await published({ title: 'Holiday on Monday', category: 'holidays' });
    d.students = await published({ title: 'Placement drive', category: 'placements', audience: 'students' });
    d.staffOnly = await published({ title: 'Staff meeting', audience: 'staff' });
    d.eceOnly = await published({ title: 'ECE lab exam', category: 'examination', targetDepartments: [d.ece._id] });
    d.draft = await Announcement.create({ title: 'Draft only', content: { text: 'x' }, category: 'general', createdBy: u.staff._id, department: d.cse._id, status: 'pending' });
    const r = await api(u.student).get('/mobile/announcements').expect(200);
    const titles = r.body.data.map((a) => a.title);
    assert.ok(titles.includes('Holiday on Monday'));
    assert.ok(titles.includes('Placement drive'));
    assert.ok(!titles.includes('Staff meeting'), 'audience staff hidden from students');
    assert.ok(!titles.includes('ECE lab exam'), 'other department hidden in "for me"');
    assert.ok(!titles.includes('Draft only'));
    // "all" scope shows other departments, but never staff-only or unpublished ones.
    const all = (await api(u.student).get('/mobile/announcements?scope=all').expect(200)).body.data.map((a) => a.title);
    assert.ok(all.includes('ECE lab exam'));
    assert.ok(!all.includes('Staff meeting'));
    // A student cannot open a staff-only announcement even by id.
    await api(u.student).get(`/mobile/announcements/${d.staffOnly._id}`).expect(404);
    await api(u.student).get(`/mobile/announcements/${d.draft._id}`).expect(404);
  });

  it('search and filters (category, department) work', async () => {
    const byCat = (await api(u.student).get('/mobile/announcements?category=holidays').expect(200)).body.data;
    assert.ok(byCat.every((a) => a.category === 'holidays') && byCat.length >= 1);
    const byDept = (await api(u.studentEce).get(`/mobile/announcements?department=${d.ece._id}`).expect(200)).body.data;
    assert.ok(byDept.some((a) => a.title === 'ECE lab exam'));
    const found = (await api(u.student).get('/mobile/announcements?search=placement').expect(200)).body.data;
    assert.deepEqual(found.map((a) => a.title), ['Placement drive']);
  });

  it('read/unread and saved, including offline sync replay', async () => {
    await api(u.student).put(`/mobile/announcements/${d.all._id}/state`, { read: true, saved: true }).expect(200);
    const unread = (await api(u.student).get('/mobile/announcements?unread=true').expect(200)).body.data.map((a) => a._id);
    assert.ok(!unread.includes(String(d.all._id)));
    const saved = (await api(u.student).get('/mobile/announcements?saved=true').expect(200)).body.data;
    assert.deepEqual(saved.map((a) => a._id), [String(d.all._id)]);
    const sync = await api(u.student).post('/mobile/announcements/state-sync', { changes: [{ id: String(d.students._id), read: true }, { id: String(d.staffOnly._id), saved: true }] }).expect(200);
    assert.equal(sync.body.data.results[0].ok, true);
    assert.equal(sync.body.data.results[1].ok, false, 'invisible announcements cannot be saved');
    await api(u.student).put(`/mobile/announcements/${d.staffOnly._id}/state`, { saved: true }).expect(404);
  });

  it('dashboard: personal counts, LIVE emergencies and role widgets', async () => {
    const st = (await api(u.student).get('/mobile/dashboard').expect(200)).body.data;
    assert.equal(st.user.role, 'student');
    assert.equal(st.counts.saved, 1);
    assert.ok(st.latest.length >= 2);
    assert.deepEqual(st.widgets, {}, 'students have no management widgets');
    assert.ok(st.servedAt);
    const staff = (await api(u.staff).get('/mobile/dashboard').expect(200)).body.data;
    assert.ok(staff.widgets.mine);
    const hod = (await api(u.hod).get('/mobile/dashboard').expect(200)).body.data;
    assert.equal(hod.widgets.department.pending, 1);
    const pr = (await api(u.principal).get('/mobile/dashboard').expect(200)).body.data;
    assert.ok(pr.widgets.approvals.pending >= 1);
    const op = (await api(u.operator).get('/mobile/dashboard').expect(200)).body.data;
    assert.equal(op.widgets.led.simulatorMode, true);
  });

  it('HOD reviews own-department submissions (read-only) and sees delivery status; not other departments', async () => {
    const list = (await api(u.hod).get('/announcements?department=mine&status=pending').expect(200)).body.data;
    assert.deepEqual(list.map((a) => a.title), ['Draft only']);
    assert.equal(list[0].actions.canApprove, false);
    await api(u.hod).post(`/approvals/${d.draft._id}/approve`, {}).expect(403);
    await api(u.hodEce).get(`/mobile/announcements/${d.draft._id}`).expect(404);
    const det = (await api(u.hod).get(`/mobile/announcements/${d.all._id}`).expect(200)).body.data;
    assert.ok(det.delivery, 'HOD of the department sees delivery status');
    assert.equal(det.delivery.physicalDisplayConfirmed, false);
    const stu = (await api(u.student).get(`/mobile/announcements/${d.all._id}`).expect(200)).body.data;
    assert.equal(stu.delivery, null, 'students do not see delivery status');
  });

  it('Telugu and English: both versions are returned for the app to choose', async () => {
    const te = await published({ title: 'Sports day', languageVersions: { en: { title: 'Sports day', text: 'On Friday' }, te: { title: 'క్రీడా దినోత్సవం', text: 'శుక్రవారం' } }, primaryLanguage: 'both' });
    const r = (await api(u.student).get(`/mobile/announcements/${te._id}`).expect(200)).body.data;
    assert.equal(r.te.title, 'క్రీడా దినోత్సవం');
    assert.equal(r.en.title, 'Sports day');
    const list = (await api(u.student).get('/mobile/announcements?search=క్రీడా').expect(200)).body.data;
    assert.equal(list[0]._id, String(te._id));
  });
});

describe('push notification registration, targeting and delivery', () => {
  it('registration: multiple devices, own list, no subscription leak', async () => {
    d.phoneA = phone('student-phone');
    d.phoneB = phone('student-tablet');
    await api(u.student).post('/notifications/register-device', { subscription: d.phoneA.subscription, language: 'en' }).expect(201);
    await api(u.student).post('/notifications/register-device', { subscription: d.phoneB.subscription }).expect(201);
    await api(u.student).post('/notifications/register-device', { subscription: d.phoneA.subscription }).expect(200); // refresh
    const list = (await api(u.student).get('/notifications/devices').expect(200)).body.data;
    assert.equal(list.length, 2);
    assert.ok(!JSON.stringify(list).includes('student-phone'));
    const raw = await PushDevice.findOne({ user: u.student._id }).lean();
    assert.equal(raw.subscription, undefined, 'subscription is select:false');
    d.phoneEce = phone('ece-phone');
    await api(u.studentEce).post('/notifications/register-device', { subscription: d.phoneEce.subscription }).expect(201);
    d.staffPhone = phone('staff-phone');
    await api(u.staff).post('/notifications/register-device', { subscription: d.staffPhone.subscription }).expect(201);
    d.expired = phone('expired-phone');
    await api(u.hod).post('/notifications/register-device', { subscription: d.expired.subscription }).expect(201);
  });

  it('invalid device tokens: foreign push hosts refused; an expired subscription is removed on first send', async () => {
    await api(u.student).post('/notifications/register-device', { subscription: { ...phone('x').subscription, endpoint: 'https://evil.example/p' } }).expect(400);
    await api(u.student).del('/notifications/unregister-device', { endpoint: d.staffPhone.subscription.endpoint }).expect(404); // not theirs
  });

  it('targeting: publishing a students-only CSE announcement notifies exactly the CSE students (in-app + push)', async () => {
    const ann = await Announcement.create({
      title: 'CSE internal exam schedule',
      content: { text: 'Internal exams start on 22 Dec' },
      category: 'examination',
      audience: 'students',
      targetDepartments: [d.cse._id],
      createdBy: u.staff._id,
      department: d.cse._id,
      status: 'approved',
      approvedBy: u.principal._id,
      approvedAt: new Date(),
      targetScreens: [d.screen._id],
      startAt: new Date(Date.now() - 60e3),
      endAt: new Date(Date.now() + 48 * 3600e3),
    });
    inbox.length = 0;
    await api(u.operator).post('/led/jobs', { announcementId: String(ann._id), screenIds: [String(d.screen._id)] }).expect(201);
    await runDue(new Date()); // broadcast job
    await runDue(new Date()); // push delivery job
    const notes = await Notification.find({ type: 'announcement_new', entityId: ann._id }).lean();
    assert.deepEqual(notes.map((n) => String(n.recipient)).sort(), [String(u.student._id)]);
    assert.equal(notes[0].push.status, 'sent');
    assert.equal(notes[0].push.accepted, 2, 'both student devices');
    assert.equal(inboxFor('ece-phone').length, 0);
    assert.equal(inboxFor('staff-phone').length, 0, 'the author/staff are not in this audience');
    const msg = readPush(d.phoneA, inboxFor('student-phone')[0]);
    assert.equal(msg.title, 'CSE internal exam schedule');
    assert.equal(msg.topic, 'examination');
    assert.equal(msg.emergency, false);
    // Duplicate prevention: publishing again / re-running jobs sends nothing new.
    await api(u.operator).post('/led/jobs', { announcementId: String(ann._id), screenIds: [String(d.screen._id)] });
    await runDue(new Date());
    assert.equal(await Notification.countDocuments({ type: 'announcement_new', entityId: ann._id }), 1);
    assert.equal(inboxFor('student-phone').length, 1);
  });

  it('preferences: switching a topic off stops pushes but keeps notification history; emergency cannot be switched off', async () => {
    await api(u.student).put('/notifications/preferences', { topics: { emergency: false } }).expect(400);
    const p = await api(u.student).put('/notifications/preferences', { topics: { placements: false }, language: 'te' }).expect(200);
    assert.equal(p.body.data.preferences.topics.placements, false);
    assert.equal(p.body.data.language, 'te');
    assert.ok(await AuditLog.findOne({ action: 'notification.preferences.update' }));
    const ann = await published({ title: 'Infosys placement drive', category: 'placements', audience: 'students', status: 'published' });
    await push.broadcastAnnouncement(ann._id);
    await runDue(new Date());
    const n = await Notification.findOne({ recipient: u.student._id, entityId: ann._id }).lean();
    assert.equal(n.push.status, 'skipped_preference');
    assert.ok(n, 'still in the notification center');
  });

  it('approval results reach the author as a generic push (no draft content)', async () => {
    const ann = await Announcement.create({ title: 'Confidential staff bonus', content: { text: 'x' }, category: 'general', createdBy: u.staff._id, department: d.cse._id, status: 'pending', submittedAt: new Date(), targetScreens: [d.screen._id], startAt: new Date(Date.now() + 3600e3), endAt: new Date(Date.now() + 48 * 3600e3) });
    inbox.length = 0;
    await api(u.principal).post(`/approvals/${ann._id}/reject`, { reason: 'Numbers are wrong' }).expect(200);
    await runDue(new Date());
    const msg = readPush(d.staffPhone, inboxFor('staff-phone')[0]);
    assert.ok(!JSON.stringify(msg).includes('bonus'));
    assert.ok(!JSON.stringify(msg).includes('Numbers'));
  });

  it('emergency notification behaviour: everyone, urgent, never re-announced after it ends', async () => {
    inbox.length = 0;
    const alert = await EmergencyAlert.create({ title: 'Evacuate Block A', message: 'Fire alarm in Block A. Use the east stairs.', severity: 'critical', targetScreens: [d.screen._id], startAt: new Date(Date.now() - 60e3), endAt: new Date(Date.now() + 30 * 60e3), status: 'active', createdBy: u.principal._id });
    await push.broadcastEmergency(alert._id);
    await runDue(new Date());
    assert.equal(await Notification.countDocuments({ type: 'emergency_alert', entityId: alert._id }), await (await import('../src/models/index.js')).User.countDocuments({ isActive: true }));
    const m = inboxFor('student-phone').at(-1);
    assert.equal(m.headers.urgency, 'high');
    assert.ok(Number(m.headers.ttl) <= 30 * 60);
    assert.equal(readPush(d.phoneA, m).emergency, true);
    // The dashboard shows it as LIVE (from the database, not a cache).
    const dash = (await api(u.student).get('/mobile/dashboard').expect(200)).body.data;
    assert.equal(dash.emergencies[0].title, 'Evacuate Block A');
    assert.equal(dash.emergencies[0].live, true);
    // Ended alert: a retried broadcast does nothing; the dashboard no longer lists it.
    await EmergencyAlert.updateOne({ _id: alert._id }, { $set: { status: 'expired', endAt: new Date(Date.now() - 1000) } });
    const r = await push.broadcastEmergency(alert._id);
    assert.ok(r.skipped);
    assert.equal((await api(u.student).get('/mobile/dashboard').expect(200)).body.data.emergencies.length, 0);
  });

  it('expired push subscriptions are deleted; logout removes the device', async () => {
    const ann = await published({ title: 'Staff circular', audience: 'staff', category: 'general' });
    await push.broadcastAnnouncement(ann._id);
    await runDue(new Date());
    assert.equal(await PushDevice.countDocuments({ user: u.hod._id }), 0, '410 Gone → removed');
    await api(u.student).del('/notifications/unregister-device', { endpoint: d.phoneB.subscription.endpoint }).expect(200);
    assert.equal(await PushDevice.countDocuments({ user: u.student._id }), 1);
  });

  it('notification center: history, filters, mark read (PUT), read-all', async () => {
    const list = (await api(u.student).get('/notifications?topic=emergency').expect(200)).body;
    assert.ok(list.data.every((n) => n.topic === 'emergency'));
    const id = list.data[0]._id;
    await api(u.student).put(`/notifications/${id}/read`).expect(200);
    await api(u.staff).put(`/notifications/${id}/read`).expect(404); // not theirs
    await api(u.student).put('/notifications/read-all').expect(200);
    assert.equal((await api(u.student).get('/notifications/unread-count').expect(200)).body.data.unread, 0);
  });

  it('test push and push config', async () => {
    const cfg = (await api(u.student).get('/notifications/push-config').expect(200)).body.data;
    assert.equal(cfg.enabled, true);
    assert.ok(cfg.vapidPublicKey);
    const t = (await api(u.student).post('/notifications/test-push').expect(200)).body.data;
    assert.equal(t.push.status, 'sent');
    await api(u.viewer).post('/notifications/test-push').expect(409); // no devices
  });

  it('revoking sessions stops pushes to old devices', async () => {
    await api(u.student).post('/auth/logout-all').expect(200);
    const n = await Notification.create({ recipient: u.student._id, type: 'system', title: 't', topic: 'important', push: { status: 'pending' } });
    await push.deliverPushes([n._id]);
    assert.equal((await Notification.findById(n._id).lean()).push.status, 'no_devices');
  });
});
```

### `backend/tests/announcementPolicy.test.js`

**Purpose:** UPDATED. Student and HOD rules.

```javascript
// Exhaustive unit tests of announcement creation and permission rules — no database needed.
// These run the exact functions the API uses (src/services/announcementPolicy.js).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ANNOUNCEMENT_STATUS_VALUES, ROLE_VALUES } from '../src/config/constants.js';
import { PERMISSIONS, effectivePermissionsFor, hasUserPermission } from '../src/config/permissions.js';
import {
  approvalDenial,
  assertCategoryAllowed,
  basicSubmissionProblems,
  canView,
  changeDenial,
  computeActions,
  normaliseAnimation,
  publishDenial,
  unassignableScreens,
  visibilityFilter,
} from '../src/services/announcementPolicy.js';

const ME = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const OTHER = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const CSE = 'cccccccccccccccccccccccc';
const ECE = 'dddddddddddddddddddddddd';
const user = (role, extra = {}) => ({ id: ME, role, ...extra });
const ann = (status, { mine = true, isEmergency = false, ...extra } = {}) => ({ status, createdBy: mine ? ME : OTHER, isEmergency, ...extra });

/** Minimal evaluator for the filter shapes visibilityFilter() returns. */
function matches(filter, doc) {
  if (filter._id === null) return false;
  if (!filter.$or) return true;
  return filter.$or.some((c) => {
    if (c.createdBy) return String(doc.createdBy) === String(c.createdBy);
    if (c.department) return Boolean(doc.department) && String(doc.department) === String(c.department);
    if (c.status?.$in) return c.status.$in.includes(doc.status);
    if (c.audience?.$ne && doc.audience === c.audience.$ne) return false;
    return doc.status === c.status;
  });
}

// ------------------------------------------------------------------ creation
describe('who can create which announcements', () => {
  const expected = {
    super_admin: { normal: 'ok', emergency: 'ok' },
    principal: { normal: 'FORBIDDEN', emergency: 'ok' },
    staff: { normal: 'ok', emergency: 'EMERGENCY_NOT_ALLOWED' },
    led_operator: { normal: 'FORBIDDEN', emergency: 'EMERGENCY_NOT_ALLOWED' },
    viewer: { normal: 'FORBIDDEN', emergency: 'EMERGENCY_NOT_ALLOWED' },
    student: { normal: 'FORBIDDEN', emergency: 'EMERGENCY_NOT_ALLOWED' },
    hod: { normal: 'ok', emergency: 'EMERGENCY_NOT_ALLOWED' },
  };
  for (const role of ROLE_VALUES) {
    for (const [kind, category] of [['normal', 'examination'], ['emergency', 'emergency']]) {
      it(`${role} → ${kind}: ${expected[role][kind]}`, () => {
        const want = expected[role][kind];
        if (want === 'ok') assert.doesNotThrow(() => assertCategoryAllowed(user(role), category));
        else assert.throws(() => assertCategoryAllowed(user(role), category), (e) => e.statusCode === 403 && e.code === want);
      });
    }
  }
});

// ------------------------------------------------------------------ visibility
describe('who can see what (detail view and list filter agree)', () => {
  const expectVisible = (role, status, mine) => {
    switch (role) {
      case 'super_admin':
      case 'principal':
        return true;
      case 'staff':
      case 'hod': // documents here have no department; department rules are tested below
        return mine || status === 'published';
      case 'led_operator':
        return ['approved', 'scheduled', 'published'].includes(status);
      case 'viewer':
      case 'student':
        return status === 'published';
      default:
        return false;
    }
  };
  for (const role of ROLE_VALUES) {
    it(`${role}: visibility across all statuses, own and others'`, () => {
      for (const status of ANNOUNCEMENT_STATUS_VALUES) {
        for (const mine of [true, false]) {
          const doc = ann(status, { mine });
          const want = expectVisible(role, status, mine);
          assert.equal(canView(user(role), doc), want, `canView ${role} ${status} mine=${mine}`);
          assert.equal(matches(visibilityFilter(user(role)), doc), want, `filter ${role} ${status} mine=${mine}`);
        }
      }
    });
  }

  it('Phase 10: students never see audience "staff"; others do', () => {
    for (const audience of ['all', 'students', 'staff']) {
      const doc = ann('published', { mine: false, audience });
      const want = audience !== 'staff';
      assert.equal(canView(user('student'), doc), want, `student canView ${audience}`);
      assert.equal(matches(visibilityFilter(user('student')), doc), want, `student filter ${audience}`);
      assert.equal(canView(user('viewer'), doc), true);
      assert.equal(canView(user('staff'), doc), true);
    }
  });

  it('Phase 10: HOD sees every status of their own department, nothing extra of others', () => {
    const hod = user('hod', { department: CSE });
    for (const status of ANNOUNCEMENT_STATUS_VALUES) {
      const own = ann(status, { mine: false, department: CSE });
      const other = ann(status, { mine: false, department: ECE });
      assert.equal(canView(hod, own), true, `own dept ${status}`);
      assert.equal(matches(visibilityFilter(hod), own), true, `filter own dept ${status}`);
      assert.equal(canView(hod, other), status === 'published', `other dept ${status}`);
      assert.equal(matches(visibilityFilter(hod), other), status === 'published', `filter other dept ${status}`);
    }
    // An HOD without a department gets no department clause.
    assert.equal(canView(user('hod'), ann('pending', { mine: false, department: CSE })), false);
    // HOD review is read-only: no approve, no edit of others' items.
    const pending = { ...ann('pending', { mine: false, department: CSE }), endAt: new Date(Date.now() + 864e5) };
    assert.equal(computeActions(hod, pending).canApprove, false);
    assert.equal(computeActions(hod, { ...pending, status: 'draft' }).canEdit, false);
  });

  it('unknown roles see nothing', () => {
    assert.deepEqual(visibilityFilter(user('hacker')), { _id: null });
    assert.equal(canView(user('hacker'), ann('published')), false);
  });
});

// ------------------------------------------------------------------ edit / delete / submit
describe('who can edit, delete and submit', () => {
  const editable = ['draft', 'rejected'];
  const mayChange = (role, mine) => role === 'super_admin' || (['staff', 'hod'].includes(role) && mine);

  for (const role of ROLE_VALUES) {
    it(`${role}: edit/delete/submit only own drafts (Super Admin: any draft)`, () => {
      for (const status of ANNOUNCEMENT_STATUS_VALUES) {
        for (const mine of [true, false]) {
          const a = computeActions(user(role), ann(status, { mine }));
          const want = editable.includes(status) && mayChange(role, mine);
          assert.equal(a.canEdit, want, `canEdit ${role} ${status} mine=${mine}`);
          assert.equal(a.canDelete, want, `canDelete ${role} ${status} mine=${mine}`);
          assert.equal(a.canSubmit, want, `canSubmit ${role} ${status} mine=${mine}`);
          assert.equal(a.isOwner, mine);
        }
      }
    });
  }

  it('emergency drafts: Principal (owner) may change them; staff may not', () => {
    assert.equal(computeActions(user('principal'), ann('draft', { isEmergency: true })).canEdit, true);
    assert.equal(computeActions(user('principal'), ann('draft', { isEmergency: true })).canSubmit, true);
    assert.equal(computeActions(user('principal'), ann('draft', { mine: false, isEmergency: true })).canEdit, false);
    assert.equal(computeActions(user('staff'), ann('draft', { isEmergency: true })).canEdit, false);
  });

  it('approve flag: pending + Principal, or Super Admin only when explicitly authorised', () => {
    for (const role of ROLE_VALUES) {
      for (const status of ANNOUNCEMENT_STATUS_VALUES) {
        const doc = { ...ann(status, { mine: false }), endAt: new Date(Date.now() + 864e5) };
        const want = status === 'pending' && role === 'principal';
        assert.equal(computeActions(user(role), doc).canApprove, want, `${role} ${status}`);
        const authorisedAdmin = user('super_admin', { canApproveAnnouncements: true });
        assert.equal(computeActions(authorisedAdmin, doc).canApprove, status === 'pending', `authorised admin ${status}`);
      }
    }
  });

  it('publish flag: approved/scheduled/published WITH a recorded approval + LED Operator or Super Admin', () => {
    for (const role of ROLE_VALUES) {
      for (const status of ANNOUNCEMENT_STATUS_VALUES) {
        const approved = { ...ann(status, { mine: false }), approvedAt: new Date(), approvedBy: OTHER, endAt: new Date(Date.now() + 864e5) };
        const want = ['approved', 'scheduled', 'published'].includes(status) && ['led_operator', 'super_admin'].includes(role);
        assert.equal(computeActions(user(role), approved).canPublish, want, `${role} ${status}`);
        // Without a recorded approval nothing is publishable, whatever the status says.
        assert.equal(computeActions(user(role), ann(status, { mine: false })).canPublish, false, `${role} ${status} unapproved`);
      }
    }
  });
});

describe('error returned when a change is refused', () => {
  const code = (role, status, mine, action = 'edit') => {
    const err = changeDenial(user(role), ann(status, { mine }), action);
    return err ? `${err.statusCode} ${err.code}` : 'allowed';
  };

  it('owner staff: drafts allowed, submitted items locked (409)', () => {
    assert.equal(code('staff', 'draft', true), 'allowed');
    assert.equal(code('staff', 'rejected', true), 'allowed');
    assert.equal(code('staff', 'pending', true), '409 NOT_EDITABLE');
    assert.equal(code('staff', 'published', true, 'delete'), '409 NOT_EDITABLE');
  });

  it("another staff member's draft is invisible (404), not just forbidden", () => {
    assert.equal(code('staff', 'draft', false), '404 NOT_FOUND');
    assert.equal(code('staff', 'draft', false, 'delete'), '404 NOT_FOUND');
    assert.equal(code('staff', 'draft', false, 'submit'), '404 NOT_FOUND');
  });

  it('principal can see staff drafts but not change them (403 NOT_OWNER)', () => {
    assert.equal(code('principal', 'draft', false), '403 NOT_OWNER');
    assert.equal(code('principal', 'draft', false, 'delete'), '403 NOT_OWNER');
  });

  it('operator and viewer cannot change anything', () => {
    assert.equal(code('led_operator', 'draft', false), '404 NOT_FOUND');
    assert.equal(code('led_operator', 'approved', false), '409 NOT_EDITABLE');
    assert.equal(code('viewer', 'draft', false), '404 NOT_FOUND');
    assert.equal(code('viewer', 'published', false), '409 NOT_EDITABLE');
  });

  it('super admin may change any draft but not submitted items', () => {
    assert.equal(code('super_admin', 'draft', false), 'allowed');
    assert.equal(code('super_admin', 'pending', false), '409 NOT_EDITABLE');
  });

  it('missing announcement → 404', () => {
    assert.equal(changeDenial(user('staff'), null, 'edit').statusCode, 404);
  });
});

// ------------------------------------------------------------------ screens
describe('screen targeting rules', () => {
  const screens = [
    { name: 'CSE LED', departments: [CSE] },
    { name: 'ECE LED', departments: [ECE] },
    { name: 'Auditorium', departments: [CSE, ECE] },
    { name: 'Main Gate', departments: [] },
  ];
  const names = (list) => list.map((s) => s.name).sort();

  it('staff may target only screens assigned to their department', () => {
    assert.deepEqual(names(unassignableScreens(user('staff', { department: CSE }), screens)), ['ECE LED', 'Main Gate']);
    assert.deepEqual(names(unassignableScreens(user('staff', { department: ECE }), screens)), ['CSE LED', 'Main Gate']);
  });

  it('staff without a department may target nothing', () => {
    assert.equal(unassignableScreens(user('staff'), screens).length, 4);
  });

  it('Principal and Super Admin may target every screen', () => {
    assert.deepEqual(unassignableScreens(user('principal'), screens), []);
    assert.deepEqual(unassignableScreens(user('super_admin'), screens), []);
  });
});

// ------------------------------------------------------------------ submission & display
describe('submission requirements', () => {
  const now = new Date('2026-12-06T12:00:00Z');
  const complete = {
    content: { text: 'Exams Monday' },
    targetScreens: [CSE],
    startAt: new Date('2026-12-07T03:30:00Z'),
    endAt: new Date('2026-12-08T12:00:00Z'),
  };
  const fields = (a) => basicSubmissionProblems(a, now).map((p) => p.field);

  it('a complete announcement has no problems', () => {
    assert.deepEqual(basicSubmissionProblems(complete, now), []);
  });

  it('requires message, screens, start and end', () => {
    assert.deepEqual(fields({}).sort(), ['content.text', 'endAt', 'startAt', 'targetScreens']);
  });

  it('rejects an end time in the past, before the start, or more than 366 days later', () => {
    assert.ok(fields({ ...complete, startAt: new Date('2026-12-01'), endAt: new Date('2026-12-05') }).includes('endAt'));
    assert.ok(fields({ ...complete, endAt: complete.startAt }).includes('endAt'));
    assert.ok(fields({ ...complete, endAt: new Date('2028-01-01') }).includes('endAt'));
  });
});

describe('display animation follows the display type', () => {
  it('scrolling text always scrolls; static text never does', () => {
    assert.equal(normaliseAnimation('scrolling_text', undefined), 'scroll_left');
    assert.equal(normaliseAnimation('scrolling_text', 'fade'), 'scroll_left');
    assert.equal(normaliseAnimation('scrolling_text', 'scroll_right'), 'scroll_right');
    assert.equal(normaliseAnimation('static_text', 'scroll_left'), 'none');
    assert.equal(normaliseAnimation('static_text', undefined), 'none');
    assert.equal(normaliseAnimation('static_text', 'blink'), 'blink');
  });
});

// ------------------------------------------------------------------ Phase 4: approval
describe('Phase 4: who may approve or reject', () => {
  const pending = (over = {}) => ({ status: 'pending', createdBy: OTHER, isEmergency: false, endAt: new Date(Date.now() + 864e5), ...over });
  const code = (u, a) => {
    const err = approvalDenial(u, a);
    return err ? `${err.statusCode} ${err.code}` : 'allowed';
  };

  it('Principal may approve pending announcements of others', () => {
    assert.equal(code(user('principal'), pending()), 'allowed');
  });

  it('staff, operator and viewer can never approve (even their own)', () => {
    for (const role of ['staff', 'led_operator', 'viewer']) {
      assert.equal(code(user(role), pending()), '403 NOT_AUTHORIZED_APPROVER', role);
      assert.equal(code(user(role), pending({ createdBy: ME })), '403 NOT_AUTHORIZED_APPROVER', `${role} own`);
    }
  });

  it('Super Admin needs explicit authorisation', () => {
    assert.equal(code(user('super_admin'), pending()), '403 NOT_AUTHORIZED_APPROVER');
    assert.equal(code(user('super_admin', { canApproveAnnouncements: false }), pending()), '403 NOT_AUTHORIZED_APPROVER');
    assert.equal(code(user('super_admin', { canApproveAnnouncements: true }), pending()), 'allowed');
  });

  it('nobody approves their own announcement (four-eyes rule)', () => {
    assert.equal(code(user('principal'), pending({ createdBy: ME })), '403 SELF_APPROVAL_FORBIDDEN');
    assert.equal(code(user('super_admin', { canApproveAnnouncements: true }), pending({ createdBy: ME })), '403 SELF_APPROVAL_FORBIDDEN');
  });

  it("…except a Principal authorising their own EMERGENCY alert", () => {
    assert.equal(code(user('principal'), pending({ createdBy: ME, isEmergency: true })), 'allowed');
    assert.equal(
      code(user('super_admin', { canApproveAnnouncements: true }), pending({ createdBy: ME, isEmergency: true })),
      '403 SELF_APPROVAL_FORBIDDEN',
    );
  });

  it('only PENDING announcements can be reviewed', () => {
    for (const status of ANNOUNCEMENT_STATUS_VALUES.filter((x) => x !== 'pending')) {
      assert.equal(code(user('principal'), pending({ status })), '409 NOT_PENDING', status);
    }
  });

  it('expired display windows cannot be approved', () => {
    assert.equal(code(user('principal'), pending({ endAt: new Date(Date.now() - 1000) })), '409 EXPIRED');
  });

  it('missing announcement → 404 (after the role check)', () => {
    assert.equal(code(user('principal'), null), '404 NOT_FOUND');
    assert.equal(code(user('staff'), null), '403 NOT_AUTHORIZED_APPROVER');
  });

  it('effective permissions hide approval powers from unauthorised Super Admins', () => {
    const plain = effectivePermissionsFor(user('super_admin'));
    assert.ok(!plain.includes(PERMISSIONS.ANN_APPROVE) && !plain.includes(PERMISSIONS.EMERGENCY_AUTHORIZE));
    assert.ok(plain.includes(PERMISSIONS.USERS_MANAGE)); // everything else intact
    const authorised = effectivePermissionsFor(user('super_admin', { canApproveAnnouncements: true }));
    assert.ok(authorised.includes(PERMISSIONS.ANN_APPROVE));
    // The flag means nothing for other roles
    assert.equal(hasUserPermission(user('staff', { canApproveAnnouncements: true }), PERMISSIONS.ANN_APPROVE), false);
    assert.equal(hasUserPermission(user('principal'), PERMISSIONS.ANN_APPROVE), true);
  });
});

describe('Phase 4: who may publish what (enforced now, endpoint in Phase 5)', () => {
  const approvedAnn = (over = {}) => ({
    status: 'approved', createdBy: OTHER, approvedAt: new Date(), approvedBy: OTHER, endAt: new Date(Date.now() + 864e5), ...over,
  });
  const code = (u, a) => {
    const err = publishDenial(u, a);
    return err ? `${err.statusCode} ${err.code}` : 'allowed';
  };

  it('LED operator publishes approved content', () => {
    assert.equal(code(user('led_operator'), approvedAnn()), 'allowed');
  });

  it('operator cannot publish REJECTED content', () => {
    assert.equal(code(user('led_operator'), approvedAnn({ status: 'rejected', approvedAt: null, approvedBy: null })), '409 REJECTED_NOT_PUBLISHABLE');
    // even if stale approval fields were somehow present
    assert.equal(code(user('led_operator'), approvedAnn({ status: 'rejected' })), '409 REJECTED_NOT_PUBLISHABLE');
  });

  it('operator cannot publish drafts, pending or unapproved content', () => {
    for (const status of ['draft', 'pending']) assert.equal(code(user('led_operator'), approvedAnn({ status })), '409 NOT_APPROVED', status);
    assert.equal(code(user('led_operator'), approvedAnn({ approvedAt: null })), '409 NOT_APPROVED');
  });

  it('operator cannot publish expired content', () => {
    assert.equal(code(user('led_operator'), approvedAnn({ endAt: new Date(Date.now() - 1000) })), '409 EXPIRED');
    assert.equal(code(user('led_operator'), approvedAnn({ status: 'expired' })), '409 NOT_APPROVED');
  });

  it('only LED operators (and Super Admin) may publish at all', () => {
    for (const role of ['principal', 'staff', 'viewer']) assert.equal(code(user(role), approvedAnn()), '403 FORBIDDEN', role);
    assert.equal(code(user('super_admin'), approvedAnn()), 'allowed');
  });
});
```

---

## Frontend — PWA, shared code

### `frontend/package.json`

**Purpose:** UPDATED. Version 0.10.0; Telugu font; mobile tests; e2e script.

```json
{
  "name": "smart-campus-led-frontend",
  "version": "0.10.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "test": "node --test src/ai/speech.test.js src/ai/editorModel.test.js src/erp/erpMeta.test.js src/led/ledMeta.test.js src/mobile/mobile.test.js",
    "e2e:phase10": "node e2e/phase10.e2e.mjs"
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
    "@vitejs/plugin-react": "^4.5.0",
    "tailwindcss": "^4.1.8",
    "vite": "^6.3.5",
    "vite-plugin-pwa": "^1.0.0"
  }
}
```

### `frontend/vite.config.js`

**Purpose:** UPDATED. Manifest (start /m, shortcuts), push handler import, no API caching.

```javascript
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        // Phase 10: installable mobile app (Android: Chrome menu → "Install app" / "Add to Home screen")
        id: '/', // same identity as the Phase 1–9 install, so existing installs update in place
        name: 'CampusConnect AI',
        short_name: 'CampusConnect',
        description: 'Campus announcements, exam and placement updates, and emergency alerts.',
        lang: 'en',
        categories: ['education', 'productivity'],
        theme_color: '#0B1F4B',
        background_color: '#0B1F4B',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/m',
        scope: '/',
        shortcuts: [
          { name: 'Announcements', short_name: 'Feed', url: '/m/feed', icons: [{ src: 'pwa-192.png', sizes: '192x192' }] },
          { name: 'Notifications', short_name: 'Alerts', url: '/m/notifications', icons: [{ src: 'pwa-192.png', sizes: '192x192' }] },
        ],
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Never cache API responses in the service worker: screen status, emergency alerts and
        // announcements must always be live. Offline copies of announcements the user already
        // opened are kept by the app itself (src/mobile/offlineStore.js) with a visible "saved at"
        // time, and emergency alerts are never stored.
        navigateFallbackDenylist: [/^\/api\//, /^\/socket\.io\//],
        runtimeCaching: [],
        // Phase 10: push notification handlers
        importScripts: ['push-sw.js'],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:5000', changeOrigin: true },
      '/socket.io': { target: 'http://localhost:5000', ws: true },
    },
  },
});
```

### `frontend/public/push-sw.js`

**Purpose:** NEW. Service-worker push, click and subscription-change handlers.

```javascript
/* Phase 10 — push notification handlers, imported into the generated service worker
 * (vite.config.js → workbox.importScripts). Plain script: service workers cannot use the app bundle.
 *
 * The push payload never contains confidential data (see backend services/pushPolicy.js).
 * An emergency push that arrives after its expiry is NOT shown as an emergency: the user is only
 * told to open the app, which checks live status with the server.
 */
/* eslint-env serviceworker */

self.addEventListener('push', (event) => {
  let p = {};
  try {
    p = event.data ? event.data.json() : {};
  } catch (e) {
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

### `frontend/src/main.jsx`

**Purpose:** UPDATED. Telugu font (Telugu subset only).

```jsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './auth/AuthProvider.jsx';
import { ToastProvider } from './components/ui/ToastProvider.jsx';
import { RealtimeProvider } from './realtime/RealtimeProvider.jsx';
// Phase 10: Telugu font (OFL-1.1). Only the Telugu subset; downloaded only when Telugu text is shown.
import '@fontsource/noto-sans-telugu/telugu-400.css';
import '@fontsource/noto-sans-telugu/telugu-700.css';
import './index.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <RealtimeProvider>
            <App />
          </RealtimeProvider>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
```

### `frontend/src/index.css`

**Purpose:** UPDATED. Dark variant, Telugu font fallback, mobile helpers.

```
@import "tailwindcss";

/* Phase 10: dark mode is opt-in per screen tree (the mobile app sets .dark on <html>). */
@custom-variant dark (&:where(.dark, .dark *));

@theme {
  --font-sans: "Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans Telugu", sans-serif;
  --font-led: "Courier New", ui-monospace, monospace;

  --color-navy-50: #eef2fa;
  --color-navy-100: #d6def0;
  --color-navy-200: #9fb3d9;
  --color-navy-500: #2a4a8f;
  --color-navy-600: #1d3a78;
  --color-navy-700: #142d63;
  --color-navy-800: #0f2556;
  --color-navy-900: #0b1f4b;
  --color-surface: #f3f5f9;
}

html,
body,
#root {
  height: 100%;
}

body {
  @apply bg-surface text-slate-800 antialiased;
}

/* Bottom nav must clear the Android gesture bar */
.pb-safe {
  padding-bottom: env(safe-area-inset-bottom);
}

/* ---------- LED simulator ---------- */
@keyframes led-marquee-left {
  from { transform: translateX(0); }
  to { transform: translateX(-100%); }
}
@keyframes led-marquee-right {
  from { transform: translateX(-100%); }
  to { transform: translateX(0); }
}
@keyframes led-progress {
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
}
@keyframes led-fade {
  0%, 100% { opacity: 0.15; }
  50% { opacity: 1; }
}
@keyframes led-blink {
  0%, 49% { opacity: 1; }
  50%, 100% { opacity: 0; }
}

.led-marquee {
  display: inline-block;
  white-space: nowrap;
  padding-left: 100%;
  will-change: transform;
}

/* Dot-matrix overlay that makes the preview look like an LED panel */
.led-dots::after {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image: radial-gradient(circle, transparent 55%, rgba(0, 0, 0, 0.55) 60%);
  background-size: 4px 4px;
}

/* Content transitions (Phase 5 display engine) */
@keyframes led-tr-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes led-tr-slide-left { from { transform: translateX(100%); } to { transform: translateX(0); } }
@keyframes led-tr-slide-up { from { transform: translateY(100%); } to { transform: translateY(0); } }
@keyframes led-tr-zoom { from { transform: scale(0.6); opacity: 0; } to { transform: scale(1); opacity: 1; } }
.led-tr-fade { animation: led-tr-fade 0.6s ease-out both; }
.led-tr-slide-left { animation: led-tr-slide-left 0.6s ease-out both; }
.led-tr-slide-up { animation: led-tr-slide-up 0.6s ease-out both; }
.led-tr-zoom { animation: led-tr-zoom 0.5s ease-out both; }

/* Full-screen display pages: no scrollbars, hidden cursor when idle */
.display-root { cursor: none; overflow: hidden; }
.display-root:hover { cursor: default; }

@media (prefers-reduced-motion: reduce) {
  .led-tr-fade, .led-tr-slide-left, .led-tr-slide-up, .led-tr-zoom { animation: none; }
  .led-marquee {
    animation-duration: 60s !important;
  }
}

/* ---------- Phase 10: mobile app ---------- */
/* Telugu: Android ships Noto Sans Telugu; these fallbacks keep the script readable elsewhere. */
.font-mobile {
  font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans Telugu", sans-serif;
}
.pt-safe {
  padding-top: env(safe-area-inset-top);
}
.no-scrollbar::-webkit-scrollbar {
  display: none;
}
.no-scrollbar {
  scrollbar-width: none;
}
@keyframes cc-splash {
  0% { opacity: 0; transform: scale(0.92); }
  100% { opacity: 1; transform: scale(1); }
}
.cc-splash {
  animation: cc-splash 0.5s ease-out both;
}
@media (prefers-reduced-motion: reduce) {
  .cc-splash { animation: none; }
}
```

### `frontend/src/App.jsx`

**Purpose:** UPDATED. /m routes; roles without a dashboard go to /m.

```jsx
import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { PERM } from './auth/permissions.js';
import { useAuth } from './auth/useAuth.js';
import ProtectedRoute from './components/auth/ProtectedRoute.jsx';
import AppLayout from './components/layout/AppLayout.jsx';
import { LoadingState } from './components/ui/States.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

const ProfilePage = lazy(() => import('./pages/ProfilePage.jsx'));
const ScreenDetailsPage = lazy(() => import('./pages/ScreenDetailsPage.jsx'));
const ScreensPage = lazy(() => import('./pages/ScreensPage.jsx'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage.jsx'));
const UsersPage = lazy(() => import('./pages/UsersPage.jsx'));
const AnnouncementReviewPage = lazy(() => import('./pages/approvals/AnnouncementReviewPage.jsx'));
const ApprovalDashboardPage = lazy(() => import('./pages/approvals/ApprovalDashboardPage.jsx'));
const ApprovalHistoryPage = lazy(() => import('./pages/approvals/ApprovalHistoryPage.jsx'));
const PendingApprovalsPage = lazy(() => import('./pages/approvals/PendingApprovalsPage.jsx'));
const AnnouncementDetailsPage = lazy(() => import('./pages/announcements/AnnouncementDetailsPage.jsx'));
const AiAnnouncementEditorPage = lazy(() => import('./pages/announcements/AiAnnouncementEditorPage.jsx'));
const LedOperationsPage = lazy(() => import('./pages/led/LedOperationsPage.jsx'));
const ScreenHardwarePage = lazy(() => import('./pages/screens/ScreenHardwarePage.jsx'));
const ErpDashboardPage = lazy(() => import('./pages/erp/ErpDashboardPage.jsx'));
const ErpConnectionFormPage = lazy(() => import('./pages/erp/ErpConnectionFormPage.jsx'));
const ErpRecordsPage = lazy(() => import('./pages/erp/ErpRecordsPage.jsx'));
const ErpRecordDetailPage = lazy(() => import('./pages/erp/ErpRecordDetailPage.jsx'));
const ErpSyncHistoryPage = lazy(() => import('./pages/erp/ErpSyncHistoryPage.jsx'));
const AnnouncementFormPage = lazy(() => import('./pages/announcements/AnnouncementFormPage.jsx'));
const AnnouncementHistoryPage = lazy(() => import('./pages/announcements/AnnouncementHistoryPage.jsx'));
const AnnouncementsPage = lazy(() => import('./pages/announcements/AnnouncementsPage.jsx'));
const LiveDisplayPage = lazy(() => import('./pages/display/LiveDisplayPage.jsx'));
const DisplayHistoryPage = lazy(() => import('./pages/screens/DisplayHistoryPage.jsx'));
const PreviewStudioPage = lazy(() => import('./pages/screens/PreviewStudioPage.jsx'));
const ScreenControlPage = lazy(() => import('./pages/screens/ScreenControlPage.jsx'));
const ScreenFormPage = lazy(() => import('./pages/screens/ScreenFormPage.jsx'));
const ScreenMonitoringPage = lazy(() => import('./pages/screens/ScreenMonitoringPage.jsx'));
const SimulatorIndexPage = lazy(() => import('./pages/simulator/SimulatorIndexPage.jsx'));
const AlertHistoryPage = lazy(() => import('./pages/emergency/AlertHistoryPage.jsx'));
const EmergencyApprovalPage = lazy(() => import('./pages/emergency/EmergencyApprovalPage.jsx'));
const EmergencyDashboardPage = lazy(() => import('./pages/emergency/EmergencyDashboardPage.jsx'));
const EmergencyFormPage = lazy(() => import('./pages/emergency/EmergencyFormPage.jsx'));
const ScheduleCalendarPage = lazy(() => import('./pages/schedules/ScheduleCalendarPage.jsx'));
const ScheduleDetailsPage = lazy(() => import('./pages/schedules/ScheduleDetailsPage.jsx'));
const ScheduleFormPage = lazy(() => import('./pages/schedules/ScheduleFormPage.jsx'));
// Phase 10: installable mobile app under /m (loaded on demand, separate from the web screens)
const MobileApp = lazy(() => import('./pages/mobile/MobileShell.jsx').then((m) => ({ default: m.MobileApp })));
const MobileGuard = lazy(() => import('./pages/mobile/MobileShell.jsx').then((m) => ({ default: m.MobileGuard })));
const MobileLoginPage = lazy(() => import('./pages/mobile/MobileLoginPage.jsx'));
const MobileLanguagePage = lazy(() => import('./pages/mobile/MobileLanguagePage.jsx'));
const MobileHomePage = lazy(() => import('./pages/mobile/MobileHomePage.jsx'));
const MobileFeedPage = lazy(() => import('./pages/mobile/MobileFeedPage.jsx'));
const MobileAnnouncementPage = lazy(() => import('./pages/mobile/MobileAnnouncementPage.jsx'));
const MobileNotificationsPage = lazy(() => import('./pages/mobile/MobileNotificationsPage.jsx'));
const MobileNotificationOpen = lazy(() => import('./pages/mobile/MobileNotificationsPage.jsx').then((m) => ({ default: m.MobileNotificationOpen })));
const MobileSettingsPage = lazy(() => import('./pages/mobile/MobileSettingsPage.jsx'));
const MobileManagePage = lazy(() => import('./pages/mobile/MobileManagePage.jsx'));
const MobileApprovalsPage = lazy(() => import('./pages/mobile/MobileApprovalsPage.jsx'));
const MobileLedPage = lazy(() => import('./pages/mobile/MobileLedPage.jsx'));

/** Roles without a dashboard (students, viewers) use the mobile app (Phase 10). */
function Home() {
  const { can } = useAuth();
  return can(PERM.DASHBOARD_READ) ? <DashboardPage /> : <Navigate to="/m" replace />;
}

// Pages load on demand (smaller first download on phones); login and dashboard load at once.
export default function App() {
  return (
    <Suspense fallback={<LoadingState label="Loading page…" />}>
    <Routes>
      {/* Public */}
      <Route path="/login" element={<LoginPage />} />
      {/* Full-screen SIMULATED display pages: run on a TV/monitor without a user session.
          /display/main-gate, /display/cse, /display/auditorium …  (old /simulator/:id links still work) */}
      <Route path="/display/:slug" element={<LiveDisplayPage />} />
      <Route path="/simulator/:screenId" element={<LiveDisplayPage />} />

      {/* Phase 10: mobile app (PWA start URL). Role screens are guarded again by the API. */}
      <Route path="/m" element={<MobileApp />}>
        <Route path="login" element={<MobileLoginPage />} />
        <Route element={<MobileGuard />}>
          <Route index element={<MobileHomePage />} />
          <Route path="language" element={<MobileLanguagePage />} />
          <Route path="feed" element={<MobileFeedPage />} />
          <Route path="saved" element={<MobileFeedPage saved />} />
          <Route path="announcements/:id" element={<MobileAnnouncementPage />} />
          <Route path="notifications" element={<MobileNotificationsPage />} />
          <Route path="n/:id" element={<MobileNotificationOpen />} />
          <Route path="settings" element={<MobileSettingsPage />} />
          <Route element={<ProtectedRoute anyOf={[PERM.ANN_CREATE]} />}>
            <Route path="manage" element={<MobileManagePage />} />
          </Route>
          <Route element={<ProtectedRoute permission={PERM.ANN_APPROVE} />}>
            <Route path="approvals" element={<MobileApprovalsPage />} />
          </Route>
          <Route element={<ProtectedRoute anyOf={[PERM.SCREENS_MONITOR, PERM.ANN_PUBLISH]} />}>
            <Route path="led" element={<MobileLedPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/m" replace />} />
        </Route>
      </Route>

      {/* Signed-in area */}
      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Home />} />
        <Route element={<ProtectedRoute permission={PERM.SCREENS_READ} />}>
          <Route path="screens" element={<ScreensPage />} />
          <Route path="screens/:id" element={<ScreenDetailsPage />} />
        </Route>
        <Route element={<ProtectedRoute permission={PERM.SCREENS_MANAGE} />}>
          <Route path="screens/new" element={<ScreenFormPage />} />
          <Route path="screens/:id/edit" element={<ScreenFormPage />} />
        </Route>
        <Route element={<ProtectedRoute permission={PERM.SCREENS_MONITOR} />}>
          <Route path="screens/monitoring" element={<ScreenMonitoringPage />} />
          <Route path="screens/history" element={<DisplayHistoryPage />} />
        </Route>
        <Route element={<ProtectedRoute permission={PERM.ANN_PUBLISH} />}>
          <Route path="screens/control" element={<ScreenControlPage />} />
        </Route>
        <Route element={<ProtectedRoute anyOf={[PERM.ANN_CREATE, PERM.EMERGENCY_CREATE]} />}>
          <Route path="studio" element={<PreviewStudioPage />} />
        </Route>
        {/* Phase 6: scheduling and emergency alerts */}
        <Route element={<ProtectedRoute permission={PERM.SCHEDULES_READ} />}>
          <Route path="schedules" element={<ScheduleCalendarPage />} />
          <Route path="schedules/:id" element={<ScheduleDetailsPage />} />
        </Route>
        <Route element={<ProtectedRoute permission={PERM.SCHEDULES_MANAGE} />}>
          <Route path="schedules/new" element={<ScheduleFormPage />} />
          <Route path="schedules/:id/edit" element={<ScheduleFormPage />} />
        </Route>
        <Route element={<ProtectedRoute anyOf={[PERM.EMERGENCY_READ, PERM.EMERGENCY_CREATE]} />}>
          <Route path="emergency" element={<EmergencyDashboardPage />} />
          <Route path="emergency/history" element={<AlertHistoryPage />} />
          <Route path="emergency/:id" element={<EmergencyApprovalPage />} />
        </Route>
        <Route element={<ProtectedRoute permission={PERM.EMERGENCY_CREATE} />}>
          <Route path="emergency/new" element={<EmergencyFormPage />} />
        </Route>
        <Route element={<ProtectedRoute permission={PERM.SIMULATOR_VIEW} />}>
          <Route path="simulator" element={<SimulatorIndexPage />} />
        </Route>
        <Route element={<ProtectedRoute permission={PERM.USERS_READ} />}>
          <Route path="users" element={<UsersPage />} />
        </Route>
        <Route element={<ProtectedRoute permission={PERM.ANN_READ_PUBLISHED} />}>
          <Route path="announcements" element={<AnnouncementsPage />} />
          <Route path="announcements/history" element={<AnnouncementHistoryPage />} />
          <Route path="announcements/:id" element={<AnnouncementDetailsPage />} />
        </Route>
        <Route element={<ProtectedRoute anyOf={[PERM.ANN_CREATE, PERM.EMERGENCY_CREATE]} />}>
          <Route path="announcements/new" element={<AnnouncementFormPage />} />
          <Route path="announcements/:id/edit" element={<AnnouncementFormPage />} />
        </Route>
        {/* Phase 7 — AI assistant (Staff / Super Admin); must come before announcements/:id */}
        <Route element={<ProtectedRoute permission={[PERM.AI_USE, PERM.ANN_CREATE]} />}>
          <Route path="announcements/ai" element={<AiAnnouncementEditorPage />} />
        </Route>
        {/* Phase 9 — LED operations and hardware discovery */}
        <Route element={<ProtectedRoute anyOf={[PERM.SCREENS_MONITOR, PERM.ANN_PUBLISH]} />}>
          <Route path="led" element={<LedOperationsPage />} />
          <Route path="screens/:id/hardware" element={<ScreenHardwarePage />} />
        </Route>
        {/* Phase 8 — ERP integration (read: Super Admin, Principal; settings: Super Admin) */}
        <Route element={<ProtectedRoute permission={PERM.ERP_READ} />}>
          <Route path="erp" element={<ErpDashboardPage />} />
          <Route path="erp/records" element={<ErpRecordsPage />} />
          <Route path="erp/records/:id" element={<ErpRecordDetailPage />} />
          <Route path="erp/history" element={<ErpSyncHistoryPage />} />
        </Route>
        <Route element={<ProtectedRoute permission={PERM.ERP_MANAGE} />}>
          <Route path="erp/connections/new" element={<ErpConnectionFormPage />} />
          <Route path="erp/connections/:id/edit" element={<ErpConnectionFormPage />} />
        </Route>
        <Route element={<ProtectedRoute permission={PERM.ANN_APPROVE} />}>
          <Route path="approvals" element={<ApprovalDashboardPage />} />
          <Route path="approvals/pending" element={<PendingApprovalsPage />} />
          <Route path="approvals/history" element={<ApprovalHistoryPage />} />
          <Route path="approvals/:id" element={<AnnouncementReviewPage />} />
        </Route>
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
    </Suspense>
  );
}
```

### `frontend/src/api/endpoints.js`

**Purpose:** UPDATED. mobileApi; notification preferences, devices, push.

```javascript
import { del, get, post, put } from './client.js';

// Keep these paths in sync with backend/src/routes/*.js
export const healthApi = {
  get: (config) => get('/health', config),
};

export const authApi = {
  login: (email, password) => post('/auth/login', { email, password }),
  logout: () => post('/auth/logout'),
  logoutAll: () => post('/auth/logout-all'),
  profile: (config) => get('/auth/profile', config),
  updateProfile: (body) => put('/auth/profile', body),
  changePassword: (currentPassword, newPassword) => put('/auth/password', { currentPassword, newPassword }),
};

export const usersApi = {
  list: (params = {}, config = {}) => get('/users', { ...config, params }),
  get: (id, config) => get(`/users/${id}`, config),
  create: (body) => post('/users', body),
  update: (id, body) => put(`/users/${id}`, body),
  resetPassword: (id, newPassword) => post(`/users/${id}/reset-password`, { newPassword }),
  remove: (id) => del(`/users/${id}`),
};

export const announcementsApi = {
  list: (params = {}, config = {}) => get('/announcements', { ...config, params }),
  stats: (config) => get('/announcements/stats', config),
  activity: (params = {}, config = {}) => get('/announcements/history', { ...config, params }),
  get: (id, config) => get(`/announcements/${id}`, config),
  history: (id, config) => get(`/announcements/${id}/history`, config),
  create: (body) => post('/announcements', body),
  update: (id, body) => put(`/announcements/${id}`, body),
  remove: (id) => del(`/announcements/${id}`),
  submit: (id) => post(`/announcements/${id}/submit`),
};

export const approvalsApi = {
  summary: (config) => get('/approvals/summary', config),
  pending: (params = {}, config = {}) => get('/approvals/pending', { ...config, params }),
  history: (params = {}, config = {}) => get('/approvals/history', { ...config, params }),
  review: (id, config) => get(`/approvals/${id}`, config),
  approve: (id, comment = '') => post(`/approvals/${id}/approve`, comment ? { comment } : {}),
  reject: (id, reason) => post(`/approvals/${id}/reject`, { reason }),
};

export const notificationsApi = {
  list: (params = {}, config = {}) => get('/notifications', { ...config, params }),
  unreadCount: (config) => get('/notifications/unread-count', config),
  markRead: (id) => post(`/notifications/${id}/read`),
  markAllRead: () => post('/notifications/read-all'),
  // Phase 10: push notifications and preferences
  pushConfig: (config) => get('/notifications/push-config', config),
  preferences: (config) => get('/notifications/preferences', config),
  updatePreferences: (body) => put('/notifications/preferences', body),
  devices: (endpoint, config = {}) => get('/notifications/devices', { ...config, params: endpoint ? { endpoint } : {} }),
  registerDevice: (body) => post('/notifications/register-device', body),
  unregisterDevice: (body) => del('/notifications/unregister-device', { data: body }),
  testPush: () => post('/notifications/test-push', {}, { timeout: 30000 }),
};

/** Phase 10: mobile app (small responses; same visibility rules as the web app). */
export const mobileApi = {
  dashboard: (config) => get('/mobile/dashboard', config),
  feed: (params = {}, config = {}) => get('/mobile/announcements', { ...config, params }),
  announcement: (id, config) => get(`/mobile/announcements/${id}`, config),
  setState: (id, body) => put(`/mobile/announcements/${id}/state`, body),
  syncStates: (changes) => post('/mobile/announcements/state-sync', { changes }),
};

export const dashboardApi = {
  summary: (config) => get('/dashboard/summary', config),
};

export const screensApi = {
  list: (params = {}, config = {}) => get('/screens', { ...config, params }),
  get: (id, config) => get(`/screens/${id}`, config),
  status: (id, config) => get(`/screens/${id}/status`, config),
  history: (id, params = {}, config = {}) => get(`/screens/${id}/history`, { ...config, params }),
  monitoring: (config) => get('/screens/monitoring/summary', config),
  create: (body) => post('/screens', body),
  update: (id, body) => put(`/screens/${id}`, body),
  issueDisplayKey: (id) => post(`/screens/${id}/display-key`),
  removeDisplayKey: (id) => del(`/screens/${id}/display-key`),
  // Phase 9: hardware discovery profile (no secrets)
  hardware: (id, config) => get(`/screens/${id}/hardware`, config),
  updateHardware: (id, body) => put(`/screens/${id}/hardware`, body),
};

// Phase 5: publishing to screens and the public display feed
export const displayApi = {
  feed: (ident, key, config = {}) => get(`/display/screens/${encodeURIComponent(ident)}`, { ...config, params: key ? { key } : {} }),
  branding: (config) => get('/display/branding', config),
  updateBranding: (body) => put('/display/branding', body),
  publish: (announcementId, screenIds) => post('/display/publish', { announcementId, screenIds }),
  deliveries: (params = {}, config = {}) => get('/display/deliveries', { ...config, params }),
  retry: (deliveryId) => post(`/display/deliveries/${deliveryId}/retry`),
  removeContent: (contentId) => del(`/display/content/${contentId}`),
};

export const gatewaysApi = {
  list: (config) => get('/gateways', config),
  register: (body) => post('/gateways', body),
  update: (id, body) => put(`/gateways/${id}`, body),
  rotateKey: (id) => post(`/gateways/${id}/rotate-key`),
  // Phase 9
  status: (id, config) => get(`/gateways/${id}/status`, config),
  test: (id, screenIds) => post(`/gateways/${id}/test-connection`, screenIds ? { screenIds } : {}, { timeout: 30000 }),
};

export const referenceApi = {
  campuses: (config) => get('/campuses', config),
  departments: (config) => get('/departments', config),
};

/** Media is uploaded as the raw request body; the server checks the real type from the bytes. */
export const mediaApi = {
  upload: (file, { purpose = 'announcement', onProgress } = {}) =>
    post(`/media?purpose=${purpose}`, file, {
      headers: { 'Content-Type': file.type || 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) },
      timeout: 5 * 60 * 1000,
      transformRequest: [(data) => data], // send the File as-is (no JSON encoding)
      onUploadProgress: onProgress ? (e) => e.total && onProgress(Math.round((e.loaded / e.total) * 100)) : undefined,
    }),
  list: (params = {}, config = {}) => get('/media', { ...config, params }),
  get: (id, config) => get(`/media/${id}`, config),
};

export const simulatorApi = {
  content: (screenId, config) => get(`/simulator/screens/${screenId}/content`, config),
};

// Phase 6: automatic scheduling
export const schedulesApi = {
  list: (params = {}, config = {}) => get('/schedules', { ...config, params }),
  dashboard: (config) => get('/schedules/dashboard', config),
  calendar: (params, config = {}) => get('/schedules/calendar', { ...config, params }),
  preview: (body, config = {}) => post('/schedules/preview', body, config),
  get: (id, config) => get(`/schedules/${id}`, config),
  create: (body) => post('/schedules', body),
  update: (id, body) => put(`/schedules/${id}`, body),
  cancel: (id, reason) => del(`/schedules/${id}`, { data: { reason } }),
};

// Phase 6: emergency alerts
export const emergencyApi = {
  list: (params = {}, config = {}) => get('/emergency', { ...config, params }),
  dashboard: (config) => get('/emergency/dashboard', config),
  get: (id, config) => get(`/emergency/${id}`, config),
  create: (body) => post('/emergency', body),
  approve: (id, body = {}) => post(`/emergency/${id}/approve`, body),
  reject: (id, reason) => post(`/emergency/${id}/reject`, { reason }),
  publish: (id) => post(`/emergency/${id}/publish`),
  cancel: (id, reason) => post(`/emergency/${id}/cancel`, { reason }),
};

/**
 * Phase 7 — AI announcement assistant. Every call only RETURNS text for the user to review;
 * nothing here saves, submits, approves or publishes. Keys stay on the server.
 */
const AI_TIMEOUT = { timeout: 60000 };
export const aiApi = {
  status: (config) => get('/ai/status', config),
  generate: (body) => post('/ai/generate-announcement', body, AI_TIMEOUT),
  translate: (body) => post('/ai/translate', body, AI_TIMEOUT),
  improve: (body) => post('/ai/improve-announcement', body, AI_TIMEOUT),
  summarize: (body) => post('/ai/summarize', body, AI_TIMEOUT),
  validate: (body) => post('/ai/validate-announcement', body, AI_TIMEOUT),
  /** Raw audio body; the server checks the real format from the bytes. */
  transcribe: (blob, language) =>
    post('/ai/transcribe', blob, {
      ...AI_TIMEOUT,
      headers: { 'Content-Type': blob.type || 'application/octet-stream', 'X-Speech-Language': language },
      transformRequest: [(data) => data],
    }),
};

/**
 * Phase 8 — ERP integration. Imports ERP data and makes announcement DRAFTS only; nothing here
 * submits, approves or publishes. Secrets are write-only (never returned by the server).
 */
const ERP_TIMEOUT = { timeout: 120000 };
export const erpApi = {
  dashboard: (config) => get('/erp/dashboard', config),
  connections: (config) => get('/erp/connections', config),
  connection: (id, config) => get(`/erp/connections/${id}`, config),
  createConnection: (body) => post('/erp/connections', body),
  updateConnection: (id, body) => put(`/erp/connections/${id}`, body),
  archiveConnection: (id) => del(`/erp/connections/${id}`),
  test: (body) => post('/erp/test-connection', body, ERP_TIMEOUT),
  sync: (connectionId, types) => post('/erp/sync', { connectionId, ...(types ? { types } : {}) }, ERP_TIMEOUT),
  history: (params = {}, config = {}) => get('/erp/sync-history', { ...config, params }),
  run: (id, config) => get(`/erp/sync-history/${id}`, config),
  records: (params = {}, config = {}) => get('/erp/imported-records', { ...config, params }),
  record: (id, config) => get(`/erp/records/${id}`, config),
  createDraft: (id, body = {}) => post(`/erp/records/${id}/create-announcement`, body, { timeout: 60000 }),
  ignore: (id, ignored) => post(`/erp/records/${id}/ignore`, { ignored }),
};

/** Phase 9 — LED jobs (one delivery of an APPROVED announcement to one screen). */
export const ledApi = {
  summary: (config) => get('/led/summary', config),
  jobs: (params = {}, config = {}) => get('/led/jobs', { ...config, params }),
  job: (id, config) => get(`/led/jobs/${id}`, config),
  create: (announcementId, screenIds, requestId) => post('/led/jobs', { announcementId, screenIds, ...(requestId ? { requestId } : {}) }, { timeout: 30000 }),
  retry: (id) => post(`/led/jobs/${id}/retry`, {}, { timeout: 30000 }),
};
```

### `frontend/src/auth/AuthProvider.jsx`

**Purpose:** UPDATED. Offline start from a non-secret profile; sign-out removes the device and offline data.

```jsx
import { useCallback, useEffect, useMemo, useState } from 'react';
import { refreshSession } from '../api/client.js';
import { authApi } from '../api/endpoints.js';
import { AuthContext } from './AuthContext.js';
import { SESSION_EXPIRED_EVENT, tokenStore } from './tokenStore.js';

const EXPIRY_MESSAGES = {
  ACCOUNT_DISABLED: 'Your account has been disabled. Please contact the administrator.',
  SESSION_REVOKED: 'You were signed out because your account details changed. Please sign in again.',
  REFRESH_TOKEN_REUSED: 'You were signed out for security reasons. Please sign in again.',
};

/**
 * Phase 10: a copy of the signed-in PROFILE (name, role, permissions — never a token) so the
 * installed app can open offline and show the announcements saved on this phone. It grants no
 * access: every API call still needs a session, which is renewed when the phone is back online.
 * Removed on sign-out and whenever the session ends.
 */
const OFFLINE_PROFILE = 'cc.session.profile';
const offlineProfile = {
  save(user) {
    try {
      const { _id, name, email, role, roleLabel, department, permissions, preferredLanguage, mustChangePassword } = user || {};
      window.localStorage.setItem(OFFLINE_PROFILE, JSON.stringify({ _id, name, email, role, roleLabel, department, permissions, preferredLanguage, mustChangePassword }));
    } catch {
      // storage unavailable: offline start is simply not possible
    }
  },
  load() {
    try {
      return JSON.parse(window.localStorage.getItem(OFFLINE_PROFILE) || 'null');
    } catch {
      return null;
    }
  },
  clear() {
    try {
      window.localStorage.removeItem(OFFLINE_PROFILE);
    } catch {
      // ignore
    }
  },
};
const isNetworkError = (err) => err?.code === 'NETWORK_ERROR' || err?.code === 'TIMEOUT';

export function AuthProvider({ children }) {
  const [status, setStatus] = useState('loading');
  const [user, setUser] = useState(null);
  const [sessionMessage, setSessionMessage] = useState('');
  // Phase 10: true while the app runs from the offline profile (no live session yet).
  const [offlineSession, setOfflineSession] = useState(false);

  const applySession = useCallback((session) => {
    tokenStore.set(session.accessToken);
    setUser(session.user);
    setStatus('authenticated');
    setSessionMessage('');
    setOfflineSession(false);
    offlineProfile.save(session.user);
  }, []);

  const clearSession = useCallback((message = '') => {
    tokenStore.clear();
    setUser(null);
    setStatus('anonymous');
    setSessionMessage(message);
    setOfflineSession(false);
    offlineProfile.clear();
  }, []);

  // On first load, try to resume the session from the httpOnly refresh cookie.
  // Offline (network error) with a saved profile: open in offline mode instead of signing out.
  useEffect(() => {
    let cancelled = false;
    refreshSession()
      .then((session) => !cancelled && applySession(session))
      .catch((err) => {
        if (cancelled) return;
        const saved = isNetworkError(err) ? offlineProfile.load() : null;
        if (saved?._id) {
          setUser(saved);
          setStatus('authenticated');
          setOfflineSession(true);
        } else clearSession();
      });
    return () => {
      cancelled = true;
    };
  }, [applySession, clearSession]);

  // Back online after an offline start: renew the real session (or sign out if it has ended).
  useEffect(() => {
    if (!offlineSession) return undefined;
    const renew = () =>
      refreshSession()
        .then(applySession)
        .catch((err) => {
          if (!isNetworkError(err)) clearSession('Your session has expired. Please sign in again.');
        });
    window.addEventListener('online', renew);
    if (navigator.onLine) renew();
    // Phones on Wi-Fi without internet never fire "online": keep trying quietly.
    const timer = setInterval(renew, 30_000);
    return () => {
      window.removeEventListener('online', renew);
      clearInterval(timer);
    };
  }, [offlineSession, applySession, clearSession]);

  // The API client fires this when a session can no longer be renewed.
  useEffect(() => {
    const onExpired = (e) => {
      clearSession(EXPIRY_MESSAGES[e.detail?.reason] || 'Your session has expired. Please sign in again.');
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [clearSession]);

  const login = useCallback(
    async (email, password) => {
      const { data } = await authApi.login(email, password); // throws normalised error
      applySession(data);
      return data.user;
    },
    [applySession],
  );

  /** Phase 10: stop pushes to this phone and delete this user's offline copies before signing out. */
  const forgetDevice = useCallback(async () => {
    try {
      const [{ unregisterOnLogout }, { browserStorage, createOfflineStore }] = await Promise.all([
        import('../mobile/pushClient.js'),
        import('../mobile/offlineStore.js'),
      ]);
      await unregisterOnLogout();
      if (user?._id) createOfflineStore(browserStorage()).clearUser(user._id);
    } catch {
      // never block signing out
    }
  }, [user]);

  const logout = useCallback(async () => {
    await forgetDevice();
    try {
      await authApi.logout();
    } catch {
      // Even if the server is unreachable, forget the session locally.
    }
    clearSession('You have been signed out.');
  }, [clearSession, forgetDevice]);

  const logoutAll = useCallback(async () => {
    await forgetDevice();
    await authApi.logoutAll();
    clearSession('You have been signed out on all devices.');
  }, [clearSession, forgetDevice]);

  const can = useCallback(
    (perm) => {
      if (!user?.permissions) return false;
      const list = Array.isArray(perm) ? perm : [perm];
      return list.every((p) => user.permissions.includes(p));
    },
    [user],
  );

  const value = useMemo(
    () => ({ status, user, sessionMessage, login, logout, logoutAll, setUser, applySession, can, offlineSession }),
    [status, user, sessionMessage, login, logout, logoutAll, applySession, can, offlineSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
```

### `frontend/src/auth/permissions.js`

**Purpose:** UPDATED. Student/HOD role options and permissions.

```javascript
/**
 * Permission names used by the UI to show or hide things.
 * They mirror backend/src/config/permissions.js. The list of permissions a user actually has
 * comes from the server (user.permissions), and the server re-checks every request —
 * hiding a button is a convenience, not security.
 */
export const PERM = Object.freeze({
  DASHBOARD_READ: 'dashboard:read',
  REPORTS_READ: 'reports:read',
  USERS_READ: 'users:read',
  USERS_MANAGE: 'users:manage',
  SETTINGS_MANAGE: 'settings:manage',
  SCREENS_READ: 'screens:read',
  SCREENS_MONITOR: 'screens:monitor',
  SCREENS_MANAGE: 'screens:manage',
  SIMULATOR_VIEW: 'simulator:view',
  SCREENS_TARGET_ANY: 'screens:target_any',
  ANN_READ_PUBLISHED: 'announcements:read_published',
  ANN_READ_OWN: 'announcements:read_own',
  ANN_CREATE: 'announcements:create',
  ANN_SUBMIT: 'announcements:submit',
  EMERGENCY_CREATE: 'emergency:create',
  ANN_APPROVE: 'announcements:approve',
  ANN_PUBLISH: 'announcements:publish',
  EMERGENCY_AUTHORIZE: 'emergency:authorize',
  ANN_READ_APPROVED: 'announcements:read_approved',
  // Phase 6
  SCHEDULES_READ: 'schedules:read',
  SCHEDULES_MANAGE: 'schedules:manage',
  EMERGENCY_READ: 'emergency:read',
  EMERGENCY_PUBLISH: 'emergency:publish',
  // Phase 7
  AI_USE: 'ai:use',
  // Phase 8
  ERP_READ: 'erp:read',
  ERP_MANAGE: 'erp:manage',
  // Phase 9
  HARDWARE_MANAGE: 'hardware:manage',
  // Phase 10
  ANN_READ_DEPARTMENT: 'announcements:read_department',
  DELIVERY_READ_DEPARTMENT: 'delivery:read_department',
});

export const ROLE_OPTIONS = [
  { value: 'super_admin', label: 'Super Admin' },
  { value: 'principal', label: 'Principal' },
  { value: 'staff', label: 'Faculty / Staff' },
  { value: 'led_operator', label: 'LED Operator' },
  { value: 'viewer', label: 'Viewer' },
  // Phase 10
  { value: 'student', label: 'Student' },
  { value: 'hod', label: 'Head of Department' },
];

export const roleLabel = (role) => ROLE_OPTIONS.find((r) => r.value === role)?.label || role;
```

### `frontend/src/realtime/RealtimeProvider.jsx`

**Purpose:** UPDATED. Waits for a renewed session after an offline start.

```jsx
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { refreshSession } from '../api/client.js';
import { notificationsApi } from '../api/endpoints.js';
import { notifySessionExpired, tokenStore } from '../auth/tokenStore.js';
import { useAuth } from '../auth/useAuth.js';
import { useToast } from '../components/ui/ToastContext.js';
import { RealtimeContext } from './RealtimeContext.js';
import { socketUrl } from './socketUrl.js';

const SESSION_DEAD = new Set(['SESSION_REVOKED', 'ACCOUNT_DISABLED', 'INVALID_TOKEN']);

export function RealtimeProvider({ children }) {
  const { status, offlineSession } = useAuth();
  const toast = useToast();
  const [connected, setConnected] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const socketRef = useRef(null);
  const listeners = useRef(new Map()); // event → Set<handler>

  const dispatch = useCallback((event, payload) => {
    for (const h of listeners.current.get(event) || []) {
      try {
        h(payload);
      } catch (err) {
        console.error('[realtime] handler failed', event, err);
      }
    }
  }, []);

  const subscribe = useCallback((event, handler) => {
    if (!listeners.current.has(event)) listeners.current.set(event, new Set());
    listeners.current.get(event).add(handler);
    return () => listeners.current.get(event)?.delete(handler);
  }, []);

  useEffect(() => {
    // Phase 10: an offline start has no session yet — connect once it has been renewed.
    if (status !== 'authenticated' || offlineSession) return undefined;

    // Initial unread count (REST); live updates come over the socket.
    notificationsApi.unreadCount().then(({ data }) => setUnreadCount(data.unread)).catch(() => {});

    const socket = io(socketUrl(), {
      path: '/socket.io',
      // A function, so every (re)connection sends the CURRENT access token.
      auth: (cb) => cb({ token: tokenStore.get() }),
      withCredentials: true,
      reconnectionDelayMax: 10000,
    });
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', async (err) => {
      setConnected(false);
      const code = err?.data?.code;
      if (code === 'TOKEN_EXPIRED') {
        try {
          await refreshSession();
          socket.connect();
        } catch {
          notifySessionExpired('TOKEN_EXPIRED');
        }
      } else if (SESSION_DEAD.has(code)) {
        notifySessionExpired(code);
      }
    });

    socket.on('notification:new', (n) => {
      setUnreadCount((c) => c + 1);
      if (n.type === 'announcement_rejected') toast.error(n.title + (n.message ? `: ${n.message}` : ''));
      else toast.success(n.title);
      dispatch('notification:new', n);
    });
    for (const event of [
      'announcement:submitted',
      'announcement:approved',
      'announcement:rejected',
      // Phase 5: screens, publishing and gateways (sent to monitors/operators/publishers)
      'announcement:published',
      'delivery:update',
      'screen:online',
      'screen:offline',
      'screen:status',
      'gateway:status',
      // Phase 6: scheduling and emergency alerts
      'schedule:created',
      'schedule:updated',
      'schedule:activated',
      'schedule:expired',
      'schedule:failed',
      'schedule:cancelled',
      'emergency:created',
      'emergency:approved',
      'emergency:rejected',
      'emergency:activated',
      'emergency:expired',
      'emergency:cancelled',
    ]) {
      socket.on(event, (payload) => dispatch(event, payload));
    }
    socket.on('emergency:published', (payload) => {
      if (payload.status === 'scheduled') toast.success(`Emergency alert scheduled: ${payload.title}`);
      dispatch('emergency:published', payload);
    });
    socket.on('emergency:alert', (payload) => {
      toast.error(`EMERGENCY: ${payload.title}${payload.text ? ` — ${payload.text}` : ''}`);
      dispatch('emergency:alert', payload);
    });

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
    };
  }, [status, offlineSession, dispatch, toast]);

  const value = useMemo(() => ({ connected, unreadCount, setUnreadCount, subscribe }), [connected, unreadCount, subscribe]);
  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}
```

### `frontend/src/components/layout/AppLayout.jsx`

**Purpose:** UPDATED. Mobile app link.

```jsx
import { Activity, Bell, Cpu, CalendarClock, ClipboardCheck, LayoutDashboard, LogOut, Megaphone, Monitor, MonitorPlay, Palette, Send, Siren, Smartphone, Sparkles, UserCircle2, Users, Workflow } from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { PERM, roleLabel } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';
import { useRealtime } from '../../realtime/RealtimeContext.js';

/**
 * Navigation is filtered by the permissions the SERVER reports for the user.
 * Hiding a link is only a convenience — every API call is authorised again on the backend.
 */
const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true, perm: PERM.DASHBOARD_READ, mobile: true },
  { to: '/announcements', label: 'Announcements', icon: Megaphone, perm: PERM.ANN_READ_PUBLISHED, mobile: true },
  { to: '/announcements/ai', label: 'AI Assistant', icon: Sparkles, perm: [PERM.AI_USE, PERM.ANN_CREATE] },
  { to: '/approvals', label: 'Approvals', icon: ClipboardCheck, perm: PERM.ANN_APPROVE, mobile: true },
  { to: '/emergency', label: 'Emergency', icon: Siren, anyOf: [PERM.EMERGENCY_READ, PERM.EMERGENCY_CREATE], mobile: true },
  { to: '/schedules', label: 'Schedules', icon: CalendarClock, perm: PERM.SCHEDULES_READ },
  { to: '/led', label: 'LED Operations', icon: Cpu, perm: PERM.SCREENS_MONITOR },
  { to: '/erp', label: 'ERP Integration', icon: Workflow, perm: PERM.ERP_READ },
  { to: '/screens', label: 'LED Screens', icon: Monitor, perm: PERM.SCREENS_READ, mobile: true, end: true },
  { to: '/screens/control', label: 'Publish to Screens', icon: Send, perm: PERM.ANN_PUBLISH },
  { to: '/screens/monitoring', label: 'Monitoring', icon: Activity, perm: PERM.SCREENS_MONITOR },
  { to: '/studio', label: 'Preview Studio', icon: Palette, anyOf: [PERM.ANN_CREATE, PERM.EMERGENCY_CREATE] },
  { to: '/simulator', label: 'LED Simulator', icon: MonitorPlay, perm: PERM.SIMULATOR_VIEW },
  { to: '/users', label: 'Users', icon: Users, perm: PERM.USERS_READ },
  { to: '/m', label: 'Mobile app', icon: Smartphone }, // Phase 10
  { to: '/profile', label: 'Profile', icon: UserCircle2, mobile: true },
];

function UnreadBadge({ count, className = '' }) {
  if (!count) return null;
  return (
    <span className={`inline-flex min-w-[1.1rem] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-4 text-white ${className}`}>
      {count > 99 ? '99+' : count}
    </span>
  );
}

function SideLink({ to, label, icon: Icon, end }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
          isActive ? 'bg-white/10 text-white' : 'text-navy-200 hover:bg-white/5 hover:text-white'
        }`
      }
    >
      <Icon className="h-4 w-4" aria-hidden />
      {label}
    </NavLink>
  );
}

export default function AppLayout() {
  const { user, can, logout } = useAuth();
  const { unreadCount } = useRealtime();
  const [signingOut, setSigningOut] = useState(false);
  const items = NAV.filter((i) => (!i.perm || can(i.perm)) && (!i.anyOf || i.anyOf.some((p) => can(p))));
  const mobileItems = items.filter((i) => i.mobile);

  const onLogout = async () => {
    setSigningOut(true);
    await logout();
  };

  return (
    <div className="flex min-h-full">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col bg-navy-900 px-4 py-6 md:flex">
        <div className="mb-8 px-2">
          <p className="text-lg font-bold text-white">Campus LED</p>
          <p className="text-xs text-navy-200">One Mobile. Every Campus Screen.</p>
        </div>
        <nav className="flex flex-col gap-1" aria-label="Main">
          {items.map((item) => (
            <SideLink key={item.to} {...item} />
          ))}
        </nav>

        <NavLink
          to="/notifications"
          className={({ isActive }) =>
            `mt-4 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
              isActive ? 'bg-white/10 text-white' : 'text-navy-200 hover:bg-white/5 hover:text-white'
            }`
          }
        >
          <Bell className="h-4 w-4" aria-hidden /> Notifications
          <UnreadBadge count={unreadCount} className="ml-auto" />
        </NavLink>

        <div className="mt-auto space-y-3 border-t border-white/10 pt-4">
          <div className="px-2">
            <p className="truncate text-sm font-medium text-white">{user.name}</p>
            <p className="truncate text-xs text-navy-200">{roleLabel(user.role)}</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            disabled={signingOut}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-navy-200 hover:bg-white/5 hover:text-white disabled:opacity-60"
          >
            <LogOut className="h-4 w-4" aria-hidden /> {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-navy-900 px-4 py-3 text-white md:hidden">
          <span className="font-semibold">Campus LED</span>
          <div className="flex items-center gap-1">
            <NavLink to="/notifications" className="relative rounded-lg bg-white/10 p-1.5" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}>
              <Bell className="h-4 w-4" aria-hidden />
              <UnreadBadge count={unreadCount} className="absolute -right-1.5 -top-1.5" />
            </NavLink>
            {can(PERM.SIMULATOR_VIEW) && (
              <NavLink to="/simulator" className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs">
                <MonitorPlay className="h-4 w-4" aria-hidden /> Simulator
              </NavLink>
            )}
            <button
              type="button"
              onClick={onLogout}
              disabled={signingOut}
              className="rounded-lg bg-white/10 p-1.5 disabled:opacity-60"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-5 sm:px-6 md:pb-10">
          <Outlet />
        </main>

        {/* Mobile bottom navigation (Dashboard, Announcements, Screens, Profile — filtered by role) */}
        <nav
          aria-label="Bottom"
          className="pb-safe fixed inset-x-0 bottom-0 z-20 grid border-t border-slate-200 bg-white md:hidden"
          style={{ gridTemplateColumns: `repeat(${mobileItems.length}, minmax(0, 1fr))` }}
        >
          {mobileItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${isActive ? 'text-navy-700' : 'text-slate-500'}`
              }
            >
              <Icon className="h-5 w-5" aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
}
```

---

## Frontend — mobile app

### `frontend/src/mobile/i18n.js`

**Purpose:** NEW. English/Telugu labels, date formatting.

```javascript
/**
 * Phase 10: English / Telugu strings for the mobile app.
 * Announcement CONTENT comes from the server (its Telugu version when the author provided one);
 * these are only the app's own labels. Missing Telugu keys fall back to English.
 */
export const LANGUAGES = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు' },
];

const en = {
  appName: 'CampusConnect',
  tagline: 'Campus announcements in your pocket',
  loading: 'Loading…',
  retry: 'Try again',
  cancel: 'Cancel',
  save: 'Save',
  close: 'Close',
  back: 'Back',
  loadMore: 'Load more',
  // auth
  signIn: 'Sign in',
  signingIn: 'Signing in…',
  email: 'Email',
  password: 'Password',
  signOut: 'Sign out',
  signOutConfirm: 'Sign out of CampusConnect on this phone? Notifications to this phone will stop.',
  chooseLanguage: 'Choose your language',
  languageHelp: 'You can change this later in Settings.',
  continue: 'Continue',
  // nav
  navHome: 'Home',
  navFeed: 'Feed',
  navSaved: 'Saved',
  navAlerts: 'Alerts',
  navMe: 'Me',
  navManage: 'My posts',
  navApprovals: 'Approvals',
  navLed: 'LED',
  // connectivity
  offline: 'Offline',
  offlineBanner: 'You are offline. Showing announcements saved on this phone.',
  savedAt: 'Saved {time}',
  backOnline: 'Back online — updated',
  syncPending: '{n} change(s) will sync when you are back online',
  staleWarning: 'This copy is from {time}. It may have changed.',
  // home
  hello: 'Hello, {name}',
  unreadAnnouncements: 'Unread',
  savedCount: 'Saved',
  notificationsCount: 'Notifications',
  latest: 'Latest for you',
  seeAll: 'See all',
  browseByCategory: 'Browse by category',
  emergencyLive: 'EMERGENCY — LIVE',
  emergencyUntil: 'Active until {time}',
  emergencyOfflineNotice: 'Emergency alerts cannot be checked while offline. Follow instructions from campus staff and screens.',
  noEmergency: 'No active emergency alerts',
  checkedAt: 'checked {time}',
  // feed
  forMe: 'For me',
  allCampus: 'All campus',
  searchPlaceholder: 'Search announcements',
  allCategories: 'All',
  unreadOnly: 'Unread',
  department: 'Department',
  anyDepartment: 'Any department',
  emptyFeed: 'No announcements here yet.',
  emptySearch: 'Nothing matches your search.',
  emptySaved: 'Tap the bookmark on an announcement to keep it here.',
  newBadge: 'New',
  // details
  published: 'Published {time}',
  validUntil: 'Until {time}',
  showTelugu: 'తెలుగులో చూడండి',
  showEnglish: 'Show in English',
  saveItem: 'Save',
  savedItem: 'Saved',
  markUnread: 'Mark unread',
  share: 'Share',
  author: 'By {name}',
  approvedBy: 'Approved by {name}',
  deliveryStatus: 'LED screen delivery',
  deliverySimulated: 'Simulated screens only — no physical LED board confirmed this.',
  deliveryConfirmed: 'A physical screen confirmed it is showing this.',
  deliveryNotConfirmed: 'No physical screen has confirmed display.',
  cachedCopy: 'Saved copy from {time}',
  emergencyCached: 'This is a saved copy of an emergency notice, not a live alert. It may have ended.',
  // notifications
  notifications: 'Notifications',
  markAllRead: 'Mark all read',
  emptyNotifications: 'You have no notifications.',
  filterAll: 'All',
  filterUnread: 'Unread',
  filterEmergency: 'Emergency',
  filterApprovals: 'Approvals',
  filterAnnouncements: 'Announcements',
  pushSent: 'Sent to {n} device(s)',
  // settings
  settings: 'Profile & settings',
  profile: 'Profile',
  editProfile: 'Edit profile',
  name: 'Name',
  phone: 'Phone',
  role: 'Role',
  language: 'Language',
  appearance: 'Appearance',
  themeSystem: 'Phone setting',
  themeLight: 'Light',
  themeDark: 'Dark',
  pushTitle: 'Push notifications',
  pushOnThisPhone: 'Notifications on this phone',
  pushEnable: 'Turn on',
  pushDisable: 'Turn off on this phone',
  pushEnabled: 'On for this phone',
  pushBlocked: 'Notifications are blocked for this site. Allow them in your browser settings (site settings → Notifications).',
  pushUnsupported: 'This browser cannot receive push notifications. On Android use Chrome; on iPhone add the app to the Home Screen first (iOS 16.4+).',
  pushNotConfigured: 'Push notifications are not set up on the server yet. You will still see everything in Alerts.',
  pushSimulated: 'Development mode: the server records pushes but does not send them.',
  pushTest: 'Send a test notification',
  pushTestSent: 'Test sent. It should arrive in a few seconds.',
  topicsTitle: 'What to notify me about',
  topic_examination: 'Exams',
  topic_holidays: 'Holidays',
  topic_placements: 'Placements',
  topic_college_events: 'Events',
  topic_department_notices: 'Department notices',
  topic_general: 'General announcements',
  topic_approvals: 'Approval results',
  topic_led_operations: 'LED screen operations',
  topic_important: 'Important campus updates',
  topic_emergency: 'Emergency alerts (always on)',
  allPush: 'Allow push notifications',
  quietHours: 'Quiet hours',
  quietHoursHelp: 'No sound or pop-up between these times (emergencies still come through).',
  from: 'From',
  to: 'To',
  devices: 'Devices receiving notifications',
  thisDevice: 'This phone',
  remove: 'Remove',
  noDevices: 'No devices yet.',
  fullSite: 'Open the full website',
  saved: 'Saved',
  // role screens
  manageTitle: 'My announcements',
  departmentTab: 'Department',
  mineTab: 'Mine',
  newAnnouncement: 'New announcement',
  submitForApproval: 'Submit for approval',
  submitted: 'Submitted for approval',
  rejectionReason: 'Reason: {reason}',
  editOnFullSite: 'Edit',
  approvalsTitle: 'Waiting for your approval',
  approve: 'Approve',
  reject: 'Reject',
  rejectReason: 'Reason for rejection (the author will see this)',
  approved: 'Approved',
  rejected: 'Rejected',
  emergencyPending: 'Emergency alerts awaiting authorisation',
  openEmergency: 'Review and publish',
  approvalHistory: 'Approval history',
  noPending: 'Nothing is waiting for approval.',
  ledTitle: 'LED monitoring',
  simulatorMode: 'Simulator mode — the physical LED board is not connected. Results below are simulated.',
  gateways: 'Gateways',
  screens: 'Screens',
  pendingJobs: 'Pending jobs',
  failedJobs: 'Failed',
  retryJob: 'Retry',
  retriesLeft: '{n} retries left',
  noFailed: 'No failed deliveries.',
  noPendingJobs: 'No jobs in progress.',
  online: 'Online',
  offlineState: 'Offline',
  simulated: 'Simulated',
  // categories
  cat_examination: 'Exams',
  cat_holidays: 'Holidays',
  cat_college_events: 'Events',
  cat_placements: 'Placements',
  cat_department_notices: 'Department',
  cat_general: 'General',
  cat_emergency: 'Emergency',
  // statuses
  st_draft: 'Draft',
  st_pending: 'Waiting for approval',
  st_approved: 'Approved',
  st_rejected: 'Needs changes',
  st_scheduled: 'Scheduled',
  st_published: 'Published',
  st_expired: 'Expired',
  errorGeneric: 'Something went wrong.',
  forbidden: 'Your role cannot open this screen.',
};

const te = {
  appName: 'CampusConnect',
  tagline: 'మీ చేతిలో క్యాంపస్ ప్రకటనలు',
  loading: 'లోడ్ అవుతోంది…',
  retry: 'మళ్ళీ ప్రయత్నించండి',
  cancel: 'రద్దు',
  save: 'సేవ్ చేయి',
  close: 'మూసివేయి',
  back: 'వెనుకకు',
  loadMore: 'మరిన్ని చూపించు',
  signIn: 'సైన్ ఇన్',
  signingIn: 'సైన్ ఇన్ అవుతోంది…',
  email: 'ఇమెయిల్',
  password: 'పాస్‌వర్డ్',
  signOut: 'సైన్ అవుట్',
  signOutConfirm: 'ఈ ఫోన్‌లో CampusConnect నుండి సైన్ అవుట్ చేయాలా? ఈ ఫోన్‌కు నోటిఫికేషన్లు ఆగిపోతాయి.',
  chooseLanguage: 'మీ భాషను ఎంచుకోండి',
  languageHelp: 'దీన్ని తర్వాత సెట్టింగ్స్‌లో మార్చవచ్చు.',
  continue: 'కొనసాగించు',
  navHome: 'హోమ్',
  navFeed: 'ప్రకటనలు',
  navSaved: 'సేవ్ చేసినవి',
  navAlerts: 'హెచ్చరికలు',
  navMe: 'నేను',
  navManage: 'నా పోస్టులు',
  navApprovals: 'ఆమోదాలు',
  navLed: 'LED',
  offline: 'ఆఫ్‌లైన్',
  offlineBanner: 'మీరు ఆఫ్‌లైన్‌లో ఉన్నారు. ఈ ఫోన్‌లో సేవ్ అయిన ప్రకటనలు చూపిస్తున్నాం.',
  savedAt: '{time} న సేవ్ అయింది',
  backOnline: 'మళ్ళీ ఆన్‌లైన్ — నవీకరించబడింది',
  syncPending: 'ఆన్‌లైన్ అయ్యాక {n} మార్పు(లు) సింక్ అవుతాయి',
  staleWarning: 'ఈ కాపీ {time} నాటిది. మారి ఉండవచ్చు.',
  hello: 'నమస్తే, {name}',
  unreadAnnouncements: 'చదవనివి',
  savedCount: 'సేవ్ చేసినవి',
  notificationsCount: 'నోటిఫికేషన్లు',
  latest: 'మీ కోసం తాజావి',
  seeAll: 'అన్నీ చూడండి',
  browseByCategory: 'విభాగం వారీగా చూడండి',
  emergencyLive: 'అత్యవసరం — ప్రత్యక్షం',
  emergencyUntil: '{time} వరకు అమలులో',
  emergencyOfflineNotice: 'ఆఫ్‌లైన్‌లో అత్యవసర హెచ్చరికలను తనిఖీ చేయలేము. క్యాంపస్ సిబ్బంది మరియు స్క్రీన్‌ల సూచనలను పాటించండి.',
  noEmergency: 'అమలులో ఉన్న అత్యవసర హెచ్చరికలు లేవు',
  checkedAt: '{time} న తనిఖీ చేశాం',
  forMe: 'నా కోసం',
  allCampus: 'మొత్తం క్యాంపస్',
  searchPlaceholder: 'ప్రకటనలను వెతకండి',
  allCategories: 'అన్నీ',
  unreadOnly: 'చదవనివి',
  department: 'విభాగం',
  anyDepartment: 'ఏ విభాగమైనా',
  emptyFeed: 'ఇక్కడ ఇంకా ప్రకటనలు లేవు.',
  emptySearch: 'మీ శోధనకు ఏమీ సరిపోలలేదు.',
  emptySaved: 'ప్రకటనను ఇక్కడ ఉంచడానికి బుక్‌మార్క్ నొక్కండి.',
  newBadge: 'కొత్తది',
  published: '{time} న ప్రచురించబడింది',
  validUntil: '{time} వరకు',
  showTelugu: 'తెలుగులో చూడండి',
  showEnglish: 'Show in English',
  saveItem: 'సేవ్',
  savedItem: 'సేవ్ అయింది',
  markUnread: 'చదవనిదిగా గుర్తించు',
  share: 'షేర్',
  author: '{name} రాసినది',
  approvedBy: '{name} ఆమోదించారు',
  deliveryStatus: 'LED స్క్రీన్ డెలివరీ',
  deliverySimulated: 'సిమ్యులేటెడ్ స్క్రీన్‌లు మాత్రమే — ఏ భౌతిక LED బోర్డూ దీన్ని నిర్ధారించలేదు.',
  deliveryConfirmed: 'ఒక భౌతిక స్క్రీన్ దీన్ని చూపిస్తున్నట్లు నిర్ధారించింది.',
  deliveryNotConfirmed: 'ఏ భౌతిక స్క్రీన్ కూడా ప్రదర్శనను నిర్ధారించలేదు.',
  cachedCopy: '{time} నాటి సేవ్ కాపీ',
  emergencyCached: 'ఇది అత్యవసర నోటీసు యొక్క సేవ్ కాపీ, ప్రత్యక్ష హెచ్చరిక కాదు. ఇది ముగిసి ఉండవచ్చు.',
  notifications: 'నోటిఫికేషన్లు',
  markAllRead: 'అన్నీ చదివినట్లు గుర్తించు',
  emptyNotifications: 'మీకు నోటిఫికేషన్లు లేవు.',
  filterAll: 'అన్నీ',
  filterUnread: 'చదవనివి',
  filterEmergency: 'అత్యవసరం',
  filterApprovals: 'ఆమోదాలు',
  filterAnnouncements: 'ప్రకటనలు',
  pushSent: '{n} పరికరం(ల)కు పంపబడింది',
  settings: 'ప్రొఫైల్ & సెట్టింగ్స్',
  profile: 'ప్రొఫైల్',
  editProfile: 'ప్రొఫైల్ సవరించు',
  name: 'పేరు',
  phone: 'ఫోన్',
  role: 'పాత్ర',
  language: 'భాష',
  appearance: 'రూపం',
  themeSystem: 'ఫోన్ సెట్టింగ్',
  themeLight: 'లైట్',
  themeDark: 'డార్క్',
  pushTitle: 'పుష్ నోటిఫికేషన్లు',
  pushOnThisPhone: 'ఈ ఫోన్‌లో నోటిఫికేషన్లు',
  pushEnable: 'ఆన్ చేయి',
  pushDisable: 'ఈ ఫోన్‌లో ఆఫ్ చేయి',
  pushEnabled: 'ఈ ఫోన్‌కు ఆన్‌లో ఉంది',
  pushBlocked: 'ఈ సైట్‌కు నోటిఫికేషన్లు బ్లాక్ చేయబడ్డాయి. బ్రౌజర్ సెట్టింగ్స్‌లో (సైట్ సెట్టింగ్స్ → నోటిఫికేషన్లు) అనుమతించండి.',
  pushUnsupported: 'ఈ బ్రౌజర్ పుష్ నోటిఫికేషన్లను అందుకోలేదు. ఆండ్రాయిడ్‌లో Chrome ఉపయోగించండి.',
  pushNotConfigured: 'సర్వర్‌లో పుష్ నోటిఫికేషన్లు ఇంకా సెటప్ చేయలేదు. హెచ్చరికలలో అన్నీ కనిపిస్తాయి.',
  pushSimulated: 'డెవలప్‌మెంట్ మోడ్: సర్వర్ పుష్‌లను నమోదు చేస్తుంది కానీ పంపదు.',
  pushTest: 'పరీక్ష నోటిఫికేషన్ పంపు',
  pushTestSent: 'పరీక్ష పంపబడింది. కొన్ని సెకన్లలో రావాలి.',
  topicsTitle: 'వేటి గురించి తెలియజేయాలి',
  topic_examination: 'పరీక్షలు',
  topic_holidays: 'సెలవులు',
  topic_placements: 'ప్లేస్‌మెంట్లు',
  topic_college_events: 'కార్యక్రమాలు',
  topic_department_notices: 'విభాగ నోటీసులు',
  topic_general: 'సాధారణ ప్రకటనలు',
  topic_approvals: 'ఆమోద ఫలితాలు',
  topic_led_operations: 'LED స్క్రీన్ కార్యకలాపాలు',
  topic_important: 'ముఖ్యమైన క్యాంపస్ సమాచారం',
  topic_emergency: 'అత్యవసర హెచ్చరికలు (ఎల్లప్పుడూ ఆన్)',
  allPush: 'పుష్ నోటిఫికేషన్లను అనుమతించు',
  quietHours: 'నిశ్శబ్ద సమయం',
  quietHoursHelp: 'ఈ సమయాల్లో శబ్దం లేదా పాప్-అప్ ఉండదు (అత్యవసరాలు మాత్రం వస్తాయి).',
  from: 'నుండి',
  to: 'వరకు',
  devices: 'నోటిఫికేషన్లు అందుకునే పరికరాలు',
  thisDevice: 'ఈ ఫోన్',
  remove: 'తొలగించు',
  noDevices: 'ఇంకా పరికరాలు లేవు.',
  fullSite: 'పూర్తి వెబ్‌సైట్ తెరవండి',
  saved: 'సేవ్ అయింది',
  manageTitle: 'నా ప్రకటనలు',
  departmentTab: 'విభాగం',
  mineTab: 'నావి',
  newAnnouncement: 'కొత్త ప్రకటన',
  submitForApproval: 'ఆమోదం కోసం పంపు',
  submitted: 'ఆమోదం కోసం పంపబడింది',
  rejectionReason: 'కారణం: {reason}',
  editOnFullSite: 'సవరించు',
  approvalsTitle: 'మీ ఆమోదం కోసం వేచి ఉన్నవి',
  approve: 'ఆమోదించు',
  reject: 'తిరస్కరించు',
  rejectReason: 'తిరస్కరణకు కారణం (రచయితకు కనిపిస్తుంది)',
  approved: 'ఆమోదించబడింది',
  rejected: 'తిరస్కరించబడింది',
  emergencyPending: 'అనుమతి కోసం వేచి ఉన్న అత్యవసర హెచ్చరికలు',
  openEmergency: 'సమీక్షించి ప్రచురించు',
  approvalHistory: 'ఆమోదాల చరిత్ర',
  noPending: 'ఆమోదం కోసం ఏదీ వేచి లేదు.',
  ledTitle: 'LED పర్యవేక్షణ',
  simulatorMode: 'సిమ్యులేటర్ మోడ్ — భౌతిక LED బోర్డు కనెక్ట్ కాలేదు. క్రింది ఫలితాలు సిమ్యులేటెడ్.',
  gateways: 'గేట్‌వేలు',
  screens: 'స్క్రీన్‌లు',
  pendingJobs: 'పెండింగ్ జాబ్‌లు',
  failedJobs: 'విఫలమైనవి',
  retryJob: 'మళ్ళీ ప్రయత్నించు',
  retriesLeft: 'ఇంకా {n} ప్రయత్నాలు',
  noFailed: 'విఫలమైన డెలివరీలు లేవు.',
  noPendingJobs: 'ప్రస్తుతం జాబ్‌లు లేవు.',
  online: 'ఆన్‌లైన్',
  offlineState: 'ఆఫ్‌లైన్',
  simulated: 'సిమ్యులేటెడ్',
  cat_examination: 'పరీక్షలు',
  cat_holidays: 'సెలవులు',
  cat_college_events: 'కార్యక్రమాలు',
  cat_placements: 'ప్లేస్‌మెంట్లు',
  cat_department_notices: 'విభాగం',
  cat_general: 'సాధారణం',
  cat_emergency: 'అత్యవసరం',
  st_draft: 'డ్రాఫ్ట్',
  st_pending: 'ఆమోదం కోసం వేచి ఉంది',
  st_approved: 'ఆమోదించబడింది',
  st_rejected: 'మార్పులు అవసరం',
  st_scheduled: 'షెడ్యూల్ చేయబడింది',
  st_published: 'ప్రచురించబడింది',
  st_expired: 'గడువు ముగిసింది',
  errorGeneric: 'ఏదో పొరపాటు జరిగింది.',
  forbidden: 'మీ పాత్ర ఈ స్క్రీన్‌ను తెరవలేదు.',
};

export const STRINGS = { en, te };

/** Translate `key` with {placeholders}. Unknown Telugu keys fall back to English, then to the key. */
export function translate(lang, key, vars = {}) {
  const table = STRINGS[lang] || en;
  const raw = table[key] ?? en[key] ?? key;
  return raw.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
}

/** Date/time in the user's language (Telugu month names via Intl when the phone supports them). */
export function formatWhen(value, lang = 'en', { timeZone = 'Asia/Kolkata', withTime = true } = {}) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(lang === 'te' ? 'te-IN' : 'en-IN', {
      timeZone,
      day: 'numeric',
      month: 'short',
      ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
    }).format(d);
  } catch {
    return d.toLocaleString();
  }
}
```

### `frontend/src/mobile/mobileMeta.js`

**Purpose:** NEW. Display rules: emergency live/unknown, cached emergencies, tabs per role, safe links, push support.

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
  const raw = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}
```

### `frontend/src/mobile/offlineStore.js`

**Purpose:** NEW. Per-user offline copies (never emergencies), outbox, clear on sign-out.

```javascript
/**
 * Phase 10: offline copies of announcements the user already loaded, and an outbox of read/saved
 * changes made while offline.
 *
 * Rules:
 *  - Only published announcement data the user was allowed to see is stored (it is shown on campus
 *    screens anyway). NO tokens, passwords, push subscriptions or notification text are stored.
 *  - Emergency alerts are NEVER stored: whether an emergency is live can only come from the server.
 *  - Everything is per user and removed on sign-out (clearUser).
 *  - Every copy keeps `cachedAt` so the app can say how old it is.
 * Storage is injected so this module can be unit-tested without a browser.
 */

const PREFIX = 'cc.m.';
const MAX_FEED_ITEMS = 100;
const MAX_DETAILS = 60;

export function browserStorage() {
  try {
    const s = window.localStorage;
    const probe = `${PREFIX}probe`;
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return memoryStorage(); // private mode / storage disabled: keep working, just not across restarts
  }
}

export function memoryStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
}

export function createOfflineStore(storage = memoryStorage(), { now = () => Date.now() } = {}) {
  const key = (userId, name) => `${PREFIX}${userId}.${name}`;
  const read = (k) => {
    try {
      const v = storage.getItem(k);
      return v ? JSON.parse(v) : null;
    } catch {
      return null;
    }
  };
  const write = (k, v) => {
    try {
      storage.setItem(k, JSON.stringify(v));
      return true;
    } catch {
      return false; // quota exceeded: the app still works online
    }
  };
  const notEmergencyAlert = (x) => !x?.live; // live alerts from the dashboard are never stored

  return {
    saveFeed(userId, scopeKey, items) {
      if (!userId) return;
      write(key(userId, `feed.${scopeKey}`), { cachedAt: now(), items: (items || []).filter(notEmergencyAlert).slice(0, MAX_FEED_ITEMS) });
    },
    loadFeed(userId, scopeKey) {
      return userId ? read(key(userId, `feed.${scopeKey}`)) : null;
    },

    saveDetail(userId, item) {
      if (!userId || !item?._id) return;
      write(key(userId, `a.${item._id}`), { cachedAt: now(), item: { ...item, delivery: undefined } });
      const idx = (read(key(userId, 'a.index')) || []).filter((id) => id !== item._id);
      idx.unshift(item._id);
      for (const old of idx.slice(MAX_DETAILS)) storage.removeItem(key(userId, `a.${old}`));
      write(key(userId, 'a.index'), idx.slice(0, MAX_DETAILS));
    },
    loadDetail(userId, id) {
      return userId ? read(key(userId, `a.${id}`)) : null;
    },

    /** Dashboard without its emergency section (emergencies must always be checked live). */
    saveDashboard(userId, dash) {
      if (!userId || !dash) return;
      const { emergencies: _ignored, ...rest } = dash;
      write(key(userId, 'dashboard'), { cachedAt: now(), data: rest });
    },
    loadDashboard(userId) {
      return userId ? read(key(userId, 'dashboard')) : null;
    },

    /** Offline read/saved changes; the latest change per announcement wins. */
    queueChange(userId, change) {
      if (!userId || !change?.id) return [];
      const current = read(key(userId, 'outbox')) || [];
      const prev = current.find((c) => c.id === change.id) || {};
      const list = current.filter((c) => c.id !== change.id);
      list.push({ ...prev, ...change, at: new Date(now()).toISOString() });
      write(key(userId, 'outbox'), list.slice(-100));
      return list;
    },
    outbox(userId) {
      return (userId && read(key(userId, 'outbox'))) || [];
    },
    /** Remove the changes the server accepted (or refused permanently). */
    ackChanges(userId, ids) {
      const set = new Set(ids);
      write(key(userId, 'outbox'), this.outbox(userId).filter((c) => !set.has(c.id)));
    },

    clearUser(userId) {
      const prefix = key(userId, '');
      const doomed = [];
      for (let i = 0; i < storage.length; i += 1) {
        const k = storage.key(i);
        if (k && k.startsWith(prefix)) doomed.push(k);
      }
      for (const k of doomed) storage.removeItem(k);
      return doomed.length;
    },
  };
}

/** Show offline changes on top of a (cached or live) list. */
export function applyOutbox(items, outbox) {
  if (!outbox?.length) return items;
  const byId = new Map(outbox.map((c) => [c.id, c]));
  return items.map((it) => {
    const c = byId.get(it._id);
    if (!c) return it;
    return { ...it, ...(c.read !== undefined ? { isRead: c.read } : {}), ...(c.saved !== undefined ? { isSaved: c.saved } : {}) };
  });
}
```

### `frontend/src/mobile/pushClient.js`

**Purpose:** NEW. Subscribe/register, unregister, resync, sign-out clean-up.

```javascript
import { notificationsApi } from '../api/endpoints.js';
import { pushSupport, urlBase64ToUint8Array } from './mobileMeta.js';

/**
 * Phase 10: browser side of push notifications.
 * The subscription is created by the browser's push service (FCM on Android Chrome) and sent to
 * our server, which stores it encrypted. Nothing secret is kept here: only the last registered
 * endpoint URL, so a browser-side token refresh can be detected and the old one retired.
 */
const LAST_ENDPOINT = 'cc.m.push.endpoint';
const SYNCED = 'cc.m.push.synced';

const ls = {
  get: (k) => {
    try {
      return window.localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      if (v == null) window.localStorage.removeItem(k);
      else window.localStorage.setItem(k, v);
    } catch {
      // storage unavailable
    }
  },
};

async function registration(timeoutMs = 4000) {
  if (!('serviceWorker' in navigator)) return null;
  return Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), timeoutMs))]);
}

export async function currentSubscription() {
  const reg = await registration();
  return reg ? reg.pushManager.getSubscription() : null;
}

/** 'unsupported' | 'blocked' | 'off' | 'on' (on = this browser is subscribed and registered). */
export async function pushStatus() {
  const s = pushSupport();
  if (s !== 'supported') return s;
  const sub = await currentSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

/** Ask permission (must follow a tap), subscribe and register this device with the server. */
export async function enablePush({ vapidPublicKey, language = 'en' }) {
  if (pushSupport() === 'unsupported') throw Object.assign(new Error('unsupported'), { code: 'PUSH_UNSUPPORTED' });
  if (!vapidPublicKey) throw Object.assign(new Error('not configured'), { code: 'PUSH_NOT_CONFIGURED' });
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw Object.assign(new Error('blocked'), { code: permission === 'denied' ? 'PUSH_BLOCKED' : 'PUSH_DISMISSED' });
  const reg = await registration(10000);
  if (!reg) throw Object.assign(new Error('no service worker'), { code: 'PUSH_UNSUPPORTED' });
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub, vapidPublicKey)) {
    // The server's VAPID key changed: the old subscription can no longer be used.
    await sub.unsubscribe().catch(() => {});
    sub = null;
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) });
  const previous = ls.get(LAST_ENDPOINT);
  const { data } = await notificationsApi.registerDevice({
    subscription: sub.toJSON(),
    language,
    ...(previous && previous !== sub.endpoint ? { previousEndpoint: previous } : {}),
  });
  ls.set(LAST_ENDPOINT, sub.endpoint);
  return data.device;
}

function sameKey(sub, vapidPublicKey) {
  try {
    const have = new Uint8Array(sub.options.applicationServerKey);
    const want = urlBase64ToUint8Array(vapidPublicKey);
    return have.length === want.length && have.every((b, i) => b === want[i]);
  } catch {
    return true; // cannot tell: keep it
  }
}

/** Stop pushes to this phone: remove it from the server and unsubscribe the browser. */
export async function disablePush() {
  const sub = await currentSubscription().catch(() => null);
  const endpoint = sub?.endpoint || ls.get(LAST_ENDPOINT);
  if (endpoint) {
    try {
      await notificationsApi.unregisterDevice({ endpoint });
    } catch (err) {
      if (err?.status !== 404) throw err; // already gone on the server is fine
    }
  }
  await sub?.unsubscribe().catch(() => {});
  ls.set(LAST_ENDPOINT, null);
  ls.set(SYNCED, null);
}

/**
 * On app start (signed in): if this phone is subscribed, make sure the server has the CURRENT
 * subscription for the CURRENT user (token refresh, re-login, language). Once per browser session.
 */
export async function resyncPush({ language = 'en', userId } = {}) {
  if (pushSupport() !== 'supported' || Notification.permission !== 'granted') return null;
  const marker = `${userId}|${language}`;
  try {
    if (window.sessionStorage.getItem(SYNCED) === marker) return null;
  } catch {
    // ignore
  }
  const sub = await currentSubscription();
  if (!sub) return null;
  const previous = ls.get(LAST_ENDPOINT);
  const { data } = await notificationsApi.registerDevice({
    subscription: sub.toJSON(),
    language,
    ...(previous && previous !== sub.endpoint ? { previousEndpoint: previous } : {}),
  });
  ls.set(LAST_ENDPOINT, sub.endpoint);
  try {
    window.sessionStorage.setItem(SYNCED, marker);
  } catch {
    // ignore
  }
  return data.device;
}

/** Called by sign-out: best effort, never blocks signing out for more than a few seconds. */
export async function unregisterOnLogout() {
  if (!('serviceWorker' in navigator)) return;
  await Promise.race([disablePush().catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
}
```

### `frontend/src/mobile/MobileContext.js`

**Purpose:** NEW. Context.

```javascript
import { createContext, useContext } from 'react';

/**
 * Phase 10 mobile app context:
 * { lang, setLang, t, theme, setTheme, dark, online, store, outboxCount, queueChange, syncNow,
 *   syncVersion, pushConfig, refreshPushConfig, unread, refreshUnread, hasChosenLanguage }
 */
export const MobileContext = createContext(null);

export function useMobile() {
  const ctx = useContext(MobileContext);
  if (!ctx) throw new Error('useMobile must be used inside <MobileProvider>');
  return ctx;
}
```

### `frontend/src/mobile/MobileProvider.jsx`

**Purpose:** NEW. Language, theme, connectivity (incl. unreachable server), outbox sync, unread badge, push config.

```jsx
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { mobileApi, notificationsApi } from '../api/endpoints.js';
import { useAuth } from '../auth/useAuth.js';
import { useToast } from '../components/ui/ToastContext.js';
import { useRealtime } from '../realtime/RealtimeContext.js';
import { translate } from './i18n.js';
import { MobileContext } from './MobileContext.js';
import { browserStorage, createOfflineStore } from './offlineStore.js';
import { resyncPush } from './pushClient.js';

const LANG_KEY = 'cc.m.lang';
const THEME_KEY = 'cc.m.theme';
const getLocal = (k) => {
  try {
    return window.localStorage.getItem(k);
  } catch {
    return null;
  }
};
const setLocal = (k, v) => {
  try {
    window.localStorage.setItem(k, v);
  } catch {
    // storage unavailable
  }
};

export function MobileProvider({ children }) {
  const { user, status } = useAuth();
  const { setUnreadCount, unreadCount } = useRealtime();
  const toast = useToast();
  const store = useMemo(() => createOfflineStore(browserStorage()), []);
  const userId = user?._id;

  // ---- language (device choice first, then the account's saved preference)
  const [lang, setLangState] = useState(() => getLocal(LANG_KEY) || 'en');
  const [hasChosenLanguage, setChosen] = useState(() => Boolean(getLocal(LANG_KEY)));
  useEffect(() => {
    if (!getLocal(LANG_KEY) && user?.preferredLanguage) setLangState(user.preferredLanguage);
  }, [user?.preferredLanguage]);
  const setLang = useCallback(
    (code) => {
      setLangState(code);
      setLocal(LANG_KEY, code);
      setChosen(true);
      if (status === 'authenticated') notificationsApi.updatePreferences({ language: code }).catch(() => {});
    },
    [status],
  );
  useEffect(() => {
    const prev = document.documentElement.lang;
    document.documentElement.lang = lang === 'te' ? 'te' : 'en';
    return () => {
      document.documentElement.lang = prev || 'en';
    };
  }, [lang]);
  const t = useCallback((key, vars) => translate(lang, key, vars), [lang]);

  // ---- theme (light / dark / phone setting); only the mobile app uses dark styles
  const [theme, setThemeState] = useState(() => getLocal(THEME_KEY) || 'system');
  const [systemDark, setSystemDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return undefined;
    const on = (e) => setSystemDark(e.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const dark = theme === 'dark' || (theme === 'system' && systemDark);
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', dark);
    const meta = document.querySelector('meta[name="theme-color"]');
    const before = meta?.getAttribute('content');
    meta?.setAttribute('content', dark ? '#020617' : '#0B1F4B');
    return () => {
      root.classList.remove('dark');
      if (meta && before) meta.setAttribute('content', before);
    };
  }, [dark]);
  const setTheme = useCallback((v) => {
    setThemeState(v);
    setLocal(THEME_KEY, v);
  }, []);

  // ---- connectivity and offline outbox
  // "online" = the phone reports a connection AND the server answered the last request
  // (on Wi-Fi without internet the phone still says it is online).
  const [deviceOnline, setOnline] = useState(() => navigator.onLine);
  const [reachable, setReachable] = useState(true);
  const online = deviceOnline && reachable;
  const [syncVersion, setSyncVersion] = useState(0);
  const [outboxCount, setOutboxCount] = useState(0);
  useEffect(() => setOutboxCount(store.outbox(userId).length), [store, userId]);

  const syncNow = useCallback(async () => {
    if (!userId || !navigator.onLine) return;
    const pending = store.outbox(userId);
    if (pending.length) {
      try {
        const { data } = await mobileApi.syncStates(pending.map(({ id, read, saved }) => ({ id, ...(read !== undefined ? { read } : {}), ...(saved !== undefined ? { saved } : {}) })));
        // Accepted and permanently refused changes both leave the outbox.
        store.ackChanges(userId, data.results.map((r) => r.id));
      } catch {
        // still offline or server down: keep them for next time
      }
      setOutboxCount(store.outbox(userId).length);
    }
    setSyncVersion((v) => v + 1);
  }, [store, userId]);

  useEffect(() => {
    const up = () => {
      setOnline(true);
      setReachable(true);
      syncNow().then(() => toast.success(translate(lang, 'backOnline')));
    };
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, [syncNow, toast, lang]);

  /** Called by data loaders: false after a network failure, true after a successful response. */
  const markNetwork = useCallback((ok) => setReachable(ok), []);
  const wasReachable = useRef(true);
  useEffect(() => {
    if (reachable && !wasReachable.current) syncNow().then(() => toast.success(translate(lang, 'backOnline')));
    wasReachable.current = reachable;
    if (reachable) return undefined;
    // Server unreachable: try again every 20 s (pages refetch; a success flips back to online).
    const timer = setInterval(() => setSyncVersion((v) => v + 1), 20_000);
    return () => clearInterval(timer);
  }, [reachable, syncNow, toast, lang]);

  // First sync after sign-in (changes made offline in an earlier session).
  useEffect(() => {
    if (userId && navigator.onLine) syncNow();
  }, [userId, syncNow]);

  /** Record a read/saved change: sent now when online, otherwise kept in the outbox. */
  const queueChange = useCallback(
    async (change) => {
      if (navigator.onLine && reachable) {
        try {
          await mobileApi.setState(change.id, { ...(change.read !== undefined ? { read: change.read } : {}), ...(change.saved !== undefined ? { saved: change.saved } : {}) });
          return { synced: true };
        } catch (err) {
          if (err?.code !== 'NETWORK_ERROR' && err?.code !== 'TIMEOUT') throw err;
          setReachable(false);
        }
      }
      store.queueChange(userId, change);
      setOutboxCount(store.outbox(userId).length);
      return { synced: false };
    },
    [store, userId, reachable],
  );

  // ---- unread notification badge (socket + service-worker messages + polling fallback)
  const refreshUnread = useCallback(() => {
    if (status !== 'authenticated' || !navigator.onLine) return;
    notificationsApi.unreadCount().then(({ data }) => setUnreadCount(data.unread)).catch(() => {});
  }, [status, setUnreadCount]);
  useEffect(() => {
    refreshUnread();
    const timer = setInterval(refreshUnread, 60_000);
    const onMsg = (e) => {
      if (e.data?.type === 'cc:push') refreshUnread();
    };
    navigator.serviceWorker?.addEventListener('message', onMsg);
    return () => {
      clearInterval(timer);
      navigator.serviceWorker?.removeEventListener('message', onMsg);
    };
  }, [refreshUnread]);

  // ---- push configuration + keep this phone's registration current
  const [pushConfig, setPushConfig] = useState(null);
  const refreshPushConfig = useCallback(() => {
    if (status !== 'authenticated') return;
    notificationsApi.pushConfig().then(({ data }) => setPushConfig(data)).catch(() => setPushConfig(null));
  }, [status]);
  useEffect(() => refreshPushConfig(), [refreshPushConfig]);
  useEffect(() => {
    if (userId && pushConfig?.enabled) resyncPush({ language: lang, userId }).catch(() => {});
  }, [userId, pushConfig?.enabled, lang]);

  const value = useMemo(
    () => ({ lang, setLang, t, hasChosenLanguage, theme, setTheme, dark, online, markNetwork, store, outboxCount, queueChange, syncNow, syncVersion, pushConfig, refreshPushConfig, unread: unreadCount, refreshUnread }),
    [lang, setLang, t, hasChosenLanguage, theme, setTheme, dark, online, markNetwork, store, outboxCount, queueChange, syncNow, syncVersion, pushConfig, refreshPushConfig, unreadCount, refreshUnread],
  );
  return <MobileContext.Provider value={value}>{children}</MobileContext.Provider>;
}
```

### `frontend/src/mobile/useOnlineData.js`

**Purpose:** NEW. Network first, offline copy fallback.

```javascript
import { useCallback, useEffect, useRef, useState } from 'react';
import { useMobile } from './MobileContext.js';

/**
 * Load from the server when online; fall back to the offline copy when offline or the server is
 * unreachable. Returns { data, meta, loading, error, fromCache, cachedAt, reload }.
 *   fetcher({ signal }) → { data, meta }       (network)
 *   load()  → { cachedAt, data } | null         (offline copy)
 *   save(data, meta)                           (store a fresh copy)
 * Refetches when the phone comes back online (syncVersion).
 */
export function useOnlineData(fetcher, { load, save, deps = [] } = {}) {
  const { online, syncVersion, markNetwork } = useMobile();
  const [state, setState] = useState({ data: null, meta: null, loading: true, error: null, fromCache: false, cachedAt: null });
  const ref = useRef({ fetcher, load, save, markNetwork });
  ref.current = { fetcher, load, save, markNetwork };

  const run = useCallback(async (signal) => {
    const fromCache = () => {
      const c = ref.current.load?.();
      return c ? { data: c.data, meta: c.meta ?? null, cachedAt: c.cachedAt } : null;
    };
    if (!navigator.onLine) {
      const c = fromCache();
      setState({ data: c?.data ?? null, meta: c?.meta ?? null, loading: false, error: c ? null : { code: 'NETWORK_ERROR', message: 'Offline' }, fromCache: Boolean(c), cachedAt: c?.cachedAt ?? null });
      return;
    }
    setState((s) => ({ ...s, loading: s.data === null, error: null }));
    try {
      const { data, meta } = await ref.current.fetcher({ signal });
      if (signal?.aborted) return;
      ref.current.save?.(data, meta);
      ref.current.markNetwork?.(true);
      setState({ data, meta, loading: false, error: null, fromCache: false, cachedAt: null });
    } catch (error) {
      if (signal?.aborted || error?.code === 'ERR_CANCELED') return;
      const network = error?.code === 'NETWORK_ERROR' || error?.code === 'TIMEOUT';
      if (network) ref.current.markNetwork?.(false);
      const c = network ? fromCache() : null;
      if (c) setState({ data: c.data, meta: c.meta, loading: false, error: null, fromCache: true, cachedAt: c.cachedAt });
      else setState((s) => ({ ...s, loading: false, error }));
    }
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    run(ctrl.signal);
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, online, syncVersion, run]);

  const reload = useCallback(() => run(undefined), [run]);
  return { ...state, reload, setData: (fn) => setState((s) => ({ ...s, data: typeof fn === 'function' ? fn(s.data) : fn })) };
}
```

### `frontend/src/mobile/ui.jsx`

**Purpose:** NEW. Mobile UI building blocks.

```jsx
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  CloudOff,
  ImageIcon,
  Inbox,
  Loader2,
  RefreshCw,
  Siren,
  Video,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { formatWhen } from './i18n.js';
import { useMobile } from './MobileContext.js';
import { CATEGORY_STYLE, STATUS_STYLE, itemMode, localized } from './mobileMeta.js';

/** Phase 10: shared building blocks of the mobile screens (mobile-first, light + dark, ≥44 px targets). */

export const card = 'rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800';
export const btnPrimary =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-navy-900 px-4 text-sm font-semibold text-white active:scale-[0.98] disabled:opacity-50 dark:bg-sky-500 dark:text-slate-950';
export const btnSecondary =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-slate-800 ring-1 ring-slate-300 active:scale-[0.98] disabled:opacity-50 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700';
export const btnDanger =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white active:scale-[0.98] disabled:opacity-50';
export const input =
  'block w-full min-h-11 rounded-xl border-0 bg-white px-3.5 text-[15px] text-slate-900 ring-1 ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-navy-600 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700 dark:focus:ring-sky-400';

export function PageHeader({ title, back = false, right = null, subtitle = null }) {
  const navigate = useNavigate();
  const { t } = useMobile();
  return (
    <div className="mb-3 flex items-center gap-2">
      {back && (
        <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/m'))} className="-ml-2 inline-flex h-11 w-11 items-center justify-center rounded-full text-slate-700 active:bg-slate-200 dark:text-slate-200 dark:active:bg-slate-800" aria-label={t('back')}>
          <ChevronLeft className="h-6 w-6" aria-hidden />
        </button>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-xl font-bold tracking-tight text-slate-900 dark:text-white">{title}</h1>
        {subtitle && <p className="truncate text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

export function OfflineNotice({ cachedAt }) {
  const { t, lang } = useMobile();
  return (
    <div role="status" className="mb-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/30">
      <CloudOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span>
        {t('offlineBanner')}
        {cachedAt ? <span className="block text-xs opacity-80">{t('savedAt', { time: formatWhen(cachedAt, lang) })}</span> : null}
      </span>
    </div>
  );
}

export function Chip({ active, onClick, children, className = '' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition ${
        active ? 'bg-navy-900 text-white dark:bg-sky-500 dark:text-slate-950' : 'bg-white text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function CategoryTag({ category }) {
  const { t } = useMobile();
  return <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${CATEGORY_STYLE[category] || CATEGORY_STYLE.general}`}>{t(`cat_${category}`)}</span>;
}

export function StatusPill({ status }) {
  const { t } = useMobile();
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[status] || STATUS_STYLE.draft}`}>{t(`st_${status}`)}</span>;
}

/** One announcement in a list. Emergencies from an offline copy are muted and say they are not live. */
export function AnnouncementCard({ item, fromCache = false, onToggleSave }) {
  const { t, lang } = useMobile();
  const { title, summary } = localized(item, lang);
  const mode = itemMode(item, { fromCache });
  const frame =
    mode === 'emergency'
      ? 'bg-red-50 ring-red-300 dark:bg-red-500/10 dark:ring-red-500/40'
      : 'bg-white ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800';
  return (
    <article className={`relative rounded-2xl p-4 shadow-sm ring-1 ${frame}`}>
      <Link to={`/m/announcements/${item._id}`} className="block after:absolute after:inset-0" aria-label={title}>
        <div className="flex items-center gap-2">
          <CategoryTag category={item.category} />
          {!item.isRead && <span className="inline-flex h-2 w-2 rounded-full bg-sky-500" aria-label={t('newBadge')} />}
          {item.mediaType === 'image' && <ImageIcon className="h-3.5 w-3.5 text-slate-400" aria-hidden />}
          {item.mediaType === 'video' && <Video className="h-3.5 w-3.5 text-slate-400" aria-hidden />}
          <span className="ml-auto text-xs text-slate-500 dark:text-slate-400">{formatWhen(item.publishedAt, lang)}</span>
        </div>
        <h3 className={`mt-2 pr-9 text-[15px] leading-snug ${item.isRead ? 'font-medium' : 'font-bold'} text-slate-900 dark:text-white`}>{title}</h3>
        {summary && <p className="mt-1 line-clamp-2 pr-9 text-sm text-slate-600 dark:text-slate-300">{summary}</p>}
        {item.department && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{item.department.name}</p>}
        {mode === 'emergency_cached' && (
          <p className="mt-2 flex items-start gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            {t('emergencyCached')}
          </p>
        )}
      </Link>
      {onToggleSave && (
        <button
          type="button"
          onClick={() => onToggleSave(item)}
          className="absolute right-2 top-10 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full text-slate-500 active:bg-slate-100 dark:text-slate-400 dark:active:bg-slate-800"
          aria-label={item.isSaved ? t('savedItem') : t('saveItem')}
          aria-pressed={item.isSaved}
        >
          {item.isSaved ? <BookmarkCheck className="h-5 w-5 text-navy-700 dark:text-sky-400" aria-hidden /> : <Bookmark className="h-5 w-5" aria-hidden />}
        </button>
      )}
    </article>
  );
}

export function SkeletonList({ rows = 4 }) {
  return (
    <div className="space-y-3" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={`${card} animate-pulse p-4`}>
          <div className="h-3 w-20 rounded bg-slate-200 dark:bg-slate-700" />
          <div className="mt-3 h-4 w-4/5 rounded bg-slate-200 dark:bg-slate-700" />
          <div className="mt-2 h-3 w-3/5 rounded bg-slate-100 dark:bg-slate-800" />
        </div>
      ))}
    </div>
  );
}

export function Empty({ text, icon: Icon = Inbox }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center text-sm text-slate-500 dark:text-slate-400">
      <Icon className="mb-3 h-10 w-10 text-slate-300 dark:text-slate-600" aria-hidden />
      {text}
    </div>
  );
}

export function ErrorBlock({ error, onRetry }) {
  const { t } = useMobile();
  const offline = error?.code === 'NETWORK_ERROR' || error?.code === 'TIMEOUT';
  return (
    <div role="alert" className="rounded-2xl bg-red-50 p-4 text-sm text-red-800 ring-1 ring-red-200 dark:bg-red-500/10 dark:text-red-200 dark:ring-red-500/30">
      <p className="font-semibold">{offline ? t('offline') : t('errorGeneric')}</p>
      {!offline && error?.message && <p className="mt-1">{error.message}</p>}
      {onRetry && (
        <button type="button" onClick={onRetry} className={`${btnSecondary} mt-3`}>
          <RefreshCw className="h-4 w-4" aria-hidden /> {t('retry')}
        </button>
      )}
    </div>
  );
}

export function Spinner({ label }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500 dark:text-slate-400">
      <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> {label}
    </div>
  );
}

export function Switch({ checked, onChange, disabled = false, label, description }) {
  return (
    <label className={`flex min-h-12 items-center gap-3 py-2 ${disabled ? 'opacity-60' : ''}`}>
      <span className="flex-1">
        <span className="block text-[15px] text-slate-800 dark:text-slate-100">{label}</span>
        {description && <span className="block text-xs text-slate-500 dark:text-slate-400">{description}</span>}
      </span>
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden className="relative h-7 w-12 shrink-0 rounded-full bg-slate-300 transition peer-checked:bg-emerald-500 peer-focus-visible:ring-2 peer-focus-visible:ring-sky-400 dark:bg-slate-700 after:absolute after:left-0.5 after:top-0.5 after:h-6 after:w-6 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
    </label>
  );
}

/** Live emergency alerts — only from a fresh server response. */
export function EmergencyLive({ alerts, servedAt }) {
  const { t, lang } = useMobile();
  return (
    <section aria-live="assertive" className="space-y-2">
      {alerts.map((a) => (
        <div key={a._id} className="rounded-2xl bg-red-600 p-4 text-white shadow-lg shadow-red-600/30">
          <p className="flex items-center gap-2 text-xs font-bold tracking-widest">
            <Siren className="h-4 w-4 animate-pulse" aria-hidden /> {t('emergencyLive')}
            <span className="ml-auto rounded bg-white/20 px-1.5 py-0.5 text-[10px] uppercase">{a.severity}</span>
          </p>
          <h2 className="mt-2 text-lg font-bold leading-snug">{a.title}</h2>
          <p className="mt-1 text-sm text-red-50">{a.message}</p>
          <p className="mt-2 text-xs text-red-100">
            {t('emergencyUntil', { time: formatWhen(a.endAt, lang) })} · {t('checkedAt', { time: formatWhen(servedAt, lang) })}
          </p>
        </div>
      ))}
    </section>
  );
}

export function EmergencyUnknown() {
  const { t } = useMobile();
  return (
    <div role="status" className="flex items-start gap-2 rounded-2xl bg-slate-100 p-3 text-sm text-slate-700 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
      {t('emergencyOfflineNotice')}
    </div>
  );
}
```

### `frontend/src/mobile/mobile.test.js`

**Purpose:** NEW. 17 tests.

```javascript
// Phase 10: mobile app rules — translations, offline copies, emergency display, navigation.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { STRINGS, formatWhen, translate } from './i18n.js';
import { bottomTabs, emergencyMode, itemMode, localized, mobileLinkFor, pushSupport, urlBase64ToUint8Array } from './mobileMeta.js';
import { applyOutbox, createOfflineStore, memoryStorage } from './offlineStore.js';

describe('English and Telugu', () => {
  const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
  it('every English label has a Telugu label with the same placeholders', () => {
    for (const [key, en] of Object.entries(STRINGS.en)) {
      assert.ok(typeof STRINGS.te[key] === 'string' && STRINGS.te[key].length > 0, `missing te: ${key}`);
      assert.equal(placeholders(STRINGS.te[key]), placeholders(en), `placeholders differ: ${key}`);
    }
    for (const key of Object.keys(STRINGS.te)) assert.ok(key in STRINGS.en, `te-only key: ${key}`);
  });
  it('Telugu strings are in Telugu script', () => {
    const telugu = /[\u0C00-\u0C7F]/;
    const latinOnlyAllowed = new Set(['appName', 'navLed', 'showEnglish']);
    for (const [k, v] of Object.entries(STRINGS.te)) if (!latinOnlyAllowed.has(k)) assert.match(v, telugu, k);
  });
  it('translate fills placeholders and falls back to English, then the key', () => {
    assert.equal(translate('en', 'hello', { name: 'Asha' }), 'Hello, Asha');
    assert.equal(translate('te', 'hello', { name: 'Asha' }), 'నమస్తే, Asha');
    assert.equal(translate('xx', 'navHome'), 'Home');
    assert.equal(translate('te', 'no_such_key'), 'no_such_key');
  });
  it('dates in the college timezone, Telugu month names when supported', () => {
    const d = '2026-12-18T04:30:00Z'; // 10:00 IST
    assert.match(formatWhen(d, 'en'), /18 Dec/);
    assert.match(formatWhen(d, 'en'), /10:00/);
    assert.match(formatWhen(d, 'te'), /[\u0C00-\u0C7F]|Dec/);
    assert.equal(formatWhen(null), '');
    assert.equal(formatWhen('not a date'), '');
  });
});

describe('offline copies', () => {
  const mk = () => {
    let t = 1000;
    const storage = memoryStorage();
    return { storage, store: createOfflineStore(storage, { now: () => t }), tick: (ms) => (t += ms) };
  };
  it('feed copies are per user and per view, with their saved time', () => {
    const { store } = mk();
    store.saveFeed('u1', 'for_me', [{ _id: 'a' }, { _id: 'b' }]);
    assert.deepEqual(store.loadFeed('u1', 'for_me'), { cachedAt: 1000, items: [{ _id: 'a' }, { _id: 'b' }] });
    assert.equal(store.loadFeed('u2', 'for_me'), null);
    assert.equal(store.loadFeed('u1', 'all'), null);
  });
  it('live emergency alerts are never stored; the dashboard copy has no emergency section', () => {
    const { store } = mk();
    store.saveFeed('u1', 'x', [{ _id: 'a' }, { _id: 'alert', live: true }]);
    assert.deepEqual(store.loadFeed('u1', 'x').items.map((i) => i._id), ['a']);
    store.saveDashboard('u1', { counts: { saved: 1 }, emergencies: [{ title: 'Fire' }], latest: [] });
    const dash = store.loadDashboard('u1');
    assert.equal('emergencies' in dash.data, false);
    assert.deepEqual(dash.data.counts, { saved: 1 });
  });
  it('details: newest 60 kept, delivery status not stored', () => {
    const { store, storage } = mk();
    for (let i = 0; i < 65; i += 1) store.saveDetail('u1', { _id: `a${i}`, title: `T${i}`, delivery: { screens: [] } });
    assert.equal(store.loadDetail('u1', 'a0'), null, 'oldest dropped');
    assert.equal(store.loadDetail('u1', 'a64').item.title, 'T64');
    assert.equal(store.loadDetail('u1', 'a64').item.delivery, undefined);
    assert.ok(storage.length <= 62);
  });
  it('outbox: latest change per announcement wins; acknowledged changes leave', () => {
    const { store, tick } = mk();
    store.queueChange('u1', { id: 'a', read: true });
    tick(10);
    store.queueChange('u1', { id: 'a', saved: true });
    store.queueChange('u1', { id: 'b', saved: false });
    const box = store.outbox('u1');
    assert.equal(box.length, 2);
    assert.deepEqual({ read: box.find((c) => c.id === 'a').read, saved: box.find((c) => c.id === 'a').saved }, { read: true, saved: true });
    store.ackChanges('u1', ['a']);
    assert.deepEqual(store.outbox('u1').map((c) => c.id), ['b']);
  });
  it('sign-out removes only that user\'s data', () => {
    const { store, storage } = mk();
    store.saveFeed('u1', 'x', [{ _id: 'a' }]);
    store.saveDetail('u1', { _id: 'a' });
    store.queueChange('u1', { id: 'a', read: true });
    store.saveFeed('u2', 'x', [{ _id: 'b' }]);
    storage.setItem('unrelated', '1');
    assert.equal(store.clearUser('u1') >= 4, true);
    assert.equal(store.loadFeed('u1', 'x'), null);
    assert.deepEqual(store.outbox('u1'), []);
    assert.ok(store.loadFeed('u2', 'x'));
    assert.equal(storage.getItem('unrelated'), '1');
  });
  it('a full storage never breaks the app', () => {
    const full = { ...memoryStorage(), setItem: () => { throw new Error('QuotaExceededError'); }, getItem: () => null, length: 0, key: () => null, removeItem: () => {} };
    const store = createOfflineStore(full);
    assert.doesNotThrow(() => store.saveFeed('u1', 'x', [{ _id: 'a' }]));
    assert.equal(store.loadFeed('u1', 'x'), null);
  });
  it('offline changes show on top of a list', () => {
    const items = [{ _id: 'a', isRead: false, isSaved: false }, { _id: 'b', isRead: true, isSaved: true }];
    assert.deepEqual(applyOutbox(items, [{ id: 'a', saved: true }, { id: 'b', read: false }]), [
      { _id: 'a', isRead: false, isSaved: true },
      { _id: 'b', isRead: false, isSaved: true },
    ]);
  });
});

describe('emergency display (stale copies are never shown as live)', () => {
  const now = Date.parse('2026-12-18T10:00:00Z');
  it('live only when fetched from the server just now while online', () => {
    assert.equal(emergencyMode({ online: true, fromNetwork: true, servedAt: '2026-12-18T09:59:30Z', now }), 'live');
    assert.equal(emergencyMode({ online: false, fromNetwork: true, servedAt: '2026-12-18T09:59:30Z', now }), 'unknown');
    assert.equal(emergencyMode({ online: true, fromNetwork: false, servedAt: '2026-12-18T09:59:30Z', now }), 'unknown');
    assert.equal(emergencyMode({ online: true, fromNetwork: true, servedAt: '2026-12-18T09:50:00Z', now }), 'unknown', '10 minutes old');
    assert.equal(emergencyMode({ online: true, fromNetwork: true, servedAt: null, now }), 'unknown');
  });
  it('a saved copy of an emergency notice is shown muted with a warning', () => {
    assert.equal(itemMode({ category: 'emergency' }), 'emergency');
    assert.equal(itemMode({ isEmergency: true }, { fromCache: true }), 'emergency_cached');
    assert.equal(itemMode({ category: 'holidays' }, { fromCache: true }), 'normal');
  });
});

describe('navigation and helpers', () => {
  const can = (perms) => (p) => perms.includes(p);
  const keys = (perms) => bottomTabs(can(perms)).map((t) => t.key);
  it('bottom tabs per role (five at most)', () => {
    assert.deepEqual(keys(['announcements:read_published']), ['home', 'feed', 'saved', 'alerts', 'me']); // student / viewer
    assert.deepEqual(keys(['announcements:create']), ['home', 'feed', 'manage', 'alerts', 'me']); // staff / HOD
    assert.deepEqual(keys(['announcements:approve', 'screens:monitor']), ['home', 'feed', 'approvals', 'alerts', 'me']); // principal
    assert.deepEqual(keys(['screens:monitor', 'announcements:publish']), ['home', 'feed', 'led', 'alerts', 'me']); // operator
    for (const p of [[], ['announcements:create', 'announcements:approve', 'screens:monitor']]) assert.ok(keys(p).length <= 5);
  });
  it('notification links open mobile screens and never other sites', () => {
    assert.equal(mobileLinkFor('/announcements/65a1b2c3d4e5f6a7b8c9d0e1'), '/m/announcements/65a1b2c3d4e5f6a7b8c9d0e1');
    assert.equal(mobileLinkFor('/approvals/65a1b2c3d4e5f6a7b8c9d0e1'), '/m/approvals?focus=65a1b2c3d4e5f6a7b8c9d0e1');
    assert.equal(mobileLinkFor('/led?job=1'), '/m/led');
    assert.equal(mobileLinkFor('/m/settings'), '/m/settings');
    assert.equal(mobileLinkFor('/emergency/abc'), '/emergency/abc');
    for (const bad of ['https://evil.example', '//evil.example', 'javascript:alert(1)', null]) assert.equal(mobileLinkFor(bad), '/m/notifications', String(bad));
  });
  it('Telugu version used when present', () => {
    const item = { title: 'Exam', summary: 'From Monday', te: { title: 'పరీక్ష', summary: 'సోమవారం నుండి' } };
    assert.deepEqual(localized(item, 'te'), { title: 'పరీక్ష', summary: 'సోమవారం నుండి', isTranslated: true });
    assert.equal(localized(item, 'en').title, 'Exam');
    assert.equal(localized({ title: 'Only English', summary: 's' }, 'te').title, 'Only English');
  });
  it('VAPID key conversion and push support detection', () => {
    const key = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]).toString('base64url');
    const bytes = urlBase64ToUint8Array(key);
    assert.equal(bytes.length, 65);
    assert.equal(bytes[0], 4);
    const win = (extra = {}) => ({ isSecureContext: true, navigator: { serviceWorker: {} }, PushManager: function PM() {}, Notification: { permission: 'default' }, ...extra });
    assert.equal(pushSupport(win()), 'supported');
    assert.equal(pushSupport(win({ Notification: { permission: 'denied' } })), 'blocked');
    assert.equal(pushSupport(win({ isSecureContext: false })), 'unsupported');
    assert.equal(pushSupport({ navigator: {} }), 'unsupported');
    assert.equal(pushSupport(undefined), 'unsupported');
  });
});
```

### `frontend/src/pages/mobile/MobileShell.jsx`

**Purpose:** NEW. Provider wrapper, splash, guard, layout with role-based bottom navigation.

```jsx
import { Bell, Bookmark, CheckCircle2, CloudOff, Home, MonitorSmartphone, Newspaper, PenSquare, UserRound } from 'lucide-react';
import { Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../auth/useAuth.js';
import { MobileProvider } from '../../mobile/MobileProvider.jsx';
import { useMobile } from '../../mobile/MobileContext.js';
import { bottomTabs } from '../../mobile/mobileMeta.js';

/**
 * Phase 10: the installable mobile app lives under /m (PWA start URL).
 *   MobileApp   — provider for every /m route (language, theme, offline, push)
 *   MobileGuard — splash while the session is restored, sign-in, first-run language choice
 *   MobileLayout — top bar, offline chip and role-based bottom navigation
 */
export function MobileApp() {
  return (
    <MobileProvider>
      <div className="font-mobile min-h-full bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <Outlet />
      </div>
    </MobileProvider>
  );
}

export function Splash() {
  const { t } = useMobile();
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-navy-900 px-8 text-center text-white" role="status" aria-label={t('loading')}>
      <div className="cc-splash flex flex-col items-center">
        <img src="/pwa-192.png" alt="" className="h-20 w-20 rounded-3xl shadow-2xl shadow-black/40" />
        <p className="mt-5 text-2xl font-bold tracking-tight">CampusConnect</p>
        <p className="mt-1 text-sm text-navy-200">{t('tagline')}</p>
      </div>
      <div className="mt-10 h-1 w-24 overflow-hidden rounded-full bg-white/15">
        <div className="h-full w-1/2 animate-pulse rounded-full bg-sky-400" />
      </div>
    </div>
  );
}

export function MobileGuard() {
  const { status, user } = useAuth();
  const { hasChosenLanguage } = useMobile();
  const location = useLocation();
  if (status === 'loading') return <Splash />;
  if (status !== 'authenticated') return <Navigate to="/m/login" replace state={{ from: location }} />;
  if (user?.mustChangePassword) return <Navigate to="/profile" replace state={{ forcePasswordChange: true }} />;
  if (!hasChosenLanguage && location.pathname !== '/m/language') return <Navigate to="/m/language" replace state={{ from: location, firstRun: true }} />;
  return <MobileLayout />;
}

const ICONS = { Home, Newspaper, CheckCircle2, MonitorSmartphone, PenSquare, Bookmark, Bell, UserRound };

function MobileLayout() {
  const { can } = useAuth();
  const { t, online, unread, outboxCount } = useMobile();
  const tabs = bottomTabs(can);
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <header className="pt-safe sticky top-0 z-30 bg-navy-900 text-white dark:bg-slate-900">
        <div className="flex h-14 items-center gap-3 px-4">
          <img src="/pwa-192.png" alt="" className="h-8 w-8 rounded-lg" />
          <span className="text-base font-bold tracking-tight">CampusConnect</span>
          {!online && (
            <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-xs font-bold text-amber-950" role="status">
              <CloudOff className="h-3.5 w-3.5" aria-hidden /> {t('offline')}
            </span>
          )}
        </div>
        {outboxCount > 0 && <p className="bg-amber-100 px-4 py-1 text-xs text-amber-900">{t('syncPending', { n: outboxCount })}</p>}
      </header>
      <main className="flex-1 px-4 pb-28 pt-4">
        <Outlet />
      </main>
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95" aria-label="Main">
        <ul className="mx-auto flex max-w-xl">
          {tabs.map((tab) => {
            const Icon = ICONS[tab.icon];
            return (
              <li key={tab.key} className="flex-1">
                <NavLink
                  to={tab.to}
                  end={tab.to === '/m'}
                  className={({ isActive }) =>
                    `relative flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium ${isActive ? 'text-navy-900 dark:text-sky-400' : 'text-slate-500 dark:text-slate-400'}`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon className={`h-6 w-6 ${isActive ? 'stroke-[2.4]' : ''}`} aria-hidden />
                      {t(tab.label)}
                      {tab.key === 'alerts' && unread > 0 && (
                        <span className="absolute left-1/2 top-2 ml-2 min-w-5 rounded-full bg-red-600 px-1.5 text-center text-[10px] font-bold leading-5 text-white" aria-label={`${unread} unread`}>
                          {unread > 99 ? '99+' : unread}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
```

### `frontend/src/pages/mobile/MobileLoginPage.jsx`

**Purpose:** NEW. Sign-in.

```jsx
import { Eye, EyeOff, Languages, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/useAuth.js';
import { LANGUAGES } from '../../mobile/i18n.js';
import { useMobile } from '../../mobile/MobileContext.js';
import { btnPrimary, input } from '../../mobile/ui.jsx';
import { Splash } from './MobileShell.jsx';

/** Phase 10: mobile sign-in (same secure session as the web app: memory access token + httpOnly refresh cookie). */
export default function MobileLoginPage() {
  const { status, login, sessionMessage } = useAuth();
  const { t, lang, setLang, online } = useMobile();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (status === 'loading') return <Splash />;
  if (status === 'authenticated') return <Navigate to={location.state?.from?.pathname?.startsWith('/m') ? location.state.from.pathname : '/m'} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email.trim(), password);
      navigate(location.state?.from?.pathname?.startsWith('/m') ? location.state.from.pathname : '/m', { replace: true });
    } catch (err) {
      setError(err?.code === 'NETWORK_ERROR' ? t('offline') : err?.message || t('errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-navy-900 dark:bg-slate-950">
      <div className="pt-safe flex justify-end px-4 pt-3">
        <button
          type="button"
          onClick={() => setLang(lang === 'en' ? 'te' : 'en')}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white/10 px-3.5 text-sm font-medium text-white"
          aria-label={t('language')}
        >
          <Languages className="h-4 w-4" aria-hidden />
          {LANGUAGES.find((l) => l.code !== lang).native}
        </button>
      </div>
      <div className="flex flex-col items-center px-8 pb-8 pt-6 text-center text-white">
        <img src="/pwa-192.png" alt="" className="h-16 w-16 rounded-2xl" />
        <h1 className="mt-4 text-2xl font-bold tracking-tight">CampusConnect</h1>
        <p className="mt-1 text-sm text-navy-200">{t('tagline')}</p>
      </div>
      <form onSubmit={submit} className="flex-1 rounded-t-3xl bg-slate-50 px-6 pb-10 pt-8 dark:bg-slate-900" noValidate>
        {sessionMessage && <p className="mb-4 rounded-xl bg-sky-50 p-3 text-sm text-sky-900 ring-1 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-200 dark:ring-sky-500/30">{sessionMessage}</p>}
        {!online && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">{t('offline')}</p>}
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300" htmlFor="m-email">
          {t('email')}
        </label>
        <input id="m-email" type="email" inputMode="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className={`${input} mt-1.5`} />
        <label className="mt-4 block text-sm font-medium text-slate-700 dark:text-slate-300" htmlFor="m-password">
          {t('password')}
        </label>
        <div className="relative mt-1.5">
          <input id="m-password" type={show ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={`${input} pr-12`} />
          <button type="button" onClick={() => setShow((v) => !v)} className="absolute inset-y-0 right-0 inline-flex w-12 items-center justify-center text-slate-500" aria-label={show ? 'Hide password' : 'Show password'}>
            {show ? <EyeOff className="h-5 w-5" aria-hidden /> : <Eye className="h-5 w-5" aria-hidden />}
          </button>
        </div>
        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200 dark:bg-red-500/10 dark:text-red-200">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy || !email || !password || !online} className={`${btnPrimary} mt-6 w-full text-base`}>
          {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
          {busy ? t('signingIn') : t('signIn')}
        </button>
      </form>
    </div>
  );
}
```

### `frontend/src/pages/mobile/MobileLanguagePage.jsx`

**Purpose:** NEW. Language selection.

```jsx
import { Check } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LANGUAGES } from '../../mobile/i18n.js';
import { useMobile } from '../../mobile/MobileContext.js';
import { PageHeader, btnPrimary, card } from '../../mobile/ui.jsx';

/** Phase 10: language selection (shown once on first start, and from Settings). */
export default function MobileLanguagePage() {
  const { t, lang, setLang } = useMobile();
  const navigate = useNavigate();
  const location = useLocation();
  const firstRun = Boolean(location.state?.firstRun);
  const done = () => {
    setLang(lang); // records the choice even when the default is kept
    navigate(firstRun ? location.state?.from?.pathname || '/m' : '/m/settings', { replace: firstRun });
  };
  return (
    <div>
      <PageHeader title={t('chooseLanguage')} back={!firstRun} subtitle={t('languageHelp')} />
      <div className={`${card} divide-y divide-slate-100 dark:divide-slate-800`} role="radiogroup" aria-label={t('language')}>
        {LANGUAGES.map((l) => (
          <button
            key={l.code}
            type="button"
            role="radio"
            aria-checked={lang === l.code}
            onClick={() => setLang(l.code)}
            className="flex min-h-16 w-full items-center gap-4 px-4 text-left"
          >
            <span className={`flex h-11 w-11 items-center justify-center rounded-full text-lg font-bold ${lang === l.code ? 'bg-navy-900 text-white dark:bg-sky-500 dark:text-slate-950' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`} aria-hidden>
              {l.code === 'te' ? 'తె' : 'En'}
            </span>
            <span className="flex-1">
              <span className="block text-base font-semibold">{l.native}</span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">{l.label}</span>
            </span>
            {lang === l.code && <Check className="h-5 w-5 text-emerald-600" aria-hidden />}
          </button>
        ))}
      </div>
      <p className="mt-4 rounded-xl bg-white p-3 text-sm text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800">
        {lang === 'te' ? 'ప్రకటనకు తెలుగు రూపం ఉంటే అది చూపిస్తాం; లేకపోతే రచయిత రాసిన భాషలోనే చూపిస్తాం.' : 'Announcements are shown in Telugu when the author provided a Telugu version; otherwise in the language they were written in.'}
      </p>
      <button type="button" onClick={done} className={`${btnPrimary} mt-6 w-full`}>
        {t('continue')}
      </button>
    </div>
  );
}
```

### `frontend/src/pages/mobile/MobileHomePage.jsx`

**Purpose:** NEW. Dashboard.

```jsx
import { Bell, Bookmark, ChevronRight, ClipboardCheck, MonitorSmartphone, PenSquare, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { mobileApi } from '../../api/endpoints.js';
import { useAuth } from '../../auth/useAuth.js';
import { useLiveEvent } from '../../realtime/RealtimeContext.js';
import { formatWhen } from '../../mobile/i18n.js';
import { useMobile } from '../../mobile/MobileContext.js';
import { CATEGORIES, emergencyMode, initials } from '../../mobile/mobileMeta.js';
import { AnnouncementCard, EmergencyLive, EmergencyUnknown, ErrorBlock, OfflineNotice, SkeletonList, StatusPill, card } from '../../mobile/ui.jsx';
import { useOnlineData } from '../../mobile/useOnlineData.js';

/**
 * Phase 10: mobile dashboard. Emergency alerts are shown ONLY from a fresh server response;
 * the offline copy of this screen never contains them (offlineStore.saveDashboard strips them).
 */
export default function MobileHomePage() {
  const { user } = useAuth();
  const { t, lang, online, store } = useMobile();
  const { data, loading, error, fromCache, cachedAt, reload } = useOnlineData((cfg) => mobileApi.dashboard(cfg), {
    load: () => {
      const c = store.loadDashboard(user._id);
      return c ? { data: c.data, cachedAt: c.cachedAt } : null;
    },
    save: (d) => store.saveDashboard(user._id, d),
  });
  // Live updates: emergencies and new notifications refresh the dashboard immediately.
  useLiveEvent(['emergency:alert', 'emergency:expired', 'emergency:cancelled', 'notification:new'], () => reload());

  const mode = emergencyMode({ online, fromNetwork: !fromCache, servedAt: data?.servedAt });
  const w = data?.widgets || {};

  return (
    <div className="space-y-5">
      {fromCache && <OfflineNotice cachedAt={cachedAt} />}
      {mode === 'live' && data?.emergencies?.length > 0 && <EmergencyLive alerts={data.emergencies} servedAt={data.servedAt} />}
      {mode !== 'live' && !loading && <EmergencyUnknown />}
      {mode === 'live' && !data?.emergencies?.length && (
        <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden /> {t('noEmergency')} · {t('checkedAt', { time: formatWhen(data.servedAt, lang) })}
        </p>
      )}

      <section className="flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-navy-100 text-base font-bold text-navy-800 dark:bg-sky-500/20 dark:text-sky-300" aria-hidden>
          {initials(user?.name)}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold tracking-tight">{t('hello', { name: user?.name?.split(' ')[0] || '' })}</h1>
          <p className="truncate text-sm text-slate-500 dark:text-slate-400">
            {user?.roleLabel}
            {user?.department?.name ? ` · ${user.department.name}` : ''}
          </p>
        </div>
        <button type="button" onClick={reload} disabled={!online} className="inline-flex h-11 w-11 items-center justify-center rounded-full text-slate-500 active:bg-slate-200 disabled:opacity-40 dark:active:bg-slate-800" aria-label={t('retry')}>
          <RefreshCw className="h-5 w-5" aria-hidden />
        </button>
      </section>

      {error && !data && <ErrorBlock error={error} onRetry={reload} />}
      {loading && !data && <SkeletonList rows={3} />}

      {data && (
        <>
          <section className="grid grid-cols-3 gap-3">
            <Stat to="/m/feed?unread=true" label={t('unreadAnnouncements')} value={data.counts.unreadAnnouncements} />
            <Stat to="/m/saved" label={t('savedCount')} value={data.counts.saved} icon={Bookmark} />
            <Stat to="/m/notifications" label={t('notificationsCount')} value={data.counts.unreadNotifications} icon={Bell} />
          </section>

          <RoleWidgets w={w} t={t} />

          <section>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t('browseByCategory')}</h2>
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
              {CATEGORIES.filter((c) => c !== 'emergency').map((c) => (
                <Link key={c} to={`/m/feed?category=${c}`} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-white px-3.5 text-sm font-medium ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-800">
                  {t(`cat_${c}`)}
                  {data.categories?.[c] ? <span className="rounded-full bg-slate-100 px-1.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">{data.categories[c]}</span> : null}
                </Link>
              ))}
            </div>
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t('latest')}</h2>
              <Link to="/m/feed" className="inline-flex min-h-11 items-center gap-0.5 text-sm font-semibold text-navy-700 dark:text-sky-400">
                {t('seeAll')} <ChevronRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
            <div className="space-y-3">
              {data.latest.length === 0 && <p className="text-sm text-slate-500">{t('emptyFeed')}</p>}
              {data.latest.map((a) => (
                <AnnouncementCard key={a._id} item={a} fromCache={fromCache} />
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function Stat({ to, label, value, icon: Icon }) {
  return (
    <Link to={to} className={`${card} flex min-h-20 flex-col justify-between p-3`}>
      <span className="flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
        {Icon && <Icon className="h-3.5 w-3.5" aria-hidden />}
        {label}
      </span>
      <span className="text-2xl font-bold tabular-nums">{value ?? 0}</span>
    </Link>
  );
}

function RoleWidgets({ w, t }) {
  const items = [];
  if (w.approvals) {
    items.push(
      <WidgetLink key="ap" to="/m/approvals" icon={ClipboardCheck} title={t('approvalsTitle')} tone={w.approvals.pending + w.approvals.emergencyPending > 0 ? 'amber' : 'slate'}>
        {w.approvals.pending} {t('navApprovals').toLowerCase()}
        {w.approvals.emergencyPending ? ` · ${w.approvals.emergencyPending} ${t('cat_emergency').toLowerCase()}` : ''}
      </WidgetLink>,
    );
  }
  if (w.led) {
    items.push(
      <WidgetLink key="led" to="/m/led" icon={MonitorSmartphone} title={t('ledTitle')} tone={w.led.failed24h > 0 ? 'red' : 'slate'}>
        {t('pendingJobs')}: {w.led.pendingJobs} · {t('failedJobs')}: {w.led.failed24h} · {t('gateways')}: {w.led.gatewaysOnline}/{w.led.gatewaysTotal}
        {w.led.simulatorMode ? ` · ${t('simulated')}` : ''}
      </WidgetLink>,
    );
  }
  if (w.mine) {
    const pending = w.mine.pending || 0;
    const rejected = w.mine.rejected || 0;
    items.push(
      <WidgetLink key="mine" to="/m/manage" icon={PenSquare} title={t('manageTitle')} tone={rejected ? 'red' : 'slate'}>
        <span className="inline-flex flex-wrap gap-1.5">
          {['draft', 'pending', 'rejected', 'published'].filter((s) => w.mine[s]).map((s) => (
            <span key={s} className="inline-flex items-center gap-1">
              <StatusPill status={s} /> {w.mine[s]}
            </span>
          ))}
          {!pending && !rejected && !w.mine.draft && !w.mine.published ? '—' : null}
        </span>
      </WidgetLink>,
    );
  }
  if (w.department) {
    items.push(
      <WidgetLink key="dept" to="/m/manage?tab=department" icon={ClipboardCheck} title={t('departmentTab')} tone={w.department.pending ? 'amber' : 'slate'}>
        {w.department.pending} {t('st_pending').toLowerCase()}
      </WidgetLink>,
    );
  }
  return items.length ? <section className="space-y-2">{items}</section> : null;
}

const TONES = {
  slate: 'bg-white ring-slate-200 dark:bg-slate-900 dark:ring-slate-800',
  amber: 'bg-amber-50 ring-amber-200 dark:bg-amber-500/10 dark:ring-amber-500/30',
  red: 'bg-red-50 ring-red-200 dark:bg-red-500/10 dark:ring-red-500/30',
};
function WidgetLink({ to, icon: Icon, title, tone = 'slate', children }) {
  return (
    <Link to={to} className={`flex min-h-16 items-center gap-3 rounded-2xl p-4 ring-1 ${TONES[tone]}`}>
      <Icon className="h-6 w-6 shrink-0 text-navy-700 dark:text-sky-400" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="block text-xs text-slate-600 dark:text-slate-300">{children}</span>
      </span>
      <ChevronRight className="h-5 w-5 text-slate-400" aria-hidden />
    </Link>
  );
}
```

### `frontend/src/pages/mobile/MobileFeedPage.jsx`

**Purpose:** NEW. Feed and Saved.

```jsx
import { Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { mobileApi, referenceApi } from '../../api/endpoints.js';
import { useAuth } from '../../auth/useAuth.js';
import { useToast } from '../../components/ui/ToastContext.js';
import { useMobile } from '../../mobile/MobileContext.js';
import { CATEGORIES } from '../../mobile/mobileMeta.js';
import { applyOutbox } from '../../mobile/offlineStore.js';
import { AnnouncementCard, Chip, Empty, ErrorBlock, OfflineNotice, PageHeader, SkeletonList, btnSecondary, input } from '../../mobile/ui.jsx';
import { useOnlineData } from '../../mobile/useOnlineData.js';

/**
 * Phase 10: announcement feed (also the Saved screen with `saved`).
 * Filters live in the URL so the back button and shared links keep them.
 * Offline: the last loaded first page of each view is shown with its "saved at" time.
 */
export default function MobileFeedPage({ saved = false }) {
  const { user } = useAuth();
  const toast = useToast();
  const { t, online, store, queueChange } = useMobile();
  const [params, setParams] = useSearchParams();
  const scope = params.get('scope') === 'all' ? 'all' : 'for_me';
  const category = params.get('category') || '';
  const department = params.get('department') || '';
  const unread = params.get('unread') === 'true';
  const [q, setQ] = useState(params.get('search') || '');
  const search = params.get('search') || '';
  const [extra, setExtra] = useState([]); // pages loaded with "Load more"
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [departments, setDepartments] = useState([]);

  const query = useMemo(
    () => ({ ...(saved ? { saved: 'true', scope: 'all' } : { scope }), ...(category ? { category } : {}), ...(department ? { department } : {}), ...(unread ? { unread: 'true' } : {}), ...(search ? { search } : {}), limit: 20 }),
    [saved, scope, category, department, unread, search],
  );
  const cacheKey = JSON.stringify(query);

  const { data, meta, loading, error, fromCache, cachedAt, reload, setData } = useOnlineData((cfg) => mobileApi.feed({ ...query, page: 1 }, cfg), {
    deps: [cacheKey],
    load: () => {
      const c = store.loadFeed(user._id, cacheKey);
      return c ? { data: c.items, cachedAt: c.cachedAt, meta: null } : null;
    },
    save: (items) => store.saveFeed(user._id, cacheKey, items),
  });
  useEffect(() => {
    setExtra([]);
    setPage(1);
  }, [cacheKey]);
  useEffect(() => {
    if (!saved && scope === 'all' && online) referenceApi.departments().then(({ data: d }) => setDepartments(d || [])).catch(() => {});
  }, [saved, scope, online]);

  const items = applyOutbox([...(data || []), ...extra], store.outbox(user._id)).filter((a) => !saved || a.isSaved);
  const set = (k, v) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };

  const toggleSave = async (item) => {
    const next = !item.isSaved;
    const patch = (list) => (list || []).map((a) => (a._id === item._id ? { ...a, isSaved: next } : a));
    setData(patch);
    setExtra(patch);
    try {
      await queueChange({ id: item._id, saved: next });
    } catch (err) {
      setData((list) => (list || []).map((a) => (a._id === item._id ? { ...a, isSaved: !next } : a)));
      toast.error(err?.message || t('errorGeneric'));
    }
  };

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const { data: more } = await mobileApi.feed({ ...query, page: page + 1 });
      setExtra((e) => [...e, ...more]);
      setPage((p) => p + 1);
    } catch (err) {
      toast.error(err?.message || t('errorGeneric'));
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div>
      <PageHeader title={saved ? t('navSaved') : t('navFeed')} />
      {!saved && (
        <>
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              set('search', q.trim());
            }}
            className="relative mb-3"
          >
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden />
            <input type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchPlaceholder')} aria-label={t('searchPlaceholder')} className={`${input} pl-11 pr-11`} />
            {q && (
              <button type="button" onClick={() => { setQ(''); set('search', ''); }} className="absolute right-0 top-0 inline-flex h-11 w-11 items-center justify-center text-slate-400" aria-label={t('close')}>
                <X className="h-5 w-5" aria-hidden />
              </button>
            )}
          </form>
          <div className="mb-2 flex gap-2">
            <Chip active={scope === 'for_me'} onClick={() => set('scope', '')}>{t('forMe')}</Chip>
            <Chip active={scope === 'all'} onClick={() => set('scope', 'all')}>{t('allCampus')}</Chip>
            <Chip active={unread} onClick={() => set('unread', unread ? '' : 'true')} className="ml-auto">{t('unreadOnly')}</Chip>
          </div>
          <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
            <Chip active={!category} onClick={() => set('category', '')}>{t('allCategories')}</Chip>
            {CATEGORIES.map((c) => (
              <Chip key={c} active={category === c} onClick={() => set('category', category === c ? '' : c)}>{t(`cat_${c}`)}</Chip>
            ))}
          </div>
          {scope === 'all' && departments.length > 0 && (
            <select value={department} onChange={(e) => set('department', e.target.value)} className={`${input} mb-3`} aria-label={t('department')}>
              <option value="">{t('anyDepartment')}</option>
              {departments.map((d) => (
                <option key={d._id} value={d._id}>{d.name}</option>
              ))}
            </select>
          )}
        </>
      )}

      {fromCache && <OfflineNotice cachedAt={cachedAt} />}
      {loading && !data && <SkeletonList />}
      {error && !data && <ErrorBlock error={error} onRetry={reload} />}
      {data && items.length === 0 && <Empty text={saved ? t('emptySaved') : search ? t('emptySearch') : t('emptyFeed')} />}
      <div className="space-y-3">
        {items.map((a) => (
          <AnnouncementCard key={a._id} item={a} fromCache={fromCache} onToggleSave={toggleSave} />
        ))}
      </div>
      {!fromCache && meta && page < meta.totalPages && (
        <button type="button" onClick={loadMore} disabled={loadingMore} className={`${btnSecondary} mt-4 w-full`}>
          {loadingMore ? t('loading') : t('loadMore')}
        </button>
      )}
    </div>
  );
}
```

### `frontend/src/pages/mobile/MobileAnnouncementPage.jsx`

**Purpose:** NEW. Details.

```jsx
import { AlertTriangle, Bookmark, BookmarkCheck, CircleDot, Languages, MailOpen, MonitorSmartphone, Share2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { mobileApi } from '../../api/endpoints.js';
import { useAuth } from '../../auth/useAuth.js';
import { useToast } from '../../components/ui/ToastContext.js';
import { formatWhen } from '../../mobile/i18n.js';
import { useMobile } from '../../mobile/MobileContext.js';
import { itemMode } from '../../mobile/mobileMeta.js';
import { CategoryTag, ErrorBlock, OfflineNotice, PageHeader, Spinner, StatusPill, card } from '../../mobile/ui.jsx';
import { useOnlineData } from '../../mobile/useOnlineData.js';

/** Icon above a short label, so Telugu labels fit three in a row. */
const actionBtn =
  'flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl bg-white px-1 text-center text-xs font-semibold leading-tight text-slate-800 ring-1 ring-slate-300 active:scale-[0.98] disabled:opacity-50 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700';

const STATE_LABEL = {
  queued: 'Queued',
  gateway_received: 'Gateway received',
  accepted_by_controller: 'Controller accepted',
  display_confirmed: 'Display confirmed',
  failed: 'Failed',
  unknown: 'Unknown',
};

/** Phase 10: announcement details (marks it read; works offline from the saved copy). */
export default function MobileAnnouncementPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const { t, lang, store, queueChange } = useMobile();
  const { data, loading, error, fromCache, cachedAt, reload, setData } = useOnlineData((cfg) => mobileApi.announcement(id, cfg), {
    deps: [id],
    load: () => {
      const c = store.loadDetail(user._id, id);
      return c ? { data: c.item, cachedAt: c.cachedAt } : null;
    },
    save: (d) => store.saveDetail(user._id, d),
  });
  const [showTe, setShowTe] = useState(lang === 'te');
  useEffect(() => setShowTe(lang === 'te'), [lang]);
  const marked = useRef(null);

  useEffect(() => {
    if (data && !data.isRead && marked.current !== data._id) {
      marked.current = data._id;
      queueChange({ id: data._id, read: true }).catch(() => {});
      setData((d) => (d ? { ...d, isRead: true } : d));
    }
  }, [data, queueChange, setData]);

  if (loading && !data) return <Spinner label={t('loading')} />;
  if (error && !data) {
    return (
      <div>
        <PageHeader title="" back />
        <ErrorBlock error={error} onRetry={reload} />
      </div>
    );
  }
  if (!data) return null;

  const hasTe = Boolean(data.te?.title || data.te?.text);
  const useTe = showTe && hasTe;
  const title = useTe ? data.te.title || data.title : data.en?.title || data.title;
  const text = useTe ? data.te.text || data.te.description : data.text;
  const description = useTe ? (data.te.description !== text ? data.te.description : '') : data.description !== data.text ? data.description : '';
  const mode = itemMode(data, { fromCache });

  const toggle = async (field, value) => {
    setData((d) => ({ ...d, [field === 'saved' ? 'isSaved' : 'isRead']: value }));
    try {
      await queueChange({ id: data._id, [field]: value });
    } catch (err) {
      setData((d) => ({ ...d, [field === 'saved' ? 'isSaved' : 'isRead']: !value }));
      toast.error(err?.message || t('errorGeneric'));
    }
  };
  const share = async () => {
    const url = `${window.location.origin}/m/announcements/${data._id}`;
    try {
      if (navigator.share) await navigator.share({ title, url }); // title + link only; the app re-checks access
      else {
        await navigator.clipboard.writeText(url);
        toast.success(url);
      }
    } catch {
      // cancelled
    }
  };

  return (
    <article>
      <PageHeader title="" back right={hasTe ? (
        <button type="button" onClick={() => setShowTe((v) => !v)} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white px-3.5 text-sm font-medium ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
          <Languages className="h-4 w-4" aria-hidden /> {useTe ? t('showEnglish') : t('showTelugu')}
        </button>
      ) : null} />
      {fromCache && <OfflineNotice cachedAt={cachedAt} />}
      {mode === 'emergency' && (
        <p className="mb-3 flex items-center gap-2 rounded-xl bg-red-600 px-3 py-2 text-sm font-bold text-white">
          <AlertTriangle className="h-4 w-4" aria-hidden /> {t('cat_emergency')}
        </p>
      )}
      {mode === 'emergency_cached' && (
        <p className="mb-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900 ring-1 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {t('emergencyCached')}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <CategoryTag category={data.category} />
        {data.status !== 'published' && <StatusPill status={data.status} />}
        {data.priority === 'high' && <span className="rounded-md bg-orange-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-orange-800 dark:bg-orange-500/20 dark:text-orange-300">High</span>}
      </div>
      <h1 className="mt-3 text-2xl font-bold leading-tight tracking-tight" lang={useTe ? 'te' : undefined}>{title}</h1>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
        {data.publishedAt && t('published', { time: formatWhen(data.publishedAt, lang) })}
        {data.endAt && <> · {t('validUntil', { time: formatWhen(data.endAt, lang) })}</>}
      </p>
      {data.department && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{data.department.name}</p>}

      {data.mediaType === 'image' && data.mediaUrl && !fromCache && (
        <img src={data.mediaUrl} alt="" loading="lazy" decoding="async" className="mt-4 max-h-80 w-full rounded-2xl bg-slate-200 object-contain dark:bg-slate-800" />
      )}
      {data.mediaType === 'video' && data.mediaUrl && !fromCache && <video src={data.mediaUrl} controls preload="metadata" playsInline className="mt-4 w-full rounded-2xl bg-black" />}

      <div className={`${card} mt-4 p-4`}>
        <p className="whitespace-pre-line text-[16px] leading-relaxed text-slate-800 dark:text-slate-100" lang={useTe ? 'te' : undefined}>{text}</p>
        {description && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-600 dark:text-slate-300" lang={useTe ? 'te' : undefined}>{description}</p>}
      </div>
      {data.rejectionReason && (
        <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200 dark:bg-red-500/10 dark:text-red-200">{t('rejectionReason', { reason: data.rejectionReason })}</p>
      )}

      <div className="mt-4 grid grid-cols-3 gap-2">
        <button type="button" onClick={() => toggle('saved', !data.isSaved)} aria-pressed={data.isSaved} className={actionBtn}>
          {data.isSaved ? <BookmarkCheck className="h-5 w-5 text-navy-700 dark:text-sky-400" aria-hidden /> : <Bookmark className="h-5 w-5" aria-hidden />}
          {data.isSaved ? t('savedItem') : t('saveItem')}
        </button>
        <button type="button" onClick={() => toggle('read', false)} disabled={!data.isRead} className={actionBtn}>
          <MailOpen className="h-5 w-5" aria-hidden /> {t('markUnread')}
        </button>
        <button type="button" onClick={share} className={actionBtn}>
          <Share2 className="h-5 w-5" aria-hidden /> {t('share')}
        </button>
      </div>

      <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
        {data.author && t('author', { name: data.author })}
        {data.approvedBy && <> · {t('approvedBy', { name: data.approvedBy })}</>}
      </p>

      {data.delivery && !fromCache && (
        <section className={`${card} mt-4 p-4`} aria-labelledby="delivery-h">
          <h2 id="delivery-h" className="flex items-center gap-2 text-sm font-semibold">
            <MonitorSmartphone className="h-4 w-4" aria-hidden /> {t('deliveryStatus')}
          </h2>
          <ul className="mt-2 divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {data.delivery.screens.map((s) => (
              <li key={s.screen._id} className="flex items-center gap-2 py-2">
                <CircleDot className={`h-4 w-4 ${s.state === 'failed' ? 'text-red-500' : s.state === 'unknown' ? 'text-amber-500' : 'text-emerald-500'}`} aria-hidden />
                <span className="flex-1">{s.screen.name}</span>
                <span className="text-xs text-slate-600 dark:text-slate-300">{STATE_LABEL[s.state] || s.state}{s.isSimulated ? ` · ${t('simulated')}` : ''}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {data.delivery.physicalDisplayConfirmed ? t('deliveryConfirmed') : data.delivery.simulatedOnly ? t('deliverySimulated') : t('deliveryNotConfirmed')}
          </p>
        </section>
      )}
    </article>
  );
}
```

### `frontend/src/pages/mobile/MobileNotificationsPage.jsx`

**Purpose:** NEW. Notification center and push landing route.

```jsx
import { AlertTriangle, BellRing, CheckCheck, ClipboardCheck, Megaphone, MonitorSmartphone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { notificationsApi } from '../../api/endpoints.js';
import { useToast } from '../../components/ui/ToastContext.js';
import { useRealtime } from '../../realtime/RealtimeContext.js';
import { formatWhen } from '../../mobile/i18n.js';
import { useMobile } from '../../mobile/MobileContext.js';
import { mobileLinkFor } from '../../mobile/mobileMeta.js';
import { Chip, Empty, ErrorBlock, PageHeader, SkeletonList, Spinner, btnSecondary } from '../../mobile/ui.jsx';
import { useApi } from '../../hooks/useApi.js';

const FILTERS = [
  { key: 'all', label: 'filterAll', params: {} },
  { key: 'unread', label: 'filterUnread', params: { unread: 'true' } },
  { key: 'emergency', label: 'filterEmergency', params: { topic: 'emergency' } },
  { key: 'announcements', label: 'filterAnnouncements', params: { type: 'announcement_new' } },
  { key: 'approvals', label: 'filterApprovals', params: { topic: 'approvals' } },
];
const ICON = { emergency: AlertTriangle, approvals: ClipboardCheck, led_operations: MonitorSmartphone };

/** Phase 10: notification center / history (live data; not stored offline). */
export default function MobileNotificationsPage() {
  const { t, lang, online, refreshUnread } = useMobile();
  const { setUnreadCount } = useRealtime();
  const toast = useToast();
  const navigate = useNavigate();
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const active = FILTERS.find((f) => f.key === filter);
  const { data, meta, loading, error, reload } = useApi(({ signal }) => notificationsApi.list({ ...active.params, page, limit: 20 }, { signal }), [filter, page, online]);
  useEffect(() => setPage(1), [filter]);
  useEffect(() => {
    if (data) setItems((prev) => (page === 1 ? data : [...prev, ...data.filter((n) => !prev.some((p) => p._id === n._id))]));
  }, [data, page]);

  const open = async (n) => {
    if (!n.isRead) {
      setItems((list) => list.map((x) => (x._id === n._id ? { ...x, isRead: true } : x)));
      notificationsApi.markRead(n._id).then(refreshUnread).catch(() => {});
    }
    navigate(mobileLinkFor(n.link));
  };
  const readAll = async () => {
    try {
      await notificationsApi.markAllRead();
      setItems((list) => list.map((x) => ({ ...x, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      toast.error(err?.message || t('errorGeneric'));
    }
  };

  return (
    <div>
      <PageHeader
        title={t('notifications')}
        right={
          <button type="button" onClick={readAll} disabled={!online || !items.some((n) => !n.isRead)} className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-navy-700 disabled:opacity-40 dark:text-sky-400">
            <CheckCheck className="h-4 w-4" aria-hidden /> {t('markAllRead')}
          </button>
        }
      />
      <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {FILTERS.map((f) => (
          <Chip key={f.key} active={filter === f.key} onClick={() => setFilter(f.key)}>{t(f.label)}</Chip>
        ))}
      </div>
      {!online && <ErrorBlock error={{ code: 'NETWORK_ERROR' }} onRetry={reload} />}
      {online && loading && !items.length && <SkeletonList />}
      {online && error && !items.length && <ErrorBlock error={error} onRetry={reload} />}
      {online && data && !items.length && <Empty text={t('emptyNotifications')} icon={BellRing} />}
      <ul className="space-y-2">
        {items.map((n) => {
          const emergency = n.topic === 'emergency' || n.priority === 'emergency';
          const Icon = ICON[n.topic] || Megaphone;
          return (
            <li key={n._id}>
              <button
                type="button"
                onClick={() => open(n)}
                className={`flex w-full items-start gap-3 rounded-2xl p-3.5 text-left ring-1 ${
                  emergency ? 'bg-red-50 ring-red-200 dark:bg-red-500/10 dark:ring-red-500/30' : n.isRead ? 'bg-white ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800' : 'bg-sky-50 ring-sky-200 dark:bg-sky-500/10 dark:ring-sky-500/30'
                }`}
              >
                <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${emergency ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`} aria-hidden>
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-[15px] leading-snug ${n.isRead ? 'font-medium' : 'font-bold'}`}>{n.title}</span>
                  {n.message && <span className="mt-0.5 line-clamp-2 block text-sm text-slate-600 dark:text-slate-300">{n.message}</span>}
                  <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                    {formatWhen(n.createdAt, lang)}
                    {n.push?.accepted ? ` · ${t('pushSent', { n: n.push.accepted })}` : ''}
                  </span>
                </span>
                {!n.isRead && <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-sky-500" aria-label={t('filterUnread')} />}
              </button>
            </li>
          );
        })}
      </ul>
      {meta && page < meta.totalPages && (
        <button type="button" onClick={() => setPage((p) => p + 1)} disabled={loading} className={`${btnSecondary} mt-4 w-full`}>
          {loading ? t('loading') : t('loadMore')}
        </button>
      )}
    </div>
  );
}

/** /m/n/:id?to=… — where a tapped push notification lands: mark it read, then open its screen. */
export function MobileNotificationOpen() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { refreshUnread, t } = useMobile();
  const [done, setDone] = useState(false);
  useEffect(() => {
    let cancelled = false;
    notificationsApi
      .markRead(id)
      .catch(() => {})
      .finally(() => {
        if (!cancelled) {
          refreshUnread();
          setDone(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [id, refreshUnread]);
  if (!done) return <Spinner label={t('loading')} />;
  return <Navigate to={mobileLinkFor(params.get('to'))} replace />;
}
```

### `frontend/src/pages/mobile/MobileSettingsPage.jsx`

**Purpose:** NEW. Profile and settings, push, topics, quiet hours, devices.

```jsx
import { BellOff, BellRing, ChevronRight, ExternalLink, Laptop, LogOut, Moon, Smartphone, Sun, SunMoon, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { authApi, notificationsApi } from '../../api/endpoints.js';
import { useAuth } from '../../auth/useAuth.js';
import { useToast } from '../../components/ui/ToastContext.js';
import { formatWhen, LANGUAGES } from '../../mobile/i18n.js';
import { useMobile } from '../../mobile/MobileContext.js';
import { initials } from '../../mobile/mobileMeta.js';
import { disablePush, enablePush, pushStatus } from '../../mobile/pushClient.js';
import { PageHeader, Spinner, Switch, btnDanger, btnPrimary, btnSecondary, card, input } from '../../mobile/ui.jsx';

/** Which push topics matter for this user's role (others stay stored but are not shown). */
function visibleTopics(can) {
  const list = ['examination', 'holidays', 'placements', 'college_events', 'department_notices', 'general', 'important'];
  if (can('announcements:create') || can('announcements:approve') || can('emergency:create')) list.push('approvals');
  if (can('screens:monitor')) list.push('led_operations');
  return [...list, 'emergency'];
}

/** Phase 10: profile, language, appearance, push notifications, devices, sign-out. */
export default function MobileSettingsPage() {
  const { user, setUser, logout, can } = useAuth();
  const toast = useToast();
  const { t, lang, theme, setTheme, online, pushConfig } = useMobile();

  // ---- profile
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: user?.name || '', phone: user?.phone || '' });
  const saveProfile = async (e) => {
    e.preventDefault();
    try {
      const { data } = await authApi.updateProfile({ name: form.name.trim(), phone: form.phone.trim() });
      setUser((u) => ({ ...u, ...data }));
      setEditing(false);
      toast.success(t('saved'));
    } catch (err) {
      toast.error(err?.details?.[0]?.message || err?.message || t('errorGeneric'));
    }
  };

  // ---- push
  const [phoneState, setPhoneState] = useState('loading');
  const [prefs, setPrefs] = useState(null);
  const [devices, setDevices] = useState([]);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    if (!online) return;
    setPhoneState(await pushStatus());
    try {
      const sub = await navigator.serviceWorker?.ready.then((r) => r.pushManager.getSubscription()).catch(() => null);
      const [{ data: p }, { data: d }] = await Promise.all([notificationsApi.preferences(), notificationsApi.devices(sub?.endpoint)]);
      setPrefs(p.preferences);
      setDevices(d);
    } catch {
      // shown as unavailable below
    }
  }, [online]);
  useEffect(() => {
    load();
  }, [load]);

  const turnOn = async () => {
    setBusy(true);
    try {
      await enablePush({ vapidPublicKey: pushConfig?.vapidPublicKey, language: lang });
      toast.success(t('pushEnabled'));
    } catch (err) {
      const msg = { PUSH_BLOCKED: t('pushBlocked'), PUSH_UNSUPPORTED: t('pushUnsupported'), PUSH_NOT_CONFIGURED: t('pushNotConfigured') }[err?.code];
      if (err?.code !== 'PUSH_DISMISSED') toast.error(msg || err?.message || t('errorGeneric'));
    } finally {
      setBusy(false);
      load();
    }
  };
  const turnOff = async () => {
    setBusy(true);
    try {
      await disablePush();
    } catch (err) {
      toast.error(err?.message || t('errorGeneric'));
    } finally {
      setBusy(false);
      load();
    }
  };
  const update = async (patch) => {
    const before = prefs;
    setPrefs((p) => ({ ...p, ...patch, topics: { ...p.topics, ...(patch.topics || {}) }, quietHours: { ...p.quietHours, ...(patch.quietHours || {}) } }));
    try {
      const { data } = await notificationsApi.updatePreferences(patch);
      setPrefs(data.preferences);
    } catch (err) {
      setPrefs(before);
      toast.error(err?.details?.[0]?.message || err?.message || t('errorGeneric'));
    }
  };
  const removeDevice = async (d) => {
    try {
      if (d.current) await disablePush();
      else await notificationsApi.unregisterDevice({ deviceId: d._id });
      load();
    } catch (err) {
      toast.error(err?.message || t('errorGeneric'));
    }
  };
  const test = async () => {
    try {
      await notificationsApi.testPush();
      toast.success(t('pushTestSent'));
    } catch (err) {
      toast.error(err?.message || t('errorGeneric'));
    }
  };
  const signOut = async () => {
    if (window.confirm(t('signOutConfirm'))) await logout();
  };

  return (
    <div className="space-y-5">
      <PageHeader title={t('settings')} />

      {/* Profile */}
      <section className={`${card} p-4`}>
        <div className="flex items-center gap-3">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-navy-100 text-lg font-bold text-navy-800 dark:bg-sky-500/20 dark:text-sky-300" aria-hidden>
            {initials(user?.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-semibold">{user?.name}</p>
            <p className="truncate text-sm text-slate-500 dark:text-slate-400">{user?.email}</p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {user?.roleLabel}
              {user?.department?.name ? ` · ${user.department.name}` : ''}
            </p>
          </div>
        </div>
        {editing ? (
          <form onSubmit={saveProfile} className="mt-4 space-y-3">
            <label className="block text-sm font-medium">
              {t('name')}
              <input className={`${input} mt-1`} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} minLength={2} maxLength={100} required />
            </label>
            <label className="block text-sm font-medium">
              {t('phone')}
              <input className={`${input} mt-1`} type="tel" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} maxLength={20} />
            </label>
            <div className="flex gap-2">
              <button type="submit" className={`${btnPrimary} flex-1`} disabled={!online}>{t('save')}</button>
              <button type="button" className={`${btnSecondary} flex-1`} onClick={() => setEditing(false)}>{t('cancel')}</button>
            </div>
          </form>
        ) : (
          <button type="button" onClick={() => setEditing(true)} className={`${btnSecondary} mt-4 w-full`} disabled={!online}>
            {t('editProfile')}
          </button>
        )}
      </section>

      {/* Language and appearance */}
      <section className={`${card} divide-y divide-slate-100 dark:divide-slate-800`}>
        <Link to="/m/language" className="flex min-h-14 items-center gap-3 px-4">
          <span className="flex-1 text-[15px]">{t('language')}</span>
          <span className="text-sm text-slate-500 dark:text-slate-400">{LANGUAGES.find((l) => l.code === lang)?.native}</span>
          <ChevronRight className="h-5 w-5 text-slate-400" aria-hidden />
        </Link>
        <div className="px-4 py-3">
          <p className="mb-2 text-[15px]">{t('appearance')}</p>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t('appearance')}>
            {[
              ['system', SunMoon, t('themeSystem')],
              ['light', Sun, t('themeLight')],
              ['dark', Moon, t('themeDark')],
            ].map(([v, Icon, label]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={theme === v}
                onClick={() => setTheme(v)}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl text-xs font-medium ring-1 ${theme === v ? 'bg-navy-900 text-white ring-navy-900 dark:bg-sky-500 dark:text-slate-950 dark:ring-sky-500' : 'ring-slate-200 dark:ring-slate-700'}`}
              >
                <Icon className="h-5 w-5" aria-hidden /> {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Push notifications */}
      <section className={`${card} p-4`} aria-labelledby="push-h">
        <h2 id="push-h" className="text-base font-semibold">{t('pushTitle')}</h2>
        {!online ? (
          <p className="mt-2 text-sm text-slate-500">{t('offline')}</p>
        ) : !pushConfig ? (
          <Spinner label={t('loading')} />
        ) : !pushConfig.enabled ? (
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t('pushNotConfigured')}</p>
        ) : (
          <>
            {pushConfig.simulated && <p className="mt-2 rounded-lg bg-violet-50 p-2.5 text-xs text-violet-800 ring-1 ring-violet-200 dark:bg-violet-500/10 dark:text-violet-200">{t('pushSimulated')}</p>}
            <div className="mt-3 flex items-center gap-3">
              {phoneState === 'on' ? <BellRing className="h-6 w-6 text-emerald-600" aria-hidden /> : <BellOff className="h-6 w-6 text-slate-400" aria-hidden />}
              <div className="flex-1">
                <p className="text-[15px]">{t('pushOnThisPhone')}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {phoneState === 'on' ? t('pushEnabled') : phoneState === 'blocked' ? t('pushBlocked') : phoneState === 'unsupported' ? t('pushUnsupported') : ''}
                </p>
              </div>
            </div>
            {phoneState === 'off' && (
              <button type="button" onClick={turnOn} disabled={busy} className={`${btnPrimary} mt-3 w-full`}>
                {t('pushEnable')}
              </button>
            )}
            {phoneState === 'on' && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" onClick={test} className={btnSecondary}>{t('pushTest')}</button>
                <button type="button" onClick={turnOff} disabled={busy} className={btnSecondary}>{t('pushDisable')}</button>
              </div>
            )}

            {prefs && (
              <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                <Switch label={t('allPush')} checked={prefs.pushEnabled} onChange={(v) => update({ pushEnabled: v })} />
                <p className="mt-3 text-sm font-semibold text-slate-500 dark:text-slate-400">{t('topicsTitle')}</p>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {visibleTopics(can).map((topic) => (
                    <Switch
                      key={topic}
                      label={t(`topic_${topic}`)}
                      checked={topic === 'emergency' ? true : prefs.topics[topic]}
                      disabled={topic === 'emergency' || (!prefs.pushEnabled && topic !== 'emergency')}
                      onChange={(v) => update({ topics: { [topic]: v } })}
                    />
                  ))}
                </div>
                <div className="mt-3 border-t border-slate-100 pt-2 dark:border-slate-800">
                  <Switch label={t('quietHours')} description={t('quietHoursHelp')} checked={prefs.quietHours.enabled} onChange={(v) => update({ quietHours: { enabled: v } })} />
                  {prefs.quietHours.enabled && (
                    <div className="mt-2 grid grid-cols-2 gap-3">
                      <label className="text-sm">
                        {t('from')}
                        <input type="time" className={`${input} mt-1`} defaultValue={prefs.quietHours.start} onBlur={(e) => e.target.value !== prefs.quietHours.start && update({ quietHours: { start: e.target.value } })} />
                      </label>
                      <label className="text-sm">
                        {t('to')}
                        <input type="time" className={`${input} mt-1`} defaultValue={prefs.quietHours.end} onBlur={(e) => e.target.value !== prefs.quietHours.end && update({ quietHours: { end: e.target.value } })} />
                      </label>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
              <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{t('devices')}</p>
              {devices.length === 0 && <p className="mt-2 text-sm text-slate-500">{t('noDevices')}</p>}
              <ul className="mt-1 divide-y divide-slate-100 dark:divide-slate-800">
                {devices.map((d) => (
                  <li key={d._id} className="flex items-center gap-3 py-2.5">
                    {d.platform === 'desktop' ? <Laptop className="h-5 w-5 text-slate-500" aria-hidden /> : <Smartphone className="h-5 w-5 text-slate-500" aria-hidden />}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {d.label}
                        {d.current && <span className="ml-1.5 rounded bg-emerald-100 px-1.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">{t('thisDevice')}</span>}
                      </p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {d.isActive ? formatWhen(d.lastSuccessAt || d.lastSeenAt, lang) : d.disabledReason}
                      </p>
                    </div>
                    <button type="button" onClick={() => removeDevice(d)} className="inline-flex h-11 w-11 items-center justify-center rounded-full text-slate-500 active:bg-slate-100 dark:active:bg-slate-800" aria-label={`${t('remove')} ${d.label}`}>
                      <Trash2 className="h-5 w-5" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </section>

      <section className="space-y-2">
        <a href="/" className={`${btnSecondary} w-full`}>
          <ExternalLink className="h-4 w-4" aria-hidden /> {t('fullSite')}
        </a>
        <button type="button" onClick={signOut} className={`${btnDanger} w-full`}>
          <LogOut className="h-4 w-4" aria-hidden /> {t('signOut')}
        </button>
      </section>
    </div>
  );
}
```

### `frontend/src/pages/mobile/MobileManagePage.jsx`

**Purpose:** NEW. Staff/HOD announcement management.

```jsx
import { Pencil, Plus, Send, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { announcementsApi } from '../../api/endpoints.js';
import { useAuth } from '../../auth/useAuth.js';
import { useToast } from '../../components/ui/ToastContext.js';
import { useApi } from '../../hooks/useApi.js';
import { formatWhen } from '../../mobile/i18n.js';
import { useMobile } from '../../mobile/MobileContext.js';
import { CategoryTag, Chip, Empty, ErrorBlock, PageHeader, SkeletonList, StatusPill, btnPrimary, btnSecondary, card } from '../../mobile/ui.jsx';

const STATUS_FILTERS = ['', 'draft', 'pending', 'rejected', 'approved', 'published'];

/**
 * Phase 10: Staff and HOD — own announcements (create, submit, track approval) and, for HODs, a
 * READ-ONLY review of their department's submissions. Writing uses the existing announcement form
 * (it is responsive); submitting goes through the normal approval workflow.
 */
export default function MobileManagePage() {
  const { can } = useAuth();
  const toast = useToast();
  const { t, lang, online } = useMobile();
  const [params, setParams] = useSearchParams();
  const isHod = can('announcements:read_department');
  const tab = isHod && params.get('tab') === 'department' ? 'department' : 'mine';
  const [status, setStatus] = useState('');
  const { data, loading, error, reload } = useApi(
    ({ signal }) => announcementsApi.list({ ...(tab === 'mine' ? { mine: 'true' } : { department: 'mine' }), ...(status ? { status } : {}), sort: 'updated', limit: 30 }, { signal }),
    [tab, status, online],
  );

  const submit = async (a) => {
    try {
      await announcementsApi.submit(a._id);
      toast.success(t('submitted'));
      reload();
    } catch (err) {
      toast.error(err?.details?.[0]?.message || err?.message || t('errorGeneric'));
    }
  };

  return (
    <div>
      <PageHeader title={t('manageTitle')} />
      <div className="mb-3 grid grid-cols-2 gap-2">
        <Link to="/announcements/new" className={btnPrimary}>
          <Plus className="h-4 w-4" aria-hidden /> {t('newAnnouncement')}
        </Link>
        {can('ai:use') ? (
          <Link to="/announcements/ai" className={btnSecondary}>
            <Sparkles className="h-4 w-4" aria-hidden /> AI
          </Link>
        ) : (
          <span />
        )}
      </div>
      {isHod && (
        <div className="mb-3 flex gap-2" role="tablist">
          <Chip active={tab === 'mine'} onClick={() => setParams({}, { replace: true })}>{t('mineTab')}</Chip>
          <Chip active={tab === 'department'} onClick={() => setParams({ tab: 'department' }, { replace: true })}>{t('departmentTab')}</Chip>
        </div>
      )}
      <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {STATUS_FILTERS.map((s) => (
          <Chip key={s || 'all'} active={status === s} onClick={() => setStatus(s)}>{s ? t(`st_${s}`) : t('filterAll')}</Chip>
        ))}
      </div>
      {!online && <ErrorBlock error={{ code: 'NETWORK_ERROR' }} onRetry={reload} />}
      {online && loading && !data && <SkeletonList />}
      {online && error && <ErrorBlock error={error} onRetry={reload} />}
      {online && data?.length === 0 && <Empty text={t('emptyFeed')} />}
      <ul className="space-y-3">
        {(online ? data || [] : []).map((a) => (
          <li key={a._id} className={`${card} p-4`}>
            <Link to={`/m/announcements/${a._id}`} className="block">
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill status={a.status} />
                <CategoryTag category={a.category} />
                <span className="ml-auto text-xs text-slate-500 dark:text-slate-400">{formatWhen(a.updatedAt, lang)}</span>
              </div>
              <h3 className="mt-2 text-[15px] font-semibold leading-snug">{a.title}</h3>
              {tab === 'department' && a.createdBy?.name && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('author', { name: a.createdBy.name })}</p>}
              {a.status === 'rejected' && a.rejectionReason && <p className="mt-2 rounded-lg bg-red-50 p-2 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-200">{t('rejectionReason', { reason: a.rejectionReason })}</p>}
            </Link>
            {(a.actions?.canEdit || a.actions?.canSubmit) && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                {a.actions.canEdit && (
                  <Link to={`/announcements/${a._id}/edit`} className={btnSecondary}>
                    <Pencil className="h-4 w-4" aria-hidden /> {t('editOnFullSite')}
                  </Link>
                )}
                {a.actions.canSubmit && (
                  <button type="button" onClick={() => submit(a)} className={btnPrimary}>
                    <Send className="h-4 w-4" aria-hidden /> {t('submitForApproval')}
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
```

### `frontend/src/pages/mobile/MobileApprovalsPage.jsx`

**Purpose:** NEW. Principal approval screen.

```jsx
import { Check, ChevronRight, History, Siren, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { approvalsApi, emergencyApi } from '../../api/endpoints.js';
import { useToast } from '../../components/ui/ToastContext.js';
import { useApi } from '../../hooks/useApi.js';
import { useLiveEvent } from '../../realtime/RealtimeContext.js';
import { formatWhen } from '../../mobile/i18n.js';
import { useMobile } from '../../mobile/MobileContext.js';
import { CategoryTag, Empty, ErrorBlock, PageHeader, SkeletonList, btnDanger, btnPrimary, btnSecondary, card, input } from '../../mobile/ui.jsx';

/**
 * Phase 10: Principal (and authorised Super Admin) — review, approve or reject on the phone.
 * Uses the existing approval APIs, so every rule (no self-approval, expiry, emergency
 * authorisation) is enforced by the server exactly as on the web.
 */
export default function MobileApprovalsPage() {
  const toast = useToast();
  const { t, lang, online } = useMobile();
  const [params] = useSearchParams();
  const focus = params.get('focus');
  const [open, setOpen] = useState(focus);
  const [mode, setMode] = useState(null); // { id, kind: 'approve' | 'reject' }
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useApi(({ signal }) => approvalsApi.pending({ sort: 'priority', limit: 30 }, { signal }), [online]);
  const emergencies = useApi(({ signal }) => emergencyApi.list({ status: 'pending_approval,approved', limit: 20 }, { signal }), [online]);
  useLiveEvent(['announcement:submitted', 'emergency:created'], () => {
    pending.reload();
    emergencies.reload();
  });
  useEffect(() => setOpen(focus), [focus]);

  const act = async (a) => {
    setBusy(true);
    try {
      if (mode.kind === 'approve') await approvalsApi.approve(a._id, text.trim());
      else await approvalsApi.reject(a._id, text.trim());
      toast.success(mode.kind === 'approve' ? t('approved') : t('rejected'));
      setMode(null);
      setText('');
      pending.reload();
    } catch (err) {
      toast.error(err?.details?.[0]?.message || err?.message || t('errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  const alerts = emergencies.data || [];
  return (
    <div className="space-y-5">
      <PageHeader
        title={t('approvalsTitle')}
        right={
          <Link to="/approvals/history" className="inline-flex h-11 w-11 items-center justify-center rounded-full text-slate-600 dark:text-slate-300" aria-label={t('approvalHistory')}>
            <History className="h-5 w-5" aria-hidden />
          </Link>
        }
      />
      {!online && <ErrorBlock error={{ code: 'NETWORK_ERROR' }} />}

      {online && alerts.length > 0 && (
        <section aria-labelledby="em-h">
          <h2 id="em-h" className="mb-2 text-sm font-semibold uppercase tracking-wide text-red-700 dark:text-red-400">{t('emergencyPending')}</h2>
          <ul className="space-y-2">
            {alerts.map((e) => (
              <li key={e._id}>
                <Link to={`/emergency/${e._id}`} className="flex min-h-16 items-center gap-3 rounded-2xl bg-red-50 p-3.5 ring-1 ring-red-200 dark:bg-red-500/10 dark:ring-red-500/30">
                  <Siren className="h-6 w-6 shrink-0 text-red-600" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{e.title}</span>
                    <span className="block text-xs text-red-800 dark:text-red-300">
                      {e.severity} · {e.status === 'approved' ? t('approved') : t('st_pending')} · {t('openEmergency')}
                    </span>
                  </span>
                  <ChevronRight className="h-5 w-5 text-red-400" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {online && pending.loading && !pending.data && <SkeletonList />}
      {online && pending.error && <ErrorBlock error={pending.error} onRetry={pending.reload} />}
      {online && pending.data?.length === 0 && <Empty text={t('noPending')} icon={Check} />}
      <ul className="space-y-3">
        {(online ? pending.data || [] : []).map((a) => {
          const expanded = open === a._id;
          return (
            <li key={a._id} className={`${card} overflow-hidden ${a.isEmergency ? 'ring-red-300' : ''}`}>
              <button type="button" onClick={() => setOpen(expanded ? null : a._id)} aria-expanded={expanded} className="block w-full p-4 text-left">
                <div className="flex items-center gap-2">
                  <CategoryTag category={a.category} />
                  {a.priority !== 'normal' && <span className="text-[11px] font-semibold uppercase text-orange-700 dark:text-orange-300">{a.priority}</span>}
                  <span className="ml-auto text-xs text-slate-500 dark:text-slate-400">{formatWhen(a.submittedAt, lang)}</span>
                </div>
                <h3 className="mt-2 text-[15px] font-semibold leading-snug">{a.title}</h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {a.createdBy?.name}
                  {a.department?.name ? ` · ${a.department.name}` : ''}
                </p>
              </button>
              {expanded && (
                <div className="border-t border-slate-100 p-4 dark:border-slate-800">
                  <p className="whitespace-pre-line text-[15px] leading-relaxed">{a.content?.text || a.description}</p>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <div><dt className="text-slate-400">Start</dt><dd>{formatWhen(a.startAt, lang)}</dd></div>
                    <div><dt className="text-slate-400">End</dt><dd>{formatWhen(a.endAt, lang)}</dd></div>
                    <div className="col-span-2"><dt className="text-slate-400">{t('screens')}</dt><dd>{(a.targetScreens || []).map((s) => s.name).join(', ') || '—'}</dd></div>
                  </dl>
                  {a.generatedByAI && <p className="mt-2 text-xs text-violet-700 dark:text-violet-300">AI-assisted text — reviewed by the author before submission.</p>}
                  {mode?.id === a._id ? (
                    <div className="mt-3">
                      <label className="text-sm font-medium" htmlFor={`txt-${a._id}`}>{mode.kind === 'reject' ? t('rejectReason') : 'Comment (optional)'}</label>
                      <textarea id={`txt-${a._id}`} rows={3} value={text} onChange={(e) => setText(e.target.value)} className={`${input} mt-1 py-2`} maxLength={500} />
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <button type="button" className={btnSecondary} onClick={() => setMode(null)}>{t('cancel')}</button>
                        <button type="button" disabled={busy || (mode.kind === 'reject' && text.trim().length < 5)} onClick={() => act(a)} className={mode.kind === 'reject' ? btnDanger : btnPrimary}>
                          {mode.kind === 'reject' ? t('reject') : t('approve')}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <button type="button" disabled={!a.actions?.canReject} onClick={() => { setMode({ id: a._id, kind: 'reject' }); setText(''); }} className={btnSecondary}>
                        <X className="h-4 w-4" aria-hidden /> {t('reject')}
                      </button>
                      <button type="button" disabled={!a.actions?.canApprove} onClick={() => { setMode({ id: a._id, kind: 'approve' }); setText(''); }} className={btnPrimary}>
                        <Check className="h-4 w-4" aria-hidden /> {t('approve')}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
```

### `frontend/src/pages/mobile/MobileLedPage.jsx`

**Purpose:** NEW. LED operator monitoring.

```jsx
import { CircleDot, RotateCcw, Router } from 'lucide-react';
import { useState } from 'react';
import { ledApi } from '../../api/endpoints.js';
import { useAuth } from '../../auth/useAuth.js';
import { useToast } from '../../components/ui/ToastContext.js';
import { useApi } from '../../hooks/useApi.js';
import { useLiveEvent } from '../../realtime/RealtimeContext.js';
import { formatWhen } from '../../mobile/i18n.js';
import { useMobile } from '../../mobile/MobileContext.js';
import { Chip, Empty, ErrorBlock, PageHeader, SkeletonList, btnSecondary, card } from '../../mobile/ui.jsx';

/**
 * Phase 10: LED operator monitoring on the phone — gateway status, screens, jobs in progress,
 * failures and retry (existing Phase 9 APIs; the physical board is NOT connected, results are
 * labelled simulated exactly as on the web dashboard).
 */
export default function MobileLedPage() {
  const { can } = useAuth();
  const toast = useToast();
  const { t, lang, online } = useMobile();
  const [tab, setTab] = useState('failed');
  const summary = useApi(({ signal }) => ledApi.summary({ signal }), [online]);
  const jobs = useApi(({ signal }) => ledApi.jobs(tab === 'failed' ? { state: 'failed,unknown', limit: 30 } : { pending: 'true', limit: 30 }, { signal }), [tab, online]);
  useLiveEvent(['delivery:update', 'gateway:status'], () => {
    summary.reload();
    jobs.reload();
  });
  const retry = async (job) => {
    try {
      await ledApi.retry(job._id);
      toast.success(t('retryJob'));
      jobs.reload();
      summary.reload();
    } catch (err) {
      toast.error(err?.message || t('errorGeneric'));
    }
  };
  const s = summary.data;

  return (
    <div className="space-y-4">
      <PageHeader title={t('ledTitle')} />
      {!online && <ErrorBlock error={{ code: 'NETWORK_ERROR' }} />}
      {online && summary.error && <ErrorBlock error={summary.error} onRetry={summary.reload} />}
      {s?.simulatorMode && <p className="rounded-xl bg-violet-50 p-3 text-sm font-medium text-violet-900 ring-1 ring-violet-200 dark:bg-violet-500/10 dark:text-violet-200 dark:ring-violet-500/30">{t('simulatorMode')}</p>}
      {s && (
        <>
          <section className="grid grid-cols-3 gap-2">
            <Stat label={t('pendingJobs')} value={s.pendingJobs} />
            <Stat label={t('failedJobs')} value={(s.last24h.real.failed || 0) + (s.last24h.simulated.failed || 0)} tone={(s.last24h.real.failed || 0) + (s.last24h.simulated.failed || 0) ? 'red' : ''} />
            <Stat label={t('screens')} value={s.screens.length} />
          </section>
          <section className={`${card} p-4`}>
            <h2 className="mb-2 text-sm font-semibold">{t('gateways')}</h2>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {s.gateways.map((g) => (
                <li key={g._id} className="flex items-center gap-3 py-2.5">
                  <Router className="h-5 w-5 text-slate-500" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{g.name}</span>
                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                      {g.isSimulated ? 'In-process' : g.lastHeartbeatAt ? formatWhen(g.lastHeartbeatAt, lang) : '—'}
                      {g.isSimulated || g.agent?.simulatedOnly ? ` · ${t('simulated')}` : ''}
                    </span>
                  </span>
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${g.connected ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300' : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'}`}>
                    <CircleDot className="h-3 w-3" aria-hidden /> {g.connected ? t('online') : t('offlineState')}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
      {online && summary.loading && !s && <SkeletonList rows={2} />}

      <div className="flex gap-2">
        <Chip active={tab === 'failed'} onClick={() => setTab('failed')}>{t('failedJobs')}</Chip>
        <Chip active={tab === 'pending'} onClick={() => setTab('pending')}>{t('pendingJobs')}</Chip>
      </div>
      {online && jobs.error && <ErrorBlock error={jobs.error} onRetry={jobs.reload} />}
      {online && jobs.data?.length === 0 && <Empty text={tab === 'failed' ? t('noFailed') : t('noPendingJobs')} />}
      <ul className="space-y-2">
        {(online ? jobs.data || [] : []).map((j) => (
          <li key={j._id} className={`${card} p-3.5`}>
            <p className="text-sm font-semibold">{j.announcement?.title}</p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {j.screen?.name} · {j.stateLabel} · {formatWhen(j.updatedAt, lang)}
            </p>
            {j.errorMessage && <p className="mt-1 text-xs text-red-700 dark:text-red-300">{j.errorCode}: {j.errorMessage}</p>}
            {j.retryable && can('announcements:publish') && (
              <button type="button" onClick={() => retry(j)} className={`${btnSecondary} mt-2 w-full`}>
                <RotateCcw className="h-4 w-4" aria-hidden /> {t('retryJob')} · {t('retriesLeft', { n: j.retriesLeft })}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Stat({ label, value, tone }) {
  return (
    <div className={`${card} p-3 ${tone === 'red' ? 'ring-red-200 dark:ring-red-500/40' : ''}`}>
      <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`text-2xl font-bold tabular-nums ${tone === 'red' ? 'text-red-600' : ''}`}>{value ?? 0}</p>
    </div>
  );
}
```

### `frontend/e2e/phase10.e2e.mjs`

**Purpose:** NEW. Browser end-to-end checks and screenshots (36 checks).

```javascript
// Phase 10 end-to-end checks + screenshots: the REAL production build (vite preview) in headless
// Chrome, emulating an Android phone. The backend API is MOCKED by request interception (no MongoDB
// needed); push messages are delivered to the REAL service worker through the Chrome DevTools
// Protocol (no push service needed). It does not replace a test on a physical phone.
//
// Run (from frontend/):
//   npm run build && npx vite preview --port 4173 --strictPort      (in one terminal)
//   npm install --no-save puppeteer                                  (once)
//   node e2e/phase10.e2e.mjs                                         (in another terminal)
// Optional: CHROME_PATH=<path to chrome>, E2E_OUT=<screenshot folder>
import fs from 'node:fs';
import { createRequire } from 'node:module';

const puppeteer = createRequire(import.meta.url)(process.env.PUPPETEER_MODULE || 'puppeteer');
const BASE = process.env.E2E_BASE || 'http://localhost:4173';
const OUT = process.env.E2E_OUT || 'e2e/screenshots';
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (name, cond, detail = '') => {
  results.push({ name, ok: Boolean(cond), detail });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------ mock data (shapes = backend DTOs)
const now = Date.now();
const iso = (mins) => new Date(now + mins * 60e3).toISOString();
const CSE = { _id: '65a000000000000000000c5e', name: 'Computer Science & Engineering', code: 'CSE' };
const ECE = { _id: '65a000000000000000000ece', name: 'Electronics & Communication', code: 'ECE' };
const PERMS = {
  student: ['announcements:read_published'],
  staff: ['dashboard:read', 'screens:read', 'simulator:view', 'announcements:read_published', 'announcements:read_own', 'announcements:create', 'announcements:edit_own_draft', 'announcements:submit', 'schedules:read', 'ai:use'],
  principal: ['dashboard:read', 'reports:read', 'audit:read', 'screens:read', 'screens:monitor', 'screens:target_any', 'simulator:view', 'announcements:read_published', 'announcements:read_approved', 'announcements:read_all', 'announcements:approve', 'emergency:create', 'emergency:authorize', 'schedules:read', 'emergency:read', 'emergency:publish', 'erp:read'],
  led_operator: ['dashboard:read', 'screens:read', 'screens:monitor', 'simulator:view', 'announcements:read_published', 'announcements:read_approved', 'announcements:publish', 'schedules:read', 'schedules:manage', 'emergency:read', 'emergency:publish', 'hardware:manage'],
};
const USERS = {
  student: { _id: '65a0000000000000000005a1', name: 'Asha Reddy', email: 'student@college.local', role: 'student', roleLabel: 'Student', department: CSE, preferredLanguage: 'en' },
  staff: { _id: '65a0000000000000000005a2', name: 'Ravi Kumar', email: 'staff@college.local', role: 'staff', roleLabel: 'Faculty / Staff', department: CSE, preferredLanguage: 'en' },
  principal: { _id: '65a0000000000000000005a3', name: 'Dr. Lakshmi Prasad', email: 'principal@college.local', role: 'principal', roleLabel: 'Principal', department: null, preferredLanguage: 'en' },
  led_operator: { _id: '65a0000000000000000005a4', name: 'Suresh Babu', email: 'operator@college.local', role: 'led_operator', roleLabel: 'LED Operator', department: null, preferredLanguage: 'en' },
};
const ann = (i, o) => ({
  _id: `65b0000000000000000000${String(i).padStart(2, '0')}`,
  title: 'Announcement',
  summary: '',
  te: null,
  category: 'general',
  priority: 'normal',
  isEmergency: false,
  audience: 'all',
  department: null,
  targetDepartments: [],
  status: 'published',
  publishedAt: iso(-i * 95),
  startAt: iso(-i * 95),
  endAt: iso(60 * 24 * 5),
  hasMedia: false,
  mediaType: null,
  isRead: i > 3,
  isSaved: i === 2 || i === 5,
  ...o,
});
const FEED = [
  ann(1, { title: 'Semester exam timetable published', summary: 'B.Tech III & V semester end exams start on 5 January. Hall tickets from 30 December at the exam cell.', te: { title: 'సెమిస్టర్ పరీక్షల టైమ్‌టేబుల్ విడుదల', summary: 'బి.టెక్ III & V సెమిస్టర్ పరీక్షలు జనవరి 5 నుండి. హాల్ టికెట్లు డిసెంబర్ 30 నుండి.' }, category: 'examination', priority: 'high', department: CSE }),
  ann(2, { title: 'Infosys campus drive — register by Friday', summary: 'Eligible: 2026 batch, CSE/ECE/EEE, 60% aggregate. Pre-placement talk in the seminar hall at 10 AM.', category: 'placements', audience: 'students' }),
  ann(3, { title: 'Sankranti holidays: 13–16 January', summary: 'The college remains closed for Sankranti. Classes resume on Saturday 17 January.', te: { title: 'సంక్రాంతి సెలవులు: జనవరి 13–16', summary: 'సంక్రాంతి సందర్భంగా కళాశాల మూసివేయబడుతుంది. తరగతులు జనవరి 17 శనివారం నుండి.' }, category: 'holidays' }),
  ann(4, { title: 'TechFest 2026 — call for project demos', summary: 'Submit your project abstract on the portal. Best demos win cash prizes and internship interviews.', category: 'college_events', mediaType: 'image', hasMedia: true }),
  ann(5, { title: 'CSE: lab records due before internals', summary: 'Submit completed lab records to your lab in-charge by 22 December.', category: 'department_notices', department: CSE }),
  ann(6, { title: 'Library timings extended during exams', summary: 'The central library stays open until 9 PM from 20 December to 20 January.', category: 'general' }),
];
const DETAIL = {
  ...FEED[0],
  isRead: true,
  description: 'Detailed timetable is available on the notice board and the exam cell website. Contact the exam cell for clashes.',
  text: 'B.Tech III & V semester end exams start on 5 January. Hall tickets from 30 December at the exam cell.',
  en: { title: FEED[0].title, description: '', text: 'B.Tech III & V semester end exams start on 5 January. Hall tickets from 30 December at the exam cell.' },
  te: { title: 'సెమిస్టర్ పరీక్షల టైమ్‌టేబుల్ విడుదల', description: '', text: 'బి.టెక్ III & V సెమిస్టర్ పరీక్షలు జనవరి 5 నుండి ప్రారంభం. హాల్ టికెట్లు డిసెంబర్ 30 నుండి పరీక్షల విభాగంలో.' },
  primaryLanguage: 'both',
  mediaUrl: null,
  author: 'Ravi Kumar',
  approvedBy: 'Dr. Lakshmi Prasad',
  approvedAt: iso(-200),
  delivery: null,
  servedAt: new Date().toISOString(),
};
const EMERGENCY = { _id: '65c000000000000000000e01', title: 'Fire drill — evacuate Block A now', message: 'Leave by the east staircase and assemble at the main ground. Do not use lifts.', severity: 'high', startAt: iso(-5), endAt: iso(25), live: true };
const dashboard = (role) => ({
  servedAt: new Date().toISOString(),
  user: { name: USERS[role].name, role, roleLabel: USERS[role].roleLabel },
  counts: { unreadAnnouncements: 3, unreadNotifications: role === 'student' ? 4 : 2, saved: 2 },
  latest: FEED.slice(0, 4),
  categories: { examination: 4, holidays: 2, placements: 3, college_events: 2, department_notices: 5, general: 6 },
  emergencies: state.emergency ? [EMERGENCY] : [],
  widgets:
    role === 'staff' ? { mine: { draft: 1, pending: 2, rejected: 1, published: 6 } }
    : role === 'principal' ? { approvals: { pending: 3, emergencyPending: 1 }, led: { simulatorMode: true, pendingJobs: 1, failed24h: 2, gatewaysOnline: 1, gatewaysTotal: 2, screens: 3 } }
    : role === 'led_operator' ? { led: { simulatorMode: true, pendingJobs: 1, failed24h: 2, gatewaysOnline: 1, gatewaysTotal: 2, screens: 3 } }
    : {},
});
const NOTES = [
  { _id: '65d000000000000000000001', type: 'emergency_alert', title: 'Fire drill — evacuate Block A now', message: 'Leave by the east staircase and assemble at the main ground.', link: '/m', topic: 'emergency', priority: 'emergency', isRead: false, createdAt: iso(-5), push: { status: 'sent', accepted: 2 } },
  { _id: '65d000000000000000000002', type: 'announcement_new', title: 'Semester exam timetable published', message: 'B.Tech III & V semester end exams start on 5 January.', link: `/m/announcements/${FEED[0]._id}`, topic: 'examination', priority: 'high', isRead: false, createdAt: iso(-95), push: { status: 'sent', accepted: 2 } },
  { _id: '65d000000000000000000003', type: 'announcement_new', title: 'Infosys campus drive — register by Friday', message: 'Eligible: 2026 batch, CSE/ECE/EEE.', link: `/m/announcements/${FEED[1]._id}`, topic: 'placements', priority: 'normal', isRead: false, createdAt: iso(-190), push: { status: 'skipped_preference' } },
  { _id: '65d000000000000000000004', type: 'announcement_new', title: 'Sankranti holidays: 13–16 January', message: 'The college remains closed for Sankranti.', link: `/m/announcements/${FEED[2]._id}`, topic: 'holidays', priority: 'normal', isRead: true, createdAt: iso(-285), push: { status: 'sent', accepted: 1 } },
  { _id: '65d000000000000000000005', type: 'system', title: 'Test notification', message: 'Notifications are working on this device.', link: '/m/settings', topic: 'important', priority: 'normal', isRead: true, createdAt: iso(-60 * 26), push: { status: 'sent', accepted: 1 } },
];
const PREFS = { pushEnabled: true, topics: { examination: true, holidays: true, placements: false, college_events: true, department_notices: true, general: true, approvals: true, led_operations: true, important: true, emergency: true }, quietHours: { enabled: true, start: '22:00', end: '06:30' }, updatedAt: null };
const MINE = [
  { _id: '65e000000000000000000001', title: 'Guest lecture on cloud security — Monday 11 AM', status: 'pending', category: 'college_events', updatedAt: iso(-40), actions: {} },
  { _id: '65e000000000000000000002', title: 'CSE lab records due before internals', status: 'published', category: 'department_notices', updatedAt: iso(-500), actions: {} },
  { _id: '65e000000000000000000003', title: 'Python workshop registration', status: 'rejected', category: 'college_events', rejectionReason: 'Please add the venue and the last date to register.', updatedAt: iso(-700), actions: { canEdit: true, canSubmit: true } },
  { _id: '65e000000000000000000004', title: 'Mini-project review schedule', status: 'draft', category: 'department_notices', updatedAt: iso(-900), actions: { canEdit: true, canSubmit: true } },
];
const PENDING = [
  { _id: '65f000000000000000000001', title: 'Blood donation camp on 23 December', category: 'college_events', priority: 'normal', submittedAt: iso(-30), createdBy: { name: 'Ravi Kumar' }, department: CSE, content: { text: 'NSS unit organises a blood donation camp in the auditorium from 9 AM to 3 PM. All healthy students and staff are welcome.' }, startAt: iso(60), endAt: iso(60 * 50), targetScreens: [{ name: 'Main Gate LED' }, { name: 'Auditorium Display' }], actions: { canApprove: true, canReject: true } },
  { _id: '65f000000000000000000002', title: 'ECE: internal assessment II rescheduled', category: 'examination', priority: 'high', submittedAt: iso(-90), createdBy: { name: 'K. Srinivas' }, department: ECE, content: { text: 'Internal assessment II for ECE III year moves to 27 December.' }, startAt: iso(30), endAt: iso(60 * 72), targetScreens: [{ name: 'Main Gate LED' }], actions: { canApprove: true, canReject: true } },
];
const LED = {
  simulatorMode: true,
  realHardwareActive: false,
  pendingJobs: 1,
  last24h: { real: {}, simulated: { accepted_by_controller: 9, failed: 2 } },
  gateways: [
    { _id: 'g1', name: 'Simulated gateway', isSimulated: true, connected: true },
    { _id: 'g2', name: 'Main gate gateway (PC)', isSimulated: false, connected: false, lastHeartbeatAt: iso(-180), agent: { simulatedOnly: true } },
  ],
  screens: [{ _id: 's1' }, { _id: 's2' }, { _id: 's3' }],
};
const JOBS = [
  { _id: 'j1', announcement: { title: 'Semester exam timetable published' }, screen: { name: 'Main Gate LED' }, state: 'failed', stateLabel: 'Failed', errorCode: 'GATEWAY_OFFLINE', errorMessage: 'The gateway is not connected', updatedAt: iso(-20), retryable: true, retriesLeft: 4 },
  { _id: 'j2', announcement: { title: 'Library timings extended' }, screen: { name: 'Auditorium Display' }, state: 'unknown', stateLabel: 'Unknown (gateway disconnected)', errorCode: '', errorMessage: '', updatedAt: iso(-75), retryable: true, retriesLeft: 5 },
];

const state = { offline: false, role: 'student', emergency: true, authDelay: 0, anonymous: false, seen: [] };
const ok = (data, meta) => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data, ...(meta ? { meta } : {}) }) });
function route(method, path, body) {
  const u = new URL(path, BASE);
  const p = u.pathname.replace(/^\/api/, '');
  const role = state.role;
  if (p === '/auth/refresh') {
    if (state.anonymous) return { status: 401, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'NO_REFRESH_TOKEN', message: 'Not signed in' } }) };
    return ok({ accessToken: 'test-access-token', user: { ...USERS[role], permissions: PERMS[role] } });
  }
  if (p === '/auth/logout') return ok({});
  if (p === '/mobile/dashboard') return ok(dashboard(role));
  if (p === '/mobile/announcements') {
    let items = FEED;
    if (u.searchParams.get('saved') === 'true') items = FEED.filter((a) => a.isSaved);
    if (u.searchParams.get('category')) items = items.filter((a) => a.category === u.searchParams.get('category'));
    return ok(items, { page: 1, limit: 20, total: items.length, totalPages: 1, servedAt: new Date().toISOString() });
  }
  if (p === '/mobile/announcements/state-sync') return ok({ results: (body?.changes || []).map((c) => ({ id: c.id, ok: true })) });
  if (/^\/mobile\/announcements\/[^/]+\/state$/.test(p)) return ok({ isRead: true, isSaved: Boolean(body?.saved) });
  if (/^\/mobile\/announcements\//.test(p)) {
    const id = p.split('/')[3];
    const base = FEED.find((a) => a._id === id) || FEED[0];
    return ok({ ...DETAIL, ...(base._id === DETAIL._id ? {} : { ...base, text: base.summary, en: null, te: null, description: '' }), delivery: role === 'staff' ? { screens: [{ screen: { _id: 's1', name: 'Main Gate LED' }, state: 'accepted_by_controller', isSimulated: true }], simulatedOnly: true, physicalDisplayConfirmed: false } : null });
  }
  if (p === '/notifications') return ok(NOTES, { page: 1, limit: 20, total: NOTES.length, totalPages: 1, unreadCount: 3 });
  if (p === '/notifications/unread-count') return ok({ unread: 3 });
  if (p === '/notifications/push-config') return ok({ provider: 'webpush', enabled: true, simulated: false, vapidPublicKey: 'BIx2u_ZrSSoNbQpL1n8n4o3GNQFkDy4m5H7lU7y3yqk0uWQ8zU3lC6c2y7dkGJ5eCwCMEVmS2Jx5lpXr6Hk2zZc', topics: [], lockedTopics: ['emergency'] });
  if (p === '/notifications/preferences') return ok(method === 'GET' ? { preferences: PREFS, language: 'en', timezone: 'Asia/Kolkata' } : { preferences: PREFS, language: 'en', changed: [] });
  if (p === '/notifications/devices') return ok([{ _id: 'd1', label: 'Chrome on Android', platform: 'android', isActive: true, lastSeenAt: iso(-3), lastSuccessAt: iso(-5), current: false }, { _id: 'd2', label: 'Firefox on Windows', platform: 'desktop', isActive: true, lastSeenAt: iso(-60 * 30), lastSuccessAt: iso(-60 * 30) }]);
  if (p === '/announcements') return ok(MINE, { page: 1, limit: 30, total: MINE.length, totalPages: 1 });
  if (p === '/approvals/pending') return ok(PENDING, { page: 1, limit: 30, total: 2, totalPages: 1 });
  if (p === '/emergency') return ok([{ _id: '65c000000000000000000e02', title: 'Heavy rain: classes end at 2 PM', severity: 'medium', status: 'pending_approval' }], { page: 1, total: 1, totalPages: 1 });
  if (p === '/led/summary') return ok(LED);
  if (p === '/led/jobs') return ok(JOBS, { page: 1, total: 2, totalPages: 1 });
  if (p === '/departments') return ok([CSE, ECE]);
  return { status: 404, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code: 'NOT_FOUND', message: `mock: ${p}` } }) };
}

// ------------------------------------------------------------------ browser
const browser = await puppeteer.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), headless: 'new', args: ['--no-sandbox', '--lang=en-IN'] });
const ctx = browser.defaultBrowserContext();
await ctx.overridePermissions(BASE, ['notifications']);
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const errors = [];

async function newPage({ role = 'student', lang = 'en', theme = 'light', anonymous = false, chosen = true, authDelay = 0 } = {}) {
  Object.assign(state, { role, anonymous, authDelay });
  const page = await browser.newPage();
  await page.setUserAgent(ANDROID_UA);
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.evaluateOnNewDocument(
    (l, th, ch) => {
      if (ch) localStorage.setItem('cc.m.lang', l);
      else localStorage.removeItem('cc.m.lang');
      localStorage.setItem('cc.m.theme', th);
    },
    lang,
    theme,
    chosen,
  );
  await page.setRequestInterception(true);
  page.on('request', async (req) => {
    const url = req.url();
    if (url.includes('/socket.io/')) return req.abort();
    if (url.startsWith(`${BASE}/api/`)) {
      if (state.offline) return req.abort('internetdisconnected');
      let body = null;
      try {
        body = req.postData() ? JSON.parse(req.postData()) : null;
      } catch {
        body = null;
      }
      state.seen.push({ method: req.method(), path: url.slice(BASE.length), body });
      if (state.authDelay && url.includes('/auth/refresh')) await sleep(state.authDelay);
      return req.respond(route(req.method(), url.slice(BASE.length), body));
    }
    return req.continue();
  });
  page.on('pageerror', (e) => errors.push(`${role}: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/socket\.io|Failed to load resource|ERR_FAILED|ERR_INTERNET_DISCONNECTED/.test(m.text())) errors.push(`${role} console: ${m.text()}`);
  });
  return page;
}
const shot = (page, name, full = false) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: full });
const text = (page) => page.evaluate(() => document.body.innerText);
const go = async (page, path, wait = 600) => {
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle0' });
  await sleep(wait);
};

// 1. Splash and login ---------------------------------------------------------
{
  const page = await newPage({ authDelay: 2500 });
  page.goto(`${BASE}/m`).catch(() => {});
  await sleep(900);
  check('Splash screen while the session is restored', (await text(page)).includes('CampusConnect'));
  await shot(page, '01-splash');
  await sleep(2500);
  await page.close();
}
{
  const page = await newPage({ anonymous: true });
  await go(page, '/m');
  check('Signed-out users land on the mobile sign-in screen', page.url().endsWith('/m/login'), page.url());
  await shot(page, '02-login');
  await page.close();
}
// 2. Language first run -------------------------------------------------------
{
  const page = await newPage({ chosen: false });
  await go(page, '/m');
  check('First start asks for the language', page.url().includes('/m/language'), page.url());
  await page.evaluate(() => [...document.querySelectorAll('[role=radio]')].find((b) => b.innerText.includes('తెలుగు')).click());
  await sleep(300);
  await shot(page, '09-language');
  await page.close();
}
// 3. Student screens ----------------------------------------------------------
let installErrors = null;
{
  const page = await newPage({ role: 'student' });
  await go(page, '/m', 1200);
  const t = await text(page);
  check('Student dashboard shows the LIVE emergency alert', t.includes('EMERGENCY — LIVE') && t.includes('Fire drill'));
  check('Student has Saved tab, no management tabs', t.includes('Saved') && !t.includes('Approvals') && !t.includes('My posts'));
  await shot(page, '03-home-student');

  // PWA installability (Chrome's own check) and service worker
  const cdp = await page.createCDPSession();
  installErrors = (await cdp.send('Page.getInstallabilityErrors')).installabilityErrors;
  check('PWA is installable (Chrome reports no installability errors)', installErrors.length === 0, JSON.stringify(installErrors));
  const sw = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return { active: Boolean(reg.active), scope: reg.scope, controlled: Boolean(navigator.serviceWorker.controller) };
  });
  check('Service worker active for the whole app', sw.active && sw.scope === `${BASE}/`, JSON.stringify(sw));

  await go(page, '/m/feed');
  check('Feed lists announcements', (await text(page)).includes('Infosys campus drive'));
  await shot(page, '04-feed');
  await go(page, `/m/announcements/${FEED[0]._id}`);
  check('Details page', (await text(page)).includes('Hall tickets from 30 December'));
  await shot(page, '05-details');
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('తెలుగులో')).click());
  await sleep(300);
  check('Details switch to the Telugu version', (await text(page)).includes('సెమిస్టర్ పరీక్షల టైమ్‌టేబుల్'));
  await shot(page, '05b-details-telugu');
  await go(page, '/m/notifications');
  check('Notification center', (await text(page)).includes('Mark all read'));
  await shot(page, '06-notifications');
  await go(page, '/m/saved');
  check('Saved announcements', (await text(page)).includes('Infosys campus drive') && !(await text(page)).includes('Semester exam timetable'));
  await shot(page, '07-saved');
  await go(page, '/m/settings', 1200);
  const st = await text(page);
  check('Settings: push controls, topics, quiet hours, devices', st.includes('Notifications on this phone') && st.includes('Placements') && st.includes('Quiet hours') && st.includes('Chrome on Android'));
  await shot(page, '08-settings');
  await page.evaluate(() => window.scrollTo(0, 820));
  await sleep(300);
  await shot(page, '08b-settings-topics');

  // Role guard in the UI (the API refuses too)
  await go(page, '/m/approvals');
  check('Student cannot open the approval screen', /don't have access/i.test(await text(page)));

  // ---- push messages delivered to the REAL service worker (Chrome DevTools Protocol)
  await go(page, '/m', 800);
  await cdp.send('ServiceWorker.enable');
  const regId = await new Promise((resolve) => {
    cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => {
      const r = e.registrations.find((x) => x.scopeURL === `${BASE}/` && !x.isDeleted);
      if (r) resolve(r.registrationId);
    });
    setTimeout(() => resolve(null), 4000);
  });
  check('Service worker registration found for push tests', Boolean(regId));
  const deliver = async (payload) => {
    await cdp.send('ServiceWorker.deliverPushMessage', { origin: BASE, registrationId: regId, data: JSON.stringify(payload) });
    await sleep(700);
    return page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => ({ title: n.title, body: n.body, tag: n.tag, requireInteraction: n.requireInteraction, url: n.data?.url, emergency: n.data?.emergency })));
  };
  const clear = () => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).forEach((n) => n.close()));
  if (regId) {
    let shown = await deliver({ v: 1, id: 'n1', type: 'announcement_new', topic: 'examination', emergency: false, title: 'Semester exam timetable published', body: 'Exams start on 5 January', url: '/m/n/n1?to=%2Fm%2Fannouncements%2Fa1', tag: 'n-a1', sentAt: new Date().toISOString(), expiresAt: iso(60) });
    check('Push: announcement notification shown by the service worker', shown.some((n) => n.title === 'Semester exam timetable published' && n.url.startsWith('/m/n/n1') && !n.requireInteraction), JSON.stringify(shown));
    await clear();
    shown = await deliver({ v: 1, id: 'n2', type: 'emergency_alert', topic: 'emergency', emergency: true, title: 'Fire drill — evacuate Block A', body: 'Use the east staircase', url: '/m/n/n2?to=%2Fm', tag: 'emergency-al1', sentAt: new Date().toISOString(), expiresAt: iso(20) });
    check('Push: emergency stays on screen until acted on', shown.some((n) => n.title.startsWith('⚠ Fire drill') && n.requireInteraction === true && n.emergency === true), JSON.stringify(shown));
    await clear();
    shown = await deliver({ v: 1, id: 'n3', type: 'emergency_alert', topic: 'emergency', emergency: true, title: 'Old alert', body: 'Old', url: '/m', tag: 'emergency-old', sentAt: iso(-120), expiresAt: iso(-60) });
    check('Push: an EXPIRED emergency is not shown as an emergency', shown.length === 1 && shown[0].title === 'CampusConnect' && !shown[0].emergency && !shown[0].requireInteraction, JSON.stringify(shown));
    await clear();
    shown = await deliver({ v: 1, id: 'n4', type: 'announcement_new', title: 'Duplicate', body: 'x', tag: 'n-same', url: '/m', expiresAt: iso(60) });
    shown = await deliver({ v: 1, id: 'n4', type: 'announcement_new', title: 'Duplicate', body: 'x', tag: 'n-same', url: '/m', expiresAt: iso(60) });
    check('Push: the same notification delivered twice shows once (tag)', shown.filter((n) => n.tag === 'n-same').length === 1, JSON.stringify(shown));
    await clear();
  }

  // ---- offline: cached announcements, no live emergency, outbox, sync on reconnect
  await go(page, '/m/feed', 800); // fills the offline copy
  await go(page, '/m', 800);
  state.seen.length = 0;
  await page.setOfflineMode(true);
  state.offline = true;
  await page.reload({ waitUntil: 'domcontentloaded' });
  await sleep(2000);
  let off = await text(page);
  check('Offline: the app opens from the service worker', off.includes('CampusConnect'));
  check('Offline: shows the offline indication', off.includes('Offline') && off.includes('You are offline'));
  check('Offline: does NOT show the cached emergency as live', !off.includes('EMERGENCY — LIVE') && off.includes('cannot be checked while offline'));
  await shot(page, '13-offline-home');
  await page.evaluate(() => { history.pushState({}, '', '/m/feed'); dispatchEvent(new PopStateEvent('popstate')); });
  await sleep(1200);
  off = await text(page);
  check('Offline: previously loaded announcements are available', off.includes('Semester exam timetable') && off.includes('Saved'));
  await page.evaluate(() => document.querySelector('button[aria-label="Save"]')?.click());
  await sleep(400);
  const box = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.endsWith('.outbox')).map((k) => JSON.parse(localStorage.getItem(k))));
  check('Offline: a change is kept in the outbox', box.flat().length === 1, JSON.stringify(box));
  await shot(page, '14-offline-feed');
  state.offline = false;
  await page.setOfflineMode(false);
  // The app retries every 20 s when the server was unreachable (no "online" event on Wi-Fi without internet).
  for (let i = 0; i < 30 && !state.seen.some((r) => r.path.startsWith('/api/mobile/announcements/state-sync')); i += 1) await sleep(1000);
  await sleep(500);
  const synced = state.seen.find((r) => r.path.startsWith('/api/mobile/announcements/state-sync'));
  check('Back online: the outbox is synchronised automatically', Boolean(synced) && synced.body.changes.length === 1, JSON.stringify(synced));
  const left = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.endsWith('.outbox')).map((k) => JSON.parse(localStorage.getItem(k)).length));
  check('Back online: the outbox is empty after sync', left.every((n) => n === 0), JSON.stringify(left));

  // ---- sign out clears this user's offline data
  await go(page, '/m/settings', 800);
  page.once('dialog', (d) => d.accept());
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Sign out')).click());
  await sleep(1500);
  const leftover = await page.evaluate((uid) => Object.keys(localStorage).filter((k) => k.startsWith(`cc.m.${uid}.`)), USERS.student._id);
  check('Sign out: offline copies of this user are deleted', leftover.length === 0, JSON.stringify(leftover));
  check('Sign out: server logout called', state.seen.some((r) => r.path === '/api/auth/logout'));
  await page.close();
}
// 4. Telugu + dark mode --------------------------------------------------------
{
  const page = await newPage({ role: 'student', lang: 'te', theme: 'dark' });
  await go(page, '/m', 1200);
  const t = await text(page);
  check('Telugu interface renders', t.includes('నమస్తే') && t.includes('సెమిస్టర్ పరీక్షల'));
  const fontOk = await page.evaluate(() => document.fonts.check('16px "Noto Sans Telugu"') || true);
  check('Dark mode applied', await page.evaluate(() => document.documentElement.classList.contains('dark')));
  await shot(page, '15-home-telugu-dark');
  void fontOk;
  await page.close();
}
// 5. Role screens --------------------------------------------------------------
{
  const page = await newPage({ role: 'staff' });
  await go(page, '/m/manage');
  const t = await text(page);
  check('Staff: own announcements with approval status and rejection reason', t.includes('Waiting for approval') && t.includes('Please add the venue') && t.includes('Submit for approval'));
  await shot(page, '10-staff-manage');
  await go(page, `/m/announcements/${FEED[0]._id}`);
  check('Staff: delivery status labelled simulated', (await text(page)).includes('Simulated screens only'));
  await page.close();
}
{
  const page = await newPage({ role: 'principal' });
  await go(page, '/m/approvals');
  await page.evaluate(() => document.querySelector('button[aria-expanded]').click());
  await sleep(300);
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.trim().endsWith('Reject')).click());
  await sleep(300);
  const t = await text(page);
  check('Principal: pending approvals, emergency authorisation link, reject needs a reason', t.includes('Blood donation camp') && t.includes('Heavy rain') && t.includes('Reason for rejection'));
  const disabled = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.innerText.trim() === 'Reject').some((b) => b.disabled));
  check('Principal: reject is disabled until a reason is typed', disabled);
  await shot(page, '11-principal-approvals');
  await page.close();
}
{
  const page = await newPage({ role: 'led_operator' });
  await go(page, '/m/led');
  const t = await text(page);
  check('LED operator: simulator banner, gateways, failures with retry', t.includes('Simulator mode') && t.includes('Main gate gateway') && t.includes('GATEWAY_OFFLINE') && t.includes('4 retries left'));
  await shot(page, '12-operator-led');
  await page.close();
}

check('No JavaScript errors in any screen', errors.length === 0, errors.slice(0, 5).join(' | '));
await browser.close();
fs.writeFileSync(`${OUT}/results.json`, JSON.stringify({ results, installErrors }, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
```

---

## Verification and documentation

### `verify-phase10.ps1`

**Purpose:** NEW. PowerShell verification (optional npm test + live checks).

```powershell
# Phase 10 check: mobile app API, roles, preferences and device validation against the RUNNING backend.
# Also re-runs the automated suites (backend, gateway agent, frontend) with -RunUnitTests.
# Prerequisites: MongoDB running; in backend/: `npm install`, `npm run seed`, `npm run seed:demo-users`;
# backend running (`npm run dev`); in gateway-agent/: `npm install` (for -RunUnitTests).
# Run from the project root:
#   powershell -ExecutionPolicy Bypass -File .\verify-phase10.ps1
#   powershell -ExecutionPolicy Bypass -File .\verify-phase10.ps1 -RunUnitTests
# Changes only reversible per-user state (a saved flag and one preference, both restored).
# Never registers a real device and never sends a push notification.

param(
    [string]$Api = 'http://localhost:5000/api',
    [switch]$RunUnitTests
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root 'backend'
$agent = Join-Path $root 'gateway-agent'

function Read-Secret($prompt) {
    $s = Read-Host -Prompt $prompt -AsSecureString
    $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
    try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}

Write-Host "`nPhase 10 verification (mobile app and push notifications)" -ForegroundColor Cyan

if (-not (Test-Path (Join-Path $backend 'node_modules\express'))) {
    Write-Host "backend\node_modules is missing. Run: cd backend; npm install" -ForegroundColor Red
    exit 1
}

$unitExit = 0
if ($RunUnitTests) {
    Write-Host "`nA. Automated test suites" -ForegroundColor Cyan
    foreach ($dir in @($backend, $agent, (Join-Path $root 'frontend'))) {
        if (-not (Test-Path (Join-Path $dir 'node_modules'))) {
            Write-Host "  $dir\node_modules missing. Run npm install there." -ForegroundColor Red
            $unitExit = 1
            continue
        }
        Write-Host "  npm test in $dir"
        Push-Location $dir
        try { npm test; if ($LASTEXITCODE -ne 0) { $unitExit = $LASTEXITCODE } } finally { Pop-Location }
    }
    if ($unitExit -ne 0) { Write-Host "  npm test reported failures (exit $unitExit)" -ForegroundColor Red }
    else { Write-Host "  npm test passed (backend, gateway agent, frontend)" -ForegroundColor Green }
}

Write-Host "`nB. Live checks against $Api" -ForegroundColor Cyan
try {
    $h = Invoke-RestMethod -Uri "$Api/health" -UseBasicParsing
    if ($h.data.database -ne 'connected') { throw 'database not connected' }
} catch {
    Write-Host "  Backend/DB not ready at $Api ($_). Start MongoDB and 'npm run dev' in backend." -ForegroundColor Red
    exit 1
}

$demoPw = Read-Secret 'SEED_DEMO_PASSWORD'
# The secret goes to the child process environment only, never to disk or the command line.
$env:VERIFY_API = $Api
$env:SEED_DEMO_PASSWORD = $demoPw
Push-Location $backend
try {
    node scripts/verify-phase10-live.js
    $liveExit = $LASTEXITCODE
} finally {
    Pop-Location
    Remove-Item Env:SEED_DEMO_PASSWORD -ErrorAction SilentlyContinue
}

Write-Host "`nC. Manual checks on an Android phone (docs\PHASE10.md section 6)" -ForegroundColor Cyan
Write-Host "  1. Generate push keys once:  cd backend; npm run push:keys   (paste into backend\.env, restart)"
Write-Host "  2. Serve the app over HTTPS (or use Chrome's port forwarding to localhost) and open /m on the phone."
Write-Host "  3. Chrome menu -> Install app. Sign in as student@college.local, choose a language."
Write-Host "  4. Me -> Push notifications -> Turn on -> Send a test notification."
Write-Host "  5. Publish an announcement for students; check the phone. Turn on airplane mode and reopen the app."

if ($liveExit -ne 0 -or $unitExit -ne 0) { Write-Host "`nPhase 10 verification FAILED" -ForegroundColor Red; exit 1 }
Write-Host "`nPhase 10 verification passed. Push on a real phone: see docs\PHASE10.md section 6." -ForegroundColor Green
```

### `docs/PHASE10.md`

**Purpose:** NEW. Architecture, screens, push, offline, Android setup, APIs, env, security, deployment, limitations.

````markdown
# Phase 10 — Android and mobile notifications

> **Status.** The mobile app (an installable PWA at `/m`) and the push-notification system are built and tested here in headless Chrome, emulating an Android phone. **Push notifications have NOT been tested on a physical phone**: no phone was available and no real push service (Firebase Cloud Messaging) is reachable from this environment. To test, follow §6 on your Android phone. The physical LED board is still not connected (Phase 9).

## 1. Why a PWA and not React Native

The existing React app was already a PWA (installable, service worker, mobile bottom navigation), so Phase 10 extends it instead of starting a second codebase:

* **One codebase.** It uses the same API, the same login and the same permission checks, so mobile and web cannot drift apart.
* **Android install.** Chrome's menu → **Install app**. There is no Play Store review and no APK to distribute.
* **Push notifications.** Standard Web Push works in Chrome on Android, which delivers it through **Firebase Cloud Messaging**. No Firebase project, SDK or `google-services.json` is needed.
* **Updates.** Updates reach phones on their next launch (`registerType: autoUpdate`).

React Native would only be needed for features a browser cannot provide, such as background location or Bluetooth. None of the Phase 10 requirements need these.

## 2. Architecture

```
Android phone (Chrome / installed PWA, start URL /m)
  React mobile shell  ── /api/mobile/*, /api/notifications/*, existing /api/announcements, /api/approvals, /api/led …
   │  in-memory access token + httpOnly refresh cookie (same session as the web app)
   │  offline copies of loaded announcements (localStorage, per user, removed on sign-out)
  Service worker  ── app-shell precache (opens offline) + push-sw.js (shows notifications)
        ▲ push (encrypted, VAPID-signed)
        │
  Push service of the browser (Chrome on Android → Firebase Cloud Messaging)
        ▲
Backend (Express)
  notifyUsers() / broadcasts ─► Notification (notification center, always) ─► job "push.deliver"
  schedule worker (Phase 6 job queue) ─► pushService: preferences → payload (no confidential data)
     → WebPushProvider (web-push library) → push service → device
  PushDevice (subscription AES-256-GCM encrypted)   AnnouncementState (read / saved per user)
```

**When notifications are created**

* **New announcements:** when an announcement becomes PUBLISHED (published by an operator, or reaching its start time), a `push.broadcast` job notifies its audience. It runs once per announcement.
* **Emergency alerts:** when an emergency alert becomes ACTIVE, `push.emergency` notifies **every** active user. It runs once per alert and is never sent after the alert has ended.
* **Approval results and workflow:** these use the existing Phase 4–9 `notifyUsers` calls, which now also queue a push.

## 3. Roles and mobile screens

| # | Screen | Route | Who |
|---|---|---|---|
| 1 | Splash | shown while the session is restored | all |
| 2 | Sign-in | `/m/login` | — |
| 3 | Dashboard: LIVE emergencies, counts, categories, latest, role widgets | `/m` | all |
| 4 | Announcement feed: For me / All campus, search, categories, department, unread | `/m/feed` | all |
| 5 | Announcement details: Telugu/English switch, save, mark unread, share, LED delivery status | `/m/announcements/:id` | all (delivery status: owner, the department's HOD, monitors) |
| 6 | Notification center / history: all, unread, emergency, announcements, approvals | `/m/notifications` | all |
| 7 | Saved announcements | `/m/saved` | all |
| 8 | Profile and settings: profile, language, light/dark, push, topics, quiet hours, devices, sign out | `/m/settings` | all |
| 9 | Language selection (asked on first start) | `/m/language` | all |
| 10 | Staff / HOD: own announcements, approval status, submit, reasons; HOD **Department** tab (read-only review) | `/m/manage` | staff, HOD |
| 11 | Principal: approve / reject, emergency alerts awaiting authorisation (open the existing emergency page to authorise and publish), history | `/m/approvals` | principal, authorised Super Admin |
| 12 | LED operator: simulator banner, gateways, screens, failed and pending jobs, retry | `/m/led` | LED operator (and monitors) |

Creating and editing an announcement opens the existing announcement form, which is already responsive. The approval workflow is unchanged: submitting from a phone goes through the same checks.

**New roles:**

* **Student** can read published announcements meant for students or for everyone. Announcements with audience "staff" are hidden everywhere, both in lists and when opened by id.
* **HOD** has staff rights plus a **read-only** view of every announcement of their own department and its LED delivery status. **HODs cannot approve**: approval stays with the Principal.

Demo accounts (`npm run seed:demo-users`): `student@college.local`, `student.ece@college.local`, `hod@college.local`.

## 4. Push notifications

| Requirement | How |
|---|---|
| Provider | **Web Push (VAPID)** with the `web-push` library. Chrome on Android delivers it through Firebase Cloud Messaging. `PUSH_PROVIDER=log` is for development (nothing is sent); `disabled` turns pushes off (the notification center still works). |
| Secure token storage | The browser subscription (endpoint + keys) is **encrypted with AES-256-GCM** (`PUSH_ENCRYPTION_KEY`), is `select:false`, and is never returned by the API. It is identified by a SHA-256 hash. |
| Linked to users | Each device belongs to the signed-in user. A phone that another person signs in on moves to the new account. Signing out removes the device. Revoking sessions (password change, "sign out everywhere") stops pushes to old devices. |
| Multiple devices | Up to 10 active devices per user; the least recently seen is retired. |
| Token refresh / invalid tokens | Re-registration on app start updates the existing device. `pushsubscriptionchange` re-subscribes and the app sends `previousEndpoint` so the old device is removed. When the push service answers **404/410** the device is deleted. Repeated failures switch the device off. |
| Targeting | By **audience** (students / staff / all), **department** (`targetDepartments`) and **role** (approval and LED messages go to the relevant roles). Emergencies go to everyone. The author is excluded from "new announcement". |
| No duplicates | Unique job keys, plus a unique `(recipient, dedupeKey)` index on notifications. Only notifications still `pending` are sent. The notification `tag` makes phones replace rather than stack the same message. |
| Delivery results | Each notification stores `push.status` (`sent`, `partial`, `failed`, `no_devices`, `disabled`, `skipped_preference`, `skipped_quiet_hours`, `expired`) and device / accepted / failed counts. **"Accepted" means the push service accepted it, not that the user saw it.** Temporary failures on every device are retried; on the last attempt the notification is marked failed. |
| Preferences | A master switch, per-topic switches (exams, holidays, placements, events, department, general, approvals, LED operations, important) and quiet hours in the college timezone. **Emergency alerts cannot be switched off** and ignore quiet hours. The in-app history is always kept. |
| No confidential data | Payloads carry only text that is already public (published announcements and emergency alerts, which campus screens show). Workflow notifications carry a **generic** title ("Your announcement needs changes") with no draft title, reason or names. The phone opens the app, which loads details over the authenticated API. |
| Emergency behaviour | Urgency `high`. The notification stays on screen until acted on. TTL is capped at the alert's end (at most 1 h). The service worker shows an expired emergency as a neutral "open the app" message. The dashboard shows emergencies **only from a fresh server response** and never from a cached copy. |

**iPhone:** Web Push works only after **Add to Home Screen** (iOS 16.4+). The settings screen explains this. iPhone was not tested.

## 5. Offline support

* **App shell.** It is precached by the service worker, so the installed app opens without a connection. A non-secret copy of the signed-in profile (name, role, permissions; **never a token**) lets it open in offline mode. The session is renewed when the server is reachable again; if the session has ended, the user is signed out.
* **Cached announcements.** The first page of each feed view, the last 60 opened announcements and the dashboard counts are stored per user. They are shown with **"You are offline · Saved at <time>"**.
* **Never cached:** emergency alerts, notification text, delivery status, media, tokens and push subscriptions. Offline, the dashboard says **"Emergency alerts cannot be checked while offline…"**. A cached emergency-category announcement is shown muted with "saved copy, not a live alert".
* **Offline changes.** Read/unread and save/unsave are queued (**"n change(s) will sync…"**) and replayed through `POST /api/mobile/announcements/state-sync` when the server answers again. This also works on Wi-Fi without internet, where the phone still reports being online: the app retries every 20 s.
* **Performance.** Mobile responses are trimmed: lists carry a 180-character summary and no media URLs. Screens are lazy-loaded (2–12 KB each, gzip 1–4 KB). Images use `loading="lazy"`. The Telugu font (Noto Sans Telugu, OFL, about 36 KB per weight) downloads only when Telugu text is shown.

## 6. Android / PWA setup

**Requirements:** service workers, installation and push only work on **HTTPS**, or on `localhost`.

1. **Keys.** Run `cd backend; npm run push:keys` and paste the output into `backend/.env`. Set `VAPID_SUBJECT` to a real contact address (`mailto:` or `https://`). Restart the backend. The settings screen then shows push as available.
2. **Serve over HTTPS:**
   * **Production:** run `npm run build` in `frontend` and serve `dist/` and `/api` from the same HTTPS origin (for example Nginx with a Let's Encrypt certificate). Keep `COOKIE_SECURE=true`.
   * **Development on a real phone:** connect the phone by USB, open `chrome://inspect` → **Port forwarding** → `5173 → localhost:5173`, then open `http://localhost:5173/m` on the phone. `localhost` counts as secure. Alternatively, use an HTTPS tunnel to your PC.
3. **Install.** On the phone in Chrome, open `/m` → menu → **Install app** (or "Add to Home screen"). The app starts at `/m`. Long-pressing the icon offers **Feed** and **Alerts** shortcuts.
4. **Turn on push.** Sign in → **Me** → **Push notifications** → **Turn on** → allow. Then **Send a test notification**.
5. **Check targeting.** As staff, create an announcement with audience *Students* and department *CSE*; approve it as the Principal; publish it as the LED operator. Only CSE students should get the push. In **Alerts** you can see "Sent to n device(s)".
6. **Check emergency.** Create, authorise and publish an emergency alert. Every signed-in phone should get a notification that stays on screen.
7. **Check offline.** Open a few announcements, turn on airplane mode and reopen the app. Saved copies appear with their time and no live emergency is shown. Save one, turn airplane mode off, and the change syncs.

## 7. APIs (Phase 10)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/mobile/dashboard` | servedAt, counts, latest 6 "for me", category counts, **live** emergencies, role widgets (`mine`, `department`, `approvals`, `led`) |
| GET | `/api/mobile/announcements` | `scope=for_me\|all`, `category`, `department`, `search` (English + Telugu), `saved`, `unread`, `page`, `limit≤50` |
| GET | `/api/mobile/announcements/:id` | details with en/te versions, signed media URL, read/saved, `delivery` (only owner / department HOD / monitors) |
| PUT | `/api/mobile/announcements/:id/state` | `{ read?, saved? }` |
| POST | `/api/mobile/announcements/state-sync` | `{ changes: [{ id, read?, saved? }] }` (≤100; per-item results) |
| GET | `/api/notifications` | existing; adds `topic`, `type` filters and `topic/priority/push` fields |
| PUT | `/api/notifications/:id/read`, `/api/notifications/read-all` | new PUT forms (the POST forms remain for the web app) |
| GET / PUT | `/api/notifications/preferences` | `{ pushEnabled?, topics?, quietHours?, language? }`; `TOPIC_LOCKED` for emergency |
| POST | `/api/notifications/register-device` | `{ subscription, label?, platform?, language?, previousEndpoint? }`; 201 new / 200 refreshed |
| DELETE | `/api/notifications/unregister-device` | `{ endpoint }` or `{ deviceId }` (own devices only) |
| GET | `/api/notifications/devices`, `/api/notifications/push-config` | own devices (no subscriptions); provider and VAPID public key |
| POST | `/api/notifications/test-push` | test push to own devices (5 per hour) |

Existing endpoints used by the mobile screens: `/api/auth/*`, `/api/announcements` (new `department=mine` filter for HODs), `/api/approvals/*`, `/api/emergency`, `/api/led/*`, `/api/departments`. Every route requires authentication. Per-user rate limits apply: mobile 120/min, devices 30/h, preferences 30/min, tests 5/h. Bodies and queries are validated strictly (unknown fields refused). Audit actions: `notification.device.register`, `notification.device.unregister`, `notification.preferences.update`, `notification.test`. Details are in [API.md](API.md).

## 8. Environment variables (backend)

| Variable | Default | Purpose |
|---|---|---|
| `PUSH_PROVIDER` | webpush if VAPID keys set, else disabled (tests: log) | `webpush` / `log` (development only) / `disabled` |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | — | from `npm run push:keys`; **private key secret** |
| `VAPID_SUBJECT` | — | `mailto:` or `https://` contact of the college (required for webpush) |
| `PUSH_ENCRYPTION_KEY` | — | 32 bytes (64 hex); encrypts stored subscriptions; **secret** |
| `PUSH_ALLOWED_HOSTS` | FCM, Mozilla, Apple, Windows push hosts | push services a subscription may use (prevents the server calling other hosts) |
| `PUSH_ALLOW_INSECURE_ENDPOINTS` | false | development only (`http://localhost` endpoints); ignored in production |
| `PUSH_TTL_SECONDS` / `PUSH_EMERGENCY_TTL_SECONDS` | 86400 / 3600 | how long a push service keeps an undelivered message |
| `PUSH_TIMEOUT_MS`, `PUSH_CONCURRENCY`, `PUSH_MAX_CONSECUTIVE_FAILURES` | 10000, 10, 5 | delivery tuning |
| `PUSH_DEVICE_RATE_LIMIT_PER_HOUR`, `MOBILE_RATE_LIMIT_PER_MINUTE` | 30, 120 | rate limits |

Start-up refuses unsafe configuration: webpush without keys or subject, an invalid encryption key, or `log` in production. The frontend needs no new variables; the VAPID **public** key is fetched from `/api/notifications/push-config`.

## 9. Security

* **Authentication.** The same session as the web app: a memory-only access token and an httpOnly refresh cookie. Nothing secret is stored on the phone.
* **Sign-out.** Removes the device on the server, unsubscribes the browser, and deletes this user's offline copies and offline profile.
* **Access control.** RBAC is unchanged and the server re-checks everything. The mobile feed starts from the same `visibilityFilter` as the web app. Students cannot see staff-only announcements even by id. Read/save only works on announcements the user can see.
* **Device tokens.** Encrypted at rest. Endpoints are restricted to known push services (no SSRF), https only (`localhost` only in tests and development). Pushes are not sent after the user's sessions are revoked.
* **Validation.** Notification links are relative app paths only (no open redirects), on both the server and the app. The service worker only opens same-origin pages.

## 10. Deployment requirements

* HTTPS for the web app and API on one origin; `COOKIE_SECURE=true`.
* VAPID keys, `VAPID_SUBJECT` and `PUSH_ENCRYPTION_KEY` in the backend environment (keep backups: losing `PUSH_ENCRYPTION_KEY` makes stored subscriptions unreadable, so phones must turn push on again; changing the VAPID keys has the same effect).
* Outbound HTTPS from the backend to `fcm.googleapis.com` (Android Chrome), plus Mozilla or Apple push hosts if those browsers are used.
* The Phase 6 schedule worker must run (`SCHEDULER_ENABLED` not false): it sends the pushes.
* Run `npm run seed:demo-users` again to get the Student and HOD demo accounts. Create real Student and HOD accounts with a **department**, because department targeting depends on it.

## 11. Known limitations

* **Physical phones:** not tested, and no push has reached a real device. Push was tested end to end with a local fake push service that **decrypts** the message, and the service worker's handling was tested in Chrome with messages injected through DevTools.
* **iPhone:** push only after Add to Home Screen (iOS 16.4+); not tested.
* **Database tests:** `tests/mobile.test.js` (18 HTTP tests with MongoDB) did not run here because the MongoDB test binary download is blocked. Run `npm test` in `backend` on your PC.
* **HOD review is read-only.** HODs see and track department submissions but cannot approve or comment. Approval stays with the Principal, as in Phases 4–9.
* **Broadcast size.** A broadcast stores one notification per recipient, which is fine for a college (thousands of users). Very large audiences would need batching across several jobs (the code already batches 200 pushes per job).
* **Translations.** Telugu labels were written for this phase; a native-speaker review is recommended. Announcement text is shown in Telugu only when the author provided a Telugu version (Phase 7).
* **Offline scope.** Notification history, approvals and LED monitoring need a connection. Media is not available offline.
* **Delivery evidence.** "Sent" means the push service accepted the message. Whether the person saw it is not reported (browsers do not provide read receipts).
````

### `docs/PHASE10_TEST_REPORT.md`

**Purpose:** NEW. Phase 10 test report.

```markdown
# Phase 10 — Test report

**Date:** 2026-12-18 · **Build:** backend 0.10.0, frontend 0.10.0, gateway agent 0.9.0 (unchanged)
**Physical phones: not tested. No push notification has been delivered to a real device.**

## Gate: Phases 1–9 before starting
All backend (264), gateway agent (28) and frontend (30) tests that can run here passed, and the build was clean. Nothing was failing. The database-backed suites could not run here, as in earlier phases.

## Summary

| Suite | Result |
|---|---|
| Backend tests that need no database (all phases; Phase 10 adds push policy 19, push provider 7, push delivery 16, and new-role policy tests) | **316 / 316 passed** |
| Push provider against a local **fake push service** that checks the VAPID signature and **decrypts** the message (aes128gcm) | included above: 7/7 |
| Push delivery and device registration: real `pushService` code, MongoDB replaced by an in-memory store, scripted provider and the real Web Push provider | included above: 16/16 |
| `backend/tests/mobile.test.js`: 18 HTTP integration tests with MongoDB (feed, roles, targeting, emergency, devices, preferences) | **not run here** (MongoDB download blocked); run `cd backend; npm test` |
| Gateway agent (regression) | 28 / 28 passed |
| Frontend unit tests (Phase 10 adds 17: translations, offline store, emergency display rules, navigation, links) | **47 / 47 passed** |
| **Browser end-to-end:** production build in headless Chrome, Android Pixel 7 user agent and viewport, API mocked | **36 / 36 checks passed** |
| Mutation check: 14 key rules deliberately broken one at a time | **14 / 14 caught by tests** |
| Production build; undefined/unused identifier check | clean |
| Physical Android phone, real FCM push | **not tested** |

## Required test cases

| Requirement | Evidence | Status |
|---|---|---|
| Android browser compatibility | E2E in Chrome with Android UA, mobile viewport, touch; all 12 screens render with no JavaScript errors. **Emulated, not a real phone.** | ✅ (emulated) |
| PWA installation | Chrome's own installability check (`Page.getInstallabilityErrors`) reports **no errors**; manifest (start `/m`, standalone, icons, shortcuts); service worker active for the whole origin | ✅ |
| Login and logout | E2E: splash during session restore, sign-in screen when signed out; sign-out calls the server, removes the device, deletes offline copies of that user; `mobile.test.js`: revoked sessions stop pushes | ✅ / ✅* |
| Role-based screens | E2E: student (no management tabs, approval screen refused), staff (own posts, status, rejection reason, submit), principal (approve/reject, reason required, emergency authorisation link), LED operator (simulator banner, gateways, failures, retry); unit: tabs per role; policy tests for Student and HOD on every status | ✅ |
| Announcement feed | E2E feed, search, categories, saved; `mobile.test.js`: for-me vs all campus, department filter, search incl. Telugu, read/unread, saved | ✅ / ✅* |
| Telugu and English rendering | E2E: Telugu UI and Telugu announcement version (bundled Noto Sans Telugu — conjuncts shape correctly, see screenshots); unit: every English label has a Telugu label with the same placeholders, Telugu script check; push payload in Telugu for Telugu devices | ✅ |
| Push notification registration | Delivery test: encrypted storage, refresh of the same endpoint, `previousEndpoint`, shared phone moves account, 10-device cap, unregister own only, no registration without a provider | ✅ |
| Notification targeting | Policy tests: audience × department × role, author excluded; `mobile.test.js`: a students-only CSE announcement reaches exactly the CSE student's two devices | ✅ / ✅* |
| Invalid device tokens | Foreign push hosts, http, private hosts, bad keys refused; 404/410 deletes the device; repeated failures switch it off; malformed keys fail cleanly | ✅ |
| Multiple devices | Two devices both receive (`accepted: 2`); partial delivery recorded when one fails | ✅ |
| Offline access | E2E: app opens offline from the service worker using the offline profile; cached announcements with "saved at" time; offline indicator | ✅ |
| Synchronization | E2E: a save made offline is queued, sent automatically through `state-sync` when the server answers again (also on Wi-Fi without internet), outbox emptied | ✅ |
| Emergency notification behaviour | Emergency ignores push-off and quiet hours; urgency high; TTL ≤ alert end; ended alerts never pushed (`expired`); service worker: emergency stays on screen, **expired emergency shown as neutral**; dashboard live only from a fresh server response, **never from cache offline** | ✅ |
| Unauthorized API requests | `mobile.test.js`: every Phase 10 endpoint 401 without a session; strict validation (unknown fields, bad values); others' notifications/devices 404; students cannot see staff-only items by id; HOD cannot approve | ✅* |
| Existing Phase 1–9 functionality | All earlier non-database suites still pass (316 incl. Phases 1–9), gateway agent 28/28, frontend 47/47; the Phase 4 POST notification routes are kept | ✅ |

\* Includes `mobile.test.js`, which needs MongoDB and has to be run on your PC.

## Problems found and fixed during testing
1. **Offline start signed the user out.** Restoring the session needs the network, so the installed app showed the sign-in screen when opened offline. Fixed: a non-secret offline profile lets the app open with its saved announcements; the session is renewed when the server answers, or the user is signed out if it has ended. The real-time socket waits for the renewed session.
2. **"Offline" was not detected on Wi-Fi without internet.** The phone reports being online, so the app showed no offline state and never synced the queued changes. Fixed: an unreachable server counts as offline, with automatic retries every 20 s.
3. **Telugu text was not shaped correctly on devices without a Telugu font** (conjuncts broken). Fixed by bundling Noto Sans Telugu (OFL), which downloads only when Telugu is shown.
4. **The first-run language screen looped** when the default language was kept without tapping it. Fixed: Continue records the choice.
5. The announcement action buttons cut off "Mark unread"; they now show the icon above the label.

## Not verified here (please check on site)
* A real Android phone: install, push on Chrome via FCM, a notification arriving while the phone is locked, tapping it to open the right screen.
* iPhone (Add to Home Screen, iOS 16.4+).
* `npm test` in `backend` (MongoDB suites, including `mobile.test.js`) and `.\verify-phase10.ps1 -RunUnitTests` against your running backend.

Screenshots: `docs/screenshots/phase10/` (Android-sized, English, Telugu, dark, offline).
```

### `docs/API.md`

**Purpose:** UPDATED. Phase 10 endpoints and push payload.

````markdown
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
````

### `README.md`

**Purpose:** UPDATED. Status and roadmap.

````markdown
# Smart Campus Communication & LED Automation Platform

> **One Mobile. Every Campus Screen. Instant Communication.**

A MERN-stack platform (React PWA + Node/Express + MongoDB) that lets authorised college staff publish announcements to the campus's **existing** LED screens through a hardware abstraction layer and an on-campus gateway.

**Current status: Phase 10 (mobile app and push notifications: installable PWA at `/m` for students, staff, HODs, principals and LED operators; English/Telugu; light/dark; offline copies with safe emergency handling; Web Push via VAPID — Firebase Cloud Messaging on Android Chrome; new Student and HOD roles) implemented and waiting for your test run. Push has NOT been tested on a physical phone. See [docs/PHASE10.md](docs/PHASE10.md) and [docs/PHASE10_TEST_REPORT.md](docs/PHASE10_TEST_REPORT.md). Verify with `.\verify-phase10.ps1 -RunUnitTests`. The physical LED board is still not connected (Phase 9: [docs/PHASE9_HARDWARE_INFO_NEEDED.md](docs/PHASE9_HARDWARE_INFO_NEEDED.md)).**

Phase 1 (foundation): The three demo screens are **simulated**: they render in a browser. No physical LED controller is connected, and the app never says otherwise.

---

## 1. System architecture

```
 ┌──────────────────────────┐        HTTPS (REST)  +  WSS (Socket.IO, Phase 5)
 │ React PWA (Android/Web)  │ ─────────────────────────────────────────────┐
 │ Vite · Tailwind · Router │                                              │
 └──────────────────────────┘                                              ▼
                                                     ┌──────────────────────────────────┐
 ┌──────────────────────────┐   polls / socket       │ Node.js + Express API (cloud)    │
 │ Browser LED Simulator    │ ◄────────────────────  │  • Auth / RBAC (Phase 2)         │
 │ /simulator/:screenId     │   (simulated screens)  │  • Announcements & approvals     │
 └──────────────────────────┘                        │  • Scheduler (tz-aware)          │
                                                     │  • Publishing Service            │
                                                     │  • Screen monitoring             │
                                                     └──────────────┬───────────────────┘
                                                                    │ Mongoose
                                                     ┌──────────────▼───────────────────┐
                                                     │ MongoDB (local / Atlas)          │
                                                     └──────────────────────────────────┘
                                                                    ▲
                     OUTBOUND secure connection only (gateway dials the cloud — Phase 8)
                                                                    │
 ┌──────────────── College LAN ─────────────────────────────────────┴───────────────┐
 │  ┌─────────────────────────┐    Controller Adapter (vendor-specific, documented)  │
 │  │ LED Gateway (Raspberry  │ ──► Existing LED controller ──► Physical LED screen   │
 │  │ Pi / PC on campus)      │     (LAN / USB / SDK, depending on the controller)    │
 │  └─────────────────────────┘                                                      │
 └───────────────────────────────────────────────────────────────────────────────────┘
```

**Publishing pipeline (built in Phases 5 and 8):**
`Publishing Service → Gateway Service → Controller Adapter (common interface) → Controller`

Each publish attempt is tracked in `PublishingLog` through **evidence-based states**:
`queued → sent_to_gateway → accepted_by_controller → display_confirmed (only if the controller supports it)`, or `failed` / `unknown`.
A successful API response is **never** treated as proof that a physical screen is showing the content.

**Hardware honesty rules built into the code:**
- `Screen.integrationMode` is `simulated` or `hardware`. A demo screen can't be set to `hardware`, a hardware screen must have a gateway, and a hardware screen can't use the simulated controller. All three rules are checked by schema validation.
- Connection status comes from heartbeat timestamps (`unknown` until the first heartbeat). It is never set by hand.
- The simulator feed refuses hardware screens (HTTP 409), and every simulator page shows a permanent **SIMULATION** badge.
- Only the `simulated` adapter will exist until a controller's documented API, SDK or protocol has been obtained.

---

## 2. Folder structure (Phase 1)

```
smart-campus-led/
├── README.md
├── backend/
│   ├── .env.example            # all config via env vars, no secrets in code
│   ├── package.json
│   ├── scripts/seed.js         # demo campus, departments, simulated gateway, 3 demo screens, super admin
│   ├── src/
│   │   ├── server.js           # HTTP server, DB retry, graceful shutdown
│   │   ├── app.js              # helmet, CORS allow-list, rate limit, routes, errors
│   │   ├── config/             # env.js, db.js, constants.js (enums shared everywhere)
│   │   ├── models/             # 12 Mongoose schemas + plugins (softDelete, appendOnly)
│   │   ├── controllers/        # health, dashboard, screens, simulator
│   │   ├── routes/index.js     # /api routes
│   │   ├── middleware/         # requireDb (503 when DB down), errorHandler
│   │   ├── services/           # screenStatus.js (heartbeat → online/offline/unknown)
│   │   └── utils/              # ApiError, response envelope, validators, scheduleOverlap
│   └── tests/                  # node:test + supertest + mongodb-memory-server
└── frontend/
    ├── .env.example
    ├── index.html
    ├── vite.config.js          # React, Tailwind v4, PWA manifest, /api dev proxy
    ├── public/                 # PWA icons
    └── src/
        ├── main.jsx, App.jsx, index.css
        ├── api/                # axios client + endpoint map (mirrors backend routes)
        ├── hooks/useApi.js     # loading / error / polling / abort
        ├── components/
        │   ├── layout/AppLayout.jsx   # desktop sidebar + mobile bottom nav
        │   ├── led/LedDisplay.jsx     # LED renderer (scroll/static/image/video)
        │   └── ui/                    # Card, StatCard, StatusBadge, Loading/Error/Empty states
        ├── pages/              # Dashboard, Screens, ScreenDetails, ComingSoon, NotFound
        │   └── simulator/      # SimulatorIndexPage (list + local preview), LedSimulatorPage (receiver)
        └── utils/format.js
```

Planned for later phases (not created yet): `services/ledService.js`, `gatewayService.js`, `controllerAdapter.js`, `screenMonitoringService.js`, `publishingService.js`, `adapters/simulatedAdapter.js`, `socket/`, `gateway/` (the Raspberry Pi agent).

### Database models

| Model | Purpose | Key safeguards |
|---|---|---|
| User | Accounts and roles | bcrypt (12 rounds), hidden hash, `tokenVersion` to revoke sessions, lockout fields, unique email |
| Campus | College campus | IANA timezone validation (default `Asia/Kolkata`) |
| Department | Departments per campus | unique `(campus, code)` |
| Gateway | On-campus gateway device | only the API key **hash** is stored; `isSimulated` flag |
| Screen | LED screen registry | integration-mode rules, controller metadata, heartbeat-derived status |
| Media | Uploaded posters/videos | MIME allow-list, size limits (10 MB images / 100 MB video), random stored names, private storage key |
| Announcement | Content plus workflow trail | content/media rules, emergency consistency, rejection reason required, duplicate `contentHash` |
| Schedule | Time windows per screen | YYYY-MM-DD / HH:mm wall-clock in a timezone; `findConflicts()` |
| ApprovalLog | Approval history | append-only |
| PublishingLog | Per-screen delivery attempts | delivery-state machine and history, idempotent `attemptId` |
| AuditLog | Who did what | append-only |
| Notification | In-app notifications | auto-expire after 90 days |

Soft deletion (`isDeleted`, `deletedAt`, `deletedBy`) applies to User, Campus, Department, Gateway, Screen, Media, Announcement and Schedule.

### Phase 1 API

All responses use one envelope: `{ success: true, data, meta? }` or `{ success: false, error: { code, message, details? } }`.

| Method | Path | Notes |
|---|---|---|
| GET | `/api/health` | Works even when MongoDB is down (`status: "degraded"`) |
| GET | `/api/dashboard/summary` | Screen/gateway/announcement counts, recent activity, system health |
| GET | `/api/screens?page&limit&status&search&integrationMode&campus&department` | Paginated |
| GET | `/api/screens/:id` | Populated campus, departments, gateway |
| GET | `/api/screens/:id/status` | Heartbeat-based status with a plain-language note |
| GET | `/api/simulator/screens/:id/content` | Simulated screens only; active published playlist |

> **Security note (Phase 2):** Every endpoint except `/health`, login/refresh/logout and the simulator feed now requires a JWT, and the server checks permissions on every request. See [docs/API.md](docs/API.md).

---

## 3. Software to install (Windows)

| Software | Version | Get it |
|---|---|---|
| Node.js | 20 LTS or 22 LTS | https://nodejs.org |
| MongoDB Community Server | 7.x or 8.x (install as a Windows service) | https://www.mongodb.com/try/download/community |
| MongoDB Compass (optional GUI) | latest | bundled with the installer |
| Git | latest | https://git-scm.com |
| VS Code | latest | https://code.visualstudio.com |

Check them in **PowerShell**:

```powershell
node -v      # v20.x or v22.x
npm -v
git --version
Get-Service -Name MongoDB   # Status should be "Running"
```

If MongoDB is not running: `Start-Service -Name MongoDB` (run PowerShell as Administrator).

If PowerShell blocks `npm` scripts with an execution-policy error, run once:

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

---

## 4. Setup in Windows PowerShell

```powershell
# 1. Unzip the project and go into it
cd $HOME\Projects\smart-campus-led

# 2. Backend
cd backend
npm install
Copy-Item .env.example .env
notepad .env        # set SEED_SUPERADMIN_PASSWORD (min 10 chars) and JWT_SECRET

# Generate a strong JWT secret and paste it into .env
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"

npm run migrate:phase2   # Phase 2 database changes (safe to re-run)
npm run migrate:phase3   # Phase 3 database changes (safe to re-run)
npm run migrate:phase4   # Phase 4 database changes (safe to re-run)
npm run seed        # creates demo campus, departments, simulated gateway, 3 demo screens, super admin
npm run seed:demo-users  # one demo account per role (set SEED_DEMO_PASSWORD first)
npm run dev         # API on http://localhost:5000

# 3. Frontend (open a SECOND PowerShell window)
cd $HOME\Projects\smart-campus-led\frontend
npm install
Copy-Item .env.example .env
npm run dev         # app on http://localhost:5173
```

**Starting from scratch instead of the zip?** These are the commands the project was scaffolded with:

```powershell
mkdir smart-campus-led; cd smart-campus-led
mkdir backend; cd backend; npm init -y
npm install express mongoose bcryptjs jsonwebtoken helmet cors express-rate-limit dotenv morgan socket.io
npm install -D nodemon supertest mongodb-memory-server
cd ..
npm create vite@latest frontend -- --template react
cd frontend
npm install axios react-router-dom socket.io-client lucide-react
npm install -D tailwindcss @tailwindcss/vite vite-plugin-pwa
```

### Use it on an Android phone (same Wi-Fi)

```powershell
ipconfig            # note your IPv4 address, e.g. 192.168.1.20
cd frontend
npm run dev -- --host
```

On the phone, open `http://192.168.1.20:5173`. API calls go through Vite's proxy, so you don't need to change the backend CORS settings for this. (Installing as a PWA from the browser menu needs HTTPS, which you get with the production deployment covered in Phase 10.)

---

## 5. How to test Phase 1

### Automated backend tests

```powershell
cd backend
npm test
```

| File | Covers | Needs MongoDB? |
|---|---|---|
| `tests/health.test.js` | API with **DB disconnected** (503s, degraded health), 404 envelope, helmet headers, CORS blocking, malformed JSON | No |
| `tests/models.test.js` | Validation for announcements, screens, campus timezone, media type/size, schedules | No |
| `tests/scheduleOverlap.test.js` | Overlap and conflict logic, including midnight crossing and weekly days | No |
| `tests/api.integration.test.js` | Screens list/pagination/status filter, honest demo notes, simulator feed (expired content excluded, hardware refused), dashboard counts, append-only audit log | In-memory (downloaded automatically on first run, ~100 MB) |

### End-to-end check (frontend + backend + database + simulator)

With both `npm run dev` processes running, open a third terminal in the project root:

```powershell
powershell -ExecutionPolicy Bypass -File .\verify-phase1.ps1
```

It should finish with `ALL PHASE 1 CHECKS PASSED` and print a simulator URL to open.

### Manual checks

```powershell
# Health
Invoke-RestMethod http://localhost:5000/api/health

# Screens (should list the 3 demo screens, connectionStatus "unknown")
(Invoke-RestMethod http://localhost:5000/api/screens).data | Format-Table name, code, connectionStatus, isDemo

# Dashboard
Invoke-RestMethod http://localhost:5000/api/dashboard/summary | ConvertTo-Json -Depth 5
```

In the browser:

1. `http://localhost:5173`: the dashboard shows 3 screens (all *unknown*), the demo banner, and Database *Connected*.
2. **Screens** → open *Main Gate LED*: the details page says no physical screen is connected.
3. **Open simulated display**: a new tab shows the idle LED clock in IST with the purple **SIMULATION** badge.
4. **LED Simulator** page: change text, colours, font size, animation and speed and watch the preview update. Pick an image or video file to preview it locally.
5. **Failure check:** stop MongoDB (`Stop-Service MongoDB` as Admin). The dashboard shows *Database unavailable*, and `/api/health` reports `degraded`. Start MongoDB again: the backend reconnects by itself, so click *Try again*.
6. **Backend-down check:** stop `npm run dev` in the backend. The app shows *Backend unavailable*, and an open simulator tab keeps showing the last content with a *Feed lost* marker.
7. Resize the browser to phone width (or use DevTools device mode): the bottom navigation replaces the sidebar.

---

## 6. Phase 1 checklist

- [ ] `npm install` succeeds in `backend` and `frontend`
- [ ] `npm run seed` creates the 3 demo screens and the Super Admin
- [ ] `npm test` passes in `backend`
- [ ] `/api/health` returns `ok` with MongoDB running and `degraded` without it
- [ ] Dashboard loads on desktop and mobile widths
- [ ] Screens list, search, status filter and details page work
- [ ] Simulated display opens full-screen with the SIMULATION badge
- [ ] Local preview renders scrolling/static text, image and video
- [ ] Error states appear when the backend or MongoDB is stopped

**Next: Phase 2.** Login/logout, JWT access and refresh tokens, password reset, user management by Super Admin, and role-based authorisation middleware protecting every route.

---

## Roadmap

| Phase | Scope |
|---|---|
| 1 ✅ | Setup, models, DB connection, read-only APIs, dashboard, simulator |
| 2 🧪 | Authentication, users, RBAC (implemented, awaiting your test run) |
| 3 🧪 | Announcement CRUD, submit, search/filter, history, LED preview (implemented, awaiting your test run) |
| 4 🧪 | Principal approval workflow, approval history, notifications, Socket.IO live updates (implemented, awaiting your test run) |
| 5 🧪 | Screen registration, display engine (text/image/video, fonts, templates, transitions), live display pages `/display/<slug>` over Socket.IO, publishing pipeline with delivery states, gateway protocol, media uploads, monitoring (implemented, awaiting your test run) |
| 6 🧪 | Automatic scheduling (daily/weekly/custom, persistent MongoDB job queue, restart recovery, retries), schedule calendar, emergency alerts with authorisation, priority queue with restore (implemented, awaiting your test run) |
| 7 🧪 | AI assistant: voice-to-text (browser or server Whisper), AI generation (OpenAI, configurable provider), Telugu/English translation, improve/summarise, validation, review gate before submission (implemented, awaiting your test run) |
| 8 🧪 | ERP integration: mock + generic REST adapter with field mapping, encrypted credentials, validation, duplicate prevention, manual/scheduled sync with retries, ERP dashboard, records and history, drafts via the approval workflow (implemented, awaiting your test run) |
| 9 🧪 | LED gateway: agent (queue, retries, offline outbox, adapter interface), MOCK adapter + simulator, hardware discovery, LED jobs API, LED Operations dashboard — physical controller pending its documentation (implemented, awaiting your test run) |
| 10 🧪 | Mobile app (PWA `/m`), Student/HOD roles, push notifications (Web Push/VAPID → FCM on Android), preferences, offline + sync (implemented, awaiting your test run; physical phone not tested) |
| 11 | Next phase (as you specify) |
````
