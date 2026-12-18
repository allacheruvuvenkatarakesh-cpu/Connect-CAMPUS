# Smart Campus LED Platform (CampusConnect AI) — Phase 8 Source Code

Every file that is **new or changed** in Phase 8, with its exact path, purpose and complete source. Files not listed are unchanged from Phases 1–7. Screenshots are in docs/screenshots/phase8/ (in the zip).

---

## Backend — configuration

### `backend/package.json`

**Purpose:** UPDATED. Version 0.8.0; mock-erp and verify:phase8 scripts. No new dependencies.

```json
{
  "name": "smart-campus-led-backend",
  "version": "0.8.0",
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
    "verify:phase8": "node scripts/verify-phase8-live.js"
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

**Purpose:** UPDATED. Phase 8 ERP settings.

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
```

### `backend/src/config/env.js`

**Purpose:** UPDATED. env.erp block; ERP_ENCRYPTION_KEY checked at start-up.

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

**Purpose:** UPDATED. ERP data types, modes, auth types, record/sync statuses, 2 notification types.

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
```

### `backend/src/config/permissions.js`

**Purpose:** UPDATED. erp:read (Super Admin, Principal), erp:manage (Super Admin).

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

### `backend/src/models/ErpConnection.js`

**Purpose:** NEW. ERP connection: mode, URL, auth (env name or encrypted secret, select:false), endpoints + field maps, schedule, health, sync lock.

```javascript
import mongoose from 'mongoose';
import { ERP_ANNOUNCEABLE_TYPES, ERP_AUTH_TYPES, ERP_DATA_TYPES, ERP_MODES, ERP_SYNC_STATUS_VALUES } from '../config/constants.js';

const { Schema } = mongoose;

/**
 * ERP CONNECTION (Phase 8) — how CampusConnect reads one college ERP.
 *
 * mode "mock": built-in SAMPLE data (no network). It is always shown as MOCK and can never be
 *              reported as a verified live ERP.
 * mode "rest": a real REST/JSON ERP. `liveVerifiedAt` is set only after a successful connection
 *              test against that ERP.
 *
 * Credentials are never stored in plain text:
 *   - credentialEnv: the NAME of an environment variable (must start with ERP_CRED_), or
 *   - encryptedSecret: AES-256-GCM ciphertext made with ERP_ENCRYPTION_KEY (select: false).
 * Neither the secret nor the ciphertext is ever returned by the API or written to logs.
 */
const endpointSchema = new Schema(
  {
    type: { type: String, enum: ERP_DATA_TYPES, required: true },
    path: { type: String, trim: true, maxlength: 200, required: true },
    enabled: { type: Boolean, default: true },
    // Dot path to the array of items in the JSON response ('' = auto: root array, data, items, results, records)
    itemsPath: { type: String, trim: true, maxlength: 100, default: '' },
    // Our field name -> dot path in the ERP item, e.g. { subject: "course.name", date: "exam_date" }
    fieldMap: { type: Map, of: String, default: () => new Map() },
  },
  { _id: false },
);

const secretSchema = new Schema(
  {
    iv: { type: String, required: true },
    tag: { type: String, required: true },
    data: { type: String, required: true },
  },
  { _id: false },
);

const erpConnectionSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 3, maxlength: 80 },
    mode: { type: String, enum: ERP_MODES, required: true, default: 'mock' },
    vendor: { type: String, trim: true, maxlength: 80, default: '' }, // free text, e.g. the ERP product name
    baseUrl: { type: String, trim: true, maxlength: 300, default: '' },
    testPath: { type: String, trim: true, maxlength: 200, default: '' },
    auth: {
      type: { type: String, enum: ERP_AUTH_TYPES, default: 'none' },
      headerName: { type: String, trim: true, maxlength: 60, default: 'X-API-Key' },
      username: { type: String, trim: true, maxlength: 120, default: '' },
      credentialEnv: { type: String, trim: true, maxlength: 80, default: '' },
      encryptedSecret: { type: secretSchema, default: null, select: false },
      secretUpdatedAt: { type: Date, default: null },
    },
    endpoints: { type: [endpointSchema], default: [] },
    // 0 = manual only
    syncIntervalMinutes: { type: Number, min: 0, max: 10080, default: 0 },
    // Eligible new/changed records of these types become announcement DRAFTS automatically.
    autoDraftTypes: { type: [{ type: String, enum: ERP_ANNOUNCEABLE_TYPES }], default: [] },
    translateToTelugu: { type: Boolean, default: false },
    mockScenario: { type: String, enum: ['normal', 'auth_error', 'server_error'], default: 'normal' },
    isActive: { type: Boolean, default: true },
    archivedAt: { type: Date, default: null },

    // Health
    lastTest: {
      at: { type: Date, default: null },
      ok: { type: Boolean, default: null },
      code: { type: String, default: '' },
      message: { type: String, maxlength: 300, default: '' },
      latencyMs: { type: Number, default: null },
    },
    liveVerifiedAt: { type: Date, default: null },
    lastSyncAt: { type: Date, default: null },
    lastSyncStatus: { type: String, enum: [...ERP_SYNC_STATUS_VALUES, null], default: null },
    lastSuccessfulSyncAt: { type: Date, default: null },
    consecutiveFailures: { type: Number, default: 0 },
    // One sync at a time per connection (atomic lease; expires if a process dies)
    syncLock: {
      owner: { type: String, default: null },
      until: { type: Date, default: null },
    },

    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);

erpConnectionSchema.index({ name: 1 }, { unique: true, partialFilterExpression: { archivedAt: null } });
erpConnectionSchema.index({ isActive: 1, syncIntervalMinutes: 1 });

export const ErpConnection = mongoose.models.ErpConnection || mongoose.model('ErpConnection', erpConnectionSchema);
```

### `backend/src/models/ErpRecord.js`

**Purpose:** NEW. Validated imported item; unique per (connection, type, externalId); hash/version; status; draft link.

```javascript
import mongoose from 'mongoose';
import { ERP_DATA_TYPES, ERP_RECORD_STATUS_VALUES } from '../config/constants.js';

const { Schema } = mongoose;

/**
 * ERP RECORD (Phase 8) — one item imported from an ERP endpoint, after validation.
 *
 * Duplicate prevention: one document per (connection, type, externalId), enforced by a unique
 * index. A sync compares a hash of the validated data: same hash → "unchanged"; different →
 * "updated" with version + 1. Invalid items are kept (status "invalid", with the reasons) so
 * administrators can see and fix them at the ERP, but they never become announcements.
 *
 * `data` holds only VALIDATED, sanitised fields (see services/erp/erpPolicy.js). The raw ERP
 * payload is not stored.
 */
const erpRecordSchema = new Schema(
  {
    connection: { type: Schema.Types.ObjectId, ref: 'ErpConnection', required: true },
    type: { type: String, enum: ERP_DATA_TYPES, required: true },
    externalId: { type: String, required: true, trim: true, maxlength: 120 },
    hash: { type: String, required: true },
    version: { type: Number, default: 1 },
    data: { type: Schema.Types.Mixed, default: {} },
    status: { type: String, enum: ERP_RECORD_STATUS_VALUES, default: 'new' },
    validationErrors: {
      type: [{ field: { type: String, maxlength: 60 }, message: { type: String, maxlength: 200 }, _id: false }],
      default: [],
    },
    // Department matched by code (reference only — the ERP never edits departments)
    department: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
    ignored: { type: Boolean, default: false },
    // Announcement drafted from this record (latest) and the record version it was made from
    announcement: { type: Schema.Types.ObjectId, ref: 'Announcement', default: null },
    draftedVersion: { type: Number, default: null },
    changedSinceDraft: { type: Boolean, default: false },
    firstSeenAt: { type: Date, default: Date.now },
    lastSeenAt: { type: Date, default: Date.now },
    lastSyncRun: { type: Schema.Types.ObjectId, ref: 'ErpSyncRun', default: null },
  },
  { timestamps: true },
);

erpRecordSchema.index({ connection: 1, type: 1, externalId: 1 }, { unique: true });
erpRecordSchema.index({ status: 1, type: 1, updatedAt: -1 });
erpRecordSchema.index({ announcement: 1 });

export const ErpRecord = mongoose.models.ErpRecord || mongoose.model('ErpRecord', erpRecordSchema);
```

### `backend/src/models/ErpSyncRun.js`

**Purpose:** NEW. Synchronisation history with per-type counts and failures.

```javascript
import mongoose from 'mongoose';
import { ERP_DATA_TYPES, ERP_SYNC_STATUS_VALUES, ERP_SYNC_TRIGGERS } from '../config/constants.js';

const { Schema } = mongoose;

/**
 * ERP SYNC RUN (Phase 8) — the history of one synchronisation.
 * status: running → success (every endpoint OK) | partial (some endpoints failed) | failed.
 * A run left "running" by a crashed process is closed as failed ("interrupted") by the planner.
 */
const countsSchema = {
  fetched: { type: Number, default: 0 },
  created: { type: Number, default: 0 },
  updated: { type: Number, default: 0 },
  unchanged: { type: Number, default: 0 },
  invalid: { type: Number, default: 0 },
  duplicates: { type: Number, default: 0 },
  drafts: { type: Number, default: 0 },
};

const erpSyncRunSchema = new Schema(
  {
    connection: { type: Schema.Types.ObjectId, ref: 'ErpConnection', required: true },
    mode: { type: String, enum: ['mock', 'rest'], required: true },
    trigger: { type: String, enum: ERP_SYNC_TRIGGERS, required: true },
    status: { type: String, enum: ERP_SYNC_STATUS_VALUES, default: 'running' },
    triggeredBy: { type: Schema.Types.ObjectId, ref: 'User', default: null }, // null = scheduler
    attempt: { type: Number, default: 1 },
    startedAt: { type: Date, default: Date.now },
    finishedAt: { type: Date, default: null },
    durationMs: { type: Number, default: null },
    counts: countsSchema,
    perType: {
      type: [
        {
          type: { type: String, enum: ERP_DATA_TYPES },
          ...countsSchema,
          ok: { type: Boolean, default: true },
          error: { type: String, maxlength: 300, default: '' },
          _id: false,
        },
      ],
      default: [],
    },
    // Per-endpoint / per-step failures (named "failures": "errors" is reserved by Mongoose)
    failures: {
      type: [{ type: { type: String }, code: { type: String, maxlength: 60 }, message: { type: String, maxlength: 300 }, _id: false }],
      default: [],
    },
    message: { type: String, maxlength: 300, default: '' },
  },
  { timestamps: true },
);

erpSyncRunSchema.index({ connection: 1, startedAt: -1 });
erpSyncRunSchema.index({ status: 1, startedAt: -1 });

export const ErpSyncRun = mongoose.models.ErpSyncRun || mongoose.model('ErpSyncRun', erpSyncRunSchema);
```

### `backend/src/models/Announcement.js`

**Purpose:** UPDATED. audience, targetDepartments, erpSource + unique partial index (one announcement per record version).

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

### `backend/src/models/index.js`

**Purpose:** UPDATED. Exports the ERP models.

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
```

---

## Backend — ERP services

### `backend/src/utils/secretBox.js`

**Purpose:** NEW. AES-256-GCM encryption for stored ERP secrets.

```javascript
import crypto from 'node:crypto';

/**
 * AES-256-GCM encryption for secrets stored in MongoDB (Phase 8: ERP credentials).
 * The key comes from ERP_ENCRYPTION_KEY: 32 bytes written as 64 hex characters or base64.
 * Ciphertext is authenticated, so a tampered value fails to decrypt instead of yielding garbage.
 */

export function parseKey(raw) {
  if (!raw) return null;
  const value = String(raw).trim();
  let key = null;
  if (/^[0-9a-fA-F]{64}$/.test(value)) key = Buffer.from(value, 'hex');
  else {
    try {
      key = Buffer.from(value, 'base64');
    } catch {
      key = null;
    }
  }
  return key && key.length === 32 ? key : null;
}

export function encryptSecret(plain, rawKey) {
  const key = parseKey(rawKey);
  if (!key) throw new Error('ERP_ENCRYPTION_KEY is missing or not 32 bytes');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return { iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: data.toString('base64') };
}

export function decryptSecret(box, rawKey) {
  const key = parseKey(rawKey);
  if (!key) throw new Error('ERP_ENCRYPTION_KEY is missing or not 32 bytes');
  if (!box?.iv || !box?.tag || !box?.data) throw new Error('No stored secret');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(box.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(box.tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(box.data, 'base64')), decipher.final()]).toString('utf8');
}
```

### `backend/src/services/erp/erpPolicy.js`

**Purpose:** NEW. Pure rules: items path, field mapping, per-type validation, date/time parsing, hashing, draft text, path and error-message safety.

```javascript
/**
 * ERP integration — PURE rules (no database, no network). Unit-tested in tests/erpPolicy.test.js.
 *
 *   ERP JSON ──extractItems──► items ──applyFieldMap──► our field names ──validateItem──►
 *   { ok, externalId, data } | { ok:false, errors } ──hashData──► change detection
 *   validated record ──buildDraft──► announcement draft text (English, from the data only)
 *
 * Nothing here invents information: a draft only states what the ERP sent. Missing facts are
 * listed in `missing` for the person creating the announcement.
 */
import crypto from 'node:crypto';
import { z } from 'zod';
import { ERP_ANNOUNCEABLE_TYPES } from '../../config/constants.js';
import { sanitizeLine, sanitizeText } from '../../utils/sanitize.js';

// ---------------------------------------------------------------- small helpers

/** Read a dot path ("data.items", "course.name", "slots.0.time") from an object. */
export function getPath(obj, path) {
  if (!path) return obj;
  let cur = obj;
  for (const key of String(path).split('.')) {
    if (cur === null || cur === undefined) return undefined;
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') return undefined;
    cur = Object.prototype.hasOwnProperty.call(Object(cur), key) ? cur[key] : undefined;
  }
  return cur;
}

const AUTO_ITEM_KEYS = ['data', 'items', 'results', 'records', 'rows'];

/** Find the array of items in an ERP response. */
export function extractItems(body, itemsPath = '') {
  if (itemsPath) {
    const v = getPath(body, itemsPath);
    if (!Array.isArray(v)) return { ok: false, message: `No list found at "${itemsPath}" in the ERP response` };
    return { ok: true, items: v };
  }
  if (Array.isArray(body)) return { ok: true, items: body };
  if (body && typeof body === 'object') {
    for (const k of AUTO_ITEM_KEYS) {
      if (Array.isArray(body[k])) return { ok: true, items: body[k] };
      if (body[k] && typeof body[k] === 'object') {
        for (const k2 of AUTO_ITEM_KEYS) if (Array.isArray(body[k][k2])) return { ok: true, items: body[k][k2] };
      }
    }
  }
  return { ok: false, message: 'The ERP response is not a list (set "Items path" for this endpoint)' };
}

/** Rename ERP fields to ours. Unmapped fields keep their names. */
export function applyFieldMap(item, fieldMap = {}) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
  const map = fieldMap instanceof Map ? Object.fromEntries(fieldMap) : fieldMap || {};
  const out = {};
  for (const [k, v] of Object.entries(item)) if (k !== '__proto__') out[k] = v;
  for (const [ours, theirs] of Object.entries(map)) {
    if (!theirs) continue;
    out[ours] = getPath(item, theirs);
  }
  return out;
}

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n) => String(n).padStart(2, '0');
const validYmd = (y, m, d) => {
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1) return false;
  return d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
};

/**
 * Parse an ERP date into "YYYY-MM-DD". Accepted: 2026-12-20, 2026-12-20T09:30:00(+05:30|Z),
 * 20-12-2026, 20/12/2026, 20.12.2026 (day first, as used in India), 20 Dec 2026, Dec 20 2026.
 * Anything else (including 12/20/2026, which is not day-first) returns null.
 */
export function parseErpDate(value) {
  if (value === null || value === undefined || value === '') return null;
  const s = String(value).trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ][\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?$/.exec(s);
  if (m) return validYmd(+m[1], +m[2], +m[3]) ? `${m[1]}-${m[2]}-${m[3]}` : null;
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s);
  if (m) return validYmd(+m[3], +m[2], +m[1]) ? `${m[3]}-${pad(m[2])}-${pad(m[1])}` : null;
  m = /^(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})$/.exec(s);
  if (m) {
    const mo = MONTHS[m[2].toLowerCase().slice(0, 3)];
    return mo && validYmd(+m[3], mo, +m[1]) ? `${m[3]}-${pad(mo)}-${pad(m[1])}` : null;
  }
  m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/.exec(s);
  if (m) {
    const mo = MONTHS[m[1].toLowerCase().slice(0, 3)];
    return mo && validYmd(+m[3], mo, +m[2]) ? `${m[3]}-${pad(mo)}-${pad(m[2])}` : null;
  }
  return null;
}

/** Parse "09:30", "9:30", "09:30:00", "9:30 AM", "2 PM" into "HH:mm" (24 h), else null. */
export function parseErpTime(value) {
  if (value === null || value === undefined || value === '') return null;
  const s = String(value).trim().toLowerCase();
  let m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(s);
  if (m) return +m[1] < 24 && +m[2] < 60 ? `${pad(m[1])}:${m[2]}` : null;
  m = /^(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?$/.exec(s);
  if (m) {
    let h = +m[1];
    const min = m[2] ? +m[2] : 0;
    if (h < 1 || h > 12 || min > 59) return null;
    if (m[3] === 'p' && h !== 12) h += 12;
    if (m[3] === 'a' && h === 12) h = 0;
    return `${pad(h)}:${pad(min)}`;
  }
  return null;
}

// ---------------------------------------------------------------- per-type schemas

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:/ -]{0,119}$/;
const CODE_RE = /^[A-Za-z0-9_-]{2,20}$/;

const toStr = (v) => (typeof v === 'number' && Number.isFinite(v) ? String(v) : v);
const line = (min, max) =>
  z.preprocess((v) => (v === null || v === undefined ? undefined : toStr(v)), z.string().transform((s) => sanitizeLine(s)).pipe(z.string().min(min, min > 1 ? `is required (at least ${min} characters)` : 'is required').max(max, `must be at most ${max} characters`)));
const text = (max) => z.preprocess((v) => (v === null || v === undefined ? undefined : toStr(v)), z.string().transform((s) => sanitizeText(s)).pipe(z.string().max(max, `must be at most ${max} characters`)));
const date = (label = 'date') =>
  z.preprocess((v) => (v === null || v === undefined || v === '' ? undefined : v), z.any().transform((v, ctx) => {
    const d = parseErpDate(v);
    if (!d) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `is not a valid ${label} (use YYYY-MM-DD or DD-MM-YYYY)` });
    return d;
  }));
const time = () =>
  z.preprocess((v) => (v === null || v === undefined || v === '' ? undefined : v), z.any().transform((v, ctx) => {
    const t = parseErpTime(v);
    if (!t) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'is not a valid time (use HH:mm or 9:30 AM)' });
    return t;
  }));
const deptCode = () => z.preprocess((v) => (v === null || v === undefined || v === '' ? undefined : String(v).trim().toUpperCase()), z.string().regex(CODE_RE, 'is not a valid department code'));
const deptList = () =>
  z.preprocess(
    (v) => (v === null || v === undefined || v === '' ? undefined : Array.isArray(v) ? v : String(v).split(/[,;]/)),
    z.array(z.preprocess((x) => String(x).trim().toUpperCase(), z.string().regex(CODE_RE, 'contains an invalid department code'))).max(30),
  );
const audience = () =>
  z.preprocess((v) => {
    if (v === null || v === undefined || v === '') return undefined;
    const s = String(v).trim().toLowerCase();
    if (['student', 'students'].includes(s)) return 'students';
    if (['staff', 'faculty', 'teachers', 'employees'].includes(s)) return 'staff';
    if (['all', 'everyone', 'both'].includes(s)) return 'all';
    return s;
  }, z.enum(['all', 'students', 'staff'], { errorMap: () => ({ message: 'must be students, staff or all' }) }));

const common = {
  externalId: z.preprocess((v) => (v === null || v === undefined ? undefined : String(v).trim()), z.string({ required_error: 'is required' }).regex(ID_RE, 'must be 1–120 letters, digits or . _ : / - characters')),
};

export const ERP_SCHEMAS = {
  exam: z.object({
    ...common,
    subject: line(2, 150),
    courseCode: line(0, 30).optional(),
    examType: line(0, 60).optional(),
    department: deptCode().optional(),
    semester: line(0, 20).optional(),
    date: date(),
    startTime: time().optional(),
    endTime: time().optional(),
    venue: line(0, 120).optional(),
  }),
  calendar: z.object({ ...common, title: line(3, 150), startDate: date('start date'), endDate: date('end date').optional(), category: line(0, 60).optional(), description: text(1500).optional() }),
  holiday: z.object({ ...common, name: line(2, 120), date: date(), endDate: date('end date').optional(), description: text(1000).optional() }),
  placement: z.object({
    ...common,
    company: line(2, 120),
    role: line(0, 120).optional(),
    driveDate: date('drive date').optional(),
    registrationDeadline: date('deadline').optional(),
    eligibleDepartments: deptList().optional(),
    eligibility: text(500).optional(),
    venue: line(0, 120).optional(),
    description: text(1500).optional(),
  }),
  department: z.object({ ...common, code: deptCode(), name: line(2, 150), hod: line(0, 120).optional() }),
  event: z.object({
    ...common,
    title: line(3, 150),
    date: date(),
    startTime: time().optional(),
    endDate: date('end date').optional(),
    endTime: time().optional(),
    venue: line(0, 120).optional(),
    department: deptCode().optional(),
    organizer: line(0, 120).optional(),
    description: text(1500).optional(),
  }),
  announcement: z.object({
    ...common,
    title: line(3, 150),
    body: text(2000).pipe(z.string().min(3, 'is required')),
    audience: audience(),
    department: deptCode().optional(),
    validFrom: date('start date').optional(),
    validUntil: date('end date').optional(),
  }),
};

/** Field names per type (for the field-mapping form and fieldMap validation). */
export const ERP_FIELDS = Object.fromEntries(Object.entries(ERP_SCHEMAS).map(([t, s]) => [t, Object.keys(s.shape)]));

const DATE_ORDER = { calendar: ['startDate', 'endDate'], holiday: ['date', 'endDate'], event: ['date', 'endDate'], announcement: ['validFrom', 'validUntil'] };

/**
 * Validate one mapped ERP item. Returns { ok, externalId, data } or { ok:false, externalId?, errors }.
 * Unknown fields are dropped (never stored).
 */
export function validateItem(type, item) {
  const schema = ERP_SCHEMAS[type];
  if (!schema) return { ok: false, errors: [{ field: 'type', message: `unknown type ${type}` }] };
  if (!item || typeof item !== 'object' || Array.isArray(item)) return { ok: false, errors: [{ field: '(item)', message: 'is not an object' }] };
  const r = schema.safeParse(item);
  const idGuess = typeof item.externalId === 'string' || typeof item.externalId === 'number' ? String(item.externalId).trim().slice(0, 120) : null;
  if (!r.success) {
    const errors = r.error.issues.slice(0, 10).map((i) => ({ field: String(i.path[0] ?? '(item)'), message: i.message === 'Required' ? 'is required' : i.message }));
    return { ok: false, externalId: idGuess && ID_RE.test(idGuess) ? idGuess : null, errors };
  }
  const data = Object.fromEntries(Object.entries(r.data).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)));
  const errors = [];
  const order = DATE_ORDER[type];
  if (order && data[order[1]] && data[order[0]] && data[order[1]] < data[order[0]]) errors.push({ field: order[1], message: 'is before the start date' });
  if (data.startTime && data.endTime && (!data.endDate || data.endDate === data.date) && data.endTime <= data.startTime) errors.push({ field: 'endTime', message: 'is not after the start time' });
  if (type === 'placement' && data.driveDate && data.registrationDeadline && data.registrationDeadline > data.driveDate) errors.push({ field: 'registrationDeadline', message: 'is after the drive date' });
  if (errors.length) return { ok: false, externalId: data.externalId, errors };
  return { ok: true, externalId: data.externalId, data };
}

/** Stable hash of validated data (key order does not matter). */
export function hashData(data) {
  const stable = (v) => (Array.isArray(v) ? v.map(stable) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable(v[k])])) : v);
  return crypto.createHash('sha256').update(JSON.stringify(stable(data))).digest('hex');
}

// ---------------------------------------------------------------- announcement drafts

export const CATEGORY_FOR_TYPE = {
  exam: 'examination',
  holiday: 'holidays',
  calendar: 'general',
  placement: 'placements',
  event: 'college_events',
  announcement: 'general',
};

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-12-20" → "20 Dec 2026" */
export function niceDate(ymd) {
  if (!ymd) return '';
  const [y, m, d] = ymd.split('-').map(Number);
  return `${d} ${MONTH_NAMES[m - 1]} ${y}`;
}
/** "14:00" → "2:00 PM" */
export function niceTime(hm) {
  if (!hm) return '';
  const [h, m] = hm.split(':').map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`;
}
const range = (d1, d2) => (d2 && d2 !== d1 ? `${niceDate(d1)} to ${niceDate(d2)}` : niceDate(d1));
const timeRange = (t1, t2) => (t1 ? (t2 ? ` from ${niceTime(t1)} to ${niceTime(t2)}` : ` at ${niceTime(t1)}`) : '');
const cut = (s, n) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…`);

/** The college-time moment a record stops being relevant ("YYYY-MM-DDTHH:mm"), or null. */
export function recordEnd(type, d) {
  switch (type) {
    case 'exam':
      return d.date ? `${d.date}T${d.endTime || '23:59'}` : null;
    case 'holiday':
      return `${d.endDate || d.date}T23:59`;
    case 'calendar':
      return `${d.endDate || d.startDate}T23:59`;
    case 'placement': {
      const last = [d.driveDate, d.registrationDeadline].filter(Boolean).sort().pop();
      return last ? `${last}T23:59` : null;
    }
    case 'event':
      return `${d.endDate || d.date}T${d.endTime || '23:59'}`;
    case 'announcement':
      return d.validUntil ? `${d.validUntil}T23:59` : null;
    default:
      return null;
  }
}

/**
 * Turn a validated record into English announcement text. Uses ONLY the record's fields.
 * @returns {{ title, description, displayText, category, audience, departmentCodes, endAt, missing: string[] }}
 */
export function buildDraft(type, d, { mock = false } = {}) {
  if (!ERP_ANNOUNCEABLE_TYPES.includes(type)) throw new Error(`${type} records cannot become announcements`);
  const missing = [];
  let title;
  let description;
  let displayText;
  let audience = 'all';
  let departmentCodes = d.department ? [d.department] : [];

  if (type === 'exam') {
    const what = `${d.subject}${d.courseCode ? ` (${d.courseCode})` : ''}`;
    title = `${d.examType ? `${d.examType}: ` : 'Examination: '}${what}`;
    const who = [d.department ? `${d.department} students` : 'Students', d.semester ? `of semester ${d.semester}` : ''].filter(Boolean).join(' ');
    description = `${who}: the ${d.examType ? d.examType.toLowerCase() : 'examination'} for ${what} is on ${niceDate(d.date)}${timeRange(d.startTime, d.endTime)}${d.venue ? ` in ${d.venue}` : ''}.`;
    displayText = `${d.department ? `${d.department} ` : ''}${d.subject} exam ${niceDate(d.date)}${d.startTime ? ` ${niceTime(d.startTime)}` : ''}${d.venue ? ` – ${d.venue}` : ''}`;
    audience = 'students';
    if (!d.startTime) missing.push('Exam start time');
    if (!d.venue) missing.push('Exam venue');
  } else if (type === 'holiday') {
    title = `Holiday: ${d.name}`;
    description = `The college will remain closed on ${range(d.date, d.endDate)} for ${d.name}.${d.description ? ` ${d.description}` : ''}`;
    displayText = `Holiday: ${d.name} – ${range(d.date, d.endDate)}`;
  } else if (type === 'calendar') {
    title = `Academic calendar: ${d.title}`;
    description = `${d.title}: ${range(d.startDate, d.endDate)}.${d.description ? ` ${d.description}` : ''}`;
    displayText = `${d.title} – ${range(d.startDate, d.endDate)}`;
  } else if (type === 'placement') {
    title = `Placement drive: ${d.company}${d.role ? ` – ${d.role}` : ''}`;
    const parts = [`${d.company} is conducting a placement drive${d.role ? ` for the ${d.role} role` : ''}${d.driveDate ? ` on ${niceDate(d.driveDate)}` : ''}${d.venue ? ` at ${d.venue}` : ''}.`];
    if (d.eligibleDepartments?.length) parts.push(`Eligible departments: ${d.eligibleDepartments.join(', ')}.`);
    if (d.eligibility) parts.push(`Eligibility: ${d.eligibility}`);
    if (d.registrationDeadline) parts.push(`Register by ${niceDate(d.registrationDeadline)}.`);
    if (d.description) parts.push(d.description);
    description = parts.join(' ');
    displayText = `${d.company} placement drive${d.driveDate ? ` ${niceDate(d.driveDate)}` : ''}${d.registrationDeadline ? ` – register by ${niceDate(d.registrationDeadline)}` : ''}`;
    audience = 'students';
    departmentCodes = d.eligibleDepartments || [];
    if (!d.driveDate) missing.push('Drive date');
  } else if (type === 'event') {
    title = d.title;
    description = `${d.title}${d.organizer ? `, organised by ${d.organizer},` : ''} on ${range(d.date, d.endDate)}${timeRange(d.startTime, d.endTime)}${d.venue ? ` at ${d.venue}` : ''}.${d.description ? ` ${d.description}` : ''}`;
    displayText = `${d.title} – ${niceDate(d.date)}${d.startTime ? ` ${niceTime(d.startTime)}` : ''}${d.venue ? `, ${d.venue}` : ''}`;
    if (!d.venue) missing.push('Event venue');
  } else {
    title = d.title;
    description = d.body;
    displayText = d.title;
    audience = d.audience;
    if (!d.validUntil) missing.push('End date (the ERP did not give one)');
  }

  if (mock) {
    title = `[MOCK] ${title}`;
    description = `${description}\n\n(Sample data from the MOCK ERP connection — not real college information.)`;
  }
  return {
    title: cut(title, 150),
    description: cut(description, 2000),
    displayText: cut(displayText, 160),
    category: type === 'announcement' && d.department ? 'department_notices' : CATEGORY_FOR_TYPE[type],
    audience,
    departmentCodes,
    endAt: recordEnd(type, d),
    missing,
  };
}

/** Is the record still relevant at `nowInput` ("YYYY-MM-DDTHH:mm" college time)? */
export function isStillRelevant(type, d, nowInput) {
  const end = recordEnd(type, d);
  return !end || end > nowInput;
}

// ---------------------------------------------------------------- connection config

const PATH_RE = /^\/[A-Za-z0-9._~!$&'()*+,;=:@%/?-]*$/;
/** Endpoint path: relative, starting with "/", no scheme, no "..", no "//" prefix. */
export function isSafePath(path) {
  if (typeof path !== 'string' || path.length > 200) return false;
  if (!PATH_RE.test(path) || path.startsWith('//') || path.includes('..') || path.includes('\\')) return false;
  return true;
}

export const CRED_ENV_RE = /^ERP_CRED_[A-Z0-9_]{1,60}$/;

/** Unknown field names in a fieldMap for a type (returns []). */
export function unknownMappedFields(type, fieldMap = {}) {
  const known = ERP_FIELDS[type] || [];
  return Object.keys(fieldMap).filter((k) => !known.includes(k));
}

/** Slot-based key so a scheduled sync is enqueued once per interval, even with several servers. */
export function scheduledSlot(now, intervalMinutes) {
  const ms = intervalMinutes * 60_000;
  const slot = Math.floor(now.getTime() / ms);
  return { slot, slotStart: new Date(slot * ms) };
}

/** Error text safe for logs and the UI: no query strings, credentials or long bodies. */
export function safeErrorMessage(message, secrets = []) {
  let s = String(message || '').replace(/https?:\/\/[^\s"']+/g, (u) => {
    try {
      const url = new URL(u);
      return `${url.origin}${url.pathname}`;
    } catch {
      return '[url]';
    }
  });
  for (const secret of secrets) if (secret && secret.length >= 4) s = s.split(secret).join('[redacted]');
  return s.slice(0, 300);
}
```

