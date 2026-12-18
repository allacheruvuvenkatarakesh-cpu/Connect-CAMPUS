# Smart Campus LED Platform (CampusConnect AI) — Phase 9 Source Code

Every file that is **new or changed** in Phase 9, with its exact path, purpose and complete source. Files not listed are unchanged from Phases 1–8. `gateway-agent/package-lock.json` is in the zip but not listed here. Screenshots are in docs/screenshots/phase9/ (in the zip).

> The physical LED board is **not connected**. The gateway runs with the MOCK (simulated) adapter only.

---

## Backend — configuration

### `backend/package.json`

**Purpose:** UPDATED. Version 0.9.0; verify:phase9 script. No new dependencies.

```json
{
  "name": "smart-campus-led-backend",
  "version": "0.9.0",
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
    "verify:phase9": "node scripts/verify-phase9-live.js"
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

**Purpose:** UPDATED. LED_MAX_RETRIES, LED_DUPLICATE_WINDOW_MINUTES, LED_RATE_LIMIT_PER_MINUTE.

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
```

### `backend/src/config/env.js`

**Purpose:** UPDATED. LED job limits.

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

**Purpose:** UPDATED. Hardware discovery fields, statuses, sources, network/colour/integration options; led_delivery_failed notification.

```javascript
// Single source of truth for enums shared by models, validation and (later) the frontend.

export const ROLES = Object.freeze({
  SUPER_ADMIN: 'super_admin',
  PRINCIPAL: 'principal',
  STAFF: 'staff', // Faculty / Staff (was "faculty" in Phase 1 — see scripts/migrate-phase2.js)
  LED_OPERATOR: 'led_operator',
  VIEWER: 'viewer',
});
export const ROLE_VALUES = Object.values(ROLES);

export const ROLE_LABELS = Object.freeze({
  super_admin: 'Super Admin',
  principal: 'Principal',
  staff: 'Faculty / Staff',
  led_operator: 'LED Operator',
  viewer: 'Viewer',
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
```

### `backend/src/config/permissions.js`

**Purpose:** UPDATED. hardware:manage (LED Operator; Super Admin has all).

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

### `backend/src/models/Screen.js`

**Purpose:** UPDATED. hardwareProfile: each discovered fact with value, confidence, source and note; checklist; notes.

```javascript
import mongoose from 'mongoose';
import {
  CONNECTION_STATUS,
  CONNECTION_TYPES,
  CONTROLLER_BRANDS,
  CONTROLLER_PROTOCOLS,
  DISPLAY_STATUSES,
  HARDWARE_FIELD_SOURCES,
  HARDWARE_FIELD_STATUS,
  HARDWARE_TEXT_FIELDS,
  INTEGRATION_MODES,
  ORIENTATIONS,
  SCREEN_TYPES,
} from '../config/constants.js';
import { SLUG_REGEX, slugify } from '../services/displayPolicy.js';
import { softDeletePlugin } from './plugins/softDelete.js';

const { Schema } = mongoose;

/**
 * Phase 9 — HARDWARE DISCOVERY PROFILE. What is known about the physical controller, one fact per
 * field, each with HOW sure we are (unknown / reported / verified) and WHERE it came from.
 * It never holds controller passwords or keys: those stay on the gateway device (its own .env).
 */
const hardwareFieldSchema = new Schema(
  {
    value: { type: String, trim: true, maxlength: 300, default: '' },
    status: { type: String, enum: HARDWARE_FIELD_STATUS, default: 'unknown' },
    source: { type: String, enum: HARDWARE_FIELD_SOURCES, default: '' },
    note: { type: String, trim: true, maxlength: 300, default: '' },
  },
  { _id: false },
);
const hardwareProfileSchema = new Schema(
  {
    ...Object.fromEntries(HARDWARE_TEXT_FIELDS.map((f) => [f, { type: hardwareFieldSchema, default: () => ({}) }])),
    checklist: {
      controllerLabelRecorded: { type: Boolean, default: false },
      appScreensRecorded: { type: Boolean, default: false },
      vendorContacted: { type: Boolean, default: false },
      documentationReceived: { type: Boolean, default: false },
      networkAdminConsulted: { type: Boolean, default: false },
    },
    notes: { type: String, trim: true, maxlength: 2000, default: '' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    updatedAt: { type: Date, default: null },
  },
  { _id: false },
);

const screenSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    code: { type: String, required: true, trim: true, uppercase: true, match: [/^[A-Z0-9_-]{2,30}$/, 'Invalid screen code'] },
    // Phase 5: URL id for the live display page, e.g. /display/main-gate
    slug: { type: String, required: true, trim: true, lowercase: true, match: [SLUG_REGEX, 'Use lowercase letters, digits and hyphens'] },
    screenType: { type: String, enum: SCREEN_TYPES, default: 'indoor_led' },
    orientation: { type: String, enum: ORIENTATIONS, default: 'landscape' },
    // Operational status set by admins (separate from measured connectivity below).
    displayStatus: { type: String, enum: DISPLAY_STATUSES, default: 'active' },
    campus: { type: Schema.Types.ObjectId, ref: 'Campus', required: true },
    building: { type: String, trim: true, maxlength: 100, default: '' },
    location: { type: String, trim: true, maxlength: 200, default: '' },
    // Departments allowed to target this screen (empty = campus-wide, admins/operators only).
    departments: [{ type: Schema.Types.ObjectId, ref: 'Department' }],
    dimensions: {
      widthPx: { type: Number, min: 8, max: 16384, required: true },
      heightPx: { type: Number, min: 8, max: 16384, required: true },
      physicalWidthMm: { type: Number, min: 1, default: null },
      physicalHeightMm: { type: Number, min: 1, default: null },
      pixelPitchMm: { type: Number, min: 0.5, max: 50, default: null }, // e.g. P10 outdoor = 10
    },
    controller: {
      brand: { type: String, enum: CONTROLLER_BRANDS, default: 'unknown' },
      model: { type: String, trim: true, maxlength: 100, default: '' },
      firmwareVersion: { type: String, trim: true, maxlength: 50, default: '' },
      protocol: { type: String, enum: CONTROLLER_PROTOCOLS, default: 'unknown' },
      // Set automatically: "simulated" for simulated screens, "other" for hardware if not given.
      connectionType: { type: String, enum: [...CONNECTION_TYPES, null], default: null },
      // Free-text notes from the site survey (e.g. "USB only, no LAN port").
      notes: { type: String, trim: true, maxlength: 1000, default: '' },
    },
    // Phase 9: hardware discovery (facts + confidence); see hardwareProfileSchema
    hardwareProfile: { type: hardwareProfileSchema, default: () => ({}) },
    gateway: { type: Schema.Types.ObjectId, ref: 'Gateway', default: null },
    integrationMode: { type: String, enum: INTEGRATION_MODES, default: 'simulated', required: true },
    // Demo records are sample data, never real connected hardware.
    isDemo: { type: Boolean, default: false },
    capabilities: {
      text: { type: Boolean, default: true },
      scrolling: { type: Boolean, default: true },
      image: { type: Boolean, default: true },
      video: { type: Boolean, default: false },
      displayConfirmation: { type: Boolean, default: false },
    },
    connectionStatus: { type: String, enum: CONNECTION_STATUS, default: 'unknown' },
    lastHeartbeatAt: { type: Date, default: null },
    lastStatusChangeAt: { type: Date, default: null },
    lastSuccessfulDeliveryAt: { type: Date, default: null },
    lastDisconnectAt: { type: Date, default: null }, // last simulated receiver / gateway drop
    lastContentUpdateAt: { type: Date, default: null },
    // Optional key that a live display page must present (?key=...). Only the hash is stored.
    displayKeyHash: { type: String, select: false, default: null },
    displayKeyPrefix: { type: String, default: null },
    notes: { type: String, trim: true, maxlength: 1000, default: '' },
    isActive: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);

screenSchema.index({ code: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });
screenSchema.index({ slug: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });
screenSchema.index({ campus: 1, connectionStatus: 1 });
screenSchema.index({ gateway: 1 });
screenSchema.index({ departments: 1 });

screenSchema.pre('validate', function enforceIntegrationRules() {
  if (!this.slug && this.code) this.slug = slugify(this.code);
  if (this.integrationMode === 'hardware') {
    if (this.isDemo) {
      this.invalidate('isDemo', 'A demo screen cannot use hardware integration mode');
    }
    if (!this.gateway) {
      this.invalidate('gateway', 'Hardware screens must be associated with a gateway');
    }
    if (this.controller?.brand === 'simulated' || this.controller?.protocol === 'simulated' || this.controller?.connectionType === 'simulated') {
      this.invalidate('controller', 'Hardware screens cannot use the simulated controller');
    }
  }
  if (this.integrationMode === 'simulated') {
    this.set('controller.connectionType', 'simulated');
  } else if (!this.controller?.connectionType) {
    this.set('controller.connectionType', 'other');
  }
});

screenSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.displayKeyHash;
    delete ret.__v;
    return ret;
  },
});

screenSchema.plugin(softDeletePlugin);

export const Screen = mongoose.models.Screen || mongoose.model('Screen', screenSchema);
```

### `backend/src/models/Gateway.js`

**Purpose:** UPDATED. agentInfo (agent self-report) and lastTest.

```javascript
import mongoose from 'mongoose';
import { CONNECTION_STATUS, GATEWAY_TYPES } from '../config/constants.js';
import { softDeletePlugin } from './plugins/softDelete.js';

const { Schema } = mongoose;

/**
 * A Gateway is a small computer on the college LAN (e.g. Raspberry Pi) that keeps an OUTBOUND
 * connection to the cloud backend and talks to local LED controllers through vendor adapters.
 * Gateway "online" means the gateway is reachable — it does NOT mean any LED is displaying content.
 */
const gatewaySchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    campus: { type: Schema.Types.ObjectId, ref: 'Campus', required: true },
    location: { type: String, trim: true, maxlength: 200, default: '' },
    type: { type: String, enum: GATEWAY_TYPES, default: 'simulated' },
    isSimulated: { type: Boolean, default: true },
    status: { type: String, enum: CONNECTION_STATUS, default: 'unknown' },
    lastHeartbeatAt: { type: Date, default: null },
    connectedAt: { type: Date, default: null },
    lastDisconnectAt: { type: Date, default: null },
    lastSeenIp: { type: String, default: null },
    softwareVersion: { type: String, trim: true, maxlength: 40, default: '' },
    // Gateway authenticates with an API key; only a hash is stored (Phase 8).
    apiKeyHash: { type: String, select: false, default: null },
    apiKeyPrefix: { type: String, default: null }, // first chars, for identification in UI only
    supportedAdapters: [{ type: String, trim: true, maxlength: 40 }],
    // Phase 9: what the gateway agent last reported about itself (validated, no secrets)
    agentInfo: {
      agentVersion: { type: String, maxlength: 40, default: '' },
      platform: { type: String, maxlength: 60, default: '' },
      queueDepth: { type: Number, min: 0, default: 0 },
      outboxDepth: { type: Number, min: 0, default: 0 },
      adapters: {
        type: [{ id: { type: String, maxlength: 40 }, label: { type: String, maxlength: 100 }, simulated: Boolean, _id: false }],
        default: [],
      },
      screens: {
        type: [{ screenId: { type: String, maxlength: 24 }, adapter: { type: String, maxlength: 40 }, simulated: Boolean, reachable: { type: Boolean, default: null }, detail: { type: String, maxlength: 200 }, _id: false }],
        default: [],
      },
      lastError: { type: String, maxlength: 300, default: '' },
      reportedAt: { type: Date, default: null },
    },
    // Phase 9: last connection test (round trip to the agent and its adapters)
    lastTest: {
      at: { type: Date, default: null },
      ok: { type: Boolean, default: null },
      code: { type: String, maxlength: 60, default: '' },
      detail: { type: String, maxlength: 300, default: '' },
      latencyMs: { type: Number, default: null },
      simulatedOnly: { type: Boolean, default: null },
    },
    isActive: { type: Boolean, default: true },
    registeredBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.apiKeyHash;
        delete ret.__v;
        return ret;
      },
    },
  },
);

gatewaySchema.index({ campus: 1, status: 1 });
gatewaySchema.index({ apiKeyPrefix: 1 }, { sparse: true });
gatewaySchema.plugin(softDeletePlugin);

export const Gateway = mongoose.models.Gateway || mongoose.model('Gateway', gatewaySchema);
```

---

## Backend — services

### `backend/src/services/hardwarePolicy.js`

**Purpose:** NEW. Pure rules: field validation, adapter readiness, and which gateway reports are accepted (no display confirmation from simulated/unconfirmable sources).

```javascript
/**
 * Phase 9 — PURE rules for hardware discovery and gateway reports (unit-tested, no DB).
 *
 *  - hardwareReadiness(): how far the controller has been identified, what is still missing, and
 *    whether a REAL controller adapter may be developed (only with a documented integration method).
 *  - checkHardwareValue(): validation of one discovered fact (IP, port, URL, resolution, enums).
 *  - gatewayReportDecision(): what a gateway's delivery report is allowed to change. A simulated
 *    adapter's report marks the delivery as simulated; DISPLAY_CONFIRMED is accepted only from a
 *    real controller whose screen is configured as able to confirm display.
 */
import net from 'node:net';
import {
  DELIVERY_STATES as D,
  DOCUMENTED_INTEGRATION_METHODS,
  HARDWARE_COLOR_MODES,
  HARDWARE_NETWORK_TYPES,
  HARDWARE_TEXT_FIELDS,
  INTEGRATION_METHODS,
} from '../config/constants.js';

export const FIELD_LABELS = {
  manufacturer: 'Controller manufacturer',
  model: 'Controller model',
  controllerId: 'Controller ID / serial (as shown in the app or label)',
  ipAddress: 'Controller IP address',
  port: 'Controller port',
  networkType: 'Network connection type',
  firmwareVersion: 'Firmware version',
  protocol: 'Communication protocol',
  integrationMethod: 'Documented integration method',
  sdkOrApiName: 'SDK / API name and version',
  documentationUrl: 'Documentation link',
  resolutionWidth: 'Resolution width (pixels)',
  resolutionHeight: 'Resolution height (pixels)',
  colorMode: 'Colour mode',
  managingApp: 'Managing app',
  managingAppVersion: 'Managing app version',
};

/** Facts needed before a REAL adapter can be written. */
export const REQUIRED_FOR_ADAPTER = ['manufacturer', 'model', 'integrationMethod', 'sdkOrApiName', 'documentationUrl', 'networkType', 'resolutionWidth', 'resolutionHeight'];

const ENUMS = { networkType: HARDWARE_NETWORK_TYPES, colorMode: HARDWARE_COLOR_MODES, integrationMethod: INTEGRATION_METHODS };

/** Validate one value. Returns an error message or null. Empty values are always allowed (= unknown). */
export function checkHardwareValue(field, value) {
  if (!HARDWARE_TEXT_FIELDS.includes(field)) return 'Unknown field';
  const v = String(value ?? '').trim();
  if (!v) return null;
  if (ENUMS[field] && !ENUMS[field].includes(v)) return `Must be one of: ${ENUMS[field].join(', ')}`;
  if (field === 'ipAddress') {
    if (!net.isIP(v)) return 'Not a valid IPv4/IPv6 address';
    if (v === '0.0.0.0' || v.startsWith('169.254.') || v.startsWith('127.')) return 'This is not a usable controller address';
  }
  if (field === 'port' && !(/^\d{1,5}$/.test(v) && Number(v) >= 1 && Number(v) <= 65535)) return 'Port must be 1–65535';
  if ((field === 'resolutionWidth' || field === 'resolutionHeight') && !(/^\d{1,5}$/.test(v) && Number(v) >= 8 && Number(v) <= 16384)) return 'Pixels must be a whole number from 8 to 16384';
  if (field === 'documentationUrl') {
    try {
      const u = new URL(v);
      if (!['https:', 'http:'].includes(u.protocol)) return 'Use an http(s) link';
    } catch {
      return 'Not a valid link';
    }
  }
  return null;
}

const known = (f) => Boolean(f?.value && f.status !== 'unknown' && f.value !== 'unknown');
const verified = (f) => known(f) && f.status === 'verified';

/**
 * @returns {{ readiness, adapterAllowed, missing: string[], unverified: string[], knownCount, total, warnings: string[] }}
 */
export function hardwareReadiness(profile = {}) {
  const fields = HARDWARE_TEXT_FIELDS;
  const knownFields = fields.filter((f) => known(profile[f]));
  const missing = REQUIRED_FOR_ADAPTER.filter((f) => !known(profile[f])).map((f) => FIELD_LABELS[f]);
  const unverified = REQUIRED_FOR_ADAPTER.filter((f) => known(profile[f]) && !verified(profile[f])).map((f) => FIELD_LABELS[f]);
  const method = known(profile.integrationMethod) ? profile.integrationMethod.value : 'unknown';
  const documented = DOCUMENTED_INTEGRATION_METHODS.includes(method);
  const warnings = [];
  if (['usb_file_only', 'mobile_app_only', 'none_available'].includes(method)) {
    warnings.push('With this integration method CampusConnect cannot send content automatically: the controller has no documented interface for other software.');
  }
  if (profile.managingApp?.value && !documented) {
    warnings.push('A phone app working with the board does not mean its protocol is documented for other software. Ask the manufacturer for an SDK or API document.');
  }
  let readiness;
  if (knownFields.length === 0) readiness = 'not_started';
  else if (!known(profile.manufacturer) || !known(profile.model)) readiness = 'partially_identified';
  else if (!documented) readiness = 'identified_no_documented_method';
  else readiness = missing.length || unverified.length ? 'partially_identified' : 'ready_for_adapter';
  return {
    readiness,
    adapterAllowed: readiness === 'ready_for_adapter',
    missing,
    unverified,
    knownCount: knownFields.length,
    total: fields.length,
    warnings,
  };
}

// ------------------------------------------------------------------ gateway reports

const REPORTABLE = [D.ACCEPTED_BY_CONTROLLER, D.DISPLAY_CONFIRMED, D.FAILED, D.UNKNOWN];

/**
 * Decide what a gateway delivery report may do.
 * @param report {{ state, simulated?: boolean, displayConfirmedByController?: boolean }}
 * @param ctx {{ screenCanConfirm: boolean, screenIsSimulated: boolean }}
 * @returns {{ ok: boolean, code?: string, message?: string, markSimulated: boolean }}
 */
export function gatewayReportDecision(report, ctx) {
  const simulated = report.simulated === true || ctx.screenIsSimulated === true;
  if (!REPORTABLE.includes(report.state)) return { ok: false, code: 'STATE_NOT_REPORTABLE', message: `A gateway cannot report "${report.state}"`, markSimulated: false };
  if (report.state === D.DISPLAY_CONFIRMED) {
    if (simulated) return { ok: false, code: 'SIMULATED_CANNOT_CONFIRM', message: 'A simulated controller cannot confirm that a physical display shows the content', markSimulated: true };
    if (!ctx.screenCanConfirm) return { ok: false, code: 'CONFIRMATION_NOT_SUPPORTED', message: 'This screen is not configured with a controller that can confirm display', markSimulated: false };
    if (report.displayConfirmedByController !== true) return { ok: false, code: 'CONFIRMATION_NOT_EVIDENCED', message: 'Display confirmation must come from the controller itself', markSimulated: false };
  }
  return { ok: true, markSimulated: simulated };
}
```

### `backend/src/services/hardwareService.js`

**Purpose:** NEW. Hardware discovery read/update with audit, gateway status, gateway connection test.

```javascript
/**
 * Phase 9 — hardware discovery profile of a screen's controller, and gateway status/tests.
 * Only facts and their confidence are stored. Nothing here contacts a controller or scans a
 * network: values come from the device label, the LedArt Lite app, vendor documentation or IT.
 */
import { HARDWARE_COLOR_MODES, HARDWARE_FIELD_SOURCES, HARDWARE_FIELD_STATUS, HARDWARE_NETWORK_TYPES, HARDWARE_TEXT_FIELDS, INTEGRATION_METHODS } from '../config/constants.js';
import { Gateway, PublishingLog, Screen } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAudit } from './auditService.js';
import { testGatewayConnection, toGatewayDTO } from './gatewayService.js';
import { FIELD_LABELS, checkHardwareValue, hardwareReadiness } from './hardwarePolicy.js';

const OPTIONS = { networkType: HARDWARE_NETWORK_TYPES, colorMode: HARDWARE_COLOR_MODES, integrationMethod: INTEGRATION_METHODS, status: HARDWARE_FIELD_STATUS, source: HARDWARE_FIELD_SOURCES };

function profileOut(p = {}) {
  const fields = {};
  for (const f of HARDWARE_TEXT_FIELDS) {
    const x = p[f] || {};
    fields[f] = { value: x.value || '', status: x.value ? x.status || 'unknown' : 'unknown', source: x.source || '', note: x.note || '' };
  }
  return { fields, checklist: { ...(p.checklist || {}) }, notes: p.notes || '', updatedAt: p.updatedAt || null, updatedBy: p.updatedBy || null };
}

export async function getHardware(id) {
  const s = await Screen.findById(id).select('name code integrationMode isDemo dimensions controller capabilities gateway hardwareProfile').populate({ path: 'gateway', select: 'name isSimulated' }).populate({ path: 'hardwareProfile.updatedBy', select: 'name' }).lean();
  if (!s) throw ApiError.notFound('Screen not found');
  const profile = profileOut(s.hardwareProfile);
  return {
    screen: { _id: s._id, name: s.name, code: s.code, integrationMode: s.integrationMode, isDemo: s.isDemo, dimensions: s.dimensions, controller: s.controller, displayConfirmation: s.capabilities?.displayConfirmation === true, gateway: s.gateway },
    profile,
    readiness: hardwareReadiness(profile.fields),
    labels: FIELD_LABELS,
    options: OPTIONS,
  };
}

export async function updateHardware(user, id, body, req) {
  const screen = await Screen.findById(id);
  if (!screen) throw ApiError.notFound('Screen not found');
  const errors = [];
  const changed = [];
  for (const [field, input] of Object.entries(body.fields || {})) {
    if (!input) continue;
    const msg = checkHardwareValue(field, input.value);
    if (msg) errors.push({ field: `fields.${field}`, message: msg });
    if (input.status === 'verified' && !input.source) errors.push({ field: `fields.${field}`, message: 'Say where a verified value comes from (label, vendor documentation…)' });
    if (input.status !== 'unknown' && !input.value) errors.push({ field: `fields.${field}`, message: 'Enter the value or mark it unknown' });
  }
  if (errors.length) throw new ApiError(400, 'VALIDATION_ERROR', 'Check the hardware information', errors);
  for (const [field, input] of Object.entries(body.fields || {})) {
    if (!input) continue;
    const next = { value: input.value, status: input.value ? input.status : 'unknown', source: input.value ? input.source : '', note: input.note };
    const before = screen.hardwareProfile?.[field] || {};
    if (before.value !== next.value || before.status !== next.status || before.source !== next.source || (before.note || '') !== next.note) {
      screen.set(`hardwareProfile.${field}`, next);
      changed.push(field);
    }
  }
  if (body.checklist) for (const [k, v] of Object.entries(body.checklist)) screen.set(`hardwareProfile.checklist.${k}`, v);
  if (body.notes !== undefined) screen.set('hardwareProfile.notes', body.notes);
  screen.set('hardwareProfile.updatedBy', user.id);
  screen.set('hardwareProfile.updatedAt', new Date());
  await screen.save();
  const readiness = hardwareReadiness(screen.hardwareProfile);
  await recordAudit(req, {
    action: 'screen.hardware.update',
    entityType: 'Screen',
    entityId: screen._id,
    message: `Updated hardware information of "${screen.name}" (${readiness.readiness})`,
    metadata: { changed, readiness: readiness.readiness },
  });
  return getHardware(id);
}

// ------------------------------------------------------------------ gateways

export async function gatewayStatus(id) {
  const gw = await Gateway.findById(id).lean();
  if (!gw) throw ApiError.notFound('Gateway not found');
  const since = new Date(Date.now() - 24 * 3600e3);
  const [agg, last, screens] = await Promise.all([
    PublishingLog.aggregate([{ $match: { gateway: gw._id, createdAt: { $gte: since } } }, { $group: { _id: '$state', count: { $sum: 1 } } }]),
    PublishingLog.findOne({ gateway: gw._id }).sort({ updatedAt: -1 }).select('updatedAt state').lean(),
    Screen.find({ gateway: gw._id }).select('name code integrationMode controller.brand controller.model').lean(),
  ]);
  return {
    ...toGatewayDTO(gw),
    last24h: Object.fromEntries(agg.map((a) => [a._id, a.count])),
    lastCommunicationAt: [gw.lastHeartbeatAt, last?.updatedAt, gw.agentInfo?.reportedAt].filter(Boolean).sort((a, b) => b - a)[0] || null,
    screens,
  };
}

export async function testGateway(user, id, { screenIds = [] } = {}, req) {
  const gw = await Gateway.findById(id);
  if (!gw) throw ApiError.notFound('Gateway not found');
  if (!gw.isActive) throw new ApiError(409, 'GATEWAY_DISABLED', 'This gateway is disabled');
  const started = new Date();
  const result = gw.isSimulated
    ? { ok: true, code: 'OK', detail: 'In-process SIMULATED gateway (browser display pages only — no physical LED)', latencyMs: 0, adapters: [{ id: 'browser-simulator', label: 'Browser simulator', simulated: true }], screens: [], simulatedOnly: true }
    : await testGatewayConnection(gw._id, { screenIds });
  gw.lastTest = { at: started, ok: result.ok, code: result.code, detail: result.detail, latencyMs: result.latencyMs, simulatedOnly: result.simulatedOnly ?? null };
  await gw.save();
  await recordAudit(req, {
    action: 'gateway.test',
    entityType: 'Gateway',
    entityId: gw._id,
    outcome: result.ok ? 'success' : 'failure',
    message: `Tested gateway "${gw.name}": ${result.ok ? 'OK' : result.code}${result.simulatedOnly ? ' (simulated adapters only)' : ''}`,
    metadata: { code: result.code, latencyMs: result.latencyMs, simulatedOnly: result.simulatedOnly ?? null },
  });
  return { ...result, gateway: toGatewayDTO(gw) };
}
```

### `backend/src/services/ledJobService.js`

**Purpose:** NEW. LED jobs: create with duplicate prevention, list, detail, retry limits, operator summary.

```javascript
/**
 * Phase 9 — LED JOBS. An "LED job" is one delivery of one approved announcement to one screen:
 * the existing PublishingLog (Phase 5), which already carries the six delivery states
 *   queued → gateway_received → accepted_by_controller → display_confirmed | failed | unknown
 * This service adds the operator-facing job API on top of the existing publishing workflow:
 *   - duplicate prevention (client request id = idempotency key; no second job while one is in flight)
 *   - retry limits (LED_MAX_RETRIES) on top of the existing retry rules
 *   - job detail with the full evidence history, and an operator summary
 * It never publishes unapproved announcements: publishAnnouncement() enforces the approval rules.
 */
import { DELIVERY_STATES as D } from '../config/constants.js';
import { env } from '../config/env.js';
import { Gateway, PublishingLog, Screen } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/sanitize.js';
import { hardwareReadiness } from './hardwarePolicy.js';
import { deliveryDTO, publishAnnouncement, retryDelivery } from './ledService.js';
import { toGatewayDTO } from './gatewayService.js';

export const IN_FLIGHT = [D.QUEUED, D.GATEWAY_RECEIVED];
export const PENDING = [D.QUEUED, D.GATEWAY_RECEIVED, D.ACCEPTED_BY_CONTROLLER];

const POPULATE = [
  { path: 'announcement', select: 'title status' },
  { path: 'screen', select: 'name code slug integrationMode' },
  { path: 'initiatedBy', select: 'name role' },
  { path: 'gateway', select: 'name isSimulated' },
];

/** Job DTO = delivery DTO + what an operator needs to act on it. */
export function jobDTO(log) {
  const base = deliveryDTO(log);
  const gw = log.gateway;
  return {
    ...base,
    gateway: gw?.name ? { _id: String(gw._id), name: gw.name, isSimulated: gw.isSimulated } : gw ? { _id: String(gw) } : null,
    screenMode: log.screen?.integrationMode || null,
    controllerResponse: log.controllerResponse ?? null,
    retryable: [D.FAILED, D.UNKNOWN].includes(log.state) && (log.retryCount || 0) < env.ledMaxRetries,
    retriesLeft: Math.max(0, env.ledMaxRetries - (log.retryCount || 0)),
    physicalDisplayConfirmed: log.state === D.DISPLAY_CONFIRMED && !log.isSimulated,
  };
}

/**
 * Create LED jobs for an approved announcement on selected screens.
 * @param body {{ announcementId, screenIds, requestId? }}  requestId = client idempotency key
 */
export async function createJobs(user, { announcementId, screenIds, requestId }, req) {
  const unique = [...new Set(screenIds.map(String))];
  // Same request sent twice (double click, network retry) → the same jobs, never new ones.
  const attemptId = requestId ? `req:${user.id}:${requestId}` : undefined;
  if (attemptId) {
    const previous = await PublishingLog.find({ attemptId }).populate(POPULATE);
    if (previous.length) {
      if (previous.some((p) => String(p.announcement?._id ?? p.announcement) !== String(announcementId))) {
        throw new ApiError(409, 'REQUEST_ID_REUSED', 'This request id was already used for another announcement');
      }
      return { duplicate: true, jobs: previous.map(jobDTO) };
    }
  }
  // No second job for a screen while one is still on its way.
  const since = new Date(Date.now() - env.ledDuplicateWindowMinutes * 60_000);
  const inFlight = await PublishingLog.find({ announcement: announcementId, screen: { $in: unique }, state: { $in: IN_FLIGHT }, createdAt: { $gte: since } })
    .populate({ path: 'screen', select: 'name' })
    .lean();
  if (inFlight.length) {
    throw new ApiError(
      409,
      'DUPLICATE_JOB',
      `A delivery of this announcement is already in progress on ${inFlight.map((l) => l.screen?.name || 'a screen').join(', ')}. Wait for its result or retry it once it fails.`,
      inFlight.map((l) => ({ field: 'screenIds', message: String(l.screen?._id ?? l.screen), jobId: String(l._id) })),
    );
  }
  const result = await publishAnnouncement(user, { announcementId, screenIds: unique, attemptId }, req);
  const logs = await PublishingLog.find({ attemptId: result.attemptId }).populate(POPULATE);
  return { duplicate: false, announcement: result.announcement, jobs: logs.map(jobDTO) };
}

export async function listJobs({ page = 1, limit = 25, state, pending, screen, gateway, simulated, search }) {
  const filter = {};
  if (pending) filter.state = { $in: PENDING };
  else if (state?.length) filter.state = { $in: state };
  if (screen) filter.screen = screen;
  if (gateway) filter.gateway = gateway;
  if (simulated === 'true') filter.isSimulated = true;
  if (simulated === 'false') filter.isSimulated = false;
  if (search) filter.announcementTitle = new RegExp(escapeRegex(search), 'i');
  const [items, total] = await Promise.all([
    PublishingLog.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).populate(POPULATE),
    PublishingLog.countDocuments(filter),
  ]);
  return { items: items.map(jobDTO), meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
}

export async function getJob(id) {
  const log = await PublishingLog.findById(id).populate(POPULATE);
  if (!log) throw ApiError.notFound('LED job not found');
  const attempts = await PublishingLog.find({ announcement: log.announcement?._id ?? log.announcement, screen: log.screen?._id ?? log.screen })
    .sort({ createdAt: -1 })
    .limit(20)
    .select('state isSimulated trigger retryCount createdAt errorCode')
    .lean();
  return { ...jobDTO(log), attempts: attempts.map((a) => ({ _id: String(a._id), state: a.state, isSimulated: a.isSimulated, trigger: a.trigger, retryCount: a.retryCount, errorCode: a.errorCode, createdAt: a.createdAt })) };
}

/** Retry a failed/unknown job, at most LED_MAX_RETRIES times, never while a newer attempt is in flight. */
export async function retryJob(user, id, req) {
  const log = await PublishingLog.findById(id).lean();
  if (!log) throw ApiError.notFound('LED job not found');
  if ((log.retryCount || 0) >= env.ledMaxRetries) {
    throw new ApiError(409, 'RETRY_LIMIT_REACHED', `This job was already retried ${log.retryCount} times (limit ${env.ledMaxRetries}). Check the gateway and controller, then publish again.`);
  }
  const newer = await PublishingLog.exists({ announcement: log.announcement, screen: log.screen, state: { $in: IN_FLIGHT }, createdAt: { $gt: log.createdAt } });
  if (newer) throw new ApiError(409, 'DUPLICATE_JOB', 'A newer delivery of this announcement to this screen is already in progress');
  const dto = await retryDelivery(user, id, req);
  return getJob(dto._id);
}

/** Operator dashboard data: job counts, gateways, screens with hardware readiness. */
export async function operatorSummary(now = new Date()) {
  const since = new Date(now.getTime() - 24 * 3600e3);
  const [byState, recentFailed, gateways, screens, pendingCount] = await Promise.all([
    PublishingLog.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: { state: '$state', simulated: '$isSimulated' }, count: { $sum: 1 } } }]),
    PublishingLog.find({ state: D.FAILED }).sort({ updatedAt: -1 }).limit(5).populate(POPULATE),
    Gateway.find({ isDeleted: { $ne: true } }).sort({ isSimulated: -1, name: 1 }).lean(),
    Screen.find({ isActive: true }).select('name code slug integrationMode isDemo displayStatus dimensions controller capabilities gateway hardwareProfile lastSuccessfulDeliveryAt lastContentUpdateAt').populate({ path: 'gateway', select: 'name isSimulated' }).sort({ name: 1 }).lean(),
    PublishingLog.countDocuments({ state: { $in: PENDING } }),
  ]);
  const counts = { real: {}, simulated: {} };
  for (const r of byState) counts[r._id.simulated ? 'simulated' : 'real'][r._id.state] = r.count;
  const gatewayDTOs = gateways.map(toGatewayDTO);
  const screenRows = screens.map((s) => {
    const hw = hardwareReadiness(s.hardwareProfile || {});
    return {
      _id: s._id,
      name: s.name,
      code: s.code,
      slug: s.slug,
      integrationMode: s.integrationMode,
      isDemo: s.isDemo,
      displayStatus: s.displayStatus,
      dimensions: s.dimensions,
      controller: s.controller,
      displayConfirmation: s.capabilities?.displayConfirmation === true,
      gateway: s.gateway ? { _id: s.gateway._id, name: s.gateway.name, isSimulated: s.gateway.isSimulated } : null,
      hardware: { readiness: hw.readiness, knownCount: hw.knownCount, total: hw.total, adapterAllowed: hw.adapterAllowed },
      lastContentUpdateAt: s.lastContentUpdateAt,
      lastSuccessfulDeliveryAt: s.lastSuccessfulDeliveryAt,
    };
  });
  // "Real hardware" only when a hardware screen's gateway is connected and runs a non-simulated adapter.
  const realHardwareActive = gatewayDTOs.some((g) => !g.isSimulated && g.connected && g.agent && !g.agent.simulatedOnly);
  return {
    simulatorMode: !realHardwareActive,
    realHardwareActive,
    pendingJobs: pendingCount,
    last24h: counts,
    recentFailed: recentFailed.map(jobDTO),
    gateways: gatewayDTOs,
    screens: screenRows,
    limits: { maxRetries: env.ledMaxRetries, duplicateWindowMinutes: env.ledDuplicateWindowMinutes },
  };
}
```