### `backend/src/services/erp/mockErpData.js`

**Purpose:** NEW. MOCK sample data (clearly labelled; includes deliberately invalid and duplicate items).

```javascript
/**
 * MOCK ERP sample data (Phase 8). Used by:
 *   - connections in "mock" mode (no network at all), and
 *   - scripts/mock-erp-server.js (a local REST server, to try the real REST client).
 *
 * This is NOT data from any real college ERP, and it does not imitate any vendor's API.
 * Dates are relative to "today" so the samples always look current. A few items are
 * deliberately broken (and one is duplicated) to show validation and duplicate handling.
 */

const pad = (n) => String(n).padStart(2, '0');
/** College-date string `days` from `now`, in DD-MM-YYYY (day-first, a common ERP format). */
function dayFirst(now, days) {
  const d = new Date(now.getTime() + days * 86400e3);
  return `${pad(d.getUTCDate())}-${pad(d.getUTCMonth() + 1)}-${d.getUTCFullYear()}`;
}
function iso(now, days) {
  const d = new Date(now.getTime() + days * 86400e3);
  return d.toISOString().slice(0, 10);
}

export const MOCK_PATHS = {
  exam: '/api/v1/exams',
  calendar: '/api/v1/academic-calendar',
  holiday: '/api/v1/holidays',
  placement: '/api/v1/placements',
  department: '/api/v1/departments',
  event: '/api/v1/events',
  announcement: '/api/v1/notices',
};

/** Sample items per type, in OUR field names (the mock needs no field mapping). */
export function mockItems(type, now = new Date()) {
  switch (type) {
    case 'exam':
      return [
        { externalId: 'EXM-2026-CSE-201', subject: 'Data Structures', courseCode: 'CS201', examType: 'Internal Examination', department: 'CSE', semester: 'III', date: dayFirst(now, 3), startTime: '10:00', endTime: '12:00', venue: 'Block A, Room 101' },
        { externalId: 'EXM-2026-ECE-305', subject: 'Signals and Systems', courseCode: 'EC305', examType: 'Internal Examination', department: 'ECE', semester: 'V', date: dayFirst(now, 4), startTime: '2:00 PM', endTime: '4:00 PM' },
        // deliberately invalid: impossible date
        { externalId: 'EXM-2026-ME-110', subject: 'Engineering Drawing', department: 'ME', date: '31-02-2027' },
      ];
    case 'calendar':
      return [
        { externalId: 'CAL-2026-SEM-END', title: 'Last instruction day of the odd semester', startDate: iso(now, 20), category: 'Academic' },
        { externalId: 'CAL-2027-SEM-START', title: 'Even semester classes begin', startDate: iso(now, 35), category: 'Academic' },
      ];
    case 'holiday':
      return [
        { externalId: 'HOL-2026-PONGAL', name: 'Sankranti / Pongal', date: iso(now, 25), endDate: iso(now, 27) },
        { externalId: 'HOL-2027-REPUBLIC', name: 'Republic Day', date: iso(now, 38) },
        // deliberate duplicate of the first holiday (same externalId) — imported once
        { externalId: 'HOL-2026-PONGAL', name: 'Sankranti / Pongal', date: iso(now, 25), endDate: iso(now, 27) },
      ];
    case 'placement':
      return [
        { externalId: 'PLC-2026-014', company: 'Example Infotech Pvt Ltd', role: 'Graduate Engineer Trainee', driveDate: iso(now, 10), registrationDeadline: iso(now, 6), eligibleDepartments: ['CSE', 'ECE'], eligibility: 'Final-year B.Tech, 60% aggregate, no active backlogs.', venue: 'Seminar Hall 2' },
        // deliberately invalid: deadline after the drive
        { externalId: 'PLC-2026-015', company: 'Sample Analytics', driveDate: iso(now, 12), registrationDeadline: iso(now, 14) },
      ];
    case 'department':
      return [
        { externalId: 'DEPT-CSE', code: 'CSE', name: 'Computer Science and Engineering', hod: 'Dr. A. Rao' },
        { externalId: 'DEPT-ECE', code: 'ECE', name: 'Electronics and Communication Engineering' },
        { externalId: 'DEPT-CIVIL', code: 'CIVIL', name: 'Civil Engineering' },
      ];
    case 'event':
      return [
        { externalId: 'EVT-2026-TECHFEST', title: 'Annual Technical Symposium', date: iso(now, 15), endDate: iso(now, 16), startTime: '09:30', venue: 'Main Auditorium', organizer: 'CSE Association', description: 'Paper presentations, project expo and coding contest.' },
        { externalId: 'EVT-2026-BLOOD', title: 'Blood Donation Camp', date: iso(now, 8), startTime: '9:00 AM', endTime: '1:00 PM', organizer: 'NSS Unit' },
      ];
    case 'announcement':
      return [
        { externalId: 'NTC-2026-118', title: 'Semester fee payment reminder', body: 'Students must pay the semester fee through the college portal before the due date shown there.', audience: 'students', validUntil: iso(now, 14) },
        { externalId: 'NTC-2026-119', title: 'Faculty development programme', body: 'Faculty members of ECE are invited to the FDP on signal processing tools.', audience: 'faculty', department: 'ECE', validFrom: iso(now, 1), validUntil: iso(now, 9) },
        // deliberately incomplete: no audience
        { externalId: 'NTC-2026-120', title: 'Library timings', body: 'The library will work extended hours.' },
      ];
    default:
      return [];
  }
}

/** Shape a mock HTTP response like a typical paginated REST API: { data: [...], meta }. */
export function mockResponse(type, now = new Date()) {
  const data = mockItems(type, now);
  return { data, meta: { count: data.length, source: 'CampusConnect MOCK ERP (sample data)' } };
}
```

### `backend/src/services/erp/erpClient.js`

**Purpose:** NEW. REST and mock adapters: URL/SSRF safety, auth headers, timeout, size limit, no redirects, retries.

```javascript
/**
 * ERP adapters (Phase 8): fetch the items of one endpoint.
 *
 *   MockErpAdapter — built-in sample data, no network. Results are always marked mock.
 *   RestErpAdapter — GET <baseUrl><path> with the connection's authentication, a timeout,
 *                    a response size limit, no redirects, JSON only, retries for temporary errors.
 *
 * Safety:
 *   - Only http(s) URLs; http only when ERP_ALLOW_HTTP=true (default outside production).
 *   - Never calls link-local / cloud metadata addresses; loopback only outside production;
 *     ERP_ALLOWED_HOSTS (if set) is an allow-list. Host names are resolved and checked.
 *   - Redirects are refused (they could point at an internal address).
 *   - Error messages are scrubbed of query strings and the secret before they leave here.
 */
import dns from 'node:dns/promises';
import net from 'node:net';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { extractItems, isSafePath, safeErrorMessage } from './erpPolicy.js';
import { mockResponse } from './mockErpData.js';

export class ErpError extends ApiError {
  constructor(status, code, message, { retryable = false, details } = {}) {
    super(status, code, message, details);
    this.retryable = retryable;
  }
}

// ---------------------------------------------------------------- URL safety

function ipBlocked(ip, { allowLoopback }) {
  const v4 = net.isIPv4(ip) ? ip : ip.startsWith('::ffff:') && net.isIPv4(ip.slice(7)) ? ip.slice(7) : null;
  if (v4) {
    const [a, b] = v4.split('.').map(Number);
    if (a === 169 && b === 254) return 'link-local / cloud metadata address';
    if (a === 0) return 'unspecified address';
    if (a === 127) return allowLoopback ? null : 'loopback address';
    if (a >= 224) return 'multicast/reserved address';
    return null;
  }
  const s = ip.toLowerCase();
  if (s === '::1') return allowLoopback ? null : 'loopback address';
  if (s === '::' || s.startsWith('fe80') || s.startsWith('ff')) return 'link-local/reserved address';
  if (s.startsWith('fd00:ec2')) return 'cloud metadata address';
  return null;
}

function hostAllowed(host, allowed) {
  if (!allowed.length) return true;
  return allowed.some((rule) => (rule.startsWith('*.') ? host.endsWith(rule.slice(1)) : host === rule));
}

/** Validate the base URL's shape (no network). Throws ErpError 400. */
export function assertBaseUrl(baseUrl, cfg = env.erp, isProduction = env.isProduction) {
  let url;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new ErpError(400, 'ERP_URL_INVALID', 'The ERP base URL is not a valid URL');
  }
  if (!['https:', 'http:'].includes(url.protocol)) throw new ErpError(400, 'ERP_URL_INVALID', 'Only http(s) ERP URLs are supported');
  if (url.protocol === 'http:' && !cfg.allowHttp) throw new ErpError(400, 'ERP_URL_INSECURE', 'Use https:// for the ERP (set ERP_ALLOW_HTTP=true only for a trusted campus network)');
  if (url.username || url.password) throw new ErpError(400, 'ERP_URL_INVALID', 'Do not put credentials in the URL; use the authentication settings');
  if (url.search || url.hash) throw new ErpError(400, 'ERP_URL_INVALID', 'The base URL must not contain ? or #; put query parameters in the endpoint path');
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!hostAllowed(host, cfg.allowedHosts)) throw new ErpError(400, 'ERP_HOST_NOT_ALLOWED', `Host ${host} is not in ERP_ALLOWED_HOSTS`);
  if (host === 'metadata.google.internal' || host === 'metadata') throw new ErpError(400, 'ERP_HOST_BLOCKED', 'This host is not allowed');
  if (net.isIP(host)) {
    const why = ipBlocked(host, { allowLoopback: !isProduction });
    if (why) throw new ErpError(400, 'ERP_HOST_BLOCKED', `The ERP URL points to a ${why}`);
  } else if (isProduction && (host === 'localhost' || host.endsWith('.localhost'))) {
    throw new ErpError(400, 'ERP_HOST_BLOCKED', 'localhost is not allowed in production');
  }
  return url;
}

async function assertResolvedHost(url, isProduction = env.isProduction) {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) return;
  let addrs;
  try {
    addrs = await dns.lookup(host, { all: true });
  } catch {
    throw new ErpError(502, 'ERP_UNREACHABLE', `Could not resolve the ERP host ${host}`, { retryable: true });
  }
  for (const a of addrs) {
    const why = ipBlocked(a.address, { allowLoopback: !isProduction });
    if (why) throw new ErpError(400, 'ERP_HOST_BLOCKED', `The ERP host resolves to a ${why}`);
  }
}

export function buildUrl(baseUrl, path) {
  if (!isSafePath(path)) throw new ErpError(400, 'ERP_PATH_INVALID', 'Endpoint paths must start with "/" and stay on the ERP server');
  const base = assertBaseUrl(baseUrl);
  const joined = new URL(base.toString().replace(/\/+$/, '') + path);
  if (joined.origin !== base.origin) throw new ErpError(400, 'ERP_PATH_INVALID', 'Endpoint path leaves the ERP server');
  return joined;
}

// ---------------------------------------------------------------- authentication

/** Headers for the connection's auth. `secret` is the decrypted credential (never logged). */
export function authHeaders(auth, secret) {
  switch (auth?.type) {
    case 'api_key_header':
      return { [auth.headerName || 'X-API-Key']: secret };
    case 'bearer':
      return { Authorization: `Bearer ${secret}` };
    case 'basic':
      return { Authorization: `Basic ${Buffer.from(`${auth.username}:${secret}`).toString('base64')}` };
    default:
      return {};
  }
}

// ---------------------------------------------------------------- adapters

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function readLimited(res, maxBytes) {
  const declared = Number(res.headers.get('content-length') || 0);
  if (declared > maxBytes) throw new ErpError(502, 'ERP_RESPONSE_TOO_LARGE', `The ERP response is larger than ${maxBytes} bytes`);
  const reader = res.body?.getReader?.();
  if (!reader) return Buffer.from(await res.arrayBuffer());
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new ErpError(502, 'ERP_RESPONSE_TOO_LARGE', `The ERP response is larger than ${maxBytes} bytes`);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export class RestErpAdapter {
  /**
   * @param conn connection document (plain object ok)
   * @param secret decrypted credential or ''
   */
  constructor(conn, secret, { fetchImpl = globalThis.fetch, cfg = env.erp } = {}) {
    this.conn = conn;
    this.secret = secret || '';
    this.fetch = fetchImpl;
    this.cfg = cfg;
    this.mock = false;
  }

  async getJson(path) {
    const url = buildUrl(this.conn.baseUrl, path);
    await assertResolvedHost(url);
    const headers = { Accept: 'application/json', 'User-Agent': 'CampusConnect-ERP-Sync/1', ...authHeaders(this.conn.auth, this.secret) };
    let lastErr;
    for (let attempt = 0; attempt <= this.cfg.maxRetries; attempt += 1) {
      if (attempt) await sleep(Math.min(250 * 2 ** attempt, 2000));
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), this.cfg.timeoutMs);
      const started = Date.now();
      try {
        const res = await this.fetch(url, { method: 'GET', headers, redirect: 'manual', signal: ctrl.signal });
        if (res.status >= 300 && res.status < 400) throw new ErpError(502, 'ERP_REDIRECT_BLOCKED', `The ERP answered with a redirect (${res.status}); use the final URL`);
        if (res.status === 401 || res.status === 403) throw new ErpError(502, 'ERP_AUTH_FAILED', `The ERP rejected the credentials (${res.status})`);
        if (res.status === 404) throw new ErpError(502, 'ERP_ENDPOINT_NOT_FOUND', `The ERP has no endpoint ${url.pathname} (404)`);
        if (res.status === 429) throw new ErpError(503, 'ERP_RATE_LIMITED', 'The ERP is limiting requests (429); try later', { retryable: true });
        if (res.status >= 500) throw new ErpError(502, 'ERP_SERVER_ERROR', `The ERP returned an error (${res.status})`, { retryable: true });
        if (!res.ok) throw new ErpError(502, 'ERP_REQUEST_FAILED', `The ERP returned status ${res.status}`);
        const buf = await readLimited(res, this.cfg.maxResponseBytes);
        let body;
        try {
          body = JSON.parse(buf.toString('utf8'));
        } catch {
          throw new ErpError(502, 'ERP_INVALID_RESPONSE', 'The ERP did not return valid JSON');
        }
        return { body, latencyMs: Date.now() - started, status: res.status };
      } catch (err) {
        lastErr =
          err instanceof ErpError
            ? err
            : err?.name === 'AbortError'
              ? new ErpError(504, 'ERP_TIMEOUT', `The ERP did not answer within ${this.cfg.timeoutMs} ms`, { retryable: true })
              : new ErpError(502, 'ERP_UNREACHABLE', `Could not reach the ERP: ${safeErrorMessage(err?.cause?.code || err?.message, [this.secret])}`, { retryable: true });
        if (!lastErr.retryable) break;
      } finally {
        clearTimeout(timer);
      }
    }
    lastErr.message = safeErrorMessage(lastErr.message, [this.secret]);
    throw lastErr;
  }

  async fetchItems(endpoint) {
    const { body } = await this.getJson(endpoint.path);
    const found = extractItems(body, endpoint.itemsPath);
    if (!found.ok) throw new ErpError(502, 'ERP_INVALID_RESPONSE', found.message);
    if (found.items.length > this.cfg.maxRecordsPerEndpoint) {
      throw new ErpError(502, 'ERP_TOO_MANY_RECORDS', `The endpoint returned ${found.items.length} records (limit ${this.cfg.maxRecordsPerEndpoint}); filter it at the ERP (for example by term)`);
    }
    return found.items;
  }

  /** Connection test: one GET to testPath (or the first enabled endpoint). */
  async test() {
    const ep = (this.conn.endpoints || []).find((e) => e.enabled);
    const path = this.conn.testPath || ep?.path;
    if (!path) throw new ErpError(400, 'ERP_NO_ENDPOINTS', 'Add at least one endpoint (or a test path) before testing');
    const { body, latencyMs, status } = await this.getJson(path);
    let sample = null;
    if (!this.conn.testPath && ep) {
      const found = extractItems(body, ep.itemsPath);
      sample = found.ok ? { type: ep.type, items: found.items.length } : { type: ep.type, items: null, problem: found.message };
    }
    return { ok: true, mock: false, latencyMs, status, path, sample };
  }
}

export class MockErpAdapter {
  constructor(conn, { now = () => new Date() } = {}) {
    this.conn = conn;
    this.now = now;
    this.mock = true;
  }

  #scenario() {
    if (this.conn.mockScenario === 'auth_error') throw new ErpError(502, 'ERP_AUTH_FAILED', 'MOCK: simulated credential rejection (401)');
    if (this.conn.mockScenario === 'server_error') throw new ErpError(502, 'ERP_SERVER_ERROR', 'MOCK: simulated ERP server error (503)', { retryable: true });
  }

  async fetchItems(endpoint) {
    this.#scenario();
    return mockResponse(endpoint.type, this.now()).data;
  }

  async test() {
    this.#scenario();
    return { ok: true, mock: true, latencyMs: 0, status: 200, path: '(built-in sample data)', sample: null };
  }
}

export function createAdapter(conn, secret, opts = {}) {
  return conn.mode === 'mock' ? new MockErpAdapter(conn, opts) : new RestErpAdapter(conn, secret, opts);
}
```

### `backend/src/services/erp/erpConnectionService.js`

**Purpose:** NEW. Connections, credentials, connection tests, dashboard, secret-free DTOs.

```javascript
/**
 * ERP connections (Phase 8): create/update/archive, credentials, connection tests, dashboard.
 * Secrets: written once (encrypted) or referenced by environment-variable name; never returned.
 */
import { ERP_DATA_TYPES } from '../../config/constants.js';
import { env } from '../../config/env.js';
import { Announcement, ErpConnection, ErpRecord, ErpSyncRun } from '../../models/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { decryptSecret, encryptSecret, parseKey } from '../../utils/secretBox.js';
import { recordAudit } from '../auditService.js';
import { ErpError, assertBaseUrl, createAdapter } from './erpClient.js';
import { CRED_ENV_RE, ERP_FIELDS, isSafePath, safeErrorMessage, unknownMappedFields } from './erpPolicy.js';
import { MOCK_PATHS } from './mockErpData.js';

export const encryptionAvailable = () => Boolean(parseKey(env.erp.encryptionKey));

/** Names (never values) of ERP_CRED_* variables present on the server. */
export function availableCredentialEnvs() {
  return Object.keys(process.env).filter((k) => CRED_ENV_RE.test(k) && process.env[k]).sort();
}

// ---------------------------------------------------------------- DTO

function connectionState(c) {
  if (!c.isActive) return 'inactive';
  if (c.mode === 'mock') return c.lastTest?.ok === false || c.lastSyncStatus === 'failed' ? 'mock_error' : 'mock';
  if (c.lastSyncStatus === 'failed' || c.lastTest?.ok === false) return 'error';
  if (c.liveVerifiedAt && c.lastTest?.ok) return 'connected';
  return 'not_verified';
}

function credentialInfo(c) {
  const a = c.auth || {};
  if (c.mode === 'mock' || a.type === 'none') return { source: 'none', available: true };
  if (a.credentialEnv) return { source: 'env', available: Boolean(process.env[a.credentialEnv]) };
  if (a.secretUpdatedAt) return { source: 'stored', available: encryptionAvailable() };
  return { source: 'missing', available: false };
}

export function toConnectionDTO(c) {
  const o = typeof c.toObject === 'function' ? c.toObject() : c;
  const cred = credentialInfo(o);
  return {
    _id: o._id,
    name: o.name,
    mode: o.mode,
    vendor: o.vendor,
    baseUrl: o.mode === 'mock' ? '' : o.baseUrl,
    testPath: o.testPath,
    auth: {
      type: o.auth?.type || 'none',
      headerName: o.auth?.headerName || 'X-API-Key',
      username: o.auth?.username || '',
      credentialEnv: o.auth?.credentialEnv || '',
      hasStoredSecret: Boolean(o.auth?.secretUpdatedAt) && !o.auth?.credentialEnv,
      secretUpdatedAt: o.auth?.secretUpdatedAt || null,
      credentialSource: cred.source,
      credentialAvailable: cred.available,
    },
    endpoints: (o.endpoints || []).map((e) => ({
      type: e.type,
      path: e.path,
      enabled: e.enabled,
      itemsPath: e.itemsPath || '',
      fieldMap: e.fieldMap instanceof Map ? Object.fromEntries(e.fieldMap) : e.fieldMap || {},
    })),
    syncIntervalMinutes: o.syncIntervalMinutes,
    autoDraftTypes: o.autoDraftTypes || [],
    translateToTelugu: Boolean(o.translateToTelugu),
    mockScenario: o.mockScenario,
    isActive: o.isActive,
    archivedAt: o.archivedAt,
    lastTest: o.lastTest,
    liveVerifiedAt: o.liveVerifiedAt,
    verifiedLive: o.mode === 'rest' && Boolean(o.liveVerifiedAt) && o.lastTest?.ok === true,
    state: connectionState(o),
    lastSyncAt: o.lastSyncAt,
    lastSyncStatus: o.lastSyncStatus,
    lastSuccessfulSyncAt: o.lastSuccessfulSyncAt,
    consecutiveFailures: o.consecutiveFailures,
    syncing: Boolean(o.syncLock?.until && new Date(o.syncLock.until) > new Date()),
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
  };
}

// ---------------------------------------------------------------- credentials

/** Decrypt / read the credential for a connection loaded with +auth.encryptedSecret. */
export function resolveSecret(c) {
  const a = c.auth || {};
  if (c.mode === 'mock' || !a.type || a.type === 'none') return '';
  if (a.credentialEnv) {
    const v = process.env[a.credentialEnv];
    if (!v) throw new ErpError(400, 'ERP_CREDENTIAL_MISSING', `The server environment variable ${a.credentialEnv} is not set`);
    return v;
  }
  if (a.encryptedSecret?.data) {
    try {
      return decryptSecret(a.encryptedSecret, env.erp.encryptionKey);
    } catch {
      throw new ErpError(500, 'ERP_CREDENTIAL_UNREADABLE', 'The stored ERP credential cannot be decrypted (was ERP_ENCRYPTION_KEY changed?). Enter it again.');
    }
  }
  throw new ErpError(400, 'ERP_CREDENTIAL_MISSING', 'No credential is configured for this ERP connection');
}

export const loadWithSecret = (id) => ErpConnection.findById(id).select('+auth.encryptedSecret');

// ---------------------------------------------------------------- create / update

const defaultMockEndpoints = () => ERP_DATA_TYPES.map((type) => ({ type, path: MOCK_PATHS[type], enabled: true, itemsPath: '', fieldMap: {} }));

function checkEndpoints(endpoints) {
  const errors = [];
  const seen = new Set();
  endpoints.forEach((e, i) => {
    if (seen.has(e.type)) errors.push({ field: `endpoints.${i}.type`, message: `Only one ${e.type} endpoint is allowed` });
    seen.add(e.type);
    if (!isSafePath(e.path)) errors.push({ field: `endpoints.${i}.path`, message: 'Must start with "/" and stay on the ERP server (no "..", no full URLs)' });
    const unknown = unknownMappedFields(e.type, e.fieldMap || {});
    if (unknown.length) errors.push({ field: `endpoints.${i}.fieldMap`, message: `Unknown field(s) for ${e.type}: ${unknown.join(', ')}. Known: ${ERP_FIELDS[e.type].join(', ')}` });
  });
  if (errors.length) throw new ApiError(400, 'VALIDATION_ERROR', 'Check the ERP endpoints', errors);
}

/** Apply a validated body (create or update) to a connection document. Returns changed field names. */
function applyConfig(conn, body, { isNew }) {
  const changed = [];
  const set = (path, value) => {
    if (value === undefined) return;
    const before = JSON.stringify(conn.get(path));
    conn.set(path, value);
    if (JSON.stringify(conn.get(path)) !== before) changed.push(path);
  };
  set('name', body.name);
  set('mode', body.mode);
  set('vendor', body.vendor);
  set('baseUrl', body.baseUrl);
  set('testPath', body.testPath);
  if (body.auth) {
    set('auth.type', body.auth.type);
    set('auth.headerName', body.auth.headerName);
    set('auth.username', body.auth.username);
    if (body.auth.credentialEnv !== undefined) {
      set('auth.credentialEnv', body.auth.credentialEnv);
      if (body.auth.credentialEnv) {
        conn.set('auth.encryptedSecret', null);
        conn.set('auth.secretUpdatedAt', null);
      }
    }
    if (body.auth.secret) {
      if (!encryptionAvailable()) {
        throw new ApiError(400, 'ERP_ENCRYPTION_UNAVAILABLE', 'Set ERP_ENCRYPTION_KEY on the server to store secrets, or use an ERP_CRED_* environment variable', [{ field: 'auth.secret', message: 'Encryption key not configured' }]);
      }
      conn.set('auth.encryptedSecret', encryptSecret(body.auth.secret, env.erp.encryptionKey));
      conn.set('auth.secretUpdatedAt', new Date());
      conn.set('auth.credentialEnv', '');
      changed.push('auth.secret');
    } else if (body.auth.clearSecret) {
      conn.set('auth.encryptedSecret', null);
      conn.set('auth.secretUpdatedAt', null);
      changed.push('auth.secret');
    }
  }
  if (body.endpoints !== undefined) {
    checkEndpoints(body.endpoints);
    set('endpoints', body.endpoints);
  }
  if (isNew && conn.mode === 'mock' && !conn.endpoints.length) conn.set('endpoints', defaultMockEndpoints());
  set('syncIntervalMinutes', body.syncIntervalMinutes);
  set('autoDraftTypes', body.autoDraftTypes);
  set('translateToTelugu', body.translateToTelugu);
  set('mockScenario', body.mockScenario);
  set('isActive', body.isActive);

  if (conn.mode === 'rest') {
    if (!conn.baseUrl) throw new ApiError(400, 'VALIDATION_ERROR', 'A REST connection needs the ERP base URL', [{ field: 'baseUrl', message: 'Required' }]);
    assertBaseUrl(conn.baseUrl);
    if (!conn.endpoints.length) throw new ApiError(400, 'VALIDATION_ERROR', 'Add at least one ERP endpoint', [{ field: 'endpoints', message: 'Required' }]);
    const a = conn.auth;
    if (a.type !== 'none' && !a.credentialEnv && !a.secretUpdatedAt) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Choose where the ERP credential comes from', [{ field: 'auth', message: 'Enter the secret (stored encrypted) or the name of an ERP_CRED_* environment variable' }]);
    }
    if (a.type === 'basic' && !a.username) throw new ApiError(400, 'VALIDATION_ERROR', 'Basic authentication needs a username', [{ field: 'auth.username', message: 'Required' }]);
  }
  if (conn.syncIntervalMinutes && conn.syncIntervalMinutes < env.erp.minSyncIntervalMinutes) {
    throw new ApiError(400, 'VALIDATION_ERROR', `Scheduled sync must be at least every ${env.erp.minSyncIntervalMinutes} minutes (or 0 for manual)`, [{ field: 'syncIntervalMinutes', message: 'Too frequent' }]);
  }
  // Anything that changes WHERE or HOW we connect invalidates an earlier live verification.
  if (!isNew && changed.some((f) => ['mode', 'baseUrl', 'testPath', 'auth.type', 'auth.headerName', 'auth.username', 'auth.credentialEnv', 'auth.secret'].includes(f))) {
    conn.set('liveVerifiedAt', null);
    conn.set('lastTest', { at: null, ok: null, code: '', message: 'Settings changed — test the connection again', latencyMs: null });
  }
  return changed;
}

export async function listConnections({ includeArchived = false } = {}) {
  const rows = await ErpConnection.find(includeArchived ? {} : { archivedAt: null }).sort({ createdAt: 1 }).lean();
  return rows.map(toConnectionDTO);
}

export async function getConnection(id) {
  const c = await ErpConnection.findById(id).lean();
  if (!c) throw ApiError.notFound('ERP connection not found');
  return toConnectionDTO(c);
}

function duplicateName(err) {
  if (err?.code === 11000) throw new ApiError(409, 'DUPLICATE_NAME', 'Another ERP connection already has this name', [{ field: 'name', message: 'Already used' }]);
  throw err;
}

export async function createConnection(user, body, req) {
  const conn = new ErpConnection({ name: body.name, mode: body.mode || 'mock', createdBy: user.id, updatedBy: user.id });
  applyConfig(conn, body, { isNew: true });
  await conn.save().catch(duplicateName);
  await recordAudit(req, {
    action: 'erp.connection.create',
    entityType: 'ErpConnection',
    entityId: conn._id,
    message: `Created ERP connection "${conn.name}" (${conn.mode === 'mock' ? 'MOCK sample data' : 'REST'})`,
    metadata: { mode: conn.mode, endpoints: conn.endpoints.map((e) => e.type), credentialSource: credentialInfo(conn).source },
  });
  return toConnectionDTO(conn);
}

export async function updateConnection(user, id, body, req) {
  const conn = await loadWithSecret(id);
  if (!conn || conn.archivedAt) throw ApiError.notFound('ERP connection not found');
  const changed = applyConfig(conn, body, { isNew: false });
  conn.updatedBy = user.id;
  await conn.save().catch(duplicateName);
  await recordAudit(req, {
    action: 'erp.connection.update',
    entityType: 'ErpConnection',
    entityId: conn._id,
    message: `Updated ERP connection "${conn.name}"`,
    metadata: { changed }, // field NAMES only — never values or secrets
  });
  return toConnectionDTO(conn);
}

export async function archiveConnection(user, id, req) {
  const conn = await ErpConnection.findById(id);
  if (!conn || conn.archivedAt) throw ApiError.notFound('ERP connection not found');
  conn.isActive = false;
  conn.archivedAt = new Date();
  conn.updatedBy = user.id;
  conn.set('auth.encryptedSecret', null);
  conn.set('auth.secretUpdatedAt', null);
  await conn.save();
  await recordAudit(req, { action: 'erp.connection.archive', entityType: 'ErpConnection', entityId: conn._id, message: `Archived ERP connection "${conn.name}" (stored secret erased; imported records kept)` });
  return toConnectionDTO(conn);
}

// ---------------------------------------------------------------- connection test

/**
 * Test a saved connection ({ connectionId }) or unsaved settings ({ config }).
 * Only a successful test of a saved REST connection marks it as a verified LIVE ERP.
 */
export async function testConnection(user, { connectionId, config }, req, { fetchImpl } = {}) {
  let conn;
  let secret = '';
  let saved = null;
  if (connectionId) {
    saved = await loadWithSecret(connectionId);
    if (!saved || saved.archivedAt) throw ApiError.notFound('ERP connection not found');
    conn = saved.toObject();
  } else {
    conn = { mode: config.mode || 'rest', baseUrl: config.baseUrl || '', testPath: config.testPath || '', auth: { type: 'none', headerName: 'X-API-Key', username: '', ...(config.auth || {}) }, endpoints: config.endpoints || [], mockScenario: config.mockScenario || 'normal' };
    if (conn.mode === 'rest') {
      if (!conn.baseUrl) throw new ApiError(400, 'VALIDATION_ERROR', 'Enter the ERP base URL', [{ field: 'baseUrl', message: 'Required' }]);
      assertBaseUrl(conn.baseUrl);
      if (conn.endpoints.length) checkEndpoints(conn.endpoints);
    }
  }
  const started = new Date();
  let result;
  try {
    if (connectionId) secret = resolveSecret(saved);
    else if (conn.mode === 'rest' && conn.auth.type !== 'none') {
      if (config.auth?.secret) secret = config.auth.secret;
      else if (config.auth?.credentialEnv) secret = resolveSecret({ mode: 'rest', auth: { type: conn.auth.type, credentialEnv: config.auth.credentialEnv } });
      else throw new ErpError(400, 'ERP_CREDENTIAL_MISSING', 'Enter the secret or an ERP_CRED_* variable name to test');
    }
    const adapter = createAdapter(conn, secret, fetchImpl ? { fetchImpl } : {});
    const r = await adapter.test();
    result = { ...r, code: 'OK', message: r.mock ? 'MOCK connection works (built-in sample data — not a real ERP)' : `Connected to the ERP (${r.status}) in ${r.latencyMs} ms` };
  } catch (err) {
    if (!(err instanceof ApiError)) throw err;
    if (err.statusCode === 400 && !String(err.code).startsWith('ERP_CREDENTIAL')) throw err; // configuration error: answer 400
    result = { ok: false, mock: conn.mode === 'mock', code: err.code, message: safeErrorMessage(err.message, [secret]), latencyMs: null };
  }
  if (saved) {
    saved.lastTest = { at: started, ok: result.ok, code: result.code, message: result.message, latencyMs: result.latencyMs ?? null };
    if (saved.mode === 'rest') saved.liveVerifiedAt = result.ok ? started : null;
    await saved.save();
  }
  await recordAudit(req, {
    action: 'erp.connection.test',
    entityType: 'ErpConnection',
    entityId: saved?._id || null,
    outcome: result.ok ? 'success' : 'failure',
    message: `${saved ? `Tested "${saved.name}"` : 'Tested unsaved ERP settings'}: ${result.ok ? 'OK' : result.code}`,
    metadata: { mode: conn.mode, code: result.code, latencyMs: result.latencyMs ?? null },
  });
  return { ...result, verifiedLive: Boolean(saved && saved.mode === 'rest' && result.ok), connection: saved ? toConnectionDTO(saved) : null };
}

// ---------------------------------------------------------------- dashboard

export async function dashboard() {
  const [connections, recordAgg, runAgg, pendingDrafts, awaitingApproval, recentRuns, invalid, changed] = await Promise.all([
    ErpConnection.find({ archivedAt: null }).sort({ createdAt: 1 }).lean(),
    ErpRecord.aggregate([{ $match: { status: { $ne: 'removed' } } }, { $group: { _id: '$type', count: { $sum: 1 } } }]),
    ErpSyncRun.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Announcement.countDocuments({ 'erpSource.record': { $type: 'objectId' }, status: 'draft' }),
    Announcement.countDocuments({ 'erpSource.record': { $type: 'objectId' }, status: 'pending' }),
    ErpSyncRun.find().sort({ startedAt: -1 }).limit(10).populate('connection', 'name mode').populate('triggeredBy', 'name').lean(),
    ErpRecord.countDocuments({ status: 'invalid' }),
    ErpRecord.countDocuments({ changedSinceDraft: true }),
  ]);
  const runs = Object.fromEntries(runAgg.map((r) => [r._id, r.count]));
  const byType = Object.fromEntries(ERP_DATA_TYPES.map((t) => [t, 0]));
  for (const r of recordAgg) byType[r._id] = r.count;
  const lastSyncAt = connections.map((c) => c.lastSyncAt).filter(Boolean).sort((a, b) => b - a)[0] || null;
  return {
    connections: connections.map(toConnectionDTO),
    totals: {
      importedRecords: Object.values(byType).reduce((a, b) => a + b, 0),
      byType,
      invalidRecords: invalid,
      changedSinceDraft: changed,
      successfulSyncs: runs.success || 0,
      partialSyncs: runs.partial || 0,
      failedSyncs: runs.failed || 0,
      runningSyncs: runs.running || 0,
      pendingDrafts,
      awaitingApproval,
      lastSyncAt,
    },
    recentRuns: recentRuns.map(toRunDTO),
    environment: {
      encryptionAvailable: encryptionAvailable(),
      credentialEnvs: availableCredentialEnvs(),
      scheduledSyncEnabled: env.erp.syncEnabled && env.schedulerEnabled,
      minSyncIntervalMinutes: env.erp.minSyncIntervalMinutes,
    },
  };
}

export function toRunDTO(r) {
  return {
    _id: r._id,
    connection: r.connection && typeof r.connection === 'object' && r.connection.name ? { _id: r.connection._id, name: r.connection.name, mode: r.connection.mode } : r.connection,
    mode: r.mode,
    trigger: r.trigger,
    status: r.status,
    triggeredBy: r.triggeredBy && typeof r.triggeredBy === 'object' && r.triggeredBy.name ? { _id: r.triggeredBy._id, name: r.triggeredBy.name } : r.triggeredBy,
    attempt: r.attempt,
    startedAt: r.startedAt,
    finishedAt: r.finishedAt,
    durationMs: r.durationMs,
    counts: r.counts,
    perType: r.perType,
    failures: r.failures,
    message: r.message,
  };
}
```