### `backend/src/services/gatewayService.js`

**Purpose:** UPDATED. Agent self-report, validated heartbeat, report decision rules, simulated marking, gateway:test round trip.

```javascript
import crypto from 'node:crypto';
import { DELIVERY_STATE_VALUES } from '../config/constants.js';
import { env } from '../config/env.js';
import { Campus, Gateway, PublishingLog, Screen } from '../models/index.js';
import { emitToMonitors } from '../socket/index.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAudit } from './auditService.js';
import { gatewayReportDecision } from './hardwarePolicy.js';
import { effectiveConnectionStatus } from './screenStatus.js';
import { heartbeatSchema } from '../validation/screenSchemas.js';

/**
 * GATEWAY SERVICE
 * A gateway is a small computer on the college LAN (e.g. Raspberry Pi) running the gateway agent
 * (Phase 8). It keeps an OUTBOUND Socket.IO connection to "/gateway", authenticated with its own
 * API key, so the college network never needs an inbound port.
 *
 * Protocol (defined by THIS platform — not a controller API):
 *   server → gateway  "gateway:publish"  { logId, attemptId, screen, content }  ack: { received: true } | { received: false, code, message }
 *   server → gateway  "gateway:clear"    { screenId, contentId }
 *   gateway → server  "gateway:delivery" { logId, state: accepted_by_controller | display_confirmed | failed, detail?, code? }
 *   gateway → server  "gateway:heartbeat" { screens?: [{ screenId, reachable, adapter?, simulated? }], agent?: {…} }
 *   server → gateway  "gateway:test"     { screenIds? }  ack: { ok, agentVersion, adapters[], screens[] }   (Phase 9)
 * Phase 9: publish acks and delivery reports carry { adapter, simulated }. A simulated adapter
 * marks the delivery as simulated, and only a real controller that can confirm display may
 * report "display_confirmed" (see hardwarePolicy.gatewayReportDecision).
 * The gateway's controller ADAPTERS translate content into a vendor's DOCUMENTED API/SDK/protocol.
 * Until such an adapter exists for a screen's controller, the gateway must answer
 * { received: false, code: "NO_ADAPTER" } — the platform never invents controller commands.
 */

let gatewayNs = null;
const live = new Map(); // gatewayId → Set<socketId>
let deliveryHandler = null; // set by ledService (avoids an import cycle)

export const gatewayRoom = (id) => `gateway:${String(id)}`;
const hash = (key) => crypto.createHash('sha256').update(String(key)).digest('hex');

export function onGatewayDelivery(handler) {
  deliveryHandler = handler;
}

// Phase 6: called when a gateway (re)connects, so failed deliveries on its screens are retried.
let connectHandler = null;
export function onGatewayConnected(handler) {
  connectHandler = handler;
}

export function isGatewayConnected(gatewayId) {
  return (live.get(String(gatewayId))?.size || 0) > 0;
}

/** Effective status: the in-process simulated gateway is always "online (simulated)". */
export function gatewayStatus(gw) {
  if (!gw) return 'none';
  if (gw.isSimulated) return 'online';
  if (isGatewayConnected(gw._id)) return 'online';
  return effectiveConnectionStatus(gw);
}

export function toGatewayDTO(gw) {
  return {
    _id: gw._id,
    name: gw.name,
    location: gw.location,
    type: gw.type,
    isSimulated: gw.isSimulated,
    isActive: gw.isActive,
    status: gatewayStatus(gw),
    connected: gw.isSimulated ? true : isGatewayConnected(gw._id),
    lastHeartbeatAt: gw.lastHeartbeatAt,
    connectedAt: gw.connectedAt,
    lastDisconnectAt: gw.lastDisconnectAt,
    apiKeyPrefix: gw.apiKeyPrefix,
    softwareVersion: gw.softwareVersion,
    supportedAdapters: gw.supportedAdapters || [],
    agent: gw.isSimulated ? null : agentSummary(gw),
    lastTest: gw.lastTest?.at ? gw.lastTest : null,
    note: gw.isSimulated
      ? 'In-process simulated gateway: delivers to browser display pages only.'
      : 'Physical gateway agent. Status is based on its own connection and heartbeats.',
  };
}

/** Phase 9: the agent's self-report, and whether every adapter it runs is simulated. */
function agentSummary(gw) {
  const a = gw.agentInfo || {};
  if (!a.reportedAt) return null;
  const adapters = a.adapters || [];
  return {
    agentVersion: a.agentVersion,
    platform: a.platform,
    queueDepth: a.queueDepth,
    outboxDepth: a.outboxDepth,
    adapters,
    screens: a.screens || [],
    lastError: a.lastError,
    reportedAt: a.reportedAt,
    simulatedOnly: adapters.length > 0 && adapters.every((x) => x.simulated),
  };
}

// ------------------------------------------------------------------ registry

function newKey() {
  return `gk_${crypto.randomBytes(32).toString('base64url')}`;
}

export async function listGateways() {
  const items = await Gateway.find({}).sort({ isSimulated: -1, name: 1 }).lean();
  return items.map(toGatewayDTO);
}

/** Register a physical gateway. The API key is returned ONCE; only its hash is stored. */
export async function registerGateway(user, body, req) {
  const campus = body.campus || (await Campus.findOne({ isActive: true }).sort({ createdAt: 1 }).select('_id').lean())?._id;
  if (!campus) throw ApiError.badRequest('Create a campus first');
  const apiKey = newKey();
  const gw = await Gateway.create({
    name: body.name,
    location: body.location || '',
    campus,
    type: body.type || 'raspberry_pi',
    isSimulated: false,
    apiKeyHash: hash(apiKey),
    apiKeyPrefix: apiKey.slice(0, 10),
    supportedAdapters: body.supportedAdapters || [],
    registeredBy: user.id,
  });
  await recordAudit(req, { action: 'gateway.register', entityType: 'Gateway', entityId: gw._id, message: `Registered gateway "${gw.name}"` });
  return { gateway: toGatewayDTO(gw), apiKey };
}

export async function rotateGatewayKey(user, id, req) {
  const gw = await Gateway.findById(id);
  if (!gw) throw ApiError.notFound('Gateway not found');
  if (gw.isSimulated) throw ApiError.badRequest('The simulated gateway has no key');
  const apiKey = newKey();
  gw.apiKeyHash = hash(apiKey);
  gw.apiKeyPrefix = apiKey.slice(0, 10);
  await gw.save();
  if (gatewayNs) gatewayNs.in(gatewayRoom(gw._id)).disconnectSockets(true); // old key sessions end
  await recordAudit(req, { action: 'gateway.rotate_key', entityType: 'Gateway', entityId: gw._id, message: `Rotated key for "${gw.name}"` });
  return { gateway: toGatewayDTO(gw), apiKey };
}

export async function updateGateway(user, id, body, req) {
  const gw = await Gateway.findById(id);
  if (!gw) throw ApiError.notFound('Gateway not found');
  for (const k of ['name', 'location', 'isActive', 'supportedAdapters']) if (body[k] !== undefined) gw[k] = body[k];
  await gw.save();
  if (body.isActive === false && gatewayNs) gatewayNs.in(gatewayRoom(gw._id)).disconnectSockets(true);
  await recordAudit(req, { action: 'gateway.update', entityType: 'Gateway', entityId: gw._id, message: `Updated gateway "${gw.name}"` });
  return toGatewayDTO(gw);
}

/** Verify a gateway's credentials. Returns the gateway or null (constant-time comparison). */
export async function verifyGatewayKey(gatewayId, apiKey) {
  if (!/^[a-f0-9]{24}$/i.test(String(gatewayId || '')) || typeof apiKey !== 'string' || apiKey.length > 200) return null;
  const gw = await Gateway.findById(gatewayId).select('+apiKeyHash');
  if (!gw || !gw.isActive || gw.isSimulated || !gw.apiKeyHash) return null;
  const a = Buffer.from(gw.apiKeyHash);
  const b = Buffer.from(hash(apiKey));
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? gw : null;
}

/** Heartbeat from a gateway (HTTP or socket). Screens it reports as reachable get a heartbeat too. */
export async function recordHeartbeat(gw, { screens = [], softwareVersion, agent } = {}) {
  const now = new Date();
  const set = { lastHeartbeatAt: now, status: 'online', ...(softwareVersion ? { softwareVersion: String(softwareVersion).slice(0, 40) } : {}) };
  if (agent) {
    set.agentInfo = {
      agentVersion: agent.agentVersion || '',
      platform: agent.platform || '',
      queueDepth: agent.queueDepth || 0,
      outboxDepth: agent.outboxDepth || 0,
      adapters: agent.adapters || [],
      screens: screens.map((x) => ({ screenId: String(x.screenId), adapter: x.adapter || '', simulated: x.simulated === true, reachable: x.reachable ?? null, detail: x.detail || '' })),
      lastError: agent.lastError || '',
      reportedAt: now,
    };
  }
  await Gateway.updateOne({ _id: gw._id }, { $set: set });
  const reachable = screens.filter((s) => s && s.reachable === true && /^[a-f0-9]{24}$/i.test(String(s.screenId))).map((s) => s.screenId);
  if (reachable.length) {
    // Only screens that belong to THIS gateway can be vouched for by it.
    await Screen.updateMany({ _id: { $in: reachable }, gateway: gw._id, integrationMode: 'hardware' }, { $set: { lastHeartbeatAt: now } });
  }
  return { ok: true, at: now.toISOString() };
}

// ------------------------------------------------------------------ Socket.IO namespace

export function registerGatewayNamespace(io) {
  gatewayNs = io.of('/gateway');

  gatewayNs.use(async (socket, next) => {
    const { gatewayId, apiKey } = socket.handshake.auth || {};
    const gw = await verifyGatewayKey(gatewayId, apiKey).catch(() => null);
    if (!gw) {
      const err = new Error('Gateway authentication failed');
      err.data = { code: 'GATEWAY_AUTH_FAILED' };
      return next(err);
    }
    socket.data.gatewayId = String(gw._id);
    socket.data.gatewayName = gw.name;
    return next();
  });

  gatewayNs.on('connection', async (socket) => {
    const id = socket.data.gatewayId;
    socket.join(gatewayRoom(id));
    if (!live.has(id)) live.set(id, new Set());
    live.get(id).add(socket.id);
    const now = new Date();
    await Gateway.updateOne({ _id: id }, { $set: { status: 'online', connectedAt: now, lastHeartbeatAt: now } }).catch(() => {});
    emitToMonitors('gateway:status', { gatewayId: id, status: 'online', at: now.toISOString() });
    if (connectHandler) Promise.resolve(connectHandler(id, now)).catch((err) => console.error('[gateway] reconnect handler failed:', err.message));

    socket.on('gateway:heartbeat', async (payload = {}, ack) => {
      const parsed = heartbeatSchema.safeParse(payload);
      if (!parsed.success) {
        if (typeof ack === 'function') ack({ ok: false, code: 'INVALID_HEARTBEAT', message: parsed.error.issues[0]?.message || 'Invalid heartbeat' });
        return;
      }
      const gw = await Gateway.findById(id);
      const res = gw ? await recordHeartbeat(gw, parsed.data).catch(() => ({ ok: false })) : { ok: false };
      if (typeof ack === 'function') ack(res);
    });

    socket.on('gateway:delivery', async (payload = {}, ack) => {
      try {
        if (!DELIVERY_STATE_VALUES.includes(payload.state) || !/^[a-f0-9]{24}$/i.test(String(payload.logId))) {
          throw ApiError.badRequest('Invalid delivery update');
        }
        const log = await PublishingLog.findById(payload.logId);
        // A gateway may only report on deliveries that were sent THROUGH IT.
        if (!log || String(log.gateway) !== id) throw ApiError.notFound('Delivery not found for this gateway');
        const screen = await Screen.findById(log.screen).select('integrationMode capabilities').lean();
        const decision = gatewayReportDecision(
          { state: payload.state, simulated: payload.simulated === true, displayConfirmedByController: payload.displayConfirmedByController === true },
          { screenCanConfirm: screen?.capabilities?.displayConfirmation === true, screenIsSimulated: screen?.integrationMode === 'simulated' || log.isSimulated },
        );
        if (decision.markSimulated && !log.isSimulated) await markSimulated(log._id, payload.adapter);
        if (!decision.ok) {
          if (typeof ack === 'function') ack({ ok: false, code: decision.code, message: decision.message, state: log.state });
          return;
        }
        // A report can overtake the backend's own "gateway received" step: record that step first,
        // so the history always reads queued → gateway received → controller accepted.
        if (log.state === 'queued' && deliveryHandler) await deliveryHandler(log, 'gateway_received', 'Gateway received the job (implied by its delivery report)');
        const detail = `${String(payload.detail || '').slice(0, 280)}${decision.markSimulated ? ' (simulated controller)' : ''}`;
        const updated = deliveryHandler ? await deliveryHandler(log, payload.state, detail, payload.code) : null;
        if (typeof ack === 'function') ack({ ok: true, state: updated?.state ?? log.state });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, code: err.code || 'ERROR', message: err.message });
      }
    });

    socket.on('disconnect', async () => {
      const set = live.get(id);
      set?.delete(socket.id);
      if (!set || set.size === 0) {
        live.delete(id);
        const at = new Date();
        await Gateway.updateOne({ _id: id }, { $set: { status: 'offline', lastDisconnectAt: at } }).catch(() => {});
        // Screens behind this gateway are unreachable now.
        await Screen.updateMany({ gateway: id, integrationMode: 'hardware' }, { $set: { lastDisconnectAt: at } }).catch(() => {});
        // Deliveries that the gateway received but never confirmed: outcome now unknown.
        const stuck = await PublishingLog.find({ gateway: id, state: { $in: ['queued', 'gateway_received', 'accepted_by_controller'] } });
        for (const log of stuck) {
          if (deliveryHandler) await deliveryHandler(log, 'unknown', 'Gateway disconnected before confirming delivery').catch(() => {});
        }
        emitToMonitors('gateway:status', { gatewayId: id, status: 'offline', at: at.toISOString() });
      }
    });
  });

  return gatewayNs;
}

/**
 * Hand one delivery to the screen's gateway and wait for its acknowledgement.
 * Resolves { ok, code?, message? } — ok means the gateway RECEIVED it (not that the LED shows it).
 */
export function sendToGateway(gatewayId, payload, timeoutMs = env.gatewayAckTimeoutMs) {
  if (!gatewayNs || !isGatewayConnected(gatewayId)) {
    return Promise.resolve({ ok: false, code: 'GATEWAY_OFFLINE', message: 'The gateway is not connected' });
  }
  return new Promise((resolve) => {
    gatewayNs
      .to(gatewayRoom(gatewayId))
      .timeout(timeoutMs)
      .emit('gateway:publish', payload, (err, responses) => {
        const r = Array.isArray(responses) ? responses.find(Boolean) : null;
        if (r?.received === true) return resolve({ ok: true, duplicate: r.duplicate === true, simulated: r.simulated === true, adapter: /^[a-z0-9_-]{1,40}$/.test(String(r.adapter || '')) ? r.adapter : '' });
        if (r && r.received === false) return resolve({ ok: false, code: String(r.code || 'GATEWAY_REJECTED').slice(0, 60), message: String(r.message || 'Gateway rejected the content').slice(0, 300) });
        return resolve({ ok: false, code: err ? 'GATEWAY_TIMEOUT' : 'GATEWAY_NO_ACK', message: 'The gateway did not acknowledge in time', timedOut: true });
      });
  });
}

export function sendClearToGateway(gatewayId, payload) {
  if (gatewayNs && isGatewayConnected(gatewayId)) gatewayNs.to(gatewayRoom(gatewayId)).emit('gateway:clear', payload);
}

/** Phase 9: a delivery handled by a SIMULATED adapter is recorded as simulated (never the reverse). */
export async function markSimulated(logId, adapter) {
  const name = /^[a-z0-9_-]{1,40}$/.test(String(adapter || '')) ? `gateway:${adapter}` : 'gateway:simulated';
  const log = await PublishingLog.findById(logId).select('state isSimulated').lean();
  if (!log || log.isSimulated) return;
  await PublishingLog.updateOne(
    { _id: logId, isSimulated: false },
    { $set: { isSimulated: true, adapter: name }, $push: { stateHistory: { state: log.state, at: new Date(), detail: 'The gateway used a SIMULATED controller adapter — no physical LED was addressed' } } },
  );
}

/**
 * Phase 9: connection test — a round trip to the gateway agent, which also checks its controller
 * adapters (a simulated adapter reports itself as simulated). Never sends content to a controller.
 */
export function testGatewayConnection(gatewayId, { screenIds = [], timeoutMs = env.gatewayAckTimeoutMs } = {}) {
  if (!gatewayNs || !isGatewayConnected(gatewayId)) {
    return Promise.resolve({ ok: false, code: 'GATEWAY_OFFLINE', detail: 'The gateway agent is not connected', latencyMs: null });
  }
  const started = Date.now();
  return new Promise((resolve) => {
    gatewayNs
      .to(gatewayRoom(gatewayId))
      .timeout(timeoutMs)
      .emit('gateway:test', { screenIds }, (err, responses) => {
        const r = Array.isArray(responses) ? responses.find(Boolean) : null;
        const latencyMs = Date.now() - started;
        // Any answering agent counts (an extra, silent connection must not hide a healthy one).
        if (!r) return resolve({ ok: false, code: 'GATEWAY_TIMEOUT', detail: err ? 'The gateway did not answer the test in time' : 'The gateway gave no answer', latencyMs });
        const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, n);
        const adapters = (Array.isArray(r.adapters) ? r.adapters : []).slice(0, 20).map((a) => ({ id: clean(a.id, 40), label: clean(a.label, 100), simulated: a.simulated === true }));
        const screens = (Array.isArray(r.screens) ? r.screens : []).slice(0, 200).map((x) => ({
          screenId: clean(x.screenId, 24),
          adapter: clean(x.adapter, 40),
          simulated: x.simulated === true,
          reachable: typeof x.reachable === 'boolean' ? x.reachable : null,
          detail: clean(x.detail, 200),
        }));
        const simulatedOnly = adapters.length > 0 && adapters.every((a) => a.simulated);
        return resolve({ ok: r.ok === true, code: r.ok === true ? 'OK' : clean(r.code || 'AGENT_ERROR', 60), detail: clean(r.detail || (simulatedOnly ? 'Gateway answered; only SIMULATED controller adapters are active' : 'Gateway answered'), 300), latencyMs, agentVersion: clean(r.agentVersion, 40), adapters, screens, simulatedOnly });
      });
  });
}
```

### `backend/src/services/controllerAdapter.js`

**Purpose:** UPDATED. Gateway relay records the agent's adapter and simulated flag.

```javascript
/**
 * CONTROLLER ADAPTER INTERFACE (hardware abstraction layer)
 *
 * Every way of delivering content to a screen implements the same five methods:
 *   connect()                       → { ok, detail }
 *   getStatus()                     → { reachable: boolean|null, detail }
 *   publishContent(item, ctx)       → async generator-free: returns an ordered list of evidence
 *                                     steps [{ state, detail, code? }] (see DELIVERY_STATES)
 *   clearContent(ctx)               → { ok }
 *   getCapabilities()               → { text, scrolling, image, video, displayConfirmation, simulated }
 *
 * Phase 5 ships exactly two adapters — and deliberately NO vendor adapters:
 *   SimulatedControllerAdapter  browser display pages (/display/<slug>) via Socket.IO "/display"
 *   GatewayRelayAdapter         hands content to the screen's gateway agent; the GATEWAY runs the
 *                               vendor adapter (Phase 8) built from that vendor's DOCUMENTED API/SDK.
 * The server never sends controller commands itself and never invents controller APIs.
 */
import { DELIVERY_STATES as D } from '../config/constants.js';
import { pushToScreen, receiverCount } from './displayService.js';
import { isGatewayConnected, markSimulated, sendClearToGateway, sendToGateway } from './gatewayService.js';

export class SimulatedControllerAdapter {
  constructor(screen) {
    this.screen = screen;
    this.name = 'simulated';
  }

  async connect() {
    return { ok: true, detail: 'In-process simulated gateway' };
  }

  async getStatus() {
    const n = receiverCount(this.screen._id);
    return { reachable: n > 0, detail: n ? `${n} simulated display page(s) open` : 'No simulated display page open' };
  }

  getCapabilities() {
    return { text: true, scrolling: true, image: true, video: true, displayConfirmation: true, simulated: true };
  }

  /** Evidence comes from the browser receiver's acknowledgement after it renders the item. */
  async publishContent(item) {
    const steps = [{ state: D.GATEWAY_RECEIVED, detail: 'In-process simulated gateway received the content' }];
    const { receivers, acks } = await pushToScreen(this.screen._id, item);
    if (receivers === 0) {
      steps.push({
        state: D.UNKNOWN,
        detail: 'No simulated display page is open for this screen. The content is stored and will appear when one connects.',
      });
      return steps;
    }
    const accepted = acks.filter((a) => a && a.accepted);
    const rendered = acks.filter((a) => a && a.rendered);
    if (!accepted.length) {
      const failure = acks.find((a) => a && a.accepted === false);
      steps.push(
        failure
          ? { state: D.FAILED, code: 'RECEIVER_REJECTED', detail: String(failure.reason || 'Simulated receiver could not render the content').slice(0, 300) }
          : { state: D.UNKNOWN, detail: 'Simulated display did not acknowledge in time' },
      );
      return steps;
    }
    steps.push({ state: D.ACCEPTED_BY_CONTROLLER, detail: `Accepted by ${accepted.length} simulated receiver(s)` });
    if (rendered.length) {
      steps.push({ state: D.DISPLAY_CONFIRMED, detail: `Rendered in ${rendered.length} browser simulator(s) — not a physical LED` });
    }
    return steps;
  }

  async clearContent() {
    return { ok: true }; // display pages re-sync automatically
  }
}

export class GatewayRelayAdapter {
  constructor(screen) {
    this.screen = screen;
    this.gateway = screen.gateway;
    this.name = `gateway:${screen.controller?.brand || 'unknown'}`;
  }

  async connect() {
    if (!this.gateway) return { ok: false, detail: 'No gateway assigned' };
    return { ok: isGatewayConnected(this.gateway._id ?? this.gateway), detail: 'Gateway connection' };
  }

  async getStatus() {
    return { reachable: this.gateway ? isGatewayConnected(this.gateway._id ?? this.gateway) : false, detail: 'Gateway-reported' };
  }

  getCapabilities() {
    return { ...(this.screen.capabilities?.toObject?.() || this.screen.capabilities || {}), simulated: false };
  }

  /**
   * Only "gateway received" is decided here (from the gateway's acknowledgement).
   * "Controller accepted" / "display confirmed" arrive later via the gateway's "gateway:delivery"
   * reports — and only if the controller can actually report them.
   */
  async publishContent(item, ctx) {
    if (!this.gateway) return [{ state: D.FAILED, code: 'NO_GATEWAY', detail: 'This hardware screen has no gateway assigned' }];
    if (this.gateway.isActive === false) return [{ state: D.FAILED, code: 'GATEWAY_DISABLED', detail: 'The assigned gateway is disabled' }];
    const gatewayId = this.gateway._id ?? this.gateway;
    const res = await sendToGateway(gatewayId, {
      logId: String(ctx.logId),
      attemptId: ctx.attemptId,
      screen: {
        id: String(this.screen._id),
        code: this.screen.code,
        dimensions: this.screen.dimensions,
        controller: {
          brand: this.screen.controller?.brand,
          model: this.screen.controller?.model,
          protocol: this.screen.controller?.protocol,
          connectionType: this.screen.controller?.connectionType,
        },
      },
      content: item,
    });
    if (res.ok) {
      // Phase 9: if the gateway handled it with a SIMULATED adapter, record the delivery as simulated.
      if (res.simulated) await markSimulated(ctx.logId, res.adapter);
      return [{ state: D.GATEWAY_RECEIVED, detail: `Gateway acknowledged receipt${res.adapter ? ` (adapter: ${res.adapter}${res.simulated ? ', SIMULATED' : ''})` : ''}${res.duplicate ? ' — already queued there, not sent twice' : ''}` }];
    }
    if (res.timedOut) return [{ state: D.UNKNOWN, code: res.code, detail: res.message }];
    return [{ state: D.FAILED, code: res.code, detail: res.message }];
  }

  async clearContent(ctx) {
    if (this.gateway) sendClearToGateway(this.gateway._id ?? this.gateway, { screenId: String(this.screen._id), contentId: ctx.contentId });
    return { ok: true };
  }
}

/** Pick the adapter for a screen. Simulated screens never touch hardware. */
export function adapterFor(screen) {
  return screen.integrationMode === 'simulated' ? new SimulatedControllerAdapter(screen) : new GatewayRelayAdapter(screen);
}
```

### `backend/src/services/ledService.js`

**Purpose:** UPDATED. Caller-supplied attemptId (idempotent requests); one failure notification per job.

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
  const started = await Announcement.find({ status: S.SCHEDULED, startAt: { $lte: now } }).select('_id title createdBy').lean();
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

---

## Backend — API

### `backend/src/validation/screenSchemas.js`

**Purpose:** UPDATED. Heartbeat agent info, hardware update, gateway test, LED job create/query schemas.

```javascript
import { z } from 'zod';
import {
  CONNECTION_STATUS,
  CONNECTION_TYPES,
  CONTROLLER_BRANDS,
  CONTROLLER_PROTOCOLS,
  DELIVERY_STATE_VALUES,
  DISPLAY_STATUSES,
  GATEWAY_TYPES,
  HARDWARE_FIELD_SOURCES,
  HARDWARE_FIELD_STATUS,
  HARDWARE_TEXT_FIELDS,
  INTEGRATION_MODES,
  ORIENTATIONS,
  SCREEN_TYPES,
} from '../config/constants.js';
import { SLUG_REGEX } from '../services/displayPolicy.js';
import { sanitizeLine, sanitizeText } from '../utils/sanitize.js';

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');
const line = (min, max, label) =>
  z.string().transform(sanitizeLine).pipe(z.string().min(min, `${label} must be at least ${min} characters`).max(max, `${label} is too long`));
const num = (min, max, label) =>
  z.coerce.number({ invalid_type_error: `${label} must be a number` }).min(min, `${label} must be at least ${min}`).max(max, `${label} must be at most ${max}`);
const int = (min, max, label) => num(min, max, label).int(`${label} must be a whole number`);

const dimensions = z
  .object({
    widthPx: int(8, 16384, 'Width'),
    heightPx: int(8, 16384, 'Height'),
    pixelPitchMm: num(0.5, 50, 'Pixel pitch').nullable().optional(),
    physicalWidthMm: int(1, 100000, 'Physical width').nullable().optional(),
    physicalHeightMm: int(1, 100000, 'Physical height').nullable().optional(),
  })
  .strict();

const controller = z
  .object({
    brand: z.enum(CONTROLLER_BRANDS),
    model: line(0, 100, 'Model').optional(),
    firmwareVersion: line(0, 50, 'Firmware').optional(),
    protocol: z.enum(CONTROLLER_PROTOCOLS).optional(),
    connectionType: z.enum(CONNECTION_TYPES).optional(),
    notes: z.string().transform(sanitizeText).pipe(z.string().max(1000)).optional(),
  })
  .strict();

const capabilities = z
  .object({
    text: z.boolean(),
    scrolling: z.boolean(),
    image: z.boolean(),
    video: z.boolean(),
    displayConfirmation: z.boolean(),
  })
  .partial()
  .strict();

const base = {
  name: line(2, 100, 'Name'),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,30}$/, 'Screen ID: 2–30 letters, digits, "-" or "_"'),
  slug: z.string().trim().toLowerCase().regex(SLUG_REGEX, 'Display URL: lowercase letters, digits and hyphens'),
  campus: objectId,
  building: line(0, 100, 'Building'),
  location: line(0, 200, 'Location'),
  departments: z.array(objectId).max(50),
  screenType: z.enum(SCREEN_TYPES),
  orientation: z.enum(ORIENTATIONS),
  displayStatus: z.enum(DISPLAY_STATUSES),
  integrationMode: z.enum(INTEGRATION_MODES),
  dimensions,
  controller,
  gateway: objectId.nullable(),
  capabilities,
  notes: z.string().transform(sanitizeText).pipe(z.string().max(1000)),
};

export const createScreenSchema = z
  .object({
    ...Object.fromEntries(Object.entries(base).map(([k, v]) => [k, ['name', 'code', 'dimensions'].includes(k) ? v : v.optional()])),
  })
  .strict();

export const updateScreenSchema = z
  .object(Object.fromEntries(Object.entries(base).map(([k, v]) => [k, v.optional()])))
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });

export const listScreensQuery = z
  .object({
    page: int(1, 10000, 'page').optional(),
    limit: int(1, 100, 'limit').optional(),
    search: z.string().trim().max(50).optional(),
    status: z.enum(CONNECTION_STATUS).optional(),
    integrationMode: z.enum(INTEGRATION_MODES).optional(),
    screenType: z.enum(SCREEN_TYPES).optional(),
    displayStatus: z.enum(DISPLAY_STATUSES).optional(),
    campus: objectId.optional(),
    department: objectId.optional(),
    assignable: z.enum(['true', 'false']).optional(),
  })
  .strict();

export const publishSchema = z
  .object({
    announcementId: objectId,
    screenIds: z.array(objectId).min(1, 'Select at least one screen').max(50).transform((ids) => [...new Set(ids.map((i) => i.toLowerCase()))]),
  })
  .strict();

const stateList = z
  .string()
  .trim()
  .max(200)
  .transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean))
  .pipe(z.array(z.enum(DELIVERY_STATE_VALUES)).max(6));

export const deliveriesQuery = z
  .object({
    page: int(1, 10000, 'page').optional().default(1),
    limit: int(1, 50, 'limit').optional().default(20),
    screen: objectId.optional(),
    announcement: objectId.optional(),
    state: stateList.optional(),
    simulated: z.enum(['true', 'false']).optional(),
    search: z.string().trim().max(100).optional(),
  })
  .strict();

export const brandingSchema = z
  .object({
    collegeName: line(0, 120, 'College name').optional(),
    logoMediaId: objectId.nullable().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });

export const gatewayCreateSchema = z
  .object({
    name: line(2, 100, 'Name'),
    location: line(0, 200, 'Location').optional(),
    type: z.enum(GATEWAY_TYPES.filter((t) => t !== 'simulated')).optional(),
    campus: objectId.optional(),
    supportedAdapters: z.array(z.string().trim().regex(/^[a-z0-9_-]{2,40}$/)).max(20).optional(),
  })
  .strict();

export const gatewayUpdateSchema = z
  .object({
    name: line(2, 100, 'Name').optional(),
    location: line(0, 200, 'Location').optional(),
    isActive: z.boolean().optional(),
    supportedAdapters: z.array(z.string().trim().regex(/^[a-z0-9_-]{2,40}$/)).max(20).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });

const agentText = (max) => z.string().max(max).transform((s) => s.replace(/[\u0000-\u001f\u007f]/g, ' ').trim());
export const heartbeatSchema = z
  .object({
    softwareVersion: z.string().max(40).optional(),
    screens: z
      .array(
        z
          .object({
            screenId: objectId,
            reachable: z.boolean().nullable(),
            adapter: z.string().regex(/^[a-z0-9_-]{1,40}$/).optional(),
            simulated: z.boolean().optional(),
            detail: agentText(200).optional(),
          })
          .strict(),
      )
      .max(200)
      .optional(),
    // Phase 9: gateway agent self-report (no secrets accepted)
    agent: z
      .object({
        agentVersion: agentText(40).optional(),
        platform: agentText(60).optional(),
        queueDepth: z.number().int().min(0).max(1_000_000).optional(),
        outboxDepth: z.number().int().min(0).max(1_000_000).optional(),
        adapters: z.array(z.object({ id: z.string().regex(/^[a-z0-9_-]{1,40}$/), label: agentText(100), simulated: z.boolean() }).strict()).max(20).optional(),
        lastError: agentText(300).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

// ---------------- Phase 9: hardware discovery & LED jobs ----------------
const hwField = z
  .object({
    value: z.string().max(300).transform((s) => s.replace(/[\u0000-\u001f\u007f<>]/g, ' ').trim()),
    status: z.enum(HARDWARE_FIELD_STATUS),
    source: z.enum(HARDWARE_FIELD_SOURCES).optional().default(''),
    note: z.string().max(300).transform((s) => s.replace(/[\u0000-\u001f\u007f<>]/g, ' ').trim()).optional().default(''),
  })
  .strict();

export const hardwareUpdateSchema = z
  .object({
    fields: z.object(Object.fromEntries(HARDWARE_TEXT_FIELDS.map((f) => [f, hwField.optional()]))).strict().optional(),
    checklist: z
      .object({
        controllerLabelRecorded: z.boolean().optional(),
        appScreensRecorded: z.boolean().optional(),
        vendorContacted: z.boolean().optional(),
        documentationReceived: z.boolean().optional(),
        networkAdminConsulted: z.boolean().optional(),
      })
      .strict()
      .optional(),
    notes: z.string().max(2000).transform((s) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f<>]/g, ' ')).optional(),
  })
  .strict()
  .refine((v) => v.fields || v.checklist || v.notes !== undefined, { message: 'Nothing to update' });

export const gatewayTestSchema = z.object({ screenIds: z.array(objectId).max(50).optional() }).strict();

export const ledJobCreateSchema = z
  .object({
    announcementId: objectId,
    screenIds: z.array(objectId).min(1, 'Select at least one screen').max(50),
    requestId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/, 'requestId must be 8–64 letters, digits, _ or -').optional(),
  })
  .strict();

export const ledJobsQuery = z
  .object({
    page: z.coerce.number().int().min(1).max(10000).optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(25),
    state: z
      .string()
      .optional()
      .transform((v) => (v ? v.split(',').filter(Boolean) : undefined))
      .pipe(z.array(z.enum(DELIVERY_STATE_VALUES)).max(6).optional()),
    pending: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
    screen: objectId.optional(),
    gateway: objectId.optional(),
    simulated: z.enum(['true', 'false']).optional(),
    search: z.string().trim().max(100).optional(),
  })
  .strict();
```

### `backend/src/routes/screenRoutes.js`

**Purpose:** UPDATED. GET/PUT /api/screens/:id/hardware.

```javascript
import { Router } from 'express';
import { PERMISSIONS as P } from '../config/permissions.js';
import {
  createDisplayKey,
  createScreen,
  deleteDisplayKey,
  getMonitoringSummary,
  getScreen,
  getScreenHistory,
  getScreenStatus,
  listScreens,
  updateScreen,
} from '../controllers/screenController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { requireAnyPermission, requirePermission } from '../middleware/roleMiddleware.js';
import { validateBody, validateQuery } from '../middleware/validationMiddleware.js';
import { createScreenSchema, deliveriesQuery, hardwareUpdateSchema, listScreensQuery, updateScreenSchema } from '../validation/screenSchemas.js';
import { getHardware, updateHardware } from '../services/hardwareService.js';
import { ok } from '../utils/apiResponse.js';
import { assertObjectId } from '../utils/validators.js';

/**
 * LED screen management.
 *   read     screens:read     (Super Admin, Principal, Staff, LED Operator)
 *   monitor  screens:monitor  (Super Admin, Principal, LED Operator) or announcements:publish
 *   manage   screens:manage   (Super Admin only) — register/edit screens, display keys
 *   hardware hardware:manage  (Super Admin, LED Operator) — Phase 9 hardware discovery profile
 */
const router = Router();
router.use(requireDb, authenticate);

const canRead = requirePermission(P.SCREENS_READ);
const canMonitor = requireAnyPermission(P.SCREENS_MONITOR, P.ANN_PUBLISH);
const canManage = requirePermission(P.SCREENS_MANAGE);

router.get('/', canRead, validateQuery(listScreensQuery), listScreens);
router.get('/monitoring/summary', canMonitor, getMonitoringSummary);
router.post('/', canManage, validateBody(createScreenSchema), createScreen);
router.get('/:id', canRead, getScreen);
router.get('/:id/status', canRead, getScreenStatus);
router.get('/:id/history', canMonitor, validateQuery(deliveriesQuery), getScreenHistory);
router.put('/:id', canManage, validateBody(updateScreenSchema), updateScreen);
router.post('/:id/display-key', canManage, createDisplayKey);
router.delete('/:id/display-key', canManage, deleteDisplayKey);

// Phase 9: hardware discovery profile (facts about the physical controller; no secrets)
router.get('/:id/hardware', requireAnyPermission(P.SCREENS_MONITOR, P.HARDWARE_MANAGE), async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await getHardware(req.params.id));
});
router.put('/:id/hardware', requirePermission(P.HARDWARE_MANAGE), validateBody(hardwareUpdateSchema), async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await updateHardware(req.user, req.params.id, req.body, req));
});

export default router;
```

### `backend/src/routes/gatewayRoutes.js`

**Purpose:** UPDATED. GET /api/gateways/:id/status, POST /api/gateways/:id/test-connection.

```javascript
import { Router } from 'express';
import { PERMISSIONS as P } from '../config/permissions.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { requireAnyPermission, requirePermission } from '../middleware/roleMiddleware.js';
import { validateBody } from '../middleware/validationMiddleware.js';
import { listGateways, recordHeartbeat, registerGateway, rotateGatewayKey, updateGateway, verifyGatewayKey } from '../services/gatewayService.js';
import { ApiError } from '../utils/ApiError.js';
import { created, ok } from '../utils/apiResponse.js';
import { assertObjectId } from '../utils/validators.js';
import { gatewayCreateSchema, gatewayTestSchema, gatewayUpdateSchema, heartbeatSchema } from '../validation/screenSchemas.js';
import { gatewayStatus, testGateway } from '../services/hardwareService.js';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

/**
 * Gateways.
 *   GET  /gateways                       screens:monitor or announcements:publish
 *   POST /gateways                       screens:manage   → { gateway, apiKey }  (key shown ONCE)
 *   POST /gateways/register              alias of POST /gateways (Phase 1 API plan)
 *   PUT  /gateways/:id                   screens:manage
 *   POST /gateways/:id/rotate-key        screens:manage   → { gateway, apiKey }
 *   POST /gateways/:id/heartbeat         GATEWAY auth: header "X-Gateway-Key" (no user session)
 *   GET  /gateways/:id/status            screens:monitor or announcements:publish        (Phase 9)
 *   POST /gateways/:id/test-connection   hardware:manage or screens:manage, rate-limited (Phase 9)
 */
const router = Router();
router.use(requireDb);

// Gateway-authenticated (machine) route — must be declared before the user-auth routes below.
router.post('/:id/heartbeat', validateBody(heartbeatSchema), async (req, res) => {
  assertObjectId(req.params.id);
  const gw = await verifyGatewayKey(req.params.id, req.get('x-gateway-key'));
  if (!gw) throw new ApiError(401, 'GATEWAY_AUTH_FAILED', 'Invalid gateway credentials');
  return ok(res, await recordHeartbeat(gw, req.body));
});

router.get('/', authenticate, requireAnyPermission(P.SCREENS_MONITOR, P.ANN_PUBLISH), async (_req, res) => ok(res, await listGateways()));

const manage = [authenticate, requirePermission(P.SCREENS_MANAGE)];
const register = async (req, res) => created(res, await registerGateway(req.user, req.body, req));
router.post('/', ...manage, validateBody(gatewayCreateSchema), register);
router.post('/register', ...manage, validateBody(gatewayCreateSchema), register);
router.put('/:id', ...manage, validateBody(gatewayUpdateSchema), async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await updateGateway(req.user, req.params.id, req.body, req));
});
// Phase 9: status (agent self-report, last communication, job counts) and connection test
router.get('/:id/status', authenticate, requireAnyPermission(P.SCREENS_MONITOR, P.ANN_PUBLISH), async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await gatewayStatus(req.params.id));
});
const testLimiter = rateLimit({
  windowMs: 60_000,
  limit: env.ledRateLimitPerMinute,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => `gwtest:${req.user?.id ?? req.ip}`,
  message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many connection tests. Please wait a minute.' } },
});
router.post('/:id/test-connection', authenticate, requireAnyPermission(P.HARDWARE_MANAGE, P.SCREENS_MANAGE), testLimiter, validateBody(gatewayTestSchema), async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await testGateway(req.user, req.params.id, req.body, req));
});

router.post('/:id/rotate-key', ...manage, async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await rotateGatewayKey(req.user, req.params.id, req));
});

export default router;
```

### `backend/src/routes/ledRoutes.js`

**Purpose:** NEW. /api/led summary and jobs (RBAC, rate limits, id checks).

```javascript
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { PERMISSIONS as P } from '../config/permissions.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { requireAnyPermission, requirePermission } from '../middleware/roleMiddleware.js';
import { validateBody, validateQuery } from '../middleware/validationMiddleware.js';
import { createJobs, getJob, listJobs, operatorSummary, retryJob } from '../services/ledJobService.js';
import { ok } from '../utils/apiResponse.js';
import { assertObjectId } from '../utils/validators.js';
import { ledJobCreateSchema, ledJobsQuery } from '../validation/screenSchemas.js';

/**
 * /api/led — Phase 9 LED jobs (an LED job = one delivery of an APPROVED announcement to one screen;
 * stored as the Phase 5 PublishingLog). /api/display/publish and /api/display/deliveries remain as
 * the Phase 5 names for the same workflow.
 *   GET  /summary          operator dashboard data            screens:monitor | announcements:publish
 *   GET  /jobs             list (filters, pending=true)       screens:monitor | announcements:publish
 *   GET  /jobs/:id         job + evidence history             screens:monitor | announcements:publish
 *   POST /jobs             create jobs (approved only)        announcements:publish, rate-limited
 *   POST /jobs/:id/retry   retry failed/unknown (limited)     announcements:publish, rate-limited
 */
const router = Router();
router.use(requireDb, authenticate);

const canView = requireAnyPermission(P.SCREENS_MONITOR, P.ANN_PUBLISH);
const canPublish = requirePermission(P.ANN_PUBLISH);
const limiter = rateLimit({
  windowMs: 60_000,
  limit: env.ledRateLimitPerMinute,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => `led:${req.user?.id ?? req.ip}`,
  message: { success: false, error: { code: 'RATE_LIMITED', message: `Too many LED job requests (${env.ledRateLimitPerMinute} per minute). Please wait.` } },
});

router.get('/summary', canView, async (_req, res) => ok(res, await operatorSummary()));
router.get('/jobs', canView, validateQuery(ledJobsQuery), async (req, res) => {
  const { items, meta } = await listJobs(req.validatedQuery);
  return ok(res, items, meta);
});
router.get('/jobs/:id', canView, async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await getJob(req.params.id));
});
router.post('/jobs', canPublish, limiter, validateBody(ledJobCreateSchema), async (req, res) => {
  const result = await createJobs(req.user, req.body, req);
  return ok(res, result, undefined, result.duplicate ? 200 : 201);
});
router.post('/jobs/:id/retry', canPublish, limiter, async (req, res) => {
  assertObjectId(req.params.id);
  return ok(res, await retryJob(req.user, req.params.id, req));
});

export default router;
```

### `backend/src/routes/index.js`

**Purpose:** UPDATED. Mounts /api/led.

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
router.use('/', referenceRoutes); // GET /campuses, GET /departments

router.get('/dashboard/summary', requireDb, authenticate, requirePermission(PERMISSIONS.DASHBOARD_READ), getDashboardSummary);

router.get('/simulator/screens/:id/content', requireDb, getSimulatorContent);

export default router;
```

---

## Backend — scripts and tests

### `backend/scripts/verify-phase9-live.js`

**Purpose:** NEW. Live checks against your running backend (simulated screens only).

```javascript
#!/usr/bin/env node
/**
 * Phase 9 LIVE check against a RUNNING backend (real MongoDB). SIMULATED screens only.
 *
 *   $env:VERIFY_API='http://localhost:5000'; $env:SEED_DEMO_PASSWORD='…'
 *   node scripts/verify-phase9-live.js
 *
 * Checks permissions, the operator summary, hardware discovery (read, validation, and one
 * note written to and then removed from a simulated screen), gateway status, the LED jobs API
 * with duplicate prevention (one approved test announcement sent to ONE SIMULATED screen) and
 * the retry rules. It never contacts a physical controller, never sends to a hardware-mode
 * screen and never runs a gateway connection test against a real gateway.
 */
const BASE = (process.env.VERIFY_API || 'http://localhost:5000').replace(/\/api\/?$/, '').replace(/\/$/, '');
const API = `${BASE}/api`;
const PW = process.env.SEED_DEMO_PASSWORD;
const STAMP = new Date().toISOString().slice(11, 19).replace(/:/g, '');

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

function ist(hours) {
  return new Date(Date.now() + (hours + 5.5) * 3600e3).toISOString().slice(0, 16);
}

async function main() {
  console.log(`Phase 9 live verification against ${API} (simulated screens only)`);
  if (!PW) {
    console.log(c(31, 'Set SEED_DEMO_PASSWORD (the password used by "npm run seed:demo-users").'));
    process.exit(2);
  }
  if ((await call('GET', '/health')).status !== 200) {
    console.log(c(31, 'Backend not reachable. Start it first.'));
    process.exit(2);
  }

  section('Sign in');
  const t = {};
  const users = { admin: 'approver.admin@college.local', principal: 'principal@college.local', operator: 'operator@college.local', staff: 'staff@college.local', viewer: 'viewer@college.local' };
  for (const [k, email] of Object.entries(users)) {
    const r = await call('POST', '/auth/login', { body: { email, password: PW } });
    if (r.status === 200) t[k] = r.body.data.accessToken;
    check(`${k} signed in`, Boolean(t[k]), `(${r.status} — run "npm run seed:demo-users")`);
  }
  if (!t.operator || !t.admin) process.exit(1);

  section('1. Permissions');
  expect('no token: LED summary', await call('GET', '/led/summary'), 401);
  if (t.viewer) expect('viewer: LED jobs', await call('GET', '/led/jobs', { token: t.viewer }), 403);
  if (t.staff) expect('staff: create LED job', await call('POST', '/led/jobs', { token: t.staff, body: { announcementId: '0'.repeat(24), screenIds: ['0'.repeat(24)] } }), 403);

  section('2. Operator summary');
  const sum = await call('GET', '/led/summary', { token: t.operator });
  expect('operator: LED summary', sum, 200);
  const s = sum.body?.data || {};
  check('summary reports simulator mode honestly', typeof s.simulatorMode === 'boolean' && typeof s.realHardwareActive === 'boolean');
  info(`simulatorMode=${s.simulatorMode} realHardwareActive=${s.realHardwareActive} pendingJobs=${s.pendingJobs} gateways=${(s.gateways || []).length}`);
  if (s.realHardwareActive) info('A real (non-simulated) gateway adapter is reported. This script still sends only to simulated screens.');

  section('3. Hardware discovery (simulated screen)');
  const screens = (await call('GET', '/screens?limit=100&integrationMode=simulated', { token: t.operator })).body?.data || [];
  const screen = screens.find((x) => x.status !== 'disabled' && x.status !== 'maintenance') || screens[0];
  if (!screen) {
    fail('no simulated screen found (run "npm run seed")');
  } else {
    const hw = await call('GET', `/screens/${screen._id}/hardware`, { token: t.operator });
    expect(`read hardware profile of "${screen.name}"`, hw, 200);
    check('readiness is present and adapter is not allowed without documentation', hw.body?.data?.readiness && hw.body.data.readiness.adapterAllowed === false, JSON.stringify(hw.body?.data?.readiness?.readiness));
    if (t.principal) {
      expect('principal can read hardware', await call('GET', `/screens/${screen._id}/hardware`, { token: t.principal }), 200);
      expect('principal cannot edit hardware', await call('PUT', `/screens/${screen._id}/hardware`, { token: t.principal, body: { notes: 'x' } }), 403);
    }
    expect('invalid IP refused', await call('PUT', `/screens/${screen._id}/hardware`, { token: t.operator, body: { fields: { ipAddress: { value: '999.1.1.1', status: 'reported', source: 'manual_entry' } } } }), 400);
    expect('"verified" without a source refused', await call('PUT', `/screens/${screen._id}/hardware`, { token: t.operator, body: { fields: { model: { value: 'X', status: 'verified', source: '' } } } }), 400);
    const before = hw.body?.data?.profile?.notes || '';
    const w = await call('PUT', `/screens/${screen._id}/hardware`, { token: t.operator, body: { notes: `${before}\n[verify-phase9 ${STAMP}]`.trim() } });
    expect('operator saves a note', w, 200);
    expect('note restored', await call('PUT', `/screens/${screen._id}/hardware`, { token: t.operator, body: { notes: before } }), 200);
  }

  section('4. Gateways');
  for (const g of (s.gateways || []).slice(0, 3)) {
    const st = await call('GET', `/gateways/${g._id || g.id}/status`, { token: t.operator });
    expect(`status of gateway "${g.name}"`, st, 200);
    const d = st.body?.data || {};
    info(`"${g.name}": ${d.connectionStatus || d.status || '?'}${d.agent?.simulatedOnly ? ', SIMULATED adapters only' : ''}; last communication ${d.lastCommunicationAt || 'never'}`);
  }
  if (!(s.gateways || []).length) info('No gateway registered. Register one under Monitoring and start gateway-agent to see it here.');

  section('5. LED job on a SIMULATED screen (duplicate prevention, retry rules)');
  if (screen && t.staff && t.principal) {
    const created = await call('POST', '/announcements', {
      token: t.staff,
      body: { title: `[verify-phase9 ${STAMP}] gateway check`, category: 'general', content: { text: `Phase 9 simulated check ${STAMP}` }, targetScreens: [screen._id], startAt: ist(-0.05), endAt: ist(2) },
    });
    expect('staff creates a test announcement', created, 201);
    const annId = created.body?.data?._id;
    if (annId) {
      await call('POST', `/announcements/${annId}/submit`, { token: t.staff });
      const draftJob = await call('POST', '/led/jobs', { token: t.operator, body: { announcementId: annId, screenIds: [screen._id] } });
      check('unapproved announcement refused', draftJob.status === 409 || draftJob.status === 400, `(got ${draftJob.status} ${code(draftJob)})`);
      const ap = await call('POST', `/approvals/${annId}/approve`, { token: t.principal, body: { comment: 'verify-phase9' } });
      expect('principal approves', ap, 200);
      const requestId = `verify9-${STAMP}-${Math.random().toString(36).slice(2, 8)}`;
      const job = await call('POST', '/led/jobs', { token: t.operator, body: { announcementId: annId, screenIds: [screen._id], requestId } });
      expect('operator sends to the simulated screen', job, 201);
      const jobId = job.body?.data?.jobs?.[0]?._id;
      const again = await call('POST', '/led/jobs', { token: t.operator, body: { announcementId: annId, screenIds: [screen._id], requestId } });
      check('same requestId returns the same job (no duplicate)', again.status === 200 && again.body?.data?.duplicate === true && again.body?.data?.jobs?.[0]?._id === jobId, `(got ${again.status})`);
      if (jobId) {
        await new Promise((r) => setTimeout(r, 1500));
        const d = (await call('GET', `/led/jobs/${jobId}`, { token: t.operator })).body?.data || {};
        info(`job state: ${d.state}; simulated=${d.isSimulated}`);
        check('job is labelled simulated', d.isSimulated === true);
        check('physical display NOT claimed', d.physicalDisplayConfirmed === false);
        if (!['failed', 'unknown'].includes(d.state)) expect('retry of a non-failed job refused', await call('POST', `/led/jobs/${jobId}/retry`, { token: t.operator }), 409);
      }
    }
  } else {
    info('Skipped: needs a simulated screen and the staff + principal demo users.');
  }

  console.log(failures ? c(31, `\n${failures} check(s) failed`) : c(32, '\nAll Phase 9 live checks passed'));
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
```

### `backend/tests/hardwarePolicy.test.js`

**Purpose:** NEW. 10 pure tests.

```javascript
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DELIVERY_STATES as D } from '../src/config/constants.js';
import { canAdvanceDelivery, deliveryLabel } from '../src/services/displayPolicy.js';
import { checkHardwareValue, gatewayReportDecision, hardwareReadiness } from '../src/services/hardwarePolicy.js';

// Phase 9 — hardware discovery readiness, field validation and gateway report rules.
const f = (value, status = 'verified', source = 'vendor_documentation') => ({ value, status, source });

describe('hardware discovery readiness', () => {
  it('nothing known → not started; unknown values do not count', () => {
    assert.equal(hardwareReadiness({}).readiness, 'not_started');
    assert.equal(hardwareReadiness({ model: { value: '', status: 'unknown' } }).readiness, 'not_started');
  });

  it('only the app name known → partially identified, with a warning that an app is not an API', () => {
    const r = hardwareReadiness({ managingApp: f('LedArt Lite', 'reported', 'ledart_lite_app') });
    assert.equal(r.readiness, 'partially_identified');
    assert.match(r.warnings.join(), /phone app.*not mean its protocol is documented/);
    assert.equal(r.adapterAllowed, false);
  });

  it('manufacturer and model known but no documented method → no adapter', () => {
    const r = hardwareReadiness({ manufacturer: f('Huidu', 'reported', 'ledart_lite_app'), model: f('HD-W62', 'verified', 'controller_label'), integrationMethod: f('mobile_app_only', 'reported', 'supplier') });
    assert.equal(r.readiness, 'identified_no_documented_method');
    assert.equal(r.adapterAllowed, false);
    assert.match(r.warnings.join(), /cannot send content automatically/);
  });

  it('a documented method with everything verified → ready for adapter development', () => {
    const p = {
      manufacturer: f('ExampleCorp'),
      model: f('X-100', 'verified', 'controller_label'),
      integrationMethod: f('documented_network_api'),
      sdkOrApiName: f('X-100 LAN API v2'),
      documentationUrl: f('https://vendor.example/x100-api.pdf'),
      networkType: f('lan_cable', 'verified', 'it_department'),
      resolutionWidth: f('96', 'verified', 'ledart_lite_app'),
      resolutionHeight: f('16', 'verified', 'ledart_lite_app'),
    };
    assert.equal(hardwareReadiness(p).readiness, 'ready_for_adapter');
    assert.equal(hardwareReadiness(p).adapterAllowed, true);
    const reportedOnly = { ...p, documentationUrl: f('https://vendor.example/x100-api.pdf', 'reported', 'supplier') };
    assert.equal(hardwareReadiness(reportedOnly).readiness, 'partially_identified');
    assert.deepEqual(hardwareReadiness(reportedOnly).unverified, ['Documentation link']);
  });

  it('lists exactly what is missing', () => {
    const r = hardwareReadiness({ manufacturer: f('Huidu', 'reported', 'ledart_lite_app') });
    assert.ok(r.missing.includes('Controller model') && r.missing.includes('Documented integration method'));
    assert.ok(!r.missing.includes('Controller manufacturer'));
  });
});

describe('hardware field validation', () => {
  it('IP, port, pixels, links and enums', () => {
    assert.equal(checkHardwareValue('ipAddress', '192.168.1.50'), null);
    assert.equal(checkHardwareValue('ipAddress', ''), null, 'empty = unknown, allowed');
    assert.match(checkHardwareValue('ipAddress', '192.168.1.300'), /valid/);
    assert.match(checkHardwareValue('ipAddress', '169.254.1.1'), /not a usable/);
    assert.equal(checkHardwareValue('port', '5005'), null);
    assert.match(checkHardwareValue('port', '70000'), /1–65535/);
    assert.match(checkHardwareValue('resolutionWidth', '4'), /8 to 16384/);
    assert.match(checkHardwareValue('documentationUrl', 'javascript:alert(1)'), /http/);
    assert.equal(checkHardwareValue('networkType', 'controller_wifi_hotspot'), null);
    assert.match(checkHardwareValue('colorMode', 'rainbow'), /one of/);
    assert.equal(checkHardwareValue('password', 'x'), 'Unknown field', 'no field for controller passwords');
  });
});

describe('gateway delivery reports', () => {
  const real = { screenCanConfirm: true, screenIsSimulated: false };
  it('a simulated adapter marks the delivery simulated and can never confirm display', () => {
    assert.deepEqual(gatewayReportDecision({ state: D.ACCEPTED_BY_CONTROLLER, simulated: true }, real), { ok: true, markSimulated: true });
    assert.equal(gatewayReportDecision({ state: D.DISPLAY_CONFIRMED, simulated: true, displayConfirmedByController: true }, real).code, 'SIMULATED_CANNOT_CONFIRM');
  });

  it('display confirmed only from a screen configured to confirm, with controller evidence', () => {
    assert.equal(gatewayReportDecision({ state: D.DISPLAY_CONFIRMED, displayConfirmedByController: true }, { ...real, screenCanConfirm: false }).code, 'CONFIRMATION_NOT_SUPPORTED');
    assert.equal(gatewayReportDecision({ state: D.DISPLAY_CONFIRMED }, real).code, 'CONFIRMATION_NOT_EVIDENCED');
    assert.deepEqual(gatewayReportDecision({ state: D.DISPLAY_CONFIRMED, displayConfirmedByController: true }, real), { ok: true, markSimulated: false });
  });

  it('a gateway cannot report queued / gateway_received; failures and unknown are allowed', () => {
    assert.equal(gatewayReportDecision({ state: D.QUEUED }, real).ok, false);
    assert.equal(gatewayReportDecision({ state: D.GATEWAY_RECEIVED }, real).ok, false);
    assert.equal(gatewayReportDecision({ state: D.FAILED }, real).ok, true);
    assert.equal(gatewayReportDecision({ state: D.UNKNOWN }, real).ok, true);
  });

  it('states move forward only, and simulated deliveries are labelled', () => {
    assert.equal(canAdvanceDelivery(D.ACCEPTED_BY_CONTROLLER, D.GATEWAY_RECEIVED), false);
    assert.equal(canAdvanceDelivery(D.DISPLAY_CONFIRMED, D.FAILED), false);
    assert.equal(deliveryLabel(D.ACCEPTED_BY_CONTROLLER, true), 'Controller accepted (simulated)');
  });
});
```

### `backend/tests/gatewayContract.test.js`

**Purpose:** NEW. 8 tests: real gateway channel + real gateway agent, database lookups stubbed.

```javascript
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { Server } from 'socket.io';
import { io as ioClient } from 'socket.io-client';

// Phase 9 — CONTRACT TEST between the REAL backend "/gateway" namespace (gatewayService) and the
// REAL gateway agent (../gateway-agent). Only the MongoDB lookups are replaced by in-memory stubs,
// so this runs without a database. It proves both sides speak the same protocol and that the
// backend applies the Phase 9 rules to what the agent reports. No LED hardware is involved.

const { Gateway, PublishingLog, Screen } = await import('../src/models/index.js');
const gw = await import('../src/services/gatewayService.js');
const { GatewayAgent } = await import('../../gateway-agent/src/agent.js');

const GW_ID = '65a1b2c3d4e5f6a7b8c9d0e1';
const KEY = `gk_${crypto.randomBytes(32).toString('base64url')}`;
const SCREEN_ID = '65a1b2c3d4e5f6a7b8c9d0f1';
const LOG_ID = '65a1b2c3d4e5f6a7b8c9d0a1';
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 4000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return;
    await sleep(25);
  }
  throw new Error('timed out');
}

// ---- in-memory stand-ins for the three models the namespace touches
const chain = (value) => ({ select: () => chain(value), lean: () => chain(value), populate: () => chain(value), then: (res, rej) => Promise.resolve(typeof value === 'function' ? value() : value).then(res, rej) });
const db = {
  gateway: { _id: GW_ID, name: 'Lab gateway', isActive: true, isSimulated: false, apiKeyHash: sha(KEY) },
  log: { _id: LOG_ID, gateway: GW_ID, screen: SCREEN_ID, isSimulated: false, state: 'gateway_received' },
  screen: { _id: SCREEN_ID, integrationMode: 'hardware', capabilities: { displayConfirmation: false } },
  updates: [],
};
const originals = [];
const stub = (Model, name, fn) => {
  originals.push([Model, name, Model[name]]);
  Model[name] = fn;
};
stub(Gateway, 'findById', (id) => chain(String(id) === GW_ID ? db.gateway : null));
stub(Gateway, 'updateOne', (filter, update) => {
  db.updates.push({ model: 'Gateway', update });
  return Promise.resolve({ modifiedCount: 1 });
});
stub(PublishingLog, 'findById', (id) => chain(String(id) === LOG_ID ? { ...db.log } : null));
stub(PublishingLog, 'updateOne', (filter, update) => {
  db.updates.push({ model: 'PublishingLog', filter, update });
  if (update.$set?.isSimulated) db.log.isSimulated = true;
  return Promise.resolve({ modifiedCount: 1 });
});
stub(PublishingLog, 'find', () => chain([]));
stub(Screen, 'findById', () => chain(db.screen));
stub(Screen, 'updateMany', () => Promise.resolve({ modifiedCount: 0 }));

const delivered = [];
gw.onGatewayDelivery(async (log, state, detail, code) => {
  delivered.push({ logId: String(log._id), state, detail, code });
  return { state };
});

const httpServer = http.createServer();
const io = new Server(httpServer);
gw.registerGatewayNamespace(io);
let url;
let agent;
const quiet = { debug() {}, info() {}, warn() {}, error() {} };