### `backend/src/services/erp/erpSyncService.js`

**Purpose:** NEW. Sync engine, duplicate prevention, removal marking, auto-drafts, history, notifications, scheduled sync + recovery on the Phase 6 queue.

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
import { loadWithSecret, resolveSecret, toRunDTO } from './erpConnectionService.js';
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

### `backend/src/services/erp/erpDraftService.js`

**Purpose:** NEW. Record → announcement DRAFT via the normal announcement service (optional Telugu via Phase 7 AI); records listing/detail.

```javascript
/**
 * ERP record → announcement DRAFT (Phase 8).
 *
 * The draft is created through the normal announcement service (same validation, screen
 * permissions, duplicate checks and audit), always with status "draft". It is never submitted,
 * approved or published here: a person reviews it and submits it for the Principal's approval.
 *
 * Optional Telugu: the existing Phase 7 AI module translates the English text. The draft is then
 * marked AI-generated, so the Phase 7 rule applies: it cannot be submitted until a person
 * confirms they reviewed the translation. If the AI is unavailable, an English-only draft is made.
 */
import { env } from '../../config/env.js';
import { Announcement, Department, ErpConnection, ErpRecord, Screen } from '../../models/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { toZonedInputValue } from '../../utils/datetime.js';
import { createAnnouncementSchema } from '../../validation/announcementSchemas.js';
import { aiStatus, translateAnnouncement } from '../ai/aiService.js';
import { createAnnouncement, getAnnouncement } from '../announcementService.js';
import { recordAudit } from '../auditService.js';
import { buildDraft, isStillRelevant } from './erpPolicy.js';
import { ERP_ANNOUNCEABLE_TYPES } from '../../config/constants.js';

const BOTH = '  •  ';
const LIVE_STATUSES = ['draft', 'pending', 'approved', 'scheduled', 'published'];

/** Next quarter hour in college time, as "YYYY-MM-DDTHH:mm" (a display window default, not a fact). */
function nextQuarter(now) {
  const t = new Date(Math.ceil((now.getTime() + 60_000) / 900_000) * 900_000);
  return toZonedInputValue(t, env.collegeTimezone);
}

async function loadRecord(id) {
  const rec = await ErpRecord.findById(id).populate('connection', 'name mode isActive archivedAt').populate('announcement', 'title status');
  if (!rec) throw ApiError.notFound('Imported record not found');
  return rec;
}

/** Departments and active screens for the record's department codes. */
async function resolveTargets(codes) {
  if (!codes?.length) return { departments: [], screens: [], unknownCodes: [] };
  const depts = await Department.find({ code: { $in: codes } }).select('_id code name').lean();
  const found = new Set(depts.map((d) => d.code));
  const screens = depts.length ? await Screen.find({ departments: { $in: depts.map((d) => d._id) }, isActive: true }).select('_id name code').lean() : [];
  return { departments: depts, screens, unknownCodes: codes.filter((c) => !found.has(c)) };
}

/** What a draft from this record would look like (no AI call, nothing saved). */
export async function previewDraft(recordId, { now = new Date() } = {}) {
  const rec = await loadRecord(recordId);
  return { record: rec, ...(await draftParts(rec, now)) };
}

async function draftParts(rec, now) {
  const problems = [];
  if (!ERP_ANNOUNCEABLE_TYPES.includes(rec.type)) return { eligible: false, problems: ['Department records are reference data and do not become announcements'], draft: null };
  if (rec.status === 'invalid') return { eligible: false, problems: ['The ERP data for this record is invalid; fix it in the ERP and sync again'], draft: null };
  if (rec.status === 'removed') problems.push('The ERP no longer lists this record');
  if (rec.ignored) problems.push('This record is marked as ignored');
  const draft = buildDraft(rec.type, rec.data, { mock: rec.connection?.mode === 'mock' });
  const nowInput = toZonedInputValue(now, env.collegeTimezone);
  if (!isStillRelevant(rec.type, rec.data, nowInput)) problems.push('This record is already in the past');
  const targets = await resolveTargets(draft.departmentCodes);
  if (targets.unknownCodes.length) draft.missing.push(`No department with code ${targets.unknownCodes.join(', ')} in CampusConnect`);
  if (!targets.screens.length) draft.missing.push('LED screens (none matched the department — choose them before submitting)');
  if (!draft.endAt) draft.missing.push('End date and time');
  const existing = rec.announcement && LIVE_STATUSES.includes(rec.announcement.status) && rec.draftedVersion === rec.version ? rec.announcement : null;
  if (existing) problems.push(`An announcement already exists for this version ("${existing.title}", ${existing.status})`);
  return {
    eligible: problems.length === 0,
    problems,
    draft: { ...draft, startAt: nextQuarter(now), departments: targets.departments, screens: targets.screens },
  };
}

/**
 * Create the draft. `overrides` may set targetScreens, startAt, endAt, audience, translate.
 * @param user req.user-shaped object (must be allowed to create announcements)
 */
export async function createDraftFromRecord(user, recordId, overrides = {}, req = null, { auto = false, now = new Date() } = {}) {
  const rec = await loadRecord(recordId);
  if (!rec.connection || rec.connection.archivedAt) throw new ApiError(409, 'ERP_CONNECTION_ARCHIVED', 'The connection of this record was archived');
  const { eligible, problems, draft } = await draftParts(rec, now);
  if (!draft) throw new ApiError(422, 'ERP_RECORD_NOT_ELIGIBLE', problems[0]);
  if (!eligible) {
    const code = problems.some((p) => p.startsWith('An announcement already exists')) ? 'ERP_DRAFT_EXISTS' : problems.some((p) => p.includes('in the past')) ? 'ERP_RECORD_EXPIRED' : 'ERP_RECORD_NOT_ELIGIBLE';
    throw new ApiError(code === 'ERP_DRAFT_EXISTS' ? 409 : 422, code, problems.join('. '));
  }
  const mock = rec.connection.mode === 'mock';

  const body = {
    title: draft.title,
    description: draft.description,
    category: draft.category,
    priority: 'normal',
    contentType: 'scrolling_text',
    content: { text: draft.displayText },
    targetScreens: (overrides.targetScreens ?? draft.screens.map((s) => s._id)).map(String),
    startAt: overrides.startAt ?? draft.startAt,
    endAt: overrides.endAt ?? draft.endAt ?? null,
    audience: overrides.audience ?? draft.audience,
    targetDepartments: draft.departments.map((d) => String(d._id)),
    originalText: `ERP ${rec.type} ${rec.externalId}`,
    primaryLanguage: 'en',
    languageVersions: { en: { title: draft.title, description: draft.description, displayText: draft.displayText }, te: null },
  };

  const warnings = [...draft.missing];
  if (overrides.translate) {
    if (!aiStatus().enabled) warnings.push('Telugu not added: the AI assistant is not configured');
    else {
      try {
        const t = await translateAnnouncement({ title: draft.title, description: draft.description, displayText: draft.displayText, from: 'en', to: 'te' });
        const te = t.version;
        body.languageVersions.te = { title: te.title, description: te.description || '', displayText: te.displayText || '' };
        body.primaryLanguage = 'both';
        body.content.text = `${draft.displayText}${BOTH}${te.displayText || te.title}`.slice(0, 1000);
        body.generatedByAI = true; // Phase 7 rule: a person must confirm the translation before submitting
        body.aiGeneration = {
          provider: t.meta?.provider || 'ai',
          model: t.meta?.model || '',
          promptVersion: t.meta?.promptVersion || '',
          inputMode: 'text',
          inputLanguage: 'en',
          warnings: (t.warnings || []).map((w) => w.message || String(w)).slice(0, 30),
          missingInformation: draft.missing.slice(0, 10),
        };
        warnings.push(...(t.warnings || []).map((w) => `Telugu: ${w.message || w}`));
      } catch (err) {
        warnings.push(`Telugu not added: ${err.message}`);
      }
    }
  }

  const parsed = createAnnouncementSchema.parse(body);
  const erpSource = { connection: rec.connection._id, record: rec._id, type: rec.type, externalId: rec.externalId, version: rec.version, mock, importedAt: rec.firstSeenAt };
  let ann;
  try {
    ann = await createAnnouncement(user, parsed, req, { erpSource });
  } catch (err) {
    if (err?.code === 11000) throw new ApiError(409, 'ERP_DRAFT_EXISTS', 'A draft for this record version was just created');
    throw err;
  }
  await ErpRecord.updateOne({ _id: rec._id }, { $set: { announcement: ann._id, draftedVersion: rec.version, changedSinceDraft: false, status: 'draft_created' } });
  await recordAudit(req, {
    action: 'erp.record.draft',
    entityType: 'ErpRecord',
    entityId: rec._id,
    actor: user.id,
    message: `${auto ? 'Automatic' : 'Manual'} draft "${ann.title}" from ERP ${rec.type} ${rec.externalId} (v${rec.version}${mock ? ', MOCK' : ''})`,
    metadata: { announcement: String(ann._id), connection: String(rec.connection._id), translated: Boolean(body.generatedByAI), auto },
  });
  return { announcement: ann, warnings };
}

export async function setIgnored(user, recordId, ignored, req) {
  const rec = await ErpRecord.findByIdAndUpdate(recordId, { $set: { ignored: Boolean(ignored) } }, { new: true });
  if (!rec) throw ApiError.notFound('Imported record not found');
  await recordAudit(req, { action: ignored ? 'erp.record.ignore' : 'erp.record.unignore', entityType: 'ErpRecord', entityId: rec._id, message: `${ignored ? 'Ignored' : 'Restored'} ERP ${rec.type} ${rec.externalId}` });
  return rec;
}

// ---------------------------------------------------------------- listing

export function toRecordDTO(r) {
  const o = typeof r.toObject === 'function' ? r.toObject() : r;
  return {
    _id: o._id,
    connection: o.connection?.name ? { _id: o.connection._id, name: o.connection.name, mode: o.connection.mode } : o.connection,
    type: o.type,
    externalId: o.externalId,
    version: o.version,
    data: o.data,
    status: o.status,
    validationErrors: o.validationErrors || [],
    department: o.department?.code ? { _id: o.department._id, code: o.department.code, name: o.department.name } : o.department,
    ignored: o.ignored,
    announcement: o.announcement?.title ? { _id: o.announcement._id, title: o.announcement.title, status: o.announcement.status } : o.announcement,
    draftedVersion: o.draftedVersion,
    changedSinceDraft: o.changedSinceDraft,
    firstSeenAt: o.firstSeenAt,
    lastSeenAt: o.lastSeenAt,
  };
}

const POP = [
  { path: 'connection', select: 'name mode' },
  { path: 'department', select: 'code name' },
  { path: 'announcement', select: 'title status' },
];

export async function listRecords({ connection, type, status, q, changed, page = 1, limit = 25 }) {
  const filter = {};
  if (connection) filter.connection = connection;
  if (type) filter.type = type;
  if (status === 'ignored') filter.ignored = true;
  else if (status) filter.status = status;
  if (changed) filter.changedSinceDraft = true;
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ externalId: rx }, { 'data.title': rx }, { 'data.subject': rx }, { 'data.name': rx }, { 'data.company': rx }];
  }
  const [items, total] = await Promise.all([ErpRecord.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).populate(POP).lean(), ErpRecord.countDocuments(filter)]);
  return { items: items.map(toRecordDTO), total, page, limit };
}

export async function getRecordDetail(user, id, { now = new Date() } = {}) {
  const rec = await ErpRecord.findById(id).populate(POP);
  if (!rec) throw ApiError.notFound('Imported record not found');
  const parts = await draftParts(rec, now);
  let announcement = null;
  if (rec.announcement?._id) {
    try {
      const a = await getAnnouncement(user, rec.announcement._id);
      announcement = { _id: a._id, title: a.title, status: a.status, approvedAt: a.approvedAt, rejectionReason: a.rejectionReason, generatedByAI: a.generatedByAI };
    } catch {
      announcement = { _id: rec.announcement._id, title: rec.announcement.title, status: rec.announcement.status };
    }
  }
  const history = await Announcement.find({ 'erpSource.record': rec._id }).select('title status erpSource.version createdAt').sort({ createdAt: -1 }).limit(10).lean();
  return {
    record: toRecordDTO(rec),
    preview: parts.draft ? { ...parts.draft, departments: parts.draft.departments.map((d) => ({ _id: d._id, code: d.code, name: d.name })), screens: parts.draft.screens.map((s) => ({ _id: s._id, name: s.name, code: s.code })) } : null,
    eligible: parts.eligible,
    problems: parts.problems,
    announcement,
    draftHistory: history.map((h) => ({ _id: h._id, title: h.title, status: h.status, version: h.erpSource?.version, createdAt: h.createdAt })),
    connectionMock: rec.connection?.mode === 'mock',
  };
}

export async function connectionExists(id) {
  return Boolean(await ErpConnection.exists({ _id: id }));
}
```

### `backend/src/services/announcementService.js`

**Purpose:** UPDATED. Server-only erpSource on create; audience/targetDepartments (validated); ERP provenance in audit; populate.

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

---

## Backend — API

### `backend/src/validation/erpSchemas.js`

**Purpose:** NEW. Strict request schemas.

```javascript
import { z } from 'zod';
import { ERP_ANNOUNCEABLE_TYPES, ERP_AUTH_TYPES, ERP_DATA_TYPES, ERP_MODES, ERP_RECORD_STATUS_VALUES, ERP_SYNC_STATUS_VALUES } from '../config/constants.js';
import { CRED_ENV_RE } from '../services/erp/erpPolicy.js';
import { sanitizeLine } from '../utils/sanitize.js';

/** Phase 8 request schemas. All strict: unknown fields are rejected. */
const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');
const line = (max) => z.string().transform(sanitizeLine).pipe(z.string().max(max));
const dataPath = z.string().trim().max(100).regex(/^[A-Za-z0-9_.]*$/, 'Use letters, digits, _ and dots only');

const endpoint = z
  .object({
    type: z.enum(ERP_DATA_TYPES),
    path: z.string().trim().min(1).max(200),
    enabled: z.boolean().optional().default(true),
    itemsPath: dataPath.optional().default(''),
    fieldMap: z.record(z.string().regex(/^[A-Za-z]{1,40}$/), dataPath).optional().default({}),
  })
  .strict();

const auth = z
  .object({
    type: z.enum(ERP_AUTH_TYPES).optional(),
    headerName: z.string().trim().regex(/^[A-Za-z0-9-]{1,60}$/, 'Header names use letters, digits and -').optional(),
    username: line(120).optional(),
    credentialEnv: z.union([z.literal(''), z.string().trim().regex(CRED_ENV_RE, 'Must be the NAME of a variable starting with ERP_CRED_')]).optional(),
    // Write-only: encrypted on save, never returned.
    secret: z.string().min(1).max(2000).optional(),
    clearSecret: z.boolean().optional(),
  })
  .strict();

const connectionFields = {
  name: line(80).pipe(z.string().min(3, 'Name must be at least 3 characters')),
  mode: z.enum(ERP_MODES),
  vendor: line(80).optional(),
  baseUrl: z.string().trim().max(300).optional(),
  testPath: z.union([z.literal(''), z.string().trim().max(200)]).optional(),
  auth: auth.optional(),
  endpoints: z.array(endpoint).max(ERP_DATA_TYPES.length).optional(),
  syncIntervalMinutes: z.number().int().min(0).max(10080).optional(),
  autoDraftTypes: z.array(z.enum(ERP_ANNOUNCEABLE_TYPES)).max(ERP_ANNOUNCEABLE_TYPES.length).transform((a) => [...new Set(a)]).optional(),
  translateToTelugu: z.boolean().optional(),
  mockScenario: z.enum(['normal', 'auth_error', 'server_error']).optional(),
  isActive: z.boolean().optional(),
};

export const createConnectionSchema = z.object(connectionFields).strict();
export const updateConnectionSchema = z
  .object(Object.fromEntries(Object.entries(connectionFields).map(([k, v]) => [k, v.optional()])))
  .strict();

export const testConnectionSchema = z
  .object({
    connectionId: objectId.optional(),
    config: z
      .object({ mode: z.enum(ERP_MODES).optional(), baseUrl: z.string().trim().max(300).optional(), testPath: connectionFields.testPath, auth: auth.optional(), endpoints: z.array(endpoint).max(ERP_DATA_TYPES.length).optional(), mockScenario: connectionFields.mockScenario })
      .strict()
      .optional(),
  })
  .strict()
  .refine((v) => Boolean(v.connectionId) !== Boolean(v.config), { message: 'Send either connectionId or config' });

export const syncSchema = z
  .object({ connectionId: objectId, types: z.array(z.enum(ERP_DATA_TYPES)).min(1).max(ERP_DATA_TYPES.length).optional() })
  .strict();

const page = z.coerce.number().int().min(1).max(10000).optional().default(1);
const limit = z.coerce.number().int().min(1).max(100).optional().default(25);

export const historyQuerySchema = z.object({ connection: objectId.optional(), status: z.enum(ERP_SYNC_STATUS_VALUES).optional(), page, limit }).strict();

export const recordsQuerySchema = z
  .object({
    connection: objectId.optional(),
    type: z.enum(ERP_DATA_TYPES).optional(),
    status: z.enum([...ERP_RECORD_STATUS_VALUES]).optional(),
    q: z.string().trim().max(100).optional(),
    changed: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
    page,
    limit,
  })
  .strict();

const wall = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Use YYYY-MM-DDTHH:mm (college time)');
export const createDraftSchema = z
  .object({
    translate: z.boolean().optional().default(false),
    targetScreens: z.array(objectId).max(50).optional(),
    startAt: wall.optional(),
    endAt: wall.optional(),
    audience: z.enum(['all', 'students', 'staff']).optional(),
  })
  .strict();

export const ignoreSchema = z.object({ ignored: z.boolean() }).strict();
```

### `backend/src/validation/announcementSchemas.js`

**Purpose:** UPDATED. audience and targetDepartments accepted.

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

### `backend/src/controllers/erpController.js`

**Purpose:** NEW. ERP HTTP handlers.

```javascript
import { archiveConnection, createConnection, dashboard as erpDashboard, getConnection, listConnections, testConnection, updateConnection } from '../services/erp/erpConnectionService.js';
import { createDraftFromRecord, getRecordDetail, listRecords, setIgnored, toRecordDTO } from '../services/erp/erpDraftService.js';
import { getSyncRun, syncConnection, syncHistory } from '../services/erp/erpSyncService.js';
import { ok, paginationMeta } from '../utils/apiResponse.js';
import { ApiError } from '../utils/ApiError.js';

/** Phase 8 — ERP integration HTTP handlers. Services do the work; nothing here publishes. */

// GET /api/erp/dashboard
export async function dashboard(_req, res) {
  return ok(res, await erpDashboard());
}

// GET /api/erp/connections
export async function list(req, res) {
  return ok(res, await listConnections({ includeArchived: req.query.includeArchived === 'true' }));
}

// GET /api/erp/connections/:id
export async function get(req, res) {
  return ok(res, await getConnection(req.params.id));
}

// POST /api/erp/connections
export async function create(req, res) {
  return ok(res, await createConnection(req.user, req.body, req), undefined, 201);
}

// PUT /api/erp/connections/:id
export async function update(req, res) {
  return ok(res, await updateConnection(req.user, req.params.id, req.body, req));
}

// DELETE /api/erp/connections/:id  (archive: erases the stored secret, keeps history)
export async function archive(req, res) {
  return ok(res, await archiveConnection(req.user, req.params.id, req));
}

// POST /api/erp/test-connection
export async function test(req, res) {
  return ok(res, await testConnection(req.user, req.body, req));
}

// POST /api/erp/sync   (manual)
export async function sync(req, res) {
  const run = await syncConnection(req.body.connectionId, { trigger: 'manual', user: req.user, req, types: req.body.types || null });
  if (run.status === 'failed') {
    throw new ApiError(502, 'ERP_SYNC_FAILED', run.message || 'The ERP synchronisation failed', { run });
  }
  return ok(res, run);
}

// GET /api/erp/sync-history
export async function history(req, res) {
  const { items, total, page, limit } = await syncHistory(req.validatedQuery);
  return ok(res, items, paginationMeta({ page, limit }, total));
}

// GET /api/erp/sync-history/:id
export async function historyItem(req, res) {
  return ok(res, await getSyncRun(req.params.id));
}

// GET /api/erp/imported-records
export async function records(req, res) {
  const { items, total, page, limit } = await listRecords(req.validatedQuery);
  return ok(res, items, paginationMeta({ page, limit }, total));
}

// GET /api/erp/records/:id   (record + draft preview + approval status)
export async function record(req, res) {
  return ok(res, await getRecordDetail(req.user, req.params.id));
}

// POST /api/erp/records/:id/create-announcement   (creates a DRAFT only)
export async function createAnnouncement(req, res) {
  const { announcement, warnings } = await createDraftFromRecord(req.user, req.params.id, req.body, req);
  return ok(res, { announcement, warnings }, undefined, 201);
}

// POST /api/erp/records/:id/ignore
export async function ignore(req, res) {
  return ok(res, toRecordDTO(await setIgnored(req.user, req.params.id, req.body.ignored, req)));
}
```

### `backend/src/routes/erpRoutes.js`

**Purpose:** NEW. /api/erp with RBAC, per-user rate limits, id checks.

```javascript
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { PERMISSIONS as P } from '../config/permissions.js';
import * as c from '../controllers/erpController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { requirePermission } from '../middleware/roleMiddleware.js';
import { validateBody, validateQuery } from '../middleware/validationMiddleware.js';
import { ApiError } from '../utils/ApiError.js';
import {
  createConnectionSchema,
  createDraftSchema,
  historyQuerySchema,
  ignoreSchema,
  recordsQuerySchema,
  syncSchema,
  testConnectionSchema,
  updateConnectionSchema,
} from '../validation/erpSchemas.js';

/**
 * /api/erp — Phase 8 ERP integration.
 *   erp:read   (Super Admin, Principal): dashboard, connections (no secrets), records, history
 *   erp:manage (Super Admin):            configure, test, sync, ignore records
 *   erp:manage + announcements:create:   turn a record into an announcement DRAFT
 * No route submits, approves or publishes anything.
 * Test and sync calls are rate limited per user (ERP_RATE_LIMIT_PER_MINUTE).
 */
const router = Router();

const actionLimiter = rateLimit({
  windowMs: 60_000,
  limit: env.erp.rateLimitPerMinute,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => `erp:${req.user?.id ?? req.ip}`,
  message: { success: false, error: { code: 'RATE_LIMITED', message: `ERP request limit reached (${env.erp.rateLimitPerMinute} per minute). Please wait and try again.` } },
});

const validId = (req, _res, next) => (mongoose.isValidObjectId(req.params.id) ? next() : next(ApiError.notFound('Not found')));

const read = requirePermission(P.ERP_READ);
const manage = requirePermission(P.ERP_MANAGE);

router.use(requireDb, authenticate);

router.get('/dashboard', read, c.dashboard);
router.get('/connections', read, c.list);
router.get('/connections/:id', read, validId, c.get);
router.post('/connections', manage, validateBody(createConnectionSchema), c.create);
router.put('/connections/:id', manage, validId, validateBody(updateConnectionSchema), c.update);
router.delete('/connections/:id', manage, validId, c.archive);

router.post('/test-connection', manage, actionLimiter, validateBody(testConnectionSchema), c.test);
router.post('/sync', manage, actionLimiter, validateBody(syncSchema), c.sync);
router.get('/sync-history', read, validateQuery(historyQuerySchema), c.history);
router.get('/sync-history/:id', read, validId, c.historyItem);

router.get('/imported-records', read, validateQuery(recordsQuerySchema), c.records);
router.get('/records/:id', read, validId, c.record);
router.post('/records/:id/create-announcement', requirePermission(P.ERP_MANAGE, P.ANN_CREATE), validId, actionLimiter, validateBody(createDraftSchema), c.createAnnouncement);
router.post('/records/:id/ignore', manage, validId, validateBody(ignoreSchema), c.ignore);

export default router;
```

### `backend/src/routes/index.js`

**Purpose:** UPDATED. Mounts /api/erp.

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
router.use('/', referenceRoutes); // GET /campuses, GET /departments