before(async () => {
  await new Promise((r) => httpServer.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${httpServer.address().port}`;
});
after(async () => {
  await agent?.stop();
  await until(() => !gw.isGatewayConnected(GW_ID)); // let the backend finish its disconnect handling
  await sleep(50);
  io.close();
  httpServer.close();
  for (const [M, name, fn] of originals) M[name] = fn;
});

const makeAgent = (key = KEY) =>
  new GatewayAgent({
    config: { serverUrl: url, gatewayId: GW_ID, apiKey: key, dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'gwc-')), heartbeatMs: 60000, ackTimeoutMs: 1000, maxAttempts: 2, retryBaseMs: 20, retryMaxMs: 50, queueLimit: 10, controllerSecrets: {}, mockMode: 'ok' },
    controllers: { [SCREEN_ID]: { adapter: 'mock', label: 'Main gate (mock)', settings: { widthPx: 96, heightPx: 16, colorMode: 'single_color' } } },
    logger: quiet,
    tickMs: 20,
  });

describe('gateway registration & authentication (real verifyGatewayKey)', () => {
  it('a wrong key is refused by the backend', async () => {
    const bad = makeAgent(`gk_${'x'.repeat(43)}`);
    await bad.start();
    await until(() => bad.authFailed);
    assert.equal(gw.isGatewayConnected(GW_ID), false);
    await bad.stop();
  });

  it('the registered key connects; the heartbeat stores the agent self-report', async () => {
    agent = makeAgent();
    await agent.start();
    await until(() => gw.isGatewayConnected(GW_ID));
    await until(() => db.updates.some((u) => u.model === 'Gateway' && u.update.$set?.agentInfo));
    const info = db.updates.find((u) => u.update.$set?.agentInfo).update.$set.agentInfo;
    assert.equal(info.agentVersion, '0.9.0');
    assert.deepEqual(info.adapters.map((a) => [a.id, a.simulated]), [['mock', true]]);
    assert.equal(info.screens[0].screenId, SCREEN_ID);
  });
});

describe('job → agent → mock controller → report (real sendToGateway + report rules)', () => {
  it('the backend hands a job to the agent and learns it is SIMULATED', async () => {
    const res = await gw.sendToGateway(GW_ID, {
      logId: LOG_ID,
      attemptId: 'attempt-1',
      screen: { id: SCREEN_ID, code: 'GATE', dimensions: { widthPx: 96, heightPx: 16 } },
      content: { contentType: 'scrolling_text', text: 'Internal examination tomorrow', displaySettings: { textColor: '#ff0000' } },
    });
    assert.deepEqual([res.ok, res.simulated, res.adapter], [true, true, 'mock']);
  });

  it('the agent reports "accepted by controller"; the backend marks the delivery simulated', async () => {
    await until(() => delivered.some((d) => d.state === 'accepted_by_controller'));
    const d = delivered.find((x) => x.state === 'accepted_by_controller');
    assert.match(d.detail, /simulated controller/);
    assert.ok(db.updates.some((u) => u.model === 'PublishingLog' && u.update.$set?.isSimulated === true && u.update.$set.adapter === 'gateway:mock'));
    assert.ok(!delivered.some((x) => x.state === 'display_confirmed'));
  });

  it('the backend refuses a fake "display confirmed" from a simulated or unconfirmable source', async () => {
    const raw = ioClient(`${url}/gateway`, { auth: { gatewayId: GW_ID, apiKey: KEY }, transports: ['websocket'] });
    await new Promise((r) => raw.on('connect', r));
    const a = await raw.timeout(2000).emitWithAck('gateway:delivery', { logId: LOG_ID, state: 'display_confirmed', simulated: true, displayConfirmedByController: true });
    assert.equal(a.code, 'SIMULATED_CANNOT_CONFIRM');
    db.log.isSimulated = false;
    const b = await raw.timeout(2000).emitWithAck('gateway:delivery', { logId: LOG_ID, state: 'display_confirmed', displayConfirmedByController: true });
    assert.equal(b.code, 'CONFIRMATION_NOT_SUPPORTED');
    const c = await raw.timeout(2000).emitWithAck('gateway:delivery', { logId: LOG_ID, state: 'gateway_received' });
    assert.equal(c.code, 'STATE_NOT_REPORTABLE');
    const bad = await raw.timeout(2000).emitWithAck('gateway:heartbeat', { agent: { apiKey: 'x' } });
    assert.equal(bad.code, 'INVALID_HEARTBEAT');
    raw.disconnect();
    assert.ok(!delivered.some((x) => x.state === 'display_confirmed'));
  });

  it('a report about another gateway’s delivery is refused', async () => {
    db.log.gateway = '65a1b2c3d4e5f6a7b8c9ffff';
    const raw = ioClient(`${url}/gateway`, { auth: { gatewayId: GW_ID, apiKey: KEY }, transports: ['websocket'] });
    await new Promise((r) => raw.on('connect', r));
    const r = await raw.timeout(2000).emitWithAck('gateway:delivery', { logId: LOG_ID, state: 'failed', detail: 'x' });
    assert.equal(r.ok, false);
    raw.disconnect();
    db.log.gateway = GW_ID;
  });
});

describe('connection test (real testGatewayConnection)', () => {
  it('round trip with per-screen health, reported as simulated only', async () => {
    const r = await gw.testGatewayConnection(GW_ID, { screenIds: [SCREEN_ID], timeoutMs: 3000 });
    assert.equal(r.ok, true);
    assert.equal(r.simulatedOnly, true);
    assert.equal(r.screens[0].reachable, true);
    assert.equal(r.screens[0].simulated, true);
    assert.ok(r.latencyMs >= 0);
  });

  it('an offline gateway is reported as offline', async () => {
    const r = await gw.testGatewayConnection('65a1b2c3d4e5f6a7b8c9eeee');
    assert.equal(r.code, 'GATEWAY_OFFLINE');
  });
});
```

### `backend/tests/led.test.js`

**Purpose:** NEW. 17 HTTP integration tests (needs the in-memory MongoDB).

```javascript
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';

// Phase 9 — LED jobs, hardware discovery, gateway status/test, and the FULL workflow with the
// real gateway agent (mock adapter) over HTTP + Socket.IO + in-memory MongoDB.
// Requirement names refer to the Phase 9 test list. No physical LED hardware is involved.

process.env.LED_MAX_RETRIES = '2';
process.env.LED_RATE_LIMIT_PER_MINUTE = '200';
process.env.GATEWAY_ACK_TIMEOUT_MS = '2000';

const { createApp } = await import('../src/app.js');
const { Announcement, AuditLog, Campus, Department, Gateway, PublishingLog, Screen } = await import('../src/models/index.js');
const { closeSocket } = await import('../src/socket/index.js');
const { initRealtime } = await import('../src/socket/realtime.js');
const { GatewayAgent } = await import('../../gateway-agent/src/agent.js');
const { bearer, createUser, startDb, stopDb } = await import('./helpers/testUtils.js');

let server;
let url;
const u = {};
const s = {};
let agent;
let gatewayId;
let gatewayKey;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 5000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await sleep(50);
  }
  throw new Error('timed out');
}
const quiet = { debug() {}, info() {}, warn() {}, error() {} };
let seq = 0;
const approved = (over = {}) => {
  seq += 1;
  return Announcement.create({
    title: `LED job test ${seq}`,
    content: { text: `Exam notice ${seq}` },
    category: 'general',
    createdBy: u.staff._id,
    status: 'approved',
    approvedBy: u.principal._id,
    approvedAt: new Date(),
    targetScreens: [s.sim._id, s.board._id, s.unmapped._id],
    startAt: new Date(Date.now() - 3600e3),
    endAt: new Date(Date.now() + 48 * 3600e3),
    ...over,
  });
};
const api = (user) => ({
  get: (p) => request(server).get(`/api${p}`).set(bearer(user)),
  post: (p, b = {}) => request(server).post(`/api${p}`).set(bearer(user)).send(b),
  put: (p, b = {}) => request(server).put(`/api${p}`).set(bearer(user)).send(b),
});

before(async () => {
  await startDb();
  server = http.createServer(createApp());
  initRealtime(server);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}`;
  const campus = await Campus.create({ name: 'LED College', code: 'LEDC' });
  const cse = await Department.create({ name: 'CSE', code: 'CSE', campus: campus._id });
  const simGw = await Gateway.create({ name: 'Simulated gateway', campus: campus._id, isSimulated: true, type: 'simulated' });
  s.sim = await Screen.create({ name: 'Browser sim', code: 'SIM-1', slug: 'sim-1', campus: campus._id, departments: [cse._id], gateway: simGw._id, dimensions: { widthPx: 384, heightPx: 96 } });
  u.admin = await createUser({ role: 'super_admin', email: 'admin@led.local' });
  u.principal = await createUser({ role: 'principal', email: 'principal@led.local' });
  u.staff = await createUser({ role: 'staff', email: 'staff@led.local', department: cse._id, campus: campus._id });
  u.operator = await createUser({ role: 'led_operator', email: 'operator@led.local' });
  u.viewer = await createUser({ role: 'viewer', email: 'viewer@led.local' });
  s.campus = campus;
  s.cse = cse;
});

after(async () => {
  await agent?.stop();
  await closeSocket();
  await stopDb();
});

describe('gateway registration and authentication', () => {
  it('only Super Admin registers a gateway; the key is shown once and stored hashed', async () => {
    await api(u.operator).post('/gateways', { name: 'Main gate gateway' }).expect(403);
    const r = await api(u.admin).post('/gateways', { name: 'Main gate gateway', type: 'pc', location: 'Admin block' }).expect(201);
    gatewayId = r.body.data.gateway._id;
    gatewayKey = r.body.data.apiKey;
    assert.match(gatewayKey, /^gk_/);
    const stored = await Gateway.findById(gatewayId).select('+apiKeyHash').lean();
    assert.ok(stored.apiKeyHash && stored.apiKeyHash !== gatewayKey);
    const list = await api(u.operator).get('/gateways').expect(200);
    assert.ok(!JSON.stringify(list.body).includes(gatewayKey));
  });

  it('hardware screens behind the gateway (one with a mock adapter, one not configured)', async () => {
    const hw = (code, slug) => Screen.create({ name: `${code} board`, code, slug, campus: s.campus._id, departments: [s.cse._id], gateway: gatewayId, integrationMode: 'hardware', controller: { brand: 'unknown', protocol: 'unknown', connectionType: 'wifi' }, dimensions: { widthPx: 96, heightPx: 16 }, capabilities: { image: false, video: false, displayConfirmation: false } });
    s.board = await hw('GATE-1', 'gate-1');
    s.unmapped = await hw('GATE-2', 'gate-2');
  });

  it('the gateway agent connects with its key; a wrong key is refused', async () => {
    const mk = (key) =>
      new GatewayAgent({
        config: { serverUrl: url, gatewayId, apiKey: key, dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'gwl-')), heartbeatMs: 60000, ackTimeoutMs: 2000, maxAttempts: 2, retryBaseMs: 20, retryMaxMs: 50, queueLimit: 50, controllerSecrets: {}, mockMode: 'ok' },
        controllers: { [String(s.board._id)]: { adapter: 'mock', label: 'Gate board (mock)', settings: { widthPx: 96, heightPx: 16 } } },
        logger: quiet,
        tickMs: 20,
      });
    const bad = mk(`gk_${'z'.repeat(43)}`);
    await bad.start();
    await until(() => bad.authFailed);
    await bad.stop();
    agent = mk(gatewayKey);
    await agent.start();
    await until(() => agent.connected);
    await until(async () => (await Gateway.findById(gatewayId).lean()).agentInfo?.reportedAt);
  });
});

describe('gateway status and connection test', () => {
  it('status shows the agent, its SIMULATED adapter and last communication', async () => {
    const r = await api(u.operator).get(`/gateways/${gatewayId}/status`).expect(200);
    assert.equal(r.body.data.connected, true);
    assert.equal(r.body.data.agent.simulatedOnly, true);
    assert.ok(r.body.data.lastCommunicationAt);
    await api(u.viewer).get(`/gateways/${gatewayId}/status`).expect(403);
  });

  it('test-connection: round trip, per-screen health, reported as simulated; audited', async () => {
    const r = await api(u.operator).post(`/gateways/${gatewayId}/test-connection`, { screenIds: [String(s.board._id), String(s.unmapped._id)] }).expect(200);
    assert.equal(r.body.data.ok, true);
    assert.equal(r.body.data.simulatedOnly, true);
    const by = Object.fromEntries(r.body.data.screens.map((x) => [x.screenId, x]));
    assert.equal(by[String(s.board._id)].simulated, true);
    assert.equal(by[String(s.unmapped._id)].reachable, null);
    assert.ok(await AuditLog.exists({ action: 'gateway.test', entityId: gatewayId }));
    await api(u.staff).post(`/gateways/${gatewayId}/test-connection`).expect(403);
  });
});

describe('LED jobs', () => {
  let ann;
  let jobId;
  it('unapproved announcements are rejected', async () => {
    const draft = await approved({ status: 'draft' });
    await api(u.operator).post('/led/jobs', { announcementId: String(draft._id), screenIds: [String(s.board._id)] }).expect((r) => assert.ok([400, 409].includes(r.status), String(r.status)));
    const pending = await approved({ status: 'pending' });
    await api(u.operator).post('/led/jobs', { announcementId: String(pending._id), screenIds: [String(s.board._id)] }).expect((r) => assert.ok([400, 409].includes(r.status)));
    assert.equal(await PublishingLog.countDocuments({ announcement: { $in: [draft._id, pending._id] } }), 0);
  });

  it('staff and viewers cannot create jobs', async () => {
    ann = await approved();
    await api(u.staff).post('/led/jobs', { announcementId: String(ann._id), screenIds: [String(s.board._id)] }).expect(403);
    await api(u.viewer).get('/led/jobs').expect(403);
  });

  it('approved announcement → job → gateway → mock controller → "Controller accepted (simulated)"', async () => {
    const r = await api(u.operator).post('/led/jobs', { announcementId: String(ann._id), screenIds: [String(s.board._id)], requestId: 'req-0001-abcdef' }).expect(201);
    jobId = r.body.data.jobs[0]._id;
    await until(async () => (await PublishingLog.findById(jobId).lean()).state === 'accepted_by_controller');
    const job = (await api(u.operator).get(`/led/jobs/${jobId}`).expect(200)).body.data;
    assert.equal(job.isSimulated, true, 'the gateway used a SIMULATED adapter');
    assert.equal(job.stateLabel, 'Controller accepted (simulated)');
    assert.equal(job.physicalDisplayConfirmed, false);
    assert.deepEqual(job.history.map((h) => h.state).filter((x, i, a) => a.indexOf(x) === i), ['queued', 'gateway_received', 'accepted_by_controller']);
    assert.ok(job.history.some((h) => /SIMULATED/.test(h.detail)));
    assert.equal(agent.status().screens[0].current.text, ann.content.text);
  });

  it('duplicate prevention: the same requestId returns the same job; a second job while one is in flight is refused', async () => {
    const again = await api(u.operator).post('/led/jobs', { announcementId: String(ann._id), screenIds: [String(s.board._id)], requestId: 'req-0001-abcdef' }).expect(200);
    assert.equal(again.body.data.duplicate, true);
    assert.equal(again.body.data.jobs[0]._id, jobId);
    const ann2 = await approved();
    await PublishingLog.create({ attemptId: 'inflight-1', announcement: ann2._id, announcementTitle: ann2.title, screen: s.board._id, gateway: gatewayId, isSimulated: false, state: 'gateway_received' });
    const dup = await api(u.operator).post('/led/jobs', { announcementId: String(ann2._id), screenIds: [String(s.board._id)] }).expect(409);
    assert.equal(dup.body.error.code, 'DUPLICATE_JOB');
  });

  it('a screen without an adapter on the gateway fails honestly (NO_ADAPTER), and can be retried within the limit', async () => {
    const ann3 = await approved();
    const r = await api(u.operator).post('/led/jobs', { announcementId: String(ann3._id), screenIds: [String(s.unmapped._id)] }).expect(201);
    const id = r.body.data.jobs[0]._id;
    await until(async () => (await PublishingLog.findById(id).lean()).state === 'failed');
    const job = (await api(u.operator).get(`/led/jobs/${id}`).expect(200)).body.data;
    assert.equal(job.errorCode, 'NO_ADAPTER');
    assert.equal(job.retryable, true);
    const r1 = await api(u.operator).post(`/led/jobs/${id}/retry`).expect(200);
    await until(async () => (await PublishingLog.findById(r1.body.data._id).lean()).state === 'failed');
    const r2 = await api(u.operator).post(`/led/jobs/${r1.body.data._id}/retry`).expect(200);
    await until(async () => (await PublishingLog.findById(r2.body.data._id).lean()).state === 'failed');
    const limit = await api(u.operator).post(`/led/jobs/${r2.body.data._id}/retry`).expect(409);
    assert.equal(limit.body.error.code, 'RETRY_LIMIT_REACHED');
  });

  it('simulator screens are always reported as simulated; list filters work', async () => {
    const ann4 = await approved();
    const r = await api(u.operator).post('/led/jobs', { announcementId: String(ann4._id), screenIds: [String(s.sim._id)] }).expect(201);
    assert.equal(r.body.data.jobs[0].isSimulated, true);
    const failed = await api(u.operator).get('/led/jobs?state=failed').expect(200);
    assert.ok(failed.body.data.every((j) => j.state === 'failed'));
    const pending = await api(u.operator).get('/led/jobs?pending=true').expect(200);
    assert.ok(pending.body.data.every((j) => ['queued', 'gateway_received', 'accepted_by_controller'].includes(j.state)));
    const real = await api(u.operator).get('/led/jobs?simulated=false').expect(200);
    assert.ok(real.body.data.every((j) => j.isSimulated === false));
  });

  it('network disconnection: jobs whose gateway drops become UNKNOWN, never confirmed', async () => {
    const ann5 = await approved();
    const log = await PublishingLog.create({ attemptId: 'drop-1', announcement: ann5._id, announcementTitle: ann5.title, screen: s.board._id, gateway: gatewayId, isSimulated: false, state: 'gateway_received' });
    await agent.stop();
    await until(async () => (await PublishingLog.findById(log._id).lean()).state === 'unknown');
    assert.equal((await Gateway.findById(gatewayId).lean()).status, 'offline');
    const t = await api(u.operator).post(`/gateways/${gatewayId}/test-connection`).expect(200);
    assert.equal(t.body.data.code, 'GATEWAY_OFFLINE');
  });

  it('gateway recovery: the agent reconnects and new jobs flow again', async () => {
    await agent.start();
    await until(() => agent.connected);
    const ann6 = await approved();
    const r = await api(u.operator).post('/led/jobs', { announcementId: String(ann6._id), screenIds: [String(s.board._id)] }).expect(201);
    await until(async () => (await PublishingLog.findById(r.body.data.jobs[0]._id).lean()).state === 'accepted_by_controller');
  });

  it('operator summary: simulator mode while only simulated adapters exist', async () => {
    const r = await api(u.operator).get('/led/summary').expect(200);
    assert.equal(r.body.data.simulatorMode, true);
    assert.equal(r.body.data.realHardwareActive, false);
    assert.ok(r.body.data.screens.some((x) => x.code === 'GATE-1'));
    assert.ok(r.body.data.recentFailed.length >= 1);
  });
});

describe('hardware discovery', () => {
  it('operator records facts with confidence; readiness and missing information are computed', async () => {
    const body = {
      fields: {
        managingApp: { value: 'LedArt Lite', status: 'verified', source: 'ledart_lite_app' },
        manufacturer: { value: 'Shenzhen Huidu Technology (app publisher)', status: 'reported', source: 'ledart_lite_app', note: 'Inferred from the app; confirm on the controller label' },
        resolutionWidth: { value: '96', status: 'reported', source: 'ledart_lite_app' },
        ipAddress: { value: '', status: 'unknown' },
      },
      checklist: { appScreensRecorded: true },
      notes: 'Board at the main gate',
    };
    const r = await api(u.operator).put(`/screens/${s.board._id}/hardware`, body).expect(200);
    assert.equal(r.body.data.profile.fields.managingApp.value, 'LedArt Lite');
    assert.equal(r.body.data.readiness.readiness, 'partially_identified');
    assert.ok(r.body.data.readiness.missing.includes('Controller model'));
    assert.ok(await AuditLog.exists({ action: 'screen.hardware.update', entityId: s.board._id }));
  });

  it('validates values; verified facts need a source; no password fields exist', async () => {
    const bad = await api(u.operator).put(`/screens/${s.board._id}/hardware`, { fields: { ipAddress: { value: '999.1.1.1', status: 'reported' }, model: { value: 'HD-W62', status: 'verified' } } }).expect(400);
    assert.deepEqual(bad.body.error.details.map((d) => d.field).sort(), ['fields.ipAddress', 'fields.model']);
    await api(u.operator).put(`/screens/${s.board._id}/hardware`, { fields: { password: { value: 'admin', status: 'reported' } } }).expect(400);
  });

  it('only operators/admins edit; principal can read; staff cannot', async () => {
    await api(u.staff).put(`/screens/${s.board._id}/hardware`, { notes: 'x' }).expect(403);
    await api(u.principal).put(`/screens/${s.board._id}/hardware`, { notes: 'x' }).expect(403);
    await api(u.principal).get(`/screens/${s.board._id}/hardware`).expect(200);
    await api(u.staff).get(`/screens/${s.board._id}/hardware`).expect(403);
  });
});
```

---

## Gateway agent (new package: gateway-agent/)

### `gateway-agent/package.json`

**Purpose:** NEW. Node 20+, one runtime dependency (socket.io-client).

```json
{
  "name": "campusconnect-gateway-agent",
  "version": "0.9.0",
  "private": true,
  "description": "CampusConnect AI LED gateway agent: receives approved LED jobs from the backend and delivers them through controller adapters (Phase 9: mock/simulated adapter only).",
  "type": "module",
  "bin": {
    "campusconnect-gateway": "src/index.js"
  },
  "engines": {
    "node": ">=20"
  },
  "scripts": {
    "start": "node src/index.js",
    "check": "node src/index.js --check",
    "test": "node --test --test-concurrency=1 test/units.test.js test/agent.test.js"
  },
  "dependencies": {
    "socket.io-client": "^4.8.1"
  },
  "devDependencies": {
    "socket.io": "^4.8.1"
  }
}
```

### `gateway-agent/.env.example`

**Purpose:** NEW. Agent settings (secrets only in .env).

```ini
# CampusConnect LED gateway agent — copy to .env (never commit .env)
# Backend address (https in production)
GATEWAY_SERVER_URL=https://campusconnect.your-college.edu
# From CampusConnect → LED Operations → Gateways → Register gateway (the key is shown ONCE)
GATEWAY_ID=
GATEWAY_API_KEY=
# Only on a trusted LAN when the backend has no HTTPS yet:
# GATEWAY_ALLOW_INSECURE=true
# Private CA certificate for an internal HTTPS server (optional):
# GATEWAY_TLS_CA_FILE=./campus-ca.pem
GATEWAY_CONTROLLERS_FILE=./controllers.json
GATEWAY_DATA_DIR=./data
GATEWAY_HEARTBEAT_SECONDS=30
GATEWAY_MAX_ATTEMPTS=5
GATEWAY_RETRY_BASE_MS=2000
GATEWAY_RETRY_MAX_MS=60000
GATEWAY_QUEUE_LIMIT=500
# Local simulator preview (bound to 127.0.0.1 only); 0 = off
GATEWAY_PREVIEW_PORT=8787
GATEWAY_LOG_LEVEL=info
# Mock adapter behaviour: ok | offline | reject | slow | flaky
MOCK_CONTROLLER_MODE=ok
# Secrets for FUTURE real adapters go in CONTROLLER_SECRET_* variables, referenced by name
# from controllers.json (settings.secretEnv). Example:
# CONTROLLER_SECRET_MAIN_BOARD=
```

### `gateway-agent/.gitignore`

**Purpose:** NEW.

```ini
node_modules/
.env
data/
controllers.json
```

### `gateway-agent/controllers.example.json`

**Purpose:** NEW. Screen → adapter mapping (MOCK).

```json
{
  "_comment": "Which controller adapter serves which CampusConnect screen. Copy to controllers.json and replace the screen id (Screens → screen → id). Only installed adapters can be used; Phase 9 installs only the SIMULATED 'mock' adapter. Never put passwords here: use settings.secretEnv with a CONTROLLER_SECRET_* environment variable.",
  "screens": {
    "000000000000000000000000": {
      "adapter": "mock",
      "label": "Main gate scrolling board (SIMULATED)",
      "settings": { "widthPx": 96, "heightPx": 16, "colorMode": "single_color" }
    }
  }
}
```

### `gateway-agent/README.md`

**Purpose:** NEW. Install, configure, run as a service, simulator, troubleshooting.

````markdown
# CampusConnect LED gateway agent

A small program that runs **on the college network**, on a Windows PC or Raspberry Pi that stays switched on. It keeps an **outbound** encrypted connection to the CampusConnect backend, so the college network needs no inbound ports. It receives LED jobs **only for announcements that were approved and published by an LED operator**, queues them, hands them to a **controller adapter**, and reports back what really happened.

> **Status (Phase 9):** only the **MOCK (simulated) adapter** is installed. **No physical LED board is addressed by this software yet.** Your controller's model and a documented way to talk to it are still unknown (see `docs/PHASE9_HARDWARE_INFO_NEEDED.md`). Every result from the mock adapter is labelled *simulated* in CampusConnect.

## How it works

```
CampusConnect backend ──(wss, gateway id + key)──► gateway agent ──► controller adapter ──► LED controller
      ▲                                                 │                (mock = in memory)
      └──────── delivery reports (kept offline) ────────┘
```

| Stage | Who decides | Meaning |
|---|---|---|
| queued | backend | job created for an approved announcement |
| gateway_received | agent ack | the agent validated and queued the job |
| accepted_by_controller | adapter | the controller acknowledged the content (**simulated** with the mock) |
| display_confirmed | real controller only | only if the controller can genuinely confirm display; the mock never sends it, and the backend refuses it from simulated or unconfirmable sources |
| failed | adapter / agent | permanent refusal, or temporary errors beyond `GATEWAY_MAX_ATTEMPTS` |
| unknown | backend | the gateway disconnected before reporting |

* **Offline queue:** jobs and unsent reports are kept in `data/state.json` (file mode 600). They survive restarts and network outages and are sent when the connection returns.
* **Duplicate prevention:** a job id already queued or handled within 7 days is acknowledged as a duplicate and not sent twice.
* **Retries:** a temporary controller error waits `GATEWAY_RETRY_BASE_MS × 2^(attempt−1)` (plus jitter, capped at `GATEWAY_RETRY_MAX_MS`) before the next try. After `GATEWAY_MAX_ATTEMPTS` the job is reported as failed.
* **Formatting:** text is cleaned (control and bidirectional characters removed). It is **never shortened**: text longer than the controller accepts is refused with a clear reason. Colours are mapped to the controller's palette and every change is reported as a warning.
* **No adapter = no delivery:** a job for a screen that isn't listed in `controllers.json` is refused with `NO_ADAPTER`.

## Install (Windows PC or Raspberry Pi)

Requirements: Node.js 20 or newer, and network access to the CampusConnect server.

```powershell
cd gateway-agent
npm install --omit=dev
copy .env.example .env                       # Linux: cp .env.example .env
copy controllers.example.json controllers.json
```

1. In CampusConnect, sign in as Super Admin. Go to **Monitoring → Register gateway** (the gateway then also appears on **LED Operations**). Copy the **gateway id** and the **key**: the key is shown **once**, and only a hash is stored.
2. Put them in `.env`: `GATEWAY_SERVER_URL`, `GATEWAY_ID`, `GATEWAY_API_KEY`.
3. In `controllers.json`, replace `000000000000000000000000` with the id of the LED screen (Screens → open the screen; it's the last part of the address bar). Keep `"adapter": "mock"` until a real adapter exists.
4. In CampusConnect, set that screen to **Integration mode: hardware** and assign this gateway.
5. Check the configuration: `npm run check`. It prints no secrets.
6. Start the agent: `npm start`. Open the simulator preview at **http://127.0.0.1:8787** on the same machine.

Run it as a service:
* **Raspberry Pi / Linux (systemd):** create `/etc/systemd/system/campusconnect-gateway.service` with `WorkingDirectory=/opt/campusconnect/gateway-agent`, `ExecStart=/usr/bin/node src/index.js`, `Restart=always`, `User=campusgw`. Then run `sudo systemctl enable --now campusconnect-gateway`.
* **Windows:** use Task Scheduler. Create a task "At startup" that runs `node src/index.js` in the gateway-agent folder, and set it to restart on failure.

## Security
* The key and any controller secrets are read from `.env` only. Never put them in `controllers.json`: use `settings.secretEnv: "CONTROLLER_SECRET_…"`. The logger redacts keys, tokens and passwords.
* Use `https://` for `GATEWAY_SERVER_URL`. `GATEWAY_ALLOW_INSECURE=true` is for a trusted LAN test only. TLS certificates are always verified. For a campus CA, use `GATEWAY_TLS_CA_FILE`.
* If the key leaks: **Rotate key** in CampusConnect. Old sessions are cut off at once.
* The simulator preview listens on **127.0.0.1 only**, is read-only, and shows no secrets.
* The agent never scans the network and never contacts a controller except through an installed adapter.

## Simulator demonstration
1. `MOCK_CONTROLLER_MODE=ok`, then `npm start`. Publish an approved announcement to the screen in CampusConnect. The preview draws it as a scrolling dot-matrix board marked **SIMULATED**, and LED Operations shows *Controller accepted (simulated)*.
2. `MOCK_CONTROLLER_MODE=flaky`: the first attempt fails and the retry succeeds (visible in the preview's event list).
3. `MOCK_CONTROLLER_MODE=offline`: the job fails after the attempt limit with `CONTROLLER_UNREACHABLE`, and the operator can retry it from the dashboard.
4. `MOCK_CONTROLLER_MODE=reject`: fails at once with `CONTROLLER_REJECTED`.
5. Stop the agent while a job is in progress: CampusConnect marks it **Unknown**. Start it again: the gateway shows online and new jobs flow.

## Tests
`npm test` runs 28 tests: configuration, formatting, the offline queue, the mock adapter, log redaction, and a full run against a fake backend (authentication, delivery, duplicates, retries, network loss, restart recovery, connection test).

## Adding a real controller later
Read `src/adapters/VENDOR_ADAPTER_GUIDE.md`. It is only possible once the controller's manufacturer, model and a **documented** SDK or API are known.
````

### `gateway-agent/src/index.js`

**Purpose:** NEW. CLI entry (start, --check).

```javascript
#!/usr/bin/env node
/**
 * CampusConnect LED gateway agent.
 *
 *   npm start                 run the agent (reads .env and controllers.json)
 *   npm run check             validate configuration and exit (prints no secrets)
 *
 * See README.md for setup on a Windows PC or Raspberry Pi.
 */
import path from 'node:path';
import { adapterIds, adapterInfo } from './adapters/registry.js';
import { AGENT_VERSION, GatewayAgent } from './agent.js';
import { ConfigError, loadConfig, loadControllers } from './config.js';
import { loadDotEnv } from './dotenv.js';
import { createLogger } from './log.js';
import { startPreview } from './preview.js';

loadDotEnv(path.resolve(process.cwd(), '.env'));
const checkOnly = process.argv.includes('--check');

let config;
let controllers;
try {
  config = loadConfig(process.env);
  controllers = loadControllers(config.controllersFile, { known: adapterIds() });
} catch (err) {
  if (err instanceof ConfigError) {
    console.error(err.message);
    process.exit(2);
  }
  throw err;
}

const secrets = [config.apiKey, ...Object.values(config.controllerSecrets)];
const logger = createLogger({ dir: config.dataDir, level: config.logLevel, secrets, file: !checkOnly });

const simulatedOnly = Object.values(controllers).every((c) => adapterInfo().find((a) => a.id === c.adapter)?.simulated);
const summary = {
  agentVersion: AGENT_VERSION,
  server: config.serverUrl,
  gatewayId: config.gatewayId,
  apiKey: `${config.apiKey.slice(0, 6)}…`,
  screens: Object.entries(controllers).map(([id, c]) => `${id} → ${c.adapter} (${c.label})`),
  installedAdapters: adapterInfo().map((a) => `${a.id}${a.simulated ? ' (SIMULATED)' : ''}`),
  mockMode: config.mockMode,
  preview: config.previewPort ? `http://127.0.0.1:${config.previewPort}` : 'off',
};

if (checkOnly) {
  console.log('Configuration OK');
  console.log(JSON.stringify(summary, null, 2));
  if (simulatedOnly) console.log('\nNOTE: every configured screen uses a SIMULATED adapter. No physical LED board will be addressed.');
  process.exit(0);
}

logger.info('Starting CampusConnect gateway agent', summary);
if (simulatedOnly) logger.warn('SIMULATOR MODE: all screens use the mock adapter. No physical LED board is addressed.');

const agent = new GatewayAgent({ config, controllers, logger });
await agent.start();
const preview = startPreview(agent, { port: config.previewPort, host: config.previewHost, logger });