router.get('/dashboard/summary', requireDb, authenticate, requirePermission(PERMISSIONS.DASHBOARD_READ), getDashboardSummary);

router.get('/simulator/screens/:id/content', requireDb, getSimulatorContent);

export default router;
```

---

## Backend — scripts and tests

### `backend/scripts/mock-erp-server.js`

**Purpose:** NEW. Local MOCK REST ERP for development (API-key auth, failure simulation).

```javascript
#!/usr/bin/env node
/**
 * MOCK ERP REST server — for development and demos ONLY (Phase 8).
 *
 * Lets you try a "rest" ERP connection end to end (real HTTP, real authentication header,
 * real failures) without a college ERP. It serves the same sample data as "mock" connections.
 * It is NOT a real ERP and does not imitate any vendor's API.
 *
 *   $env:MOCK_ERP_API_KEY = 'pick-a-long-random-value'   # optional; a random one is printed otherwise
 *   node scripts/mock-erp-server.js                       # http://localhost:5055
 *
 * Endpoints (all need header  X-API-Key: <MOCK_ERP_API_KEY>):
 *   GET /api/v1/health
 *   GET /api/v1/exams | academic-calendar | holidays | placements | departments | events | notices
 * Failure simulation:  ?fail=500  ?fail=401  ?fail=slow (answers after 20 s)  ?fail=html
 */
import crypto from 'node:crypto';
import http from 'node:http';
import { MOCK_PATHS, mockResponse } from '../src/services/erp/mockErpData.js';

const PORT = Number(process.env.MOCK_ERP_PORT || 5055);
const KEY = process.env.MOCK_ERP_API_KEY || crypto.randomBytes(18).toString('base64url');
const byPath = Object.fromEntries(Object.entries(MOCK_PATHS).map(([type, p]) => [p, type]));

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const given = String(req.headers['x-api-key'] || '');
  const okKey = given.length === KEY.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(KEY));
  const fail = url.searchParams.get('fail');
  console.log(`[mock-erp] ${req.method} ${url.pathname}${fail ? ` (fail=${fail})` : ''} -> key ${okKey ? 'ok' : 'REJECTED'}`);
  if (req.method !== 'GET') return send(res, 405, { error: 'GET only' });
  if (!okKey || fail === '401') return send(res, 401, { error: 'Invalid API key' });
  if (fail === '500') return send(res, 500, { error: 'Simulated server error' });
  if (fail === 'html') return send(res, 200, '<html>Maintenance</html>', 'text/html');
  const respond = () => {
    if (url.pathname === '/api/v1/health') return send(res, 200, { status: 'ok', source: 'CampusConnect MOCK ERP' });
    const type = byPath[url.pathname];
    if (!type) return send(res, 404, { error: 'Not found' });
    return send(res, 200, mockResponse(type));
  };
  if (fail === 'slow') return setTimeout(respond, 20_000);
  return respond();
});