const shutdown = async (signal) => {
  logger.info(`Stopping (${signal}); unfinished jobs stay in the queue`);
  preview?.close();
  await agent.stop();
  process.exit(0);
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
```

### `gateway-agent/src/config.js`

**Purpose:** NEW. Configuration loading and validation (https, ids, keys, controllers file).

```javascript
/**
 * Gateway agent configuration — environment variables only (never hard-coded secrets).
 *
 *   GATEWAY_SERVER_URL        Backend base URL, e.g. https://campusconnect.college.edu
 *   GATEWAY_ID                Gateway id shown when the gateway was registered
 *   GATEWAY_API_KEY           Gateway key shown ONCE at registration (gk_…); keep it secret
 *   GATEWAY_CONTROLLERS_FILE  Which adapter serves which screen (default ./controllers.json)
 *   GATEWAY_DATA_DIR          Offline queue, outbox and log (default ./data)
 *   GATEWAY_ALLOW_INSECURE    "true" to allow http:// (only on a trusted LAN or localhost)
 *   GATEWAY_TLS_CA_FILE       Extra CA certificate (PEM) for a campus server with a private CA
 *   GATEWAY_HEARTBEAT_SECONDS, GATEWAY_MAX_ATTEMPTS, GATEWAY_RETRY_BASE_MS, GATEWAY_RETRY_MAX_MS,
 *   GATEWAY_QUEUE_LIMIT, GATEWAY_PREVIEW_PORT (0 = off), GATEWAY_LOG_LEVEL
 *   MOCK_CONTROLLER_MODE      ok | offline | reject | slow | flaky  (mock adapter only)
 */
import fs from 'node:fs';
import path from 'node:path';

const int = (v, d, min, max) => {
  const n = Number.parseInt(v, 10);
  if (!Number.isFinite(n)) return d;
  return Math.min(max, Math.max(min, n));
};

export class ConfigError extends Error {
  constructor(problems) {
    super(`Gateway configuration problems:\n - ${problems.join('\n - ')}`);
    this.problems = problems;
  }
}

/** Build and validate the configuration. Throws ConfigError listing every problem. */
export function loadConfig(env = process.env, { cwd = process.cwd() } = {}) {
  const problems = [];
  const serverUrl = String(env.GATEWAY_SERVER_URL || '').trim().replace(/\/+$/, '');
  const allowInsecure = env.GATEWAY_ALLOW_INSECURE === 'true';
  let url = null;
  if (!serverUrl) problems.push('GATEWAY_SERVER_URL is required (the CampusConnect backend address)');
  else {
    try {
      url = new URL(serverUrl);
      if (!['https:', 'http:'].includes(url.protocol)) problems.push('GATEWAY_SERVER_URL must be http(s)');
      const local = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname);
      if (url.protocol === 'http:' && !allowInsecure && !local) problems.push('GATEWAY_SERVER_URL uses http:// — use https://, or set GATEWAY_ALLOW_INSECURE=true only on a trusted network');
      if (url.username || url.password) problems.push('Do not put credentials in GATEWAY_SERVER_URL');
    } catch {
      problems.push('GATEWAY_SERVER_URL is not a valid URL');
    }
  }
  const gatewayId = String(env.GATEWAY_ID || '').trim();
  if (!/^[a-f0-9]{24}$/i.test(gatewayId)) problems.push('GATEWAY_ID must be the 24-character gateway id from the CampusConnect gateway registration');
  const apiKey = String(env.GATEWAY_API_KEY || '').trim();
  if (!/^gk_[A-Za-z0-9_-]{20,}$/.test(apiKey)) problems.push('GATEWAY_API_KEY must be the gk_… key shown when the gateway was registered');

  const dataDir = path.resolve(cwd, env.GATEWAY_DATA_DIR || './data');
  const controllersFile = path.resolve(cwd, env.GATEWAY_CONTROLLERS_FILE || './controllers.json');
  let ca;
  if (env.GATEWAY_TLS_CA_FILE) {
    try {
      ca = fs.readFileSync(path.resolve(cwd, env.GATEWAY_TLS_CA_FILE), 'utf8');
    } catch {
      problems.push(`GATEWAY_TLS_CA_FILE cannot be read: ${env.GATEWAY_TLS_CA_FILE}`);
    }
  }
  const mockMode = String(env.MOCK_CONTROLLER_MODE || 'ok');
  if (!['ok', 'offline', 'reject', 'slow', 'flaky'].includes(mockMode)) problems.push('MOCK_CONTROLLER_MODE must be ok, offline, reject, slow or flaky');
  if (problems.length) throw new ConfigError(problems);

  return Object.freeze({
    serverUrl,
    gatewayId,
    apiKey,
    allowInsecure,
    ca,
    dataDir,
    controllersFile,
    heartbeatMs: int(env.GATEWAY_HEARTBEAT_SECONDS, 30, 5, 600) * 1000,
    ackTimeoutMs: int(env.GATEWAY_ACK_TIMEOUT_MS, 8000, 500, 60000),
    maxAttempts: int(env.GATEWAY_MAX_ATTEMPTS, 5, 1, 20),
    retryBaseMs: int(env.GATEWAY_RETRY_BASE_MS, 2000, 10, 600000),
    retryMaxMs: int(env.GATEWAY_RETRY_MAX_MS, 60000, 10, 3600000),
    queueLimit: int(env.GATEWAY_QUEUE_LIMIT, 500, 1, 100000),
    previewPort: int(env.GATEWAY_PREVIEW_PORT, 8787, 0, 65535),
    previewHost: '127.0.0.1', // the simulator preview is never exposed on the network
    logLevel: ['debug', 'info', 'warn', 'error'].includes(env.GATEWAY_LOG_LEVEL) ? env.GATEWAY_LOG_LEVEL : 'info',
    mockMode,
    controllerSecrets: Object.fromEntries(Object.entries(env).filter(([k, v]) => /^CONTROLLER_SECRET_[A-Z0-9_]+$/.test(k) && v)),
  });
}

/**
 * controllers.json — which adapter serves which screen:
 * { "screens": { "<screenId>": { "adapter": "mock", "label": "Main gate", "settings": { … } } } }
 * Screens not listed get NO adapter: the gateway refuses their jobs (code NO_ADAPTER).
 * Settings may name secrets only indirectly ("secretEnv": "CONTROLLER_SECRET_MAIN").
 */
export function loadControllers(file, { known = [] } = {}) {
  const problems = [];
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    throw new ConfigError([`Cannot read ${file}: ${err.code === 'ENOENT' ? 'file not found (copy controllers.example.json)' : 'invalid JSON'}`]);
  }
  const screens = raw?.screens;
  if (!screens || typeof screens !== 'object' || Array.isArray(screens)) throw new ConfigError(['controllers.json needs a "screens" object']);
  const out = {};
  for (const [screenId, c] of Object.entries(screens)) {
    if (!/^[a-f0-9]{24}$/i.test(screenId)) problems.push(`"${screenId}" is not a CampusConnect screen id`);
    if (!c || typeof c !== 'object') {
      problems.push(`${screenId}: entry must be an object`);
      continue;
    }
    if (!known.includes(c.adapter)) problems.push(`${screenId}: adapter "${c.adapter}" is not installed (available: ${known.join(', ')})`);
    const settings = c.settings && typeof c.settings === 'object' ? c.settings : {};
    for (const [k, v] of Object.entries(settings)) {
      if (/password|secret|token|key/i.test(k) && k !== 'secretEnv') problems.push(`${screenId}: put secrets in the environment (settings.secretEnv: "CONTROLLER_SECRET_…"), not in "${k}"`);
      if (k === 'secretEnv' && !/^CONTROLLER_SECRET_[A-Z0-9_]+$/.test(String(v))) problems.push(`${screenId}: secretEnv must name a CONTROLLER_SECRET_* variable`);
    }
    out[screenId] = { adapter: c.adapter, label: String(c.label || screenId).slice(0, 100), settings };
  }
  if (problems.length) throw new ConfigError(problems);
  return out;
}
```

### `gateway-agent/src/dotenv.js`

**Purpose:** NEW. Minimal .env loader.

```javascript
/**
 * Minimal .env reader (no dependency): KEY=value lines, # comments, optional quotes.
 * Existing environment variables are never overwritten. Values are never printed.
 */
import fs from 'node:fs';

export function loadDotEnv(file, env = process.env) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return 0;
  }
  let n = 0;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, '');
    if (env[m[1]] === undefined) {
      env[m[1]] = v;
      n += 1;
    }
  }
  return n;
}
```

### `gateway-agent/src/log.js`

**Purpose:** NEW. Logger with secret redaction and file rotation.

```javascript
/**
 * Logger with secret redaction. Writes JSON lines to <dataDir>/gateway.log (rotated at 5 MB)
 * and a short line to the console. Secrets (API key, controller secrets, gk_… keys,
 * Authorization values) are replaced by [redacted] before anything is written.
 */
import fs from 'node:fs';
import path from 'node:path';

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const MAX_BYTES = 5 * 1024 * 1024;