server.listen(PORT, () => {
  console.log(`MOCK ERP (sample data, not a real ERP) on http://localhost:${PORT}`);
  if (!process.env.MOCK_ERP_API_KEY) console.log(`API key for this run: ${KEY}\n(set MOCK_ERP_API_KEY to choose your own)`);
  console.log('In CampusConnect: mode REST, base URL http://localhost:%d, auth "API key header" X-API-Key, test path /api/v1/health', PORT);
});
```

### `backend/scripts/verify-phase8-live.js`

**Purpose:** NEW. Live checks against your running backend.

```javascript
#!/usr/bin/env node
/**
 * Phase 8 LIVE check against a RUNNING backend (real MongoDB) using a MOCK ERP connection.
 *
 *   $env:VERIFY_API='http://localhost:5000'; $env:SEED_DEMO_PASSWORD='…'
 *   node scripts/verify-phase8-live.js
 *
 * Creates a mock connection named "verify-phase8 <time>", tests and syncs it, previews a record,
 * creates ONE announcement draft (never submitted), checks permissions and finally archives the
 * connection. No real ERP and no LED hardware are contacted.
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
const expect = (label, r, status) => check(`${label} -> ${status}`, r.status === status, `(got ${r.status} ${r.body?.error?.code || ''} ${r.body?.error?.message || ''})`);

async function main() {
  console.log(`Phase 8 live verification against ${API}`);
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
  for (const [k, email] of Object.entries({ admin: 'approver.admin@college.local', principal: 'principal@college.local', staff: 'staff@college.local' })) {
    const r = await call('POST', '/auth/login', { body: { email, password: PW } });
    if (r.status === 200) t[k] = r.body.data.accessToken;
    check(`${k} signed in`, Boolean(t[k]), `(${r.status} — run "npm run seed:demo-users")`);
  }
  if (!t.admin) process.exit(1);

  section('10. Permissions');
  expect('no token', await call('GET', '/erp/dashboard'), 401);
  if (t.staff) expect('staff cannot see ERP data', await call('GET', '/erp/dashboard', { token: t.staff }), 403);
  if (t.principal) {
    expect('principal can read the dashboard', await call('GET', '/erp/dashboard', { token: t.principal }), 200);
    expect('principal cannot create connections', await call('POST', '/erp/connections', { token: t.principal, body: { name: 'x', mode: 'mock' } }), 403);
  }

  section('Connection (MOCK sample data)');
  const created = await call('POST', '/erp/connections', { token: t.admin, body: { name: `verify-phase8 ${STAMP}`, mode: 'mock' } });
  expect('create mock connection', created, 201);
  const id = created.body?.data?._id;
  if (!id) return;
  const test = await call('POST', '/erp/test-connection', { token: t.admin, body: { connectionId: id } });
  expect('test connection', test, 200);
  check('mock is never reported as a verified live ERP', test.body?.data?.ok === true && test.body?.data?.verifiedLive === false);

  section('4, 6, 7. Manual sync, duplicates, invalid data');
  const s1 = await call('POST', '/erp/sync', { token: t.admin, body: { connectionId: id } });
  expect('sync', s1, 200);
  const k = s1.body?.data?.counts || {};
  info(`fetched ${k.fetched}, new ${k.created}, invalid ${k.invalid}, duplicates ${k.duplicates}`);
  check('invalid sample items were kept aside', k.invalid >= 3);
  check('duplicate sample item imported once', k.duplicates >= 1);
  const s2 = await call('POST', '/erp/sync', { token: t.admin, body: { connectionId: id } });
  check('second sync creates nothing new', s2.status === 200 && s2.body.data.counts.created === 0, JSON.stringify(s2.body?.data?.counts));

  section('8–9. Draft from a record (never published)');
  const recs = await call('GET', `/erp/imported-records?connection=${id}&type=holiday`, { token: t.admin });
  const rec = recs.body?.data?.find((r) => r.status !== 'invalid');
  check('holiday records imported', Boolean(rec));
  if (rec) {
    const prev = await call('GET', `/erp/records/${rec._id}`, { token: t.admin });
    expect('record preview', prev, 200);
    info(`draft title: ${prev.body?.data?.preview?.title}`);
    const d = await call('POST', `/erp/records/${rec._id}/create-announcement`, { token: t.admin, body: {} });
    expect('create draft', d, 201);
    check('draft status (not submitted, not published)', d.body?.data?.announcement?.status === 'draft');
    check('marked as MOCK', /^\[MOCK\]/.test(d.body?.data?.announcement?.title || ''));
    expect('second draft for the same record refused', await call('POST', `/erp/records/${rec._id}/create-announcement`, { token: t.admin, body: {} }), 409);
    info(`Draft ${d.body?.data?.announcement?._id} left in Drafts — delete it from Announcements when done.`);
  }

  section('Dashboard and history');
  const dash = await call('GET', '/erp/dashboard', { token: t.admin });
  expect('dashboard', dash, 200);
  check('recent logs present', dash.body?.data?.recentRuns?.length > 0);
  expect('sync history', await call('GET', `/erp/sync-history?connection=${id}`, { token: t.admin }), 200);

  section('3 & 11. Failure and recovery (simulated)');
  await call('PUT', `/erp/connections/${id}`, { token: t.admin, body: { mockScenario: 'server_error' } });
  expect('failing sync reports the failure', await call('POST', '/erp/sync', { token: t.admin, body: { connectionId: id } }), 502);
  await call('PUT', `/erp/connections/${id}`, { token: t.admin, body: { mockScenario: 'normal' } });
  const rec2 = await call('POST', '/erp/sync', { token: t.admin, body: { connectionId: id } });
  check('next sync recovers', rec2.status === 200 && rec2.body.data.status === 'success');

  section('Clean-up');
  expect('archive the test connection', await call('DELETE', `/erp/connections/${id}`, { token: t.admin }), 200);
}

main()
  .then(() => {
    console.log(failures ? c(31, `\n${failures} check(s) failed.`) : c(32, '\nAll Phase 8 live checks passed.'));
    process.exit(failures ? 1 : 0);
  })
  .catch((err) => {
    console.error(c(31, err.stack || err.message));
    process.exit(1);
  });
```

### `backend/tests/erpPolicy.test.js`

**Purpose:** NEW. 18 pure tests.

```javascript
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyFieldMap,
  buildDraft,
  extractItems,
  hashData,
  isSafePath,
  isStillRelevant,
  parseErpDate,
  parseErpTime,
  safeErrorMessage,
  scheduledSlot,
  unknownMappedFields,
  validateItem,
} from '../src/services/erp/erpPolicy.js';
import { MOCK_PATHS, mockItems } from '../src/services/erp/mockErpData.js';
import { decryptSecret, encryptSecret, parseKey } from '../src/utils/secretBox.js';

// Phase 8 — pure ERP rules: parsing, mapping, validation (7), hashing (6), drafts (8), safety.

describe('dates and times from ERPs', () => {
  it('accepts common formats, day-first', () => {
    assert.equal(parseErpDate('2026-12-20'), '2026-12-20');
    assert.equal(parseErpDate('2026-12-20T09:30:00+05:30'), '2026-12-20');
    assert.equal(parseErpDate('20-12-2026'), '2026-12-20');
    assert.equal(parseErpDate('5/1/2027'), '2027-01-05');
    assert.equal(parseErpDate('20 Dec 2026'), '2026-12-20');
    assert.equal(parseErpDate('September 3, 2026'), '2026-09-03');
  });

  it('rejects impossible or ambiguous dates instead of guessing', () => {
    for (const bad of ['2026-02-30', '31-02-2027', '12/20/2026', 'tomorrow', '2026/12/20', '', null, 20261220]) assert.equal(parseErpDate(bad), null, String(bad));
  });

  it('times', () => {
    assert.equal(parseErpTime('9:30'), '09:30');
    assert.equal(parseErpTime('2 PM'), '14:00');
    assert.equal(parseErpTime('12:15 am'), '00:15');
    assert.equal(parseErpTime('10:00:00'), '10:00');
    assert.equal(parseErpTime('25:00'), null);
    assert.equal(parseErpTime('13 PM'), null);
  });
});

describe('response shape and field mapping', () => {
  it('finds the item list automatically or by path', () => {
    assert.deepEqual(extractItems([1, 2]).items, [1, 2]);
    assert.deepEqual(extractItems({ data: [1] }).items, [1]);
    assert.deepEqual(extractItems({ result: { records: [3] } }, 'result.records').items, [3]);
    assert.equal(extractItems({ data: { x: 1 } }).ok, false);
    assert.equal(extractItems({ a: [] }, 'b').ok, false);
  });

  it('maps ERP field names to ours (dot paths) and never walks prototypes', () => {
    const m = applyFieldMap({ exam_id: 'E1', course: { name: 'DBMS' }, exam_date: '2026-12-20' }, { externalId: 'exam_id', subject: 'course.name', date: 'exam_date' });
    assert.equal(m.externalId, 'E1');
    assert.equal(m.subject, 'DBMS');
    assert.equal(applyFieldMap({ a: 1 }, { subject: '__proto__.x' }).subject, undefined);
    // JSON.parse creates an OWN "__proto__" key: still never read
    assert.equal(applyFieldMap(JSON.parse('{"__proto__":{"x":"evil"}}'), { subject: '__proto__.x' }).subject, undefined);
    assert.deepEqual(unknownMappedFields('exam', { subject: 'x', salary: 'y' }), ['salary']);
  });
});

describe('7. invalid or incomplete ERP data', () => {
  it('validates and sanitises a good exam record (unknown fields dropped)', () => {
    const r = validateItem('exam', { externalId: 'EX-1', subject: '<b>Data</b> Structures', department: 'cse', date: '20/12/2026', startTime: '10 AM', endTime: '1 PM', password: 'x' });
    assert.equal(r.ok, true);
    assert.deepEqual(r.data, { externalId: 'EX-1', subject: 'Data Structures', department: 'CSE', date: '2026-12-20', startTime: '10:00', endTime: '13:00' });
  });

  it('reports every problem with the field name', () => {
    const r = validateItem('exam', { externalId: 'EX-2', date: '31-02-2027' });
    assert.equal(r.ok, false);
    assert.deepEqual(r.errors.map((e) => e.field).sort(), ['date', 'subject']);
    assert.equal(validateItem('exam', { subject: 'X Y', date: '2026-12-20' }).errors[0].field, 'externalId');
    assert.equal(validateItem('holiday', 'not an object').ok, false);
    assert.equal(validateItem('event', { externalId: 'E', title: 'Fest', date: '2026-12-20', startTime: '18:00', endTime: '09:00' }).errors[0].field, 'endTime');
    assert.equal(validateItem('calendar', { externalId: 'C', title: 'Term', startDate: '2026-12-20', endDate: '2026-12-01' }).errors[0].field, 'endDate');
    assert.equal(validateItem('placement', { externalId: 'P', company: 'ACME', driveDate: '2026-12-10', registrationDeadline: '2026-12-12' }).errors[0].field, 'registrationDeadline');
    assert.equal(validateItem('announcement', { externalId: 'N', title: 'Notice', body: 'Text' }).errors[0].field, 'audience');
    assert.equal(validateItem('exam', { externalId: 'bad id<>', subject: 'X Y', date: '2026-12-20' }).ok, false);
  });

  it('normalises audiences and department lists', () => {
    assert.equal(validateItem('announcement', { externalId: 'N1', title: 'Notice', body: 'Body text', audience: 'Faculty' }).data.audience, 'staff');
    assert.deepEqual(validateItem('placement', { externalId: 'P1', company: 'ACME', eligibleDepartments: 'cse; ece' }).data.eligibleDepartments, ['CSE', 'ECE']);
  });

  it('the mock data is valid except the deliberately broken items', () => {
    const invalid = [];
    for (const type of Object.keys(MOCK_PATHS)) for (const item of mockItems(type, new Date('2026-12-18T06:00:00Z'))) if (!validateItem(type, item).ok) invalid.push(item.externalId);
    assert.deepEqual(invalid.sort(), ['EXM-2026-ME-110', 'NTC-2026-120', 'PLC-2026-015']);
  });
});

describe('6. change detection', () => {
  it('hash ignores key order and changes with content', () => {
    assert.equal(hashData({ a: 1, b: [1, { c: 2, d: 3 }] }), hashData({ b: [1, { d: 3, c: 2 }], a: 1 }));
    assert.notEqual(hashData({ a: 1 }), hashData({ a: 2 }));
  });
});

describe('8. announcement drafts state only ERP facts', () => {
  it('exam: lists missing time and venue instead of inventing them', () => {
    const d = buildDraft('exam', { externalId: 'E', subject: 'Signals', department: 'ECE', date: '2026-12-21' });
    assert.equal(d.title, 'Examination: Signals');
    assert.doesNotMatch(d.description, /\d{1,2}:\d{2}|AM|PM|Room|Block/);
    assert.deepEqual(d.missing, ['Exam start time', 'Exam venue']);
    assert.equal(d.endAt, '2026-12-21T23:59');
    assert.equal(d.category, 'examination');
    assert.equal(d.audience, 'students');
    assert.deepEqual(d.departmentCodes, ['ECE']);
  });

  it('holiday, placement, event, notice', () => {
    assert.equal(buildDraft('holiday', { name: 'Pongal', date: '2027-01-13', endDate: '2027-01-15' }).displayText, 'Holiday: Pongal – 13 Jan 2027 to 15 Jan 2027');
    const p = buildDraft('placement', { company: 'ACME', role: 'GET', driveDate: '2026-12-28', registrationDeadline: '2026-12-24', eligibleDepartments: ['CSE'] });
    assert.match(p.description, /Register by 24 Dec 2026/);
    assert.equal(p.endAt, '2026-12-28T23:59');
    assert.deepEqual(p.departmentCodes, ['CSE']);
    assert.equal(buildDraft('event', { title: 'Tech Fest', date: '2027-01-02', startTime: '09:30', venue: 'Auditorium' }).displayText, 'Tech Fest – 2 Jan 2027 9:30 AM, Auditorium');
    const n = buildDraft('announcement', { title: 'Fees', body: 'Pay fees.', audience: 'students', department: 'CSE' });
    assert.equal(n.category, 'department_notices');
    assert.equal(n.endAt, null);
    assert.ok(n.missing.length);
  });

  it('mock data is labelled MOCK in the draft', () => {
    const d = buildDraft('holiday', { name: 'Pongal', date: '2027-01-13' }, { mock: true });
    assert.match(d.title, /^\[MOCK\]/);
    assert.match(d.description, /MOCK ERP/);
  });

  it('department records cannot become announcements; past records are not relevant', () => {
    assert.throws(() => buildDraft('department', { code: 'CSE', name: 'CS' }));
    assert.equal(isStillRelevant('exam', { date: '2026-12-01' }, '2026-12-18T10:00'), false);
    assert.equal(isStillRelevant('exam', { date: '2026-12-18', endTime: '12:00' }, '2026-12-18T10:00'), true);
  });
});

describe('safety helpers', () => {
  it('endpoint paths stay on the ERP server', () => {
    assert.ok(isSafePath('/api/v1/exams?term=2026-odd'));
    for (const bad of ['api/exams', '//evil.example/x', '/a/../b', 'https://x/y', '/a\\b', `/${'a'.repeat(300)}`]) assert.equal(isSafePath(bad), false, bad);
  });

  it('error messages lose query strings and secrets', () => {
    assert.equal(safeErrorMessage('GET https://erp.example/api?key=abc failed: token SECRET-123 rejected', ['SECRET-123']), 'GET https://erp.example/api failed: token [redacted] rejected');
  });

  it('scheduled slots are stable within an interval', () => {
    const a = scheduledSlot(new Date('2026-12-18T10:01:00Z'), 60);
    const b = scheduledSlot(new Date('2026-12-18T10:59:00Z'), 60);
    assert.equal(a.slot, b.slot);
    assert.notEqual(a.slot, scheduledSlot(new Date('2026-12-18T11:00:00Z'), 60).slot);
  });

  it('secrets are encrypted with an authenticated cipher', () => {
    const key = 'a'.repeat(64);
    const box = encryptSecret('erp-api-key-123', key);
    assert.ok(!JSON.stringify(box).includes('erp-api-key-123'));
    assert.equal(decryptSecret(box, key), 'erp-api-key-123');
    assert.throws(() => decryptSecret(box, 'b'.repeat(64)));
    assert.throws(() => decryptSecret({ ...box, data: Buffer.from('tampered').toString('base64') }, key));
    assert.equal(parseKey('short'), null);
    assert.throws(() => encryptSecret('x', ''));
  });
});
```

### `backend/tests/erpClient.test.js`

**Purpose:** NEW. 16 tests against a local fake ERP server.

```javascript
import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { MockErpAdapter, RestErpAdapter, assertBaseUrl, authHeaders } from '../src/services/erp/erpClient.js';

// Phase 8 — the REST ERP client against a LOCAL fake ERP server (no real ERP, no internet).
// Covers: successful connection (1), invalid credentials (2), failed requests (3), timeouts,
// redirects, bad JSON, oversized responses and URL safety.

const KEY = 'test-erp-key-7f3a9c';
let hits = [];
let plan = {}; // path -> list of responses to return in order
const fake = http.createServer((req, res) => {
  hits.push({ path: req.url, headers: req.headers });
  const queue = plan[req.url.split('?')[0]];
  const next = (queue && queue.length ? queue.shift() : null) || { status: 200, body: { data: [] } };
  if (next.delayMs) {
    setTimeout(() => send(), next.delayMs);
  } else send();
  function send() {
    if (res.writableEnded) return;
    if (next.auth !== false && req.headers['x-api-key'] !== KEY && !next.noAuth) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      return res.end('{"error":"bad key"}');
    }
    res.writeHead(next.status, { 'Content-Type': next.type || 'application/json', ...(next.headers || {}) });
    res.end(typeof next.body === 'string' ? next.body : JSON.stringify(next.body));
  }
});
let base;
before(async () => {
  await new Promise((r) => fake.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${fake.address().port}`;
});
after(() => fake.close());

const cfg = { allowHttp: true, allowedHosts: [], timeoutMs: 300, maxRetries: 1, maxResponseBytes: 2000, maxRecordsPerEndpoint: 5 };
const conn = (over = {}) => ({ mode: 'rest', baseUrl: base, testPath: '', auth: { type: 'api_key_header', headerName: 'X-API-Key' }, endpoints: [{ type: 'exam', path: '/exams', enabled: true, itemsPath: '' }], ...over });
const adapter = (c = conn(), secret = KEY) => new RestErpAdapter(c, secret, { cfg });
const reset = (p = {}) => {
  hits = [];
  plan = p;
};

describe('1. successful connection', () => {
  it('fetches items with the API key header', async () => {
    reset({ '/exams': [{ status: 200, body: { data: [{ externalId: 'E1' }, { externalId: 'E2' }] } }] });
    const items = await adapter().fetchItems({ type: 'exam', path: '/exams', itemsPath: '' });
    assert.equal(items.length, 2);
    assert.equal(hits[0].headers['x-api-key'], KEY);
    assert.equal(hits[0].headers.accept, 'application/json');
  });

  it('test() reports latency and the number of items found', async () => {
    reset({ '/exams': [{ status: 200, body: [{ externalId: 'E1' }] }] });
    const r = await adapter().test();
    assert.equal(r.ok, true);
    assert.equal(r.mock, false);
    assert.deepEqual(r.sample, { type: 'exam', items: 1 });
  });

  it('builds bearer and basic headers', () => {
    assert.deepEqual(authHeaders({ type: 'bearer' }, 't0k'), { Authorization: 'Bearer t0k' });
    assert.deepEqual(authHeaders({ type: 'basic', username: 'u' }, 'p'), { Authorization: `Basic ${Buffer.from('u:p').toString('base64')}` });
    assert.deepEqual(authHeaders({ type: 'none' }, 'x'), {});
  });

  it('follows itemsPath', async () => {
    reset({ '/exams': [{ status: 200, body: { result: { rows: [{ externalId: 'E1' }] } } }] });
    assert.equal((await adapter().fetchItems({ type: 'exam', path: '/exams', itemsPath: 'result.rows' })).length, 1);
  });
});

describe('2. invalid credentials', () => {
  it('401 → ERP_AUTH_FAILED, not retried, key never in the message', async () => {
    reset();
    await assert.rejects(adapter(conn(), 'wrong-key-value').fetchItems({ type: 'exam', path: '/exams' }), (e) => e.code === 'ERP_AUTH_FAILED' && !e.retryable && !e.message.includes('wrong-key-value'));
    assert.equal(hits.length, 1);
  });
});

describe('3. failed API requests', () => {
  it('5xx is retried, then ERP_SERVER_ERROR (retryable)', async () => {
    reset({ '/exams': [{ status: 503, body: {} }, { status: 500, body: {} }] });
    await assert.rejects(adapter().fetchItems({ type: 'exam', path: '/exams' }), (e) => e.code === 'ERP_SERVER_ERROR' && e.retryable);
    assert.equal(hits.length, 2);
  });

  it('5xx then success recovers within the same call', async () => {
    reset({ '/exams': [{ status: 502, body: {} }, { status: 200, body: [{ externalId: 'E9' }] }] });
    assert.equal((await adapter().fetchItems({ type: 'exam', path: '/exams' })).length, 1);
  });

  it('timeout → ERP_TIMEOUT', async () => {
    reset({ '/exams': [{ status: 200, body: [], delayMs: 800 }, { status: 200, body: [], delayMs: 800 }] });
    await assert.rejects(adapter().fetchItems({ type: 'exam', path: '/exams' }), (e) => e.code === 'ERP_TIMEOUT' && e.retryable);
  });

  it('404, HTML instead of JSON, missing list, too many records, too large', async () => {
    reset({ '/nope': [{ status: 404, body: {} }] });
    await assert.rejects(adapter().fetchItems({ type: 'exam', path: '/nope' }), { code: 'ERP_ENDPOINT_NOT_FOUND' });
    reset({ '/exams': [{ status: 200, body: '<html>maintenance</html>', type: 'text/html' }] });
    await assert.rejects(adapter().fetchItems({ type: 'exam', path: '/exams' }), { code: 'ERP_INVALID_RESPONSE' });
    reset({ '/exams': [{ status: 200, body: { data: { exams: 3 } } }] });
    await assert.rejects(adapter().fetchItems({ type: 'exam', path: '/exams' }), { code: 'ERP_INVALID_RESPONSE' });
    reset({ '/exams': [{ status: 200, body: Array.from({ length: 6 }, (_, i) => ({ externalId: `E${i}` })) }] });
    await assert.rejects(adapter().fetchItems({ type: 'exam', path: '/exams' }), { code: 'ERP_TOO_MANY_RECORDS' });
    reset({ '/exams': [{ status: 200, body: { data: ['x'.repeat(5000)] } }] });
    await assert.rejects(adapter().fetchItems({ type: 'exam', path: '/exams' }), { code: 'ERP_RESPONSE_TOO_LARGE' });
  });

  it('redirects are refused (they could point inside the network)', async () => {
    reset({ '/exams': [{ status: 302, body: '', headers: { Location: 'http://169.254.169.254/latest/meta-data' } }] });
    await assert.rejects(adapter().fetchItems({ type: 'exam', path: '/exams' }), { code: 'ERP_REDIRECT_BLOCKED' });
    assert.equal(hits.length, 1);
  });

  it('unreachable host → ERP_UNREACHABLE (retryable)', async () => {
    const dead = new RestErpAdapter(conn({ baseUrl: 'http://127.0.0.1:1' }), KEY, { cfg });
    await assert.rejects(dead.fetchItems({ type: 'exam', path: '/exams' }), (e) => e.code === 'ERP_UNREACHABLE' && e.retryable);
  });
});

describe('URL safety', () => {
  it('blocks metadata and link-local addresses, credentials in URLs and path tricks', () => {
    assert.throws(() => assertBaseUrl('http://169.254.169.254', cfg, false), { code: 'ERP_HOST_BLOCKED' });
    assert.throws(() => assertBaseUrl('http://metadata.google.internal', cfg, false), { code: 'ERP_HOST_BLOCKED' });
    assert.throws(() => assertBaseUrl('https://user:pw@erp.example.edu', cfg, false), { code: 'ERP_URL_INVALID' });
    assert.throws(() => assertBaseUrl('ftp://erp.example.edu', cfg, false), { code: 'ERP_URL_INVALID' });
    assert.throws(() => assertBaseUrl('https://erp.example.edu/api?key=1', cfg, false), { code: 'ERP_URL_INVALID' });
  });

  it('https-only unless http is allowed; loopback only outside production; allow-list', () => {
    assert.throws(() => assertBaseUrl('http://erp.example.edu', { ...cfg, allowHttp: false }, true), { code: 'ERP_URL_INSECURE' });
    assert.throws(() => assertBaseUrl('https://127.0.0.1', cfg, true), { code: 'ERP_HOST_BLOCKED' });
    assert.ok(assertBaseUrl('http://127.0.0.1:5055', cfg, false));
    assert.throws(() => assertBaseUrl('https://other.example.com', { ...cfg, allowedHosts: ['erp.college.edu', '*.college.edu'] }, true), { code: 'ERP_HOST_NOT_ALLOWED' });
    assert.ok(assertBaseUrl('https://api.college.edu', { ...cfg, allowedHosts: ['*.college.edu'] }, true));
  });

  it('endpoint paths cannot leave the ERP server', async () => {
    await assert.rejects(adapter().fetchItems({ type: 'exam', path: '//evil.example/x' }), { code: 'ERP_PATH_INVALID' });
    await assert.rejects(adapter().fetchItems({ type: 'exam', path: '/a/../../b' }), { code: 'ERP_PATH_INVALID' });
  });
});

describe('mock adapter', () => {
  it('returns sample data offline and is always marked mock', async () => {
    const m = new MockErpAdapter({ mode: 'mock', mockScenario: 'normal' });
    assert.ok((await m.fetchItems({ type: 'holiday' })).length >= 2);
    const t = await m.test();
    assert.equal(t.mock, true);
  });

  it('simulates credential and server failures', async () => {
    await assert.rejects(new MockErpAdapter({ mockScenario: 'auth_error' }).test(), { code: 'ERP_AUTH_FAILED' });
    await assert.rejects(new MockErpAdapter({ mockScenario: 'server_error' }).fetchItems({ type: 'exam' }), (e) => e.code === 'ERP_SERVER_ERROR' && e.retryable);
  });
});
```

### `backend/tests/erpModels.test.js`

**Purpose:** NEW. 5 model/DTO tests (no database).

```javascript
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { describe, it } from 'node:test';
import { Announcement, ErpConnection, ErpRecord, ErpSyncRun } from '../src/models/index.js';
import { toConnectionDTO } from '../src/services/erp/erpConnectionService.js';

// Phase 8 — model shapes and the secret-free DTO, checked without a database (validateSync).
const id = () => new mongoose.Types.ObjectId();

describe('ERP models', () => {
  it('ErpConnection: valid mock and REST connections; secret not selected by default', () => {
    const c = new ErpConnection({ name: 'Sample', mode: 'mock', createdBy: id() });
    assert.equal(c.validateSync(), undefined);
    const r = new ErpConnection({ name: 'ERP', mode: 'rest', baseUrl: 'https://erp.example.edu', createdBy: id(), endpoints: [{ type: 'exam', path: '/exams', fieldMap: { subject: 'course.name' } }] });
    assert.equal(r.validateSync(), undefined);
    assert.equal(r.endpoints[0].fieldMap.get('subject'), 'course.name');
    assert.equal(ErpConnection.schema.path('auth.encryptedSecret').options.select, false);
    assert.ok(new ErpConnection({ name: 'x', mode: 'soap', createdBy: id() }).validateSync().errors.mode);
    assert.ok(new ErpConnection({ name: 'Y', mode: 'mock', createdBy: id(), endpoints: [{ type: 'salaries', path: '/s' }] }).validateSync());
  });

  it('ErpRecord: unique per (connection, type, externalId)', () => {
    const rec = new ErpRecord({ connection: id(), type: 'exam', externalId: 'E1', hash: 'h', data: { subject: 'X' } });
    assert.equal(rec.validateSync(), undefined);
    assert.equal(rec.status, 'new');
    const idx = ErpRecord.schema.indexes().find(([k]) => k.connection === 1 && k.type === 1 && k.externalId === 1);
    assert.equal(idx[1].unique, true);
  });

  it('ErpSyncRun: per-type counts and failures', () => {
    const run = new ErpSyncRun({ connection: id(), mode: 'rest', trigger: 'manual', perType: [{ type: 'exam', fetched: 3, ok: false, error: 'x' }], failures: [{ type: 'exam', code: 'ERP_TIMEOUT', message: 'slow' }] });
    assert.equal(run.validateSync(), undefined);
    assert.equal(run.perType[0].type, 'exam');
    assert.equal(run.failures[0].code, 'ERP_TIMEOUT');
    assert.equal(run.counts.created, 0);
    assert.ok(new ErpSyncRun({ connection: id(), mode: 'rest', trigger: 'cron' }).validateSync().errors.trigger);
  });

  it('Announcement: ERP source, audience and departments; one announcement per record version', () => {
    const a = new Announcement({
      title: 'Exam',
      category: 'examination',
      content: { text: 'x' },
      createdBy: id(),
      audience: 'students',
      targetDepartments: [id()],
      erpSource: { connection: id(), record: id(), type: 'exam', externalId: 'E1', version: 2 },
    });
    assert.equal(a.validateSync(), undefined);
    assert.equal(new Announcement({ title: 'T', category: 'general', content: { text: 'x' }, createdBy: id() }).erpSource, null);
    assert.ok(new Announcement({ title: 'T', category: 'general', content: { text: 'x' }, createdBy: id(), audience: 'parents' }).validateSync().errors.audience);
    const idx = Announcement.schema.indexes().find(([k]) => k['erpSource.record'] === 1);
    assert.equal(idx[1].unique, true);
    assert.deepEqual(idx[1].partialFilterExpression, { 'erpSource.record': { $type: 'objectId' } });
  });

  it('the connection DTO never contains the secret or ciphertext', () => {
    const c = new ErpConnection({ name: 'ERP', mode: 'rest', baseUrl: 'https://erp.example.edu', createdBy: id(), auth: { type: 'bearer', encryptedSecret: { iv: 'aXY=', tag: 'dGFn', data: 'c2VjcmV0' }, secretUpdatedAt: new Date() } });
    const dto = toConnectionDTO(c);
    assert.ok(!JSON.stringify(dto).includes('c2VjcmV0'));
    assert.equal(dto.auth.hasStoredSecret, true);
    assert.equal(dto.state, 'not_verified');
    assert.equal(dto.verifiedLive, false);
    const mock = toConnectionDTO(new ErpConnection({ name: 'M', mode: 'mock', createdBy: id(), baseUrl: 'https://ignored', liveVerifiedAt: new Date(), lastTest: { ok: true } }));
    assert.equal(mock.verifiedLive, false, 'a MOCK connection is never a verified live ERP');
    assert.equal(mock.state, 'mock');
    assert.equal(mock.baseUrl, '');
  });
});
```

### `backend/tests/erp.test.js`

**Purpose:** NEW. 30 HTTP integration tests (in-memory MongoDB + fake REST ERP).

```javascript
import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';

// Phase 8 — ERP integration over HTTP with in-memory MongoDB and a LOCAL fake REST ERP.
// Requirement numbers refer to the Phase 8 test list.

// ---- fake REST ERP (data can be changed between syncs)
const ERP_KEY = 'erp-integration-key-41c8e2';
const day = (n) => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10);
let erpData;
let erpFail = null; // null | 500 | 401
let erpHits = 0;
const resetErp = () => {
  erpData = {
    '/v1/exams': { data: [
      { exam_id: 'EX-100', course: { name: 'Data Structures', code: 'CS201' }, dept: 'CSE', on: day(5), from: '10:00', to: '12:00', room: 'Block A 101' },
      { exam_id: 'EX-101', course: { name: 'Compilers' }, dept: 'CSE', on: '31-02-2027' }, // invalid date
      { exam_id: 'EX-100', course: { name: 'Data Structures', code: 'CS201' }, dept: 'CSE', on: day(5), from: '10:00', to: '12:00', room: 'Block A 101' }, // duplicate
      { course: { name: 'No id' }, dept: 'CSE', on: day(6) }, // no id → invalid
    ] },
    '/v1/holidays': [{ externalId: 'HOL-1', name: 'Sankranti', date: day(20) }],
  };
};
resetErp();
const fake = http.createServer((req, res) => {
  erpHits += 1;
  const send = (s, b) => {
    res.writeHead(s, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(b));
  };
  if (req.headers['x-api-key'] !== ERP_KEY || erpFail === 401) return send(401, { error: 'bad key' });
  if (erpFail === 500) return send(500, { error: 'down' });
  const p = req.url.split('?')[0];
  if (p === '/v1/health') return send(200, { ok: true });
  if (!erpData[p]) return send(404, {});
  return send(200, erpData[p]);
});
await new Promise((r) => fake.listen(0, '127.0.0.1', r));
const ERP_URL = `http://127.0.0.1:${fake.address().port}`;

process.env.ERP_ENCRYPTION_KEY = 'b'.repeat(64);
process.env.ERP_CRED_TEST_ERP = ERP_KEY;
process.env.ERP_RATE_LIMIT_PER_MINUTE = '60';
process.env.ERP_MAX_RETRIES = '0';

const { createApp } = await import('../src/app.js');
const { Announcement, AuditLog, Campus, Department, ErpConnection, ErpRecord, ErpSyncRun, Job, Notification, Screen } = await import('../src/models/index.js');
const { planAll, runDue } = await import('../src/jobs/scheduleWorker.js');
const { MockProvider } = await import('../src/services/ai/providers.js');
const { getAiProvider, setAiProvider } = await import('../src/services/ai/aiService.js');
const { bearer, createUser, startDb, stopDb } = await import('./helpers/testUtils.js');

const app = createApp();
const u = {};
let cseScreen;
const api = (user) => ({
  get: (p) => request(app).get(`/api/erp${p}`).set(bearer(user)),
  post: (p, b = {}) => request(app).post(`/api/erp${p}`).set(bearer(user)).send(b),
  put: (p, b = {}) => request(app).put(`/api/erp${p}`).set(bearer(user)).send(b),
  del: (p) => request(app).delete(`/api/erp${p}`).set(bearer(user)),
});
const restConn = (over = {}) => ({
  name: 'College ERP (test)',
  mode: 'rest',
  baseUrl: ERP_URL,
  testPath: '/v1/health',
  auth: { type: 'api_key_header', headerName: 'X-API-Key', credentialEnv: 'ERP_CRED_TEST_ERP' },
  endpoints: [
    { type: 'exam', path: '/v1/exams', fieldMap: { externalId: 'exam_id', subject: 'course.name', courseCode: 'course.code', department: 'dept', date: 'on', startTime: 'from', endTime: 'to', venue: 'room' } },
    { type: 'holiday', path: '/v1/holidays' },
  ],
  ...over,
});

before(async () => {
  await startDb();
  const campus = await Campus.create({ name: 'ERP College', code: 'ERPC' });
  const cse = await Department.create({ name: 'Computer Science and Engineering', code: 'CSE', campus: campus._id });
  cseScreen = await Screen.create({ name: 'CSE Block LED', code: 'ERP-CSE', slug: 'erp-cse', campus: campus._id, departments: [cse._id], dimensions: { widthPx: 384, heightPx: 96 } });
  u.admin = await createUser({ role: 'super_admin', email: 'admin@erp.local' });
  u.admin2 = await createUser({ role: 'super_admin', email: 'admin2@erp.local' });
  u.principal = await createUser({ role: 'principal', email: 'principal@erp.local' });
  u.staff = await createUser({ role: 'staff', email: 'staff@erp.local', department: cse._id, campus: campus._id });
  u.operator = await createUser({ role: 'led_operator', email: 'operator@erp.local' });
  u.viewer = await createUser({ role: 'viewer', email: 'viewer@erp.local' });
});

after(async () => {
  await stopDb();
  fake.close();
});

describe('10. unauthorized access', () => {
  it('no token 401; staff, operator, viewer 403; principal may read but not manage', async () => {
    await request(app).get('/api/erp/dashboard').expect(401);
    for (const who of ['staff', 'operator', 'viewer']) {
      await api(u[who]).get('/dashboard').expect(403);
      await api(u[who]).post('/connections', { name: 'x', mode: 'mock' }).expect(403);
    }
    await api(u.principal).get('/dashboard').expect(200);
    await api(u.principal).post('/connections', { name: 'Mine', mode: 'mock' }).expect(403);
    await api(u.principal).post('/sync', { connectionId: '0123456789abcdef01234567' }).expect(403);
  });
});

describe('connections and credentials', () => {
  let mockId;
  it('creates a MOCK connection with all endpoints; it is never "verified live"', async () => {
    const r = await api(u.admin).post('/connections', { name: 'Sample ERP', mode: 'mock' }).expect(201);
    mockId = r.body.data._id;
    assert.equal(r.body.data.endpoints.length, 7);
    assert.equal(r.body.data.state, 'mock');
    const t = await api(u.admin).post('/test-connection', { connectionId: mockId }).expect(200);
    assert.equal(t.body.data.ok, true);
    assert.equal(t.body.data.mock, true);
    assert.equal(t.body.data.verifiedLive, false);
  });

  it('stores an entered secret encrypted and never returns or logs it', async () => {
    const r = await api(u.admin).post('/connections', restConn({ name: 'Secret ERP', auth: { type: 'bearer', secret: 'super-secret-token-123' } })).expect(201);
    assert.equal(r.body.data.auth.hasStoredSecret, true);
    assert.equal(r.body.data.auth.credentialSource, 'stored');
    assert.ok(!JSON.stringify(r.body).includes('super-secret-token-123'));
    const raw = await ErpConnection.findById(r.body.data._id).select('+auth.encryptedSecret').lean();
    assert.ok(raw.auth.encryptedSecret.data && !JSON.stringify(raw).includes('super-secret-token-123'));
    const list = await api(u.principal).get('/connections').expect(200);
    assert.ok(!JSON.stringify(list.body).includes('encryptedSecret'));
    const audits = await AuditLog.find({ action: /^erp\./ }).lean();
    assert.ok(!JSON.stringify(audits).includes('super-secret-token-123'));
  });

  it('validates configuration: env var names, URLs, paths, field maps, intervals', async () => {
    const bad = [
      restConn({ name: 'Bad env', auth: { type: 'api_key_header', credentialEnv: 'JWT_SECRET' } }),
      restConn({ name: 'Bad url', baseUrl: 'http://169.254.169.254' }),
      restConn({ name: 'Bad path', endpoints: [{ type: 'exam', path: '//evil.example/x' }] }),
      restConn({ name: 'Bad map', endpoints: [{ type: 'exam', path: '/v1/exams', fieldMap: { salary: 'x' } }] }),
      restConn({ name: 'Too often', syncIntervalMinutes: 1 }),
      restConn({ name: 'No cred', auth: { type: 'bearer' } }),
      { name: 'Smuggle', mode: 'mock', liveVerifiedAt: new Date().toISOString() },
    ];
    for (const body of bad) {
      const r = await api(u.admin).post('/connections', body);
      assert.equal(r.status, 400, `${body.name}: ${JSON.stringify(r.body.error)}`);
    }
  });

  it('archive erases the stored secret', async () => {
    const r = await api(u.admin).post('/connections', restConn({ name: 'To archive', auth: { type: 'bearer', secret: 'tmp-secret-xyz' } })).expect(201);
    await api(u.admin).del(`/connections/${r.body.data._id}`).expect(200);
    const raw = await ErpConnection.findById(r.body.data._id).select('+auth.encryptedSecret').lean();
    assert.equal(raw.auth.encryptedSecret, null);
    assert.ok(raw.archivedAt);
    await api(u.admin).post('/sync', { connectionId: r.body.data._id }).expect(404);
  });
});

describe('1–4, 6–7. live REST connection, sync, duplicates, invalid data', () => {
  let connId;
  it('1. tests the REST ERP and marks it verified live', async () => {
    const r = await api(u.admin).post('/connections', restConn()).expect(201);
    connId = r.body.data._id;
    assert.equal(r.body.data.state, 'not_verified');
    const t = await api(u.admin).post('/test-connection', { connectionId: connId }).expect(200);
    assert.equal(t.body.data.ok, true);
    assert.equal(t.body.data.verifiedLive, true);
    assert.equal(t.body.data.connection.state, 'connected');
  });

  it('2. invalid credentials: test fails, verification is withdrawn, key not shown', async () => {
    process.env.ERP_CRED_TEST_ERP = 'wrong-key';
    const t = await api(u.admin).post('/test-connection', { connectionId: connId }).expect(200);
    process.env.ERP_CRED_TEST_ERP = ERP_KEY;
    assert.equal(t.body.data.ok, false);
    assert.equal(t.body.data.code, 'ERP_AUTH_FAILED');
    assert.equal(t.body.data.verifiedLive, false);
    assert.ok(!JSON.stringify(t.body).includes('wrong-key'));
    await api(u.admin).post('/test-connection', { connectionId: connId }).expect(200);
  });

  it('unsaved settings can be tested before saving (nothing is stored)', async () => {
    const before = await ErpConnection.countDocuments();
    const t = await api(u.admin).post('/test-connection', { config: { mode: 'rest', baseUrl: ERP_URL, testPath: '/v1/health', auth: { type: 'api_key_header', secret: ERP_KEY } } }).expect(200);
    assert.equal(t.body.data.ok, true);
    assert.equal(t.body.data.verifiedLive, false);
    assert.equal(await ErpConnection.countDocuments(), before);
  });

  it('4 & 7. manual sync imports valid data and keeps invalid items aside', async () => {
    const r = await api(u.admin).post('/sync', { connectionId: connId }).expect(200);
    const run = r.body.data;
    assert.equal(run.status, 'success');
    assert.equal(run.counts.fetched, 5);
    assert.equal(run.counts.created, 2);
    assert.equal(run.counts.invalid, 2);
    assert.equal(run.counts.duplicates, 1);
    const exam = await ErpRecord.findOne({ externalId: 'EX-100' }).lean();
    assert.equal(exam.data.subject, 'Data Structures');
    assert.equal(exam.data.venue, 'Block A 101');
    assert.ok(exam.department, 'department matched by code');
    const bad = await ErpRecord.findOne({ externalId: 'EX-101' }).lean();
    assert.equal(bad.status, 'invalid');
    assert.equal(bad.validationErrors[0].field, 'date');
    const list = await api(u.principal).get('/imported-records?status=invalid').expect(200);
    assert.equal(list.body.meta.total, 2);
  });

  it('6. duplicate prevention: syncing again changes nothing', async () => {
    const r = await api(u.admin).post('/sync', { connectionId: connId }).expect(200);
    assert.equal(r.body.data.counts.created, 0);
    assert.equal(r.body.data.counts.unchanged, 2);
    assert.equal(await ErpRecord.countDocuments({ connection: connId }), 4);
  });

  it('changed data becomes a new version; records the ERP dropped are marked removed', async () => {
    erpData['/v1/exams'].data[0].room = 'Block B 202';
    erpData['/v1/holidays'] = [];
    const r = await api(u.admin).post('/sync', { connectionId: connId }).expect(200);
    assert.equal(r.body.data.counts.updated, 1);
    const exam = await ErpRecord.findOne({ externalId: 'EX-100' }).lean();
    assert.equal(exam.version, 2);
    assert.equal(exam.data.venue, 'Block B 202');
    assert.equal((await ErpRecord.findOne({ externalId: 'HOL-1' }).lean()).status, 'removed');
    resetErp();
  });

  it('a second sync while one runs is refused (one at a time)', async () => {
    await ErpConnection.updateOne({ _id: connId }, { $set: { 'syncLock.owner': 'other', 'syncLock.until': new Date(Date.now() + 60_000) } });
    const r = await api(u.admin).post('/sync', { connectionId: connId }).expect(409);
    assert.equal(r.body.error.code, 'ERP_SYNC_IN_PROGRESS');
    await ErpConnection.updateOne({ _id: connId }, { $set: { 'syncLock.owner': null, 'syncLock.until': null } });
  });

  describe('3 & 11. failures, notification once, recovery', () => {
    it('a failed sync returns 502 with the run, notifies admins ONCE per failure streak', async () => {
      const notesBefore = await Notification.countDocuments({ type: 'erp_sync_failed' });
      const removedBefore = await ErpRecord.countDocuments({ connection: connId, status: 'removed' });
      erpFail = 500;
      const r1 = await api(u.admin).post('/sync', { connectionId: connId }).expect(502);
      assert.equal(r1.body.error.code, 'ERP_SYNC_FAILED');
      assert.equal(r1.body.error.details.run.status, 'failed');
      await api(u.admin).post('/sync', { connectionId: connId }).expect(502);
      const notes = (await Notification.countDocuments({ type: 'erp_sync_failed' })) - notesBefore;
      assert.equal(notes, 2, 'one per ERP manager (2 super admins), not one per failed attempt');
      assert.equal((await ErpConnection.findById(connId).lean()).consecutiveFailures, 2);
      assert.equal(await ErpRecord.countDocuments({ connection: connId, status: 'removed' }), removedBefore, 'a failed fetch never marks records removed');
    });

    it('11. recovers: the next successful sync resets the failure count', async () => {
      erpFail = null;
      const r = await api(u.admin).post('/sync', { connectionId: connId }).expect(200);
      assert.equal(r.body.data.status, 'success');
      const c = await ErpConnection.findById(connId).lean();
      assert.equal(c.consecutiveFailures, 0);
      assert.equal(c.lastSyncStatus, 'success');
    });

    it('a partial failure keeps the endpoints that worked', async () => {
      erpData['/v1/holidays'] = undefined;
      delete erpData['/v1/holidays'];
      const r = await api(u.admin).post('/sync', { connectionId: connId }).expect(200);
      assert.equal(r.body.data.status, 'partial');
      assert.equal(r.body.data.perType.find((p) => p.type === 'holiday').ok, false);
      assert.notEqual((await ErpRecord.findOne({ externalId: 'HOL-1' }).lean()).status, 'removed', 'not marked removed when its endpoint failed');
      resetErp();
    });
  });

  describe('5. scheduled synchronisation (Phase 6 job queue)', () => {
    it('enqueues one job per interval slot and runs it', async () => {
      await api(u.admin).put(`/connections/${connId}`, { syncIntervalMinutes: 60 }).expect(200);
      const later = new Date(Date.now() + 2 * 3600e3);
      await planAll(later);
      await planAll(later); // planning twice must not duplicate
      assert.equal(await Job.countDocuments({ type: 'erp.sync', ref: connId }), 1);
      const runsBefore = await ErpSyncRun.countDocuments({ connection: connId, trigger: 'scheduled' });
      await runDue(later);
      assert.equal(await ErpSyncRun.countDocuments({ connection: connId, trigger: 'scheduled' }), runsBefore + 1);
    });

    it('11. a failed scheduled sync is retried by the queue and recovers', async () => {
      const t = new Date(Date.now() + 5 * 3600e3);
      erpFail = 500;
      await planAll(t);
      await runDue(t, { max: 1 }); // one attempt (the retry is due a few seconds later in real time)
      const job = await Job.findOne({ type: 'erp.sync', ref: connId }).sort({ createdAt: -1 }).lean();
      assert.equal(job.status, 'queued', 'scheduled for a retry');
      assert.ok(job.attempts >= 1 && job.lastError);
      erpFail = null;
      await runDue(new Date(job.runAt.getTime() + 1000), { max: 1 });
      const after = await Job.findById(job._id).lean();
      assert.equal(after.status, 'completed');
      const last = await ErpSyncRun.findOne({ connection: connId }).sort({ startedAt: -1 }).lean();
      assert.equal(last.trigger, 'retry');
      assert.equal(last.status, 'success');
    });

    it('a run interrupted by a crash is closed as failed by the planner', async () => {
      const stuck = await ErpSyncRun.create({ connection: connId, mode: 'rest', trigger: 'scheduled', status: 'running', startedAt: new Date(Date.now() - 3600e3) });
      await planAll(new Date());
      const r = await ErpSyncRun.findById(stuck._id).lean();
      assert.equal(r.status, 'failed');
      assert.match(r.message, /Interrupted/);
      await api(u.admin).put(`/connections/${connId}`, { syncIntervalMinutes: 0 }).expect(200);
    });
  });

  describe('8–9. announcement drafts and the human approval workflow', () => {
    let recordId;
    let annId;
    it('8. preview shows the draft and what is missing; nothing is created', async () => {
      recordId = String((await ErpRecord.findOne({ externalId: 'EX-100' }).lean())._id);
      const before = await Announcement.countDocuments();
      const r = await api(u.principal).get(`/records/${recordId}`).expect(200);
      assert.equal(r.body.data.eligible, true);
      assert.equal(r.body.data.preview.title, 'Examination: Data Structures (CS201)');
      assert.equal(r.body.data.preview.screens[0].name, 'CSE Block LED');
      assert.equal(await Announcement.countDocuments(), before);
    });

    it('only ERP managers may create drafts', async () => {
      await api(u.principal).post(`/records/${recordId}/create-announcement`).expect(403);
      await api(u.staff).post(`/records/${recordId}/create-announcement`).expect(403);
    });

    it('8. creates a DRAFT through the normal announcement rules', async () => {
      const r = await api(u.admin).post(`/records/${recordId}/create-announcement`, {}).expect(201);
      const a = r.body.data.announcement;
      annId = a._id;
      assert.equal(a.status, 'draft');
      assert.equal(a.category, 'examination');
      assert.equal(a.audience, 'students');
      assert.equal(a.targetScreens[0].name, 'CSE Block LED');
      assert.equal(a.targetDepartments[0].code, 'CSE');
      assert.equal(a.erpSource.type, 'exam');
      assert.equal(a.erpSource.mock, false);
      const rec = await ErpRecord.findById(recordId).lean();
      assert.equal(rec.status, 'draft_created');
      assert.ok(await AuditLog.exists({ action: 'erp.record.draft', entityId: recordId }));
    });

    it('6. no duplicate draft for the same record version', async () => {
      const r = await api(u.admin).post(`/records/${recordId}/create-announcement`, {}).expect(409);
      assert.equal(r.body.error.code, 'ERP_DRAFT_EXISTS');
      assert.equal(await Announcement.countDocuments({ 'erpSource.record': recordId }), 1);
    });

    it('erpSource cannot be forged through the normal announcement API', async () => {
      const r = await request(app).post('/api/announcements').set(bearer(u.admin)).send({ title: 'Forged', category: 'general', content: { text: 'x' }, erpSource: { record: recordId } });
      assert.equal(r.status, 400);
    });

    it('9. never published automatically: it waits for a person to submit and the Principal to approve', async () => {
      assert.equal((await Announcement.findById(annId).lean()).status, 'draft');
      const s = await request(app).post(`/api/announcements/${annId}/submit`).set(bearer(u.admin)).expect(200);
      assert.equal(s.body.data.status, 'pending');
      const a = await request(app).post(`/api/approvals/${annId}/approve`).set(bearer(u.principal)).send({ comment: 'ok' }).expect(200);
      assert.ok(['approved', 'scheduled'].includes(a.body.data.announcement.status), a.body.data.announcement.status);
      assert.notEqual((await Announcement.findById(annId).lean()).status, 'published', 'approval does not publish; an operator publishes');
      const detail = await api(u.principal).get(`/records/${recordId}`).expect(200);
      assert.ok(['approved', 'scheduled'].includes(detail.body.data.announcement.status));
    });

    it('a changed record is flagged and may get a new draft for the new version', async () => {
      erpData['/v1/exams'].data[0].from = '11:00';
      await api(u.admin).post('/sync', { connectionId: connId }).expect(200);
      const rec = await ErpRecord.findById(recordId).lean();
      assert.equal(rec.changedSinceDraft, true);
      assert.equal(rec.status, 'updated');
      const r = await api(u.admin).post(`/records/${recordId}/create-announcement`, {}).expect(201);
      assert.match(r.body.data.announcement.description, /11:00 AM/);
      resetErp();
    });

    it('invalid and past records cannot become announcements', async () => {
      const bad = await ErpRecord.findOne({ externalId: 'EX-101' }).lean();
      const r = await api(u.admin).post(`/records/${bad._id}/create-announcement`, {}).expect(422);
      assert.equal(r.body.error.code, 'ERP_RECORD_NOT_ELIGIBLE');
      const past = await ErpRecord.create({ connection: connId, type: 'holiday', externalId: 'HOL-OLD', hash: 'x', data: { externalId: 'HOL-OLD', name: 'Old', date: '2020-01-01' } });
      const p = await api(u.admin).post(`/records/${past._id}/create-announcement`, {}).expect(422);
      assert.equal(p.body.error.code, 'ERP_RECORD_EXPIRED');
    });

    it('Telugu via the Phase 7 AI module: the draft then needs the human review before submission', async () => {
      const real = getAiProvider();
      setAiProvider(new MockProvider());
      try {
        const hol = await ErpRecord.findOne({ externalId: 'HOL-1' }).lean();
        const r = await api(u.admin).post(`/records/${hol._id}/create-announcement`, { translate: true, targetScreens: [String(cseScreen._id)] }).expect(201);
        const a = r.body.data.announcement;
        assert.equal(a.generatedByAI, true);
        assert.equal(a.primaryLanguage, 'both');
        assert.ok(a.languageVersions.te?.title);
        const s = await request(app).post(`/api/announcements/${a._id}/submit`).set(bearer(u.admin)).expect(400);
        assert.ok(s.body.error.details.some((d) => d.field === 'aiReview'));
      } finally {
        setAiProvider(real);
      }
    });
  });

  describe('automatic drafts', () => {
    it('eligible new records become drafts only (never submitted); one summary notification', async () => {
      const r = await api(u.admin).post('/connections', { name: 'Auto drafts (mock)', mode: 'mock', autoDraftTypes: ['holiday', 'event'] }).expect(201);
      const notesBefore = await Notification.countDocuments({ type: 'erp_drafts_created' });
      const s = await api(u.admin).post('/sync', { connectionId: r.body.data._id }).expect(200);
      assert.ok(s.body.data.counts.drafts >= 3, JSON.stringify(s.body.data.counts));
      const drafts = await Announcement.find({ 'erpSource.connection': r.body.data._id }).lean();
      assert.ok(drafts.every((d) => d.status === 'draft' && d.erpSource.mock && d.title.startsWith('[MOCK]')));
      assert.equal((await Notification.countDocuments({ type: 'erp_drafts_created' })) - notesBefore, 1);
      const again = await api(u.admin).post('/sync', { connectionId: r.body.data._id }).expect(200);
      assert.equal(again.body.data.counts.drafts, 0, 'unchanged records do not create drafts again');
    });
  });

  describe('dashboard and history', () => {
    it('shows status, totals, success/failure counts, pending drafts and recent logs', async () => {
      const r = await api(u.principal).get('/dashboard').expect(200);
      const d = r.body.data;
      assert.ok(d.totals.importedRecords > 0);
      assert.ok(d.totals.successfulSyncs > 0);
      assert.ok(d.totals.failedSyncs > 0);
      assert.ok(d.totals.pendingDrafts > 0);
      assert.ok(d.recentRuns.length > 0);
      assert.ok(d.totals.lastSyncAt);
      assert.ok(d.connections.some((c) => c.state === 'connected'));
      assert.ok(d.connections.some((c) => c.state === 'mock'));
      assert.deepEqual(d.environment.credentialEnvs, ['ERP_CRED_TEST_ERP'], 'names only');
      assert.ok(!JSON.stringify(d).includes(ERP_KEY));
      const h = await api(u.principal).get(`/sync-history?connection=${connId}&status=failed`).expect(200);
      assert.ok(h.body.data.every((x) => x.status === 'failed'));
    });
  });

  describe('rate limiting', () => {
    it('sync and test calls are limited per user', async () => {
      let limited = null;
      for (let i = 0; i < 70 && !limited; i += 1) {
        const r = await api(u.admin2).post('/test-connection', { connectionId: connId });
        if (r.status === 429) limited = r;
      }
      assert.ok(limited);
      assert.equal(limited.body.error.code, 'RATE_LIMITED');
      await api(u.admin).post('/test-connection', { connectionId: connId }).expect(200);
    });
  });
});
```

---

## Frontend

### `frontend/package.json`

**Purpose:** UPDATED. Version 0.8.0; ERP helper tests in npm test.

```json
{
  "name": "smart-campus-led-frontend",
  "version": "0.8.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "test": "node --test src/ai/speech.test.js src/ai/editorModel.test.js src/erp/erpMeta.test.js"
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

**Purpose:** UPDATED. ERP_READ, ERP_MANAGE.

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

**Purpose:** UPDATED. erpApi.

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
```

### `frontend/src/erp/erpMeta.js`

**Purpose:** NEW. Labels, field lists, form → API body, display helpers.

```javascript
/**
 * Phase 8 — ERP labels and pure helpers for the ERP pages (unit-tested with `npm test`).
 * Field lists mirror backend/src/services/erp/erpPolicy.js (ERP_SCHEMAS).
 */

export const ERP_TYPES = [
  { value: 'exam', label: 'Examination schedules', short: 'Exams' },
  { value: 'calendar', label: 'Academic calendar', short: 'Calendar' },
  { value: 'holiday', label: 'Holidays', short: 'Holidays' },
  { value: 'placement', label: 'Placement announcements', short: 'Placements' },
  { value: 'department', label: 'Departments', short: 'Departments' },
  { value: 'event', label: 'College events', short: 'Events' },
  { value: 'announcement', label: 'Student / staff notices', short: 'Notices' },
];
export const TYPE_LABEL = Object.fromEntries(ERP_TYPES.map((t) => [t.value, t.label]));
export const TYPE_SHORT = Object.fromEntries(ERP_TYPES.map((t) => [t.value, t.short]));
export const ANNOUNCEABLE = ['exam', 'calendar', 'holiday', 'placement', 'event', 'announcement'];

export const ERP_FIELDS = {
  exam: ['externalId', 'subject', 'courseCode', 'examType', 'department', 'semester', 'date', 'startTime', 'endTime', 'venue'],
  calendar: ['externalId', 'title', 'startDate', 'endDate', 'category', 'description'],
  holiday: ['externalId', 'name', 'date', 'endDate', 'description'],
  placement: ['externalId', 'company', 'role', 'driveDate', 'registrationDeadline', 'eligibleDepartments', 'eligibility', 'venue', 'description'],
  department: ['externalId', 'code', 'name', 'hod'],
  event: ['externalId', 'title', 'date', 'startTime', 'endDate', 'endTime', 'venue', 'department', 'organizer', 'description'],
  announcement: ['externalId', 'title', 'body', 'audience', 'department', 'validFrom', 'validUntil'],
};
export const REQUIRED_FIELDS = {
  exam: ['externalId', 'subject', 'date'],
  calendar: ['externalId', 'title', 'startDate'],
  holiday: ['externalId', 'name', 'date'],
  placement: ['externalId', 'company'],
  department: ['externalId', 'code', 'name'],
  event: ['externalId', 'title', 'date'],
  announcement: ['externalId', 'title', 'body', 'audience'],
};