export function redact(value, secrets = []) {
  let s = typeof value === 'string' ? value : JSON.stringify(value);
  for (const secret of secrets) if (secret && String(secret).length >= 6) s = s.split(String(secret)).join('[redacted]');
  return s
    .replace(/gk_[A-Za-z0-9_-]{8,}/g, 'gk_[redacted]')
    .replace(/(bearer|basic)\s+[A-Za-z0-9._~+/=-]+/gi, '$1 [redacted]')
    .replace(/(authorization|api[-_]?key|password|secret|token)(["'\s:=]+)(?!bearer|basic)([^"'\s,}]+)/gi, '$1$2[redacted]');
}

export function createLogger({ dir, level = 'info', secrets = [], console: out = console, file = true } = {}) {
  const min = LEVELS[level] ?? 20;
  const logFile = dir && file ? path.join(dir, 'gateway.log') : null;
  if (logFile) fs.mkdirSync(dir, { recursive: true });
  const write = (lvl, msg, meta) => {
    if (LEVELS[lvl] < min) return;
    const line = redact({ at: new Date().toISOString(), level: lvl, msg, ...(meta ? { meta } : {}) }, secrets);
    if (logFile) {
      try {
        if (fs.existsSync(logFile) && fs.statSync(logFile).size > MAX_BYTES) fs.renameSync(logFile, `${logFile}.1`);
        fs.appendFileSync(logFile, `${line}\n`);
      } catch {
        // logging must never stop the gateway
      }
    }
    const text = redact(`${msg}${meta ? ` ${JSON.stringify(meta)}` : ''}`, secrets);
    (lvl === 'error' ? out.error : lvl === 'warn' ? out.warn : out.log).call(out, `[gateway] ${lvl.toUpperCase()} ${text}`);
  };
  return { debug: (m, x) => write('debug', m, x), info: (m, x) => write('info', m, x), warn: (m, x) => write('warn', m, x), error: (m, x) => write('error', m, x) };
}
```

### `gateway-agent/src/agent.js`

**Purpose:** NEW. Connection, job receipt, queue processing, retries, reports outbox, heartbeat, connection test.

```javascript
/**
 * GATEWAY AGENT — runs on a PC / Raspberry Pi on the college LAN.
 *
 *   Backend (Socket.IO "/gateway", outbound connection, gateway id + API key)
 *     → "gateway:publish" job → validate → format → persistent queue → ack { received }
 *     → controller adapter (from controllers.json) → result
 *     → "gateway:delivery" report (kept in an outbox until the backend acknowledges it)
 *
 * Status rules (the backend enforces them too):
 *   received                 the agent queued the job (ack to the backend)
 *   accepted_by_controller   the ADAPTER says the controller accepted it (simulated: marked so)
 *   display_confirmed        ONLY if the adapter can confirm display and the controller did
 *   failed                   permanent error, or temporary errors beyond GATEWAY_MAX_ATTEMPTS
 * Jobs for screens without a configured adapter are refused with NO_ADAPTER — the agent never
 * invents a way to reach an unknown controller.
 */
import os from 'node:os';
import { io as defaultIo } from 'socket.io-client';
import { adapterInfo, createAdapters } from './adapters/registry.js';
import { formatMessage, validateJob } from './formatter.js';
import { PersistentQueue } from './queue.js';

export const AGENT_VERSION = '0.9.0';

/** Delivery reports that the backend refused for a reason that will not change: drop them. */
const FINAL_REJECTIONS = ['NOT_FOUND', 'SIMULATED_CANNOT_CONFIRM', 'CONFIRMATION_NOT_SUPPORTED', 'CONFIRMATION_NOT_EVIDENCED', 'STATE_NOT_REPORTABLE', 'BAD_REQUEST', 'VALIDATION_ERROR'];

export class GatewayAgent {
  constructor({ config, controllers, logger, io = defaultIo, now = () => Date.now(), random = Math.random, tickMs = 250 }) {
    this.config = config;
    this.controllers = controllers;
    this.logger = logger;
    this.io = io;
    this.now = now;
    this.tickMs = tickMs;
    this.queue = new PersistentQueue({ dir: config.dataDir, limit: config.queueLimit, now, retry: { baseMs: config.retryBaseMs, maxMs: config.retryMaxMs }, random });
    this.adapters = createAdapters(controllers, { secrets: config.controllerSecrets, logger, mockMode: config.mockMode });
    this.socket = null;
    this.timers = [];
    this.busy = false;
    this.flushing = false;
    this.lastError = '';
    this.authFailed = false;
    this.events = []; // recent events for the preview page
  }

  // ------------------------------------------------------------------ lifecycle

  async start() {
    this.queue.load();
    this.queue.resetInProgress();
    for (const [screenId, a] of this.adapters) {
      const r = await a.connect().catch((e) => ({ ok: false, detail: e.message }));
      this.logger.info(`Adapter ${a.constructor.id} for screen ${screenId}: ${r.ok ? 'ready' : 'not ready'}`, { detail: r.detail, simulated: a.constructor.simulated });
    }
    this.connect();
    this.timers.push(setInterval(() => this.tick(), this.tickMs));
    this.timers.push(setInterval(() => this.heartbeat(), this.config.heartbeatMs));
    return this;
  }

  async stop() {
    for (const t of this.timers) clearInterval(t);
    this.timers = [];
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
    }
    for (const a of this.adapters.values()) await a.close().catch(() => {});
    this.queue.save();
  }

  get connected() {
    return Boolean(this.socket?.connected);
  }

  note(type, text, extra = {}) {
    this.events.unshift({ at: new Date(this.now()).toISOString(), type, text, ...extra });
    this.events.length = Math.min(this.events.length, 50);
  }

  connect() {
    const socket = this.io(`${this.config.serverUrl}/gateway`, {
      auth: { gatewayId: this.config.gatewayId, apiKey: this.config.apiKey },
      transports: ['websocket'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 30000,
      ...(this.config.ca ? { ca: this.config.ca } : {}),
      rejectUnauthorized: true, // TLS certificates are always verified
    });
    this.socket = socket;

    socket.on('connect', () => {
      this.authFailed = false;
      this.logger.info('Connected to the CampusConnect backend');
      this.note('connection', 'Connected to backend');
      this.heartbeat();
      this.flushOutbox();
    });
    socket.on('disconnect', (reason) => {
      this.logger.warn('Disconnected from the backend; jobs and reports are kept and sent after reconnecting', { reason });
      this.note('connection', `Disconnected (${reason})`);
    });
    socket.on('connect_error', (err) => {
      const auth = err?.data?.code === 'GATEWAY_AUTH_FAILED' || /authentication/i.test(err?.message || '');
      this.lastError = auth ? 'Gateway authentication failed — check GATEWAY_ID and GATEWAY_API_KEY' : `Cannot reach backend: ${err?.message || 'error'}`;
      if (auth && !this.authFailed) this.logger.error(this.lastError);
      else if (!auth) this.logger.warn(this.lastError);
      this.authFailed = auth;
      // Socket.IO does not retry after a refused handshake: retry slowly ourselves.
      if (!socket.active) setTimeout(() => this.socket === socket && socket.connect(), auth ? 60000 : 5000).unref?.();
    });

    socket.on('gateway:publish', (payload, ack) => this.onPublish(payload, ack));
    socket.on('gateway:clear', (payload) => this.onClear(payload));
    socket.on('gateway:test', (payload, ack) => this.onTest(payload, ack));
  }

  // ------------------------------------------------------------------ incoming jobs

  onPublish(payload, ack) {
    const reply = (r) => typeof ack === 'function' && ack(r);
    const v = validateJob(payload);
    if (!v.ok) {
      this.logger.warn('Refused an invalid job', { code: v.code, message: v.message });
      return reply({ received: false, code: v.code, message: v.message });
    }
    const screenId = String(payload.screen.id);
    const adapter = this.adapters.get(screenId);
    if (!adapter) {
      const message = `No controller adapter is configured on this gateway for screen ${payload.screen.code || screenId}. Physical delivery is not possible until a documented adapter is installed.`;
      this.note('job', message, { logId: payload.logId, code: 'NO_ADAPTER' });
      return reply({ received: false, code: 'NO_ADAPTER', message });
    }
    const caps = adapter.capabilities();
    const f = formatMessage(payload.content, caps);
    if (!f.ok) {
      this.note('job', f.message, { logId: payload.logId, code: f.code });
      return reply({ received: false, code: f.code, message: f.message });
    }
    const info = { adapter: adapter.constructor.id, simulated: caps.simulated === true };
    const result = this.queue.enqueue({ logId: String(payload.logId), attemptId: payload.attemptId, screenId, message: f.message, warnings: f.warnings, ...info });
    if (result === 'full') return reply({ received: false, code: 'QUEUE_FULL', message: 'The gateway queue is full; try again later' });
    if (result === 'duplicate') {
      this.logger.info('Duplicate job ignored (already queued or delivered)', { logId: payload.logId });
      return reply({ received: true, duplicate: true, ...info });
    }
    this.logger.info('Job queued', { logId: payload.logId, screenId, ...info, warnings: f.warnings });
    this.note('job', `Queued: ${f.message.text.slice(0, 60)}`, { logId: payload.logId, ...info });
    reply({ received: true, ...info, warnings: f.warnings });
    setImmediate(() => this.tick());
    return undefined;
  }

  async onClear(payload = {}) {
    const adapter = this.adapters.get(String(payload.screenId || ''));
    if (!adapter) return;
    const r = await adapter.clear({ contentId: payload.contentId }).catch((e) => ({ ok: false, detail: e.message }));
    this.logger.info('Clear request', { screenId: payload.screenId, ok: r.ok, detail: r.detail });
  }

  async onTest(payload = {}, ack) {
    const wanted = Array.isArray(payload.screenIds) && payload.screenIds.length ? payload.screenIds.map(String) : [...this.adapters.keys()];
    const screens = [];
    for (const screenId of wanted) {
      const a = this.adapters.get(screenId);
      if (!a) {
        screens.push({ screenId, adapter: '', simulated: false, reachable: null, detail: 'No adapter configured for this screen on the gateway' });
        continue;
      }
      const h = await Promise.race([a.healthCheck(), new Promise((r) => setTimeout(() => r({ reachable: null, detail: 'Health check timed out' }), 3000))]).catch((e) => ({ reachable: false, detail: e.message }));
      screens.push({ screenId, adapter: a.constructor.id, simulated: a.constructor.simulated, reachable: h.reachable, detail: h.detail });
    }
    const adapters = [...new Set([...this.adapters.values()].map((a) => a.constructor))].map((C) => ({ id: C.id, label: C.label, simulated: C.simulated }));
    if (typeof ack === 'function') ack({ ok: true, agentVersion: AGENT_VERSION, adapters, screens, detail: adapters.length && adapters.every((a) => a.simulated) ? 'Gateway answered; only SIMULATED controller adapters are active' : 'Gateway answered' });
  }

  // ------------------------------------------------------------------ processing

  async tick() {
    if (this.busy) return;
    const job = this.queue.nextDue();
    if (!job) {
      if (this.connected && this.queue.outboxDepth) this.flushOutbox();
      return;
    }
    this.busy = true;
    try {
      await this.process(job);
    } finally {
      this.busy = false;
    }
  }

  async process(job) {
    const adapter = this.adapters.get(job.screenId);
    this.queue.begin(job.logId);
    if (!adapter) {
      this.queue.finish(job.logId);
      return this.report({ logId: job.logId, state: 'failed', code: 'NO_ADAPTER', detail: 'The adapter for this screen was removed from the gateway configuration', simulated: job.simulated, adapter: job.adapter });
    }
    let r;
    try {
      r = await adapter.send(job.message, { jobId: job.logId, attemptId: job.attemptId });
    } catch (err) {
      r = { accepted: false, retryable: err.retryable !== false, code: err.code || 'ADAPTER_ERROR', detail: err.message };
    }
    const caps = adapter.capabilities();
    const simulated = caps.simulated === true;
    if (r.accepted) {
      this.queue.finish(job.logId);
      const warn = job.warnings?.length ? ` — ${job.warnings.join('; ')}` : '';
      this.logger.info('Controller accepted the job', { logId: job.logId, simulated });
      this.note('delivery', `Accepted${simulated ? ' (SIMULATED)' : ''}: ${job.message.text.slice(0, 60)}`, { logId: job.logId });
      await this.report({ logId: job.logId, state: 'accepted_by_controller', detail: `${r.detail || 'Controller accepted'}${warn}`.slice(0, 280), simulated, adapter: adapter.constructor.id });
      // Display confirmation ONLY from a real controller that can really confirm it.
      if (r.displayConfirmed === true && caps.displayConfirmation === true && !simulated) {
        await this.report({ logId: job.logId, state: 'display_confirmed', detail: 'Controller confirmed the content is displayed', simulated: false, adapter: adapter.constructor.id, displayConfirmedByController: true });
      }
      return undefined;
    }
    if (r.retryable) {
      const f = this.queue.failAttempt(job.logId, r.detail || r.code, this.config.maxAttempts);
      this.lastError = `${r.code || 'ERROR'}: ${r.detail || ''}`.slice(0, 300);
      if (f.retry) {
        this.logger.warn('Temporary controller error; will retry', { logId: job.logId, attempt: f.attempts, inMs: f.delayMs, code: r.code });
        this.note('retry', `Attempt ${f.attempts} failed (${r.code}); retry in ${f.delayMs < 1000 ? `${f.delayMs} ms` : `${Math.round(f.delayMs / 1000)} s`}`, { logId: job.logId });
        return undefined;
      }
      this.logger.error('Giving up after the maximum number of attempts', { logId: job.logId, attempts: f.attempts, code: r.code });
      return this.report({ logId: job.logId, state: 'failed', code: r.code || 'CONTROLLER_UNREACHABLE', detail: `${r.detail || 'Controller not reachable'} (after ${f.attempts} attempts)`.slice(0, 280), simulated, adapter: adapter.constructor.id });
    }
    this.queue.finish(job.logId);
    this.lastError = `${r.code || 'REJECTED'}: ${r.detail || ''}`.slice(0, 300);
    this.logger.error('Controller refused the job', { logId: job.logId, code: r.code });
    return this.report({ logId: job.logId, state: 'failed', code: r.code || 'CONTROLLER_REJECTED', detail: (r.detail || 'Controller refused the content').slice(0, 280), simulated, adapter: adapter.constructor.id });
  }

  // ------------------------------------------------------------------ reports (outbox)

  async report(r) {
    this.queue.addReport(r);
    await this.flushOutbox();
  }

  async flushOutbox() {
    if (this.flushing || !this.connected) return;
    this.flushing = true;
    try {
      for (const r of this.queue.reports()) {
        if (!this.connected) break;
        const { id, createdAt, ...payload } = r;
        let res;
        try {
          res = await this.socket.timeout(this.config.ackTimeoutMs).emitWithAck('gateway:delivery', payload);
        } catch {
          break; // no answer: keep it for the next flush
        }
        if (res?.ok || FINAL_REJECTIONS.includes(res?.code)) {
          if (!res?.ok) this.logger.warn('Backend refused a delivery report', { logId: r.logId, state: r.state, code: res?.code, message: res?.message });
          this.queue.removeReport(id);
        } else break;
      }
    } finally {
      this.flushing = false;
    }
  }

  // ------------------------------------------------------------------ heartbeat

  async heartbeat() {
    if (!this.connected) return;
    const screens = [];
    for (const [screenId, a] of this.adapters) {
      const h = await a.healthCheck().catch((e) => ({ reachable: false, detail: e.message }));
      screens.push({ screenId, reachable: typeof h.reachable === 'boolean' ? h.reachable : null, adapter: a.constructor.id, simulated: a.constructor.simulated, detail: String(h.detail || '').slice(0, 200) });
    }
    const adapters = [...new Set([...this.adapters.values()].map((a) => a.constructor))].map((C) => ({ id: C.id, label: C.label, simulated: C.simulated }));
    this.socket.emit('gateway:heartbeat', {
      softwareVersion: `agent-${AGENT_VERSION}`,
      screens,
      agent: { agentVersion: AGENT_VERSION, platform: `${os.platform()} ${os.arch()} node ${process.versions.node}`.slice(0, 60), queueDepth: this.queue.depth, outboxDepth: this.queue.outboxDepth, adapters, lastError: this.lastError.slice(0, 300) },
    });
  }

  /** For the local simulator preview. */
  status() {
    return {
      connected: this.connected,
      authFailed: this.authFailed,
      lastError: this.lastError,
      queueDepth: this.queue.depth,
      outboxDepth: this.queue.outboxDepth,
      installedAdapters: adapterInfo(),
      screens: [...this.adapters.entries()].map(([screenId, a]) => ({ screenId, label: a.label, adapter: a.constructor.id, simulated: a.constructor.simulated, ...(typeof a.snapshot === 'function' ? a.snapshot() : {}) })),
      events: this.events.slice(0, 20),
    };
  }
}
```

### `gateway-agent/src/queue.js`

**Purpose:** NEW. Persistent offline queue and outbox with dedupe and backoff.

```javascript
/**
 * PERSISTENT OFFLINE QUEUE (file-backed, survives restarts and network outages).
 *
 *   jobs    — LED jobs waiting for (or retrying) their controller delivery
 *   outbox  — delivery reports waiting for the backend's acknowledgement (kept while offline)
 *   seen    — ids of jobs already handled recently (duplicate prevention, 7-day memory)
 *
 * Saved as JSON in <dataDir>/state.json, written atomically (temp file + rename).
 * Retry delay = min(base × 2^(attempt−1), max) + up to 20 % jitter.
 */
import fs from 'node:fs';
import path from 'node:path';

const SEEN_TTL_MS = 7 * 24 * 3600e3;

export function backoffDelay(attempt, { baseMs, maxMs }, random = Math.random) {
  const raw = Math.min(baseMs * 2 ** Math.max(0, attempt - 1), maxMs);
  return Math.round(raw + raw * 0.2 * random());
}

export class PersistentQueue {
  constructor({ dir, limit = 500, now = () => Date.now(), retry = { baseMs: 2000, maxMs: 60000 }, random = Math.random } = {}) {
    this.file = path.join(dir, 'state.json');
    this.dir = dir;
    this.limit = limit;
    this.now = now;
    this.retry = retry;
    this.random = random;
    this.state = { jobs: [], outbox: [], seen: {} };
    this.saveTimer = null;
  }

  load() {
    fs.mkdirSync(this.dir, { recursive: true });
    try {
      const s = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.state = { jobs: Array.isArray(s.jobs) ? s.jobs : [], outbox: Array.isArray(s.outbox) ? s.outbox : [], seen: s.seen && typeof s.seen === 'object' ? s.seen : {} };
    } catch {
      // first start or unreadable file: start empty (the backend re-sends unfinished work)
    }
    this.prune();
    return this;
  }

  save() {
    const tmp = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.state), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }

  prune() {
    const cutoff = this.now() - SEEN_TTL_MS;
    for (const [k, t] of Object.entries(this.state.seen)) if (t < cutoff) delete this.state.seen[k];
  }

  // ------------------------------------------------------------ jobs

  /** @returns 'added' | 'duplicate' | 'full' */
  enqueue(job) {
    const key = job.logId;
    if (this.state.seen[key] || this.state.jobs.some((j) => j.logId === key)) return 'duplicate';
    if (this.state.jobs.length >= this.limit) return 'full';
    this.state.jobs.push({ ...job, attempts: 0, nextAt: this.now(), queuedAt: this.now(), lastError: '' });
    this.save();
    return 'added';
  }

  /** The next job due now (oldest first; emergency jobs first). */
  nextDue() {
    const t = this.now();
    const due = this.state.jobs.filter((j) => j.nextAt <= t && !j.inProgress);
    due.sort((a, b) => (b.message?.isEmergency === true) - (a.message?.isEmergency === true) || a.queuedAt - b.queuedAt);
    return due[0] || null;
  }

  begin(logId) {
    const j = this.state.jobs.find((x) => x.logId === logId);
    if (j) j.inProgress = true;
    return j;
  }

  /** Temporary failure: schedule a retry. Returns { retry: boolean, attempts, delayMs }. */
  failAttempt(logId, error, maxAttempts) {
    const j = this.state.jobs.find((x) => x.logId === logId);
    if (!j) return { retry: false, attempts: 0 };
    j.attempts += 1;
    j.inProgress = false;
    j.lastError = String(error).slice(0, 300);
    if (j.attempts >= maxAttempts) {
      this.finish(logId);
      return { retry: false, attempts: j.attempts };
    }
    const delayMs = backoffDelay(j.attempts, this.retry, this.random);
    j.nextAt = this.now() + delayMs;
    this.save();
    return { retry: true, attempts: j.attempts, delayMs };
  }

  finish(logId) {
    this.state.jobs = this.state.jobs.filter((x) => x.logId !== logId);
    this.state.seen[logId] = this.now();
    this.save();
  }

  /** After a crash, jobs marked in progress are retried. */
  resetInProgress() {
    for (const j of this.state.jobs) j.inProgress = false;
  }

  get depth() {
    return this.state.jobs.length;
  }

  // ------------------------------------------------------------ outbox (delivery reports)

  addReport(report) {
    this.state.outbox.push({ ...report, id: `${report.logId}:${report.state}`, createdAt: this.now() });
    // never keep more than 2000 reports; drop the oldest
    if (this.state.outbox.length > 2000) this.state.outbox.splice(0, this.state.outbox.length - 2000);
    this.save();
  }

  reports() {
    return [...this.state.outbox];
  }

  removeReport(id) {
    this.state.outbox = this.state.outbox.filter((r) => r.id !== id);
    this.save();
  }

  get outboxDepth() {
    return this.state.outbox.length;
  }
}
```

### `gateway-agent/src/formatter.js`

**Purpose:** NEW. Job validation and message formatting for the controller.

```javascript
/**
 * JOB VALIDATION AND MESSAGE FORMATTING (pure, unit-tested).
 *
 * validateJob(): the "gateway:publish" payload must be well-formed before anything is queued.
 * formatMessage(): turns the approved display item into a controller-neutral message that fits
 * the adapter's capabilities. It NEVER silently changes approved wording: text that does not fit
 * is rejected with a clear reason instead of being cut. Colours, speed and duration may be mapped
 * to what the controller supports, and every such change is reported as a warning.
 */

const HEX24 = /^[a-f0-9]{24}$/i;

export function validateJob(p) {
  if (!p || typeof p !== 'object') return { ok: false, code: 'INVALID_JOB', message: 'Job payload is not an object' };
  if (!HEX24.test(String(p.logId))) return { ok: false, code: 'INVALID_JOB', message: 'Job has no valid logId' };
  if (typeof p.attemptId !== 'string' || !p.attemptId || p.attemptId.length > 120) return { ok: false, code: 'INVALID_JOB', message: 'Job has no valid attemptId' };
  if (!p.screen || !HEX24.test(String(p.screen.id))) return { ok: false, code: 'INVALID_JOB', message: 'Job has no valid screen id' };
  if (!p.content || typeof p.content !== 'object') return { ok: false, code: 'INVALID_JOB', message: 'Job has no content' };
  return { ok: true };
}

/** Clean text: Unicode NFC, no control characters, single spaces. */
export function cleanText(s) {
  return String(s ?? '')
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const PALETTE = {
  red: [255, 0, 0],
  green: [0, 200, 0],
  yellow: [255, 200, 0],
  amber: [255, 170, 0],
  blue: [0, 80, 255],
  white: [255, 255, 255],
};

export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return null;
  const n = Number.parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Nearest supported colour name for a hex colour. */
export function nearestColor(hex, allowed) {
  const rgb = hexToRgb(hex);
  if (!allowed?.length) return null;
  if (!rgb) return allowed[0];
  let best = allowed[0];
  let bestD = Infinity;
  for (const name of allowed) {
    const p = PALETTE[name];
    if (!p) continue;
    const d = (p[0] - rgb[0]) ** 2 + (p[1] - rgb[1]) ** 2 + (p[2] - rgb[2]) ** 2;
    if (d < bestD) {
      bestD = d;
      best = name;
    }
  }
  return best;
}

const clamp = (v, lo, hi, d) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d;
};

/**
 * @param content display item from the backend (toDisplayItem)
 * @param caps adapter capabilities
 * @returns {{ ok: true, message, warnings } | { ok: false, code, message }}
 */
export function formatMessage(content, caps) {
  const warnings = [];
  const type = String(content.contentType || 'scrolling_text');
  if (type === 'image' && !caps.image) return { ok: false, code: 'UNSUPPORTED_CONTENT', message: 'This controller adapter cannot show images; publish a text announcement' };
  if (type === 'video' && !caps.video) return { ok: false, code: 'UNSUPPORTED_CONTENT', message: 'This controller adapter cannot show video; publish a text announcement' };
  if (!['scrolling_text', 'static_text', 'text', 'image', 'video'].includes(type)) return { ok: false, code: 'UNSUPPORTED_CONTENT', message: `Unknown content type "${type}"` };
  const text = cleanText(content.text || content.title);
  if (!text) return { ok: false, code: 'EMPTY_TEXT', message: 'The announcement has no text to display' };
  if (text.length > caps.maxTextLength) {
    return { ok: false, code: 'TEXT_TOO_LONG', message: `The text has ${text.length} characters; this controller adapter accepts at most ${caps.maxTextLength}. Shorten the approved LED message.` };
  }
  // eslint-disable-next-line no-control-regex
  if (/[^\u0000-\u00ff]/.test(text)) warnings.push('The text contains non-Latin characters (e.g. Telugu); the controller may not have a font for them');
  const ds = content.displaySettings || {};
  let color = null;
  if (caps.colors?.length) {
    color = nearestColor(ds.textColor, caps.colors);
    if (ds.textColor && hexToRgb(ds.textColor) && PALETTE[color] && hexToRgb(ds.textColor).join() !== PALETTE[color].join()) warnings.push(`Text colour ${ds.textColor} shown as ${color} (controller palette)`);
  }
  const scrolling = type !== 'static_text' && caps.scrolling;
  if (type === 'scrolling_text' && !caps.scrolling) warnings.push('This controller adapter cannot scroll; the text is shown static');
  return {
    ok: true,
    warnings,
    message: {
      text,
      title: cleanText(content.title).slice(0, 150),
      effect: scrolling ? 'scroll_left' : 'static',
      color,
      speed: clamp(ds.scrollSpeed, 1, 10, 5),
      durationSeconds: clamp(ds.durationSeconds, 1, 3600, 30),
      priority: content.isEmergency ? 'emergency' : String(content.priority || 'normal'),
      isEmergency: Boolean(content.isEmergency),
      startAt: content.startAt || null,
      endAt: content.endAt || null,
    },
  };
}
```

### `gateway-agent/src/preview.js`

**Purpose:** NEW. Localhost-only simulator page (dot-matrix preview, labelled SIMULATED).

```javascript
/**
 * LOCAL SIMULATOR PREVIEW — http://127.0.0.1:<GATEWAY_PREVIEW_PORT>
 * Shows what the MOCK controller currently holds, drawn as a dot-matrix scrolling board, with a
 * permanent "SIMULATED" label. Read-only (no buttons that change anything), bound to localhost
 * only, and it shows no secrets. It is NOT a picture of the physical LED board.
 */
import http from 'node:http';

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>CampusConnect gateway — SIMULATOR</title>
<style>
body{margin:0;font-family:system-ui,sans-serif;background:#f8fafc;color:#0f172a}
header{background:#0b1f4b;color:#fff;padding:14px 20px;display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.badge{background:#7c3aed;color:#fff;border-radius:999px;padding:3px 10px;font-size:12px;font-weight:700;letter-spacing:.04em}
main{max-width:1000px;margin:0 auto;padding:20px}
.card{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin-bottom:16px}
canvas{width:100%;image-rendering:pixelated;background:#050505;border-radius:6px}
.muted{color:#64748b;font-size:13px}.ok{color:#047857}.bad{color:#b91c1c}
ul{padding-left:18px;margin:6px 0}li{font-size:13px;margin:2px 0}
</style></head><body>
<header><strong>CampusConnect LED gateway</strong><span class="badge">SIMULATED CONTROLLER — NOT THE PHYSICAL BOARD</span><span id="conn" class="muted"></span></header>
<main><div id="screens"></div><div class="card"><strong>Recent gateway events</strong><ul id="events"></ul></div>
<p class="muted">This page shows the mock adapter's in-memory program. Physical delivery requires a documented controller adapter.</p></main>
<script>
const COLORS={red:'#ff2a1a',green:'#21d36b',yellow:'#ffd400',amber:'#ffaa00',blue:'#2f6bff',white:'#ffffff'};
const boards={};const bitmaps={};
// Rasterise the text once with the browser's font, then sample it as LED dots.
function bitmap(text,H){const key=H+'|'+text;if(bitmaps[key])return bitmaps[key];const fs=Math.max(6,Math.floor(H*0.8));
const m=document.createElement('canvas').getContext('2d');m.font='bold '+fs+'px sans-serif';const w=Math.ceil(m.measureText(text).width)+2;
const c=document.createElement('canvas');c.width=w;c.height=H;const x=c.getContext('2d');x.fillStyle='#fff';x.font='bold '+fs+'px sans-serif';x.textBaseline='middle';x.fillText(text,1,H/2+1);
const d=x.getImageData(0,0,w,H).data;const on=new Uint8Array(w*H);for(let i=0;i<w*H;i++)on[i]=d[i*4+3]>110?1:0;return(bitmaps[key]={w,on});}
function draw(id,s,off){const c=document.getElementById('c-'+id);if(!c)return;const W=s.widthPx,H=s.heightPx,P=5;c.width=W*P;c.height=H*P;const x=c.getContext('2d');x.fillStyle='#050505';x.fillRect(0,0,c.width,c.height);
const text=s.current?s.current.text:'(no program)';const col=COLORS[(s.current&&s.current.color)||'red']||'#ff2a1a';const b=bitmap(text,H);
const scroll=s.current&&s.current.effect==='scroll_left';const start=scroll?W-(off%(b.w+W)):0;
for(let y=0;y<H;y++)for(let xx=0;xx<W;xx++){const bx=xx-start;const lit=bx>=0&&bx<b.w&&b.on[y*b.w+bx];x.fillStyle=lit?col:'#1c0808';x.beginPath();x.arc(xx*P+P/2,y*P+P/2,P*0.38,0,6.3);x.fill();}}
let off=0;setInterval(()=>{off+=1;for(const id in boards)draw(id,boards[id],off);},60);
async function load(){try{const s=await (await fetch('/state.json',{cache:'no-store'})).json();
document.getElementById('conn').innerHTML=s.connected?'<span class="ok">Backend connected</span>':'<span class="bad">Backend NOT connected'+(s.lastError?': '+s.lastError.replace(/</g,''):'')+'</span>';
const wrap=document.getElementById('screens');wrap.innerHTML='';
for(const sc of s.screens){boards[sc.screenId]=sc;const d=document.createElement('div');d.className='card';
const cur=sc.current?('Current program: “'+sc.current.text.replace(/</g,'&lt;')+'” · '+(sc.current.effect||'')+' · speed '+sc.current.speed+' · received '+sc.current.at):'No program received yet';
d.innerHTML='<strong>'+(sc.label||sc.screenId).replace(/</g,'')+'</strong> <span class="badge">'+(sc.simulated?'SIMULATED':'REAL ADAPTER')+'</span><div class="muted">'+sc.widthPx+'×'+sc.heightPx+' px · '+String(sc.colorMode||'').replace('_',' ')+' · mock mode: '+sc.mode+'</div><canvas id="c-'+sc.screenId+'"></canvas><div class="muted">'+cur+'</div>';wrap.appendChild(d);}
if(!s.screens.length)wrap.innerHTML='<div class="card">No screens are configured in controllers.json.</div>';
document.getElementById('events').innerHTML=s.events.map(e=>'<li>'+e.at.slice(11,19)+' — '+String(e.text).replace(/</g,'&lt;')+'</li>').join('')||'<li class="muted">No events yet</li>';
}catch(e){document.getElementById('conn').textContent='Preview cannot reach the gateway agent';}}
load();setInterval(load,2000);
</script></body></html>`;

export function startPreview(agent, { port, host = '127.0.0.1', logger }) {
  if (!port) return null;
  const server = http.createServer((req, res) => {
    const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self'" };
    if (req.method !== 'GET') {
      res.writeHead(405, headers);
      return res.end();
    }
    if (req.url === '/state.json') {
      res.writeHead(200, { ...headers, 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ simulatedPreview: true, ...agent.status() }));
    }
    if (req.url === '/' || req.url === '/index.html') {
      res.writeHead(200, { ...headers, 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(PAGE);
    }
    res.writeHead(404, headers);
    return res.end();
  });
  server.listen(port, host, () => logger?.info(`Simulator preview on http://${host}:${port} (local only)`));
  server.on('error', (err) => logger?.warn(`Simulator preview not started: ${err.message}`));
  return server;
}
```

### `gateway-agent/src/adapters/ControllerAdapter.js`

**Purpose:** NEW. Controller adapter interface.

```javascript
/**
 * CONTROLLER ADAPTER INTERFACE — the only place where controller-specific code may live.
 *
 * The gateway agent knows nothing about any LED controller. Each adapter translates a validated,
 * formatted message into ONE controller family's DOCUMENTED interface (vendor SDK, documented
 * network API, …). Rules for every adapter:
 *   - Implement only commands from the vendor's written documentation or official SDK.
 *     Never guess, sniff or replay traffic from a phone app.
 *   - Report evidence honestly:
 *       send() → { accepted: true }  only when the controller itself acknowledged the content;
 *       displayConfirmed: true      only when the controller can REALLY confirm it is on the
 *                                   panel (and capabilities().displayConfirmation is true).
 *   - Read credentials only through ctx.secret(name) (CONTROLLER_SECRET_* variables).
 *   - Never log secrets or full controller responses that may contain them.
 *
 * Methods (all async except capabilities):
 *   connect()            → { ok, detail }                 open a session if the protocol has one
 *   healthCheck()        → { reachable: true|false|null, detail }   null = cannot be determined
 *   send(message, meta)  → { accepted, displayConfirmed?, code?, detail, retryable? }
 *                           throw or return { accepted:false, retryable:true } for temporary errors
 *   clear(meta)          → { ok, detail? }
 *   close()              → void
 *   capabilities()       → { text, scrolling, image, video, maxTextLength, colors[], displayConfirmation, simulated }
 */
export class ControllerAdapter {
  /** Short id used in controllers.json, e.g. "mock". Lowercase letters, digits, - and _. */
  static id = 'base';
  static label = 'Base adapter';
  /** true for adapters that do NOT talk to real hardware. */
  static simulated = false;

  constructor({ screenId, label, settings = {}, secret = () => undefined, logger } = {}) {
    this.screenId = screenId;
    this.label = label;
    this.settings = settings;
    this.secret = secret;
    this.logger = logger;
  }

  capabilities() {
    return { text: true, scrolling: true, image: false, video: false, maxTextLength: 500, colors: [], displayConfirmation: false, simulated: this.constructor.simulated };
  }

  async connect() {
    throw new Error('connect() not implemented');
  }

  async healthCheck() {
    return { reachable: null, detail: 'Not implemented' };
  }

  // eslint-disable-next-line no-unused-vars
  async send(message, meta) {
    throw new Error('send() not implemented');
  }

  async clear() {
    return { ok: false, detail: 'Not supported' };
  }

  async close() {}
}

const REQUIRED = ['connect', 'healthCheck', 'send', 'clear', 'close', 'capabilities'];

/** Throws if a class does not implement the interface (used by the registry and tests). */
export function assertAdapterClass(Cls) {
  if (!(Cls.prototype instanceof ControllerAdapter)) throw new Error(`${Cls.name} must extend ControllerAdapter`);
  if (!/^[a-z0-9_-]{1,40}$/.test(Cls.id) || Cls.id === 'base') throw new Error(`${Cls.name} needs a static id (lowercase, 1–40 chars)`);
  for (const m of REQUIRED) if (typeof Cls.prototype[m] !== 'function') throw new Error(`${Cls.name} is missing ${m}()`);
  return Cls;
}
```

### `gateway-agent/src/adapters/MockLedControllerAdapter.js`

**Purpose:** NEW. MOCK adapter (simulated; never confirms display).

```javascript
/**
 * MOCK LED CONTROLLER — a SIMULATED scrolling LED board. It never touches hardware or the network.
 * It keeps the "current program" in memory so the local simulator preview can draw it, and can
 * imitate failures to exercise retries and recovery:
 *   mode ok      accepts every message
 *   mode offline controller unreachable (temporary error → retried with backoff)
 *   mode reject  controller refuses the message (permanent error → failed, not retried)
 *   mode slow    accepts after a delay
 *   mode flaky   first attempt of each job fails temporarily, the retry succeeds
 * It never reports display confirmation: a mock cannot know what a physical panel shows.
 */
import { ControllerAdapter } from './ControllerAdapter.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class MockLedControllerAdapter extends ControllerAdapter {
  static id = 'mock';
  static label = 'Mock LED controller (SIMULATED — no hardware)';
  static simulated = true;

  constructor(opts = {}) {
    super(opts);
    this.mode = this.settings.mode || opts.mode || 'ok';
    this.widthPx = Number(this.settings.widthPx) || 96;
    this.heightPx = Number(this.settings.heightPx) || 16;
    this.colorMode = this.settings.colorMode || 'single_color';
    this.slowMs = Number(this.settings.slowMs) || 1500;
    this.current = null;
    this.history = [];
    this.attemptsByJob = new Map();
    this.connected = false;
  }

  capabilities() {
    const colors = this.colorMode === 'single_color' ? ['red'] : this.colorMode === 'dual_color' ? ['red', 'green', 'yellow'] : [];
    return { text: true, scrolling: true, image: false, video: false, maxTextLength: 500, colors, displayConfirmation: false, simulated: true };
  }

  async connect() {
    if (this.mode === 'offline') return { ok: false, detail: 'MOCK: controller unreachable (simulated)' };
    this.connected = true;
    return { ok: true, detail: 'MOCK controller ready (simulated)' };
  }

  async healthCheck() {
    if (this.mode === 'offline') return { reachable: false, detail: 'MOCK: controller unreachable (simulated)' };
    return { reachable: true, detail: `MOCK ${this.widthPx}×${this.heightPx} ${this.colorMode.replace('_', ' ')} board (simulated)` };
  }

  async send(message, meta = {}) {
    const n = (this.attemptsByJob.get(meta.jobId) || 0) + 1;
    this.attemptsByJob.set(meta.jobId, n);
    if (this.mode === 'offline') return { accepted: false, retryable: true, code: 'CONTROLLER_UNREACHABLE', detail: 'MOCK: controller unreachable (simulated)' };
    if (this.mode === 'reject') return { accepted: false, retryable: false, code: 'CONTROLLER_REJECTED', detail: 'MOCK: controller rejected the program (simulated)' };
    if (this.mode === 'flaky' && n === 1) throw Object.assign(new Error('MOCK: connection reset (simulated)'), { code: 'CONTROLLER_UNREACHABLE', retryable: true });
    if (this.mode === 'slow') await sleep(this.slowMs);
    this.current = { ...message, jobId: meta.jobId, at: new Date().toISOString() };
    this.history.unshift(this.current);
    this.history.length = Math.min(this.history.length, 20);
    return { accepted: true, displayConfirmed: false, detail: `MOCK controller stored the program (simulated, ${message.text.length} chars)` };
  }

  async clear() {
    this.current = null;
    return { ok: true, detail: 'MOCK: program cleared (simulated)' };
  }

  async close() {
    this.connected = false;
  }

  /** For the local simulator preview only. */
  snapshot() {
    return { widthPx: this.widthPx, heightPx: this.heightPx, colorMode: this.colorMode, mode: this.mode, current: this.current, history: this.history.slice(0, 5) };
  }
}
```

### `gateway-agent/src/adapters/registry.js`

**Purpose:** NEW. Adapter registry (MOCK only).

```javascript
/**
 * ADAPTER REGISTRY. Only adapters listed here can be used in controllers.json.
 *
 * Phase 9 ships ONLY the mock (simulated) adapter. A real adapter (e.g. for the college's
 * controller) may be added here only after the controller's manufacturer, model and a
 * DOCUMENTED integration method (SDK / network API) are confirmed — see VENDOR_ADAPTER_GUIDE.md.
 */
import { assertAdapterClass } from './ControllerAdapter.js';
import { MockLedControllerAdapter } from './MockLedControllerAdapter.js';

const ADAPTERS = new Map([[MockLedControllerAdapter.id, assertAdapterClass(MockLedControllerAdapter)]]);

export const adapterIds = () => [...ADAPTERS.keys()];

export function adapterInfo() {
  return [...ADAPTERS.values()].map((C) => ({ id: C.id, label: C.label, simulated: C.simulated }));
}

/** For tests or a future vendor adapter. Validates the class. */
export function registerAdapter(Cls) {
  assertAdapterClass(Cls);
  ADAPTERS.set(Cls.id, Cls);
}

/**
 * Create one adapter instance per configured screen.
 * @param controllers output of loadControllers()
 * @returns Map<screenId, adapter>
 */
export function createAdapters(controllers, { secrets = {}, logger, mockMode } = {}) {
  const out = new Map();
  for (const [screenId, c] of Object.entries(controllers)) {
    const Cls = ADAPTERS.get(c.adapter);
    if (!Cls) continue;
    const secret = (name) => (/^CONTROLLER_SECRET_[A-Z0-9_]+$/.test(String(name)) ? secrets[name] : undefined);
    const settings = Cls.simulated && mockMode && !c.settings.mode ? { ...c.settings, mode: mockMode } : c.settings;
    out.set(screenId, new Cls({ screenId, label: c.label, settings, secret, logger }));
  }
  return out;
}
```

### `gateway-agent/src/adapters/VENDOR_ADAPTER_GUIDE.md`

**Purpose:** NEW. Rules and steps for writing a real adapter once documentation exists.

```markdown
# Adding a real controller adapter

Only start this when **all** of the following are true. CampusConnect's hardware discovery page shows them as readiness **"Ready for adapter"**:

1. The controller's **manufacturer and model are verified** from the label on the controller card, or from the supplier's invoice or documentation. Not only from the phone app.
2. The manufacturer provides a **documented** way for other software to send content: an SDK, a network API document, or a cloud API. You have that document, and permission to use it.
3. The communication method fits the network. For example, if the controller only creates its own Wi-Fi hotspot, the gateway computer must join that hotspot or the controller must join the campus Wi-Fi. The network administrator must agree.
4. You can test on the real board with someone responsible for it present.

**Never:** sniff or replay the traffic of a phone app, guess commands, brute-force passwords, scan the network, or open the controller cabinet. If the documentation does not describe a command, the adapter does not send it.

## Steps

1. Create `src/adapters/<Vendor>Adapter.js` extending `ControllerAdapter`:
   * `static id = '<vendor>'` (lowercase), `static label`, `static simulated = false`
   * `capabilities()` returns what the **document** says the controller supports: text, scrolling, colours, max length, and `displayConfirmation: true` **only** if the documentation describes a read-back that proves what is on the panel.
   * `connect()`, `healthCheck()` (a documented status query; return `reachable: null` if none exists), `send()`, `clear()`, `close()`.
   * `send()` returns `{ accepted: true }` only on the controller's documented success response. A temporary network error should be a thrown error or `{ accepted:false, retryable:true }`. A refusal is `{ accepted:false, retryable:false, code, detail }`.
   * Credentials: `this.secret(this.settings.secretEnv)`. Never log them, never put them in `detail`.
2. Register it in `src/adapters/registry.js`.
3. Add unit tests that use the vendor's documented examples (request/response samples). Never test against the live controller in automated tests.
4. In `controllers.json`, switch the screen to the new adapter, with its settings (IP address, port and so on) and `secretEnv`.
5. In CampusConnect, set the screen's capabilities (image/video/display confirmation) to match the documentation.
6. Do a supervised test on the real board, then record the result in `docs/PHASE9_HARDWARE_INFO_NEEDED.md`. Do not mark anything "physically verified" before that.
```

### `gateway-agent/test/units.test.js`

**Purpose:** NEW. 17 unit tests.

```javascript
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { ControllerAdapter, assertAdapterClass } from '../src/adapters/ControllerAdapter.js';
import { MockLedControllerAdapter } from '../src/adapters/MockLedControllerAdapter.js';
import { adapterIds, createAdapters } from '../src/adapters/registry.js';
import { ConfigError, loadConfig, loadControllers } from '../src/config.js';
import { loadDotEnv } from '../src/dotenv.js';
import { cleanText, formatMessage, nearestColor, validateJob } from '../src/formatter.js';
import { createLogger, redact } from '../src/log.js';
import { PersistentQueue, backoffDelay } from '../src/queue.js';

// Phase 9 — gateway agent building blocks (no network, no hardware).
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'gw-'));
const SID = '5f1e2d3c4b5a69788796a5b4';
const LOG = '6a1e2d3c4b5a69788796a5b4';
const caps = new MockLedControllerAdapter({ settings: { colorMode: 'single_color' } }).capabilities();

describe('configuration', () => {
  const good = { GATEWAY_SERVER_URL: 'https://cc.college.edu', GATEWAY_ID: 'a'.repeat(24), GATEWAY_API_KEY: `gk_${'x'.repeat(40)}` };
  it('accepts a valid setup and keeps secrets out of plain fields', () => {
    const c = loadConfig({ ...good, CONTROLLER_SECRET_MAIN: 's3cr3t', OTHER: 'x' });
    assert.equal(c.previewHost, '127.0.0.1');
    assert.deepEqual(Object.keys(c.controllerSecrets), ['CONTROLLER_SECRET_MAIN']);
  });

  it('rejects missing ids/keys, http without permission and credentials in the URL', () => {
    assert.throws(() => loadConfig({}), (e) => e instanceof ConfigError && e.problems.length >= 3);
    assert.throws(() => loadConfig({ ...good, GATEWAY_SERVER_URL: 'http://cc.college.edu' }), /use https/);
    assert.ok(loadConfig({ ...good, GATEWAY_SERVER_URL: 'http://cc.college.edu', GATEWAY_ALLOW_INSECURE: 'true' }));
    assert.ok(loadConfig({ ...good, GATEWAY_SERVER_URL: 'http://localhost:5000' }));
    assert.throws(() => loadConfig({ ...good, GATEWAY_SERVER_URL: 'https://u:p@cc.college.edu' }), /credentials/);
    assert.throws(() => loadConfig({ ...good, MOCK_CONTROLLER_MODE: 'explode' }), /MOCK_CONTROLLER_MODE/);
  });

  it('controllers.json: only installed adapters, real screen ids, no secrets inside', () => {
    const dir = tmp();
    const f = path.join(dir, 'c.json');
    fs.writeFileSync(f, JSON.stringify({ screens: { [SID]: { adapter: 'mock', label: 'Gate', settings: { widthPx: 96 } } } }));
    assert.equal(loadControllers(f, { known: adapterIds() })[SID].adapter, 'mock');
    fs.writeFileSync(f, JSON.stringify({ screens: { [SID]: { adapter: 'huidu', settings: {} } } }));
    assert.throws(() => loadControllers(f, { known: adapterIds() }), /not installed/);
    fs.writeFileSync(f, JSON.stringify({ screens: { [SID]: { adapter: 'mock', settings: { password: 'admin' } } } }));
    assert.throws(() => loadControllers(f, { known: adapterIds() }), /put secrets in the environment/);
    fs.writeFileSync(f, JSON.stringify({ screens: { 'main-gate': { adapter: 'mock' } } }));
    assert.throws(() => loadControllers(f, { known: adapterIds() }), /not a CampusConnect screen id/);
    assert.throws(() => loadControllers(path.join(dir, 'missing.json'), { known: [] }), /file not found/);
  });

  it('.env loader never overrides existing variables', () => {
    const dir = tmp();
    fs.writeFileSync(path.join(dir, '.env'), 'A=1\nB="two words"\n# c\nC=3 # note\n');
    const env = { A: 'keep' };
    loadDotEnv(path.join(dir, '.env'), env);
    assert.deepEqual(env, { A: 'keep', B: 'two words', C: '3' });
  });
});

describe('message validation and formatting', () => {
  it('validates the job envelope', () => {
    assert.equal(validateJob({ logId: LOG, attemptId: 'a1', screen: { id: SID }, content: {} }).ok, true);
    for (const bad of [null, { logId: 'x' }, { logId: LOG, attemptId: '', screen: { id: SID }, content: {} }, { logId: LOG, attemptId: 'a', screen: {}, content: {} }]) assert.equal(validateJob(bad).ok, false);
  });

  it('formats text for the controller without changing the approved words', () => {
    const r = formatMessage({ contentType: 'scrolling_text', text: '  Exam\ttomorrow\u0007  10 AM ', displaySettings: { textColor: '#FFD400', scrollSpeed: 12, durationSeconds: 0 } }, caps);
    assert.equal(r.ok, true);
    assert.equal(r.message.text, 'Exam tomorrow 10 AM');
    assert.equal(r.message.effect, 'scroll_left');
    assert.equal(r.message.color, 'red');
    assert.equal(r.message.speed, 10);
    assert.equal(r.message.durationSeconds, 1);
    assert.match(r.warnings[0], /shown as red/);
  });

  it('rejects what the controller cannot show instead of cutting it', () => {
    assert.equal(formatMessage({ contentType: 'image', text: 'x' }, caps).code, 'UNSUPPORTED_CONTENT');
    assert.equal(formatMessage({ contentType: 'video', text: 'x' }, caps).code, 'UNSUPPORTED_CONTENT');
    assert.equal(formatMessage({ contentType: 'scrolling_text', text: '   ' }, caps).code, 'EMPTY_TEXT');
    assert.equal(formatMessage({ contentType: 'scrolling_text', text: 'x'.repeat(501) }, caps).code, 'TEXT_TOO_LONG');
  });

  it('warns about scripts the controller may not have fonts for', () => {
    const r = formatMessage({ contentType: 'static_text', text: 'రేపు పరీక్ష' }, caps);
    assert.equal(r.ok, true);
    assert.equal(r.message.effect, 'static');
    assert.match(r.warnings.join(), /non-Latin/);
    assert.equal(cleanText('a\u202eb'), 'a b', 'bidi override removed');
    assert.equal(nearestColor('#00ff00', ['red', 'green', 'yellow']), 'green');
  });
});

describe('offline queue', () => {
  it('persists jobs and reports across restarts', () => {
    const dir = tmp();
    const q = new PersistentQueue({ dir }).load();
    assert.equal(q.enqueue({ logId: LOG, screenId: SID, message: { text: 'a' } }), 'added');
    q.addReport({ logId: LOG, state: 'accepted_by_controller' });
    const again = new PersistentQueue({ dir }).load();
    assert.equal(again.depth, 1);
    assert.equal(again.outboxDepth, 1);
    assert.equal((fs.statSync(path.join(dir, 'state.json')).mode & 0o777).toString(8), '600');
  });

  it('prevents duplicates, including jobs finished earlier', () => {
    const q = new PersistentQueue({ dir: tmp() }).load();
    assert.equal(q.enqueue({ logId: LOG }), 'added');
    assert.equal(q.enqueue({ logId: LOG }), 'duplicate');
    q.finish(LOG);
    assert.equal(q.enqueue({ logId: LOG }), 'duplicate');
  });

  it('retries with exponential backoff and a limit; emergencies go first', () => {
    let t = 1000;
    const q = new PersistentQueue({ dir: tmp(), now: () => t, retry: { baseMs: 100, maxMs: 1000 }, random: () => 0 }).load();
    q.enqueue({ logId: 'a'.repeat(24), message: {} });
    q.enqueue({ logId: 'b'.repeat(24), message: { isEmergency: true } });
    assert.equal(q.nextDue().logId, 'b'.repeat(24));
    q.begin('b'.repeat(24));
    assert.deepEqual(q.failAttempt('b'.repeat(24), 'x', 3), { retry: true, attempts: 1, delayMs: 100 });
    assert.equal(q.nextDue().logId, 'a'.repeat(24), 'b waits for its backoff');
    t += 100;
    q.begin('b'.repeat(24));
    assert.equal(q.failAttempt('b'.repeat(24), 'x', 3).delayMs, 200);
    t += 200;
    q.begin('b'.repeat(24));
    assert.deepEqual(q.failAttempt('b'.repeat(24), 'x', 3), { retry: false, attempts: 3 });
    assert.equal(q.depth, 1);
    assert.equal(backoffDelay(10, { baseMs: 100, maxMs: 1000 }, () => 1), 1200, 'capped at max + 20 % jitter');
  });

  it('full queue is refused', () => {
    const q = new PersistentQueue({ dir: tmp(), limit: 1 }).load();
    q.enqueue({ logId: 'a'.repeat(24) });
    assert.equal(q.enqueue({ logId: 'b'.repeat(24) }), 'full');
  });
});

describe('controller adapters', () => {
  it('the mock adapter implements the interface and is marked simulated', () => {
    assertAdapterClass(MockLedControllerAdapter);
    assert.equal(MockLedControllerAdapter.simulated, true);
    assert.equal(caps.displayConfirmation, false, 'a mock can never confirm a physical display');
    assert.deepEqual(adapterIds(), ['mock'], 'Phase 9 installs no real vendor adapter');
  });

  it('mock failure modes', async () => {
    const msg = { text: 'Hello' };
    assert.equal((await new MockLedControllerAdapter({ settings: { mode: 'ok' } }).send(msg, { jobId: 'j' })).accepted, true);
    const off = await new MockLedControllerAdapter({ settings: { mode: 'offline' } }).send(msg, { jobId: 'j' });
    assert.deepEqual([off.accepted, off.retryable, off.code], [false, true, 'CONTROLLER_UNREACHABLE']);
    const rej = await new MockLedControllerAdapter({ settings: { mode: 'reject' } }).send(msg, { jobId: 'j' });
    assert.deepEqual([rej.accepted, rej.retryable], [false, false]);
    const flaky = new MockLedControllerAdapter({ settings: { mode: 'flaky' } });
    await assert.rejects(flaky.send(msg, { jobId: 'j' }));
    assert.equal((await flaky.send(msg, { jobId: 'j' })).accepted, true);
  });

  it('bad adapter classes are refused', () => {
    class NoId extends ControllerAdapter {}
    assert.throws(() => assertAdapterClass(NoId), /static id/);
    assert.throws(() => assertAdapterClass(class X {}), /must extend/);
  });

  it('secrets reach adapters only through CONTROLLER_SECRET_* names', () => {
    const a = createAdapters({ [SID]: { adapter: 'mock', label: 'x', settings: {} } }, { secrets: { CONTROLLER_SECRET_A: 'pw' }, mockMode: 'slow' }).get(SID);
    assert.equal(a.secret('CONTROLLER_SECRET_A'), 'pw');
    assert.equal(a.secret('PATH'), undefined);
    assert.equal(a.mode, 'slow');
  });
});

describe('logging', () => {
  it('redacts the API key, gk_ keys and secret-looking values', () => {
    const out = redact({ msg: 'auth failed', apiKey: 'gk_abcdefghijklmnop', header: 'Authorization: Bearer zzz', custom: 'pw=hunter22' }, ['hunter22']);
    assert.ok(!out.includes('gk_abcdefghijklmnop') && !out.includes('hunter22') && !out.includes('zzz'));
    const dir = tmp();
    const lines = [];
    const log = createLogger({ dir, secrets: ['topsecret123'], console: { log: (l) => lines.push(l), warn: (l) => lines.push(l), error: (l) => lines.push(l) } });
    log.error('failed with topsecret123');
    assert.ok(!fs.readFileSync(path.join(dir, 'gateway.log'), 'utf8').includes('topsecret123'));
    assert.ok(!lines.join().includes('topsecret123'));
  });
});
```

### `gateway-agent/test/agent.test.js`

**Purpose:** NEW. 11 tests of the full agent against a fake backend.

```javascript
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { Server } from 'socket.io';
import { GatewayAgent } from '../src/agent.js';

// Phase 9 — the gateway agent against a FAKE backend that speaks the CampusConnect "/gateway"
// Socket.IO protocol (auth handshake, gateway:publish/test/clear, gateway:delivery/heartbeat).
// No real backend, no LED hardware.

const GW = 'a1b2c3d4e5f6a7b8c9d0e1f2';
const KEY = `gk_${'k'.repeat(43)}`;
const SCREEN = {
  ok: '111111111111111111111111',
  flaky: '222222222222222222222222',
  offline: '333333333333333333333333',
  reject: '444444444444444444444444',
  none: '555555555555555555555555',
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 4000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await sleep(25);
  }
  throw new Error('timed out waiting');
}

// ---- fake backend
const deliveries = [];
const heartbeats = [];
let ackMode = 'ok'; // ok | none
const httpServer = http.createServer();
const ioServer = new Server(httpServer);
const nsp = ioServer.of('/gateway');
nsp.use((socket, next) => {
  const { gatewayId, apiKey } = socket.handshake.auth || {};
  if (gatewayId === GW && apiKey === KEY) return next();
  const err = new Error('Gateway authentication failed');
  err.data = { code: 'GATEWAY_AUTH_FAILED' };
  return next(err);
});
nsp.on('connection', (socket) => {
  socket.on('gateway:delivery', (p, ack) => {
    deliveries.push(p);
    if (ackMode === 'ok') ack({ ok: true, state: p.state });
  });
  socket.on('gateway:heartbeat', (p) => heartbeats.push(p));
});
const publish = (payload) => nsp.timeout(3000).emitWithAck('gateway:publish', payload).then((r) => r[0]);
let n = 0;
const job = (screenId, text = 'Internal exam tomorrow 10 AM', extra = {}) => {
  n += 1;
  return { logId: `${String(n).padStart(4, '0')}${'b'.repeat(20)}`, attemptId: `att-${n}`, screen: { id: screenId, code: 'S' }, content: { contentType: 'scrolling_text', text, displaySettings: { textColor: '#ff0000' } }, ...extra };
};

let port;
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'gwa-'));
const quiet = { debug() {}, info() {}, warn() {}, error() {} };
const controllers = Object.fromEntries(['ok', 'flaky', 'offline', 'reject'].map((m) => [SCREEN[m], { adapter: 'mock', label: m, settings: { mode: m, widthPx: 96, heightPx: 16 } }]));
const makeAgent = ({ key = KEY, dir = tmp() } = {}) =>
  new GatewayAgent({
    config: { serverUrl: `http://127.0.0.1:${port}`, gatewayId: GW, apiKey: key, dataDir: dir, heartbeatMs: 60000, ackTimeoutMs: 400, maxAttempts: 3, retryBaseMs: 30, retryMaxMs: 80, queueLimit: 50, controllerSecrets: {}, mockMode: 'ok' },
    controllers,
    logger: quiet,
    tickMs: 20,
  });

let agent;
before(async () => {
  await new Promise((r) => httpServer.listen(0, '127.0.0.1', r));
  port = httpServer.address().port;
});
after(async () => {
  await agent?.stop();
  ioServer.close();
  httpServer.close();
});

describe('gateway authentication', () => {
  it('a wrong key is refused and reported without the key', async () => {
    const bad = makeAgent({ key: `gk_${'w'.repeat(43)}` });
    await bad.start();
    await until(() => bad.authFailed);
    assert.equal(bad.connected, false);
    assert.match(bad.lastError, /authentication failed/);
    assert.ok(!bad.lastError.includes('gk_'));
    await bad.stop();
  });

  it('the right key connects and the heartbeat reports simulated adapters', async () => {
    agent = makeAgent();
    await agent.start();
    await until(() => agent.connected);
    await until(() => heartbeats.length > 0);
    const hb = heartbeats.at(-1);
    assert.deepEqual(hb.agent.adapters, [{ id: 'mock', label: 'Mock LED controller (SIMULATED — no hardware)', simulated: true }]);
    assert.ok(hb.screens.every((s) => s.simulated === true));
    assert.equal(hb.screens.find((s) => s.screenId === SCREEN.offline).reachable, false);
  });
});

describe('job delivery and status accuracy', () => {
  it('queues a valid job, the mock accepts it, the report says SIMULATED — never display_confirmed', async () => {
    const j = job(SCREEN.ok);
    const ack = await publish(j);
    assert.deepEqual([ack.received, ack.adapter, ack.simulated], [true, 'mock', true]);
    await until(() => deliveries.some((d) => d.logId === j.logId));
    const reports = deliveries.filter((d) => d.logId === j.logId);
    assert.deepEqual(reports.map((r) => r.state), ['accepted_by_controller']);
    assert.equal(reports[0].simulated, true);
    await sleep(100);
    assert.ok(!deliveries.some((d) => d.state === 'display_confirmed'));
    const board = agent.status().screens.find((s) => s.screenId === SCREEN.ok);
    assert.equal(board.current.text, 'Internal exam tomorrow 10 AM');
    assert.equal(board.current.color, 'red');
  });

  it('refuses jobs it cannot handle: no adapter, invalid, unsupported or too long', async () => {
    assert.equal((await publish(job(SCREEN.none))).code, 'NO_ADAPTER');
    assert.equal((await publish({ logId: 'nope' })).code, 'INVALID_JOB');
    assert.equal((await publish(job(SCREEN.ok, 'x', { content: { contentType: 'video', text: 'x' } }))).code, 'UNSUPPORTED_CONTENT');
    assert.equal((await publish(job(SCREEN.ok, 'y'.repeat(600)))).code, 'TEXT_TOO_LONG');
  });

  it('duplicate jobs are acknowledged but delivered once', async () => {
    const j = job(SCREEN.ok, 'Duplicate test');
    await publish(j);
    const again = await publish(j);
    assert.equal(again.duplicate, true);
    await until(() => deliveries.some((d) => d.logId === j.logId));
    await sleep(150);
    assert.equal(deliveries.filter((d) => d.logId === j.logId).length, 1);
  });
});

describe('retry handling', () => {
  it('a temporary controller error is retried with backoff and then succeeds', async () => {
    const j = job(SCREEN.flaky);
    await publish(j);
    await until(() => deliveries.some((d) => d.logId === j.logId));
    assert.deepEqual(deliveries.filter((d) => d.logId === j.logId).map((d) => d.state), ['accepted_by_controller']);
    assert.ok(agent.events.some((e) => e.type === 'retry' && e.logId === j.logId));
  });

  it('an unreachable controller fails after the attempt limit', async () => {
    const j = job(SCREEN.offline);
    await publish(j);
    await until(() => deliveries.some((d) => d.logId === j.logId));
    const r = deliveries.find((d) => d.logId === j.logId);
    assert.equal(r.state, 'failed');
    assert.equal(r.code, 'CONTROLLER_UNREACHABLE');
    assert.match(r.detail, /after 3 attempts/);
  });

  it('a controller refusal fails at once (not retried)', async () => {
    const j = job(SCREEN.reject);
    await publish(j);
    await until(() => deliveries.some((d) => d.logId === j.logId));
    assert.equal(deliveries.find((d) => d.logId === j.logId).code, 'CONTROLLER_REJECTED');
    assert.ok(!agent.events.some((e) => e.type === 'retry' && e.logId === j.logId));
  });
});

describe('network disconnection and recovery', () => {
  it('reports are kept while the backend does not answer and sent after reconnecting', async () => {
    ackMode = 'none';
    const j = job(SCREEN.ok, 'Sent during an outage');
    await publish(j);
    await until(() => agent.queue.outboxDepth > 0 && !agent.flushing);
    ackMode = 'ok';
    agent.socket.io.engine.close(); // network drop: the client reconnects by itself
    await until(() => agent.queue.outboxDepth === 0, 8000);
    assert.ok(deliveries.filter((d) => d.logId === j.logId && d.state === 'accepted_by_controller').length >= 1);
  });

  it('a restarted gateway resumes its queued jobs and unsent reports from disk', async () => {
    const dir = tmp();
    const first = makeAgent({ dir });
    // queue a job while the agent is NOT connected to anything
    first.queue.load();
    first.queue.enqueue({ logId: 'f'.repeat(24), attemptId: 'x', screenId: SCREEN.ok, message: { text: 'Survives restart', effect: 'static', speed: 5 }, adapter: 'mock', simulated: true });
    first.queue.addReport({ logId: 'e'.repeat(24), state: 'failed', code: 'CONTROLLER_UNREACHABLE', detail: 'old', simulated: true, adapter: 'mock' });
    const second = makeAgent({ dir });
    await second.start();
    await until(() => deliveries.some((d) => d.logId === 'f'.repeat(24)) && deliveries.some((d) => d.logId === 'e'.repeat(24)), 6000);
    assert.equal(second.queue.depth, 0);
    await until(() => second.queue.outboxDepth === 0);
    await second.stop();
    await until(async () => (await nsp.fetchSockets()).length === 1); // the server notices the disconnect
  });
});

describe('connection test', () => {
  it('answers gateway:test with adapters and per-screen health, marked simulated', async () => {
    const [r] = await nsp.timeout(3000).emitWithAck('gateway:test', { screenIds: [SCREEN.ok, SCREEN.offline, SCREEN.none] });
    assert.equal(r.ok, true);
    assert.match(r.detail, /SIMULATED/);
    const by = Object.fromEntries(r.screens.map((s) => [s.screenId, s]));
    assert.equal(by[SCREEN.ok].reachable, true);
    assert.equal(by[SCREEN.ok].simulated, true);
    assert.equal(by[SCREEN.offline].reachable, false);
    assert.equal(by[SCREEN.none].reachable, null);
  });
});
```

---

## Frontend

### `frontend/package.json`

**Purpose:** UPDATED. Version 0.9.0; LED helper tests.

```json
{
  "name": "smart-campus-led-frontend",
  "version": "0.9.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "test": "node --test src/ai/speech.test.js src/ai/editorModel.test.js src/erp/erpMeta.test.js src/led/ledMeta.test.js"
  },
  "dependencies": {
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

### `frontend/src/auth/permissions.js`

**Purpose:** UPDATED. HARDWARE_MANAGE.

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
});

export const ROLE_OPTIONS = [
  { value: 'super_admin', label: 'Super Admin' },
  { value: 'principal', label: 'Principal' },
  { value: 'staff', label: 'Faculty / Staff' },
  { value: 'led_operator', label: 'LED Operator' },
  { value: 'viewer', label: 'Viewer' },
];

export const roleLabel = (role) => ROLE_OPTIONS.find((r) => r.value === role)?.label || role;
```

### `frontend/src/api/endpoints.js`

**Purpose:** UPDATED. Hardware, gateway status/test and LED jobs API calls.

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

### `frontend/src/led/ledMeta.js`

**Purpose:** NEW. Labels, hints, form conversion, job badges.

```javascript
/**
 * Phase 9 — LED operations labels and pure helpers (unit-tested with `npm test`).
 * Mirrors backend constants (HARDWARE_* in backend/src/config/constants.js).
 */

export const HW_GROUPS = [
  { title: 'Controller identity', fields: ['manufacturer', 'model', 'controllerId', 'firmwareVersion'] },
  { title: 'Network connection', fields: ['networkType', 'ipAddress', 'port'] },
  { title: 'Integration method', fields: ['integrationMethod', 'protocol', 'sdkOrApiName', 'documentationUrl'] },
  { title: 'LED display', fields: ['resolutionWidth', 'resolutionHeight', 'colorMode'] },
  { title: 'Managing app', fields: ['managingApp', 'managingAppVersion'] },
];

export const HW_HINTS = {
  manufacturer: 'From the label on the controller card or the supplier. The phone app’s publisher is only a hint.',
  model: 'Printed on the controller card label (e.g. a code like “HD-…”). Ask the vendor or electrician to read it — do not open the cabinet.',
  controllerId: 'The device ID / serial the app shows when it finds the board.',
  firmwareVersion: 'Shown in the app’s device or hardware information, if available.',
  networkType: 'Does the phone join the board’s own Wi-Fi hotspot, the campus Wi-Fi, or a cable?',
  ipAddress: 'Only from the app or the network administrator. Do not scan the network.',
  port: 'Only if the vendor documentation states one.',
  integrationMethod: 'A phone app working does NOT mean other software may talk to the board. Only a vendor SDK / API document counts.',
  protocol: 'As named in the vendor documentation.',
  sdkOrApiName: 'Name and version of the vendor SDK or API document.',
  documentationUrl: 'Link to the vendor document (or where the PDF is kept).',
  resolutionWidth: 'Screen width in LED pixels, from the app’s screen parameters.',
  resolutionHeight: 'Screen height in LED pixels.',
  colorMode: 'Single colour, dual colour or full colour.',
  managingApp: 'The app currently used to send messages (e.g. LedArt Lite).',
  managingAppVersion: 'App version from its About/Settings page.',
};

export const ENUM_LABELS = {
  networkType: {
    unknown: 'Unknown',
    controller_wifi_hotspot: 'Board’s own Wi-Fi hotspot',
    campus_wifi: 'Campus Wi-Fi',
    lan_cable: 'LAN cable',
    usb_only: 'USB only',
    serial_rs232_rs485: 'Serial (RS232/RS485)',
    cellular_4g: 'Cellular (4G)',
    other: 'Other',
  },
  colorMode: { unknown: 'Unknown', single_color: 'Single colour', dual_color: 'Dual colour', full_color: 'Full colour' },
  integrationMethod: {
    unknown: 'Unknown',
    documented_network_api: 'Documented network API',
    documented_sdk: 'Documented vendor SDK',
    vendor_cloud_api: 'Documented vendor cloud API',
    usb_file_only: 'USB / file copy only',
    mobile_app_only: 'Mobile app only (no documented interface)',
    none_available: 'No interface available',
  },
};

export const STATUS_LABELS = { unknown: 'Unknown', reported: 'Reported', verified: 'Verified' };
export const SOURCE_LABELS = {
  '': '— Source —',
  controller_label: 'Controller label',
  ledart_lite_app: 'LedArt Lite app',
  vendor_documentation: 'Vendor documentation',
  supplier: 'Supplier / installer',
  it_department: 'IT department',
  manual_entry: 'Manual entry',
  other: 'Other',
};