/** Connection states from the server → badge text and colours. */
export const CONNECTION_STATES = {
  connected: { label: 'Live · verified', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-emerald-500' },
  not_verified: { label: 'Live · not verified', cls: 'bg-amber-50 text-amber-800 ring-amber-200', dot: 'bg-amber-500' },
  error: { label: 'Error', cls: 'bg-red-50 text-red-700 ring-red-200', dot: 'bg-red-500' },
  mock: { label: 'MOCK · sample data', cls: 'bg-violet-50 text-violet-700 ring-violet-200', dot: 'bg-violet-500' },
  mock_error: { label: 'MOCK · failing', cls: 'bg-red-50 text-red-700 ring-red-200', dot: 'bg-red-500' },
  inactive: { label: 'Switched off', cls: 'bg-slate-100 text-slate-600 ring-slate-200', dot: 'bg-slate-400' },
};

export const RUN_STATUS = {
  success: { label: 'Success', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  partial: { label: 'Partial', cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
  failed: { label: 'Failed', cls: 'bg-red-50 text-red-700 ring-red-200' },
  running: { label: 'Running', cls: 'bg-sky-50 text-sky-700 ring-sky-200' },
};

export const RECORD_STATUS = {
  new: { label: 'New', cls: 'bg-sky-50 text-sky-700 ring-sky-200' },
  updated: { label: 'Updated', cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
  unchanged: { label: 'Imported', cls: 'bg-slate-100 text-slate-600 ring-slate-200' },
  invalid: { label: 'Invalid', cls: 'bg-red-50 text-red-700 ring-red-200' },
  draft_created: { label: 'Draft created', cls: 'bg-violet-50 text-violet-700 ring-violet-200' },
  ignored: { label: 'Ignored', cls: 'bg-slate-100 text-slate-500 ring-slate-200' },
  removed: { label: 'Removed in ERP', cls: 'bg-slate-100 text-slate-500 ring-slate-200' },
};

export const AUTH_TYPES = [
  { value: 'none', label: 'None (open endpoint)' },
  { value: 'api_key_header', label: 'API key in a header' },
  { value: 'bearer', label: 'Bearer token' },
  { value: 'basic', label: 'Username + password (Basic)' },
];

export const INTERVALS = [
  { value: 0, label: 'Manual only' },
  { value: 15, label: 'Every 15 minutes' },
  { value: 30, label: 'Every 30 minutes' },
  { value: 60, label: 'Every hour' },
  { value: 360, label: 'Every 6 hours' },
  { value: 1440, label: 'Once a day' },
];

/** "ourField = their.path" lines ⇄ fieldMap object. Returns { map, errors }. */
export function parseFieldMap(text, type) {
  const map = {};
  const errors = [];
  const known = ERP_FIELDS[type] || [];
  String(text || '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .forEach((l, i) => {
      const m = /^([A-Za-z]+)\s*[=:]\s*([A-Za-z0-9_.]+)$/.exec(l);
      if (!m) errors.push(`Line ${i + 1}: use "ourField = erp.field.path"`);
      else if (!known.includes(m[1])) errors.push(`Line ${i + 1}: "${m[1]}" is not a ${type} field`);
      else map[m[1]] = m[2];
    });
  return { map, errors };
}
export const fieldMapToText = (map = {}) =>
  Object.entries(map)
    .map(([k, v]) => `${k} = ${v}`)
    .join('\n');

/** Endpoint rows for the form: all 7 types, filled from saved endpoints. */
export function endpointRows(saved = []) {
  return ERP_TYPES.map((t) => {
    const e = saved.find((x) => x.type === t.value);
    return { type: t.value, enabled: Boolean(e?.enabled), path: e?.path || '', itemsPath: e?.itemsPath || '', fieldMapText: fieldMapToText(e?.fieldMap) };
  });
}

/** Form state → API body (only what the server accepts). Returns { body, errors }. */
export function toConnectionBody(f, { isNew }) {
  const errors = {};
  const body = { name: f.name.trim(), mode: f.mode, syncIntervalMinutes: Number(f.syncIntervalMinutes) || 0, autoDraftTypes: f.autoDraftTypes, translateToTelugu: f.translateToTelugu, isActive: f.isActive };
  if (f.vendor !== undefined) body.vendor = f.vendor.trim();
  if (body.name.length < 3) errors.name = 'At least 3 characters';
  if (f.mode === 'mock') {
    body.mockScenario = f.mockScenario;
    return { body, errors };
  }
  body.baseUrl = f.baseUrl.trim();
  body.testPath = f.testPath.trim();
  if (!/^https?:\/\/[^\s/?#]+(\/[^\s?#]*)?$/i.test(body.baseUrl)) errors.baseUrl = 'Enter the ERP address, e.g. https://erp.college.edu';
  if (body.testPath && !body.testPath.startsWith('/')) errors.testPath = 'Must start with /';
  const auth = { type: f.authType };
  if (f.authType === 'api_key_header') auth.headerName = f.headerName.trim() || 'X-API-Key';
  if (f.authType === 'basic') {
    auth.username = f.username.trim();
    if (!auth.username) errors.username = 'Required for Basic authentication';
  }
  if (f.authType !== 'none') {
    if (f.credentialSource === 'env') {
      auth.credentialEnv = f.credentialEnv.trim();
      if (!/^ERP_CRED_[A-Z0-9_]{1,60}$/.test(auth.credentialEnv)) errors.credentialEnv = 'Name of a server variable starting with ERP_CRED_';
    } else if (f.secret) {
      auth.secret = f.secret;
    } else if (isNew || !f.hasStoredSecret) {
      errors.secret = 'Enter the secret (it is stored encrypted and never shown again)';
    }
  }
  body.auth = auth;
  const endpoints = [];
  f.endpoints.forEach((e, i) => {
    if (!e.enabled && !e.path) return;
    if (!e.path.startsWith('/') || e.path.startsWith('//') || e.path.includes('..')) errors[`endpoints.${i}.path`] = 'Path must start with / (no full URLs or ..)';
    const { map, errors: mapErrors } = parseFieldMap(e.fieldMapText, e.type);
    if (mapErrors.length) errors[`endpoints.${i}.fieldMap`] = mapErrors.join('; ');
    endpoints.push({ type: e.type, path: e.path.trim(), enabled: e.enabled, itemsPath: e.itemsPath.trim(), fieldMap: map });
  });
  if (!endpoints.some((e) => e.enabled)) errors.endpoints = 'Enable at least one endpoint';
  body.endpoints = endpoints;
  return { body, errors };
}

/** Human summary of a sync run's counts. */
export function runSummary(run) {
  const c = run?.counts || {};
  const parts = [`${c.fetched || 0} fetched`, `${c.created || 0} new`, `${c.updated || 0} updated`];
  if (c.invalid) parts.push(`${c.invalid} invalid`);
  if (c.duplicates) parts.push(`${c.duplicates} duplicate`);
  if (c.drafts) parts.push(`${c.drafts} draft${c.drafts === 1 ? '' : 's'}`);
  return parts.join(' · ');
}

/** Title-ish label for a record, whatever its type. */
export function recordTitle(r) {
  const d = r?.data || {};
  return d.title || d.subject || d.name || d.company || r?.externalId || '(no title)';
}

/** Ordered [label, value] pairs of a record's data for display. */
export function recordFields(type, data = {}) {
  return (ERP_FIELDS[type] || Object.keys(data)).filter((k) => data[k] !== undefined && data[k] !== '').map((k) => [k, Array.isArray(data[k]) ? data[k].join(', ') : String(data[k])]);
}
```

### `frontend/src/erp/erpMeta.test.js`

**Purpose:** NEW. 6 pure tests.

```javascript
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { endpointRows, fieldMapToText, parseFieldMap, recordFields, recordTitle, runSummary, toConnectionBody } from './erpMeta.js';

// Phase 8 — ERP form and display helpers (no browser needed).
const restForm = (over = {}) => ({
  name: 'College ERP',
  mode: 'rest',
  vendor: '',
  baseUrl: 'https://erp.college.edu',
  testPath: '/api/health',
  authType: 'api_key_header',
  headerName: 'X-API-Key',
  username: '',
  credentialSource: 'stored',
  credentialEnv: '',
  secret: 'k3y',
  hasStoredSecret: false,
  endpoints: endpointRows([{ type: 'exam', path: '/api/exams', enabled: true, fieldMap: { subject: 'course.name' } }]),
  syncIntervalMinutes: 60,
  autoDraftTypes: [],
  translateToTelugu: false,
  isActive: true,
  mockScenario: 'normal',
  ...over,
});

describe('field mapping text', () => {
  it('round-trips and checks field names', () => {
    const { map, errors } = parseFieldMap('# comment\nsubject = course.name\ndate: exam_date\n', 'exam');
    assert.deepEqual(map, { subject: 'course.name', date: 'exam_date' });
    assert.deepEqual(errors, []);
    assert.equal(fieldMapToText(map), 'subject = course.name\ndate = exam_date');
    assert.match(parseFieldMap('salary = pay', 'exam').errors[0], /not a exam field/);
    assert.match(parseFieldMap('subject course', 'exam').errors[0], /use "ourField/);
  });
});

describe('connection form → API body', () => {
  it('REST with an entered secret', () => {
    const { body, errors } = toConnectionBody(restForm(), { isNew: true });
    assert.deepEqual(errors, {});
    assert.equal(body.auth.secret, 'k3y');
    assert.equal(body.endpoints.length, 1);
    assert.deepEqual(body.endpoints[0].fieldMap, { subject: 'course.name' });
  });

  it('REST with an environment variable; editing keeps a stored secret without re-entering', () => {
    assert.equal(toConnectionBody(restForm({ credentialSource: 'env', credentialEnv: 'ERP_CRED_MAIN', secret: '' }), { isNew: true }).body.auth.credentialEnv, 'ERP_CRED_MAIN');
    assert.ok(toConnectionBody(restForm({ credentialSource: 'env', credentialEnv: 'JWT_SECRET' }), { isNew: true }).errors.credentialEnv);
    const keep = toConnectionBody(restForm({ secret: '', hasStoredSecret: true }), { isNew: false });
    assert.deepEqual(keep.errors, {});
    assert.equal(keep.body.auth.secret, undefined);
    assert.ok(toConnectionBody(restForm({ secret: '' }), { isNew: true }).errors.secret);
  });

  it('rejects bad URLs, paths and empty endpoint lists', () => {
    assert.ok(toConnectionBody(restForm({ baseUrl: 'erp.college.edu' }), { isNew: true }).errors.baseUrl);
    assert.ok(toConnectionBody(restForm({ baseUrl: 'https://erp.college.edu/api?key=1' }), { isNew: true }).errors.baseUrl);
    const rows = endpointRows([{ type: 'exam', path: 'https://evil/x', enabled: true }]);
    assert.ok(toConnectionBody(restForm({ endpoints: rows }), { isNew: true }).errors['endpoints.0.path']);
    assert.ok(toConnectionBody(restForm({ endpoints: endpointRows([]) }), { isNew: true }).errors.endpoints);
  });

  it('mock connections send no URL or credentials', () => {
    const { body, errors } = toConnectionBody(restForm({ mode: 'mock' }), { isNew: true });
    assert.deepEqual(errors, {});
    assert.equal(body.baseUrl, undefined);
    assert.equal(body.auth, undefined);
    assert.equal(body.mockScenario, 'normal');
  });
});

describe('display helpers', () => {
  it('summaries and titles', () => {
    assert.equal(runSummary({ counts: { fetched: 5, created: 2, updated: 1, invalid: 2, duplicates: 1, drafts: 1 } }), '5 fetched · 2 new · 1 updated · 2 invalid · 1 duplicate · 1 draft');
    assert.equal(recordTitle({ type: 'placement', data: { company: 'ACME' } }), 'ACME');
    assert.equal(recordTitle({ externalId: 'X1', data: {} }), 'X1');
    assert.deepEqual(recordFields('placement', { company: 'ACME', eligibleDepartments: ['CSE', 'ECE'], role: '' }), [['company', 'ACME'], ['eligibleDepartments', 'CSE, ECE']]);
  });
});
```

### `frontend/src/components/erp/ErpBits.jsx`

**Purpose:** NEW. Status badges, MOCK tag/banner, ERP source card.

```jsx
import { Building2, FlaskConical, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CONNECTION_STATES, RECORD_STATUS, RUN_STATUS } from '../../erp/erpMeta.js';

const pill = 'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset';

export function ConnectionStateBadge({ state }) {
  const m = CONNECTION_STATES[state] || CONNECTION_STATES.inactive;
  return (
    <span className={`${pill} ${m.cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} aria-hidden />
      {m.label}
    </span>
  );
}

export function RunStatusBadge({ status }) {
  const m = RUN_STATUS[status] || RUN_STATUS.running;
  return <span className={`${pill} ${m.cls}`}>{m.label}</span>;
}

export function RecordStatusBadge({ status, ignored }) {
  const m = RECORD_STATUS[ignored ? 'ignored' : status] || RECORD_STATUS.unchanged;
  return <span className={`${pill} ${m.cls}`}>{m.label}</span>;
}

/** Information banner (violet) explaining MOCK data. */
export function MockBanner({ children }) {
  return (
    <div role="note" className="flex items-start gap-2 rounded-lg bg-violet-50 px-3 py-2.5 text-sm text-violet-900 ring-1 ring-violet-200">
      <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="flex-1">{children}</div>
    </div>
  );
}

/** Clear marker that data comes from the MOCK connection (never a real ERP). */
export function MockTag({ className = '' }) {
  return (
    <span className={`${pill} bg-violet-50 text-violet-700 ring-violet-200 ${className}`} title="Sample data from the built-in mock ERP — not real college data">
      <FlaskConical className="h-3 w-3" aria-hidden /> MOCK
    </span>
  );
}

export function LiveTag({ verified }) {
  return verified ? (
    <span className={`${pill} bg-emerald-50 text-emerald-700 ring-emerald-200`}>
      <ShieldCheck className="h-3 w-3" aria-hidden /> Verified live ERP
    </span>
  ) : null;
}

/** Shown on announcement pages: where an ERP draft came from. */
export function ErpSourceCard({ announcement: a }) {
  if (!a?.erpSource) return null;
  const s = a.erpSource;
  return (
    <section className="rounded-xl border border-sky-100 bg-white p-4 shadow-sm" aria-label="ERP source">
      <h2 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
        <Building2 className="h-4 w-4 text-sky-600" aria-hidden /> Imported from the ERP {s.mock && <MockTag />}
      </h2>
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-slate-600 sm:grid-cols-4">
        <div><dt className="text-slate-400">Connection</dt><dd className="font-medium text-slate-800">{s.connection?.name || '—'}</dd></div>
        <div><dt className="text-slate-400">Record</dt><dd className="font-medium text-slate-800">{s.type} · {s.externalId}</dd></div>
        <div><dt className="text-slate-400">Version</dt><dd className="font-medium text-slate-800">v{s.version}</dd></div>
        <div><dt className="text-slate-400">Audience</dt><dd className="font-medium capitalize text-slate-800">{a.audience || 'all'}</dd></div>
      </dl>
      {a.targetDepartments?.length > 0 && <p className="mt-2 text-xs text-slate-600">Departments: {a.targetDepartments.map((d) => d.code || d).join(', ')}</p>}
      {s.mock && <p className="mt-2 text-xs font-medium text-violet-700">Made from MOCK sample data — do not approve it as a real notice.</p>}
      <p className="mt-2 text-[11px] text-slate-400">ERP data only creates drafts. Approval and publishing work exactly as for any announcement.</p>
      {s.record && (
        <Link to={`/erp/records/${s.record}`} className="mt-1 inline-block text-xs font-medium text-navy-700 hover:underline">
          View the imported record
        </Link>
      )}
    </section>
  );
}
```

### `frontend/src/pages/erp/ErpDashboardPage.jsx`

**Purpose:** NEW. ERP Integration Dashboard.

```jsx
import { AlertTriangle, CheckCircle2, Clock, Database, FileText, History, Plug, Plus, RefreshCw, Settings2, Workflow, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { erpApi } from '../../api/endpoints.js';
import { PERM } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';
import { ConnectionStateBadge, MockBanner, MockTag, RunStatusBadge } from '../../components/erp/ErpBits.jsx';
import { Card, StatCard } from '../../components/ui/Card.jsx';
import { Button } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { useApi } from '../../hooks/useApi.js';
import { TYPE_SHORT, runSummary } from '../../erp/erpMeta.js';
import { formatDateTime, timeAgo } from '../../utils/format.js';

/**
 * ERP INTEGRATION DASHBOARD — /erp
 * Connection status (MOCK vs verified live), last sync, imported totals, sync success/failure
 * counts, ERP drafts waiting for people, and recent sync logs. Sync and test buttons for admins.
 */
function ConnectionCard({ c, canManage, onChanged }) {
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState(null);

  const test = async () => {
    setBusy('test');
    setResult(null);
    try {
      const { data } = await erpApi.test({ connectionId: c._id });
      setResult({ ok: data.ok, text: data.message });
      onChanged();
    } catch (err) {
      setResult({ ok: false, text: err.message });
    } finally {
      setBusy('');
    }
  };
  const sync = async () => {
    setBusy('sync');
    setResult(null);
    try {
      const { data } = await erpApi.sync(c._id);
      setResult({ ok: data.status !== 'failed', text: `${data.status === 'partial' ? 'Partly synchronised' : 'Synchronised'}: ${runSummary(data)}` });
      toast.success(`ERP sync ${data.status}`);
    } catch (err) {
      const run = err.details?.run;
      setResult({ ok: false, text: run ? `${err.message} (${runSummary(run)})` : err.message });
    } finally {
      setBusy('');
      onChanged();
    }
  };

  return (
    <li className="rounded-xl p-4 ring-1 ring-slate-200">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
            {c.name} {c.mode === 'mock' && <MockTag />}
          </p>
          <p className="mt-0.5 truncate text-xs text-slate-500">{c.mode === 'mock' ? 'Built-in sample data (no network)' : c.baseUrl}{c.vendor ? ` · ${c.vendor}` : ''}</p>
        </div>
        <ConnectionStateBadge state={c.state} />
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <div><dt className="text-slate-400">Last sync</dt><dd className="font-medium text-slate-700">{c.lastSyncAt ? timeAgo(c.lastSyncAt) : 'Never'}</dd></div>
        <div><dt className="text-slate-400">Result</dt><dd>{c.lastSyncStatus ? <RunStatusBadge status={c.lastSyncStatus} /> : '—'}</dd></div>
        <div><dt className="text-slate-400">Schedule</dt><dd className="font-medium text-slate-700">{c.syncIntervalMinutes ? `Every ${c.syncIntervalMinutes >= 60 ? `${c.syncIntervalMinutes / 60} h` : `${c.syncIntervalMinutes} min`}` : 'Manual'}</dd></div>
        <div><dt className="text-slate-400">Data</dt><dd className="font-medium text-slate-700">{c.endpoints.filter((e) => e.enabled).map((e) => TYPE_SHORT[e.type]).join(', ') || 'None'}</dd></div>
      </dl>
      {c.lastTest?.at && (
        <p className={`mt-2 flex items-start gap-1.5 text-xs ${c.lastTest.ok ? 'text-emerald-700' : 'text-red-700'}`}>
          {c.lastTest.ok ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> : <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />}
          Last test {timeAgo(c.lastTest.at)}: {c.lastTest.message}
        </p>
      )}
      {c.mode === 'rest' && !c.auth.credentialAvailable && (
        <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-800"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> The credential is not available on the server{c.auth.credentialEnv ? ` (${c.auth.credentialEnv} is not set)` : ''}.</p>
      )}
      {result && (
        <p className={`mt-2 rounded-lg px-3 py-2 text-xs ${result.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`} role={result.ok ? 'status' : 'alert'}>
          {result.text}
        </p>
      )}
      {canManage && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="button" className="!px-3 !py-1.5 text-xs" loading={busy === 'sync'} disabled={Boolean(busy) || !c.isActive || c.syncing} onClick={sync}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden /> {c.syncing ? 'Syncing…' : 'Sync now'}
          </Button>
          <Button type="button" variant="secondary" className="!px-3 !py-1.5 text-xs" loading={busy === 'test'} disabled={Boolean(busy)} onClick={test}>
            <Plug className="h-3.5 w-3.5" aria-hidden /> Test connection
          </Button>
          <Link to={`/erp/connections/${c._id}/edit`} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
            <Settings2 className="h-3.5 w-3.5" aria-hidden /> Settings
          </Link>
        </div>
      )}
    </li>
  );
}

export default function ErpDashboardPage() {
  const { can } = useAuth();
  const canManage = can(PERM.ERP_MANAGE);
  const { data, error, loading, reload } = useApi((opts) => erpApi.dashboard(opts), [], { pollMs: 30000 });
  const t = data?.totals;

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900 sm:text-2xl"><Workflow className="h-6 w-6 text-navy-700" aria-hidden />ERP integration</h1>
          <p className="text-sm text-slate-500">Imports academic data from the college ERP. It only creates drafts — people review, submit and approve them.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/erp/records" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2.5 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"><Database className="h-4 w-4" aria-hidden /> Imported records</Link>
          <Link to="/erp/history" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2.5 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"><History className="h-4 w-4" aria-hidden /> Sync history</Link>
          {canManage && (
            <Link to="/erp/connections/new" className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3 py-2.5 text-sm font-semibold text-white hover:bg-navy-800"><Plus className="h-4 w-4" aria-hidden /> Add connection</Link>
          )}
        </div>
      </div>

      {loading && <LoadingState label="Loading ERP status…" />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && (
        <>
          {data.connections.length > 0 && data.connections.every((c) => c.mode === 'mock') && (
            <MockBanner>Only MOCK connections are configured: everything shown is sample data, not information from your college ERP. Add a REST connection with your ERP's documented API to import real data.</MockBanner>
          )}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Imported records" value={t.importedRecords} icon={Database} hint={t.invalidRecords ? `${t.invalidRecords} invalid` : 'all valid'} tone={t.invalidRecords ? 'amber' : 'navy'} />
            <StatCard label="Last sync" value={t.lastSyncAt ? timeAgo(t.lastSyncAt) : 'Never'} icon={Clock} hint={t.lastSyncAt ? formatDateTime(t.lastSyncAt) : undefined} tone="slate" />
            <StatCard label="Successful syncs" value={t.successfulSyncs} icon={CheckCircle2} tone="green" hint={t.partialSyncs ? `+ ${t.partialSyncs} partial` : undefined} />
            <StatCard label="Failed syncs" value={t.failedSyncs} icon={XCircle} tone={t.failedSyncs ? 'red' : 'slate'} />
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Link to="/announcements?status=draft" className="block"><StatCard label="ERP drafts to review" value={t.pendingDrafts} icon={FileText} tone={t.pendingDrafts ? 'amber' : 'slate'} hint="Not yet submitted" /></Link>
            <StatCard label="Awaiting approval" value={t.awaitingApproval} icon={Clock} tone="navy" hint="Submitted to the Principal" />
            <Link to="/erp/records?changed=true" className="block"><StatCard label="Changed after drafting" value={t.changedSinceDraft} icon={AlertTriangle} tone={t.changedSinceDraft ? 'amber' : 'slate'} hint="ERP data changed" /></Link>
            <StatCard label="Connections" value={data.connections.length} icon={Plug} tone="slate" hint={`${data.connections.filter((c) => c.verifiedLive).length} verified live`} />
          </div>

          <div className="grid gap-4 lg:grid-cols-5">
            <Card title="Connections" className="lg:col-span-3">
              {data.connections.length === 0 ? (
                <EmptyState title="No ERP connection yet" description={canManage ? 'Start with a MOCK connection to try the workflow, or connect your ERP over REST.' : 'An administrator has not configured an ERP connection.'}>
                  {canManage && <Link to="/erp/connections/new" className="mt-3 inline-block text-sm font-medium text-navy-700 hover:underline">Add a connection</Link>}
                </EmptyState>
              ) : (
                <ul className="space-y-3">{data.connections.map((c) => <ConnectionCard key={c._id} c={c} canManage={canManage} onChanged={reload} />)}</ul>
              )}
            </Card>

            <div className="space-y-4 lg:col-span-2">
              <Card title="Imported by type">
                <ul className="grid grid-cols-2 gap-2 text-sm">
                  {Object.entries(t.byType).map(([type, n]) => (
                    <li key={type}>
                      <Link to={`/erp/records?type=${type}`} className="flex items-center justify-between rounded-lg px-3 py-2 ring-1 ring-slate-200 hover:bg-slate-50">
                        <span className="text-slate-600">{TYPE_SHORT[type]}</span>
                        <span className="font-semibold text-slate-900">{n}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
              <Card title="Server settings">
                <ul className="space-y-1.5 text-xs text-slate-600">
                  <li>Encrypted secret storage: <strong className={data.environment.encryptionAvailable ? 'text-emerald-700' : 'text-amber-700'}>{data.environment.encryptionAvailable ? 'available' : 'off (set ERP_ENCRYPTION_KEY)'}</strong></li>
                  <li>Credential variables on the server: {data.environment.credentialEnvs.length ? data.environment.credentialEnvs.join(', ') : 'none'}</li>
                  <li>Scheduled sync: {data.environment.scheduledSyncEnabled ? `on (minimum every ${data.environment.minSyncIntervalMinutes} min)` : 'off'}</li>
                </ul>
              </Card>
            </div>
          </div>

          <Card title="Recent synchronisation logs" action={<Link to="/erp/history" className="text-xs font-medium text-navy-700 hover:underline">All history</Link>}>
            {data.recentRuns.length === 0 ? (
              <p className="text-sm text-slate-500">No synchronisation has run yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.recentRuns.map((r) => (
                  <li key={r._id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                    <RunStatusBadge status={r.status} />
                    <span className="font-medium text-slate-800">{r.connection?.name || 'Deleted connection'}</span>
                    {r.mode === 'mock' && <MockTag />}
                    <span className="text-xs text-slate-500">{r.trigger}{r.triggeredBy?.name ? ` by ${r.triggeredBy.name}` : r.trigger !== 'manual' ? ' (scheduler)' : ''} · {timeAgo(r.startedAt)}</span>
                    <span className="w-full text-xs text-slate-600 sm:ml-auto sm:w-auto">{runSummary(r)}</span>
                    {r.message && r.status !== 'success' && <span className="w-full text-xs text-red-700">{r.message}</span>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
```

### `frontend/src/pages/erp/ErpConnectionFormPage.jsx`

**Purpose:** NEW. Connection setup and testing.

```jsx
import { ArrowLeft, Archive, CheckCircle2, FlaskConical, KeyRound, Plug, Save, Server, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { erpApi } from '../../api/endpoints.js';
import { MockBanner } from '../../components/erp/ErpBits.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Button, Field, Notice, PasswordInput, SelectInput, TextInput, inputCls } from '../../components/ui/Form.jsx';
import { ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { ANNOUNCEABLE, AUTH_TYPES, ERP_FIELDS, ERP_TYPES, INTERVALS, REQUIRED_FIELDS, TYPE_LABEL, endpointRows, toConnectionBody } from '../../erp/erpMeta.js';
import { useApi } from '../../hooks/useApi.js';

/**
 * ERP CONNECTION SETUP — /erp/connections/new and /erp/connections/:id/edit  (erp:manage)
 * MOCK mode uses built-in sample data. REST mode calls YOUR ERP's documented API: base URL,
 * authentication, one path per data type and an optional field mapping.
 * Secrets are write-only: once saved they are stored encrypted and never shown again.
 */
const EMPTY = {
  name: '',
  mode: 'mock',
  vendor: '',
  baseUrl: '',
  testPath: '',
  authType: 'api_key_header',
  headerName: 'X-API-Key',
  username: '',
  credentialSource: 'stored',
  credentialEnv: '',
  secret: '',
  hasStoredSecret: false,
  endpoints: endpointRows([]),
  syncIntervalMinutes: 0,
  autoDraftTypes: [],
  translateToTelugu: false,
  isActive: true,
  mockScenario: 'normal',
};
const textareaCls = `${inputCls} border-slate-200 font-mono text-xs focus:border-navy-500 focus:ring-navy-100`;

function fromConnection(c) {
  return {
    ...EMPTY,
    name: c.name,
    mode: c.mode,
    vendor: c.vendor || '',
    baseUrl: c.baseUrl || '',
    testPath: c.testPath || '',
    authType: c.auth.type,
    headerName: c.auth.headerName || 'X-API-Key',
    username: c.auth.username || '',
    credentialSource: c.auth.credentialEnv ? 'env' : 'stored',
    credentialEnv: c.auth.credentialEnv || '',
    hasStoredSecret: c.auth.hasStoredSecret,
    endpoints: endpointRows(c.endpoints),
    syncIntervalMinutes: c.syncIntervalMinutes,
    autoDraftTypes: c.autoDraftTypes,
    translateToTelugu: c.translateToTelugu,
    isActive: c.isActive,
    mockScenario: c.mockScenario || 'normal',
  };
}

export default function ErpConnectionFormPage() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const toast = useToast();
  const existing = useApi((opts) => (id ? erpApi.connection(id, opts) : Promise.resolve({ data: null })), [id]);
  const dash = useApi((opts) => erpApi.dashboard(opts), []);
  const [f, setF] = useState(null);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState('');
  const [test, setTest] = useState(null);

  useEffect(() => {
    if (f) return;
    if (isNew) setF({ ...EMPTY });
    else if (existing.data) setF(fromConnection(existing.data));
  }, [existing.data, f, isNew]);

  if (existing.loading || (!isNew && !f && !existing.error)) return <LoadingState label="Loading connection…" />;
  if (existing.error) return <ErrorState error={existing.error} onRetry={existing.reload} />;
  if (!f) return <LoadingState />;

  const env = dash.data?.environment;
  const set = (patch) => {
    setF((cur) => ({ ...cur, ...patch }));
    setTest(null);
  };
  const setEndpoint = (i, patch) => set({ endpoints: f.endpoints.map((e, j) => (j === i ? { ...e, ...patch } : e)) });
  const toggleDraftType = (t) => set({ autoDraftTypes: f.autoDraftTypes.includes(t) ? f.autoDraftTypes.filter((x) => x !== t) : [...f.autoDraftTypes, t] });
  const err = (k) => errors[k];

  const mapServerErrors = (e) => {
    const m = {};
    for (const d of e.details || []) if (d?.field) m[d.field.replace(/^auth\./, '')] = d.message;
    setErrors(m);
    setFormError(e.message);
  };

  const runTest = async () => {
    setTest(null);
    setFormError('');
    // Unsaved changes are tested as typed; otherwise the saved connection (with its stored secret).
    const { body, errors: v } = toConnectionBody(f, { isNew: true });
    let payload;
    if (!isNew && !f.secret && (f.mode === 'mock' || f.credentialSource === 'stored')) payload = { connectionId: id };
    else {
      const local = { ...v };
      delete local.name;
      delete local.secret;
      if (Object.keys(local).length) {
        setErrors(v);
        setFormError('Please correct the highlighted fields before testing.');
        return;
      }
      payload = { config: { mode: body.mode, ...(body.mode === 'rest' ? { baseUrl: body.baseUrl, testPath: body.testPath, auth: body.auth, endpoints: body.endpoints } : { mockScenario: body.mockScenario }) } };
    }
    setBusy('test');
    try {
      const { data } = await erpApi.test(payload);
      setTest({ ok: data.ok, text: data.message + (data.sample ? ` — ${data.sample.items ?? 0} ${TYPE_LABEL[data.sample.type]?.toLowerCase()} found` : ''), verified: data.verifiedLive });
    } catch (e) {
      if (e.status === 400) mapServerErrors(e);
      setTest({ ok: false, text: e.message });
    } finally {
      setBusy('');
    }
  };

  const save = async () => {
    setFormError('');
    const { body, errors: v } = toConnectionBody(f, { isNew });
    setErrors(v);
    if (Object.keys(v).length) {
      setFormError('Please correct the highlighted fields.');
      return;
    }
    setBusy('save');
    try {
      const { data } = isNew ? await erpApi.createConnection(body) : await erpApi.updateConnection(id, body);
      toast.success(isNew ? 'ERP connection created' : 'ERP connection saved');
      navigate(data.mode === 'rest' && !data.verifiedLive ? `/erp/connections/${data._id}/edit` : '/erp', { replace: true });
      if (!isNew) setF(fromConnection(data));
    } catch (e) {
      mapServerErrors(e);
    } finally {
      setBusy('');
    }
  };

  const archive = async () => {
    if (!window.confirm('Archive this connection? Its stored secret is erased; imported records and drafts are kept.')) return;
    setBusy('archive');
    try {
      await erpApi.archiveConnection(id);
      toast.success('Connection archived');
      navigate('/erp', { replace: true });
    } catch (e) {
      setFormError(e.message);
    } finally {
      setBusy('');
    }
  };

  const isRest = f.mode === 'rest';

  return (
    <div className="space-y-4 pb-24 md:pb-0">
      <Link to="/erp" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> ERP integration
      </Link>
      <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{isNew ? 'Add ERP connection' : `Edit ${existing.data?.name}`}</h1>
      <Notice type="error" onClose={formError ? () => setFormError('') : undefined}>{formError}</Notice>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card title="Connection">
            <fieldset>
              <legend className="sr-only">Connection type</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  { v: 'mock', icon: FlaskConical, t: 'MOCK (sample data)', d: 'Built-in sample exams, holidays, placements and events. No network. Never shown as a real ERP.' },
                  { v: 'rest', icon: Server, t: 'REST API (your ERP)', d: "Reads your ERP's documented JSON API with its credentials." },
                ].map((o) => (
                  <label key={o.v} className={`flex cursor-pointer gap-3 rounded-xl p-3 ring-1 ${f.mode === o.v ? 'bg-navy-50 ring-navy-300' : 'bg-white ring-slate-200'}`}>
                    <input type="radio" name="mode" value={o.v} checked={f.mode === o.v} onChange={() => set({ mode: o.v })} className="mt-1" />
                    <span>
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900"><o.icon className="h-4 w-4" aria-hidden /> {o.t}</span>
                      <span className="mt-0.5 block text-xs text-slate-500">{o.d}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Field label="Name" htmlFor="erp-name" error={err('name')}>
                <TextInput id="erp-name" value={f.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} error={err('name')} placeholder={isRest ? 'College ERP' : 'Sample ERP (mock)'} />
              </Field>
              <Field label="ERP product (optional)" htmlFor="erp-vendor">
                <TextInput id="erp-vendor" value={f.vendor} maxLength={80} onChange={(e) => set({ vendor: e.target.value })} />
              </Field>
            </div>
            {!isRest && (
              <div className="mt-3 space-y-3">
                <MockBanner>MOCK data is for trying the workflow. Drafts made from it are titled “[MOCK]”. Use a REST connection for real college information.</MockBanner>
                <Field label="Simulate" htmlFor="erp-scenario" hint="Use failures to see how errors and recovery look.">
                  <SelectInput id="erp-scenario" value={f.mockScenario} onChange={(e) => set({ mockScenario: e.target.value })} className="sm:!w-72">
                    <option value="normal">Normal sample data</option>
                    <option value="auth_error">Rejected credentials (401)</option>
                    <option value="server_error">ERP server error (503)</option>
                  </SelectInput>
                </Field>
              </div>
            )}
            {isRest && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="ERP base URL" htmlFor="erp-url" error={err('baseUrl')} hint="From your ERP vendor's API documentation">
                  <TextInput id="erp-url" value={f.baseUrl} onChange={(e) => set({ baseUrl: e.target.value })} placeholder="https://erp.college.edu" error={err('baseUrl')} inputMode="url" />
                </Field>
                <Field label="Test path (optional)" htmlFor="erp-testpath" error={err('testPath')} hint="A cheap endpoint such as /api/health. Empty = first enabled endpoint.">
                  <TextInput id="erp-testpath" value={f.testPath} onChange={(e) => set({ testPath: e.target.value })} placeholder="/api/health" error={err('testPath')} />
                </Field>
              </div>
            )}
          </Card>

          {isRest && (
            <Card title="Authentication">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Method" htmlFor="erp-auth">
                  <SelectInput id="erp-auth" value={f.authType} onChange={(e) => set({ authType: e.target.value })}>
                    {AUTH_TYPES.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
                  </SelectInput>
                </Field>
                {f.authType === 'api_key_header' && (
                  <Field label="Header name" htmlFor="erp-header">
                    <TextInput id="erp-header" value={f.headerName} onChange={(e) => set({ headerName: e.target.value })} />
                  </Field>
                )}
                {f.authType === 'basic' && (
                  <Field label="Username" htmlFor="erp-user" error={err('username')}>
                    <TextInput id="erp-user" value={f.username} onChange={(e) => set({ username: e.target.value })} autoComplete="off" error={err('username')} />
                  </Field>
                )}
              </div>
              {f.authType !== 'none' && (
                <fieldset className="mt-4 space-y-3">
                  <legend className="text-sm font-medium text-slate-700">Where is the {f.authType === 'basic' ? 'password' : 'key/token'} kept?</legend>
                  <label className="flex items-start gap-2 text-sm">
                    <input type="radio" name="cred" checked={f.credentialSource === 'stored'} onChange={() => set({ credentialSource: 'stored' })} className="mt-1" disabled={env && !env.encryptionAvailable} />
                    <span>
                      Stored encrypted in the database
                      {env && !env.encryptionAvailable && <span className="block text-xs text-amber-700">Unavailable: the server has no ERP_ENCRYPTION_KEY.</span>}
                    </span>
                  </label>
                  {f.credentialSource === 'stored' && (
                    <Field
                      label={f.authType === 'basic' ? 'Password' : 'API key / token'}
                      htmlFor="erp-secret"
                      error={err('secret')}
                      hint={f.hasStoredSecret ? 'A secret is saved (hidden). Leave empty to keep it, or type a new one to replace it.' : 'Write-only: it is encrypted and never shown again.'}
                    >
                      <PasswordInput id="erp-secret" value={f.secret} onChange={(e) => set({ secret: e.target.value })} autoComplete="new-password" error={err('secret')} />
                    </Field>
                  )}
                  <label className="flex items-start gap-2 text-sm">
                    <input type="radio" name="cred" checked={f.credentialSource === 'env'} onChange={() => set({ credentialSource: 'env' })} className="mt-1" />
                    <span>In a server environment variable (recommended for production)</span>
                  </label>
                  {f.credentialSource === 'env' && (
                    <Field label="Variable name" htmlFor="erp-env" error={err('credentialEnv')} hint="Only names starting with ERP_CRED_ are allowed. The value stays on the server.">
                      <TextInput id="erp-env" list="erp-env-names" value={f.credentialEnv} onChange={(e) => set({ credentialEnv: e.target.value.toUpperCase() })} placeholder="ERP_CRED_COLLEGE" error={err('credentialEnv')} />
                      <datalist id="erp-env-names">{(env?.credentialEnvs || []).map((n) => <option key={n} value={n} />)}</datalist>
                    </Field>
                  )}
                </fieldset>
              )}
              <p className="mt-3 flex items-start gap-1.5 text-xs text-slate-500"><KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> Secrets never appear in this page after saving, in API responses or in logs.</p>
            </Card>
          )}

          {isRest && (
            <Card title="Data endpoints">
              {err('endpoints') && <p className="mb-2 text-xs font-medium text-red-600" role="alert">{err('endpoints')}</p>}
              <p className="mb-3 text-xs text-slate-500">
                Enable only what your ERP really offers. Each endpoint must return JSON with a list of items. If the ERP uses different field names, map them, one per line: <code className="rounded bg-slate-100 px-1">ourField = erp.field.path</code>.
              </p>
              <ul className="space-y-3">
                {f.endpoints.map((e, i) => (
                  <li key={e.type} className={`rounded-xl p-3 ring-1 ${e.enabled ? 'ring-navy-200' : 'ring-slate-200'}`}>
                    <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                      <input type="checkbox" checked={e.enabled} onChange={(ev) => setEndpoint(i, { enabled: ev.target.checked })} className="rounded border-slate-300" />
                      {TYPE_LABEL[e.type]}
                    </label>
                    {e.enabled && (
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        <Field label="Path" htmlFor={`ep-${e.type}-path`} error={err(`endpoints.${i}.path`)}>
                          <TextInput id={`ep-${e.type}-path`} value={e.path} onChange={(ev) => setEndpoint(i, { path: ev.target.value })} placeholder="/api/v1/..." error={err(`endpoints.${i}.path`)} />
                        </Field>
                        <Field label="Items path (optional)" htmlFor={`ep-${e.type}-items`} hint="e.g. data.items — empty = automatic">
                          <TextInput id={`ep-${e.type}-items`} value={e.itemsPath} onChange={(ev) => setEndpoint(i, { itemsPath: ev.target.value })} />
                        </Field>
                        <div className="sm:col-span-2">
                          <Field label="Field mapping (optional)" htmlFor={`ep-${e.type}-map`} error={err(`endpoints.${i}.fieldMap`)} hint={`Fields: ${ERP_FIELDS[e.type].join(', ')} (required: ${REQUIRED_FIELDS[e.type].join(', ')})`}>
                            <textarea id={`ep-${e.type}-map`} rows={3} value={e.fieldMapText} onChange={(ev) => setEndpoint(i, { fieldMapText: ev.target.value })} className={textareaCls} placeholder={`externalId = id\n${REQUIRED_FIELDS[e.type][1]} = ${REQUIRED_FIELDS[e.type][1]}_name`} />
                          </Field>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card title="Synchronisation">
            <Field label="Schedule" htmlFor="erp-interval">
              <SelectInput id="erp-interval" value={f.syncIntervalMinutes} onChange={(e) => set({ syncIntervalMinutes: Number(e.target.value) })}>
                {INTERVALS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </SelectInput>
            </Field>
            <fieldset className="mt-3">
              <legend className="text-sm font-medium text-slate-700">Create drafts automatically for</legend>
              <p className="text-xs text-slate-500">New or changed records become DRAFTS only. Someone still reviews and submits them.</p>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {ERP_TYPES.filter((t) => ANNOUNCEABLE.includes(t.value)).map((t) => (
                  <label key={t.value} className="flex items-center gap-2 text-xs text-slate-700">
                    <input type="checkbox" checked={f.autoDraftTypes.includes(t.value)} onChange={() => toggleDraftType(t.value)} className="rounded border-slate-300" />
                    {t.short}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="mt-3 flex items-start gap-2 text-sm">
              <input type="checkbox" checked={f.translateToTelugu} onChange={(e) => set({ translateToTelugu: e.target.checked })} className="mt-1 rounded border-slate-300" />
              <span>Add a Telugu version with the AI assistant<span className="block text-xs text-slate-500">The translation must be reviewed before submission.</span></span>
            </label>
            <label className="mt-3 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={f.isActive} onChange={(e) => set({ isActive: e.target.checked })} className="rounded border-slate-300" />
              Connection switched on
            </label>
          </Card>

          <Card>
            <div className="grid gap-2">
              <Button type="button" variant="secondary" onClick={runTest} loading={busy === 'test'} disabled={Boolean(busy)}>
                <Plug className="h-4 w-4" aria-hidden /> Test connection
              </Button>
              {test && (
                <p className={`flex items-start gap-1.5 rounded-lg px-3 py-2 text-xs ${test.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`} role={test.ok ? 'status' : 'alert'}>
                  {test.ok ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> : <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />}
                  <span>{test.text}{test.ok && isRest && !test.verified ? ' (unsaved settings — save, then test again to mark the ERP as verified)' : ''}</span>
                </p>
              )}
              <Button type="button" onClick={save} loading={busy === 'save'} disabled={Boolean(busy)}>
                <Save className="h-4 w-4" aria-hidden /> {isNew ? 'Create connection' : 'Save changes'}
              </Button>
              {!isNew && (
                <Button type="button" variant="secondary" onClick={archive} loading={busy === 'archive'} disabled={Boolean(busy)} className="!text-red-700">
                  <Archive className="h-4 w-4" aria-hidden /> Archive connection
                </Button>
              )}
            </div>
            {isRest && <p className="mt-3 text-[11px] text-slate-500">A REST connection is shown as “verified live” only after a successful test of the saved settings. Changing the URL or credentials withdraws the verification.</p>}
          </Card>
        </div>
      </div>
    </div>
  );
}
```

### `frontend/src/pages/erp/ErpRecordsPage.jsx`

**Purpose:** NEW. Imported records table (cards on phones).

```jsx
import { AlertTriangle, ArrowLeft, ChevronRight, Database, Search } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { erpApi } from '../../api/endpoints.js';
import { AnnouncementStatusBadge } from '../../components/announcements/AnnouncementBadges.jsx';
import { MockTag, RecordStatusBadge } from '../../components/erp/ErpBits.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Button, SelectInput, TextInput } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { ERP_TYPES, RECORD_STATUS, TYPE_SHORT, recordTitle } from '../../erp/erpMeta.js';
import { useApi } from '../../hooks/useApi.js';
import { timeAgo } from '../../utils/format.js';

/**
 * IMPORTED ERP RECORDS — /erp/records
 * Everything the ERP sent, after validation: filter by connection, type and status. Invalid
 * records show why; records with drafts show the announcement's approval status.
 */
export default function ErpRecordsPage() {
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page') || 1);
  const filters = {
    connection: params.get('connection') || '',
    type: params.get('type') || '',
    status: params.get('status') || '',
    q: params.get('q') || '',
    changed: params.get('changed') === 'true' ? 'true' : '',
  };
  const [q, setQ] = useState(filters.q);
  const connections = useApi((opts) => erpApi.connections(opts), []);
  const list = useApi(
    (opts) => erpApi.records(Object.fromEntries(Object.entries({ ...filters, page, limit: 25 }).filter(([, v]) => v !== '' && v !== undefined)), opts),
    [params.toString()],
  );

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <Link to="/erp" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline"><ArrowLeft className="h-4 w-4" aria-hidden /> ERP integration</Link>
      <div>
        <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900 sm:text-2xl"><Database className="h-6 w-6 text-navy-700" aria-hidden /> Imported records</h1>
        <p className="text-sm text-slate-500">Validated data from the ERP. Open a record to preview its announcement draft.</p>
      </div>

      <Card>
        <form
          className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5"
          onSubmit={(e) => {
            e.preventDefault();
            setParam('q', q.trim());
          }}
        >
          <label className="sr-only" htmlFor="rec-conn">Connection</label>
          <SelectInput id="rec-conn" value={filters.connection} onChange={(e) => setParam('connection', e.target.value)}>
            <option value="">All connections</option>
            {(connections.data || []).map((c) => <option key={c._id} value={c._id}>{c.name}{c.mode === 'mock' ? ' (MOCK)' : ''}</option>)}
          </SelectInput>
          <label className="sr-only" htmlFor="rec-type">Type</label>
          <SelectInput id="rec-type" value={filters.type} onChange={(e) => setParam('type', e.target.value)}>
            <option value="">All types</option>
            {ERP_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </SelectInput>
          <label className="sr-only" htmlFor="rec-status">Status</label>
          <SelectInput id="rec-status" value={filters.status} onChange={(e) => setParam('status', e.target.value)}>
            <option value="">All statuses</option>
            {Object.entries(RECORD_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </SelectInput>
          <div className="relative">
            <label className="sr-only" htmlFor="rec-q">Search</label>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <TextInput id="rec-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search id, title, company…" className="!pl-9" />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={filters.changed === 'true'} onChange={(e) => setParam('changed', e.target.checked ? 'true' : '')} className="rounded border-slate-300" />
            Changed after drafting
          </label>
        </form>
      </Card>

      {list.loading && <LoadingState label="Loading records…" />}
      {list.error && <ErrorState error={list.error} onRetry={list.reload} />}
      {list.data && list.data.length === 0 && <EmptyState title="No records" description="Nothing matches these filters yet. Run a synchronisation from the ERP dashboard." />}
      {list.data && list.data.length > 0 && (
        <Card>
          <p className="mb-2 text-xs text-slate-500">{list.meta?.total} record{list.meta?.total === 1 ? '' : 's'}</p>
          {/* Table on wide screens, cards on phones */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="py-2 pr-3 font-medium">Record</th>
                  <th className="py-2 pr-3 font-medium">Type</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 pr-3 font-medium">Announcement</th>
                  <th className="py-2 pr-3 font-medium">Last seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.data.map((r) => (
                  <tr key={r._id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3">
                      <Link to={`/erp/records/${r._id}`} className="font-medium text-slate-900 hover:underline">{recordTitle(r)}</Link>
                      <span className="block text-xs text-slate-500">{r.externalId} · v{r.version} · {r.connection?.name} {r.connection?.mode === 'mock' && <MockTag className="ml-1" />}</span>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600">{TYPE_SHORT[r.type]}</td>
                    <td className="py-2.5 pr-3">
                      <RecordStatusBadge status={r.status} ignored={r.ignored} />
                      {r.status === 'invalid' && <span className="mt-1 block max-w-xs truncate text-xs text-red-700">{r.validationErrors.map((e) => `${e.field} ${e.message}`).join('; ')}</span>}
                    </td>
                    <td className="py-2.5 pr-3">
                      {r.announcement?.status ? <AnnouncementStatusBadge status={r.announcement.status} /> : <span className="text-xs text-slate-400">—</span>}
                      {r.changedSinceDraft && <span className="mt-1 flex items-center gap-1 text-xs text-amber-700"><AlertTriangle className="h-3 w-3" aria-hidden /> ERP changed</span>}
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-slate-500">{timeAgo(r.lastSeenAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-2 md:hidden">
            {list.data.map((r) => (
              <li key={r._id}>
                <Link to={`/erp/records/${r._id}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5 ring-1 ring-slate-200">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-900">{recordTitle(r)}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      {TYPE_SHORT[r.type]} · <RecordStatusBadge status={r.status} ignored={r.ignored} />
                      {r.announcement?.status && <AnnouncementStatusBadge status={r.announcement.status} />}
                      {r.connection?.mode === 'mock' && <MockTag />}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
          {list.meta && list.meta.totalPages > 1 && (
            <nav className="mt-3 flex items-center justify-center gap-3 text-sm" aria-label="Pagination">
              <Button variant="secondary" disabled={page <= 1} onClick={() => setParam('page', String(page - 1))}>Previous</Button>
              <span className="text-slate-500">Page {list.meta.page} of {list.meta.totalPages}</span>
              <Button variant="secondary" disabled={page >= list.meta.totalPages} onClick={() => setParam('page', String(page + 1))}>Next</Button>
            </nav>
          )}
        </Card>
      )}
    </div>
  );
}
```

### `frontend/src/pages/erp/ErpRecordDetailPage.jsx`

**Purpose:** NEW. Record data, validation errors, draft preview, approval status, create draft.

```jsx
import { AlertTriangle, ArrowLeft, EyeOff, FilePlus2, Info, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { erpApi } from '../../api/endpoints.js';
import { PERM } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';
import { AnnouncementStatusBadge } from '../../components/announcements/AnnouncementBadges.jsx';
import LedPreview from '../../components/announcements/LedPreview.jsx';
import { MockBanner, MockTag, RecordStatusBadge } from '../../components/erp/ErpBits.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Button, Notice } from '../../components/ui/Form.jsx';
import { ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { TYPE_LABEL, recordFields, recordTitle } from '../../erp/erpMeta.js';
import { useApi } from '../../hooks/useApi.js';
import { formatDateTime } from '../../utils/format.js';

/**
 * ERP RECORD — /erp/records/:id
 * The validated data, why it is invalid (if it is), a preview of the announcement draft it would
 * make, and the approval status of drafts already made. "Create draft" makes a DRAFT only.
 */
export default function ErpRecordDetailPage() {
  const { id } = useParams();
  const { can } = useAuth();
  const toast = useToast();
  const canDraft = can([PERM.ERP_MANAGE, PERM.ANN_CREATE]);
  const canManage = can(PERM.ERP_MANAGE);
  const { data, error, loading, reload } = useApi((opts) => erpApi.record(id, opts), [id]);
  const [translate, setTranslate] = useState(false);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState(null);

  const preview = data?.preview;
  const ledItem = useMemo(
    () => (preview ? { title: preview.title, contentType: 'scrolling_text', content: { text: preview.displayText }, displaySettings: { textColor: '#FFD400', backgroundColor: '#000000', fontSizePx: 40, durationSeconds: 30, scrollSpeed: 5, animation: 'scroll_left' } } : null),
    [preview],
  );

  if (loading) return <LoadingState label="Loading record…" />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const r = data.record;

  const createDraft = async () => {
    setBusy('draft');
    setMsg(null);
    try {
      const { data: res } = await erpApi.createDraft(id, { translate });
      toast.success('Draft created. Review it, then submit it for approval.');
      setMsg({ ok: true, id: res.announcement._id, aiReview: res.announcement.generatedByAI, warnings: res.warnings });
      reload();
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy('');
    }
  };
  const toggleIgnore = async () => {
    setBusy('ignore');
    try {
      await erpApi.ignore(id, !r.ignored);
      reload();
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <Link to="/erp/records" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline"><ArrowLeft className="h-4 w-4" aria-hidden /> Imported records</Link>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{TYPE_LABEL[r.type]}</p>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{recordTitle(r)}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            {r.externalId} · version {r.version} · {r.connection?.name} {data.connectionMock && <MockTag />}
          </p>
        </div>
        <RecordStatusBadge status={r.status} ignored={r.ignored} />
      </div>
      {data.connectionMock && <MockBanner>This record is MOCK sample data. A draft made from it is titled “[MOCK]” and must not be approved as a real notice.</MockBanner>}
      {r.changedSinceDraft && (
        <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> The ERP data changed (or was removed) after the last draft was made. Check the draft below before it is approved or published.</p>
      )}

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-2">
          <Card title="Data from the ERP">
            {r.status === 'invalid' ? (
              <div className="space-y-1.5">
                <p className="text-sm font-medium text-red-700">This record was rejected:</p>
                <ul className="list-disc space-y-0.5 pl-5 text-sm text-red-700">{r.validationErrors.map((e) => <li key={`${e.field}${e.message}`}><code>{e.field}</code> {e.message}</li>)}</ul>
                <p className="text-xs text-slate-500">Fix it in the ERP (or the field mapping) and sync again. Invalid data never becomes an announcement.</p>
              </div>
            ) : (
              <dl className="divide-y divide-slate-100 text-sm">
                {recordFields(r.type, r.data).map(([k, v]) => (
                  <div key={k} className="flex gap-3 py-1.5">
                    <dt className="w-36 shrink-0 text-slate-500">{k}</dt>
                    <dd className="min-w-0 break-words text-slate-900">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
            {r.department && <p className="mt-2 text-xs text-slate-500">Matched department: {r.department.code} — {r.department.name}</p>}
            <p className="mt-2 text-xs text-slate-400">First imported {formatDateTime(r.firstSeenAt)} · last seen {formatDateTime(r.lastSeenAt)}</p>
          </Card>

          {(data.announcement || data.draftHistory.length > 0) && (
            <Card title="Announcements from this record">
              <ul className="space-y-2">
                {data.draftHistory.map((h) => (
                  <li key={h._id} className="flex flex-wrap items-center gap-2 text-sm">
                    <AnnouncementStatusBadge status={h.status} />
                    <Link to={`/announcements/${h._id}`} className="font-medium text-navy-700 hover:underline">{h.title}</Link>
                    <span className="text-xs text-slate-500">from v{h.version}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[11px] text-slate-400">Approval and publishing follow the normal workflow (Principal approves, an operator publishes).</p>
            </Card>
          )}
        </div>

        <div className="space-y-4 lg:col-span-3">
          <Card title="Announcement draft preview">
            {!preview ? (
              <p className="text-sm text-slate-600">{data.problems[0]}</p>
            ) : (
              <div className="space-y-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Title</p>
                  <p className="font-semibold text-slate-900">{preview.title}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Description</p>
                  <p className="whitespace-pre-wrap text-sm text-slate-700">{preview.description}</p>
                </div>
                {ledItem && <LedPreview item={ledItem} screens={[]} />}
                <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                  <div><dt className="text-slate-400">Category</dt><dd className="font-medium text-slate-800">{preview.category}</dd></div>
                  <div><dt className="text-slate-400">Audience</dt><dd className="font-medium capitalize text-slate-800">{preview.audience}</dd></div>
                  <div><dt className="text-slate-400">Departments</dt><dd className="font-medium text-slate-800">{preview.departments.map((d) => d.code).join(', ') || '—'}</dd></div>
                  <div><dt className="text-slate-400">Screens</dt><dd className="font-medium text-slate-800">{preview.screens.map((s) => s.name).join(', ') || '—'}</dd></div>
                  <div><dt className="text-slate-400">Shown from</dt><dd className="font-medium text-slate-800">{preview.startAt.replace('T', ' ')}</dd></div>
                  <div><dt className="text-slate-400">Until</dt><dd className="font-medium text-slate-800">{preview.endAt ? preview.endAt.replace('T', ' ') : 'Not set'}</dd></div>
                </dl>
                {preview.missing.length > 0 && (
                  <div className="rounded-lg bg-sky-50 p-3 text-xs text-sky-900 ring-1 ring-sky-200">
                    <p className="flex items-center gap-1.5 font-medium"><Info className="h-3.5 w-3.5" aria-hidden /> Not in the ERP data — add it in the draft if needed:</p>
                    <ul className="mt-1 list-disc pl-5">{preview.missing.map((m) => <li key={m}>{m}</li>)}</ul>
                  </div>
                )}
                {data.problems.length > 0 && <ul className="space-y-1 text-xs text-amber-800">{data.problems.map((p) => <li key={p}>• {p}</li>)}</ul>}
              </div>
            )}
          </Card>

          {(canDraft || canManage) && (
            <Card>
              {msg && (msg.ok ? (
                <Notice type="success">
                  Draft created — it is NOT submitted. <Link to={msg.aiReview ? `/announcements/ai?id=${msg.id}` : `/announcements/${msg.id}`} className="font-semibold underline">Open the draft</Link> to review{msg.aiReview ? ' the Telugu translation' : ''} and submit it.
                  {msg.warnings?.length > 0 && <ul className="mt-1 list-disc pl-5 text-xs">{msg.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
                </Notice>
              ) : (
                <Notice type="error">{msg.text}</Notice>
              ))}
              <div className="mt-2 flex flex-wrap items-center gap-3">
                {canDraft && preview && (
                  <>
                    <label className="flex items-center gap-2 text-sm text-slate-700">
                      <input type="checkbox" checked={translate} onChange={(e) => setTranslate(e.target.checked)} className="rounded border-slate-300" />
                      Add Telugu (AI)
                    </label>
                    <Button type="button" onClick={createDraft} loading={busy === 'draft'} disabled={Boolean(busy) || !data.eligible}>
                      <FilePlus2 className="h-4 w-4" aria-hidden /> Create announcement draft
                    </Button>
                  </>
                )}
                {canManage && (
                  <Button type="button" variant="secondary" onClick={toggleIgnore} loading={busy === 'ignore'} disabled={Boolean(busy)}>
                    {r.ignored ? <RotateCcw className="h-4 w-4" aria-hidden /> : <EyeOff className="h-4 w-4" aria-hidden />} {r.ignored ? 'Stop ignoring' : 'Ignore record'}
                  </Button>
                )}
              </div>
              <p className="mt-2 text-[11px] text-slate-500">ERP data never publishes anything. A draft goes to the Principal only when someone submits it.</p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
```

### `frontend/src/pages/erp/ErpSyncHistoryPage.jsx`

**Purpose:** NEW. Sync history with per-type details.

```jsx
import { ArrowLeft, ChevronDown, History } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { erpApi } from '../../api/endpoints.js';
import { MockTag, RunStatusBadge } from '../../components/erp/ErpBits.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Button, SelectInput } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { RUN_STATUS, TYPE_SHORT, runSummary } from '../../erp/erpMeta.js';
import { useApi } from '../../hooks/useApi.js';
import { formatDateTime } from '../../utils/format.js';

/** ERP SYNC HISTORY — /erp/history: every synchronisation with per-type counts and errors. */
function RunRow({ r }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="py-2.5">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 text-left text-sm">
        <RunStatusBadge status={r.status} />
        <span className="font-medium text-slate-800">{r.connection?.name || 'Deleted connection'}</span>
        {r.mode === 'mock' && <MockTag />}
        <span className="text-xs text-slate-500">
          {formatDateTime(r.startedAt)} · {r.trigger}
          {r.attempt > 1 ? ` (attempt ${r.attempt})` : ''}
          {r.triggeredBy?.name ? ` by ${r.triggeredBy.name}` : ''}
          {r.durationMs != null ? ` · ${(r.durationMs / 1000).toFixed(1)} s` : ''}
        </span>
        <span className="text-xs text-slate-600 sm:ml-auto">{runSummary(r)}</span>
        <ChevronDown className={`h-4 w-4 text-slate-400 transition ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <div className="mt-2 space-y-2 rounded-lg bg-slate-50 p-3 text-xs">
          {r.message && <p className={r.status === 'success' ? 'text-slate-600' : 'text-red-700'}>{r.message}</p>}
          {r.perType?.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="text-slate-500">
                  <tr>{['Data', 'Fetched', 'New', 'Updated', 'Unchanged', 'Invalid', 'Duplicates', 'Result'].map((h) => <th key={h} className="py-1 pr-3 font-medium">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {r.perType.map((p) => (
                    <tr key={p.type} className="border-t border-slate-200">
                      <td className="py-1 pr-3 font-medium">{TYPE_SHORT[p.type] || p.type}</td>
                      <td className="py-1 pr-3">{p.fetched}</td>
                      <td className="py-1 pr-3">{p.created}</td>
                      <td className="py-1 pr-3">{p.updated}</td>
                      <td className="py-1 pr-3">{p.unchanged}</td>
                      <td className="py-1 pr-3">{p.invalid}</td>
                      <td className="py-1 pr-3">{p.duplicates}</td>
                      <td className={`py-1 pr-3 ${p.ok ? 'text-emerald-700' : 'text-red-700'}`}>{p.ok ? 'OK' : p.error}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {r.failures?.length > 0 && (
            <ul className="space-y-0.5 text-red-700">{r.failures.map((f, i) => <li key={`${f.code}${i}`}><code>{f.code}</code> {f.type ? `(${f.type}) ` : ''}{f.message}</li>)}</ul>
          )}
        </div>
      )}
    </li>
  );
}

export default function ErpSyncHistoryPage() {
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page') || 1);
  const connection = params.get('connection') || '';
  const status = params.get('status') || '';
  const connections = useApi((opts) => erpApi.connections(opts), []);
  const list = useApi((opts) => erpApi.history({ page, limit: 20, ...(connection ? { connection } : {}), ...(status ? { status } : {}) }, opts), [page, connection, status]);
  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    if (k !== 'page') next.delete('page');
    setParams(next);
  };

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <Link to="/erp" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline"><ArrowLeft className="h-4 w-4" aria-hidden /> ERP integration</Link>
      <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900 sm:text-2xl"><History className="h-6 w-6 text-navy-700" aria-hidden /> Synchronisation history</h1>
      <Card>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="sr-only" htmlFor="h-conn">Connection</label>
          <SelectInput id="h-conn" value={connection} onChange={(e) => setParam('connection', e.target.value)}>
            <option value="">All connections</option>
            {(connections.data || []).map((c) => <option key={c._id} value={c._id}>{c.name}{c.mode === 'mock' ? ' (MOCK)' : ''}</option>)}
          </SelectInput>
          <label className="sr-only" htmlFor="h-status">Result</label>
          <SelectInput id="h-status" value={status} onChange={(e) => setParam('status', e.target.value)}>
            <option value="">All results</option>
            {Object.entries(RUN_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </SelectInput>
        </div>
      </Card>
      {list.loading && <LoadingState label="Loading history…" />}
      {list.error && <ErrorState error={list.error} onRetry={list.reload} />}
      {list.data && list.data.length === 0 && <EmptyState title="No synchronisations" description="Run a sync from the ERP dashboard." />}
      {list.data && list.data.length > 0 && (
        <Card>
          <ul className="divide-y divide-slate-100">{list.data.map((r) => <RunRow key={r._id} r={r} />)}</ul>
          {list.meta && list.meta.totalPages > 1 && (
            <nav className="mt-3 flex items-center justify-center gap-3 text-sm" aria-label="Pagination">
              <Button variant="secondary" disabled={page <= 1} onClick={() => setParam('page', String(page - 1))}>Previous</Button>
              <span className="text-slate-500">Page {list.meta.page} of {list.meta.totalPages}</span>
              <Button variant="secondary" disabled={page >= list.meta.totalPages} onClick={() => setParam('page', String(page + 1))}>Next</Button>
            </nav>
          )}
        </Card>
      )}
    </div>
  );
}
```

### `frontend/src/App.jsx`

**Purpose:** UPDATED. /erp routes.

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

**Purpose:** UPDATED. ERP Integration navigation.

```jsx
import { Activity, Bell, CalendarClock, ClipboardCheck, LayoutDashboard, LogOut, Megaphone, Monitor, MonitorPlay, Palette, Send, Siren, Sparkles, UserCircle2, Users, Workflow } from 'lucide-react';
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

### `frontend/src/pages/announcements/AnnouncementDetailsPage.jsx`

**Purpose:** UPDATED. ERP source card.

```jsx
import { ArrowLeft, CalendarClock, ClipboardCheck, Clock, Monitor, Palette, Pencil, Send, ShieldCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { announcementsApi } from '../../api/endpoints.js';
import { PERM, roleLabel } from '../../auth/permissions.js';
import { useAuth } from '../../auth/useAuth.js';
import { AnnouncementStatusBadge, CategoryBadge, PriorityBadge } from '../../components/announcements/AnnouncementBadges.jsx';
import LedPreview from '../../components/announcements/LedPreview.jsx';
import AiInfoCard from '../../components/ai/AiInfoCard.jsx';
import { ErpSourceCard } from '../../components/erp/ErpBits.jsx';
import { Card } from '../../components/ui/Card.jsx';
import Dialog from '../../components/ui/Dialog.jsx';
import { Button, Notice } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { useApi } from '../../hooks/useApi.js';
import { useLiveEvent } from '../../realtime/RealtimeContext.js';
import { HISTORY_LABELS, statusMeta } from '../../utils/announcementMeta.js';
import { formatCollege } from '../../utils/datetime.js';
import { humanize, timeAgo } from '../../utils/format.js';

function Row({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-slate-800">{children || '—'}</dd>
    </div>
  );
}

export function Timeline({ entries }) {
  if (!entries?.length) return <p className="text-sm text-slate-500">No history yet.</p>;
  return (
    <ol className="relative space-y-4 border-l border-slate-200 pl-5">
      {entries.map((e) => (
        <li key={`${e.kind}-${e.id}`} className="relative">
          <span className={`absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-white ${e.kind === 'workflow' ? 'bg-navy-600' : 'bg-slate-300'}`} aria-hidden />
          <p className="text-sm font-medium text-slate-800">{HISTORY_LABELS[e.action] || humanize(e.action)}</p>
          {e.message && <p className="text-sm text-slate-600">{e.message}</p>}
          {e.toStatus && (
            <p className="text-xs text-slate-500">
              {e.fromStatus ? `${statusMeta(e.fromStatus).label} → ` : ''}
              {statusMeta(e.toStatus).label}
            </p>
          )}
          {e.reason && <p className="text-xs text-red-700">Reason: {e.reason}</p>}
          <p className="text-xs text-slate-400">
            {e.actor.name}
            {e.actor.role !== 'system' ? ` (${roleLabel(e.actor.role)})` : ''} · {formatCollege(e.at)} · {timeAgo(e.at)}
          </p>
        </li>
      ))}
    </ol>
  );
}

export default function AnnouncementDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { can } = useAuth();
  const ann = useApi((opts) => announcementsApi.get(id, opts), [id]);
  const history = useApi((opts) => announcementsApi.history(id, opts), [id]);
  const [busy, setBusy] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [actionError, setActionError] = useState(null);

  // Live: the author sees approval/rejection without refreshing.
  useLiveEvent(['announcement:approved', 'announcement:rejected'], (p) => {
    if (p.id === id) {
      ann.reload();
      history.reload();
    }
  });

  if (ann.loading) return <LoadingState label="Loading announcement…" />;
  if (ann.error) {
    return ann.error.status === 404 ? (
      <EmptyState title="Announcement not found" description="It may have been deleted, or you may not have access to it.">
        <Link to="/announcements" className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white">All announcements</Link>
      </EmptyState>
    ) : (
      <ErrorState error={ann.error} onRetry={ann.reload} />
    );
  }

  const a = ann.data;
  const { actions } = a;

  const submit = async () => {
    setBusy('submit');
    setActionError(null);
    try {
      await announcementsApi.submit(a._id);
      toast.success('Submitted for approval.');
      ann.reload();
      history.reload();
    } catch (err) {
      setActionError(err);
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  };

  const remove = async () => {
    setBusy('delete');
    try {
      await announcementsApi.remove(a._id);
      toast.success('Draft deleted.');
      navigate('/announcements', { replace: true });
    } catch (err) {
      toast.error(err.message);
      setBusy('');
      setConfirmDelete(false);
    }
  };

  return (
    <div className="space-y-4">
      <Link to="/announcements" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All announcements
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap gap-1.5">
            <AnnouncementStatusBadge status={a.status} />
            <CategoryBadge category={a.category} />
            <PriorityBadge priority={a.priority} />
          </div>
          <h1 className="mt-2 break-words text-xl font-bold text-slate-900 sm:text-2xl">{a.title}</h1>
          <p className="text-sm text-slate-500">
            By {a.createdBy?.name} · updated {timeAgo(a.updatedAt)} · revision {a.revision}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {actions.canApprove && (
            <Link to={`/approvals/${a._id}`} className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-navy-800">
              <ClipboardCheck className="h-4 w-4" aria-hidden /> Review
            </Link>
          )}
          {can(PERM.ANN_PUBLISH) && ['approved', 'scheduled', 'published'].includes(a.status) && (
            <Link to={`/screens/control?announcement=${a._id}`} className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-navy-800">
              <Monitor className="h-4 w-4" aria-hidden /> Publish to screens
            </Link>
          )}
          {can(PERM.SCHEDULES_MANAGE) && ['approved', 'scheduled', 'published'].includes(a.status) && (
            <Link to={`/schedules/new?announcement=${a._id}`} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2.5 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
              <CalendarClock className="h-4 w-4" aria-hidden /> Schedule
            </Link>
          )}
          {actions.canEdit && (
            <Link to={`/studio?id=${a._id}`} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2.5 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
              <Palette className="h-4 w-4" aria-hidden /> Open in Studio
            </Link>
          )}
          {actions.canEdit && (
            <Link to={a.generatedByAI ? `/announcements/ai?id=${a._id}` : `/announcements/${a._id}/edit`} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2.5 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
              <Pencil className="h-4 w-4" aria-hidden /> Edit
            </Link>
          )}
          {actions.canSubmit && (
            <Button loading={busy === 'submit'} onClick={submit}>
              <Send className="h-4 w-4" aria-hidden /> Submit for approval
            </Button>
          )}
          {actions.canDelete && (
            <Button variant="secondary" className="text-red-600" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="h-4 w-4" aria-hidden /> Delete
            </Button>
          )}
        </div>
      </div>

      {a.status === 'rejected' && a.rejectionReason && (
        <Notice type="error">Rejected{a.rejectedBy ? ` by ${a.rejectedBy.name}` : ''}: {a.rejectionReason}. Edit it to fix the issue, then submit again.</Notice>
      )}
      {a.status === 'pending' && (
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
          <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          Waiting for the Principal&apos;s review (submitted {timeAgo(a.submittedAt)}). It can no longer be edited.

        </p>
      )}
      {a.status === 'approved' && (
        <p className="flex items-start gap-2 rounded-xl bg-sky-50 px-4 py-3 text-sm text-sky-900 ring-1 ring-sky-200">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          Approved{a.approvedBy ? ` by ${a.approvedBy.name}` : ''}{a.approvalComment ? ` (“${a.approvalComment}”)` : ''}. Eligible for publishing by an LED Operator (publishing arrives in Phase 5).
        </p>
      )}
      {actionError?.code === 'SUBMISSION_INCOMPLETE' && (
        <Notice type="error" onClose={() => setActionError(null)}>
          Cannot submit yet:
          <ul className="ml-4 list-disc">
            {actionError.details?.map((d) => (
              <li key={`${d.field}-${d.message}`}>{d.message}</li>
            ))}
          </ul>
        </Notice>
      )}

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <Card title="LED preview">
            <LedPreview item={a} screens={a.targetScreens} />
          </Card>
          <Card title="Message">
            <p className="whitespace-pre-wrap text-sm text-slate-800">{a.content?.text}</p>
            {a.description && (
              <>
                <h3 className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">Additional details</h3>
                <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{a.description}</p>
              </>
            )}
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <ErpSourceCard announcement={a} />
          <AiInfoCard announcement={a} />
          <Card title="Details">
            <dl className="divide-y divide-slate-100">
              <Row label="Starts">{formatCollege(a.startAt)}</Row>
              <Row label="Ends">{formatCollege(a.endAt)}</Row>
              <Row label="Timezone">{a.timezone}</Row>
              <Row label="Screens">{a.targetScreens?.map((s) => s.name).join(', ')}</Row>
              <Row label="Display">
                {a.contentType === 'static_text' ? 'Static' : 'Scrolling'} · {a.displaySettings?.fontSizePx}px · {a.displaySettings?.durationSeconds}s
              </Row>
              <Row label="Colours">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-4 w-4 rounded border" style={{ background: a.displaySettings?.textColor }} aria-hidden />
                  {a.displaySettings?.textColor} on
                  <span className="h-4 w-4 rounded border" style={{ background: a.displaySettings?.backgroundColor }} aria-hidden />
                  {a.displaySettings?.backgroundColor}
                </span>
              </Row>
              <Row label="Created">{formatCollege(a.createdAt)}</Row>
              <Row label="Last edited by">{a.lastEditedBy?.name}</Row>
              {a.submittedAt && <Row label="Submitted">{formatCollege(a.submittedAt)}</Row>}
              {a.approvedAt && <Row label="Approved">{`${formatCollege(a.approvedAt)} by ${a.approvedBy?.name}`}</Row>}
              {a.expiredAt && <Row label="Expired">{formatCollege(a.expiredAt)}</Row>}
            </dl>
          </Card>
          <Card title="History">
            {history.loading && <LoadingState label="Loading history…" />}
            {history.error && <ErrorState error={history.error} onRetry={history.reload} />}
            {history.data && <Timeline entries={history.data} />}
          </Card>
        </div>
      </div>

      <Dialog
        open={confirmDelete}
        title="Delete draft"
        onClose={() => setConfirmDelete(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>Cancel</Button>
            <Button variant="danger" loading={busy === 'delete'} onClick={remove}>Delete</Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Delete <strong>{a.title}</strong>? This cannot be undone from the app. The deletion is recorded in the audit history.
        </p>
      </Dialog>
    </div>
  );
}
```

### `frontend/src/pages/approvals/AnnouncementReviewPage.jsx`

**Purpose:** UPDATED. ERP source card for the Principal.

```jsx
import { AlertTriangle, ArrowLeft, CalendarClock, CheckCircle2, Info, MapPin, Monitor, User, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { approvalsApi } from '../../api/endpoints.js';
import { roleLabel } from '../../auth/permissions.js';
import { AnnouncementStatusBadge, CategoryBadge, PriorityBadge } from '../../components/announcements/AnnouncementBadges.jsx';
import LedPreview from '../../components/announcements/LedPreview.jsx';
import AiInfoCard from '../../components/ai/AiInfoCard.jsx';
import { ErpSourceCard } from '../../components/erp/ErpBits.jsx';
import { Card } from '../../components/ui/Card.jsx';
import Dialog from '../../components/ui/Dialog.jsx';
import { Button, Field, Notice } from '../../components/ui/Form.jsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { useApi } from '../../hooks/useApi.js';
import { useLiveEvent } from '../../realtime/RealtimeContext.js';
import { approvalActionMeta, categoryLabel } from '../../utils/announcementMeta.js';
import { formatCollege } from '../../utils/datetime.js';
import { timeAgo } from '../../utils/format.js';

const QUICK_REASONS = [
  'Please correct the date or time.',
  'Message is unclear or has spelling mistakes.',
  'Wrong screens selected for this audience.',
  'Duplicate of an existing announcement.',
  'Needs department head confirmation first.',
];

function durationText(startAt, endAt) {
  if (!startAt || !endAt) return '';
  const hours = Math.round((new Date(endAt) - new Date(startAt)) / 3600e3);
  if (hours < 48) return `${hours} hour${hours === 1 ? '' : 's'}`;
  return `${Math.round(hours / 24)} days`;
}

const textareaCls =
  'w-full rounded-lg border bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 border-slate-200 focus:border-navy-500 focus:ring-navy-100';

export default function AnnouncementReviewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const review = useApi((opts) => approvalsApi.review(id, opts), [id]);
  const [dialog, setDialog] = useState(null); // 'approve' | 'reject'
  const [comment, setComment] = useState('');
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  // Someone else decided while this page was open → refresh.
  useLiveEvent(['announcement:approved', 'announcement:rejected'], (p) => {
    if (p.id === id && !busy) {
      toast.success(`This announcement was just ${p.status}.`);
      review.reload();
    }
  });

  if (review.loading) return <LoadingState label="Loading announcement…" />;
  if (review.error) {
    return review.error.status === 404 ? (
      <EmptyState title="Announcement not found">
        <Link to="/approvals/pending" className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white">Back to queue</Link>
      </EmptyState>
    ) : (
      <ErrorState error={review.error} onRetry={review.reload} />
    );
  }

  const { announcement: a, approvalHistory, reviewBlockedReason } = review.data;
  const canDecide = a.actions?.canApprove;

  const close = () => {
    setDialog(null);
    setReasonError('');
  };

  const doApprove = async () => {
    setBusy(true);
    setActionError('');
    try {
      await approvalsApi.approve(a._id, comment.trim());
      toast.success(a.isEmergency ? 'Emergency alert authorised. Operators have been notified.' : 'Approved. The author and LED operators have been notified.');
      close();
      navigate('/approvals/pending', { replace: true });
    } catch (err) {
      setActionError(err.message);
      close();
      review.reload();
    } finally {
      setBusy(false);
    }
  };

  const doReject = async () => {
    const r = reason.trim();
    if (r.length < 5) {
      setReasonError('Explain the reason in at least 5 characters so the author can fix it.');
      return;
    }
    setBusy(true);
    setActionError('');
    try {
      await approvalsApi.reject(a._id, r);
      toast.success('Rejected. The author has been notified with your reason.');
      close();
      navigate('/approvals/pending', { replace: true });
    } catch (err) {
      setReasonError(err.details?.[0]?.message || err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <Link to="/approvals/pending" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Pending approvals
      </Link>

      <div>
        <div className="flex flex-wrap gap-1.5">
          <AnnouncementStatusBadge status={a.status} />
          <CategoryBadge category={a.category} />
          <PriorityBadge priority={a.priority} />
        </div>
        <h1 className="mt-2 break-words text-xl font-bold text-slate-900 sm:text-2xl">{a.title}</h1>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-slate-500">
          <span className="inline-flex items-center gap-1"><User className="h-4 w-4" aria-hidden />{a.createdBy?.name} ({roleLabel(a.createdBy?.role)})</span>
          {a.submittedAt && <span>submitted {formatCollege(a.submittedAt)} ({timeAgo(a.submittedAt)})</span>}
          <span>revision {a.revision}</span>
        </p>
      </div>

      {a.isEmergency && a.status === 'pending' && (
        <p className="flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          Emergency alert. Once authorised and published it overrides normal content on the selected screens.
        </p>
      )}
      {actionError && <Notice type="error" onClose={() => setActionError('')}>{actionError}</Notice>}

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <ErpSourceCard announcement={a} />
          <AiInfoCard announcement={a} />
          <Card title="LED preview">
            <LedPreview item={a} screens={a.targetScreens} />
          </Card>
          <Card title="Message">
            <p className="whitespace-pre-wrap text-base text-slate-900">{a.content?.text}</p>
            {a.description && (
              <>
                <h3 className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">Notes from the author</h3>
                <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{a.description}</p>
              </>
            )}
          </Card>
          <Card title={`Selected LED screens (${a.targetScreens?.length || 0})`}>
            <ul className="grid gap-2 sm:grid-cols-2">
              {a.targetScreens?.map((s) => (
                <li key={s._id} className="rounded-xl bg-slate-50 p-3 text-sm ring-1 ring-slate-200">
                  <p className="flex items-center gap-1.5 font-medium text-slate-800"><Monitor className="h-4 w-4 text-navy-600" aria-hidden />{s.name}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500"><MapPin className="h-3 w-3" aria-hidden />{[s.building, s.location].filter(Boolean).join(' · ') || 'No location'}</p>
                  <p className="text-xs text-slate-500">
                    {s.dimensions?.widthPx}×{s.dimensions?.heightPx}px{s.isDemo ? ' · demo (simulated)' : ''}{s.isActive === false ? ' · INACTIVE' : ''}
                  </p>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <Card title="Schedule">
            <dl className="space-y-2 text-sm">
              <div className="flex items-center justify-between gap-2"><dt className="text-slate-500">Starts</dt><dd className="font-medium text-slate-900">{formatCollege(a.startAt)}</dd></div>
              <div className="flex items-center justify-between gap-2"><dt className="text-slate-500">Ends</dt><dd className="font-medium text-slate-900">{formatCollege(a.endAt)}</dd></div>
              <div className="flex items-center justify-between gap-2"><dt className="text-slate-500">Runs for</dt><dd className="font-medium text-slate-900">{durationText(a.startAt, a.endAt)}</dd></div>
              <div className="flex items-center justify-between gap-2"><dt className="text-slate-500">On screen per rotation</dt><dd className="font-medium text-slate-900">{a.displaySettings?.durationSeconds}s</dd></div>
              <p className="flex items-center gap-1 pt-1 text-xs text-slate-500"><CalendarClock className="h-3.5 w-3.5" aria-hidden />Times in {a.timezone}</p>
            </dl>
          </Card>

          {/* Decision panel: sticky bar on phones, card on desktop */}
          <Card title="Decision" className="hidden lg:block">
            <DecisionBody a={a} blocked={reviewBlockedReason} canDecide={canDecide} onApprove={() => setDialog('approve')} onReject={() => setDialog('reject')} />
          </Card>

          <Card title="Approval history">
            {approvalHistory.length === 0 ? (
              <p className="text-sm text-slate-500">No history yet.</p>
            ) : (
              <ol className="relative space-y-4 border-l border-slate-200 pl-5">
                {approvalHistory.map((e) => {
                  const m = approvalActionMeta(e.action);
                  return (
                    <li key={e._id} className="relative">
                      <span className="absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full bg-navy-600 ring-4 ring-white" aria-hidden />
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${m.cls}`}>{m.label}</span>
                      <p className="mt-1 text-xs text-slate-600">
                        {e.reviewedBy?.name}{e.reviewedBy?.role ? ` (${roleLabel(e.reviewedBy.role)})` : ''} · {e.fromStatus} → {e.toStatus}
                      </p>
                      {e.reason && <p className="text-xs text-red-700">Reason: {e.reason}</p>}
                      {e.comment && <p className="text-xs text-slate-600">Comment: {e.comment}</p>}
                      <p className="text-xs text-slate-400">{formatCollege(e.at)}</p>
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>
        </div>
      </div>

      {/* Mobile sticky decision bar */}
      <div className="pb-safe fixed inset-x-0 bottom-16 z-20 border-t border-slate-200 bg-white p-3 lg:hidden">
        <DecisionBody compact a={a} blocked={reviewBlockedReason} canDecide={canDecide} onApprove={() => setDialog('approve')} onReject={() => setDialog('reject')} />
      </div>

      <Dialog
        open={dialog === 'approve'}
        title={a.isEmergency ? 'Authorise emergency alert' : 'Approve announcement'}
        onClose={close}
        footer={
          <>
            <Button variant="secondary" onClick={close}>Cancel</Button>
            <Button variant="success" loading={busy} onClick={doApprove}>
              <CheckCircle2 className="h-4 w-4" aria-hidden /> {a.isEmergency ? 'Authorise' : 'Approve'}
            </Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-slate-600">
          Approve <strong>{a.title}</strong> ({categoryLabel(a.category)}) for {a.targetScreens?.length} screen(s) from {formatCollege(a.startAt)} to{' '}
          {formatCollege(a.endAt)}? LED operators will be notified that it is ready to publish.
        </p>
        <Field label="Comment for the author (optional)" htmlFor="ap-comment">
          <textarea id="ap-comment" rows={2} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} className={textareaCls} />
        </Field>
      </Dialog>

      <Dialog
        open={dialog === 'reject'}
        title="Reject announcement"
        onClose={close}
        footer={
          <>
            <Button variant="secondary" onClick={close}>Cancel</Button>
            <Button variant="danger" loading={busy} onClick={doReject}>
              <XCircle className="h-4 w-4" aria-hidden /> Reject
            </Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-slate-600">The author sees your reason, can fix the announcement and submit it again.</p>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {QUICK_REASONS.map((q) => (
            <button key={q} type="button" onClick={() => { setReason(q); setReasonError(''); }} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-200">
              {q}
            </button>
          ))}
        </div>
        <Field label="Reason (required)" htmlFor="rj-reason" error={reasonError} hint={`${reason.length}/500`}>
          <textarea
            id="rj-reason"
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => { setReason(e.target.value); setReasonError(''); }}
            aria-invalid={Boolean(reasonError)}
            className={textareaCls}
          />
        </Field>
      </Dialog>
    </div>
  );
}

function DecisionBody({ a, blocked, canDecide, onApprove, onReject, compact = false }) {
  if (a.status !== 'pending') {
    return (
      <p className="flex items-start gap-2 text-sm text-slate-600">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        Already {a.status}
        {a.approvedBy ? ` by ${a.approvedBy.name}` : a.rejectedBy ? ` by ${a.rejectedBy.name}` : ''}.
        {a.rejectionReason ? ` Reason: ${a.rejectionReason}` : ''}
      </p>
    );
  }
  if (!canDecide) {
    return (
      <p className="flex items-start gap-2 text-sm text-amber-800">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        {blocked?.message || 'You cannot review this announcement.'}
      </p>
    );
  }
  return (
    <div className={compact ? 'flex gap-2' : 'space-y-2'}>
      {!compact && <p className="text-sm text-slate-600">Check the preview, screens and schedule, then decide.</p>}
      <Button variant="success" onClick={onApprove} className={compact ? 'flex-1' : 'w-full'}>
        <CheckCircle2 className="h-4 w-4" aria-hidden /> {a.isEmergency ? 'Authorise' : 'Approve'}
      </Button>
      <Button variant="danger" onClick={onReject} className={compact ? 'flex-1' : 'w-full'}>
        <XCircle className="h-4 w-4" aria-hidden /> Reject
      </Button>
    </div>
  );
}
```

---

## Verification and docs

### `verify-phase8.ps1`

**Purpose:** NEW. PowerShell verification (optional npm test + live checks).

```powershell
# Phase 8 check: ERP integration against the RUNNING backend (real MongoDB) with a MOCK ERP
# connection (sample data). Also re-runs the automated suites of Phases 1-8 with -RunUnitTests.
# Prerequisites: MongoDB running; in backend/: `npm install`, `npm run seed`,
# `npm run seed:demo-users`; backend running (`npm run dev`).
# Run from the project root:
#   powershell -ExecutionPolicy Bypass -File .\verify-phase8.ps1
#   powershell -ExecutionPolicy Bypass -File .\verify-phase8.ps1 -RunUnitTests   # also runs `npm test`
# Creates and archives a test connection and leaves one [MOCK] draft. Nothing is submitted,
# approved or published; no real ERP and no LED hardware are contacted.

param(
    [string]$Api = 'http://localhost:5000/api',
    [switch]$RunUnitTests
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root 'backend'

function Read-Secret($prompt) {
    $s = Read-Host -Prompt $prompt -AsSecureString
    $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
    try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}

Write-Host "`nPhase 8 verification" -ForegroundColor Cyan

if (-not (Test-Path (Join-Path $backend 'node_modules\express'))) {
    Write-Host "backend\node_modules is missing. Run: cd backend; npm install" -ForegroundColor Red
    exit 1
}

$unitExit = 0
if ($RunUnitTests) {
    Write-Host "`nA. Automated test suites (backend: in-memory MongoDB + fake ERP and OpenAI servers; frontend helpers)" -ForegroundColor Cyan
    Push-Location $backend
    try { npm test; $unitExit = $LASTEXITCODE } finally { Pop-Location }
    Push-Location (Join-Path $root 'frontend')
    try { npm test; if ($LASTEXITCODE -ne 0) { $unitExit = $LASTEXITCODE } } finally { Pop-Location }
    if ($unitExit -ne 0) { Write-Host "  npm test reported failures (exit $unitExit)" -ForegroundColor Red }
    else { Write-Host "  npm test passed" -ForegroundColor Green }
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
    node scripts/verify-phase8-live.js
    $liveExit = $LASTEXITCODE
} finally {
    Pop-Location
    Remove-Item Env:SEED_DEMO_PASSWORD -ErrorAction SilentlyContinue
}

Write-Host "`nC. Manual checks (see docs\PHASE8_TEST_REPORT.md, steps M1-M10)" -ForegroundColor Cyan
Write-Host "  1. Sign in as approver.admin@college.local -> ERP Integration -> Add connection -> MOCK -> Sync now."
Write-Host "  2. Imported records -> open a holiday -> Create announcement draft -> it opens as a [MOCK] DRAFT."
Write-Host "  3. REST path without a real ERP: in another window run  cd backend; npm run mock-erp"
Write-Host "     then add a REST connection to http://localhost:5055 with the printed key (X-API-Key)."
Write-Host "  4. Real ERP: follow docs\PHASE8.md section 'Connecting a real college ERP'."

if ($liveExit -ne 0 -or $unitExit -ne 0) { Write-Host "`nPhase 8 verification FAILED" -ForegroundColor Red; exit 1 }
Write-Host "`nPhase 8 verification passed" -ForegroundColor Green
```

### `docs/PHASE8.md`

**Purpose:** NEW. Architecture, database, security, env, install, usage, limitations, connecting a real ERP.

````markdown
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
````

### `docs/PHASE8_TEST_REPORT.md`

**Purpose:** NEW. Phase 8 test report.

```markdown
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
```

### `docs/API.md`

**Purpose:** UPDATED. /api/erp documentation.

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
````

### `README.md`

**Purpose:** UPDATED. Status and roadmap.

````markdown
# Smart Campus Communication & LED Automation Platform

> **One Mobile. Every Campus Screen. Instant Communication.**

A MERN-stack platform (React PWA + Node/Express + MongoDB) that lets authorised college staff publish announcements to the campus's **existing** LED screens through a hardware abstraction layer and an on-campus gateway.

**Current status: Phase 8 (ERP integration: MOCK and REST connections, encrypted credentials, validated imports with duplicate prevention, manual and scheduled sync with recovery, announcement DRAFTS through the normal approval workflow) implemented and waiting for your test run. See [docs/PHASE8.md](docs/PHASE8.md), [docs/PHASE8_TEST_REPORT.md](docs/PHASE8_TEST_REPORT.md), [docs/PHASE7.md](docs/PHASE7.md), [docs/PHASE7_TEST_REPORT.md](docs/PHASE7_TEST_REPORT.md), [docs/PHASE6.md](docs/PHASE6.md), [docs/PHASE5.md](docs/PHASE5.md), [docs/PHASE4.md](docs/PHASE4.md), [docs/PHASE3.md](docs/PHASE3.md), [docs/PHASE2.md](docs/PHASE2.md) and [docs/API.md](docs/API.md). Verify with `.\verify-phase8.ps1 -RunUnitTests`.**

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
| 9 | Next phase (as you specify) |
| 10 | Test hardening, security review, deployment |
````