export const READINESS = {
  not_started: { label: 'Not started', cls: 'bg-slate-100 text-slate-600 ring-slate-200' },
  partially_identified: { label: 'Partially identified', cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
  identified_no_documented_method: { label: 'Identified — no documented interface', cls: 'bg-red-50 text-red-700 ring-red-200' },
  ready_for_adapter: { label: 'Ready for adapter development', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
};

export const JOB_STATE = {
  queued: { label: 'Queued', cls: 'bg-slate-100 text-slate-700 ring-slate-200' },
  gateway_received: { label: 'Gateway received', cls: 'bg-sky-50 text-sky-700 ring-sky-200' },
  accepted_by_controller: { label: 'Controller accepted', cls: 'bg-indigo-50 text-indigo-700 ring-indigo-200' },
  display_confirmed: { label: 'Display confirmed', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  failed: { label: 'Failed', cls: 'bg-red-50 text-red-700 ring-red-200' },
  unknown: { label: 'Unknown', cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
};

/** Badge text for a job: always says "simulated" for simulated deliveries. */
export function jobBadge(job) {
  const base = JOB_STATE[job?.state]?.label || job?.state || '';
  return job?.isSimulated ? `${base} (simulated)` : base;
}

/** Profile from the API → editable form rows. */
export function profileToForm(profile) {
  const fields = {};
  for (const g of HW_GROUPS) for (const f of g.fields) {
    const x = profile?.fields?.[f] || {};
    fields[f] = { value: x.value || '', status: x.value ? x.status || 'reported' : 'unknown', source: x.source || '', note: x.note || '' };
  }
  return { fields, checklist: { controllerLabelRecorded: false, appScreensRecorded: false, vendorContacted: false, documentationReceived: false, networkAdminConsulted: false, ...(profile?.checklist || {}) }, notes: profile?.notes || '' };
}

/** Form → API body, with client-side checks (the server re-checks). Returns { body, errors }. */
export function formToBody(form) {
  const errors = {};
  const fields = {};
  for (const [f, x] of Object.entries(form.fields)) {
    const value = String(x.value ?? '').trim();
    const status = value ? x.status : 'unknown';
    if (value && status === 'unknown') errors[f] = 'Choose Reported or Verified, or clear the value';
    if (status === 'verified' && !x.source) errors[f] = 'Say where the verified value comes from';
    if (f === 'ipAddress' && value && !/^(\d{1,3}\.){3}\d{1,3}$|^[0-9a-f:]+$/i.test(value)) errors[f] = 'Not an IP address';
    if (f === 'port' && value && !(/^\d+$/.test(value) && +value >= 1 && +value <= 65535)) errors[f] = 'Port 1–65535';
    if ((f === 'resolutionWidth' || f === 'resolutionHeight') && value && !(/^\d+$/.test(value) && +value >= 8 && +value <= 16384)) errors[f] = '8–16384 pixels';
    if (f === 'documentationUrl' && value && !/^https?:\/\/\S+$/i.test(value)) errors[f] = 'Use an http(s) link';
    fields[f] = { value, status, source: value ? x.source : '', note: String(x.note || '').trim() };
  }
  return { body: { fields, checklist: form.checklist, notes: form.notes }, errors };
}

/** A unique id for one "send" click, so double clicks never create two jobs. */
export function newRequestId(random = () => Math.random()) {
  return `ui-${Date.now().toString(36)}-${Math.floor(random() * 1e9).toString(36)}`.slice(0, 64).padEnd(8, '0');
}

export function lastCommunication(gw) {
  const times = [gw?.lastHeartbeatAt, gw?.agent?.reportedAt, gw?.lastTest?.at].filter(Boolean).map((t) => new Date(t).getTime());
  return times.length ? new Date(Math.max(...times)).toISOString() : null;
}
```

### `frontend/src/led/ledMeta.test.js`

**Purpose:** NEW. 5 tests.

```javascript
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { HW_GROUPS, formToBody, jobBadge, lastCommunication, newRequestId, profileToForm } from './ledMeta.js';

// Phase 9 — LED operator helpers (no browser needed).
describe('job status labels', () => {
  it('simulated deliveries always say so', () => {
    assert.equal(jobBadge({ state: 'accepted_by_controller', isSimulated: true }), 'Controller accepted (simulated)');
    assert.equal(jobBadge({ state: 'display_confirmed', isSimulated: false }), 'Display confirmed');
  });
});

describe('hardware discovery form', () => {
  it('round-trips the profile; empty values are unknown', () => {
    const form = profileToForm({ fields: { model: { value: 'HD-W62', status: 'verified', source: 'controller_label' } }, checklist: { vendorContacted: true } });
    assert.equal(form.fields.model.status, 'verified');
    assert.equal(form.fields.ipAddress.status, 'unknown');
    assert.equal(form.checklist.vendorContacted, true);
    assert.equal(Object.keys(form.fields).length, HW_GROUPS.flatMap((g) => g.fields).length);
    const { body, errors } = formToBody(form);
    assert.deepEqual(errors, {});
    assert.deepEqual(body.fields.model, { value: 'HD-W62', status: 'verified', source: 'controller_label', note: '' });
    assert.equal(body.fields.port.status, 'unknown');
  });

  it('checks values and requires a source for verified facts', () => {
    const form = profileToForm({});
    form.fields.ipAddress = { value: 'printer', status: 'reported', source: '', note: '' };
    form.fields.port = { value: '99999', status: 'reported', source: '', note: '' };
    form.fields.manufacturer = { value: 'Huidu', status: 'verified', source: '', note: '' };
    form.fields.documentationUrl = { value: 'javascript:alert(1)', status: 'reported', source: 'supplier', note: '' };
    form.fields.model = { value: 'X', status: 'unknown', source: '', note: '' };
    const { errors } = formToBody(form);
    assert.deepEqual(Object.keys(errors).sort(), ['documentationUrl', 'ipAddress', 'manufacturer', 'model', 'port']);
  });
});

describe('misc', () => {
  it('request ids are valid for the API', () => {
    assert.match(newRequestId(), /^[A-Za-z0-9_-]{8,64}$/);
    assert.notEqual(newRequestId(() => 0.1), newRequestId(() => 0.2));
  });

  it('last communication is the newest of heartbeat, agent report and test', () => {
    assert.equal(lastCommunication({ lastHeartbeatAt: '2026-12-18T10:00:00Z', agent: { reportedAt: '2026-12-18T10:05:00Z' } }), '2026-12-18T10:05:00.000Z');
    assert.equal(lastCommunication({}), null);
  });
});
```

### `frontend/src/pages/led/LedOperationsPage.jsx`

**Purpose:** NEW. LED Operator dashboard.

```jsx
import { Activity, AlertTriangle, CheckCircle2, Clock, Cpu, FlaskConical, Plug, RefreshCw, RotateCcw, Send, Server, Settings2, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { announcementsApi, gatewaysApi, ledApi } from '../../api/endpoints.js';
import { PERM } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';
import LedPreview from '../../components/announcements/LedPreview.jsx';
import { Card, StatCard } from '../../components/ui/Card.jsx';
import { Button, Notice, SelectInput } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { useApi } from '../../hooks/useApi.js';
import { JOB_STATE, READINESS, jobBadge, lastCommunication, newRequestId } from '../../led/ledMeta.js';
import { formatDateTime, timeAgo } from '../../utils/format.js';

/**
 * LED OPERATIONS — /led   (LED Operator, Super Admin; Principal read-only)
 * Screens and their controller information, gateway connection status, connection tests,
 * message preview and sending, pending jobs, delivery history, failed jobs with retry.
 * Simulated and real hardware results are always shown differently.
 */
const pill = 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset';

function JobBadge({ job }) {
  const m = JOB_STATE[job.state] || JOB_STATE.unknown;
  return (
    <span className={`${pill} ${m.cls}`}>
      {job.isSimulated && <FlaskConical className="h-3 w-3" aria-hidden />}
      {jobBadge(job)}
    </span>
  );
}

function SimTag({ simulated }) {
  return simulated ? (
    <span className={`${pill} bg-violet-50 text-violet-700 ring-violet-200`}>
      <FlaskConical className="h-3 w-3" aria-hidden /> SIMULATED
    </span>
  ) : (
    <span className={`${pill} bg-emerald-50 text-emerald-700 ring-emerald-200`}>
      <Cpu className="h-3 w-3" aria-hidden /> Real adapter
    </span>
  );
}

function GatewayCard({ g, canTest, canManageGateways, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const simulatedOnly = g.isSimulated || g.agent?.simulatedOnly || !g.agent;
  const test = async () => {
    setBusy(true);
    setResult(null);
    try {
      const { data } = await gatewaysApi.test(g._id);
      setResult(data);
      onChanged();
    } catch (e) {
      setResult({ ok: false, detail: e.message });
    } finally {
      setBusy(false);
    }
  };
  const last = lastCommunication(g);
  return (
    <li className="rounded-xl p-4 ring-1 ring-slate-200">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
            <Server className="h-4 w-4 text-slate-500" aria-hidden /> {g.name} <SimTag simulated={simulatedOnly} />
          </p>
          <p className="mt-0.5 text-xs text-slate-500">{g.isSimulated ? 'Built-in browser simulator' : `${g.location || 'Location not set'} · agent ${g.agent?.agentVersion || '—'}`}</p>
        </div>
        <span className={`${pill} ${g.connected ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-red-50 text-red-700 ring-red-200'}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${g.connected ? 'bg-emerald-500' : 'bg-red-500'}`} aria-hidden />
          {g.connected ? 'Connected' : g.isActive ? 'Offline' : 'Disabled'}
        </span>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
        <div><dt className="text-slate-400">Last communication</dt><dd className="font-medium text-slate-700">{g.isSimulated ? 'In-process (always on)' : last ? timeAgo(last) : 'Never'}</dd></div>
        <div><dt className="text-slate-400">Adapters</dt><dd className="font-medium text-slate-700">{g.isSimulated ? 'Browser simulator' : g.agent?.adapters?.map((a) => a.id).join(', ') || '—'}</dd></div>
        <div><dt className="text-slate-400">Queue / unsent reports</dt><dd className="font-medium text-slate-700">{g.agent ? `${g.agent.queueDepth} / ${g.agent.outboxDepth}` : '—'}</dd></div>
        <div><dt className="text-slate-400">Last test</dt><dd className={`font-medium ${g.lastTest?.ok ? 'text-emerald-700' : g.lastTest ? 'text-red-700' : 'text-slate-700'}`}>{g.lastTest ? `${g.lastTest.ok ? 'OK' : g.lastTest.code} · ${timeAgo(g.lastTest.at)}` : 'Never'}</dd></div>
      </dl>
      {g.agent?.lastError && <p className="mt-2 text-xs text-red-700">Agent reports: {g.agent.lastError}</p>}
      {result && (
        <div className={`mt-2 rounded-lg px-3 py-2 text-xs ${result.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`} role={result.ok ? 'status' : 'alert'}>
          <p className="font-medium">{result.ok ? 'Gateway answered' : 'Test failed'}{result.latencyMs != null ? ` in ${result.latencyMs} ms` : ''}: {result.detail}</p>
          {result.screens?.length > 0 && (
            <ul className="mt-1 space-y-0.5">
              {result.screens.map((x) => (
                <li key={x.screenId}>
                  Screen …{x.screenId.slice(-6)}: {x.reachable === true ? 'reachable' : x.reachable === false ? 'NOT reachable' : 'unknown'}{x.simulated ? ' (simulated)' : ''} — {x.detail}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {canTest && (
          <Button type="button" variant="secondary" className="!px-3 !py-1.5 text-xs" loading={busy} onClick={test} disabled={!g.isActive}>
            <Plug className="h-3.5 w-3.5" aria-hidden /> Test connection
          </Button>
        )}
        {canManageGateways && !g.isSimulated && (
          <Link to="/screens/monitoring" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
            <Settings2 className="h-3.5 w-3.5" aria-hidden /> Keys &amp; settings
          </Link>
        )}
      </div>
    </li>
  );
}

function JobDetail({ id, canRetry, onChanged }) {
  const toast = useToast();
  const { data: job, error, loading, reload } = useApi((opts) => ledApi.job(id, opts), [id]);
  const [busy, setBusy] = useState(false);
  if (loading) return <LoadingState label="Loading job…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const retry = async () => {
    setBusy(true);
    try {
      const { data } = await ledApi.retry(job._id);
      toast.success(`Retried: ${jobBadge(data)}`);
      onChanged(data._id);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <JobBadge job={job} />
        <span className="font-semibold text-slate-900">{job.announcement?.title}</span>
        <span className="text-slate-500">→ {job.screen?.name}</span>
      </div>
      {job.isSimulated && <p className="rounded-lg bg-violet-50 px-3 py-2 text-xs text-violet-800">Simulated delivery: no physical LED board was addressed.</p>}
      {job.state === 'display_confirmed' && !job.isSimulated && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">The controller confirmed the content is displayed.</p>}
      {job.errorCode && (
        <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">
          <p className="font-semibold">{job.errorCode}</p>
          <p>{job.errorMessage}</p>
        </div>
      )}
      <ol className="relative space-y-2 border-l border-slate-200 pl-4">
        {job.history.map((h, i) => (
          <li key={`${h.at}${i}`} className="text-xs">
            <span className="absolute -left-1.5 mt-1 h-3 w-3 rounded-full border-2 border-white bg-navy-600" aria-hidden />
            <span className="font-medium text-slate-800">{h.label}</span> <span className="text-slate-400">{formatDateTime(h.at)}</span>
            {h.detail && <p className="text-slate-600">{h.detail}</p>}
          </li>
        ))}
      </ol>
      <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <div><dt className="text-slate-400">Gateway</dt><dd>{job.gateway?.name || '—'}</dd></div>
        <div><dt className="text-slate-400">Adapter</dt><dd>{job.adapter || '—'}</dd></div>
        <div><dt className="text-slate-400">Trigger</dt><dd>{job.trigger}</dd></div>
        <div><dt className="text-slate-400">Retries left</dt><dd>{job.retriesLeft}</dd></div>
      </dl>
      {job.attempts?.length > 1 && (
        <p className="text-xs text-slate-500">Earlier attempts for this screen: {job.attempts.slice(0, 6).map((a) => `${JOB_STATE[a.state]?.label || a.state}${a.isSimulated ? ' (sim)' : ''}`).join(' · ')}</p>
      )}
      {canRetry && ['failed', 'unknown'].includes(job.state) && (
        <Button type="button" onClick={retry} loading={busy} disabled={!job.retryable}>
          <RotateCcw className="h-4 w-4" aria-hidden /> {job.retryable ? 'Retry delivery' : 'Retry limit reached'}
        </Button>
      )}
    </div>
  );
}

const TABS = [
  { id: 'pending', label: 'Pending', params: { pending: 'true' } },
  { id: 'history', label: 'Delivery history', params: {} },
  { id: 'failed', label: 'Failed', params: { state: 'failed,unknown' } },
];

export default function LedOperationsPage() {
  const { can } = useAuth();
  const toast = useToast();
  const canPublish = can(PERM.ANN_PUBLISH);
  const canTest = can(PERM.HARDWARE_MANAGE) || can(PERM.SCREENS_MANAGE);
  const canHardware = can(PERM.HARDWARE_MANAGE);
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'pending';
  const selectedJob = params.get('job');
  const summary = useApi((opts) => ledApi.summary(opts), [], { pollMs: 15000 });
  const jobs = useApi((opts) => ledApi.jobs({ ...TABS.find((t) => t.id === tab)?.params, limit: 20 }, opts), [tab], { pollMs: 10000 });
  const anns = useApi((opts) => (canPublish ? announcementsApi.list({ status: 'approved,scheduled,published', limit: 50, sort: 'newest' }, opts) : Promise.resolve({ data: [] })), [canPublish]);
  const [preview, setPreview] = useState({ announcementId: '', screenId: '' });
  const [sending, setSending] = useState(false);
  const [sendMsg, setSendMsg] = useState(null);

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };

  const s = summary.data;
  const ann = (anns.data || []).find((a) => a._id === preview.announcementId);
  const approvedScreens = useMemo(() => (ann?.targetScreens || []).map((t) => (typeof t === 'object' ? t : { _id: t })), [ann]);
  const screen = s?.screens.find((x) => x._id === preview.screenId);
  const previewItem = ann ? { title: ann.title, contentType: ann.contentType, content: ann.content, displaySettings: ann.displaySettings, media: ann.media } : null;

  const send = async () => {
    setSending(true);
    setSendMsg(null);
    try {
      const { data } = await ledApi.create(preview.announcementId, [preview.screenId], newRequestId());
      const j = data.jobs[0];
      setSendMsg({ ok: true, text: `Job created: ${j ? jobBadge(j) : 'queued'}${j?.isSimulated ? '. This is a simulated delivery.' : ''}` });
      toast.success('LED job created');
      jobs.reload();
      summary.reload();
      if (j) setParam('job', j._id);
    } catch (e) {
      setSendMsg({ ok: false, text: e.message });
    } finally {
      setSending(false);
    }
  };

  const real = s?.last24h?.real || {};
  const sim = s?.last24h?.simulated || {};

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900 sm:text-2xl"><Activity className="h-6 w-6 text-navy-700" aria-hidden /> LED operations</h1>
        <p className="text-sm text-slate-500">Approved announcements → gateway → controller. Every status shows what was actually confirmed, and simulated results are always marked.</p>
      </div>

      {summary.loading && <LoadingState label="Loading LED status…" />}
      {summary.error && <ErrorState error={summary.error} onRetry={summary.reload} />}
      {s && (
        <>
          {s.simulatorMode ? (
            <div role="status" className="flex items-start gap-3 rounded-xl bg-violet-50 px-4 py-3 text-sm text-violet-900 ring-1 ring-violet-200">
              <FlaskConical className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
              <div>
                <p className="font-semibold">Simulator mode — no physical LED board is connected</p>
                <p className="text-xs">Deliveries go to the browser simulator or a gateway's MOCK adapter. The college board's controller model and a documented interface are still needed (see each screen's hardware information).</p>
              </div>
            </div>
          ) : (
            <div role="status" className="flex items-start gap-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 ring-1 ring-emerald-200">
              <Cpu className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
              <p>A gateway with a real controller adapter is connected. Results from it are real; simulated screens are still marked.</p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Pending jobs" value={s.pendingJobs} icon={Clock} tone={s.pendingJobs ? 'amber' : 'slate'} hint="Queued, at gateway or accepted" />
            <StatCard label="Accepted (24 h)" value={(real.accepted_by_controller || 0) + (real.display_confirmed || 0)} icon={CheckCircle2} tone="green" hint={`Real hardware · ${sim.accepted_by_controller || 0} simulated`} />
            <StatCard label="Display confirmed (24 h)" value={real.display_confirmed || 0} icon={Cpu} tone="navy" hint="Real controller confirmations only" />
            <StatCard label="Failed / unknown (24 h)" value={(real.failed || 0) + (real.unknown || 0) + (sim.failed || 0) + (sim.unknown || 0)} icon={XCircle} tone={(real.failed || sim.failed) ? 'red' : 'slate'} hint={`${(sim.failed || 0) + (sim.unknown || 0)} simulated`} />
          </div>

          <div className="grid gap-4 lg:grid-cols-5">
            <Card title="Gateways" className="lg:col-span-2">
              {s.gateways.length === 0 ? (
                <p className="text-sm text-slate-500">No gateways registered.</p>
              ) : (
                <ul className="space-y-3">{s.gateways.map((g) => <GatewayCard key={g._id} g={g} canTest={canTest} canManageGateways={can(PERM.SCREENS_MANAGE)} onChanged={summary.reload} />)}</ul>
              )}
            </Card>

            <Card title="LED screens and controllers" className="lg:col-span-3">
              <ul className="divide-y divide-slate-100">
                {s.screens.map((x) => {
                  const r = READINESS[x.hardware.readiness] || READINESS.not_started;
                  const hwSim = x.integrationMode === 'simulated' || x.gateway?.isSimulated;
                  return (
                    <li key={x._id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                          {x.name} <span className="text-xs font-normal text-slate-400">{x.code}</span>
                          {hwSim ? <span className={`${pill} bg-violet-50 text-violet-700 ring-violet-200`}>Browser simulator</span> : <span className={`${pill} bg-slate-50 text-slate-700 ring-slate-200`}>Hardware via {x.gateway?.name || 'no gateway'}</span>}
                          {x.isDemo && <span className={`${pill} bg-slate-100 text-slate-500 ring-slate-200`}>Demo</span>}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Controller: {x.controller?.brand && x.controller.brand !== 'unknown' ? `${x.controller.brand} ${x.controller.model || ''}` : 'unknown'} · {x.dimensions?.widthPx}×{x.dimensions?.heightPx}px · last update {x.lastContentUpdateAt ? timeAgo(x.lastContentUpdateAt) : 'never'}
                        </p>
                      </div>
                      {!hwSim && <span className={`${pill} ${r.cls}`}>{r.label} · {x.hardware.knownCount}/{x.hardware.total}</span>}
                      <Link to={`/screens/${x._id}/hardware`} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-navy-700 ring-1 ring-navy-200 hover:bg-navy-50">
                        <Cpu className="h-3.5 w-3.5" aria-hidden /> {canHardware ? 'Hardware discovery' : 'Hardware info'}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Card>
          </div>

          {canPublish && (
            <Card title="Message preview and sending">
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="space-y-3">
                  <label className="block text-sm font-medium text-slate-700" htmlFor="pv-ann">Approved announcement</label>
                  <SelectInput id="pv-ann" value={preview.announcementId} onChange={(e) => setPreview({ announcementId: e.target.value, screenId: '' })}>
                    <option value="">— Choose —</option>
                    {(anns.data || []).map((a) => <option key={a._id} value={a._id}>{a.title} ({a.status})</option>)}
                  </SelectInput>
                  <label className="block text-sm font-medium text-slate-700" htmlFor="pv-screen">Screen (approved for this announcement)</label>
                  <SelectInput id="pv-screen" value={preview.screenId} onChange={(e) => setPreview((p) => ({ ...p, screenId: e.target.value }))} disabled={!ann}>
                    <option value="">— Choose —</option>
                    {approvedScreens.map((t) => {
                      const info = s.screens.find((x) => x._id === t._id);
                      return <option key={t._id} value={t._id}>{info?.name || t.name || t._id}{info && (info.integrationMode === 'simulated' || info.gateway?.isSimulated) ? ' — simulator' : ''}</option>;
                    })}
                  </SelectInput>
                  {sendMsg && <Notice type={sendMsg.ok ? 'success' : 'error'}>{sendMsg.text}</Notice>}
                  <Button type="button" onClick={send} loading={sending} disabled={!preview.announcementId || !preview.screenId}>
                    <Send className="h-4 w-4" aria-hidden /> Send to screen
                  </Button>
                  <p className="text-[11px] text-slate-500">Only announcements approved by the Principal appear here. A second job for the same screen is refused while one is still in progress.</p>
                </div>
                <div>
                  {previewItem ? (
                    <>
                      <LedPreview item={previewItem} screens={screen ? [{ ...screen, name: screen.name }] : []} />
                      <p className="mt-2 text-[11px] text-slate-500">Browser preview. The physical board may render fonts, colours and Telugu text differently.</p>
                    </>
                  ) : (
                    <EmptyState title="Nothing to preview" description="Choose an approved announcement to see how it looks on the LED panel." />
                  )}
                </div>
              </div>
            </Card>
          )}

          <Card
            title="LED jobs"
            action={
              <Button type="button" variant="secondary" className="!px-2.5 !py-1.5 text-xs" onClick={() => { jobs.reload(); summary.reload(); }}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Refresh
              </Button>
            }
          >
            <div className="mb-3 inline-flex rounded-lg bg-slate-100 p-1" role="tablist" aria-label="Job lists">
              {TABS.map((t) => (
                <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setParam('tab', t.id)} className={`rounded-md px-3 py-1.5 text-xs font-medium sm:text-sm ${tab === t.id ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600'}`}>
                  {t.label}
                </button>
              ))}
            </div>
            <div className="grid gap-4 lg:grid-cols-5">
              <div className="lg:col-span-3">
                {jobs.loading && <LoadingState label="Loading jobs…" />}
                {jobs.error && <ErrorState error={jobs.error} onRetry={jobs.reload} />}
                {jobs.data && jobs.data.length === 0 && <p className="text-sm text-slate-500">No jobs in this list.</p>}
                {jobs.data && jobs.data.length > 0 && (
                  <ul className="divide-y divide-slate-100">
                    {jobs.data.map((j) => (
                      <li key={j._id}>
                        <button type="button" onClick={() => setParam('job', j._id)} className={`flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-2 py-2.5 text-left text-sm hover:bg-slate-50 ${selectedJob === j._id ? 'bg-navy-50' : ''}`}>
                          <JobBadge job={j} />
                          <span className="min-w-0 flex-1 truncate font-medium text-slate-800">{j.announcement?.title}</span>
                          <span className="text-xs text-slate-500">{j.screen?.name} · {timeAgo(j.updatedAt)}</span>
                          {j.errorCode && <span className="w-full text-xs text-red-700">{j.errorCode}: {j.errorMessage}</span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="lg:col-span-2">
                {selectedJob ? (
                  <div className="rounded-xl p-4 ring-1 ring-slate-200">
                    <JobDetail id={selectedJob} canRetry={canPublish} onChanged={(newId) => { setParam('job', newId); jobs.reload(); summary.reload(); }} />
                  </div>
                ) : (
                  <p className="flex items-center gap-2 rounded-xl px-4 py-6 text-sm text-slate-500 ring-1 ring-dashed ring-slate-200"><AlertTriangle className="h-4 w-4" aria-hidden /> Select a job to see its full delivery evidence.</p>
                )}
              </div>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
```

### `frontend/src/pages/screens/ScreenHardwarePage.jsx`

**Purpose:** NEW. Hardware discovery form and safe collection guide.

```jsx
import { AlertTriangle, ArrowLeft, CheckCircle2, ClipboardList, Cpu, Save, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { screensApi } from '../../api/endpoints.js';
import { PERM } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';
import { Card } from '../../components/ui/Card.jsx';
import { Button, Notice, inputCls } from '../../components/ui/Form.jsx';
import { ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { useApi } from '../../hooks/useApi.js';
import { ENUM_LABELS, HW_GROUPS, HW_HINTS, READINESS, SOURCE_LABELS, STATUS_LABELS, formToBody, profileToForm } from '../../led/ledMeta.js';
import { formatDateTime } from '../../utils/format.js';

/**
 * HARDWARE DISCOVERY — /screens/:id/hardware
 * Records what is known about the physical controller, one fact at a time, with how sure we are
 * and where it came from. Nothing here contacts the controller or scans the network.
 */
const field = `${inputCls} border-slate-200 focus:border-navy-500 focus:ring-navy-100 !py-2 text-sm`;

const STEPS = [
  {
    title: 'In the LedArt Lite app (on the phone that already works with the board)',
    items: [
      'Connect to the board as you normally do. Note whether the phone joins the board’s own Wi-Fi (its network name is often printed on the controller or in the app) or the campus Wi-Fi.',
      'Open the device / screen information pages and write down — or screenshot — the controller model, device ID, firmware version and the screen parameters (width × height in pixels, single/dual colour).',
      'Note the app version (About / Settings). The App Store lists LedArt-Lite’s publisher as Shenzhen Huidu Technology, so the controller is probably a Huidu card — but confirm it from the label, not the app.',
      'Do not change screen parameters or passwords while collecting information.',
    ],
  },
  {
    title: 'From the controller label — safely',
    items: [
      'Ask the electrician, installer or supplier to read or photograph the label on the controller card. Most cards have the model printed on them.',
      'Do NOT open an energised cabinet, touch terminals or unplug cables yourself. If the label is not visible from outside, leave it to qualified staff with the power isolated.',
      'The supplier’s invoice or installation sheet often names the controller model too.',
    ],
  },
  {
    title: 'From the manufacturer or supplier',
    items: [
      'Ask: “Does this controller have a documented SDK or network API that other software may use to send text? Please send the document and its licence terms.”',
      'A phone app working does NOT mean other software may talk to the board. Only a written SDK/API document counts as a documented interface.',
      'Ask whether the controller can report what it is displaying (display confirmation) — most cannot.',
    ],
  },
  {
    title: 'From the network administrator',
    items: [
      'With their authorisation, ask whether the controller has a fixed IP address on the campus network, or only its own hotspot.',
      'Never scan the network or try passwords to find the board.',
    ],
  },
];

export default function ScreenHardwarePage() {
  const { id } = useParams();
  const { can } = useAuth();
  const toast = useToast();
  const canEdit = can(PERM.HARDWARE_MANAGE);
  const { data, error, loading, reload } = useApi((opts) => screensApi.hardware(id, opts), [id]);
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data && !form) setForm(profileToForm(data.profile));
  }, [data, form]);

  if (loading || (!form && !error)) return <LoadingState label="Loading hardware information…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const { screen, readiness, labels, options } = data;
  const r = READINESS[readiness.readiness] || READINESS.not_started;
  const setField = (f, patch) => {
    setForm((cur) => ({ ...cur, fields: { ...cur.fields, [f]: { ...cur.fields[f], ...patch } } }));
    setErrors((e) => ({ ...e, [f]: undefined }));
  };

  const save = async () => {
    setMsg('');
    const { body, errors: v } = formToBody(form);
    setErrors(v);
    if (Object.keys(v).length) {
      setMsg('Please correct the highlighted fields.');
      return;
    }
    setSaving(true);
    try {
      const res = await screensApi.updateHardware(id, body);
      setForm(profileToForm(res.data.profile));
      toast.success('Hardware information saved');
      reload();
    } catch (e) {
      const m = {};
      for (const d of e.details || []) if (d?.field) m[d.field.replace(/^fields\./, '')] = d.message;
      setErrors(m);
      setMsg(e.message);
    } finally {
      setSaving(false);
    }
  };

  const enumOptions = (f) => (options[f] ? options[f] : null);

  return (
    <div className="space-y-4 pb-24 md:pb-0">
      <Link to="/led" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline"><ArrowLeft className="h-4 w-4" aria-hidden /> LED operations</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900 sm:text-2xl"><Cpu className="h-6 w-6 text-navy-700" aria-hidden /> Hardware discovery: {screen.name}</h1>
          <p className="text-sm text-slate-500">
            {screen.code} · {screen.integrationMode === 'simulated' ? 'browser simulator screen' : `hardware screen via ${screen.gateway?.name || 'no gateway'}`} · configured {screen.dimensions?.widthPx}×{screen.dimensions?.heightPx}px
          </p>
        </div>
        <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ring-1 ${r.cls}`}>{r.label}</span>
      </div>

      <div className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200" role="note">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
        <p>Collect information without risk: from the app, labels visible from outside, documents and authorised staff. Never open an energised controller cabinet, touch electrical terminals, scan the network or try passwords. Controller passwords are never entered here — they stay on the gateway computer.</p>
      </div>
      <Notice type="error" onClose={msg ? () => setMsg('') : undefined}>{msg}</Notice>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {HW_GROUPS.map((g) => (
            <Card key={g.title} title={g.title}>
              <div className="space-y-4">
                {g.fields.map((f) => {
                  const x = form.fields[f];
                  const opts = enumOptions(f);
                  const err = errors[f];
                  return (
                    <div key={f} className={`rounded-lg p-3 ring-1 ${err ? 'ring-red-300' : x.status === 'verified' ? 'ring-emerald-200' : x.value ? 'ring-amber-200' : 'ring-slate-200'}`}>
                      <label htmlFor={`hw-${f}`} className="text-sm font-medium text-slate-800">{labels[f]}</label>
                      <p className="mb-2 text-xs text-slate-500">{HW_HINTS[f]}</p>
                      <div className="grid gap-2 sm:grid-cols-4">
                        <div className="sm:col-span-2">
                          {opts ? (
                            <select id={`hw-${f}`} className={field} value={x.value || 'unknown'} disabled={!canEdit} onChange={(e) => setField(f, { value: e.target.value === 'unknown' ? '' : e.target.value, status: e.target.value === 'unknown' ? 'unknown' : x.status === 'unknown' ? 'reported' : x.status })}>
                              {opts.map((o) => <option key={o} value={o}>{ENUM_LABELS[f]?.[o] || o}</option>)}
                            </select>
                          ) : (
                            <input id={`hw-${f}`} className={field} value={x.value} disabled={!canEdit} maxLength={300} placeholder="Unknown" onChange={(e) => setField(f, { value: e.target.value, status: e.target.value && x.status === 'unknown' ? 'reported' : e.target.value ? x.status : 'unknown' })} />
                          )}
                        </div>
                        <select aria-label={`${labels[f]} confidence`} className={field} value={x.status} disabled={!canEdit || !x.value} onChange={(e) => setField(f, { status: e.target.value })}>
                          {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                        <select aria-label={`${labels[f]} source`} className={field} value={x.source} disabled={!canEdit || !x.value} onChange={(e) => setField(f, { source: e.target.value })}>
                          {Object.entries(SOURCE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                        <input aria-label={`${labels[f]} note`} className={`${field} sm:col-span-4`} value={x.note} disabled={!canEdit} maxLength={300} placeholder="Note (optional)" onChange={(e) => setField(f, { note: e.target.value })} />
                      </div>
                      {err && <p className="mt-1 text-xs font-medium text-red-600" role="alert">{err}</p>}
                    </div>
                  );
                })}
              </div>
            </Card>
          ))}
          <Card title="Notes">
            <textarea className={`${field} min-h-24`} value={form.notes} disabled={!canEdit} maxLength={2000} onChange={(e) => setForm((c) => ({ ...c, notes: e.target.value }))} placeholder="Where the board is, who maintains it, what the supplier said…" />
          </Card>
        </div>

        <div className="space-y-4">
          <div className="lg:sticky lg:top-4 lg:space-y-4">
            <Card title="Readiness for a real adapter">
              <p className="text-sm text-slate-700">{readiness.knownCount} of {readiness.total} facts recorded.</p>
              {readiness.adapterAllowed ? (
                <p className="mt-2 flex items-start gap-1.5 text-sm text-emerald-700"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> Enough verified, documented information to develop a controller adapter.</p>
              ) : (
                <p className="mt-2 text-sm text-slate-600">Physical delivery stays in simulator mode until the controller is identified and a documented interface is confirmed.</p>
              )}
              {readiness.missing.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Still missing</p>
                  <ul className="mt-1 list-disc pl-5 text-sm text-slate-700">{readiness.missing.map((m) => <li key={m}>{m}</li>)}</ul>
                </div>
              )}
              {readiness.unverified.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Reported but not verified</p>
                  <ul className="mt-1 list-disc pl-5 text-sm text-slate-700">{readiness.unverified.map((m) => <li key={m}>{m}</li>)}</ul>
                </div>
              )}
              {readiness.warnings.map((w) => <p key={w} className="mt-3 flex items-start gap-1.5 text-xs text-amber-800"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {w}</p>)}
            </Card>

            <Card title="Checklist">
              {[
                ['appScreensRecorded', 'LedArt Lite device/screen pages recorded'],
                ['controllerLabelRecorded', 'Controller label recorded (by qualified staff)'],
                ['vendorContacted', 'Manufacturer / supplier contacted'],
                ['documentationReceived', 'SDK / API document received'],
                ['networkAdminConsulted', 'Network administrator consulted'],
              ].map(([k, label]) => (
                <label key={k} className="flex items-center gap-2 py-1 text-sm text-slate-700">
                  <input type="checkbox" checked={Boolean(form.checklist[k])} disabled={!canEdit} onChange={(e) => setForm((c) => ({ ...c, checklist: { ...c.checklist, [k]: e.target.checked } }))} className="rounded border-slate-300" />
                  {label}
                </label>
              ))}
            </Card>

            {canEdit && (
              <Button type="button" onClick={save} loading={saving} className="w-full">
                <Save className="h-4 w-4" aria-hidden /> Save hardware information
              </Button>
            )}
            {data.profile.updatedAt && <p className="text-center text-xs text-slate-400">Last updated {formatDateTime(data.profile.updatedAt)}{data.profile.updatedBy?.name ? ` by ${data.profile.updatedBy.name}` : ''}</p>}

            <Card title="How to collect this information">
              <ol className="space-y-3">
                {STEPS.map((s, i) => (
                  <li key={s.title}>
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-800"><ClipboardList className="h-4 w-4 text-navy-600" aria-hidden /> {i + 1}. {s.title}</p>
                    <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-slate-600">{s.items.map((t) => <li key={t}>{t}</li>)}</ul>
                  </li>
                ))}
              </ol>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
```

### `frontend/src/App.jsx`

**Purpose:** UPDATED. Routes /led and /screens/:id/hardware.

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

/** Viewers have no dashboard; send them to announcements instead. */
function Home() {
  const { can } = useAuth();
  return can(PERM.DASHBOARD_READ) ? <DashboardPage /> : <Navigate to="/announcements" replace />;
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

### `frontend/src/components/layout/AppLayout.jsx`

**Purpose:** UPDATED. LED Operations navigation item.

```jsx
import { Activity, Bell, Cpu, CalendarClock, ClipboardCheck, LayoutDashboard, LogOut, Megaphone, Monitor, MonitorPlay, Palette, Send, Siren, Sparkles, UserCircle2, Users, Workflow } from 'lucide-react';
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

## Verification and documentation

### `verify-phase9.ps1`

**Purpose:** NEW. PowerShell verification (optional npm test in all three packages + live checks).

```powershell
# Phase 9 check: LED gateway framework against the RUNNING backend (real MongoDB), SIMULATED screens only.
# Also re-runs the automated suites (backend, gateway agent, frontend) with -RunUnitTests.
# Prerequisites: MongoDB running; in backend/: `npm install`, `npm run seed`, `npm run seed:demo-users`;
# backend running (`npm run dev`); in gateway-agent/: `npm install` (for -RunUnitTests).
# Run from the project root:
#   powershell -ExecutionPolicy Bypass -File .\verify-phase9.ps1
#   powershell -ExecutionPolicy Bypass -File .\verify-phase9.ps1 -RunUnitTests
# Creates one approved [verify-phase9] announcement and sends it to ONE SIMULATED screen.
# No physical LED controller is contacted.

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

Write-Host "`nPhase 9 verification (simulated LED gateway; physical board NOT connected)" -ForegroundColor Cyan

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
    node scripts/verify-phase9-live.js
    $liveExit = $LASTEXITCODE
} finally {
    Pop-Location
    Remove-Item Env:SEED_DEMO_PASSWORD -ErrorAction SilentlyContinue
}

Write-Host "`nC. Manual checks (docs\PHASE9.md section 8)" -ForegroundColor Cyan
Write-Host "  1. Sign in as approver.admin@college.local -> Monitoring -> Register gateway; copy id and key."
Write-Host "  2. cd gateway-agent; copy .env.example .env; copy controllers.example.json controllers.json; fill them in."
Write-Host "  3. npm run check; npm start  -> LED Operations shows the gateway Connected / SIMULATED."
Write-Host "  4. Send an approved announcement; open http://127.0.0.1:8787 on the gateway PC for the simulator."
Write-Host "  5. Hardware discovery: fill in what LedArt Lite and the controller label show (docs\PHASE9_HARDWARE_INFO_NEEDED.md)."

if ($liveExit -ne 0 -or $unitExit -ne 0) { Write-Host "`nPhase 9 verification FAILED" -ForegroundColor Red; exit 1 }
Write-Host "`nPhase 9 verification passed (simulated). Physical board: not connected." -ForegroundColor Green
```

### `docs/PHASE9.md`

**Purpose:** NEW. Architecture, workflow, APIs, setup, env, security, simulator demo, limitations.

````markdown
# Phase 9 — Physical LED gateway integration

> **The college's physical scrolling LED board is NOT connected.** Its controller model and a documented way to talk to it are unknown (see [PHASE9_HARDWARE_INFO_NEEDED.md](PHASE9_HARDWARE_INFO_NEEDED.md)). As the Phase 9 brief requires, this phase delivers the gateway **framework**, the **adapter interface**, a **mock controller adapter**, the **simulator** and the **operator tools**. It stops before any real controller communication. Every simulated result is labelled *simulated*.

## 1. What already existed (reused) and what is new

| Area | Reused from earlier phases | Added in Phase 9 |
|---|---|---|
| Gateways | `Gateway` model, registration with a hashed API key shown once, key rotation, `/gateway` Socket.IO channel, heartbeats (Phase 5) | Agent self-report (`agentInfo`), last connection test, `GET /gateways/:id/status`, `POST /gateways/:id/test-connection` |
| Jobs / delivery log | `PublishingLog`, which already has the six statuses with forward-only transitions, plus publish/retry/redelivery-on-reconnect (Phases 5–6) | `/api/led/jobs` API: duplicate prevention (request id + in-flight check), retry limit, job detail with evidence history, operator summary, one failure notification per job |
| Status honesty | `display_confirmed` only from evidence; simulated screens labelled (Phase 5) | Gateway reports carry `simulated`/`adapter`. A simulated adapter marks the job simulated. `display_confirmed` is accepted only from a real controller on a screen configured to confirm, with controller evidence. The implied *gateway received* step is recorded if a report overtakes it. |
| Screens | `controller` metadata, `integrationMode`, capabilities | `hardwareProfile`: each discovered fact with its confidence and source, readiness, missing list; `GET/PUT /screens/:id/hardware` |
| Gateway program | — (Phase 5 defined only the protocol) | **`gateway-agent/`**: the agent that runs on the LAN (queue, retries, adapters, simulator) |
| UI | Monitoring page (gateway registration and keys), Simulator, LED preview | **LED Operations** dashboard and **Hardware discovery** page |

## 2. Architecture

```
CampusConnect web app (React)
   │  LED Operations: send approved announcement to a screen, follow the job
   ▼
Backend API (Express)  /api/led/jobs ─► ledService.publishAnnouncement (approval rules)
   │                                     └► PublishingLog (QUEUED)
   ▼
Gateway communication service (gatewayService, Socket.IO "/gateway", gateway id + hashed key)
   │  gateway:publish ──────────────►  GATEWAY AGENT (PC / Raspberry Pi on the college LAN)
   │  ◄── ack {received, adapter, simulated}     validate → format → persistent queue
   │  ◄── gateway:delivery reports (outbox)      → controller adapter (controllers.json)
   │  gateway:test / heartbeat                         │
   ▼                                                   ▼
Delivery status (forward-only, evidence-based)   Controller-specific adapter
QUEUED → GATEWAY_RECEIVED → CONTROLLER_ACCEPTED       • mock (SIMULATED) ← Phase 9
       → DISPLAY_CONFIRMED | FAILED | UNKNOWN         • <vendor> (only with a documented SDK/API)
                                                       ▼
                                                 Existing LED controller → physical display
```

The gateway connects **outbound**, so the college network needs no open port. Controller-specific code lives only in `gateway-agent/src/adapters/` behind the `ControllerAdapter` interface.

## 3. Workflow and statuses

1. Staff create an announcement. 2. The Principal approves it. 3. The LED operator picks an approved screen (LED Operations → *Message preview and sending*, or the existing Publish page). 4. The backend creates the job (`PublishingLog`, **QUEUED**). 5. The gateway receives it (**GATEWAY_RECEIVED**). 6. The agent validates and formats the message. 7. The adapter sends it. With the mock, it is stored in memory and is **simulated**. 8. The agent reports **CONTROLLER_ACCEPTED** or **FAILED**. 9. The dashboard shows the result.

* **DISPLAY_CONFIRMED** needs a real (non-simulated) adapter, a screen marked *display confirmation supported*, and the controller's own confirmation. The mock never sends it, and the backend rejects it from simulated or unconfirmable sources.
* **UNKNOWN**: the gateway disconnected before reporting, or a browser simulator page didn't answer.
* Unapproved, rejected or expired announcements are refused (409) by the existing approval rules.

## 4. APIs (Phase 9)

| Method | Path | Permission | Purpose |
|---|---|---|---|
| GET | `/api/gateways` | screens:monitor or announcements:publish | list (existing) |
| POST | `/api/gateways` | screens:manage | register; key shown once (existing) |
| GET | `/api/gateways/:id/status` | screens:monitor or announcements:publish | agent self-report, last communication, 24 h job counts, screens |
| POST | `/api/gateways/:id/test-connection` | hardware:manage or screens:manage, rate-limited | round trip to the agent and its adapters (`{ screenIds? }`); never sends content |
| GET | `/api/screens/:id/hardware` | screens:monitor or hardware:manage | discovery profile, readiness, labels, options |
| PUT | `/api/screens/:id/hardware` | hardware:manage | update facts `{ fields: { model: { value, status, source, note } }, checklist, notes }` |
| POST | `/api/led/jobs` | announcements:publish, rate-limited | `{ announcementId, screenIds, requestId? }`: 201 new jobs, 200 when the same `requestId` repeats, 409 `DUPLICATE_JOB` while one is in flight |
| GET | `/api/led/jobs` | screens:monitor or announcements:publish | `?pending=true&state=failed,unknown&screen&gateway&simulated&search&page&limit` |
| GET | `/api/led/jobs/:id` | same | job, evidence history, earlier attempts, `retryable`, `retriesLeft`, `physicalDisplayConfirmed` |
| POST | `/api/led/jobs/:id/retry` | announcements:publish, rate-limited | failed/unknown only; 409 `RETRY_LIMIT_REACHED` after `LED_MAX_RETRIES` |
| GET | `/api/led/summary` | screens:monitor or announcements:publish | operator dashboard data (`simulatorMode`, counts split real/simulated, gateways, screens + hardware readiness) |

`/api/display/publish` and `/api/display/deliveries` (Phase 5) remain as the older names for the same workflow. Details are in [API.md](API.md).

**New permission `hardware:manage`:** Super Admin and LED Operator. The Principal can view hardware information.

## 5. Gateway setup

See **[gateway-agent/README.md](../gateway-agent/README.md)**. In short:
1. As Super Admin, open **Monitoring → Register gateway** and copy the id and key (the key is shown once).
2. On a PC or Raspberry Pi on the LAN (Node.js 20+): `cd gateway-agent`, `npm install --omit=dev`, copy `.env.example` to `.env` and `controllers.example.json` to `controllers.json`, then fill them in.
3. Set the screen to *hardware* mode with this gateway (Screens → edit).
4. Run `npm run check`, then `npm start`. The dashboard shows the gateway **Connected · SIMULATED**.
5. To run it as a service: systemd (Linux) or Task Scheduler (Windows), as described in the README.

## 6. Environment variables

**Backend** (`backend/.env`): `GATEWAY_ACK_TIMEOUT_MS` (existing, 10000), `LED_MAX_RETRIES` (5), `LED_DUPLICATE_WINDOW_MINUTES` (10), `LED_RATE_LIMIT_PER_MINUTE` (20). The backend never stores controller passwords.

**Gateway agent** (`gateway-agent/.env`): `GATEWAY_SERVER_URL`, `GATEWAY_ID`, `GATEWAY_API_KEY` (required); `GATEWAY_ALLOW_INSECURE`, `GATEWAY_TLS_CA_FILE`, `GATEWAY_CONTROLLERS_FILE`, `GATEWAY_DATA_DIR`, `GATEWAY_HEARTBEAT_SECONDS` (30), `GATEWAY_MAX_ATTEMPTS` (5), `GATEWAY_RETRY_BASE_MS` (2000), `GATEWAY_RETRY_MAX_MS` (60000), `GATEWAY_QUEUE_LIMIT` (500), `GATEWAY_PREVIEW_PORT` (8787, localhost only; 0 = off), `GATEWAY_LOG_LEVEL`, `MOCK_CONTROLLER_MODE` (ok/offline/reject/slow/flaky), and `CONTROLLER_SECRET_*` for future real adapters.

## 7. Security and reliability

* **Gateway authentication:** a per-gateway random key, stored hashed and compared in constant time. Rotation cuts off old sessions at once. Disabling a gateway disconnects it. A gateway can only report on jobs sent through it.
* **Secrets:** environment only. The agent's logger redacts keys, tokens and passwords. `controllers.json` refuses secret-like settings. The hardware profile has no password fields.
* **Transport:** the agent requires `https://` unless explicitly allowed on a trusted LAN, always verifies TLS certificates, and supports a private CA.
* **Validation:** strict schemas for jobs, heartbeats (agent text sanitised), reports and hardware facts (IP, port, URL, pixel ranges, enums).
* **Rate limits:** job create/retry and connection tests per user, plus the global API limiter.
* **Audit:** `gateway.test`, `screen.hardware.update`, `announcement.publish`, `delivery.retry` (plus existing gateway register/rotate/update).
* **Reliability:** persistent offline queue and outbox (survive restarts and outages), exponential backoff with jitter and an attempt limit, duplicate prevention on both sides, `UNKNOWN` on disconnect, redelivery after reconnect (Phase 6), and one failure notification per job.
* **Safety:** no network scanning, no undocumented controller commands, and no advice to open cabinets. The discovery page says so prominently.

## 8. Simulator demonstration

1. Start the backend and frontend. Open **LED Operations**: it shows the purple **Simulator mode** banner.
2. Register a gateway, then start the agent with `MOCK_CONTROLLER_MODE=ok`. The gateway card shows **Connected** and **SIMULATED**. Press **Test connection**.
3. Choose an approved announcement and the hardware screen, then press **Send to screen**. The job goes *Queued → Gateway received → Controller accepted (simulated)*. On the gateway PC, the preview at **http://127.0.0.1:8787** draws it as a dot-matrix scrolling board labelled **SIMULATED CONTROLLER — NOT THE PHYSICAL BOARD**.
4. Restart the agent with `MOCK_CONTROLLER_MODE=offline` and send again. The job fails after the attempt limit with `CONTROLLER_UNREACHABLE`. Use **Retry** in the Failed tab, up to the limit.
5. Stop the agent while a job is at the gateway. The job becomes **Unknown** and the gateway goes **Offline**. Start the agent again and the gateway recovers.

Screenshots: `docs/screenshots/phase9/`.

## 9. Known limitations

* **No real controller adapter, and no physical hardware test.** See the hardware status document for exactly what is needed.
* LedArt Lite is not an integration path. Automating the phone app or copying its network traffic would be undocumented and is not done.
* If the board only accepts updates from the app or a USB stick, CampusConnect cannot update it automatically. Approved text would have to be entered manually, or a controller with a documented interface used.
* The agent was tested on Linux in the development environment. It uses only Node.js features that work on Windows and Raspberry Pi OS, but it hasn't been run on those machines here.
* The browser LED preview is an approximation. Fonts and Telugu rendering on the physical board depend on the controller.
* Database-backed tests (`tests/led.test.js`, 17 tests, and the earlier phases' integration tests) were **not run in the development environment**, because the MongoDB test binary download (fastdl.mongodb.org) is blocked there. Run `npm test` in `backend` on your PC.
````

### `docs/PHASE9_HARDWARE_INFO_NEEDED.md`

**Purpose:** NEW. Hardware status and exactly what controller information is needed.

```markdown
# Phase 9 — Hardware status and missing information

## Current status: NOT connected to the physical LED board

| Item | Status |
|---|---|
| Physical scrolling LED board | **Not addressed by CampusConnect.** No command has been sent to it. |
| Controller manufacturer | **Unconfirmed.** The App Store lists *LedArt-Lite*'s developer as Shenzhen Huidu Technology, which makes LED control cards, so the controller is *probably* a Huidu card. That is a hint, not a fact: it must be read from the controller label. |
| Controller model / firmware | Unknown |
| Controller IP address / network | Unknown. LedArt Lite works over Wi-Fi, but it is not known whether the phone joins the board's own hotspot or the campus Wi-Fi. |
| Documented interface for other software (SDK / API) | **Unknown.** A phone app working does **not** mean other software may control the board. No public, documented network API or SDK for these cards was confirmed during development. |
| Display confirmation | Unknown. Most controllers cannot report what is physically displayed. |
| Gateway agent | Built and tested with the **MOCK adapter** only. |
| Physical hardware tests | **None performed.** |

## What is needed before real controller communication can be built

Record everything in **LED Operations → screen → Hardware discovery**, which also shows what is still missing.

1. **Controller model and manufacturer** from the label on the controller card (for example a code like `HD-…`). Ask the electrician, installer or supplier to photograph it. **Do not open an energised cabinet or touch terminals yourself.**
2. **Firmware version and device ID**, from the LedArt Lite device information pages.
3. **Screen parameters** from LedArt Lite: width × height in pixels, and single or dual colour.
4. **Network:** does the phone connect to the board's own Wi-Fi hotspot, or to the campus Wi-Fi? If it's campus Wi-Fi, the **IP address** should come from the network administrator (with authorisation, and **no network scanning**).
5. **From the manufacturer or supplier, in writing:** does this exact model have a documented **SDK or network API** that third-party software may use to send text? Get the **document**, its **licence terms**, the protocol/port, the authentication method, and whether the controller can confirm display.
6. **Agreement from the network administrator** on where the gateway computer may sit (for example a PC that can join the board's hotspot, or the campus network if the board is on it).

## Decision rules

* If the vendor provides a documented SDK or API, mark the integration method *Documented SDK / network API* with the document link. Once the profile shows **Ready for adapter development**, a controller adapter can be written by following `gateway-agent/src/adapters/VENDOR_ADAPTER_GUIDE.md`, and then tested on the board under supervision.
* If the only way to update the board is the LedArt Lite app or a USB stick, **automatic sending is not possible**. CampusConnect stays the place where announcements are written and approved, with a manual step to enter them in the app. Alternatively, the college can choose a controller that has a documented interface.
* No reverse-engineering of the app's traffic, guessed commands, password guessing or network scanning. These were explicitly out of scope and remain so.
```

### `docs/PHASE9_TEST_REPORT.md`

**Purpose:** NEW. Phase 9 test report.

```markdown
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
```

### `docs/API.md`

**Purpose:** UPDATED. Phase 9 endpoints and gateway protocol additions.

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
````

### `README.md`

**Purpose:** UPDATED. Status and roadmap.

````markdown
# Smart Campus Communication & LED Automation Platform

> **One Mobile. Every Campus Screen. Instant Communication.**

A MERN-stack platform (React PWA + Node/Express + MongoDB) that lets authorised college staff publish announcements to the campus's **existing** LED screens through a hardware abstraction layer and an on-campus gateway.

**Current status: Phase 9 (physical LED gateway integration: gateway agent with offline queue, retries and a controller-adapter interface; MOCK adapter and simulator only — the college's physical board is NOT connected yet; hardware discovery; LED jobs API; LED Operations dashboard) implemented and waiting for your test run. See [docs/PHASE9.md](docs/PHASE9.md), [docs/PHASE9_HARDWARE_INFO_NEEDED.md](docs/PHASE9_HARDWARE_INFO_NEEDED.md), [docs/PHASE9_TEST_REPORT.md](docs/PHASE9_TEST_REPORT.md) and [gateway-agent/README.md](gateway-agent/README.md). Verify with `.\verify-phase9.ps1 -RunUnitTests`.**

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
| 10 | Next phase (as you specify) |
````
